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
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_LOCS = new Set(['room', 'restaurant', 'pool', 'bar', 'spa'])

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const loc = url.searchParams.get('loc')

  // Si loc est fourni mais invalide, on retourne une erreur.
  // Si loc n'est PAS fourni (dashboard), on retourne TOUS les items.
  if (loc && !VALID_LOCS.has(loc)) {
    return fail('loc invalide (room | restaurant | pool | bar | spa)', 400)
  }

  // hotelId peut venir directement (?hotelId=xxx) ou via ?qrToken=xxx
  // (on cherche la HotelLocation puis on extrait hotelId), ou via la session
  // hotelier (requireHotelStaff — dashboard).
  let hotelId = url.searchParams.get('hotelId')
  if (!hotelId) {
    const qrToken = url.searchParams.get('qrToken')
    if (qrToken) {
      const locRecord = await db.hotelLocation.findUnique({ where: { qrToken } })
      if (!locRecord) return fail('Emplacement introuvable', 404)
      hotelId = locRecord.hotelId
    } else {
      // Dashboard : extract hotelId from session
      const ctx = await requireHotelStaff(req)
      if (!ctx) return unauthorized()
      hotelId = ctx.hotelId
    }
  }

  if (!hotelId || hotelId.trim().length === 0) {
    return fail('hotelId ou qrToken requis', 400)
  }

  // Construction du where :
  // - PWA client (loc fourni) : filtre par availableAt contient loc + isAvailable true
  // - Dashboard (pas de loc) : retourne TOUS les items (même indisponibles)
  const where: { hotelId: string; isAvailable?: boolean; availableAt?: { contains: string } } = {
    hotelId: hotelId.trim(),
  }
  if (loc) {
    where.isAvailable = true
    where.availableAt = { contains: loc }
  }

  const items = await db.hotelMenuItem.findMany({
    where,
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
    dietTags: it.dietTags,
    sortOrder: it.sortOrder,
  }))

  return ok({ items: serialized, count: serialized.length })
}

// ---------------------------------------------------------------
// POST — créer un nouvel item de menu (dashboard hotelier)
// Body : { name, category, price, description?, priceLabel?, photoUrl?,
//          availableAt?, prepTime?, isFeatured? }
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }

  const b = body as {
    name?: string; category?: string; price?: number; description?: string;
    priceLabel?: string; photoUrl?: string; availableAt?: string;
    prepTime?: number; isFeatured?: boolean; dietTags?: string[];
  }

  if (typeof b.name !== 'string' || b.name.trim().length < 2) return fail('Nom requis (min. 2 caractères)', 400)
  if (typeof b.category !== 'string' || b.category.trim().length === 0) return fail('Catégorie requise', 400)
  if (typeof b.price !== 'number' || b.price < 0) return fail('Prix invalide', 400)

  const VALID_CATEGORIES = new Set(['breakfast', 'starter', 'main', 'dessert', 'drink', 'cocktail', 'snack'])
  if (!VALID_CATEGORIES.has(b.category)) return fail('Catégorie invalide', 400)

  const VALID_DIETS = new Set(['vegetarian', 'gluten-free', 'halal'])
  const dietTags = Array.isArray(b.dietTags)
    ? b.dietTags.filter((d): d is string => typeof d === 'string' && VALID_DIETS.has(d)).join(',')
    : ''

  const item = await db.hotelMenuItem.create({
    data: {
      hotelId,
      name: b.name.trim().slice(0, 100),
      description: b.description?.trim().slice(0, 500) || null,
      category: b.category,
      price: Math.round(b.price),
      priceLabel: b.priceLabel?.trim().slice(0, 30) || `${b.price.toLocaleString('fr-FR')} FCFA`,
      photoUrl: b.photoUrl?.trim().slice(0, 500) || null,
      availableAt: b.availableAt?.trim().slice(0, 100) || 'room,restaurant,pool',
      prepTime: typeof b.prepTime === 'number' ? b.prepTime : 15,
      isFeatured: !!b.isFeatured,
      dietTags,
      isAvailable: true,
    },
  })

  return ok({ item }, 201)
}
