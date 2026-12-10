// ============================================================
// /api/hotel/restaurant-bookings
// ------------------------------------------------------------
// Hôtellerie Connectée — Réservations Restaurant
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les réservations restaurant de l'hôtel, triées par
//   preferredDate ASC, take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, guestName, guestPhone?, roomNumber?,
//            partySize, preferredDate, preferredTime,
//            specialRequest? }
//   - Résout HotelLocation par qrToken → dérive hotelId.
//   - Génère bookingRef = "RES-" + 6 chars alphanum.
//   - Retourne { booking } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function genBookingRef(): string {
  return 'RES-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

async function genUniqueBookingRef(): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const ref = genBookingRef()
    // bookingRef n'a pas de contrainte @unique en BDD → findFirst pour le
    // contrôle de collision.
    const existing = await db.hotelRestaurantBooking.findFirst({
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
  partySize: number
  preferredDate: string
  preferredTime: string
  tableNumber: string | null
  specialRequest: string | null
  status: string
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
    partySize: b.partySize,
    preferredDate: b.preferredDate,
    preferredTime: b.preferredTime,
    tableNumber: b.tableNumber,
    specialRequest: b.specialRequest,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des réservations restaurant (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const bookings = await db.hotelRestaurantBooking.findMany({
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
// POST — créer une réservation restaurant (PUBLIC)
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
    partySize?: unknown
    preferredDate?: unknown
    preferredTime?: unknown
    specialRequest?: unknown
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

  if (typeof b.preferredDate !== 'string' || b.preferredDate.trim().length === 0) {
    return fail('preferredDate requis', 400)
  }
  if (typeof b.preferredTime !== 'string' || b.preferredTime.trim().length === 0) {
    return fail('preferredTime requis', 400)
  }

  const partySize =
    typeof b.partySize === 'number'
      ? Math.max(1, Math.floor(b.partySize))
      : typeof b.partySize === 'string'
        ? Math.max(1, Math.floor(parseInt(String(b.partySize), 10) || 2))
        : 2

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
  const specialRequest =
    typeof b.specialRequest === 'string' && b.specialRequest.trim().length > 0
      ? b.specialRequest.trim().slice(0, 1000)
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

  const booking = await db.hotelRestaurantBooking.create({
    data: {
      hotelId: location.hotelId,
      bookingRef,
      guestName,
      guestPhone,
      roomNumber,
      partySize,
      preferredDate,
      preferredTime,
      status: 'pending',
      specialRequest,
    },
  })

  return ok({ booking: serializeBooking(booking) }, 201)
}
