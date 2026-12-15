// ============================================================
// POST /api/hotel/ai-concierge
// ------------------------------------------------------------
// Hôtellerie Connectée — Agent IA Contextuel « Aminata »
// Route PUBLIQUE (PWA client via QR scan) — dérivée par qrToken.
//
// L'IA n'est plus un simple chatbot : c'est un AGENT CONTEXTUEL qui :
//   1. Connaît le contexte UI (page actuelle du client)
//   2. A accès à TOUTES les données (horaires, menu, minibar, consommation, événements)
//   3. Peut PROPOSER DES ACTIONS (naviguer, appeler, ouvrir un formulaire)
//   4. Répond TOUJOURS en JSON structuré avec des boutons de suggestion
//
// Format de réponse : { response, action, actionData, suggestions }
// Le frontend parse ce JSON et affiche les boutons + exécute les actions.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { openrouterChat, type ChatMessage } from '@/lib/openrouter'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_MESSAGE = 800
const MAX_HISTORY = 8
const MAX_HISTORY_LEN = 600

type ChatRole = 'user' | 'assistant'
interface HistoryTurn { role: ChatRole; content: string }

// Pages navigables dans la PWA (pour que l'IA propose des actions)
const NAV_PAGES: Record<string, string> = {
  home: 'Accueil',
  menu: 'Room Service (menu)',
  minibar: 'Minibar',
  restaurant: 'Réservation restaurant',
  services: 'Ménage & Spa',
  concierge: 'Conciergerie',
  incidents: 'Signaler un problème',
  tourism: 'Visiter la ville',
  events: 'Événements',
  navigate: 'Plan de l\'hôtel (Où suis-je ?)',
  lostfound: 'Objets perdus',
  orders: 'Mon séjour (factures)',
  capsule: 'Témoignage audio',
  feedback: 'Noter mon séjour',
}

interface AgentAction {
  type: 'navigate' | 'call' | null
  target?: string
  phone?: string
  prefill?: Record<string, unknown>
}

interface Suggestion {
  label: string
  action: 'navigate' | 'call' | 'open_form'
  target?: string
  phone?: string
  data?: string
}

