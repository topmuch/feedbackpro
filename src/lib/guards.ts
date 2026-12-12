// ============================================================
// FeedVoice - Guards d'authentification pour les API routes
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSessionUser, fail } from "@/lib/session"
import type { Pro } from "@prisma/client"

export type ProContext = {
  user: { id: string; email: string; role: string }
  pro: Pro
}

/** Contexte mairie : User connecté + mairieId (tenant) pour le scoping Ville Connectée. */
export type CityMairieContext = {
  user: { id: string; email: string; role: string }
  mairieId: string  // User.id du compte mairie (utilisé comme tenant key)
}

/** Message affiché à un établissement suspendu par le superadmin */
export const MESSAGE_SUSPENSION = "Votre compte a été suspendu. Contactez le support."

/**
 * Raison du dernier refus émis par requirePro, consommée par unauthorized().
 */
let refusSuspensionEnCours = false

/** Vérifie que la requête provient d'un établissement (Pro) connecté */
export async function requirePro(req: NextRequest): Promise<ProContext | null> {
  const user = await getSessionUser(req)
  if (!user || user.role !== "PRO" || !user.proId) return null

  const pro = await db.pro.findUnique({ where: { id: user.proId } })
  if (!pro) return null

  if (pro.suspendu) {
    refusSuspensionEnCours = true
    return null
  }

  return {
    user: { id: user.id, email: user.email, role: user.role },
    pro,
  }
}

/** Vérifie que la requête provient du superadmin */
export async function requireAdmin(req: NextRequest): Promise<{ id: string; email: string } | null> {
  const user = await getSessionUser(req)
  if (!user || user.role !== "SUPERADMIN") return null
  return { id: user.id, email: user.email }
}

/**
 * Vérifie que la requête provient d'une mairie connectée (tenantType="city").
 * Renvoie le mairieId (= User.id) utilisé pour le scoping de toutes les données City*.
 *
 * Garde-fou : un Pro de type "city" suspendu est refusé (403) via le même
 * drapeau que requirePro. Les autres tenantTypes (airport, vip…) sont refusés
 * (401) — une mairie ne peut pas accéder aux routes d'un autre secteur.
 *
 * Usage dans une route :
 *   const ctx = await requireCityMairie(req)
 *   if (!ctx) return unauthorized()
 *   // puis filtrer : db.cityPlate.findMany({ where: { mairieId: ctx.mairieId } })
 */
export async function requireCityMairie(req: NextRequest): Promise<CityMairieContext | null> {
  const user = await getSessionUser(req)
  if (!user || user.role !== "PRO" || !user.proId) return null

  const pro = await db.pro.findUnique({ where: { id: user.proId } })
  if (!pro) return null

  // Le tenantType "city" est stocké sur le Pro (typeEtablissement = "Ville Connectée"
  // à l'inscription). On accepte toute valeur contenant "ville" ou "mairie" (insensible
  // à la casse), ou la présence d'un CityMairie pour ce userId (config manuelle).
  const typeLower = pro.typeEtablissement.toLowerCase()
  if (!typeLower.includes("ville") && !typeLower.includes("mairie") && !typeLower.includes("city")) {
    const mairie = await db.cityMairie.findUnique({ where: { userId: user.id } })
    if (!mairie) return null
  }

  if (pro.suspendu) {
    refusSuspensionEnCours = true
    return null
  }

  return {
    user: { id: user.id, email: user.email, role: user.role },
    mairieId: user.id,
  }
}

/**
 * Guard pour le secteur Hôtel Hub (Hôtellerie Connectée).
 * Vérifie que l'utilisateur est un PRO avec tenantType "hotel"
 * (ou typeEtablissement contenant "hôtel"/"hotel"), ou qu'il a
 * un enregistrement Hotel lié (config manuelle / multi-hôtel).
 * Retourne { user, hotelId } où hotelId = User.id (clé tenant).
 */
export type HotelStaffContext = {
  user: { id: string; email: string; role: string }
  hotelId: string
}

export async function requireHotelStaff(req: NextRequest): Promise<HotelStaffContext | null> {
  const user = await getSessionUser(req)
  if (!user) return null

  // --- Membres du staff avec compte plateforme (HOTEL_STAFF) ---
  // L'hôtelier crée des identifiants (email + mot de passe chiffré) pour ses
  // employés : leur hotelId est résolu via le lien HotelStaff.userId →
  // ils voient les données de L'HÔTEL qui les emploie, pas les leurs.
  if (user.role === 'HOTEL_STAFF') {
    const link = await db.hotelStaff.findFirst({
      where: { userId: user.id, active: true },
      select: { hotelId: true },
    })
    if (!link) return null
    return { user: { id: user.id, email: user.email, role: user.role }, hotelId: link.hotelId }
  }

  if (user.role !== 'PRO' || !user.proId) return null

  const pro = await db.pro.findUnique({ where: { id: user.proId } })
  if (!pro) return null

  // Le tenantType "hotel" est stocké sur le User, et typeEtablissement
  // peut contenir "Hôtel" ou "Hôtellerie". On accepte aussi la présence
  // d'un Hotel pour ce userId (multi-hôtel).
  const tenantType = (user as unknown as { tenantType?: string }).tenantType ?? ''
  const typeLower = pro.typeEtablissement.toLowerCase()
  const isHotel =
    tenantType.toLowerCase() === 'hotel' ||
    typeLower.includes('hôtel') ||
    typeLower.includes('hotel') ||
    typeLower.includes('hôtellerie')

  if (!isHotel) {
    const hotel = await db.hotel.findFirst({ where: { hotelId: user.id } })
    if (!hotel) return null
  }

  if (pro.suspendu) {
    refusSuspensionEnCours = true
    return null
  }

  return {
    user: { id: user.id, email: user.email, role: user.role },
    hotelId: user.id,
  }
}

/**
 * Réponse standard pour une requête non autorisée.
 * Si le refus provient d'un compte suspendu (drapeau posé par requirePro/
 * requireCityMairie), renvoie un 403 avec le message dédié.
 */
export const unauthorized = () => {
  if (refusSuspensionEnCours) {
    refusSuspensionEnCours = false
    return fail(MESSAGE_SUSPENSION, 403)
  }
  return fail("Non autorisé", 401)
}
