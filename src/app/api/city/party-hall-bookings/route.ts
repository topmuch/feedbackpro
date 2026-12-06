// ============================================================
// /api/city/party-hall-bookings
// ------------------------------------------------------------
// Réservations de salles des fêtes.
//
// GET  — public (suivi citoyen par téléphone) OU mairie (liste
//        complète de sa mairie). Si ?phone= est fourni → renvoie
//        les réservations du citoyen. Sinon → nécessite mairie.
// POST — public : citoyen dépose une demande de réservation.
//        Génère une référence SDF-AAAA-XXXX.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'
import crypto from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureBookingsTable() {
  try {
    await db.cityPartyHallBooking.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityPartyHallBooking" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "bookingRef" TEXT NOT NULL UNIQUE,
          "hallId" TEXT,
          "hallName" TEXT NOT NULL,
          "mairieId" TEXT,
          "plateId" TEXT,
          "qrToken" TEXT,
          "citizenName" TEXT NOT NULL,
          "citizenPhone" TEXT NOT NULL,
          "citizenEmail" TEXT,
          "eventDate" DATETIME NOT NULL,
          "startTime" TEXT,
          "endTime" TEXT,
          "eventType" TEXT NOT NULL DEFAULT 'other',
          "guestCount" INTEGER NOT NULL DEFAULT 50,
          "amount" INTEGER NOT NULL DEFAULT 0,
          "notes" TEXT,
          "status" TEXT NOT NULL DEFAULT 'pending',
          "reviewedBy" TEXT,
          "reviewedAt" DATETIME,
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_hallId_idx" ON "CityPartyHallBooking"("hallId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_mairieId_idx" ON "CityPartyHallBooking"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_status_idx" ON "CityPartyHallBooking"("status")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_bookingRef_idx" ON "CityPartyHallBooking"("bookingRef")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_eventDate_idx" ON "CityPartyHallBooking"("eventDate")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHallBooking_citizenPhone_idx" ON "CityPartyHallBooking"("citizenPhone")`)
      console.log('[city-party-hall-bookings] Table CityPartyHallBooking créée automatiquement')
    } catch (createErr) {
      console.error('[city-party-hall-bookings] Échec création table:', createErr)
    }
  }
}

function generateBookingRef(): string {
  const year = new Date().getFullYear()
  const random4 = crypto.randomBytes(2).toString('hex').toUpperCase()
  return `SDF-${year}-${random4}`
}

const VALID_EVENT_TYPES = ['wedding', 'baptism', 'birthday', 'conference', 'ceremony', 'other']

// GET — public (suivi par téléphone) ou mairie (liste complète)
export async function GET(req: NextRequest) {
  await ensureBookingsTable()
  try {
    const url = new URL(req.url)
    const phone = url.searchParams.get('phone')

    if (phone) {
      // Suivi citoyen — public
      const bookings = await db.cityPartyHallBooking.findMany({
        where: { citizenPhone: phone },
        orderBy: { createdAt: 'desc' },
        take: 20,
      })
      return ok({ bookings })
    }

    // Liste complète — mairie uniquement
    const ctx = await requireCityMairie(req)
    if (!ctx) return unauthorized()

    const status = url.searchParams.get('status')
    // Inclut aussi les réservations sans mairieId (soumissions citoyen
    // depuis des plaques non rattachées) — sinon elles n'apparaissent pas.
    const where: Record<string, unknown> = { OR: [{ mairieId: ctx.mairieId }, { mairieId: null }] }
    if (status) where.status = status

    const bookings = await db.cityPartyHallBooking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    return ok({ bookings, count: bookings.length })
  } catch (err) {
    console.error('[city-party-hall-bookings] GET error:', err)
    return ok({ bookings: [], count: 0 })
  }
}

// POST — public : citoyen dépose une demande
export async function POST(req: NextRequest) {
  await ensureBookingsTable()
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    hallId?: string
    hallName?: string
    citizenName?: string
    citizenPhone?: string
    citizenEmail?: string
    eventDate?: string
    startTime?: string
    endTime?: string
    eventType?: string
    guestCount?: number
    amount?: number
    notes?: string
    plateId?: string
    qrToken?: string
  }

  if (!b.citizenName?.trim() || !b.citizenPhone?.trim() || !b.eventDate) {
    return fail('Nom, téléphone et date requis', 400)
  }
  if (b.eventType && !VALID_EVENT_TYPES.includes(b.eventType)) {
    return fail(`Type d'événement invalide (${VALID_EVENT_TYPES.join(', ')})`, 400)
  }

  // Résout la mairieId depuis la salle (si hallId fourni) sinon depuis qrToken/plateId
  let mairieId: string | null = null
  let hallName = b.hallName?.trim() || ''
  let amount = typeof b.amount === 'number' ? b.amount : 0

  if (b.hallId) {
    const hall = await db.cityPartyHall.findUnique({ where: { id: b.hallId } })
    if (hall) {
      mairieId = hall.mairieId
      hallName = hall.name
      if (!amount) amount = hall.pricePerDay
    }
  }

  if (!hallName) hallName = 'Salle municipale'

  // Génère une référence unique
  let bookingRef = generateBookingRef()
  let existingRef = await db.cityPartyHallBooking.findUnique({ where: { bookingRef } })
  while (existingRef) {
    bookingRef = generateBookingRef()
    existingRef = await db.cityPartyHallBooking.findUnique({ where: { bookingRef } })
  }

  try {
    const booking = await db.cityPartyHallBooking.create({
      data: {
        bookingRef,
        hallId: b.hallId || null,
        hallName: hallName.slice(0, 120),
        mairieId,
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
        citizenName: b.citizenName.trim().slice(0, 80),
        citizenPhone: b.citizenPhone.trim().slice(0, 30),
        citizenEmail: b.citizenEmail?.trim().slice(0, 100) || null,
        eventDate: new Date(b.eventDate),
        startTime: b.startTime?.trim().slice(0, 20) || null,
        endTime: b.endTime?.trim().slice(0, 20) || null,
        eventType: b.eventType && VALID_EVENT_TYPES.includes(b.eventType) ? b.eventType : 'other',
        guestCount: typeof b.guestCount === 'number' ? Math.max(1, Math.floor(b.guestCount)) : 50,
        amount: Math.max(0, Math.floor(amount)),
        notes: b.notes?.trim().slice(0, 500) || null,
      },
    })
    return ok({ booking }, 201)
  } catch (err) {
    console.error('[city-party-hall-bookings] POST error:', err)
    return fail('Erreur lors de la demande', 500)
  }
}
