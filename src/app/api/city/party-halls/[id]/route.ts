// ============================================================
// /api/city/party-halls/[id]
// ------------------------------------------------------------
// PATCH — mairie : met à jour une salle.
// DELETE — mairie : supprime une salle.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as Record<string, unknown>

  const existing = await db.cityPartyHall.findUnique({ where: { id } })
  if (!existing || existing.mairieId !== ctx.mairieId) {
    return fail('Salle introuvable', 404)
  }

  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string') data.name = b.name.trim().slice(0, 120)
  if (typeof b.description === 'string') data.description = b.description.trim().slice(0, 800) || null
  if (typeof b.capacity === 'number') data.capacity = Math.max(1, Math.floor(b.capacity))
  if (typeof b.pricePerDay === 'number') data.pricePerDay = Math.max(0, Math.floor(b.pricePerDay))
  if (typeof b.pricePerHour === 'number') data.pricePerHour = Math.max(0, Math.floor(b.pricePerHour))
  if (typeof b.address === 'string') data.address = b.address.trim().slice(0, 200) || null
  if (typeof b.district === 'string') data.district = b.district.trim().slice(0, 60) || null
  if (typeof b.city === 'string') data.city = b.city.trim().slice(0, 60) || null
  if (typeof b.lat === 'number') data.lat = b.lat
  if (typeof b.lng === 'number') data.lng = b.lng
  if (typeof b.photos === 'string') data.photos = b.photos.trim().slice(0, 1000) || null
  if (typeof b.amenities === 'string') data.amenities = b.amenities.trim().slice(0, 300) || null
  if (typeof b.contactPhone === 'string') data.contactPhone = b.contactPhone.trim().slice(0, 30) || null
  if (typeof b.available === 'boolean') data.available = b.available
  if (typeof b.status === 'string') data.status = b.status

  try {
    const hall = await db.cityPartyHall.update({ where: { id }, data })
    return ok({ hall })
  } catch (err) {
    console.error('[city-party-halls] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const existing = await db.cityPartyHall.findUnique({ where: { id } })
  if (!existing || existing.mairieId !== ctx.mairieId) {
    return fail('Salle introuvable', 404)
  }

  try {
    await db.cityPartyHall.delete({ where: { id } })
    return ok({ deleted: true })
  } catch (err) {
    console.error('[city-party-halls] DELETE error:', err)
    return fail('Erreur lors de la suppression', 500)
  }
}
