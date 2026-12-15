// ============================================================
// /api/hotel/locations/[id] — PATCH (éditer) + DELETE
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelLocation.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Emplacement introuvable', 404)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload invalide', 400) }
  const b = body as Record<string, unknown>

  const data: Record<string, unknown> = {}
  if (typeof b.ref === 'string') data.ref = b.ref.trim().slice(0, 30)
  if (typeof b.label === 'string') data.label = b.label.trim().slice(0, 200) || null
  if (typeof b.floor === 'number') data.floor = b.floor
  if (typeof b.capacity === 'number') data.capacity = b.capacity
  if (typeof b.guestName === 'string') data.guestName = b.guestName.trim().slice(0, 100) || null
  if (typeof b.guestPhone === 'string') data.guestPhone = b.guestPhone.trim().slice(0, 30) || null
  if (typeof b.status === 'string') data.status = b.status
  // Dates séjour — null autorisé (efface), sinon parse ISO/Date.
  if (b.checkIn === null || b.checkIn === '') {
    data.checkIn = null
  } else if (typeof b.checkIn === 'string' || typeof b.checkIn === 'number' || b.checkIn instanceof Date) {
    const d = new Date(b.checkIn as string | number | Date)
    if (!Number.isNaN(d.getTime())) data.checkIn = d
  }
  if (b.checkOut === null || b.checkOut === '') {
    data.checkOut = null
  } else if (typeof b.checkOut === 'string' || typeof b.checkOut === 'number' || b.checkOut instanceof Date) {
    const d = new Date(b.checkOut as string | number | Date)
    if (!Number.isNaN(d.getTime())) data.checkOut = d
  }

  const updated = await db.hotelLocation.update({ where: { id }, data })
  return ok({ location: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelLocation.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Emplacement introuvable', 404)

  await db.hotelLocation.delete({ where: { id } })
  return ok({ deleted: true })
}
