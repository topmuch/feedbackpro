// ============================================================
// /api/hotel/tourism/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Gestion d'un lieu touristique
//
// PATCH  (guarded requireHotelStaff)
//   Body : { name?, category?, description?, address?, photoUrl?,
//            rating?, distance?, walkingTime?, isFeatured?, sortOrder? }
//   - Met à jour les champs fournis (tous optionnels).
//
// DELETE  (guarded requireHotelStaff)
//   - Supprime définitivement le lieu touristique.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = new Set([
  'culture', 'gastronomy', 'shopping', 'nightlife', 'nature', 'beach', 'monument', 'other',
])

function str(v: unknown, max: number): string | null | undefined {
  if (v === undefined) return undefined
  if (v === null) return null
  if (typeof v === 'string' && v.trim().length > 0) return v.trim().slice(0, max)
  return null
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelTouristPlace.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Lieu touristique introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>
  const data: Record<string, unknown> = {}

  if (b.name !== undefined) {
    if (typeof b.name !== 'string' || b.name.trim().length === 0) return fail('name invalide', 400)
    data.name = b.name.trim().slice(0, 160)
  }
  if (b.category !== undefined) {
    if (typeof b.category !== 'string' || !VALID_CATEGORIES.has(b.category)) {
      return fail('Catégorie invalide', 400)
    }
    data.category = b.category
  }
  const desc = str(b.description, 2000)
  if (desc !== undefined) data.description = desc
  const address = str(b.address, 300)
  if (address !== undefined) data.address = address
  const photoUrl = str(b.photoUrl, 1000)
  if (photoUrl !== undefined) data.photoUrl = photoUrl
  if (b.rating !== undefined) {
    if (typeof b.rating !== 'number' || b.rating < 0 || b.rating > 5) {
      return fail('rating invalide (0-5)', 400)
    }
    data.rating = b.rating
  }
  if (b.reviewsCount !== undefined) {
    if (typeof b.reviewsCount !== 'number' || b.reviewsCount < 0) {
      return fail('reviewsCount invalide', 400)
    }
    data.reviewsCount = Math.round(b.reviewsCount)
  }
  const distance = str(b.distance, 40)
  if (distance !== undefined) data.distance = distance
  const walkingTime = str(b.walkingTime, 40)
  if (walkingTime !== undefined) data.walkingTime = walkingTime
  if (b.isFeatured !== undefined) data.isFeatured = b.isFeatured === true
  if (b.sortOrder !== undefined) {
    if (typeof b.sortOrder !== 'number') return fail('sortOrder invalide', 400)
    data.sortOrder = Math.round(b.sortOrder)
  }
  if (b.isPartner !== undefined) data.isPartner = b.isPartner === true
  const partnerType = str(b.partnerType, 40)
  if (partnerType !== undefined) data.partnerType = partnerType
  const partnerPerk = str(b.partnerPerk, 160)
  if (partnerPerk !== undefined) data.partnerPerk = partnerPerk
  const partnerUrl = str(b.partnerUrl, 500)
  if (partnerUrl !== undefined) data.partnerUrl = partnerUrl

  if (Object.keys(data).length === 0) {
    return fail('Rien à mettre à jour', 400)
  }

  const updated = await db.hotelTouristPlace.update({ where: { id }, data })
  return ok({ place: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelTouristPlace.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Lieu touristique introuvable', 404)

  await db.hotelTouristPlace.delete({ where: { id } })
  return ok({ deleted: id })
}
