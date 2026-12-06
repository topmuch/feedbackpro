// ============================================================
// /api/city/inbox
// ------------------------------------------------------------
// Compte toutes les demandes en attente de traitement par la mairie,
// agrégées par catégorie. Alimente :
//   - le badge compteur sur "Boîte de réception" dans la sidebar
//   - les compteurs par sous-onglet de la NotificationsView
//
// Catégories comptées (toutes avec OR mairieId pour inclure les
// soumissions citoyen sans mairie) :
//   - signalements : CityIncident non résolus (type report)
//   - validation   : CityWeekendDeal pending + CityArtisan non vérifiés
//   - taxes        : CityTaxReport status=reported
//   - reservations : CityPartyHallBooking status=pending
//   - rdv          : CityAppointment status=pending
//
// GET — requireCityMairie → { counts: {...}, total: N }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  // Filtre OR : incidents de la mairie + soumissions sans mairie
  const mairieOr = { OR: [{ mairieId: ctx.mairieId }, { mairieId: null }] }

  try {
    const [
      signalements,
      pendingDeals,
      pendingArtisans,
      taxes,
      reservations,
      rdv,
    ] = await Promise.all([
      // Signalements : incidents non résolus (type report)
      db.cityIncident.count({
        where: { ...mairieOr, type: 'report', status: { in: ['pending', 'assigned', 'in_progress'] } },
      }),
      // Validation : bons plans en attente
      db.cityWeekendDeal.count({
        where: { ...mairieOr, status: 'pending' },
      }),
      // Validation : artisans/commerces non vérifiés
      db.cityArtisan.count({
        where: { ...mairieOr, OR: [{ verified: false }, { status: 'pending' }] },
      }),
      // Taxes : signalements fiscaux non traités
      db.cityTaxReport.count({
        where: { ...mairieOr, status: 'reported' },
      }),
      // Réservations : salle des fêtes en attente
      db.cityPartyHallBooking.count({
        where: { ...mairieOr, status: 'pending' },
      }),
      // Rendez-vous : en attente
      db.cityAppointment.count({
        where: { ...mairieOr, status: 'pending' },
      }),
    ])

    const validation = pendingDeals + pendingArtisans
    const total = signalements + validation + taxes + reservations + rdv

    return ok({
      counts: {
        signalements,
        validation,
        pendingDeals,
        pendingArtisans,
        taxes,
        reservations,
        rdv,
      },
      total,
    })
  } catch (err) {
    console.error('[city-inbox] GET error:', err)
    return fail('Erreur lors du comptage', 500)
  }
}
