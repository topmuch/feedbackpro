// ============================================================
// staff-tts.ts — Voix Aminata (citoyen) / Nathalie (staff)
// ------------------------------------------------------------
// Synthèse vocale HYBRIDE :
//   - Wolof ('wo-SN') + Anglais ('en-US') : TTS serveur (z-ai SDK via
//     /api/city/voice/tts). Bien meilleure qualité que le navigateur,
//     surtout pour l'anglais (voix 'jam' = English gentleman). Pour le
//     Wolof, aucun moteur n'a de voix native — 'tongtong' prononce le
//     texte Wolof phonétiquement (meilleur qu'une voix française).
//   - Français ('fr-FR') : Web Speech API navigateur (instantané, qualité
//     correcte, pas de latence réseau).
//
// Fallback : si le TTS serveur échoue (réseau, SDK), on retombe sur la
// Web Speech API avec la meilleure voix disponible pour la langue.
//
// Utilisation :
//   import { parler } from '@/lib/staff-tts'
//   parler("Votre signalement est bien envoyé.")
//   parler("Welcome to your city.", 'en-US')
//   setTtsLang('wo-SN') // défaut module-level
// ============================================================

/** Langues supportées par la synthèse vocale. */
export type TtsLang = 'fr-FR' | 'wo-SN' | 'en-US'

/** Langue par défaut (module-level) — modifiable via setTtsLang(). */
let defaultLang: TtsLang = 'fr-FR'

/** Audio actuellement en cours (pour pouvoir le couper). */
let currentAudio: HTMLAudioElement | null = null

/** Mute global — si true, parler() et stopTts() ne font rien. */
let muted = false

export function setTtsMuted(m: boolean): void {
  muted = m
  if (m) stopCurrent()
}

export function isTtsMuted(): boolean {
  return muted
}

export function setTtsLang(lang: TtsLang): void {
  defaultLang = lang
}

export function getTtsLang(): TtsLang {
  return defaultLang
}

/** Map TtsLang → code langue court pour l'API serveur. */
function langCode(lang: TtsLang): 'fr' | 'wo' | 'en' {
  if (lang.startsWith('en')) return 'en'
  if (lang.startsWith('wo')) return 'wo'
  return 'fr'
}

/**
 * Sélectionne la meilleure voix navigateur pour la langue (fallback).
 */
function pickBrowserVoice(lang: TtsLang): { voice: SpeechSynthesisVoice | null; lang: string } {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    return { voice: null, lang }
  }
  const voices = window.speechSynthesis.getVoices()
  if (!voices || voices.length === 0) return { voice: null, lang }

  const findBest = (prefix: string) => {
    // Préfère les voix Google (meilleure qualité) puis les voices "natural"/"premium"
    const google = voices.find((v) => v.lang.toLowerCase().startsWith(prefix) && /google/i.test(v.name))
    if (google) return google
    const premium = voices.find(
      (v) => v.lang.toLowerCase().startsWith(prefix) && /(natural|premium|enhanced|samantha|daniel)/i.test(v.name),
    )
    if (premium) return premium
    return voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ?? null
  }

  if (lang === 'en-US') return { voice: findBest('en'), lang: 'en-US' }
  if (lang === 'wo-SN') {
    const wo = voices.find((v) => v.lang.toLowerCase().startsWith('wo'))
    if (wo) return { voice: wo, lang: 'wo-SN' }
    // Fallback français pour Wolof (aucune voix wo sur les navigateurs)
    return { voice: findBest('fr'), lang: 'wo-SN' }
  }
  return { voice: findBest('fr'), lang: 'fr-FR' }
}

/**
 * Coupe toute annonce en cours (audio serveur ET speechSynthesis navigateur).
 */
function stopCurrent(): void {
  if (currentAudio) {
    try {
      currentAudio.pause()
      currentAudio.currentTime = 0
    } catch {
      /* ignore */
    }
    currentAudio = null
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }
}

/**
 * Synthèse vocale via le serveur (z-ai SDK). Joue l'audio mp3 renvoyé
 * par /api/city/voice/tts. Returns true si l'audio a pu être joué,
 * false sinon (l'appelant peut alors fallback sur le navigateur).
 */
async function speakViaServer(texte: string, lang: TtsLang): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    const res = await fetch('/api/city/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: texte.slice(0, 1024), lang: langCode(lang) }),
    })
    if (!res.ok) return false
    const blob = await res.blob()
    if (!blob || blob.size === 0) return false
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.type = 'audio/wav'
    currentAudio = audio
    audio.onended = () => {
      URL.revokeObjectURL(url)
      if (currentAudio === audio) currentAudio = null
    }
    audio.onerror = () => {
      URL.revokeObjectURL(url)
      if (currentAudio === audio) currentAudio = null
    }
    await audio.play()
    return true
  } catch {
    return false
  }
}

/**
 * Synthèse vocale via le navigateur (Web Speech API). Fallback.
 */
function speakViaBrowser(texte: string, lang: TtsLang): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  const utter = new SpeechSynthesisUtterance(texte)
  const { voice, lang: voiceLang } = pickBrowserVoice(lang)
  utter.lang = voiceLang
  if (voice) utter.voice = voice
  utter.rate = lang === 'en-US' ? 1.0 : 1.1 // anglais un peu plus lent pour la clarté
  utter.pitch = 0.9
  utter.volume = 1
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utter)
}

/**
 * Annonce vocale.
 *   - Français : Web Speech API navigateur (instantané).
 *   - Anglais : TTS serveur (voix 'jam'), fallback navigateur.
 *   - Wolof : aucune voix TTS native n'existe sur le marché. On utilise la
 *     voix française pour prononcer le texte Wolof (meilleur qu'une voix
 *     chinoise sur du Wolof). Le texte affiché reste en Wolof.
 *
 * Coupe toute annonce en cours avant de parler.
 *
 * @param texte  Phrase à annoncer (max 1024 caractères pour le serveur).
 * @param lang   Langue BCP-47 ('fr-FR' | 'wo-SN' | 'en-US').
 */
export function parler(texte: string, lang?: TtsLang): void {
  if (typeof window === 'undefined') return
  if (muted) return // mute global — la voix est désactivée par le client
  let effectiveLang = lang ?? defaultLang
  // Wolof : pas de voix TTS native → voix française (le texte reste Wolof)
  if (effectiveLang === 'wo-SN') {
    effectiveLang = 'fr-FR'
  }
  stopCurrent()

  // Français : navigateur (instantané, qualité correcte)
  if (effectiveLang === 'fr-FR') {
    speakViaBrowser(texte, effectiveLang)
    return
  }

  // Anglais : TTS serveur, fallback navigateur si échec
  speakViaServer(texte, effectiveLang).then((ok) => {
    if (!ok) {
      speakViaBrowser(texte, effectiveLang)
    }
  })
}
