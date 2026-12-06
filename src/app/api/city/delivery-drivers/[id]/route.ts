// ============================================================
// /api/city/delivery-drivers/[id]
// ------------------------------------------------------------
// PATCH — mairie : approuve / rejette un livreur.
//        Body: { status: 'approved' | 'rejected', rating?, totalDeliveries? }
// DELETE — mairie : supprime un livreur.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = ['approved', 'rejected', 'pending']

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as { status?: string; rating?: number; totalDeliveries?: number }

  const existing = await db.cityDeliveryDriver.findUnique({ where: { id } })
  if (!existing || existing.mairieId !== ctx.mairieId) {
    return fail('Livreur introuvable', 404)
  }

  const data: Record<string, unknown> = {}
  if (b.status && VALID_STATUSES.includes(b.status)) {
    data.status = b.status
    if (b.status === 'approved') {
      data.approvedBy = ctx.user.id
      data.approvedAt = new Date()
    }
  }
  if (typeof b.rating === 'number') data.rating = Math.max(0, Math.min(5, b.rating))
  if (typeof b.totalDeliveries === 'number') data.totalDeliveries = Math.max(0, Math.floor(b.totalDeliveries))

  if (Object.keys(data).length === 0) {
    return fail('Aucun champ à mettre à jour', 400)
  }

  try {
    const driver = await db.cityDeliveryDriver.update({ where: { id }, data })
    return ok({ driver })
  } catch (err) {
    console.error('[city-delivery-drivers] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const existing = await db.cityDeliveryDriver.findUnique({ where: { id } })
  if (!existing || existing.mairieId !== ctx.mairieId) {
    return fail('Livreur introuvable', 404)
  }

  try {
    await db.cityDeliveryDriver.delete({ where: { id } })
    return ok({ deleted: true })
  } catch (err) {
    console.error('[city-delivery-drivers] DELETE error:', err)
    return fail('Erreur lors de la suppression', 500)
  }
}
