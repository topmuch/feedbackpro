// ============================================================
// /api/hotel/spa-bookings
// ------------------------------------------------------------
// Hôtellerie Connectée — Réservations Spa
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les réservations spa de l'hôtel, triées par preferredDate ASC,
//   take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, guestName, guestPhone?, roomNumber?,
//            treatment, duration, price, preferredDate, preferredTime,
//            notes? }
//   - Résout HotelLocation par qrToken → dérive hotelId.
//   - Génère bookingRef = "SPA-" + 6 chars alphanum.
//   - Retourne { booking } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_TREATMENTS = new Set([
  'massage',
  'facial',
  'hammam',
  'other',
])

function genBookingRef(): string {
  return 'SPA-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

async function genUniqueBookingRef(): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const ref = genBookingRef()
    // bookingRef n'a pas de contrainte @unique en BDD → findFirst pour le
    // contrôle de collision.
    const existing = await db.hotelSpaBooking.findFirst({
      where: { bookingRef: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return null
}

function serializeBooking(b: {
  id: string
  hotelId: string
  bookingRef: string
  guestName: string
  guestPhone: string | null
  roomNumber: string | null
  treatment: string
  duration: number
  price: number
  preferredDate: string
  preferredTime: string
  status: string
  notes: string | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: b.id,
    hotelId: b.hotelId,
    bookingRef: b.bookingRef,
    guestName: b.guestName,
    guestPhone: b.guestPhone,
    roomNumber: b.roomNumber,
    treatment: b.treatment,
    duration: b.duration,
    price: b.price,
    preferredDate: b.preferredDate,
    preferredTime: b.preferredTime,
    status: b.status,
    notes: b.notes,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des réservations spa (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const bookings = await db.hotelSpaBooking.findMany({
    where: { hotelId },
    orderBy: [{ preferredDate: 'asc' }, { preferredTime: 'asc' }],
    take: 100,
  })

  return ok({
    bookings: bookings.map(serializeBooking),
    count: bookings.length,
  })
}

// ---------------------------------------------------------------
// POST — créer une réservation spa (PUBLIC)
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
    guestName?: unknown
    guestPhone?: unknown
    roomNumber?: unknown
    treatment?: unknown
    duration?: unknown
    price?: unknown
    preferredDate?: unknown
    preferredTime?: unknown
    notes?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  if (
    typeof b.guestName !== 'string' ||
    b.guestName.trim().length === 0
  ) {
    return fail('guestName requis', 400)
  }

  if (typeof b.treatment !== 'string' || !VALID_TREATMENTS.has(b.treatment)) {
    return fail(
      'treatment invalide (massage | facial | hammam | other)',
      400,
    )
  }

  if (typeof b.preferredDate !== 'string' || b.preferredDate.trim().length === 0) {
    return fail('preferredDate requis', 400)
  }
  if (typeof b.preferredTime !== 'string' || b.preferredTime.trim().length === 0) {
    return fail('preferredTime requis', 400)
  }

  const duration =
    typeof b.duration === 'number'
      ? Math.max(1, Math.floor(b.duration))
      : typeof b.duration === 'string'
        ? Math.max(1, Math.floor(parseInt(String(b.duration), 10) || 60))
        : 60

  const price =
    typeof b.price === 'number'
      ? b.price
      : typeof b.price === 'string'
        ? parseInt(String(b.price).replace(/[^\d-]/g, ''), 10)
        : 0
  if (Number.isNaN(price) || price < 0) {
    return fail('price invalide (>= 0)', 400)
  }

  const guestName = b.guestName.trim().slice(0, 120)
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null
  const roomNumber =
    typeof b.roomNumber === 'string' && b.roomNumber.trim().length > 0
      ? b.roomNumber.trim().slice(0, 20)
      : null
  const preferredDate = b.preferredDate.trim().slice(0, 20)
  const preferredTime = b.preferredTime.trim().slice(0, 20)
  const notes =
    typeof b.notes === 'string' && b.notes.trim().length > 0
      ? b.notes.trim().slice(0, 1000)
      : null

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const bookingRef = await genUniqueBookingRef()
  if (!bookingRef) {
    return fail('Impossible de générer une référence unique — réessayez', 500)
  }

  const booking = await db.hotelSpaBooking.create({
    data: {
      hotelId: location.hotelId,
      bookingRef,
      guestName,
      guestPhone,
      roomNumber,
      treatment: b.treatment,
      duration,
      price,
      preferredDate,
      preferredTime,
      status: 'pending',
      notes,
    },
  })

  return ok({ booking: serializeBooking(booking) }, 201)
}
