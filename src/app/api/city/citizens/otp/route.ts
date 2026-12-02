// ============================================================
// /api/city/citizens/otp
// ------------------------------------------------------------
// Ville Connectée — Génération d'un code OTP (4 chiffres) pour
// vérifier le numéro de téléphone lors de l'inscription citoyenne.
//
// POST → { phone }
//        → normalise le téléphone (préfixe 221 Sénégal)
//        → applique le rate-limit (3 requêtes / 10 min / téléphone)
//        → génère un code à 4 chiffres, le stocke 5 min en mémoire
//        → renvoie { sent: true, demoCode }
//
// ⚠️ MODE DÉMO (pilote) :
//    Le champ `demoCode` est renvoyé dans la réponse car nous n'avons
//    pas encore d'intégration SMS / WhatsApp réelle. Le citoyen voit
//    donc le code à l'écran. → À SUPPRIMER une fois l'envoi
//    WhatsApp / SMS intégré (voir TODO ci-dessous).
//
// ⚠️ STORE EN MÉMOIRE :
//    Le Map ci-dessous est propre à CHAQUE instance de serveur. En
//    multi-instance (serverless, PM2 cluster…), un code généré sur
//    l'instance A ne sera PAS visible sur l'instance B. À migrer vers
//    Redis ou une table OTP en base pour la production.
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Store OTP en mémoire (module-level)
// ---------------------------------------------------------------
// Partagé entre cette route (écriture) et /verify-otp (lecture) via
// l'import nommé. Voir commentaire ci-dessus sur la migration Redis.
export const otpStore = new Map<
  string,
  { code: string; expiresAt: number; attempts: number }
>()

// Compteur de rate-limit : Map<phone, { count, windowStart }>.
// Même limitation d'instance que otpStore.
const otpRateLimit = new Map<
  string,
  { count: number; windowStart: number }
>()

const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const RATE_LIMIT_MAX = 3 // 3 requêtes max par téléphone / 10 min

// ---------------------------------------------------------------
// Helpers (exportés pour /verify-otp)
// ---------------------------------------------------------------

/**
 * Normalise un numéro de téléphone sénégalais :
 *  - ne garde que les chiffres
 *  - force le préfixe international 221
 *  - valide le format 221 + 9 chiffres (12 chiffres au total)
 *
 * Accepte : "+221 77 000 00 00", "221770000000", "77 000 00 00",
 *           "00221 77 ...".
 */
export function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  let digits = raw.replace(/\D/g, '')
  if (!digits) return null

  if (digits.startsWith('00221')) {
    // "00221..." → on retire le "00" international puis on garde 221
    digits = '221' + digits.slice(5)
  } else if (digits.startsWith('221')) {
    // déjà préfixé — rien à faire
  } else if (digits.startsWith('7')) {
    // numéro local sénégalais (77/78/76/70…) → on ajoute 221
    digits = '221' + digits
  } else if (digits.startsWith('0')) {
    // préfixe "0" international générique → on suppose Sénégal
    digits = '221' + digits.slice(1)
  }

  // Validation : 221 suivi de 9 chiffres.
  if (!/^221\d{9}$/.test(digits)) return null
  return digits
}

/** Génère un code OTP à 4 chiffres (borné 1000..9999). */
function generateOtp(): string {
  return String(1000 + Math.floor(Math.random() * 9000))
}

/**
 * Vérifie / incrémente le rate-limit pour un téléphone.
 * Renvoie true si la requête est autorisée, false sinon.
 */
function checkRateLimit(phone: string): boolean {
  const now = Date.now()
  const entry = otpRateLimit.get(phone)
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    otpRateLimit.set(phone, { count: 1, windowStart: now })
    return true
  }
  entry.count += 1
  return entry.count <= RATE_LIMIT_MAX
}

// ---------------------------------------------------------------
// POST → génère et "envoie" un OTP
// ---------------------------------------------------------------
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const { phone: rawPhone } = body as { phone?: string }
  const phone = normalizePhone(rawPhone)
  if (!phone) {
    return fail(
      'Téléphone invalide (format attendu : +221 77 000 00 00 ou 770000000)',
      400,
    )
  }

  // Rate-limit : 3 requêtes max / 10 min / téléphone.
  if (!checkRateLimit(phone)) {
    return fail(
      'Trop de demandes de code. Réessayez dans quelques minutes.',
      429,
    )
  }

  // Génère le code et le stocke 5 min.
  const code = generateOtp()
  otpStore.set(phone, {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  })

  // Nettoyage best-effort des codes expirés quand le store grossit
  // (évite une fuite mémoire sur le long terme).
  if (otpStore.size > 1000) {
    const now = Date.now()
    for (const [k, v] of otpStore) {
      if (v.expiresAt < now) otpStore.delete(k)
    }
  }

  // TODO(intégration SMS/WhatsApp) : envoyer `code` par SMS/WhatsApp
  // ici, puis SUPPRIMER le champ `demoCode` de la réponse ci-dessous.
  // Pour l'instant on le renvoie pour le pilote (le citoyen le voit à
  // l'écran dans la modal d'inscription).
  return ok({
    sent: true,
    demoCode: code,
  })
}
