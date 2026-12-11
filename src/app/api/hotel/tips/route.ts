// ============================================================
// /api/hotel/tips
// ------------------------------------------------------------
// Hôtellerie Connectée — Pourboires numériques du personnel
//
// GET  (GUARDED — dashboard)
//   Liste tous les pourboires de l'hôtel, triés par createdAt DESC,
//   take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, staffName?, requestId?, amount,
//            paymentMethod?, guestName?, guestPhone?,
//            roomRef?, message? }
//   - Résout HotelLocation par qrToken → dérive hotelId.
//   - amount doit être un entier > 0 (FCFA).
//   - Retourne { tip } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_PAYMENT_METHODS = new Set([
  'orange_money',
  'wave',
  'free_money',
  'card',
  'cash',
])

function serializeTip(t: {
  id: string
  hotelId: string
  requestId: string | null
  staffId: string | null
  staffName: string | null
  guestName: string | null
  guestPhone: string | null
  roomRef: string | null
  amount: number
  paymentMethod: string
  message: string | null
  status: string
  createdAt: Date
}) {
  return {
    id: t.id,
    hotelId: t.hotelId,
    requestId: t.requestId,
    staffId: t.staffId,
    staffName: t.staffName,
    guestName: t.guestName,
    guestPhone: t.guestPhone,
    roomRef: t.roomRef,
    amount: t.amount,
    paymentMethod: t.paymentMethod,
    message: t.message,
    status: t.status,
    createdAt: t.createdAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des pourboires (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const tips = await db.hotelTip.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    tips: tips.map(serializeTip),
    count: tips.length,
  })
}

// ---------------------------------------------------------------
// POST — laisser un pourboire (PUBLIC)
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
    staffName?: unknown
    requestId?: unknown
    amount?: unknown
    paymentMethod?: unknown
    guestName?: unknown
    guestPhone?: unknown
    roomRef?: unknown
    message?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  // amount : entier > 0 (FCFA). On accepte number ou string numérique.
  const amount =
    typeof b.amount === 'number'
      ? Math.floor(b.amount)
      : typeof b.amount === 'string'
        ? parseInt(String(b.amount).replace(/[^\d]/g, ''), 10)
        : NaN
  if (Number.isNaN(amount) || amount <= 0) {
    return fail('amount invalide (entier > 0 en FCFA)', 400)
  }
  if (amount > 1_000_000) {
    return fail('amount trop élevé (max 1 000 000 FCFA)', 400)
  }

  const staffName =
    typeof b.staffName === 'string' && b.staffName.trim().length > 0
      ? b.staffName.trim().slice(0, 120)
      : null
  const requestId =
    typeof b.requestId === 'string' && b.requestId.trim().length > 0
      ? b.requestId.trim().slice(0, 60)
      : null
  const paymentMethod =
    typeof b.paymentMethod === 'string' &&
    VALID_PAYMENT_METHODS.has(b.paymentMethod)
      ? b.paymentMethod
      : 'orange_money'
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null
  const roomRef =
    typeof b.roomRef === 'string' && b.roomRef.trim().length > 0
      ? b.roomRef.trim().slice(0, 60)
      : null
  const message =
    typeof b.message === 'string' && b.message.trim().length > 0
      ? b.message.trim().slice(0, 1000)
      : null

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const tip = await db.hotelTip.create({
    data: {
      hotelId: location.hotelId,
      requestId,
      staffName,
      guestName,
      guestPhone,
      roomRef: roomRef ?? location.ref,
      amount,
      paymentMethod,
      message,
      status: 'pending',
    },
  })

  return ok({ tip: serializeTip(tip) }, 201)
}
