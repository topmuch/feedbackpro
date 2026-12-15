// ============================================================
// /api/hotel/staff-tasks
// ------------------------------------------------------------
// Hôtellerie Connectée — Tâches assignées à un membre du staff
//   (PWA employés /hotel-staff).
//
// GET ?staffId=<id>
//   1. Valide staffId → 401 si introuvable / inactif.
//   2. Récupère le RÔLE du staff et filtre les demandes +
//      incidents par secteur (routage par rôle) :
//        - housekeeping  → housekeeping, dnd, dnd_off, minibar_restock
//        - concierge     → concierge, late_checkout, luggage, taxi_transfer, transfer
//        - server        → call_server (les commandes passent par HotelOrder)
//        - barman        → call_barman
//        - security      → incidents type=safety
//        - receptionist / hotelier → TOUTES les tâches (vue centralisée)
//   3. Parmi les tâches du secteur du staff :
//      - Tâches assignées au staff (assignedTo === staff.name,
//        statut pending OU in_progress).
//      - Tâches non assignées (assignedTo === null, statut pending)
//        que le staff peut prendre en charge.
//   4. Fusionne les deux listes en `tasks[]`, tri DESC createdAt.
//
// Réponse :
//   {
//     staff: { id, name, role, roleLabel, hotelId },
//     tasks: [
//       { id, type: 'request'|'incident', ref, title, status,
//         loc, locRef, details, createdAt, assignedTo }
//     ],
//     count: number
//   }
//
// NB : seules les tâches pending + in_progress sont renvoyées
// (resolved = archivées, consultables via /api/hotel/staff-history).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { Prisma } from '@prisma/client'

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

// --- Routage par rôle : quels types de demandes / incidents
//     un membre du staff est susceptible de traiter.
const ROLE_REQUEST_TYPES: Record<string, string[]> = {
  housekeeping: ['housekeeping', 'dnd', 'dnd_off', 'minibar_restock'],
  concierge: ['concierge', 'late_checkout', 'luggage', 'taxi_transfer', 'transfer'],
  server: ['call_server'],
  barman: ['call_barman'],
  // receptionist / hotelier → null = tous les types (vue centralisée)
  receptionist: [],
  hotelier: [],
  // security : ne voit que les incidents de type safety
  // (ROLE_INCIDENT_TYPES ci-dessous).
  security: [],
}

const ROLE_INCIDENT_TYPES: Record<string, string[]> = {
  security: ['safety'],
  // Les autres rôles voient les incidents qui leur sont assignés
  // mais pas les incidents non assignés (sauf receptionist / hotelier).
  housekeeping: ['cleanliness'],
  concierge: [],
  server: [],
  barman: [],
  receptionist: [],
  hotelier: [],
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
  incidentType: string | null
  photoUrl: string | null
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

  const role = staff.role
  const isCentral = role === 'receptionist' || role === 'hotelier'

  // --- Construction des filtres par rôle ---
  // Pour les rôles centralisés (receptionist, hotelier), on ne
  // filtre pas par type — on voit TOUT (vue supervision).
  // Pour les rôles spécialisés, on limite aux types listés dans
  // ROLE_REQUEST_TYPES / ROLE_INCIDENT_TYPES.
  const reqTypes = ROLE_REQUEST_TYPES[role] ?? []
  const incTypes = ROLE_INCIDENT_TYPES[role] ?? []

  // Filtre demandes (HotelServiceRequest)
  // - Tâches assignées au staff (pending + in_progress)
  // - Tâches non assignées que le staff peut prendre (pending, null)
  // Pour les rôles spécialisés, on restreint aux types du secteur.
  // Pour les rôles centralisés, on prend tout.
  const reqTypeFilter = isCentral || reqTypes.length === 0
    ? {}
    : { type: { in: reqTypes } }
  const incTypeFilter = isCentral || incTypes.length === 0
    ? {}
    : { type: { in: incTypes } }

  // --- Récupération parallèle : demandes + incidents ---
  // Cas particulier : security ne voit que les incidents safety.
  // Il n'a pas de demandes à traiter → on skip la query demandes.
  const skipRequests = role === 'security'

  const [assignedReqs, unassignedReqs, assignedIncs, unassignedIncs] =
    await Promise.all([
      skipRequests
        ? Promise.resolve([])
        : db.hotelServiceRequest.findMany({
            where: {
              hotelId: staff.hotelId,
              assignedTo: staff.name,
              status: { in: ['pending', 'in_progress'] },
              ...(reqTypeFilter as Prisma.HotelServiceRequestWhereInput),
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
      skipRequests
        ? Promise.resolve([])
        : db.hotelServiceRequest.findMany({
            where: {
              hotelId: staff.hotelId,
              assignedTo: null,
              status: 'pending',
              ...(reqTypeFilter as Prisma.HotelServiceRequestWhereInput),
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
      db.hotelIncident.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: staff.name,
          status: { in: ['pending', 'in_progress'] },
          ...(incTypeFilter as Prisma.HotelIncidentWhereInput),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      db.hotelIncident.findMany({
        where: {
          hotelId: staff.hotelId,
          assignedTo: null,
          status: 'pending',
          ...(incTypeFilter as Prisma.HotelIncidentWhereInput),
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
      incidentType: null,
      photoUrl: null,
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
      incidentType: null,
      photoUrl: null,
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
      incidentType: i.type,
      photoUrl: i.photoUrl,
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
      incidentType: i.type,
      photoUrl: i.photoUrl,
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
