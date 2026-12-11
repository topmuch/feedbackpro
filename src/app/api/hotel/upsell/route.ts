// ============================================================
// /api/hotel/upsell
// ------------------------------------------------------------
// Hôtellerie Connectée — Offres upsell (yield management
//   temps réel : late-checkout, upgrade suite, spa…)
//
// GET  (GUARDED — dashboard)
//   Liste toutes les offres upsell de l'hôtel, triées par
//   createdAt DESC. Filtre optionnel : ?status=sent
//   Statuts possibles : draft | sent | accepted | rejected | expired.
//
// POST  (GUARDED — dashboard)
//   Body : { type, title, description?, originalPrice?,
//            offerPrice, roomFrom?, roomTo?, targetQrToken?,
//            guestName?, expiresAt? }
//   - Crée l'offre avec status="sent", sentAt=now().
//   - offerPrice doit être un entier > 0 (FCFA).
//   - Retourne { offer } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = new Set([
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
])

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

// ---------------------------------------------------------------
// GET — liste des offres upsell (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const status = url.searchParams.get('status')

  const where: { hotelId: string; status?: string } = { hotelId }
  if (status && VALID_STATUSES.has(status)) {
    where.status = status
  }

  const offers = await db.hotelUpsellOffer.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return ok({
    offers: offers.map(serializeOffer),
    count: offers.length,
  })
}

// ---------------------------------------------------------------
// POST — créer une offre upsell (guarded, status="sent")
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    type?: unknown
    title?: unknown
    description?: unknown
    originalPrice?: unknown
    offerPrice?: unknown
    roomFrom?: unknown
    roomTo?: unknown
    targetQrToken?: unknown
    guestName?: unknown
    expiresAt?: unknown
  }

  // type : chaîne non vide (libre — ex: "late_checkout", "suite_upgrade",
  // "spa_discount", "breakfast_add"…). On normalise en snake_case si besoin.
  if (typeof b.type !== 'string' || b.type.trim().length === 0) {
    return fail('type requis', 400)
  }
  const type = b.type.trim().slice(0, 60)

  if (typeof b.title !== 'string' || b.title.trim().length === 0) {
    return fail('title requis', 400)
  }
  const title = b.title.trim().slice(0, 200)

  // offerPrice : entier > 0 (FCFA)
  const offerPrice =
    typeof b.offerPrice === 'number'
      ? Math.floor(b.offerPrice)
      : typeof b.offerPrice === 'string'
        ? parseInt(String(b.offerPrice).replace(/[^\d]/g, ''), 10)
        : NaN
  if (Number.isNaN(offerPrice) || offerPrice <= 0) {
    return fail('offerPrice invalide (entier > 0 en FCFA)', 400)
  }
  if (offerPrice > 10_000_000) {
    return fail('offerPrice trop élevé (max 10 000 000 FCFA)', 400)
  }

  // originalPrice : optionnel, entier >= 0 (et si fourni, >= offerPrice
  // pour que l'offre ait du sens).
  let originalPrice: number | null = null
  if (
    b.originalPrice !== undefined &&
    b.originalPrice !== null &&
    b.originalPrice !== ''
  ) {
    const parsed =
      typeof b.originalPrice === 'number'
        ? Math.floor(b.originalPrice)
        : typeof b.originalPrice === 'string'
          ? parseInt(String(b.originalPrice).replace(/[^\d]/g, ''), 10)
          : NaN
    if (Number.isNaN(parsed) || parsed < 0) {
      return fail('originalPrice invalide (entier >= 0)', 400)
    }
    if (parsed < offerPrice) {
      return fail(
        'originalPrice doit être >= offerPrice (offre = remise)',
        400,
      )
    }
    originalPrice = parsed
  }

  const description =
    typeof b.description === 'string' && b.description.trim().length > 0
      ? b.description.trim().slice(0, 2000)
      : null
  const roomFrom =
    typeof b.roomFrom === 'string' && b.roomFrom.trim().length > 0
      ? b.roomFrom.trim().slice(0, 60)
      : null
  const roomTo =
    typeof b.roomTo === 'string' && b.roomTo.trim().length > 0
      ? b.roomTo.trim().slice(0, 60)
      : null
  const targetQrToken =
    typeof b.targetQrToken === 'string' && b.targetQrToken.trim().length > 0
      ? b.targetQrToken.trim().slice(0, 200)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null

  // expiresAt : optionnel, ISO string ou timestamp ms. Doit être dans le futur.
  let expiresAt: Date | null = null
  if (
    typeof b.expiresAt === 'string' &&
    b.expiresAt.trim().length > 0
  ) {
    const d = new Date(b.expiresAt.trim())
    if (Number.isNaN(d.getTime())) {
      return fail('expiresAt invalide (ISO date attendue)', 400)
    }
    if (d.getTime() <= Date.now()) {
      return fail('expiresAt doit être dans le futur', 400)
    }
    expiresAt = d
  } else if (typeof b.expiresAt === 'number' && b.expiresAt > Date.now()) {
    expiresAt = new Date(b.expiresAt)
  }

  const now = new Date()

  const offer = await db.hotelUpsellOffer.create({
    data: {
      hotelId,
      type,
      title,
      description,
      originalPrice,
      offerPrice,
      roomFrom,
      roomTo,
      targetQrToken,
      guestName,
      status: 'sent',
      sentAt: now,
      expiresAt,
    },
  })

  return ok({ offer: serializeOffer(offer) }, 201)
}
