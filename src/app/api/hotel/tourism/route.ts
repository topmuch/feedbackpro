// ============================================================
// /api/hotel/tourism
// ------------------------------------------------------------
// Hôtellerie Connectée — Lieux touristiques recommandés
//
// GET ?hotelId=<id>   (PUBLIC — visible par les clients)
//   Liste les lieux touristiques recommandés par l'hôtel, triés par
//   isFeatured DESC puis sortOrder ASC, take 100.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  // hotelId peut venir directement ou via qrToken (PWA client)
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
    return fail('hotelId ou qrToken requis', 400)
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
    distance: p.distance,
    walkingTime: p.walkingTime,
    isFeatured: p.isFeatured,
    sortOrder: p.sortOrder,
  }))

  return ok({ places: serialized, count: serialized.length })
}
