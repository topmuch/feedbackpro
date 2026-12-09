// ============================================================
// scripts/seed-communes-data.cjs
// ------------------------------------------------------------
// Auto-fill data for all 53 communes of the Dakar region.
//
// For EACH commune of the DAKAR_REGION data, creates:
//   - Plates (1 plate per quartier, with QR token + GPS offset)
//   - Health providers (4 pharmacies + 2 centres de santé + 1 clinique)
//   - Schools (2 primaires + 2 collèges + 1 lycée)
//
// IDEMPOTENT — checks by name + mairieId before creating.
// Safe to re-run at container startup (Dockerfile CMD).
// ============================================================

const { PrismaClient } = require('@prisma/client')
const crypto = require('crypto')

const db = new PrismaClient()

// ============================================================
// Helpers
// ============================================================

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex')
}

// 24-char hex token (matches the API pattern)
function genQrToken() {
  return crypto.randomBytes(12).toString('hex')
}

// CUID-like id for raw SQL inserts (CityHealthProvider)
function genId() {
  const ts = Date.now().toString(36)
  const rnd = crypto.randomBytes(8).toString('hex')
  return `c${ts}${rnd}`.slice(0, 24)
}

// Slight random GPS offset (~200m) so plates/providers are not stacked
function jitter(center) {
  return center + (Math.random() - 0.5) * 0.004
}

// Generates "Unités" quartiers (U1, U2, ...) for social-housing estates
function genUnits(count) {
  return Array.from({ length: count }, (_, i) => ({ name: `U${i + 1}` }))
}

// ============================================================
// 53 Communes of Dakar — copied from src/lib/city-seed-data.ts
// (CommonJS, so we hardcode instead of importing TS)
// ============================================================

