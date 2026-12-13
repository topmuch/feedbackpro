// ============================================================
// /api/hotel/minibar
// ------------------------------------------------------------
// Hôtellerie Connectée — Catalogue minibar en chambre
//
// GET    (guarded requireHotelStaff — dashboard)
//   Liste tous les produits minibar de l'hôtel.
//
// POST   (guarded requireHotelStaff — dashboard)
//   Body : { name, category?, price, description?, photoUrl?, sortOrder? }
//   - Crée un produit minibar.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = new Set(['drink', 'snack', 'alcohol', 'care'])

export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const items = await db.hotelMinibarItem.findMany({
    where: { hotelId },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    take: 100,
  })

  return ok({ items, count: items.length })
}

export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>

  if (typeof b.name !== 'string' || b.name.trim().length === 0) {
    return fail('name requis', 400)
  }

  const price =
    typeof b.price === 'number'
      ? Math.max(0, Math.round(b.price))
      : typeof b.price === 'string'
        ? Math.max(0, parseInt(b.price.replace(/[^\d]/g, ''), 10) || 0)
        : NaN
  if (Number.isNaN(price)) return fail('price invalide', 400)

  const str = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null

  const item = await db.hotelMinibarItem.create({
    data: {
      hotelId,
      name: b.name.trim().slice(0, 120),
      description: str(b.description, 500),
      category: typeof b.category === 'string' && VALID_CATEGORIES.has(b.category) ? b.category : 'drink',
      price,
      photoUrl: str(b.photoUrl, 1000),
      sortOrder: typeof b.sortOrder === 'number' ? Math.round(b.sortOrder) : 0,
    },
  })

  return ok({ item }, 201)
}
