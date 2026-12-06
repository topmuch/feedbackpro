// ============================================================
// /api/city/party-hall-bookings/[id]
// ------------------------------------------------------------
// PATCH — mairie : approuve / rejette / annule une réservation.
//        Body: { status: 'approved' | 'rejected' | 'cancelled' }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = ['approved', 'rejected', 'cancelled']

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as { status?: string }

  if (!b.status || !VALID_STATUSES.includes(b.status)) {
    return fail(`Statut invalide (${VALID_STATUSES.join(', ')})`, 400)
  }

  const existing = await db.cityPartyHallBooking.findUnique({ where: { id } })
  if (!existing || (existing.mairieId !== ctx.mairieId && existing.mairieId !== null)) {
    return fail('Réservation introuvable', 404)
  }

  try {
    const booking = await db.cityPartyHallBooking.update({
      where: { id },
      data: {
        status: b.status,
        reviewedBy: ctx.user.id,
        reviewedAt: new Date(),
      },
    })
    return ok({ booking })
  } catch (err) {
    console.error('[city-party-hall-bookings] PATCH error:', err)
    return fail('Erreur lors de la mise à jour', 500)
  }
}
