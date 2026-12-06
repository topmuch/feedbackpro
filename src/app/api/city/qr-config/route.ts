// ============================================================
// /api/city/qr-config
// ------------------------------------------------------------
// Configuration personnalisable du QR code citoyen.
// La mairie peut personnaliser :
//   - Titre, sous-titre, nom Aminata
//   - Services mairie (label + phone)
//   - Téléphones par service (État Civil, Impôts, Légalisation,
//     Urbanisme, Secrétariat, Police, Pompiers, SAMU, RDV Maire)
//   - Horaires par service
//
// GET  → { ok, data: { qrTitle, qrSubtitle, mairieServices, aminataName, servicePhones } }
// POST → sauvegarde la configuration
// ============================================================

import { NextRequest } from 'next/server'
import { getSetting, setSetting } from '@/lib/settings'
import { ok, fail } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_TITLE = 'Bonjour, je suis Aminata.'
const DEFAULT_SUBTITLE = 'Je suis là pour vous aider dans votre quartier.'
const DEFAULT_AMINATA_NAME = 'Aminata'
const DEFAULT_SERVICES = JSON.stringify([
  { label: 'État civil', phone: '+221338000000' },
  { label: 'Permis de construire', phone: '+221338000001' },
  { label: 'Légalisation', phone: '+221338000002' },
  { label: 'Impôts et taxes', phone: '+221338000003' },
])

// Téléphones par service — valeurs par défaut (numéros nationaux Senegal)
const DEFAULT_SERVICE_PHONES = JSON.stringify({
  etatCivil:    { phone: '+221338000000', hours: 'Lun-Ven 8h-12h30 / 15h-17h', email: '' },
  impots:       { phone: '+221338000003', hours: 'Lun-Ven 8h-12h30 / 15h-17h' },
  legalisation: { phone: '+221338000002', hours: 'Lun-Ven 8h-12h30 / 15h-17h', price: '500 FCFA par document' },
  urbanisme:    { phone: '+221338000001', hours: 'Lun-Ven 8h-12h30 / 15h-17h' },
  secretariat:  { phone: '+221338000000', hours: 'Lun-Ven 8h-17h', email: '' },
  police:       { phone: '17' },
  pompiers:     { phone: '18' },
  samu:         { phone: '1515' },
  rdvMaire:     { phone: '+221338000000', email: '' },
})

// Horaires d'ouverture de la mairie (configurables dans Paramètres).
// openDays = jours d'ouverture (csv de 0=dimanche..6=samedi). Défaut: 1,2,3,4,5 (Lun-Ven).
// openHour / closeHour en format 24h. Défaut: 8 / 17.
const DEFAULT_OPEN_DAYS = '1,2,3,4,5'
const DEFAULT_OPEN_HOUR = '8'
const DEFAULT_CLOSE_HOUR = '17'

export async function GET() {
  const qrTitle = await getSetting('city_qr_title', DEFAULT_TITLE)
  const qrSubtitle = await getSetting('city_qr_subtitle', DEFAULT_SUBTITLE)
  const aminataName = await getSetting('city_aminata_name', DEFAULT_AMINATA_NAME)
  const mairieServicesRaw = await getSetting('city_mairie_services', DEFAULT_SERVICES)
  const servicePhonesRaw = await getSetting('city_service_phones', DEFAULT_SERVICE_PHONES)

  let mairieServices: Array<{ label: string; phone: string }> = []
  try {
    mairieServices = JSON.parse(mairieServicesRaw)
  } catch {
    mairieServices = JSON.parse(DEFAULT_SERVICES)
  }

  let servicePhones: Record<string, { phone?: string; hours?: string; email?: string; price?: string }> = {}
  try {
    servicePhones = JSON.parse(servicePhonesRaw)
  } catch {
    servicePhones = JSON.parse(DEFAULT_SERVICE_PHONES)
  }

  // Horaires d'ouverture de la mairie (configurables)
  const mairieOpenDays = await getSetting('city_mairie_open_days', DEFAULT_OPEN_DAYS)
  const mairieOpenHour = parseInt(await getSetting('city_mairie_open_hour', DEFAULT_OPEN_HOUR), 10) || 8
  const mairieCloseHour = parseInt(await getSetting('city_mairie_close_hour', DEFAULT_CLOSE_HOUR), 10) || 17

  return ok({ qrTitle, qrSubtitle, mairieServices, aminataName, servicePhones, mairieOpenDays, mairieOpenHour, mairieCloseHour })
}

export async function POST(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    qrTitle?: string
    qrSubtitle?: string
    mairieServices?: Array<{ label: string; phone: string }>
    aminataName?: string
    servicePhones?: Record<string, { phone?: string; hours?: string; email?: string; price?: string }>
    mairieOpenDays?: string
    mairieOpenHour?: number
    mairieCloseHour?: number
  }

  if (typeof b.qrTitle === 'string' && b.qrTitle.trim().length > 0) {
    await setSetting('city_qr_title', b.qrTitle.trim().slice(0, 200))
  }
  if (typeof b.qrSubtitle === 'string') {
    await setSetting('city_qr_subtitle', b.qrSubtitle.trim().slice(0, 300))
  }
  if (typeof b.aminataName === 'string') {
    const name = b.aminataName.trim()
    await setSetting('city_aminata_name', name.length > 0 ? name.slice(0, 30) : DEFAULT_AMINATA_NAME)
  }
  if (Array.isArray(b.mairieServices)) {
    const clean = b.mairieServices
      .filter(s => s && typeof s.label === 'string' && typeof s.phone === 'string')
      .slice(0, 20)
    await setSetting('city_mairie_services', JSON.stringify(clean))
  }
  if (b.servicePhones && typeof b.servicePhones === 'object') {
    // Valide + nettoie les téléphones par service
    const clean: Record<string, Record<string, string>> = {}
    for (const [key, val] of Object.entries(b.servicePhones)) {
      if (val && typeof val === 'object') {
        clean[key] = {}
        if (typeof val.phone === 'string') clean[key].phone = val.phone.trim().slice(0, 30)
        if (typeof val.hours === 'string') clean[key].hours = val.hours.trim().slice(0, 100)
        if (typeof val.email === 'string') clean[key].email = val.email.trim().slice(0, 100)
        if (typeof val.price === 'string') clean[key].price = val.price.trim().slice(0, 50)
      }
    }
    await setSetting('city_service_phones', JSON.stringify(clean))
  }
  // Horaires d'ouverture de la mairie
  if (typeof b.mairieOpenDays === 'string') {
    await setSetting('city_mairie_open_days', b.mairieOpenDays.trim().slice(0, 30))
  }
  if (typeof b.mairieOpenHour === 'number') {
    await setSetting('city_mairie_open_hour', String(Math.max(0, Math.min(23, Math.floor(b.mairieOpenHour)))))
  }
  if (typeof b.mairieCloseHour === 'number') {
    await setSetting('city_mairie_close_hour', String(Math.max(0, Math.min(23, Math.floor(b.mairieCloseHour)))))
  }

  console.log('[city-qr-config] Configuration QR mise à jour par la mairie')
  return ok({ updated: true })
}
