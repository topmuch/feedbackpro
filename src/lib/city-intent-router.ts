// ============================================================
// city-intent-router.ts — Routeur d'intention par mots-clés
// ------------------------------------------------------------
// Analyse le texte tapé (ou transcrit par ASR) par le citoyen sur
// la page d'accueil du QR code, et retourne :
//   - le module cible (ModuleId)
//   - des pré-sélections optionnelles (catégorie, type, filtre)
//   - un message vocal que Aminata prononce à l'ouverture
//   - un flag createMode si le citoyen veut créer/publier quelque chose
//
// 100% hors-ligne — aucune latence, aucun appel API.
// Mots-clés en français uniquement (pour l'instant).
//
// Stratégie :
//   1. Normalisation (minuscules, accents retirés, ponctuation retirée)
//   2. Score par module : chaque mot-clé trouvé ajoute des points
//   3. Le module avec le meilleur score gagne (si > 0)
//   4. Si égalité ou 0 → retourne null (fallback : menu classique)
// ============================================================

/** Type ModuleId mirror de celui dans city-scan-view.tsx. */
export type IntentModule =
  | 'urgence'
  | 'signalement'
  | 'orientation'
  | 'artisans'
  | 'mairie'
  | 'tax_fraud'
  | 'itineraire'
  | 'sante'
  | 'quartier_ads'
  | 'ecoles'
  | 'agenda'
  | 'objets'
  | 'bons_plans'
  | 'commerce_create' // nouveau : formulaire public commerce
  | 'rdv' // rendez-vous mairie

/** Pré-sélection optionnelle transmise au module cible. */
export type IntentPreselect = {
  /** Signalement : catégorie pré-sélectionnée. */
  category?: 'voirie' | 'eclairage' | 'eau' | 'proprete' | 'autre'
  /** Objets trouvés : type perdu/trouvé. */
  lostFoundType?: 'lost' | 'found'
  /** Santé : filtre pharmacie de garde. */
  pharmacyOnDuty?: boolean
  /** Agenda / Bons plans : ouvrir directement le formulaire de création. */
  createMode?: boolean
}

/** Résultat de la détection d'intention. */
export type IntentResult = {
  module: IntentModule
  preselect?: IntentPreselect
  /** Phrase que Aminata prononce à l'ouverture du module. */
  voiceIntro: string
  /** Score de confiance (0-100). Plus haut = plus sûr. */
  confidence: number
}

/** Entrée de la table de mots-clés. */
type KeywordEntry = {
  module: IntentModule
  keywords: string[]
  /** Points par mot-clé trouvé. Défaut = 1. */
  weight?: number
  /** Pré-sélection à appliquer si ce groupe matche. */
  preselect?: IntentPreselect
}

// ---------------------------------------------------------------
// Tables de mots-clés par intention
// ---------------------------------------------------------------

