/**
 * hotel-images.ts — Catalogue d'images réelles (Unsplash) pour HotelHub.
 * ------------------------------------------------------------
 * Toutes les icônes / émojis des services et produits sont remplacés
 * par de VRAIES PHOTOS haute qualité (Unsplash, gratuites).
 *
 * Chaque entrée est une CHAÎNE DE SECOURS (fallback chain) : la première
 * image qui se charge est affichée (SmartImg dans hotel-scan-view).
 * Cela garantit qu'aucune image cassée n'apparaît jamais à l'écran.
 *
 * Paramètres Unsplash : w=800, q=80, auto=format → grande qualité.
 */

const U = (id: string, w = 800, h?: number) =>
  `https://images.unsplash.com/${id}?w=${w}${h ? `&h=${h}` : ''}&q=80&auto=format&fit=crop`

/* ─── Images héros par lieu (room / restaurant / pool / bar / spa) ────────── */

export const HERO_IMAGES: Record<string, string[]> = {
  room: [U('photo-1611892440504-42a792e24d32', 1200, 700), U('photo-1631049307264-da0ec9d70304', 1200, 700)],
  restaurant: [U('photo-1414235077428-338989a2e8c0', 1200, 700), U('photo-1517248135467-4c7edcad34c4', 1200, 700)],
  pool: [U('photo-1566073771259-6a8506099945', 1200, 700), U('photo-1571896349842-33c89424de2d', 1200, 700)],
  bar: [U('photo-1514362545857-3bc16c4c7d1b', 1200, 700), U('photo-1551538827-9c037cb4f32a', 1200, 700)],
  spa: [U('photo-1544161515-4ab6ce6db874', 1200, 700), U('photo-1540555700478-4be289fbecef', 1200, 700)],
}

/** Image héros par défaut (hôtel). */
export const HERO_HOTEL = [U('photo-1566073771259-6a8506099945', 1200, 700), U('photo-1540541338287-41700207dee6', 1200, 700)]

/* ─── Plats du menu : correspondance par nom puis par catégorie ───────────── */

