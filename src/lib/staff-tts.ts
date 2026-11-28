// ============================================================
// staff-tts.ts — Voix Nathalie pour la PWA staff aéroport
// ------------------------------------------------------------
// Synthèse vocale navigateur (Web Speech API) configurée pour
// imiter "Nathalie" : voix française, débit rapide (assertif),
// ton grave. Réutilise la même API que le wallboard ops
// (src/app/ops-wallboard/page.tsx → speak()) mais avec un profil
// vocal plus commandant pour le staff terrain.
//
// Utilisation :
//   import { parler } from '@/lib/staff-tts'
//   parler("Nouvel incident signalé. Zone toilettes T1.")
//   // ou en Wolof / Anglais :
//   parler("Welcome to your city.", 'en-US')
//   setTtsLang('wo-SN') // défaut module-level pour tous les appels
//
// Notes :
//   - speechSynthesis.cancel() coupe l'annonce précédente pour
//     éviter la cacophonie si plusieurs incidents arrivent d'un coup.
//   - getVoices() peut renvoyer [] au premier appel (les voix ne
//     sont pas encore chargées) — on tombe alors sur la voix par
//     défaut avec lang='fr-FR', ce qui reste acceptable.
//   - Aucun effet si window.speechSynthesis n'existe pas (SSR,
//     vieux navigateur) — silencieux.
//   - Wolof ('wo-SN') : voix rarement disponible sur les navigateurs
//     du marché. Si aucune voix 'wo*' n'est trouvée, on fallback sur
//     une voix française (log warning UNE seule fois par session).
// ============================================================

/** Langues supportées par la synthèse vocale. */
export type TtsLang = 'fr-FR' | 'wo-SN' | 'en-US'

/** Langue par défaut (module-level) — modifiable via setTtsLang(). */
let defaultLang: TtsLang = 'fr-FR'

/**
 * Définit la langue par défaut utilisée par parler() quand aucun
 * `lang` explicite n'est passé. Persistance en mémoire pour la
 * session courante (suffisant — le citizen PWA est mono-session).
 */
export function setTtsLang(lang: TtsLang): void {
  defaultLang = lang
}

/** Getter — utile pour les composants qui veulent afficher la langue active. */
export function getTtsLang(): TtsLang {
  return defaultLang
}

/** Trace si on a déjà loggé l'absence de voix wolof (anti-spam console). */
let woFallbackWarned = false

/**
 * Sélectionne la voix la plus appropriée pour la langue demandée.
 *  - 'fr-FR' → première voix dont v.lang commence par 'fr'
 *  - 'en-US' → première voix dont v.lang commence par 'en'
 *  - 'wo-SN' → première voix dont v.lang commence par 'wo' si disponible,
 *              sinon fallback 'fr' (avec warning UNE fois)
 * Retourne { voice, lang } pour fixer utter.voice et utter.lang.
 */
function pickVoice(
  lang: TtsLang,
): { voice: SpeechSynthesisVoice | null; lang: string } {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    return { voice: null, lang }
  }
  const voices = window.speechSynthesis.getVoices()
  if (!voices || voices.length === 0) {
    return { voice: null, lang }
  }
  if (lang === 'wo-SN') {
    const woVoice = voices.find((v) => v.lang.toLowerCase().startsWith('wo'))
    if (woVoice) {
      return { voice: woVoice, lang: 'wo-SN' }
    }
    // Fallback français — warn UNE fois pour ne pas spammer la console.
    if (!woFallbackWarned) {
      console.warn(
        '[staff-tts] Aucune voix Wolof (wo*) disponible sur ce navigateur — ' +
          'fallback sur la voix française. Le texte Wolof sera prononcé ' +
          'avec une phonétique approximative.',
      )
      woFallbackWarned = true
    }
    const frVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'))
    if (frVoice) {
      // On garde utter.lang='wo-SN' pour signaler l'intention, mais la voix
      // est française — la phonétique sera imparfaite mais lisible.
      return { voice: frVoice, lang: 'wo-SN' }
    }
    return { voice: null, lang: 'wo-SN' }
  }
  if (lang === 'en-US') {
    const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'))
    if (enVoice) return { voice: enVoice, lang: 'en-US' }
    return { voice: null, lang: 'en-US' }
  }
  // fr-FR (par défaut)
  const frVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'))
  return { voice: frVoice ?? null, lang: 'fr-FR' }
}

/**
 * Annonce vocale (voix "Nathalie" : grave + rapide).
 * Coupe toute annonce en cours avant de parler.
 *
 * @param texte  Phrase à annoncer.
 * @param lang   Langue BCP-47 ('fr-FR' | 'wo-SN' | 'en-US').
 *               Défaut : la valeur courante de defaultLang (setTtsLang).
 *               En Wolof, si aucune voix 'wo*' n'est disponible, on
 *               fallback sur la voix française (avec warning console).
 */
export function parler(texte: string, lang?: TtsLang): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  const effectiveLang = lang ?? defaultLang
  const utter = new SpeechSynthesisUtterance(texte)
  const { voice, lang: voiceLang } = pickVoice(effectiveLang)
  utter.lang = voiceLang
  if (voice) utter.voice = voice
  utter.rate = 1.1 // débit rapide (assertif)
  utter.pitch = 0.9 // ton grave (Nathalie)
  utter.volume = 1
  window.speechSynthesis.cancel() // coupe l'annonce précédente
  window.speechSynthesis.speak(utter)
}
