// ============================================================
// /api/hotel/alerts/[id] — PATCH statut (guarded requireHotelStaff)
//   Body : { status: "acknowledged" | "done" }
//   new → acknowledged (équipe a vu) → done (traité)
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = new Set(['new', 'acknowledged', 'done'])

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelAlert.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Alerte introuvable', 404)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload invalide', 400) }
  const b = body as { status?: string }

  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail('Statut invalide (new | acknowledged | done)', 400)
  }

  const updated = await db.hotelAlert.update({
    where: { id },
    data: {
      status: b.status,
      doneAt: b.status === 'done' ? new Date() : null,
    },
  })

  return ok({ alert: { id: updated.id, status: updated.status, alertRef: updated.alertRef } })
}
