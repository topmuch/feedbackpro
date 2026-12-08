// ============================================================
// /api/city/businesses
// ------------------------------------------------------------
// Ville Connectée — Annuaire self-service des commerces et
// artisans de Dakar (vitrine + GPS + offre flash premium).
//
// POST → Self-service create business listing (artisan ou commerce).
//        Body : { name, trade, category, phone, whatsapp?, district?,
//                  address?, lat?, lng?, photoUrl?, hours?,
//                  description?, requestedPlan?, menu?, priceGrid?,
//                  plateId? }
//        category ∈ { artisan, commerce, restaurant, coiffure,
//                     mecanicien, telephonie, nettoyage }
//        Crée avec status="pending", verified=false, rating=0 —
//        NI standard NI premium ne sont auto-validés : la mairie doit
//        approuver chaque inscription dans son dashboard (sécurité :
//        avant, les standards apparaissaient "vérifiés 5.0" sans contrôle).
//        Rate limit : 5 inscriptions / IP / 10 minutes.
//        Retourne 201 { ok: true, data: { business: { id, status } } }
//
// GET  → Liste businesses avec filtres optionnels + pagination.
//        Query : ?lat=X&lng=Y&radius=500 (Haversine, défaut 500m),
//                ?category=Z, ?status=approved (défaut: approved+verified),
//                ?district=X,
//                ?page=1&pageSize=20 (max pageSize=50)
//        Si lat/lng fournis → calcul distance, filtre radius, tri distance.
//        Retourne { ok: true, data: { businesses: [{..., distance?}],
//                                     total, page, pageSize, totalPages } }
//
// NOTE: Le modèle Prisma est CityArtisan (utilisé pour les artisans
// ET les commerces — le champ `category` distingue les deux).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { dispatchNotification } from '@/lib/notification-engine'
import { requireCityMairie } from '@/lib/guards'
import { limiteTaux } from '@/lib/rate-limit'
import crypto from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Constantes de validation
// ---------------------------------------------------------------

const VALID_CATEGORIES = new Set([
  'artisan',
  'commerce',
  'restaurant',
  'coiffure',
  'mecanicien',
  'telephonie',
  'nettoyage',
])

/** Normalise un numéro de téléphone (supprime espaces, ., -). */
function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.replace(/[\s.-]/g, '')
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null
  return cleaned
}

/**
 * Distance Haversine en mètres entre 2 points GPS.
 * Formule compacte (task spec) :
 *   acos(sin(φ1)·sin(φ2) + cos(φ1)·cos(φ2)·cos(Δλ)) × R
 * avec R = 6371000 m. Les lat/lng doivent être en radians.
 */
function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const r1 = toRad(lat1)
  const r2 = toRad(lat2)
  const dLng = toRad(lng2 - lng1)
  return (
    Math.acos(
      Math.sin(r1) * Math.sin(r2) +
        Math.cos(r1) * Math.cos(r2) * Math.cos(dLng),
    ) * 6371000
  )
}

/** Parse un nombre (lat/lng/radius) depuis number ou string. */
function parseNumber(
  value: string | null,
  min: number,
  max: number,
  label: string,
): number | null {
  if (value === null) return null
  const parsed = parseFloat(value)
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    return null
  }
  return parsed
}

