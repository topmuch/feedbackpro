// ============================================================
// /api/hotel/info-sections
// ------------------------------------------------------------
// Hôtellerie Connectée — QR Hôtel (visiteurs) : rubriques d'infos
// Contenu de la page "Accueil Visiteurs" scannée à l'entrée.
// 6 catégories : restaurant | pool | spa | sport | events | services
//
// GET   ?qrToken=<token>   (PUBLIC — page visiteur)
//       sinon guarded      (dashboard — liste complète)
// POST  (guarded requireHotelStaff — dashboard)
//   Body : { category, title, body?, schedule?, price?, floorHint?,
//            image?, sortOrder?, active? }
// PATCH ?id=<id>  (guarded) — mise à jour partielle
// DELETE ?id=<id> (guarded) — suppression
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = new Set(['restaurant', 'pool', 'spa', 'sport', 'events', 'services'])

function serialize(s: {
  id: string
  hotelId: string
  category: string
  title: string
  body: string | null
  schedule: string | null
  price: string | null
  floorHint: string | null
  image: string | null
  sortOrder: number
  active: boolean
}) {
  return {
    id: s.id,
    hotelId: s.hotelId,
    category: s.category,
    title: s.title,
    body: s.body,
    schedule: s.schedule,
    price: s.price,
    floorHint: s.floorHint,
    image: s.image,
    sortOrder: s.sortOrder,
    active: s.active,
  }
}

// ---------------------------------------------------------------
// GET — liste des rubriques
//   ?qrToken= → public (page visiteur, résout l'hôtel via le token)
//   sinon     → guarded (dashboard)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  let hotelId = url.searchParams.get('hotelId')

  if (!hotelId) {
    const qrToken = url.searchParams.get('qrToken')
    if (qrToken && qrToken.trim().length > 0) {
      const loc = await db.hotelLocation.findUnique({ where: { qrToken: qrToken.trim() } })
      if (!loc) return fail('Emplacement introuvable', 404)
      hotelId = loc.hotelId
    }
  }

  if (!hotelId || hotelId.trim().length === 0) {
    const ctx = await requireHotelStaff(req)
    if (!ctx) return fail('hotelId ou qrToken requis', 400)
    hotelId = ctx.hotelId
  }

  const sections = await db.hotelInfoSection.findMany({
    where: { hotelId: hotelId.trim() },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    take: 200,
  })

  return ok({ sections: sections.map(serialize), count: sections.length })
}

// ---------------------------------------------------------------
// POST — créer une rubrique (guarded)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>

  if (typeof b.title !== 'string' || b.title.trim().length === 0) {
    return fail('title requis', 400)
  }
  if (typeof b.category !== 'string' || !VALID_CATEGORIES.has(b.category)) {
    return fail('category invalide (restaurant | pool | spa | sport | events | services)', 400)
  }

  const str = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null

  const section = await db.hotelInfoSection.create({
    data: {
      hotelId,
      category: b.category,
      title: b.title.trim().slice(0, 160),
      body: str(b.body, 2000),
      schedule: str(b.schedule, 80),
      price: str(b.price, 60),
      floorHint: str(b.floorHint, 80),
      image: str(b.image, 1000),
      sortOrder: typeof b.sortOrder === 'number' ? Math.round(b.sortOrder) : 0,
      active: b.active !== false,
    },
  })

  return ok({ section: serialize(section) }, 201)
}

// ---------------------------------------------------------------
// PATCH ?id= — mise à jour partielle (guarded)
// ---------------------------------------------------------------
export async function PATCH(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return fail('id requis', 400)

  const existing = await db.hotelInfoSection.findUnique({ where: { id } })
  if (!existing || existing.hotelId !== hotelId) return fail('Rubrique introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const b = body as Record<string, unknown>

  const str = (v: unknown, max: number): string | null | undefined => {
    if (v === null) return null
    if (typeof v === 'string') return v.trim().length > 0 ? v.trim().slice(0, max) : null
    return undefined
  }

  const data: Record<string, unknown> = {}
  if (typeof b.category === 'string' && VALID_CATEGORIES.has(b.category)) data.category = b.category
  if (typeof b.title === 'string' && b.title.trim().length > 0) data.title = b.title.trim().slice(0, 160)
  const bodyV = str(b.body, 2000); if (bodyV !== undefined) data.body = bodyV
  const schedV = str(b.schedule, 80); if (schedV !== undefined) data.schedule = schedV
  const priceV = str(b.price, 60); if (priceV !== undefined) data.price = priceV
  const floorV = str(b.floorHint, 80); if (floorV !== undefined) data.floorHint = floorV
  const imgV = str(b.image, 1000); if (imgV !== undefined) data.image = imgV
  if (typeof b.sortOrder === 'number') data.sortOrder = Math.round(b.sortOrder)
  if (typeof b.active === 'boolean') data.active = b.active

  const section = await db.hotelInfoSection.update({ where: { id }, data })

  return ok({ section: serialize(section) })
}

// ---------------------------------------------------------------
// DELETE ?id= — suppression (guarded)
// ---------------------------------------------------------------
export async function DELETE(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return fail('id requis', 400)

  const existing = await db.hotelInfoSection.findUnique({ where: { id } })
  if (!existing || existing.hotelId !== hotelId) return fail('Rubrique introuvable', 404)

  await db.hotelInfoSection.delete({ where: { id } })

  return ok({ deleted: true })
}
