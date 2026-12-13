// ============================================================
// POST /api/hotel/ai-concierge
// ------------------------------------------------------------
// Hôtellerie Connectée — Assistant IA « Aminata » (LLM chatbot)
//
// Route PUBLIQUE (PWA client via QR scan) — dérivée par qrToken.
// Aucune persistance : l'historique est éphémère et porté par le
// client dans le corps de la requête (history?).
//
// Flow :
//   1. Reçoit { qrToken, message, history? }
//      history = Array<{role:'user'|'assistant', content:string}>
//   2. Résout HotelLocation par qrToken → hotelId.
//   3. Récupère la config de l'hôtel (nom, étoiles, téléphones,
//      Wi-Fi, adresse) + le menu actif + les lieux touristiques.
//   4. Construit un system prompt complet et contextualisé.
//   5. Appelle zai.chat.completions.create() (glm-4-flash) avec
//      [system, ...history, user].
//   6. Retourne { response }.
//
// Le SDK z-ai-web-dev-sdk est BACKEND ONLY — il ne doit jamais être
// importé côté client. On l'importe dynamiquement dans la fonction.
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// --- Garde-fous ---
const MAX_MESSAGE = 800
const MAX_HISTORY = 12
const MAX_HISTORY_LEN = 1200

type ChatRole = 'user' | 'assistant'
interface HistoryTurn {
  role: ChatRole
  content: string
}

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrToken?: unknown
    message?: unknown
    history?: unknown
  }

  if (typeof b.qrToken !== 'string' || b.qrToken.trim().length === 0) {
    return fail('qrToken requis', 400)
  }
  if (typeof b.message !== 'string' || b.message.trim().length === 0) {
    return fail('message requis', 400)
  }
  if (b.message.length > MAX_MESSAGE) {
    return fail(`message trop long (max ${MAX_MESSAGE} caractères)`, 400)
  }

  // --- Résolution de la location ---
  const location = await db.hotelLocation.findUnique({
    where: { qrToken: b.qrToken.trim() },
  })
  if (!location) {
    return fail('Emplacement introuvable pour ce qrToken', 404)
  }

  const hotel = await db.hotel.findFirst({
    where: { hotelId: location.hotelId },
  })
  if (!hotel) {
    return fail('Hôtel introuvable', 404)
  }

  // --- Menu actif ---
  const menuItems = await db.hotelMenuItem.findMany({
    where: { hotelId: hotel.hotelId, isAvailable: true },
    orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    take: 40,
    select: {
      name: true,
      category: true,
      price: true,
      priceLabel: true,
      description: true,
    },
  })

  // --- Lieux touristiques ---
  const places = await db.hotelTouristPlace.findMany({
    where: { hotelId: hotel.hotelId },
    orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    take: 20,
    select: {
      name: true,
      category: true,
      description: true,
      distance: true,
    },
  })

  // --- Construction du system prompt ---
  const name = hotel.name ?? 'votre hôtel'
  const stars = hotel.stars ?? 3
  const address = hotel.address ?? '—'
  const conciergePhone = hotel.conciergePhone ?? hotel.phone ?? '—'
  const emergencyPhone = hotel.emergencyPhone ?? '—'
  const wifiNetwork = hotel.wifiNetwork ?? '—'
  const wifiPassword = hotel.wifiPassword ?? '—'
  const whatsapp = hotel.whatsapp ?? '—'

  const menuList = menuItems.length
    ? menuItems
        .map((m) => {
          const price = m.priceLabel ?? `${m.price.toLocaleString('fr-FR')} FCFA`
          return `  • ${m.name} (${m.category}) — ${price}`
        })
        .join('\n')
    : '  (menu non disponible)'

  const placesList = places.length
    ? places
        .map((p) => {
          const d = p.distance ? ` — à ${p.distance}` : ''
          const desc = p.description ? ` : ${p.description.slice(0, 80)}` : ''
          return `  • ${p.name}${d}${desc}`
        })
        .join('\n')
    : '  (aucun lieu recommandé)'

  const systemPrompt = `Tu es Aminata, l'assistante virtuelle de l'hôtel ${name} (${stars} étoiles).
Tu réponds aux questions des clients de manière concise, chaleureuse et utile.

Informations de l'hôtel:
- Nom: ${name}
- Adresse: ${address}
- Téléphone réception: ${conciergePhone}
- Urgence: ${emergencyPhone}
- Wi-Fi: ${wifiNetwork} / ${wifiPassword}
- WhatsApp: ${whatsapp}

Services disponibles:
- Room Service (commande depuis la chambre)
- Restaurant (réservation)
- Piscine/Bar
- Spa
- Ménage/Linge
- Conciergerie
- Signalement de problèmes

Menu disponible:
${menuList}

Lieux touristiques recommandés:
${placesList}

Réponds en français. Sois bref mais complet. Si tu ne sais pas, propose de contacter la réception.`

  // --- Construction des messages ---
  // On normalise l'historique côté serveur (défensif) :
  // - on garde au plus MAX_HISTORY tours
  // - on tronque chaque contenu à MAX_HISTORY_LEN caractères
  const cleanHistory: HistoryTurn[] = []
  if (Array.isArray(b.history)) {
    for (const turn of b.history.slice(-MAX_HISTORY)) {
      if (!turn || typeof turn !== 'object') continue
      const t = turn as { role?: unknown; content?: unknown }
      if (t.role !== 'user' && t.role !== 'assistant') continue
      if (typeof t.content !== 'string' || t.content.trim().length === 0) continue
      cleanHistory.push({
        role: t.role,
        content: t.content.slice(0, MAX_HISTORY_LEN),
      })
    }
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...cleanHistory,
    { role: 'user', content: b.message.slice(0, MAX_MESSAGE) },
  ]

  // --- Appel LLM (z-ai-web-dev-sdk, backend only) ---
  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const completion = await zai.chat.completions.create({
      messages,
    })
    const response =
      (completion as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message
        ?.content ?? ''

    if (!response.trim()) {
      return ok({
        response:
          "Je suis désolée, je n'ai pas compris votre demande. Vous pouvez contacter la réception qui vous aidera avec plaisir.",
      })
    }
    return ok({ response: response.trim() })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[hotel/ai-concierge] LLM error:', message)

    // Fallback: répondre quand même avec un message utile au lieu d'une erreur
    return ok({
      response:
        "Je suis désolée, je rencontre un problème technique pour le moment. Pour toute question urgente, vous pouvez contacter la réception ou utiliser les autres services disponibles sur cette page.",
    })
  }
}
