// ============================================================
// /api/city/chefs-quartier/[communeCode]
// ------------------------------------------------------------
// Ville Connectée — Endpoint PUBLIC (citoyens).
// Renvoie le chef de quartier pour une commune donnée, toutes
// mairies confondues (premier trouvé, ordre createdAt).
//
// GET → { ok: true, data: { ...chef } | null }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// GET — chef de quartier public (citoyens)
// ---------------------------------------------------------------
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ communeCode: string }> },
) {
  const { communeCode } = await params
  if (!communeCode) return fail('communeCode requis', 400)

  const normalized = communeCode.trim().toUpperCase()

  // Public — aucune authentification. On renvoie le premier chef trouvé
  // pour ce code commune, indépendamment de la mairie (cas d'usage citoyen).
  const chef = await db.cityChefQuartier.findFirst({
    where: { communeCode: normalized },
    orderBy: { createdAt: 'asc' },
  })

  if (!chef) {
    return ok(null)
  }

  return ok({
    id: chef.id,
    communeCode: chef.communeCode,
    communeName: chef.communeName,
    chefName: chef.chefName,
    phone: chef.phone,
    whatsapp: chef.whatsapp,
    email: chef.email,
    hours: chef.hours,
    address: chef.address,
    createdAt: chef.createdAt.toISOString(),
    updatedAt: chef.updatedAt.toISOString(),
  })
}