// ---------------------------------------------------------------
// POST — Self-service create business listing
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  // Rate limit : 5 inscriptions par IP sur 10 minutes (anti-spam /
  // création de faux commerces "verified 5.0"). Limite à la source pour
  // protéger la file d'approbation mairie.
  const rateLimited = limiteTaux(req, 'city_business_register', {
    max: 5,
    fenetreMs: 10 * 60 * 1000, // 10 minutes
  })
  if (rateLimited) return rateLimited

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    name?: string
    trade?: string
    category?: string
    phone?: string
    whatsapp?: string
    district?: string
    address?: string
    lat?: number
    lng?: number
    photoUrl?: string
    hours?: string
    description?: string
    requestedPlan?: string
    menu?: string
    priceGrid?: string
    plateId?: string
  }

  // --- name (obligatoire, 2-80) ---
  if (typeof b.name !== 'string' || b.name.trim().length < 2) {
    console.log('[city-businesses] name manquant ou trop court')
    return fail('Le nom est obligatoire (min. 2 caractères)', 400)
  }
  if (b.name.trim().length > 80) {
    return fail('Le nom est trop long (max. 80 caractères)', 400)
  }
  const name = b.name.trim()

  // --- trade (obligatoire, 2-60) ---
  if (typeof b.trade !== 'string' || b.trade.trim().length < 2) {
    console.log('[city-businesses] trade manquant ou trop court')
    return fail('Le métier/activité est obligatoire (min. 2 caractères)', 400)
  }
  if (b.trade.trim().length > 60) {
    return fail('Le métier est trop long (max. 60 caractères)', 400)
  }
  const trade = b.trade.trim()

  // --- category (obligatoire, dans la liste valide) ---
  if (typeof b.category !== 'string' || !VALID_CATEGORIES.has(b.category)) {
    console.log(
      `[city-businesses] category invalide: ${String(b.category).slice(0, 40)}`,
    )
    return fail(
      'category invalide : doit être artisan, commerce, restaurant, coiffure, mecanicien, telephonie ou nettoyage',
      400,
    )
  }
  const category = b.category

  // --- phone (obligatoire, format valide) ---
  const phone = normalizePhone(b.phone)
  if (!phone) {
    console.log('[city-businesses] phone invalide')
    return fail(
      'Téléphone invalide (format attendu : +221 77 000 00 00 ou 770000000)',
      400,
    )
  }

  // --- whatsapp (optionnel) ---
  let whatsapp: string | null = null
  if (b.whatsapp !== undefined && b.whatsapp !== null) {
    whatsapp = normalizePhone(b.whatsapp)
    if (!whatsapp) {
      return fail('whatsapp invalide (même format que phone)', 400)
    }
  }

  // --- Champs texte optionnels ---
  let district: string | null = null
  let address: string | null = null
  let hours: string | null = null
  let description: string | null = null

  if (b.district && typeof b.district === 'string') {
    district = b.district.trim().slice(0, 60) || null
  }
  if (b.address && typeof b.address === 'string') {
    address = b.address.trim().slice(0, 200) || null
  }
  if (b.hours && typeof b.hours === 'string') {
    hours = b.hours.trim().slice(0, 200) || null
  }
  if (b.description && typeof b.description === 'string') {
    description = b.description.trim().slice(0, 1000) || null
  }

  // --- photoUrl (optionnel, data URL ou URL HTTP) ---
  let photoUrl: string | null = null
  if (b.photoUrl && typeof b.photoUrl === 'string') {
    photoUrl = b.photoUrl.trim().slice(0, 500_000) || null
  }

  // --- lat/lng (optionnels, validés) ---
  let lat: number | null = null
  let lng: number | null = null
  if (typeof b.lat === 'number' && typeof b.lng === 'number') {
    if (b.lat < -90 || b.lat > 90) {
      return fail('lat invalide (latitude -90..90)', 400)
    }
    if (b.lng < -180 || b.lng > 180) {
      return fail('lng invalide (longitude -180..180)', 400)
    }
    lat = b.lat
    lng = b.lng
  } else if (b.lat !== undefined || b.lng !== undefined) {
    // lat fourni sans lng ou inversement → incohérent
    return fail('lat et lng doivent être fournis ensemble', 400)
  }

  // ---------------------------------------------------------------
  // Plan : standard (auto-validé) ou premium (dossier + paiement mairie)
  // ---------------------------------------------------------------
  const requestedPlan = b.requestedPlan === 'premium' ? 'premium' : 'standard'

  // Génère un numéro de dossier pour les premium (ex: 1544DFF)
  const generateDossier = () => {
    const nums = Math.floor(1000 + Math.random() * 9000)
    const letters = Array.from({ length: 3 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    ).join('')
    return `${nums}${letters}`
  }

  // Menu / priceGrid (pour premium — l'artisan configure ses produits)
  let menuJson: string | null = null
  if (typeof b.menu === 'string' && b.menu.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(b.menu)
      if (Array.isArray(parsed) && parsed.length <= 10) menuJson = b.menu.trim().slice(0, 500_000)
    } catch { /* ignore */ }
  }
  let priceGridJson: string | null = null
  if (typeof b.priceGrid === 'string' && b.priceGrid.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(b.priceGrid)
      if (Array.isArray(parsed) && parsed.length <= 10) priceGridJson = b.priceGrid.trim().slice(0, 500_000)
    } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------
  // Création
  // - Standard ET Premium → status="pending", verified=false.
  //   AVANT : les standards étaient auto-validés (verified=true,
  //   status=approved, rating=5.0) → faille de confiance : n'importe
  //   qui pouvait créer un commerce "vérifié 5 étoiles" sans contrôle.
  //   MAINTENANT : tout business part en attente d'approbation mairie,
  //   rating=0 (aucune note fantôme), reviewCount=0. La mairie approuve
  //   dans son dashboard (/api/city/businesses/[id] PATCH).
  // - Premium → numéro de dossier (paiement mairie pour activation).
  // ---------------------------------------------------------------
  const isPremium = requestedPlan === 'premium'
  const dossierNumber = isPremium ? generateDossier() : null

  // Pour premium, on stocke le numéro de dossier dans la description
  const finalDescription = isPremium
    ? `${description || ''}${description ? ' — ' : ''}[DOSSIER PREMIUM: ${dossierNumber} — Paiement à la mairie pour activation]`
    : description

  // mairieId : si la plaque est fournie dans le payload, on dérive le
  // mairieId depuis la plaque (tenant scoping). Sinon, on laisse null —
  // la mairie revendiquera le commerce lors de l'approbation.
  let mairieId: string | null = null
  if (typeof b.plateId === 'string' && b.plateId.trim().length > 0) {
    const plate = await db.cityPlate.findUnique({
      where: { id: b.plateId.trim() },
      select: { mairieId: true },
    })
    mairieId = plate?.mairieId ?? null
  }

  // Génère un qrToken unique pour le QR code commerce (?shop=<token>)
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20)
  const rand = crypto.randomBytes(3).toString('hex')
  const qrToken = `${slug}-${rand}`

  const business = await db.cityArtisan.create({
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
      photoUrl,
      hours,
      description: finalDescription,
      verified: false, // Sécurité : aucun business n'est auto-validé.
      status: 'pending', // Standard ET premium → en attente d'approbation mairie.
      premium: false, // sera activé manuellement après paiement (premium)
      isSponsored: false,
      menu: menuJson,
      priceGrid: priceGridJson,
      rating: 0, // Aucune note fantôme : part à 0, évolue avec les vrais avis citoyens.
      reviewCount: 0,
      contactCount: 0,
      active: true,
      mairieId,
    },
  })

  console.log(
    `[city-businesses] Business « ${name} » (${category}/${trade}) créé — ${isPremium ? `PREMIUM dossier ${dossierNumber}` : 'STANDARD'} — en attente d'approbation mairie`,
  )

  // ---------------------------------------------------------------
  // Dispatch notification (trigger 'city_new_business') — fire-and-
  // forget. Tous les business (standard ET premium) sont désormais en
  // status=pending : la mairie doit approuver chaque inscription dans
  // son dashboard. Notifie le secretariat.
  // ---------------------------------------------------------------
  dispatchNotification('city_new_business', {
    tenant: 'city',
    mairieId: business.mairieId ?? undefined,
    name: business.name,
    plan: requestedPlan,
  }).catch(() => {})

  // Retour
  return ok(
    {
      business: {
        id: business.id,
        status: business.status,
        plan: requestedPlan,
        dossierNumber,
        verified: business.verified,
      },
    },
    201,
  )
}

