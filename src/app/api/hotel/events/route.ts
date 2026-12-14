// ============================================================
// /api/hotel/events
// ------------------------------------------------------------
// Hôtellerie Connectée — Événements de l'hôtel
//
// GET ?qrToken=<token>
//   Route publique (PWA client via QR scan).
//   Liste les événements à venir (eventDate >= maintenant) actifs.
//   Pour chaque événement, indique si le client (qrToken) participe.
//
// POST (guarded — dashboard staff)
//   Crée un nouvel événement.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')

  // --- Mode dashboard (staff) : retourne TOUS les événements ---
  if (!qrToken || qrToken.trim().length === 0) {
    const ctx = await requireHotelStaff(req)
    if (!ctx) return fail('qrToken ou authentification requis', 400)
    const all = await db.hotelEvent.findMany({
      where: { hotelId: ctx.hotelId },
      orderBy: { eventDate: 'desc' },
      take: 100,
    })
    return ok({
      events: all.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        emoji: e.emoji,
        category: e.category,
        location: e.location,
        eventDate: e.eventDate.toISOString(),
        durationMin: e.durationMin,
        price: e.price,
        capacity: e.capacity,
        participantCount: e.participantCount,
        isActive: e.isActive,
        spotsLeft: Math.max(0, e.capacity - e.participantCount),
      })),
    })
  }

  // --- Mode public (PWA client via qrToken) : événements à venir ---
  const location = await db.hotelLocation.findUnique({ where: { qrToken: qrToken.trim() } })
  if (!location) return fail('Emplacement introuvable', 404)

  // On montre les événements depuis le début du jour (pas depuis "maintenant")
  // — un événement à 19h reste visible même si on consulte à 20h.
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const events = await db.hotelEvent.findMany({
    where: { hotelId: location.hotelId, isActive: true, eventDate: { gte: startOfToday } },
    orderBy: { eventDate: 'asc' },
    take: 20,
  })

  // Récupère les participations du client pour ces événements
  const eventIds = events.map((e) => e.id)
  const participations = eventIds.length > 0
    ? await db.hotelEventParticipation.findMany({
        where: { eventId: { in: eventIds }, qrToken: qrToken.trim() },
        select: { eventId: true },
      })
    : []
  const participatingIds = new Set(participations.map((p) => p.eventId))

  return ok({
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      emoji: e.emoji,
      category: e.category,
      location: e.location,
      eventDate: e.eventDate.toISOString(),
      durationMin: e.durationMin,
      price: e.price,
      capacity: e.capacity,
      participantCount: e.participantCount,
      isParticipating: participatingIds.has(e.id),
      spotsLeft: Math.max(0, e.capacity - e.participantCount),
    })),
  })
}

export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as Record<string, unknown>

  if (typeof b.title !== 'string' || b.title.trim().length === 0) return fail('title requis', 400)
  if (typeof b.eventDate !== 'string') return fail('eventDate requis', 400)

  const eventDate = new Date(b.eventDate as string)
  if (Number.isNaN(eventDate.getTime())) return fail('eventDate invalide', 400)

  const ev = await db.hotelEvent.create({
    data: {
      hotelId,
      title: (b.title as string).trim(),
      description: typeof b.description === 'string' ? b.description : null,
      emoji: typeof b.emoji === 'string' ? b.emoji : '🎉',
      category: typeof b.category === 'string' ? b.category : 'general',
      location: typeof b.location === 'string' ? b.location : null,
      eventDate,
      durationMin: typeof b.durationMin === 'number' ? b.durationMin : 120,
      price: typeof b.price === 'number' ? b.price : 0,
      capacity: typeof b.capacity === 'number' ? b.capacity : 50,
    },
  })

  return ok({ event: ev })
}
