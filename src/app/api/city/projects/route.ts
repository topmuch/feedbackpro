// ============================================================
// /api/city/projects
// ------------------------------------------------------------
// Projets municipaux (voirie, éclairage, urbanisme…).
//
// GET  — public : liste des projets (filtre ?sector=, ?status=, ?district=)
// POST — mairie connectée : crée un projet
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureTableExists() {
  try {
    await db.cityProject.count()
  } catch {
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "CityProject" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "mairieId" TEXT,
          "title" TEXT NOT NULL,
          "description" TEXT,
          "sector" TEXT NOT NULL,
          "status" TEXT NOT NULL DEFAULT 'ongoing',
          "progress" INTEGER NOT NULL DEFAULT 0,
          "startDate" DATETIME,
          "endDate" DATETIME,
          "location" TEXT,
          "district" TEXT,
          "imageUrl" TEXT,
          "budget" INTEGER NOT NULL DEFAULT 0,
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL
        )
      `)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityProject_mairieId_idx" ON "CityProject"("mairieId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityProject_sector_idx" ON "CityProject"("sector")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityProject_status_idx" ON "CityProject"("status")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityProject_district_idx" ON "CityProject"("district")`)
      console.log('[city-projects] Table CityProject créée automatiquement')
    } catch (createErr) {
      console.error('[city-projects] Échec création table:', createErr)
    }
  }
}

const VALID_SECTORS = ['Voirie', 'Éclairage', 'Eau', 'Urbanisme', 'Transport', 'Environnement', 'Santé', 'Éducation', 'Culture', 'Sport', 'Autre']
const VALID_STATUSES = ['planned', 'ongoing', 'completed']

// GET — public (citoyen) OU mairie (tous statuts)
export async function GET(req: NextRequest) {
  await ensureTableExists()
  try {
    const url = new URL(req.url)
    const sector = url.searchParams.get('sector')
    const status = url.searchParams.get('status')
    const district = url.searchParams.get('district')

    const mairieCtx = await requireCityMairie(req)
    // Construction du where :
    // - Public : status planned/ongoing seulement (les projets terminés
    //   ne sont plus affichés sur les QR citoyens).
    //   IMPORTANT : le paramètre ?status= ne peut pas élargir cette
    //   restriction — un citoyen ne peut pas forcer ?status=completed.
    // - Mairie : ses projets + ceux sans mairie (null), tous statuts.
    // - District : si fourni, on inclut aussi les projets SANS district
    //   (null) pour qu'ils s'affichent partout (pas seulement dans un quartier)
    const where: Record<string, unknown> = {}
    if (mairieCtx) {
      where.OR = [{ mairieId: mairieCtx.mairieId }, { mairieId: null }]
      // Mairie : peut filtrer par n'importe quel statut (planned/ongoing/completed)
      if (status) where.status = status
    } else {
      // Public : restriction stricte aux statuts visibles citoyen.
      // ?status= peut seulement affiner (planned OU ongoing), jamais élargir.
      if (status && (status === 'planned' || status === 'ongoing')) {
        where.status = status
      } else {
        where.status = { in: ['planned', 'ongoing'] }
      }
    }
    if (sector) where.sector = sector
    if (district) {
      // Inclut les projets du district + ceux sans district (visibles par tous)
      where.AND = [{ OR: [{ district }, { district: null }] }]
    }

    const projects = await db.cityProject.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    })
    return ok({ projects, count: projects.length })
  } catch (err) {
    console.error('[city-projects] GET error:', err)
    return ok({ projects: [], count: 0 })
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
    sector?: string
    status?: string
    progress?: number
    startDate?: string
    endDate?: string
    location?: string
    district?: string
    imageUrl?: string
    budget?: number
  }

  if (!b.title?.trim() || !b.sector?.trim()) {
    return fail('Titre et secteur requis', 400)
  }
  if (!VALID_SECTORS.includes(b.sector)) {
    return fail(`Secteur invalide (${VALID_SECTORS.join(', ')})`, 400)
  }
  if (b.status && !VALID_STATUSES.includes(b.status)) {
    return fail(`Statut invalide (${VALID_STATUSES.join(', ')})`, 400)
  }

  try {
    const project = await db.cityProject.create({
      data: {
        mairieId: ctx.mairieId,
        title: b.title.trim().slice(0, 200),
        description: b.description?.trim().slice(0, 800) || null,
        sector: b.sector,
        status: b.status && VALID_STATUSES.includes(b.status) ? b.status : 'ongoing',
        progress: typeof b.progress === 'number' ? Math.max(0, Math.min(100, Math.floor(b.progress))) : 0,
        startDate: b.startDate ? new Date(b.startDate) : null,
        endDate: b.endDate ? new Date(b.endDate) : null,
        location: b.location?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        imageUrl: b.imageUrl?.trim().slice(0, 500) || null,
        budget: typeof b.budget === 'number' ? Math.max(0, Math.floor(b.budget)) : 0,
      },
    })
    return ok({ project }, 201)
  } catch (err) {
    console.error('[city-projects] POST error:', err)
    return fail('Erreur lors de la création', 500)
  }
}
