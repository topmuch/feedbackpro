// ============================================================
// /api/hotel/wallboard
// ------------------------------------------------------------
// Hôtellerie Connectée — Centre de supervision hôtel (TV cuisine +
// réception). Agrège les données temps-réel pour le wallboard.
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Retourne :
//     {
//       pendingOrders,           // count status=pending
//       preparingOrders,         // count status=preparing
//       readyOrders,             // count status=ready
//       activeRequests,          // count requests non résolues
//       unresolvedIncidents,     // count incidents non résolus
//       unreadConciergeMessages, // count messages read=false
//       todayStats: {
//         ordersToday,           // count createdAt >= startOfToday
//         requestsToday,
//         incidentsToday,
//         feedbacksToday,
//         avgStars,              // moyenne stars des feedbacks 24h
//         revenueToday,          // sum total des commandes served today
//       },
//       recentOrders,            // 10 dernières commandes DU JOUR
//       recentRequests,          // 10 dernières demandes DU JOUR
//       recentIncidents,         // 10 derniers incidents DU JOUR
//       recentMessages,          // 10 derniers messages conciergerie
//       recentAlerts,            // 12 dernières alertes client (appels, notifications)
//       recentBookings,          // 10 dernières réservations restaurant
//       pendingBookings,         // count réservations restaurant status=pending
//       newAlerts,               // count alertes status=new
//     }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parseItems(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const now = Date.now()
  const MS_24H = 24 * 3600 * 1000
  const since24 = new Date(now - MS_24H)
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const hotelFilter = { hotelId }

  // --- Compteurs parallélisables ---
  const [
    pendingOrders,
    preparingOrders,
    readyOrders,
    activeRequests,
    unresolvedIncidents,
    unreadConciergeMessages,
    ordersToday,
    requestsToday,
    incidentsToday,
    feedbacksToday,
    feedbacks24hRaw,
    revenueTodayRaw,
    recentOrdersRaw,
    recentRequestsRaw,
    recentIncidentsRaw,
    recentMessagesRaw,
    recentAlertsRaw,
    newAlerts,
    recentBookingsRaw,
    pendingBookings,
  ] = await Promise.all([
    // Compteurs actifs alignés sur le JOUR (comme les listes TV) :
    // les commandes/demandes/incidents des jours précédents disparaissent du wallboard.
    db.hotelOrder.count({ where: { ...hotelFilter, status: 'pending', createdAt: { gte: startOfToday } } }),
    db.hotelOrder.count({ where: { ...hotelFilter, status: 'preparing', createdAt: { gte: startOfToday } } }),
    db.hotelOrder.count({ where: { ...hotelFilter, status: 'ready', createdAt: { gte: startOfToday } } }),
    db.hotelServiceRequest.count({
      where: { ...hotelFilter, status: { in: ['pending', 'in_progress'] }, createdAt: { gte: startOfToday } },
    }),
    db.hotelIncident.count({
      where: { ...hotelFilter, status: { in: ['pending', 'in_progress'] }, createdAt: { gte: startOfToday } },
    }),
    db.hotelConciergeMessage.count({
      where: { ...hotelFilter, read: false },
    }),
    db.hotelOrder.count({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
    }),
    db.hotelServiceRequest.count({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
    }),
    db.hotelIncident.count({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
    }),
    db.hotelFeedback.count({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
    }),
    db.hotelFeedback.findMany({
      where: { ...hotelFilter, createdAt: { gte: since24 } },
      select: { stars: true },
    }),
    db.hotelOrder.findMany({
      where: {
        ...hotelFilter,
        status: 'served',
        servedAt: { gte: startOfToday },
      },
      select: { total: true },
    }),
    // Commandes / demandes / incidents — filtrées AU JOURDUI :
    // les éléments des jours précédents disparaissent du wallboard
    // (écran TV « live du jour »).
    db.hotelOrder.findMany({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelServiceRequest.findMany({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelIncident.findMany({
      where: { ...hotelFilter, createdAt: { gte: startOfToday } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelConciergeMessage.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelAlert.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
    db.hotelAlert.count({
      where: { ...hotelFilter, status: 'new' },
    }),
    db.hotelRestaurantBooking.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.hotelRestaurantBooking.count({
      where: { ...hotelFilter, status: 'pending' },
    }),
  ])
  // NB : l'ordre ci-dessus DOIT refléter la destructuration —
  // recentAlertsRaw, newAlerts (count), recentBookingsRaw, pendingBookings (count).

  // --- Agrégats ---
  const avgStars =
    feedbacks24hRaw.length > 0
      ? Math.round(
          (feedbacks24hRaw.reduce((s, f) => s + f.stars, 0) /
            feedbacks24hRaw.length) *
            10,
        ) / 10
      : 0

  const revenueToday = revenueTodayRaw.reduce((s, o) => s + o.total, 0)

  // NB : recentOrders / recentRequests / recentIncidents sont déjà
  // filtrées sur le jour courant (cf. requêtes findMany ci-dessus).

  // --- Sérialisation des listes récentes ---
  const recentOrders = recentOrdersRaw.map((o) => ({
    id: o.id,
    orderRef: o.orderRef,
    loc: o.loc,
    locRef: o.locRef,
    guestName: o.guestName,
    items: parseItems(o.items),
    total: o.total,
    paymentMode: o.paymentMode,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    preparedAt: o.preparedAt ? o.preparedAt.toISOString() : null,
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    servedAt: o.servedAt ? o.servedAt.toISOString() : null,
  }))

  const recentRequests = recentRequestsRaw.map((r) => ({
    id: r.id,
    requestRef: r.requestRef,
    type: r.type,
    loc: r.loc,
    locRef: r.locRef,
    guestName: r.guestName,
    details: r.details,
    preferredTime: r.preferredTime,
    status: r.status,
    assignedTo: r.assignedTo,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
  }))

  const recentIncidents = recentIncidentsRaw.map((i) => ({
    id: i.id,
    incidentRef: i.incidentRef,
    type: i.type,
    loc: i.loc,
    locRef: i.locRef,
    guestName: i.guestName,
    description: i.description,
    status: i.status,
    assignedTo: i.assignedTo,
    createdAt: i.createdAt.toISOString(),
    resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
  }))

  const recentMessages = recentMessagesRaw.map((m) => ({
    id: m.id,
    qrToken: m.qrToken,
    guestName: m.guestName,
    message: m.message,
    sender: m.sender,
    staffName: m.staffName,
    read: m.read,
    createdAt: m.createdAt.toISOString(),
  }))

  const recentAlerts = recentAlertsRaw.map((a) => ({
    id: a.id,
    alertRef: a.alertRef,
    type: a.type,
    message: a.message,
    loc: a.loc,
    locRef: a.locRef,
    guestName: a.guestName,
    status: a.status,
    createdAt: a.createdAt.toISOString(),
  }))

  // Réservations restaurant — passent par le wallboard (réception / maître d'hôtel)
  const recentBookings = recentBookingsRaw.map((b) => ({
    id: b.id,
    bookingRef: b.bookingRef,
    guestName: b.guestName,
    guestPhone: b.guestPhone,
    roomNumber: b.roomNumber,
    partySize: b.partySize,
    preferredDate: b.preferredDate,
    preferredTime: b.preferredTime,
    specialRequest: b.specialRequest,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
  }))

  return ok({
    pendingOrders,
    preparingOrders,
    readyOrders,
    activeRequests,
    unresolvedIncidents,
    unreadConciergeMessages,
    todayStats: {
      ordersToday,
      requestsToday,
      incidentsToday,
      feedbacksToday,
      avgStars,
      revenueToday,
    },
    recentOrders,
    recentRequests,
    recentIncidents,
    recentMessages,
    recentAlerts,
    recentBookings,
    pendingBookings,
    newAlerts,
  })
}
