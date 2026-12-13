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

    return ok({ results, count: results.length })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[hotel/competitor-search] web_search error:', message)
    return fail(`Recherche indisponible: ${message}`, 500)
  }
}
