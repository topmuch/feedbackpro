// ============================================================
// /api/hotel/weather
// ------------------------------------------------------------
// Hôtellerie Connectée — Météo locale en temps réel (PWA client)
//
// GET ?lat=<latitude>&lng=<longitude>&city=<nom>
//   Route publique — utilisée par la PWA client (accueil chambre)
//   pour afficher "28°C à Dakar, idéal pour la plage".
//   Source : Open-Meteo (gratuit, sans clé API).
//   Fallback : coordonnées par défaut = Dakar (14.6928, -17.4467).
//   Cache mémoire 10 min pour limiter les appels externes.
// ============================================================

import { NextRequest } from 'next/server'
import { ok } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_LAT = 14.6928
const DEFAULT_LNG = -17.4467 // Dakar

// Cache mémoire simple (10 minutes)
const CACHE_TTL_MS = 10 * 60 * 1000
const cache = new Map<string, { data: WeatherData; at: number }>()

type WeatherData = {
  temperature: number
  weatherCode: number
  label: string
  advice: string
  isGoodForOutside: boolean
  city: string | null
}

/** Libellés FR + conseils par code météo WMO (Open-Meteo). */
function describe(code: number): { label: string; advice: string; good: boolean } {
  if (code === 0) return { label: 'Grand soleil', advice: 'Idéal pour la piscine !', good: true }
  if (code <= 2) return { label: 'Ensoleillé', advice: 'Parfait pour visiter la ville', good: true }
  if (code === 3) return { label: 'Nuageux', advice: 'Bonne journée pour le spa', good: true }
  if (code <= 48) return { label: 'Brouillard', advice: 'Préférez les activités indoor', good: false }
  if (code <= 57) return { label: 'Bruine', advice: 'Pensez à votre parapluie', good: false }
  if (code <= 67) return { label: 'Pluie', advice: 'Journée parfaite pour le spa', good: false }
  if (code <= 77) return { label: 'Neige', advice: 'Restez au chaud', good: false }
  if (code <= 82) return { label: 'Averses', advice: 'Le spa vous attend', good: false }
  if (code <= 86) return { label: 'Neige', advice: 'Restez au chaud', good: false }
  return { label: 'Orage', advice: 'Restez à l\u2019abri', good: false }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lng'))
  const city = url.searchParams.get('city')

  const useLat = Number.isFinite(lat) && lat !== 0 ? lat : DEFAULT_LAT
  const useLng = Number.isFinite(lng) && lng !== 0 ? lng : DEFAULT_LNG

  const key = `${useLat.toFixed(2)},${useLng.toFixed(2)}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return ok({ weather: { ...cached.data, city: city ?? cached.data.city } })
  }

  try {
    const api = `https://api.open-meteo.com/v1/forecast?latitude=${useLat}&longitude=${useLng}&current=temperature_2m,weather_code&timezone=auto`
    const res = await fetch(api, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
    if (!res.ok) throw new Error('open-meteo error')
    const json = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number } }
    const temperature = json.current?.temperature_2m
    const weatherCode = json.current?.weather_code
    if (typeof temperature !== 'number' || typeof weatherCode !== 'number') {
      throw new Error('open-meteo payload inattendu')
    }
    const d = describe(weatherCode)
    const data: WeatherData = {
      temperature: Math.round(temperature),
      weatherCode,
      label: d.label,
      advice: d.advice,
      isGoodForOutside: d.good,
      city: city ?? null,
    }
    cache.set(key, { data, at: Date.now() })
    return ok({ weather: data })
  } catch {
    // Échec réseau → réponse dégradée silencieuse (la PWA cache la météo)
    return ok({ weather: null })
  }
}
