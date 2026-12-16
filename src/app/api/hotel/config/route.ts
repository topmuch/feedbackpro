// ============================================================
// /api/hotel/config
// ------------------------------------------------------------
// Hôtellerie Connectée — Configuration publique d'un hôtel
//
// GET ?qrToken=<token>
//   Route publique (PWA client via QR scan).
//   1. Résout HotelLocation par qrToken.
//   2. Récupère le Hotel (config générale : nom, étoiles, couleurs,
//      téléphones, URL avis Google).
//   3. Retourne { hotel, location } — la location fournit le mode PWA
//      (loc : room|restaurant|pool|bar|spa), le ref, le label et le
//      guestName courant (chambre occupée).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')

  if (!qrToken || qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  let location = await db.hotelLocation.findUnique({
    where: { qrToken: qrToken.trim() },
  })

  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  // --- Auto-désactivation du PIN à la date de check-out ---
  // Quand la date de départ est dépassée ET le PIN chambre est encore actif,
  // on purge le PIN et on passe la chambre à « vacant » (sécurité : le PIN
  // ne survit pas au départ du client).
  const now0 = new Date()
  if (location.checkOut && location.checkOut < now0 && location.roomPin) {
    await db.hotelLocation.update({
      where: { id: location.id },
      data: { roomPin: null, roomPinActivatedAt: null, status: 'vacant' },
    })
    location = await db.hotelLocation.findUnique({ where: { qrToken: qrToken.trim() } }) ?? location
  }

  const hotel = await db.hotel.findFirst({
    where: { hotelId: location.hotelId },
  })

  if (!hotel) {
    return fail('Hôtel introuvable', 404)
  }

  // --- Flash Alerts actives (bannière PWA) ---
  // Actives = isActive=true AND (endAt is null OR endAt > now) AND
  // (targetLoc = 'all' OR targetLoc = location.loc).
  const now = new Date()
  const flashAlertsRaw = await db.hotelFlashAlert.findMany({
    where: {
      hotelId: hotel.hotelId,
      isActive: true,
      OR: [
        { endAt: null },
        { endAt: { gt: now } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  const activeFlashAlerts = flashAlertsRaw
    .filter((a) => a.targetLoc === 'all' || a.targetLoc === location.loc)
    .map((a) => ({
      id: a.id,
      type: a.type,
      title: a.title,
      message: a.message,
      emoji: a.emoji,
      targetLoc: a.targetLoc,
      startAt: a.startAt.toISOString(),
      endAt: a.endAt ? a.endAt.toISOString() : null,
    }))

  return ok({
    hotel: {
      id: hotel.id,
      hotelId: hotel.hotelId,
      name: hotel.name,
      address: hotel.address,
      city: hotel.city,
      // Coordonnées GPS de l'hôtel (Sécurité #2 — géofencing côté PWA :
      // le client doit être dans l'enceinte pour commander au pool/restaurant).
      lat: hotel.lat,
      lng: hotel.lng,
      phone: hotel.phone,
      whatsapp: hotel.whatsapp,
      email: hotel.email,
      logoUrl: hotel.logoUrl,
      stars: hotel.stars,
      googleReviewUrl: hotel.googleReviewUrl,
      emergencyPhone: hotel.emergencyPhone,
      conciergePhone: hotel.conciergePhone,
      primaryColor: hotel.primaryColor,
      accentColor: hotel.accentColor,
      qrTheme: hotel.qrTheme ?? 'classic',
      bannerRoomUrl: hotel.bannerRoomUrl,
      bannerRestaurantUrl: hotel.bannerRestaurantUrl,
      bannerPoolUrl: hotel.bannerPoolUrl,
      flashMessage: hotel.flashMessage,
      seoTitle: hotel.seoTitle,
      seoDescription: hotel.seoDescription,
      seoKeywords: hotel.seoKeywords,
      wifiNetwork: hotel.wifiNetwork,
      wifiPassword: hotel.wifiPassword,
      assistantName: hotel.assistantName,
      designTemplate: hotel.designTemplate,
    },
    location: {
      id: location.id,
      loc: location.loc,
      ref: location.ref,
      label: location.label,
      floor: location.floor,
      capacity: location.capacity,
      guestName: location.guestName,
      guestPhone: location.guestPhone,
      checkIn: location.checkIn,
      checkOut: location.checkOut,
      status: location.status,
      roomPin: location.roomPin,
    },
    activeFlashAlerts,
  })
}