const TABLE: KeywordEntry[] = [
  // === URGENCE & SÉCURITÉ ===
  {
    module: 'urgence',
    keywords: ['urgence', 'police', 'pompier', 'samu', 'secours', 'sos', 'agression', 'vol', 'attaque', 'accident', 'danger', 'feu', 'incendie', 'saigne', 'blessure'],
    weight: 2,
  },

  // === SIGNALEMENT INCIDENT ===
  // Dégât des eaux
  {
    module: 'signalement',
    keywords: ['degat des eaux', 'dégât des eaux', 'fuite', 'fuite eau', 'inondation', 'eau coule', 'rupture canalisation', 'robinet'],
    weight: 3,
    preselect: { category: 'eau' },
  },
  // Éclairage
  {
    module: 'signalement',
    keywords: ['lampadaire', 'eclairage', 'éclairage', 'panne lumiere', 'lumiere panne', 'ampoule', 'obscurite', 'feu tricolore', 'feu rouge'],
    weight: 3,
    preselect: { category: 'eclairage' },
  },
  // Voirie
  {
    module: 'signalement',
    keywords: ['nid de poule', 'nid poule', 'trou', 'trottoir', 'chausse', 'chaussée', 'voirie', 'route abimee', 'route abîmée', 'effondrement', 'fissure'],
    weight: 3,
    preselect: { category: 'voirie' },
  },
  // Propreté
  {
    module: 'signalement',
    keywords: ['dechet', 'déchets', 'poubelle', 'ordure', 'immondice', 'proprete', 'propreté', 'tas dechets', 'decharge', 'encombrant'],
    weight: 3,
    preselect: { category: 'proprete' },
  },
  // Signalement générique
  {
    module: 'signalement',
    keywords: ['signale', 'signalement', 'signaler', 'incident', 'probleme', 'problème', 'plainte', 'panne', 'dysfonctionnement'],
    weight: 1,
  },

  // === ARTISANS & COMMERCES (consultation) ===
  {
    module: 'artisans',
    keywords: ['plombier', 'electricien', 'électricien', 'menuisier', 'macon', 'maçon', 'couturiere', 'couturière', 'coiffeuse', 'mecanicien', 'mécanicien', 'artisan', 'commerce proche', 'boutique proche', 'resto proche', 'restaurant proche'],
    weight: 2,
  },

  // === CRÉER MA PAGE COMMERCE / RESTAURANT ===
  {
    module: 'commerce_create',
    keywords: ['creer page', 'créer page', 'ma page', 'inscrire commerce', 'inscrire restaurant', 'ouvrir commerce', 'creer restaurant', 'créer restaurant', 'creer boutique', 'créer boutique', 'devenir commerçant', 'devenir commerçant', 'enregistrer commerce', 'ajouter commerce', 'ma boutique', 'mon restaurant', 'mon etablissement', 'mon établissement'],
    weight: 3,
  },

  // === SANTÉ ===
  {
    module: 'sante',
    keywords: ['pharmacie garde', 'pharmacie de garde', 'garde pharmacie', 'clinique', 'medecin', 'médecin', 'docteur', 'hopital', 'hôpital', 'sante', 'santé', 'malade', 'soin', 'urgence medicale', 'médicament'],
    weight: 2,
    preselect: { pharmacyOnDuty: false },
  },
  // Pharmacien de garde spécifiquement
  {
    module: 'sante',
    keywords: ['pharmacie garde', 'pharmacie de garde', 'garde', 'nuit pharmacie', 'urgence pharmacie'],
    weight: 4,
    preselect: { pharmacyOnDuty: true },
  },

  // === AGENDA CITOYEN ===
  // Créer/publier un événement
  {
    module: 'agenda',
    keywords: ['publier evenement', 'publier événement', 'creer evenement', 'créer événement', 'organiser evenement', 'organiser événement', 'ajouter evenement', 'mon evenement', 'mon événement'],
    weight: 3,
    preselect: { createMode: true },
  },
  // Consulter l'agenda
  {
    module: 'agenda',
    keywords: ['agenda', 'evenement', 'événement', 'concert', 'tournoi', 'festival', 'marche', 'marché', 'culturel', 'sportif', 'associatif', 'programme', 'sortie', 'activite', 'activité'],
    weight: 1,
  },

  // === BONS PLANS & SORTIES ===
  {
    module: 'bons_plans',
    keywords: ['bon plan', 'bons plans', 'sortie', 'loisir', 'gastronomie', 'gastronomique', 'nightlife', 'exposition', 'expo', 'brunch', 'weekend', 'week-end', 'restaurant sortir', 'bar', 'terrasse'],
    weight: 2,
  },

  // === OBJETS TROUVÉS / PERDUS ===
  // J'ai perdu quelque chose
  {
    module: 'objets',
    keywords: ['perdu', 'jai perdu', "j'ai perdu", 'perte', 'perdu telephone', 'perdu portefeuille', 'perdu cle', 'perdu clés', 'perdu sac', 'objet perdu'],
    weight: 3,
    preselect: { lostFoundType: 'lost' },
  },
  // J'ai trouvé quelque chose
  {
    module: 'objets',
    keywords: ['trouve', "j'ai trouvé", 'jai trouve', 'trouvé', 'recupere', 'récupéré', 'objet trouve', 'objet trouvé', 'ramasse', 'ramassé'],
    weight: 3,
    preselect: { lostFoundType: 'found' },
  },
  // Consultation générique
  {
    module: 'objets',
    keywords: ['objet', 'objets', 'perdu trouve', 'perte objet', 'restitution'],
    weight: 1,
  },

  // === RDV MAIRIE ===
  {
    module: 'rdv',
    keywords: ['rdv', 'rendez-vous', 'rendez vous', 'rendezvous', 'prendre rdv', 'acte naissance', 'acte de naissance', 'permis construire', 'passeport', 'carte identite', 'cni', 'etat civil', 'état civil', 'mairie rendez', 'mairie rdv'],
    weight: 2,
  },

  // === MAIRIE DYNAMIQUE ===
  {
    module: 'mairie',
    keywords: ['mairie', 'horaire mairie', 'heures mairie', 'services mairie', 'annonce mairie', 'commune', 'conseil municipal', 'projet municipal'],
    weight: 1,
  },

  // === ITINÉRAIRE ===
  {
    module: 'itineraire',
    keywords: ['itineraire', 'itinéraire', 'trajet', 'direction', 'aller a', 'aller à', 'comment aller', 'maps', 'guidage', 'gps', 'route vers'],
    weight: 2,
  },

  // === ANNONCES DU QUARTIER ===
  {
    module: 'quartier_ads',
    keywords: ['annonce', 'annonces', 'vendre', 'vente', 'don', 'donne', 'service', 'particulier', 'petite annonce', 'offre', 'recherche'],
    weight: 1,
  },

  // === ÉCOLES ===
  {
    module: 'ecoles',
    keywords: ['ecole', 'école', 'college', 'collège', 'lycee', 'lycée', 'soutien scolaire', 'cours', 'formation', 'etablissement scolaire', 'établissement scolaire', 'inscription ecole'],
    weight: 2,
  },

  // === PROTÉGER MON QUARTIER (anti-fraude) ===
  {
    module: 'tax_fraud',
    keywords: ['camion', 'conteneur', 'chantier', 'fraude', 'fraudeur', 'sans autorisation', 'illegale', 'illégal', 'suspect', 'recompense', 'récompense', 'signaler fraude', 'proteger quartier', 'protéger quartier'],
    weight: 2,
  },
]

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

