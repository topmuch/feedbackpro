// ============================================================
// /api/hotel/lostfound
// ------------------------------------------------------------
// Hôtellerie Connectée — Registre « Objets perdus ou trouvés »
//
// GET     (guarded requireHotelStaff)
//   → { items: HotelLostItem[] } triés createdAt desc
//
// GET     (PUBLIC — PWA client)
//   ?qrToken=<token>
//   → { items: HotelLostItem[] } — déclarations faites depuis ce QR
//
// POST    (guarded requireHotelStaff)
//   Body : { kind, itemName, description?, location?, guestName?,
//            contact?, handledBy? }
//   → crée un enregistrement (status open)
//
// POST    (PUBLIC — PWA client « Objets perdus »)
//   Body : { qrToken, kind:'lost', itemName, description?, location?,
//            guestName?, contact? }
//   → résout HotelLocation par qrToken → crée kind='lost' lié au QR
//     (la réception reçoit la déclaration dans son registre)
//
// PATCH   (guarded requireHotelStaff)
//   Body : { itemId, status: 'open' | 'returned' | 'discarded' }
//   → met à jour le statut (returned → returnedAt = now)
//
// DELETE  (guarded requireHotelStaff)
//   ?itemId=<id> → supprime l'enregistrement
// ============================================================

import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff, unauthorized } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_KINDS = new Set(['lost', 'found'])
const VALID_STATUSES = new Set(['open', 'returned', 'discarded'])

function serializeItem(i: {
  id: string
  hotelId: string
  kind: string
  itemName: string
  description: string | null
  location: string | null
  guestName: string | null
  contact: string | null
  status: string
  handledBy: string | null
  photoUrl: string | null
  qrToken: string | null
  createdAt: Date
  updatedAt: Date
  returnedAt: Date | null
}) {
  return {
    id: i.id,
    hotelId: i.hotelId,
    kind: i.kind,
    itemName: i.itemName,
    description: i.description,
    location: i.location,
    guestName: i.guestName,
    contact: i.contact,
    status: i.status,
    handledBy: i.handledBy,
    photoUrl: i.photoUrl,
    qrToken: i.qrToken,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
    returnedAt: i.returnedAt ? i.returnedAt.toISOString() : null,
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrToken = url.searchParams.get('qrToken')

  // ---- Branche PWA (public) : déclarations faites depuis ce QR ----
  if (qrToken && qrToken.trim().length > 0) {
    const location = await db.hotelLocation.findUnique({
      where: { qrToken: qrToken.trim() },
    })
    if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

    const items = await db.hotelLostItem.findMany({
      where: { hotelId: location.hotelId, qrToken: location.qrToken },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    return ok({ items: items.map(serializeItem), count: items.length })
  }

  // ---- Branche dashboard (guarded) : registre complet ----
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const items = await db.hotelLostItem.findMany({
    where: { hotelId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return ok({ items: items.map(serializeItem), count: items.length })
}

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as {
    qrToken?: unknown
    kind?: unknown
    itemName?: unknown
    description?: unknown
    location?: unknown
    guestName?: unknown
    contact?: unknown
    handledBy?: unknown
    photoUrl?: unknown
  }

  const str = (v: unknown, max = 500) =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null

  // ---- Branche PWA (public) : déclaration d'objet perdu par le client ----
  if (typeof b.qrToken === 'string' && b.qrToken.trim().length > 0) {
    if (typeof b.itemName !== 'string' || b.itemName.trim().length === 0) {
      return fail('itemName requis', 400)
    }

    const location = await db.hotelLocation.findUnique({
      where: { qrToken: b.qrToken.trim() },
    })
    if (!location) return fail('Emplacement introuvable pour ce qrToken', 404)

    const item = await db.hotelLostItem.create({
      data: {
        hotelId: location.hotelId,
        kind: 'lost', // une déclaration client est toujours un objet perdu
        itemName: b.itemName.trim().slice(0, 200),
        description: str(b.description),
        location: str(b.location, 200),
        guestName: str(b.guestName, 200),
        contact: str(b.contact, 200),
        photoUrl: str(b.photoUrl, 2000),
        qrToken: location.qrToken,
      },
    })

    return ok({ item: serializeItem(item) }, 201)
  }

  // ---- Branche dashboard (guarded) ----
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const kind = typeof b.kind === 'string' && VALID_KINDS.has(b.kind) ? b.kind : 'found'
  if (typeof b.itemName !== 'string' || b.itemName.trim().length === 0) {
    return fail('itemName requis', 400)
  }

  const item = await db.hotelLostItem.create({
    data: {
      hotelId,
      kind,
      itemName: b.itemName.trim().slice(0, 200),
      description: str(b.description),
      location: str(b.location, 200),
      guestName: str(b.guestName, 200),
      contact: str(b.contact, 200),
      handledBy: str(b.handledBy, 200),
    },
  })

  return ok({ item: serializeItem(item) })
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  let body: unknown
  try { body = await req.json() } catch { return fail('Payload JSON invalide', 400) }
  const b = body as { itemId?: unknown; status?: unknown }

  if (typeof b.itemId !== 'string' || b.itemId.trim().length === 0) {
    return fail('itemId requis', 400)
  }
  if (typeof b.status !== 'string' || !VALID_STATUSES.has(b.status)) {
    return fail("status invalide (open | returned | discarded)", 400)
  }

  const existing = await db.hotelLostItem.findFirst({
    where: { id: b.itemId.trim(), hotelId },
  })
  if (!existing) return fail('Objet introuvable', 404)

  const updated = await db.hotelLostItem.update({
    where: { id: existing.id },
    data: {
      status: b.status,
      returnedAt: b.status === 'returned' ? new Date() : null,
    },
  })

  return ok({ item: serializeItem(updated) })
}

export async function DELETE(req: NextRequest) {
  const ctx = await requireHotelStaff(req)
  if (!ctx) return unauthorized()
  const { hotelId } = ctx

  const itemId = new URL(req.url).searchParams.get('itemId')
  if (!itemId) return fail('itemId requis', 400)

  const existing = await db.hotelLostItem.findFirst({
    where: { id: itemId, hotelId },
  })
  if (!existing) return fail('Objet introuvable', 404)

  await db.hotelLostItem.delete({ where: { id: existing.id } })

  return ok({ deleted: itemId })
}
