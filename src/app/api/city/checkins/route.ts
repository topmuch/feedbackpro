// ============================================================
// /api/city/checkins
// ------------------------------------------------------------
// Ville Connectée — Check-in École.
// L'enfant scanne la plaque à l'entrée de l'école (plateType=ecole)
// et presse un bouton sans saisie de texte. Le parent reçoit une
// notification (WhatsApp/SMS) avec le statut et l'horodatage.
//
// POST → School check-in.
//        Body : { plateId?, citizenPhone, status: "arrived"|"left"|"sos",
//                  parentPhone?, childName? }
//        Vérifie plate.plateType === 'ecole' (reject 400 sinon).
//        Crée un CitySchoolCheckin avec schoolName (plate.label),
//          parentPhone, mairieId (depuis plate).
//        Si parentPhone non fourni → lu depuis le profil CityCitizen
//          (par citizenPhone).
//        Si parentPhone présent → construit le deep link wa.me et
//          marque parentNotified=true + notifiedAt=now.
//        Si status === "sos" → crée aussi un CityIncident
//          (type="emergency", category="sécurité", assignedTo="Police")
//          et déclenche dispatchNotification('city_sos_silent').
//        Retourne 201 { ok: true, data: { checkin: {...}, waUrl? } }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { dispatchNotification } from '@/lib/notification-engine'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Constantes de validation
// ---------------------------------------------------------------

const VALID_STATUSES = new Set(['arrived', 'left', 'sos'])

/** Normalise un numéro de téléphone (supprime espaces, ., -). */
function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.replace(/[\s.-]/g, '')
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null
  return cleaned
}

/** Construit un lien wa.me à partir d'un numéro parent + d'un message.
 *  Retourne null si le numéro est invalide. */
