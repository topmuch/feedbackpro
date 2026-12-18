// ============================================================
// /api/hotel/requests
// ------------------------------------------------------------
// Hôtellerie Connectée — Demandes de service
//   (ménage, spa, restaurant_booking, concierge, wakeup, laundry, other)
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les demandes de l'hôtel, triées par createdAt DESC, take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, type, details?, preferredTime?, guestName?,
//            guestPhone? }
//   - Résout HotelLocation par qrToken → dérive hotelId, loc, locRef.
//   - Génère requestRef = "DEM-" + 6 chars alphanum.
//   - Retourne { request } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set([
  'housekeeping',
  'spa',
  'restaurant_booking',
  'concierge',
  'wakeup',
  'laundry',
  'dnd',              // Ne pas déranger (bloque les visites + notifie la gouvernante)
  'dnd_off',          // Fin du mode Ne pas déranger
  // --- Préparer mon départ (conciergerie PWA) ---
  'late_checkout',    // Départ tardif (check-out prolongé)
  'luggage',          // Bagages — monter / garder / porter en bas
  'taxi_transfer',    // Réservation taxi / transfert (formulaires détaillés départ)
  'transfer',         // Transfert taxi-aéroport à l'heure du vol (compat ancienne version)
  // --- Spécifiques (compat version locale) ---
  'minibar_restock',  // Réassort minibar en chambre
  'partner_booking',  // Réservation / devis chez un partenaire local
  'info',             // Question visiteur (QR Hôtel — page Accueil Visiteurs)
  'other',
])

/** Génère "DEM-XXXXXX" (6 alphanum majuscules). */
function genRequestRef(): string {
  return 'DEM-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

/** Référence collision-checkée (max 5 essais). */
async function genUniqueRequestRef(): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const ref = genRequestRef()
    // requestRef n'a pas de contrainte @unique en BDD → findFirst pour le
    // contrôle de collision.
    const existing = await db.hotelServiceRequest.findFirst({
      where: { requestRef: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return null
}

function serializeRequest(r: {
  id: string
  hotelId: string
  qrToken: string | null
  locationId: string | null
  requestRef: string
  type: string
  loc: string | null
  locRef: string | null
  guestName: string | null
  guestPhone: string | null
  details: string | null
  preferredTime: string | null
  status: string
  assignedTo: string | null
  createdAt: Date
  updatedAt: Date
  resolvedAt: Date | null
}) {
  return {
    id: r.id,
    hotelId: r.hotelId,
    qrToken: r.qrToken,
    locationId: r.locationId,
    requestRef: r.requestRef,
    type: r.type,
    loc: r.loc,
    locRef: r.locRef,
    guestName: r.guestName,
    guestPhone: r.guestPhone,
    details: r.details,
    preferredTime: r.preferredTime,
    status: r.status,
    assignedTo: r.assignedTo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
  }
}

// ---------------------------------------------------------------
// GET — liste des demandes
// ---------------------------------------------------------------
//  • Si ?qrToken=<token> présent → PUBLIC : on dérive hotelId depuis
//    HotelLocation et on filtre les demandes de ce token uniquement
//    (utilisée par la vue « Mes commandes » du PWA client).
//  • Sinon → guarded requireHotelStaff : liste complète de l'hôtel.
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')

  // --- Mode PUBLIC : Mes demandes par qrToken ---
  if (qrToken && qrToken.trim().length > 0) {
    const location = await db.hotelLocation.findUnique({
      where: { qrToken: qrToken.trim() },
      select: { hotelId: true, qrToken: true },
    })
    if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

    const requests = await db.hotelServiceRequest.findMany({
      where: { qrToken: location.qrToken, hotelId: location.hotelId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })

    return ok({
      requests: requests.map(serializeRequest),
      count: requests.length,
    })
  }

  // --- Mode guarded : dashboard ---
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const requests = await db.hotelServiceRequest.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    requests: requests.map(serializeRequest),
    count: requests.length,
  })
}

// ---------------------------------------------------------------
// POST — créer une demande (PUBLIC)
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
    type?: string
    details?: unknown
    preferredTime?: unknown
    guestName?: unknown
    guestPhone?: unknown
    pin?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  // NB : pas de vérification PIN sur les demandes de service (ménage,
  // départ tardif, bagages, etc.). Le PIN n'est exigé QUE pour les
  // commandes (room service, minibar) via /api/hotel/orders — ce sont
  // des transactions financières facturées à la chambre. Les demandes
  // de service ne sont pas financières : le client a déjà prouvé qu'il
  // est dans la chambre en scannant le QR code + en saisissant le PIN
  // après le splash (porte PIN premium). Il ne doit pas le retaper.
  const location = await db.hotelLocation.findUnique({ where: { qrToken: b.qrToken.trim() } })
  if (!location) return fail('Emplacement introuvable', 404)

  if (typeof b.type !== 'string' || !VALID_TYPES.has(b.type)) {
    return fail(
      'type invalide (housekeeping | spa | restaurant_booking | concierge | wakeup | laundry | dnd | late_checkout | luggage | taxi_transfer | transfer | minibar_restock | partner_booking | other)',
      400,
    )
  }

  const details =
    typeof b.details === 'string' && b.details.trim().length > 0
      ? b.details.trim().slice(0, 2000)
      : null
  const preferredTime =
    typeof b.preferredTime === 'string' && b.preferredTime.trim().length > 0
      ? b.preferredTime.trim().slice(0, 60)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  // location déjà récupéré + vérifié ci-dessus (PIN check)

  const requestRef = await genUniqueRequestRef()
  if (!requestRef) {
    return fail('Impossible de générer une référence unique — réessayez', 500)
  }

  const request = await db.hotelServiceRequest.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      requestRef,
      type: b.type,
      loc: location.loc,
      locRef: location.ref,
      guestName,
      guestPhone,
      details,
      preferredTime,
      status: 'pending',
    },
  })

  return ok({ request: serializeRequest(request) }, 201)
}
