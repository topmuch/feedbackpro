// ============================================================
// /api/hotel/alerts/[id]
// ------------------------------------------------------------
// Hôtellerie Connectée — Mise à jour / suppression d'alertes
//
// PATCH (guarded requireHotelStaff)
//   ?kind=flash  → HotelFlashAlert (toggle isActive, edit fields)
//      Body : { isActive?, title?, message?, emoji?, targetLoc?, endAt? }
//   default      → HotelAlert (status : new → acknowledged → done)
//      Body : { status }
//
// DELETE (guarded requireHotelStaff)
//   ?kind=flash  → supprime une HotelFlashAlert
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_STATUSES = new Set(['new', 'acknowledged', 'done'])

const VALID_FLASH_TYPES = new Set(['event', 'maintenance', 'offer'])
const VALID_FLASH_TARGETS = new Set(['all', 'room', 'restaurant', 'pool', 'bar', 'spa'])

function serializeFlashAlert(a: {
  id: string
  hotelId: string
  type: string
  title: string
  message: string | null
  emoji: string | null
  targetLoc: string
  startAt: Date
  endAt: Date | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: a.id,
    hotelId: a.hotelId,
    type: a.type,
    title: a.title,
    message: a.message,
    emoji: a.emoji,
    targetLoc: a.targetLoc,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt ? a.endAt.toISOString() : null,
    isActive: a.isActive,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  if (!id) return fail('ID manquant', 400)

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload invalide', 400) }
  if (!body || typeof body !== 'object') return fail('Body JSON invalide', 400)

  const url = new URL(req.url)
  const kind = url.searchParams.get('kind')

  // --- Flash Alert (HotelFlashAlert) ---
  if (kind === 'flash') {
    const existing = await db.hotelFlashAlert.findFirst({ where: { id, hotelId } })
    if (!existing) return fail('Alerte flash introuvable', 404)

    const b = body as Record<string, unknown>
    const data: Record<string, unknown> = {}

    if (typeof b.isActive === 'boolean') data.isActive = b.isActive
    if (typeof b.title === 'string' && b.title.trim().length > 0) {
      data.title = b.title.trim().slice(0, 200)
    }
    if (typeof b.message === 'string') {
      data.message = b.message.trim().slice(0, 1000) || null
    }
    if (typeof b.emoji === 'string') {
      data.emoji = b.emoji.trim().slice(0, 16) || null
    }
    if (typeof b.type === 'string' && VALID_FLASH_TYPES.has(b.type)) {
      data.type = b.type
    }
    if (typeof b.targetLoc === 'string' && VALID_FLASH_TARGETS.has(b.targetLoc)) {
      data.targetLoc = b.targetLoc
    }
    if (typeof b.endAt === 'string' && b.endAt.trim().length > 0) {
      const d = new Date(b.endAt)
      if (!Number.isNaN(d.getTime())) data.endAt = d
    } else if (b.endAt === null) {
      data.endAt = null
    }

    if (Object.keys(data).length === 0) {
      return fail('Aucun champ à mettre à jour', 400)
    }

    const updated = await db.hotelFlashAlert.update({ where: { id }, data })
    return ok({ alert: serializeFlashAlert(updated) })
  }

  // --- Client alert (HotelAlert) — existing behavior ---
  const b = body as { status?: unknown }

  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail('Statut invalide (new | acknowledged | done)', 400)
  }

  const existing = await db.hotelAlert.findFirst({ where: { id, hotelId } })
  if (!existing) return fail('Alerte introuvable', 404)

  const updated = await db.hotelAlert.update({
    where: { id },
    data: {
      status: b.status,
      doneAt: b.status === 'done' ? new Date() : null,
    },
  })

  return ok({ alert: { id: updated.id, status: updated.status, alertRef: updated.alertRef } })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx
  const { id } = await params

  if (!id) return fail('ID manquant', 400)

  const url = new URL(req.url)
  const kind = url.searchParams.get('kind')

  if (kind === 'flash') {
    const existing = await db.hotelFlashAlert.findFirst({ where: { id, hotelId } })
    if (!existing) return fail('Alerte flash introuvable', 404)

    await db.hotelFlashAlert.delete({ where: { id } })
    return ok({ deleted: true, id })
  }

  // For client alerts (HotelAlert), DELETE is not exposed by default —
  // they follow the new → acknowledged → done lifecycle.
  return fail('Suppression non supportée pour ce type d\'alerte', 400)
}
