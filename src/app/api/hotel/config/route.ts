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

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: qrToken.trim() },
  })

  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const hotel = await db.hotel.findFirst({
    where: { hotelId: location.hotelId },
  })

  if (!hotel) {
    return fail('Hôtel introuvable', 404)
  }

  return ok({
    hotel: {
      id: hotel.id,
      hotelId: hotel.hotelId,
      name: hotel.name,
      address: hotel.address,
      city: hotel.city,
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
    },
  })
}