const DAKAR_REGION = [
  // ----------------------------------------------------------
  // Département de Dakar (19 communes)
  // ----------------------------------------------------------
  {
    name: 'Dakar',
    communes: [
      {
        code: 'PL',
        name: 'Dakar-Plateau',
        department: 'Dakar',
        centerLat: 14.669,
        centerLng: -17.439,
        quartiers: [
          { name: 'Plateau' },
          { name: 'Rebeuss' },
          { name: 'Sandaga' },
          { name: 'Kermel' },
          { name: 'Bel-Air' },
          { name: 'Cap Manuel' },
          { name: 'Pasteur' },
        ],
      },
      {
        code: 'MD',
        name: 'Médina',
        department: 'Dakar',
        centerLat: 14.668,
        centerLng: -17.436,
        quartiers: [
          { name: 'Médina' },
          { name: 'Centenaire' },
          { name: 'Tilène' },
          { name: 'Gibraltars' },
          { name: 'Soumbédioune' },
        ],
      },
      {
        code: 'GT',
        name: 'Gueule Tapée-Fass-Colobane',
        department: 'Dakar',
        centerLat: 14.665,
        centerLng: -17.435,
        quartiers: [
          { name: 'Gueule Tapée' },
          { name: 'Fass' },
          { name: 'Colobane' },
        ],
      },
      {
        code: 'FN',
        name: 'Fann-Point E-Amitié',
        department: 'Dakar',
        centerLat: 14.678,
        centerLng: -17.438,
        quartiers: [
          { name: 'Fann Résidence' },
          { name: 'Fann Hock' },
          { name: 'Point E' },
          { name: 'Amitié' },
          { name: 'Zone A' },
          { name: 'Zone B' },
          { name: 'Campus UCAD', type: 'ecole' },
        ],
      },
      {
        code: 'GR',
        name: 'Gorée',
        department: 'Dakar',
        centerLat: 14.666,
        centerLng: -17.325,
        quartiers: [{ name: 'Île de Gorée (Castel, Village)' }],
      },
      {
        code: 'NG',
        name: 'Ngor',
        department: 'Dakar',
        centerLat: 14.749,
        centerLng: -17.484,
        quartiers: [
          { name: 'Village de Ngor' },
          { name: 'Les Almadies' },
          { name: 'Ngor Virage' },
          { name: 'Île de Ngor' },
        ],
      },
      {
        code: 'OK',
        name: 'Ouakam',
        department: 'Dakar',
        centerLat: 14.717,
        centerLng: -17.483,
        quartiers: [
          { name: 'Village de Ouakam' },
          { name: 'Les Mamelles' },
          { name: 'Cité Avion' },
          { name: 'Cité Comico' },
          { name: 'Cité Assemblée' },
          { name: 'Cité Batrain' },
          { name: 'Touba Ouakam' },
        ],
      },
      {
        code: 'YF',
        name: 'Yoff',
        department: 'Dakar',
        centerLat: 14.747,
        centerLng: -17.476,
        quartiers: [
          { name: 'Village traditionnel (Tonghor, Ndénatte, Layène, Dagoudane)' },
          { name: 'Nord Foire' },
          { name: 'Ouest Foire' },
          { name: 'Sud Foire' },
          { name: 'Cité Biagui' },
          { name: 'Cité Djily Mbaye' },
          { name: 'Virage' },
          { name: 'Diamalaye' },
          { name: 'BCEAO' },
        ],
      },
      {
        code: 'MS',
        name: 'Mermoz-Sacré-Cœur',
        department: 'Dakar',
        centerLat: 14.733,
        centerLng: -17.464,
        quartiers: [
          { name: 'Mermoz' },
          { name: 'Sacré-Cœur (1, 2 et 3)' },
          { name: 'Cité Keur Gorgui' },
          { name: 'Pyrotechnie' },
          { name: 'Karack' },
          { name: 'Baobab' },
        ],
      },
      {
        code: 'GD',
        name: 'Grand Dakar',
        department: 'Dakar',
        centerLat: 14.716,
        centerLng: -17.456,
        quartiers: [
          { name: 'Grand Dakar' },
          { name: 'Niary Tally' },
          { name: 'Usine Niary Tally' },
          { name: 'Bopp' },
        ],
      },
      {
        code: 'BS',
        name: 'Biscuiterie',
        department: 'Dakar',
        centerLat: 14.71,
        centerLng: -17.463,
        quartiers: [
          { name: 'Biscuiterie' },
          { name: 'Ouagou Niayes (1 et 2)' },
          { name: 'Bopp' },
          { name: 'Cité Bissap' },
        ],
      },
      {
        code: 'DD',
        name: 'Dieuppeul-Derklé',
        department: 'Dakar',
        centerLat: 14.7167,
        centerLng: -17.4333,
        quartiers: [
          { name: 'Dieuppeul (1, 2, 3 et 4)' },
          { name: 'Derklé' },
          { name: 'Castors' },
        ],
      },
      {
        code: 'SL',
        name: 'Sicap-Liberté',
        department: 'Dakar',
        centerLat: 14.723,
        centerLng: -17.453,
        quartiers: [
          { name: 'Liberté (1, 2, 3, 4, 5 et 6)' },
          { name: 'Sicap Rue 10' },
          { name: 'Sicap Karack' },
        ],
      },
      {
        code: 'HL',
        name: 'HLM',
        department: 'Dakar',
        centerLat: 14.73,
        centerLng: -17.448,
        quartiers: [
          { name: 'HLM (1, 2, 3, 4, 5 et 6)' },
          { name: 'HLM Grand Médine' },
          { name: 'Nimzatt' },
          { name: 'Angle Mousse' },
        ],
      },
      {
        code: 'HB',
        name: 'Hann-Bel Air',
        department: 'Dakar',
        centerLat: 14.701,
        centerLng: -17.438,
        quartiers: [
          { name: 'Hann Village (Hann Pêcheurs)' },
          { name: 'Hann Marinas' },
          { name: 'Hann Montagne' },
          { name: 'Bel-Air' },
          { name: 'Zone Industrielle' },
          { name: 'Parc de Hann' },
          { name: 'Dalifort' },
        ],
      },
      {
        code: 'PA',
        name: 'Parcelles Assainies',
        department: 'Dakar',
        centerLat: 14.762,
        centerLng: -17.438,
        quartiers: [
          ...genUnits(26), // U1 ... U26
          { name: 'Cité Fadia' },
        ],
      },
      {
        code: 'GY',
        name: 'Grand Yoff',
        department: 'Dakar',
        centerLat: 14.747,
        centerLng: -17.425,
        quartiers: [
          { name: 'Grand Yoff' },
          { name: 'Arafat' },
          { name: 'Khar Yalla' },
          { name: 'Scat Urbam' },
          { name: 'HLM Grand Yoff' },
          { name: 'Zone de Captage' },
          { name: 'Liberté 6 Extension' },
        ],
      },
      {
        code: 'PO',
        name: "Patte d'Oie",
        department: 'Dakar',
        centerLat: 14.733,
        centerLng: -17.427,
        quartiers: [
          { name: "Patte d'Oie" },
          { name: "Patte d'Oie Builders" },
          { name: 'Cité Impôts et Domaines' },
          { name: 'Cité Soprim' },
          { name: 'Grand Médine' },
        ],
      },
      {
        code: 'CB',
        name: 'Cambérène',
        department: 'Dakar',
        centerLat: 14.753,
        centerLng: -17.415,
        quartiers: [
          { name: 'Village de Cambérène' },
          { name: 'Cité Nations Unies' },
          { name: 'Cité Dalal Jam' },
          { name: 'Parcelles Assainies (bordure)' },
        ],
      },
    ],
  },

  // ----------------------------------------------------------
  // Département de Pikine (12 communes)
  // ----------------------------------------------------------
  {
    name: 'Pikine',
    communes: [
      {
        code: 'PW',
        name: 'Pikine Ouest',
        department: 'Pikine',
        centerLat: 14.754,
        centerLng: -17.39,
        quartiers: [
          { name: 'Pikine Ouest' },
          { name: 'Cité Lobatt Fall' },
          { name: 'Tally Boumack' },
          { name: 'Tally Boubess' },
          { name: 'Khourounar' },
        ],
      },
      {
        code: 'PN',
        name: 'Pikine Nord',
        department: 'Pikine',
        centerLat: 14.76,
        centerLng: -17.385,
        quartiers: [
          { name: 'Pikine Nord' },
          { name: 'Cité Sotrac' },
          { name: 'Camp Marchand' },
          { name: 'Cité Gare', type: 'gare' },
          { name: 'Marché Syndicat' },
        ],
      },
      {
        code: 'PE',
        name: 'Pikine Est',
        department: 'Pikine',
        centerLat: 14.764,
        centerLng: -17.378,
        quartiers: [
          { name: 'Pikine Est' },
          { name: 'Icotaf (1 et 2)' },
          { name: 'Cité Police' },
          { name: 'Darou Khoudoss' },
          { name: 'Cité Texaco' },
        ],
      },
      {
        code: 'DF',
        name: 'Dalifort',
        department: 'Pikine',
        centerLat: 14.746,
        centerLng: -17.398,
        quartiers: [
          { name: 'Dalifort' },
          { name: 'Cité Soleil' },
          { name: 'Cité Belvédère' },
          { name: 'Foirail' },
        ],
      },
      {
        code: 'DK',
        name: 'Djidah Thiaroye Kao',
        department: 'Pikine',
        centerLat: 14.773,
        centerLng: -17.37,
        quartiers: [
          { name: 'Djidah Thiaroye Kao' },
          { name: 'Léona' },
          { name: 'Darou Salam' },
          { name: 'Moussanté' },
          { name: 'Lansar' },
        ],
      },
      {
        code: 'GN',
        name: 'Guinaw Rail Nord',
        department: 'Pikine',
        centerLat: 14.768,
        centerLng: -17.383,
        quartiers: [
          { name: 'Guinaw Rail Nord' },
          { name: 'Tally Diallo' },
          { name: 'Nimzatt' },
          { name: 'Darou Salam' },
        ],
      },
      {
        code: 'GS',
        name: 'Guinaw Rail Sud',
        department: 'Pikine',
        centerLat: 14.765,
        centerLng: -17.388,
        quartiers: [
          { name: 'Guinaw Rail Sud' },
          { name: 'Quartier Sénégal' },
          { name: 'Maka Colobane' },
          { name: 'Thiaroye Azur' },
        ],
      },
      {
        code: 'TM',
        name: 'Thiaroye-sur-Mer',
        department: 'Pikine',
        centerLat: 14.78,
        centerLng: -17.37,
        quartiers: [
          { name: 'Thiaroye-sur-Mer' },
          { name: 'Mbengue' },
          { name: 'Ndeungagne' },
          { name: 'Lébougui' },
        ],
      },
      {
        code: 'TG',
        name: 'Thiaroye Gare',
        department: 'Pikine',
        centerLat: 14.778,
        centerLng: -17.365,
        quartiers: [
          { name: 'Thiaroye Gare', type: 'gare' },
          { name: 'Médina Thiaroye' },
          { name: 'Cité Enseignants' },
          { name: 'Tally Diallo' },
        ],
      },
      {
        code: 'TD',
        name: 'Tivaouane Diacksao',
        department: 'Pikine',
        centerLat: 14.77,
        centerLng: -17.36,
        quartiers: [
          { name: 'Tivaouane Diacksao' },
          { name: 'Diacksao 1 et 2' },
          { name: 'Cité Fadia' },
          { name: 'Cité Gadaye' },
        ],
      },
      {
        code: 'DM',
        name: 'Diamaguène-Sicap Mbao',
        department: 'Pikine',
        centerLat: 14.755,
        centerLng: -17.345,
        quartiers: [
          { name: 'Diamaguène' },
          { name: 'Sicap Mbao' },
          { name: 'Fass Mbao' },
          { name: 'Lansar' },
          { name: 'Cité Sonatel' },
          { name: 'Cité Lamine' },
        ],
      },
      {
        code: 'MB',
        name: 'Mbao',
        department: 'Pikine',
        centerLat: 14.745,
        centerLng: -17.335,
        quartiers: [
          { name: 'Grand Mbao' },
          { name: 'Petit Mbao' },
          { name: 'Kamb' },
          { name: 'Villeneuve' },
          { name: 'Cité Sipres' },
          { name: 'Zac Mbao' },
          { name: 'Keur Mbaye Fall' },
        ],
      },
    ],
  },

  // ----------------------------------------------------------
  // Département de Guédiawaye (5 communes)
  // ----------------------------------------------------------
  {
    name: 'Guédiawaye',
    communes: [
      {
        code: 'GO',
        name: 'Golf Sud',
        department: 'Guédiawaye',
        centerLat: 14.78,
        centerLng: -17.39,
        quartiers: [
          { name: 'Golf Sud' },
          { name: 'Hamo (1 à 6)' },
          { name: 'Cité Aliou Sow' },
          { name: 'Cité des Enseignants' },
          { name: 'Cité SHS' },
          { name: 'Gadaye' },
          { name: 'Cité Tobago' },
          { name: 'Cité Fadia' },
        ],
      },
      {
        code: 'SN',
        name: 'Sam Notaire',
        department: 'Guédiawaye',
        centerLat: 14.785,
        centerLng: -17.395,
        quartiers: [
          { name: 'Sam Notaire' },
          { name: 'Cité Gendarmerie' },
          { name: 'Cité Marine' },
          { name: 'HLM Las Palmas' },
          { name: 'Nimzatt' },
          { name: 'Sahm' },
        ],
      },
      {
        code: 'WN',
        name: 'Wakhinane Nimzatt',
        department: 'Guédiawaye',
        centerLat: 14.775,
        centerLng: -17.385,
        quartiers: [
          { name: 'Wakhinane' },
          { name: 'Nimzatt' },
          { name: 'Cité des Cadres' },
          { name: 'Cité Sonepi' },
          { name: 'Angle Mousse' },
          { name: 'Corniche' },
        ],
      },
      {
        code: 'NL',
        name: 'Ndiarème Limamoulaye',
        department: 'Guédiawaye',
        centerLat: 14.783,
        centerLng: -17.392,
        quartiers: [
          { name: 'Ndiarème Limamoulaye' },
          { name: 'Darou Khoudoss' },
          { name: 'Cité Électricité' },
          { name: 'Baye Laye' },
        ],
      },
      {
        code: 'MG',
        name: 'Médina Gounass',
        department: 'Guédiawaye',
        centerLat: 14.778,
        centerLng: -17.398,
        quartiers: [
          { name: 'Médina Gounass' },
          { name: 'Djeddah' },
          { name: 'Cité Paix' },
          { name: 'Darou Salam' },
          { name: 'Bagdad' },
        ],
      },
    ],
  },

  // ----------------------------------------------------------
  // Département de Keur Massar (6 communes)
  // ----------------------------------------------------------
  {
    name: 'Keur Massar',
    communes: [
      {
        code: 'MK',
        name: 'Malika',
        department: 'Keur Massar',
        centerLat: 14.79,
        centerLng: -17.35,
        quartiers: [
          { name: 'Malika Village' },
          { name: 'Malika Plage' },
          { name: 'Cité Sonatel' },
          { name: 'Cité Sipres' },
          { name: 'Cité Gadaye' },
          { name: 'Cité Aliou Sow' },
        ],
      },
      {
        code: 'KN',
        name: 'Keur Massar Nord',
        department: 'Keur Massar',
        centerLat: 14.795,
        centerLng: -17.355,
        quartiers: [
          { name: 'Keur Massar Village' },
          { name: 'Aïnoumady' },
          { name: 'Cité Pénitentiaire' },
          { name: 'Cité Apix' },
          { name: 'MTOA' },
          { name: 'Almadies 2' },
          { name: 'Cité Marine' },
          { name: 'Santa Yalla' },
        ],
      },
      {
        code: 'YN',
        name: 'Yeumbeul Nord',
        department: 'Keur Massar',
        centerLat: 14.785,
        centerLng: -17.37,
        quartiers: [
          { name: 'Yeumbeul Nord' },
          { name: 'Bène Baraque' },
          { name: 'Cité Comico' },
          { name: 'Darou Salam' },
          { name: 'Médina Kell' },
          { name: 'Cité Cheikh Amar' },
        ],
      },
      {
        code: 'YS',
        name: 'Yeumbeul Sud',
        department: 'Keur Massar',
        centerLat: 14.782,
        centerLng: -17.365,
        quartiers: [
          { name: 'Yeumbeul Sud' },
          { name: 'Asecna' },
          { name: 'Boune' },
          { name: 'Darou Rahmane' },
          { name: 'Cité Fadilou Mbacké' },
          { name: 'Thiaroye Kao' },
        ],
      },
      {
        code: 'JP',
        name: 'Jaxaay-Parcelles',
        department: 'Keur Massar',
        centerLat: 14.8,
        centerLng: -17.34,
        quartiers: [
          { name: 'Jaxaay 1 et 2' },
          ...genUnits(25), // U1 ... U25
          { name: 'Niakoul Rab' },
        ],
      },
      {
        code: 'KS',
        name: 'Keur Massar Sud',
        department: 'Keur Massar',
        centerLat: 14.795,
        centerLng: -17.33,
        quartiers: [
          { name: 'Keur Massar Sud' },
          { name: 'Darou Mishty' },
          { name: 'Cité Gendarmerie' },
          { name: 'Forêt Classée' },
          { name: 'Kounoune' },
          { name: 'Darou Salam' },
        ],
      },
    ],
  },

  // ----------------------------------------------------------
  // Département de Rufisque (11 communes)
  // ----------------------------------------------------------
  {
    name: 'Rufisque',
    communes: [
      {
        code: 'RO',
        name: 'Rufisque Ouest',
        department: 'Rufisque',
        centerLat: 14.712,
        centerLng: -17.287,
        quartiers: [
          { name: 'Dangou' },
          { name: 'Mérina' },
          { name: 'Keury Kao' },
          { name: 'Keury Souf' },
          { name: 'Cité Tacko' },
          { name: 'Cité Imprimerie' },
          { name: 'Diokoul' },
        ],
      },
      {
        code: 'RN',
        name: 'Rufisque Nord',
        department: 'Rufisque',
        centerLat: 14.715,
        centerLng: -17.283,
        quartiers: [
          { name: 'Colobane' },
          { name: 'Gouye Mouride' },
          { name: 'Arafat' },
          { name: 'HLM Rufisque' },
          { name: 'Castors' },
          { name: 'Cité CSE' },
          { name: 'Ndargoundaw' },
        ],
      },
      {
        code: 'RE',
        name: 'Rufisque Est',
        department: 'Rufisque',
        centerLat: 14.718,
        centerLng: -17.278,
        quartiers: [
          { name: 'Thiawlène' },
          { name: 'Diorga' },
          { name: 'Santa Yalla' },
          { name: 'Médine' },
          { name: 'Santhiaba' },
          { name: 'Bata' },
          { name: 'Cité Millionnaire' },
        ],
      },
      {
        code: 'SG',
        name: 'Sangalkam',
        department: 'Rufisque',
        centerLat: 14.73,
        centerLng: -17.26,
        quartiers: [
          { name: 'Sangalkam Village' },
          { name: 'Noflaye' },
          { name: 'Keur Daouda Sarr' },
          { name: 'Gorom (1, 2 et 3)' },
          { name: 'Ndiakhirate' },
        ],
      },
      {
        code: 'BB',
        name: 'Bambilor',
        department: 'Rufisque',
        centerLat: 14.74,
        centerLng: -17.27,
        quartiers: [
          { name: 'Bambilor' },
          { name: 'Kounoune' },
          { name: 'Déni Biram Ndao' },
          { name: 'Wayembam' },
          { name: 'Mbeuth' },
          { name: 'Keur Ndiaye Lô' },
        ],
      },
      {
        code: 'TP',
        name: 'Tivaouane Peulh-Niaga',
        department: 'Rufisque',
        centerLat: 14.75,
        centerLng: -17.24,
        quartiers: [
          { name: 'Tivaouane Peulh' },
          { name: 'Niaga' },
          { name: 'Lac Rose (Retba)' },
          { name: 'Mbawane' },
          { name: 'Keur Abdou Ndoye' },
          { name: 'Cité Apix' },
        ],
      },
      {
        code: 'DI',
        name: 'Diamniadio',
        department: 'Rufisque',
        centerLat: 14.73,
        centerLng: -17.23,
        quartiers: [
          { name: 'Diamniadio Village' },
          { name: 'Pôle Urbain de Diamniadio' },
          { name: 'Déni Malick Guèye' },
          { name: 'Dougar' },
          { name: 'Yéba' },
        ],
      },
      {
        code: 'BN',
        name: 'Bargny',
        department: 'Rufisque',
        centerLat: 14.7,
        centerLng: -17.23,
        quartiers: [
          { name: 'Bargny Guedj' },
          { name: 'Bargny Minam' },
          { name: 'Missirah' },
          { name: 'Ngouye' },
          { name: 'Kip-Kip' },
          { name: 'Ndolène' },
        ],
      },
      {
        code: 'SD',
        name: 'Sendou',
        department: 'Rufisque',
        centerLat: 14.69,
        centerLng: -17.24,
        quartiers: [
          { name: 'Sendou Village' },
          { name: 'Cité des Fonctionnaires' },
          { name: 'Zone portuaire' },
        ],
      },
      {
        code: 'YE',
        name: 'Yenne',
        department: 'Rufisque',
        centerLat: 14.68,
        centerLng: -17.22,
        quartiers: [
          { name: 'Yenne Guedj' },
          { name: 'Yenne Kao' },
          { name: 'Yenne Todde' },
          { name: 'Toubab Dialaw' },
          { name: 'Ndayane' },
          { name: 'Niangal' },
        ],
      },
      {
        code: 'SK',
        name: 'Sébikotane',
        department: 'Rufisque',
        centerLat: 14.67,
        centerLng: -17.2,
        quartiers: [
          { name: 'Sébikotane' },
          { name: 'Sébi Ponty' },
          { name: 'Sébi Gare', type: 'gare' },
          { name: 'Kip' },
          { name: 'Tangor' },
          { name: 'Keur Yaba Diop' },
        ],
      },
    ],
  },
]

