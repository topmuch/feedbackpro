// ============================================================
// /api/city/citizens/verify-otp
// ------------------------------------------------------------
// Ville Connectée — Vérification d'un code OTP saisi par le citoyen.
//
// POST → { phone, code }
//        → normalise le téléphone (même logique que /otp)
//        → vérifie le code contre le store mémoire partagé
//        → si valide & non expiré → renvoie { verified: true }
//          et supprime le code de la mémoire (usage unique)
//        → sinon → { ok: false, error: "Code invalide ou expiré" }
//
// Sécurité anti brute-force : après 5 tentatives infructueuses sur
// un même téléphone, le code est invalidé (le citoyen doit en
// demander un nouveau).
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'
// On réutilise le store + la normalisation définis dans /otp afin de
// partager le même état en mémoire entre les deux routes.
import { otpStore, normalizePhone } from '../otp/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_ATTEMPTS = 5

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const { phone: rawPhone, code: rawCode } = body as {
    phone?: string
    code?: string
  }

  const phone = normalizePhone(rawPhone)
  if (!phone) {
    return fail('Téléphone invalide', 400)
  }

  // Le code doit être exactement 4 chiffres.
  const code = typeof rawCode === 'string' ? rawCode.replace(/\D/g, '') : ''
  if (!/^\d{4}$/.test(code)) {
    return fail('Code invalide ou expiré', 400)
  }

  const entry = otpStore.get(phone)
  if (!entry) {
    // Aucun code en mémoire pour ce téléphone (jamais demandé, déjà
    // utilisé, ou expiré et nettoyé).
    return fail('Code invalide ou expiré', 400)
  }

  // Code expiré → on nettoie et on échoue.
  if (entry.expiresAt < Date.now()) {
    otpStore.delete(phone)
    return fail('Code invalide ou expiré', 400)
  }

  // Bon code → on supprime (usage unique) et on renvoie verified.
  if (entry.code === code) {
    otpStore.delete(phone)
    return ok({ verified: true })
  }

  // Mauvais code → on incrémente le compteur de tentatives. Au-delà
  // du seuil, on invalide le code (le citoyen doit redemander un OTP).
  entry.attempts += 1
  if (entry.attempts >= MAX_ATTEMPTS) {
    otpStore.delete(phone)
  }
  return fail('Code invalide ou expiré', 400)
}
