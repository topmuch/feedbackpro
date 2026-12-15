// ============================================================
// /api/hotel/staff-modules
// ------------------------------------------------------------
// Hôtellerie Connectée — PWA employés : agrégat des données
//   nécessaires aux 6 modules de navigation (Dashboard, Gouvernante,
//   Maintenance, Room Service, Réception, Sécurité).
//
// Endpoint dédié PWA staff : authentification par staffId (PAS par
// cookie de session NextAuth). Le staffId est résolu via HotelStaff
// → dérive hotelId + role + name, puis on récupère en parallèle :
//   - orders        : 30 dernières commandes (KDS mobile room service)
//   - locations     : 200 emplacements (arrivées/départs du jour)
//   - conciergeMsgs : 50 derniers messages conciergerie
//   - lostFound     : 50 derniers objets trouvés/perdus
//   - minibar       : produits minibar (alertes low-stock)
//   - recentAlerts  : alertes client récentes (Centre de notif. dashboard)
//
// Réponse : { ok, data: { staff, orders, locations, conciergeMessages,
//                          lostFound, minibar, recentAlerts } }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ROLE_LABELS: Record<string, string> = {
  hotelier: 'Hôtelier',
  receptionist: 'Réceptionniste',
  server: 'Serveur',
  barman: 'Barman',
  housekeeping: 'Gouvernance',
  concierge: 'Conciergerie',
  security: 'Sécurité',
  maintenance: 'Maintenance',
}

function parseItems(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const staffId = (url.searchParams.get('staffId') ?? '').trim()
  if (!staffId) return fail('staffId requis', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true, role: true, active: true },
  })
  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé', 403)

  const hotelId = staff.hotelId
  const hotelFilter = { hotelId }

  const [
    ordersRaw,
    locationsRaw,
    conciergeRaw,
    lostFoundRaw,
    minibarRaw,
    recentAlertsRaw,
  ] = await Promise.all([
    db.hotelOrder.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    db.hotelLocation.findMany({
      where: hotelFilter,
      orderBy: [{ loc: 'asc' }, { ref: 'asc' }],
      take: 200,
    }),
    db.hotelConciergeMessage.findMany({
      where: hotelFilter,
      orderBy: [{ read: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    }),
    db.hotelLostFound.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    db.hotelMinibarItem.findMany({
      where: hotelFilter,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      take: 100,
    }),
    db.hotelAlert.findMany({
      where: hotelFilter,
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
  ])

  const orders = ordersRaw.map((o) => ({
    id: o.id,
    orderRef: o.orderRef,
    loc: o.loc,
    locRef: o.locRef,
    guestName: o.guestName,
    items: parseItems(o.items),
    total: o.total,
    paymentMode: o.paymentMode,
    channel: o.channel,
    status: o.status,
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    preparedAt: o.preparedAt ? o.preparedAt.toISOString() : null,
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    servedAt: o.servedAt ? o.servedAt.toISOString() : null,
  }))

  const locations = locationsRaw.map((l) => ({
    id: l.id,
    loc: l.loc,
    ref: l.ref,
    label: l.label,
    floor: l.floor,
    capacity: l.capacity,
    guestName: l.guestName,
    guestPhone: l.guestPhone,
    checkIn: l.checkIn ? l.checkIn.toISOString() : null,
    checkOut: l.checkOut ? l.checkOut.toISOString() : null,
    status: l.status,
  }))

  const conciergeMessages = conciergeRaw.map((m) => ({
    id: m.id,
    qrToken: m.qrToken,
    guestName: m.guestName,
    message: m.message,
    sender: m.sender,
    staffName: m.staffName,
    read: m.read,
    createdAt: m.createdAt.toISOString(),
  }))

  const lostFound = lostFoundRaw.map((i) => ({
    id: i.id,
    type: i.type,
    itemName: i.itemName,
    description: i.description,
    category: i.category,
    photoUrl: i.photoUrl,
    location: i.location,
    guestName: i.guestName,
    guestPhone: i.guestPhone,
    depositLocation: i.depositLocation,
    status: i.status,
    createdAt: i.createdAt.toISOString(),
  }))

  const minibar = minibarRaw.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    price: m.price,
    photoUrl: m.photoUrl,
    isAvailable: m.isAvailable,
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

  return ok({
    staff: {
      id: staff.id,
      name: staff.name,
      role: staff.role,
      roleLabel: ROLE_LABELS[staff.role] ?? staff.role,
      hotelId: staff.hotelId,
    },
    orders,
    locations,
    conciergeMessages,
    lostFound,
    minibar,
    recentAlerts,
  })
}
