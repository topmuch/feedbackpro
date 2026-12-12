// ============================================================
// /api/hotel/tourism
// ------------------------------------------------------------
// Hôtellerie Connectée — Lieux touristiques recommandés
//
// GET ?hotelId=<id>   (PUBLIC — visible par les clients)
//   Liste les lieux touristiques recommandés par l'hôtel, triés par
//   isFeatured DESC puis sortOrder ASC, take 100.
//
// POST  (guarded requireHotelStaff — dashboard)
//   Body : { name, category?, description?, address?, photoUrl?,
//            rating?, distance?, walkingTime?, isFeatured?, sortOrder? }
//   - Crée un lieu touristique rattaché au hotelId.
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

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  // hotelId peut venir directement, via qrToken (PWA client),
  // ou être dérivé de la session staff (dashboard sans paramètre).
  let hotelId = url.searchParams.get('hotelId')
  if (!hotelId) {
    const qrToken = url.searchParams.get('qrToken')
    if (qrToken) {
      const loc = await db.hotelLocation.findUnique({ where: { qrToken } })
      if (!loc) return fail('Emplacement introuvable', 404)
      hotelId = loc.hotelId
    }
  }

  if (!hotelId || hotelId.trim().length === 0) {
    const ctx = await requireHotelStaff(req)
    if (!ctx) return fail('hotelId ou qrToken requis', 400)
    hotelId = ctx.hotelId
  }

  const places = await db.hotelTouristPlace.findMany({
    where: { hotelId: hotelId.trim() },
    orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    take: 100,
  })

  const serialized = places.map((p) => ({
    id: p.id,
    hotelId: p.hotelId,
    name: p.name,
    category: p.category,
    description: p.description,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    photoUrl: p.photoUrl,
    rating: p.rating,
    reviewsCount: p.reviewsCount,
    distance: p.distance,
    walkingTime: p.walkingTime,
    isFeatured: p.isFeatured,
    sortOrder: p.sortOrder,
    isPartner: p.isPartner,
    partnerType: p.partnerType,
    partnerPerk: p.partnerPerk,
    partnerUrl: p.partnerUrl,
  }))

  return ok({ places: serialized, count: serialized.length })
}

// ---------------------------------------------------------------
// POST — créer un lieu touristique (guarded)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>

  if (typeof b.name !== 'string' || b.name.trim().length === 0) {
    return fail('name requis', 400)
  }

  const category =
    typeof b.category === 'string' && VALID_CATEGORIES.has(b.category) ? b.category : 'other'

  const str = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null

  const place = await db.hotelTouristPlace.create({
    data: {
      hotelId,
      name: b.name.trim().slice(0, 160),
      category,
      description: str(b.description, 2000),
      address: str(b.address, 300),
      photoUrl: str(b.photoUrl, 1000),
      rating: typeof b.rating === 'number' && b.rating >= 0 && b.rating <= 5 ? b.rating : 4.5,
      reviewsCount: typeof b.reviewsCount === 'number' && b.reviewsCount >= 0 ? Math.round(b.reviewsCount) : 0,
      distance: str(b.distance, 40),
      walkingTime: str(b.walkingTime, 40),
      isFeatured: b.isFeatured === true,
      sortOrder: typeof b.sortOrder === 'number' ? Math.round(b.sortOrder) : 0,
      isPartner: b.isPartner === true,
      partnerType: str(b.partnerType, 40),
      partnerPerk: str(b.partnerPerk, 160),
      partnerUrl: str(b.partnerUrl, 500),
    },
  })

  return ok({ place }, 201)
}
