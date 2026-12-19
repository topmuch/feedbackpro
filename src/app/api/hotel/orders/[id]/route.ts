// ============================================================
// /api/hotel/orders/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Mise à jour / suppression d'une commande
//
// PATCH (guarded requireHotelStaff)
//   Body : { status }
//   Status : pending → preparing → ready → served → cancelled
//   - Sets preparedAt quand status devient "preparing"
//   - Sets readyAt    quand status devient "ready"
//   - Sets servedAt   quand status devient "served"
//
// DELETE (guarded requireHotelStaff)
//   Supprime définitivement la commande (tenant isolation).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = new Set([
  'pending',
  'preparing',
  'ready',
  'served',
  'cancelled',
])

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  if (!id) return fail('ID manquant', 400)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  if (!body || typeof body !== 'object') {
    return fail('Body JSON invalide', 400)
  }

  const b = body as { status?: unknown }

  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail(
      'status invalide (pending | preparing | ready | served | cancelled)',
      400,
    )
  }

  const current = await db.hotelOrder.findUnique({ where: { id } })
  if (!current) return fail('Commande introuvable', 404)

  // Tenant isolation : l'ordre doit appartenir à l'hôtel du staff connecté.
  if (current.hotelId !== ctx.hotelId) {
    return fail('Commande introuvable', 404)
  }

  const data: { status: string; preparedAt?: Date; readyAt?: Date; servedAt?: Date } = {
    status: b.status,
  }

  if (b.status === 'preparing') {
    data.preparedAt = new Date()
  } else if (b.status === 'ready') {
    data.readyAt = new Date()
  } else if (b.status === 'served') {
    data.servedAt = new Date()
  }

  const updated = await db.hotelOrder.update({ where: { id }, data })

  let itemsParsed: unknown = []
  try {
    itemsParsed = JSON.parse(updated.items)
  } catch {
    itemsParsed = []
  }

  return ok({
    order: {
      id: updated.id,
      hotelId: updated.hotelId,
      locationId: updated.locationId,
      qrToken: updated.qrToken,
      orderRef: updated.orderRef,
      loc: updated.loc,
      locRef: updated.locRef,
      guestName: updated.guestName,
      guestPhone: updated.guestPhone,
      items: itemsParsed,
      total: updated.total,
      paymentMode: updated.paymentMode,
      status: updated.status,
      notes: updated.notes,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      preparedAt: updated.preparedAt ? updated.preparedAt.toISOString() : null,
      readyAt: updated.readyAt ? updated.readyAt.toISOString() : null,
      servedAt: updated.servedAt ? updated.servedAt.toISOString() : null,
    },
  })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  if (!id) return fail('ID manquant', 400)

  const current = await db.hotelOrder.findUnique({ where: { id } })
  if (!current) return fail('Commande introuvable', 404)

  // Tenant isolation : l'ordre doit appartenir à l'hôtel du staff connecté.
  if (current.hotelId !== ctx.hotelId) {
    return fail('Commande introuvable', 404)
  }

  await db.hotelOrder.delete({ where: { id } })
  return ok({ deleted: true, id })
}
