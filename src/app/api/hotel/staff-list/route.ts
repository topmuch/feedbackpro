// ============================================================
// /api/hotel/staff-list
// ------------------------------------------------------------
// Hôtellerie Connectée — Liste PUBLIQUE du staff d'un hôtel
//
// Endpoint public (non guarded) pour la PWA employés /hotel-staff.
// On ne renvoie AUCUNE donnée sensible (pas de PIN, email, téléphone) :
// seulement { id, name, role } pour alimenter le dropdown de sélection
// du membre du staff sur l'écran de login par PIN.
//
// GET ?hotelId=<id>
//   → renvoie { staff: [{ id, name, role, roleLabel }] }, actifs
//     uniquement, triés par nom ASC.
//
// Garde-fou : si l'hôtel n'existe pas (aucun HotelStaff pour ce hotelId),
// on renvoie un tableau vide plutôt qu'une erreur 404 — l'écran de
// login affiche simplement « Aucun employé enregistré ».
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ROLE_LABELS: Record<string, string> = {
  hotelier: 'Hôtelier',
  receptionist: 'Réceptionniste',
  server: 'Serveur',
  barman: 'Barman',
  housekeeping: 'Gouvernance',
  concierge: 'Conciergerie',
  security: 'Sécurité',
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const hotelIdRaw = (url.searchParams.get('hotelId') ?? '').trim()

  if (!hotelIdRaw) {
    return ok({ staff: [], count: 0 })
  }

  // Limité à 200 enregistrements (un hôtel n'a pas 500 employés).
  const staff = await db.hotelStaff.findMany({
    where: { hotelId: hotelIdRaw, active: true },
    orderBy: { name: 'asc' },
    take: 200,
    select: {
      id: true,
      name: true,
      role: true,
    },
  })

  return ok({
    staff: staff.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      roleLabel: ROLE_LABELS[s.role] ?? s.role,
    })),
    count: staff.length,
  })
}
