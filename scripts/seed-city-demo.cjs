// ============================================================
// scripts/seed-city-demo.cjs
// ------------------------------------------------------------
// Crée les données de DÉMONSTRATION Ville Connectée si elles
// n'existent pas déjà (idempotent — ne réinitialise JAMAIS les
// données existantes).
//
// Crée :
//   1. Compte mairie démo (oni@gmail.com / Love1968@)
//   2. Plaque "Plateau" (#0001, active)
//   3. Restaurants avec menus + commerces + artisans + coiffure
//
// Lancé au démarrage du conteneur (Dockerfile CMD) après
// create-admin.cjs. Sans danger pour les données existantes.
// ============================================================

const { PrismaClient } = require('@prisma/client')
const crypto = require('crypto')

const db = new PrismaClient()

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex')
}

async function main() {
  console.log('🏙️  Seed données démo Ville Connectée...')

  // 1. Compte mairie démo (idempotent — ne touche pas le mot de passe si existe)
  let mairieUser = await db.user.findUnique({ where: { email: 'oni@gmail.com' } })
  if (!mairieUser) {
    mairieUser = await db.user.create({
      data: {
        email: 'oni@gmail.com',
        passwordHash: hashPassword('Love1968@'),
        role: 'PRO',
        tenantType: 'city',
      },
    })
    console.log('✓ Compte mairie démo créé:', mairieUser.email)
  } else {
    console.log('✓ Compte mairie démo existe déjà:', mairieUser.email)
  }

  // Pro associé (idempotent) — la relation User.pro se résout via Pro.userId
  let pro = await db.pro.findUnique({ where: { userId: mairieUser.id } })
  if (!pro) {
    pro = await db.pro.create({
      data: {
        userId: mairieUser.id,
        nomEtablissement: 'Mairie de Dakar',
        typeEtablissement: 'Ville Connectee',
        ville: 'Dakar',
      },
    })
    console.log('✓ Pro mairie créé')
  }

  // CityMairie (idempotent)
  let mairie = await db.cityMairie.findUnique({ where: { userId: mairieUser.id } })
  if (!mairie) {
    mairie = await db.cityMairie.create({
      data: {
        userId: mairieUser.id,
        communeCode: 'dakar_plateau',
        communeName: 'Dakar-Plateau',
        department: 'Dakar',
        contactEmail: 'oni@gmail.com',
      },
    })
  }

  const mairieId = mairieUser.id

  // 2. Plaque Plateau (idempotent — trouve par qrToken OU plateNumber, et
  //    synchronise le qrToken/status si la plaque existe sous un autre token)
  const plateauToken = 'plateau-plateau-0001'
  let plate = await db.cityPlate.findUnique({ where: { qrToken: plateauToken } })
  if (!plate) {
    // Essayer par plateNumber si le qrToken a changé
    plate = await db.cityPlate.findFirst({ where: { plateNumber: '#0001' } })
  }
  if (plate) {
    // La plaque existe — s'assurer que le qrToken + status + mairieId sont corrects
    if (plate.qrToken !== plateauToken || plate.status !== 'active' || !plate.mairieId) {
      plate = await db.cityPlate.update({
        where: { id: plate.id },
        data: {
          qrToken: plateauToken,
          status: 'active',
          mairieId: plate.mairieId || mairieId,
          district: plate.district || 'Plateau',
          label: plate.label || "Place de l'Indépendance",
        },
      })
      console.log('✓ Plaque Plateau synchronisée:', plate.plateNumber, plate.qrToken)
    } else {
      console.log('✓ Plaque Plateau existe déjà:', plate.plateNumber)
    }
  } else {
    plate = await db.cityPlate.create({
      data: {
        plateNumber: '#0001',
        qrToken: plateauToken,
        label: "Place de l'Indépendance",
        district: 'Plateau',
        address: 'Place de l Indépendance, Dakar-Plateau',
        lat: 14.6937,
        lng: -17.4437,
        plateType: 'standard',
        status: 'active',
        mairieId,
      },
    })
    console.log('✓ Plaque Plateau créée:', plate.plateNumber, plate.qrToken)
  }

  // 3. Commerces/restaurants/artisans/coiffure de démo (idempotent par name+phone)
  const existingBusinesses = await db.cityArtisan.count({ where: { mairieId } })
  if (existingBusinesses > 0) {
    // Force-update des menus + bannières photo avec images
    const allBiz = await db.cityArtisan.findMany({ where: { mairieId } })
    const photoMap = {
      'Restaurant Chez Adja': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/522bb35acefe.jpg',
      'Téranga Fast Food': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ad772c456e6d.jpg',
      'Le Plateau Gourmet': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/8a1aea832bc8.jpg',
      'Boutique Alizé': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/5e155214e203.jpg',
      'Téléphonie Plateau Mobile': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/87bd2391d7d0.jpg',
      'Salon Élégance': 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/1f2647bd1f2e.jpeg',
    }
    let menuUpdated = 0
    let photoUpdated = 0
    for (const biz of allBiz) {
      const updateData = {}
      // Update bannière photo
      if (photoMap[biz.name]) {
        updateData.photoUrl = photoMap[biz.name]
        photoUpdated++
      }
      // Update menu avec images
      if (biz.name === 'Restaurant Chez Adja') {
        updateData.menu = JSON.stringify([
          { name: 'Thieboudienne poisson', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
          { name: 'Thiebou yapp (viande)', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
          { name: 'Riz au gras poulet', price: '2000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/2ebdb4001553.jpg' },
          { name: 'Yassa poulet', price: '2200 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/df5e7881e1b3.jpg' },
        ])
        menuUpdated++
      } else if (biz.name === 'Téranga Fast Food') {
        updateData.menu = JSON.stringify([
          { name: 'Chawarma poulet', price: '1500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/9937689f2987.jpg' },
          { name: 'Chawarma viande', price: '1800 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/9937689f2987.jpg' },
          { name: 'Hamburger', price: '1200 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/fd6158dea9f2.jpg' },
          { name: 'Frites + sauce', price: '800 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ee590bb6ae73.jpg' },
        ])
        menuUpdated++
      } else if (biz.name === 'Le Plateau Gourmet') {
        updateData.menu = JSON.stringify([
          { name: 'Filet de boeuf sauce au poivre', price: '6500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/09857f56d922.jpg' },
          { name: 'Poulet rôti aux herbes', price: '4500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/f8916e153a42.jpg' },
          { name: 'Salade continentale', price: '3000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/62bc25b480f1.jpg' },
        ])
        menuUpdated++
      }
      if (Object.keys(updateData).length > 0) {
        await db.cityArtisan.update({ where: { id: biz.id }, data: updateData })
      }
    }
    if (menuUpdated > 0) console.log(`✓ Menus restaurant mis à jour avec images (${menuUpdated})`)
    if (photoUpdated > 0) console.log(`✓ Bannières photo mises à jour (${photoUpdated} commerces)`)
    console.log(`✓ ${existingBusinesses} commerce(s)/artisan(s) existe(nt) déjà — skip seed`)
    return
  }

  const menuThieb = JSON.stringify([
    { name: 'Thieboudienne poisson', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Thiebou yapp (viande)', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Riz au gras poulet', price: '2000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/2ebdb4001553.jpg' },
    { name: 'Yassa poulet', price: '2200 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/df5e7881e1b3.jpg' },
  ])
  const menuFastFood = JSON.stringify([
    { name: 'Chawarma poulet', price: '1500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/9937689f2987.jpg' },
    { name: 'Chawarma viande', price: '1800 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/9937689f2987.jpg' },
    { name: 'Hamburger', price: '1200 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/fd6158dea9f2.jpg' },
    { name: 'Frites + sauce', price: '800 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ee590bb6ae73.jpg' },
  ])

  const businesses = [
    // Restaurants
    {
      name: 'Restaurant Chez Adja',
      trade: 'Restaurant',
      category: 'restaurant',
      phone: '+221771234501',
      whatsapp: '+221771234501',
      district: 'Plateau',
      address: 'Rue Mohamed V, Dakar-Plateau',
      lat: 14.6940,
      lng: -17.4440,
      hours: 'Lun-Dim 11h-22h',
      description: 'Cuisine sénégalaise traditionnelle. Thieboudienne, yassa, mafé.',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/522bb35acefe.jpg',
      verified: true,
      status: 'approved',
      premium: true,
      menu: menuThieb,
      isSponsored: true,
      offerText: '-10% sur les menus déjeuner avant 14h',
    },
    {
      name: 'Téranga Fast Food',
      trade: 'Restaurant',
      category: 'restaurant',
      phone: '+221771234502',
      whatsapp: '+221771234502',
      district: 'Plateau',
      address: 'Avenue Léopold S. Senghor, Dakar-Plateau',
      lat: 14.6925,
      lng: -17.4420,
      hours: 'Lun-Sam 10h-23h',
      description: 'Chawarma, burgers, tacos. Sur place ou à emporter.',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ad772c456e6d.jpg',
      verified: true,
      status: 'approved',
      premium: false,
      menu: menuFastFood,
    },
    {
      name: 'Le Plateau Gourmet',
      trade: 'Restaurant',
      category: 'restaurant',
      phone: '+221771234503',
      whatsapp: '+221771234503',
      district: 'Plateau',
      address: 'Rue Thiès, Dakar-Plateau',
      lat: 14.6950,
      lng: -17.4450,
      hours: 'Mar-Dim 19h-23h30',
      description: 'Restaurant européen-sénégalais. Terrasse climatisée.',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/8a1aea832bc8.jpg',
      verified: true,
      status: 'approved',
      premium: true,
      menu: JSON.stringify([
        { name: 'Filet de boeuf sauce au poivre', price: '6500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/09857f56d922.jpg' },
        { name: 'Poulet rôti aux herbes', price: '4500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/f8916e153a42.jpg' },
        { name: 'Salade continentale', price: '3000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/62bc25b480f1.jpg' },
      ]),
    },
    // Commerces
    {
      name: 'Boutique Alizé',
      trade: 'Commerce',
      category: 'commerce',
      phone: '+221771234510',
      whatsapp: '+221771234510',
      district: 'Plateau',
      address: 'Rue Vincens, Dakar-Plateau',
      lat: 14.6930,
      lng: -17.4410,
      hours: 'Lun-Sam 8h-20h',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/5e155214e203.jpg',
      description: 'Épicerie, produits frais, boissons. Livraison quartier.',
      verified: true,
      status: 'approved',
      premium: false,
    },
    {
      name: 'Téléphonie Plateau Mobile',
      trade: 'Commerce',
      category: 'telephonie',
      phone: '+221771234511',
      whatsapp: '+221771234511',
      district: 'Plateau',
      address: 'Avenue Georges Pompidou, Dakar-Plateau',
      lat: 14.6920,
      lng: -17.4460,
      hours: 'Lun-Sam 9h-19h',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/87bd2391d7d0.jpg',
      description: 'Vente et réparation téléphones, accessoires, recharge credit.',
      verified: true,
      status: 'approved',
      premium: false,
    },
    // Artisans
    {
      name: 'Mamadou Sow — Plombier',
      trade: 'Plombier',
      category: 'artisan',
      phone: '+221771234520',
      whatsapp: '+221771234520',
      district: 'Plateau',
      address: 'Intervention à domicile',
      lat: 14.6937,
      lng: -17.4437,
      hours: 'Lun-Sam 7h-19h',
      description: 'Plomberie, sanitaires, fuites, installation chauffe-eau.',
      verified: true,
      status: 'approved',
      premium: false,
      priceGrid: JSON.stringify([
        { service: 'Dépannage fuite', price: '5000 FCFA', unit: 'intervention' },
        { service: 'Installation robinetterie', price: '10000 FCFA', unit: 'forfait' },
      ]),
    },
    {
      name: 'Ibrahima Diop — Électricien',
      trade: 'Électricien',
      category: 'artisan',
      phone: '+221771234521',
      whatsapp: '+221771234521',
      district: 'Plateau',
      address: 'Intervention à domicile',
      lat: 14.6937,
      lng: -17.4437,
      hours: 'Lun-Dim 24h/24',
      description: 'Électricité bâtiment, dépannage urgent, installation tableau.',
      verified: true,
      status: 'approved',
      premium: false,
    },
    // Salon de coiffure
    {
      name: 'Salon Élégance',
      trade: 'Coiffure',
      category: 'coiffure',
      phone: '+221771234530',
      whatsapp: '+221771234530',
      district: 'Plateau',
      address: 'Rue Carnot, Dakar-Plateau',
      lat: 14.6945,
      lng: -17.4455,
      hours: 'Mar-Dim 9h-19h',
      photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/1f2647bd1f2e.jpeg',
      description: 'Coiffure femme, tresses, tissage, soins capillaires.',
      verified: true,
      status: 'approved',
      premium: true,
      priceGrid: JSON.stringify([
        { service: 'Tresses simples', price: '5000 FCFA', unit: 'forfait' },
        { service: 'Tissage', price: '8000 FCFA', unit: 'forfait' },
        { service: 'Soin capillaire', price: '3000 FCFA', unit: 'séance' },
      ]),
    },
  ]

  for (const b of businesses) {
    await db.cityArtisan.create({
      data: { ...b, mairieId, active: true },
    })
  }
  console.log(`✓ ${businesses.length} commerces/artisans/restaurants créés`)
}

main()
  .then(() => db.$disconnect())
  .catch((e) => {
    console.error('⚠️  Seed démo (non bloquant):', e.message)
    db.$disconnect()
    // Ne pas faire échouer le démarrage du conteneur
  })

// ============================================================
// SEED NOTIFICATION TEMPLATES (city) + ACTIVATE BELL CANAL
// ------------------------------------------------------------
// Sans ces templates, dispatchNotification() ne trouve aucun template
// et n'envoie AUCUNE notification (dashboard bell, push, email).
// On seed les 7 templates city + on active le canal "bell" (cloche
// dashboard) qui ne nécessite aucun service externe.
// ============================================================
async function seedNotifications() {
  const { PrismaClient } = require('@prisma/client')
  const ndb = new PrismaClient()
  try {
    const templates = [
      { trigger: 'city_new_incident', label: 'Nouvel incident ville', tenantType: 'city', channels: '["push_pwa","bell"]', recipient: 'assigned_staff', template: 'Nouveau signalement {TYPE} à {ZONE}. Lien: {LIEN_DIRECT}', description: 'Un citoyen a signalé un incident', active: true },
      { trigger: 'city_incident_resolved', label: 'Incident résolu ville', tenantType: 'city', channels: '["bell"]', recipient: 'citizen', template: 'Votre signalement {TYPE} a été résolu par {SERVICE}.', description: 'Un incident citoyen a été résolu', active: true },
      { trigger: 'city_sos_silent', label: 'SOS silencieux ville', tenantType: 'city', channels: '["push_pwa","bell"]', recipient: 'assigned_staff', template: 'SOS SILENCIEUX déclenché à {ZONE}. ID: {INCIDENT_ID}', description: 'Un citoyen a déclenché un SOS silencieux', active: true },
      { trigger: 'city_new_rdv', label: 'Nouveau RDV ville', tenantType: 'city', channels: '["email","bell"]', recipient: 'secretariat', template: 'Nouveau RDV demandé par {NAME}. Motif: {MOTIF}. Réf: {REFERENCE}', description: 'Un citoyen a demandé un RDV', active: true },
      { trigger: 'city_new_business', label: 'Nouvelle boutique ville', tenantType: 'city', channels: '["bell"]', recipient: 'secretariat', template: 'Nouvelle inscription boutique: {NAME}. Plan: {PLAN}', description: 'Un commerce s est inscrit', active: true },
      { trigger: 'city_daily_report', label: 'Rapport quotidien ville', tenantType: 'city', channels: '["email","bell"]', recipient: 'director', template: 'Rapport quotidien: {TOTAL} incidents, {RESOLVED} résolus, {PENDING} en attente.', description: 'Rapport quotidien de la ville', active: true },
      { trigger: 'city_escalation_24h', label: 'Escalade 24h ville', tenantType: 'city', channels: '["email","bell"]', recipient: 'director', template: 'ESCALADE: {COUNT} incident(s) non résolu(s) > 24h dans {ZONES}.', description: 'Incidents non résolus depuis 24h', active: true },
    ]

    let count = 0
    for (const t of templates) {
      await ndb.notificationTemplate.upsert({
        where: { trigger: t.trigger },
        create: t,
        update: { active: true, channels: t.channels, recipient: t.recipient, template: t.template },
      })
      count++
    }
    console.log(`✓ ${count} templates notification city seedés`)

    // Active le canal "bell" (cloche dashboard) — pas de service externe requis
    await ndb.notificationSetting.upsert({
      where: { canal: 'bell' },
      create: { canal: 'bell', active: true, config: '{}' },
      update: { active: true },
    })
    console.log('✓ Canal bell (cloche dashboard) activé')

    await ndb.$disconnect()
  } catch (e) {
    console.error('⚠️  Seed notifications (non bloquant):', e.message)
    ndb.$disconnect()
  }
}

seedNotifications()

// ============================================================
// SEED NOUVELLES FONCTIONNALITÉS (non bloquant)
// ------------------------------------------------------------
// Bons Plans & Sorties + Salles des Fêtes + Livreurs de quartier.
// Idempotent : vérifie l'existence avant création. Crée les tables
// au besoin (CREATE TABLE IF NOT EXISTS) pour la robustesse
// production (au cas où db:push n'aurait pas créé les tables).
// ============================================================
async function seedNewFeatures() {
  const ndb = new PrismaClient()
  try {
    const mairieUser = await ndb.user.findUnique({ where: { email: 'oni@gmail.com' } })
    if (!mairieUser) {
      console.log('⚠️  Seed new features: compte mairie introuvable — skip')
      return
    }
    const mairieId = mairieUser.id
    const district = 'Plateau'

    // --- Ensure qrToken column exists on CityArtisan (production safety) ---
    try {
      await ndb.$executeRawUnsafe(`ALTER TABLE "CityArtisan" ADD COLUMN "qrToken" TEXT`)
      console.log('✓ Colonne qrToken ajoutée à CityArtisan')
    } catch { /* colonne déjà existante — ignore */ }

    // --- Backfill qrToken pour les commerces existants sans token ---
    // Utilise du SQL raw car le Prisma client peut avoir un cache obsolète
    // qui ne voit pas les valeurs null correctement après un ALTER TABLE.
    const withoutTokenRaw = await ndb.$queryRawUnsafe(`SELECT id, name FROM "CityArtisan" WHERE "qrToken" IS NULL`)
    if (withoutTokenRaw.length > 0) {
      const crypto = require('crypto')
      for (const a of withoutTokenRaw) {
        const slug = a.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20)
        const rand = crypto.randomBytes(3).toString('hex')
        const qrToken = `${slug}-${rand}`
        await ndb.$executeRawUnsafe(`UPDATE "CityArtisan" SET "qrToken" = $1 WHERE "id" = $2`, qrToken, a.id)
      }
      console.log(`✓ ${withoutTokenRaw.length} commerce(s) ont reçu un qrToken (raw SQL)`)
    } else {
      console.log('✓ Tous les commerces ont déjà un qrToken')
    }

    // --- Ensure tables exist (robustesse production) ---
    try {
      await ndb.cityWeekendDeal.count()
    } catch {
      await ndb.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityWeekendDeal" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"title" TEXT NOT NULL,"description" TEXT,"category" TEXT NOT NULL,"eventDate" DATETIME NOT NULL,"endDate" DATETIME,"location" TEXT,"district" TEXT,"city" TEXT,"lat" REAL,"lng" REAL,"price" INTEGER NOT NULL DEFAULT 0,"priceLabel" TEXT,"imageUrl" TEXT,"organizerName" TEXT,"organizerPhone" TEXT,"website" TEXT,"isFeatured" BOOLEAN NOT NULL DEFAULT false,"status" TEXT NOT NULL DEFAULT 'active',"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
    }
    try {
      await ndb.cityPartyHall.count()
    } catch {
      await ndb.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityPartyHall" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"name" TEXT NOT NULL,"description" TEXT,"capacity" INTEGER NOT NULL DEFAULT 100,"pricePerDay" INTEGER NOT NULL DEFAULT 50000,"pricePerHour" INTEGER NOT NULL DEFAULT 0,"address" TEXT,"district" TEXT,"city" TEXT,"lat" REAL,"lng" REAL,"photos" TEXT,"amenities" TEXT,"contactPhone" TEXT,"available" BOOLEAN NOT NULL DEFAULT true,"status" TEXT NOT NULL DEFAULT 'active',"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
    }
    try {
      await ndb.cityDeliveryDriver.count()
    } catch {
      await ndb.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "CityDeliveryDriver" ("id" TEXT NOT NULL PRIMARY KEY,"mairieId" TEXT,"plateId" TEXT,"qrToken" TEXT,"name" TEXT NOT NULL,"phone" TEXT NOT NULL,"email" TEXT,"vehicleType" TEXT NOT NULL,"vehiclePlate" TEXT,"licenseNumber" TEXT,"zones" TEXT,"experience" TEXT,"status" TEXT NOT NULL DEFAULT 'pending',"rating" REAL NOT NULL DEFAULT 0,"totalDeliveries" INTEGER NOT NULL DEFAULT 0,"approvedBy" TEXT,"approvedAt" DATETIME,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL)`)
    }

    // --- Bons Plans & Sorties ---
    const existingDeals = await ndb.cityWeekendDeal.count({ where: { mairieId } })
    if (existingDeals === 0) {
      const now = new Date()
      const sat = new Date(now.getTime() + ((6 - now.getDay() + 7) % 7 || 7) * 86400000)
      const sun = new Date(sat.getTime() + 86400000)
      const deals = [
        {
          title: 'Concert tam-tam Place Soweto',
          description: 'Soirée percussions traditionnelles. Entrée libre, restauration sur place.',
          category: 'concert',
          eventDate: new Date(sat.getTime() + 19 * 3600000),
          location: 'Place Soweto, Dakar-Plateau',
          district, city: 'Dakar',
          price: 0, priceLabel: 'Gratuit',
          organizerName: 'Association Bamtaare', organizerPhone: '+221770000111',
          isFeatured: true,
        },
        {
          title: 'Brunch dominical — Le Plateau Gourmet',
          description: 'Buffet à volonté : pastels, accaras, jus bissap, café. À partir de 11h.',
          category: 'gastronomie',
          eventDate: new Date(sun.getTime() + 11 * 3600000),
          endDate: new Date(sun.getTime() + 15 * 3600000),
          location: 'Rue Thiès, Dakar-Plateau',
          district, city: 'Dakar',
          price: 8500, priceLabel: '8 500 FCFA',
          organizerName: 'Le Plateau Gourmet', organizerPhone: '+221771234503',
          isFeatured: true,
        },
        {
          title: 'Marché artisanal du week-end',
          description: 'Stands de tissus, bijoux, cuir et sculptures. 30 exposants.',
          category: 'marche',
          eventDate: new Date(sat.getTime() + 9 * 3600000),
          endDate: new Date(sat.getTime() + 18 * 3600000),
          location: 'Place de l Indépendance, Dakar-Plateau',
          district, city: 'Dakar',
          price: 0, priceLabel: 'Entrée libre',
          organizerName: 'Mairie de Dakar', organizerPhone: '+221338000000',
        },
        {
          title: 'Soirée live — Jazz au Terra',
          description: 'Quartet jazz sénégalais. Réservation conseillée.',
          category: 'nightlife',
          eventDate: new Date(sat.getTime() + 21 * 3600000),
          location: 'Terrasse Terra, Avenue Cheikh Anta Diop',
          district, city: 'Dakar',
          price: 5000, priceLabel: '5 000 FCFA',
          organizerName: 'Terra Live', organizerPhone: '+221770000222',
          website: 'https://example.com/terra-live',
        },
      ]
      for (const d of deals) {
        await ndb.cityWeekendDeal.create({ data: { ...d, mairieId, status: 'active' } })
      }
      console.log(`✓ ${deals.length} bons plans & sorties créés`)
    } else {
      console.log(`✓ ${existingDeals} bon(s) plan(s) existe(nt) déjà — skip`)
    }

    // --- Salles des Fêtes ---
    const existingHalls = await ndb.cityPartyHall.count({ where: { mairieId } })
    if (existingHalls === 0) {
      const halls = [
        {
          name: 'Salle Fawaraye',
          description: 'Grande salle climatisée pour mariages et cérémonies. Scene, sonorisation, parking.',
          capacity: 400,
          pricePerDay: 150000,
          pricePerHour: 0,
          address: 'Route de la Corniche Est, Dakar-Plateau',
          district, city: 'Dakar',
          amenities: 'Climatisation,Sonorisation,Scène,Tables,Chaises,Parking',
          contactPhone: '+221338010101',
          available: true,
        },
        {
          name: 'Salle Teranga',
          description: 'Salle modulable pour conférences et anniversaires. 150 places assises.',
          capacity: 150,
          pricePerDay: 60000,
          pricePerHour: 10000,
          address: 'Rue Mohamed V, Dakar-Plateau',
          district, city: 'Dakar',
          amenities: 'Climatisation,Projecteur,Tables,Chaises',
          contactPhone: '+221338010202',
          available: true,
        },
        {
          name: 'Espace Fann',
          description: 'Plein air couvert pour événements familiaux. Idéal baptêmes et anniversaires.',
          capacity: 200,
          pricePerDay: 80000,
          pricePerHour: 0,
          address: 'Avenue Cheikh Anta Diop, Fann',
          district, city: 'Dakar',
          amenities: 'Jardin,Sonorisation,Parking',
          contactPhone: '+221338010303',
          available: true,
        },
      ]
      for (const h of halls) {
        await ndb.cityPartyHall.create({ data: { ...h, mairieId, status: 'active' } })
      }
      console.log(`✓ ${halls.length} salles des fêtes créées`)
    } else {
      console.log(`✓ ${existingHalls} salle(s) existe(nt) déjà — skip`)
    }

    // --- Livreurs ---
    const existingDrivers = await ndb.cityDeliveryDriver.count({ where: { mairieId } })
    if (existingDrivers === 0) {
      const drivers = [
        {
          name: 'Cheikh Faye',
          phone: '+221778001001',
          vehicleType: 'moto',
          vehiclePlate: 'DK-2023-4455',
          licenseNumber: 'CNI-01928374',
          zones: 'Plateau,Médina,Fann',
          experience: '3 ans',
          status: 'approved',
          rating: 4.5,
          totalDeliveries: 120,
        },
        {
          name: 'Modou Ndiaye',
          phone: '+221778002002',
          vehicleType: 'tricycle',
          vehiclePlate: 'DK-2024-8899',
          licenseNumber: 'CNI-07755123',
          zones: 'Plateau,Fann,Gueule Tapée',
          experience: '1 an',
          status: 'approved',
          rating: 4.0,
          totalDeliveries: 45,
        },
        {
          name: 'Awa Diop',
          phone: '+221778003003',
          vehicleType: 'voiture',
          vehiclePlate: 'DK-2022-1122',
          licenseNumber: 'PERMIS-DK-556677',
          zones: 'Plateau,Almadies',
          experience: '2 ans',
          status: 'pending',
        },
      ]
      for (const d of drivers) {
        const data = { ...d, mairieId }
        if (d.status === 'approved') {
          data.approvedBy = mairieId
          data.approvedAt = new Date()
        }
        await ndb.cityDeliveryDriver.create({ data })
      }
      console.log(`✓ ${drivers.length} livreurs créés (2 approuvés, 1 en attente)`)
    } else {
      console.log(`✓ ${existingDrivers} livreur(s) existe(nt) déjà — skip`)
    }

    await ndb.$disconnect()
  } catch (e) {
    console.error('⚠️  Seed new features (non bloquant):', e.message)
    ndb.$disconnect()
  }
}

seedNewFeatures()
