// ============================================================
// /api/hotel/feedback
// ------------------------------------------------------------
// Hôtellerie Connectée — Feedback / Avis clients
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les feedbacks de l'hôtel, triés par createdAt DESC, take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, stars: 1-5, tags?, comment?, guestName?,
//            guestPhone?, roomNumber? }
//   - Résout HotelLocation par qrToken → dérive hotelId.
//   - tags stockés en JSON.
//   - Si stars >= 4, on inclut googleReviewUrl (depuis Hotel) dans la
//     réponse pour que le client puisse être redirigé vers Google Avis.
//   - Retourne { feedback, googleReviewUrl? } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serializeFeedback(f: {
  id: string
  hotelId: string
  qrToken: string | null
  locationId: string | null
  guestName: string | null
  guestPhone: string | null
  roomNumber: string | null
  stars: number
  tags: string | null
  categoryRatings: string | null
  comment: string | null
  callbackRequested: boolean
  googleReviewSubmitted: boolean
  status: string
  createdAt: Date
  updatedAt: Date
}) {
  let tagsParsed: unknown = []
  try {
    tagsParsed = JSON.parse(f.tags ?? '[]')
  } catch {
    tagsParsed = []
  }
  return {
    id: f.id,
    hotelId: f.hotelId,
    qrToken: f.qrToken,
    locationId: f.locationId,
    guestName: f.guestName,
    guestPhone: f.guestPhone,
    roomNumber: f.roomNumber,
    stars: f.stars,
    tags: tagsParsed,
    categoryRatings: f.categoryRatings,
    comment: f.comment,
    callbackRequested: f.callbackRequested,
    googleReviewSubmitted: f.googleReviewSubmitted,
    status: f.status,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des feedbacks (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const feedbacks = await db.hotelFeedback.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    feedbacks: feedbacks.map(serializeFeedback),
    count: feedbacks.length,
  })
}

// ---------------------------------------------------------------
// POST — laisser un feedback (PUBLIC)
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
    stars?: unknown
    tags?: unknown
    categoryRatings?: unknown
    comment?: unknown
    guestName?: unknown
    guestPhone?: unknown
    roomNumber?: unknown
    callbackRequested?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  const stars =
    typeof b.stars === 'number'
      ? Math.floor(b.stars)
      : typeof b.stars === 'string'
        ? parseInt(String(b.stars).replace(/[^\d]/g, ''), 10)
        : NaN
  if (Number.isNaN(stars) || stars < 1 || stars > 5) {
    return fail('stars invalide (1-5)', 400)
  }

  // tags : tableau de chaînes non vides (max 20 tags, max 40 chars chacun)
  let tags: string[] = []
  if (Array.isArray(b.tags)) {
    tags = b.tags
      .filter(
        (t) => typeof t === 'string' && t.trim().length > 0,
      )
      .map((t) => (t as string).trim().slice(0, 40))
      .slice(0, 20)
  }

  const comment =
    typeof b.comment === 'string' && b.comment.trim().length > 0
      ? b.comment.trim().slice(0, 2000)
      : null

  // Boucle Qualité — notes par critère (accueil, proprete, chambre, restauration)
  // Reçu en objet { critère: note 1-5 } → stocké en JSON.
  let categoryRatingsJson: string | null = null
  if (b.categoryRatings && typeof b.categoryRatings === 'object' && !Array.isArray(b.categoryRatings)) {
    const cr: Record<string, number> = {}
    for (const [k, v] of Object.entries(b.categoryRatings as Record<string, unknown>)) {
      const n = typeof v === 'number' ? Math.round(v) : typeof v === 'string' ? parseInt(v, 10) : NaN
      if (!Number.isNaN(n) && n >= 1 && n <= 5 && k.length <= 40) {
        cr[k] = n
      }
    }
    if (Object.keys(cr).length > 0) categoryRatingsJson = JSON.stringify(cr)
  }

  // Note basse : le client accepte d'être rappelé par la direction
  const callbackRequested = b.callbackRequested === true
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null
  const roomNumber =
    typeof b.roomNumber === 'string' && b.roomNumber.trim().length > 0
      ? b.roomNumber.trim().slice(0, 20)
      : null

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const feedback = await db.hotelFeedback.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      guestName,
      guestPhone,
      roomNumber,
      stars,
      tags: JSON.stringify(tags),
      categoryRatings: categoryRatingsJson,
      comment,
      callbackRequested,
      googleReviewSubmitted: false,
      status: 'active',
    },
  })

  // Pour les notes >= 4, on renvoie l'URL Google Review pour redirection
  let googleReviewUrl: string | null = null
  if (stars >= 4) {
    const hotel = await db.hotel.findFirst({
      where: { hotelId: location.hotelId },
      select: { googleReviewUrl: true },
    })
    googleReviewUrl = hotel?.googleReviewUrl ?? null
  }

  return ok(
    {
      feedback: serializeFeedback(feedback),
      googleReviewUrl,
    },
    201,
  )
}
