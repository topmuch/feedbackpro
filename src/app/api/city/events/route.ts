import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET — public: liste événements actifs à venir, filtrés par district
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const district = url.searchParams.get('district')
    const type = url.searchParams.get('type')
    const now = new Date()

    const where: Record<string, unknown> = {
      status: 'active',
      eventDate: { gte: now },
    }
    if (district) where.district = { contains: district }
    if (type) where.type = type

    await db.$executeRawUnsafe(`SELECT COUNT(*) FROM "CityEvent" LIMIT 1`).catch(async () => {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityEvent" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"title" TEXT NOT NULL,"type" TEXT NOT NULL,"description" TEXT,"eventDate" DATETIME NOT NULL,"endDate" DATETIME,"location" TEXT,"lat" REAL,"lng" REAL,"district" TEXT,"organizerName" TEXT NOT NULL,"organizerPhone" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'active',"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
    })

    const events = await db.cityEvent.findMany({
      where,
      orderBy: { eventDate: 'asc' },
      take: 50,
    })

    return ok({ events, count: events.length })
  } catch (err) {
    console.error('[city-events] GET error:', err)
    return ok({ events: [], count: 0 })
  }
}

// POST — public: citoyen/association crée un événement
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    title?: string
    type?: string
    description?: string
    eventDate?: string
    endDate?: string
    location?: string
    district?: string
    organizerName?: string
    organizerPhone?: string
    plateId?: string
    qrToken?: string
  }

  if (!b.title?.trim() || !b.type?.trim() || !b.eventDate || !b.organizerName?.trim() || !b.organizerPhone?.trim()) {
    return fail('Titre, type, date, organisateur et téléphone requis', 400)
  }

  const validTypes = ['culturel', 'sportif', 'associatif', 'marche', 'festival']
  if (!validTypes.includes(b.type)) {
    return fail('Type invalide', 400)
  }

  try {
    await db.$executeRawUnsafe(`SELECT COUNT(*) FROM "CityEvent" LIMIT 1`).catch(async () => {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityEvent" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"title" TEXT NOT NULL,"type" TEXT NOT NULL,"description" TEXT,"eventDate" DATETIME NOT NULL,"endDate" DATETIME,"location" TEXT,"lat" REAL,"lng" REAL,"district" TEXT,"organizerName" TEXT NOT NULL,"organizerPhone" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'active',"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
    })

    const event = await db.cityEvent.create({
      data: {
        title: b.title.trim().slice(0, 200),
        type: b.type,
        description: b.description?.trim().slice(0, 1000) || null,
        eventDate: new Date(b.eventDate),
        endDate: b.endDate ? new Date(b.endDate) : null,
        location: b.location?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        organizerName: b.organizerName.trim().slice(0, 80),
        organizerPhone: b.organizerPhone.trim().slice(0, 30),
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
      },
    })

    return ok({ event }, 201)
  } catch (err) {
    console.error('[city-events] POST error:', err)
    return fail('Erreur lors de la création', 500)
  }
}
