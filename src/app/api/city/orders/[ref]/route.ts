// ============================================================
// /api/city/orders/[ref]
// ------------------------------------------------------------
// Ville Connectée — Suivi & mise à jour d'une commande (CityOrder)
//
// GET   → retourne la commande par référence (public — le citoyen
//         polle pour suivre l'avancement de sa commande).
//         Inclut tous les champs.
//
// PATCH → met à jour le statut d'une commande. Seuls les statuts
//         'received' | 'cooking' | 'ready' | 'cancelled' sont acceptés.
//         Rate-limit 30/min via limiteTaux (anti-abus — un webhook
//         WhatsApp ou une interface staff peuvent polller).
//         Body : { status }
//         Retourne la commande mise à jour.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { limiteTaux } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Constantes de validation
// ---------------------------------------------------------------

const VALID_STATUSES = new Set(['received', 'cooking', 'ready', 'cancelled'])

/** Serialise une commande CityOrder pour la réponse API. */
function serializeOrder(o: {
  id: string
  mairieId: string | null
  reference: string
  businessId: string | null
  plateId: string | null
  qrToken: string | null
  citizenPhone: string | null
  items: string
  total: number
  mode: string
  status: string
  whatsappSentAt: Date | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: o.id,
    mairieId: o.mairieId,
    reference: o.reference,
    businessId: o.businessId,
    plateId: o.plateId,
    qrToken: o.qrToken,
    citizenPhone: o.citizenPhone,
    items: o.items,
    total: o.total,
    mode: o.mode,
    status: o.status,
    whatsappSentAt: o.whatsappSentAt ? o.whatsappSentAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------
// GET — commande par référence (public, polling citoyen)
// ---------------------------------------------------------------
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  const { ref } = await params
  if (!ref) return fail('ref requis', 400)

  const order = await db.cityOrder.findUnique({
    where: { reference: ref },
  })

  if (!order) return fail('Commande introuvable', 404)

  return ok({ order: serializeOrder(order) })
}

// ---------------------------------------------------------------
// PATCH — mettre à jour le statut d'une commande
// ---------------------------------------------------------------
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  // Rate-limit : 30 requêtes / min par IP (anti-abus webhook / staff).
  const bloque = limiteTaux(req, 'city_order_patch', { max: 30, fenetreMs: 60_000 })
  if (bloque) return bloque

  const { ref } = await params
  if (!ref) return fail('ref requis', 400)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as { status?: string }

  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail(
      "status invalide (valeurs acceptées : 'received' | 'cooking' | 'ready' | 'cancelled')",
      400,
    )
  }
  const status = b.status as 'received' | 'cooking' | 'ready' | 'cancelled'

  // On vérifie l'existence AVANT la maj pour renvoyer un 404 propre
  // (sinon update() lève une PrismaNotFoundError qui devient un 500 générique).
  const existing = await db.cityOrder.findUnique({
    where: { reference: ref },
    select: { id: true },
  })
  if (!existing) return fail('Commande introuvable', 404)

  try {
    const updated = await db.cityOrder.update({
      where: { reference: ref },
      data: { status },
    })

    console.log(
      `[city-orders] 🔄 Commande ${updated.reference} → status=${updated.status}`,
    )

    return ok({ order: serializeOrder(updated) })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.log(`[city-orders] PATCH échec (${ref}): ${msg.slice(0, 120)}`)
    return fail('Mise à jour impossible', 500)
  }
}
