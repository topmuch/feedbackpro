// ============================================================
// POST /api/hotel/ai-concierge
// ------------------------------------------------------------
// Hôtellerie Connectée — Assistant IA « Aminata » (LLM chatbot)
// Route PUBLIQUE (PWA client via QR scan) — dérivée par qrToken.
//
// Le prompt système est enrichi avec TOUTES les données de l'hôtel :
//   - Horaires des services (petit-déj, restaurant, room service, bar,
//     piscine, spa, réception)
//   - Menu complet groupé par catégorie
//   - Minibar (produits disponibles en chambre)
//   - Consommation du client (total dépensé + commandes récentes)
//   - Événements à venir
//   - Lieux touristiques + infos hôtel + Wi-Fi + téléphones
//
// Le LLM peut ainsi répondre à « Quelle heure est le petit-déjeuner ? »,
// « Que contient le minibar ? », « Quel est mon total consommé ? »,
// « Quels événements ce soir ? » etc.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { openrouterChat, type ChatMessage } from '@/lib/openrouter'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_MESSAGE = 800
const MAX_HISTORY = 12
const MAX_HISTORY_LEN = 1200

type ChatRole = 'user' | 'assistant'
interface HistoryTurn { role: ChatRole; content: string }

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }

  const b = body as { qrToken?: unknown; message?: unknown; history?: unknown }
  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) return fail('qrToken requis', 400)
  if (typeof b.message !== 'string' || b.message.trim().length === 0) return fail('message requis', 400)

  const qrToken = b.qrToken.trim()
  const location = await db.hotelLocation.findUnique({ where: { qrToken } })
  if (!location) return fail('Emplacement introuvable', 404)

  const hotel = await db.hotel.findFirst({ where: { hotelId: location.hotelId } })
  if (!hotel) return fail('Hôtel introuvable', 404)

  // --- Récupération parallèle de TOUTES les données ---
  const [menuItems, places, minibarItems, guestOrders, upcomingEvents] = await Promise.all([
    db.hotelMenuItem.findMany({
      where: { hotelId: location.hotelId, isAvailable: true },
      take: 50,
      select: { name: true, category: true, price: true, priceLabel: true, description: true },
    }),
    db.hotelTouristPlace.findMany({
      where: { hotelId: location.hotelId },
      take: 20,
      select: { name: true, distance: true, description: true },
    }),
    db.hotelMinibarItem.findMany({
      where: { hotelId: location.hotelId, isAvailable: true },
      take: 30,
      select: { name: true, category: true, price: true },
    }),
    db.hotelOrder.findMany({
      where: { qrToken, status: { in: ['served', 'ready', 'preparing', 'pending'] } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { orderRef: true, items: true, total: true, status: true, loc: true, locRef: true, createdAt: true },
    }),
    db.hotelEvent.findMany({
      where: { hotelId: location.hotelId, isActive: true, eventDate: { gte: new Date() } },
      orderBy: { eventDate: 'asc' },
      take: 5,
      select: { title: true, emoji: true, eventDate: true, location: true, price: true, description: true },
    }),
  ])

  // --- Construction du prompt système enrichi ---
  const name = hotel.name ?? 'votre hôtel'
  const conciergePhone = hotel.conciergePhone ?? hotel.phone ?? 'la réception'

  // Horaires
  const hoursLines = [
    hotel.breakfastHours ? `  • Petit-déjeuner: ${hotel.breakfastHours}` : '',
    hotel.restaurantHours ? `  • Restaurant: ${hotel.restaurantHours}` : '',
    hotel.roomServiceHours ? `  • Room service: ${hotel.roomServiceHours}` : '',
    hotel.barHours ? `  • Bar: ${hotel.barHours}` : '',
    hotel.poolHours ? `  • Piscine: ${hotel.poolHours}` : '',
    hotel.spaHours ? `  • Spa: ${hotel.spaHours}` : '',
    hotel.receptionHours ? `  • Réception: ${hotel.receptionHours}` : '',
  ].filter(Boolean).join('\n')

  // Menu groupé par catégorie
  const menuByCat: Record<string, string[]> = {}
  for (const m of menuItems) {
    const cat = m.category || 'Autre'
    const price = m.priceLabel ?? `${m.price.toLocaleString('fr-FR')} FCFA`
    const line = `${m.name} — ${price}${m.description ? ` (${m.description})` : ''}`
    ;(menuByCat[cat] ??= []).push(line)
  }
  const menuList = Object.keys(menuByCat).length > 0
    ? Object.entries(menuByCat).map(([cat, items]) => `  [${cat}]\n${items.map(i => `    • ${i}`).join('\n')}`).join('\n')
    : '  (menu non disponible)'

  // Minibar
  const minibarList = minibarItems.length > 0
    ? minibarItems.map(m => `  • ${m.name} (${m.category}) — ${m.price.toLocaleString('fr-FR')} FCFA`).join('\n')
    : '  (minibar non disponible)'

  // Consommation du client
  const totalSpent = guestOrders.reduce((s, o) => s + o.total, 0)
  const servedOrders = guestOrders.filter(o => o.status === 'served')
  const servedTotal = servedOrders.reduce((s, o) => s + o.total, 0)
  let consumptionLines = ''
  if (guestOrders.length > 0) {
    const recentItems: string[] = []
    for (const o of guestOrders.slice(0, 5)) {
      let itemNames: string[] = []
      try {
        const parsed = JSON.parse(o.items) as Array<{ name?: string; qty?: number }>
        itemNames = parsed.map(i => `${i.name ?? '?'}${i.qty && i.qty > 1 ? ` x${i.qty}` : ''}`)
      } catch { /* items JSON invalide */ }
      const statusLabel = o.status === 'served' ? 'servie' : o.status === 'ready' ? 'prête' : o.status === 'preparing' ? 'en préparation' : 'en attente'
      recentItems.push(`    ${o.orderRef}: ${itemNames.join(', ')} — ${o.total.toLocaleString('fr-FR')} FCFA (${statusLabel})`)
    }
    consumptionLines = `Total consommé: ${totalSpent.toLocaleString('fr-FR')} FCFA (${guestOrders.length} commandes, dont ${servedTotal.toLocaleString('fr-FR')} FCFA déjà servies).
Commandes récentes:
${recentItems.join('\n')}`
  } else {
    consumptionLines = '  (aucune commande pour le moment)'
  }

  // Événements
  const eventsList = upcomingEvents.length > 0
    ? upcomingEvents.map(e => {
      const d = new Date(e.eventDate)
      const dateStr = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      return `  • ${e.emoji} ${e.title} — ${dateStr}${e.location ? ` (${e.location})` : ''}${e.price > 0 ? ` — ${e.price.toLocaleString('fr-FR')} FCFA` : ' — gratuit'}${e.description ? ` : ${e.description}` : ''}`
    }).join('\n')
    : '  (aucun événement à venir)'

  // Lieux touristiques
  const placesList = places.length > 0
    ? places.map(p => `  • ${p.name}${p.distance ? ` (${p.distance})` : ''}${p.description ? ` — ${p.description}` : ''}`).join('\n')
    : '  (aucun lieu recommandé)'

  const guestName = location.guestName ? location.guestName : 'le client'
  const locLabel = location.loc === 'room' ? `chambre ${location.ref}` : location.loc === 'restaurant' ? `table ${location.ref}` : location.loc

  const systemPrompt = `Tu es Aminata, l'assistante IA de l'hôtel ${name}. Tu réponds en français, de façon brève, chaleureuse et utile. Tu connais TOUTES les informations de l'hôtel ci-dessous — utilise-les pour répondre précisément.

═══ HÔTEL ═══
Nom: ${name}, ${hotel.stars ?? 3} étoiles.
Adresse: ${hotel.address ?? 'Dakar'}${hotel.city ? `, ${hotel.city}` : ''}.
Réception: ${conciergePhone} (horaires: ${hotel.receptionHours ?? '24h/24'}).
Urgence: ${hotel.emergencyPhone ?? '—'}.
WhatsApp: ${hotel.whatsapp ?? '—'}.
Wi-Fi: réseau "${hotel.wifiNetwork ?? '—'}", mot de passe "${hotel.wifiPassword ?? '—'}".

═══ CLIENT ACTUEL ═══
Client: ${guestName}.
Emplacement scanné: ${locLabel}.
${consumptionLines}

═══ HORAIRES DES SERVICES ═══
${hoursLines || '  (non renseignés — propose de contacter la réception)'}

═══ MENU (room service & restaurant) ═══
${menuList}

═══ MINIBAR (en chambre) ═══
${minibarList}

═══ ÉVÉNEMENTS À VENIR ═══
${eventsList}

═══ LIEUX TOURISTIQUES ═══
${placesList}

═══ CONSIGNES ═══
- Réponds TOUJOURS en utilisant les informations ci-dessus. Si une info est présente, donne-la.
- Si le client demande son total consommé, utilise la section « CLIENT ACTUEL ».
- Si le client demande les horaires, utilise la section « HORAIRES DES SERVICES ».
- Si le client demande le contenu du minibar, utilise la section « MINIBAR ».
- Si le client demande les événements, utilise la section « ÉVÉNEMENTS À VENIR ».
- Si une information n'est VRAIMENT pas disponible dans les sections ci-dessus, propose alors de contacter la réception au ${conciergePhone}.
- Sois bref (2-3 phrases max) sauf si le client demande une liste détaillée.`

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

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...cleanHistory,
    { role: 'user', content: (b.message as string).slice(0, MAX_MESSAGE) },
  ]

  try {
    // 1) OpenRouter (clé client, modèles gratuits, bascule automatique)
    const orResult = await openrouterChat(messages as ChatMessage[])
    if (orResult?.response.trim()) {
      return ok({ response: orResult.response.trim() })
    }

    // 2) Fallback Z.ai SDK
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const completion = await zai.chat.completions.create({ messages })
    const response = (completion as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message?.content ?? ''
    if (!response.trim()) {
      return ok({ response: "Je n'ai pas compris. Contactez la réception au " + conciergePhone + "." })
    }
    return ok({ response: response.trim() })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[ai-concierge] LLM error:', msg)
    return ok({ response: "Je rencontre un problème technique. Contactez la réception au " + conciergePhone + "." })
  }
}
