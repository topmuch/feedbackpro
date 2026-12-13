// ============================================================
// /api/hotel/locations/[id]/pin
// ------------------------------------------------------------
// Hôtellerie Connectée — Code PIN dynamique de chambre
//
// Barrière de sécurité #1 : pour qu'un client puisse porter une
// commande sur sa chambre (paymentMode='room'), la réception doit
// avoir activé un PIN 4 chiffres au check-in. Le client saisit ce
// PIN sur le PWA — il est validé côté API lors du POST /orders.
//
// POST   (guarded requireHotelStaff)
//   Active le PIN sur l'emplacement :
//   • Génère un PIN 4 chiffres aléatoire.
//   • roomPin = "<4 digits>", roomPinActivatedAt = now().
//   • status = 'occupied'.
//   Retourne { pin: "4829" }.
//
// DELETE (guarded requireHotelStaff)
//   Libère le PIN (check-out) :
//   • roomPin = null, roomPinActivatedAt = null.
//   • status = 'vacant'.
//   Retourne { released: true }.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Génère un PIN 4 chiffres aléatoire (1000..9999). */
function genPin(): string {
  return Math.floor(1000 + Math.random() * 9000).toString()
}

// ---------------------------------------------------------------
// POST — Activer le PIN
// ---------------------------------------------------------------
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  // Scope par hotelId pour éviter qu'un hôtelier n'active un PIN sur
  // la chambre d'un autre hôtel.
  const existing = await db.hotelLocation.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Emplacement introuvable', 404)

  // Le PIN n'est pertinent que pour les chambres (loc='room').
  // On l'autorise tout de même sur les autres loc au cas où l'hôtelier
  // voudrait sécuriser un transat VIP — mais le check /orders ne
  // s'applique qu'aux chambres (paymentMode='room').
  const pin = genPin()
  await db.hotelLocation.update({
    where: { id },
    data: {
      roomPin: pin,
      roomPinActivatedAt: new Date(),
      status: 'occupied',
    },
  })

  return ok({ pin })
}

// ---------------------------------------------------------------
// DELETE — Libérer le PIN (check-out)
// ---------------------------------------------------------------
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelLocation.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Emplacement introuvable', 404)

  await db.hotelLocation.update({
    where: { id },
    data: {
      roomPin: null,
      roomPinActivatedAt: null,
      status: 'vacant',
    },
  })

  return ok({ released: true })
}
