// ============================================================
// GET /api/cron/city-escalation
// ------------------------------------------------------------
// Ville Connectée — Escalade 24h.
//
// Planifié chaque heure par Vercel Cron (ou appelé manuellement) :
//   curl -H "Authorization: Bearer $CRON_SECRET" \
//     https://feedvoice.fr/api/cron/city-escalation
//
// Query les CityIncident non résolus créés il y a plus de 24h,
// les groupe par quartier (plate.district), et pour chaque groupe
// déclenche dispatchNotification('city_escalation_24h', { count,
// zones, recipientEmail=city_director_email }).
//
// Réponse : { ok: true, data: { groups: [{ district, count, notified }] } }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { dispatchNotification } from '@/lib/notification-engine'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Seuil d'escalade : 24h sans résolution. */
const ESCALATION_MS = 24 * 60 * 60 * 1000

export async function GET(req: NextRequest) {
  // ---------- Sécurité : CRON_SECRET obligatoire ----------
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return fail('Cron non configuré (CRON_SECRET absent)', 501)
  }
  const auth = req.headers.get('authorization') ?? ''
  if (auth !== `Bearer ${secret}`) {
    return fail('Non autorisé', 401)
  }

  // ---------- Requête : incidents non résolus > 24h ----------
  const cutoff = new Date(Date.now() - ESCALATION_MS)
  const stuck = await db.cityIncident.findMany({
    where: {
      status: { not: 'resolved' },
      createdAt: { lt: cutoff },
    },
    include: {
      plate: {
        select: { id: true, plateNumber: true, label: true, district: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  })

  if (stuck.length === 0) {
    return ok({ groups: [], notified: 0 })
  }

  // ---------- Groupage par MAIRIE puis par quartier (multi-tenant) ----------
  // Chaque mairie est notifiée séparément — le moteur résout son directorEmail
  // depuis CityMairie via ctx.mairieId (plus de variable d'env globale).
  // Clé : `${mairieId}|${district}` pour séparer les mairies.
  const groups = new Map<
    string,
    {
      mairieId: string
      district: string
      incidents: typeof stuck
    }
  >()

  for (const inc of stuck) {
    const mairieId = inc.mairieId ?? 'sans-mairie'
    const district = inc.plate?.district ?? 'inconnu'
    const key = `${mairieId}|${district}`
    const g = groups.get(key)
    if (g) {
      g.incidents.push(inc)
    } else {
      groups.set(key, { mairieId, district, incidents: [inc] })
    }
  }

  // ---------- Dispatch par groupe — fire-and-forget ----------
  // mairieId passé au contexte → le moteur résout directorEmail depuis CityMairie.
  const groupSummary: Array<{ mairieId: string; district: string; count: number; notified: boolean }> = []
  for (const [, g] of groups) {
    const count = g.incidents.length
    dispatchNotification('city_escalation_24h', {
      tenant: 'city',
      mairieId: g.mairieId !== 'sans-mairie' ? g.mairieId : undefined,
      count: String(count),
      zones: g.district,
    }).catch(() => {})
    groupSummary.push({ mairieId: g.mairieId, district: g.district, count, notified: true })
  }

  console.log(
    `[cron-ville-escalation] ${stuck.length} incidents bloqués > 24h — ` +
      `${groups.size} groupe(s) notifié(s) (un par mairie+quartier)`,
  )

  return ok({
    groups: groupSummary,
    notified: groups.size,
    totalStuck: stuck.length,
  })
}
