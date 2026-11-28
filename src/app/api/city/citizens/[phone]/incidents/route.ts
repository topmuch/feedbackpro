// ============================================================
// /api/city/citizens/[phone]/incidents
// ------------------------------------------------------------
// Task 2-E · Feature #1 — "Mes signalements" (historique citoyen).
//
// Route PUBLIQUE (le citoyen n'a pas de session — il est identifié
// par son téléphone). Renvoie les incidents que ce téléphone a
// créés depuis les plaques QR, triés du plus récent au plus ancien.
//
// On normalise le téléphone passé en URL en deux variantes :
//   1. digits-only  (ex: "221771234567")
//   2. raw decoded  (ex: "+221771234567" ou "77 123 45 67")
// et on requête avec un OR pour matcher les deux formats — en effet
// l'incident a pu être créé avec un téléphone formaté différemment
// selon le moment (saisie libre vs. normalizePhone côté POST).
//
// Réponse : { ok: true, data: IncidentDto[] }
//   IncidentDto : { id, type, category, description, status,
//                   assignedTo, createdAt, resolvedAt, arrivedAt,
//                   plateLabel, plateDistrict, plateNumber,
//                   gpsLat, gpsLng }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Normalise un téléphone depuis l'URL en deux variantes pour le match :
 *   - decoded : décode %2B → +, supprime espaces/points/tirets
 *   - digits  : ne conserve QUE les chiffres (pour matcher "221771234567"
 *               quand le citoyen a saisi "+221 77 123 45 67")
 * Retourne null si le paramètre ne contient pas assez de chiffres.
 */
function normalizePhoneVariants(
  raw: string,
): { decoded: string; digits: string } | null {
  if (!raw) return null
  const decoded = decodeURIComponent(raw).replace(/[\s.-]/g, '')
  const digits = decoded.replace(/\D/g, '')
  if (digits.length < 8) return null
  return { decoded, digits }
}

// ---------------------------------------------------------------
// GET — historique des incidents d'un citoyen (par téléphone)
// ---------------------------------------------------------------
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ phone: string }> },
) {
  const { phone: phoneParam } = await params
  const variants = normalizePhoneVariants(phoneParam)
  if (!variants) {
    return fail('Téléphone invalide', 400)
  }

  // Construction du filtre OR : on veut matcher à la fois le format
  // "digits-only" et le format "raw decoded" car l'incident a pu être
  // créé depuis différents points d'entrée (POST /incidents qui passe
  // par normalizePhone côté API, POST /sos qui garde le raw, etc.).
  const phoneFilters: Array<{ citizenPhone: string }> = []
  // Évite les doublons si digits === decoded (cas où le raw ne contenait
  // déjà que des chiffres).
  const seen = new Set<string>()
  for (const v of [variants.digits, variants.decoded]) {
    if (v && !seen.has(v)) {
      seen.add(v)
      phoneFilters.push({ citizenPhone: v })
    }
  }

  const incidents = await db.cityIncident.findMany({
    where: {
      OR: phoneFilters,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      plate: {
        select: {
          id: true,
          plateNumber: true,
          label: true,
          district: true,
        },
      },
    },
  })

  const data = incidents.map((i) => ({
    id: i.id,
    type: i.type,
    category: i.category,
    description: i.description,
    status: i.status,
    assignedTo: i.assignedTo,
    createdAt: i.createdAt.toISOString(),
    arrivedAt: i.arrivedAt ? i.arrivedAt.toISOString() : null,
    resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
    plateLabel: i.plate?.label ?? null,
    plateDistrict: i.plate?.district ?? null,
    plateNumber: i.plate?.plateNumber ?? null,
    gpsLat: i.gpsLat,
    gpsLng: i.gpsLng,
  }))

  return ok({ incidents: data, count: data.length })
}
