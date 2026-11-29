// ============================================================
// /api/city/orders
// ------------------------------------------------------------
// Ville Connectée — Commandes restaurateurs (CityOrder)
//
// POST → crée une commande citoyenne auprès d'un restaurant
//        (CityArtisan category='restaurant').
//        - Valide items (non vide), total > 0, mode in [delivery, pickup].
//        - Génère une référence collision-checkée : CMD-{4 alphanum}.
//        - Dérive mairieId depuis le business (CityArtisan).
//        - Crée la ligne CityOrder avec status='received'.
//        - Construit le message WhatsApp à destination du restaurateur
//          (whatsapp ou phone du business) et stocke l'URL wa.me.
//        - Retourne { ok: true, data: { reference, status, waUrl } }.
//
// GET  → liste les commandes filtrées par ?businessId= ou ?citizenPhone=.
//        Triées par createdAt DESC, take 50.
//        Public (le restaurateur et le citoyen s'identifient par
//        leur id / téléphone).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Constantes de validation
// ---------------------------------------------------------------

const VALID_MODES = new Set(['delivery', 'pickup'])

const ALPHANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sans 0/O/1/I (lisibilité)
const REF_LEN = 4
const MAX_REF_TRIES = 5

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

/** Génère une référence CMD-XXXX (4 alphanum). */
function genRef(): string {
  let out = ''
  for (let i = 0; i < REF_LEN; i++) {
    out += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)]
  }
  return `CMD-${out}`
}

/**
 * Génère une référence collision-checkée : on retire tant que
 * db.cityOrder.findUnique({ where: { reference } }) retourne null.
 * Max 5 essais ; au-delà, on échoue (probabilité quasi nulle).
 */
