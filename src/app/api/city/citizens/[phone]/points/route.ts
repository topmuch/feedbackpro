// ============================================================
// /api/city/citizens/[phone]/points
// ------------------------------------------------------------
// Task 2-E · Feature #4 — Gamification citoyenne étendue.
//
// GET  → renvoie le solde de points du citoyen + les 20 dernières
//        transactions (CityPointTransaction) pour afficher un
//        "journal de points" côté PWA.
//
// POST → crédite (ou débite) des points selon l'action citoyenne :
//          - report         : +10   (signalement d'incident)
//          - tax_report     : +50   (signalement fraude fiscale)
//          - quartier_ad    : +5    (publication d'annonce de quartier)
//          - checkin        : +2    (check-in école)
//          - reward_convert : -1000 (conversion points → récompense)
//
// Le delta peut être fourni dans le body (surcharge), sinon il est
// calculé depuis la grille POINTS_BY_ACTION.
//
// Étapes POST :
//   1. Valide action ∈ { report, tax_report, quartier_ad, checkin, reward_convert }
//   2. Rate-limiting : max 10 POST / phone / 10 min (in-memory sliding window)
//   3. Résout le citoyen par phone (404 si introuvable)
//   4. Calcule le delta (body.delta ?? POINTS_BY_ACTION[action])
//   5. Calcule le nouveau solde clampé à ≥ 0 (jamais négatif)
//   6. Crée un CityPointTransaction + update CityCitizen.points
//      (transaction Prisma pour cohérence)
//   7. mairieId : body.mairieId ?? citizen.mairieId (dérivation auto)
//
// Le citoyen est identifié par son téléphone (clé unique). Si le
// compte n'existe pas encore, on renvoie 404 — le frontend doit
// d'abord POST /api/city/citizens pour créer le compte.
//
// Route paramétrée : le [phone] est lu depuis params (Next.js 16
// attend une Promise pour params — on await).
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Grille de points par action citoyenne.
// `reward_convert` est la SEULE action à delta négatif (le citoyen
// dépense 1000 points pour obtenir une récompense — le clampage à 0
// empêche tout solde négatif en cas de double-clic).
// ---------------------------------------------------------------
const POINTS_BY_ACTION: Readonly<Record<string, number>> = {
  report: 10,
  tax_report: 50,
  quartier_ad: 5,
  checkin: 2,
  reward_convert: -1000,
} as const

type CitizenAction = keyof typeof POINTS_BY_ACTION

const VALID_ACTIONS = new Set(Object.keys(POINTS_BY_ACTION))

/** Normalise un téléphone depuis l'URL (peut contenir %2B pour le « + »). */
function normalizePhoneFromParam(raw: string): string | null {
  if (!raw) return null
  // Décode %2B → + et supprime les espaces encodés
  const decoded = decodeURIComponent(raw).replace(/[\s.-]/g, '')
  if (!/^\+?\d{8,15}$/.test(decoded)) return null
  return decoded
}

// ---------------------------------------------------------------
// Rate limiting — sliding window en mémoire par téléphone.
// Clé sur globalThis pour survivre au HMR (même pattern que
// src/lib/rate-limit.ts). 10 POST max / phone / 10 min.
// ---------------------------------------------------------------
const RL_KEY = '__city_points_rl__'
const RL_WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const RL_MAX = 10

type RlEntry = { timestamps: number[] }
function rlStore(): Map<string, RlEntry> {
  const g = globalThis as { [RL_KEY]?: Map<string, RlEntry> }
  if (!g[RL_KEY]) g[RL_KEY] = new Map()
  return g[RL_KEY]
}

/**
 * Vérifie si le téléphone a dépassé son quota de POST points.
 * Mutation : ajoute l'horodatage si autorisé, purge les entrées
 * expirées.
 * Retourne true si autorisé, false sinon.
 */
function checkRateLimit(phone: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now()
  const store = rlStore()
  const entry = store.get(phone) ?? { timestamps: [] }
  // Purge des horodatages expirés
  entry.timestamps = entry.timestamps.filter((t) => now - t < RL_WINDOW_MS)
  if (entry.timestamps.length >= RL_MAX) {
    const oldest = entry.timestamps[0]
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RL_WINDOW_MS - now) / 1000))
    store.set(phone, entry)
    return { allowed: false, retryAfterSec }
  }
  entry.timestamps.push(now)
  store.set(phone, entry)
  return { allowed: true, retryAfterSec: 0 }
}

