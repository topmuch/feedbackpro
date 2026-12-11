/**
 * service-images.ts — Catalogue d'images réelles (Unsplash) pour TOUTES les
 * applications FeedbackPro : ville (city-scan), aéroport (airport-scan, VIP),
 * restaurant (scan-view, vip-table-scan).
 * ------------------------------------------------------------
 * Toutes les icônes / émojis des services et produits sont remplacés
 * par de VRAIES PHOTOS haute qualité (Unsplash, gratuites).
 *
 * Chaque entrée est une CHAÎNE DE SECOURS (fallback chain) : la première
 * image qui se charge est affichée (SmartImg). Aucune image cassée possible.
 *
 * Paramètres Unsplash : w=800, q=80, auto=format → grande qualité.
 */

const U = (id: string, w = 800, h?: number) =>
  `https://images.unsplash.com/${id}?w=${w}${h ? `&h=${h}` : ''}&q=80&auto=format&fit=crop`

/* ══════════════════════════════════════════════════════════════════════════
 *  VILLE — city-scan-view (modules, incidents, artisans, SOS, démarches)
 * ══════════════════════════════════════════════════════════════════════════ */

/** Modules principaux de l'app ville. */
export const CITY_MODULE_IMAGES: Record<string, string[]> = {
  // 🚨 Signaler un incident — rue / voirie urbaine
  incident: [U('photo-1519501025264-65ba15a82390'), U('photo-1449824913935-59a10b8d2000')],
  // 📢 Annonces / actualités du quartier — haut-parleur communautaire
  annonce: [U('photo-1516035069371-29a1b244cc32'), U('photo-1495020689067-958852a7765e')],
  // 📡 Réseau & wifi — antennes / connexion
  reseau: [U('photo-1544197150-b99a580bb7a8'), U('photo-1519389950473-47ba0277781c')],
  // 🏛️ Mairie — bâtiment administratif
  mairie: [U('photo-1486406146926-c627a92ad1ab'), U('photo-1541888946425-d81bb19240f5')],
  // 🔨 Artisans du quartier — artisan au travail
  artisans: [U('photo-1504328345606-18bbc8c9d7d1'), U('photo-1581092160562-40aa08e78837')],
  // ⚕️ Santé — pharmacie / dispensaire
  sante: [U('photo-1586773860418-d37222d8fce3'), U('photo-1579684385127-1ef15d508118')],
  // 🗺️ Orientation & mobilité — carte / transport
  orientation: [U('photo-1524813686514-a57563d77965'), U('photo-1477959858617-67f85cf4f1df')],
  // 🧳 Transport & mobilité — bus de ville
  transport: [U('photo-1544620347-c4fd4a3d5957'), U('photo-1449965408869-eaa3f722e40d')],
  // 🎓 Éducation — école / livres
  education: [U('photo-1509062522246-3755977927d7'), U('photo-1497633762265-9d179a990aa6')],
  // 📅 Événements & agenda — fête communautaire
  evenements: [U('photo-1492684223066-81342ee5ff30'), U('photo-1533174072545-7a4b6ad7a6c3')],
  // 🔍 Recherche / annuaire — loupe sur carnet
  recherche: [U('photo-1488190211105-8b0e65b80b4e'), U('photo-1450101499163-c8848c66ca85')],
  // 🎉 Quartier en fête — célébration
  fete: [U('photo-1533174072545-7a4b6ad7a6c3'), U('photo-1519671482749-fd09be7ccebf')],
}

/** Catégories d'incidents urbains (voirie, éclairage, eau…). */
export const CITY_INCIDENT_IMAGES: Record<string, string[]> = {
  // 🛣️ Voirie — nid-de-poule, chaussée
  voirie: [U('photo-1502920514313-52581002a659'), U('photo-1449824913935-59a10b8d2000')],
  // 💡 Éclairage — lampadaire
  'éclairage': [U('photo-1565814329452-e1efa11c5b89'), U('photo-1519501025264-65ba15a82390')],
  eclairage: [U('photo-1565814329452-e1efa11c5b89'), U('photo-1519501025264-65ba15a82390')],
  // 💧 Eau — fuite, robinet
  eau: [U('photo-1544161515-4ab6ce6db874'), U('photo-1538300342682-cf57afb97285')],
  // 🗑️ Propreté — déchets, nettoyage
  'propreté': [U('photo-1581578731548-c64695cc6952'), U('photo-1611273426858-450d8e3c9fce')],
  proprete: [U('photo-1581578731548-c64695cc6952'), U('photo-1611273426858-450d8e3c9fce')],
  // 🔒 Sécurité — police / patrouille
  'sécurité': [U('photo-1519501025264-65ba15a82390'), U('photo-1486406146926-c627a92ad1ab')],
  securite: [U('photo-1519501025264-65ba15a82390'), U('photo-1486406146926-c627a92ad1ab')],
  // 🚌 Transport — arrêt de bus
  transport: [U('photo-1544620347-c4fd4a3d5957'), U('photo-1449965408869-eaa3f722e40d')],
  // 🌳 Espaces verts (bonus)
  environnement: [U('photo-1441974231531-c6227db76b6e'), U('photo-1518495973542-4542c06a5843')],
}

