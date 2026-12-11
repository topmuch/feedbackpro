// ============================================================
// /api/hotel/menu/[id] — PATCH (toggle dispo / éditer) + DELETE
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

  const existing = await db.hotelMenuItem.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Item introuvable', 404)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload invalide', 400) }
  const b = body as Record<string, unknown>

  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string') data.name = b.name.trim().slice(0, 100)
  if (typeof b.description === 'string') data.description = b.description.trim().slice(0, 500) || null
  if (typeof b.category === 'string') data.category = b.category
  if (typeof b.price === 'number') { data.price = Math.round(b.price); data.priceLabel = `${b.price.toLocaleString('fr-FR')} FCFA` }
  if (typeof b.photoUrl === 'string') data.photoUrl = b.photoUrl.trim() || null
  if (typeof b.availableAt === 'string') data.availableAt = b.availableAt
  if (typeof b.prepTime === 'number') data.prepTime = b.prepTime
  if (typeof b.isFeatured === 'boolean') data.isFeatured = b.isFeatured
  if (typeof b.isAvailable === 'boolean') data.isAvailable = b.isAvailable
  if (Array.isArray(b.dietTags)) {
    const VALID_DIETS = new Set(['vegetarian', 'gluten-free', 'halal'])
    data.dietTags = b.dietTags
      .filter((d): d is string => typeof d === 'string' && VALID_DIETS.has(d))
      .join(',')
  }

  const updated = await db.hotelMenuItem.update({ where: { id }, data })
  return ok({ item: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelMenuItem.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Item introuvable', 404)

  await db.hotelMenuItem.delete({ where: { id } })
  return ok({ deleted: true })
}
