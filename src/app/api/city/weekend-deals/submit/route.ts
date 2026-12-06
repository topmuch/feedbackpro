// ============================================================
// /api/city/weekend-deals/submit
// ------------------------------------------------------------
// Soumission PUBLIQUE d'un bon plan / événement par un citoyen
// depuis le QR code (module "Bons Plans & Sorties" de la page
// d'accueil). L'événement est créé avec le statut 'pending' :
// la mairie l'examine puis l'approuve (statut 'active') depuis
// le dashboard. Seuls les événements 'active' sont visibles par
// les citoyens.
//
// POST — public : body { title*, category*, eventDate*, description,
//        location, organizerName, organizerPhone, website, plateId }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = [
  'concert', 'festival', 'marche', 'exposition', 'sport',
  'famille', 'gastronomie', 'nightlife', 'culture', 'loisir',
]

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
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityWeekendDeal_status_idx" ON "CityWeekendDeal"("status")`)
      console.log('[city-weekend-deals-submit] Table créée automatiquement')
    } catch (createErr) {
      console.error('[city-weekend-deals-submit] Échec création table:', createErr)
    }
  }
}

export async function POST(req: NextRequest) {
  await ensureTableExists()
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    title?: string
    description?: string
    category?: string
    eventDate?: string
    location?: string
    organizerName?: string
    organizerPhone?: string
    website?: string
    plateId?: string
    qrToken?: string
  }

  if (!b.title?.trim() || !b.category?.trim() || !b.eventDate) {
    return fail('Titre, catégorie et date requis', 400)
  }
  if (!VALID_CATEGORIES.includes(b.category)) {
    return fail(`Catégorie invalide (${VALID_CATEGORIES.join(', ')})`, 400)
  }

  try {
    // Résout la mairieId + district depuis la plaque (plateId OU qrToken)
    let mairieId: string | null = null
    let district: string | null = null
    if (b.plateId) {
      const plate = await db.cityPlate.findUnique({ where: { id: b.plateId }, select: { mairieId: true, district: true } })
      if (plate) {
        mairieId = plate.mairieId
        district = plate.district
      }
    }
    // Fallback : résolution par qrToken si plateId n'a pas donné de mairieId
    if (!mairieId && b.qrToken) {
      const plate = await db.cityPlate.findUnique({ where: { qrToken: b.qrToken }, select: { mairieId: true, district: true } })
      if (plate) {
        mairieId = plate.mairieId
        district = district ?? plate.district
      }
    }

    const deal = await db.cityWeekendDeal.create({
      data: {
        mairieId,
        title: b.title.trim().slice(0, 200),
        description: b.description?.trim().slice(0, 800) || null,
        category: b.category,
        eventDate: new Date(b.eventDate),
        location: b.location?.trim().slice(0, 200) || null,
        district,
        organizerName: b.organizerName?.trim().slice(0, 80) || null,
        organizerPhone: b.organizerPhone?.trim().slice(0, 30) || null,
        website: b.website?.trim().slice(0, 300) || null,
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
        status: 'pending', // en attente de validation par la mairie
      },
    })
    return ok({ deal }, 201)
  } catch (err) {
    console.error('[city-weekend-deals-submit] POST error:', err)
    return fail('Erreur lors de la soumission', 500)
  }
}