// ---------------------------------------------------------------
// GET — Liste businesses avec filtres
// PUBLIC (citoyens consultent l'annuaire). Si une session mairie est
// disponible, on scope par mairieId (tenant isolation) ; sinon on
// renvoie tous les businesses (mode démo citoyen sans session).
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const latStr = url.searchParams.get('lat')
  const lngStr = url.searchParams.get('lng')
  const radiusStr = url.searchParams.get('radius') ?? '500'
  const category = url.searchParams.get('category')
  const statusParam = url.searchParams.get('status')
  const district = url.searchParams.get('district')

  // Best-effort scoping : si une session mairie est disponible, on
  // restreint aux businesses de SON territoire. Sinon, vue citoyenne
  // globale (pas de filtre mairieId).
  const mairieCtx = await requireCityMairie(req)
  const mairieId = mairieCtx?.mairieId

  // Filtre par défaut : status="approved" + verified=true
  // (pour ne montrer que les commerces validés par la mairie).
  // Si ?status=explicit (pending|approved|rejected|all) → surcharge.
  const where: {
    category?: string
    status?: string
    verified?: boolean
    district?: string
    active?: boolean
    mairieId?: string
  } = {
    status: 'approved',
    verified: true,
    active: true,
  }

  if (category && VALID_CATEGORIES.has(category)) {
    where.category = category
  }

  // Status override :
  //  - "all" → pas de filtre status (mais garde verified=true par défaut)
  //  - "pending"|"approved"|"rejected" → filtre status explicite
  //  - sinon → défaut approved
  if (statusParam === 'all') {
    delete where.status
    // Pour ?status=all on relaxe aussi le filtre verified (admin view)
    delete where.verified
  } else if (
    statusParam === 'pending' ||
    statusParam === 'approved' ||
    statusParam === 'rejected'
  ) {
    where.status = statusParam
    // Pour les vues admin (pending/rejected) on relaxe le filtre verified.
    if (statusParam !== 'approved') {
      delete where.verified
    }
  }

  if (district && district.trim().length > 0) {
    // contains au lieu d'égalité stricte — "Dieuppeul" matche "Dieuppeul-Derklé"
    where.district = { contains: district.trim() }
  }

  // Scoping par mairieId si la session mairie est disponible.
  if (mairieId) {
    where.mairieId = mairieId
  }

  // ---------------------------------------------------------------
  // Pagination : ?page=1&pageSize=20 (max pageSize=50).
  // La `where` reste inchangée (filtres catégorie/district/status/
  // mairieId) — on ajoute juste skip + take au findMany et un count()
  // parallèle pour les métadonnées de pagination.
  // ---------------------------------------------------------------
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1)
  const pageSizeRaw = parseInt(url.searchParams.get('pageSize') ?? '20', 10) || 20
  const pageSize = Math.min(Math.max(1, pageSizeRaw), 50)
  const skip = (page - 1) * pageSize

  const [businesses, total] = await Promise.all([
    db.cityArtisan.findMany({
      where,
      orderBy: [{ premium: 'desc' }, { rating: 'desc' }],
      skip,
      take: pageSize,
    }),
    db.cityArtisan.count({ where }),
  ])

  const totalPages = Math.ceil(total / pageSize)

  // ---------------------------------------------------------------
  // Si lat/lng fournis → Haversine + filtre radius + tri par distance
  // ---------------------------------------------------------------
  const latNum = parseNumber(latStr, -90, 90, 'lat')
  const lngNum = parseNumber(lngStr, -180, 180, 'lng')
  const radiusNum = parseFloat(radiusStr)
  const hasGeo =
    latNum !== null &&
    lngNum !== null &&
    !Number.isNaN(radiusNum) &&
    radiusNum > 0

