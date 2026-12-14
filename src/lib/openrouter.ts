// ============================================================
// src/lib/openrouter.ts — Client OpenRouter (BACKEND UNIQUEMENT)
// ------------------------------------------------------------
// Wrapper minimaliste autour de l'API OpenRouter (compatible
// OpenAI) : https://openrouter.ai/api/v1/chat/completions
//
// - Clé lue depuis process.env.OPENROUTER_API_KEY (jamais côté client)
// - Liste de modèles gratuits avec bascule automatique (429, 502,
//   modèle indisponible → essai du suivant)
// - Gestion des modèles à raisonnement (content null + champ
//   `reasoning` séparé → on ignore le raisonnement brut)
// - Timeout configurable (AbortController)
// - Renvoie null en cas d'échec total (l'appelant décide du fallback)
// ============================================================

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

/**
 * Modèles gratuits — ordre de préférence (liste vérifiée live).
 * nemotron-3.5-lightning : rapide, excellent français (modèle à raisonnement).
 * gemma / glm : bonne qualité, parfois saturés (429 transitoire → bascule).
 */
export const FREE_MODELS = [
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-31b-it:free',
  'z-ai/glm-5.3:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
] as const

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

interface OpenRouterResult {
  response: string
  model: string
}

/** Clé présente ? (sinon l'appelant passe directement au fallback) */
export function hasOpenRouter(): boolean {
  return typeof process.env.OPENROUTER_API_KEY === 'string' && process.env.OPENROUTER_API_KEY.startsWith('sk-or-')
}

async function callModel(
  model: string,
  messages: ChatMessage[],
  timeoutMs: number,
  maxTokens: number,
  jsonMode?: boolean,
): Promise<OpenRouterResult | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        // En-têtes d'attribution recommandés par OpenRouter
        'HTTP-Referer': 'https://feedvoice.fr',
        'X-Title': 'FeedVoice Hotel Concierge',
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.6,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    })

    if (!resp.ok) {
      const body = await resp.text().catch(() => '')
      console.error(`[openrouter] ${model} HTTP ${resp.status}: ${body.slice(0, 180)}`)
      return null
    }

    const data = (await resp.json()) as {
      choices?: { message?: { content?: string | null; reasoning?: string | null } }[]
      error?: { message?: string }
    }
    if (data.error) {
      console.error(`[openrouter] ${model} erreur API: ${data.error.message?.slice(0, 180)}`)
      return null
    }
    const msg = data.choices?.[0]?.message
    const content = typeof msg?.content === 'string' ? msg.content.trim() : ''

    // Modèle à raisonnement : si le budget tokens n'a pas laissé de place
    // à la réponse finale (content null/vide mais reasoning présent),
    // considérer comme échec → bascule sur le modèle suivant.
    if (!content) {
      if (msg?.reasoning) {
        console.error(`[openrouter] ${model} content vide (reasoning seulement, max_tokens trop court ?)`)
      }
      return null
    }
    return { response: content, model }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`[openrouter] ${model} échec: ${msg}`)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Chat completion via OpenRouter avec bascule de modèles gratuits.
 * Renvoie null si : clé absente, tous les modèles échouent, ou réponse vide.
 */
export async function openrouterChat(
  messages: ChatMessage[],
  opts?: { timeoutMs?: number; maxTokens?: number; jsonMode?: boolean },
): Promise<OpenRouterResult | null> {
  if (!hasOpenRouter()) return null

  const timeoutMs = opts?.timeoutMs ?? 30_000
  const maxTokens = opts?.maxTokens ?? 1000 // assez large pour les modèles à raisonnement
  const jsonMode = opts?.jsonMode ?? false

  for (const model of FREE_MODELS) {
    const result = await callModel(model, messages, timeoutMs, maxTokens, jsonMode)
    if (result) return result
  }
  console.error('[openrouter] tous les modèles gratuits ont échoué')
  return null
}
