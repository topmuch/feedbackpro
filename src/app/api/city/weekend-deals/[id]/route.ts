// ============================================================
// /api/city/weekend-deals/[id]
// ------------------------------------------------------------
// PATCH — mairie : met à jour un bon plan.
// DELETE — mairie : supprime un bon plan.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = [
  'concert', 'festival', 'marche', 'exposition', 'sport',
  'famille', 'gastronomie', 'nightlife', 'culture', 'loisir',
]

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as Record<string, unknown>

  const existing = await db.cityWeekendDeal.findUnique({ where: { id } })
  if (!existing || (existing.mairieId !== ctx.mairieId && existing.mairieId !== null)) {
    return fail('Bon plan introuvable', 404)
  }

  const data: Record<string, unknown> = {}
  // Quand la mairie approuve un deal soumis par un citoyen (mairieId null),
  // on le "claim" en lui assignant le mairieId de la mairie connectée.
  if (!existing.mairieId) {
    data.mairieId = ctx.mairieId
  }
  if (typeof b.title === 'string') data.title = b.title.trim().slice(0, 200)
  if (typeof b.description === 'string') data.description = b.description.trim().slice(0, 800) || null
  if (typeof b.category === 'string' && VALID_CATEGORIES.includes(b.category)) data.category = b.category
  if (typeof b.eventDate === 'string') data.eventDate = new Date(b.eventDate)
  if (typeof b.endDate === 'string') data.endDate = b.endDate ? new Date(b.endDate) : null
  if (typeof b.location === 'string') data.location = b.location.trim().slice(0, 200) || null
  if (typeof b.district === 'string') data.district = b.district.trim().slice(0, 60) || null
  if (typeof b.city === 'string') data.city = b.city.trim().slice(0, 60) || null
  if (typeof b.lat === 'number') data.lat = b.lat
  if (typeof b.lng === 'number') data.lng = b.lng
  if (typeof b.price === 'number') data.price = Math.max(0, Math.floor(b.price))
  if (typeof b.priceLabel === 'string') data.priceLabel = b.priceLabel.trim().slice(0, 60) || null
  if (typeof b.imageUrl === 'string') data.imageUrl = b.imageUrl.trim().slice(0, 500) || null
  if (typeof b.organizerName === 'string') data.organizerName = b.organizerName.trim().slice(0, 80) || null
  if (typeof b.organizerPhone === 'string') data.organizerPhone = b.organizerPhone.trim().slice(0, 30) || null
  if (typeof b.website === 'string') data.website = b.website.trim().slice(0, 300) || null
  if (typeof b.isFeatured === 'boolean') data.isFeatured = b.isFeatured
  if (typeof b.status === 'string') data.status = b.status

  try {
    const deal = await db.cityWeekendDeal.update({ where: { id }, data })
    return ok({ deal })
  } catch (err) {
    console.error('[city-weekend-deals] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const existing = await db.cityWeekendDeal.findUnique({ where: { id } })
  if (!existing || (existing.mairieId !== ctx.mairieId && existing.mairieId !== null)) {
    return fail('Bon plan introuvable', 404)
  }

  try {
    await db.cityWeekendDeal.delete({ where: { id } })
    return ok({ deleted: true })
  } catch (err) {
    console.error('[city-weekend-deals] DELETE error:', err)
    return fail('Erreur lors de la suppression', 500)
  }
}
