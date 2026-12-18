// ============================================================
// /api/hotel/settings
// ------------------------------------------------------------
// Hôtellerie Connectée — Paramètres de l'hôtel (dashboard hotelier)
//
// GET  (guarded requireHotelStaff)
//   Retourne le Hotel lié à la session : nom, téléphones, WhatsApp,
//   couleurs, bannières QR (room / restaurant / pool), etc.
//
// PATCH (guarded requireHotelStaff)
//   Body (tous les champs optionnels) :
//     { name?, phone?, whatsapp?, emergencyPhone?, conciergePhone?,
//       googleReviewUrl?, primaryColor?, accentColor?,
//       bannerRoomUrl?, bannerRestaurantUrl?, bannerPoolUrl?,
//       logoUrl?, seoTitle?, seoDescription?, seoKeywords? }
//   - Retourne { hotel } mis à jour.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serializeHotel(h: {
  id: string
  hotelId: string
  name: string
  address: string | null
  city: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  logoUrl: string | null
  stars: number
  googleReviewUrl: string | null
  emergencyPhone: string | null
  conciergePhone: string | null
  primaryColor: string
  accentColor: string
  qrTheme: string
  bannerRoomUrl: string | null
  bannerRestaurantUrl: string | null
  bannerPoolUrl: string | null
  flashMessage: string | null
  seoTitle: string | null
  seoDescription: string | null
  seoKeywords: string | null
  wifiNetwork: string | null
  wifiPassword: string | null
  breakfastHours: string | null
  restaurantHours: string | null
  roomServiceHours: string | null
  barHours: string | null
  poolHours: string | null
  spaHours: string | null
  receptionHours: string | null
  assistantName: string | null
  designTemplate: string | null
}) {
  return {
    id: h.id,
    hotelId: h.hotelId,
    name: h.name,
    address: h.address,
    city: h.city,
    phone: h.phone,
    whatsapp: h.whatsapp,
    email: h.email,
    logoUrl: h.logoUrl,
    stars: h.stars,
    googleReviewUrl: h.googleReviewUrl,
    emergencyPhone: h.emergencyPhone,
    conciergePhone: h.conciergePhone,
    primaryColor: h.primaryColor,
    accentColor: h.accentColor,
    qrTheme: h.qrTheme ?? 'classic',
    bannerRoomUrl: h.bannerRoomUrl,
    bannerRestaurantUrl: h.bannerRestaurantUrl,
    bannerPoolUrl: h.bannerPoolUrl,
    flashMessage: h.flashMessage,
    seoTitle: h.seoTitle,
    seoDescription: h.seoDescription,
    seoKeywords: h.seoKeywords,
    wifiNetwork: h.wifiNetwork,
    wifiPassword: h.wifiPassword,
    breakfastHours: h.breakfastHours,
    restaurantHours: h.restaurantHours,
    roomServiceHours: h.roomServiceHours,
    barHours: h.barHours,
    poolHours: h.poolHours,
    spaHours: h.spaHours,
    receptionHours: h.receptionHours,
    assistantName: h.assistantName,
    designTemplate: h.designTemplate,
  }
}

async function findHotel(hotelId: string) {
  return db.hotel.findFirst({ where: { hotelId } })
}

// ---------------------------------------------------------------
// GET — paramètres de l'hôtel (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()

  const hotel = await findHotel(ctx.hotelId)
  if (!hotel) return fail('Hôtel introuvable', 404)

  return ok({ hotel: serializeHotel(hotel) })
}

// ---------------------------------------------------------------
// PATCH — mettre à jour les paramètres (guarded)
// ---------------------------------------------------------------
export async function PATCH(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()

  const hotel = await findHotel(ctx.hotelId)
  if (!hotel) return fail('Hôtel introuvable', 404)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as Record<string, unknown>

  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string' && b.name.trim().length >= 2) data.name = b.name.trim().slice(0, 120)
  if (typeof b.phone === 'string') data.phone = b.phone.trim().slice(0, 40) || null
  if (typeof b.whatsapp === 'string') data.whatsapp = b.whatsapp.trim().slice(0, 40) || null
  if (typeof b.emergencyPhone === 'string') data.emergencyPhone = b.emergencyPhone.trim().slice(0, 40) || null
  if (typeof b.conciergePhone === 'string') data.conciergePhone = b.conciergePhone.trim().slice(0, 40) || null
  if (typeof b.googleReviewUrl === 'string') data.googleReviewUrl = b.googleReviewUrl.trim().slice(0, 500) || null
  if (typeof b.primaryColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(b.primaryColor)) data.primaryColor = b.primaryColor
  if (typeof b.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(b.accentColor)) data.accentColor = b.accentColor
  if (typeof b.qrTheme === 'string' && ['classic', 'mint'].includes(b.qrTheme)) data.qrTheme = b.qrTheme
  if (typeof b.bannerRoomUrl === 'string') data.bannerRoomUrl = b.bannerRoomUrl.trim().slice(0, 1000) || null
  if (typeof b.bannerRestaurantUrl === 'string') data.bannerRestaurantUrl = b.bannerRestaurantUrl.trim().slice(0, 1000) || null
  if (typeof b.bannerPoolUrl === 'string') data.bannerPoolUrl = b.bannerPoolUrl.trim().slice(0, 1000) || null
  if (typeof b.flashMessage === 'string') data.flashMessage = b.flashMessage.trim().slice(0, 200) || null
  if (typeof b.logoUrl === 'string') data.logoUrl = b.logoUrl.trim().slice(0, 1000) || null
  if (typeof b.seoTitle === 'string') data.seoTitle = b.seoTitle.trim().slice(0, 120) || null
  if (typeof b.seoDescription === 'string') data.seoDescription = b.seoDescription.trim().slice(0, 500) || null
  if (typeof b.seoKeywords === 'string') data.seoKeywords = b.seoKeywords.trim().slice(0, 500) || null
  if (typeof b.wifiNetwork === 'string') data.wifiNetwork = b.wifiNetwork.trim().slice(0, 80) || null
  if (typeof b.wifiPassword === 'string') data.wifiPassword = b.wifiPassword.trim().slice(0, 80) || null
  // Horaires des services
  if (typeof b.breakfastHours === 'string') data.breakfastHours = b.breakfastHours.trim().slice(0, 80) || null
  if (typeof b.restaurantHours === 'string') data.restaurantHours = b.restaurantHours.trim().slice(0, 80) || null
  if (typeof b.roomServiceHours === 'string') data.roomServiceHours = b.roomServiceHours.trim().slice(0, 80) || null
  if (typeof b.barHours === 'string') data.barHours = b.barHours.trim().slice(0, 80) || null
  if (typeof b.poolHours === 'string') data.poolHours = b.poolHours.trim().slice(0, 80) || null
  if (typeof b.spaHours === 'string') data.spaHours = b.spaHours.trim().slice(0, 80) || null
  if (typeof b.receptionHours === 'string') data.receptionHours = b.receptionHours.trim().slice(0, 80) || null
  if (typeof b.assistantName === 'string') data.assistantName = b.assistantName.trim().slice(0, 60) || null
  if (typeof b.designTemplate === 'string' && ['classic', 'editorial', 'artisan', 'beauty', 'roomservice'].includes(b.designTemplate)) data.designTemplate = b.designTemplate

  if (Object.keys(data).length === 0) return fail('Aucun champ à mettre à jour', 400)

  const updated = await db.hotel.update({ where: { id: hotel.id }, data })

  return ok({ hotel: serializeHotel(updated) })
}
