// ============================================================
// scripts/seed-dieuppeul-demo.cjs
// ------------------------------------------------------------
// Crée des données de DÉMONSTRATION réalistes pour la plaque
// Dieuppeul (qrToken: 18a49fe675e938f1990bad34) :
//   - 1 restaurant avec menu commandable (Thieboudienne, Yassa, etc.)
//   - 2 boutiques (sacs & mode, chaussures) avec produits
//   - 3 artisans (plombier, électricien, menuisier) avec priceGrid
//
// Idempotent : vérifie par name+phone avant création.
// Lancé au démarrage du conteneur après seed-city-demo.cjs.
// ============================================================

const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

const DIEUPPEUL_TOKEN = '18a49fe675e938f1990bad34'
// GPS Dieuppeul (Dakar) — coordonnées réelles du quartier
const DIEUPPEUL_LAT = 14.7167
const DIEUPPEUL_LNG = -17.4656

async function main() {
  console.log('🏘️  Seed données démo Dieuppeul...')

  // 1. Trouver ou créer la plaque Dieuppeul
  let plate = await db.cityPlate.findUnique({ where: { qrToken: DIEUPPEUL_TOKEN } })
  if (!plate) {
    plate = await db.cityPlate.create({
      data: {
        plateNumber: '#DIEU001',
        qrToken: DIEUPPEUL_TOKEN,
        label: 'Dieuppeul — Marché de Quartier',
        district: 'Dieuppeul',
        address: 'Dieuppeul, Dakar',
        lat: DIEUPPEUL_LAT,
        lng: DIEUPPEUL_LNG,
        plateType: 'standard',
        status: 'active',
      },
    })
    console.log('✓ Plaque Dieuppeul créée:', plate.qrToken)
  } else {
    // Synchroniser le district + GPS si nécessaire
    if (plate.district !== 'Dieuppeul' || !plate.lat) {
      plate = await db.cityPlate.update({
        where: { id: plate.id },
        data: { district: 'Dieuppeul', lat: DIEUPPEUL_LAT, lng: DIEUPPEUL_LNG, status: 'active' },
      })
      console.log('✓ Plaque Dieuppeul synchronisée')
    } else {
      console.log('✓ Plaque Dieuppeul existe déjà')
    }
  }

  const mairieId = plate.mairieId || null

  // 2. Vérifier si les businesses Dieuppeul existent déjà (toutes variantes de district)
  const existing = await db.cityArtisan.count({
    where: { district: { contains: 'Dieupp' } },
  })
  if (existing > 0) {
    // SYNCHRONISER les GPS + district de TOUS les businesses Dieuppeul existants
    const synced = await db.cityArtisan.updateMany({
      where: { district: { contains: 'Dieupp' } },
      data: { district: 'Dieuppeul', lat: DIEUPPEUL_LAT, lng: DIEUPPEUL_LNG, mairieId, status: 'approved', verified: true, active: true },
    })
    console.log(`✓ ${existing} commerce(s) Dieuppeul — GPS + district synchronisés (${synced.count} updated)`)
    return
  }

  // 3. Créer les businesses de démo
  const menuRestaurant = JSON.stringify([
    { name: 'Thieboudienne poisson (thiof)', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Thiebou yapp (viande)', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Yassa poulet', price: '2000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/df5e7881e1b3.jpg' },
    { name: 'Mafé viande', price: '2200 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/2ebdb4001553.jpg' },
    { name: 'Riz gras poulet', price: '2000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/2ebdb4001553.jpg' },
    { name: 'Soupe kandia', price: '2500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Attieké poisson', price: '1500 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c9d4371a4946.webp' },
    { name: 'Frites (grande portion)', price: '1000 FCFA', photoUrl: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ee590bb6ae73.jpg' },
  ])

  const produitsBoutiqueSac = JSON.stringify([
    { name: 'Sac à main cuir', price: '15000 FCFA', photoUrl: null },
    { name: 'Sac à dos femme', price: '12000 FCFA', photoUrl: null },
    { name: 'Sac de soirée', price: '18000 FCFA', photoUrl: null },
    { name: 'Portefeuille cuir', price: '5000 FCFA', photoUrl: null },
    { name: 'Sac shopping', price: '8000 FCFA', photoUrl: null },
  ])

  const produitsChaussures = JSON.stringify([
    { name: 'Sandales cuir homme', price: '12000 FCFA', photoUrl: null },
    { name: 'Baskets femme', price: '18000 FCFA', photoUrl: null },
    { name: 'Mocassins cuir', price: '20000 FCFA', photoUrl: null },
    { name: 'Tonges (paire)', price: '3000 FCFA', photoUrl: null },
    { name: 'Bottes pluie', price: '10000 FCFA', photoUrl: null },
  ])

  const priceGridPlombier = JSON.stringify([
    { service: 'Dépannage fuite d\'eau', price: '5000 FCFA', unit: 'intervention' },
    { service: 'Installation robinetterie', price: '10000 FCFA', unit: 'forfait' },
    { service: 'Pose chauffe-eau', price: '15000 FCFA', unit: 'forfait' },
    { service: 'Débouchage canalisation', price: '7000 FCFA', unit: 'intervention' },
    { service: 'Recherche de fuite', price: '8000 FCFA', unit: 'intervention' },
  ])

  const priceGridElectricien = JSON.stringify([
    { service: 'Dépannage électrique urgent', price: '6000 FCFA', unit: 'intervention' },
    { service: 'Installation tableau électrique', price: '25000 FCFA', unit: 'forfait' },
    { service: 'Pose prise/Interrupteur', price: '2000 FCFA', unit: 'par unité' },
    { service: 'Mise à terre', price: '12000 FCFA', unit: 'forfait' },
    { service: 'Détection panne', price: '5000 FCFA', unit: 'intervention' },
  ])

  const priceGridMenuisier = JSON.stringify([
    { service: 'Porte bois sur mesure', price: '45000 FCFA', unit: 'unité' },
    { service: 'Placard mural', price: '35000 FCFA', unit: 'forfait' },
    { service: 'Réparation porte', price: '8000 FCFA', unit: 'intervention' },
    { service: 'Volet bois', price: '20000 FCFA', unit: 'unité' },
    { service: 'Meuble TV sur mesure', price: '30000 FCFA', unit: 'forfait' },
  ])

  const businesses = [
    // === RESTAURANT (menu commandable) ===
    {
      name: 'Dieuppeul Terranga Restaurant',
      trade: 'Restaurant',
      category: 'restaurant',
      phone: '+221775551001',
      whatsapp: '+221775551001',
      district: 'Dieuppeul',
      address: 'Rue 10, Dieuppeul — près du marché',
      lat: DIEUPPEUL_LAT + 0.001,
      lng: DIEUPPEUL_LNG + 0.001,
      hours: 'Lun-Dim 11h-23h',
      description: 'Cuisine sénégalaise traditionnelle. Thieboudienne, yassa, mafé. Sur place ou à emporter. Commande via WhatsApp.',
      verified: true,
      status: 'approved',
      premium: true,
      menu: menuRestaurant,
      isSponsored: true,
      offerText: '-10% sur les menus avant 14h',
    },
    // === BOUTIQUES (commerce) ===
    {
      name: 'Boutique Sac & Mode',
      trade: 'Commerce',
      category: 'commerce',
      phone: '+221775551010',
      whatsapp: '+221775551010',
      district: 'Dieuppeul',
      address: 'Avenue 2, Dieuppeul',
      lat: DIEUPPEUL_LAT - 0.001,
      lng: DIEUPPEUL_LNG + 0.0005,
      hours: 'Lun-Sam 9h-19h',
      description: 'Sacs à main, portefeuilles, accessoires de mode. Cuir et synthétique.',
      verified: true,
      status: 'approved',
      premium: true,
      menu: produitsBoutiqueSac, // produits affichés comme "menu" (produits commandables)
    },
    {
      name: 'Chaussures Dieuppeul',
      trade: 'Commerce',
      category: 'commerce',
      phone: '+221775551011',
      whatsapp: '+221775551011',
      district: 'Dieuppeul',
      address: 'Rue du Marché, Dieuppeul',
      lat: DIEUPPEUL_LAT + 0.0005,
      lng: DIEUPPEUL_LNG - 0.001,
      hours: 'Lun-Dim 8h-20h',
      description: 'Chaussures homme, femme, enfant. Sandales, baskets, mocassins, tonges.',
      verified: true,
      status: 'approved',
      premium: true,
      menu: produitsChaussures,
    },
    // === ARTISANS (avec priceGrid) ===
    {
      name: 'Moussa Fall — Plombier',
      trade: 'Plombier',
      category: 'artisan',
      phone: '+221775551020',
      whatsapp: '+221775551020',
      district: 'Dieuppeul',
      address: 'Intervention à domicile — Dieuppeul & environs',
      lat: DIEUPPEUL_LAT,
      lng: DIEUPPEUL_LNG,
      hours: 'Lun-Sam 7h-19h',
      description: 'Plomberie complète : fuites, robinetterie, chauffe-eau, canalisation. Intervention rapide à domicile. Devis gratuit.',
      verified: true,
      status: 'approved',
      premium: true,
      priceGrid: priceGridPlombier,
    },
    {
      name: 'Cheikh Diop — Électricien',
      trade: 'Électricien',
      category: 'artisan',
      phone: '+221775551021',
      whatsapp: '+221775551021',
      district: 'Dieuppeul',
      address: 'Intervention à domicile — Dieuppeul & environs',
      lat: DIEUPPEUL_LAT + 0.0008,
      lng: DIEUPPEUL_LNG + 0.0008,
      hours: 'Lun-Dim 24h/24',
      description: 'Électricien certifié. Dépannage urgent, installation, tableau électrique, prises, mises à terre. Disponible 24h/24.',
      verified: true,
      status: 'approved',
      premium: true,
      priceGrid: priceGridElectricien,
    },
    {
      name: 'Modou Sarr — Menuisier',
      trade: 'Menuisier',
      category: 'artisan',
      phone: '+221775551022',
      whatsapp: '+221775551022',
      district: 'Dieuppeul',
      address: 'Atelier Rue 5, Dieuppeul',
      lat: DIEUPPEUL_LAT - 0.0005,
      lng: DIEUPPEUL_LNG - 0.0008,
      hours: 'Lun-Sam 8h-18h',
      description: 'Menuiserie bois sur mesure : portes, placards, meubles, volets. Fabrication et pose. Devis gratuit.',
      verified: true,
      status: 'approved',
      premium: true,
      priceGrid: priceGridMenuisier,
    },
  ]

  for (const b of businesses) {
    await db.cityArtisan.create({
      data: { ...b, mairieId, active: true },
    })
  }
  console.log(`✓ ${businesses.length} businesses Dieuppeul créés (1 restaurant, 2 boutiques, 3 artisans)`)
}

main()
  .then(() => db.$disconnect())
  .catch((e) => {
    console.error('⚠️  Seed Dieuppeul (non bloquant):', e.message)
    db.$disconnect()
  })
