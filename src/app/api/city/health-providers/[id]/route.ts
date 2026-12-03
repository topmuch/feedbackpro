// PATCH /api/city/health-providers/[id] — update
// DELETE /api/city/health-providers/[id] — delete

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  if (!id) return fail('ID manquant', 400)

  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as Record<string, unknown>
  const data: Record<string, unknown> = {}

  const fields = ['name', 'type', 'specialty', 'phone', 'whatsapp', 'address', 'district', 'hours', 'description', 'status']
  for (const f of fields) {
    if (typeof b[f] === 'string') data[f] = (b[f] as string).trim().slice(0, 300) || null
  }
  if (typeof b.lat === 'number') data.lat = b.lat
  if (typeof b.lng === 'number') data.lng = b.lng
  if (typeof b.isOnDuty === 'boolean') data.isOnDuty = b.isOnDuty
  if (typeof b.isPremium === 'boolean') data.isPremium = b.isPremium

  if (Object.keys(data).length === 0) return fail('Aucun champ à mettre à jour', 400)

  const existing = await db.cityHealthProvider.findFirst({
    where: { id, OR: [{ mairieId: ctx.mairieId }, { mairieId: null }] },
  })
  if (!existing) return fail('Établissement de santé introuvable', 404)

  const updated = await db.cityHealthProvider.update({ where: { id }, data })
  return ok({ provider: updated })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  if (!id) return fail('ID manquant', 400)

  const existing = await db.cityHealthProvider.findFirst({
    where: { id, OR: [{ mairieId: ctx.mairieId }, { mairieId: null }] },
  })
  if (!existing) return fail('Établissement de santé introuvable', 404)

  await db.cityHealthProvider.delete({ where: { id } })
  return ok({ deleted: true })
}