interface AgentResponse {
  response: string
  action: AgentAction | null
  suggestions: Suggestion[]
}

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }

  const b = body as { qrToken?: unknown; message?: unknown; history?: unknown; page?: unknown }
  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) return fail('qrToken requis', 400)
  if (typeof b.message !== 'string' || b.message.trim().length === 0) return fail('message requis', 400)

  const qrToken = b.qrToken.trim()
  const currentPage = typeof b.page === 'string' ? b.page : 'home'

  const location = await db.hotelLocation.findUnique({ where: { qrToken } })
  if (!location) return fail('Emplacement introuvable', 404)

  const hotel = await db.hotel.findFirst({ where: { hotelId: location.hotelId } })
  if (!hotel) return fail('Hôtel introuvable', 404)

  // --- Récupération parallèle de TOUTES les données ---
  const [menuItems, places, minibarItems, guestOrders, upcomingEvents] = await Promise.all([
    db.hotelMenuItem.findMany({
      where: { hotelId: location.hotelId, isAvailable: true },
      take: 40,
      select: { name: true, category: true, price: true, priceLabel: true, description: true },
    }),
    db.hotelTouristPlace.findMany({
      where: { hotelId: location.hotelId },
      take: 15,
      select: { name: true, distance: true },
    }),
    db.hotelMinibarItem.findMany({
      where: { hotelId: location.hotelId, isAvailable: true },
      take: 20,
      select: { name: true, category: true, price: true },
    }),
    db.hotelOrder.findMany({
      where: { qrToken, status: { in: ['served', 'ready', 'preparing', 'pending'] } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { orderRef: true, items: true, total: true, status: true, createdAt: true },
    }),
    db.hotelEvent.findMany({
      where: { hotelId: location.hotelId, isActive: true, eventDate: { gte: new Date() } },
      orderBy: { eventDate: 'asc' },
      take: 4,
      select: { title: true, emoji: true, eventDate: true, location: true, price: true },
    }),
  ])

  // --- Construction du prompt système ---
  const name = hotel.name ?? 'votre hôtel'
  const conciergePhone = hotel.conciergePhone ?? hotel.phone ?? '+221338200000'

  // Horaires
  const hoursLines = [
    hotel.breakfastHours ? `Petit-déjeuner: ${hotel.breakfastHours}` : '',
    hotel.restaurantHours ? `Restaurant: ${hotel.restaurantHours}` : '',
    hotel.roomServiceHours ? `Room service: ${hotel.roomServiceHours}` : '',
    hotel.barHours ? `Bar: ${hotel.barHours}` : '',
    hotel.poolHours ? `Piscine: ${hotel.poolHours}` : '',
    hotel.spaHours ? `Spa: ${hotel.spaHours}` : '',
    hotel.receptionHours ? `Réception: ${hotel.receptionHours}` : '',
  ].filter(Boolean).join(', ')

  // Menu (top 15 plats, plat + prix)
  const menuList = menuItems.length > 0
    ? menuItems.slice(0, 15).map(m => `${m.name} (${m.priceLabel ?? m.price.toLocaleString('fr-FR') + ' FCFA'})`).join(', ')
    : 'menu non disponible'

  // Minibar
  const minibarList = minibarItems.length > 0
    ? minibarItems.map(m => `${m.name} ${m.price.toLocaleString('fr-FR')} FCFA`).join(', ')
    : 'minibar non disponible'

  // Consommation du client
  const totalSpent = guestOrders.reduce((s, o) => s + o.total, 0)
  const consumptionSummary = guestOrders.length > 0
    ? `${totalSpent.toLocaleString('fr-FR')} FCFA total (${guestOrders.length} commandes)`
    : 'aucune commande pour le moment'

  // Événements
  const eventsList = upcomingEvents.length > 0
    ? upcomingEvents.map(e => `${e.emoji} ${e.title} (${new Date(e.eventDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}${e.price > 0 ? `, ${e.price.toLocaleString('fr-FR')} FCFA` : ', gratuit'})`).join(', ')
    : 'aucun événement'

  const guestName = location.guestName ?? 'le client'
  const locLabel = location.loc === 'room' ? `chambre ${location.ref}` : `${location.loc} ${location.ref}`
  const pageLabel = NAV_PAGES[currentPage] ?? currentPage

  const navPagesList = Object.entries(NAV_PAGES).map(([id, label]) => `${id}=${label}`).join(', ')

  const assistantName = hotel.assistantName ?? 'Aminata'
  const systemPrompt = `Tu es ${assistantName}, l'assistante IA de l'hôtel ${name}. Tu es un AGENT CONTEXTUEL : tu connais le contexte du client, tu as accès aux données de l'hôtel, et tu peux proposer des ACTIONS.

CONTEXTE CLIENT:
- Client: ${guestName}
- Emplacement: ${locLabel}
- Page actuelle PWA: ${pageLabel}
- Heure: ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}

DONNÉES HÔTEL:
- Horaires: ${hoursLines || 'non renseignés'}
- Menu (top): ${menuList}
- Minibar: ${minibarList}
- Consommation client: ${consumptionSummary}
- Événements: ${eventsList}
- Wi-Fi: ${hotel.wifiNetwork ?? '—'} / ${hotel.wifiPassword ?? '—'}
- Réception: ${conciergePhone}
- Urgence: ${hotel.emergencyPhone ?? conciergePhone}

PAGES NAVIGABLES (pour action "navigate"):
${navPagesList}

RÈGLES ABSOLUES:
1. Réponds TOUJOURS en JSON valide avec ce format exact:
{"response":"ton texte au client (max 3 phrases)","action":null ou {"type":"navigate","target":"page"} ou {"type":"call","phone":"+221..."},"suggestions":[{"label":"texte bouton","action":"navigate","target":"page"}]}
2. Ne dis JAMAIS "problème technique" ou "je ne peux pas répondre".
3. Si tu as l'info dans les DONNÉES HÔTEL, donne-la directement.
4. Si une action est possible (naviguer, appeler), propose-la via "action" ET mets des "suggestions" (1-3 boutons).
5. Réponds en français, chaleureux et bref.
6. Si tu n'as vraiment pas l'info, propose d'appeler la réception (action call, phone ${conciergePhone}).

EXEMPLES:
Q:"à quelle heure est le petit-déjeuner?"
R:{"response":"Le petit-déjeuner est servi de ${hotel.breakfastHours ?? '7h00 à 10h30'}. Vous pouvez le prendre au restaurant ou en room service.","action":null,"suggestions":[{"label":"🍽️ Room Service","action":"navigate","target":"menu"},{"label":"📜 Voir le menu","action":"navigate","target":"menu"}]}

Q:"combien j'ai dépensé?"
R:{"response":"Vous avez dépensé ${totalSpent.toLocaleString('fr-FR')} FCFA sur ${guestOrders.length} commandes.","action":{"type":"navigate","target":"orders"},"suggestions":[{"label":"📋 Détail des commandes","action":"navigate","target":"orders"}]}

Q:"la clim ne marche pas"
R:{"response":"Je suis désolé ! Je vous ouvre le formulaire de signalement pour alerter la maintenance.","action":{"type":"navigate","target":"incidents"},"suggestions":[{"label":"🔧 Signaler maintenant","action":"navigate","target":"incidents"},{"label":"📞 Appeler urgence","action":"call","phone":"${hotel.emergencyPhone ?? conciergePhone}"}]}

Q:"où est la piscine?"
R:{"response":"La piscine est ouverte ${hotel.poolHours ?? '7h-19h'}. Je vous ouvre le plan de l'hôtel ?","action":{"type":"navigate","target":"navigate"},"suggestions":[{"label":"🗺️ Voir le plan","action":"navigate","target":"navigate"}]}

Q:"quels événements ce soir?"
R:{"response":"${upcomingEvents.length > 0 ? 'Prochain événement : ' + upcomingEvents[0].emoji + ' ' + upcomingEvents[0].title : 'Aucun événement prévu prochainement.'}","action":{"type":"navigate","target":"events"},"suggestions":[{"label":"🎉 Tous les événements","action":"navigate","target":"events"}]}

Maintenant réponds à la question du client en JSON valide.`

  const cleanHistory: HistoryTurn[] = []
  if (Array.isArray(b.history)) {
    for (const turn of (b.history as unknown[]).slice(-MAX_HISTORY)) {
      if (!turn || typeof turn !== 'object') continue
      const t = turn as { role?: unknown; content?: unknown }
      if (t.role !== 'user' && t.role !== 'assistant') continue
      if (typeof t.content !== 'string' || t.content.trim().length === 0) continue
      cleanHistory.push({ role: t.role, content: t.content.slice(0, MAX_HISTORY_LEN) })
    }
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...cleanHistory,
    { role: 'user', content: (b.message as string).slice(0, MAX_MESSAGE) },
  ]

  // --- Appel LLM avec JSON mode ---
  const orResult = await openrouterChat(messages, { jsonMode: true, maxTokens: 800, timeoutMs: 25000 })

  let agentResponse: AgentResponse

  if (orResult?.response) {
    // Parser la réponse JSON du LLM
    agentResponse = parseAgentJson(orResult.response, conciergePhone)
    console.log(`[ai-concierge] OK via ${orResult.model} (agent JSON)`)
  } else {
    // Fallback z-ai SDK (sans JSON mode — on parse manuellement)
    try {
      const ZAI = (await import('z-ai-web-dev-sdk')).default
      const zai = await ZAI.create()
      const completion = await zai.chat.completions.create({ messages })
      const raw = (completion as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message?.content ?? ''
      if (raw.trim()) {
        agentResponse = parseAgentJson(raw, conciergePhone)
        console.log('[ai-concierge] OK via z-ai (agent JSON fallback)')
      } else {
        agentResponse = fallbackResponse(conciergePhone)
      }
    } catch (err) {
      console.error('[ai-concierge] All LLM providers failed:', err instanceof Error ? err.message : String(err))
      agentResponse = fallbackResponse(conciergePhone)
    }
  }

  return ok(agentResponse)
}

/** Parse la réponse JSON du LLM (tolérant : nettoie markdown, fallback texte). */
function parseAgentJson(raw: string, conciergePhone: string): AgentResponse {
  // Nettoyer les balises markdown ```json ... ```
  let cleaned = raw.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  }

  try {
    const parsed = JSON.parse(cleaned) as {
      response?: string
      reply?: string
      action?: { type?: string; target?: string; phone?: string } | null
      actionData?: Record<string, unknown>
      suggestions?: Suggestion[]
    }

    const responseText = (parsed.response ?? parsed.reply ?? '').trim()
    if (!responseText) throw new Error('empty response')

    const action: AgentAction | null = parsed.action
      ? parsed.action.type === 'navigate' && parsed.action.target
        ? { type: 'navigate', target: parsed.action.target }
        : parsed.action.type === 'call' && parsed.action.phone
          ? { type: 'call', phone: parsed.action.phone }
          : null
      : null

    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.slice(0, 4).map(s => ({
          label: String(s.label ?? '').slice(0, 60),
          action: s.action === 'call' ? 'call' : s.action === 'open_form' ? 'open_form' : 'navigate',
          target: s.target,
          phone: s.phone,
          data: s.data,
        })).filter(s => s.label)
      : []

    return { response: responseText, action, suggestions }
  } catch {
    // Le JSON est cassé → utiliser le texte brut comme réponse
    const text = cleaned.slice(0, 500)
    return {
      response: text || "Je suis désolé, je n'ai pas bien compris. Laissez-moi vous aider autrement.",
      action: null,
      suggestions: [
        { label: '🍽️ Room Service', action: 'navigate', target: 'menu' },
        { label: '📞 Réception', action: 'call', phone: conciergePhone },
      ],
    }
  }
}

/** Réponse de secours quand tous les LLM échouent — jamais "problème technique". */
function fallbackResponse(conciergePhone: string): AgentResponse {
  return {
    response: "Je suis désolée, ma connexion est temporairement instable. La réception peut vous aider immédiatement.",
    action: { type: 'call', phone: conciergePhone },
    suggestions: [
      { label: '📞 Appeler la réception', action: 'call', phone: conciergePhone },
      { label: '🍽️ Room Service', action: 'navigate', target: 'menu' },
      { label: '📋 Mon séjour', action: 'navigate', target: 'orders' },
    ],
  }
}