// Flat list of all 53 communes
const ALL_COMMUNES = DAKAR_REGION.flatMap((d) => d.communes)

// ============================================================
// CityHealthProvider table bootstrap
// ------------------------------------------------------------
// The model isn't in the canonical schema.prisma, but the API
// (/api/city/health-providers/route.ts) creates it lazily via
// raw SQL. We do the same here so the script works whether or
// not the table has been bootstrapped yet.
// ============================================================

async function ensureHealthProviderTable() {
  try {
    await db.$queryRawUnsafe('SELECT COUNT(*) as c FROM CityHealthProvider LIMIT 1')
  } catch {
    console.log('  → Création de la table CityHealthProvider...')
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CityHealthProvider" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "mairieId" TEXT,
        "name" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "specialty" TEXT,
        "phone" TEXT,
        "whatsapp" TEXT,
        "address" TEXT,
        "district" TEXT,
        "lat" REAL,
        "lng" REAL,
        "hours" TEXT,
        "isOnDuty" BOOLEAN NOT NULL DEFAULT false,
        "isPremium" BOOLEAN NOT NULL DEFAULT false,
        "description" TEXT,
        "status" TEXT NOT NULL DEFAULT 'active',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_mairieId_idx" ON "CityHealthProvider"("mairieId")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_type_idx" ON "CityHealthProvider"("type")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_district_idx" ON "CityHealthProvider"("district")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_status_idx" ON "CityHealthProvider"("status")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CityHealthProvider_isOnDuty_idx" ON "CityHealthProvider"("isOnDuty")`)
    console.log('  → Table CityHealthProvider créée')
  }
}

