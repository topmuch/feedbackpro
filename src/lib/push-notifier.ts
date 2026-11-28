// ============================================================
// push-notifier.ts — Helper serveur pour déclencher un push staff/citoyen
// ------------------------------------------------------------
// Wrapper fire-and-forget autour des endpoints push par tenant :
//   - airport → /api/airport/push/send
//   - city    → /api/city/push/send
//   - vip     → /api/vip/push/send ( futur)
//   - sinon   → /api/airport/push/send (compat)
//
// Fire-and-forget : ne lève jamais. En cas d'échec, logge sur stderr.
// ============================================================

export interface PushPayload {
  /** Titre de la notification. */
  title: string
  /** Corps du message. */
  body: string
  /** URL cible au clic sur la notif. */
  url?: string
  /** Tag unique pour éviter le stacking. */
  tag?: string
  /** Cible un employé précis (sinon broadcast). */
  staffName?: string
  /** Tenant : détermine l'endpoint push. */
  tenant?: string
}

/** Résout l'endpoint push selon le tenant. */
function pushEndpoint(tenant?: string): string {
  switch (tenant) {
    case 'city':
      return '/api/city/push/send'
    case 'vip':
      return '/api/vip/push/send'
    default:
      return '/api/airport/push/send'
  }
}

/**
 * Déclenche un push notification vers les appareils abonnés du tenant.
 * Fire-and-forget : ne lève jamais.
 */
export async function triggerPushNotification(payload: PushPayload): Promise<void> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const endpoint = pushEndpoint(payload.tenant)
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      console.warn(`[push-notifier] ${endpoint} → HTTP ${res.status}: ${txt.slice(0, 200)}`)
      return
    }
    const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: { sent?: number; total?: number } }
    if (json?.ok) {
      console.log(`[push-notifier] Push ${payload.tenant ?? 'airport'} envoyé: ${json.data?.sent ?? 0}/${json.data?.total ?? 0} abonnés`)
    }
  } catch (err) {
    console.warn(
      '[push-notifier] Erreur déclenchement push:',
      err instanceof Error ? err.message : String(err),
    )
  }
}
