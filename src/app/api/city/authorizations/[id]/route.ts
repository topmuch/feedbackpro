import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// PATCH — mairie approuve/rejette + génère PDF permit
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  if (!id) return fail('ID manquant', 400)

  const body = await req.json().catch(() => null)
  if (!body) return fail('Body invalide', 400)

  const b = body as { status?: string; paidAt?: boolean }

  if (!b.status || !['approved', 'rejected'].includes(b.status)) {
    return fail('Status invalide (approved/rejected)', 400)
  }

  try {
    const existing = await db.cityAuthorization.findFirst({
      where: { id, OR: [{ mairieId: ctx.mairieId }, { mairieId: null }] },
    })
    if (!existing) return fail('Demande introuvable', 404)

    const data: Record<string, unknown> = {
      status: b.status,
      reviewedBy: ctx.user.id,
      reviewedAt: new Date(),
    }
    if (b.paidAt) data.paidAt = new Date()

    // Si approuvé + payé → génère URL du permit
    if (b.status === 'approved' && (existing.paidAt || b.paidAt)) {
      data.permitUrl = `/api/city/authorizations/${id}/permit`
    }

    const updated = await db.cityAuthorization.update({ where: { id }, data })
    return ok({ authorization: updated })
  } catch (err) {
    console.error('[city-authorizations] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}
