// ============================================================
// /api/city/sla
// ------------------------------------------------------------
// Ville Connectée — Indicateurs SLA (Service Level Agreement)
// Calculés sur les CityIncident des 30 derniers jours pour la
// mairie connectée.
//
// SLA de référence :
//   - Urgences (type='emergency')   → résolution < 2h
//   - Signalements (type='report')  → résolution < 48h
//
// GET → requireCityMairie : renvoie
//   {
//     overall:    { total, resolved, avgResolutionMin, breachCount },
//     byService:  { [assignedTo]: { count, avgResolutionMin, p90ResolutionMin,
//                                    breaches2h, breaches48h } },
//     byCategory: { [category]:  { ...mêmes métriques } },
//     byStaff:    [ { staffName, count, avgResolutionMin, p90ResolutionMin,
//                     breaches2h, breaches48h } ] top 10 par count
//   }
//
// Resolution time = (resolvedAt - createdAt) en minutes quand les
// deux dates sont présentes (et resolvedAt >= createdAt).
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok } from '@/lib/session'
import { requireCityMairie, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

const EMERGENCY_SLA_MIN = 120 // 2h
const REPORT_SLA_MIN = 60 * 48 // 48h

type IncidentRow = {
  id: string
  type: string
  category: string | null
  assignedTo: string | null
  staffName: string | null
  status: string
  createdAt: Date
  resolvedAt: Date | null
}

type Bucket = {
  count: number
  resolvedDurations: number[] // minutes (resolvedAt - createdAt) si résolu
  breaches2h: number
  breaches48h: number
}

function emptyBucket(): Bucket {
  return { count: 0, resolvedDurations: [], breaches2h: 0, breaches48h: 0 }
}

/** p90 d'un tableau de durées (minutes) — interpolation simple. */
function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 1) return sorted[0]
  const idx = (p / 100) * (sorted.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  const frac = idx - lo
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * frac)
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length)
}

/** Compte un incident dans un bucket (count + SLA breach + durée résolution). */
function tally(inc: IncidentRow, bucket: Bucket) {
  bucket.count++
  if (inc.resolvedAt && inc.resolvedAt >= inc.createdAt) {
    const minutes = Math.round(
      (inc.resolvedAt.getTime() - inc.createdAt.getTime()) / 60000,
    )
    if (minutes >= 0) {
      bucket.resolvedDurations.push(minutes)
      // Breaches : urgences > 2h, signalements > 48h.
      if (inc.type === 'emergency' && minutes > EMERGENCY_SLA_MIN) {
        bucket.breaches2h++
      }
      if (inc.type === 'report' && minutes > REPORT_SLA_MIN) {
        bucket.breaches48h++
      }
    }
  }
}

function summarize(bucket: Bucket) {
  return {
    count: bucket.count,
    avgResolutionMin: avg(bucket.resolvedDurations),
    p90ResolutionMin: percentile(bucket.resolvedDurations, 90),
    breaches2h: bucket.breaches2h,
    breaches48h: bucket.breaches48h,
  }
}

// ---------------------------------------------------------------
// GET — calcul SLA sur 30 jours
// ---------------------------------------------------------------
export async function GET(req: NextRequest) {
  const ctx = await requireCityMairie(req)
  if (!ctx) return unauthorized()

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const incidents = await db.cityIncident.findMany({
    where: {
      mairieId: ctx.mairieId,
      createdAt: { gte: since },
    },
    select: {
      id: true,
      type: true,
      category: true,
      assignedTo: true,
      staffName: true,
      status: true,
      createdAt: true,
      resolvedAt: true,
    },
  })

  // --- Overall ---
  const overall = emptyBucket()
  for (const inc of incidents) {
    tally(inc, overall)
  }

  // --- byService (Police, Senelec, ONAS, Mairie, + null/autre) ---
  const byServiceMap = new Map<string, Bucket>()
  for (const inc of incidents) {
    const key = inc.assignedTo ?? 'Non assigné'
    let b = byServiceMap.get(key)
    if (!b) {
      b = emptyBucket()
      byServiceMap.set(key, b)
    }
    tally(inc, b)
  }

  // --- byCategory ---
  const byCategoryMap = new Map<string, Bucket>()
  for (const inc of incidents) {
    const key = inc.category ?? 'Autre'
    let b = byCategoryMap.get(key)
    if (!b) {
      b = emptyBucket()
      byCategoryMap.set(key, b)
    }
    tally(inc, b)
  }

  // --- byStaff (top 10 par count) ---
  const byStaffMap = new Map<string, Bucket>()
  for (const inc of incidents) {
    const key = inc.staffName ?? '—'
    let b = byStaffMap.get(key)
    if (!b) {
      b = emptyBucket()
      byStaffMap.set(key, b)
    }
    tally(inc, b)
  }
  const byStaff = Array.from(byStaffMap.entries())
    .map(([staffName, bucket]) => ({
      staffName,
      ...summarize(bucket),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  // Ordre canonique pour byService : Police, Senelec, ONAS, Mairie puis le reste
  const SERVICE_ORDER = ['Police', 'Senelec', 'ONAS', 'Mairie']
  const serviceKeys = Array.from(byServiceMap.keys())
  const orderedServices = [
    ...SERVICE_ORDER.filter((k) => serviceKeys.includes(k)),
    ...serviceKeys.filter((k) => !SERVICE_ORDER.includes(k)),
  ]

  return ok({
    overall: {
      total: overall.count,
      resolved: overall.resolvedDurations.length,
      avgResolutionMin: avg(overall.resolvedDurations),
      breachCount: overall.breaches2h + overall.breaches48h,
      breaches2h: overall.breaches2h,
      breaches48h: overall.breaches48h,
    },
    byService: orderedServices.map((k) => ({
      service: k,
      ...summarize(byServiceMap.get(k)!),
    })),
    byCategory: Array.from(byCategoryMap.entries()).map(([category, bucket]) => ({
      category,
      ...summarize(bucket),
    })),
    byStaff,
    meta: {
      windowDays: 30,
      since: since.toISOString(),
      emergencySlaMin: EMERGENCY_SLA_MIN,
      reportSlaMin: REPORT_SLA_MIN,
    },
  })
}