// ---------------------------------------------------------------
// GET — solde de points + historique des transactions
// ---------------------------------------------------------------
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ phone: string }> },
) {
  const { phone: phoneParam } = await params
  const phone = normalizePhoneFromParam(phoneParam)
  if (!phone) {
    return fail('Téléphone invalide', 400)
  }

  // Pour le GET on tolère deux formats (raw + digits) afin de matcher
  // les transactions créées depuis différents points d'entrée.
  const digits = phone.replace(/\D/g, '')
  // Filtres pour CityCitizen (champ `phone`) — on cherche le compte par
  // téléphone, en essayant à la fois le format raw et digits-only.
  const citizenPhoneFilters: Array<{ phone: string }> = []
  const seen = new Set<string>()
  for (const v of [phone, digits]) {
    if (v && !seen.has(v)) {
      seen.add(v)
      citizenPhoneFilters.push({ phone: v })
    }
  }

  // Récupère le citoyen (solde courant)
  const citizen = await db.cityCitizen.findFirst({
    where: { OR: citizenPhoneFilters },
    select: {
      id: true,
      phone: true,
      name: true,
      points: true,
      mairieId: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  if (!citizen) {
    return fail('Citoyen introuvable — créez d\'abord le compte via /api/city/citizens', 404)
  }

  // 20 dernières transactions — on cherche par citizenPhone du citoyen
  // trouvé (+ digits au cas où la transaction aurait été créée avec un
  // format différent du phone courant).
  const txFilters: Array<{ citizenPhone: string }> = [
    { citizenPhone: citizen.phone },
  ]
  if (digits && digits !== citizen.phone) {
    txFilters.push({ citizenPhone: digits })
  }
  const transactions = await db.cityPointTransaction.findMany({
    where: { OR: txFilters },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      action: true,
      delta: true,
      reference: true,
      mairieId: true,
      createdAt: true,
    },
  })

  return ok({
    citizen: {
      id: citizen.id,
      phone: citizen.phone,
      name: citizen.name,
      points: citizen.points,
      mairieId: citizen.mairieId,
      createdAt: citizen.createdAt.toISOString(),
      updatedAt: citizen.updatedAt.toISOString(),
    },
    transactions: transactions.map((tx) => ({
      id: tx.id,
      action: tx.action,
      delta: tx.delta,
      reference: tx.reference,
      mairieId: tx.mairieId,
      createdAt: tx.createdAt.toISOString(),
    })),
  })
}

// ---------------------------------------------------------------
// POST — créditer / débiter des points pour une action citoyenne
// Body : { action, delta?, reference?, mairieId? }
// ---------------------------------------------------------------
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ phone: string }> },
) {
  const { phone: phoneParam } = await params
  const phone = normalizePhoneFromParam(phoneParam)
  if (!phone) {
    return fail('Téléphone invalide', 400)
  }

  // --- Rate limiting (10 POST / phone / 10 min) ---
  const rl = checkRateLimit(phone)
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Trop de demandes de points. Réessayez plus tard.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  // --- Body parsing ---
  const body = await req.json().catch(() => null)
  if (!body) return fail('Payload invalide', 400)

  const b = body as {
    action?: string
    delta?: number
    reference?: string
    mairieId?: string
  }

  // --- Validation action ---
  const action = b.action
  if (!action || typeof action !== 'string' || !VALID_ACTIONS.has(action)) {
    return fail(
      `action invalide : doit être ${Array.from(VALID_ACTIONS).join(' | ')}`,
      400,
    )
  }

  // --- Delta (body surcharge, sinon grille par défaut) ---
  let delta: number
  if (typeof b.delta === 'number' && Number.isFinite(b.delta)) {
    // Autorise uniquement les entiers (pas de demi-points).
    delta = Math.trunc(b.delta)
  } else {
    delta = POINTS_BY_ACTION[action as CitizenAction]
  }

  // --- Résolution du citoyen ---
  const digits = phone.replace(/\D/g, '')
  const citizen = await db.cityCitizen.findFirst({
    where: { OR: [{ phone }, { phone: digits }] },
    select: { id: true, phone: true, points: true, mairieId: true },
  })
  if (!citizen) {
    return fail('Citoyen introuvable — créez d\'abord le compte via /api/city/citizens', 404)
  }

  // --- mairieId : body ?? citizen.mairieId ---
  const mairieId =
    typeof b.mairieId === 'string' && b.mairieId.length > 0
      ? b.mairieId
      : citizen.mairieId ?? null

  // --- reference (optionnelle, max 200 chars) ---
  let reference: string | null = null
  if (typeof b.reference === 'string') {
    const trimmed = b.reference.trim().slice(0, 200)
    reference = trimmed || null
  }

  // --- Nouveau solde clampé à ≥ 0 ---
  // Pour reward_convert (delta négatif) on ne descend jamais sous zéro :
  // si le citoyen n'a pas assez de points, on débite ce qu'il reste (donc
  // son solde tombe à 0) plutôt que de refuser — choix produit (mieux vaut
  // laisser le citoyen convertir que bloquer). Le delta réel est ajusté.
  const previousBalance = citizen.points
  let newBalance = previousBalance + delta
  let effectiveDelta = delta
  if (newBalance < 0) {
    effectiveDelta = -previousBalance // débite tout ce qui reste
    newBalance = 0
  }

  // --- Transaction Prisma : create CityPointTransaction + update citizen.points ---
  // Atomique : si la transaction échoue, aucun des deux n'est appliqué.
  const [txRecord] = await db.$transaction([
    db.cityPointTransaction.create({
      data: {
        citizenPhone: citizen.phone,
        delta: effectiveDelta,
        action,
        reference,
        mairieId,
      },
    }),
    db.cityCitizen.update({
      where: { id: citizen.id },
      data: { points: newBalance },
      select: { id: true, points: true },
    }),
  ])

  console.log(
    `[city-points] ${effectiveDelta >= 0 ? '+' : ''}${effectiveDelta} pts pour ${citizen.phone} (action=${action}) → total ${newBalance} (avant ${previousBalance}) — tx ${txRecord.id.slice(-6)}`,
  )

  return ok({
    newBalance,
    previousBalance,
    awarded: effectiveDelta,
    action,
    transactionId: txRecord.id,
  })
}