/** Recettes nom → photo (mots-clés insensibles à la casse/accents). */
const DISH_NAME_MATCHES: Array<{ keys: string[]; id: string }> = [
  // Cuisine sénégalaise / africaine
  { keys: ['thie', 'ceeb', 'thiep', 'riz au poisson', 'thieboudienne'], id: 'photo-1547592180-85f173990554' },
  { keys: ['yassa', 'yasa'], id: 'photo-1544025162-d76694265947' },
  { keys: ['mafe', 'mafé', 'autre dibi'], id: 'photo-1585937421612-70a008356fbe' },
  { keys: ['pastel'], id: 'photo-1601050690597-df0568f70950' },
  { keys: ['dibi', 'braisé', 'grillade', 'grille'], id: 'photo-1544025162-d76694265947' },
  { keys: ['bissap'], id: 'photo-1600271886742-f049cd451bba' },
  { keys: ['gingembre', 'gnamakou'], id: 'photo-1600271886742-f049cd451bba' },
  // Occidental / international
  { keys: ['burger', 'hamburger', 'cheeseburger'], id: 'photo-1568901346375-23c9450c58cd' },
  { keys: ['pizza'], id: 'photo-1513104890138-7c749659a591' },
  { keys: ['sandwich', 'club', 'wrap', 'shawarma', 'kebab'], id: 'photo-1509722747041-616f39b57569' },
  { keys: ['salade', 'salad'], id: 'photo-1546069901-ba9599a7e63c' },
  { keys: ['brochette', 'broch', 'skewer'], id: 'photo-1555939594-58d7cb561ad1' },
  { keys: ['poulet', 'chicken'], id: 'photo-1544025162-d76694265947' },
  { keys: ['poisson', 'fish'], id: 'photo-1544025162-d76694265947' },
  { keys: ['steak', 'boeuf', 'bœuf', 'beef'], id: 'photo-1544025162-d76694265947' },
  { keys: ['pates', 'pâtes', 'pasta', 'spaghetti'], id: 'photo-1621996346565-e3dbc646d9a9' },
  { keys: ['riz', 'rice'], id: 'photo-1547592180-85f173990554' },
  { keys: ['soupe', 'soup'], id: 'photo-1547592166-23ac45744acd' },
  // Petit-déjeuner / viennoiserie
  { keys: ['croissant', 'viennoiserie', 'pain chocolat'], id: 'photo-1555507036-ab1f4038808a' },
  { keys: ['pain', 'bread'], id: 'photo-1509440159596-0249088772ff' },
  { keys: ['crêpe', 'crepe', 'pancake', 'gaufre', 'waffle'], id: 'photo-1567620905732-2d1ec7ab7445' },
  { keys: ['omelette', 'oeuf', 'œuf', 'egg'], id: 'photo-1510693206972-df098062cb71' },
  { keys: ['avocat', 'toast'], id: 'photo-1482049016688-2d3e1b311543' },
  { keys: ['fruit'], id: 'photo-1490474418585-ba9bad8fd0ea' },
  // Desserts
  { keys: ['dessert', 'gateau', 'gâteau', 'cake', 'tiramisu'], id: 'photo-1551024506-0bccd828d307' },
  { keys: ['glace', 'ice', 'sundae'], id: 'photo-1563805042-7684c019e1cb' },
  { keys: ['fruit rouge', 'berry', 'tarte'], id: 'photo-1541783245831-57d6fb0926d3' },
  // Boissons
  { keys: ['café', 'cafe', 'expresso', 'espresso', 'cappuccino'], id: 'photo-1509042239860-f550ce710b93' },
  { keys: ['thé', 'the ', 'tea', 'ataya', 'ouolong'], id: 'photo-1576092768241-dec231879fc3' },
  { keys: ['jus', 'juice', 'orange'], id: 'photo-1600271886742-f049cd451bba' },
  { keys: ['eau', 'water'], id: 'photo-1548839140-29a749e1cf4d' },
  { keys: ['vin', 'wine'], id: 'photo-1437418747212-8d9709afab22' },
  { keys: ['cocktail', 'mojito', 'pina', 'margarita'], id: 'photo-1551538827-9c037cb4f32a' },
  { keys: ['smoothie'], id: 'photo-1622597467836-f3285f2131b8' },
  { keys: ['limonade', 'lemonade', 'citron'], id: 'photo-1523677011781-c91d1bbe2f9e' },
  { keys: ['biere', 'bière', 'beer'], id: 'photo-1608270586620-248524c67de9' },
]

/** Photo par catégorie du menu (fallback si nom inconnu). */
const DISH_CATEGORY_IMAGES: Record<string, string[]> = {
  breakfast: [U('photo-1493770348161-369560ae357d'), U('photo-1567620905732-2d1ec7ab7445')],
  starter: [U('photo-1512621776951-a57141f2eefd'), U('photo-1546069901-ba9599a7e63c')],
  main: [U('photo-1544025162-d76694265947'), U('photo-1585937421612-70a008356fbe')],
  dessert: [U('photo-1551024506-0bccd828d307'), U('photo-1563805042-7684c019e1cb')],
  drink: [U('photo-1600271886742-f049cd451bba'), U('photo-1548839140-29a749e1cf4d')],
  cocktail: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  snack: [U('photo-1568901346375-23c9450c58cd'), U('photo-1509722747041-616f39b57569')],
}

/** Image générique nourriture (dernier recours). */
const DISH_FALLBACK = U('photo-1504674900247-0877df9cc836')

