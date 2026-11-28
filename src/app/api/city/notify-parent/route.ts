// ============================================================
// POST /api/city/notify-parent
// ------------------------------------------------------------
// Ville Connectée — Notification parent (check-in école).
//
// Quand un enfant scanne la plaque école et presse « Arrivé », on
// génère un deep link WhatsApp wa.me vers le parent avec un message
// pré-rempli : "Bonjour, votre enfant {childName} est bien arrivé à
// l'école {schoolName} à {HH:MM}. Réf #{checkinId.slice(-6)}.".
//
// Route publique : appelée côté serveur depuis /api/city/checkins
// (via internal fetch) — pas d'auth mairie requise. Le numéro du
// parent est fourni dans le payload (pas de session).
//
// Payload : { parentPhone, childName, schoolName, status, checkinId }
// Réponse : { ok: true, data: { waUrl } }
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Normalise un numéro pour wa.me : digits only, format international
 *  sans le « + ». Numéro local Sénégal (9 chiffres, commence par 7/8/9)
 *  → préfixé 221. */
function digitsOnlyForWa(phone: string): string | null {
  const raw = phone.replace(/[^\d]/g, '')
  if (raw.length === 9 && /^[7-9]/.test(raw)) return `221${raw}`
  if (raw.length === 12 && raw.startsWith('221')) return raw
  if (raw.length === 13 && raw.startsWith('00221')) return raw.slice(2)
  if (raw.length >= 8) return raw // best-effort (autre pays)
  return null
}

/** Statut lisible en français pour le message parent. */
function statusLabel(status: string): string {
  switch (status) {
    case 'arrived':
      return 'est bien arrivé'
    case 'left':
      return 'est bien sorti'
    case 'sos':
      return 'a déclenché une alerte (SOS)'
    default:
      return 'a été enregistré'
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    parentPhone?: string
    childName?: string
    schoolName?: string
    status?: string
    checkinId?: string
  }

  // --- Validation ---
  if (typeof b.parentPhone !== 'string' || b.parentPhone.trim().length === 0) {
    return fail('parentPhone requis', 400)
  }
  const waPhone = digitsOnlyForWa(b.parentPhone)
  if (!waPhone) {
    return fail('parentPhone invalide (format attendu : +221 77 000 00 00)', 400)
  }

  if (typeof b.childName !== 'string' || b.childName.trim().length === 0) {
    return fail('childName requis', 400)
  }
  if (
    typeof b.schoolName !== 'string' ||
    b.schoolName.trim().length === 0
  ) {
    return fail('schoolName requis', 400)
  }
  if (typeof b.status !== 'string' || b.status.trim().length === 0) {
    return fail('status requis', 400)
  }
  if (typeof b.checkinId !== 'string' || b.checkinId.trim().length === 0) {
    return fail('checkinId requis', 400)
  }

  // --- Construction du message ---
  // Heure locale (HH:MM) au moment du check-in — lisible par le parent.
  const hhmm = new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const shortRef = b.checkinId.slice(-6)

  const msg = `Bonjour, votre enfant ${b.childName.trim()} ${statusLabel(b.status)} à l'école ${b.schoolName.trim()} à ${hhmm}. Réf #${shortRef}.`

  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`

  // Log générique (sans le numéro de téléphone — PII).
  console.log(
    `[city-notify-parent] Lien wa.me généré pour checkin #${shortRef} (status=${b.status})`,
  )

  return ok({ waUrl })
}