/** SOS & urgences (police, pompiers, SAMU…). */
export const CITY_SOS_IMAGES: Record<string, string[]> = {
  sos: [U('photo-1548345680-f5475ea5df84'), U('photo-1519501025264-65ba15a82390')],
  police: [U('photo-1519501025264-65ba15a82390'), U('photo-1486406146926-c627a92ad1ab')],
  pompiers: [U('photo-1573497491208-6b1acb260507'), U('photo-1577962917302-cd874c4e31d2')],
  samu: [U('photo-1519494026892-80bbd2d6fd0d'), U('photo-1579684385127-1ef15d508118')],
  urgence: [U('photo-1519494026892-80bbd2d6fd0d'), U('photo-1548345680-f5475ea5df84')],
}

/** Artisans & commerces du quartier (par métier). */
export const CITY_ARTISAN_IMAGES: Record<string, string[]> = {
  plombier: [U('photo-1517646287270-a5a9ca602e5c'), U('photo-1581092160562-40aa08e78837')],
  'électricien': [U('photo-1621905251189-08b45d6a269e'), U('photo-1581092160562-40aa08e78837')],
  electricien: [U('photo-1621905251189-08b45d6a269e'), U('photo-1581092160562-40aa08e78837')],
  menuisier: [U('photo-1416339306562-f3d12fefd36f'), U('photo-1567016432779-094069958ea5')],
  peintre: [U('photo-1517697471339-4aa32003c11a'), U('photo-1589939705384-5185137a7f0f')],
  climaticien: [U('photo-1581091226825-a6a2a5aee158'), U('photo-1621905252507-b35492cc74b4')],
  jardinier: [U('photo-1585320806297-9794b3e4eeae'), U('photo-1416879595882-3373a0480b5b')],
  mécanicien: [U('photo-1486262715619-67b85e0b08d3'), U('photo-1580273916550-e323be2ae537')],
  mecanicien: [U('photo-1486262715619-67b85e0b08d3'), U('photo-1580273916550-e323be2ae537')],
  artisan: [U('photo-1504328345606-18bbc8c9d7d1'), U('photo-1581092160562-40aa08e78837')],
  commerce: [U('photo-1441986300917-64674bd600d8'), U('photo-1488459716781-31db52582fe9')],
}

/** Démarches administratives & médiation. */
export const CITY_DEMARCHE_IMAGES: Record<string, string[]> = {
  demarche: [U('photo-1450101499163-c8848c66ca85'), U('photo-1554224155-6726b3ff858f')],
  mediation: [U('photo-1573497491208-6b1acb260507'), U('photo-1560250097-0b93528c311a')],
  document: [U('photo-1450101499163-c8848c66ca85'), U('photo-1554224155-6726b3ff858f')],
}

/* ══════════════════════════════════════════════════════════════════════════
 *  AÉROPORT — airport-scan-view, VIP lounge (services & produits)
 * ══════════════════════════════════════════════════════════════════════════ */

