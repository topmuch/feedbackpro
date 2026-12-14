// ============================================================
// /api/hotel/staff-by-id
// ------------------------------------------------------------
// Route PUBLIQUE — résout un staffId en hotelId + nom + rôle.
// Utilisé par la PWA staff quand le QR code contient ?staffId=<id>
// (au lieu de ?hotelId=<id>). Permet à la PWA de lister le staff
// du bon hôtel et de pré-sélectionner l'employé.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id || id.trim().length === 0) return fail('id requis', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: id.trim() },
    select: { id: true, name: true, role: true, hotelId: true, active: true },
  })
  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Employé inactif', 403)

  return ok({
    id: staff.id,
    name: staff.name,
    role: staff.role,
    hotelId: staff.hotelId,
  })
}
