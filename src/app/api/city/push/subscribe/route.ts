// ============================================================
// POST /api/city/push/subscribe
// ------------------------------------------------------------
// Persiste une PushSubscription (endpoint + clés p256dh/auth) en base
// (Prisma CityPushSubscription). Survit aux redémarrages, multi-instance.
//
// Payload : { endpoint, keys:{p256dh,auth}, staffName?, citizenPhone?, scope? }
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'
import { db } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    endpoint?: string
    keys?: { p256dh?: string; auth?: string }
    staffName?: string
    citizenPhone?: string
    scope?: string
  }

  if (!b.endpoint || typeof b.endpoint !== 'string' || b.endpoint.length < 16) {
    return fail('endpoint manquant ou invalide', 400)
  }
  if (!b.keys?.p256dh || typeof b.keys.p256dh !== 'string') {
    return fail('clé p256dh manquante', 400)
  }
  if (!b.keys?.auth || typeof b.keys.auth !== 'string') {
    return fail('clé auth manquante', 400)
  }

  const staffName =
    typeof b.staffName === 'string' && b.staffName.trim()
      ? b.staffName.trim().slice(0, 80)
      : null
  const citizenPhone =
    typeof b.citizenPhone === 'string' && b.citizenPhone.trim()
      ? b.citizenPhone.trim().slice(0, 30)
      : null
  const scope = b.scope === 'staff' ? 'staff' : 'citizen'

  try {
    // Upsert : si l'endpoint existe déjà, on met à jour les clés + métadonnées.
    const sub = await db.cityPushSubscription.upsert({
      where: { endpoint: b.endpoint },
      create: {
        endpoint: b.endpoint,
        p256dh: b.keys.p256dh,
        auth: b.keys.auth,
        staffName,
        citizenPhone,
        scope,
      },
      update: {
        p256dh: b.keys.p256dh,
        auth: b.keys.auth,
        staffName,
        citizenPhone,
        scope,
      },
    })

    return ok({ id: sub.id, endpoint: sub.endpoint, staffName: sub.staffName })
  } catch (err) {
    console.error('[city-push-subscribe] Erreur:', err)
    return fail("Impossible d'enregistrer la subscription", 500)
  }
}