/** Services du salon VIP / scan aéroport. */
export const AIRPORT_SERVICE_IMAGES: Record<string, string[]> = {
  // 🍸 Bar & boissons
  bar: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  drinks: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  // 📋 Carte / menu
  menu: [U('photo-1504674900247-0877df9cc836'), U('photo-1484723091739-30a097e8f929')],
  // 🚿 Douche
  shower: [U('photo-1584622650111-993a426fbf0a'), U('photo-1620626011761-996317b8d101')],
  // 🔌 Recharge / wifi
  charge: [U('photo-1609091839311-d5365f9ff1c5'), U('photo-1583863788434-e58a36330cf0')],
  wifi: [U('photo-1544197150-b99a580bb7a8'), U('photo-1519389950473-47ba0277781c')],
  // ✨ Spa & massage
  spa: [U('photo-1544161515-4ab6ce6db874'), U('photo-1540555700478-4be289fbecef')],
  massage: [U('photo-1600334129128-685c5582fd35'), U('photo-1544161515-4ab6ce6db874')],
  // 📦 Bagagerie / consigne
  luggage: [U('photo-1553062407-98eeb64c6a62'), U('photo-1581553680321-4fffae59fccd')],
  bagage: [U('photo-1553062407-98eeb64c6a62'), U('photo-1581553680321-4fffae59fccd')],
  // 🛎️ Conciergerie
  concierge: [U('photo-1520250497591-112f2f40a3f4'), U('photo-1566073771259-6a8506099945')],
  // ⭐ Espace repos / sleeping pods
  rest: [U('photo-1631049307264-da0ec9d70304'), U('photo-1611892440504-42a792e24d32')],
  // 📰 Presse
  press: [U('photo-1504711434969-e33886168f5c'), U('photo-1495020689067-958852a7765e')],
  // Transfert / navette
  transfer: [U('photo-1449965408869-eaa3f722e40d'), U('photo-1544620347-c4fd4a3d5957')],
}

/** Objets à prêter (catalogue de prêt VIP). */
export const LOAN_ITEM_IMAGES: Record<string, string[]> = {
  adapter: [U('photo-1609091839311-d5365f9ff1c5'), U('photo-1583863788434-e58a36330cf0')],
  charger: [U('photo-1609091839311-d5365f9ff1c5'), U('photo-1615663245857-ac93bb7c39e7')],
  headphone: [U('photo-1505740420928-5e560c06d30e'), U('photo-1484704849700-f032a568e944')],
  blanket: [U('photo-1584100936595-c0654b55a2e2'), U('photo-1631049307264-da0ec9d70304')],
  mask: [U('photo-1631049307264-da0ec9d70304'), U('photo-1611892440504-42a792e24d32')],
  press: [U('photo-1504711434969-e33886168f5c'), U('photo-1495020689067-958852a7765e')],
  umbrella: [U('photo-1519692933481-e162a57d6721'), U('photo-1520250497591-112f2f40a3f4')],
  stroller: [U('photo-1591195853828-11db59a44f6b'), U('photo-1519689680058-324335c77eba')],
  wheelchair: [U('photo-1571019613454-1cb2f99b2d8b'), U('photo-1584515933487-779824d29309')],
}

/** Offres upsell (catégorie → photo). */
export const UPSELL_IMAGES: Record<string, string[]> = {
  spa: [U('photo-1544161515-4ab6ce6db874'), U('photo-1600334129128-685c5582fd35')],
  pool: [U('photo-1566073771259-6a8506099945'), U('photo-1571896349842-33c89424de2d')],
  shower: [U('photo-1584622650111-993a426fbf0a'), U('photo-1620626011761-996317b8d101')],
  dutyfree: [U('photo-1441986300917-64674bd600d8'), U('photo-1483985988355-763728e1935b')],
  food: [U('photo-1504674900247-0877df9cc836'), U('photo-1484723091739-30a097e8f929')],
  drink: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  transfer: [U('photo-1449965408869-eaa3f722e40d'), U('photo-1544620347-c4fd4a3d5957')],
  massage: [U('photo-1600334129128-685c5582fd35'), U('photo-1544161515-4ab6ce6db874')],
}

/** Incidents voyageur (bagage perdu, colère, vol…). */
export const AIRPORT_INCIDENT_IMAGES: Record<string, string[]> = {
  bagage: [U('photo-1553062407-98eeb64c6a62'), U('photo-1581553680321-4fffae59fccd')],
  colere: [U('photo-1486406146926-c627a92ad1ab'), U('photo-1519501025264-65ba15a82390')],
  vol: [U('photo-1548345680-f5475ea5df84'), U('photo-1519501025264-65ba15a82390')],
  autre: [U('photo-1520250497591-112f2f40a3f4'), U('photo-1566073771259-6a8506099945')],
}

/* ══════════════════════════════════════════════════════════════════════════
 *  RESTAURANT / LOUNGE — vip-table-scan (services & cartes de la table)
 * ══════════════════════════════════════════════════════════════════════════ */

