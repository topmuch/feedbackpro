'use client'

// ============================================================
// city-offline-queue.ts — IndexedDB queue for offline PATCH
// requests to /api/city/incidents/[id] (Ville Connectée)
// ------------------------------------------------------------
// Pattern identique à public/sw.js (airport offline queue,
// lignes 461-536) et src/hooks/use-airport-offline.ts :
//   • DB dédiée 'feedvoice-city' (séparée de feedbackpro-airport
//     et fp-offline) pour éviter toute collision de version.
//   • Store 'city-pending-patches', keyPath 'id', autoIncrement.
//   • Chaque entrée : { id, incidentId, patch, ts }.
//
// Flux :
//   - patchIncident() échoue (réseau down ou 5xx) → enqueuePatch()
//     stocke le patch en IndexedDB + toast "Action enregistrée
//     hors ligne".
//   - Au retour réseau (event 'online') ou au mount →
//     replayPendingPatches() rejoue chaque entrée :
//       * 2xx : succès, on supprime l'entrée.
//       * 4xx : payload invalide (ex: id inconnu), non retryable,
//               on supprime pour ne pas bloquer la file.
//       * 5xx / network error : on garde en file (retry plus tard).
//   - getPendingCount() : exposé au banner offline de CityStaffView
//     pour afficher "X actions en attente".
//
// SSR-safe : tout accès window/indexedDB est gardé par typeof.
// ============================================================

const DB_NAME = 'feedvoice-city'
const DB_VERSION = 1
const DB_STORE = 'city-pending-patches'

// Événement custom dispatché après chaque mutation de la file pour
// que le banner offline du CityStaffView puisse se rafraîchir sans
// poller constamment (même pattern que 'airport-pending-changed').
export const CITY_PENDING_CHANGED_EVENT = 'city-pending-changed'

export type PendingPatch = {
  id: number
  incidentId: string
  patch: Record<string, unknown>
  ts: number
}

/**
 * Ouvre (ou crée) la DB 'feedvoice-city'. Promise wrapper sur
 * indexedDB.open — même signature que ouvrirDbAirport() dans sw.js.
 */
function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable (SSR)'))
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'id', autoIncrement: true })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/**
 * Stocke un PATCH incident en file d'attente IndexedDB. Appelé par
 * CityStaffView quand patchIncident() échoue (réseau down ou 5xx).
 * L'override local optimiste est déjà appliqué par le composant ;
 * ici on persiste juste le patch pour rejoue ultérieure.
 */
export async function enqueuePatch(
  incidentId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite')
      const store = tx.objectStore(DB_STORE)
      store.add({ incidentId, patch, ts: Date.now() })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    window.dispatchEvent(new CustomEvent(CITY_PENDING_CHANGED_EVENT))
  } catch {
    // IndexedDB peut être indisponible (mode privé Safari, quota
    // dépassé, etc.) — on ne casse pas l'UX : l'override local
    // optimiste reste appliqué côté composant.
  }
}

/**
 * Lit toutes les entrées pending (triées par ts croissant = FIFO).
 * Utilisé par le banner offline (count) et par replayPendingPatches.
 */
export async function readPendingPatches(): Promise<PendingPatch[]> {
  if (typeof indexedDB === 'undefined') return []
  try {
    const db = await openDb()
    return await new Promise<PendingPatch[]>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly')
      const store = tx.objectStore(DB_STORE)
      const req = store.getAll()
      req.onsuccess = () => {
        const rows = (req.result ?? []) as Array<
          { id: number; incidentId: string; patch: Record<string, unknown>; ts: number }
        >
        // FIFO : on trie par ts (l'autoIncrement sur id ne garantit
        // pas l'ordre après compactage IndexedDB, on se base donc
        // sur le timestamp explicite).
        rows.sort((a, b) => a.ts - b.ts)
        resolve(rows)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return []
  }
}

/**
 * Supprime une entrée de la file (après replay réussi ou 4xx).
 */
export async function removePatch(id: number): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite')
      const store = tx.objectStore(DB_STORE)
      store.delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    window.dispatchEvent(new CustomEvent(CITY_PENDING_CHANGED_EVENT))
  } catch {
    /* ignore */
  }
}

/**
 * Nombre de PATCHs en attente (pour le banner offline).
 * Retourne 0 si IndexedDB est indisponible (SSR, mode privé).
 */
export async function getPendingCount(): Promise<number> {
  const all = await readPendingPatches()
  return all.length
}

/**
 * Rejoue chaque PATCH pending vers /api/city/incidents/{incidentId}.
 * Politique de retry :
 *   • 2xx → succès, on supprime l'entrée.
 *   • 4xx → payload invalide (id inconnu, schéma incorrect), non
 *           retryable, on supprime pour ne pas bloquer la file.
 *   • 5xx → serveur en carafe, on garde pour retry.
 *   • network error → toujours offline, on garde et on break
 *     (inutile d'insister sur les suivants).
 * Retourne { replayed, succeeded, failed } pour le toast du composant.
 */
export async function replayPendingPatches(): Promise<{
  replayed: number
  succeeded: number
  failed: number
}> {
  if (typeof window === 'undefined') return { replayed: 0, succeeded: 0, failed: 0 }
  const all = await readPendingPatches()
  let succeeded = 0
  let failed = 0
  let replayed = 0

  for (const entry of all) {
    replayed++
    try {
      const res = await fetch(`/api/city/incidents/${entry.incidentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry.patch),
      })
      if (res.ok) {
        // 2xx : le serveur a validé le PATCH — on purge l'entrée.
        await removePatch(entry.id)
        succeeded++
      } else if (res.status >= 400 && res.status < 500) {
        // 4xx : payload invalide (id supprimé côté serveur, champ
        // inconnu…). Un retry ne résoudra rien — on supprime pour
        // éviter une file bloquante.
        await removePatch(entry.id)
        failed++
      } else {
        // 5xx : serveur en carafe — on garde en file, on réessaiera.
        failed++
      }
    } catch {
      // Toujours offline — on garde le reste en file, on arrête.
      failed++
      break
    }
  }

  // Notifie le banner que la file a changé (refresh du count).
  window.dispatchEvent(new CustomEvent(CITY_PENDING_CHANGED_EVENT))

  return { replayed, succeeded, failed }
}
