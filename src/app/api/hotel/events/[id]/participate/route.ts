// ============================================================
// /api/hotel/events/[id]/participate
// ------------------------------------------------------------
// Hôtellerie Connectée — Participation client à un événement
//
// POST { qrToken, guestName? }
//   Route publique (PWA client via QR scan).
//   Bascule la participation du client (qrToken) à l'événement.
//   - Si pas encore participant → inscrit + incrémente le compteur
//   - Si déjà participant → désinscrit + décrémente le compteur
//   Retourne { isParticipating, participantCount }.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!id) return fail('id requis', 400)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as { qrToken?: unknown; guestName?: unknown }
  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) return fail('qrToken requis', 400)

  const qrToken = b.qrToken.trim()
  const event = await db.hotelEvent.findUnique({ where: { id } })
  if (!event) return fail('Événement introuvable', 404)
  if (!event.isActive) return fail('Événement inactif', 400)

  const existing = await db.hotelEventParticipation.findUnique({
    where: { eventId_qrToken: { eventId: id, qrToken } },
  })

  if (existing) {
    // Désinscription
    await db.hotelEventParticipation.delete({ where: { id: existing.id } })
    const updated = await db.hotelEvent.update({
      where: { id },
      data: { participantCount: Math.max(0, event.participantCount - 1) },
    })
    return ok({ isParticipating: false, participantCount: updated.participantCount })
  }

  // Inscription (vérifie capacité)
  if (event.participantCount >= event.capacity) return fail('Événement complet', 409)

  await db.hotelEventParticipation.create({
    data: {
      eventId: id,
      hotelId: event.hotelId,
      qrToken,
      guestName: typeof b.guestName === 'string' ? b.guestName : null,
    },
  })
  const updated = await db.hotelEvent.update({
    where: { id },
    data: { participantCount: event.participantCount + 1 },
  })
  return ok({ isParticipating: true, participantCount: updated.participantCount })
}
