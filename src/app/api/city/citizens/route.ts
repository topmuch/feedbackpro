// ============================================================
// /api/city/citizens
// ------------------------------------------------------------
// Ville Connectée — Compte citoyen (téléphone + profil + points).
// Inscription / connexion par téléphone SANS mot de passe,
// MAIS protégée par une vérification OTP préalable.
//
// POST → Register or login citizen by phone.
//        ⚠️ Le client DOIT avoir vérifié un code OTP au préalable
//           (POST /api/city/citizens/otp puis /verify-otp) et
//           joindre `verifiedOtp: true` dans le body. Sans cela,
//           la requête est rejetée (400 "Vérification OTP requise").
//        If citizen exists → update fields (name, schoolName,
//        parentPhone, emergencyContacts), return existing.
//        If not → create new CityCitizen.
//        Body : { phone, verifiedOtp: true, name?, schoolName?,
//                 parentPhone?, emergencyContacts? }
// GET  → ?phone=X → return citizen profile or 404.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Helpers de validation
// ---------------------------------------------------------------

/** Normalise un numéro de téléphone (supprime espaces, ., -). */
function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.replace(/[\s.-]/g, '')
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null
  return cleaned
}

/** Valide une chaîne optionnelle (trim + longueur max). */
function optionalString(
  value: unknown,
  max: number,
  label: string,
): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') {
    throw new Error(`${label} invalide (chaîne attendue)`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new Error(`${label} trop long (max. ${max} caractères)`)
  }
  return trimmed || null
}

/** Sérialise un citizen pour la réponse API. */
function serialize(c: {
  id: string
  phone: string
  name: string | null
  points: number
  schoolName: string | null
  parentPhone: string | null
  emergencyContacts: string | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: c.id,
    phone: c.phone,
    name: c.name,
    points: c.points,
    schoolName: c.schoolName,
    parentPhone: c.parentPhone,
    emergencyContacts: c.emergencyContacts,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// POST — Register or login citizen by phone (OTP-gated)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    phone?: string
    verifiedOtp?: boolean
    name?: string
    schoolName?: string
    parentPhone?: string
    emergencyContacts?: string
  }

  // phone obligatoire
  const phone = normalizePhone(b.phone)
  if (!phone) {
    // Pas de log du numéro saisi (PII) — message générique uniquement.
    return fail(
      'Téléphone invalide (format attendu : +221 77 000 00 00 ou 770000000)',
      400,
    )
  }

  // ⚠️ Vérification OTP requise : le client doit joindre
  // `verifiedOtp: true` après avoir validé un code via /otp + /verify-otp.
  // NOTE : il s'agit d'un gate « soft » (le client atteste de la
  // vérification). Pour un contrôle cryptographique, il faudrait émettre
  // un jeton signé côté /verify-otp et le vérifier ici. À durcir en
  // production si besoin.
  if (b.verifiedOtp !== true) {
    return fail('Vérification OTP requise', 400)
  }

  // Champs optionnels
  let name: string | null = null
  let schoolName: string | null = null
  let parentPhone: string | null = null
  let emergencyContacts: string | null = null

  try {
    name = optionalString(b.name, 80, 'name')
    schoolName = optionalString(b.schoolName, 120, 'schoolName')
    emergencyContacts = optionalString(b.emergencyContacts, 2000, 'emergencyContacts')

    // parentPhone : validation spécifique (format téléphone)
    if (b.parentPhone !== undefined && b.parentPhone !== null) {
      parentPhone = normalizePhone(b.parentPhone)
      if (!parentPhone) {
        return fail('parentPhone invalide', 400)
      }
    }
  } catch (e) {
    return fail((e as Error).message, 400)
  }

  // ---------------------------------------------------------------
  // Upsert : update si existe, sinon création
  // ---------------------------------------------------------------
  const existing = await db.cityCitizen.findUnique({
    where: { phone },
  })

  let citizen

  if (existing) {
    // Update : on ne met à jour que les champs fournis (non null).
    // On ne touche pas aux points (gamification).
    const data: Record<string, unknown> = {}
    if (name !== null) data.name = name
    if (schoolName !== null) data.schoolName = schoolName
    if (parentPhone !== null) data.parentPhone = parentPhone
    if (emergencyContacts !== null) data.emergencyContacts = emergencyContacts

    if (Object.keys(data).length > 0) {
      citizen = await db.cityCitizen.update({
        where: { id: existing.id },
        data,
      })
      // Log sans le numéro (PII) — on ne consigne que l'action + le compte.
      console.log(
        `[city-citizens] Citizen reconnecté — ${Object.keys(data).length} champ(s) mis à jour`,
      )
    } else {
      citizen = existing
      console.log('[city-citizens] Citizen reconnecté (aucune MAJ)')
    }
  } else {
    // Création
    citizen = await db.cityCitizen.create({
      data: {
        phone,
        name,
        schoolName,
        parentPhone,
        emergencyContacts,
      },
    })
    // Log sans le numéro (PII).
    console.log('[city-citizens] Nouveau citizen inscrit')
  }

  return ok({ citizen: serialize(citizen) })
}

// ---------------------------------------------------------------
// GET — ?phone=X → return citizen profile or 404
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const phoneRaw = url.searchParams.get('phone')

  if (!phoneRaw) {
    return fail('Paramètre ?phone requis', 400)
  }

  const phone = normalizePhone(phoneRaw)
  if (!phone) {
    return fail('Téléphone invalide', 400)
  }

  const citizen = await db.cityCitizen.findUnique({
    where: { phone },
  })

  if (!citizen) {
    // Log sans le numéro (PII).
    console.log('[city-citizens] Profile introuvable')
    return fail('Citoyen introuvable', 404)
  }

  return ok({ citizen: serialize(citizen) })
}
