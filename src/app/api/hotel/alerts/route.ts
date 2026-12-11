// ============================================================
// /api/hotel/alerts
// ------------------------------------------------------------
// Hôtellerie Connectée — Alertes client → Wallboard
//   Notifications envoyées depuis les pages QR :
//     call_waiter   → "Appeler le serveur" (restaurant)
//     call_barman   → "Appeler le barman" (piscine / bar)
//     reception     → bouton Réception du footer QR
//     concierge     → bouton Conciergerie du footer QR
//     emergency     → bouton Urgence du footer QR
//
// GET  (guarded requireHotelStaff)  → liste des alertes (take 100)
// POST (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, type, message?, guestName? }
//   - Résout HotelLocation par qrToken → dérive hotelId, loc, locRef.
//   - Génère alertRef = "NOT-" + 6 chars alphanum.
//   - Retourne { alert } (201).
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

// ---------------------------------------------------------------
// GET — liste des alertes (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const status = url.searchParams.get('status')

  const alerts = await db.hotelAlert.findMany({
    where: status ? { hotelId, status } : { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({ alerts: alerts.map(serializeAlert), count: alerts.length })
}

// ---------------------------------------------------------------
// POST — créer une alerte (PUBLIC — client QR)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrToken?: string
    type?: string
    message?: string
    guestName?: string
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }
  if (typeof b.type !== 'string' || !VALID_TYPES.has(b.type)) {
    return fail('type invalide (call_waiter | call_barman | reception | concierge | emergency)', 400)
  }

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

  const alertRef = await genUniqueAlertRef()
  const alert = await db.hotelAlert.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      alertRef,
      type: b.type,
      message:
        typeof b.message === 'string' && b.message.trim().length > 0
          ? b.message.trim().slice(0, 500)
          : null,
      loc: location.loc,
      locRef: location.ref,
      guestName:
        typeof b.guestName === 'string' && b.guestName.trim().length > 0
          ? b.guestName.trim().slice(0, 120)
          : location.guestName,
      status: 'new',
    },
  })

  return ok({ alert: serializeAlert(alert) }, 201)
}
