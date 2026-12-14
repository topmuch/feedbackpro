// ============================================================
// POST /api/hotel/competitor-search
// ------------------------------------------------------------
// Hôtellerie Connectée — Veille concurrentielle
//
// Route GUARDED (requireHotelStaff — dashboard) qui utilise le
// moteur de recherche web du SDK z-ai-web-dev-sdk
// (functions.invoke('web_search', {query, num})) pour collecter
// des résultats publics sur le prix d'un hôtel concurrent.
//
// Flow :
//   1. Reçoit { query: "Hôtel X Dakar prix" }
//   2. Valide (non vide, <= 200 caractères).
//   3. Appelle zai.functions.invoke('web_search', { query, num: 8 }).
//   4. Retourne { results: [{title, url, snippet}] }.
//
// Le SDK est BACKEND ONLY — import dynamique uniquement.
// L'extraction du prix n'est PAS faite ici (snippet brut laissé au
// dashboard qui peut l'interpréter avec une regex ou un appel LLM).
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_QUERY = 200

interface SearchResultItem {
  url?: string
  name?: string
  snippet?: string
  host_name?: string
  date?: string
}

export async function POST(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as { query?: unknown }
  if (typeof b.query !== 'string' || b.query.trim().length === 0) {
    return fail('query requise', 400)
  }
  if (b.query.length > MAX_QUERY) {
    return fail(`query trop longue (max ${MAX_QUERY} caractères)`, 400)
  }

  const query = b.query.trim()

  // Tente d'abord le SDK z-ai (web_search), puis fallback Google Search URL
  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const raw = (await zai.functions.invoke('web_search', {
      query,
      num: 8,
    })) as SearchResultItem[] | null

    const items = Array.isArray(raw) ? raw : []
    const results = items
      .map((it) => ({
        title: (it.name ?? it.host_name ?? '').slice(0, 200),
        url: (it.url ?? '').slice(0, 500),
        snippet: (it.snippet ?? '').slice(0, 600),
        hostName: (it.host_name ?? '').slice(0, 120),
        date: (it.date ?? '').slice(0, 40),
      }))
      .filter((r) => r.url || r.title || r.snippet)

    if (results.length > 0) {
      return ok({ results, count: results.length })
    }
    // Si web_search a retourné 0 résultats, on tombe sur le fallback ci-dessous
    throw new Error('web_search returned 0 results')
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[hotel/competitor-search] web_search error:', message)

    // --- Fallback : on génère des liens de recherche directs ---
    // Le SDK z-ai n'est pas joignable en production Coolify. On renvoie
    // des liens cliquables (Google, Booking, TripAdvisor) pour que
    // l'hôtelier puisse faire sa veille manuellement.
    const encodedQuery = encodeURIComponent(query)
    const fallbackResults = [
      {
        title: `Rechercher « ${query} » sur Google`,
        url: `https://www.google.com/search?q=${encodedQuery}`,
        snippet: 'Ouvrez Google pour voir les prix et avis des concurrents.',
        hostName: 'google.com',
        date: '',
      },
      {
        title: `Comparer les prix sur Booking.com`,
        url: `https://www.booking.com/searchresults.html?ss=${encodedQuery}`,
        snippet: 'Booking.com — comparer les tarifs des hôtels concurrents.',
        hostName: 'booking.com',
        date: '',
      },
      {
        title: `Avis et classement sur TripAdvisor`,
        url: `https://www.tripadvisor.com/Search?q=${encodedQuery}`,
        snippet: 'TripAdvisor — avis clients et positionnement concurrentiel.',
        hostName: 'tripadvisor.com',
        date: '',
      },
    ]

    return ok({ results: fallbackResults, count: fallbackResults.length, fallback: true })
  }
}