// Check whether a health provider with (name, mairieId) already exists
async function healthProviderExists(name, mairieId) {
  try {
    const rows = await db.$queryRawUnsafe(
      `SELECT id FROM CityHealthProvider WHERE name = ? AND mairieId = ? LIMIT 1`,
      name,
      mairieId,
    )
    return Array.isArray(rows) && rows.length > 0
  } catch {
    // Table missing — treat as "doesn't exist" (will fail later at INSERT
    // if ensureHealthProviderTable hasn't run yet)
    return false
  }
}

// Insert a health provider via raw SQL
async function insertHealthProvider(data) {
  const id = genId()
  await db.$executeRawUnsafe(
    `INSERT INTO CityHealthProvider
      (id, mairieId, name, type, specialty, phone, whatsapp, address, district, lat, lng, hours, isOnDuty, isPremium, description, status, createdAt, updatedAt)
     VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    id,
    data.mairieId,
    data.name,
    data.type,
    data.specialty,
    data.phone,
    data.whatsapp,
    data.address,
    data.district,
    data.lat,
    data.lng,
    data.hours,
    data.isOnDuty ? 1 : 0,
    data.isPremium ? 1 : 0,
    data.description,
    data.status,
  )
}

// ============================================================
// Main seeding routine
// ============================================================

async function main() {
  console.log('============================================================')
  console.log('🏘️  Seed auto-fill : 53 communes du Dakar')
  console.log('============================================================')

  // 1. Locate or create the mairie account (oni@gmail.com)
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
    console.log('✓ Compte mairie créé :', mairieUser.email)
  } else {
    console.log('✓ Compte mairie existe :', mairieUser.email)
  }

  // Pro profile (1:1 with User)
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

  // CityMairie record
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
    console.log('✓ CityMairie créé')
  } else {
    console.log('✓ CityMairie existe :', mairie.communeName)
  }

  const mairieId = mairieUser.id

  // 2. Ensure CityHealthProvider table exists
  await ensureHealthProviderTable()

  // 3. Find the highest existing plateNumber of the form "#NNNN"
  //    so we can continue the global sequence without collisions.
  const existingPlateNums = await db.cityPlate.findMany({
    select: { plateNumber: true },
    where: { plateNumber: { startsWith: '#' } },
  })
  let maxNum = 0
  for (const p of existingPlateNums) {
    const m = /^#(\d+)$/.exec(p.plateNumber)
    if (m) {
      const n = parseInt(m[1], 10)
      if (n > maxNum) maxNum = n
    }
  }
  let nextSeq = maxNum + 1
  console.log(`✓ Prochain numéro de plaque séquentiel : #${String(nextSeq).padStart(4, '0')}`)

  // 4. Iterate over all 53 communes
  const allCommunes = ALL_COMMUNES
  console.log(`🌐 ${allCommunes.length} communes à traiter...`)
  console.log('------------------------------------------------------------')

  let totalPlates = 0
  let totalHealth = 0
  let totalSchools = 0

  for (let idx = 0; idx < allCommunes.length; idx++) {
    const commune = allCommunes[idx]
    let platesCreated = 0
    let healthCreated = 0
    let schoolsCreated = 0

    // -------- Plates : 1 per quartier --------
    for (const q of commune.quartiers) {
      // Idempotency check by mairieId + label + district
      const existing = await db.cityPlate.findFirst({
        where: { mairieId, label: q.name, district: commune.name },
        select: { id: true },
      })
      if (existing) continue

      const plateNumber = `#${String(nextSeq).padStart(4, '0')}`
      nextSeq++

      await db.cityPlate.create({
        data: {
          plateNumber,
          qrToken: genQrToken(),
          label: q.name,
          district: commune.name,
          address: `${q.name}, ${commune.name}, ${commune.department}`,
          lat: jitter(commune.centerLat),
          lng: jitter(commune.centerLng),
          plateType: q.type || 'standard',
          status: 'active',
          mairieId,
        },
      })
      platesCreated++
    }

    // -------- Health providers (7 per commune) --------
    // 4 pharmacies (named after the first 4 quartiers of the commune)
    const healthSpecs = []
    for (let i = 0; i < 4; i++) {
      const quartier = commune.quartiers[i % commune.quartiers.length]
      healthSpecs.push({
        name: `Pharmacie ${quartier.name}`,
        type: 'pharmacie',
        specialty: 'Pharmacie',
        isOnDuty: i === 0, // première pharmacie de garde
      })
    }
    // 2 centres de santé
    for (let i = 0; i < 2; i++) {
      healthSpecs.push({
        name: `Centre de Santé ${commune.name} ${i + 1}`,
        type: 'centre_sante',
        specialty: 'Médecine générale',
        isOnDuty: false,
      })
    }
    // 1 clinique
    healthSpecs.push({
      name: `Clinique ${commune.name}`,
      type: 'clinique',
      specialty: 'Polyclinique',
      isOnDuty: false,
      isPremium: true,
    })

    for (const h of healthSpecs) {
      const exists = await healthProviderExists(h.name, mairieId)
      if (exists) continue

      await insertHealthProvider({
        mairieId,
        name: h.name,
        type: h.type,
        specialty: h.specialty,
        phone: '+221770000000',
        whatsapp: '+221770000000',
        address: `${commune.name}, ${commune.department}`,
        district: commune.name,
        lat: jitter(commune.centerLat),
        lng: jitter(commune.centerLng),
        hours: 'Lun-Dim 8h-20h',
        isOnDuty: !!h.isOnDuty,
        isPremium: !!h.isPremium,
        description: `${h.name} — ${h.specialty}`,
        status: 'active',
      })
      healthCreated++
    }

    // -------- Schools (5 per commune) --------
    const firstQuartier = commune.quartiers[0]?.name || commune.name
    const schoolSpecs = [
      { name: `École ${firstQuartier} 1`, type: 'primaire', level: 'CI à CM2' },
      { name: `École ${firstQuartier} 2`, type: 'primaire', level: 'CI à CM2' },
      { name: `Collège ${commune.name} 1`, type: 'college', level: '6e à 3e' },
      { name: `Collège ${commune.name} 2`, type: 'college', level: '6e à 3e' },
      { name: `Lycée ${commune.name}`, type: 'lycee', level: '2nde à Terminale' },
    ]

    for (const s of schoolSpecs) {
      const existing = await db.citySchool.findFirst({
        where: { name: s.name, mairieId },
        select: { id: true },
      })
      if (existing) continue

      await db.citySchool.create({
        data: {
          mairieId,
          name: s.name,
          type: s.type,
          levels: s.level,
          phone: '+221770000000',
          address: `${commune.name}, ${commune.department}`,
          district: commune.name,
          lat: jitter(commune.centerLat),
          lng: jitter(commune.centerLng),
          hours: 'Lun-Ven 8h-17h',
          status: 'approved',
          verified: true,
          active: true,
        },
      })
      schoolsCreated++
    }

    totalPlates += platesCreated
    totalHealth += healthCreated
    totalSchools += schoolsCreated

    const label =
      commune.name.length > 30 ? commune.name.slice(0, 28) + '…' : commune.name
    console.log(
      `✓ Commune ${String(idx + 1).padStart(2, '0')}/53 ${label.padEnd(30)} → ` +
        `${platesCreated} plaques, ${healthCreated} santé, ${schoolsCreated} écoles créées`,
    )
  }

  console.log('------------------------------------------------------------')
  console.log(
    `✅ Seed terminé : ${totalPlates} plaques, ${totalHealth} santé, ${totalSchools} écoles créées au total.`,
  )
  console.log('============================================================')
}

// ============================================================
// Bootstrap
// ============================================================

main()
  .then(() => db.$disconnect())
  .catch((e) => {
    console.error('⚠️  Erreur seed-communes-data (non bloquant) :', e.message)
    if (e && e.stack) console.error(e.stack.split('\n').slice(0, 5).join('\n'))
    db.$disconnect()
  })
