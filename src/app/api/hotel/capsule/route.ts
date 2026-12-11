// ============================================================
// /api/hotel/capsule
// ------------------------------------------------------------
// Hôtellerie Connectée — Capsule temporelle
//   Message laissé par un client pour le prochain occupant
//   de la même chambre.
//
// GET  (PUBLIC — PWA client via QR scan)
//   ?qrToken=<token>
//   - Résout HotelLocation par qrToken → dérive hotelId + roomRef
//     (roomRef = location.ref).
//   - Renvoie le plus récent des capsules NON LUS pour cette chambre
//     (roomRef). Si trouvé, le marque comme lu (isRead=true, readAt=now()).
//   - Réponse : { capsule: {...} | null, capsules: [] }
//
// GET  (GUARDED — dashboard)
//   ?hotelId=<id>
//   - Liste TOUS les capsules de l'hôtel (take 100), tri createdAt DESC.
//   - Réponse : { capsule: null, capsules: [...] }
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, message, guestName?, audioUrl?, mood? }
//   - Résout HotelLocation par qrToken → dérive hotelId + roomRef.
//   - Crée le capsule (mood par défaut "positive").
//   - Retourne { capsule } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_MOODS = new Set([
  'positive',
  'neutral',
  'romantic',
  'family',
  'business',
  'celebration',
])

function serializeCapsule(c: {
  id: string
  hotelId: string
  locationId: string | null
  qrToken: string | null
  roomRef: string
  guestName: string | null
  message: string
  audioUrl: string | null
  mood: string
  isRead: boolean
  readBy: string | null
  readAt: Date | null
  expiresAt: Date | null
  createdAt: Date
}) {
  return {
    id: c.id,
    hotelId: c.hotelId,
    locationId: c.locationId,
    qrToken: c.qrToken,
    roomRef: c.roomRef,
    guestName: c.guestName,
    message: c.message,
    audioUrl: c.audioUrl,
    mood: c.mood,
    isRead: c.isRead,
    readBy: c.readBy,
    readAt: c.readAt ? c.readAt.toISOString() : null,
    expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — capsule non lu pour le client (PUBLIC)
//      ou liste complète pour le dashboard (GUARDED)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')
  const hotelIdParam = url.searchParams.get('hotelId')

  // ---- Branche dashboard (guarded) : liste tous les capsules ----
  // Déclenchée si ?hotelId est fourni OU si aucun qrToken (session staff
  // suffisante — l'hôtel est dérivé de la session).
  if (hotelIdParam || !qrToken) {
    const ctx = await requireHotelStaff(req)
    if (!ctx) return unauthorized()
    const { hotelId } = ctx

    const capsules = await db.hotelTimeCapsule.findMany({
      where: { hotelId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    return ok({
      capsule: null,
      capsules: capsules.map(serializeCapsule),
      count: capsules.length,
    })
  }

  // ---- Branche PWA (public) : capsule non lu pour la chambre ----
  if (!qrToken || qrToken.trim().length === 0) {
    return fail('qrToken requis (ou hotelId pour le dashboard)', 400)
  }

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  // Plus récent capsule non lu pour cette chambre (roomRef = location.ref)
  const capsule = await db.hotelTimeCapsule.findFirst({
    where: {
      hotelId: location.hotelId,
      roomRef: location.ref,
      isRead: false,
    },
    orderBy: { createdAt: 'desc' },
  })

  if (capsule) {
    // Marquer comme lu (readBy = "guest" — pas d'identité client persistée)
    await db.hotelTimeCapsule.update({
      where: { id: capsule.id },
      data: {
        isRead: true,
        readAt: new Date(),
        readBy: 'guest',
      },
    })
  }

  return ok({
    capsule: capsule ? serializeCapsule(capsule) : null,
    capsules: [],
  })
}

// ---------------------------------------------------------------
// POST — créer un capsule (PUBLIC)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrToken?: string
    message?: unknown
    guestName?: unknown
    audioUrl?: unknown
    mood?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  if (
    typeof b.message !== 'string' ||
    b.message.trim().length === 0
  ) {
    return fail('message requis', 400)
  }
  const message = b.message.trim().slice(0, 5000)

  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const audioUrl =
    typeof b.audioUrl === 'string' && b.audioUrl.trim().length > 0
      ? b.audioUrl.trim().slice(0, 2000)
      : null
  const mood =
    typeof b.mood === 'string' && VALID_MOODS.has(b.mood)
      ? b.mood
      : 'positive'

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const capsule = await db.hotelTimeCapsule.create({
    data: {
      hotelId: location.hotelId,
      locationId: location.id,
      qrToken: location.qrToken,
      roomRef: location.ref,
      guestName,
      message,
      audioUrl,
      mood,
      isRead: false,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 jours
    },
  })

  return ok({ capsule: serializeCapsule(capsule) }, 201)
}
