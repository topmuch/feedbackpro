// ============================================================
// /api/hotel/staff-action
// ------------------------------------------------------------
// Hôtellerie Connectée — Actions du staff sur ses tâches
//   (PWA employés /hotel-staff).
//
// Endpoint dédié pour la PWA staff (authentification par staffId,
// PAS par cookie de session — les routes PATCH existantes sur
// /api/hotel/requests/[id] et /api/hotel/incidents/[id] sont
// réservées au dashboard hôtelier).
//
// POST  Body : { staffId, taskId, taskType, action }
//   - staffId   : id du HotelStaff (résolu depuis la session PWA).
//   - taskId    : id du HotelServiceRequest ou HotelIncident.
//   - taskType  : 'request' | 'incident'.
//   - action    : 'take'    → status='in_progress' + assignedTo=staff.name.
//                  'resolve' → status='resolved' + resolvedAt=now.
//
// Sécurité :
//   - Rate limit 20 actions / min / IP (usage normal ≤ 5 / min).
//   - Le staff doit être actif.
//   - La tâche doit appartenir au MÊME hôtel que le staff
//     (scoping hotelId — un employé ne peut pas toucher les
//     tâches d'un autre hôtel).
//   - 'take' : acceptée même si assignedTo est null (claim) ou
//     déjà = staff.name (idempotente). Refusée si assignedTo est
//     un AUTRE staff (déjà pris en charge par quelqu'un d'autre).
//   - 'resolve' : uniquement si assignedTo === staff.name (on ne
//     peut résoudre que SES tâches).
//
// Réponse : { ok: true, task: { id, type, status, assignedTo } }
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { limiteTaux } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_ACTIONS_PER_MIN = 20

export async function POST(req: NextRequest) {
  const bloque = limiteTaux(req, 'hotel-staff-action', {
    max: MAX_ACTIONS_PER_MIN,
    fenetreMs: 60_000,
  })
  if (bloque) return bloque

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail('Payload JSON invalide', 400)
  }

  const b = body as {
    staffId?: unknown
    taskId?: unknown
    taskType?: unknown
    action?: unknown
  }

  const staffId = typeof b.staffId === 'string' ? b.staffId.trim() : ''
  const taskId = typeof b.taskId === 'string' ? b.taskId.trim() : ''
  const taskType =
    typeof b.taskType === 'string' && ['request', 'incident'].includes(b.taskType)
      ? (b.taskType as 'request' | 'incident')
      : ''
  const action =
    typeof b.action === 'string' && ['take', 'resolve'].includes(b.action)
      ? (b.action as 'take' | 'resolve')
      : ''

  if (!staffId) return fail('staffId requis', 400)
  if (!taskId) return fail('taskId requis', 400)
  if (!taskType) return fail('taskType invalide (request | incident)', 400)
  if (!action) return fail('action invalide (take | resolve)', 400)

  // --- Résolution du staff ---
  const staff = await db.hotelStaff.findUnique({
    where: { id: staffId },
    select: { id: true, hotelId: true, name: true, active: true },
  })
  if (!staff) return fail('Employé introuvable', 404)
  if (!staff.active) return fail('Compte désactivé', 403)

  // --- Action TAKE : passer en in_progress + s'assigner ---
  if (action === 'take') {
    if (taskType === 'request') {
      const existing = await db.hotelServiceRequest.findFirst({
        where: { id: taskId, hotelId: staff.hotelId },
      })
      if (!existing) return fail('Demande introuvable', 404)
      // Déjà pris par un autre staff → refus
      if (existing.assignedTo && existing.assignedTo !== staff.name) {
        return fail(`Tâche déjà prise en charge par ${existing.assignedTo}`, 409)
      }
      // Pas prendre une résolue
      if (existing.status === 'resolved') {
        return fail('Cette demande est déjà résolue', 409)
      }
      const updated = await db.hotelServiceRequest.update({
        where: { id: taskId },
        data: {
          status: 'in_progress',
          assignedTo: staff.name,
          resolvedAt: null,
        },
      })
      return ok({
        task: {
          id: updated.id,
          type: 'request',
          status: updated.status,
          assignedTo: updated.assignedTo,
        },
      })
    }
    // taskType === 'incident'
    const existing = await db.hotelIncident.findFirst({
      where: { id: taskId, hotelId: staff.hotelId },
    })
    if (!existing) return fail('Incident introuvable', 404)
    if (existing.assignedTo && existing.assignedTo !== staff.name) {
      return fail(`Tâche déjà prise en charge par ${existing.assignedTo}`, 409)
    }
    if (existing.status === 'resolved') {
      return fail('Cet incident est déjà résolu', 409)
    }
    const updated = await db.hotelIncident.update({
      where: { id: taskId },
      data: {
        status: 'in_progress',
        assignedTo: staff.name,
        resolvedAt: null,
      },
    })
    return ok({
      task: {
        id: updated.id,
        type: 'incident',
        status: updated.status,
        assignedTo: updated.assignedTo,
      },
    })
  }

  // --- Action RESOLVE : marquer résolu (uniquement SES tâches) ---
  if (action === 'resolve') {
    if (taskType === 'request') {
      const existing = await db.hotelServiceRequest.findFirst({
        where: { id: taskId, hotelId: staff.hotelId },
      })
      if (!existing) return fail('Demande introuvable', 404)
      // On ne peut résoudre que SES tâches (déjà assignées à soi).
      if (existing.assignedTo && existing.assignedTo !== staff.name) {
        return fail('Vous ne pouvez résoudre que vos propres tâches', 403)
      }
      if (existing.status === 'resolved') {
        return fail('Cette demande est déjà résolue', 409)
      }
      const updated = await db.hotelServiceRequest.update({
        where: { id: taskId },
        data: {
          status: 'resolved',
          // Auto-assigner si la tâche était non assignée (cas rare où
          // un staff résout une tâche qu'il n'a pas explicitement prise).
          assignedTo: existing.assignedTo ?? staff.name,
          resolvedAt: new Date(),
        },
      })
      return ok({
        task: {
          id: updated.id,
          type: 'request',
          status: updated.status,
          assignedTo: updated.assignedTo,
        },
      })
    }
    // taskType === 'incident'
    const existing = await db.hotelIncident.findFirst({
      where: { id: taskId, hotelId: staff.hotelId },
    })
    if (!existing) return fail('Incident introuvable', 404)
    if (existing.assignedTo && existing.assignedTo !== staff.name) {
      return fail('Vous ne pouvez résoudre que vos propres tâches', 403)
    }
    if (existing.status === 'resolved') {
      return fail('Cet incident est déjà résolu', 409)
    }
    const updated = await db.hotelIncident.update({
      where: { id: taskId },
      data: {
        status: 'resolved',
        assignedTo: existing.assignedTo ?? staff.name,
        resolvedAt: new Date(),
      },
    })
    return ok({
      task: {
        id: updated.id,
        type: 'incident',
        status: updated.status,
        assignedTo: updated.assignedTo,
      },
    })
  }

  // Normalement inaccessible (action déjà validé plus haut).
  return fail('Action non gérée', 400)
}
