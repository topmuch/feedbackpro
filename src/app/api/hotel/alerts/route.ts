// ============================================================
// /api/hotel/alerts
// ------------------------------------------------------------
// Hôtellerie Connectée — Alertes client + Flash Alerts (événements,
//     coupures, offres).
//
// DEUX familles gérées par cette route :
//
//  (A) HotelAlert (alertes client → Wallboard)
//      Notifications envoyées depuis les pages QR :
//        call_waiter   → "Appeler le serveur" (restaurant)
//        call_barman   → "Appeler le barman" (piscine / bar)
//        reception     → bouton Réception du footer QR
//        concierge     → bouton Conciergerie du footer QR
//        emergency     → bouton Urgence du footer QR
//
//  (B) HotelFlashAlert (Flash Alerts gérées par l'hôtelier)
//      Messages éphémères (événement / maintenance / offre) affichés
//      en bannière sur la PWA client. Distinction via ?kind=flash.
//
// GET  ?kind=flash&isActive=true   (guarded requireHotelStaff)
//      → liste HotelFlashAlert (filtrable par isActive)
// GET  ?status=<status>            (guarded requireHotelStaff)
//      → liste HotelAlert (filtrable par statut)
//
// POST (PUBLIC — PWA client) — créer une HotelAlert
//      Body : { qrToken, type, message?, guestName? }
//      - Résout HotelLocation par qrToken → dérive hotelId, loc, locRef.
//      - Génère alertRef = "NOT-" + 6 chars alphanum.
//      - Retourne { alert } (201).
//
// POST (guarded requireHotelStaff) — créer une HotelFlashAlert
//      Body : { kind: 'flash', type, title, message?, emoji?,
//               targetLoc?, endAt? }
//      - type : event | maintenance | offer
//      - targetLoc : all | room | restaurant | pool | bar | spa
//      - endAt : ISO date optionnelle (sinon alerte perpetuelle)
//      - Retourne { alert } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set([
  'call_waiter',
  'call_barman',
  'reception',
  'concierge',
  'emergency',
])

// --- Flash Alert validation ---
const VALID_FLASH_TYPES = new Set(['event', 'maintenance', 'offer'])
const VALID_FLASH_TARGETS = new Set(['all', 'room', 'restaurant', 'pool', 'bar', 'spa'])

