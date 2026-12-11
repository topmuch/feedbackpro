// ============================================================
// /api/hotel/upsell/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Acceptation / refus d'une offre upsell
//   par le client PWA (sans authentification).
//
// PATCH  (PUBLIC — PWA client)
//   Body : { status: "accepted" | "rejected", qrToken? }
//   - Si l'offre n'existe pas → 404.
//   - Si l'offre a un targetQrToken et que qrToken est fourni,
//     on vérifie la correspondance (sinon 403).
//   - Si l'offre est déjà accepted/rejected/expired → 409
//     (on ne peut plus changer d'avis).
//   - Si status === "accepted" et que l'offre a expiré
//     (expiresAt dans le passé) → 410.
//   - Si status === "accepted", on pose acceptedAt = now().
//   - Retourne { offer } (200).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_PATCH_STATUSES = new Set(['accepted', 'rejected'])

function serializeOffer(o: {
  id: string
  hotelId: string
  type: string
  title: string
  description: string | null
  originalPrice: number | null
  offerPrice: number
  roomFrom: string | null
  roomTo: string | null
  targetQrToken: string | null
  guestName: string | null
  status: string
  sentAt: Date | null
  acceptedAt: Date | null
  expiresAt: Date | null
  createdAt: Date
}) {
  return {
    id: o.id,
    hotelId: o.hotelId,
    type: o.type,
    title: o.title,
    description: o.description,
    originalPrice: o.originalPrice,
    offerPrice: o.offerPrice,
    roomFrom: o.roomFrom,
    roomTo: o.roomTo,
    targetQrToken: o.targetQrToken,
    guestName: o.guestName,
    status: o.status,
    sentAt: o.sentAt ? o.sentAt.toISOString() : null,
    acceptedAt: o.acceptedAt ? o.acceptedAt.toISOString() : null,
    expiresAt: o.expiresAt ? o.expiresAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    status?: unknown
    qrToken?: unknown
  }

  if (
    typeof b.status !== 'string' ||
    !VALID_PATCH_STATUSES.has(b.status)
  ) {
    return fail('status invalide (accepted | rejected)', 400)
  }

  const qrToken =
    typeof b.qrToken === 'string' && b.qrToken.trim().length > 0
      ? b.qrToken.trim()
      : null

  const offer = await db.hotelUpsellOffer.findUnique({ where: { id } })
  if (!offer) {
    return fail('Offre introuvable', 404)
  }

  // Vérification du ciblage : si l'offre vise un qrToken précis et que
  // le client en fournit un, ils doivent correspondre.
  if (
    offer.targetQrToken &&
    qrToken &&
    offer.targetQrToken !== qrToken
  ) {
    return fail('Cette offre ne vous est pas destinée', 403)
  }

  // On ne peut pas changer d'avis sur une offre déjà terminée.
  if (offer.status === 'accepted' || offer.status === 'rejected') {
    return fail(
      `Offre déjà "${offer.status}" — action impossible`,
      409,
    )
  }
  if (offer.status === 'expired') {
    return fail('Offre expirée', 410)
  }

  // Expiration temporelle : si accepted sur une offre expirée → 410
  if (
    b.status === 'accepted' &&
    offer.expiresAt &&
    offer.expiresAt.getTime() < Date.now()
  ) {
    // On marque l'offre comme expirée en BDD pour cohérence future.
    await db.hotelUpsellOffer.update({
      where: { id },
      data: { status: 'expired' },
    })
    return fail('Offre expirée — impossible d\'accepter', 410)
  }

  const data: { status: string; acceptedAt?: Date } = { status: b.status }
  if (b.status === 'accepted') {
    data.acceptedAt = new Date()
  }

  const updated = await db.hotelUpsellOffer.update({
    where: { id },
    data,
  })

  return ok({ offer: serializeOffer(updated) })
}
