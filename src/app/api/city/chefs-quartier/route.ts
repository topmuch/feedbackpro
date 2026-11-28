// ============================================================
// /api/city/chefs-quartier
// ------------------------------------------------------------
// Ville Connectée — Chefs de quartier (annuaire par commune).
//
// GET  → requireCityMairie : renvoie les chefs configurés pour la
//        mairie courante + la liste complète des 53 communes de la
//        région de Dakar (depuis city-seed-data.ts) pour que le
//        dashboard puisse distinguer communes configurées / non
//        configurées.
// POST → requireCityMairie : upsert (mairieId, communeCode) du chef
//        de quartier. Trace l'action dans CityAuditLog
//        (action="chef_quartier_update", targetType="chef_quartier").
// Body POST : { communeCode, communeName, chefName, phone?,
//               whatsapp?, email?, hours?, address? }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'
import { DAKAR_REGION } from '@/lib/city-seed-data'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Helpers — sérialisation & validation
// ---------------------------------------------------------------

function serializeChef(c: {
  id: string
  mairieId: string | null
  communeCode: string
  communeName: string
  chefName: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  hours: string | null
  address: string | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: c.id,
    mairieId: c.mairieId,
    communeCode: c.communeCode,
    communeName: c.communeName,
    chefName: c.chefName,
    phone: c.phone,
    whatsapp: c.whatsapp,
    email: c.email,
    hours: c.hours,
    address: c.address,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }
}

/** Aplatie les 53 communes par département (Dakar, Pikine, …). */
function allCommunesForClient() {
  return DAKAR_REGION.map((dept) => ({
    department: dept.name,
    communes: dept.communes.map((c) => ({
      code: c.code,
      name: c.name,
      department: c.department,
      centerLat: c.centerLat,
      centerLng: c.centerLng,
    })),
  }))
}

function cleanString(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const trimmed = v.trim()
  if (trimmed.length === 0) return null
  return trimmed.slice(0, max)
}

// ---------------------------------------------------------------
// GET — chefs configurés + liste des 53 communes
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const chefs = await db.cityChefQuartier.findMany({
    where: { mairieId: ctx.mairieId },
    orderBy: { communeName: 'asc' },
  })

  return ok({
    chefs: chefs.map(serializeChef),
    departments: allCommunesForClient(),
    totalCommunes: DAKAR_REGION.reduce((acc, d) => acc + d.communes.length, 0),
  })
}

// ---------------------------------------------------------------
// POST — upsert (mairieId, communeCode)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    communeCode?: string
    communeName?: string
    chefName?: string
    phone?: string
    whatsapp?: string
    email?: string
    hours?: string
    address?: string
  }

  // --- Validation ---
  if (typeof b.communeCode !== 'string' || b.communeCode.trim().length === 0) {
    return fail('communeCode requis', 400)
  }
  const communeCode = b.communeCode.trim().toUpperCase().slice(0, 12)

  if (typeof b.communeName !== 'string' || b.communeName.trim().length === 0) {
    return fail('communeName requis', 400)
  }
  const communeName = b.communeName.trim().slice(0, 80)

  if (typeof b.chefName !== 'string' || b.chefName.trim().length < 2) {
    return fail('chefName requis (min. 2 caractères)', 400)
  }
  const chefName = b.chefName.trim().slice(0, 80)

  const phone = cleanString(b.phone, 30)
  const whatsapp = cleanString(b.whatsapp, 30)
  const email = cleanString(b.email, 120)
  const hours = cleanString(b.hours, 120)
  const address = cleanString(b.address, 200)

  // --- Upsert manuel (pas de @@unique sur (mairieId, communeCode)) ---
  const existing = await db.cityChefQuartier.findFirst({
    where: {
      mairieId: ctx.mairieId,
      communeCode,
    },
  })

  let row
  if (existing) {
    row = await db.cityChefQuartier.update({
      where: { id: existing.id },
      data: {
        communeName,
        chefName,
        phone,
        whatsapp,
        email,
        hours,
        address,
      },
    })
  } else {
    row = await db.cityChefQuartier.create({
      data: {
        mairieId: ctx.mairieId,
        communeCode,
        communeName,
        chefName,
        phone,
        whatsapp,
        email,
        hours,
        address,
      },
    })
  }

  // --- Audit log ---
  await db.cityAuditLog.create({
    data: {
      mairieId: ctx.mairieId,
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'chef_quartier_update',
      targetType: 'chef_quartier',
      targetId: row.id,
      metadata: JSON.stringify({
        communeCode,
        communeName,
        chefName,
        mode: existing ? 'update' : 'create',
      }),
    },
  })

  console.log(
    `[city-chefs-quartier] 👤 Chef ${existing ? 'mis à jour' : 'créé'} pour ` +
      `${communeName} (${communeCode}) → ${chefName}`,
  )

  return ok({ chef: serializeChef(row) }, existing ? 200 : 201)
}