/** Cartes de service de la table VIP. */
export const TABLE_SERVICE_IMAGES: Record<string, string[]> = {
  // 🍸 Bar & boissons
  drinks: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  bar: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1551538827-9c037cb4f32a')],
  // 📋 Menu / carte
  menu: [U('photo-1504674900247-0877df9cc836'), U('photo-1484723091739-30a097e8f929')],
  // 🚿 Douche / vestiaire
  shower: [U('photo-1584622650111-993a426fbf0a'), U('photo-1620626011761-996317b8d101')],
  // 🔌 Recharge téléphone
  charge: [U('photo-1609091839311-d5365f9ff1c5'), U('photo-1615663245857-ac93bb7c39e7')],
  // ✨ Spa / massage
  spa: [U('photo-1544161515-4ab6ce6db874'), U('photo-1540555700478-4be289fbecef')],
  // 📦 Colis / consigne
  package: [U('photo-1553062407-98eeb64c6a62'), U('photo-1553413077-190dd305871c')],
  // 🛎️ Appeler le serveur
  bell: [U('photo-1414235077428-338989a2e8c0'), U('photo-1517248135467-4c7edcad34c4')],
  // ⭐ Services premium
  premium: [U('photo-1520250497591-112f2f40a3f4'), U('photo-1566073771259-6a8506099945')],
}

/** Catégories d'inconfort table (bruit, propreté, confort…). */
export const TABLE_ISSUE_IMAGES: Record<string, string[]> = {
  bruit: [U('photo-1470225620780-dba8ba36b745'), U('photo-1459749411175-04bf5292ceea')],
  proprete: [U('photo-1584622650111-993a426fbf0a'), U('photo-1618773928121-c32242e63f39')],
  confort: [U('photo-1631049307264-da0ec9d70304'), U('photo-1611892440504-42a792e24d32')],
  temperature: [U('photo-1581091226825-a6a2a5aee158'), U('photo-1520250497591-112f2f40a3f4')],
  service: [U('photo-1414235077428-338989a2e8c0'), U('photo-1517248135467-4c7edcad34c4')],
  equipement: [U('photo-1581092160562-40aa08e78837'), U('photo-1504328345606-18bbc8c9d7d1')],
  autre: [U('photo-1520250497591-112f2f40a3f4'), U('photo-1566073771259-6a8506099945')],
}

/** Boissons & produits de la carte table (par id). */
export const TABLE_DRINK_IMAGES: Record<string, string[]> = {
  cafe: [U('photo-1509042239860-f550ce710b93'), U('photo-1495474472287-4d71bcdd2085')],
  the: [U('photo-1576092768241-dec231879fc3'), U('photo-1556679343-c7306c1976bc')],
  chocolat: [U('photo-1542990253-a781e04c0082'), U('photo-1495474472287-4d71bcdd2085')],
  jus: [U('photo-1600271886742-f049cd451bba'), U('photo-1613478223719-2ab802602423')],
  eau: [U('photo-1548839140-29a749e1cf4d'), U('photo-1538300342682-cf57afb97285')],
  soda: [U('photo-1581636625402-29b2a704ef13'), U('photo-1622483767028-3f66f32aef97')],
  champagne: [U('photo-1550985543-49bee3167284'), U('photo-1585553616435-2dc0a54e271d')],
  cocktail: [U('photo-1551538827-9c037cb4f32a'), U('photo-1514362545857-3bc16c4c7d1b')],
  vin: [U('photo-1437418747212-8d9709afab22'), U('photo-1510812431401-41d2bd2722f3')],
  biere: [U('photo-1608270586620-248524c67de9'), U('photo-1535958636474-b021ee887b13')],
}

/* ─── Helpers ─────────────────────────────────────────────────────────────── */

/** Retire accents + met en minuscule. */
function norm(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

const GENERIC_FALLBACKS = [
  U('photo-1520250497591-112f2f40a3f4'),
  U('photo-1566073771259-6a8506099945'),
]

/**
 * Chaîne d'images générique : cherche `id` dans la map donnée.
 * Essaie la clé exacte, puis la clé sans accents, puis les fallbacks génériques.
 */
export function imageSourcesFor(map: Record<string, string[]>, id?: string | null): string[] {
  if (!id) return [...GENERIC_FALLBACKS]
  const direct = map[id]
  if (direct) return [...direct, ...GENERIC_FALLBACKS]
  const n = norm(id)
  const loose = Object.keys(map).find((k) => norm(k) === n)
  if (loose) return [...map[loose], ...GENERIC_FALLBACKS]
  return [...GENERIC_FALLBACKS]
}
