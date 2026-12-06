// ============================================================
// citizen-signalements.ts — Suivi des signalements par appareil
// ------------------------------------------------------------
// Permet au citoyen de suivre "Mes signalements" SANS identification
// (pas de téléphone / OTP). Les IDs des incidents créés sur cet
// appareil sont stockés en localStorage. La route batch renvoie
// leur statut actuel pour alimenter :
//   - le badge visuel sur le bouton "Mes signalements"
//   - la voix d'Aminata à l'ouverture ("N signalements traités")
//
// Aucune donnée personnelle (pas de téléphone) n'est stockée —
// uniquement les IDs d'incidents créés depuis ce navigateur.
// ============================================================

const IDS_KEY = 'fp_signalement_ids'
const LAST_VIEWED_KEY = 'fp_signalements_last_viewed'
const MAX_IDS = 100 // limite anti-gonflement

/** Incident sérialisé renvoyé par /api/city/incidents/batch. */
export type MyIncident = {
  id: string
  type: string
  category: string | null
  description: string | null
  status: string // pending | assigned | in_progress | resolved
  assignedTo: string | null
  createdAt: string
  arrivedAt: string | null
  resolvedAt: string | null
  updatedAt: string
  gpsLat: number | null
  gpsLng: number | null
  plateLabel: string | null
  plateDistrict: string | null
  plateNumber: string | null
}

/** Statuts considérés comme une "mise à jour" pour le badge. */
const UPDATE_STATUSES = new Set(['in_progress', 'resolved'])

/** Lit les IDs d'incidents stockés sur cet appareil. */
export function getSignalementIds(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(IDS_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    return arr.filter((id): id is string => typeof id === 'string' && id.length > 0)
  } catch {
    return []
  }
}

/** Ajoute un ID d'incident au stockage local (après création d'un
 *  signalement). Idempotent — ne duplique pas. Limite à MAX_IDS. */
export function addSignalementId(id: string): void {
  if (typeof window === 'undefined' || !id) return
  try {
    const ids = getSignalementIds()
    if (ids.includes(id)) return
    ids.unshift(id) // le plus récent en premier
    if (ids.length > MAX_IDS) ids.length = MAX_IDS
    window.localStorage.setItem(IDS_KEY, JSON.stringify(ids))
  } catch {
    /* localStorage indisponible — on ignore silencieusement */
  }
}

/** Récupère le timestamp (epoch ms) de la dernière ouverture de
 *  "Mes signalements". 0 si jamais ouvert. */
export function getLastViewedAt(): number {
  if (typeof window === 'undefined') return 0
  try {
    const raw = window.localStorage.getItem(LAST_VIEWED_KEY)
    if (!raw) return 0
    const n = parseInt(raw, 10)
    return isNaN(n) ? 0 : n
  } catch {
    return 0
  }
}

/** Enregistre "maintenant" comme dernière ouverture de Mes signalements. */
export function setLastViewedNow(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LAST_VIEWED_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

/** Récupère les incidents stockés sur cet appareil avec leur statut
 *  actuel (via la route batch). Retourne [] si aucun ID ou erreur. */
export async function fetchMyIncidents(): Promise<MyIncident[]> {
  const ids = getSignalementIds()
  if (ids.length === 0) return []
  try {
    const res = await fetch('/api/city/incidents/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
      cache: 'no-store',
    })
    const json = (await res.json().catch(() => null)) as
      | { ok: true; data?: { incidents?: MyIncident[] } }
      | { ok: false; error?: string }
      | null
    if (json?.ok && Array.isArray(json.data?.incidents)) {
      return json.data!.incidents!
    }
    return []
  } catch {
    return []
  }
}

/** Compte le nombre d'incidents ayant une mise à jour (statut
 *  in_progress ou resolved) depuis la dernière visite du citoyen.
 *  Retourne 0 si aucun incident ou aucune mise à jour. */
export function countUpdatesSinceLastView(incidents: MyIncident[]): number {
  const lastViewed = getLastViewedAt()
  if (incidents.length === 0) return 0
  return incidents.filter((i) => {
    if (!UPDATE_STATUSES.has(i.status)) return false
    // Un incident "mis à jour" = son updatedAt est postérieur à la
    // dernière visite. Si jamais visité (lastViewed=0), tous les
    // incidents avec un statut de mise à jour comptent.
    if (lastViewed === 0) return true
    const updated = new Date(i.updatedAt).getTime()
    return updated > lastViewed
  }).length
}
