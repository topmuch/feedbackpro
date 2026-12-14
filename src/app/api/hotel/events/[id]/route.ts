// ============================================================
// /api/hotel/events/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Gestion d'un événement (dashboard)
//
// DELETE (guarded requireHotelStaff)
//   Supprime l'événement + ses participations.
//
// PATCH (guarded requireHotelStaff)
//   Met à jour l'événement (title, description, date, etc.).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { id } = await params
  if (!id) return fail('id requis', 400)

  const event = await db.hotelEvent.findUnique({ where: { id } })
  if (!event) return fail('Événement introuvable', 404)
  if (event.hotelId !== ctx.hotelId) return fail('Accès refusé', 403)

  // Supprime les participations puis l'événement
  await db.hotelEventParticipation.deleteMany({ where: { eventId: id } })
  await db.hotelEvent.delete({ where: { id } })

  return ok({ deleted: true })
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { id } = await params
  if (!id) return fail('id requis', 400)

  const event = await db.hotelEvent.findUnique({ where: { id } })
  if (!event) return fail('Événement introuvable', 404)
  if (event.hotelId !== ctx.hotelId) return fail('Accès refusé', 403)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as Record<string, unknown>

  const data: Record<string, unknown> = {}
  if (typeof b.title === 'string' && b.title.trim().length > 0) data.title = b.title.trim().slice(0, 200)
  if (typeof b.description === 'string') data.description = b.description.trim().slice(0, 1000) || null
  if (typeof b.emoji === 'string') data.emoji = b.emoji.trim().slice(0, 4) || '🎉'
  if (typeof b.category === 'string') data.category = b.category
  if (typeof b.location === 'string') data.location = b.location.trim().slice(0, 100) || null
  if (typeof b.eventDate === 'string') {
    const d = new Date(b.eventDate)
    if (!Number.isNaN(d.getTime())) data.eventDate = d
  }
  if (typeof b.durationMin === 'number') data.durationMin = b.durationMin
  if (typeof b.price === 'number') data.price = b.price
  if (typeof b.capacity === 'number') data.capacity = b.capacity
  if (typeof b.isActive === 'boolean') data.isActive = b.isActive

  if (Object.keys(data).length === 0) return fail('Aucun champ à mettre à jour', 400)

  const updated = await db.hotelEvent.update({ where: { id }, data })
  return ok({ event: updated })
}
