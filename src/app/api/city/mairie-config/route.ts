// ============================================================
// /api/city/mairie-config — GET + POST
// ------------------------------------------------------------
// Chaque mairie configure SES propres coordonnées (multi-tenant) :
//   - secretariatEmail (notifications RDV)
//   - directorEmail (escalades 24h + rapports quotidiens)
//   - directorPhone (SMS escalades)
//   - communeCode/communeName/department (identité mairie)
//   - contactPhone/contactEmail (coordonnées publiques citoyen)
//
// Le moteur de notifications résout secretariat/director depuis CityMairie
// via ctx.mairieId (plus de variable d'env globale).
//
// requireCityMairie : seule la mairie connectée peut lire/modifier SA config.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'
import { DAKAR_REGION } from '@/lib/city-seed-data'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET — retourne la config CityMairie de la mairie connectée (+ liste communes)
export async function GET(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const mairie = await db.cityMairie.findUnique({
    where: { userId: ctx.mairieId },
  })

  // Liste des 53 communes pour le sélecteur (si la mairie veut changer sa commune)
  const communes = DAKAR_REGION.flatMap((dept) =>
    dept.communes.map((c) => ({ code: c.code, name: c.name, department: dept.department })),
  )

  return ok({
    mairie: mairie
      ? {
          communeCode: mairie.communeCode,
          communeName: mairie.communeName,
          department: mairie.department,
          contactPhone: mairie.contactPhone,
          contactEmail: mairie.contactEmail,
          secretariatEmail: mairie.secretariatEmail,
          directorEmail: mairie.directorEmail,
          directorPhone: mairie.directorPhone,
          plan: mairie.plan,
        }
      : null,
    communes,
  })
}

// POST — upsert la config CityMairie de la mairie connectée
export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Body JSON invalide', 400)

  const b = body as {
    communeCode?: string
    communeName?: string
    department?: string
    contactPhone?: string
    contactEmail?: string
    secretariatEmail?: string
    directorEmail?: string
    directorPhone?: string
  }

  // Validation email (format simple)
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (b.secretariatEmail && !emailRegex.test(b.secretariatEmail)) {
    return fail('Email secretariat invalide', 400)
  }
  if (b.directorEmail && !emailRegex.test(b.directorEmail)) {
    return fail('Email director invalide', 400)
  }
  if (b.contactEmail && !emailRegex.test(b.contactEmail)) {
    return fail('Email contact invalide', 400)
  }

  // Résolution communeName/department depuis le seed si seul communeCode est fourni
  let communeName = b.communeName?.trim() || undefined
  let department = b.department?.trim() || undefined
  if (b.communeCode && (!communeName || !department)) {
    const found = DAKAR_REGION.flatMap((d) =>
      d.communes.map((c) => ({ ...c, department: d.department })),
    ).find((c) => c.code === b.communeCode)
    if (found) {
      communeName = communeName || found.name
      department = department || found.department
    }
  }

  const data = {
    communeCode: b.communeCode?.trim() || null,
    communeName: communeName ?? null,
    department: department ?? null,
    contactPhone: b.contactPhone?.trim() || null,
    contactEmail: b.contactEmail?.trim() || null,
    secretariatEmail: b.secretariatEmail?.trim() || null,
    directorEmail: b.directorEmail?.trim() || null,
    directorPhone: b.directorPhone?.trim() || null,
  }

  const upserted = await db.cityMairie.upsert({
    where: { userId: ctx.mairieId },
    create: { userId: ctx.mairieId, ...data },
    update: data,
  })

  // Audit log
  await db.cityAuditLog
    .create({
      data: {
        mairieId: ctx.mairieId,
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'mairie_config_update',
        targetType: 'mairie',
        targetId: upserted.id,
        metadata: JSON.stringify({ fields: Object.keys(data) }),
      },
    })
    .catch(() => {})

  return ok({
    mairie: {
      communeCode: upserted.communeCode,
      communeName: upserted.communeName,
      department: upserted.department,
      contactPhone: upserted.contactPhone,
      contactEmail: upserted.contactEmail,
      secretariatEmail: upserted.secretariatEmail,
      directorEmail: upserted.directorEmail,
      directorPhone: upserted.directorPhone,
    },
  })
}