/** Normalise une chaîne : minuscules, sans accents, sans ponctuation. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // retire les accents
    .replace(/[.,!?;:'"'()«»\-_/\\]/g, ' ') // ponctuation → espace
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------
// Fonction principale : detectIntent
// ---------------------------------------------------------------

export function detectIntent(query: string): IntentResult | null {
  const text = normalize(query)
  if (!text || text.length < 2) return null

  // Scores par module
  const scores = new Map<IntentModule, { score: number; preselect: IntentPreselect }>()

  for (const entry of TABLE) {
    const w = entry.weight ?? 1
    for (const kw of entry.keywords) {
      const kwNorm = normalize(kw)
      if (!kwNorm) continue
      // Match : le mot-clé apparaît comme sous-chaîne OU mot complet
      if (text.includes(kwNorm)) {
        const cur = scores.get(entry.module) ?? { score: 0, preselect: {} }
        cur.score += w
        // Fusionne les pré-sélections (les dernières gagnent pour permettre
        // l'affinage : "pharmacie garde" → sante + onDuty=true, même si
        // "pharmacie" seul matche aussi avec onDuty=false)
        if (entry.preselect) {
          cur.preselect = { ...cur.preselect, ...entry.preselect }
        }
        scores.set(entry.module, cur)
      }
    }
  }

  if (scores.size === 0) return null

  // Trouve le meilleur module
  let bestModule: IntentModule | null = null
  let bestScore = 0
  let bestPreselect: IntentPreselect = {}
  for (const [module, { score, preselect }] of scores) {
    if (score > bestScore) {
      bestScore = score
      bestModule = module
      bestPreselect = preselect
    }
  }

  if (!bestModule || bestScore === 0) return null

  // Calcule la confiance (score max théorique ~ 6-10 selon poids)
  const confidence = Math.min(100, Math.round((bestScore / 6) * 100))

  // Génère le message vocal Aminata selon le module + pré-sélection
  const voiceIntro = buildVoiceIntro(bestModule, bestPreselect)

  return {
    module: bestModule,
    preselect: Object.keys(bestPreselect).length > 0 ? bestPreselect : undefined,
    voiceIntro,
    confidence,
  }
}

// ---------------------------------------------------------------
// Génération du message vocal d'intro (Aminata)
// ---------------------------------------------------------------

function buildVoiceIntro(module: IntentModule, preselect: IntentPreselect): string {
  switch (module) {
    case 'urgence':
      return 'Urgence. Sélectionnez le service dont vous avez besoin : Police, Pompiers ou SAMU. Restez calme, l\'aide arrive.'

    case 'signalement':
      if (preselect.category === 'eau') {
        return 'D\'accord, vous signalez un dégât des eaux. Décrivez ce que vous voyez, l\'adresse sera transmise automatiquement à la mairie.'
      }
      if (preselect.category === 'eclairage') {
        return 'Vous signalez un problème d\'éclairage. Indiquez le lampadaire ou le feu concerné, la mairie préviendra les services techniques.'
      }
      if (preselect.category === 'voirie') {
        return 'Vous signalez un problème de voirie. Décrivez l\'endroit exact, un agent interviendra dans les plus brefs délais.'
      }
      if (preselect.category === 'proprete') {
        return 'Vous signalez un problème de propreté. Indiquez l\'endroit, les services de collecte sont prévenus.'
      }
      return 'Vous souhaitez signaler un incident. Décrivez le problème, choisissez la catégorie, la mairie le recevra immédiatement.'

    case 'artisans':
      return 'Voici les artisans et commerces près de vous, triés par distance. Vous pouvez les appeler directement.'

    case 'commerce_create':
      return 'Parfait, créons la page de votre commerce. Indiquez le nom, votre métier et votre numéro. La mairie validera votre profil sous 48 heures.'

    case 'sante':
      if (preselect.pharmacyOnDuty) {
        return 'Voici les pharmacies de garde près de vous, ouvertes maintenant.'
      }
      return 'Voici les établissements de santé près de vous : pharmacies, cliniques et centres de santé.'

    case 'agenda':
      if (preselect.createMode) {
        return 'On publie votre événement. Donnez un titre, une date et un lieu. Les voisins le verront immédiatement.'
      }
      return 'Voici les événements à venir dans votre quartier : concerts, tournois, marchés et plus.'

    case 'bons_plans':
      return 'Voici les bons plans et sorties du week-end : brunchs, concerts, marchés et expositions près de chez vous.'

    case 'objets':
      if (preselect.lostFoundType === 'lost') {
        return 'Vous avez perdu quelque chose. Décrivez l\'objet, le quartier pourra vous aider à le retrouver.'
      }
      if (preselect.lostFoundType === 'found') {
        return 'Vous avez trouvé quelque chose. Décrivez l\'objet et où le déposer, le propriétaire pourra vous contacter.'
      }
      return 'Voici les objets perdus et trouvés dans le quartier. Vous pouvez déclarer une perte ou un objet trouvé.'

    case 'rdv':
      return 'Je vous aide à prendre rendez-vous à la mairie. Indiquez votre nom, votre motif et vos disponibilités.'

    case 'mairie':
      return 'Voici les services de votre mairie : horaires, annonces en cours, projets municipaux et rendez-vous.'

    case 'itineraire':
      return 'Indiquez votre destination, je vous ouvre l\'itinéraire Google Maps.'

    case 'quartier_ads':
      return 'Voici les annonces du quartier : ventes, dons et services entre particuliers. Vous pouvez publier la vôtre.'

    case 'ecoles':
      return 'Voici les écoles et établissements près de vous, avec les cours et soutiens disponibles.'

    case 'tax_fraud':
      return 'Vous souhaitez protéger votre quartier. Décrivez le chantier, camion ou conteneur suspect. Une récompense est possible.'

    default:
      return 'Comment puis-je vous aider ?'
  }
}

// ---------------------------------------------------------------
// Suggestions rapides (chips sous la barre de recherche)
// ---------------------------------------------------------------

export const QUICK_SUGGESTIONS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'Signaler un incident', query: 'signaler un incident' },
  { label: 'Dégât des eaux', query: 'dégât des eaux' },
  { label: 'Publier un événement', query: 'publier un événement' },
  { label: 'Créer ma page commerce', query: 'créer ma page commerce' },
  { label: 'Pharmacie de garde', query: 'pharmacie de garde' },
  { label: 'Objet perdu', query: "j'ai perdu un objet" },
  { label: 'Prendre RDV', query: 'prendre rendez-vous' },
  { label: 'Artisans près de moi', query: 'artisan proche' },
]
