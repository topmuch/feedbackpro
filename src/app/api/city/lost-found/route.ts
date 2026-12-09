import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureTable() {
  try { await db.cityLostFound.count() } catch {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityLostFound" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"type" TEXT NOT NULL,"itemCategory" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"district" TEXT,"lat" REAL,"lng" REAL,"depositLocation" TEXT,"depositType" TEXT NOT NULL DEFAULT 'commerce',"contactPhone" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'active',"matchedWith" TEXT,"expiresAt" DATETIME,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
  }
}

// GET — public: liste objets perdus/trouvés
export async function GET(req: NextRequest) {
  await ensureTable()
  try {
    const url = new URL(req.url)
    const district = url.searchParams.get('district')
    const type = url.searchParams.get('type') // lost | found
    const category = url.searchParams.get('category')

    const where: Record<string, unknown> = { status: 'active' }
    if (district) where.district = { contains: district }
    if (type) where.type = type
    if (category) where.itemCategory = category

    const items = await db.cityLostFound.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    return ok({ items, count: items.length })
  } catch (err) {
    console.error('[city-lost-found] GET error:', err)
    return ok({ items: [], count: 0 })
  }
}

// POST — public: citoyen déclare un objet perdu/trouvé
export async function POST(req: NextRequest) {
  await ensureTable()
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    type?: string
    itemCategory?: string
    title?: string
    description?: string
    district?: string
    depositLocation?: string
    depositType?: string
    contactPhone?: string
    plateId?: string
    qrToken?: string
  }

  if (!b.type || !b.itemCategory || !b.title?.trim() || !b.contactPhone?.trim()) {
    return fail('Type, catégorie, titre et téléphone requis', 400)
  }

  if (!['lost', 'found'].includes(b.type)) return fail('Type invalide (lost/found)', 400)
  if (!['identite', 'telephone', 'cles', 'portefeuille', 'autre'].includes(b.itemCategory)) return fail('Catégorie invalide', 400)

  try {
    const item = await db.cityLostFound.create({
      data: {
        type: b.type,
        itemCategory: b.itemCategory,
        title: b.title.trim().slice(0, 200),
        description: b.description?.trim().slice(0, 500) || null,
        district: b.district?.trim().slice(0, 60) || null,
        depositLocation: b.depositLocation?.trim().slice(0, 200) || null,
        depositType: b.depositType === 'mairie' ? 'mairie' : 'commerce',
        contactPhone: b.contactPhone.trim().slice(0, 30),
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 jours
      },
    })
    return ok({ item }, 201)
  } catch (err) {
    console.error('[city-lost-found] POST error:', err)
    return fail('Erreur lors de la déclaration', 500)
  }
}