async function genUniqueRef(): Promise<string | null> {
  for (let i = 0; i < MAX_REF_TRIES; i++) {
    const ref = genRef()
    const existing = await db.cityOrder.findUnique({
      where: { reference: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return null
}

/** Normalise un numéro de téléphone en digits (pour wa.me). */
function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/[^\d]/g, '')
  return digits.length > 0 ? digits : null
}

// ---------------------------------------------------------------
// GET — liste des commandes (filtre businessId ou citizenPhone)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const businessId = url.searchParams.get('businessId')
  const citizenPhone = url.searchParams.get('citizenPhone')

  // Au moins un filtre est attendu (sinon on retourne vide pour éviter
  // un dump complet de toutes les commandes de toutes les mairies).
  if (!businessId && !citizenPhone) {
    return ok({ orders: [], count: 0 })
  }

  const where: { businessId?: string; citizenPhone?: string } = {}
  if (businessId) where.businessId = businessId
  if (citizenPhone) where.citizenPhone = citizenPhone

  const orders = await db.cityOrder.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const serialized = orders.map((o) => ({
    id: o.id,
    reference: o.reference,
    businessId: o.businessId,
    plateId: o.plateId,
    qrToken: o.qrToken,
    citizenPhone: o.citizenPhone,
    items: o.items,
    total: o.total,
    mode: o.mode,
    status: o.status,
    whatsappSentAt: o.whatsappSentAt ? o.whatsappSentAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  }))

  return ok({ orders: serialized, count: serialized.length })
}

// ---------------------------------------------------------------
// POST — créer une commande citoyenne
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    businessId?: string
    plateId?: string | null
    qrToken?: string | null
    citizenPhone?: string | null
    items?: Array<{ name?: unknown; price?: unknown; qty?: unknown; photo?: unknown }>
    total?: unknown
    mode?: unknown
  }

  // --- businessId (obligatoire) ---
  if (typeof b.businessId !== 'string' || b.businessId.trim().length === 0) {
    return fail('businessId requis', 400)
  }
  const businessId = b.businessId.trim()

  // --- items : tableau non vide ---
  if (!Array.isArray(b.items) || b.items.length === 0) {
    return fail('items requis (tableau non vide)', 400)
  }

  // Normalisation + validation de chaque item.
  const items: Array<{ name: string; price: number; qty: number; photo?: string | null }> = []
  for (const [idx, raw] of b.items.entries()) {
    if (!raw || typeof raw !== 'object') {
      return fail(`item[${idx}] invalide`, 400)
    }
    const it = raw as { name?: unknown; price?: unknown; qty?: unknown; photo?: unknown }

    // name : chaîne non vide (max 120)
    if (typeof it.name !== 'string' || it.name.trim().length === 0) {
      return fail(`item[${idx}].name requis`, 400)
    }
    const name = it.name.trim().slice(0, 120)

    // price : number >= 0
    const price =
      typeof it.price === 'number'
        ? it.price
        : typeof it.price === 'string'
          ? parseInt(it.price.replace(/[^\d-]/g, ''), 10)
          : NaN
    if (Number.isNaN(price) || price < 0) {
      return fail(`item[${idx}].price invalide`, 400)
    }

    // qty : entier >= 1
    const qty =
      typeof it.qty === 'number'
        ? Math.max(1, Math.floor(it.qty))
        : typeof it.qty === 'string'
          ? Math.max(1, Math.floor(parseInt(it.qty, 10) || 1))
          : 1

    // photo : URL optionnelle
    let photo: string | null = null
    if (typeof it.photo === 'string' && it.photo.trim().length > 0) {
      photo = it.photo.trim().slice(0, 2000)
    }

    items.push({ name, price, qty, photo })
  }

  // --- total : number > 0 ---
  const total =
    typeof b.total === 'number'
      ? b.total
      : typeof b.total === 'string'
        ? parseInt(b.total.replace(/[^\d-]/g, ''), 10)
        : NaN
  if (Number.isNaN(total) || total <= 0) {
    return fail('total invalide (> 0)', 400)
  }

  // --- mode : 'delivery' | 'pickup' ---
  if (typeof b.mode !== 'string' || !VALID_MODES.has(b.mode)) {
    return fail('mode invalide (delivery | pickup)', 400)
  }
  const mode = b.mode as 'delivery' | 'pickup'

  // --- optionnels : plateId, qrToken, citizenPhone ---
  const plateId =
    typeof b.plateId === 'string' && b.plateId.trim().length > 0
      ? b.plateId.trim()
      : null
  const qrToken =
    typeof b.qrToken === 'string' && b.qrToken.trim().length > 0
      ? b.qrToken.trim()
      : null
  const citizenPhone =
    typeof b.citizenPhone === 'string' && b.citizenPhone.trim().length > 0
      ? b.citizenPhone.trim().slice(0, 30)
      : null

  // ---------------------------------------------------------------
  // 1. Résolution du business → mairieId + whatsapp/phone
  // ---------------------------------------------------------------
  const business = await db.cityArtisan.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      name: true,
      mairieId: true,
      phone: true,
      whatsapp: true,
    },
  })

  if (!business) {
    return fail('Commerce introuvable', 404)
  }

  // ---------------------------------------------------------------
  // 2. Génération de la référence collision-checkée
  // ---------------------------------------------------------------
  const reference = await genUniqueRef()
  if (!reference) {
    console.log('[city-orders] Impossible de générer une référence unique')
    return fail('Impossible de générer une référence unique — réessayez', 500)
  }

  // ---------------------------------------------------------------
  // 3. Construction du message WhatsApp à destination du restaurateur
  // ---------------------------------------------------------------
  const lines: string[] = []
  lines.push(`📋 NOUVELLE COMMANDE #${reference}`)
  lines.push('')
  for (const it of items) {
    const lineTotal = it.price * it.qty
    lines.push(`${it.qty}x ${it.name} = ${lineTotal.toLocaleString('fr-FR')} FCFA`)
  }
  lines.push('')
  lines.push(`Total: ${total.toLocaleString('fr-FR')} FCFA`)
  lines.push(`Mode: ${mode === 'delivery' ? 'Livraison' : 'À récupérer sur place'}`)
  lines.push(`Citoyen: ${citizenPhone ?? 'non renseigné'}`)

  const waMessage = lines.join('\n')

  // wa.me exige un numéro international en digits, sans +.
  const waPhone = normalizePhone(business.whatsapp) ?? normalizePhone(business.phone)
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`
    : null

  // ---------------------------------------------------------------
  // 4. Création de la ligne CityOrder
  // ---------------------------------------------------------------
  const order = await db.cityOrder.create({
    data: {
      mairieId: business.mairieId,
      reference,
      businessId: business.id,
      plateId,
      qrToken,
      citizenPhone,
      items: JSON.stringify(items),
      total,
      mode,
      status: 'received',
      whatsappSentAt: waUrl ? new Date() : null,
    },
  })

  console.log(
    `[city-orders] 🆕 Commande ${order.reference} créée` +
      ` | business=${business.name}` +
      ` | total=${total} FCFA` +
      ` | mode=${mode}` +
      (waUrl ? ' | WhatsApp envoyé' : ' | (pas de WhatsApp — numéro manquant)'),
  )

  // ---------------------------------------------------------------
  // 5. Réponse
  // ---------------------------------------------------------------
  return ok(
    {
      reference: order.reference,
      status: order.status,
      waUrl,
    },
    201,
  )
}
