// ============================================================
// /api/hotel/staff/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Gestion d'un membre du staff
//
// PATCH  (guarded requireHotelStaff)
//   Body : { name?, role?, phone?, active?, regeneratePin?, email?, password? }
//   - Met à jour les champs fournis (tous optionnels).
//   - active=false → suspend ; active=true → réactive.
//   - regeneratePin=true → nouveau PIN à 4 chiffres.
//   - email/password → crée ou réinitialise les identifiants de
//     connexion plateforme (compte User rôle HOTEL_STAFF, mot de
//     passe chiffré SHA-256).
//
// DELETE  (guarded requireHotelStaff)
//   - Supprime définitivement le membre du staff (et son compte
//     User de connexion si présent).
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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelStaff.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Membre du staff introuvable', 404)

  const body = await req.json().catch(() => ({}))
  const data: Record<string, unknown> = {}

  if (body?.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      return fail('name invalide', 400)
    }
    data.name = body.name.trim().slice(0, 120)
  }

  if (body?.role !== undefined) {
    if (typeof body.role !== 'string' || !VALID_ROLES.has(body.role)) {
      return fail('Rôle invalide', 400)
    }
    data.role = body.role
  }

  if (body?.phone !== undefined) {
    data.phone =
      typeof body.phone === 'string' && body.phone.trim().length > 0
        ? body.phone.trim().slice(0, 30)
        : null
  }

  if (body?.active !== undefined) {
    if (typeof body.active !== 'boolean') return fail('active doit être un booléen', 400)
    data.active = body.active
  }

  if (body?.regeneratePin === true) {
    data.pin = genPin()
  }

  // --- Identifiants de connexion : créer / réinitialiser ---
  const emailRaw = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const passwordRaw = typeof body?.password === 'string' ? body.password : ''

  if (emailRaw) {
    if (!EMAIL_RE.test(emailRaw)) return fail('Email invalide', 400)
    data.email = emailRaw
  }

  if (passwordRaw) {
    if (passwordRaw.length < 6) return fail('Mot de passe trop court (min. 6 caractères)', 400)
  }

  const wantsLogin = !!emailRaw || !!passwordRaw
  if (wantsLogin && !emailRaw && !existing.email) {
    return fail('Email requis pour créer un accès plateforme', 400)
  }

  if (Object.keys(data).length === 0 && !passwordRaw) {
    return fail('Rien à mettre à jour', 400)
  }

  // Transaction : upsert du User de connexion + mise à jour du membre
  const updated = await db.$transaction(async (tx) => {
    let userId = existing.userId
    if (wantsLogin) {
      const finalEmail = emailRaw || existing.email!
      // Unicité : un autre User pourrait déjà utiliser cet email
      const conflicting = await tx.user.findUnique({ where: { email: finalEmail } })
      if (conflicting && conflicting.id !== userId) {
        // On rattache le membre au compte User existant (email déjà utilisé)
        userId = conflicting.id
      } else if (userId) {
        await tx.user.update({
          where: { id: userId },
          data: { ...(passwordRaw ? { passwordHash: hashSha256(passwordRaw) } : {}), ...(emailRaw ? { email: emailRaw } : {}) },
        })
      } else {
        const user = await tx.user.create({
          data: {
            email: finalEmail,
            passwordHash: hashSha256(passwordRaw),
            role: 'HOTEL_STAFF',
            tenantType: 'hotel',
          },
        })
        userId = user.id
      }
      data.userId = userId
    }
    return tx.hotelStaff.update({ where: { id }, data })
  })

  return ok({ staff: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  const existing = await db.hotelStaff.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Membre du staff introuvable', 404)

  // Supprime aussi le compte de connexion User associé (rôle HOTEL_STAFF)
  await db.$transaction(async (tx) => {
    if (existing.userId) {
      await tx.user.deleteMany({ where: { id: existing.userId, role: 'HOTEL_STAFF' } })
    }
    await tx.hotelStaff.delete({ where: { id } })
  })
  return ok({ deleted: id })
}
