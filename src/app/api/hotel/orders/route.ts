// ============================================================
// /api/hotel/orders
// ------------------------------------------------------------
// Hôtellerie Connectée — Commandes (room service, restaurant,
// bar piscine, etc.)
//
// GET  ?hotelId=<id>&status=<status>   (guarded requireHotelStaff)
//   Liste les commandes de l'hôtel, filtrables par statut.
//   Triées par createdAt DESC, take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, items: [{itemId, name, price, qty}], total,
//            paymentMode, notes?, guestName?, guestPhone?,
//            pin? (chambre), deviceToken? (rate limiting) }
//   - Résout HotelLocation par qrToken → dérive hotelId, loc, locRef.
//   - Sécurité #1 : si loc='room' + paymentMode='room' + roomPin actif,
//     valide le pin fourni (sinon retourne { ok:false, needPin:true }, 403).
//   - Sécurité #4 : rate limiting — max 2 commandes 'pending' par deviceToken.
//   - Génère orderRef = "CMD-" + 6 chars alphanum.
//   - Persiste items en JSON + deviceToken.
//   - Retourne { order, highValue } (201) avec highValue = total > 25000.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_PAYMENT_MODES = new Set(['room', 'onsite'])
const VALID_CHANNELS = new Set(['kitchen', 'whatsapp', 'minibar'])
const VALID_STATUSES = new Set([
  'pending',
  'preparing',
  'ready',
  'served',
  'cancelled',
])

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

/** Génère une référence "CMD-XXXXXX" (6 alphanum majuscules). */
function genOrderRef(): string {
  return 'CMD-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

/** Génère une référence collision-checkée (max 5 essais). */
async function genUniqueOrderRef(): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const ref = genOrderRef()
    // orderRef n'a pas de contrainte @unique en BDD → findFirst pour le
    // contrôle de collision (le ref est généré aléatoirement, collision quasi nulle).
    const existing = await db.hotelOrder.findFirst({
      where: { orderRef: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return null
}

/** Sérialise une commande (parse items JSON → tableau). */
function serializeOrder(o: {
  id: string
  hotelId: string
  locationId: string | null
  qrToken: string | null
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  guestPhone: string | null
  items: string
  total: number
  paymentMode: string
  channel: string
  status: string
  notes: string | null
  createdAt: Date
  updatedAt: Date
  preparedAt: Date | null
  readyAt: Date | null
  servedAt: Date | null
}) {
  let itemsParsed: unknown = []
  try {
    itemsParsed = JSON.parse(o.items)
  } catch {
    itemsParsed = []
  }
  return {
    id: o.id,
    hotelId: o.hotelId,
    locationId: o.locationId,
    qrToken: o.qrToken,
    orderRef: o.orderRef,
    loc: o.loc,
    locRef: o.locRef,
    guestName: o.guestName,
    guestPhone: o.guestPhone,
    items: itemsParsed,
    total: o.total,
    paymentMode: o.paymentMode,
    channel: o.channel,
    status: o.status,
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    preparedAt: o.preparedAt ? o.preparedAt.toISOString() : null,
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    servedAt: o.servedAt ? o.servedAt.toISOString() : null,
  }
}

// ---------------------------------------------------------------
// GET — liste des commandes
// ---------------------------------------------------------------
//  • Si ?qrToken=<token> présent → PUBLIC : on dérive hotelId depuis
//    HotelLocation et on filtre les commandes de ce token uniquement
//    (utilisée par la vue « Mes commandes » du PWA client).
//  • Sinon → guarded requireHotelStaff : liste complète de l'hôtel.
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const status = url.searchParams.get('status')
  const qrToken = url.searchParams.get('qrToken')

  // --- Mode PUBLIC : Mes commandes par qrToken ---
  if (qrToken && qrToken.trim().length > 0) {
    const location = await db.hotelLocation.findUnique({
      where: { qrToken: qrToken.trim() },
      select: { hotelId: true, qrToken: true },
    })
    if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

    const where: { qrToken: string; hotelId: string; status?: string } = {
      qrToken: location.qrToken,
      hotelId: location.hotelId,
    }
    if (status && VALID_STATUSES.has(status)) {
      where.status = status
    }

    const orders = await db.hotelOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    })

    return ok({
      orders: orders.map(serializeOrder),
      count: orders.length,
    })
  }

  // --- Mode guarded : dashboard ---
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const where: { hotelId: string; status?: string } = { hotelId }
  if (status && VALID_STATUSES.has(status)) {
    where.status = status
  }

  const orders = await db.hotelOrder.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    orders: orders.map(serializeOrder),
    count: orders.length,
  })
}

