// ============================================================
// /api/city/incidents/batch
// ------------------------------------------------------------
// Récupère plusieurs incidents par leurs IDs (suivi par appareil).
// Permet au citoyen de suivre "Mes signalements" SANS identification
// (pas de téléphone / OTP) : les IDs des signalements créés sur cet
// appareil sont stockés en localStorage, puis cette route les
// renvoie avec leur statut actuel pour alimenter le badge visuel
// et la voix d'Aminata.
//
// POST — public : body { ids: string[] } → { incidents: [...] }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const ids = (body as { ids?: unknown }).ids
  if (!Array.isArray(ids) || ids.length === 0) {
    return ok({ incidents: [], count: 0 })
  }

  // Limite à 50 IDs pour éviter tout abus
  const safeIds = ids
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .slice(0, 50)

  if (safeIds.length === 0) {
    return ok({ incidents: [], count: 0 })
  }

  try {
    const incidents = await db.cityIncident.findMany({
      where: { id: { in: safeIds } },
      include: {
        // Jointure sur la plaque pour récupérer le label/district/numéro
        // (affiché dans "Mes signalements" sans identification citoyen).
        plate: { select: { label: true, district: true, plateNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Sérialise les dates en ISO pour le client
    const serialized = incidents.map((i) => ({
      id: i.id,
      type: i.type,
      category: i.category,
      description: i.description,
      status: i.status,
      assignedTo: i.assignedTo,
      createdAt: i.createdAt.toISOString(),
      arrivedAt: i.arrivedAt?.toISOString() ?? null,
      resolvedAt: i.resolvedAt?.toISOString() ?? null,
      updatedAt: i.updatedAt.toISOString(),
      gpsLat: i.gpsLat,
      gpsLng: i.gpsLng,
      plateLabel: i.plate?.label ?? null,
      plateDistrict: i.plate?.district ?? null,
      plateNumber: i.plate?.plateNumber ?? null,
    }))

    return ok({ incidents: serialized, count: serialized.length })
  } catch (err) {
    console.error('[city-incidents-batch] POST error:', err)
    return ok({ incidents: [], count: 0 })
  }
}
