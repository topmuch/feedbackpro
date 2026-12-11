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
  if (!['pending', 'in_progress', 'resolved'].includes(status)) {
    return fail('Statut invalide', 400)
  }

  const data: Record<string, unknown> = { status }
  if (status === 'resolved') data.resolvedAt = new Date()

  const updated = await db.hotelServiceRequest.update({ where: { id }, data })
  return ok({ request: updated })
}
