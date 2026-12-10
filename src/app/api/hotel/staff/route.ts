// ============================================================
// /api/hotel/staff
// ------------------------------------------------------------
// Hôtellerie Connectée — Personnel hôtel (rôles)
//
// GET  (guarded requireHotelStaff)
//   Liste le staff de l'hôtel, trié par createdAt DESC, take 200.
//
// POST  (guarded requireHotelStaff)
//   Body : { name, role, phone? }
//   - Crée un membre du staff rattaché au hotelId.
//   - Génère un PIN aléatoire à 4 chiffres.
//   - Retourne { staff } (201).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_ROLES = new Set([
  'hotelier',
  'receptionist',
  'server',
  'barman',
  'housekeeping',
  'concierge',
  'security',
])

/** Génère un PIN à 4 chiffres (1000-9999). */
function genPin(): string {
  return String(1000 + Math.floor(Math.random() * 9000))
}

function serializeStaff(s: {
  id: string
  hotelId: string
  userId: string | null
  name: string
  role: string
  phone: string | null
  pin: string | null
  active: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: s.id,
    hotelId: s.hotelId,
    userId: s.userId,
    name: s.name,
    role: s.role,
    phone: s.phone,
    pin: s.pin,
    active: s.active,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — liste du staff (guarded)
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const staff = await db.hotelStaff.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return ok({
    staff: staff.map(serializeStaff),
    count: staff.length,
  })
}

// ---------------------------------------------------------------
// POST — créer un membre du staff (guarded)
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    name?: unknown
    role?: unknown
    phone?: unknown
  }

  if (typeof b.name !== 'string' || b.name.trim().length === 0) {
    return fail('name requis', 400)
  }

  const role =
    typeof b.role === 'string' && VALID_ROLES.has(b.role)
      ? b.role
      : 'receptionist'

  const name = b.name.trim().slice(0, 120)
  const phone =
    typeof b.phone === 'string' && b.phone.trim().length > 0
      ? b.phone.trim().slice(0, 30)
      : null

  const staff = await db.hotelStaff.create({
    data: {
      hotelId,
      name,
      role,
      phone,
      pin: genPin(),
      active: true,
    },
  })

  return ok({ staff: serializeStaff(staff) }, 201)
}
