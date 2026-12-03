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

// GET — public (le citoyen scanne le QR et voit les données santé)
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const type = url.searchParams.get('type') // pharmacie | medecin | clinique | centre_sante
  const district = url.searchParams.get('district')
  const mairieId = url.searchParams.get('mairieId')

  const where: Record<string, unknown> = { status: 'active' }
  if (type) where.type = type
  if (district) where.district = district
  if (mairieId) where.mairieId = mairieId

  const providers = await db.cityHealthProvider.findMany({
    where,
    orderBy: [{ isPremium: 'desc' }, { isOnDuty: 'desc' }, { name: 'asc' }],
    take: 100,
  })

  return ok({ providers, count: providers.length })
}

// POST — création (mairie connectée uniquement)
export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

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
}
