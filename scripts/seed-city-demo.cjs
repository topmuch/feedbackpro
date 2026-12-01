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
    console.log(`✓ ${existingBusinesses} commerce(s)/artisan(s) existe(nt) déjà — skip seed`)
    return
  }

  const menuThieb = JSON.stringify([
    { name: 'Thieboudienne poisson', price: '2500 FCFA', photo: null },
    { name: 'Thiebou yapp (viande)', price: '2500 FCFA', photo: null },
    { name: 'Riz au gras poulet', price: '2000 FCFA', photo: null },
    { name: 'Yassa poulet', price: '2200 FCFA', photo: null },
  ])
  const menuFastFood = JSON.stringify([
    { name: 'Chawarma poulet', price: '1500 FCFA', photo: null },
    { name: 'Chawarma viande', price: '1800 FCFA', photo: null },
    { name: 'Hamburger', price: '1200 FCFA', photo: null },
    { name: 'Frites + sauce', price: '800 FCFA', photo: null },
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
      verified: true,
      status: 'approved',
      premium: true,
      menu: JSON.stringify([
        { name: 'Filet de boeuf sauce au poivre', price: '6500 FCFA', photo: null },
        { name: 'Poulet rôti aux herbes', price: '4500 FCFA', photo: null },
        { name: 'Salade continentale', price: '3000 FCFA', photo: null },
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
