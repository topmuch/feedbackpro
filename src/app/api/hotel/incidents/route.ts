// ============================================================
// /api/hotel/incidents
// ------------------------------------------------------------
// Hôtellerie Connectée — Signalements / Incidents
//   (maintenance | cleanliness | noise | safety | other)
//
// GET  ?hotelId=<id>   (guarded requireHotelStaff)
//   Liste les incidents de l'hôtel, triés par createdAt DESC, take 100.
//
// POST  (PUBLIC — PWA client via QR scan)
//   Body : { qrToken, type, description?, photoUrl?,
//            guestName?, guestPhone? }
//   - Résout HotelLocation par qrToken → dérive hotelId, loc, locRef.
//   - Génère incidentRef = "INC-" + 6 chars alphanum.
//   - Retourne { incident } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set([
  'maintenance',
  'cleanliness',
  'noise',
  'safety',
  'other',
])

function genIncidentRef(): string {
  return 'INC-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}

async function genUniqueIncidentRef(): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const ref = genIncidentRef()
    // incidentRef n'a pas de contrainte @unique en BDD → findFirst pour le
    // contrôle de collision.
    const existing = await db.hotelIncident.findFirst({
      where: { incidentRef: ref },
      select: { id: true },
    })
    if (!existing) return ref
  }
  return null
}

function serializeIncident(i: {
  id: string
  hotelId: string
  qrToken: string | null
  locationId: string | null
  incidentRef: string
  type: string
  loc: string | null
  locRef: string | null
  guestName: string | null
  guestPhone: string | null
  description: string | null
  photoUrl: string | null
  status: string
  assignedTo: string | null
  createdAt: Date
  updatedAt: Date
  resolvedAt: Date | null
}) {
  return {
    id: i.id,
    hotelId: i.hotelId,
    qrToken: i.qrToken,
    locationId: i.locationId,
    incidentRef: i.incidentRef,
    type: i.type,
    loc: i.loc,
    locRef: i.locRef,
    guestName: i.guestName,
    guestPhone: i.guestPhone,
    description: i.description,
    photoUrl: i.photoUrl,
    status: i.status,
    assignedTo: i.assignedTo,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
    resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
  }
}

// ---------------------------------------------------------------
// GET — liste des incidents (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const incidents = await db.hotelIncident.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return ok({
    incidents: incidents.map(serializeIncident),
    count: incidents.length,
  })
}

// ---------------------------------------------------------------
// POST — créer un incident (PUBLIC)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrToken?: string
    type?: string
    description?: unknown
    photoUrl?: unknown
    guestName?: unknown
    guestPhone?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }

  if (typeof b.type !== 'string' || !VALID_TYPES.has(b.type)) {
    return fail(
      'type invalide (maintenance | cleanliness | noise | safety | other)',
      400,
    )
  }

  const description =
    typeof b.description === 'string' && b.description.trim().length > 0
      ? b.description.trim().slice(0, 2000)
      : null
  const photoUrl =
    typeof b.photoUrl === 'string' && b.photoUrl.trim().length > 0
      ? b.photoUrl.trim().slice(0, 2000)
      : null
  const guestName =
    typeof b.guestName === 'string' && b.guestName.trim().length > 0
      ? b.guestName.trim().slice(0, 120)
      : null
  const guestPhone =
    typeof b.guestPhone === 'string' && b.guestPhone.trim().length > 0
      ? b.guestPhone.trim().slice(0, 30)
      : null

  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const incidentRef = await genUniqueIncidentRef()
  if (!incidentRef) {
    return fail('Impossible de générer une référence unique — réessayez', 500)
  }

  const incident = await db.hotelIncident.create({
    data: {
      hotelId: location.hotelId,
      qrToken: location.qrToken,
      locationId: location.id,
      incidentRef,
      type: b.type,
      loc: location.loc,
      locRef: location.ref,
      guestName,
      guestPhone,
      description,
      photoUrl,
      status: 'pending',
    },
  })

  return ok({ incident: serializeIncident(incident) }, 201)
}
