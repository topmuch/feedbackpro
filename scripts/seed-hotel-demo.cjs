// ============================================================
// scripts/seed-hotel-demo.cjs
// ------------------------------------------------------------
// Crée un hôtel de démonstration "Hôtel Le Baobab" avec :
//   - Compte hotelier (hotel@feedvoice.fr / Hotel2026@)
//   - 6 chambres (101-106) avec QR tokens
//   - 8 tables restaurant (T1-T8) avec QR tokens
//   - 4 transats bar piscine (P1-P4) avec QR tokens
//   - 15 menu items (room service + restaurant + bar)
//   - 6 lieux touristiques (Dakar) + 4 partenaires locaux
//   - 9 produits minibar en chambre
//   - Staff (réceptionniste, serveur, barman, housekeeping)
//
// Idempotent — vérifie par email/token avant création.
// Lancé au démarrage du conteneur (Dockerfile CMD).
// ============================================================

const { PrismaClient } = require('@prisma/client')
const crypto = require('crypto')
const db = new PrismaClient()

function genQrToken(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex')
}

async function main() {
  console.log('🏨 Seed HotelHub — Hôtel Le Baobab...')

  // 1. Créer ou récupérer le compte hotelier
  let user = await db.user.findUnique({ where: { email: 'hotel@feedvoice.fr' } })
  if (!user) {
    user = await db.user.create({
      data: {
        email: 'hotel@feedvoice.fr',
        passwordHash: hashPassword('Hotel2026@'),
        role: 'PRO',
        tenantType: 'hotel',
      },
    })
    console.log('✓ Compte hotelier créé : hotel@feedvoice.fr')
  } else {
    // S'assurer que le tenantType est bien "hotel"
    if (user.tenantType !== 'hotel') {
      await db.user.update({ where: { id: user.id }, data: { tenantType: 'hotel' } })
    }
    console.log('✓ Compte hotelier existe :', user.email)
  }
  const hotelId = user.id

  // 2. Créer ou récupérer le Pro
  let pro = await db.pro.findUnique({ where: { userId: user.id } })
  if (!pro) {
    pro = await db.pro.create({
      data: {
        userId: user.id,
        nomEtablissement: 'Hôtel Le Baobab',
        typeEtablissement: 'Hôtel',
        adresse: 'Route de la Corniche Est, Dakar',
        ville: 'Dakar',
        whatsapp: '+221770000111',
        email: 'hotel@feedvoice.fr',
        plan: 'premium',
        onboardingDone: true,
      },
    })
    console.log('✓ Pro créé :', pro.nomEtablissement)
  }

  // 3. Créer ou récupérer l'hôtel
  let hotel = await db.hotel.findFirst({ where: { hotelId } })
  if (!hotel) {
    hotel = await db.hotel.create({
      data: {
        hotelId,
        name: 'Hôtel Le Baobab',
        address: 'Route de la Corniche Est, Dakar',
        city: 'Dakar',
        lat: 14.6789,
        lng: -17.4380,
        phone: '+221338200000',
        whatsapp: '+221770000111',
        email: 'hotel@feedvoice.fr',
        logoUrl: '/uploads/hotel/logo-baobab.png',
        stars: 4,
        googleReviewUrl: 'https://www.google.com/maps/place/Hotel+Le+Baobac',
        emergencyPhone: '+221338200001',
        conciergePhone: '+221338200000',
        primaryColor: '#06B6D4',
        accentColor: '#F87171',
        qrTheme: 'mint',
        breakfastHours: '7h00 - 10h30',
        restaurantHours: '12h00 - 14h30 / 19h00 - 22h30',
        roomServiceHours: '6h00 - 23h00',
        barHours: '17h00 - 23h00',
        poolHours: '7h00 - 19h00',
        spaHours: '9h00 - 18h00 sur RDV',
        receptionHours: '24h/24',
      },
    })
    console.log('✓ Hôtel créé :', hotel.name)
  } else {
    // Met à jour les horaires si non renseignés
    if (!hotel.breakfastHours) {
      hotel = await db.hotel.update({
        where: { id: hotel.id },
        data: {
          breakfastHours: '7h00 - 10h30',
          restaurantHours: '12h00 - 14h30 / 19h00 - 22h30',
          roomServiceHours: '6h00 - 23h00',
          barHours: '17h00 - 23h00',
          poolHours: '7h00 - 19h00',
          spaHours: '9h00 - 18h00 sur RDV',
          receptionHours: '24h/24',
        },
      })
      console.log('✓ Horaires services ajoutés')
    }
    console.log('✓ Hôtel existe :', hotel.name)
  }

  // 4. Chambres (101-106)
  const existingRooms = await db.hotelLocation.count({ where: { hotelId, loc: 'room' } })
  if (existingRooms === 0) {
    const rooms = [
      { ref: '101', floor: 1, label: 'Chambre 101 — Standard', capacity: 2 },
      { ref: '102', floor: 1, label: 'Chambre 102 — Standard', capacity: 2 },
      { ref: '201', floor: 2, label: 'Chambre 201 — Supérieure', capacity: 2 },
      { ref: '202', floor: 2, label: 'Chambre 202 — Supérieure', capacity: 3 },
      { ref: '301', floor: 3, label: 'Chambre 301 — Suite Deluxe', capacity: 2 },
      { ref: '302', floor: 3, label: 'Chambre 302 — Suite Deluxe', capacity: 2, guestName: 'M. Dupont', guestPhone: '+221778001234' },
    ]
    for (const r of rooms) {
      await db.hotelLocation.create({
        data: { hotelId, qrToken: genQrToken('room'), loc: 'room', ref: r.ref, label: r.label, floor: r.floor, capacity: r.capacity, guestName: r.guestName || null, guestPhone: r.guestPhone || null, status: r.guestName ? 'occupied' : 'vacant' },
      })
    }
    console.log(`✓ ${rooms.length} chambres créées`)
  } else {
    console.log(`✓ ${existingRooms} chambre(s) existe(nt) déjà`)
  }

  // 5. Tables restaurant (T1-T8)
  const existingTables = await db.hotelLocation.count({ where: { hotelId, loc: 'restaurant' } })
  if (existingTables === 0) {
    const tables = [
      { ref: 'T1', label: 'Table 1 — Terrasse', capacity: 2 },
      { ref: 'T2', label: 'Table 2 — Terrasse', capacity: 4 },
      { ref: 'T3', label: 'Table 3 — Salle', capacity: 2 },
      { ref: 'T4', label: 'Table 4 — Salle', capacity: 4 },
      { ref: 'T5', label: 'Table 5 — Salle', capacity: 6 },
      { ref: 'T6', label: 'Table 6 — Fenêtre', capacity: 2 },
      { ref: 'T7', label: 'Table 7 — Fenêtre', capacity: 4 },
      { ref: 'T8', label: 'Table 8 — Coin VIP', capacity: 8 },
    ]
    for (const t of tables) {
      await db.hotelLocation.create({
        data: { hotelId, qrToken: genQrToken('table'), loc: 'restaurant', ref: t.ref, label: t.label, capacity: t.capacity, status: 'active' },
      })
    }
    console.log(`✓ ${tables.length} tables restaurant créées`)
  } else {
    console.log(`✓ ${existingTables} table(s) restaurant existe(nt) déjà`)
  }

  // 6. Transats bar piscine (P1-P4)
  const existingPool = await db.hotelLocation.count({ where: { hotelId, loc: 'pool' } })
  if (existingPool === 0) {
    const pools = [
      { ref: 'P1', label: 'Transat 1 — Piscine' },
      { ref: 'P2', label: 'Transat 2 — Piscine' },
      { ref: 'P3', label: 'Transat 3 — Piscine' },
      { ref: 'P4', label: 'Transat 4 — Piscine' },
    ]
    for (const p of pools) {
      await db.hotelLocation.create({
        data: { hotelId, qrToken: genQrToken('pool'), loc: 'pool', ref: p.ref, label: p.label, status: 'active' },
      })
    }
    console.log(`✓ ${pools.length} transats piscine créés`)
  } else {
    console.log(`✓ ${existingPool} transat(s) piscine existe(nt) déjà`)
  }

  // 6b. QR Hôtel — Accueil Visiteurs (location type 'visitor')
  const existingVisitor = await db.hotelLocation.count({ where: { hotelId, loc: 'visitor' } })
  if (existingVisitor === 0) {
    await db.hotelLocation.create({
      data: { hotelId, qrToken: genQrToken('visitor'), loc: 'visitor', ref: 'ACCUEIL', label: 'Accueil visiteurs', status: 'active' },
    })
    console.log('✓ QR Hôtel (Accueil Visiteurs) créé')
  } else {
    console.log('✓ QR Hôtel (Accueil Visiteurs) existe déjà')
  }

  // 6c. Rubriques visiteur (contenu de la page Accueil Visiteurs)
  const existingSections = await db.hotelInfoSection.count({ where: { hotelId } })
  if (existingSections === 0) {
    const U = (id) => `https://images.unsplash.com/${id}?w=400&h=400&fit=crop`
    const sections = [
      // Restaurant & Gastronomie
      { category: 'restaurant', title: 'Restaurant principal', body: 'Cuisine sénégalaise et internationale — buffet varié et carte à la journée.', schedule: '12h00 - 14h30 / 19h00 - 22h30', floorHint: 'Rez-de-chaussée, aile est', image: U('photo-1414235077428-338989a2e8c0'), sortOrder: 1 },
      { category: 'restaurant', title: 'Petit-déjeuner', body: 'Buffet complet : viennoiseries, fruits frais, œufs, jus locaux (bissap, gingembre).', schedule: '7h00 - 10h30', price: 'Inclus', floorHint: 'Rez-de-chaussée', image: U('photo-1533089860892-a7c6f0a88666'), sortOrder: 2 },
      { category: 'restaurant', title: 'Bar & cocktails', body: 'Cocktails signature, rhums arrangés et tapas au bord de la piscine.', schedule: '17h00 - 23h00', floorHint: 'Rez-de-chaussée, piscine', image: U('photo-1514362545857-3bc16c4c7d1b'), sortOrder: 3 },
      // Piscine & Détente
      { category: 'pool', title: 'Accès piscine', body: 'Piscine extérieure avec transats et parasols — serviettes fournies.', schedule: '7h00 - 19h00', price: 'Gratuit résidents', floorHint: 'Aile ouest', image: U('photo-1571896349842-33c89424de2d'), sortOrder: 1 },
      { category: 'pool', title: 'Pool bar', body: 'Boissons fraîches, cocktails et snacks servis sur votre transat.', schedule: '10h00 - 19h00', floorHint: 'Bord de piscine', image: U('photo-1536935338788-846bb9981813'), sortOrder: 2 },
      // Spa & Bien-être
      { category: 'spa', title: 'Massages & soins', body: 'Massages relaxants, soins du visage et gommages — sur rendez-vous.', schedule: '9h00 - 18h00 sur RDV', price: 'À partir de 15 000 FCFA', floorHint: '1er étage, aile sud', image: U('photo-1544161515-4ab6ce6db874'), sortOrder: 1 },
      { category: 'spa', title: 'Hammam & salon de beauté', body: 'Hammam traditionnel, coiffure et manucure.', schedule: '9h00 - 18h00', floorHint: '1er étage, aile sud', image: U('photo-1540555700478-4be289fbecef'), sortOrder: 2 },
      // Sport & Loisirs
      { category: 'sport', title: 'Salle de sport', body: 'Cardio, musculation et espace étirements — accès libre.', schedule: '6h00 - 22h00', price: 'Gratuit', floorHint: '2e étage', image: U('photo-1571902943202-507ec2618e8f'), sortOrder: 1 },
      { category: 'sport', title: 'Tennis & activités', body: 'Terrain de tennis, ping-pong et animations en soirée.', schedule: '8h00 - 20h00', price: '10 000 FCFA / heure', floorHint: 'Jardin, derrière la piscine', image: U('photo-1554068865-24cecd4e34b8'), sortOrder: 2 },
      // Événements & Réceptions
      { category: 'events', title: 'Salles de conférence', body: '3 salles modulables de 20 à 250 places — équipement audiovisuel complet.', schedule: 'Sur réservation', floorHint: 'RDC et 1er étage', image: U('photo-1517502884422-41eaead166d4'), sortOrder: 1 },
      { category: 'events', title: 'Mariages & réceptions', body: 'Organisation de mariages, anniversaires et séminaires — devis sur mesure.', schedule: 'Sur devis', floorHint: 'Jardin & salle de réception', image: U('photo-1519671482749-fd09be7ccebf'), sortOrder: 2 },
      // Autres services
      { category: 'services', title: 'Parking & navette', body: 'Parking gratuit surveillé 24h/24 et navette aéroport sur réservation.', schedule: '24h/24', price: 'Navette : 15 000 FCFA', floorHint: 'Entrée principale', image: U('photo-1590674899484-d5640e854abe'), sortOrder: 1 },
      { category: 'services', title: 'Conciergerie & excursions', body: 'Location de voiture, excursions (Lac Rose, Gorée…) et services de conciergerie.', schedule: '7h00 - 22h00', floorHint: 'Réception', image: U('photo-1533613220915-609f661a6fe1'), sortOrder: 2 },
    ]
    for (const s of sections) {
      await db.hotelInfoSection.create({ data: { hotelId, ...s } })
    }
    console.log(`✓ ${sections.length} rubriques visiteur créées`)
  } else {
    console.log(`✓ ${existingSections} rubrique(s) visiteur existe(nt) déjà`)
  }

  // 7. Menu items (15 plats)
  const existingMenu = await db.hotelMenuItem.count({ where: { hotelId } })
  if (existingMenu === 0) {
    const menu = [
      // Breakfast
      { name: 'Petit-déjeuner continental', category: 'breakfast', price: 4500, priceLabel: '4 500 FCFA', availableAt: 'room,restaurant', prepTime: 10, isFeatured: true, description: 'Croissant, pain, beurre, confiture, jus, café/thé' },
      { name: 'Petit-déjeuner sénégalais', category: 'breakfast', price: 3500, priceLabel: '3 500 FCFA', availableAt: 'room,restaurant', prepTime: 12, description: 'Ndambé, pain, lait caillé, bissap' },
      // Starters
      { name: 'Salade niçoise', category: 'starter', price: 3500, priceLabel: '3 500 FCFA', availableAt: 'restaurant,pool', prepTime: 8, description: 'Thon, œuf, olives, haricots verts' },
      { name: 'Avocat aux crevettes', category: 'starter', price: 5000, priceLabel: '5 000 FCFA', availableAt: 'restaurant,pool', prepTime: 10, isFeatured: true, description: 'Avocat, crevettes, sauce cocktail' },
      // Mains
      { name: 'Thieboudienne poisson (thiof)', category: 'main', price: 6500, priceLabel: '6 500 FCFA', availableAt: 'room,restaurant,pool', prepTime: 25, isFeatured: true, description: 'Riz au poisson, légumes, poisson thiof' },
      { name: 'Yassa poulet', category: 'main', price: 5500, priceLabel: '5 500 FCFA', availableAt: 'room,restaurant,pool', prepTime: 20, description: 'Poulet mariné, oignons, riz blanc' },
      { name: 'Mafé viande', category: 'main', price: 5500, priceLabel: '5 500 FCFA', availableAt: 'room,restaurant,pool', prepTime: 20, description: 'Viande, sauce arachide, riz' },
      { name: 'Poulet braisé', category: 'main', price: 6000, priceLabel: '6 000 FCFA', availableAt: 'room,restaurant,pool', prepTime: 22, description: 'Poulet braisé, alloco, salade' },
      { name: 'Filet de boeuf', category: 'main', price: 12000, priceLabel: '12 000 FCFA', availableAt: 'restaurant', prepTime: 25, isFeatured: true, description: 'Filet, sauce au poivre, frites' },
      // Desserts
      { name: 'Thiakry', category: 'dessert', price: 2500, priceLabel: '2 500 FCFA', availableAt: 'room,restaurant,pool', prepTime: 5, description: 'Mil, lait, sucre, vanille' },
      { name: 'Salade de fruits', category: 'dessert', price: 3000, priceLabel: '3 000 FCFA', availableAt: 'room,restaurant,pool', prepTime: 5, description: 'Fruits de saison, miel' },
      // Drinks
      { name: 'Jus de bissap', category: 'drink', price: 1500, priceLabel: '1 500 FCFA', availableAt: 'room,restaurant,pool,bar', prepTime: 3, description: 'Hibiscus frais' },
      { name: 'Eau minérale', category: 'drink', price: 1000, priceLabel: '1 000 FCFA', availableAt: 'room,restaurant,pool,bar', prepTime: 1, description: '50cl' },
      // Cocktails
      { name: 'Mojito', category: 'cocktail', price: 4500, priceLabel: '4 500 FCFA', availableAt: 'pool,bar', prepTime: 5, isFeatured: true, description: 'Rhum, menthe, citron vert, soda' },
      { name: 'Cocktail Safari', category: 'cocktail', price: 5500, priceLabel: '5 500 FCFA', availableAt: 'pool,bar', prepTime: 6, isFeatured: true, description: 'Rhum, jus de fruit, sirop' },
    ]
    for (const m of menu) {
      await db.hotelMenuItem.create({
        data: { hotelId, ...m, sortOrder: 0 },
      })
    }
    console.log(`✓ ${menu.length} menu items créés`)
  } else {
    console.log(`✓ ${existingMenu} menu item(s) existe(nt) déjà`)
  }

  // 8. Lieux touristiques (6 lieux Dakar) + 4 partenaires locaux
  //    (Concierge Local Partenaire & Bons Plans — isPartner + perk)
  const existingPlaces = await db.hotelTouristPlace.count({ where: { hotelId } })
  if (existingPlaces === 0) {
    const places = [
      { name: 'Île de Gorée', category: 'culture', description: 'Site UNESCO, Maison des Esclaves', lat: 14.6667, lng: -17.3833, distance: '30 min (ferry)', isFeatured: true, sortOrder: 1 },
      { name: 'African Renaissance Monument', category: 'monument', description: "Plus grande statue d'Afrique (52m)", lat: 14.7194, lng: -17.4953, distance: '5 km', isFeatured: true, sortOrder: 2 },
      { name: 'Plage de Yoff', category: 'beach', description: 'Plage de sable fin, idéal pour le surf', lat: 14.7467, lng: -17.3708, distance: '8 km', sortOrder: 3 },
      { name: 'Marché Sandaga', category: 'shopping', description: 'Grand marché central de Dakar', lat: 14.6655, lng: -17.4366, distance: '2 km', sortOrder: 4 },
      { name: 'Musée Théodore Monod', category: 'culture', description: 'Art et culture ouest-africaine', lat: 14.6710, lng: -17.4409, distance: '1.5 km', sortOrder: 5 },
      { name: 'Corniche Est', category: 'nature', description: 'Promenade le long de la côte', lat: 14.6789, lng: -17.4380, distance: '0 km (hôtel)', sortOrder: 6 },
      // --- Partenaires commerciaux (« Recommandé par l'hôtel » + avantage client) ---
      { name: 'Restaurant Chez Anta', category: 'gastronomy', description: 'Cuisine sénégalaise authentique, produits frais du marché', address: '12 Rue Jules Ferry, Dakar', lat: 14.6645, lng: -17.4352, distance: '600 m', walkingTime: '8 min', rating: 4.8, reviewsCount: 34, isPartner: true, partnerType: 'restaurant', partnerPerk: '-10% sur la carte (midi)', partnerUrl: 'https://chezanta.example.com', isFeatured: true, sortOrder: 10 },
      { name: 'Baol Taxi — Transferts', category: 'other', description: 'Transferts aéroport et excursions, chauffeurs partenaires de l\'hôtel', address: 'Aéroport Blaise Diagne / Dakar', lat: 14.6708, lng: -17.4381, distance: '50 km', rating: 4.7, reviewsCount: 58, isPartner: true, partnerType: 'transport', partnerPerk: 'Navette aéroport prioritaire', partnerUrl: 'https://baoltaxi.example.com', sortOrder: 11 },
      { name: 'Dakar Surf School', category: 'nature', description: 'Cours de surf et location de planches à Yoff', address: 'Plage de Yoff', lat: 14.7467, lng: -17.3708, distance: '8 km', walkingTime: '25 min', rating: 4.9, reviewsCount: 21, isPartner: true, partnerType: 'activity', partnerPerk: '1 cours offert dès 3 réservés', partnerUrl: 'https://dakarsurf.example.com', sortOrder: 12 },
      { name: 'Spa Le Baobab Zen', category: 'other', description: 'Massage, hammam et soins du visage à 2 pas de l\'hôtel', address: 'Corniche Est, Dakar', lat: 14.6795, lng: -17.4375, distance: '300 m', walkingTime: '4 min', rating: 4.6, reviewsCount: 17, isPartner: true, partnerType: 'wellness', partnerPerk: 'Cocktail détox offert', partnerUrl: 'https://baobabzen.example.com', sortOrder: 13 },
    ]
    for (const p of places) {
      await db.hotelTouristPlace.create({ data: { hotelId, ...p } })
    }
    console.log(`✓ ${places.length} lieux touristiques (dont 4 partenaires) créés`)
  } else {
    console.log(`✓ ${existingPlaces} lieu(x) touristique(s) existe(nt) déjà`)
  }

  // 9. Staff
  const existingStaff = await db.hotelStaff.count({ where: { hotelId } })
  if (existingStaff === 0) {
    const staff = [
      { name: 'Aminata Diop', role: 'receptionist', phone: '+221770001001' },
      { name: 'Moussa Fall', role: 'server', phone: '+221770001002' },
      { name: 'Cheikh Ndiaye', role: 'barman', phone: '+221770001003' },
      { name: 'Fatou Sarr', role: 'housekeeping', phone: '+221770001004' },
    ]
    for (const s of staff) {
      await db.hotelStaff.create({ data: { hotelId, ...s } })
    }
    console.log(`✓ ${staff.length} staff créés`)
  } else {
    console.log(`✓ ${existingStaff} staff existe(nt) déjà`)
  }

  // 10. Commandes de démo (3)
  // Recherche d'emplacements hoistée (utilisée aussi par feedback / conciergerie)
  const loc302 = await db.hotelLocation.findFirst({ where: { hotelId, loc: 'room', ref: '302' } })
  const existingOrders = await db.hotelOrder.count({ where: { hotelId } })
  if (existingOrders === 0) {
    const locT5 = await db.hotelLocation.findFirst({ where: { hotelId, loc: 'restaurant', ref: 'T5' } })
    const locP2 = await db.hotelLocation.findFirst({ where: { hotelId, loc: 'pool', ref: 'P2' } })
    if (loc302) {
      await db.hotelOrder.create({
        data: { hotelId, locationId: loc302.id, qrToken: loc302.qrToken, orderRef: 'CMD-000001', loc: 'room', locRef: '302', guestName: 'M. Dupont', guestPhone: '+221778001234', items: JSON.stringify([{ itemId: 'demo', name: 'Thieboudienne poisson', price: 6500, qty: 1 }, { itemId: 'demo2', name: 'Jus de bissap', price: 1500, qty: 2 }]), total: 9500, paymentMode: 'room', status: 'preparing' },
      })
    }
    if (locT5) {
      await db.hotelOrder.create({
        data: { hotelId, locationId: locT5.id, qrToken: locT5.qrToken, orderRef: 'CMD-000002', loc: 'restaurant', locRef: 'T5', guestName: 'Mme Martin', items: JSON.stringify([{ itemId: 'demo', name: 'Yassa poulet', price: 5500, qty: 2 }]), total: 11000, paymentMode: 'onsite', status: 'pending' },
      })
    }
    if (locP2) {
      await db.hotelOrder.create({
        data: { hotelId, locationId: locP2.id, qrToken: locP2.qrToken, orderRef: 'CMD-000003', loc: 'pool', locRef: 'P2', guestName: 'M. Sow', items: JSON.stringify([{ itemId: 'demo', name: 'Mojito', price: 4500, qty: 2 }]), total: 9000, paymentMode: 'onsite', status: 'ready' },
      })
    }
    console.log('✓ 3 commandes de démo créées')
  } else {
    console.log(`✓ ${existingOrders} commande(s) existe(nt) déjà`)
  }

  // 11. Demandes de service (housekeeping, spa, restaurant)
  const existingRequests = await db.hotelServiceRequest.count({ where: { hotelId } })
  if (existingRequests === 0) {
    await db.hotelServiceRequest.create({ data: { hotelId, requestRef: 'DEM-000001', type: 'housekeeping', loc: 'room', locRef: '302', guestName: 'M. Dupont', details: 'Ménage complet + serviettes supplémentaires', preferredTime: '14h00', status: 'pending' } })
    await db.hotelServiceRequest.create({ data: { hotelId, requestRef: 'DEM-000002', type: 'spa', loc: 'room', locRef: '301', guestName: 'Mme Martin', details: 'Massage relaxant 60min', preferredTime: '16h30', status: 'in_progress' } })
    await db.hotelServiceRequest.create({ data: { hotelId, requestRef: 'DEM-000003', type: 'restaurant_booking', loc: 'room', locRef: '302', guestName: 'M. Dupont', details: 'Table pour 2, 19h30', preferredTime: '19h30', status: 'pending' } })
    await db.hotelServiceRequest.create({ data: { hotelId, requestRef: 'DEM-000004', type: 'wakeup', loc: 'room', locRef: '201', guestName: 'M. Sarr', details: 'Réveil 6h00', preferredTime: '06h00', status: 'resolved' } })
    console.log('✓ 4 demandes de service créées')
  } else {
    console.log(`✓ ${existingRequests} demande(s) existe(nt) déjà`)
  }

  // 12. Incidents
  const existingIncidents = await db.hotelIncident.count({ where: { hotelId } })
  if (existingIncidents === 0) {
    await db.hotelIncident.create({ data: { hotelId, incidentRef: 'INC-000001', type: 'maintenance', loc: 'room', locRef: '102', guestName: 'M. Fall', description: 'Climatisation en panne', status: 'in_progress' } })
    await db.hotelIncident.create({ data: { hotelId, incidentRef: 'INC-000002', type: 'cleanliness', loc: 'restaurant', locRef: 'T3', description: 'Table non nettoyée', status: 'resolved', resolvedAt: new Date() } })
    console.log('✓ 2 incidents créés')
  } else {
    console.log(`✓ ${existingIncidents} incident(s) existe(nt) déjà`)
  }

  // 13. Feedback (avis clients)
  const existingFeedback = await db.hotelFeedback.count({ where: { hotelId } })
  if (existingFeedback === 0) {
    await db.hotelFeedback.create({ data: { hotelId, qrToken: loc302?.qrToken, guestName: 'M. Dupont', roomNumber: '302', stars: 5, tags: JSON.stringify(['clean', 'friendly', 'breakfast']), comment: 'Séjour excellent, personnel au top!', googleReviewSubmitted: true } })
    await db.hotelFeedback.create({ data: { hotelId, guestName: 'Mme Martin', roomNumber: '301', stars: 4, tags: JSON.stringify(['comfortable', 'location']), comment: 'Très bon hôtel, bien situé.' } })
    await db.hotelFeedback.create({ data: { hotelId, guestName: 'M. Sarr', roomNumber: '201', stars: 3, tags: JSON.stringify(['slow_service']), comment: 'Service un peu lent au restaurant.' } })
    await db.hotelFeedback.create({ data: { hotelId, guestName: 'Anonyme', stars: 5, tags: JSON.stringify(['clean', 'quiet']), comment: 'Parfait!' } })
    console.log('✓ 4 avis clients créés')
  } else {
    console.log(`✓ ${existingFeedback} avis existe(nt) déjà`)
  }

  // 14. Réservations spa
  const existingSpa = await db.hotelSpaBooking.count({ where: { hotelId } })
  if (existingSpa === 0) {
    await db.hotelSpaBooking.create({ data: { hotelId, bookingRef: 'SPA-000001', guestName: 'Mme Martin', roomNumber: '301', treatment: 'Massage relaxant', duration: 60, price: 25000, preferredDate: '2026-12-15', preferredTime: '16h30', status: 'confirmed' } })
    await db.hotelSpaBooking.create({ data: { hotelId, bookingRef: 'SPA-000002', guestName: 'M. Dupont', roomNumber: '302', treatment: 'Hammam', duration: 30, price: 10000, preferredDate: '2026-12-16', preferredTime: '10h00', status: 'pending' } })
    console.log('✓ 2 réservations spa créées')
  } else {
    console.log(`✓ ${existingSpa} réservation(s) spa existe(nt) déjà`)
  }

  // 15. Messages conciergerie
  const existingMsgs = await db.hotelConciergeMessage.count({ where: { hotelId } })
  if (existingMsgs === 0) {
    await db.hotelConciergeMessage.create({ data: { hotelId, qrToken: loc302?.qrToken, guestName: 'M. Dupont', message: 'Bonjour, pourriez-vous organiser un taxi pour 8h demain ?', sender: 'guest' } })
    await db.hotelConciergeMessage.create({ data: { hotelId, guestName: 'Réception', message: 'Bien sûr M. Dupont, taxi réservé pour 8h00.', sender: 'staff', staffName: 'Aminata Diop', read: true } })
    await db.hotelConciergeMessage.create({ data: { hotelId, guestName: 'Mme Martin', message: 'Y a-t-il un service de pressing ?', sender: 'guest' } })
    console.log('✓ 3 messages conciergerie créés')
  } else {
    console.log(`✓ ${existingMsgs} message(s) conciergerie existe(nt) déjà`)
  }

  // 16. Minibar en chambre (Consommations Sans Friction)
  const existingMinibar = await db.hotelMinibarItem.count({ where: { hotelId } })
  if (existingMinibar === 0) {
    const minibar = [
      { name: 'Eau minérale 50cl', category: 'drink', price: 1000, sortOrder: 1, description: 'Bouteille 50cl — réassort quotidien gratuit' },
      { name: 'Jus de bissap', category: 'drink', price: 1500, sortOrder: 2, description: 'Hibiscus frais maison, 33cl' },
      { name: 'Coca-Cola 33cl', category: 'drink', price: 1500, sortOrder: 3 },
      { name: 'Bière Gazelle', category: 'alcohol', price: 2500, sortOrder: 4, description: 'Bière locale, servie fraîche' },
      { name: 'Vin rouge (verre)', category: 'alcohol', price: 3500, sortOrder: 5 },
      { name: 'Cookies artisanaux', category: 'snack', price: 2000, sortOrder: 6, description: 'Chocolat noir — pâtisserie de la maison' },
      { name: 'Cacahuètes grillées', category: 'snack', price: 1000, sortOrder: 7 },
      { name: 'Kit dentaire', category: 'care', price: 0, sortOrder: 8, description: 'Gratuit — brosse + dentifrice' },
      { name: 'Nécessaire de couture', category: 'care', price: 0, sortOrder: 9, description: 'Gratuit — sur simple demande' },
    ]
    for (const m of minibar) {
      await db.hotelMinibarItem.create({ data: { hotelId, ...m } })
    }
    console.log(`✓ ${minibar.length} produits minibar créés`)
  } else {
    console.log(`✓ ${existingMinibar} produit(s) minibar existe(nt) déjà`)
  }

  // --- Événements de l'hôtel ---
  const existingEvents = await db.hotelEvent.count({ where: { hotelId } })
  if (existingEvents === 0) {
    const now = new Date()
    const addDays = (d, h = 19, min = 0) => {
      const dt = new Date(now.getTime() + d * 86400000)
      dt.setHours(h, min, 0, 0)
      return dt
    }
    const events = [
      { title: 'Soirée Sénégalaise', description: 'Buffet traditionnel + musique live. Yassa, thieboudienne, mafé.', emoji: '🥁', category: 'party', location: 'Restaurant', eventDate: addDays(1), durationMin: 180, price: 15000, capacity: 60 },
      { title: 'Concert Jazz au Bar', description: 'Trio jazz acoustique. Cocktail de bienvenue offert.', emoji: '🎷', category: 'concert', location: 'Bar', eventDate: addDays(2), durationMin: 120, price: 0, capacity: 40 },
      { title: 'Yoga au Lever du Soleil', description: 'Séance de yoga douce au bord de la piscine. Tapis fournis.', emoji: '🧘', category: 'wellness', location: 'Piscine', eventDate: addDays(3, 7, 0), durationMin: 60, price: 5000, capacity: 20 },
      { title: 'Dégustation de Vins', description: 'Découvrez 5 cépages africains commentés par notre sommelier.', emoji: '🍷', category: 'tasting', location: 'Salle de conf', eventDate: addDays(4), durationMin: 90, price: 20000, capacity: 25 },
    ]
    for (const ev of events) {
      await db.hotelEvent.create({ data: { hotelId, ...ev } })
    }
    console.log(`✓ ${events.length} événements créés`)
  } else {
    console.log(`✓ ${existingEvents} événement(s) existe(nt) déjà`)
  }

  console.log('✅ Seed HotelHub terminé')
}

main()
  .then(() => db.$disconnect())
  .catch((e) => {
    console.error('⚠️  Seed HotelHub (non bloquant):', e.message)
    db.$disconnect()
  })
