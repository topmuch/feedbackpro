import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import crypto from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function ensureTable() {
  try { await db.cityAuthorization.count() } catch {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityAuthorization" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"permitNumber" TEXT NOT NULL UNIQUE,"type" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"eventDate" DATETIME NOT NULL,"endDate" DATETIME,"location" TEXT,"lat" REAL,"lng" REAL,"district" TEXT,"applicantName" TEXT NOT NULL,"applicantPhone" TEXT NOT NULL,"applicantEmail" TEXT,"status" TEXT NOT NULL DEFAULT 'pending',"reviewedBy" TEXT,"reviewedAt" DATETIME,"permitUrl" TEXT,"amount" INTEGER NOT NULL DEFAULT 0,"paidAt" DATETIME,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
  }
}

function generatePermitNumber(): string {
  const year = new Date().getFullYear()
  const random4 = crypto.randomBytes(2).toString('hex')
  return `AUT-${year}-${random4.toUpperCase()}`
}

// GET — public: liste des autorisations (pour suivi citoyen par téléphone)
export async function GET(req: NextRequest) {
  await ensureTable()
  try {
    const url = new URL(req.url)
    const phone = url.searchParams.get('phone')
    if (!phone) return fail('Phone requis', 400)

    const auths = await db.cityAuthorization.findMany({
      where: { applicantPhone: phone },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })
    return ok({ authorizations: auths })
  } catch (err) {
    console.error('[city-authorizations] GET error:', err)
    return ok({ authorizations: [] })
  }
}

// POST — public: citoyen demande une autorisation
export async function POST(req: NextRequest) {
  await ensureTable()
  const body = await req.json().catch(() => null)
  if (!body) return fail('Body JSON invalide', 400)

  const b = body as {
    type?: string
    title?: string
    description?: string
    eventDate?: string
    endDate?: string
    location?: string
    district?: string
    applicantName?: string
    applicantPhone?: string
    applicantEmail?: string
    plateId?: string
    qrToken?: string
  }

  if (!b.type || !b.title?.trim() || !b.eventDate || !b.applicantName?.trim() || !b.applicantPhone?.trim()) {
    return fail('Type, titre, date, nom et téléphone requis', 400)
  }

  const validTypes = ['ceremony', 'sportif', 'voie_publique', 'marche_temporaire']
  if (!validTypes.includes(b.type)) return fail('Type invalide', 400)

  // Montants selon le type (paiement à la mairie)
  const amounts: Record<string, number> = {
    ceremony: 5000,
    sportif: 10000,
    voie_publique: 15000,
    marche_temporaire: 20000,
  }

  try {
    let permitNumber = generatePermitNumber()
    // Vérifier unicité
    let existing = await db.cityAuthorization.findUnique({ where: { permitNumber } })
    while (existing) {
      permitNumber = generatePermitNumber()
      existing = await db.cityAuthorization.findUnique({ where: { permitNumber } })
    }

    const auth = await db.cityAuthorization.create({
      data: {
        permitNumber,
        type: b.type,
        title: b.title.trim().slice(0, 200),
        description: b.description?.trim().slice(0, 1000) || null,
        eventDate: new Date(b.eventDate),
        endDate: b.endDate ? new Date(b.endDate) : null,
        location: b.location?.trim().slice(0, 200) || null,
        district: b.district?.trim().slice(0, 60) || null,
        applicantName: b.applicantName.trim().slice(0, 80),
        applicantPhone: b.applicantPhone.trim().slice(0, 30),
        applicantEmail: b.applicantEmail?.trim().slice(0, 100) || null,
        amount: amounts[b.type] || 0,
        plateId: b.plateId || null,
        qrToken: b.qrToken || null,
      },
    })

    return ok({ authorization: auth }, 201)
  } catch (err) {
    console.error('[city-authorizations] POST error:', err)
    return fail('Erreur lors de la demande', 500)
  }
}
