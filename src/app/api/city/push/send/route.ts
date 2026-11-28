// ============================================================
// POST /api/city/push/send
// ------------------------------------------------------------
// Envoi de notifications Web Push à tous les appareils abonnés
// (ou à un agent précis via staffName, ou un citoyen via citizenPhone).
// Lit les subscriptions depuis Prisma CityPushSubscription (persisté).
//
// Payload : { title, body, url?, tag?, staffName?, citizenPhone? }
// Réponse : { ok: true, data: { sent, failed, total } }
//
// Mode démo : sans VAPID_PRIVATE_KEY, logge seulement (pas d'envoi réel).
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'
import { db } from '@/lib/db'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type WebPushModule = {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options?: { TTL?: number; urgency?: string; topic?: string },
  ) => Promise<Response>
}

async function getWebPush(): Promise<WebPushModule | null> {
  try {
    const mod = (await import('web-push')) as unknown as WebPushModule & { default?: WebPushModule }
    return mod.default ?? mod
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  // Auth guard — mairie connectée uniquement. (Le subscribe reste public
  // car les citoyens/staff s'abonnent sans session.)
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    title?: string
    body?: string
    url?: string
    tag?: string
    staffName?: string
    citizenPhone?: string
  }

  if (!b.body || typeof b.body !== 'string') {
    return fail('body requis', 400)
  }

  const title = typeof b.title === 'string' && b.title ? b.title : 'Ville Connectée'
  const payload = JSON.stringify({
    title,
    body: b.body,
    url: typeof b.url === 'string' && b.url ? b.url : '/',
    tag: typeof b.tag === 'string' && b.tag ? b.tag : 'city-incident',
  })

  // --- Filtre les subscriptions ---
  // Scoping par mairieId : une mairie ne peut push que vers ses propres
  // abonnés (citoyens + staff de SON territoire).
  const where: {
    mairieId: string
    staffName?: string
    citizenPhone?: string
  } = { mairieId: ctx.mairieId }
  if (typeof b.staffName === 'string' && b.staffName.trim()) {
    where.staffName = b.staffName.trim()
  } else if (typeof b.citizenPhone === 'string' && b.citizenPhone.trim()) {
    where.citizenPhone = b.citizenPhone.trim()
  }

  const subs = await db.cityPushSubscription.findMany({ where })

  if (subs.length === 0) {
    return ok({ sent: 0, failed: 0, total: 0, skipped: 'no_subscriptions' })
  }

  // --- Configuration web-push ---
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:ville@feedvoice.local'

  const webpush = await getWebPush()

  if (!webpush || !vapidPrivateKey || !vapidPublicKey) {
    console.log('[city-push-send] Mode démo (sans VAPID) — payload loggué, pas d envoi réel')
    return ok({ sent: 0, failed: 0, total: subs.length, skipped: 'no_vapid_keys' })
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)
  } catch (err) {
    console.error('[city-push-send] setVapidDetails failed:', err)
    return fail('Configuration VAPID invalide', 500)
  }

  // --- Envoi parallèle ---
  let sent = 0
  let failed = 0
  const deadEndpoints: string[] = []

  const results = await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh ?? '', auth: sub.auth ?? '' } },
          payload,
          { TTL: 60 * 60, urgency: 'high', topic: b.tag || 'city-incident' },
        )
        return { ok: true }
      } catch (err) {
        const status =
          (err as { statusCode?: number }).statusCode ??
          (err instanceof Error ? parseInt(err.message.match(/\d{3}/)?.[0] ?? '0', 10) : 0)
        if (status === 404 || status === 410) deadEndpoints.push(sub.endpoint)
        return { ok: false }
      }
    }),
  )

  for (const r of results) {
    if (r.status === 'fulfilled') {
      if (r.value.ok) sent++
      else failed++
    } else {
      failed++
    }
  }

  // Nettoie les subscriptions mortes (404/410)
  if (deadEndpoints.length > 0) {
    await db.cityPushSubscription.deleteMany({ where: { endpoint: { in: deadEndpoints } } }).catch(() => {})
  }

  console.log(`[city-push-send] "${title}" → ${sent}/${subs.length} envoyés, ${failed} échecs`)

  return ok({ sent, failed, total: subs.length })
}
