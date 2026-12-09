// ============================================================
// /api/city/health-providers
// ------------------------------------------------------------
// CRUD pour les données santé (pharmacies, médecins, cliniques,
// centres de santé). La mairie saisit ces données depuis le dashboard.
// Le citoyen les voit dans le module Santé du QR code.
//
// GET  — liste (publique pour le citoyen, filtrée par ?type= et ?district=)
// POST — création (requireCityMairie)
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Auto-crée la table CityHealthProvider si elle n'existe pas (SQLite).
 * Utile quand le db push du Dockerfile n'a pas créé la table.
 * Idempotent — CREATE TABLE IF NOT EXISTS.
 */
async function ensureTableExists() {
  try {
    // Tente un count — si la table n'existe pas, ça lève une erreur
    await db.cityHealthProvider.count()
  } catch {
    // La table n'existe pas — on la crée via raw SQL
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityHealthProvider" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "mairieId" TEXT,
          "name" TEXT NOT NULL,
          "type" TEXT NOT NULL,
          "specialty" TEXT,
          "phone" TEXT,
          "whatsapp" TEXT,
          "address" TEXT,
          "district" TEXT,
          "lat" REAL,
          "lng" REAL,
          "hours" TEXT,
          "isOnDuty" BOOLEAN NOT NULL DEFAULT false,
          "isPremium" BOOLEAN NOT NULL DEFAULT false,
          "description" TEXT,
          "status" TEXT NOT NULL DEFAULT 'active',
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      // Crée les index
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_mairieId_idx" ON "CityHealthProvider"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_type_idx" ON "CityHealthProvider"("type")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_district_idx" ON "CityHealthProvider"("district")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_status_idx" ON "CityHealthProvider"("status")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_isOnDuty_idx" ON "CityHealthProvider"("isOnDuty")`)
      console.log('[city-health-providers] Table CityHealthProvider créée automatiquement')
    } catch (createErr) {
      console.error('[city-health-providers] Échec création table:', createErr)
    }
  }
}

// GET — public (le citoyen scanne le QR et voit les données santé)
export async function GET(req: NextRequest) {
  // Auto-crée la table si elle n'existe pas
  await ensureTableExists()

  try {
    const url = new URL(req.url)
    const type = url.searchParams.get('type')
    const district = url.searchParams.get('district')
    const mairieId = url.searchParams.get('mairieId')

    const where: Record<string, unknown> = { status: 'active' }
    if (type) where.type = type
    if (district) where.district = { contains: district }
    if (mairieId) where.mairieId = mairieId

    const providers = await db.cityHealthProvider.findMany({
      where,
      orderBy: [{ isPremium: 'desc' }, { isOnDuty: 'desc' }, { name: 'asc' }],
      take: 100,
    })

    return ok({ providers, count: providers.length })
  } catch (err) {
    console.error('[city-health-providers] GET error:', err)
    // Si la table n'existe toujours pas, retourne une liste vide
    return ok({ providers: [], count: 0 })
  }
}

// POST — création (mairie connectée uniquement)
export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  // Auto-crée la table si elle n'existe pas
  await ensureTableExists()

  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    name?: string
    type?: string
    specialty?: string
    phone?: string
    whatsapp?: string
    address?: string
    district?: string
    lat?: number
    lng?: number
    hours?: string
    isOnDuty?: boolean
    description?: string
  }

  if (!b.name?.trim() || !b.type?.trim()) {
    return fail('Nom et type requis', 400)
  }

  const validTypes = ['pharmacie', 'medecin', 'clinique', 'centre_sante']
  if (!validTypes.includes(b.type)) {
    return fail('Type invalide (pharmacie, medecin, clinique, centre_sante)', 400)
  }

  try {
    const provider = await db.cityHealthProvider.create({
      data: {
        mairieId: ctx.mairieId,
        name: b.name.trim().slice(0, 120),
        type: b.type,
        specialty: b.specialty?.trim().slice(0, 80) || null,
        phone: b.phone?.trim().slice(0, 30) || null,
        whatsapp: b.whatsapp?.trim().slice(0, 30) || null,
        address: b.address?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        lat: typeof b.lat === 'number' ? b.lat : null,
        lng: typeof b.lng === 'number' ? b.lng : null,
        hours: b.hours?.trim().slice(0, 100) || null,
        isOnDuty: !!b.isOnDuty,
        description: b.description?.trim().slice(0, 300) || null,
      },
    })

    return ok({ provider }, 201)
  } catch (err) {
    console.error('[city-health-providers] POST error:', err)
    return fail('Erreur lors de la création', 500)
  }
}
