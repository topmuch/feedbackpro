// ============================================================
// /api/hotel/staff-auth
// ------------------------------------------------------------
// Hôtellerie Connectée — Authentification légère par PIN
//   pour la PWA employés /hotel-staff.
//
// POST  Body : { staffId, pin }
//   - Recherche HotelStaff par id (actif obligatoire).
//   - Compare le PIN saisi avec staff.pin (stocké en clair, 4 chiffres
//     — usage PWA légère, pas d'accès données sensibles côté PWA).
//   - Si staff.pin est null/empty : la PWA demande à l'hôtelier de
//     générer un PIN depuis le dashboard (PATCH /api/hotel/staff/[id]
//     regeneratePin=true). On renvoie 403 needPin.
//   - Sur succès : renvoie { id, name, role, hotelId } — le minimum
//     pour bootstrapper la session PWA + appeler /api/hotel/staff-tasks.
//
// Anti brute-force : 8 tentatives / minute / IP (limiteTaux).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { limiteTaux } from '@/lib/rate-limit'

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

export async function POST(req: NextRequest) {
  // Anti brute-force : 8 essais / min / IP (PIN à 4 chiffres = 10 000
  // combinaisons, on borne le débit d'essai pour rendre l'attaque
  // intenable même sans verrouillage par compte).
  const bloque = limiteTaux(req, 'hotel-staff-auth', { max: 8, fenetreMs: 60_000 })
  if (bloque) return bloque

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as { staffId?: unknown; pin?: unknown }
  const staffId = typeof b.staffId === 'string' ? b.staffId.trim() : ''
  const pin = typeof b.pin === 'string' ? b.pin.trim() : ''

  if (!staffId) return fail('staffId requis', 400)
  if (!/^\d{4}$/.test(pin)) return fail('PIN invalide (4 chiffres)', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: {
      id: true,
      hotelId: true,
      name: true,
      role: true,
      pin: true,
      active: true,
    },
  })

  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé. Contactez la direction.', 403)

  // PIN non configuré : on demande à l'hôtelier d'en générer un.
  if (!staff.pin || staff.pin.trim().length === 0) {
    return fail('Aucun PIN configuré pour cet employé. Demandez à la direction de générer un PIN.', 403, { needPin: true })
  }

  // Comparaison directe : PIN en clair (4 chiffres), usage PWA légère.
  if (pin !== staff.pin) {
    return fail('PIN incorrect', 401)
  }

  // Succès : on renvoie le minimum nécessaire pour la PWA.
  return ok({
    id: staff.id,
    name: staff.name,
    role: staff.role,
    roleLabel: ROLE_LABELS[staff.role] ?? staff.role,
    hotelId: staff.hotelId,
  })
}
