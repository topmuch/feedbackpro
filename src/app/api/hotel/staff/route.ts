// ============================================================
// /api/hotel/staff
// ------------------------------------------------------------
// Hôtellerie Connectée — Personnel hôtel (rôles)
//
// GET  (guarded requireHotelStaff)
//   Liste le staff de l'hôtel, trié par createdAt DESC, take 200.
//
// POST  (guarded requireHotelStaff)
//   Body : { name, role, phone?, email?, password? }
//   - Crée un membre du staff rattaché au hotelId.
//   - Génère un PIN aléatoire à 4 chiffres.
//   - Si email + password fournis (min 6 car.) : crée aussi un
//     COMPTE DE CONNEXION (User rôle HOTEL_STAFF, mot de passe
//     chiffré SHA-256 — même algorithme que /api/auth/register).
//     Le membre peut se connecter sur la plateforme avec ces
//     identifiants partageables et accède au dashboard hôtel.
//   - Retourne { staff, credentials? } (201).
// ============================================================

import { NextRequest } from 'next/server'
import crypto from 'crypto'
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

/** SHA256 — même algorithme que /api/auth/register et /api/auth/login. */
function hashSha256(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex')
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function serializeStaff(s: {
  id: string
  hotelId: string
  userId: string | null
  name: string
  role: string
  email?: string | null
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
    email: s.email ?? null,
    hasLogin: !!s.userId,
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
// Body : { name, role?, phone?, email?, password? }
// email + password → création d'un compte de connexion (User).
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
    email?: unknown
    password?: unknown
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

  // --- Identifiants de connexion (optionnels mais appairés) ---
  const emailRaw = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  const passwordRaw = typeof b.password === 'string' ? b.password : ''

  if (emailRaw && !EMAIL_RE.test(emailRaw)) {
    return fail('Email invalide', 400)
  }
  if (emailRaw && passwordRaw.length < 6) {
    return fail('Mot de passe trop court (min. 6 caractères)', 400)
  }

  // Unicité de l'email User (comptes plateforme)
  if (emailRaw) {
    const existingUser = await db.user.findUnique({ where: { email: emailRaw }, select: { id: true } })
    if (existingUser) {
      return fail('Cet email possède déjà un compte plateforme', 409)
    }
  }

  // Transaction : User (si identifiants) + HotelStaff lié
  const staff = await db.$transaction(async (tx) => {
    let userId: string | null = null
    if (emailRaw) {
      const user = await tx.user.create({
        data: {
          email: emailRaw,
          passwordHash: hashSha256(passwordRaw),
          role: 'HOTEL_STAFF',
          tenantType: 'hotel',
        },
      })
      userId = user.id
    }
    return tx.hotelStaff.create({
      data: {
        hotelId,
        name,
        role,
        email: emailRaw || null,
        phone,
        pin: genPin(),
        active: true,
        ...(userId ? { userId } : {}),
      },
    })
  })

  return ok(
    {
      staff: serializeStaff(staff),
      // Identifiants renvoyés UNE SEULE FOIS à la création — partageables
      // avec le membre (email + mot de passe en clair, jamais stocké en clair).
      credentials: emailRaw ? { email: emailRaw, password: passwordRaw } : null,
    },
    201,
  )
}
