// ============================================================
// /api/hotel/staff/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Gestion d'un membre du staff
//
// PATCH  (guarded requireHotelStaff)
//   Body : { name?, role?, phone?, active?, regeneratePin? }
//   - Met à jour les champs fournis (tous optionnels).
//   - active=false → suspend ; active=true → réactive.
//   - regeneratePin=true → nouveau PIN à 4 chiffres.
//
// DELETE  (guarded requireHotelStaff)
//   - Supprime définitivement le membre du staff.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_ROLES = new Set([
  'hotelier',
  'receptionist',
  'server',
  'barman',
  'housekeeping',
  'concierge',
  'security',
])

/** Génère un PIN à 4 chiffres (1000-9999). */
function genPin(): string {
  return String(1000 + Math.floor(Math.random() * 9000))
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelStaff.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Membre du staff introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const data: Record<string, unknown> = {}

  if (body?.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      return fail('name invalide', 400)
    }
    data.name = body.name.trim().slice(0, 120)
  }

  if (body?.role !== undefined) {
    if (typeof body.role !== 'string' || !VALID_ROLES.has(body.role)) {
      return fail('Rôle invalide', 400)
    }
    data.role = body.role
  }

  if (body?.phone !== undefined) {
    data.phone =
      typeof body.phone === 'string' && body.phone.trim().length > 0
        ? body.phone.trim().slice(0, 30)
        : null
  }

  if (body?.active !== undefined) {
    if (typeof body.active !== 'boolean') return fail('active doit être un booléen', 400)
    data.active = body.active
  }

  if (body?.regeneratePin === true) {
    data.pin = genPin()
  }

  if (Object.keys(data).length === 0) {
    return fail('Rien à mettre à jour', 400)
  }

  const updated = await db.hotelStaff.update({ where: { id }, data })
  return ok({ staff: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelStaff.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Membre du staff introuvable', 404)

  await db.hotelStaff.delete({ where: { id } })
  return ok({ deleted: id })
}
