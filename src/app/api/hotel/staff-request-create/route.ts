// ============================================================
// /api/hotel/staff-request-create
// ------------------------------------------------------------
// Hôtellerie Connectée — PWA employés : création d'une demande
//   service DEPUIS la PWA staff (sans qrToken, sans cookie NextAuth).
//
// Cas d'usage : bouton "Besoin de pièce" du module Maintenance qui
//   crée une demande type='other' avec details="Besoin de pièce
//   pour: [ticket ref]" pour signaler qu'un incident nécessite une
//   pièce / intervention externe.
//
// POST  Body : { staffId, type, details, loc?, locRef?, guestName? }
//   - staffId  : id du HotelStaff (résolu depuis la session PWA).
//   - type     : type de demande (cf. HotelServiceRequest.type).
//   - details  : description libre.
//   - loc/locRef/guestName : optionnels (contexte libre).
//
// Sécurité :
//   - Rate limit 20 créations / min / IP.
//   - Le staff doit être actif.
//   - hotelId dérivé du staff.
//
// Réponse : { ok, request: { id, requestRef, type, status } } (201)
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { limiteTaux } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_PER_MIN = 20

const VALID_TYPES = new Set([
  'housekeeping',
  'spa',
  'restaurant_booking',
  'concierge',
  'wakeup',
  'laundry',
  'dnd',
  'dnd_off',
  'late_checkout',
  'luggage',
  'taxi_transfer',
  'transfer',
  'minibar_restock',
  'partner_booking',
  'other',
])

function genRequestRef(): string {
  return 'DEM-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

export async function POST(req: NextRequest) {
  const bloque = limiteTaux(req, 'hotel-staff-request-create', {
    max: MAX_PER_MIN,
    fenetreMs: 60_000,
  })
  if (bloque) return bloque

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    staffId?: unknown
    type?: unknown
    details?: unknown
    loc?: unknown
    locRef?: unknown
    guestName?: unknown
  }

  const staffId = typeof b.staffId === 'string' ? b.staffId.trim() : ''
  const type = typeof b.type === 'string' ? b.type.trim() : ''
  const details =
    typeof b.details === 'string' ? b.details.trim().slice(0, 1000) : ''

  if (!staffId) return fail('staffId requis', 400)
  if (!type || !VALID_TYPES.has(type)) return fail('type invalide', 400)
  if (!details) return fail('details requis', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true, active: true },
  })
  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé', 403)

  const loc =
    typeof b.loc === 'string' && b.loc.trim().length > 0
      ? b.loc.trim().slice(0, 30)
      : null
  const locRef =
    typeof b.locRef === 'string' && b.locRef.trim().length > 0
      ? b.locRef.trim().slice(0, 60)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : staff.name

  const requestRef = genRequestRef()
  const created = await db.hotelServiceRequest.create({
    data: {
      hotelId: staff.hotelId,
      qrToken: null,
      locationId: null,
      requestRef,
      type,
      loc,
      locRef,
      guestName,
      guestPhone: null,
      details,
      preferredTime: null,
      status: 'pending',
      assignedTo: null,
    },
  })

  return ok(
    {
      request: {
        id: created.id,
        requestRef: created.requestRef,
        type: created.type,
        status: created.status,
      },
    },
    201,
  )
}
