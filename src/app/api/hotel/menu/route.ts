// ============================================================
// /api/hotel/menu
// ------------------------------------------------------------
// Hôtellerie Connectée — Menu items publics d'un hôtel
//
// GET ?hotelId=<id>&loc=<room|restaurant|pool|bar>
//   Route publique (PWA client).
//   Retourne les plats disponibles (`isAvailable: true`) dont le
//   champ `availableAt` contient le lieu demandé.
//   Tri : isFeatured DESC, sortOrder ASC, name ASC.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_LOCS = new Set(['room', 'restaurant', 'pool', 'bar', 'spa'])

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const loc = url.searchParams.get('loc')

  if (!loc || !VALID_LOCS.has(loc)) {
    return fail('loc invalide (room | restaurant | pool | bar | spa)', 400)
  }

  // hotelId peut venir directement (?hotelId=xxx) ou via ?qrToken=xxx
  // (on cherche la HotelLocation puis on extrait hotelId).
  let hotelId = url.searchParams.get('hotelId')
  if (!hotelId) {
    const qrToken = url.searchParams.get('qrToken')
    if (qrToken) {
      const locRecord = await db.hotelLocation.findUnique({ where: { qrToken } })
      if (!locRecord) return fail('Emplacement introuvable', 404)
      hotelId = locRecord.hotelId
    }
  }

  if (!hotelId || hotelId.trim().length === 0) {
    return fail('hotelId ou qrToken requis', 400)
  }

  // Filtre "availableAt contient loc" — SQLite ne supporte pas contains
  // mode insensible à la casse nativement, mais le champ est une chaîne
  // simple ("room,restaurant,pool"), donc contains basique suffit.
  const items = await db.hotelMenuItem.findMany({
    where: {
      hotelId: hotelId.trim(),
      isAvailable: true,
      availableAt: { contains: loc },
    },
    orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
  })

  const serialized = items.map((it) => ({
    id: it.id,
    hotelId: it.hotelId,
    name: it.name,
    description: it.description,
    category: it.category,
    price: it.price,
    priceLabel: it.priceLabel,
    photoUrl: it.photoUrl,
    availableAt: it.availableAt,
    isAvailable: it.isAvailable,
    isFeatured: it.isFeatured,
    prepTime: it.prepTime,
    sortOrder: it.sortOrder,
  }))

  return ok({ items: serialized, count: serialized.length })
}
