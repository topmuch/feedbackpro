// ============================================================
// /api/hotel/staff-escalations
// ------------------------------------------------------------
// Hôtellerie Connectée — Escalades (tâches en attente > 10 min)
//
// GET ?hotelId=<id>
//   Retourne les demandes + incidents PENDING sans assignation
//   depuis plus de 10 minutes. Utilisé par le wallboard admin +
//   dashboard réception pour alerter visuellement + vocalement.
//
// Réponse : { escalations: [{ id, type, ref, title, loc, locRef,
//   createdAt, minutesWaiting }] }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage', spa: 'Spa', concierge: 'Conciergerie', wakeup: 'Réveil',
  laundry: 'Blanchisserie', late_checkout: 'Départ tardif', luggage: 'Bagages',
  taxi_transfer: 'Transfert / Taxi', transfer: 'Transfert / Taxi',
  dnd: 'Ne pas déranger', dnd_off: 'Fin ne pas déranger',
  call_server: 'Appel serveur', call_barman: 'Appel barman',
  minibar_restock: 'Réassort minibar', restaurant_booking: 'Réservation restaurant',
  partner_booking: 'Réservation partenaire', other: 'Autre',
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  maintenance: 'Maintenance', cleanliness: 'Propreté', noise: 'Nuisance sonore',
  safety: 'Sécurité', other: 'Autre',
}

const LOC_LABELS: Record<string, string> = {
  room: 'Chambre', restaurant: 'Table', pool: 'Piscine', bar: 'Bar', spa: 'Spa',
}

const ESCALATION_MS = 10 * 60 * 1000 // 10 minutes

export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const cutoff = new Date(Date.now() - ESCALATION_MS)

  const [reqs, incs] = await Promise.all([
    db.hotelServiceRequest.findMany({
      where: { hotelId, status: 'pending', assignedTo: null, createdAt: { lt: cutoff } },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { id: true, requestRef: true, type: true, loc: true, locRef: true, createdAt: true },
    }),
    db.hotelIncident.findMany({
      where: { hotelId, status: 'pending', assignedTo: null, createdAt: { lt: cutoff } },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { id: true, incidentRef: true, type: true, loc: true, locRef: true, createdAt: true },
    }),
  ])

  const escalations = [
    ...reqs.map((r) => ({
      id: r.id,
      type: 'request' as const,
      ref: r.requestRef,
      title: REQUEST_TYPE_LABELS[r.type] ?? r.type,
      loc: r.loc ? (LOC_LABELS[r.loc] ?? r.loc) : null,
      locRef: r.locRef,
      createdAt: r.createdAt.toISOString(),
      minutesWaiting: Math.floor((Date.now() - r.createdAt.getTime()) / 60000),
    })),
    ...incs.map((i) => ({
      id: i.id,
      type: 'incident' as const,
      ref: i.incidentRef,
      title: INCIDENT_TYPE_LABELS[i.type] ?? i.type,
      loc: i.loc ? (LOC_LABELS[i.loc] ?? i.loc) : null,
      locRef: i.locRef,
      createdAt: i.createdAt.toISOString(),
      minutesWaiting: Math.floor((Date.now() - i.createdAt.getTime()) / 60000),
    })),
  ].sort((a, b) => a.minutesWaiting - b.minutesWaiting) // les plus anciennes d'abord

  return ok({ escalations, count: escalations.length })
}