/** Parse un champ JSON stocké en base (menu / priceGrid) en tableau typé.
 *  Renvoie [] si la valeur est null ou invalide — defensive parsing. */
function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

/** Sérialise un business pour la réponse API. */
const serialize = (
  a: (typeof businesses)[number],
  distance?: number,
) => ({
  id: a.id,
  qrToken: a.qrToken,
  name: a.name,
  trade: a.trade,
  category: a.category,
  phone: a.phone,
  whatsapp: a.whatsapp,
  district: a.district,
  address: a.address,
  lat: a.lat,
  lng: a.lng,
  photoUrl: a.photoUrl,
  hours: a.hours,
  description: a.description,
  verified: a.verified,
  status: a.status,
  isPremium: a.premium,
  isSponsored: a.isSponsored,
  active: a.active,
  offerText: a.offerText,
  offerEndsAt: a.offerEndsAt ? a.offerEndsAt.toISOString() : null,
  rating: a.rating,
  reviewCount: a.reviewCount,
  contactCount: a.contactCount,
  // Champs premium : JSON parsé côté serveur → tableau prêt à l'emploi
  menu: parseJsonArray<{
    id?: string
    name: string
    price: number
    description?: string | null
    photo?: string | null
  }>(a.menu),
  priceGrid: parseJsonArray<{
    id?: string
    service: string
    price: number
    unit?: string | null
    photo?: string | null
  }>(a.priceGrid),
  distance: distance ?? undefined,
})

  if (hasGeo) {
    const withDistance = businesses
      .filter((a) => a.lat !== null && a.lng !== null)
      .map((a) => ({
        business: a,
        distance: haversineMeters(latNum!, lngNum!, a.lat!, a.lng!),
      }))
      .filter((x) => x.distance <= radiusNum)
      .sort((a, b) => a.distance - b.distance)

    const serialized = withDistance.map((x) =>
      serialize(x.business, Math.round(x.distance)),
    )

    return ok({
      businesses: serialized,
      count: serialized.length,
      filtered: true,
      radius: radiusNum,
      total,
      page,
      pageSize,
      totalPages,
    })
  }

  const serialized = businesses.map((a) => serialize(a))

  return ok({
    businesses: serialized,
    count: serialized.length,
    total,
    page,
    pageSize,
    totalPages,
  })
}
