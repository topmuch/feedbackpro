// ============================================================
// /api/hotel/concierge
// ------------------------------------------------------------
// Hôtellerie Connectée — Messages Conciergerie (chat temps réel)
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les messages de l'hôtel, triés : non lus d'abord (read=false),
//   puis createdAt DESC, take 200.
//
// POST (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, message, guestName?, guestPhone? }
//   - Crée un message avec sender='guest'.
//   - Retourne { message } (201).
//
// POST (guarded — staff reply)
//   Body : { id, reply, staffName }
//   - Marque le message original (id) comme lu.
//   - Crée un nouveau message (sender='staff', staffName, message=reply)
//     rattaché à la même location/qrToken/hotelId.
//   - Retourne { original, reply: createdStaffMessage }.
//
// Distinguishing the two POST flows : si le body contient à la fois
// `id` et `reply` (chaînes non vides), on tente le chemin "staff reply"
// (guarded). Sinon, on traite comme un message guest public.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serializeMessage(m: {
  id: string
  hotelId: string
  qrToken: string | null
  locationId: string | null
  guestName: string | null
  guestPhone: string | null
  message: string
  sender: string
  staffName: string | null
  read: boolean
  createdAt: Date
}) {
  return {
    id: m.id,
    hotelId: m.hotelId,
    qrToken: m.qrToken,
    locationId: m.locationId,
    guestName: m.guestName,
    guestPhone: m.guestPhone,
    message: m.message,
    sender: m.sender,
    staffName: m.staffName,
    read: m.read,
    createdAt: m.createdAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des messages (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  // Non lus d'abord, puis récents.
  const messages = await db.hotelConciergeMessage.findMany({
    where: { hotelId },
    orderBy: [{ read: 'asc' }, { createdAt: 'desc' }],
    take: 200,
  })

  return ok({
    messages: messages.map(serializeMessage),
    count: messages.length,
  })
}

// ---------------------------------------------------------------
// POST — dispatcher (staff reply vs guest message)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  if (!body || typeof body !== 'object') {
    return fail('Body JSON invalide', 400)
  }

  const b = body as {
    id?: unknown
    reply?: unknown
    staffName?: unknown
    qrToken?: unknown
    message?: unknown
    guestName?: unknown
    guestPhone?: unknown
  }

  // Détection : "staff reply" si id + reply présents.
  const isStaffReply =
    typeof b.id === 'string' && b.id.trim().length > 0 &&
    typeof b.reply === 'string' && b.reply.trim().length > 0

  if (isStaffReply) {
    return handleStaffReply(req, b as {
      id: string
      reply: string
      staffName?: unknown
    })
  }

  return handleGuestMessage(b as {
    qrToken?: unknown
    message?: unknown
    guestName?: unknown
    guestPhone?: unknown
  })
}

// ---------------------------------------------------------------
// Sous-handler : message public (guest)
// ---------------------------------------------------------------
async function handleGuestMessage(b: {
  qrToken?: unknown
  message?: unknown
  guestName?: unknown
  guestPhone?: unknown
}) {
  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  if (typeof b.message !== 'string' || b.message.trim().length === 0) {
    return fail('message requis', 400)
  }

  const message = b.message.trim().slice(0, 2000)
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const created = await db.hotelConciergeMessage.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      guestName,
      guestPhone,
      message,
      sender: 'guest',
      read: false,
    },
  })

  return ok({ message: serializeMessage(created) }, 201)
}

// ---------------------------------------------------------------
// Sous-handler : réponse staff (guarded)
// ---------------------------------------------------------------
async function handleStaffReply(
  req: NextRequest,
  b: { id: string; reply: string; staffName?: unknown },
) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const original = await db.hotelConciergeMessage.findUnique({
    where: { id: b.id.trim() },
  })
  if (!original) {
    return fail('Message original introuvable', 404)
  }

  // Tenant isolation : le message doit appartenir à l'hôtel du staff.
  if (original.hotelId !== hotelId) {
    return fail('Message original introuvable', 404)
  }

  const replyText = b.reply.trim().slice(0, 2000)
  const staffName =
    typeof b.staffName === 'string' && b.staffName.trim().length > 0
      ? b.staffName.trim().slice(0, 120)
      : null

  // 1. Marque l'original comme lu.
  const updatedOriginal = await db.hotelConciergeMessage.update({
    where: { id: original.id },
    data: { read: true },
  })

  // 2. Crée la réponse staff.
  const replyMessage = await db.hotelConciergeMessage.create({
    data: {
      hotelId: original.hotelId,
      qrToken: original.qrToken,
      locationId: original.locationId,
      guestName: original.guestName,
      guestPhone: original.guestPhone,
      message: replyText,
      sender: 'staff',
      staffName,
      read: true, // réponse staff est "lue" par définition
    },
  })

  return ok({
    original: serializeMessage(updatedOriginal),
    reply: serializeMessage(replyMessage),
  })
}
