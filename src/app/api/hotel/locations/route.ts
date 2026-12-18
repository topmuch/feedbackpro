// ============================================================
// /api/hotel/locations
// ------------------------------------------------------------
// Hôtellerie Connectée — Emplacements QR (chambres, tables, transats…)
//
// GET  ?hotelId=<id>&loc=<room|restaurant|pool|bar|spa>   (guarded)
//   Liste les emplacements de l'hôtel, filtrables par loc.
//   Triés par loc ASC, ref ASC, take 200.
//
// POST  (guarded requireHotelStaff)
//   Body : { loc, ref, label?, floor?, capacity?, guestName?,
//            guestPhone? }
//   - Génère un qrToken unique (cuid-like, 24 chars).
//   - Crée l'emplacement rattaché au hotelId du staff.
//   - Retourne { location } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { randomUUID } from 'crypto'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_LOCS = new Set(['room', 'restaurant', 'pool', 'bar', 'spa', 'visitor'])

/** Génère un token QR unique (cuid-like, 24 chars). */
function genQrToken(): string {
  return 'h' + randomUUID().replace(/-/g, '').slice(0, 23)
}

function serializeLocation(l: {
  id: string
  hotelId: string
  qrToken: string
  loc: string
  ref: string
  label: string | null
  floor: number | null
  capacity: number | null
  guestName: string | null
  guestPhone: string | null
  checkIn: Date | null
  checkOut: Date | null
  status: string
  roomPin: string | null
  roomPinActivatedAt: Date | null
  lat: number | null
  lng: number | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: l.id,
    hotelId: l.hotelId,
    qrToken: l.qrToken,
    loc: l.loc,
    ref: l.ref,
    label: l.label,
    floor: l.floor,
    capacity: l.capacity,
    guestName: l.guestName,
    guestPhone: l.guestPhone,
    checkIn: l.checkIn ? l.checkIn.toISOString() : null,
    checkOut: l.checkOut ? l.checkOut.toISOString() : null,
    status: l.status,
    // Sécurité #1 — Code PIN dynamique de chambre (null si non activé).
    // Le dashboard affiche « PIN actif » + bouton « Libérer » si roomPin est set.
    roomPin: l.roomPin,
    roomPinActivatedAt: l.roomPinActivatedAt ? l.roomPinActivatedAt.toISOString() : null,
    lat: l.lat,
    lng: l.lng,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des emplacements (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const loc = url.searchParams.get('loc')

  const where: { hotelId: string; loc?: string } = { hotelId }
  if (loc && VALID_LOCS.has(loc)) {
    where.loc = loc
  }

  const locations = await db.hotelLocation.findMany({
    where,
    orderBy: [{ loc: 'asc' }, { ref: 'asc' }],
    take: 200,
  })

  return ok({
    locations: locations.map(serializeLocation),
    count: locations.length,
  })
}

// ---------------------------------------------------------------
// POST — créer un emplacement (guarded)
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
    loc?: unknown
    ref?: unknown
    label?: unknown
    floor?: unknown
    capacity?: unknown
    guestName?: unknown
    guestPhone?: unknown
    checkIn?: unknown
    checkOut?: unknown
  }

  if (typeof b.loc !== 'string' || !VALID_LOCS.has(b.loc)) {
    return fail('loc invalide (room | restaurant | pool | bar | spa)', 400)
  }

  if (typeof b.ref !== 'string' || b.ref.trim().length === 0) {
    return fail('ref requis', 400)
  }

  const ref = b.ref.trim().slice(0, 60)
  const label =
    typeof b.label === 'string' && b.label.trim().length > 0
      ? b.label.trim().slice(0, 200)
      : null
  const floor =
    typeof b.floor === 'number'
      ? Math.floor(b.floor)
      : typeof b.floor === 'string'
        ? Math.floor(parseInt(String(b.floor), 10) || 0) || null
        : null
  const capacity =
    typeof b.capacity === 'number'
      ? Math.max(0, Math.floor(b.capacity))
      : typeof b.capacity === 'string'
        ? Math.max(0, Math.floor(parseInt(String(b.capacity), 10) || 0)) || null
        : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  // Dates séjour — accepte ISO string ou null. Invalide → null.
  const parseDate = (v: unknown): Date | null => {
    if (v === null || v === undefined || v === '') return null
    if (typeof v !== 'string' && typeof v !== 'number' && !(v instanceof Date)) return null
    const d = new Date(v as string | number | Date)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const checkIn = parseDate(b.checkIn)
  const checkOut = parseDate(b.checkOut)

  // Génération d'un qrToken unique (rare collision → retry une fois).
  let qrToken = genQrToken()
  if (await db.hotelLocation.findUnique({ where: { qrToken } })) {
    qrToken = genQrToken()
  }

  // lat/lng optionnels (GPS exact de la chambre pour navigation précise)
  const lat = typeof b.lat === 'number' ? b.lat : typeof b.lat === 'string' ? parseFloat(b.lat) || null : null
  const lng = typeof b.lng === 'number' ? b.lng : typeof b.lng === 'string' ? parseFloat(b.lng) || null : null

  const location = await db.hotelLocation.create({
    data: {
      hotelId,
      qrToken,
      loc: b.loc,
      ref,
      label,
      floor,
      capacity,
      guestName,
      guestPhone,
      checkIn,
      checkOut,
      lat,
      lng,
      status: 'active',
    },
  })

  return ok({ location: serializeLocation(location) }, 201)
}
