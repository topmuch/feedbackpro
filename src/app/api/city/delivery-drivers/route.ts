// ============================================================
// /api/city/delivery-drivers
// ------------------------------------------------------------
// Livreurs de quartier.
//
// GET  — public : liste des livreurs approuvés (filtre
//        ?district=, ?vehicleType=, ?phone= pour suivi citoyen).
// POST — public : inscription livreur (citoyen). Statut pending
//        par défaut, la mairie approuve ensuite.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureTableExists() {
  try {
    await db.cityDeliveryDriver.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityDeliveryDriver" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "mairieId" TEXT,
          "plateId" TEXT,
          "qrToken" TEXT,
          "name" TEXT NOT NULL,
          "phone" TEXT NOT NULL,
          "email" TEXT,
          "vehicleType" TEXT NOT NULL,
          "vehiclePlate" TEXT,
          "licenseNumber" TEXT,
          "zones" TEXT,
          "experience" TEXT,
          "status" TEXT NOT NULL DEFAULT 'pending',
          "rating" REAL NOT NULL DEFAULT 0,
          "totalDeliveries" INTEGER NOT NULL DEFAULT 0,
          "approvedBy" TEXT,
          "approvedAt" DATETIME,
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityDeliveryDriver_mairieId_idx" ON "CityDeliveryDriver"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityDeliveryDriver_status_idx" ON "CityDeliveryDriver"("status")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityDeliveryDriver_vehicleType_idx" ON "CityDeliveryDriver"("vehicleType")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityDeliveryDriver_phone_idx" ON "CityDeliveryDriver"("phone")`)
      console.log('[city-delivery-drivers] Table CityDeliveryDriver créée automatiquement')
    } catch (createErr) {
      console.error('[city-delivery-drivers] Échec création table:', createErr)
    }
  }
}

const VALID_VEHICLES = ['moto', 'voiture', 'velo', 'tricycle']

// GET — public
export async function GET(req: NextRequest) {
  await ensureTableExists()
  try {
    const url = new URL(req.url)
    const district = url.searchParams.get('district')
    const vehicleType = url.searchParams.get('vehicleType')
    const phone = url.searchParams.get('phone')

    // Suivi citoyen : ?phone= → renvoie les inscriptions du livreur (tous statuts)
    if (phone) {
      const drivers = await db.cityDeliveryDriver.findMany({
        where: { phone },
        orderBy: { createdAt: 'desc' },
        take: 10,
      })
      return ok({ drivers })
    }

    // Si mairie connectée → renvoie TOUS les livreurs de sa mairie (tous statuts)
    const mairieCtx = await requireCityMairie(req)
    if (mairieCtx) {
      const status = url.searchParams.get('status')
      const where: Record<string, unknown> = { mairieId: mairieCtx.mairieId }
      if (status) where.status = status
      const drivers = await db.cityDeliveryDriver.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 200,
      })
      return ok({ drivers, count: drivers.length })
    }

    // Liste publique : livreurs approuvés seulement
    const where: Record<string, unknown> = { status: 'approved' }
    if (vehicleType) where.vehicleType = vehicleType

    const drivers = await db.cityDeliveryDriver.findMany({
      where,
      orderBy: [{ rating: 'desc' }, { totalDeliveries: 'desc' }],
      take: 50,
    })

    // Filtrage par district (zones contient le district en csv)
    let filtered = drivers
    if (district) {
      filtered = drivers.filter((d) => {
        if (!d.zones) return true // pas de zone = dessert partout
        return d.zones.split(',').map((z) => z.trim().toLowerCase()).includes(district.toLowerCase())
      })
    }

    return ok({ drivers: filtered, count: filtered.length })
  } catch (err) {
    console.error('[city-delivery-drivers] GET error:', err)
    return ok({ drivers: [], count: 0 })
  }
}

// POST — public : inscription livreur
export async function POST(req: NextRequest) {
  await ensureTableExists()
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    name?: string
    phone?: string
    email?: string
    vehicleType?: string
    vehiclePlate?: string
    licenseNumber?: string
    zones?: string
    experience?: string
    plateId?: string
    qrToken?: string
    mairieId?: string
  }

  if (!b.name?.trim() || !b.phone?.trim() || !b.vehicleType?.trim()) {
    return fail('Nom, téléphone et type de véhicule requis', 400)
  }
  if (!VALID_VEHICLES.includes(b.vehicleType)) {
    return fail(`Type de véhicule invalide (${VALID_VEHICLES.join(', ')})`, 400)
  }

  try {
    const driver = await db.cityDeliveryDriver.create({
      data: {
        name: b.name.trim().slice(0, 80),
        phone: b.phone.trim().slice(0, 30),
        email: b.email?.trim().slice(0, 100) || null,
        vehicleType: b.vehicleType,
        vehiclePlate: b.vehiclePlate?.trim().slice(0, 30) || null,
        licenseNumber: b.licenseNumber?.trim().slice(0, 40) || null,
        zones: b.zones?.trim().slice(0, 300) || null,
        experience: b.experience?.trim().slice(0, 100) || null,
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
        mairieId: b.mairieId || null,
        // Auto-validation : le livreur est immédiatement visible (statut
        // approved) — la mairie peut le désactiver ensuite si besoin.
        status: 'approved',
        approvedAt: new Date(),
      },
    })
    return ok({ driver }, 201)
  } catch (err) {
    console.error('[city-delivery-drivers] POST error:', err)
    return fail('Erreur lors de l\'inscription', 500)
  }
}