// ---------------------------------------------------------------
// POST — créer une commande (PUBLIC, depuis le PWA client)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrToken?: string
    items?: Array<{ itemId?: unknown; name?: unknown; price?: unknown; qty?: unknown; photoUrl?: unknown }>
    total?: unknown
    paymentMode?: unknown
    channel?: unknown
    notes?: unknown
    guestName?: unknown
    guestPhone?: unknown
    pin?: unknown         // Sécurité #1 — code PIN chambre (4 chiffres)
    deviceToken?: unknown // Sécurité #4 — identifiant appareil (rate limiting)
  }

  // --- qrToken (obligatoire) ---
  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  // --- items : tableau non vide ---
  if (!Array.isArray(b.items) || b.items.length === 0) {
    return fail('items requis (tableau non vide)', 400)
  }

  const items: Array<{
    itemId: string | null
    name: string
    price: number
    qty: number
    photoUrl?: string | null
  }> = []

  for (const [idx, raw] of b.items.entries()) {
    if (!raw || typeof raw !== 'object') {
      return fail(`item[${idx}] invalide`, 400)
    }
    const it = raw as {
      itemId?: unknown
      name?: unknown
      price?: unknown
      qty?: unknown
      photoUrl?: unknown
    }

    const name =
      typeof it.name === 'string' && it.name.trim().length > 0
        ? it.name.trim().slice(0, 120)
        : ''
    if (!name) {
      return fail(`item[${idx}].name requis`, 400)
    }

    const price =
      typeof it.price === 'number'
        ? it.price
        : typeof it.price === 'string'
          ? parseInt(String(it.price).replace(/[^\d-]/g, ''), 10)
          : NaN
    if (Number.isNaN(price) || price < 0) {
      return fail(`item[${idx}].price invalide`, 400)
    }

    const qty =
      typeof it.qty === 'number'
        ? Math.max(1, Math.floor(it.qty))
        : typeof it.qty === 'string'
          ? Math.max(1, Math.floor(parseInt(String(it.qty), 10) || 1))
          : 1

    const itemId =
      typeof it.itemId === 'string' && it.itemId.trim().length > 0
        ? it.itemId.trim()
        : null

    const photoUrl =
      typeof it.photoUrl === 'string' && it.photoUrl.trim().length > 0
        ? it.photoUrl.trim().slice(0, 2000)
        : null

    items.push({ itemId, name, price, qty, photoUrl })
  }

  // --- total ---
  const total =
    typeof b.total === 'number'
      ? b.total
      : typeof b.total === 'string'
        ? parseInt(String(b.total).replace(/[^\d-]/g, ''), 10)
        : NaN
  if (Number.isNaN(total) || total < 0) {
    return fail('total invalide (>= 0)', 400)
  }

  // --- paymentMode ---
  const paymentMode =
    typeof b.paymentMode === 'string' && VALID_PAYMENT_MODES.has(b.paymentMode)
      ? b.paymentMode
      : 'room'

  // --- canal : kitchen (wallboard cuisine) | whatsapp (commande WhatsApp) ---
  const channel =
    typeof b.channel === 'string' && VALID_CHANNELS.has(b.channel)
      ? b.channel
      : 'kitchen'

  // --- optionnels ---
  const notes =
    typeof b.notes === 'string' && b.notes.trim().length > 0
      ? b.notes.trim().slice(0, 1000)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  // --- Résolution de la location ---
  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  // -----------------------------------------------------------
  // Sécurité #1 — Code PIN dynamique de chambre
  // -----------------------------------------------------------
  // Si la commande est passée depuis une chambre (loc='room') ET
  // portée sur la chambre (paymentMode='room'), on exige le PIN
  // 4 chiffres que la réception a activé au check-in. Sans PIN
  // correct → 403 { needPin: true } ; le PWA ouvre alors le dialog
  // de saisie du PIN.
  // -----------------------------------------------------------
  if (location.loc === 'room' && paymentMode === 'room' && location.roomPin) {
    const pin =
      typeof b.pin === 'string' ? b.pin.trim().slice(0, 4) : ''
    if (!pin || pin !== location.roomPin) {
      return fail('PIN requis', 403, { needPin: true })
    }
  }

  // -----------------------------------------------------------
  // Sécurité #4 — Rate limiting par deviceToken
  // -----------------------------------------------------------
  // Un même appareil ne peut pas avoir plus de 2 commandes en
  // attente (status='pending') dans le même hôtel. Cela empêche
  // un client (ou un script) de spammer la cuisine. Le deviceToken
  // est généré côté PWA et stocké en localStorage.
  // -----------------------------------------------------------
  const deviceToken =
    typeof b.deviceToken === 'string' && b.deviceToken.trim().length > 0
      ? b.deviceToken.trim().slice(0, 80)
      : null

  if (deviceToken) {
    const pendingCount = await db.hotelOrder.count({
      where: { deviceToken, status: 'pending', hotelId: location.hotelId },
    })
    if (pendingCount >= 2) {
      return fail(
        "Vous avez déjà 2 commandes en attente. Veuillez attendre qu'elles soient traitées.",
        429,
      )
    }
  }

  // --- Génération de la référence ---
  const orderRef = await genUniqueOrderRef()
  if (!orderRef) {
    return fail('Impossible de générer une référence unique — réessayez', 500)
  }

  // --- Création de la commande ---
  const order = await db.hotelOrder.create({
    data: {
      hotelId: location.hotelId,
      locationId: location.id,
      qrToken: location.qrToken,
      orderRef,
      loc: location.loc,
      locRef: location.ref,
      guestName,
      guestPhone,
      deviceToken,
      items: JSON.stringify(items),
      total,
      paymentMode,
      channel,
      status: 'pending',
      notes,
    },
  })

  // --- Sécurité #3 — Flag « commande élevée » (> 25 000 FCFA) ---
  // Le dashboard s'en sert pour mettre en avant la ligne + émettre
  // une notification sonore dédiée (validation humaine express).
  const highValue = total > 25000

  return ok({ order: serializeOrder(order), highValue }, 201)
}
