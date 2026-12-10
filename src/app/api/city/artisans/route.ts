// ============================================================
// /api/city/artisans
// ------------------------------------------------------------
// Ville Connectée — Annuaire des artisans de Dakar vérifiés
// par la mairie. GPS + calcul distance Haversine.
//
// GET  → liste des artisans vérifiés et actifs.
//        Filtres: ?district=xxx ?lat=X&lng=Y&radius=500 (Haversine)
//        Tri par distance si lat/lng fournis, sinon premium DESC, rating DESC.
//        Auto-seed de 8 artisans avec GPS si la base est vide.
// POST → crée un nouvel artisan (verified=false par défaut).
//        Body : { name, trade, phone, district?, address?, lat?, lng? }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import crypto from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Seed initial — 8 artisans Dakar avec GPS
// ---------------------------------------------------------------

const SEED_ARTISANS: ReadonlyArray<{
  name: string
  trade: string
  phone: string
  district: string
  premium: boolean
  lat: number
  lng: number
}> = [
  { name: 'Mamadou Sow', trade: 'Plombier', phone: '+221770100001', district: 'Plateau', premium: true, lat: 14.6928, lng: -17.4467 },
  { name: 'Aïssatou Fall', trade: 'Électricienne', phone: '+221770100002', district: 'Médina', premium: true, lat: 14.6730, lng: -17.4380 },
  { name: 'Ibrahima Ndiaye', trade: 'Menuisier', phone: '+221770100003', district: 'Grand Dakar', premium: false, lat: 14.7330, lng: -17.4640 },
  { name: 'Fatou Diop', trade: 'Couturière', phone: '+221770100004', district: 'Parcelles', premium: true, lat: 14.7500, lng: -17.4700 },
  { name: 'Moussa Bâ', trade: 'Mécanicien', phone: '+221770100005', district: 'Grand Dakar', premium: false, lat: 14.7280, lng: -17.4520 },
  { name: 'Khady Sarr', trade: 'Coiffeuse', phone: '+221770100006', district: 'Plateau', premium: true, lat: 14.6900, lng: -17.4430 },
  { name: 'Ousmane Cissé', trade: 'Maçon', phone: '+221770100007', district: 'Médina', premium: false, lat: 14.6760, lng: -17.4410 },
  { name: 'Awa Mbaye', trade: 'Tisseuse', phone: '+221770100008', district: 'Parcelles', premium: false, lat: 14.7520, lng: -17.4680 },
] as const

function seedRating(): number {
  return Math.round((4.5 + Math.random() * 0.5) * 10) / 10
}
function seedReviewCount(): number {
  return Math.floor(Math.random() * (80 - 5 + 1)) + 5
}
function seedContactCount(): number {
  return Math.floor(Math.random() * (250 - 10 + 1)) + 10
}

async function autoSeedIfEmpty(): Promise<void> {
  const count = await db.cityArtisan.count()
  if (count > 0) {
    // Update existing artisans that are missing GPS coordinates
    const withoutGps = await db.cityArtisan.findMany({
      where: { lat: null },
      select: { id: true, name: true },
    })
    if (withoutGps.length > 0) {
      for (const a of withoutGps) {
        const seedData = SEED_ARTISANS.find((s) => s.name === a.name)
        if (seedData) {
          await db.cityArtisan.update({
            where: { id: a.id },
            data: { lat: seedData.lat, lng: seedData.lng },
          })
        }
      }
      console.log(`[city-artisans] ${withoutGps.length} artisans mis à jour avec GPS`)
    }
    return
  }

  await db.cityArtisan.createMany({
    data: SEED_ARTISANS.map((a) => ({
      name: a.name,
      trade: a.trade,
      phone: a.phone,
      district: a.district,
      lat: a.lat,
      lng: a.lng,
      verified: true,
      premium: a.premium,
      rating: seedRating(),
      reviewCount: seedReviewCount(),
      contactCount: seedContactCount(),
      active: true,
    })),
  })

  console.log(
    `[city-artisans] Auto-seed initial : ${SEED_ARTISANS.length} artisans vérifiés créés avec GPS`,
  )
}

function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.replace(/[\s.-]/g, '')
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null
  return cleaned
}