function buildWaUrl(parentPhone: string, message: string): string | null {
  const raw = parentPhone.replace(/[^\d]/g, '')
  let digits = raw
  if (raw.length === 9 && /^[7-9]/.test(raw)) digits = `221${raw}`
  else if (raw.length === 13 && raw.startsWith('00221')) digits = raw.slice(2)
  else if (raw.length < 8) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/** Statut lisible en français pour le message parent. */
function statusLabel(status: string): string {
  switch (status) {
    case 'arrived':
      return 'est bien arrivé'
    case 'left':
      return 'est bien sorti'
    case 'sos':
      return 'a déclenché une alerte (SOS)'
    default:
      return 'a été enregistré'
  }
}

// ---------------------------------------------------------------
// POST — School check-in (+ incident SOS si status === "sos")
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    plateId?: string
    citizenPhone?: string
    status?: string
    parentPhone?: string
    childName?: string
  }

  // --- citizenPhone (obligatoire) ---
  const citizenPhone = normalizePhone(b.citizenPhone)
  if (!citizenPhone) {
    return fail(
      'citizenPhone invalide (format attendu : +221 77 000 00 00 ou 770000000)',
      400,
    )
  }

  // --- status (obligatoire, dans la liste valide) ---
  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail(
      'status invalide : doit être "arrived", "left" ou "sos"',
      400,
    )
  }
  const status = b.status

  // --- plateId (optionnel, mais si fourni doit exister et être de type 'ecole') ---
  let plateId: string | null = null
  let schoolName: string | null = null
  let mairieId: string | null = null

  if (b.plateId !== undefined && b.plateId !== null) {
    if (typeof b.plateId !== 'string' || b.plateId.trim().length === 0) {
      return fail('plateId invalide', 400)
    }
    plateId = b.plateId.trim()

    const plate = await db.cityPlate.findUnique({
      where: { id: plateId },
      select: {
        id: true,
        plateNumber: true,
        label: true,
        plateType: true,
        mairieId: true,
      },
    })
    if (!plate) {
      return fail('Plaque introuvable', 404)
    }

    // Refuse tout check-in sur une plaque qui n'est pas une école.
    if (plate.plateType !== 'ecole') {
      return fail(
        `Plaque ${plate.plateNumber} n'est pas une école (plateType=${plate.plateType}). Check-in refusé.`,
        400,
      )
    }

    schoolName = plate.label
    mairieId = plate.mairieId
  }

  // --- parentPhone : payload > profil CityCitizen ---
  // On évite de logger le numéro (PII). On logge seulement le fait
  // qu'un parent a été notifié, sans sa valeur.
  let parentPhone: string | null = normalizePhone(b.parentPhone) ?? null

  if (!parentPhone) {
    // Lecture depuis le profil CityCitizen (par citizenPhone).
    const citizen = await db.cityCitizen.findUnique({
      where: { phone: citizenPhone },
      select: { parentPhone: true, name: true },
    })
    if (citizen) {
      parentPhone = normalizePhone(citizen.parentPhone) ?? null
    }
  }

  // childName : si non fourni, on prend le name du CityCitizen.
  let childName: string | null =
    typeof b.childName === 'string' && b.childName.trim().length > 0
      ? b.childName.trim().slice(0, 80)
      : null
  if (!childName) {
    const c = await db.cityCitizen.findUnique({
      where: { phone: citizenPhone },
      select: { name: true },
    })
    childName = c?.name ?? null
  }

  // ---------------------------------------------------------------
  // Transaction atomique :
  //   1. Création du CitySchoolCheckin (avec schoolName, parentPhone,
  //      mairieId — dénormalisé pour le message de notification parent
  //      et pour le filtrage multi-tenant).
  //   2. Si status === "sos" → création d'un CityIncident emergency
  //      (Police) + dispatchNotification('city_sos_silent').
  // ---------------------------------------------------------------
  const checkin = await db.$transaction(async (tx) => {
    const record = await tx.citySchoolCheckin.create({
      data: {
        plateId,
        mairieId,
        citizenPhone,
        parentPhone,
        schoolName,
        status,
      },
    })

    if (status === 'sos') {
      // Incident SOS : emergency + sécurité + Police.
      // Le check-in SOS est un signal d'alerte (agression, kidnap…).
      await tx.cityIncident.create({
        data: {
          plateId,
          mairieId,
          type: 'emergency',
          category: 'sécurité',
          description: `SOS école — check-in ${record.id} (citizen ${citizenPhone})`,
          status: 'assigned',
          assignedTo: 'Police',
          citizenPhone,
        },
      })
      console.log(
        `[city-checkins] 🚨 SOS école déclenché — checkin ${record.id}`,
      )
    } else {
      console.log(
        `[city-checkins] Check-in ${status} — checkin ${record.id}`,
      )
    }

    return record
  })

  // ---------------------------------------------------------------
  // Notification parent (si parentPhone présent) — construction
  // directe du deep link wa.me (sans internal fetch : on évite un
  // aller-retour réseau et on garde la logique synchrone).
  // ---------------------------------------------------------------
  let waUrl: string | null = null
  if (parentPhone && schoolName && childName) {
    const hhmm = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })
    const shortRef = checkin.id.slice(-6)
    const msg = `Bonjour, votre enfant ${childName} ${statusLabel(status)} à l'école ${schoolName} à ${hhmm}. Réf #${shortRef}.`
    waUrl = buildWaUrl(parentPhone, msg)

    if (waUrl) {
      // Marque le check-in comme "parent notifié" + horodatage.
      await db.citySchoolCheckin.update({
        where: { id: checkin.id },
        data: {
          parentNotified: true,
          notifiedAt: new Date(),
        },
      })
      console.log(
        `[city-checkins] Parent notifié pour checkin ${checkin.id}`,
      )
    }
  } else if (parentPhone && !schoolName) {
    // On a un parent mais pas de schoolName → pas grave, on notifie quand
    // même avec un fallback générique.
    const hhmm = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })
    const shortRef = checkin.id.slice(-6)
    const msg = `Bonjour, votre enfant ${childName ?? 'votre enfant'} ${statusLabel(status)} (check-in ${shortRef}) à ${hhmm}.`
    waUrl = buildWaUrl(parentPhone, msg)

    if (waUrl) {
      await db.citySchoolCheckin.update({
        where: { id: checkin.id },
        data: {
          parentNotified: true,
          notifiedAt: new Date(),
        },
      })
    }
  }

  // ---------------------------------------------------------------
  // Dispatch notification SOS (canal ville) — fire-and-forget,
  // uniquement pour les check-ins SOS (school SOS).
  // ---------------------------------------------------------------
  if (status === 'sos') {
    dispatchNotification('city_sos_silent', {
      tenant: 'city',
      mairieId: checkin.mairieId ?? undefined,
      incidentId: checkin.id,
      zone: schoolName ?? undefined,
      citizenPhone: citizenPhone ?? undefined,
      link: `/city-staff?checkin=${checkin.id}`,
    }).catch(() => {})
  }

  return ok(
    {
      checkin: {
        id: checkin.id,
        status: checkin.status,
        createdAt: checkin.createdAt.toISOString(),
      },
      waUrl,
    },
    201,
  )
}
