// ============================================================
// /api/hotel/stay
// ------------------------------------------------------------
// Hôtellerie Connectée — Espace client « Mon séjour » (PUBLIC)
//
// GET ?qrToken=<token>   (PUBLIC — PWA client via QR scan)
//   Agrège TOUTES les données du séjour pour le client :
//   - location   : infos de la chambre / emplacement QR
//   - orders     : commandes de ce qrToken (30 dernières)
//   - requests   : demandes de service (ménage, départ, partenaire…)
//   - incidents  : signalements de ce qrToken
//   - spaBookings, restaurantBookings (via roomNumber = ref)
//   - minibarItems : catalogue minibar de l'hôtel
//   - totals     : dépense totale (commandes non annulées),
//                  dépense minibar, nombre de commandes / demandes
//   - lastOrder  : dernière commande (pour « Commande en 1 clic »)
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Sérialise une commande (parse items JSON → tableau). */
function serializeOrder(o: {
  id: string
  orderRef: string
  loc: string
  locRef: string
  items: string
  total: number
  paymentMode: string
  channel: string
  status: string
  notes: string | null
  createdAt: Date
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
    orderRef: o.orderRef,
    loc: o.loc,
    locRef: o.locRef,
    items: itemsParsed,
    total: o.total,
    paymentMode: o.paymentMode,
    channel: o.channel,
    status: o.status,
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    servedAt: o.servedAt ? o.servedAt.toISOString() : null,
  }
}

function serializeRequest(r: {
  id: string
  requestRef: string
  type: string
  locRef: string | null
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
    requestRef: r.requestRef,
    type: r.type,
    locRef: r.locRef,
    details: r.details,
    preferredTime: r.preferredTime,
    status: r.status,
    assignedTo: r.assignedTo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')
  if (!qrToken || qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  const location = await db.hotelLocation.findUnique({ where: { qrToken: qrToken.trim() } })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }
  const hotelId = location.hotelId

  const [orders, requests, incidents, spaBookings, restaurantBookings, minibarItems] = await Promise.all([
    db.hotelOrder.findMany({
      where: { qrToken },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    db.hotelServiceRequest.findMany({
      where: { qrToken },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    db.hotelIncident.findMany({
      where: { qrToken },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.hotelSpaBooking.findMany({
      where: { hotelId, roomNumber: location.ref },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelRestaurantBooking.findMany({
      where: { hotelId, roomNumber: location.ref },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelMinibarItem.findMany({
      where: { hotelId, isAvailable: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      take: 60,
    }),
  ])

  // Dépenses — commandes non annulées
  const billedOrders = orders.filter((o) => o.status !== 'cancelled')
  const totalSpent = billedOrders.reduce((sum, o) => sum + o.total, 0)
  const minibarSpent = billedOrders
    .filter((o) => o.channel === 'minibar')
    .reduce((sum, o) => sum + o.total, 0)

  // Statut en direct du ménage — la demande housekeeping/dnd la plus récente
  const housekeepingReq = requests.find(
    (r) => (r.type === 'housekeeping' || r.type === 'dnd') && r.status !== 'resolved',
  )
    ?? requests.find((r) => r.type === 'housekeeping' || r.type === 'dnd')
    ?? null

  // Demandes en cours (non résolues) pour le suivi client
  const activeRequests = requests.filter((r) => r.status !== 'resolved')

  return ok({
    location: {
      loc: location.loc,
      ref: location.ref,
      label: location.label,
      guestName: location.guestName,
      checkIn: location.checkIn ? location.checkIn.toISOString() : null,
      checkOut: location.checkOut ? location.checkOut.toISOString() : null,
      status: location.status,
    },
    orders: orders.map(serializeOrder),
    requests: requests.map(serializeRequest),
    activeRequests: activeRequests.map(serializeRequest),
    housekeepingStatus: housekeepingReq
      ? {
          id: housekeepingReq.id,
          type: housekeepingReq.type,
          status: housekeepingReq.status,
          preferredTime: housekeepingReq.preferredTime,
          details: housekeepingReq.details,
          updatedAt: housekeepingReq.updatedAt.toISOString(),
        }
      : null,
    incidents: incidents.map((i) => ({
      id: i.id,
      incidentRef: i.incidentRef,
      type: i.type,
      description: i.description,
      status: i.status,
      createdAt: i.createdAt.toISOString(),
    })),
    spaBookings: spaBookings.map((b) => ({
      id: b.id,
      bookingRef: b.bookingRef,
      treatment: b.treatment,
      preferredDate: b.preferredDate,
      preferredTime: b.preferredTime,
      status: b.status,
      price: b.price,
    })),
    restaurantBookings: restaurantBookings.map((b) => ({
      id: b.id,
      bookingRef: b.bookingRef,
      partySize: b.partySize,
      preferredDate: b.preferredDate,
      preferredTime: b.preferredTime,
      status: b.status,
    })),
    minibarItems: minibarItems.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      category: m.category,
      price: m.price,
      photoUrl: m.photoUrl,
    })),
    totals: {
      totalSpent,
      minibarSpent,
      ordersCount: billedOrders.length,
      requestsCount: requests.length,
    },
    lastOrder: orders.length > 0 ? serializeOrder(orders[0]) : null,
  })
}
