// ============================================================
// scripts/seed-demo-content.cjs
// ------------------------------------------------------------
// Remplit TOUTES les rubriques du QR code avec des données de
// démonstration pour la plaque Plateau. Idempotent.
//
// Crée :
//   - Projets municipaux (3)
//   - Événements agenda citoyen (5)
//   - Bons plans & sorties (4)
//   - Objets trouvés/perdus (4)
//   - Livreurs (3)
//   - Annonces municipales (2)
//   - Réservations salle des fêtes (2)
//   - RDV mairie (2)
//   - Signalements/incidents (3)
// ============================================================

const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

async function main() {
  console.log('📝 Seed données de démonstration (toutes rubriques)...')

  const mairieUser = await db.user.findUnique({ where: { email: 'oni@gmail.com' } })
  if (!mairieUser) {
    console.log('⚠️  Compte mairie introuvable — skip')
    return
  }
  const mairieId = mairieUser.id

  // Trouver la plaque Plateau
  let plate = await db.cityPlate.findFirst({ where: { qrToken: 'plateau-plateau-0001' } })
  if (!plate) {
    plate = await db.cityPlate.findFirst({ where: { district: { contains: 'Plateau' } } })
  }
  if (!plate) {
    console.log('⚠️  Plaque Plateau introuvable — skip')
    return
  }
  const plateId = plate.id
  const qrToken = plate.qrToken
  const district = plate.district || 'Plateau'
  console.log(`📍 Plaque: ${plate.label} | district=${district} | token=${qrToken}`)

  // === 1. PROJETS MUNICIPAUX ===
  const existingProjectsRaw = await db.$queryRawUnsafe(`SELECT COUNT(*) as c FROM "CityProject" WHERE "mairieId" = $1`, mairieId)
  const existingProjects = Number(existingProjectsRaw[0]?.c || 0)
  // Force-create demo projects for Plateau if none exist with district='Plateau'
  const plateauProjects = await db.$queryRawUnsafe(`SELECT COUNT(*) as c FROM "CityProject" WHERE "mairieId" = $1 AND ("district" = $2 OR "district" LIKE '%' || $2 || '%')`, mairieId, district)
  if (Number(plateauProjects[0]?.c || 0) === 0) {
    const projects = [
      { title: 'Réfection Rue Mohamed V', sector: 'Voirie', status: 'ongoing', progress: 65, location: 'Rue Mohamed V', district, description: 'Réfection complète de la chaussée et trottoirs.' },
      { title: 'Rénovation Marché Sandaga', sector: 'Urbanisme', status: 'ongoing', progress: 30, location: 'Marché Sandaga', district, description: 'Rénovation des étals et toiture du marché.' },
      { title: 'Éclairage public Place Soweto', sector: 'Éclairage', status: 'planned', progress: 0, location: 'Place Soweto', district, description: 'Installation de 50 lampadaires LED solaires.' },
    ]
    for (const p of projects) {
      await db.cityProject.create({ data: { mairieId, ...p } })
    }
    console.log(`✓ ${projects.length} projets créés (district=${district})`)
  } else {
    console.log(`✓ ${plateauProjects[0].c} projet(s) Plateau existe(nt) déjà`)
  }

  // === 2. ÉVÉNEMENTS AGENDA CITOYEN ===
  const plateauEvents = await db.$queryRawUnsafe(`SELECT COUNT(*) as c FROM "CityEvent" WHERE "mairieId" = $1 AND ("district" = $2 OR "district" LIKE '%' || $2 || '%')`, mairieId, district)
  if (Number(plateauEvents[0]?.c || 0) === 0) {
    const future = new Date()
    future.setDate(future.getDate() + 30)
    const events = [
      { title: 'Concert tam-tam Place Soweto', type: 'culturel', eventDate: new Date(future.getTime() + 7 * 86400000), location: 'Place Soweto', district, organizerName: 'Association Bamtaare', organizerPhone: '+221770000111' },
      { title: 'Tournoi de football Quartier', type: 'sportif', eventDate: new Date(future.getTime() + 14 * 86400000), location: 'Terrain Plateau', district, organizerName: 'ASC Plateau', organizerPhone: '+221770000222' },
      { title: "Marché artisanal de fin d'année", type: 'marche', eventDate: new Date(future.getTime() + 21 * 86400000), location: "Place de l'Indépendance", district, organizerName: 'Mairie de Dakar', organizerPhone: '+221338000000' },
      { title: 'Festival de musique urbaine', type: 'festival', eventDate: new Date(future.getTime() + 35 * 86400000), location: 'Corniche Est', district, organizerName: 'Dakar Music', organizerPhone: '+221770000333' },
      { title: 'Réunion publique quartier', type: 'associatif', eventDate: new Date(future.getTime() + 3 * 86400000), location: 'Mairie de Dakar', district, organizerName: 'Conseil de Quartier', organizerPhone: '+221338000000' },
    ]
    for (const e of events) {
      await db.cityEvent.create({ data: { mairieId, plateId, qrToken, ...e } })
    }
    console.log(`✓ ${events.length} événements créés (district=${district})`)
  } else {
    console.log(`✓ ${plateauEvents[0].c} événement(s) Plateau existe(nt) déjà`)
  }

  // === 3. BONS PLANS & SORTIES ===
  const plateauDeals = await db.$queryRawUnsafe(`SELECT COUNT(*) as c FROM "CityWeekendDeal" WHERE "mairieId" = $1 AND ("district" = $2 OR "district" LIKE '%' || $2 || '%')`, mairieId, district)
  if (Number(plateauDeals[0]?.c || 0) === 0) {
    const next = new Date()
    next.setDate(next.getDate() + 5)
    const deals = [
      { title: 'Brunch dominical — Le Plateau Gourmet', category: 'gastronomie', eventDate: new Date(next.getTime() + 2 * 86400000 + 11 * 3600000), location: 'Rue Thiès', district, price: 8500, priceLabel: '8 500 FCFA', organizerName: 'Le Plateau Gourmet', organizerPhone: '+221771234503', isFeatured: true },
      { title: 'Concert live — Jazz au Terra', category: 'nightlife', eventDate: new Date(next.getTime() + 4 * 86400000 + 21 * 3600000), location: 'Terrasse Terra', district, price: 5000, priceLabel: '5 000 FCFA', organizerName: 'Terra Live', organizerPhone: '+221770000222', isFeatured: true },
      { title: 'Marché artisanal du week-end', category: 'marche', eventDate: new Date(next.getTime() + 1 * 86400000 + 9 * 3600000), location: "Place de l'Indépendance", district, price: 0, priceLabel: 'Entrée libre', organizerName: 'Mairie de Dakar', organizerPhone: '+221338000000' },
      { title: 'Exposition photo — Dakar et ses quartiers', category: 'exposition', eventDate: new Date(next.getTime() + 6 * 86400000 + 10 * 3600000), location: 'Galerie Le Plateau', district, price: 0, priceLabel: 'Gratuit', organizerName: 'Collectif Photo Dakar', organizerPhone: '+221770000444' },
    ]
    for (const d of deals) {
      await db.cityWeekendDeal.create({ data: { mairieId, plateId, qrToken, status: 'active', ...d } })
    }
    console.log(`✓ ${deals.length} bons plans créés (district=${district})`)
  } else {
    console.log(`✓ ${plateauDeals[0].c} bon(s) plan(s) Plateau existe(nt) déjà`)
  }

  // === 4. OBJETS TROUVÉS/PERDUS ===
  const existingLost = await db.cityLostFound.count({ where: { mairieId } })
  if (existingLost === 0) {
    const items = [
      { type: 'found', itemCategory: 'telephone', title: 'iPhone 12 noir trouvé', description: 'Trouvé devant la mairie, coque bleue.', district, depositLocation: 'Mairie de Dakar', depositType: 'mairie', contactPhone: '+221778003003', plateId, qrToken },
      { type: 'found', itemCategory: 'cles', title: 'Trousseau de clés trouvé', description: '3 clés + badge, trouvé au Marché Sandaga.', district, depositLocation: 'Boutique Alizé', depositType: 'commerce', contactPhone: '+221771234510', plateId, qrToken },
      { type: 'lost', itemCategory: 'portefeuille', title: 'Portefeuille marron perdu', description: 'Perdu entre la Place Soweto et Rue Mohamed V. Contient CNI + cartes.', district, contactPhone: '+221778004004', plateId, qrToken },
      { type: 'found', itemCategory: 'identite', title: 'Carte d\'identité trouvée', description: 'CNI au nom de A. Ndiaye, trouvée à la gare routière.', district, depositLocation: 'Mairie de Dakar', depositType: 'mairie', contactPhone: '+221338000000', plateId, qrToken },
    ]
    for (const i of items) {
      await db.cityLostFound.create({ data: { mairieId, status: 'active', expiresAt: new Date(Date.now() + 30 * 86400000), ...i } })
    }
    console.log(`✓ ${items.length} objets trouvés/perdus créés`)
  } else {
    console.log(`✓ ${existingLost} objet(s) existe(nt) déjà`)
  }

  // === 5. LIVREURS ===
  const existingDrivers = await db.cityDeliveryDriver.count({ where: { mairieId } })
  if (existingDrivers === 0) {
    const drivers = [
      { name: 'Cheikh Faye', phone: '+221778001001', vehicleType: 'moto', vehiclePlate: 'DK-2023-4455', licenseNumber: 'CNI-01928374', zones: 'Plateau,Médina,Fann', experience: '3 ans', status: 'approved', rating: 4.5, totalDeliveries: 120, approvedBy: mairieId, approvedAt: new Date() },
      { name: 'Modou Ndiaye', phone: '+221778002002', vehicleType: 'tricycle', vehiclePlate: 'DK-2024-8899', licenseNumber: 'CNI-07755123', zones: 'Plateau,Fann,Gueule Tapée', experience: '1 an', status: 'approved', rating: 4.0, totalDeliveries: 45, approvedBy: mairieId, approvedAt: new Date() },
      { name: 'Awa Diop', phone: '+221778003003', vehicleType: 'voiture', vehiclePlate: 'DK-2022-1122', licenseNumber: 'PERMIS-DK-556677', zones: 'Plateau,Almadies', experience: '2 ans', status: 'approved', rating: 4.8, totalDeliveries: 80, approvedBy: mairieId, approvedAt: new Date() },
    ]
    for (const d of drivers) {
      await db.cityDeliveryDriver.create({ data: { mairieId, plateId, qrToken, ...d } })
    }
    console.log(`✓ ${drivers.length} livreurs créés`)
  } else {
    console.log(`✓ ${existingDrivers} livreur(s) existe(nt) déjà`)
  }

  // === 6. SIGNALEMENTS/INCIDENTS ===
  const existingIncidents = await db.cityIncident.count({ where: { mairieId } })
  if (existingIncidents === 0) {
    const incidents = [
      { type: 'report', category: 'voirie', description: 'Nid-de-poule Rue Mohamed V, dangerous pour les motos.', status: 'pending', assignedTo: 'Mairie', plateId, qrToken },
      { type: 'report', category: 'éclairage', description: 'Lampadaire en panne devant le Marché Sandaga.', status: 'in_progress', assignedTo: 'Senelec', plateId, qrToken },
      { type: 'report', category: 'propreté', description: 'Déchets accumulés coin Rue Thiès.', status: 'resolved', assignedTo: 'Mairie', plateId, qrToken },
    ]
    for (const i of incidents) {
      const data = { mairieId, ...i }
      if (i.status === 'resolved') data.resolvedAt = new Date()
      await db.cityIncident.create({ data })
    }
    console.log(`✓ ${incidents.length} signalements créés`)
  } else {
    console.log(`✓ ${existingIncidents} signalement(s) existe(nt) déjà`)
  }

  // === 7. ANNONCES MUNICIPALES ===
  try {
    const existingAnn = await db.cityAnnouncement.count({ where: { mairieId } })
    if (existingAnn === 0) {
      await db.cityAnnouncement.create({ data: { mairieId, title: 'Coupure d\'eau programmée', message: 'Une coupure d\'eau aura lieu jeudi de 8h à 14h dans le quartier du Plateau pour maintenance.', priority: 'urgent', status: 'active', targetDistrict: district } })
      await db.cityAnnouncement.create({ data: { mairieId, title: 'Collecte des déchets exceptionnelle', message: 'Une collecte exceptionnelle des déchets encombrants est organisée samedi matin. Déposez vos déchets devant votre porte avant 7h.', priority: 'info', status: 'active', targetDistrict: district } })
      console.log('✓ 2 annonces municipales créées')
    } else {
      console.log(`✓ ${existingAnn} annonce(s) existe(nt) déjà`)
    }
  } catch { console.log('⚠️  Annonces: skip (table peut-être absente)') }

  // === 8. RDV MAIRIE ===
  const existingRdv = await db.cityAppointment.count({ where: { mairieId } })
  if (existingRdv === 0) {
    await db.cityAppointment.create({ data: { mairieId, reference: 'RDV-DEMO001', name: 'Aminata Diallo', phone: '+221778005005', motif: 'Demande d\'acte de naissance', plateId, qrToken, status: 'pending', preferredDate: 'Cette semaine' } })
    await db.cityAppointment.create({ data: { mairieId, reference: 'RDV-DEMO002', name: 'Ousmane Fall', phone: '+221778006006', motif: 'Permis de construire', plateId, qrToken, status: 'pending', preferredDate: 'Semaine prochaine' } })
    console.log('✓ 2 rendez-vous créés')
  } else {
    console.log(`✓ ${existingRdv} rendez-vous existe(nt) déjà`)
  }

  console.log('✅ Seed démo content terminé')
}

main()
  .then(() => db.$disconnect())
  .catch((e) => {
    console.error('⚠️  Seed demo content (non bloquant):', e.message)
    db.$disconnect()
  })
