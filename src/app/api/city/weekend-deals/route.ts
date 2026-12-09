// ============================================================
// /api/city/weekend-deals
// ------------------------------------------------------------
// Bons Plans & Sorties du week-end (agenda loisirs par ville).
//
// GET  — public : liste des bons plans actifs (filtrage par
//        ?district=, ?city=, ?category=, ?featured=1).
//        Tri : featured en premier, puis eventDate asc (prochains
//        événements à venir prioritaires).
// POST — mairie connectée : crée un bon plan.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Auto-crée la table CityWeekendDeal (SQLite) si absente. */
async function ensureTableExists() {
  try {
    await db.cityWeekendDeal.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityWeekendDeal" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "mairieId" TEXT,
          "plateId" TEXT,
          "qrToken" TEXT,
          "title" TEXT NOT NULL,
          "description" TEXT,
          "category" TEXT NOT NULL,
          "eventDate" DATETIME NOT NULL,
          "endDate" DATETIME,
          "location" TEXT,
          "district" TEXT,
          "city" TEXT,
          "lat" REAL,
          "lng" REAL,
          "price" INTEGER NOT NULL DEFAULT 0,
          "priceLabel" TEXT,
          "imageUrl" TEXT,
          "organizerName" TEXT,
          "organizerPhone" TEXT,
          "website" TEXT,
          "isFeatured" BOOLEAN NOT NULL DEFAULT false,
          "status" TEXT NOT NULL DEFAULT 'active',
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_mairieId_idx" ON "CityWeekendDeal"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_district_idx" ON "CityWeekendDeal"("district")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_city_idx" ON "CityWeekendDeal"("city")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_category_idx" ON "CityWeekendDeal"("category")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_status_idx" ON "CityWeekendDeal"("status")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_eventDate_idx" ON "CityWeekendDeal"("eventDate")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_isFeatured_idx" ON "CityWeekendDeal"("isFeatured")`)
      console.log('[city-weekend-deals] Table CityWeekendDeal créée automatiquement')
    } catch (createErr) {
      console.error('[city-weekend-deals] Échec création table:', createErr)
    }
  }
}

const VALID_CATEGORIES = [
  'concert', 'festival', 'marche', 'exposition', 'sport',
  'famille', 'gastronomie', 'nightlife', 'culture', 'loisir',
]

// GET — public (active only) OU mairie (tous statuts, pour validation)
export async function GET(req: NextRequest) {
  await ensureTableExists()
  try {
    const url = new URL(req.url)
    const district = url.searchParams.get('district')
    const city = url.searchParams.get('city')
    const category = url.searchParams.get('category')
    const featured = url.searchParams.get('featured')

    // Si mairie connectée → renvoie TOUS les deals de sa mairie + les
    // soumissions citoyen sans mairie (pending, mairieId null) pour
    // validation. Sinon → public, active seulement.
    const mairieCtx = await requireCityMairie(req)
    const where: Record<string, unknown> = mairieCtx
      ? { OR: [{ mairieId: mairieCtx.mairieId }, { mairieId: null }] }
      : { status: 'active' }
    if (district) where.district = { contains: district }
    if (city) where.city = city
    if (category) where.category = category
    if (featured === '1') where.isFeatured = true

    const deals = await db.cityWeekendDeal.findMany({
      where,
      orderBy: [{ isFeatured: 'desc' }, { eventDate: 'asc' }],
      take: 60,
    })
    return ok({ deals, count: deals.length })
  } catch (err) {
    console.error('[city-weekend-deals] GET error:', err)
    return ok({ deals: [], count: 0 })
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
    title?: string
    description?: string
    category?: string
    eventDate?: string
    endDate?: string
    location?: string
    district?: string
    city?: string
    lat?: number
    lng?: number
    price?: number
    priceLabel?: string
    imageUrl?: string
    organizerName?: string
    organizerPhone?: string
    website?: string
    isFeatured?: boolean
  }

  if (!b.title?.trim() || !b.category?.trim() || !b.eventDate) {
    return fail('Titre, catégorie et date requis', 400)
  }
  if (!VALID_CATEGORIES.includes(b.category)) {
    return fail(`Catégorie invalide (${VALID_CATEGORIES.join(', ')})`, 400)
  }

  try {
    const deal = await db.cityWeekendDeal.create({
      data: {
        mairieId: ctx.mairieId,
        title: b.title.trim().slice(0, 200),
        description: b.description?.trim().slice(0, 800) || null,
        category: b.category,
        eventDate: new Date(b.eventDate),
        endDate: b.endDate ? new Date(b.endDate) : null,
        location: b.location?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        city: b.city?.trim().slice(0, 60) || null,
        lat: typeof b.lat === 'number' ? b.lat : null,
        lng: typeof b.lng === 'number' ? b.lng : null,
        price: typeof b.price === 'number' ? Math.max(0, Math.floor(b.price)) : 0,
        priceLabel: b.priceLabel?.trim().slice(0, 60) || null,
        imageUrl: b.imageUrl?.trim().slice(0, 500) || null,
        organizerName: b.organizerName?.trim().slice(0, 80) || null,
        organizerPhone: b.organizerPhone?.trim().slice(0, 30) || null,
        website: b.website?.trim().slice(0, 300) || null,
        isFeatured: !!b.isFeatured,
      },
    })
    return ok({ deal }, 201)
  } catch (err) {
    console.error('[city-weekend-deals] POST error:', err)
    return fail('Erreur lors de la création', 500)
  }
}
