// PATCH /api/city/health-providers/[id] — update
// DELETE /api/city/health-providers/[id] — delete

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Auto-crée la table si elle n'existe pas (même logique que route.ts)
async function ensureTableExists() {
  try {
    await db.cityHealthProvider.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityHealthProvider" ("id" TEXT NOT NULL PRIMARY KEY, "mairieId" TEXT, "name" TEXT NOT NULL, "type" TEXT NOT NULL, "specialty" TEXT, "phone" TEXT, "whatsapp" TEXT, "address" TEXT, "district" TEXT, "lat" REAL, "lng" REAL, "hours" TEXT, "isOnDuty" BOOLEAN NOT NULL DEFAULT false, "isPremium" BOOLEAN NOT NULL DEFAULT false, "description" TEXT, "status" TEXT NOT NULL DEFAULT 'active', "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL)`)
      console.log('[city-health-providers] Table créée automatiquement (depuis [id] route)')
    } catch {}
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureTableExists()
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
  await ensureTableExists()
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
