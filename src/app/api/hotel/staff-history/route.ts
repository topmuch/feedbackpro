// ============================================================
// /api/hotel/staff-history
// ------------------------------------------------------------
// Hôtellerie Connectée — Historique des interventions d'un employé
//
// GET ?staffId=<id>
//   Retourne les demandes + incidents RÉSOLUS par cet employé
//   (assignedTo === staff.name, status='resolved'), triés par
//   date de résolution DESC.
//
// Réponse : { history: [{ id, type, ref, title, loc, locRef,
//   createdAt, resolvedAt, durationMin }] }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage', spa: 'Spa', restaurant_booking: 'Réservation restaurant',
  concierge: 'Conciergerie', wakeup: 'Réveil', laundry: 'Blanchisserie',
  late_checkout: 'Départ tardif', luggage: 'Bagages',
  taxi_transfer: 'Transfert / Taxi', transfer: 'Transfert / Taxi',
  dnd: 'Ne pas déranger', dnd_off: 'Fin ne pas déranger',
  call_server: 'Appel serveur', call_barman: 'Appel barman',
  minibar_restock: 'Réassort minibar', partner_booking: 'Réservation partenaire',
  other: 'Autre',
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  maintenance: 'Maintenance', cleanliness: 'Propreté', noise: 'Nuisance sonore',
  safety: 'Sécurité', other: 'Autre',
}

const LOC_LABELS: Record<string, string> = {
  room: 'Chambre', restaurant: 'Table', pool: 'Piscine', bar: 'Bar', spa: 'Spa',
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const staffId = (url.searchParams.get('staffId') ?? '').trim()
  if (!staffId) return fail('staffId requis', 400)

  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true },
  })
  if (!staff) return fail('Employé introuvable', 404)

  const [reqs, incs] = await Promise.all([
    db.hotelServiceRequest.findMany({
      where: { hotelId: staff.hotelId, assignedTo: staff.name, status: 'resolved' },
      orderBy: { resolvedAt: 'desc' },
      take: 50,
      select: { id: true, requestRef: true, type: true, loc: true, locRef: true, createdAt: true, resolvedAt: true },
    }),
    db.hotelIncident.findMany({
      where: { hotelId: staff.hotelId, assignedTo: staff.name, status: 'resolved' },
      orderBy: { resolvedAt: 'desc' },
      take: 50,
      select: { id: true, incidentRef: true, type: true, loc: true, locRef: true, createdAt: true, resolvedAt: true },
    }),
  ])

  const history = [
    ...reqs.map((r) => ({
      id: r.id,
      type: 'request' as const,
      ref: r.requestRef,
      title: REQUEST_TYPE_LABELS[r.type] ?? r.type,
      loc: r.loc ? (LOC_LABELS[r.loc] ?? r.loc) : null,
      locRef: r.locRef,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? r.createdAt.toISOString(),
      durationMin: r.resolvedAt ? Math.round((r.resolvedAt.getTime() - r.createdAt.getTime()) / 60000) : 0,
    })),
    ...incs.map((i) => ({
      id: i.id,
      type: 'incident' as const,
      ref: i.incidentRef,
      title: INCIDENT_TYPE_LABELS[i.type] ?? i.type,
      loc: i.loc ? (LOC_LABELS[i.loc] ?? i.loc) : null,
      locRef: i.locRef,
      createdAt: i.createdAt.toISOString(),
      resolvedAt: i.resolvedAt?.toISOString() ?? i.createdAt.toISOString(),
      durationMin: i.resolvedAt ? Math.round((i.resolvedAt.getTime() - i.createdAt.getTime()) / 60000) : 0,
    })),
  ].sort((a, b) => new Date(b.resolvedAt).getTime() - new Date(a.resolvedAt).getTime())

  return ok({ history, count: history.length })
}
