// ============================================================
// POST /api/city/voice/asr
// ------------------------------------------------------------
// Speech-to-Text via z-ai-web-dev-sdk.
// Le citoyen parle dans le micro de la SmartSearchBar →
// l'audio (base64) est envoyé ici → on retourne le texte transcrit.
//
// Payload : { audio: string (base64, sans préfixe data:) }
// Réponse : { ok: true, text: string }
//
// Utilisé par la barre de recherche intelligente pour permettre
// la saisie vocale (utile pour les personnes qui ne savent pas
// lire/écrire ou sur mobile).
// ============================================================

import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const audio = typeof body?.audio === 'string' ? body.audio.trim() : ''

    if (!audio) {
      return NextResponse.json(
        { ok: false, error: 'audio (base64) requis' },
        { status: 400 },
      )
    }

    // Retire le préfixe data:audio/...;base64, si présent
    const base64Clean = audio.replace(/^data:audio\/[a-zA-Z]+;base64,/, '')

    // Limite ~ 5 MB de base64 (environ 3.7 MB d'audio)
    if (base64Clean.length > 5_000_000) {
      return NextResponse.json(
        { ok: false, error: 'Audio trop long (max 5 secondes environ)' },
        { status: 413 },
      )
    }

    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()

    const response = await zai.audio.asr.create({
      file_base64: base64Clean,
    })

    const text =
      typeof response?.text === 'string' ? response.text.trim() : ''

    if (!text) {
      return NextResponse.json(
        { ok: false, error: 'Aucune parole détectée. Réessayez.' },
        { status: 422 },
      )
    }

    return NextResponse.json({ ok: true, text })
  } catch (error) {
    console.error('[city-voice-asr] Erreur:', error)
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Échec de la transcription vocale',
      },
      { status: 500 },
    )
  }
}
