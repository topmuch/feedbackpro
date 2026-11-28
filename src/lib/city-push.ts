"use client"

// ============================================================
// city-push.ts — Helper client pour les push notifications Ville Connectée
// ------------------------------------------------------------
// subscribeToCityPush() :
//   1. fetch la clé publique VAPID depuis /api/city/push/vapid-public-key
//   2. pushManager.subscribe({ applicationServerKey })
//   3. POST la subscription vers /api/city/push/subscribe (persistée en Prisma)
//
// unsubscribeFromCityPush() :
//   1. Récupère la subscription active du SW
//   2. unsubscribe() côté navigateur
//   3. (best-effort) notifie le serveur pour nettoyage
//
// L'envoi réel est déclenché côté serveur par dispatchNotification()
// (canal push_pwa) qui appelle /api/city/push/send → web-push.
// Le Service Worker (sw.js) gère l'événement 'push' et affiche la notif.
// ============================================================

/** Récupère la clé publique VAPID encodée en base64url depuis l'API. */
async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch("/api/city/push/vapid-public-key")
    if (!res.ok) return null
    const json = (await res.json()) as { ok?: boolean; data?: { publicKey?: string } }
    return json?.data?.publicKey ?? null
  } catch {
    return null
  }
}

/** Convertit une base64url en ArrayBuffer pour pushManager.subscribe. */
function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = typeof atob !== "undefined" ? atob(base64) : ""
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
  return arr
}

export interface SubscribeResult {
  ok: boolean
  endpoint?: string
  error?: string
}

/**
 * Abonne l'appareil aux push notifications Ville Connectée.
 * À appeler après un geste utilisateur (clic bouton) car pushManager.subscribe
 * requiert une interaction utilisateur sur la plupart des navigateurs.
 *
 * @param scope  "citizen" | "staff"
 * @param staffName  nom de l'agent (scope=staff) ou undefined (scope=citizen)
 * @param citizenPhone  téléphone du citoyen (scope=citizen) ou undefined
 */
export async function subscribeToCityPush(opts: {
  scope?: "citizen" | "staff"
  staffName?: string
  citizenPhone?: string
}): Promise<SubscribeResult> {
  if (typeof window === "undefined") return { ok: false, error: "SSR" }
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return { ok: false, error: "Push non supporté sur ce navigateur" }
  }
  // Demande la permission (requis avant subscribe)
  const permission = await Notification.requestPermission()
  if (permission !== "granted") {
    return { ok: false, error: "Permission de notification refusée" }
  }

  const publicKey = await fetchVapidPublicKey()
  if (!publicKey) {
    return { ok: false, error: "Clé VAPID non configurée côté serveur" }
  }

  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(publicKey),
    })
    const subJson = sub.toJSON() as {
      endpoint: string
      keys?: { p256dh?: string; auth?: string }
    }
    const res = await fetch("/api/city/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
        staffName: opts.staffName,
        citizenPhone: opts.citizenPhone,
        scope: opts.scope ?? "citizen",
      }),
    })
    if (!res.ok) {
      return { ok: false, error: "Échec enregistrement serveur" }
    }
    return { ok: true, endpoint: subJson.endpoint }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Échec abonnement push",
    }
  }
}

/** Désabonne l'appareil des push notifications. */
export async function unsubscribeFromCityPush(): Promise<{ ok: boolean }> {
  if (typeof window === "undefined") return { ok: false }
  if (!("serviceWorker" in navigator)) return { ok: false }
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) await sub.unsubscribe()
    return { ok: true }
  } catch {
    return { ok: false }
  }
}
