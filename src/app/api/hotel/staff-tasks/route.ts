// ============================================================
// /api/hotel/staff-tasks
// ------------------------------------------------------------
// Hôtellerie Connectée — Tâches assignées à un membre du staff
//   (PWA employés /hotel-staff).
//
// GET ?staffId=<id>
//   1. Valide staffId → 401 si introuvable / inactif.
//   2. Récupère les demandes + incidents de l'hôtel du staff :
//      - Tâches assignées au staff (assignedTo === staff.name,
//        statut pending OU in_progress).
//      - Tâches non assignées (assignedTo === null, statut pending)
//        que le staff peut prendre en charge (« Prendre en charge »).
//   3. Fusionne les deux listes en `tasks[]`, tri DESC createdAt.
//
// Réponse :
//   {
//     staff: { id, name, role, hotelId },
//     tasks: [
//       { id, type: 'request'|'incident', ref, title, status,
//         loc, locRef, details, createdAt, assignedTo }
//     ]
//   }
//
// NB : seules les tâches pending + in_progress sont renvoyées
// (resolved = archivées, non affichées sur la PWA active).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Libellés humains français (voix Nathalie + affichage PWA)
const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage',
  spa: 'Spa',
  restaurant_booking: 'Réservation restaurant',
  concierge: 'Conciergerie',
  wakeup: 'Réveil',
  laundry: 'Blanchisserie',
  late_checkout: 'Départ tardif',
  luggage: 'Bagages',
  taxi_transfer: 'Transfert / Taxi',
  transfer: 'Transfert / Taxi',
  dnd: 'Ne pas déranger',
  dnd_off: 'Fin ne pas déranger',
  call_server: 'Appel serveur',
  call_barman: 'Appel barman',
  minibar_restock: 'Réassort minibar',
  partner_booking: 'Réservation partenaire',
  other: 'Autre',
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  maintenance: 'Maintenance',
  cleanliness: 'Propreté',
  noise: 'Nuisance sonore',
  safety: 'Sécurité',
  other: 'Autre',
}

const ROLE_LABELS: Record<string, string> = {
  hotelier: 'Hôtelier',
  receptionist: 'Réceptionniste',
  server: 'Serveur',
  barman: 'Barman',
  housekeeping: 'Gouvernance',
  concierge: 'Conciergerie',
  security: 'Sécurité',
}

type StaffTask = {
  id: string
  type: 'request' | 'incident'
  ref: string
  title: string
  status: string
  loc: string | null
  locRef: string | null
  details: string | null
  createdAt: string
  assignedTo: string | null
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const staffId = (url.searchParams.get('staffId') ?? '').trim()

  if (!staffId) return fail('staffId requis', 400)

  // --- Résolution du staff (+ hôtel) ---
  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true, role: true, active: true },
  })

  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé', 403)

  // --- Récupération parallèle : demandes + incidents ---
  // 1) Tâches assignées au staff (pending + in_progress)
  // 2) Tâches non assignées que le staff peut prendre (pending, assignedTo null)
  const [assignedReqs, unassignedReqs, assignedIncs, unassignedIncs] =
    await Promise.all([
      db.hotelServiceRequest.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: staff.name,
          status: { in: ['pending', 'in_progress'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      db.hotelServiceRequest.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: null,
          status: 'pending',
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      db.hotelIncident.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: staff.name,
          status: { in: ['pending', 'in_progress'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      db.hotelIncident.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: null,
          status: 'pending',
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ])

  // --- Fusion en une liste unifiée ---
  const tasks: StaffTask[] = []

  for (const r of assignedReqs) {
    tasks.push({
      id: r.id,
      type: 'request',
      ref: r.requestRef,
      title: REQUEST_TYPE_LABELS[r.type] ?? r.type,
      status: r.status,
      loc: r.loc,
      locRef: r.locRef,
      details: r.details,
      createdAt: r.createdAt.toISOString(),
      assignedTo: r.assignedTo,
    })
  }
  for (const r of unassignedReqs) {
    tasks.push({
      id: r.id,
      type: 'request',
      ref: r.requestRef,
      title: REQUEST_TYPE_LABELS[r.type] ?? r.type,
      status: r.status,
      loc: r.loc,
      locRef: r.locRef,
      details: r.details,
      createdAt: r.createdAt.toISOString(),
      assignedTo: r.assignedTo,
    })
  }
  for (const i of assignedIncs) {
    tasks.push({
      id: i.id,
      type: 'incident',
      ref: i.incidentRef,
      title: INCIDENT_TYPE_LABELS[i.type] ?? i.type,
      status: i.status,
      loc: i.loc,
      locRef: i.locRef,
      details: i.description,
      createdAt: i.createdAt.toISOString(),
      assignedTo: i.assignedTo,
    })
  }
  for (const i of unassignedIncs) {
    tasks.push({
      id: i.id,
      type: 'incident',
      ref: i.incidentRef,
      title: INCIDENT_TYPE_LABELS[i.type] ?? i.type,
      status: i.status,
      loc: i.loc,
      locRef: i.locRef,
      details: i.description,
      createdAt: i.createdAt.toISOString(),
      assignedTo: i.assignedTo,
    })
  }

  // --- Tri DESC createdAt (fusion équitable requests/incidents) ---
  tasks.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )

  return ok({
    staff: {
      id: staff.id,
      name: staff.name,
      role: staff.role,
      roleLabel: ROLE_LABELS[staff.role] ?? staff.role,
      hotelId: staff.hotelId,
    },
    tasks,
    count: tasks.length,
  })
}
