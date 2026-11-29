// ============================================================
// POST /api/city/voice/tts
// ------------------------------------------------------------
// Synthèse vocale serveur via z-ai-web-dev-sdk.
// Résout les problèmes de voix du module Ville Connectée :
//   - Anglais : voix 'jam' (English gentleman) — bien meilleure que
//     la voix navigateur par défaut.
//   - Wolof : aucun moteur TTS du marché n'a de voix Wolof native.
//     On utilise 'tongtong' (voix chaude) qui prononce le texte Wolof
//     phonétiquement — meilleur qu'une voix française lisant du Wolof.
//   - Français : 'tongtong' (cohérent avec le reste).
//
// Payload : { text: string, lang?: 'fr'|'wo'|'en' }
// Réponse : audio/mpeg (mp3) — lu côté client via <audio> ou Audio().
//
// Limite : 1024 caractères par requête (découpage côté client si besoin).
// ============================================================

import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Map langue → voix z-ai. */
function voiceForLang(lang: string): string {
  switch (lang) {
    case 'en':
      return 'jam' // English gentleman — meilleure voix anglaise
    case 'wo':
      return 'tongtong' // voix chaude — prononce le Wolof phonétiquement
    case 'fr':
    default:
      return 'tongtong'
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    const lang = typeof body?.lang === 'string' ? body.lang : 'fr'

    if (!text) {
      return NextResponse.json({ ok: false, error: 'text requis' }, { status: 400 })
    }
    if (text.length > 1024) {
      return NextResponse.json(
        { ok: false, error: 'text trop long (max 1024 caractères)' },
        { status: 400 },
      )
    }

    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()

    const response = await zai.audio.tts.create({
      input: text,
      voice: voiceForLang(lang),
      speed: 1.0,
      response_format: 'wav',
      stream: false,
    })

    const arrayBuffer = await response.arrayBuffer()
    const buffer = Buffer.from(new Uint8Array(arrayBuffer))

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-cache',
      },
    })
  } catch (error) {
    console.error('[city-voice-tts] Erreur:', error)
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Échec TTS' },
      { status: 500 },
    )
  }
}