/** Retire accents + met en minuscule pour le matching par nom. */
function norm(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/**
 * Chaîne d'images pour un plat du menu.
 * Ordre : photo choisie par l'hôtelier → photo par nom du plat →
 * photo par catégorie → photo générique nourriture.
 */
export function dishImageSources(item: { name: string; category: string; photoUrl?: string | null }): string[] {
  const sources: string[] = []
  if (item.photoUrl) sources.push(item.photoUrl)

  const n = norm(item.name)
  for (const m of DISH_NAME_MATCHES) {
    if (m.keys.some((k) => n.includes(norm(k)))) {
      sources.push(U(m.id))
      break
    }
  }

  sources.push(...(DISH_CATEGORY_IMAGES[item.category] ?? []))
  sources.push(DISH_FALLBACK)
  return sources
}

/** Chaîne d'images pour une catégorie de menu (chips / onglets). */
export function categoryImageSources(category: string): string[] {
  return [...(DISH_CATEGORY_IMAGES[category] ?? []), DISH_FALLBACK]
}

/* ─── Minibar — images spécifiques par catégorie d'article ────────────────── */

/** Photos Unsplash dédiées aux articles du minibar (pas de plats). */
const MINIBAR_CATEGORY_IMAGES: Record<string, string[]> = {
  // Boissons non alcoolisées — eau, jus, soda
  drink: [
    U('photo-1548839140-29a749e1cf4d'), // bouteille d'eau
    U('photo-1600271886742-f049cd451bba'), // jus orange
    U('photo-1622597467836-f3285f2131b8'), // smoothie
    U('photo-1437418747212-8d9709afab22'), // boisson verre
  ],
  // Alcool — bière, vin, spiritueux
  alcohol: [
    U('photo-1608270586620-248524c67de9'), // bière
    U('photo-1510812431401-41d2bd2722f3'), // vin rouge verre
    U('photo-1569529465845-1b6eebac3a17'), // bouteille vin
    U('photo-1474540418867-9ad1d9c82c3a'), // spiritueux
  ],
  // Snacks — noix, chips, biscuits
  snack: [
    U('photo-1598103428210-1d0b2d1d3b1d'), // noix
    U('photo-1566478989037-eec170784d0b'), // chips
    U('photo-1558961363-fa8fdf82db35'), // biscuits/cookies
    U('photo-1598373182133-52452f7691ef'), // chocolat
  ],
  // Articles de courtoisie — kit de couture, brosse à dents, etc.
  care: [
    U('photo-1556228720-195a672e8a03'), // trousse de toilette
    U('photo-1584308669184-4b936aefefc3'), // brosse à dents
    U('photo-1631730486572-226d1f595b68'), // kit couture
    U('photo-1610557892470-55d9e80c0bce'), // savon/cosmétique
  ],
}

const MINIBAR_FALLBACK = U('photo-1548839140-29a749e1cf4d')

/**
 * Chaîne d'images pour un article du minibar.
 * Ordre : photo choisie par l'hôtelier (photoUrl) → image par catégorie
 * (drink / alcohol / snack / care) → image générique minibar.
 * N'utilise PAS dishImageSources : les photos de plats ne conviennent
 * pas aux articles de minibar (eau, bière, chips, kit de couture).
 */
export function minibarImageSources(item: { name: string; category: string; photoUrl?: string | null }): string[] {
  const sources: string[] = []
  if (item.photoUrl) sources.push(item.photoUrl)
  sources.push(...(MINIBAR_CATEGORY_IMAGES[item.category] ?? []))
  sources.push(MINIBAR_FALLBACK)
  return sources
}

/* ─── Images LOCALES fournies par l'hôtelier (upload) ─────────────────────── */
// Photos officielles de l'hôtel, servies en statique depuis /uploads/hotel/.
// Placées en TÊTE de chaque chaîne : si elles chargent, elles gagnent ;
// sinon SmartImg retombe automatiquement sur les photos Unsplash.

const LOCAL = (f: string) => `/uploads/hotel/${f}`

const IMG_ROOM_SERVICE = LOCAL('room-service.jpg')      // plateau repas en chambre
const IMG_MENAGE = LOCAL('menage.jpg')                  // gouvernante + serviettes
const IMG_CONCIERGERIE = LOCAL('conciergerie.jpg')      // plaque "CONCIERGE"
const IMG_MAINTENANCE = LOCAL('maintenance-hotel.jpg')  // maintenance technique
const IMG_VISITER = LOCAL('visiter-la-ville.webp')      // découverte de la ville
const IMG_NAVIGATION = LOCAL('navigation.webp')         // plan « Où suis-je ? » (fourni par l'hôtelier)
const IMG_AVIS = LOCAL('avis.png')                      // "Votre avis nous intéresse"

/* ─── Services de chambre (demandes) ──────────────────────────────────────── */

export const SERVICE_IMAGES: Record<string, string[]> = {
  housekeeping: [IMG_MENAGE, U('photo-1584622650111-993a426fbf0a'), U('photo-1618773928121-c32242e63f39')],
  spa: [U('photo-1544161515-4ab6ce6db874'), U('photo-1540555700478-4be289fbecef')],
  restaurant_booking: [U('photo-1414235077428-338989a2e8c0'), U('photo-1517248135467-4c7edcad34c4')],
  wakeup: [U('photo-1495364141860-b0d03eccd065'), U('photo-1611892440504-42a792e24d32')],
  laundry: [U('photo-1521651201144-634f700b36ef'), U('photo-1584622650111-993a426fbf0a')],
  concierge: [IMG_CONCIERGERIE, U('photo-1566073771259-6a8506099945'), U('photo-1540541338287-41700207dee6')],
  roomservice: [IMG_ROOM_SERVICE, U('photo-1484723091739-30a097e8f929'), U('photo-1504674900247-0877df9cc836')],
  transfer: [U('photo-1449965408869-eaa3f722e40d'), U('photo-1544620347-c4fd4a3d5957')],
}

/** Image générique service (hôtel). */
const SERVICE_FALLBACK = U('photo-1566073771259-6a8506099945')

export function serviceImageSources(id: string): string[] {
  return [...(SERVICE_IMAGES[id] ?? []), SERVICE_FALLBACK]
}

/* ─── Cartes de services du mode chambre (accueil) ────────────────────────── */

export const ROOM_CARD_IMAGES: Record<string, string[]> = {
  // Room Service — plateau repas en chambre
  menu: [IMG_ROOM_SERVICE, U('photo-1504674900247-0877df9cc836'), U('photo-1484723091739-30a097e8f929')],
  // Restaurant — réserver une table (salle élégante)
  restaurant: [U('photo-1414235077428-338989a2e8c0'), U('photo-1517248135467-4c7edcad34c4'), U('photo-1552566626-52f8b828add9')],
  // Ménage / Spa
  services: [IMG_MENAGE, U('photo-1544161515-4ab6ce6db874'), U('photo-1584622650111-993a426fbf0a')],
  // Conciergerie — réception / lobby
  concierge: [IMG_CONCIERGERIE, U('photo-1566073771259-6a8506099945'), U('photo-1540541338287-41700207dee6')],
  // Signaler un problème — maintenance technique
  incidents: [IMG_MAINTENANCE, U('photo-1512314889357-e157c22f938d'), U('photo-1540541338287-41700207dee6')],
  // Visiter la ville
  tourism: [IMG_VISITER, U('photo-1507525428034-b723cf961d3e'), U('photo-1549366021-9f761d450615')],
  // Avis vocal — message pour le prochain client
  capsule: [IMG_AVIS, U('photo-1516534775068-ba3e7458af70'), U('photo-1526045612212-70caf35c14df')],
  // Noter mon séjour
  feedback: [IMG_AVIS, U('photo-1520250497591-112f2f40a3f4'), U('photo-1540541338287-41700207dee6')],
  // Minibar en chambre — boissons fraîches (photo dédiée en tête)
  minibar: ['/uploads/hotel/minibar.jpg', U('photo-1548839140-29a749e1cf4d'), U('photo-1437418747212-8d9709afab22')],
  // Mon séjour — récapitulatif & suivi (carte d'accueil id='orders' + historique)
  orders: ['/uploads/hotel/sejour.jpg', U('photo-1611892440504-42a792e24d32'), U('photo-1631049307264-da0ec9d70304')],
  stay: ['/uploads/hotel/sejour.jpg', U('photo-1611892440504-42a792e24d32'), U('photo-1631049307264-da0ec9d70304')],
  // Où suis-je ? (Navigation) — plan fourni par l'hôtelier + boussole
  navigate: [IMG_NAVIGATION, '/uploads/hotel/navigation.jpg', U('photo-1469474968028-56623f02e42e'), U('photo-1566073771259-6a8506099945')],
  // Objets perdus — valise/papestock du voyageur (déclaration via QR)
  lostfound: [U('photo-1553062407-98eeb64c6a62'), U('photo-1566073771259-6a8506099945'), U('photo-1540541338287-41700207dee6')],
  // Événements de l'hôtel — soirées thème, concerts, yoga, dégustation
  events: [U('photo-1519671482749-fd09be7ccebf'), U('photo-1492684223066-81342ee5ff30'), U('photo-1530103862676-de8c9debad1d')],
}

export function roomCardImageSources(id: string): string[] {
  return [...(ROOM_CARD_IMAGES[id] ?? []), SERVICE_FALLBACK]
}

/* ─── Incidents ───────────────────────────────────────────────────────────── */

export const INCIDENT_IMAGES: Record<string, string[]> = {
  maintenance: [IMG_MAINTENANCE, U('photo-1504148455328-c376907d081c'), U('photo-1581092160562-40aa08e78837')],
  cleanliness: [IMG_MENAGE, U('photo-1584622650111-993a426fbf0a'), U('photo-1618773928121-c32242e63f39')],
  noise: [U('photo-1470225620780-dba8ba36b745'), U('photo-1459749411175-04bf5292ceea')],
  safety: [U('photo-1504328345606-18bbc8c9d7d1'), U('photo-1540541338287-41700207dee6')],
  other: [U('photo-1540541338287-41700207dee6'), U('photo-1566073771259-6a8506099945')],
}

export function incidentImageSources(id: string): string[] {
  return [...(INCIDENT_IMAGES[id] ?? []), SERVICE_FALLBACK]
}

/* ─── Tourisme (par catégorie + par nom de lieu) ──────────────────────────── */

const TOURISM_NAME_MATCHES: Array<{ keys: string[]; id: string }> = [
  { keys: ['gore', 'gorée', 'ile', 'île'], id: 'photo-1507525428034-b723cf961d3e' },
  { keys: ['renaissance', 'monument'], id: 'photo-1549366021-9f761d450615' },
  { keys: ['marche', 'marché', 'market', 'soumbédioune', 'sandaga'], id: 'photo-1488459716781-31db52582fe9' },
  { keys: ['musee', 'musée', 'museum'], id: 'photo-1518998053901-5348d3961a04' },
  { keys: ['plage', 'beach', 'ngor', 'yoff'], id: 'photo-1507525428034-b723cf961d3e' },
  { keys: ['restaurant', 'gastro'], id: 'photo-1414235077428-338989a2e8c0' },
  { keys: ['parc', 'park', 'nature'], id: 'photo-1441974231531-c6227db76b6e' },
]

const TOURISM_CATEGORY_IMAGES: Record<string, string[]> = {
  culture: [U('photo-1518998053901-5348d3961a04'), U('photo-1503152394-c571994fd383')],
  gastronomy: [U('photo-1414235077428-338989a2e8c0'), U('photo-1414235077428-338989a2e8c0')],
  shopping: [U('photo-1488459716781-31db52582fe9'), U('photo-1483985988355-763728e1935b')],
  nightlife: [U('photo-1492684223066-81342ee5ff30'), U('photo-1470337458703-46ad1756a187')],
  nature: [U('photo-1441974231531-c6227db76b6e'), U('photo-1549366021-9f761d450615')],
  beach: [U('photo-1507525428034-b723cf961d3e'), U('photo-1540541338287-41700207dee6')],
  monument: [U('photo-1549366021-9f761d450615'), U('photo-1564760055775-d63b17a55c44')],
  other: [U('photo-1469854523086-cc02fe5d8800'), U('photo-1488646953014-85cb44e25828')],
}

const TOURISM_FALLBACK = U('photo-1488646953014-85cb44e25828')

export function tourismImageSources(place: { name: string; category: string; photoUrl?: string | null }): string[] {
  const sources: string[] = []
  if (place.photoUrl) sources.push(place.photoUrl)
  const n = norm(place.name)
  for (const m of TOURISM_NAME_MATCHES) {
    if (m.keys.some((k) => n.includes(norm(k)))) {
      sources.push(U(m.id))
      break
    }
  }
  sources.push(...(TOURISM_CATEGORY_IMAGES[place.category] ?? []))
  sources.push(TOURISM_FALLBACK)
  return sources
}

/* ─── Images pour le dashboard hôtelier ───────────────────────────────────── */

/** Bandeau HotelHub (sidebar). */
export const HOTELHUB_LOGO = U('photo-1566073771259-6a8506099945', 200, 200)

/** Vignette par défaut pour un plat sans photo dans le dashboard. */
export function dashboardDishThumb(item: { name: string; category: string; photoUrl?: string | null }): string[] {
  return dishImageSources(item)
}
