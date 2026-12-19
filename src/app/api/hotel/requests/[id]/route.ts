import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelServiceRequest.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Demande introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const status = body?.status
  const assignedTo = body?.assignedTo

  const hasStatus = status !== undefined
  const hasAssigned = assignedTo !== undefined

  if (!hasStatus && !hasAssigned) {
    return fail('Rien à mettre à jour (status ou assignedTo requis)', 400)
  }

  const data: Record<string, unknown> = {}

  if (hasStatus) {
    if (!['pending', 'in_progress', 'resolved'].includes(status)) {
      return fail('Statut invalide', 400)
    }
    data.status = status
    if (status === 'resolved') data.resolvedAt = new Date()
    // Statut repassé en cours → efface la résolution
    if (status !== 'resolved') data.resolvedAt = null
  }

  if (hasAssigned) {
    if (assignedTo !== null && (typeof assignedTo !== 'string' || assignedTo.trim().length === 0)) {
      return fail('assignedTo invalide', 400)
    }
    data.assignedTo = assignedTo === null ? null : assignedTo.trim().slice(0, 120)
  }

  const updated = await db.hotelServiceRequest.update({ where: { id }, data })
  return ok({ request: updated })
}

// DELETE — suppression définitive d'une demande (tenant isolation)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelServiceRequest.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Demande introuvable', 404)

  await db.hotelServiceRequest.delete({ where: { id } })
  return ok({ deleted: true, id })
}