/** Génère "NOT-XXXXXX" (6 alphanum majuscules). */
function genAlertRef(): string {
  return 'NOT-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

/** Référence collision-checkée (max 5 essais). */
async function genUniqueAlertRef(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const ref = genAlertRef()
    const existing = await db.hotelAlert.findFirst({
      where: { alertRef: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return genAlertRef()
}

function serializeAlert(a: {
  id: string
  hotelId: string
  qrToken: string | null
  locationId: string | null
  alertRef: string
  type: string
  message: string | null
  loc: string | null
  locRef: string | null
  guestName: string | null
  status: string
  createdAt: Date
  updatedAt: Date
  doneAt: Date | null
}) {
  return {
    id: a.id,
    hotelId: a.hotelId,
    qrToken: a.qrToken,
    locationId: a.locationId,
    alertRef: a.alertRef,
    type: a.type,
    message: a.message,
    loc: a.loc,
    locRef: a.locRef,
    guestName: a.guestName,
    status: a.status,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    doneAt: a.doneAt ? a.doneAt.toISOString() : null,
  }
}

function serializeFlashAlert(a: {
  id: string
  hotelId: string
  type: string
  title: string
  message: string | null
  emoji: string | null
  targetLoc: string
  startAt: Date
  endAt: Date | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: a.id,
    hotelId: a.hotelId,
    type: a.type,
    title: a.title,
    message: a.message,
    emoji: a.emoji,
    targetLoc: a.targetLoc,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt ? a.endAt.toISOString() : null,
    isActive: a.isActive,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des alertes (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const kind = url.searchParams.get('kind')

  // --- Flash Alerts (HotelFlashAlert) ---
  if (kind === 'flash') {
    const isActiveParam = url.searchParams.get('isActive')
    const where: { hotelId: string; isActive?: boolean } = { hotelId }
    if (isActiveParam === 'true') where.isActive = true
    if (isActiveParam === 'false') where.isActive = false

    const flashAlerts = await db.hotelFlashAlert.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    return ok({
      alerts: flashAlerts.map(serializeFlashAlert),
      count: flashAlerts.length,
    })
  }

  // --- Client alerts (HotelAlert) — existing behavior ---
  const status = url.searchParams.get('status')

  const alerts = await db.hotelAlert.findMany({
    where: status ? { hotelId, status } : { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({ alerts: alerts.map(serializeAlert), count: alerts.length })
}

// ---------------------------------------------------------------
// POST — créer une alerte
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    kind?: unknown
    qrToken?: string
    type?: string
    message?: string
    guestName?: string
    // Staff-initiated emergency (SOS button in PWA staff)
    staffId?: unknown
    staffName?: unknown
    // Flash alert fields
    title?: unknown
    emoji?: unknown
    targetLoc?: unknown
    endAt?: unknown
  }

  // --- Staff SOS (authentifié via staffId, pas de cookie NextAuth) ---
  // Le bouton SOS de la PWA staff crée une alerte « emergency » rattachée
  // à l'hôtel du staff (sans emplacement QR spécifique).
  // Détection : la présence de staffId indique un appel depuis la PWA staff.
  if (typeof b.staffId === 'string' && b.staffId.trim().length > 0) {
    const staffId = b.staffId.trim()
    const staff = await db.hotelStaff.findUnique({
      where: { id: staffId },
      select: { id: true, hotelId: true, name: true, active: true },
    })
    if (!staff) return fail('Employé introuvable', 404)
    if (!staff.active) return fail('Compte désactivé', 403)
    if (b.type !== 'emergency') {
      return fail('type invalide (SOS staff → emergency uniquement)', 400)
    }

    const alertRef = await genUniqueAlertRef()
    const staffName = staff.name
    const message =
      typeof b.message === 'string' && b.message.trim().length > 0
        ? b.message.trim().slice(0, 500)
        : `SOS déclenché par ${staffName}`

    const alert = await db.hotelAlert.create({
      data: {
        hotelId: staff.hotelId,
        qrToken: null,
        locationId: null,
        alertRef,
        type: 'emergency',
        message,
        loc: null,
        locRef: null,
        guestName: staffName,
        status: 'new',
      },
    })

    return ok({ alert: serializeAlert(alert) }, 201)
  }

  // --- Flash Alert (guarded) ---
  if (b.kind === 'flash' || (typeof b.title === 'string' && !b.qrToken)) {
    const ctx = await requireHotelStaff(req)
    if (!ctx) return unauthorized()
    const { hotelId } = ctx

    if (typeof b.type !== 'string' || !VALID_FLASH_TYPES.has(b.type)) {
      return fail('type invalide (event | maintenance | offer)', 400)
    }
    if (typeof b.title !== 'string' || b.title.trim().length === 0) {
      return fail('title requis', 400)
    }

    const title = b.title.trim().slice(0, 200)
    const message =
      typeof b.message === 'string' && b.message.trim().length > 0
        ? b.message.trim().slice(0, 1000)
        : null
    const emoji =
      typeof b.emoji === 'string' && b.emoji.trim().length > 0
        ? b.emoji.trim().slice(0, 16)
        : null
    const targetLoc =
      typeof b.targetLoc === 'string' && VALID_FLASH_TARGETS.has(b.targetLoc)
        ? b.targetLoc
        : 'all'
    let endAt: Date | null = null
    if (typeof b.endAt === 'string' && b.endAt.trim().length > 0) {
      const d = new Date(b.endAt)
      if (!Number.isNaN(d.getTime())) endAt = d
    }

    const flash = await db.hotelFlashAlert.create({
      data: {
        hotelId,
        type: b.type,
        title,
        message,
        emoji,
        targetLoc,
        endAt,
        isActive: true,
      },
    })

    return ok({ alert: serializeFlashAlert(flash) }, 201)
  }

  // --- Client alert (PUBLIC) ---
  const b2 = body as {
    qrToken?: string
    type?: string
    message?: string
    guestName?: string
  }

  if (typeof b2.qrToken !== 'string' || b2.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }
  if (typeof b2.type !== 'string' || !VALID_TYPES.has(b2.type)) {
    return fail('type invalide (call_waiter | call_barman | reception | concierge | emergency)', 400)
  }

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b2.qrToken.trim() },
  })
  if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

  const alertRef = await genUniqueAlertRef()
  const alert = await db.hotelAlert.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      alertRef,
      type: b2.type,
      message:
        typeof b2.message === 'string' && b2.message.trim().length > 0
          ? b2.message.trim().slice(0, 500)
          : null,
      loc: location.loc,
      locRef: location.ref,
      guestName:
        typeof b2.guestName === 'string' && b2.guestName.trim().length > 0
          ? b2.guestName.trim().slice(0, 120)
          : location.guestName,
      status: 'new',
    },
  })

  return ok({ alert: serializeAlert(alert) }, 201)
}
