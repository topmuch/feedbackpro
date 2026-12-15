// ============================================================
// /api/hotel/staff-order-action
// ------------------------------------------------------------
// Hôtellerie Connectée — PWA employés : actions sur les commandes
//   (Room Service / Restaurant / Bar).
//
// Endpoint dédié PWA staff : authentification par staffId (PAS par
// cookie de session NextAuth).
//
// POST  Body : { staffId, orderId, status }
//   - staffId : id du HotelStaff (résolu depuis la session PWA).
//   - orderId : id du HotelOrder.
//   - status  : 'preparing' | 'ready' | 'served' | 'cancelled'
//
// Sécurité :
//   - Rate limit 30 actions / min / IP.
//   - Le staff doit être actif.
//   - L'ordre doit appartenir au MÊME hôtel que le staff.
//
// Réponse : { ok, order: { id, status, preparedAt, readyAt, servedAt } }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { limiteTaux } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_ACTIONS_PER_MIN = 30
const VALID_STATUSES = new Set(['preparing', 'ready', 'served', 'cancelled'])

export async function POST(req: NextRequest) {
  const bloque = limiteTaux(req, 'hotel-staff-order-action', {
    max: MAX_ACTIONS_PER_MIN,
    fenetreMs: 60_000,
  })
  if (bloque) return bloque

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    staffId?: unknown
    orderId?: unknown
    status?: unknown
  }

  const staffId = typeof b.staffId === 'string' ? b.staffId.trim() : ''
  const orderId = typeof b.orderId === 'string' ? b.orderId.trim() : ''
  const status =
    typeof b.status === 'string' && VALID_STATUSES.has(b.status)
      ? b.status
      : ''

  if (!staffId) return fail('staffId requis', 400)
  if (!orderId) return fail('orderId requis', 400)
  if (!status) return fail('status invalide (preparing | ready | served | cancelled)', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true, active: true },
  })
  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé', 403)

  const existing = await db.hotelOrder.findFirst({
    where: { id: orderId, hotelId: staff.hotelId },
  })
  if (!existing) return fail('Commande introuvable', 404)

  const data: {
    status: string
    preparedAt?: Date
    readyAt?: Date
    servedAt?: Date
  } = { status }

  if (status === 'preparing') {
    data.preparedAt = new Date()
  } else if (status === 'ready') {
    data.readyAt = new Date()
  } else if (status === 'served') {
    data.servedAt = new Date()
  }

  const updated = await db.hotelOrder.update({
    where: { id: orderId },
    data,
  })

  return ok({
    order: {
      id: updated.id,
      status: updated.status,
      preparedAt: updated.preparedAt ? updated.preparedAt.toISOString() : null,
      readyAt: updated.readyAt ? updated.readyAt.toISOString() : null,
      servedAt: updated.servedAt ? updated.servedAt.toISOString() : null,
    },
  })
}
