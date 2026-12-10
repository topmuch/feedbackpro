// ============================================================
// /api/hotel/lost-found
// ------------------------------------------------------------
// Hôtellerie Connectée — Objets trouvés / perdus
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les objets lost/found de l'hôtel, triés par createdAt DESC,
//   take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, type: 'lost'|'found', itemName, description?,
//            category?, photoUrl?, location?, guestName?, guestPhone? }
//   - Résout HotelLocation par qrToken → dérive hotelId.
//   - Pas de ref pour cette table (champ absent du schéma).
//   - Retourne { item } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set(['lost', 'found'])
const VALID_CATEGORIES = new Set([
  'keys',
  'phone',
  'wallet',
  'clothing',
  'electronics',
  'other',
])

function serializeItem(i: {
  id: string
  hotelId: string
  type: string
  itemName: string
  description: string | null
  category: string | null
  photoUrl: string | null
  location: string | null
  guestName: string | null
  guestPhone: string | null
  depositLocation: string | null
  status: string
  matchedWith: string | null
  createdAt: Date
  updatedAt: Date
  expiresAt: Date | null
}) {
  return {
    id: i.id,
    hotelId: i.hotelId,
    type: i.type,
    itemName: i.itemName,
    description: i.description,
    category: i.category,
    photoUrl: i.photoUrl,
    location: i.location,
    guestName: i.guestName,
    guestPhone: i.guestPhone,
    depositLocation: i.depositLocation,
    status: i.status,
    matchedWith: i.matchedWith,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
    expiresAt: i.expiresAt ? i.expiresAt.toISOString() : null,
  }
}

// ---------------------------------------------------------------
// GET — liste des objets lost/found (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const items = await db.hotelLostFound.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    items: items.map(serializeItem),
    count: items.length,
  })
}

// ---------------------------------------------------------------
// POST — déclarer un objet perdu/trouvé (PUBLIC)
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
    type?: string
    itemName?: unknown
    description?: unknown
    category?: unknown
    photoUrl?: unknown
    location?: unknown
    guestName?: unknown
    guestPhone?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  if (typeof b.type !== 'string' || !VALID_TYPES.has(b.type)) {
    return fail('type invalide (lost | found)', 400)
  }

  if (
    typeof b.itemName !== 'string' ||
    b.itemName.trim().length === 0
  ) {
    return fail('itemName requis', 400)
  }

  const itemName = b.itemName.trim().slice(0, 200)
  const description =
    typeof b.description === 'string' && b.description.trim().length > 0
      ? b.description.trim().slice(0, 1000)
      : null
  const category =
    typeof b.category === 'string' && VALID_CATEGORIES.has(b.category)
      ? b.category
      : null
  const photoUrl =
    typeof b.photoUrl === 'string' && b.photoUrl.trim().length > 0
      ? b.photoUrl.trim().slice(0, 2000)
      : null
  const location =
    typeof b.location === 'string' && b.location.trim().length > 0
      ? b.location.trim().slice(0, 200)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  const locationRow = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!locationRow) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const item = await db.hotelLostFound.create({
    data: {
      hotelId: locationRow.hotelId,
      type: b.type,
      itemName,
      description,
      category,
      photoUrl,
      location,
      guestName,
      guestPhone,
      status: 'active',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 jours
    },
  })

  return ok({ item: serializeItem(item) }, 201)
}
