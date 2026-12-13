// ============================================================
// /api/hotel/minibar/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Gestion d'un produit minibar
//
// PATCH  (guarded requireHotelStaff)
//   Body : { name?, category?, price?, description?, photoUrl?,
//            isAvailable?, sortOrder? }
//
// DELETE (guarded requireHotelStaff)
//   - Supprime définitivement le produit.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = new Set(['drink', 'snack', 'alcohol', 'care'])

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

  const existing = await db.hotelMinibarItem.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Produit minibar introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>
  const data: Record<string, unknown> = {}

  if (b.name !== undefined) {
    if (typeof b.name !== 'string' || b.name.trim().length === 0) return fail('name invalide', 400)
    data.name = b.name.trim().slice(0, 120)
  }
  if (b.category !== undefined) {
    if (typeof b.category !== 'string' || !VALID_CATEGORIES.has(b.category)) {
      return fail('Catégorie invalide', 400)
    }
    data.category = b.category
  }
  if (b.price !== undefined) {
    const price =
      typeof b.price === 'number'
        ? Math.max(0, Math.round(b.price))
        : typeof b.price === 'string'
          ? Math.max(0, parseInt(String(b.price).replace(/[^\d]/g, ''), 10) || 0)
          : NaN
    if (Number.isNaN(price)) return fail('price invalide', 400)
    data.price = price
  }
  const description = str(b.description, 500)
  if (description !== undefined) data.description = description
  const photoUrl = str(b.photoUrl, 1000)
  if (photoUrl !== undefined) data.photoUrl = photoUrl
  if (b.isAvailable !== undefined) data.isAvailable = b.isAvailable === true
  if (b.sortOrder !== undefined) {
    if (typeof b.sortOrder !== 'number') return fail('sortOrder invalide', 400)
    data.sortOrder = Math.round(b.sortOrder)
  }

  if (Object.keys(data).length === 0) {
    return fail('Rien à mettre à jour', 400)
  }

  const updated = await db.hotelMinibarItem.update({ where: { id }, data })
  return ok({ item: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelMinibarItem.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Produit minibar introuvable', 404)

  await db.hotelMinibarItem.delete({ where: { id } })
  return ok({ deleted: id })
}
