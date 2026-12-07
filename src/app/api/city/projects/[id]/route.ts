// ============================================================
// /api/city/projects/[id]
// PATCH — mairie : met à jour un projet
// DELETE — mairie : supprime un projet
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_SECTORS = ['Voirie', 'Éclairage', 'Eau', 'Urbanisme', 'Transport', 'Environnement', 'Santé', 'Éducation', 'Culture', 'Sport', 'Autre']
const VALID_STATUSES = ['planned', 'ongoing', 'completed']

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as Record<string, unknown>

  const existing = await db.cityProject.findUnique({ where: { id } })
  if (!existing || (existing.mairieId !== ctx.mairieId && existing.mairieId !== null)) {
    return fail('Projet introuvable', 404)
  }

  const data: Record<string, unknown> = {}
  if (!existing.mairieId) data.mairieId = ctx.mairieId
  if (typeof b.title === 'string') data.title = b.title.trim().slice(0, 200)
  if (typeof b.description === 'string') data.description = b.description.trim().slice(0, 800) || null
  if (typeof b.sector === 'string' && VALID_SECTORS.includes(b.sector)) data.sector = b.sector
  if (typeof b.status === 'string' && VALID_STATUSES.includes(b.status)) data.status = b.status
  if (typeof b.progress === 'number') data.progress = Math.max(0, Math.min(100, Math.floor(b.progress)))
  if (typeof b.startDate === 'string') data.startDate = b.startDate ? new Date(b.startDate) : null
  if (typeof b.endDate === 'string') data.endDate = b.endDate ? new Date(b.endDate) : null
  if (typeof b.location === 'string') data.location = b.location.trim().slice(0, 200) || null
  if (typeof b.district === 'string') data.district = b.district.trim().slice(0, 60) || null
  if (typeof b.imageUrl === 'string') data.imageUrl = b.imageUrl.trim().slice(0, 500) || null
  if (typeof b.budget === 'number') data.budget = Math.max(0, Math.floor(b.budget))

  if (Object.keys(data).length === 0) {
    return fail('Aucun champ à mettre à jour', 400)
  }

  try {
    const project = await db.cityProject.update({ where: { id }, data })
    return ok({ project })
  } catch (err) {
    console.error('[city-projects] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const existing = await db.cityProject.findUnique({ where: { id } })
  if (!existing || (existing.mairieId !== ctx.mairieId && existing.mairieId !== null)) {
    return fail('Projet introuvable', 404)
  }

  try {
    await db.cityProject.delete({ where: { id } })
    return ok({ deleted: true })
  } catch (err) {
    console.error('[city-projects] DELETE error:', err)
    return fail('Erreur lors de la suppression', 500)
  }
}
