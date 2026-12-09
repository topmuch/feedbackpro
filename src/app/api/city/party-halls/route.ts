// ============================================================
// /api/city/party-halls
// ------------------------------------------------------------
// Salles des fêtes municipales (et partenaires).
//
// GET  — public : liste des salles disponibles (filtre
//        ?district=, ?city=, ?available=1).
// POST — mairie connectée : crée une salle.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureTableExists() {
  try {
    await db.cityPartyHall.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityPartyHall" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "mairieId" TEXT,
          "name" TEXT NOT NULL,
          "description" TEXT,
          "capacity" INTEGER NOT NULL DEFAULT 100,
          "pricePerDay" INTEGER NOT NULL DEFAULT 50000,
          "pricePerHour" INTEGER NOT NULL DEFAULT 0,
          "address" TEXT,
          "district" TEXT,
          "city" TEXT,
          "lat" REAL,
          "lng" REAL,
          "photos" TEXT,
          "amenities" TEXT,
          "contactPhone" TEXT,
          "available" BOOLEAN NOT NULL DEFAULT true,
          "status" TEXT NOT NULL DEFAULT 'active',
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHall_mairieId_idx" ON "CityPartyHall"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHall_district_idx" ON "CityPartyHall"("district")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHall_city_idx" ON "CityPartyHall"("city")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHall_available_idx" ON "CityPartyHall"("available")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityPartyHall_status_idx" ON "CityPartyHall"("status")`)
      console.log('[city-party-halls] Table CityPartyHall créée automatiquement')
    } catch (createErr) {
      console.error('[city-party-halls] Échec création table:', createErr)
    }
  }
}

// GET — public
export async function GET(req: NextRequest) {
  await ensureTableExists()
  try {
    const url = new URL(req.url)
    const district = url.searchParams.get('district')
    const city = url.searchParams.get('city')
    const available = url.searchParams.get('available')

    const where: Record<string, unknown> = { status: 'active' }
    if (district) where.district = { contains: district }
    if (city) where.city = city
    if (available === '1') where.available = true

    const halls = await db.cityPartyHall.findMany({
      where,
      orderBy: [{ available: 'desc' }, { name: 'asc' }],
      take: 50,
    })
    return ok({ halls, count: halls.length })
  } catch (err) {
    console.error('[city-party-halls] GET error:', err)
    return ok({ halls: [], count: 0 })
  }
}

// POST — mairie connectée
export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()
  await ensureTableExists()

  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    name?: string
    description?: string
    capacity?: number
    pricePerDay?: number
    pricePerHour?: number
    address?: string
    district?: string
    city?: string
    lat?: number
    lng?: number
    photos?: string
    amenities?: string
    contactPhone?: string
    available?: boolean
  }

  if (!b.name?.trim()) return fail('Nom requis', 400)

  try {
    const hall = await db.cityPartyHall.create({
      data: {
        mairieId: ctx.mairieId,
        name: b.name.trim().slice(0, 120),
        description: b.description?.trim().slice(0, 800) || null,
        capacity: typeof b.capacity === 'number' ? Math.max(1, Math.floor(b.capacity)) : 100,
        pricePerDay: typeof b.pricePerDay === 'number' ? Math.max(0, Math.floor(b.pricePerDay)) : 50000,
        pricePerHour: typeof b.pricePerHour === 'number' ? Math.max(0, Math.floor(b.pricePerHour)) : 0,
        address: b.address?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        city: b.city?.trim().slice(0, 60) || null,
        lat: typeof b.lat === 'number' ? b.lat : null,
        lng: typeof b.lng === 'number' ? b.lng : null,
        photos: b.photos?.trim().slice(0, 1000) || null,
        amenities: b.amenities?.trim().slice(0, 300) || null,
        contactPhone: b.contactPhone?.trim().slice(0, 30) || null,
        available: b.available !== false,
      },
    })
    return ok({ hall }, 201)
  } catch (err) {
    console.error('[city-party-halls] POST error:', err)
    return fail('Erreur lors de la création', 500)
  }
}