// ---------------------------------------------------------------
// Haversine — distance en mètres entre 2 points GPS
// ---------------------------------------------------------------
function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000 // rayon Terre en mètres
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

// ---------------------------------------------------------------
// Sérialisation API
// ---------------------------------------------------------------
function serialize(a: {
  id: string
  qrToken: string | null
  name: string
  trade: string
  category?: string
  phone: string
  whatsapp?: string | null
  district: string | null
  address: string | null
  lat: number | null
  lng: number | null
  photoUrl?: string | null
  hours?: string | null
  description?: string | null
  verified: boolean
  premium: boolean
  status?: string
  menu?: string | null
  priceGrid?: string | null
  isSponsored?: boolean
  offerText?: string | null
  rating: number
  reviewCount: number
  contactCount: number
  active: boolean
  createdAt: Date
  updatedAt: Date
}, distance?: number) {
  return {
    id: a.id,
    qrToken: a.qrToken,
    name: a.name,
    trade: a.trade,
    category: a.category ?? 'artisan',
    phone: a.phone,
    whatsapp: a.whatsapp ?? null,
    district: a.district,
    address: a.address,
    lat: a.lat,
    lng: a.lng,
    photoUrl: a.photoUrl ?? null,
    hours: a.hours ?? null,
    description: a.description ?? null,
    verified: a.verified,
    premium: a.premium,
    status: a.status ?? 'approved',
    menu: a.menu ?? null,
    priceGrid: a.priceGrid ?? null,
    isSponsored: a.isSponsored ?? false,
    offerText: a.offerText ?? null,
    rating: a.rating,
    reviewCount: a.reviewCount,
    contactCount: a.contactCount,
    active: a.active,
    distance: distance ?? null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste des artisans vérifiés et actifs
// Params: ?district=xxx ?lat=X&lng=Y&radius=500 (Haversine)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  // autoSeedIfEmpty() désactivé : il créait 8 faux artisans avec des numéros
  // de téléphone non vérifiés (+22177010000X) et des notes fausses (4.5-5.0).
  // Les données de démo réelles sont créées par scripts/seed-city-demo.cjs
  // et scripts/seed-dieuppeul-demo.cjs au démarrage du conteneur.

  const url = new URL(req.url)
  const district = url.searchParams.get('district')
  const lat = url.searchParams.get('lat')
  const lng = url.searchParams.get('lng')
  const radius = url.searchParams.get('radius') ?? '500'
  const shopToken = url.searchParams.get('shop')

  // Mode QR code commerce : ?shop=<token> → retourne UN seul commerce
  // (pour le QR code affiché dans la boutique du commerçant)
  if (shopToken) {
    const shop = await db.cityArtisan.findFirst({
      where: { qrToken: shopToken, active: true },
    })
    if (!shop) return fail('Commerce introuvable', 404)
    return ok({ artisans: [serialize(shop)], count: 1 })
  }

  const where: { verified?: boolean; active?: boolean; district?: string } = {
    verified: true,
    active: true,
  }
  if (district && district.trim().length > 0) {
    where.district = { contains: district.trim() }
  }

  const artisans = await db.cityArtisan.findMany({
    where,
    orderBy: [{ premium: 'desc' }, { rating: 'desc' }],
  })

  // Si lat/lng fournis → calcul Haversine + filtre radius + tri par distance
  if (lat && lng) {
    const latNum = parseFloat(lat)
    const lngNum = parseFloat(lng)
    const radiusNum = parseFloat(radius)

    if (!isNaN(latNum) && !isNaN(lngNum) && !isNaN(radiusNum)) {
      const withDistance = artisans
        .filter((a) => a.lat != null && a.lng != null)
        .map((a) => ({
          ...a,
          _distance: haversine(latNum, lngNum, a.lat!, a.lng!),
        }))
        .filter((a) => a._distance <= radiusNum)
        .sort((a, b) => a._distance - b._distance)

      const serialized = withDistance.map((a) =>
        serialize(a, Math.round(a._distance)),
      )

      return ok({ artisans: serialized, count: serialized.length, filtered: true, radius: radiusNum })
    }
  }

  const serialized = artisans.map((a) => serialize(a))

  return ok({ artisans: serialized, count: serialized.length })
}

// ---------------------------------------------------------------
// POST — créer un nouvel artisan (en attente de validation mairie)
// Body : { name, trade, phone, district?, address?, lat?, lng? }
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    name?: string
    trade?: string
    phone?: string
    whatsapp?: string
    district?: string
    address?: string
    lat?: number
    lng?: number
    hours?: string
    description?: string
    category?: string
  }

  if (typeof b.name !== 'string' || b.name.trim().length < 2) {
    return fail('Le nom est obligatoire (min. 2 caractères)', 400)
  }
  if (b.name.trim().length > 80) {
    return fail('Le nom est trop long (max. 80 caractères)', 400)
  }
  const name = b.name.trim()

  if (typeof b.trade !== 'string' || b.trade.trim().length < 2) {
    return fail('Le métier est obligatoire (min. 2 caractères)', 400)
  }
  if (b.trade.trim().length > 60) {
    return fail('Le métier est trop long (max. 60 caractères)', 400)
  }
  const trade = b.trade.trim()

  const phone = normalizePhone(b.phone)
  if (!phone) {
    return fail(
      'Téléphone invalide (format attendu : +221 77 000 00 00 ou 770000000)',
      400,
    )
  }

  const existing = await db.cityArtisan.findFirst({
    where: { phone },
    select: { id: true, name: true },
  })
  if (existing) {
    return fail(
      `Ce numéro est déjà utilisé par « ${existing.name} ». Contactez la mairie si vous êtes le même artisan.`,
      409,
    )
  }

  let district: string | null = null
  if (b.district && typeof b.district === 'string') {
    district = b.district.trim().slice(0, 60) || null
  }

  let address: string | null = null
  if (b.address && typeof b.address === 'string') {
    address = b.address.trim().slice(0, 200) || null
  }

  // WhatsApp (optionnel) — normalisé comme le téléphone
  let whatsapp: string | null = null
  if (b.whatsapp && typeof b.whatsapp === 'string' && b.whatsapp.trim()) {
    whatsapp = normalizePhone(b.whatsapp)
  }

  // Horaires (optionnel) — ex: "Lun-Ven 8h-18h, Sam 8h-12h"
  let hours: string | null = null
  if (b.hours && typeof b.hours === 'string') {
    hours = b.hours.trim().slice(0, 100) || null
  }

  // Description (optionnel)
  let description: string | null = null
  if (b.description && typeof b.description === 'string') {
    description = b.description.trim().slice(0, 500) || null
  }

  // Catégorie (optionnel) — dérivée du trade si non fournie
  let category = 'artisan'
  if (b.category && typeof b.category === 'string') {
    category = b.category.trim().slice(0, 30)
  } else if (trade) {
    const t = trade.toLowerCase()
    if (t.includes('restaurant') || t.includes('resto')) category = 'restaurant'
    else if (t.includes('boutique') || t.includes('commerce')) category = 'commerce'
    else if (t.includes('coiff')) category = 'coiffure'
    else if (t.includes('mecan') || t.includes('mécan')) category = 'mecanicien'
    else if (t.includes('pharma')) category = 'commerce'
  }

  let lat: number | null = null
  let lng: number | null = null
  if (typeof b.lat === 'number' && typeof b.lng === 'number') {
    lat = b.lat
    lng = b.lng
  }

  // Génère un qrToken unique pour le QR code commerce (?shop=<token>)
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20)
  const rand = crypto.randomBytes(3).toString('hex')
  const qrToken = `${slug}-${rand}`

  const artisan = await db.cityArtisan.create({
    data: {
      qrToken,
      name,
      trade,
      category,
      phone,
      whatsapp,
      district,
      address,
      lat,
      lng,
      hours,
      description,
      verified: false,
      status: 'pending',
      premium: false,
      rating: 5.0,
      reviewCount: 0,
      contactCount: 0,
      active: true,
    },
  })

  console.log(
    `[city-artisans] Artisan « ${name} » (${trade}) inscrit — en attente de validation mairie`,
  )

  return ok(
    {
      artisan: serialize(artisan),
      message:
        'Inscription enregistrée. La mairie validera votre profil sous 48h ouvrées.',
    },
    201,
  )
}
