'use client'

// ============================================================
// <CityScanView /> — Aminata · PWA citoyenne Ville Connectée
// ------------------------------------------------------------
// Le citoyen a scanné une plaque QR posée dans l'espace public
// (place, marché, gare…). Aminata, l'assistante municipale, l'accueille
// et lui propose 5 modules colorés :
//
//   🆘 Urgence & Sécurité     (rouge  #E30613) — Police / Pompiers / SAMU
//   🟠 Signaler un incident    (orange #FF6B00) — Voirie, éclairage, eau…
//   🔵 Orientation & Mobilité  (bleu   #0066CC) — Transports, pharmacie de garde
//   🛠️ Artisans du quartier   (vert   #00A651) — Plombier, électricien vérifiés
//   🏛️ Mairie dynamique       (violet #6B4C9A) — Horaires, services, annonces
//
// Machine à états :
//   loading → error | main → sub(module) → confirmation → main
//
// Contrat API (enveloppe { ok, data } | { ok: false, error }) :
//   GET  /api/city/plates     → { plates: CityPlate[] }
//        (on cherche la plaque dont qrToken === props.qrToken)
//   GET  /api/city/artisans   → { artisans: CityArtisan[] }
//   POST /api/city/incidents  → 201 { incident: CityIncident }
//        body { qrToken, type, category?, description?, gpsLat?, gpsLng? }
//        → auto-routage serveur : emergency→Police, éclairage→Senelec,
//          eau→ONAS, voirie/propreté/transport→Mairie, sécurité→Police
//
// RÈGLE GPS — la position n'est JAMAIS envoyée automatiquement.
//   Le citoyen doit cocher explicitement la case de consentement pour
//   que lat/lng soient joints au POST incident. Aucune exception,
//   même pour le module Urgence (le SAMU reçoit l'appel vocal, le
//   GPS n'est transmis qu'avec consentement explicite).
// ============================================================

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import {
  Loader2,
  ArrowLeft,
  Phone,
  MapPin,
  Check,
  AlertTriangle,
  Send,
  Star,
  Building2,
  Bus,
  Pill,
  Navigation,
  Wrench,
  Trash2,
  Droplet,
  Lightbulb,
  Lock,
  Shield,
  Camera,
  MessageCircle,
  Calendar,
  Clock,
  User,
  Map,
  Route,
  Volume2,
  Hand,
  Mic,
  X,
  BadgeCheck,
  Sparkles,
  DoorOpen,
  LogIn,
  Plus,
  GraduationCap,
  Luggage,
  Minus,
  ShoppingBag,
  Utensils,
  Moon,
  Sun,
  ChefHat,
  Flame,
  CheckCircle2,
  HeartPulse,
  Stethoscope,
  Briefcase,
  Tag,
  Package,
  Gift,
  ArrowRight,
  ClipboardList,
  RefreshCw,
  ChevronDown,
  ExternalLink,
  Globe,
  FileText,
  Landmark,
  Stamp,
  UserCheck,
  Megaphone,
  Mail,
  ChevronRight,
  Truck,
  Ban,
  HardHat,
  Scissors,
  Baby,
  Footprints,
  FileCheck,
  Search,
  Users,
  PartyPopper,
  Store,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { setTtsLang as setStaffTtsLang, type TtsLang } from '@/lib/staff-tts'
import { detectIntent, QUICK_SUGGESTIONS } from '@/lib/city-intent-router'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { parler } from '@/lib/staff-tts'
import { composeQrPremium, qrServerUrl } from '@/lib/qr-premium'
import {
  addSignalementId,
  fetchMyIncidents,
  countUpdatesSinceLastView,
  setLastViewedNow,
  type MyIncident,
} from '@/lib/citizen-signalements'
import { OrderAppView } from '@/components/feedbackpro/city-order-app'
import { SmartImg } from '@/components/feedbackpro/smart-img'
import {
  CITY_MODULE_IMAGES,
  CITY_INCIDENT_IMAGES,
  CITY_SOS_IMAGES,
  CITY_ARTISAN_IMAGES,
  CITY_DEMARCHE_IMAGES,
  imageSourcesFor,
} from '@/lib/service-images'

// ============================================================
// Photos réelles (Unsplash) — remplacement des émojis services/produits
// ------------------------------------------------------------
// Refonte visuelle (même pattern que hotel-scan-view) : TOUTES les icônes
// émojis des cartes de services / produits / catégories sont remplacées
// par de VRAIES PHOTOS haute qualité (composant SmartImg — chaîne de
// secours, jamais d'image cassée).
//
// Les clés déjà présentes dans src/lib/service-images.ts sont réutilisées
// directement ; les ids spécifiques à cette vue sont ajoutés ci-dessous
// avec le même helper U().
// ============================================================

const U = (id: string, w = 800, h?: number) =>
  `https://images.unsplash.com/${id}?w=${w}${h ? `&h=${h}` : ''}&q=80&auto=format&fit=crop`

/** Modules principaux (MODULES) — ids locaux → chaînes d'images. */
const CITY_MODULE_PHOTOS: Record<string, string[]> = {
  // Ids des types d'incident (historique citoyen « Mes signalements »)
  emergency: CITY_SOS_IMAGES.sos,
  report: CITY_MODULE_IMAGES.incident,
  orientation: CITY_MODULE_IMAGES.orientation,
  artisan: CITY_MODULE_IMAGES.artisans,
  // Ids des modules de la page d'accueil
  urgence: CITY_SOS_IMAGES.sos,
  signalement: CITY_MODULE_IMAGES.incident,
  tax_fraud: [U('photo-1519003722824-194d4455a60c'), U('photo-1541888946425-d81bb19240f5')],
  mairie: CITY_MODULE_IMAGES.mairie,
  artisans: CITY_MODULE_IMAGES.artisans,
  sante: CITY_MODULE_IMAGES.sante,
  itineraire: CITY_MODULE_IMAGES.orientation,
  quartier_ads: CITY_ARTISAN_IMAGES.commerce,
  ecoles: CITY_MODULE_IMAGES.education,
  agenda: CITY_MODULE_IMAGES.evenements,
  objets: CITY_MODULE_IMAGES.recherche,
  bons_plans: CITY_MODULE_IMAGES.fete,
}

/**
 * Cartes de service (ServiceCardList) — couvre TOUS les ids utilisés par
 * les listes de cartes : Urgence, Signalement, Artisans & Commerces,
 * Radar Taxes, Objets perdus/trouvés, Santé, Annonces du quartier, Écoles.
 */
const CITY_CARD_PHOTOS: Record<string, string[]> = {
  // Urgence & sécurité
  sos: CITY_SOS_IMAGES.sos,
  police: CITY_SOS_IMAGES.police,
  pompiers: CITY_SOS_IMAGES.pompiers,
  samu: CITY_SOS_IMAGES.samu,
  urgence: CITY_SOS_IMAGES.urgence,
  contacts: [U('photo-1529156069898-49953e39b3ac'), U('photo-1522071820081-009f0129c71c')],
  // Signalement (voirie, éclairage, eau, propreté, sécurité, transport)
  ...CITY_INCIDENT_IMAGES,
  // Artisans & commerces du quartier
  restaurant: [U('photo-1517248135467-4c7edcad34c4'), U('photo-1414235077428-338989a2e8c0')],
  commerce: CITY_ARTISAN_IMAGES.commerce,
  artisan: CITY_ARTISAN_IMAGES.artisan,
  coiffure: [U('photo-1560066984-138dadb4c035'), U('photo-1522336572468-97b06e8ef143')],
  livraison: [U('photo-1558981403-c5f9899a28bc'), U('photo-1449965408869-eaa3f722e40d')],
  // Radar taxes (« Protégez mon quartier »)
  dechargement: [U('photo-1519003722824-194d4455a60c'), U('photo-1449824913935-59a10b8d2000')],
  'rue-barree': [U('photo-1502920514313-52581002a659'), U('photo-1449824913935-59a10b8d2000')],
  canalisation: CITY_INCIDENT_IMAGES.eau,
  chantier: [U('photo-1541888946425-d81bb19240f5'), U('photo-1503387762-592deb58ef4e')],
  'depot-sauvage': CITY_INCIDENT_IMAGES['propreté'],
  // Objets perdus / trouvés
  lost: CITY_MODULE_IMAGES.recherche,
  found: [U('photo-1515377905703-c4788e51af15'), U('photo-1523170335258-f5ed11844a49')],
  // Santé
  pharmacie: CITY_MODULE_IMAGES.sante,
  medecins: [U('photo-1576091160399-112ba8d25d1d'), U('photo-1579684385127-1ef15d508118')],
  cliniques: [U('photo-1519494026892-80bbd2d6fd0d'), U('photo-1586773860418-d37222d8fce3')],
  'centre-sante': [U('photo-1631217868264-e5b90bb7e133'), U('photo-1519494026892-80bbd2d6fd0d')],
  // Annonces du quartier (vente / services / don)
  vente: [U('photo-1483985988355-763728e1935b'), U('photo-1441986300917-64674bd600d8')],
  service: CITY_ARTISAN_IMAGES.artisan,
  don: [U('photo-1593113598332-cd288d649433'), U('photo-1529156069898-49953e39b3ac')],
  // Écoles & cours
  prive: CITY_MODULE_IMAGES.education,
  maternel: [U('photo-1503676260728-1c00da094a0b'), U('photo-1544776193-352d25ca82cd')],
  primaire: [U('photo-1580582932707-520aed937b7b'), U('photo-1509062522246-3755977927d7')],
}

/** Onglets Mairie dynamique (projets, état civil, impôts…). */
const CITY_MAIRIE_PHOTOS: Record<string, string[]> = {
  projets: CITY_CARD_PHOTOS.chantier,
  'salle-fetes': [U('photo-1530103862676-de8c9debad1d'), U('photo-1519671482749-fd09be7ccebf')],
  'etat-civil': CITY_DEMARCHE_IMAGES.document,
  impots: [U('photo-1554224155-6726b3ff858f'), U('photo-1454165804606-c3d57bc86b40')],
  legalisation: [U('photo-1450101499163-c8848c66ca85'), U('photo-1454165804606-c3d57bc86b40')],
  urbanisme: CITY_CARD_PHOTOS.chantier,
  autorisations: CITY_DEMARCHE_IMAGES.document,
  secretariat: [U('photo-1573496359142-b8d87734a5a2'), U('photo-1560250097-0b93528c311a')],
  rdv: [U('photo-1506784983877-45594efa4cbe'), U('photo-1524813686514-a57563d77965')],
  'chef-quartier': [U('photo-1472099645785-5658abf4ff4e'), U('photo-1507003211169-0a1dd7228f2d')],
}

/** Types d'autorisations événementielles (cérémonie, sportif…). */
const CITY_AUTORIZATION_PHOTOS: Record<string, string[]> = {
  ceremony: [U('photo-1519741497674-611481863552'), U('photo-1530103862676-de8c9debad1d')],
  sportif: [U('photo-1461896836934-ffe607ba8211'), U('photo-1546519638-68e109498ffc')],
  voie_publique: [U('photo-1502920514313-52581002a659'), U('photo-1449824913935-59a10b8d2000')],
  marche_temporaire: [U('photo-1488459716781-31db52582fe9'), U('photo-1441986300917-64674bd600d8')],
  document: CITY_DEMARCHE_IMAGES.document,
}

/** Secteurs des projets municipaux (chips filtres + badges). */
const CITY_SECTOR_PHOTOS: Record<string, string[]> = {
  all: CITY_MODULE_IMAGES.incident,
  Voirie: CITY_INCIDENT_IMAGES.voirie,
  'Éclairage': CITY_INCIDENT_IMAGES.eclairage,
  Eau: CITY_INCIDENT_IMAGES.eau,
  Urbanisme: CITY_CARD_PHOTOS.chantier,
  Transport: CITY_INCIDENT_IMAGES.transport,
  Environnement: CITY_INCIDENT_IMAGES.environnement,
  'Santé': CITY_MODULE_IMAGES.sante,
  'Éducation': CITY_MODULE_IMAGES.education,
  Culture: [U('photo-1513364776144-60967b0f800f'), U('photo-1503095396549-807759245b35')],
  Sport: [U('photo-1461896836934-ffe607ba8211'), U('photo-1546519638-68e109498ffc')],
  Autre: CITY_DEMARCHE_IMAGES.document,
}

/** Catégories « Bons plans & sorties ». */
const CITY_DEAL_PHOTOS: Record<string, string[]> = {
  all: CITY_MODULE_IMAGES.fete,
  concert: [U('photo-1470225620780-dba8ba36b745'), U('photo-1459749411175-04bf5292ceea')],
  festival: CITY_MODULE_IMAGES.evenements,
  marche: [U('photo-1488459716781-31db52582fe9'), U('photo-1441986300917-64674bd600d8')],
  exposition: [U('photo-1513364776144-60967b0f800f'), U('photo-1492684223066-81342ee5ff30')],
  sport: [U('photo-1461896836934-ffe607ba8211'), U('photo-1546519638-68e109498ffc')],
  famille: [U('photo-1511895426328-dc8714191300'), U('photo-1529156069898-49953e39b3ac')],
  gastronomie: [U('photo-1504674900247-0877df9cc836'), U('photo-1484723091739-30a097e8f929')],
  nightlife: [U('photo-1514525253161-7a46d19cd819'), U('photo-1519501025264-65ba15a82390')],
  culture: [U('photo-1513364776144-60967b0f800f'), U('photo-1503095396549-807759245b35')],
  loisir: [U('photo-1529156069898-49953e39b3ac'), U('photo-1492684223066-81342ee5ff30')],
}

/** Types d'événements de l'agenda citoyen. */
const CITY_EVENT_PHOTOS: Record<string, string[]> = {
  culturel: CITY_DEAL_PHOTOS.culture,
  sportif: CITY_DEAL_PHOTOS.sport,
  associatif: [U('photo-1529156069898-49953e39b3ac'), U('photo-1543269865-cbf427effbad')],
  marche: CITY_DEAL_PHOTOS.marche,
  festival: CITY_MODULE_IMAGES.evenements,
}

/** Destinations fréquentes (module Itinéraire). */
const CITY_DESTINATION_PHOTOS: Record<string, string[]> = {
  senelec: CITY_ARTISAN_IMAGES.electricien,
  mairie: CITY_MODULE_IMAGES.mairie,
  ecole: CITY_MODULE_IMAGES.education,
  pharmacie: CITY_MODULE_IMAGES.sante,
  marche: CITY_ARTISAN_IMAGES.commerce,
  gare: CITY_MODULE_IMAGES.transport,
}

/** Véhicules des livreurs (moto, voiture, vélo, tricycle). */
const CITY_VEHICLE_PHOTOS: Record<string, string[]> = {
  moto: [U('photo-1558981403-c5f9899a28bc'), U('photo-1449965408869-eaa3f722e40d')],
  voiture: [U('photo-1552519507-da3b142c6e3d'), U('photo-1494976388531-d1058494cdd8')],
  velo: [U('photo-1485965120184-e220f721d03e'), U('photo-1517649763962-0c623066013b')],
  tricycle: [U('photo-1544620347-c4fd4a3d5957'), U('photo-1558981403-c5f9899a28bc')],
}

/** Métiers du formulaire « Créer ma page commerce ». */
const CITY_TRADE_PHOTOS: Record<string, string[]> = {
  ...CITY_ARTISAN_IMAGES,
  Restaurant: [U('photo-1517248135467-4c7edcad34c4'), U('photo-1414235077428-338989a2e8c0')],
  Boutique: CITY_ARTISAN_IMAGES.commerce,
  Coiffeuse: [U('photo-1560066984-138dadb4c035'), U('photo-1522336572468-97b06e8ef143')],
  'Couturière': [U('photo-1584992236310-6edddc08acff'), U('photo-1544441893-675973e31985')],
  'Maçon': [U('photo-1541888946425-d81bb19240f5'), U('photo-1503387762-592deb58ef4e')],
  Pharmacie: CITY_MODULE_IMAGES.sante,
  Autre: CITY_ARTISAN_IMAGES.commerce,
}

/** Plats par catégorie (menu restaurant premium). */
const CITY_FOOD_PHOTOS: Record<string, string[]> = {
  'Entrées': [U('photo-1546069901-ba9599a7e63c'), U('photo-1512621776951-a57141f2eefd')],
  Plats: [U('photo-1504674900247-0877df9cc836'), U('photo-1467003909585-2f8a72700288')],
  Desserts: [U('photo-1551024506-0bccd828d307'), U('photo-1565958011703-44f9829ba187')],
  Boissons: [U('photo-1514362545857-3bc16c4c7d1b'), U('photo-1576092768241-dec231879fc3')],
}

/** Objets perdus / trouvés — catégories d'objets + dépôt. */
const CITY_ITEM_PHOTOS: Record<string, string[]> = {
  identite: CITY_DEMARCHE_IMAGES.document,
  telephone: [U('photo-1511707171634-5f897ff02aa9'), U('photo-1512941937669-90a1b58e7e9c')],
  cles: [U('photo-1553062407-98eeb64c6a62'), U('photo-1581553680321-4fffae59fccd')],
  portefeuille: [U('photo-1627123424574-724758594e93'), U('photo-1553062407-98eeb64c6a62')],
  autre: [U('photo-1553062407-98eeb64c6a62'), U('photo-1581553680321-4fffae59fccd')],
  commerce: CITY_ARTISAN_IMAGES.commerce,
  mairie: CITY_MODULE_IMAGES.mairie,
}

// ============================================================
// Types (contrat API — formes sérialisées par /api/city/*)
// ============================================================

type CityPlate = {
  id: string
  plateNumber: string
  qrToken: string
  label: string
  district: string | null
  address: string | null
  lat: number | null
  lng: number | null
  status: string
  plateType: string // standard | ecole | gare | mairie
  // Task 11B : chef de quartier lu directement depuis la plaque
  chefName?: string | null
  chefPhone?: string | null
  chefWhatsapp?: string | null
  chefAddress?: string | null
}

type CityIncident = {
  id: string
  qrToken: string | null
  type: string // emergency | report | orientation | artisan | mairie
  category: string | null
  description: string | null
  gpsLat: number | null
  gpsLng: number | null
  status: string // pending | assigned | in_progress | resolved
  assignedTo: string | null // Police | Senelec | ONAS | Mairie
  createdAt: string
}

type CityArtisan = {
  id: string
  name: string
  trade: string
  phone: string
  district: string | null
  premium: boolean
  rating: number
  reviewCount: number
  contactCount: number
  distance?: number | null // distance en mètres depuis la plaque (Haversine)
}

// --- Nouveaux types (Task 3) : commerce étendu, citoyen, check-in, SOS ---

/** Commerce / artisan étendu — remplace progressivement CityArtisan. */
type CityBusiness = {
  id: string
  name: string
  trade: string
  category: string // Artisan | Commerce | Restaurant | Coiffure | Mécanicien | Téléphonie | Nettoyage
  phone: string
  whatsapp?: string | null
  district?: string | null
  photoUrl?: string | null
  hours?: string | null
  description?: string | null
  distance?: number | null // distance en mètres depuis la plaque (Haversine)
  rating?: number
  reviewCount?: number
  contactCount?: number
  verified?: boolean
  isPremium?: boolean
  isSponsored?: boolean
  sponsoredOffer?: string | null
  /** JSON string : [{ name, price }] — pour les restaurants premium. */
  menu?: string | null
  /** JSON string : [{ service, price }] — pour les artisans premium. */
  priceGrid?: string | null
}

/** Citoyen — inscription légère (téléphone) pour école / SOS. */
type CityCitizen = {
  id: string
  phone: string
  name?: string | null
  schoolName?: string | null
  parentPhone?: string | null
  createdAt?: string
}

/** Check-in école — arrivée / sortie / souci. */
type CityCheckin = {
  id: string
  plateId: string
  citizenPhone: string
  status: 'arrived' | 'left' | 'sos'
  createdAt: string
}

/** SOS silencieux — photo + audio + GPS (optionnels). */
type CitySos = {
  id: string
  plateId?: string | null
  qrToken?: string | null
  photoDataUrl?: string | null
  audioDataUrl?: string | null
  gpsLat?: number | null
  gpsLng?: number | null
  citizenPhone?: string | null
  status?: string
  createdAt: string
}

// ============================================================
// Palette & typographie
// ============================================================

const COLORS = {
  red: '#E30613',
  orange: '#FF6B00',
  blue: '#0066CC',
  green: '#00A651',
  purple: '#6B4C9A',
  gold: '#C9A961',
  bg: '#FAFAF7',
} as const

// ============================================================
// PWA — détection plateforme pour les instructions d'installation
// ------------------------------------------------------------
// iOS Safari ne déclenche JAMAIS beforeinstallprompt : il faut guider
// le citoyen vers Partager → « Sur l'écran d'accueil ». Android/Chrome
// déclenche l'événement, mais on garde un fallback manuel (menu ⋮ →
// Installer) au cas où l'événement n'arrive pas (app déjà installée,
// navigateur non compatible…). On détecte aussi le mode standalone
// (déjà installé) pour masquer le bouton.
// ============================================================
function detectInstallPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent.toLowerCase()
  if (/iphone|ipad|ipod/.test(ua)) return 'ios'
  if (/android/.test(ua)) return 'android'
  return 'desktop'
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false
  // iOS Safari : window.navigator.standalone (déprécié mais fiable sur iOS)
  // Standards : display-mode standalone
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

/** Style de titre serif (Georgia / Playfair Display) appliqué aux titres. */
const TITLE_FONT: React.CSSProperties = {
  fontFamily: 'Georgia, "Playfair Display", serif',
}

// ============================================================
// Palette "Aminata · Annonces · Santé · Écoles" (refonte 2024)
// ------------------------------------------------------------
// Tokens partagés par QuartierAdsView, SanteView, SchoolsView.
//   --jaune     : #FFD700   --jaune-dark : #F59E0B
//   --bleu      : #1E3A8A   --bleu-clair : #3B82F6
//   --rouge     : #DC2626   --vert       : #059669
//   --vert-clair: #10B981   --violet     : #6B4C9A
//   --orange    : #F97316   --blanc      : #FFFBEB
// ============================================================

const AMINATA_TOKENS = {
  jaune: '#FFD700',
  jauneDark: '#F59E0B',
  bleu: '#1E3A8A',
  bleuClair: '#3B82F6',
  rouge: '#DC2626',
  vert: '#059669',
  vertClair: '#10B981',
  violet: '#6B4C9A',
  orange: '#F97316',
  blanc: '#FFFBEB',
  texte: '#1F2937',
  gris: '#6B7280',
  grisClair: '#E5E7EB',
} as const

/** Famille Playfair Display (titres) — chargée par <link> dans les vues. */
const PLAYFAIR_FONT: React.CSSProperties = {
  fontFamily: '"Playfair Display", Georgia, serif',
}

/** Famille Inter — chargée par <link> dans les vues. */
const INTER_FONT: React.CSSProperties = {
  fontFamily: '"Inter", system-ui, sans-serif',
}

/** Lien Google Fonts Inter + Playfair Display — hoisté vers <head> par Next. */
const AMINATA_FONT_LINK = (
  <link
    rel="stylesheet"
    href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&family=Inter:wght@300;400;500;600;700;800&display=swap"
  />
)

/** Petites keyframes partagées (cascade + pulse). */
const AMINATA_KEYFRAMES_STYLE = (
  <style>{`
    @keyframes aminata-slide-up {
      from { opacity: 0; transform: translateY(18px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes aminata-fade-in {
      from { opacity: 0; transform: translateX(16px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes aminata-pulse-dot {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%      { opacity: 0.45; transform: scale(0.85); }
    }
    .aminata-card-enter {
      opacity: 0;
      transform: translateY(18px);
      animation: aminata-slide-up 0.55s cubic-bezier(0.4, 0, 0.2, 1) forwards;
    }
    .aminata-screen-enter {
      animation: aminata-fade-in 0.4s ease;
    }
    .aminata-pulse {
      animation: aminata-pulse-dot 2s infinite;
    }
    /* Scrollbar discrète pour les filtres horizontaux */
    .aminata-filters-scroll::-webkit-scrollbar { display: none; }
    .aminata-filters-scroll { scrollbar-width: none; -ms-overflow-style: none; }
  `}</style>
)

/** Cartouche d'en-tête de module (header coloré + icône blanche). */
function AminataModuleHeader({
  gradient,
  icon,
  title,
  subtitle,
  badge,
}: {
  gradient: string
  icon: React.ReactNode
  title: string
  subtitle?: string | null
  badge?: React.ReactNode
}) {
  return (
    <div
      className="relative flex items-center gap-3 overflow-hidden rounded-2xl p-4 shadow-md"
      style={{
        background: gradient,
        boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
      }}
    >
      {/* Pastille décorative */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 size-36 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 70%)' }}
      />
      {/* Tuile icône blanche */}
      <div
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white"
        style={{ boxShadow: '0 6px 16px rgba(0,0,0,0.14)' }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <h2
          className="truncate text-base font-bold leading-tight text-white"
          style={PLAYFAIR_FONT}
        >
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 truncate text-[11px] font-medium text-white/85">
            {subtitle}
          </p>
        ) : null}
        {badge ? <div className="mt-1.5">{badge}</div> : null}
      </div>
    </div>
  )
}

/** Bannière descriptive (texte long) placée sous le header. */
function AminataBanner({
  gradient,
  eyebrow,
  text,
}: {
  gradient: string
  eyebrow: string
  text: string
}) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-4 text-white"
      style={{ background: gradient }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-16 size-44 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 70%)' }}
      />
      <p className="relative text-[10px] font-bold uppercase tracking-[0.12em] opacity-95">
        {eyebrow}
      </p>
      <p className="relative mt-1 text-[13px] leading-relaxed opacity-95">
        {text}
      </p>
    </div>
  )
}

/** Bouton primaire large (action principale : Déposer une annonce…). */
function AminataPrimaryButton({
  gradient,
  icon,
  label,
  onClick,
}: {
  gradient: string
  icon: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-sm font-bold uppercase tracking-wide text-white transition-all hover:-translate-y-0.5 active:scale-[0.98]"
      style={{
        background: gradient,
        boxShadow: '0 10px 25px rgba(0,0,0,0.18)',
        fontFamily: '"Inter", system-ui, sans-serif',
      }}
    >
      {icon}
      <span style={PLAYFAIR_FONT} className="text-[15px]">
        {label}
      </span>
    </button>
  )
}

/** Chip de filtre rond, actif/inactif. */
function AminataFilterChip({
  label,
  active,
  color,
  onClick,
}: {
  label: string
  active: boolean
  color: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wide transition-all',
        active
          ? 'text-white'
          : 'bg-white text-[#1F2937]/70 ring-1 ring-[#E5E7EB] hover:ring-[#9CA3AF]',
      )}
      style={
        active
          ? {
              backgroundColor: color,
              boxShadow: `0 6px 14px ${color}55`,
            }
          : undefined
      }
    >
      {label}
    </button>
  )
}

// ============================================================
// Configuration des 5 modules (banner d'accueil Aminata)
// ============================================================

type ModuleId = 'urgence' | 'signalement' | 'orientation' | 'artisans' | 'mairie' | 'tax_fraud' | 'itineraire' | 'sante' | 'quartier_ads' | 'ecoles' | 'agenda' | 'objets' | 'bons_plans'

type ModuleConfig = {
  id: ModuleId
  emoji: string
  title: string
  desc: string
  sub: string
  color: string
  /** Modules cachés en Mode Nuit (19h-07h). false = toujours visible. */
  hideAtNight?: boolean
}

const MODULES: ReadonlyArray<ModuleConfig> = [
  {
    id: 'urgence',
    emoji: '🚨',
    title: 'URGENCE & SÉCURITÉ',
    desc: 'Police · Pompiers · SAMU',
    sub: 'GPS sur consentement',
    color: COLORS.red,
  },
  {
    id: 'signalement',
    emoji: '📢',
    title: 'SIGNALER UN INCIDENT',
    desc: 'Voirie · Éclairage · Eau · Propreté',
    sub: 'Routage automatique',
    color: COLORS.orange,
    // Gardé la nuit avec message "traité demain" — pas hideAtNight
  },
  {
    id: 'tax_fraud',
    emoji: '📡',
    title: 'PROTÉGEZ MON QUARTIER',
    desc: 'Camion · Conteneur · Chantier',
    sub: 'ANTI-FRAUDE IA · Récompense',
    color: '#8B0000',
    hideAtNight: true,
  },
  {
    id: 'mairie',
    emoji: '🏛️',
    title: 'MAIRIE DYNAMIQUE',
    desc: 'Horaires · Services · Annonces',
    sub: "Selon l'heure du jour",
    color: COLORS.purple,
    hideAtNight: true,
  },
  {
    id: 'artisans',
    emoji: '🔨',
    title: 'ARTISANS & COMMERCES',
    desc: 'Plombier · Électricien · Boutiques',
    sub: 'Triés par distance',
    color: COLORS.green,
  },
  {
    id: 'sante',
    emoji: '⚕️',
    title: 'SANTÉ',
    desc: 'Pharmacies · Cliniques · Médecins',
    sub: 'URGENCES & SOINS',
    color: COLORS.green,
  },
  {
    id: 'itineraire',
    emoji: '🗺️',
    title: 'ITINÉRAIRE',
    desc: 'Se rendre à un lieu',
    sub: 'GUIDAGE GOOGLE MAPS',
    color: COLORS.blue,
  },
  {
    id: 'quartier_ads',
    emoji: '🧳',
    title: 'ANNONCES DU QUARTIER',
    desc: 'Ventes · Dons · Services',
    sub: 'ENTRE PARTICULIERS',
    color: COLORS.green,
  },
  {
    id: 'ecoles',
    emoji: '🎓',
    title: 'ÉCOLES & COURS',
    desc: 'Établissements · Soutien · Formation',
    sub: 'AUTOUR DE VOUS',
    color: COLORS.blue,
    hideAtNight: true,
  },
  {
    id: 'agenda',
    emoji: '📅',
    title: 'AGENDA CITOYEN',
    desc: 'Événements culturels, sportifs, associatifs',
    sub: 'VOTRE QUARTIER EN ACTION',
    color: '#7C3AED',
    // Toujours visible — utile 24h/24 (informations événementielles).
  },
  {
    id: 'objets',
    emoji: '🔍',
    title: 'OBJETS TROUVÉS',
    desc: 'Perdu ou trouvé dans le quartier',
    sub: 'SOLIDARITÉ',
    color: '#059669',
    // Toujours visible — utile 24h/24 (perte / restitution).
  },
  {
    id: 'bons_plans',
    emoji: '🎉',
    title: 'BONS PLANS & SORTIES',
    desc: 'Concerts · Marchés · Loisirs · Gastronomie',
    sub: 'AGENDA DU QUARTIER',
    color: '#DB2777',
    // Toujours visible — utile 24h/24 (informations événementielles).
  },
]

// ============================================================
// Thèmes visuels pour la page citoyenne QR
// ------------------------------------------------------------
// signaletique = style actuel (couleurs pleines, Arial, fond blanc)
// modern       = style alternatif (dégradés, Inter, fond crème,
//                tuiles d'icônes semi-transparentes)
// Sélectionné par la mairie via GET /api/city/qr-theme
// ============================================================

type QrTheme = 'signaletique' | 'modern'

type ThemeModuleStyle = { bg: string; textColor: string; iconBg: string }

type ThemeConfig = {
  pageBg: string
  headerBg: string
  headerRadius: string
  cardRadius: string
  fontFamily: string
  iconTileBg: string
  iconTileRadius: string
  liveBarBg: string
  liveBarText: string
  modules: Record<ModuleId, ThemeModuleStyle>
}

const THEMES: Record<QrTheme, ThemeConfig> = {
  signaletique: {
    pageBg: '#FFFFFF',
    headerBg: '#0026A3',
    headerRadius: '32px',
    cardRadius: '16px',
    fontFamily: 'Arial, Helvetica, sans-serif',
    iconTileBg: '#FFFFFF',
    iconTileRadius: '12px',
    liveBarBg: '#1A1A1A',
    liveBarText: '#FFD700',
    modules: {
      urgence:      { bg: '#E30613', textColor: '#FFFFFF', iconBg: '#FFFFFF' },
      signalement:  { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      orientation:  { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      artisans:     { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      mairie:       { bg: '#0026A3', textColor: '#FFFFFF', iconBg: '#FFFFFF' },
      tax_fraud:    { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      itineraire:   { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      sante:        { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      quartier_ads: { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      ecoles:       { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      agenda:       { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      objets:       { bg: '#FFD700', textColor: '#1A1A1A', iconBg: '#FFFFFF' },
      bons_plans:   { bg: '#DB2777', textColor: '#FFFFFF', iconBg: '#FFFFFF' },
    },
  },
  modern: {
    pageBg: '#FFFBEB',
    headerBg: 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%)',
    headerRadius: '24px',
    cardRadius: '18px',
    fontFamily: "'Inter', sans-serif",
    iconTileBg: 'rgba(255,255,255,0.2)',
    iconTileRadius: '14px',
    liveBarBg: 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%)',
    liveBarText: '#FFD700',
    modules: {
      urgence:      { bg: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      signalement:  { bg: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)', textColor: '#1F2937', iconBg: 'rgba(0,0,0,0.1)' },
      orientation:  { bg: 'linear-gradient(135deg, #3B82F6 0%, #1E40AF 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      artisans:     { bg: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      mairie:       { bg: 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      tax_fraud:    { bg: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      itineraire:   { bg: 'linear-gradient(135deg, #3B82F6 0%, #1E40AF 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      sante:        { bg: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      quartier_ads: { bg: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      ecoles:       { bg: 'linear-gradient(135deg, #6B4C9A 0%, #4A3570 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      agenda:       { bg: 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      objets:       { bg: 'linear-gradient(135deg, #10B981 0%, #047857 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
      bons_plans:   { bg: 'linear-gradient(135deg, #DB2777 0%, #9D174D 100%)', textColor: '#FFFFFF', iconBg: 'rgba(255,255,255,0.2)' },
    },
  },
}

// ============================================================
// Catégories de signalement (module orange)
// ============================================================

type CategoryConfig = {
  id: string
  emoji: string
  label: string
  hint: string
  service: string // service notifié (affiché en confirmation)
  Icon?: React.ComponentType<{ className?: string }> // icône lucide d'accent
  tint: string // couleur unie (hex) servant de teinte de fond + accent
}

const CATEGORIES: ReadonlyArray<CategoryConfig> = [
  { id: 'voirie', emoji: '🛣️', label: 'Voirie', hint: 'Nid-de-poule, trou, chaussée', service: 'Mairie', tint: '#3B82F6' },
  { id: 'éclairage', emoji: '💡', label: 'Éclairage', hint: 'Lampadaire en panne', service: 'Senelec', Icon: Lightbulb, tint: '#F59E0B' },
  { id: 'eau', emoji: '💧', label: 'Eau', hint: 'Fuite, coupure, débordement', service: 'ONAS', Icon: Droplet, tint: '#06B6D4' },
  { id: 'propreté', emoji: '🗑️', label: 'Propreté', hint: 'Déchets, tags, dépôt sauvage', service: 'Mairie', Icon: Trash2, tint: '#10B981' },
  { id: 'sécurité', emoji: '🔒', label: 'Sécurité', hint: 'Incivilité, trouble, agression', service: 'Police', Icon: Lock, tint: '#EF4444' },
  { id: 'transport', emoji: '🚌', label: 'Transport', hint: 'Arrêt, bus, gare routière', service: 'Mairie', tint: '#8B5CF6' },
]

// ============================================================
// Données mockées (orientation & mairie)
// ============================================================

const PHARMACIE_GARDE = {
  name: 'Pharmacie de Garde Plateau',
  address: 'Rue Mohamed V, Dakar',
  phone: '+221338210000',
  hours: 'Ouverte 24h/24 — 7j/7',
}

const TRANSPORTS_NEARBY = [
  { line: 'Bus 23', destination: 'Plateau → Médina', next: 'Dans 6 min' },
  { line: 'Bus 15', destination: 'Plateau → Parcelles', next: 'Dans 12 min' },
  { line: 'Bus 10', destination: 'Plateau → Grand Dakar', next: 'Dans 18 min' },
  { line: 'Taxi-Commune', destination: "Station Place de l'Indépendance", next: 'Disponible' },
]

// Chefs de Quartier — routage automatique par district de la plaque scannée.
// Le citoyen n'a pas à chercher dans une liste : on affiche UNIQUEMENT
// le chef correspondant à sa zone. Fallback générique si district inconnu.
const CHEFS_QUARTIER: Record<string, { name: string; role: string; phone: string; whatsapp: string; hours: string }> = {
  Plateau:   { name: 'M. Amadou Diallo',    role: 'Chef de Quartier', phone: '+221770000001', whatsapp: '221770000001', hours: 'Lun–Ven · 9h–16h' },
  Médina:    { name: 'Mme Fatou Ndiaye',    role: 'Chef de Quartier', phone: '+221770000002', whatsapp: '221770000002', hours: 'Lun–Ven · 9h–16h' },
  Sandaga:   { name: 'M. Ousmane Fall',     role: 'Chef de Quartier', phone: '+221770000003', whatsapp: '221770000003', hours: 'Lun–Ven · 9h–16h' },
  Parcelles: { name: 'Mme Aïssatou Sow',    role: 'Déléguée de zone', phone: '+221770000004', whatsapp: '221770000004', hours: 'Lun–Ven · 8h30–15h30' },
  'Grand Dakar': { name: 'M. Cheikh Mbacké',    role: 'Chef de Quartier', phone: '+221770000005', whatsapp: '221770000005', hours: 'Lun–Ven · 9h–16h' },
}
const CHEF_QUARTIER_DEFAUT = {
  name: 'Secrétariat de la Mairie',
  role: 'Standard municipal',
  phone: '+221338000000',
  whatsapp: '221338000000',
  hours: 'Lun–Ven · 8h–16h',
}

// 3 motifs rapides avant d'ouvrir l'appel ou WhatsApp.
// Le message WhatsApp est pré-rempli avec la zone + le motif.
const MOTIFS_CHEF_QUARTIER = [
  { id: 'demarche',    emoji: '📋', label: 'Démarche / attestation',  desc: 'Voisinage, résidence, documents à préparer, jours de réception' },
  { id: 'mediation',   emoji: '🤝', label: 'Médiation / voisinage',    desc: 'Bruit, occupation d\'espace, malentendu local, rue' },
  { id: 'information', emoji: 'ℹ️', label: 'Info / urgence locale',  desc: 'Décès, cérémonie, événement communautaire, repère quartier' },
] as const

const MAIRIE_SERVICES = [
  { label: 'État civil', phone: '+221338000000' },
  { label: 'Permis de construire', phone: '+221338000001' },
  { label: 'Impôts et taxes', phone: '+221338000002' },
  { label: "Carte d'identité", phone: '+221338000003' },
]

// servicePhones — téléphones / horaires / email / tarif configurables par
// service municipal, chargés depuis /api/city/qr-config et propagés aux
// cartes MairieView + UrgenceView via qrConfig.servicePhones. Chaque entrée
// est facultative : la mairie ne remplit que les champs qu'elle souhaite
// rendre publics. Les cartes utilisent les valeurs configurées à la place
// des valeurs codées en dur, avec repli sur ces dernières si le champ est
// vide (ex: police → 17 par défaut).
type ServicePhoneEntry = {
  phone?: string
  hours?: string
  email?: string
  price?: string
}

type ServicePhones = {
  etatCivil?: ServicePhoneEntry
  impots?: ServicePhoneEntry
  legalisation?: ServicePhoneEntry
  urbanisme?: ServicePhoneEntry
  secretariat?: ServicePhoneEntry
  police?: ServicePhoneEntry
  pompiers?: ServicePhoneEntry
  samu?: ServicePhoneEntry
  rdvMaire?: ServicePhoneEntry
}

// Valeurs par défaut des cartes MairieView quand la configuration mairie
// n'a pas encore été publiée (ou champs vides). Garantit qu'un numéro
// d'urgence reste joignable même hors configuration.
const DEFAULT_SERVICE_PHONES: Readonly<ServicePhones> = {
  etatCivil:    { phone: '+221338000000', hours: 'Lun-Ven 8h-12h30 / 15h-17h' },
  impots:       { phone: '+221338000002', hours: 'Lun-Ven 8h30-12h / 14h30-16h30' },
  legalisation: { phone: '+221338000000', hours: 'Lun-Ven 9h-12h / 15h-16h30', price: '500 FCFA par document' },
  urbanisme:    { phone: '+221338000001', hours: 'Lun-Ven 8h30-12h30 / 15h-17h' },
  secretariat:  { phone: '+221338000000', hours: 'Lun-Ven 8h-16h', email: 'contact@mairie.sn' },
  police:       { phone: '17' },
  pompiers:     { phone: '18' },
  samu:         { phone: '1515' },
  rdvMaire:     { phone: '+221338000000', email: 'rdv.maire@mairie.sn' },
}

/** Renvoie une entrée servicePhones non-null : utilise la valeur configurée
 *  si elle existe et n'est pas vide, sinon la valeur par défaut. Garantit
 *  que les cartes reçoivent toujours un objet exploitable. */
function resolveServicePhone(
  configured: ServicePhoneEntry | undefined,
  fallback: ServicePhoneEntry,
): ServicePhoneEntry {
  if (!configured) return fallback
  return {
    phone: configured.phone?.trim() ? configured.phone : fallback.phone,
    hours: configured.hours?.trim() ? configured.hours : fallback.hours,
    email: configured.email?.trim() ? configured.email : fallback.email,
    price: configured.price?.trim() ? configured.price : fallback.price,
  }
}

// ============================================================
// Helpers
// ============================================================

/** Temps relatif en français : "il y a 5 min", "il y a 2 h". */
function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return "à l'instant"
  if (min < 60) return `il y a ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `il y a ${h} h`
  const d = Math.floor(h / 24)
  return `il y a ${d} j`
}

/** Formate une date ISO en horaire FR lisible (HH:MM). */
function formatHeure(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '--:--'
  }
}

/**
 * Capture la position GPS du citoyen. Résout null si la géolocalisation
 * est indisponible, refusée ou expirée (jamais d'exception).
 */
function captureGps(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    )
  })
}

/**
 * Envoie un incident citoyen à /api/city/incidents.
 * Retourne l'incident créé (avec assignedTo calculé serveur) + les URLs
 * WhatsApp de notification (agent + confirmation citoyen si téléphone
 * trouvé), ou une erreur.
 */
async function postIncident(payload: {
  qrToken: string
  type: string
  category?: string
  description?: string
  gpsLat?: number
  gpsLng?: number
  citizenPhone?: string
}): Promise<
  | {
      ok: true
      incident: CityIncident
      whatsapp?: {
        agent: { phone: string | null; message: string; url: string }
        citizen: { phone: string; message: string; url: string } | null
      }
    }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch('/api/city/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as {
      ok: boolean
      data?: {
        incident?: CityIncident
        whatsapp?: {
          agent: { phone: string | null; message: string; url: string }
          citizen: { phone: string; message: string; url: string } | null
        }
      }
      error?: string
    } | null
    if (json?.ok && json.data?.incident) {
      return {
        ok: true,
        incident: json.data.incident,
        whatsapp: json.data.whatsapp,
      }
    }
    return { ok: false, error: json?.error ?? 'Erreur inconnue' }
  } catch {
    return { ok: false, error: 'Erreur réseau. Réessayez.' }
  }
}

/**
 * Détermine le message de bienvenue dynamique de la mairie selon l'heure
 * ET le jour de la semaine + les horaires d'ouverture configurés.
 *
 * Par défaut : mairie ouverte du lundi au vendredi de 08h à 17h.
 * Samedi/dimanche → fermée. La mairie peut configurer ses propres
 * horaires dans Paramètres (qr-config → mairieOpenDays/Hour/CloseHour).
 *
 * @param hour heure courante (0-23)
 * @param dayOfWeek jour de la semaine (0=dimanche, 1=lundi…6=samedi)
 * @param openDays csv des jours d'ouverture (ex: "1,2,3,4,5")
 * @param openHour heure d'ouverture (ex: 8)
 * @param closeHour heure de fermeture (ex: 17)
 */
function getMairieGreeting(
  hour: number,
  dayOfWeek: number,
  openDays = '1,2,3,4,5',
  openHour = 8,
  closeHour = 17,
): {
  title: string
  detail: string
  isOpen: boolean
  tone: 'day' | 'evening' | 'night'
} {
  // Résout les jours d'ouverture (csv → Set de nombres)
  const openDaySet = new Set(
    openDays.split(',').map((d) => parseInt(d.trim(), 10)).filter((n) => !isNaN(n)),
  )
  const isTodayOpen = openDaySet.has(dayOfWeek)
  const isWithinHours = hour >= openHour && hour < closeHour
  const isOpen = isTodayOpen && isWithinHours
  const hoursLabel = `${openHour}h à ${closeHour}h`

  if (isOpen) {
    if (hour >= 5 && hour < 12) {
      return {
        title: 'Bonjour !',
        detail: `La mairie est ouverte de ${hoursLabel}.`,
        isOpen: true,
        tone: 'day',
      }
    }
    return {
      title: 'Bon après-midi !',
      detail: `Services municipaux disponibles jusqu'à ${closeHour}h.`,
      isOpen: true,
      tone: 'day',
    }
  }

  // Mairie fermée — message selon le moment de la journée
  if (hour >= 5 && hour < 12) {
    return {
      title: 'Bonjour !',
      detail: isTodayOpen
        ? `La mairie ouvre à ${openHour}h.`
        : "Mairie fermée aujourd'hui. Urgences : appelez le 33 800 00 00.",
      isOpen: false,
      tone: 'day',
    }
  }
  if (hour >= 12 && hour < 17) {
    return {
      title: 'Bon après-midi !',
      detail: isTodayOpen
        ? `La mairie reprend à ${openHour}h.`
        : "Mairie fermée aujourd'hui. Urgences : appelez le 33 800 00 00.",
      isOpen: false,
      tone: 'day',
    }
  }
  if (hour >= 17 && hour < 23) {
    return {
      title: 'Bonsoir !',
      detail: 'Mairie fermée. Urgences : appelez le 33 800 00 00.',
      isOpen: false,
      tone: 'evening',
    }
  }
  return {
    title: 'Mode nuit activé.',
    detail: 'Pharmacie de garde : Pharmacie Plateau.',
    isOpen: false,
    tone: 'night',
  }
}

/** Heure actuelle (0-23) — hooké à un state pour le re-render. */
function useCurrentHour(): number {
  const [hour, setHour] = useState<number>(() => new Date().getHours())
  useEffect(() => {
    const tick = () => setHour(new Date().getHours())
    const t = setInterval(tick, 60_000)
    return () => clearInterval(t)
  }, [])
  return hour
}

// ============================================================
// i18n — sélecteur de langue FR / WO / EN
// ------------------------------------------------------------
// Task 2-E · Feature #3 — Wolof / language picker.
//
// Le citoyen choisit sa langue sur l'écran d'accueil (à côté du
// logo mairie). La préférence est persistée dans localStorage
// (clé 'city_lang') et appliquée :
//   - aux libellés visibles (titre d'accueil, boutons modules, SOS)
//   - à la voix Aminata (setTtsLang → parler) quand Wolof est choisi
//
// TRANSLATIONS ne couvre QUE les chaînes visibles de la page
// d'accueil et des boutons principaux — les sous-vues restent en
// français (le coeur métier est en français, la priorité Wolof est
// l'accueil et la signalisation). Les clés manquantes retombent
// sur le français (fallback).
// ============================================================

type Lang = 'fr' | 'wo' | 'en'

/** Mappe une langue UI → code BCP-47 pour la synthèse vocale. */
const LANG_TO_TTS: Record<Lang, TtsLang> = {
  fr: 'fr-FR',
  wo: 'wo-SN',
  en: 'en-US',
}

const TRANSLATIONS: Readonly<Record<Lang, Readonly<Record<string, string>>>> = {
  fr: {
    welcome_greeting_morning: 'Bonjour',
    welcome_greeting_evening: 'Bonsoir',
    welcome_title: 'Bonjour, je suis {name}.',
    welcome_title_evening: 'Bonsoir, je suis {name}.',
    welcome_subtitle: 'Votre guide citoyenne',
    welcome_access_services: 'Accéder aux services',
    welcome_sound_hint: 'Activez le son de votre téléphone pour entendre {name} vous accueillir.',
    module_urgence: 'URGENCE & SÉCURITÉ',
    module_signalement: 'SIGNALER UN INCIDENT',
    module_tax_fraud: 'PROTÉGEZ MON QUARTIER',
    module_mairie: 'MAIRIE DYNAMIQUE',
    module_artisans: 'ARTISANS & COMMERCES',
    module_sante: 'SANTÉ',
    module_itineraire: 'ITINÉRAIRE',
    module_annonces: 'ANNONCES MUNICIPALES',
    module_quartier_ads: 'ANNONCES DU QUARTIER',
    module_ecoles: 'ÉCOLES & COURS',
    module_agenda: 'AGENDA CITOYEN',
    module_objets: 'OBJETS TROUVÉS',
    sos_button: 'SOS',
    mes_signalements: 'Mes signalements',
    mes_signalements_desc: 'Voir l\'historique de vos signalements',
    receive_notifications: 'Recevoir des notifications',
    notifications_enabled: 'Notifications activées',
    notifications_failed: 'Notifications indisponibles',
    install_app: 'Aminata dans ma poche — Installer l\'application',
    more_services: 'Plus de services',
    see_less: 'Voir moins',
  },
  wo: {
    welcome_greeting_morning: 'Jam nga fàjj',
    welcome_greeting_evening: 'Jam nga fàjj',
    welcome_title: 'Jam nga fàjj, ma ngi tudd {name}.',
    welcome_title_evening: 'Jam nga fàjj, ma ngi tudd {name}.',
    welcome_subtitle: 'Say jëfandikukaay àq ci sa dékk',
    welcome_access_services: 'Dem ci jëf yi',
    welcome_sound_hint: 'Tambali sa giiñ ngir déglu {name} di la welcome.',
    module_urgence: 'TÉLÉL AK AARALU',
    module_signalement: 'WONE NI LÀAX',
    module_tax_fraud: 'AARAL SA SA-KER',
    module_mairie: 'MAIRIE BU DUNANTU',
    module_artisans: 'JUNTOO AK MARCHANDIS',
    module_sante: 'WÉR-GI-YARAM',
    module_itineraire: 'YOON WI',
    module_annonces: 'YÉLLANU MAIRIE',
    module_quartier_ads: 'YÉLLANU SA-KER',
    module_ecoles: 'KARANG AK KURS',
    module_agenda: 'AJENDA SA-KER',
    module_objets: 'BARAB BU JEEX',
    sos_button: 'TÉLÉL',
    mes_signalements: 'Sañi làax yi',
    mes_signalements_desc: 'Xool sa làax yi bu nëkk',
    receive_notifications: 'Jot xibaar',
    notifications_enabled: 'Xibaar yi nañu tambalee',
    notifications_failed: 'Xibaar yi amul',
    install_app: 'Aminata ci sa këru kër — Tambali saa app bi',
    more_services: 'Yeneen jëf',
    see_less: 'Gën a gën',
  },
  en: {
    welcome_greeting_morning: 'Good morning',
    welcome_greeting_evening: 'Good evening',
    welcome_title: 'Hello, I am {name}.',
    welcome_title_evening: 'Good evening, I am {name}.',
    welcome_subtitle: 'Your citizen guide',
    welcome_access_services: 'Access services',
    welcome_sound_hint: 'Turn on your sound to hear {name} welcome you.',
    module_urgence: 'EMERGENCY & SAFETY',
    module_signalement: 'REPORT AN INCIDENT',
    module_tax_fraud: 'PROTECT MY NEIGHBORHOOD',
    module_mairie: 'CITY HALL',
    module_artisans: 'ARTISANS & SHOPS',
    module_sante: 'HEALTH',
    module_itineraire: 'DIRECTIONS',
    module_annonces: 'CITY ANNOUNCEMENTS',
    module_quartier_ads: 'NEIGHBORHOOD ADS',
    module_ecoles: 'SCHOOLS & CLASSES',
    module_agenda: 'CITIZEN AGENDA',
    module_objets: 'LOST & FOUND',
    sos_button: 'SOS',
    mes_signalements: 'My reports',
    mes_signalements_desc: 'See your past reports history',
    receive_notifications: 'Get notifications',
    notifications_enabled: 'Notifications enabled',
    notifications_failed: 'Notifications unavailable',
    install_app: 'Aminata in my pocket — Install the app',
    more_services: 'More services',
    see_less: 'See less',
  },
}

/**
 * Crée un translateur t(key) pour la langue donnée.
 * Substitue les placeholders {name} / {x} dans la chaîne traduite
 * avec les valeurs fournies via t(key, { name: 'Aminata' }).
 *
 * Fallback : si la clé n'existe pas dans la langue courante, on
 * retombe sur le français, sinon sur la clé brute.
 */
function makeTranslator(lang: Lang): (key: string, vars?: Record<string, string | number>) => string {
  const dict = TRANSLATIONS[lang] ?? TRANSLATIONS.fr
  const fr = TRANSLATIONS.fr
  return (key: string, vars?: Record<string, string | number>): string => {
    let str = dict[key] ?? fr[key] ?? key
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
      }
    }
    return str
  }
}

/** Map module ID → clé de traduction (pour les titres de boutons). */
const MODULE_TITLE_KEYS: Record<ModuleId, string> = {
  urgence: 'module_urgence',
  signalement: 'module_signalement',
  tax_fraud: 'module_tax_fraud',
  mairie: 'module_mairie',
  artisans: 'module_artisans',
  sante: 'module_sante',
  itineraire: 'module_itineraire',
  annonces: 'module_annonces',
  quartier_ads: 'module_quartier_ads',
  ecoles: 'module_ecoles',
  agenda: 'module_agenda',
  objets: 'module_objets',
  orientation: 'module_itineraire', // alias (l'ancien module orientation reuse le label itineraire)
}

// ============================================================
// isOpenNow — parsing d'horaires français
// ------------------------------------------------------------
// Task 2-E · Feature #2 — "Ouvert maintenant" filter.
//
// Parse des chaînes d'horaires françaises courantes :
//   "Lun-Ven 8h-18h, Sam 8h-12h"
//   "7h30-17h"
//   "24/7"
//   "Ouvert 24h/24"
//   "Lun-Dim 8h-20h"
//
// Retourne true si l'heure courante tombe dans une plage ouverte,
// false sinon. Pour les chaînes non parsables, retourne false
// (mais le caller DOIT garder l'item affiché avec une note
// "Horaires non précisés" — c'est géré côté composant).
//
// Jours : 0=Dim, 1=Lun, 2=Mar, 3=Mer, 4=Jeu, 5=Ven, 6=Sam
// (aligné sur getDay()).
// ============================================================

/** Map des abréviations françaises → index de jour JS (0=Dim..6=Sam). */
const FR_DAY_INDEX: Readonly<Record<string, number>> = {
  dim: 0, dimanche: 0,
  lun: 1, lundi: 1,
  mar: 2, mardi: 2,
  mer: 3, mercredi: 3,
  jeu: 4, jeudi: 4,
  ven: 5, vendredi: 5,
  sam: 6, samedi: 6,
}

/** Parse "8h", "8h30", "17h00", "17h30" → minutes depuis minuit. */
function parseTimeToMinutes(token: string): number | null {
  const m = token.match(/^(\d{1,2})h(\d{0,2})$/i)
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = m[2] ? parseInt(m[2], 10) : 0
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

/** Parse "8h-18h" ou "7h30-17h00" → [startMin, endMin]. */
function parseTimeRange(part: string): [number, number] | null {
  const m = part.match(/(\d{1,2}h\d{0,2})\s*[-–à]\s*(\d{1,2}h\d{0,2})/i)
  if (!m) return null
  const start = parseTimeToMinutes(m[1])
  const end = parseTimeToMinutes(m[2])
  if (start == null || end == null) return null
  return [start, end]
}

/** Parse "Lun-Ven" / "Sam" / "Lun-Dim" → Set d'index de jours. */
function parseDayRange(part: string): Set<number> | null {
  const lower = part.toLowerCase().trim()
  // Range "Lun-Ven"
  const rangeMatch = lower.match(/^([a-zé]+)\s*[-–au]+\s*([a-zé]+)$/)
  if (rangeMatch) {
    const start = FR_DAY_INDEX[rangeMatch[1]]
    const end = FR_DAY_INDEX[rangeMatch[2]]
    if (start == null || end == null) return null
    const days = new Set<number>()
    // Boucle circulaire (Lun-Dim = 1..0 → 1,2,3,4,5,6,0)
    let cur = start
    days.add(cur)
    while (cur !== end) {
      cur = (cur + 1) % 7
      days.add(cur)
      if (days.size > 7) break // garde-fou
    }
    return days
  }
  // Single day "Sam"
  const singleMatch = lower.match(/^([a-zé]+)$/)
  if (singleMatch) {
    const idx = FR_DAY_INDEX[singleMatch[1]]
    if (idx == null) return null
    return new Set([idx])
  }
  return null
}

/**
 * Détermine si un commerce / école est OUVERT maintenant selon sa
 * chaîne d'horaires française.
 *
 * @param hours  Chaîne comme "Lun-Ven 8h-18h, Sam 8h-12h" ou null.
 * @returns true si ouvert, false sinon (y compris si non parsable).
 */
export function isOpenNow(hours: string | null | undefined): boolean {
  if (!hours || typeof hours !== 'string') return false
  const lower = hours.toLowerCase().trim()
  if (lower.length === 0) return false

  // 24/7, 24h/24, 7j/7, ouvert 24h/24
  if (
    lower.includes('24/7') ||
    lower.includes('24h/24') ||
    lower.includes('24h/24h') ||
    lower.includes('7j/7') ||
    lower.includes('7j/24') ||
    lower.includes('ouvert 24h')
  ) {
    return true
  }

  const now = new Date()
  const dayIdx = now.getDay() // 0=Dim, 6=Sam
  const curMinutes = now.getHours() * 60 + now.getMinutes()

  // Découpe la chaîne en blocs séparés par "," ou ";" ou "et"
  const blocks = lower.split(/[,;]|\bet\b/)
  for (const block of blocks) {
    const trimmed = block.trim()
    if (trimmed.length === 0) continue

    // Cas spécial : bloc sans jour (juste une plage horaire "8h-18h")
    // → s'applique tous les jours.
    const timeRangeOnly = parseTimeRange(trimmed)
    if (timeRangeOnly) {
      const [start, end] = timeRangeOnly
      if (curMinutes >= start && curMinutes < end) return true
      continue
    }

    // Sinon : "Lun-Ven 8h-18h" → on sépare jours et plages.
    // On cherche une range de jours au début, puis une range de temps.
    const dayPartMatch = trimmed.match(/^([a-zé]+(?:\s*[-–au]+\s*[a-zé]+)?)\s+/)
    if (!dayPartMatch) continue
    const days = parseDayRange(dayPartMatch[1])
    if (!days) continue
    // Le reste = plage(s) horaire(s)
    const rest = trimmed.slice(dayPartMatch[0].length).trim()
    const ranges = rest.split(/\s*et\s*|\s+/).filter(Boolean)
    for (const r of ranges) {
      const tr = parseTimeRange(r)
      if (!tr) continue
      const [start, end] = tr
      if (days.has(dayIdx) && curMinutes >= start && curMinutes < end) {
        return true
      }
    }
  }
  return false
}

/** Indique si une chaîne d'horaires est parsable (non vide et structurée). */
export function hasParsableHours(hours: string | null | undefined): boolean {
  if (!hours || typeof hours !== 'string') return false
  const lower = hours.toLowerCase().trim()
  if (lower.length === 0) return false
  if (
    lower.includes('24/7') ||
    lower.includes('24h/24') ||
    lower.includes('7j/7') ||
    lower.includes('ouvert 24h')
  ) {
    return true
  }
  // Présence d'un token horaire "Nh" ou "NhMm"
  return /\d{1,2}h\d{0,2}/i.test(lower)
}

// ============================================================
// Helpers SOS silencieux — capture discrète photo + audio
// ============================================================

/**
 * Capture discrète d'une photo via getUserMedia (caméra frontale).
 * Retourne un dataURL JPEG, ou null si la permission est refusée /
 * l'API est indisponible. Aucun flash, aucun son.
 */
async function captureDiscreetPhoto(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return null
  }
  let stream: MediaStream | null = null
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user' },
      audio: false,
    })
    const video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    video.playsInline = true
    document.body.appendChild(video)
    video.style.position = 'fixed'
    video.style.width = '1px'
    video.style.height = '1px'
    video.style.opacity = '0'
    video.style.pointerEvents = 'none'
    video.style.top = '-10px'
    video.style.left = '-10px'
    await video.play()
    // Petit délai pour laisser la première frame se dessiner
    await new Promise((r) => setTimeout(r, 500))
    const w = video.videoWidth || 480
    const h = video.videoHeight || 640
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.6)
    return dataUrl
  } catch {
    // Permission refusée ou API indisponible — on renvoie null
    return null
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop())
    }
    // Nettoyage du <video> temporaire
    document.querySelectorAll('video').forEach((v) => {
      if (v.style.position === 'fixed' && v.style.width === '1px') {
        v.remove()
      }
    })
  }
}

/**
 * Enregistre `seconds` secondes d'audio ambiant via MediaRecorder.
 * Retourne un dataURL (audio/webm ou audio/mp4), ou null si
 * l'API est indisponible / permission refusée.
 */
async function captureAudioDataUrl(seconds = 5): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return null
  }
  if (typeof MediaRecorder === 'undefined') {
    return null
  }
  let stream: MediaStream | null = null
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const recorder = new MediaRecorder(stream)
    const chunks: BlobPart[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }
    const stopped = new Promise<string | null>((resolve) => {
      recorder.onstop = () => {
        try {
          const blob = new Blob(chunks, {
            type: recorder.mimeType || 'audio/webm',
          })
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => resolve(null)
          reader.readAsDataURL(blob)
        } catch {
          resolve(null)
        }
      }
    })
    recorder.start()
    setTimeout(() => {
      try {
        if (recorder.state !== 'inactive') recorder.stop()
      } catch {
        /* ignore */
      }
    }, seconds * 1000)
    return await stopped
  } catch {
    return null
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop())
    }
  }
}

/**
 * Envoie un SOS silencieux à /api/city/sos avec photo + audio + GPS.
 * Tolérant : si la photo ou l'audio échouent, on envoie quand même
 * le SOS sans ces champs.
 */
async function postSosSilencieux(payload: {
  plateId?: string
  qrToken?: string
  photoDataUrl?: string | null
  audioDataUrl?: string | null
  gpsLat?: number | null
  gpsLng?: number | null
  citizenPhone?: string | null
}): Promise<{ ok: true; sos: CitySos } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/city/sos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as {
      ok: boolean
      data?: { sos?: CitySos }
      error?: string
    } | null
    if (json?.ok && json.data?.sos) {
      return { ok: true, sos: json.data.sos }
    }
    return { ok: false, error: json?.error ?? 'Erreur inconnue' }
  } catch {
    return { ok: false, error: 'Erreur réseau. Réessayez.' }
  }
}

/**
 * Envoie un check-in école à /api/city/checkins.
 */
async function postCheckin(payload: {
  plateId: string
  citizenPhone: string
  status: 'arrived' | 'left' | 'sos'
}): Promise<{ ok: true; checkin: CityCheckin } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/city/checkins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as {
      ok: boolean
      data?: { checkin?: CityCheckin }
      error?: string
    } | null
    if (json?.ok && json.data?.checkin) {
      return { ok: true, checkin: json.data.checkin }
    }
    return { ok: false, error: json?.error ?? 'Erreur inconnue' }
  } catch {
    return { ok: false, error: 'Erreur réseau. Réessayez.' }
  }
}

/**
 * Inscrit un citoyen (téléphone + champs optionnels) à /api/city/citizens.
 *
 * NOTE (Task 9 — OTP) : la route exige désormais `verifiedOtp: true`.
 * L'appelant (CitizenRegistrationModal) garantit qu'un code OTP a été
 * vérifié juste avant via /otp + /verify-otp avant d'appeler onSubmit →
 * postCitizen. On joint donc systématiquement le flag ici.
 */
async function postCitizen(payload: {
  phone: string
  name?: string
  schoolName?: string
  parentPhone?: string
}): Promise<{ ok: true; citizen: CityCitizen } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/city/citizens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, verifiedOtp: true }),
    })
    const json = (await res.json().catch(() => null)) as {
      ok: boolean
      data?: { citizen?: CityCitizen }
      error?: string
    } | null
    if (json?.ok && json.data?.citizen) {
      return { ok: true, citizen: json.data.citizen }
    }
    return { ok: false, error: json?.error ?? 'Erreur inconnue' }
  } catch {
    return { ok: false, error: 'Erreur réseau. Réessayez.' }
  }
}

// ============================================================
// Catégories de commerce (module Artisans étendu)
// ============================================================

const BUSINESS_CATEGORIES: ReadonlyArray<{ id: string; label: string; color: string }> = [
  { id: 'all',         label: 'Tous',         color: '#00A651' },
  { id: 'Artisan',     label: 'Artisan',      color: '#00A651' },
  { id: 'Commerce',    label: 'Commerce',     color: '#0066CC' },
  { id: 'Restaurant',  label: 'Restaurant',   color: '#FF6B00' },
  { id: 'Coiffure',    label: 'Coiffure',     color: '#6B4C9A' },
  { id: 'Mécanicien',  label: 'Mécanicien',   color: '#8B0000' },
  { id: 'Téléphonie',  label: 'Téléphonie',   color: '#0026A3' },
  { id: 'Nettoyage',   label: 'Nettoyage',    color: '#008B8B' },
]

function businessCategoryColor(category: string): string {
  return (
    BUSINESS_CATEGORIES.find((c) => c.id === category)?.color ?? '#00A651'
  )
}

// ============================================================
// Gamification — fire-and-forget POST /api/city/citizens/:phone/points
// ------------------------------------------------------------
// Task 2-E · Feature #4 — Points wiring.
//
// Après chaque action citoyenne réussie (signalement, fraude fiscale,
// annonce de quartier, check-in école), on envoie un POST best-effort
// pour créditer les points. Aucun blocage de l'UI : si l'appel échoue
// (réseau, citoyen non inscrit, rate-limit), on ignore silencieusement.
//
// Sur succès (delta > 0), on toast "Vous avez gagné X points !" via
// la fonction toast passée en paramètre (la même que useToast()).
// ============================================================

type PointsAction = 'report' | 'tax_report' | 'quartier_ad' | 'checkin' | 'reward_convert'

/**
 * Crédite des points à un citoyen (best-effort, fire-and-forget).
 * Ne lance JAMAIS d'exception — les erreurs sont avalées silencieusement.
 *
 * @param phone      Téléphone du citoyen (format URL-safe).
 * @param action     Action citoyenne (report, tax_report, quartier_ad, checkin, reward_convert).
 * @param reference  Référence optionnelle (incidentId, taxReportId…).
 * @param toast      Fonction toast de useToast() — affiche "Vous avez gagné X points !" sur succès.
 */
async function firePointsAward(
  phone: string | null | undefined,
  action: PointsAction,
  reference?: string,
  toast?: (opts: { title: string; description?: string }) => void,
): Promise<void> {
  if (!phone || !toast) return
  try {
    const url = `/api/city/citizens/${encodeURIComponent(phone)}/points`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reference }),
    })
    const json = (await res.json().catch(() => null)) as {
      ok: boolean
      data?: { awarded?: number; newBalance?: number }
      error?: string
    } | null
    if (json?.ok && typeof json.data?.awarded === 'number' && json.data.awarded > 0) {
      toast({
        title: `Vous avez gagné ${json.data.awarded} points !`,
        description:
          typeof json.data.newBalance === 'number'
            ? `Votre solde : ${json.data.newBalance} points.`
            : undefined,
      })
    }
  } catch {
    /* best-effort — silencieux */
  }
}

// ============================================================
// Composant principal
// ============================================================

type Phase = 'loading' | 'welcome' | 'error' | 'main' | 'sub' | 'confirmation' | 'mes_signalements' | 'commerce_create'

type Confirmation = {
  emoji: string
  title: string
  service: string
  gpsSent: boolean
  timestamp: string
}

export function CityScanView({
  qrToken,
  onExit,
}: {
  qrToken: string
  onExit?: () => void
}) {
  // --- Mode QR code commerce (?shop=<token>) ---
  // Si l'URL contient ?shop=, on affiche directement la page du commerce
  // (menu, contact, commande) au lieu du menu citoyen général.
  // Wrapper sans hooks → pas de violation des rules-of-hooks.
  const shopToken = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('shop')
    : null
  if (shopToken) {
    return <ShopView token={shopToken} onExit={onExit} />
  }
  return <CityScanViewInner qrToken={qrToken} onExit={onExit} />
}

function CityScanViewInner({
  qrToken,
  onExit,
}: {
  qrToken: string
  onExit?: () => void
}) {
  const { toast } = useToast()

  // --- Langue (i18n) — FR / WO / EN, persistée dans localStorage ---
  // Récupérée au montage depuis localStorage (clé 'city_lang'). Défaut 'fr'.
  // Au changement, on persiste ET on met à jour setTtsLang() pour que la
  // voix Aminata utilise la bonne langue lors des prochains parler().
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window === 'undefined') return 'fr'
    try {
      const stored = localStorage.getItem('city_lang')
      if (stored === 'fr' || stored === 'wo' || stored === 'en') return stored
    } catch {
      /* ignore — SSR ou localStorage indisponible */
    }
    return 'fr'
  })
  useEffect(() => {
    try {
      localStorage.setItem('city_lang', lang)
    } catch {
      /* ignore */
    }
    // Synchro TTS — Wolof va fallback sur voix FR si indispo (warn console).
    setStaffTtsLang(LANG_TO_TTS[lang])
  }, [lang])
  // Translator mémorisé — re-créé uniquement quand lang change.
  const t = useMemo(() => makeTranslator(lang), [lang])

  // --- Phase & navigation ---
  const [phase, setPhase] = useState<Phase>('loading')
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  // --- SmartSearchBar : pré-sélection transmise au module après routing ---
  // (ex: category=eau pour "dégât des eaux", createMode pour "publier événement")
  const [intentPreselect, setIntentPreselect] = useState<Record<string, unknown> | null>(null)

  // --- Données plaque ---
  const [plate, setPlate] = useState<CityPlate | null>(null)
  const [plateError, setPlateError] = useState<string | null>(null)

  // --- Annonce vocale Aminata : 1 minute après la connexion au QR code ---
  // Quand la mairie poste une annonce, Aminata la lit vocalement au citoyen
  // 60s après son arrivée sur la page. Fire-once par plaque (ref).
  const announcedPlateRef = useRef<string | null>(null)
  useEffect(() => {
    if (!plate || announcedPlateRef.current === plate.id) return
    announcedPlateRef.current = plate.id
    const timer = setTimeout(async () => {
      try {
        const url = plate.district
          ? `/api/city/announcements?targetDistrict=${encodeURIComponent(plate.district)}`
          : '/api/city/announcements'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { announcements?: Array<{ title: string; message: string; status: string; targetDistrict?: string | null }> } }
          | null
        if (!json?.ok) return
        const active = (json.data?.announcements ?? []).filter((a) => {
          const statusOk = a.status === 'active' || a.status === 'scheduled'
          const districtOk = !a.targetDistrict || a.targetDistrict === '' || a.targetDistrict === plate.district
          return statusOk && districtOk
        })
        if (active.length === 0) return
        const latest = active[0]
        // Annonce vocale par Aminata
        parler(`Annonce de la mairie. ${latest.title}. ${latest.message}`)
      } catch {
        /* synthèse vocale ou réseau indisponible — on ignore */
      }
    }, 60_000) // 1 minute après la connexion
    return () => clearTimeout(timer)
  }, [plate])

  // --- États partagés des sous-vues (reset au changement de module) ---
  const [gpsConsent, setGpsConsent] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [category, setCategory] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // --- Artisans / Businesses étendus (chargés à la demande) ---
  const [artisans, setArtisans] = useState<CityArtisan[]>([])
  const [artisansLoading, setArtisansLoading] = useState(false)
  const [artisansLoaded, setArtisansLoaded] = useState(false)
  // Nouveau : liste étendue des commerces (module Artisans refactorisé)
  const [businesses, setBusinesses] = useState<CityBusiness[]>([])
  const [businessesLoading, setBusinessesLoading] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  // --- Citoyen (inscription légère pour école / SOS) ---
  const [citizenPhone, setCitizenPhone] = useState<string | null>(null)
  const [citizenName, setCitizenName] = useState<string | null>(null)
  const [showCitizenModal, setShowCitizenModal] = useState(false)
  const [citizenModalMode, setCitizenModalMode] = useState<'general' | 'school'>('general')
  const [citizenSubmitting, setCitizenSubmitting] = useState(false)
  // Resolver suspendu — permet à ensureCitizen() d'attendre la saisie.
  const citizenModalResolverRef = useRef<((phone: string | null) => void) | null>(null)

  // --- School checkin (vue école) : bascule vers le menu complet ---
  const [forceFullMenu, setForceFullMenu] = useState(false)

  // --- Orientation : position partagée ---
  const [sharedPos, setSharedPos] = useState<{ lat: number; lng: number } | null>(null)
  const [posCopied, setPosCopied] = useState(false)

  // --- Horloge mairie dynamique ---
  const currentHour = useCurrentHour()

  // --- Mode Nuit (19h-07h) : QR Chameleon ---
  // Certains modules (hideAtNight=true) disparaissent. "Signaler un incident"
  // reste visible avec un message "traité demain". Un badge lune s'affiche.
  const isNightMode = currentHour >= 19 || currentHour < 7
  const visibleModules = isNightMode
    ? MODULES.filter((m) => !m.hideAtNight)
    : MODULES

  // --- Badge "Mes signalements" (suivi par appareil, sans identification) ---
  // Compte les signalements ayant un statut mis à jour (in_progress ou
  // resolved) depuis la dernière ouverture. 0 = pas de badge. Vérifié au
  // montage, toutes les 60s, et au retour sur l'app (visibilitychange).
  const [signalementsUpdateCount, setSignalementsUpdateCount] = useState(0)
  const checkSignalementsUpdates = useCallback(async () => {
    const incidents = await fetchMyIncidents()
    if (incidents.length === 0) {
      setSignalementsUpdateCount(0)
      return
    }
    setSignalementsUpdateCount(countUpdatesSinceLastView(incidents))
  }, [])
  useEffect(() => {
    // Vérification immédiate au montage
    void checkSignalementsUpdates()
    // Poll toutes les 60 secondes
    const interval = setInterval(() => {
      void checkSignalementsUpdates()
    }, 60_000)
    // Vérification au retour sur l'app (PWA regagne le focus)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkSignalementsUpdates()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [checkSignalementsUpdates])

  // --- QR premium côté citoyen ---
  const [premiumQrUrl, setPremiumQrUrl] = useState<string | null>(null)

  // --- Thème visuel de la page citoyenne (signaletique | modern) ---
  // Récupéré une fois au montage depuis /api/city/qr-theme.
  // Par défaut 'signaletique' (style actuel) tant que l'API n'a pas répondu.
  const [qrTheme, setQrTheme] = useState<QrTheme>('signaletique')
  useEffect(() => {
    fetch('/api/city/qr-theme', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { ok?: boolean; data?: { theme?: QrTheme } }) => {
        if (d?.ok && d.data?.theme) setQrTheme(d.data.theme)
      })
      .catch(() => {})
  }, [])

  // --- Configuration personnalisable du QR citoyen ---
  // Titre / sous-titre d'accueil et services municipaux, configurables
  // par la mairie via /api/city/qr-config. Récupéré une fois au montage.
  // Tant que l'API n'a pas répondu, qrConfig reste null → les vues utilisent
  // leurs valeurs codées en dur (isNight greeting, MAIRIE_SERVICES…).
  // servicePhones (téléphones / horaires / email / tarif des services mairie
  // + urgences) est propagé à MairieView et UrgenceView pour remplacer les
  // valeurs codées en dur des cartes.
  const [qrConfig, setQrConfig] = useState<{
    qrTitle: string
    qrSubtitle: string
    aminataName: string
    mairieServices: Array<{ label: string; phone: string }>
    servicePhones?: ServicePhones
    mairieOpenDays?: string
    mairieOpenHour?: number
    mairieCloseHour?: number
  } | null>(null)
  useEffect(() => {
    fetch('/api/city/qr-config', { cache: 'no-store' })
      .then((r) => r.json())
      .then(
        (d: {
          ok?: boolean
          data?: {
            qrTitle?: string
            qrSubtitle?: string
            aminataName?: string
            mairieServices?: Array<{ label: string; phone: string }>
            servicePhones?: ServicePhones
            mairieOpenDays?: string
            mairieOpenHour?: number
            mairieCloseHour?: number
          }
        }) => {
          if (d?.ok && d.data) {
            setQrConfig({
              qrTitle: d.data.qrTitle ?? '',
              qrSubtitle: d.data.qrSubtitle ?? '',
              aminataName: d.data.aminataName ?? 'Aminata',
              mairieServices: Array.isArray(d.data.mairieServices)
                ? d.data.mairieServices
                : [],
              servicePhones: d.data.servicePhones ?? {},
              mairieOpenDays: d.data.mairieOpenDays,
              mairieOpenHour: d.data.mairieOpenHour,
              mairieCloseHour: d.data.mairieCloseHour,
            })
          }
        },
      )
      .catch(() => {})
  }, [])

  // --- Logo de la mairie (affiché sur la page d'entrée + page principale) ---
  const [welcomeLogo, setWelcomeLogo] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/city/logo')
      .then((r) => r.json())
      .then((d: { ok?: boolean; data?: { logoUrl?: string | null } }) => {
        if (d?.ok && d.data?.logoUrl) setWelcomeLogo(d.data.logoUrl)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!plate) return
    const compose = async () => {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://feedback.qrbags.com'
      const qrUrl = qrServerUrl(`${origin}/?cityPlate=${plate.qrToken}`, 300)
      try {
        // Logo depuis localStorage (configuré par la mairie)
        let logoUrl: string | null = null
        try { logoUrl = localStorage.getItem('city_logo_url') } catch { /* ignore */ }
        const composed = await composeQrPremium(qrUrl, logoUrl, plate.plateNumber, 'Dakar')
        setPremiumQrUrl(composed)
      } catch {
        setPremiumQrUrl(qrUrl)
      }
    }
    compose()
  }, [plate])

  // ---------------------------------------------------------------
  // 1. Chargement initial : résolution de la plaque par qrToken
  // ---------------------------------------------------------------
  useEffect(() => {
    let cancelled = false
    setPhase('loading')
    setPlateError(null)

    ;(async () => {
      // Helper : cache la plaque en localStorage (offline + redirect PWA)
      const cachePlate = (p: CityPlate) => {
        try {
          localStorage.setItem(`city_plate_${qrToken}`, JSON.stringify(p))
          localStorage.setItem('city_last_plate', qrToken)
        } catch { /* ignore quota */ }
      }
      // Helper : tente de lire la plaque depuis le cache (mode offline)
      const readCachedPlate = (): CityPlate | null => {
        try {
          const raw = localStorage.getItem(`city_plate_${qrToken}`)
          if (!raw) return null
          return JSON.parse(raw) as CityPlate
        } catch { return null }
      }

      try {
        const res = await fetch('/api/city/plates', { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as {
          ok: boolean
          data?: { plates?: CityPlate[] }
          error?: string
        } | null
        if (cancelled) return
        if (!json?.ok || !Array.isArray(json.data?.plates)) {
          // Service indisponible — fallback cache offline si disponible
          const cached = readCachedPlate()
          if (cached) {
            setPlate(cached)
            setPhase('welcome')
            return
          }
          setPlateError(json?.error ?? 'Service indisponible')
          setPhase('error')
          return
        }
        const found = json.data.plates.find(
          (p) => p.qrToken === qrToken && p.status === 'active',
        )
        if (!found) {
          // Plaque non trouvée (peut-être inactive) — fallback cache offline
          const cached = readCachedPlate()
          if (cached) {
            setPlate(cached)
            setPhase('welcome')
            return
          }
          setPlateError('Ce QR code est introuvable')
          setPhase('error')
          return
        }
        // Succès : cache la plaque pour usage offline + redirect PWA standalone
        cachePlate(found)
        setPlate(found)
        setPhase('welcome')
      } catch {
        if (cancelled) return
        // Hors ligne : fallback cache offline (la PWA reste utilisable)
        const cached = readCachedPlate()
        if (cached) {
          setPlate(cached)
          setPhase('welcome')
          return
        }
        setPlateError('Connexion impossible. Vérifiez votre réseau.')
        setPhase('error')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [qrToken])

  // ---------------------------------------------------------------
  // 2. Reset des sous-vues au changement de module
  // ---------------------------------------------------------------
  useEffect(() => {
    setGpsConsent(false)
    setGpsLoading(false)
    setCategory(null)
    setDescription('')
    setSubmitting(false)
    setSharedPos(null)
    setPosCopied(false)
  }, [activeModule])

  // ---------------------------------------------------------------
  // 3. Chargement paresseux des artisans (module 🛠️)
  //    Utilise Haversine : si la plaque a un GPS, on filtre à ≤500m
  // ---------------------------------------------------------------
  useEffect(() => {
    if (activeModule !== 'artisans' || artisansLoaded) return
    let cancelled = false
    setArtisansLoading(true)
    ;(async () => {
      try {
        const params = new URLSearchParams()
        // TOUJOURS passer le district (filtre principal par zone de la plaque)
        // + GPS si disponible (affinage distance Haversine côté serveur).
        if (plate?.district) {
          params.set('district', plate.district)
        }
        if (plate?.lat != null && plate?.lng != null) {
          params.set('lat', String(plate.lat))
          params.set('lng', String(plate.lng))
          params.set('radius', '5000')
        }
        const res = await fetch(`/api/city/artisans?${params.toString()}`, {
          cache: 'no-store',
        })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { artisans: CityArtisan[] } }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.artisans)) {
          setArtisans(json.data.artisans)
          setArtisansLoaded(true)
        }
      } catch {
        /* réseau down — liste vide */
      } finally {
        if (!cancelled) setArtisansLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [activeModule, artisansLoaded, plate?.district, plate?.lat, plate?.lng])

  // ---------------------------------------------------------------
  // 3b. Chargement paresseux des commerces étendus (module 🛠️)
  //     GET /api/city/businesses?lat&lng&radius=500&category=...
  //     Refetch à chaque changement de catégorie sélectionnée.
  // ---------------------------------------------------------------
  useEffect(() => {
    if (activeModule !== 'artisans') return
    let cancelled = false
    setBusinessesLoading(true)
    ;(async () => {
      try {
        const params = new URLSearchParams()
        // TOUJOURS passer le district (filtre principal) + GPS si disponible
        if (plate?.district) {
          params.set('district', plate.district)
        }
        if (plate?.lat != null && plate?.lng != null) {
          params.set('lat', String(plate.lat))
          params.set('lng', String(plate.lng))
          params.set('radius', '5000')
        }
        if (selectedCategory !== 'all') {
          params.set('category', selectedCategory)
        }
        const res = await fetch(`/api/city/businesses?${params.toString()}`, {
          cache: 'no-store',
        })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { businesses?: CityBusiness[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.businesses)) {
          setBusinesses(json.data.businesses)
        } else {
          setBusinesses([])
        }
      } catch {
        if (!cancelled) setBusinesses([])
      } finally {
        if (!cancelled) setBusinessesLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [activeModule, plate?.lat, plate?.lng, plate?.district, selectedCategory])

  // ---------------------------------------------------------------
  // 3c. ensureCitizen — promesse qui ouvre le modal d'inscription
  //     et résoud le téléphone saisi. Si le citoyen est déjà inscrit,
  //     résoud immédiatement sans ouvrir le modal.
  // ---------------------------------------------------------------
  const ensureCitizen = useCallback(
    async (mode: 'general' | 'school' = 'general'): Promise<string | null> => {
      if (citizenPhone) return citizenPhone
      setCitizenModalMode(mode)
      return new Promise<string | null>((resolve) => {
        citizenModalResolverRef.current = resolve
        setShowCitizenModal(true)
      })
    },
    [citizenPhone],
  )

  const handleCitizenSubmit = useCallback(
    async (data: {
      phone: string
      name?: string
      schoolName?: string
      parentPhone?: string
    }) => {
      setCitizenSubmitting(true)
      const result = await postCitizen(data)
      setCitizenSubmitting(false)
      if (result.ok) {
        setCitizenPhone(result.citizen.phone)
        if (result.citizen.name) setCitizenName(result.citizen.name)
        setShowCitizenModal(false)
        citizenModalResolverRef.current?.(result.citizen.phone)
        citizenModalResolverRef.current = null
        toast({
          title: 'Inscription réussie',
          description: `Bienvenue${result.citizen.name ? `, ${result.citizen.name}` : ''}.`,
        })
        return true
      }
      toast({
        title: 'Inscription impossible',
        description: result.error,
      })
      return false
    },
    [toast],
  )

  const handleCitizenCancel = useCallback(() => {
    setShowCitizenModal(false)
    citizenModalResolverRef.current?.(null)
    citizenModalResolverRef.current = null
  }, [])

  // ---------------------------------------------------------------
  // 4. Gestionnaire d'envoi d'incident (centralisé)
  // ---------------------------------------------------------------
  const handleSubmitIncident = useCallback(
    async (payload: {
      type: string
      category?: string
      description?: string
      requireGps?: boolean
      confirmation: Confirmation
    }) => {
      if (!plate) return
      // VOIX — Aminata confirme la demande DANS le geste utilisateur
      // (clic sur le bouton d'envoi). iOS Safari et Chrome mobile
      // exigent que speechSynthesis.speak() soit appelé synchronement
      // dans un handler de geste ; un appel différé (après await fetch)
      // est ignoré silencieusement. On parle donc ICI, avant tout await,
      // avec le message construit depuis la payload (titre + service).
      // Le détail GPS éventuel reste visible à l'écran de confirmation.
      try {
        parler(buildAminataConfirmation(payload.confirmation))
      } catch {
        /* ignore — synthèse vocale indisponible */
      }
      setSubmitting(true)

      // GPS : PLUS de capture côté citoyen. La géolocalisation utilisée par
      // la mairie est celle de la PLAQUE (renseignée à la création de la
      // plaque). L'agent voit directement la carte Google Maps dans le
      // dashboard. Le citoyen n'a plus à consentir à partager sa position.

      const result = await postIncident({
        qrToken: plate.qrToken,
        type: payload.type,
        category: payload.category,
        description: payload.description,
        // Téléphone citoyen (si le citoyen s'est inscrit via la modale
        // d'inscription légère) : permet au serveur de générer un message
        // WhatsApp de confirmation à destination du citoyen.
        citizenPhone: citizenPhone ?? undefined,
      })

      setSubmitting(false)

      if (!result.ok) {
        toast({
          title: 'Envoi impossible',
          description: result.error,
        })
        return
      }

      // WhatsApp — si le serveur a généré un lien de confirmation citoyen
      // (citizenPhone fourni OU extrait de la description), on l'ouvre dans
      // un nouvel onglet pour que le citoyen reçoive sa référence. V1 : le
      // clic reste manuel côté citoyen (zéro coût API WhatsApp Cloud).
      if (result.whatsapp?.citizen?.url && typeof window !== 'undefined') {
        window.open(result.whatsapp.citizen.url, '_blank', 'noopener,noreferrer')
      }

      // Confirmation : on enrichit avec le service réellement notifié
      // (renvoyé par le serveur — Police / Senelec / ONAS / Mairie).
      const serviceNotified =
        result.incident.assignedTo ?? payload.confirmation.service
      setConfirmation({
        ...payload.confirmation,
        service: `${serviceNotified} notifié`,
        gpsSent: false,
        timestamp: result.incident.createdAt,
      })

      // Suivi par appareil — on stocke l'ID du signalement pour
      // alimentert "Mes signalements" (badge + voix) sans identification.
      addSignalementId(result.incident.id)

      // Gamification — fire-and-forget +10 points pour un signalement.
      // Best-effort : si le citoyen n'est pas inscrit, l'appel 404 et on
      // ignore silencieusement (le signalement reste validé).
      void firePointsAward(
        citizenPhone,
        'report',
        result.incident.id,
        toast,
      )

      setPhase('confirmation')
    },
    [plate, citizenPhone, toast],
  )

  // ---------------------------------------------------------------
  // 5. Contact artisan (mock — incrémentation locale + fire-and-forget)
  // ---------------------------------------------------------------
  const handleContactArtisan = useCallback(
    (artisan: CityArtisan) => {
      // Incrément optimiste local (feedback immédiat)
      setArtisans((prev) =>
        prev.map((a) =>
          a.id === artisan.id ? { ...a, contactCount: a.contactCount + 1 } : a,
        ),
      )
      // Fire-and-forget : POST vers un endpoint de contact (mock pour l'instant).
      // L'endpoint n'existe pas encore côté serveur — on tolère l'échec.
      fetch(`/api/city/artisans/${artisan.id}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken: plate?.qrToken }),
      }).catch(() => undefined)
      toast({
        title: `Appel lancé à ${artisan.name}`,
        description: `${artisan.trade} · ${artisan.phone}`,
      })
    },
    [plate?.qrToken, toast],
  )

  // ---------------------------------------------------------------
  // 5b. Contact commerce étendu (ArtisansView refactorisé)
  //     Incrément optimiste + fire-and-forget vers /api/city/businesses/:id/contact
  //     NOTE — la voix (parler) est déclenchée côté <BusinessCard> dans le geste
  //     utilisateur (iOS Safari exige que speechSynthesis.speak() soit appelé
  //     synchronement dans le handler de clic). On ne parle PAS ici pour éviter
  //     une double synthèse entre le bouton Appeler et le bouton WhatsApp.
  // ---------------------------------------------------------------
  const handleContactBusiness = useCallback(
    (business: CityBusiness) => {
      // VOIX — avant toute opération (geste utilisateur iOS).
      // Le message précis (Appeler vs WhatsApp) est prononcé côté <BusinessCard>.
      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === business.id
            ? { ...b, contactCount: (b.contactCount ?? 0) + 1 }
            : b,
        ),
      )
      fetch(`/api/city/businesses/${business.id}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken: plate?.qrToken }),
      }).catch(() => undefined)
      toast({
        title: `Contact lancé à ${business.name}`,
        description: `${business.trade} · ${business.phone}`,
      })
    },
    [plate?.qrToken, toast],
  )

  // ---------------------------------------------------------------
  // 6. Navigation entre vues
  // ---------------------------------------------------------------
  const openModule = (id: ModuleId) => {
    setActiveModule(id)
    setPhase('sub')
  }
  const backToMain = () => {
    setActiveModule(null)
    setConfirmation(null)
    setIntentPreselect(null)
    // Si on revient d'une sous-vue ouverte depuis SchoolCheckinView,
    // on conserve forceFullMenu=true pour rester sur le menu complet.
    setPhase('main')
  }
  // --- SmartSearchBar : route l'intention détectée vers le bon module ---
  // Appelé après detectIntent(). Ouvre le module + prononce l'intro Aminata.
  const routeIntent = (
    module: import('@/lib/city-intent-router').IntentModule,
    preselect?: import('@/lib/city-intent-router').IntentPreselect,
    voiceIntro?: string,
  ) => {
    // Commerce create → phase dédiée (nouveau formulaire public)
    if (module === 'commerce_create') {
      setIntentPreselect(preselect ? (preselect as Record<string, unknown>) : null)
      setPhase('commerce_create')
      if (voiceIntro) {
        try { parler(voiceIntro) } catch { /* ignore */ }
      }
      return
    }
    // RDV → module mairie (le RDV est dans Mairie Dynamique)
    if (module === 'rdv') {
      setIntentPreselect({ rdvFocus: true })
      setActiveModule('mairie')
      setPhase('sub')
      if (voiceIntro) {
        try { parler(voiceIntro) } catch { /* ignore */ }
      }
      return
    }
    // Modules standards — mappe IntentModule → ModuleId
    const moduleIdMap: Partial<Record<string, ModuleId>> = {
      urgence: 'urgence',
      signalement: 'signalement',
      artisans: 'artisans',
      mairie: 'mairie',
      tax_fraud: 'tax_fraud',
      itineraire: 'itineraire',
      sante: 'sante',
      quartier_ads: 'quartier_ads',
      ecoles: 'ecoles',
      agenda: 'agenda',
      objets: 'objets',
      bons_plans: 'bons_plans',
    }
    const targetModule = moduleIdMap[module]
    if (!targetModule) return
    setIntentPreselect(preselect ? (preselect as Record<string, unknown>) : null)
    setActiveModule(targetModule)
    setPhase('sub')
    if (voiceIntro) {
      try { parler(voiceIntro) } catch { /* ignore */ }
    }
  }
  const openFullMenu = () => {
    setForceFullMenu(true)
    setPhase('main')
  }
  // Mes signalements — ouvre la vue historique citoyen (phase dédiée).
  // Voix d'Aminata : si des signalements ont été mis à jour (en cours /
  // résolus) depuis la dernière visite, Aminata annonce le nombre. Puis
  // on enregistre la visite (lastViewed=now) pour effacer le badge.
  const openMesSignalements = () => {
    if (signalementsUpdateCount > 0) {
      try {
        parler(
          signalementsUpdateCount === 1
            ? 'Votre signalement a été traité par la mairie.'
            : `${signalementsUpdateCount} de vos signalements ont été traités par la mairie.`,
        )
      } catch {
        /* synthèse vocale indisponible — on ignore */
      }
    }
    setLastViewedNow()
    setSignalementsUpdateCount(0)
    setPhase('mes_signalements')
  }

  // ============================================================
  // Rendu
  // ============================================================

  // --- Conteneur racine : fond clair #FAFAF7 ---
  const rootClass =
    'relative min-h-screen w-full text-[#1A1A1A] antialiased'
  const rootStyle: React.CSSProperties = {
    backgroundColor: COLORS.bg,
  }

  // Lien Google Fonts Inter — injecté uniquement si le thème 'modern'
  // est actif. Next.js hoiste automatiquement ce <link> vers le <head>.
  const interFontLinkEl = qrTheme === 'modern' ? (
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
  ) : null

  // ---------------------------------------------------------------
  // 6.1. Phase loading
  // ---------------------------------------------------------------
  if (phase === 'loading') {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
          <Loader2 className="size-10 animate-spin text-[#0066CC]" />
          <p
            className="text-lg font-medium text-[#1A1A1A]/80"
            style={TITLE_FONT}
          >
            Connexion à votre quartier…
          </p>
          <p className="text-sm text-[#1A1A1A]/50">
            {(qrConfig?.aminataName ?? 'Aminata')} identifie votre plaque QR
          </p>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.1b. Phase welcome — page d'entrée (débloque la voix navigateur)
  // Style signalétique aéroport — harmonisé avec la page principale
  // ---------------------------------------------------------------
  if (phase === 'welcome' && plate) {
    // Nom de l'assistante vocale + salutation adaptée à l'heure :
    // 06h-18h → "Bonjour", 18h-06h → "Bonsoir" (Task 4).
    const welcomeName = qrConfig?.aminataName ?? 'Aminata'
    const welcomeIsEvening = currentHour >= 18 || currentHour < 6
    const welcomeIsNightMode = isNightMode
    const welcomeText = `${welcomeIsEvening ? 'Bonsoir' : 'Bonjour'}, je suis ${welcomeName}, votre guide. Vous êtes à ${plate.label}${
      plate.district ? `, quartier ${plate.district}` : ''
    }. Cliquez sur les rubriques ci-dessous pour accéder aux services.`

    const handleEnter = () => {
      try {
        parler(welcomeText)
      } catch { /* ignore */ }
      setPhase('main')
    }

    const tcWelcome = THEMES[qrTheme]
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        {/* Fond bleu signalétique (harmonisé avec header page principale) */}
        <div
          className="flex min-h-screen flex-col items-center justify-center px-6 text-center"
          style={{ background: tcWelcome.headerBg }}
        >
          {/* Carte d'accueil — tuile blanche arrondie (style signalétique) */}
          <div
            className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl"
            style={{ borderRadius: '28px' }}
          >
            {/* Language picker — FR / WO / EN (à côté du logo mairie) */}
            <div className="mb-4 flex items-center justify-center gap-1.5">
              <Globe className="size-3.5 text-[#1A1A1A]/40" />
              {(['fr', 'wo', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide transition',
                    lang === l
                      ? 'bg-[#0026A3] text-white shadow'
                      : 'bg-[#F5F5F5] text-[#1A1A1A]/60 hover:bg-[#EAEAEA]',
                  )}
                  aria-label={`Langue ${l}`}
                  aria-pressed={lang === l}
                >
                  {l}
                </button>
              ))}
            </div>

            {/* Avatar — logo de la mairie (ou emoji fallback) */}
            <div className="relative mx-auto mb-5">
              <div
                className="flex h-32 w-32 items-center justify-center rounded-2xl shadow-lg mx-auto overflow-hidden"
                style={{
                  background: welcomeLogo ? '#FFFFFF' : '#FFD700',
                  borderRadius: '20px',
                }}
              >
                {welcomeLogo ? (
                  <img src={welcomeLogo} alt="Logo mairie" className="h-28 w-28 rounded-xl object-cover" />
                ) : (
                  <span className="text-6xl">👋</span>
                )}
              </div>
              {/* Anneau pulsant jaune */}
              <div
                className="absolute inset-0 rounded-2xl mx-auto"
                style={{
                  border: '3px solid rgba(255,221,0,0.5)',
                  borderRadius: '22px',
                  animation: 'pulse 2s infinite',
                  width: '128px',
                  height: '128px',
                  margin: '0 auto',
                }}
              />
            </div>

            {/* Titre principal — traduit via t() */}
            <h1
              className="mb-2 text-2xl font-bold text-[#1A1A1A]"
              style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
            >
              {t(welcomeIsEvening ? 'welcome_title_evening' : 'welcome_title', { name: welcomeName })}
            </h1>

            {/* Sous-titre */}
            <p className="mb-6 text-sm font-bold uppercase tracking-wider text-[#0026A3]">
              {t('welcome_subtitle')}
            </p>

            {/* Badge Mode Nuit (19h-07h) — QR Chameleon */}
            {welcomeIsNightMode && (
              <div className="mb-6 flex items-center justify-center gap-2 rounded-xl bg-[#0D4FA5]/10 px-4 py-2.5">
                <Moon className="size-4 text-[#0D4FA5]" />
                <span className="text-xs font-bold uppercase tracking-wide text-[#0D4FA5]">
                  Mode Nuit — Services restreints
                </span>
              </div>
            )}

            {/* Carte lieu — tuile bleue signalétique */}
            <div
              className="mb-6 flex items-center gap-3 rounded-2xl p-4"
              style={{ background: tcWelcome.headerBg, borderRadius: tcWelcome.cardRadius }}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white">
                <span className="text-xl">📍</span>
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-bold text-white">{plate.label}</p>
                {plate.district && (
                  <p className="truncate text-xs text-white/70">
                    {plate.district} · Dakar
                  </p>
                )}
              </div>
            </div>

            {/* SmartSearchBar — barre de recherche intelligente par langage naturel */}
            <div className="mb-4">
              <SmartSearchBar
                onRoute={(module, preselect, voiceIntro) => {
                  // Le submit est un geste utilisateur → débloque la voix
                  try { parler(welcomeText) } catch { /* ignore */ }
                  // Petit délai pour laisser le welcomeText démarrer, puis route
                  // (routeIntent parlera l'intro du module, qui annulera le welcomeText)
                  setTimeout(() => routeIntent(module, preselect, voiceIntro), 300)
                }}
                onNoMatch={() => {
                  // Aucune intention détectée → on entre dans le menu normal
                  try { parler(welcomeText) } catch { /* ignore */ }
                  setPhase('main')
                }}
              />
            </div>

            {/* Bouton principal — panneau jaune signalétique */}
            <button
              type="button"
              onClick={handleEnter}
              className="flex w-full items-center justify-center gap-3 rounded-2xl px-8 py-5 text-base font-bold uppercase tracking-wide shadow-lg transition-all hover:-translate-y-1 hover:shadow-2xl active:scale-[0.98]"
              style={{
                background: '#FFD700',
                color: '#1A1A1A',
                borderRadius: '16px',
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              <span className="text-2xl">▶</span>
              <span>{t('welcome_access_services')}</span>
            </button>

            {/* Note */}
            <div
              className="mt-5 flex items-center gap-2 rounded-xl px-4 py-3"
              style={{ background: '#F5F5F5' }}
            >
              <span className="text-lg">📱</span>
              <p className="text-left text-xs text-[#1A1A1A]/60">
                {t('welcome_sound_hint', { name: welcomeName })}
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.1c. Phase mes_signalements — historique citoyen
  // ---------------------------------------------------------------
  if (phase === 'mes_signalements' && plate) {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <MesSignalementsView
          plate={plate}
          onBack={backToMain}
        />
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.1d. Phase commerce_create — formulaire public commerce (status=pending)
  // Ouvert par la SmartSearchBar quand le citoyen tape "créer ma page restaurant"
  // ---------------------------------------------------------------
  if (phase === 'commerce_create' && plate) {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <CommerceCreateForm
          plate={plate}
          onBack={backToMain}
        />
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.2. Phase error
  // ---------------------------------------------------------------
  if (phase === 'error') {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
          <div
            className="flex size-20 items-center justify-center rounded-full bg-[#E30613]/10"
            aria-hidden
          >
            <AlertTriangle className="size-10 text-[#E30613]" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              {plateError ?? 'Ce QR code est introuvable'}
            </h1>
            <p className="text-sm text-[#1A1A1A]/60">
              Cette plaque n&apos;est peut-être pas encore installée ou a été
              désactivée par la mairie.
            </p>
          </div>
          <Button
            onClick={onExit}
            variant="outline"
            className="rounded-full border-[#1A1A1A]/20 bg-white px-6"
          >
            <ArrowLeft className="size-4" />
            Retour
          </Button>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.3. Phase confirmation (shared)
  // ---------------------------------------------------------------
  if (phase === 'confirmation' && confirmation && plate) {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <ConfirmationView
          confirmation={confirmation}
          plateNumber={plate.plateNumber}
          onBack={backToMain}
        />
      </div>
    )
  }

  // --- À partir d'ici, plate est forcément défini ---
  if (!plate) {
    return null
  }

  // ---------------------------------------------------------------
  // 6.4. Phase sub (sous-vue module)
  // ---------------------------------------------------------------
  if (phase === 'sub' && activeModule) {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <SubViewShell
          plate={plate}
          module={MODULES.find((m) => m.id === activeModule)!}
          onBack={backToMain}
          theme={qrTheme}
        >
          {activeModule === 'urgence' && (
            <UrgenceView
              plate={plate}
              citizenPhone={citizenPhone}
              onEnsureCitizen={ensureCitizen}
              gpsConsent={gpsConsent}
              setGpsConsent={setGpsConsent}
              gpsLoading={gpsLoading}
              submitting={submitting}
              onSubmit={handleSubmitIncident}
              servicePhones={qrConfig?.servicePhones}
            />
          )}
          {activeModule === 'signalement' && (
            <SignalementView
              category={category}
              setCategory={setCategory}
              description={description}
              setDescription={setDescription}
              gpsConsent={gpsConsent}
              setGpsConsent={setGpsConsent}
              gpsLoading={gpsLoading}
              submitting={submitting}
              isNightMode={isNightMode}
              onSubmit={handleSubmitIncident}
            />
          )}
          {activeModule === 'orientation' && (
            <OrientationView
              sharedPos={sharedPos}
              setSharedPos={setSharedPos}
              posCopied={posCopied}
              setPosCopied={setPosCopied}
              submitting={submitting}
              onSubmit={handleSubmitIncident}
            />
          )}
          {activeModule === 'artisans' && (
            <ArtisansView
              businesses={businesses}
              loading={businessesLoading}
              district={plate.district}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onContact={handleContactBusiness}
              plate={plate}
            />
          )}
          {activeModule === 'mairie' && (
            <MairieView currentHour={currentHour} plate={plate} qrConfig={qrConfig} />
          )}
          {activeModule === 'tax_fraud' && (
            <TaxFraudView
              plate={plate}
              gpsConsent={gpsConsent}
              setGpsConsent={setGpsConsent}
              gpsLoading={gpsLoading}
              setGpsLoading={setGpsLoading}
              submitting={submitting}
              setSubmitting={setSubmitting}
              registeredPhone={citizenPhone}
              onSubmitSuccess={(data) => {
                setConfirmation({
                  emoji: '🚨',
                  title: 'Signalement envoyé',
                  service: data.reward ? `Récompense: ${data.reward.amount} FCFA` : 'Agent de recouvrement notifié',
                  gpsSent: !!data.gpsLat,
                  timestamp: new Date().toLocaleTimeString('fr-FR'),
                })
                // Gamification — +50 points pour signalement fraude fiscale.
                void firePointsAward(citizenPhone, 'tax_report', undefined, toast)
                setPhase('confirmation')
              }}
            />
          )}
          {activeModule === 'itineraire' && <ItineraireView plate={plate} />}
          {activeModule === 'sante' && <SanteView plate={plate} />}
          {activeModule === 'quartier_ads' && (
            <QuartierAdsView plate={plate} citizenPhone={citizenPhone} toast={toast} />
          )}
          {activeModule === 'ecoles' && <SchoolsView plate={plate} />}
          {activeModule === 'agenda' && <AgendaView plate={plate} />}
          {activeModule === 'objets' && <LostFoundView plate={plate} />}
          {activeModule === 'bons_plans' && <BonsPlansView plate={plate} />}
        </SubViewShell>

        {/* Overlay d'inscription citoyenne (SOS silencieux / école) */}
        {showCitizenModal && (
          <CitizenRegistrationModal
            open={showCitizenModal}
            mode={citizenModalMode}
            plateLabel={plate.label}
            submitting={citizenSubmitting}
            onSubmit={handleCitizenSubmit}
            onClose={handleCitizenCancel}
          />
        )}
      </div>
    )
  }

  // ---------------------------------------------------------------
  // 6.5. Phase main — Signalétique aéroport (panneaux jaunes/bleus)
  //      OU SchoolCheckinView si la plaque est de type 'ecole'
  //      et que le citoyen n'a pas demandé le menu complet.
  // ---------------------------------------------------------------
  const isSchoolPlate = plate.plateType === 'ecole'
  if (isSchoolPlate && !forceFullMenu) {
    return (
      <div className={rootClass} style={rootStyle}>
        {interFontLinkEl}
        <SchoolCheckinView
          plate={plate}
          citizenPhone={citizenPhone}
          citizenName={citizenName}
          currentHour={currentHour}
          aminataName={qrConfig?.aminataName ?? 'Aminata'}
          onEnsureCitizen={(mode) => ensureCitizen(mode)}
          onOpenFullMenu={openFullMenu}
        />
        {showCitizenModal && (
          <CitizenRegistrationModal
            open={showCitizenModal}
            mode={citizenModalMode}
            plateLabel={plate.label}
            submitting={citizenSubmitting}
            onSubmit={handleCitizenSubmit}
            onClose={handleCitizenCancel}
          />
        )}
      </div>
    )
  }
  return (
    <div className={rootClass} style={rootStyle}>
      {interFontLinkEl}
      <MainView
        plate={plate}
        onOpenModule={openModule}
        onExit={onExit}
        currentHour={currentHour}
        theme={qrTheme}
        qrConfig={qrConfig}
        lang={lang}
        t={t}
        onLangChange={setLang}
        citizenPhone={citizenPhone}
        onOpenMesSignalements={openMesSignalements}
        signalementsUpdateCount={signalementsUpdateCount}
        visibleModules={visibleModules}
      />
      {showCitizenModal && (
        <CitizenRegistrationModal
          open={showCitizenModal}
          mode={citizenModalMode}
          plateLabel={plate.label}
          submitting={citizenSubmitting}
          onSubmit={handleCitizenSubmit}
          onClose={handleCitizenCancel}
        />
      )}
    </div>
  )
}

// ============================================================
// MainView — Signalétique aéroport style wayfinding
// ============================================================

function MainView({
  plate,
  onOpenModule,
  onExit,
  currentHour,
  theme,
  qrConfig,
  lang,
  t,
  onLangChange,
  citizenPhone,
  onOpenMesSignalements,
  signalementsUpdateCount,
  visibleModules,
}: {
  plate: CityPlate
  onOpenModule: (id: ModuleId) => void
  onExit?: () => void
  currentHour: number
  theme: QrTheme
  qrConfig?: {
    qrTitle: string
    qrSubtitle: string
    aminataName: string
    mairieServices: Array<{ label: string; phone: string }>
    servicePhones?: ServicePhones
    mairieOpenDays?: string
    mairieOpenHour?: number
    mairieCloseHour?: number
  } | null
  /** Langue UI courante (FR / WO / EN). */
  lang: Lang
  /** Translateur t(key, vars?) créé via makeTranslator(lang). */
  t: (key: string, vars?: Record<string, string | number>) => string
  /** Callback de changement de langue (persistant localStorage). */
  onLangChange: (l: Lang) => void
  /** Téléphone du citoyen si inscrit (null sinon). */
  citizenPhone?: string | null
  /** Ouvre la vue "Mes signalements". */
  onOpenMesSignalements?: () => void
  /** Nombre de signalements mis à jour (badge visuel sur le bouton). 0 = pas de badge. */
  signalementsUpdateCount?: number
  /** Modules visibles (filtrés par Mode Nuit si actif). */
  visibleModules: ReadonlyArray<ModuleConfig>
}) {
  const isNight = currentHour >= 22 || currentHour < 6
  // --- Salutation adaptée à l'heure (Task 4) ---
  //   • 06h-18h → "Bonjour" (matin / journée)
  //   • 18h-22h → "Bonsoir" (soirée)
  //   • 22h-06h → "Bonsoir" (nuit) + "🌙 Service nuit actif"
  // isNight reste réservé au sous-titre « Service nuit actif » (22h-06h).
  const isEvening = currentHour >= 18 || currentHour < 6
  const aminataName = qrConfig?.aminataName ?? 'Aminata'

  // "Plus de services" — les 4 premiers modules sont toujours visibles,
  // les autres sont regroupés sous un bouton dépliable pour éviter
  // de surcharger la page d'accueil.
  const [showMoreServices, setShowMoreServices] = useState(false)

  // Logo de la mairie — fetch depuis l'API (stocké en base par le dashboard)
  const [mairieLogo, setMairieLogo] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/city/logo')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.data?.logoUrl) setMairieLogo(d.data.logoUrl)
      })
      .catch(() => {})
  }, [])

  // --- PWA : "Aminata dans ma poche" ---
  // On capture l'événement `beforeinstallprompt` (Chrome/Edge Android) pour
  // pouvoir déclencher l'installation au clic. iOS Safari ne déclenche jamais
  // cet événement : on garde alors le bouton visible et on ouvre une MODALE
  // d'instructions manuelles (Partager → Sur l'écran d'accueil sur iOS,
  // menu ⋮ → Installer l'application sur Android). On masque aussi le bouton
  // quand la PWA est déjà lancée en mode standalone (installée).
  const { toast } = useToast()
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null)
  const [showInstallModal, setShowInstallModal] = useState(false)
  const installPlatform = useMemo(() => detectInstallPlatform(), [])
  const alreadyInstalled = useMemo(() => isRunningStandalone(), [])
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }
    // L'événement appinstalled permet de recharger proprement vers la
    // PWA standalone (Chrome le déclenche après installation réussie).
    const installed = () => {
      setDeferredPrompt(null)
      toast({
        title: 'Aminata installée',
        description: 'L’application est maintenant sur votre écran d’accueil.',
      })
    }
    window.addEventListener('beforeinstallprompt', handler)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('appinstalled', installed)
    }
  }, [toast])

  // Configuration du thème visuel (signaletique = par défaut, modern = alternatif)
  // tc.modules[mod.id] fournit bg / textColor / iconBg par module.
  const tc = THEMES[theme]

  return (
    <div
      className="mx-auto min-h-screen max-w-md p-3"
      style={{ backgroundColor: tc.pageBg, fontFamily: tc.fontFamily }}
    >
      {/* === HEADER — panneau bleu signalétique arrondi === */}
      <header
        className="relative overflow-hidden px-5 pb-6 pt-5 shadow-xl"
        style={{ background: tc.headerBg, borderRadius: tc.headerRadius }}
      >
        {/* Top bar: logo + language picker */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Tuile blanche avec logo mairie (ou emoji fallback) */}
            <div className="flex h-16 w-16 items-center justify-center bg-white" style={{ borderRadius: '14px' }}>
              {mairieLogo ? (
                <img src={mairieLogo} alt="Logo mairie" className="h-14 w-14 rounded-lg object-cover" />
              ) : (
                <span className="text-2xl">👋</span>
              )}
            </div>
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-white">
                {aminataName.toUpperCase()}
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/60">
                Votre Quartier
              </p>
            </div>
          </div>
          {/* Language picker — 3 petits boutons (FR / WO / EN) */}
          <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
            {(['fr', 'wo', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => onLangChange(l)}
                className={cn(
                  'rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition',
                  lang === l
                    ? 'bg-white text-[#0026A3] shadow'
                    : 'text-white/70 hover:bg-white/15',
                )}
                aria-label={`Langue ${l}`}
                aria-pressed={lang === l}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Greeting — traduit via t() si qrTitle non customisé */}
        <h1 className="mt-5 text-2xl font-bold leading-tight text-white">
          {qrConfig?.qrTitle && qrConfig.qrTitle !== 'Bonjour, je suis Aminata.'
            ? qrConfig.qrTitle
            : t(isEvening ? 'welcome_title_evening' : 'welcome_title', { name: aminataName })}
        </h1>
        <p className="mt-1 text-sm text-white/80">
          {isNight ? '🌙 Service nuit actif.' : (qrConfig?.qrSubtitle ?? 'Je suis là pour vous aider dans votre quartier.')}
        </p>

        {/* Location — tuile blanche signalétique arrondie */}
        <div className="mt-4 flex items-center gap-3 bg-white px-4 py-3" style={{ borderRadius: '16px' }}>
          <div className="flex h-10 w-10 items-center justify-center bg-[#0026A3]" style={{ borderRadius: '10px' }}>
            <span className="text-xl">📍</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#1A1A1A]">{plate.label}</p>
            <p className="truncate text-xs text-[#1A1A1A]/60">
              {plate.district ? `${plate.district} · ` : ''}Dakar · #{plate.plateNumber}
            </p>
          </div>
        </div>

        {/* Bouton "Mes signalements" — pleine largeur avec badge visuel */}
        {/* Quand la mairie traite un signalement (statut in_progress ou
            resolved), un point rouge + compteur s'affiche. Au clic, Aminata
            annonce vocalement le nombre de signalements traités. */}
        {onOpenMesSignalements && (
          <button
            type="button"
            onClick={onOpenMesSignalements}
            className="relative mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FFD700] px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A] shadow transition hover:-translate-y-0.5 hover:shadow-lg"
            aria-label={t('mes_signalements')}
          >
            <ClipboardList className="size-4" />
            {t('mes_signalements')}
            {(signalementsUpdateCount ?? 0) > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-[#E30613] px-1.5 py-0.5 text-[10px] font-bold text-white shadow ring-2 ring-white">
                {signalementsUpdateCount}
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E30613] opacity-60" />
              </span>
            )}
          </button>
        )}
      </header>


      <Dialog open={showInstallModal} onOpenChange={setShowInstallModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Installer Aminata sur mon téléphone</DialogTitle>
            <DialogDescription>
              Aminata fonctionne comme une application native, même hors
              connexion. Suivez les étapes selon votre téléphone.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            {installPlatform === 'ios' && (
              <ol className="list-decimal space-y-2 pl-5 text-foreground">
                <li>
                  Appuyez sur le bouton <strong>Partager</strong>{' '}
                  <span aria-hidden="true">⎋</span> dans la barre du bas de
                  Safari.
                </li>
                <li>
                  Sélectionnez <strong>« Sur l'écran d'accueil »</strong>.
                </li>
                <li>
                  Appuyez sur <strong>Ajouter</strong> en haut à droite.
                </li>
              </ol>
            )}

            {installPlatform === 'android' && (
              <ol className="list-decimal space-y-2 pl-5 text-foreground">
                <li>
                  Appuyez sur le menu <strong>(⋮)</strong> en haut à droite
                  de Chrome.
                </li>
                <li>
                  Sélectionnez <strong>« Installer l'application »</strong>.
                </li>
                <li>Confirmez en appuyant sur <strong>Installer</strong>.</li>
              </ol>
            )}

            {installPlatform === 'desktop' && (
              <ol className="list-decimal space-y-2 pl-5 text-foreground">
                <li>
                  Cliquez sur l'icône <strong>Installer</strong>{' '}
                  <span aria-hidden="true">⊕</span> dans la barre d'adresse
                  de Chrome/Edge.
                </li>
                <li>Confirmez l'installation.</li>
              </ol>
            )}

            <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
              Astuce : une fois installée, Aminata s'ouvre en plein écran,
              comme une application, et reste disponible même sans réseau.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              onClick={() => setShowInstallModal(false)}
            >
              J'ai compris
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* === LIVE BAR === */}
      <div
        className="mt-3 flex items-center justify-between px-5 py-2 text-[11px] font-bold uppercase tracking-wider"
        style={{ background: tc.liveBarBg, color: tc.liveBarText, borderRadius: '12px' }}
      >
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#FFD700]" style={{ animation: 'pulse 1.5s infinite' }} />
          <span>EN DIRECT</span>
        </div>
        <span className="text-white/60">👥 1 247 CIT. CONNECTÉS</span>
      </div>

      {/* === PANNEAUX SIGNALÉTIQUES === */}
      <main className="mt-3 flex flex-col gap-3">
        {(showMoreServices ? visibleModules : visibleModules.slice(0, 4)).map((mod) => {
          // Couleurs du module depuis la config du thème
          const modStyle = tc.modules[mod.id]
          const isInverted = modStyle.textColor === '#FFFFFF'
          const bgColor = modStyle.bg
          const textColor = modStyle.textColor
          const arrowBg = isInverted ? '#FFFFFF' : '#FFFFFF'
          const arrowColor = '#1A1A1A'

          // Visual emphasis on the tax_fraud card : stronger shadow + red ring
          const isTaxFraud = mod.id === 'tax_fraud'

          return (
            <button
              key={mod.id}
              onClick={() => onOpenModule(mod.id)}
              className={cn(
                'group relative flex items-center gap-4 rounded-2xl p-4 shadow-lg transition-all hover:-translate-y-1 hover:shadow-2xl active:scale-[0.98]',
                isTaxFraud && 'ring-2 ring-[#E30613]/60 ring-offset-2',
              )}
              style={{
                background: bgColor,
                borderRadius: tc.cardRadius,
                color: textColor,
                ...(isTaxFraud
                  ? { boxShadow: '0 10px 25px rgba(227,6,19,0.25), 0 0 0 2px rgba(227,6,19,0.15)' }
                  : {}),
              }}
            >
              {/* Tuile photo réelle (gauche) — remplace l'émoji du module */}
              <div
                className="h-14 w-14 shrink-0 overflow-hidden transition-transform group-hover:scale-110"
                style={{
                  borderRadius: tc.iconTileRadius,
                }}
              >
                <SmartImg
                  sources={imageSourcesFor(CITY_MODULE_PHOTOS, mod.id)}
                  alt={mod.title}
                  className="h-14 w-14"
                />
              </div>

              {/* Texte central */}
              <div className="min-w-0 flex-1 text-left">
                <h2
                  className="text-base font-bold uppercase leading-tight tracking-wide"
                  style={{ color: textColor, fontFamily: tc.fontFamily }}
                >
                  {/* Titre traduit via t() — fallback sur mod.title si pas de clé */}
                  {t(MODULE_TITLE_KEYS[mod.id] ?? '') || mod.title}
                </h2>
                <p
                  className="mt-0.5 text-xs leading-snug"
                  style={{ color: isInverted ? 'rgba(255,255,255,0.7)' : 'rgba(26,26,26,0.6)' }}
                >
                  {mod.desc}
                </p>
                <p
                  className="mt-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: isInverted ? tc.liveBarText : '#0026A3' }}
                >
                  {mod.sub}
                </p>
              </div>

              {/* Cercle flèche blanche (droite) */}
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-1"
                style={{
                  background: arrowBg,
                }}
              >
                <svg
                  width="20" height="20" viewBox="0 0 24 24" fill="none"
                  stroke={arrowColor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>

              {/* Badge spécial (urgence SOS) — traduit */}
              {mod.id === 'urgence' && (
                <span
                  className="absolute right-4 top-4 rounded-md bg-[#FFD700] px-2 py-0.5 text-[10px] font-bold uppercase text-[#1A1A1A]"
                >
                  {t('sos_button')}
                </span>
              )}
              {/* Badge ANTI-FRAUDE IA (tax_fraud) — emphase visuelle */}
              {mod.id === 'tax_fraud' && (
                <span
                  className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-[#E30613] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-md"
                  style={{ animation: 'sosPulse 2.5s infinite' }}
                >
                  <Sparkles className="size-2.5" />
                  ANTI-FRAUDE IA
                </span>
              )}
            </button>
          )
        })}

        {/* === BOUTON "PLUS DE SERVICES" === */}
        <button
          onClick={() => setShowMoreServices((v) => !v)}
          className="group flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed py-4 text-center transition-all hover:-translate-y-0.5"
          style={{
            borderColor: showMoreServices ? '#E30613' : '#0026A3',
            borderRadius: tc.cardRadius,
            color: showMoreServices ? '#E30613' : '#0026A3',
            fontFamily: tc.fontFamily,
            background: showMoreServices ? 'rgba(227,6,19,0.03)' : 'rgba(27,42,140,0.03)',
          }}
        >
          <span className="text-sm font-bold uppercase tracking-wide">
            {showMoreServices ? t('see_less') : t('more_services')}
          </span>
          <svg
            className="transition-transform group-hover:scale-110"
            width="20" height="20" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ transform: showMoreServices ? 'rotate(180deg)' : 'none' }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </main>

      {/* === SOS FLOATING === */}
      <button
        onClick={() => onOpenModule('urgence')}
        className="fixed bottom-6 right-6 z-50 flex h-16 w-16 items-center justify-center rounded-full font-bold text-white shadow-2xl transition-transform hover:scale-110"
        style={{
          background: '#E30613',
          border: '4px solid white',
          animation: 'sosPulse 2s infinite',
        }}
        aria-label={t('sos_button')}
      >
        <span className="text-sm">{t('sos_button')}</span>
      </button>
      {/* Le bouton "Aminata dans ma poche" a été supprimé de la page QR code
          sur demande. La PWA reste installable via l'UI native du navigateur
          (icône installer dans la barre d'adresse Chrome / menu Partager iOS).
          Une fois installée, la PWA s'ouvre sur la dernière plaque visitée
          (redirect standalone dans page.tsx via city_last_plate localStorage). */}

      {/* === FOOTER === */}
      <footer className="px-4 pb-24 pt-5 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1A1A1A]/40">
          ✨ {aminataName.toUpperCase()} — VOTRE QUARTIER CONNECTÉ
        </p>
      </footer>

      <style>{`
        @keyframes sosPulse {
          0%, 100% { box-shadow: 0 15px 40px rgba(227,6,19,0.5); transform: scale(1); }
          50% { box-shadow: 0 15px 50px rgba(227,6,19,0.8); transform: scale(1.05); }
        }
      `}</style>
    </div>
  )
}

// ============================================================
// SubViewShell — coquille commune aux 5 sous-vues
// ============================================================

function SubViewShell({
  plate,
  module: mod,
  onBack,
  theme,
  children,
}: {
  plate: CityPlate
  module: ModuleConfig
  onBack: () => void
  theme: QrTheme
  children: React.ReactNode
}) {
  // Configuration du thème visuel — les en-têtes de sous-vue utilisent
  // les mêmes couleurs (pleines ou dégradés) que les cartes de la page
  // principale, pour une cohérence visuelle totale.
  const tc = THEMES[theme]
  const modStyle = tc.modules[mod.id]
  const headerBg = modStyle.bg
  const headerText = modStyle.textColor
  const isInverted = headerText === '#FFFFFF'

  return (
    <div
      className="mx-auto flex min-h-screen max-w-md flex-col"
      style={{ backgroundColor: tc.pageBg, fontFamily: tc.fontFamily }}
    >
      {/* Header signalétique — harmonisé avec page principale */}
      <header
        className="px-5 pb-5 pt-5 shadow-lg"
        style={{ background: headerBg }}
      >
        {/* Bouton retour — tuile blanche signalétique */}
        <button
          onClick={onBack}
          className="mb-4 flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider transition hover:bg-white/90"
          style={{ color: '#1A1A1A' }}
        >
          <span>←</span>
          <span>Retour</span>
        </button>

        <div className="flex items-center gap-3">
          {/* Tuile photo réelle — remplace l'émoji du module */}
          <div
            className="h-14 w-14 shrink-0 overflow-hidden"
            style={{ borderRadius: tc.iconTileRadius }}
          >
            <SmartImg
              sources={imageSourcesFor(CITY_MODULE_PHOTOS, mod.id)}
              alt={mod.title}
              className="h-14 w-14"
            />
          </div>
          <div>
            <h1
              className="text-lg font-bold uppercase leading-tight tracking-wide"
              style={{ color: headerText, fontFamily: tc.fontFamily }}
            >
              {mod.title}
            </h1>
            <p
              className="mt-0.5 text-xs font-medium"
              style={{ color: isInverted ? 'rgba(255,255,255,0.7)' : 'rgba(26,26,26,0.6)' }}
            >
              Plaque {plate.plateNumber} · {plate.district ?? 'Dakar'}
            </p>
          </div>
        </div>
      </header>

      {/* Contenu */}
      <main className="flex-1 px-4 py-6">{children}</main>
    </div>
  )
}

// ============================================================
// 1. UrgenceView (rouge) — Police / Pompiers / SAMU + agression
//    + SOS silencieux (appui long 3 s) avec photo + audio
// ============================================================

/** Durée d'appui long requise pour déclencher le SOS silencieux. */
const SOS_HOLD_MS = 3000

// ============================================================
// URGENCE_TABS — cartes d'entrée du module Urgence
// ------------------------------------------------------------
// Pattern « page d'accueil → page d'infos » : 5 catégories d'urgence
// (SOS silencieux, Police, Pompiers, SAMU, Mes contacts). Cliquer sur une
// carte ouvre la page d'infos dédiée avec un bouton retour. La structrure
// est compatible avec ServiceCard (cf. ServiceCardList).
// ============================================================
type UrgenceTabId = 'sos' | 'police' | 'pompiers' | 'samu' | 'contacts'

const URGENCE_TABS: ReadonlyArray<{
  id: UrgenceTabId
  label: string
  emoji: string
  desc: string
  sub: string
  bg: string
  text: string
}> = [
  { id: 'sos',      label: 'SOS Silencieux',         emoji: '🚨', desc: 'Alerte silencieuse à la Police',  sub: 'URGENCE VITALE',      bg: '#E30613', text: '#FFFFFF' },
  { id: 'police',   label: 'Police',                 emoji: '📞', desc: 'Appel direct 17',                 sub: 'SÉCURITÉ',            bg: '#1A1A1A', text: '#FFFFFF' },
  { id: 'pompiers', label: 'Pompiers',               emoji: '🔥', desc: 'Incendie, secours 18',            sub: 'INCENDIE & SECOURS',  bg: '#DC2626', text: '#FFFFFF' },
  { id: 'samu',     label: 'SAMU / Urgences',        emoji: '🏥', desc: 'Urgences médicales 1515',         sub: 'URGENCES MÉDICALES',  bg: '#059669', text: '#FFFFFF' },
  { id: 'contacts', label: 'Mes contacts d’urgence', emoji: '👤', desc: 'Famille, amis à prévenir',        sub: 'CONTACTS PERSONNELS', bg: '#FFD700', text: '#1A1A1A' },
]

function UrgenceView({
  plate,
  citizenPhone,
  onEnsureCitizen,
  gpsConsent,
  setGpsConsent,
  gpsLoading,
  submitting,
  onSubmit,
  servicePhones,
}: {
  plate: CityPlate
  citizenPhone: string | null
  onEnsureCitizen: (mode?: 'general' | 'school') => Promise<string | null>
  gpsConsent: boolean
  setGpsConsent: (v: boolean) => void
  gpsLoading: boolean
  submitting: boolean
  onSubmit: (payload: {
    type: string
    category?: string
    description?: string
    requireGps?: boolean
    confirmation: Confirmation
  }) => void
  /** Téléphones d'urgence configurés par la mairie (Police / Pompiers / SAMU).
   *  Propagés depuis CityScanView via /api/city/qr-config. Repli sur les
   *  numéros nationaux (17 / 18 / 1515) si non configurés. */
  servicePhones?: ServicePhones
}) {
  const { toast } = useToast()

  // Résolution des numéros d'urgence : priorité à la configuration mairie,
  // repli sur les numéros nationaux (17 / 18 / 1515) si champ vide ou absent.
  const policePhone =
    servicePhones?.police?.phone?.trim() || DEFAULT_SERVICE_PHONES.police!.phone!
  const pompiersPhone =
    servicePhones?.pompiers?.phone?.trim() || DEFAULT_SERVICE_PHONES.pompiers!.phone!
  const samuPhone =
    servicePhones?.samu?.phone?.trim() || DEFAULT_SERVICE_PHONES.samu!.phone!

  // --- SOS silencieux : état local ---
  const longPressTimerRef = useRef<number | null>(null)
  const progressTimerRef = useRef<number | null>(null)
  const [sosHolding, setSosHolding] = useState(false)
  const [sosProgress, setSosProgress] = useState(0) // 0..100
  const [sosSending, setSosSending] = useState(false)
  const [sosSent, setSosSent] = useState(false)

  // --- Navigation carte → page d'infos ---
  // null = liste des cartes d'urgence (style page d'accueil).
  // Non-null = page d'infos de la catégorie sélectionnée (avec bouton retour).
  const [urgenceTab, setUrgenceTab] = useState<UrgenceTabId | null>(null)

  // Cleanup à la fermeture du composant.
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
      if (progressTimerRef.current) clearInterval(progressTimerRef.current)
    }
  }, [])

  /**
   * Déclenche effectivement le SOS silencieux : capture photo + audio,
   * récupère le GPS, identifie le citoyen si besoin, puis POST /api/city/sos.
   * Tolérant : si la photo / audio / GPS échouent, on envoie quand même.
   */
  const triggerSosSilencieux = async () => {
    // Reset UI d'appui
    setSosHolding(false)
    setSosProgress(0)
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current)
      progressTimerRef.current = null
    }
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }

    setSosSending(true)

    // 1. Capture discrète photo + audio + GPS en parallèle (tolérant).
    const [photo, audio, pos] = await Promise.all([
      captureDiscreetPhoto(),
      captureAudioDataUrl(5),
      captureGps(),
    ])

    if (!photo && !audio) {
      // On prévient mais on continue d'envoyer le SOS sans média.
      toast({
        title: 'SOS silencieux',
        description:
          "Caméra/micro refusés. Envoi du SOS sans photo ni audio.",
      })
    }

    // 2. Identifier le citoyen (phone) — non bloquant si annulé.
    let phone: string | null = citizenPhone
    if (!phone) {
      try {
        phone = await onEnsureCitizen('general')
      } catch {
        phone = null
      }
    }

    // 3. POST /api/city/sos
    const result = await postSosSilencieux({
      plateId: plate.id,
      qrToken: plate.qrToken,
      photoDataUrl: photo,
      audioDataUrl: audio,
      gpsLat: pos?.lat,
      gpsLng: pos?.lng,
      citizenPhone: phone,
    })

    setSosSending(false)

    if (result.ok) {
      setSosSent(true)
      // Voix discrète — message court, sans alarme sonore.
      try {
        parler('S O S envoyé. Les secours sont alertés.')
      } catch {
        /* ignore */
      }
      toast({
        title: 'SOS silencieux envoyé',
        description: 'Les secours ont été alertés discrètement.',
      })
    } else {
      toast({
        title: 'SOS partiellement envoyé',
        description: result.error,
      })
    }
  }

  /** Lance le minuteur d'appui long + le timer de progression. */
  const startLongPress = () => {
    if (sosSending || sosSent) return
    setSosHolding(true)
    setSosProgress(0)
    const startTime = Date.now()
    progressTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime
      const pct = Math.min(100, (elapsed / SOS_HOLD_MS) * 100)
      setSosProgress(pct)
    }, 50) as unknown as number
    longPressTimerRef.current = window.setTimeout(() => {
      // Déclenchement effectif après 3 s d'appui continu.
      void triggerSosSilencieux()
    }, SOS_HOLD_MS) as unknown as number
  }

  /** Annule l'appui long (le doigt quitte le bouton avant 3 s). */
  const cancelLongPress = () => {
    setSosHolding(false)
    setSosProgress(0)
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current)
      progressTimerRef.current = null
    }
  }

  // Rayon du cercle de progression (calculé pour le SVG).
  const radius = 28
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - sosProgress / 100)

  return (
    <div className="space-y-5">
      {/* === Cartes d'urgence (style page d'accueil) ===
          null = liste des cartes d'urgence. non-null = page d'infos + retour.
          5 catégories : SOS silencieux, Police, Pompiers, SAMU, Mes contacts. */}
      {!urgenceTab ? (
        <ServiceCardList
          cards={URGENCE_TABS}
          onSelect={(id) => setUrgenceTab(id as UrgenceTabId)}
        />
      ) : (
        <div className="space-y-5">
          <ServiceBackButton
            label="Retour aux urgences"
            onClick={() => setUrgenceTab(null)}
          />

          {/* === Onglet « SOS silencieux » === */}
          {/* Reprise intégrale de l'interface existante : consentement GPS,
              bouton long-press 3 s avec cercle de progression, capture photo
              + audio discrète, et signalement silencieux d'agression. */}
          {urgenceTab === 'sos' && (
            <>
              {/* Consentement GPS */}
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-4 shadow-sm">
                <input
                  type="checkbox"
                  checked={gpsConsent}
                  onChange={(e) => setGpsConsent(e.target.checked)}
                  className="mt-1 size-5 accent-[#E30613]"
                />
                <span className="text-sm text-[#1A1A1A]/80">
                  <strong className="font-semibold">
                    J&apos;autorise l&apos;envoi de ma position GPS aux secours.
                  </strong>
                  <br />
                  <span className="text-xs text-[#1A1A1A]/50">
                    Optionnel. Sans consentement, seul l&apos;appel vocal est transmis.
                  </span>
                </span>
              </label>

              {/* === SOS SILENCIEUX — appui long 3 s === */}
              <div className="rounded-2xl bg-[#1A1A1A] p-4 text-white shadow-lg">
                <div className="mb-3 flex items-center gap-2">
                  <Hand className="size-5 text-[#FFD700]" />
                  <h3 className="text-sm font-bold text-white" style={TITLE_FONT}>
                    SOS silencieux
                  </h3>
                </div>
                <p className="mb-3 text-xs leading-relaxed text-white/75">
                  Maintenez <strong className="text-[#FFD700]">3 secondes</strong> pour
                  envoyer un SOS silencieux avec photo et audio aux secours. Aucun son
                  n&apos;est émis — votre sécurité n&apos;est pas compromise.
                </p>

                {/* Bouton long-press avec cercle de progression SVG */}
                <div className="flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onPointerDown={startLongPress}
                    onPointerUp={cancelLongPress}
                    onPointerLeave={cancelLongPress}
                    onPointerCancel={cancelLongPress}
                    disabled={sosSending || sosSent}
                    className="relative flex h-20 w-20 touch-none select-none items-center justify-center rounded-full bg-[#E30613] shadow-xl transition-transform active:scale-95 disabled:opacity-60"
                    aria-label="Maintenir 3 secondes pour envoyer un SOS silencieux"
                  >
                    {/* Cercle de progression */}
                    <svg
                      className="absolute inset-0 -rotate-90"
                      width="80"
                      height="80"
                      viewBox="0 0 80 80"
                    >
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke="rgba(255,255,255,0.15)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke="#FFD700"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        style={{ transition: sosHolding ? 'none' : 'stroke-dashoffset 0.2s' }}
                      />
                    </svg>
                    {sosSending ? (
                      <Loader2 className="size-7 animate-spin text-white" />
                    ) : sosSent ? (
                      <Check className="size-8 text-white" />
                    ) : (
                      <span className="text-2xl">🤫</span>
                    )}
                  </button>

                  {/* Texte sous le bouton */}
                  {sosSending ? (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#FFD700]">
                      <Camera className="size-3" />
                      <Mic className="size-3" />
                      Capture discrète en cours…
                    </p>
                  ) : sosSent ? (
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-[#00A651]/20 px-3 py-1 text-xs font-bold text-[#00A651]">
                      <Check className="size-3" />
                      SOS envoyé
                    </p>
                  ) : sosHolding ? (
                    <p className="text-xs font-semibold text-[#FFD700]">
                      Maintenez… {Math.round(sosProgress)}%
                    </p>
                  ) : (
                    <p className="text-xs text-white/60">
                      Appui long requis (3 s)
                    </p>
                  )}
                </div>

                {/* Icônes discrètes : photo + audio */}
                <div className="mt-3 flex items-center justify-center gap-4 text-[10px] uppercase tracking-wider text-white/40">
                  <span className="inline-flex items-center gap-1">
                    <Camera className="size-3" /> Photo
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mic className="size-3" /> Audio 5 s
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3" /> GPS
                  </span>
                </div>
              </div>

              {/* Signaler une agression (silencieux) — version courte via /api/city/incidents */}
              <div className="rounded-2xl bg-[#E30613]/5 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Shield className="size-5 text-[#E30613]" />
                  <h3 className="text-sm font-bold text-[#E30613]" style={TITLE_FONT}>
                    Signaler une agression
                  </h3>
                </div>
                <p className="mb-3 text-xs text-[#1A1A1A]/60">
                  Envoie un signalement silencieux à la Police avec votre plaque. Aucun
                  appel n&apos;est passé — votre sécurité n&apos;est pas compromise.
                </p>
                <Button
                  onClick={() =>
                    onSubmit({
                      type: 'emergency',
                      category: 'sécurité',
                      description: 'Agression signalée',
                      confirmation: {
                        emoji: '🆘',
                        title: 'Urgence envoyée',
                        service: 'Police alertée',
                        gpsSent: false,
                        timestamp: new Date().toISOString(),
                      },
                    })
                  }
                  disabled={submitting || gpsLoading}
                  className="w-full rounded-xl bg-[#E30613] text-white hover:bg-[#c50511]"
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <AlertTriangle className="size-4" />
                  )}
                  Signaler une agression
                </Button>
              </div>

              {gpsLoading && (
                <p className="flex items-center justify-center gap-2 text-xs text-[#1A1A1A]/50">
                  <Loader2 className="size-3 animate-spin" />
                  Acquisition du signal GPS…
                </p>
              )}
            </>
          )}

          {/* === Onglet « Police » === */}
          {urgenceTab === 'police' && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, 'police')}
                alt="Police"
                className="mx-auto mb-3 size-16 rounded-full shadow-md ring-4 ring-[#1A1A1A]/10"
                imgClassName="rounded-full"
              />
              <h3 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                POLICE
              </h3>
              <p className="mt-1 text-sm text-[#1A1A1A]/60">
                Appel direct · gratuit · 24h/24
              </p>
              <a
                href={`tel:${policePhone}`}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1A1A] px-4 py-4 text-base font-bold text-white shadow-lg transition hover:bg-[#333] active:scale-[0.98]"
              >
                <Phone className="size-5" />
                Appeler le {policePhone}
              </a>
            </div>
          )}

          {/* === Onglet « Pompiers » === */}
          {urgenceTab === 'pompiers' && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, 'pompiers')}
                alt="Pompiers"
                className="mx-auto mb-3 size-16 rounded-full shadow-md ring-4 ring-[#DC2626]/20"
                imgClassName="rounded-full"
              />
              <h3 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                POMPIERS
              </h3>
              <p className="mt-1 text-sm text-[#1A1A1A]/60">
                Incendie & secours · 24h/24
              </p>
              <a
                href={`tel:${pompiersPhone}`}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#DC2626] px-4 py-4 text-base font-bold text-white shadow-lg transition hover:bg-[#B91C1C] active:scale-[0.98]"
              >
                <Phone className="size-5" />
                Appeler le {pompiersPhone}
              </a>
            </div>
          )}

          {/* === Onglet « SAMU / Urgences » === */}
          {urgenceTab === 'samu' && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, 'samu')}
                alt="SAMU / Urgences"
                className="mx-auto mb-3 size-16 rounded-full shadow-md ring-4 ring-[#059669]/20"
                imgClassName="rounded-full"
              />
              <h3 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                SAMU / URGENCES
              </h3>
              <p className="mt-1 text-sm text-[#1A1A1A]/60">
                Urgences médicales · 24h/24
              </p>
              <a
                href={`tel:${samuPhone}`}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 py-4 text-base font-bold text-white shadow-lg transition hover:bg-[#047857] active:scale-[0.98]"
              >
                <Phone className="size-5" />
                Appeler le {samuPhone}
              </a>
            </div>
          )}

          {/* === Onglet « Mes contacts d'urgence » === */}
          {urgenceTab === 'contacts' && (
            <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, 'contacts')}
                alt="Mes contacts d’urgence"
                className="mx-auto mb-3 size-16 rounded-full shadow-md ring-4 ring-[#FFD700]/40"
                imgClassName="rounded-full"
              />
              <h3 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                Mes contacts d&apos;urgence
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1A1A1A]/60">
                Ajoutez vos contacts personnels à prévenir en cas d&apos;urgence :
                famille, amis proches, voisins. Cette fonctionnalité sera
                disponible prochainement.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// 2. SignalementView (orange) — 6 catégories + description + GPS
// ============================================================

// SIGNALEMENT_TABS — cartes d'entrée du module Signalement (page d'accueil
// → page d'infos). Les ids correspondent exactement aux ids de CATEGORIES
// (voirie, éclairage, eau, propreté, sécurité, transport) : cliquer sur une
// carte positionne l'état `category` du parent et déclenche l'affichage du
// formulaire (description + GPS + envoi) avec bouton retour. Compatible
// ServiceCard (cf. ServiceCardList).
const SIGNALEMENT_TABS: ReadonlyArray<{
  id: string
  label: string
  emoji: string
  desc: string
  sub: string
  bg: string
  text: string
}> = [
  { id: 'voirie',    label: 'Voirie',     emoji: '🛣️', desc: 'Nid-de-poule, trou, chaussée',   sub: 'MAIRIE',  bg: '#3B82F6', text: '#FFFFFF' },
  { id: 'éclairage', label: 'Éclairage',  emoji: '💡', desc: 'Lampadaire en panne',           sub: 'SENELEC', bg: '#F59E0B', text: '#1A1A1A' },
  { id: 'eau',       label: 'Eau',        emoji: '💧', desc: 'Fuite, coupure, débordement',   sub: 'ONAS',    bg: '#06B6D4', text: '#FFFFFF' },
  { id: 'propreté',  label: 'Propreté',   emoji: '🗑️', desc: 'Déchets, tags, dépôt sauvage',  sub: 'MAIRIE',  bg: '#10B981', text: '#FFFFFF' },
  { id: 'sécurité',  label: 'Sécurité',   emoji: '🔒', desc: 'Incivilité, trouble, agression',sub: 'POLICE',  bg: '#EF4444', text: '#FFFFFF' },
  { id: 'transport', label: 'Transport',  emoji: '🚌', desc: 'Arrêt, bus, gare routière',     sub: 'MAIRIE',  bg: '#8B5CF6', text: '#FFFFFF' },
]

function SignalementView({
  category,
  setCategory,
  description,
  setDescription,
  gpsConsent,
  setGpsConsent,
  gpsLoading,
  submitting,
  onSubmit,
  isNightMode = false,
}: {
  category: string | null
  setCategory: (v: string | null) => void
  description: string
  setDescription: (v: string) => void
  gpsConsent: boolean
  setGpsConsent: (v: boolean) => void
  gpsLoading: boolean
  submitting: boolean
  isNightMode?: boolean
  onSubmit: (payload: {
    type: string
    category?: string
    description?: string
    confirmation: Confirmation
  }) => void
}) {
  const selected = CATEGORIES.find((c) => c.id === category) ?? null

  const handleSubmit = () => {
    if (!selected) {
      return
    }
    onSubmit({
      type: 'report',
      category: selected.id,
      description: description.trim() || undefined,
      confirmation: {
        emoji: '🟠',
        title: isNightMode ? 'Signalement enregistré' : 'Signalement transmis',
        service: isNightMode
          ? `${selected.service} — Traité dès 8h demain matin`
          : `${selected.service} notifié`,
        gpsSent: false,
        timestamp: new Date().toISOString(),
      },
    })
  }

  return (
    <div className="space-y-5">
      {/* Banner Mode Nuit — signalement traité demain */}
      {isNightMode && (
        <div className="flex items-center gap-2 rounded-xl bg-[#0D4FA5]/10 px-4 py-3">
          <Moon className="size-4 shrink-0 text-[#0D4FA5]" />
          <p className="text-xs font-medium text-[#0D4FA5]">
            Mode Nuit — Votre signalement sera <strong>traité dès 8h demain matin</strong>. Pour une urgence, utilisez le module Urgence & Sécurité (SOS).
          </p>
        </div>
      )}
      {/* === Cartes catégories (style page d'accueil) ===
          null = liste des cartes catégories. non-null = formulaire + retour.
          Les ids correspondent à ceux de CATEGORIES — cliquer sur une carte
          positionne `category` côté parent et déclenche l'affichage du
          formulaire (description, GPS, envoi) avec bouton retour. */}
      {!category ? (
        <ServiceCardList
          cards={SIGNALEMENT_TABS}
          onSelect={(id) => setCategory(id)}
        />
      ) : (
        <div className="space-y-5">
          <ServiceBackButton
            label="Retour aux catégories"
            onClick={() => setCategory(null)}
          />

          {/* Description */}
          <div className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Description (optionnel)
            </h2>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez le problème en quelques mots…"
              maxLength={500}
              className="min-h-24 rounded-xl bg-white"
            />
            <p className="text-right text-xs text-[#1A1A1A]/40">
              {description.length}/500
            </p>
          </div>

          {/* Note : la géolocalisation est désormais celle de la PLAQUE
              (renseignée à la création), pas celle du citoyen. L'agent
              de la mairie voit directement la carte Google Maps de la
              plaque dans le dashboard. Plus de consentement GPS à demander. */}

          {/* Bouton envoyer */}
          <Button
            onClick={handleSubmit}
            disabled={!selected || submitting || gpsLoading}
            className="w-full rounded-xl bg-[#FF6B00] py-6 text-base text-white hover:bg-[#e55f00]"
          >
            {submitting ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <Send className="size-5" />
            )}
            {submitting ? 'Envoi en cours…' : 'ENVOYER LE SIGNALEMENT'}
          </Button>

          {selected && (
            <p className="flex flex-wrap items-center justify-center gap-1.5 text-center text-xs text-[#1A1A1A]/50">
              <SmartImg
                sources={imageSourcesFor(CITY_INCIDENT_IMAGES, selected.id)}
                alt={selected.label}
                className="size-5 rounded-full"
                imgClassName="rounded-full"
              />
              <span>
                {selected.label} → routage automatique vers{' '}
                <strong className="font-semibold text-[#FF6B00]">
                  {selected.service}
                </strong>
              </span>
            </p>
          )}

          {gpsLoading && (
            <p className="flex items-center justify-center gap-2 text-xs text-[#1A1A1A]/50">
              <Loader2 className="size-3 animate-spin" />
              Acquisition GPS…
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// 3. OrientationView (bleu) — transports, pharmacie, position
// ============================================================

function OrientationView({
  sharedPos,
  setSharedPos,
  posCopied,
  setPosCopied,
  submitting,
  onSubmit,
}: {
  sharedPos: { lat: number; lng: number } | null
  setSharedPos: (v: { lat: number; lng: number } | null) => void
  posCopied: boolean
  setPosCopied: (v: boolean) => void
  submitting: boolean
  onSubmit: (payload: {
    type: string
    confirmation: Confirmation
  }) => void
}) {
  const [locating, setLocating] = useState(false)

  const handleSharePos = async () => {
    setLocating(true)
    const pos = await captureGps()
    setLocating(false)
    if (pos) {
      setSharedPos(pos)
      // Tente de copier dans le presse-papier
      try {
        await navigator.clipboard.writeText(
          `${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`,
        )
        setPosCopied(true)
        setTimeout(() => setPosCopied(false), 2500)
      } catch {
        /* presse-papier indisponible */
      }
    }
  }

  return (
    <div className="space-y-5">
      {/* Transports */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Bus className="size-5 text-[#0066CC]" />
          <h2 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            🚌 Transports à proximité
          </h2>
        </div>
        <ul className="space-y-2">
          {TRANSPORTS_NEARBY.map((t) => (
            <li
              key={t.line}
              className="flex items-center justify-between rounded-xl bg-[#0066CC]/5 px-3 py-2"
            >
              <div>
                <p className="text-sm font-semibold text-[#1A1A1A]">{t.line}</p>
                <p className="text-xs text-[#1A1A1A]/55">{t.destination}</p>
              </div>
              <Badge className="bg-[#0066CC]/10 text-[#0066CC]">{t.next}</Badge>
            </li>
          ))}
        </ul>
      </section>

      {/* Partager ma position */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <MapPin className="size-5 text-[#0066CC]" />
          <h2 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            📍 Partager ma position
          </h2>
        </div>
        <Button
          onClick={handleSharePos}
          disabled={locating}
          variant="outline"
          className="w-full rounded-xl border-[#0066CC]/30 py-5 text-[#0066CC]"
        >
          {locating ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Navigation className="size-4" />
          )}
          {locating ? 'Localisation…' : 'Obtenir mes coordonnées'}
        </Button>
        {sharedPos && (
          <div className="mt-3 rounded-xl bg-[#0066CC]/5 p-3">
            <p className="text-xs text-[#1A1A1A]/55">Vos coordonnées</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#1A1A1A]">
              {sharedPos.lat.toFixed(6)}, {sharedPos.lng.toFixed(6)}
            </p>
            {posCopied && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#00A651]">
                <Check className="size-3" />
                Position copiée dans le presse-papier
              </p>
            )}
          </div>
        )}
      </section>

      {/* Demander une orientation */}
      <Button
        onClick={() =>
          onSubmit({
            type: 'orientation',
            confirmation: {
              emoji: '🔵',
              title: 'Demande envoyée',
              service: 'Aminata vous recontacte',
              gpsSent: false,
              timestamp: new Date().toISOString(),
            },
          })
        }
        disabled={submitting}
        className="w-full rounded-xl bg-[#0066CC] py-5 text-base text-white hover:bg-[#0055aa]"
      >
        {submitting ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <Send className="size-5" />
        )}
        Demander une orientation
      </Button>
    </div>
  )
}

// ============================================================
// 3b. RestaurantOrderView — expérience de commande premium
//     Convertit un commerce "Restaurant" premium en carte de menu
//     immersive : hero, onglets catégories sticky, cartes plats avec
//     photo / prix / badges, tiroir panier, notes par plat, suivi de
//     commande, et envoi WhatsApp automatique au restaurateur.
// ============================================================

/** Palette Le Teranga — cream / brique / gold / charcoal / sage / terracotta. */
const RO_COLORS = {
  cream: '#FAF6F0',
  creamDark: '#F0E9DE',
  brique: '#9A3412',
  briqueDark: '#7C2D12',
  gold: '#C9A961',
  goldLight: '#E5D4A8',
  charcoal: '#1F2937',
  sage: '#2D8B6F',
  terracotta: '#C4785A',
} as const

const RO_TITLE_FONT: React.CSSProperties = {
  fontFamily: '"Playfair Display", Georgia, serif',
}

/** Plat enrichi pour le rendu — dérivé du menu brut du commerce. */
type RoMenuItem = {
  id: string
  cat: 'Entrées' | 'Plats' | 'Desserts' | 'Boissons'
  name: string
  desc: string
  price: number
  badge: 'pop' | 'veg' | 'chef' | null
  allerg: string
  photoUrl?: string | null
}

/** Ligne panier persistée en localStorage. */
type RoCartLine = {
  id: string
  name: string
  price: number
  photoUrl?: string | null
  qty: number
  note?: string
}

const RO_CATS = ['Tout', 'Entrées', 'Plats', 'Desserts', 'Boissons'] as const
const RO_SERVICE_RATE = 0.1 // service 10 % (sur la commande)

/**
 * Parse le menu brut (string JSON ou array) en une liste typée
 * RoMenuItem. Catégorisation, badges et allergènes sont déduits
 * heuristiquement depuis le nom du plat quand l'API ne les fournit pas.
 */
function parseRestaurantMenu(
  raw: CityBusiness['menu'],
): RoMenuItem[] {
  if (!raw) return []
  let arr: unknown = raw
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []

  const lower = (s: string) => s.toLowerCase()
  return arr
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null && 'name' in it)
    .map((it, idx): RoMenuItem => {
      const name = String(it.name ?? '')
      const n = lower(name)
      // Prix — accepte number, "2500", "2500 FCFA", "2 500 FCFA"
      let price = 0
      const rawPrice = it.price
      if (typeof rawPrice === 'number') {
        price = rawPrice
      } else if (typeof rawPrice === 'string') {
        const m = rawPrice.replace(/[^\d]/g, '')
        if (m) price = parseInt(m, 10)
      }
      // Catégorie heuristique
      let cat: RoMenuItem['cat'] = 'Plats'
      if (/(jus|bissap|gingembre|eau|boisson|soda|café|cafe|thé|the|bière|bierre|vin)/.test(n)) cat = 'Boissons'
      else if (/(salade|accras|beignet|soupe|entrée|entree|starter|tapas|brick|pastel)/.test(n)) cat = 'Entrées'
      else if (/(dessert|lakh|ananas|fruit|glace|gateau|gâteau|banana|banane|sucré|sucre|yaourt|caramel|nougat)/.test(n)) cat = 'Desserts'
      // Badge heuristique
      let badge: RoMenuItem['badge'] = null
      if (/(salade|papaye|végé|vege|vegetarien|végétarien|lentille|jus|bissap|gingembre)/.test(n)) badge = 'veg'
      else if (/(chef|signature|spécial|special|royal|teranga)/.test(n)) badge = 'chef'
      else if (idx === 0 || (idx === 1 && n.includes('thieb'))) badge = 'pop'
      // Allergènes heuristiques
      const allergs: string[] = []
      if (/(poisson|morue|thiof|crevette|crevette|sardine|merou)/.test(n)) allergs.push('Poisson')
      if (/(arachide|mafe|mafé|domoda|cacahuète|cacahuete|ngatha|arachide)/.test(n)) allergs.push('Arachide')
      if (/(accras|beignet|gateau|gâteau|lakh|pain|farine|blé|ble)/.test(n)) allergs.push('Gluten')
      if (/(lakh|lait|yaourt|creme|crème|fromage)/.test(n)) allergs.push('Lait')
      const allerg = allergs.length ? allergs.join(', ') : '—'
      // Description auto-courte
      const desc = it.desc
        ? String(it.desc).slice(0, 120)
        : cat === 'Boissons'
          ? 'Boisson fraîche maison, servie bien fraîche.'
          : cat === 'Desserts'
            ? 'Douceur de fin de repas, faite maison.'
            : cat === 'Entrées'
              ? 'Entrée légère pour ouvrir l\'appétit.'
              : 'Plat signature préparé minute par notre chef.'
      return {
        id: `item-${idx}-${name.replace(/\s+/g, '-').toLowerCase().slice(0, 24)}`,
        cat,
        name,
        desc,
        price,
        badge,
        allerg,
        photoUrl: (it.photoUrl as string | null | undefined) ?? null,
      }
    })
}

function RestaurantOrderView({
  business,
  plate,
  onClose,
}: {
  business: CityBusiness
  plate: CityPlate
  onClose: () => void
}) {
  // --- Menu dérivé (stable) ---
  const menu = useMemo(() => parseRestaurantMenu(business.menu), [business.menu])
  const menuById = useMemo(() => {
    const m: Record<string, RoMenuItem> = {}
    for (const it of menu) m[it.id] = it
    return m
  }, [menu])

  // --- État persistant ---
  const lsKey = `cart_${business.name}`
  const { toast } = useToast()
  const [cart, setCart] = useState<RoCartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [orderMode, setOrderMode] = useState<'livrer' | 'recuperer'>('recuperer')
  const [darkMode, setDarkMode] = useState(false)
  const [activeCat, setActiveCat] = useState<string>('Tout')
  const [orderRef, setOrderRef] = useState<string | null>(null)
  const [orderStep, setOrderStep] = useState<0 | 1 | 2 | 3>(0)
  const [noteTarget, setNoteTarget] = useState<RoCartLine | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [cartBump, setCartBump] = useState(false)
  const [flyItems, setFlyItems] = useState<
    Array<{ id: string; src: string; fromX: number; fromY: number; toX: number; toY: number }>
  >([])
  const cartFabRef = useRef<HTMLDivElement>(null)
  // Polling de suivi de commande (interval). On garde le nom trackingTimers
  // pour compat avec le cleanup existant ; le type englobe setInterval
  // (même type de retour que setTimeout en browser / Node).
  const trackingTimers = useRef<Array<ReturnType<typeof setInterval>>>([])
  // Indicateur « Suivi en temps réel » : true tant que le polling est actif
  // (entre placeOrder et la réception du statut ready / cancelled).
  const [isPolling, setIsPolling] = useState(false)

  // --- Hydratation localStorage ---
  useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey)
      if (raw) {
        const p = JSON.parse(raw)
        if (p && Array.isArray(p.cart)) setCart(p.cart)
        if (p && (p.orderMode === 'livrer' || p.orderMode === 'recuperer')) setOrderMode(p.orderMode)
      }
      const t = localStorage.getItem(`${lsKey}_theme`)
      if (t === 'dark') setDarkMode(true)
    } catch {
      /* ignore */
    }
  }, [lsKey])

  // --- Persistance localStorage ---
  useEffect(() => {
    try {
      localStorage.setItem(lsKey, JSON.stringify({ cart, orderMode }))
    } catch {
      /* ignore */
    }
  }, [cart, orderMode, lsKey])

  useEffect(() => {
    try {
      localStorage.setItem(`${lsKey}_theme`, darkMode ? 'dark' : 'light')
    } catch {
      /* ignore */
    }
  }, [darkMode, lsKey])

  // --- Cleanup des timers de tracking au démontage ---
  // Au démontage du composant (citoyen ferme la carte restaurant), on
  // stoppe le polling pour éviter les fuites mémoire et les fetch fantômes.
  // On appelle clearInterval ET clearTimeout : en browser/Node les IDs
  // partagent le même espace, donc l'un comme l'autre fonctionnent — on
  // reste défensif au cas où un setTimeout aurait été empilé manuellement.
  useEffect(() => {
    return () => {
      trackingTimers.current.forEach((t) => {
        clearInterval(t)
        clearTimeout(t)
      })
      trackingTimers.current = []
    }
  }, [])

  // --- Totaux ---
  const totals = useMemo(() => {
    const count = cart.reduce((s, l) => s + l.qty, 0)
    const sub = cart.reduce((s, l) => s + l.price * l.qty, 0)
    const service = Math.round(sub * RO_SERVICE_RATE)
    return { count, sub, service, total: sub + service }
  }, [cart])

  // --- Sections affichées selon l'onglet actif ---
  const visibleCats = useMemo(() => {
    if (activeCat === 'Tout') return ['Entrées', 'Plats', 'Desserts', 'Boissons'] as const
    return [activeCat as 'Entrées' | 'Plats' | 'Desserts' | 'Boissons']
  }, [activeCat])

  const fmt = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`

  // --- Couleurs dépendant du thème ---
  const themeVars = darkMode
    ? { cream: '#0F0F0F', creamDark: '#1A1A1A', charcoal: '#F5F5F0' }
    : { cream: RO_COLORS.cream, creamDark: RO_COLORS.creamDark, charcoal: RO_COLORS.charcoal }

  // --- Helpers panier ---
  const findLine = (id: string) => cart.find((l) => l.id === id)

  const addToCart = (item: RoMenuItem, e: React.MouseEvent) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.id === item.id)
      if (existing) {
        return prev.map((l) => (l.id === item.id ? { ...l, qty: l.qty + 1 } : l))
      }
      return [
        ...prev,
        { id: item.id, name: item.name, price: item.price, photoUrl: item.photoUrl ?? null, qty: 1 },
      ]
    })
    // bump animation
    setCartBump(false)
    requestAnimationFrame(() => setCartBump(true))
    // fly-to-cart animation
    const btn = e.currentTarget as HTMLElement
    const start = btn.getBoundingClientRect()
    const fab = cartFabRef.current
    if (fab && item.photoUrl) {
      const end = fab.getBoundingClientRect()
      const flyId = `fly-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setFlyItems((prev) => [
        ...prev,
        {
          id: flyId,
          src: item.photoUrl,
          fromX: start.left + start.width / 2 - 20,
          fromY: start.top + start.height / 2 - 20,
          toX: end.left + end.width / 2 - 20,
          toY: end.top + 10,
        },
      ])
      setTimeout(() => {
        setFlyItems((prev) => prev.filter((f) => f.id !== flyId))
      }, 700)
    }
  }

  const changeQty = (id: string, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.id === id)
      if (!existing) return prev
      const nextQty = existing.qty + delta
      if (nextQty <= 0) return prev.filter((l) => l.id !== id)
      return prev.map((l) => (l.id === id ? { ...l, qty: nextQty } : l))
    })
  }

  // --- Notes ---
  const openNote = (line: RoCartLine) => {
    setNoteTarget(line)
    setNoteDraft(line.note ?? '')
  }
  const closeNote = () => {
    setNoteTarget(null)
    setNoteDraft('')
  }
  const saveNote = () => {
    if (!noteTarget) return
    const trimmed = noteDraft.trim()
    setCart((prev) =>
      prev.map((l) => (l.id === noteTarget.id ? { ...l, note: trimmed || undefined } : l)),
    )
    closeNote()
  }

  // --- Commande ---
  const buildWhatsAppUrl = (ref: string) => {
    const phone = (business.whatsapp ?? business.phone ?? '').replace(/[^\d]/g, '')
    if (!phone) return null
    const lines: string[] = []
    lines.push(`Bonjour ${business.name}, nouvelle commande ${ref}:`)
    for (const l of cart) {
      const notePart = l.note ? ` (${l.note})` : ''
      lines.push(`- ${l.qty}x ${l.name}${notePart} (${fmt(l.price)}) = ${fmt(l.price * l.qty)}`)
    }
    lines.push(`Sous-total: ${fmt(totals.sub)}`)
    lines.push(`Service (10%): ${fmt(totals.service)}`)
    lines.push(`Total: ${fmt(totals.total)}`)
    lines.push(`Mode: ${orderMode === 'livrer' ? 'Livraison' : 'À récupérer sur place'}`)
    lines.push(`Plaque: ${plate.plateNumber} - ${plate.district ?? plate.label}`)
    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  const placeOrder = async () => {
    if (cart.length === 0) return
    // VOIX — Aminata confirme l'envoi en cuisine DANS le geste utilisateur
    // (clic sur le bouton). iOS Safari et Chrome mobile exigent que
    // speechSynthesis.speak() soit appelé synchronement dans un handler de
    // geste ; on parle donc ICI, avant le fetch et window.open.
    try {
      parler('Commande envoyée en cuisine.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }

    // ---------------------------------------------------------------
    // 1. POST la commande à /api/city/orders (création CityOrder).
    //    Le serveur génère une référence collision-checkée, persiste la
    //    commande avec status='received', et renvoie waUrl (lien wa.me
    //    pré-construit à destination du restaurateur).
    // ---------------------------------------------------------------
    let reference: string | null = null
    let waUrl: string | null = null
    try {
      const apiItems = cart.map((l) => ({
        name: l.name,
        price: l.price,
        qty: l.qty,
        photo: l.photoUrl ?? null,
      }))
      const res = await fetch('/api/city/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: business.id,
          plateId: plate.id,
          qrToken: plate.qrToken,
          items: apiItems,
          total: totals.total,
          mode: orderMode === 'livrer' ? 'delivery' : 'pickup',
        }),
      })
      const json = await res.json()
      if (!json?.ok || typeof json.data?.reference !== 'string') {
        throw new Error(typeof json?.error === 'string' ? json.error : 'create_failed')
      }
      reference = json.data.reference
      waUrl = typeof json.data.waUrl === 'string' ? json.data.waUrl : null
    } catch {
      // Échec réseau / serveur — la commande n'a pas été persistée.
      // On garde le panier intact pour que le citoyen puisse réessayer.
      toast({
        title: 'Échec de la commande',
        description: 'Réessayez dans un instant.',
      })
      return
    }

    // ---------------------------------------------------------------
    // 2. Succès : on bascule sur l'écran de suivi (orderStep=1).
    //    On ouvre le WhatsApp du restaurateur dans un nouvel onglet
    //    (peut être bloqué par le navigateur — le bouton « Renvoyer sur
    //    WhatsApp » reste disponible dans l'écran de suivi).
    // ---------------------------------------------------------------
    setOrderRef(reference)
    setOrderStep(1)
    setCartOpen(false)
    // Vider le panier (la commande est partie en cuisine)
    setCart([])
    if (waUrl) {
      try {
        window.open(waUrl, '_blank', 'noopener,noreferrer')
      } catch {
        /* ignore — l'utilisateur peut cliquer le bouton manuel */
      }
    }

    // ---------------------------------------------------------------
    // 3. Polling de suivi : GET /api/city/orders/{ref} toutes les 5 s.
    //    On mappe status → orderStep :
    //      received  → 1 (reçue par le restaurateur)
    //      cooking   → 2 (en préparation)
    //      ready     → 3 (prête)           → stop polling
    //      cancelled → (sans étape)        → stop polling
    //    Le premier tick est immédiat pour confirmer la persistance,
    //    puis on interroge toutes les 5 s jusqu'à statut terminal.
    // ---------------------------------------------------------------
    // Garde-fou défensif : reference est forcément non-null ici (le catch
    // ci-dessus a déjà `return` si la création a échoué), mais TS ne sait
    // pas le déduire depuis le flux de contrôle (assignation dans try).
    if (!reference) return
    stopTracking()
    setIsPolling(true)
    void fetchOrderStatus(reference)
    const intervalId = setInterval(() => {
      void fetchOrderStatus(reference)
    }, 5000)
    trackingTimers.current.push(intervalId)
  }

  /**
   * Interroge /api/city/orders/{ref} et met à jour orderStep selon le
   * statut courant. Stoppe le polling automatiquement quand la commande
   * atteint un statut terminal ('ready' ou 'cancelled').
   *
   * Définie AVANT stopTracking dans le source : la fermeture capture la
   * liaison `stopTracking` (initialisée au moment du rendu), pas sa
   * valeur — l'appel à l'intérieur du fetch n'a lieu qu'après le rendu,
   * donc la liaison est déjà assignée. Aucune erreur TDZ.
   */
  const fetchOrderStatus = async (ref: string) => {
    try {
      const res = await fetch(`/api/city/orders/${encodeURIComponent(ref)}`)
      const json = await res.json()
      if (!json?.ok) return
      const order = json.data?.order as { status?: string } | undefined
      if (!order || typeof order.status !== 'string') return
      const status = order.status
      if (status === 'received') setOrderStep(1)
      else if (status === 'cooking') setOrderStep(2)
      else if (status === 'ready') {
        setOrderStep(3)
        stopTracking()
      } else if (status === 'cancelled') {
        // Pas d'étape visuelle pour l'annulation — on stoppe juste le
        // polling. L'écran de suivi reste affiché avec l'étape courante.
        stopTracking()
      }
    } catch {
      // Réseau coupé / fetch rejeté — non bloquant : on retentera au
      // prochain tick d'interval (5 s plus tard).
    }
  }

  /** Stoppe le polling de suivi et masque l'indicateur « temps réel ». */
  const stopTracking = () => {
    trackingTimers.current.forEach((t) => {
      clearInterval(t)
      clearTimeout(t)
    })
    trackingTimers.current = []
    setIsPolling(false)
  }

  const closeTracking = () => {
    setOrderRef(null)
    setOrderStep(0)
    stopTracking()
  }

  // --- Backgrounds du hero ---
  const heroBg =
    business.photoUrl ||
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&q=80'

  const plaqueLabel = `Plaque ${plate.plateNumber} · ${plate.district ?? plate.label}`

  // --- Render ---
  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col overflow-y-auto"
      style={{
        backgroundColor: themeVars.cream,
        color: themeVars.charcoal,
        fontFamily: '"Inter", system-ui, sans-serif',
        transition: 'background 0.5s ease, color 0.5s ease',
      }}
    >
      {/* Polices Playfair Display + Inter */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Inter:wght@300;400;500;600;700;800&display=swap"
      />
      {/* Keyframes locales (fly-to-cart + pulse + scaleIn + popIn + bump) */}
      <style>{`
        @keyframes roFlyToCart {
          0%   { left: var(--from-x); top: var(--from-y); transform: scale(1); opacity: 1; }
          100% { left: var(--to-x);  top: var(--to-y);  transform: scale(0.3); opacity: 0; }
        }
        @keyframes roPulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes roScaleIn { from{transform:scale(0);opacity:0} to{transform:scale(1);opacity:1} }
        @keyframes roPopIn { from{transform:scale(0.9);opacity:0} to{transform:scale(1);opacity:1} }
        @keyframes roBump { 0%{transform:scale(1)} 50%{transform:scale(1.35)} 100%{transform:scale(1)} }
        .ro-scroll::-webkit-scrollbar { display: none; }
        .ro-scroll { scrollbar-width: none; }
      `}</style>

      {/* ============ HERO ============ */}
      <header
        className="relative overflow-hidden"
        style={{ height: 240, flexShrink: 0 }}
      >
        <img
          src={heroBg}
          alt={business.name}
          className="h-full w-full object-cover"
          style={{ filter: 'brightness(0.7)' }}
        />
        <div
          className="absolute inset-0 flex flex-col justify-between"
          style={{
            background:
              'linear-gradient(180deg, rgba(154,52,18,0.3) 0%, rgba(31,41,55,0.85) 100%)',
            padding: '1.2rem 1.5rem',
          }}
        >
          {/* Top row */}
          <div className="flex items-start justify-between">
            <div
              className="flex items-center gap-2 rounded-2xl px-3 py-2"
              style={{
                background: 'rgba(255,255,255,0.15)',
                backdropFilter: 'blur(15px)',
                border: '1px solid rgba(201,169,97,0.5)',
                color: 'white',
              }}
            >
              <button
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{ background: 'rgba(255,255,255,0.2)' }}
                aria-label="Retour aux commerces"
              >
                <ArrowLeft className="size-4" />
              </button>
              <div>
                <div
                  className="leading-none"
                  style={{ ...RO_TITLE_FONT, fontSize: '1.1rem', fontWeight: 700, color: RO_COLORS.gold }}
                >
                  {plate.plateNumber}
                </div>
                <div
                  className="leading-none"
                  style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', opacity: 0.85 }}
                >
                  {plate.district ?? plate.label}
                </div>
              </div>
            </div>

            <button
              onClick={() => setDarkMode((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-all hover:rotate-12"
              style={{
                background: 'rgba(255,255,255,0.15)',
                backdropFilter: 'blur(15px)',
                border: '1px solid rgba(255,255,255,0.25)',
              }}
              aria-label="Changer de thème"
            >
              {darkMode ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>

          {/* Bottom row : name + tagline + mode toggle */}
          <div className="text-white">
            <h1
              style={{ ...RO_TITLE_FONT, fontSize: '1.9rem', fontWeight: 700, textShadow: '0 2px 10px rgba(0,0,0,0.3)', marginBottom: '0.2rem' }}
            >
              {business.name}
            </h1>
            <p style={{ fontSize: '0.85rem', fontStyle: 'italic', opacity: 0.9 }}>
              {business.trade || business.description || 'Cuisine locale · préparée minute'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {/* Mode de remise déplacé vers le tiroir panier (avant « Envoyer en cuisine ») */}

              {/* Statut ouvert */}
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.72rem] font-bold"
                style={{
                  background: 'rgba(45,139,111,0.3)',
                  border: '1px solid rgba(45,139,111,0.5)',
                }}
              >
                <span
                  className="inline-block size-1.5 rounded-full"
                  style={{ background: '#4ADE80', animation: 'roPulse 2s infinite' }}
                />
                Ouvert · Service en cours
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ============ ONGLETS CATÉGORIES STICKY ============ */}
      <nav
        className="sticky top-0 z-40 flex gap-2 overflow-x-auto px-4 py-3.5"
        style={{
          background: themeVars.cream,
          borderBottom: '1px solid rgba(154,52,18,0.1)',
        }}
      >
        {RO_CATS.map((c) => {
          const active = activeCat === c
          const count =
            c === 'Tout'
              ? menu.length
              : menu.filter((m) => m.cat === c).length
          return (
            <button
              key={c}
              onClick={() => setActiveCat(c)}
              className="shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all"
              style={{
                background: active ? RO_COLORS.brique : themeVars.creamDark,
                color: active ? 'white' : themeVars.charcoal,
                border: `1.5px solid ${active ? RO_COLORS.brique : 'transparent'}`,
                boxShadow: active ? '0 4px 12px rgba(154,52,18,0.3)' : 'none',
              }}
            >
              {c} <span style={{ opacity: 0.7 }}>{count}</span>
            </button>
          )
        })}
      </nav>

      {/* ============ MENU ============ */}
      <main className="mx-auto w-full max-w-[560px] flex-1 px-4 pb-32 pt-4">
        {menu.length === 0 ? (
          <div className="rounded-2xl p-8 text-center" style={{ background: themeVars.creamDark }}>
            <Utensils className="mx-auto size-10" style={{ opacity: 0.3 }} />
            <p className="mt-3 text-sm font-semibold" style={RO_TITLE_FONT}>
              Menu indisponible
            </p>
            <p className="mt-1 text-xs" style={{ opacity: 0.6 }}>
              Ce restaurant n'a pas encore publié son menu. Contactez-le directement.
            </p>
          </div>
        ) : (
          visibleCats.map((cat) => {
            const dishes = menu.filter((m) => m.cat === cat)
            if (!dishes.length) return null
            return (
              <section key={cat} className="mb-6">
                <div className="mb-3 flex items-baseline gap-2">
                  <h2 style={{ ...RO_TITLE_FONT, fontSize: '1.3rem', fontWeight: 700, color: themeVars.charcoal }}>
                    {cat}
                  </h2>
                  <span className="text-xs font-semibold" style={{ color: RO_COLORS.terracotta }}>
                    {dishes.length} plat{dishes.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="space-y-3">
                  {dishes.map((d) => (
                    <DishCard
                      key={d.id}
                      item={d}
                      line={findLine(d.id)}
                      themeVars={themeVars}
                      onAdd={(e) => addToCart(d, e)}
                      onQty={(delta) => changeQty(d.id, delta)}
                    />
                  ))}
                </div>
              </section>
            )
          })
        )}
      </main>

      {/* ============ PANIER FLOTTANT ============ */}
      <div
        ref={cartFabRef}
        onClick={() => setCartOpen(true)}
        className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-[560px] cursor-pointer items-center justify-between rounded-2xl px-5 py-3.5"
        style={{
          background: darkMode ? RO_COLORS.gold : RO_COLORS.charcoal,
          color: darkMode ? '#0F0F0F' : RO_COLORS.cream,
          boxShadow: '0 15px 40px rgba(31,41,55,0.4)',
          border: '1px solid rgba(201,169,97,0.3)',
          transform: totals.count > 0 ? 'translateY(0)' : 'translateY(140%)',
          transition: 'transform 0.4s cubic-bezier(0.4,0,0.2,1)',
          pointerEvents: totals.count > 0 ? 'auto' : 'none',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="relative flex h-11 w-11 items-center justify-center rounded-xl"
            style={{ background: darkMode ? 'rgba(0,0,0,0.15)' : 'rgba(201,169,97,0.2)' }}
          >
            <ShoppingBag className="size-5" />
            <span
              key={cartBump ? 'bump-on' : 'bump-off'}
              className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[22px] items-center justify-center rounded-full px-1 text-[0.7rem] font-extrabold"
              style={{
                background: RO_COLORS.brique,
                color: 'white',
                border: `2px solid ${darkMode ? RO_COLORS.gold : RO_COLORS.charcoal}`,
                animation: cartBump ? 'roBump 0.3s ease' : 'none',
              }}
            >
              {totals.count}
            </span>
          </div>
          <div>
            <div className="text-sm font-bold">Voir le panier</div>
            <div className="text-xs" style={{ opacity: 0.7 }}>
              {totals.count} article{totals.count > 1 ? 's' : ''} ·{' '}
              {orderMode === 'livrer' ? 'À livrer' : 'À récupérer'}
            </div>
          </div>
        </div>
        <div style={{ ...RO_TITLE_FONT, fontSize: '1.3rem', fontWeight: 700, color: darkMode ? '#0F0F0F' : RO_COLORS.gold }}>
          {fmt(totals.total)}
        </div>
      </div>

      {/* ============ BACKDROP PANIER ============ */}
      <div
        onClick={() => setCartOpen(false)}
        className="fixed inset-0 z-[60]"
        style={{
          background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(4px)',
          opacity: cartOpen ? 1 : 0,
          pointerEvents: cartOpen ? 'auto' : 'none',
          transition: 'opacity 0.3s ease',
        }}
      />

      {/* ============ TIROIR PANIER ============ */}
      <div
        className="fixed bottom-0 left-0 right-0 z-[70] mx-auto flex max-h-[85vh] flex-col"
        style={{
          maxWidth: 560,
          background: themeVars.cream,
          borderRadius: '28px 28px 0 0',
          boxShadow: '0 -10px 40px rgba(0,0,0,0.2)',
          transform: cartOpen ? 'translateY(0)' : 'translateY(100%)',
          transition: 'transform 0.4s cubic-bezier(0.4,0,0.2,1)',
        }}
      >
        <div
          className="mx-auto mt-3.5 mb-1 h-1.5 w-11 rounded"
          style={{ background: 'rgba(154,52,18,0.3)' }}
        />
        <div
          className="flex items-center justify-between px-6 pb-4 pt-2"
          style={{ borderBottom: '1px solid rgba(154,52,18,0.1)' }}
        >
          <h3 style={{ ...RO_TITLE_FONT, fontSize: '1.3rem', fontWeight: 700, color: themeVars.charcoal }}>
            Votre commande
          </h3>
          <button
            onClick={() => setCartOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full transition-all hover:bg-[#9A3412] hover:text-white"
            style={{ background: themeVars.creamDark, color: themeVars.charcoal }}
            aria-label="Fermer le panier"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="ro-scroll flex-1 overflow-y-auto px-6 py-3">
          {totals.count === 0 ? (
            <div className="py-12 text-center" style={{ color: themeVars.charcoal, opacity: 0.5 }}>
              <ShoppingBag className="mx-auto size-14" style={{ opacity: 0.4 }} />
              <p className="mt-3 text-sm">
                Votre panier est vide.
                <br />
                Ajoutez un plat depuis le menu !
              </p>
            </div>
          ) : (
            cart.map((l) => (
              <div
                key={l.id}
                className="flex items-center gap-3.5 border-b py-3"
                style={{ borderBottom: '1px solid rgba(154,52,18,0.08)' }}
              >
                <DishThumb item={menuById[l.id]} photoUrl={l.photoUrl} cat={menuById[l.id]?.cat} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold" style={{ color: themeVars.charcoal }}>
                    {l.name}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: RO_COLORS.brique }}>
                    {fmt(l.price)} / pièce
                  </div>
                  {l.note && (
                    <div className="mt-0.5 text-xs italic" style={{ color: RO_COLORS.sage }}>
                      📝 {l.note}
                    </div>
                  )}
                  <button
                    onClick={() => openNote(l)}
                    className="mt-1 text-xs underline"
                    style={{ color: RO_COLORS.terracotta, background: 'none', border: 'none', padding: 0 }}
                  >
                    {l.note ? 'Modifier la note' : '+ Ajouter une note'}
                  </button>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div style={{ ...RO_TITLE_FONT, fontWeight: 700, color: themeVars.charcoal }}>
                    {fmt(l.price * l.qty)}
                  </div>
                  <div
                    className="flex items-center gap-2 rounded-full px-1.5 py-1"
                    style={{ background: themeVars.creamDark }}
                  >
                    <button
                      onClick={() => changeQty(l.id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white"
                      style={{ background: RO_COLORS.brique }}
                      aria-label="Retirer un"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="min-w-[16px] text-center text-sm font-bold">{l.qty}</span>
                    <button
                      onClick={() => changeQty(l.id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white"
                      style={{ background: RO_COLORS.brique }}
                      aria-label="Ajouter un"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {totals.count > 0 && (
          <div className="px-6 pb-6 pt-3" style={{ borderTop: '1px solid rgba(154,52,18,0.1)' }}>
            <div className="mb-1 flex justify-between text-xs" style={{ color: themeVars.charcoal, opacity: 0.7 }}>
              <span>Sous-total</span>
              <span>{fmt(totals.sub)}</span>
            </div>
            <div className="mb-1 flex justify-between text-xs" style={{ color: themeVars.charcoal, opacity: 0.7 }}>
              <span>Service (10%)</span>
              <span>{fmt(totals.service)}</span>
            </div>
            <div
              className="flex justify-between border-t border-dashed pt-2.5"
              style={{ borderColor: 'rgba(154,52,18,0.2)', marginTop: '0.4rem', fontSize: '1.05rem', fontWeight: 700, color: themeVars.charcoal }}
            >
              <span>Total</span>
              <span style={{ ...RO_TITLE_FONT, color: RO_COLORS.brique, fontSize: '1.3rem' }}>
                {fmt(totals.total)}
              </span>
            </div>

            {/* Mode de remise : À livrer / À récupérer sur place */}
            <div className="mt-3">
              <div
                className="mb-1.5 text-xs font-bold uppercase tracking-wide"
                style={{ color: themeVars.charcoal, opacity: 0.6 }}
              >
                Mode de remise
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrderMode('livrer')}
                  className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-all hover:-translate-y-0.5"
                  style={{
                    background: orderMode === 'livrer' ? RO_COLORS.brique : themeVars.creamDark,
                    color: orderMode === 'livrer' ? 'white' : themeVars.charcoal,
                    border: `1.5px solid ${orderMode === 'livrer' ? RO_COLORS.brique : 'rgba(154,52,18,0.15)'}`,
                    boxShadow: orderMode === 'livrer' ? '0 4px 12px rgba(154,52,18,0.25)' : 'none',
                  }}
                  aria-pressed={orderMode === 'livrer'}
                >
                  {/* Photo réelle — remplace l'émoji du mode de livraison */}
                  <SmartImg
                    sources={imageSourcesFor(CITY_CARD_PHOTOS, 'livraison')}
                    alt="À livrer"
                    className="size-6 rounded-full"
                    imgClassName="rounded-full"
                  />
                  À livrer
                </button>
                <button
                  type="button"
                  onClick={() => setOrderMode('recuperer')}
                  className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-all hover:-translate-y-0.5"
                  style={{
                    background: orderMode === 'recuperer' ? RO_COLORS.brique : themeVars.creamDark,
                    color: orderMode === 'recuperer' ? 'white' : themeVars.charcoal,
                    border: `1.5px solid ${orderMode === 'recuperer' ? RO_COLORS.brique : 'rgba(154,52,18,0.15)'}`,
                    boxShadow: orderMode === 'recuperer' ? '0 4px 12px rgba(154,52,18,0.25)' : 'none',
                  }}
                  aria-pressed={orderMode === 'recuperer'}
                >
                  {/* Photo réelle — remplace l'émoji du mode sur place */}
                  <SmartImg
                    sources={imageSourcesFor(CITY_CARD_PHOTOS, 'restaurant')}
                    alt="À récupérer sur place"
                    className="size-6 rounded-full"
                    imgClassName="rounded-full"
                  />
                  À récupérer sur place
                </button>
              </div>
            </div>

            <button
              onClick={placeOrder}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-bold text-white transition-all hover:-translate-y-0.5"
              style={{
                background: 'linear-gradient(135deg, #9A3412 0%, #7C2D12 100%)',
                boxShadow: '0 8px 20px rgba(154,52,18,0.3)',
              }}
            >
              <Send className="size-4" />
              Envoyer en cuisine
            </button>
            <button
              onClick={() => setCart(cart.filter((l) => l.qty > 0))}
              className="mt-1.5 w-full text-center text-xs"
              style={{ color: RO_COLORS.terracotta, background: 'none', border: 'none' }}
            >
              <Trash2 className="mr-1 inline size-3" />
              Vider le panier
            </button>
          </div>
        )}
      </div>

      {/* ============ MODAL NOTE ============ */}
      {noteTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-6"
          style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={closeNote}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl p-6"
            style={{
              background: themeVars.cream,
              animation: 'roPopIn 0.3s ease',
            }}
          >
            <h4 style={{ ...RO_TITLE_FONT, fontSize: '1.15rem', marginBottom: '0.3rem', color: themeVars.charcoal }}>
              Une note pour le chef ?
            </h4>
            <p className="mb-3 text-xs" style={{ opacity: 0.6, color: themeVars.charcoal }}>
              {noteTarget.name}
            </p>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Ex : sans piment, bien cuit, à partager..."
              className="w-full resize-none rounded-xl p-3 text-sm outline-none"
              style={{
                background: themeVars.creamDark,
                border: '1.5px solid rgba(154,52,18,0.2)',
                color: themeVars.charcoal,
                height: 90,
              }}
              autoFocus
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={closeNote}
                className="flex-1 rounded-xl py-2.5 text-sm font-bold"
                style={{ background: themeVars.creamDark, color: themeVars.charcoal }}
              >
                Annuler
              </button>
              <button
                onClick={saveNote}
                className="flex-1 rounded-xl py-2.5 text-sm font-bold text-white"
                style={{ background: RO_COLORS.brique }}
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ ÉCRAN DE SUIVI DE COMMANDE ============ */}
      {orderRef && (
        <div
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center p-6 text-center"
          style={{ background: themeVars.cream }}
        >
          <button
            onClick={onClose}
            className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: themeVars.creamDark, color: themeVars.charcoal }}
            aria-label="Fermer"
          >
            <X className="size-5" />
          </button>

          <div
            className="mb-5 flex h-[90px] w-[90px] items-center justify-center rounded-full"
            style={{
              background: 'linear-gradient(135deg, #2D8B6F 0%, #1F6B50 100%)',
              boxShadow: '0 15px 40px rgba(45,139,111,0.4)',
              animation: 'roScaleIn 0.5s cubic-bezier(0.4,0,0.2,1)',
            }}
          >
            <CheckCircle2 className="size-11 text-white" />
          </div>
          <h2 style={{ ...RO_TITLE_FONT, fontSize: '1.7rem', fontWeight: 700, color: themeVars.charcoal }}>
            Commande envoyée !
          </h2>
          <div className="mb-3 mt-1 text-sm font-bold" style={{ color: RO_COLORS.brique }}>
            Réf. {orderRef} · {plaqueLabel}
          </div>
          <p className="mb-5 max-w-[300px] text-sm" style={{ color: themeVars.charcoal, opacity: 0.7, lineHeight: 1.5 }}>
            Le chef a reçu votre commande. Suivez sa préparation en temps réel ci-dessous.
          </p>

          {/* Indicateur « Suivi en temps réel » — point pulsant pendant le polling */}
          {isPolling && (
            <div
              className="mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[0.7rem] font-bold"
              style={{
                background: 'rgba(45,139,111,0.12)',
                color: RO_COLORS.sage,
                border: '1px solid rgba(45,139,111,0.25)',
              }}
            >
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: RO_COLORS.sage, animation: 'roPulse 1.4s infinite' }}
                aria-hidden
              />
              Suivi en temps réel
            </div>
          )}

          {/* Suivi 3 étapes */}
          <div className="mb-5 flex items-center gap-1.5">
            <TrackStep
              icon={<ChefHat className="size-4" />}
              label="Reçue"
              state={orderStep >= 1 ? (orderStep > 1 ? 'done' : 'active') : 'idle'}
            />
            <TrackLine active={orderStep >= 2} />
            <TrackStep
              icon={<Flame className="size-4" />}
              label="En cuisine"
              state={orderStep >= 2 ? (orderStep > 2 ? 'done' : 'active') : 'idle'}
            />
            <TrackLine active={orderStep >= 3} />
            <TrackStep
              icon={<Check className="size-4" />}
              label="Prête"
              state={orderStep >= 3 ? 'active' : 'idle'}
            />
          </div>

          {/* Message contextuel selon l'étape — reflète le statut réel CityOrder */}
          <div
            className="mb-5 max-w-[300px] rounded-2xl px-4 py-3 text-xs font-semibold"
            style={{
              background: themeVars.creamDark,
              color: themeVars.charcoal,
            }}
          >
            {orderStep === 1 && '✓ Commande reçue par le restaurateur'}
            {orderStep === 2 && '🔥 En préparation'}
            {orderStep === 3 && '✓ Votre commande est prête !'}
          </div>

          {/* Bouton manuel WhatsApp (fallback si popup bloqué) */}
          {(() => {
            const url = buildWhatsAppUrl(orderRef)
            if (!url) return null
            return (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-2 flex w-full max-w-[280px] items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold text-white"
                style={{ background: '#25D366' }}
              >
                <MessageCircle className="size-4" />
                Renvoyer sur WhatsApp
              </a>
            )
          })()}

          <button
            onClick={closeTracking}
            className="rounded-full px-8 py-2.5 text-sm font-bold"
            style={{ background: themeVars.charcoal, color: themeVars.cream }}
          >
            Retour au menu
          </button>
        </div>
      )}

      {/* ============ ANIMATIONS FLY-TO-CART ============ */}
      {flyItems.map((f) => (
        <img
          key={f.id}
          src={f.src}
          alt=""
          className="pointer-events-none fixed z-[200] size-10 rounded-xl object-cover"
          style={
            {
              left: 0,
              top: 0,
              '--from-x': `${f.fromX}px`,
              '--from-y': `${f.fromY}px`,
              '--to-x': `${f.toX}px`,
              '--to-y': `${f.toY}px`,
              animation: 'roFlyToCart 0.6s cubic-bezier(0.5,-0.3,0.5,1) forwards',
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}

/** Carte d'un plat — image, nom, badges, prix, allergènes, action Ajouter/Quantité. */
function DishCard({
  item,
  line,
  themeVars,
  onAdd,
  onQty,
}: {
  item: RoMenuItem
  line: RoCartLine | undefined
  themeVars: { cream: string; creamDark: string; charcoal: string }
  onAdd: (e: React.MouseEvent) => void
  onQty: (delta: number) => void
}) {
  return (
    <article
      className="flex gap-4 rounded-2xl p-3 transition-all"
      style={{
        background: themeVars.creamDark,
        border: '1.5px solid transparent',
      }}
    >
      <DishThumb item={item} photoUrl={item.photoUrl} cat={item.cat} />
      <div className="flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[0.95rem] font-bold leading-tight" style={{ color: themeVars.charcoal }}>
              {item.name}
            </div>
            {item.badge && (
              <span
                className="mt-1 inline-block rounded-md px-2 py-0.5 text-[0.58rem] font-bold uppercase"
                style={{
                  letterSpacing: '0.05em',
                  background:
                    item.badge === 'pop'
                      ? 'rgba(201,169,97,0.2)'
                      : item.badge === 'veg'
                        ? 'rgba(45,139,111,0.15)'
                        : 'rgba(154,52,18,0.12)',
                  color:
                    item.badge === 'veg' ? RO_COLORS.sage : RO_COLORS.brique,
                }}
              >
                {item.badge === 'pop' ? '★ Populaire' : item.badge === 'veg' ? '🌿 Végé' : "👨‍🍳 Signature"}
              </span>
            )}
          </div>
          <div
            className="whitespace-nowrap"
            style={{ ...RO_TITLE_FONT, fontSize: '1rem', fontWeight: 700, color: RO_COLORS.brique }}
          >
            {item.price > 0 ? `${item.price.toLocaleString('fr-FR')} FCFA` : '—'}
          </div>
        </div>
        <p className="mt-1 mb-2 text-[0.75rem] leading-snug" style={{ color: themeVars.charcoal, opacity: 0.6 }}>
          {item.desc}
        </p>
        <div className="mt-auto flex items-center justify-between">
          <span className="text-[0.65rem]" style={{ color: themeVars.charcoal, opacity: 0.45 }}>
            {item.allerg !== '—' ? `⚠ ${item.allerg}` : 'Sans allergène'}
          </span>
          {line ? (
            <div
              className="flex items-center gap-2 rounded-full px-1.5 py-1"
              style={{ background: RO_COLORS.brique }}
            >
              <button
                onClick={() => onQty(-1)}
                className="flex h-6 w-6 items-center justify-center rounded-full text-white transition-all hover:bg-white/30"
                aria-label="Retirer un"
              >
                <Minus className="size-3" />
              </button>
              <span className="min-w-[16px] text-center text-sm font-bold text-white">{line.qty}</span>
              <button
                onClick={() => onQty(1)}
                className="flex h-6 w-6 items-center justify-center rounded-full text-white transition-all hover:bg-white/30"
                aria-label="Ajouter un"
              >
                <Plus className="size-3" />
              </button>
            </div>
          ) : (
            <button
              onClick={onAdd}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-white transition-all hover:scale-105 active:scale-95"
              style={{ background: RO_COLORS.brique }}
            >
              <Plus className="size-3" />
              Ajouter
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

/** Vignette photo d'un plat — fallback : VRAIE PHOTO selon la catégorie. */
function DishThumb({
  item,
  photoUrl,
  cat: catProp,
}: {
  item?: RoMenuItem
  photoUrl?: string | null
  cat?: RoMenuItem['cat']
}) {
  const cat = item?.cat ?? catProp
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={item?.name ?? ''}
        className="size-[92px] shrink-0 rounded-2xl object-cover sm:size-[110px]"
        loading="lazy"
      />
    )
  }
  // Pas de photo fournie → photo réelle de la catégorie (SmartImg,
  // chaîne de secours → jamais d'image cassée ni d'émoji).
  return (
    <SmartImg
      sources={imageSourcesFor(CITY_FOOD_PHOTOS, cat ?? 'Plats')}
      alt={item?.name ?? cat ?? 'Plat'}
      className="size-[92px] shrink-0 rounded-2xl sm:size-[110px]"
    />
  )
}

/** Étape du suivi de commande (Reçue / En cuisine / Prête). */
function TrackStep({
  icon,
  label,
  state,
}: {
  icon: React.ReactNode
  label: string
  state: 'idle' | 'active' | 'done'
}) {
  const bg =
    state === 'done'
      ? RO_COLORS.brique
      : state === 'active'
        ? RO_COLORS.sage
        : '#F0E9DE'
  const color = state === 'idle' ? '#9A3412' : 'white'
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className="flex size-9 items-center justify-center rounded-full transition-all"
        style={{
          background: bg,
          color,
          transform: state === 'active' ? 'scale(1.1)' : 'scale(1)',
        }}
      >
        {icon}
      </div>
      <span
        className="text-[0.6rem] font-semibold uppercase"
        style={{ letterSpacing: '0.05em', opacity: 0.6, color: '#1F2937' }}
      >
        {label}
      </span>
    </div>
  )
}

/** Ligne entre deux étapes du suivi (s'allume quand l'étape précédente est atteinte). */
function TrackLine({ active }: { active: boolean }) {
  return (
    <div
      className="mt-[-12px] h-0.5 w-6"
      style={{ background: active ? RO_COLORS.sage : '#F0E9DE' }}
    />
  )
}

// ============================================================
// Onglets catégories ArtisansView — 4 onglets (Restaurants, Commerces,
// Artisans, Salon de coiffure). Filtrage côté client de la liste
// `businesses` (déjà triée sponsorisés-first puis distance). Couleurs
// signalétiques bleu #0026A3 pour cohérence avec la MairieView.
// ============================================================

type ArtisanTabId = 'restaurant' | 'commerce' | 'artisan' | 'coiffure' | 'livraison'

const ARTISAN_TABS: ReadonlyArray<{
  id: ArtisanTabId
  label: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
}> = [
  { id: 'restaurant', label: 'Restaurants',       icon: Utensils,    bg: '#FF6B00', text: '#FFFFFF', emoji: '🍽️', desc: 'Restaurants, fast-food, cuisine locale', sub: 'MENUS & COMMANDES' },
  { id: 'commerce',   label: 'Commerces',         icon: ShoppingBag, bg: '#0066CC', text: '#FFFFFF', emoji: '🏪', desc: 'Boutiques, épicerie, téléphonie', sub: 'ACHATS & LIVRAISON' },
  { id: 'artisan',    label: 'Artisans',          icon: Wrench,      bg: '#00A651', text: '#FFFFFF', emoji: '🔧', desc: 'Plombier, électricien, menuisier', sub: 'DÉPANNAGE & TRAVAUX' },
  { id: 'coiffure',   label: 'Salon de coiffure', icon: Scissors,    bg: '#7C3AED', text: '#FFFFFF', emoji: '✂️', desc: 'Coiffure, tresses, soins', sub: 'BEAUTÉ & SOINS' },
  { id: 'livraison',  label: 'Livraison',         icon: Truck,       bg: '#0D9488', text: '#FFFFFF', emoji: '🛵', desc: 'Livreurs de quartier · Inscription livreur', sub: 'DEVENIR LIVREUR' },
]

/** Renvoie true si le commerce `b` appartient à l'onglet catégorie `tab`. */
function matchesArtisanTab(b: CityBusiness, tab: ArtisanTabId): boolean {
  const cat = (b.category ?? '').toLowerCase()
  switch (tab) {
    case 'restaurant':
      return cat === 'restaurant'
    case 'commerce':
      return cat === 'commerce' || cat === 'telephonie'
    case 'artisan':
      return cat === 'artisan'
    case 'coiffure':
      return cat === 'coiffure'
    case 'livraison':
      // L'onglet Livraison n'affiche pas de commerces — il rend LivraisonView
      return false
    default:
      return true
  }
}

// ============================================================
// 4. ArtisansView (vert) — annuaire étendu des commerces du quartier
//    Catégories, WhatsApp, cartes détaillées, premium (menu/tarifs),
//    sponsorisé, vérifié. Tri : sponsorisés en premier puis distance.
// ============================================================

function ArtisansView({
  businesses,
  loading,
  district,
  selectedCategory,
  onSelectCategory,
  onContact,
  plate,
}: {
  businesses: CityBusiness[]
  loading: boolean
  district: string | null
  selectedCategory: string
  onSelectCategory: (cat: string) => void
  onContact: (b: CityBusiness) => void
  plate: CityPlate
}) {
  const [showRegForm, setShowRegForm] = useState(false)
  // Commerce sélectionné pour ouvrir l'expérience de commande premium.
  // Quand non-null ET commerce restaurant premium avec menu, on remplace
  // la liste par <RestaurantOrderView /> (overlay plein écran).
  const [selectedRestaurant, setSelectedRestaurant] = useState<CityBusiness | null>(null)
  // Filtre "Ouvert maintenant" — jaune #FFD700 quand actif, affiche le
  // nombre de commerces actuellement ouverts selon isOpenNow(hours).
  const [showOpenOnly, setShowOpenOnly] = useState(false)
  // Onglets catégories — 4 onglets (Restaurants, Commerces, Artisans,
  // Salon de coiffure). Le filtrage se fait côté client sur la liste
  // `businesses` (déjà triée sponsorisés-first puis distance). L'onglet
  // par défaut est « Restaurants ».
  const [activeTab, setActiveTab] = useState<ArtisanTabId | null>(null)

  // Tri : sponsorisés en premier, puis par distance croissante.
  const sorted = useMemo(() => {
    return [...businesses].sort((a, b) => {
      if (a.isSponsored && !b.isSponsored) return -1
      if (!a.isSponsored && b.isSponsored) return 1
      const da = a.distance ?? Number.MAX_SAFE_INTEGER
      const db = b.distance ?? Number.MAX_SAFE_INTEGER
      return da - db
    })
  }, [businesses])

  // Filtrage par l'onglet catégorie actif (premier niveau).
  const tabFiltered = useMemo(
    () => activeTab ? sorted.filter((b) => matchesArtisanTab(b, activeTab)) : [],
    [sorted, activeTab],
  )

  // Nombre de commerces actuellement OUVERTS dans l'onglet actif (badge).
  const openCount = useMemo(
    () => tabFiltered.filter((b) => isOpenNow(b.hours)).length,
    [tabFiltered],
  )
  // Liste filtrée si "Ouvert maintenant" est actif (second niveau,
  // appliqué dans l'onglet actif).
  const visibleBusinesses = useMemo(
    () => (showOpenOnly ? tabFiltered.filter((b) => isOpenNow(b.hours)) : tabFiltered),
    [tabFiltered, showOpenOnly],
  )

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16">
        <Loader2 className="size-8 animate-spin text-[#00A651]" />
        <p className="text-sm text-[#1A1A1A]/55">
          Chargement des commerces du quartier…
        </p>
      </div>
    )
  }

  // Si le formulaire d'inscription est ouvert, on l'affiche à la place de la liste
  if (showRegForm) {
    return (
      <BusinessRegistrationForm
        plate={plate}
        onCancel={() => setShowRegForm(false)}
        onSuccess={() => setShowRegForm(false)}
      />
    )
  }

  // App de commande (style Uber Eats) pour les onglets Restaurants et Commerces
  if (activeTab === 'restaurant' || activeTab === 'commerce') {
    return (
      <div>
        <ServiceBackButton label="Retour aux catégories" onClick={() => setActiveTab(null)} />
        <OrderAppView businesses={visibleBusinesses} />
      </div>
    )
  }

  // Expérience de commande premium — remplace la liste des commerces
  // quand un restaurant premium avec menu est sélectionné.
  if (
    selectedRestaurant &&
    selectedRestaurant.isPremium &&
    selectedRestaurant.category?.toLowerCase() === 'restaurant' &&
    selectedRestaurant.menu
  ) {
    return (
      <RestaurantOrderView
        business={selectedRestaurant}
        plate={plate}
        onClose={() => setSelectedRestaurant(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Bouton Inscrire ma boutique — self-service */}
      <button
        onClick={() => setShowRegForm(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] p-4 text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]"
        style={{ borderRadius: '16px' }}
      >
        <Plus className="size-5" />
        <span className="text-sm font-bold uppercase tracking-wide" style={TITLE_FONT}>
          Inscrire ma boutique
        </span>
      </button>

      {/* === Cartes catégories (style page d'accueil) === */}
      {/* null = liste des cartes catégories. non-null = contenu catégorie + retour. */}
      {!activeTab ? (
        <ServiceCardList
          cards={ARTISAN_TABS}
          onSelect={(id) => setActiveTab(id as ArtisanTabId)}
        />
      ) : activeTab === 'livraison' ? (
        // Onglet Livraison — rend LivraisonView (livreurs + inscription)
        <div className="space-y-3">
          <ServiceBackButton label="Retour aux catégories" onClick={() => setActiveTab(null)} />
          <LivraisonView plate={plate} />
        </div>
      ) : (
        <div className="space-y-3">
          <ServiceBackButton label="Retour aux catégories" onClick={() => setActiveTab(null)} />

      {/* Toggle "Ouvert maintenant" — jaune #FFD700 quand actif, badge count */}
      <button
        type="button"
        onClick={() => setShowOpenOnly((v) => !v)}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold uppercase tracking-wide transition-all hover:-translate-y-0.5 active:scale-[0.98]',
          showOpenOnly
            ? 'text-[#1A1A1A] shadow-lg'
            : 'bg-white text-[#1A1A1A]/70 ring-1 ring-[#1A1A1A]/15 hover:ring-[#1A1A1A]/30',
        )}
        style={
          showOpenOnly
            ? {
                backgroundColor: '#FFD700',
                boxShadow: '0 8px 20px rgba(255,215,0,0.35)',
              }
            : undefined
        }
        aria-pressed={showOpenOnly}
      >
        <Clock className="size-4" />
        <span>Ouvert maintenant</span>
        {openCount > 0 && (
          <span
            className={cn(
              'ml-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold',
              showOpenOnly ? 'bg-[#1A1A1A]/15 text-[#1A1A1A]' : 'bg-[#00A651]/15 text-[#00A651]',
            )}
          >
            {openCount}
          </span>
        )}
      </button>

      {/* Header — compte dans l'onglet actif */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-[#1A1A1A]/60">
          {visibleBusinesses.length} établissement{visibleBusinesses.length > 1 ? 's' : ''}
          {showOpenOnly ? ' ouvert(s)' : ' dans cette catégorie'}
        </h2>
        <Badge className="bg-[#00A651]/10 text-[#00A651]">
          <Check className="size-3" />
          Proches
        </Badge>
      </div>

      {visibleBusinesses.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <Wrench className="mx-auto size-10 text-[#1A1A1A]/30" />
          {tabFiltered.length === 0 ? (
            <>
              <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
                Aucun établissement dans cette catégorie pour le moment.
              </p>
              <p className="mt-1 text-xs text-[#1A1A1A]/55">
                {district
                  ? `Pour le quartier « ${district} ».`
                  : 'Inscrivez votre boutique pour apparaître ici.'}
              </p>
              <button
                onClick={() => setShowRegForm(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#00A651] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#008a44]"
              >
                <Plus className="size-4" />
                Inscrire ma boutique
              </button>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
                Aucun commerce ouvert actuellement
              </p>
              <p className="mt-1 text-xs text-[#1A1A1A]/55">
                Essayez de désactiver le filtre « Ouvert maintenant » pour voir tous les commerces de cette catégorie.
              </p>
              <Button
                variant="outline"
                className="mt-3 rounded-full"
                onClick={() => setShowOpenOnly(false)}
              >
                Voir tous les commerces
              </Button>
            </>
          )}
        </div>
      ) : (
        visibleBusinesses.map((b) => (
          <BusinessCard
            key={b.id}
            business={b}
            onContact={onContact}
            onOpenMenu={(biz) => setSelectedRestaurant(biz)}
          />
        ))
      )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// BusinessRegistrationForm — formulaire self-service pour les artisans
// L'artisan remplit sa fiche (nom, catégorie, contact, photo, horaires,
// description) depuis le QR code de sa plaque. La fiche est soumise avec
// status=pending → la mairie la valide dans le dashboard.
// GPS auto-rempli depuis les coordonnées de la plaque.
// ============================================================

function BusinessRegistrationForm({
  plate,
  onCancel,
  onSuccess,
}: {
  plate: CityPlate
  onCancel: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const productFileInputRef = useRef<HTMLInputElement>(null)

  // Champs du formulaire
  const [name, setName] = useState('')
  const [category, setCategory] = useState('artisan')
  const [trade, setTrade] = useState('')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [address, setAddress] = useState(plate.address ?? '')
  const [hours, setHours] = useState('')
  const [description, setDescription] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [plan, setPlan] = useState<'standard' | 'premium'>('standard')
  const [pricing, setPricing] = useState<{
    menu: { label: string; price: number; period: string; description: string }
    priceGrid: { label: string; price: number; period: string; description: string }
    sponsored: { label: string; price: number; period: string; description: string }
  } | null>(null)

  // --- Produits (Premium uniquement) : jusqu'à 10 produits ---
  // Chaque produit : nom, prix (FCFA), photo optionnelle.
  const [products, setProducts] = useState<
    Array<{ name: string; price: string; photoUrl: string | null }>
  >([])
  // Index du produit en cours de capture photo (pour le file input partagé).
  const [editingProductIdx, setEditingProductIdx] = useState<number | null>(null)
  // Dossier number renvoyé par l'API après inscription Premium.
  const [dossierNumber, setDossierNumber] = useState<string | null>(null)

  // Fetch les tarifs premium définis par la mairie
  useEffect(() => {
    fetch('/api/city/pricing')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.data?.tiers) setPricing(d.data.tiers)
      })
      .catch(() => {})
  }, [])

  // Catégories disponibles (doit correspondre à BUSINESS_CATEGORIES)
  const CATS = [
    { id: 'artisan', label: 'Artisan (plombier, électricien…)' },
    { id: 'commerce', label: 'Commerce (boutique, alimentation…)' },
    { id: 'restaurant', label: 'Restaurant / Restauration' },
    { id: 'coiffure', label: 'Coiffure / Beauté' },
    { id: 'mecanicien', label: 'Mécanicien / Auto' },
    { id: 'telephonie', label: 'Téléphonie / Électronique' },
    { id: 'nettoyage', label: 'Nettoyage / Pressing' },
  ]

  // Capture photo — resize 800px max, JPEG 0.7 quality (même pattern que TaxFraudView)
  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 800
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.7))
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  }

  // Capture photo d'un produit — resize 400px max, JPEG 0.7 quality.
  // Le file input est partagé : on utilise editingProductIdx pour savoir
  // quel produit reçoit la photo capturée.
  const handleProductPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const targetIdx = editingProductIdx
    // On reset editingProductIdx immédiatement (avant l'async) pour éviter
    // une race condition si l'utilisateur clique sur un autre produit.
    setEditingProductIdx(null)
    if (targetIdx === null) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 400
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
          setProducts((prev) =>
            prev.map((p, i) => (i === targetIdx ? { ...p, photoUrl: dataUrl } : p)),
          )
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
    // Reset l'input pour permettre de re-capturer la même photo.
    e.target.value = ''
  }

  // Soumission → POST /api/city/businesses
  const handleSubmit = async () => {
    if (name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez le nom de votre boutique.' })
      return
    }
    if (trade.trim().length < 2) {
      toast({ title: 'Activité requise', description: 'Indiquez votre activité (ex: Plombier).' })
      return
    }
    if (phone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    // Premium : WhatsApp obligatoire (pour les confirmations de commande)
    if (plan === 'premium' && whatsapp.trim().length < 6) {
      toast({
        title: 'WhatsApp requis',
        description: 'Indiquez un numéro WhatsApp pour les confirmations de commande.',
      })
      return
    }
    setSubmitting(true)
    try {
      // Construction du body — requestedPlan toujours envoyé.
      // Premium : on joint le menu (JSON.stringify des produits valides)
      // et le whatsapp (déjà dans le body commun).
      const validProducts = products
        .filter((p) => p.name.trim().length > 0 && p.price.trim().length > 0)
        .map((p) => ({
          name: p.name.trim(),
          price: `${p.price.trim()} FCFA`,
          ...(p.photoUrl ? { photoUrl: p.photoUrl } : {}),
        }))
      const body: Record<string, unknown> = {
        name: name.trim(),
        category,
        trade: trade.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        district: plate.district ?? null,
        address: address.trim() || null,
        lat: plate.lat ?? null,
        lng: plate.lng ?? null,
        photoUrl: photoUrl ?? null,
        hours: hours.trim() || null,
        description: description.trim() || null,
        requestedPlan: plan,
      }
      if (plan === 'premium') {
        body.menu = JSON.stringify(validProducts)
      }
      const res = await fetch('/api/city/businesses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        data?: { business?: { dossierNumber?: string | null } }
        error?: string
      } | null
      if (json?.ok) {
        // Premium : l'API renvoie un dossierNumber à présenter à la mairie.
        if (plan === 'premium') {
          setDossierNumber(json.data?.business?.dossierNumber ?? null)
        }
        setSubmitted(true)
        try {
          parler(
            plan === 'premium'
              ? 'Votre demande Premium a été envoyée. Notez votre numéro de dossier.'
              : 'Votre boutique est en ligne. Validation automatique.',
          )
        } catch {
          /* ignore */
        }
      } else {
        toast({ title: 'Erreur', description: json?.error || 'Inscription impossible.' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  // Écran de confirmation après soumission
  if (submitted) {
    const isPremium = plan === 'premium'
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-full shadow-lg"
          style={{ background: isPremium ? '#C9A961' : '#00A651' }}
        >
          <Check className="size-10 text-white" />
        </div>

        {isPremium ? (
          <>
            <h2 className="mt-5 text-xl font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Demande Premium envoyée !
            </h2>
            <p className="mt-2 text-sm text-[#1A1A1A]/70">
              Votre fiche « {name.trim()} » et vos produits ont été soumis.
              Activez votre compte Premium en mairie.
            </p>

            {/* === Numéro de dossier — proéminent === */}
            {dossierNumber && (
              <div
                className="mt-5 w-full rounded-2xl border-2 border-[#C9A961]/40 bg-[#C9A961]/10 p-5 shadow-sm"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#C9A961]">
                  Votre numéro de dossier
                </p>
                <p
                  className="mt-2 text-3xl font-bold tracking-wider text-[#1A1A1A]"
                  style={TITLE_FONT}
                >
                  {dossierNumber}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#1A1A1A]/75">
                  Présentez ce numéro à la mairie pour le paiement et
                  l&apos;activation.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="mt-5 text-xl font-bold text-[#00A651]" style={TITLE_FONT}>
              Votre boutique est en ligne !
            </h2>
            <p className="mt-2 text-sm font-medium text-[#1A1A1A]/70">
              (validation automatique)
            </p>
            <p className="mt-2 text-sm text-[#1A1A1A]/65">
              Votre fiche « {name.trim()} » est désormais visible par les
              citoyens du quartier.
            </p>
          </>
        )}

        <div className="mt-4 rounded-xl bg-[#00A651]/5 p-3 text-xs text-[#1A1A1A]/60">
          <p>📍 Plaque : #{plate.plateNumber} · {plate.district ?? 'Dakar'}</p>
          <p className="mt-1">🏷️ Catégorie : {CATS.find(c => c.id === category)?.label}</p>
          <p className="mt-1">
            📊 Statut : {isPremium ? 'En attente — paiement en mairie' : 'En ligne (validation automatique)'}
          </p>
        </div>
        <Button
          onClick={onSuccess}
          className="mt-6 w-full rounded-xl py-4 text-white"
          style={{ background: isPremium ? '#C9A961' : '#00A651' }}
        >
          Retour à l&apos;annuaire
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header avec retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1A1A1A] shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Inscrire ma boutique
          </h2>
          <p className="text-xs text-[#1A1A1A]/55">
            Plaque #{plate.plateNumber} · {plate.district ?? 'Dakar'}
          </p>
        </div>
      </div>

      {/* === Sélecteur de version : Standard (gratuit) ou Premium (payant) === */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Choisissez votre formule
        </label>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Standard */}
          <button
            type="button"
            onClick={() => setPlan('standard')}
            className={cn(
              'rounded-xl border-2 p-4 text-left transition-all',
              plan === 'standard'
                ? 'border-[#00A651] bg-[#00A651]/5 ring-2 ring-[#00A651]/20'
                : 'border-[#d5d3d4] bg-white',
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#00A651]">Standard</span>
              <span className="rounded-full bg-[#00A651] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                Gratuit
              </span>
            </div>
            <p className="mt-2 text-xs text-[#1A1A1A]/60">
              Fiche de base : nom, catégorie, téléphone, adresse, horaires, description, photo. Visible par tous les citoyens après validation de la mairie.
            </p>
          </button>

          {/* Premium */}
          <button
            type="button"
            onClick={() => setPlan('premium')}
            className={cn(
              'rounded-xl border-2 p-4 text-left transition-all',
              plan === 'premium'
                ? 'border-[#C9A961] bg-[#C9A961]/5 ring-2 ring-[#C9A961]/20'
                : 'border-[#d5d3d4] bg-white',
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#C9A961]">Premium</span>
              <span className="rounded-full bg-[#C9A961] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                Payant
              </span>
            </div>
            <p className="mt-2 text-xs text-[#1A1A1A]/60">
              Tout ce qui est Standard + Menu & Commande WhatsApp, Grille Tarifaire, Annonce sponsorisée. Paiement à la mairie.
            </p>
          </button>
        </div>
      </div>

      {/* === Détail des tarifs Premium (si Premium sélectionné) === */}
      {plan === 'premium' && pricing && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#C9A961]/5 p-4">
            <h3 className="text-sm font-bold text-[#C9A961]" style={TITLE_FONT}>
              Options Premium — Tarifs
            </h3>
            <div className="mt-3 space-y-2">
              {/* Menu */}
              <div className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm">
                <div>
                  <p className="text-sm font-bold text-[#1A1A1A]">{pricing.menu.label}</p>
                  <p className="text-xs text-[#1A1A1A]/55">{pricing.menu.description}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold text-[#C9A961]">{pricing.menu.price.toLocaleString('fr-FR')}</p>
                  <p className="text-[10px] text-[#1A1A1A]/50">FCFA / {pricing.menu.period}</p>
                </div>
              </div>
              {/* Grille tarifaire */}
              <div className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm">
                <div>
                  <p className="text-sm font-bold text-[#1A1A1A]">{pricing.priceGrid.label}</p>
                  <p className="text-xs text-[#1A1A1A]/55">{pricing.priceGrid.description}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold text-[#C9A961]">{pricing.priceGrid.price.toLocaleString('fr-FR')}</p>
                  <p className="text-[10px] text-[#1A1A1A]/50">FCFA / {pricing.priceGrid.period}</p>
                </div>
              </div>
              {/* Sponsorisé */}
              <div className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm">
                <div>
                  <p className="text-sm font-bold text-[#1A1A1A]">{pricing.sponsored.label}</p>
                  <p className="text-xs text-[#1A1A1A]/55">{pricing.sponsored.description}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold text-[#C9A961]">{pricing.sponsored.price.toLocaleString('fr-FR')}</p>
                  <p className="text-[10px] text-[#1A1A1A]/50">FCFA / {pricing.sponsored.period}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Bouton Paiement en mairie */}
          <div className="rounded-2xl bg-[#1A1A1A] p-4 text-center text-white">
            <p className="text-sm font-bold text-[#FFD700]" style={TITLE_FONT}>
              Paiement en mairie
            </p>
            <p className="mt-1 text-xs text-white/70">
              Pour activer le Premium, rendez-vous à la mairie de Dakar avec votre paiement
              (espèces, Wave, Orange Money). La mairie activera vos options Premium après réception du paiement.
            </p>
            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2">
              <MapPin className="size-4 text-[#FFD700]" />
              <span className="text-xs font-semibold text-white">Mairie de Dakar — Plateau</span>
            </div>
          </div>
        </div>
      )}

      {/* === Produits (Premium uniquement) — jusqu'à 10 produits === */}
      {plan === 'premium' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Vos produits
            </label>
            <span className="rounded-full bg-[#C9A961]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#C9A961]">
              {products.length}/10
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#1A1A1A]/50">
            Ajoutez jusqu&apos;à 10 produits avec prix en FCFA. Photo optionnelle.
            Ces produits apparaîtront comme votre menu en ligne.
          </p>

          {/* File input partagé pour les photos de produits */}
          <input
            ref={productFileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleProductPhoto}
            className="hidden"
          />

          {/* Liste des produits */}
          <div className="mt-3 space-y-3">
            {products.map((p, idx) => (
              <div
                key={idx}
                className="rounded-xl border-2 border-[#C9A961]/25 bg-[#C9A961]/5 p-3"
              >
                <div className="flex items-start gap-3">
                  {/* Photo du produit (ou bouton capture) */}
                  {p.photoUrl ? (
                    <div className="relative shrink-0">
                      <img
                        src={p.photoUrl}
                        alt={p.name || `Produit ${idx + 1}`}
                        className="size-16 rounded-lg object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProducts((prev) =>
                            prev.map((pp, i) =>
                              i === idx ? { ...pp, photoUrl: null } : pp,
                            ),
                          )
                        }
                        className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[#E30613] text-white shadow"
                        aria-label="Supprimer la photo"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductIdx(idx)
                        productFileInputRef.current?.click()
                      }}
                      className="flex size-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-[#C9A961]/40 bg-white text-[#C9A961] transition hover:bg-[#C9A961]/5"
                      aria-label="Prendre une photo du produit"
                    >
                      <Camera className="size-4" />
                      <span className="text-[9px] font-bold uppercase">Photo</span>
                    </button>
                  )}

                  {/* Champs nom + prix */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((pp, i) =>
                            i === idx ? { ...pp, name: e.target.value } : pp,
                          ),
                        )
                      }
                      placeholder="Nom du produit"
                      maxLength={60}
                      className="w-full rounded-lg border border-[#d5d3d4] px-3 py-2 text-sm focus:border-[#C9A961] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={p.price}
                        onChange={(e) =>
                          setProducts((prev) =>
                            prev.map((pp, i) =>
                              i === idx ? { ...pp, price: e.target.value } : pp,
                            ),
                          )
                        }
                        placeholder="Prix"
                        min={0}
                        className="w-full rounded-lg border border-[#d5d3d4] px-3 py-2 text-sm focus:border-[#C9A961] focus:outline-none"
                      />
                      <span className="shrink-0 text-xs font-bold text-[#1A1A1A]/50">
                        FCFA
                      </span>
                    </div>
                  </div>

                  {/* Bouton supprimer le produit */}
                  <button
                    type="button"
                    onClick={() =>
                      setProducts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-[#E30613] transition hover:bg-[#E30613]/5"
                    aria-label="Supprimer ce produit"
                  >
                    <Trash2 className="size-4" />
                    <span className="hidden sm:inline">Supprimer</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Bouton ajouter un produit */}
          {products.length < 10 ? (
            <button
              type="button"
              onClick={() =>
                setProducts((prev) => [...prev, { name: '', price: '', photoUrl: null }])
              }
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#C9A961]/50 py-3 text-sm font-bold text-[#C9A961] transition hover:bg-[#C9A961]/5"
            >
              <Plus className="size-4" />
              Ajouter un produit
            </button>
          ) : (
            <p className="mt-3 text-center text-xs font-medium text-[#1A1A1A]/50">
              Maximum de 10 produits atteint.
            </p>
          )}
        </div>
      )}

      {/* Photo de la vitrine */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Photo de la vitrine / atelier
        </label>
        <p className="mt-0.5 text-xs text-[#1A1A1A]/50">Optionnel — rend votre fiche plus attractive</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhoto}
          className="hidden"
        />
        {photoUrl ? (
          <div className="mt-3 space-y-2">
            <img
              src={photoUrl}
              alt="Vitrine"
              className="h-40 w-full rounded-xl object-cover"
            />
            <button
              onClick={() => setPhotoUrl(null)}
              className="text-xs font-medium text-[#E30613] hover:underline"
            >
              Supprimer la photo
            </button>
          </div>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#00A651]/30 bg-[#00A651]/5 text-[#00A651]"
          >
            <Camera className="size-8" />
            <span className="text-xs font-bold uppercase tracking-wide">Prendre une photo</span>
          </button>
        )}
      </div>

      {/* Nom de la boutique */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Nom de la boutique *
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex : Boutique Téranga, Plomberie Diop…"
          maxLength={80}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
      </div>

      {/* Catégorie + Activité */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Catégorie *
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        >
          {CATS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <label className="mt-3 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Activité / Spécialité *
        </label>
        <input
          type="text"
          value={trade}
          onChange={(e) => setTrade(e.target.value)}
          placeholder="Ex : Plombier, Coiffeur, Restaurant sénégalais…"
          maxLength={60}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
      </div>

      {/* Téléphone + WhatsApp */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Téléphone *
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Ex : 77 123 45 67"
          maxLength={20}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
        <label className="mt-3 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          {plan === 'premium' ? (
            <>
              WhatsApp (confirmations de commande) <span className="text-[#C9A961]">*</span>
            </>
          ) : (
            <>WhatsApp (optionnel)</>
          )}
        </label>
        <input
          type="tel"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder={plan === 'premium' ? 'Ex : 221771234567 (requis)' : 'Ex : 221771234567'}
          maxLength={20}
          className={cn(
            'mt-2 w-full rounded-xl border-2 px-3 py-2.5 text-sm focus:outline-none',
            plan === 'premium'
              ? 'border-[#C9A961] focus:border-[#C9A961]'
              : 'border-[#d5d3d4] focus:border-[#00A651]',
          )}
        />
        {plan === 'premium' && (
          <p className="mt-1 text-xs text-[#1A1A1A]/55">
            Vos clients recevront ce numéro pour confirmer leurs commandes
            par WhatsApp.
          </p>
        )}
      </div>

      {/* Adresse + Horaires */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Adresse
        </label>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Ex : Rue Mohamed V, Dakar"
          maxLength={200}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
        <label className="mt-3 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Horaires d&apos;ouverture
        </label>
        <input
          type="text"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          placeholder="Ex : Lun-Ven 8h-18h, Sam 8h-12h"
          maxLength={100}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
      </div>

      {/* Description */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Description
        </label>
        <p className="mt-0.5 text-xs text-[#1A1A1A]/50">
          Décrivez vos services, produits ou spécialités
        </p>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ex : Plombier-chauffagiste depuis 15 ans. Dépannage urgent, installation sanitaire, chauffe-eau…"
          maxLength={500}
          rows={3}
          className="mt-2 w-full rounded-xl border-2 border-[#d5d3d4] px-3 py-2.5 text-sm focus:border-[#00A651] focus:outline-none"
        />
        <p className="mt-1 text-right text-[10px] text-[#1A1A1A]/40">
          {description.length}/500
        </p>
      </div>

      {/* Info GPS auto */}
      <div className="rounded-xl bg-[#00A651]/5 p-3 text-xs text-[#1A1A1A]/60">
        <p className="flex items-center gap-1.5">
          <MapPin className="size-3" />
          Position GPS automatiquement liée à la plaque #{plate.plateNumber}
          {plate.lat != null && plate.lng != null && ' (précise)'}
        </p>
      </div>

      {/* Bouton soumettre */}
      <Button
        onClick={handleSubmit}
        disabled={submitting}
        className="w-full rounded-2xl bg-[#00A651] py-4 text-base font-bold text-white hover:bg-[#009444] disabled:opacity-50"
      >
        {submitting ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <Send className="size-5" />
        )}
        {submitting ? 'Envoi en cours…' : 'Envoyer ma demande'}
      </Button>

      <p className="text-center text-xs text-[#1A1A1A]/40">
        Votre fiche sera visible après validation de la mairie (sous 48h).
      </p>
    </div>
  )
}

// ============================================================
// BusinessCard — carte individuelle d'un commerce
// ============================================================

function BusinessCard({
  business,
  onContact,
  onOpenMenu,
}: {
  business: CityBusiness
  onContact: (b: CityBusiness) => void
  onOpenMenu?: (b: CityBusiness) => void
}) {
  const color = businessCategoryColor(business.category)

  // Parse le menu (premium restaurants) — l'API peut retourner un array ou une string JSON
  const menuItems = useMemo<Array<{ name: string; price: string | number; photoUrl?: string | null }> | null>(() => {
    if (!business.menu) return null
    try {
      const parsed = typeof business.menu === 'string' ? JSON.parse(business.menu) : business.menu
      if (Array.isArray(parsed)) {
        return parsed
          .filter((it: unknown): it is Record<string, unknown> =>
            typeof it === 'object' && it !== null && 'name' in it,
          )
          .slice(0, 5)
          .map((it) => ({
            name: String(it.name ?? ''),
            price: it.price ?? '',
            photoUrl: (it.photoUrl as string | null | undefined) ?? null,
          }))
      }
    } catch {
      /* ignore */
    }
    return null
  }, [business.menu])

  // Parse la grille tarifaire (premium artisans) — l'API peut retourner un array ou une string JSON
  const priceGridItems = useMemo<Array<{ service: string; price: string | number; unit?: string; photoUrl?: string | null }> | null>(() => {
    if (!business.priceGrid) return null
    try {
      const parsed = typeof business.priceGrid === 'string' ? JSON.parse(business.priceGrid) : business.priceGrid
      if (Array.isArray(parsed)) {
        return parsed
          .filter((it: unknown): it is Record<string, unknown> =>
            typeof it === 'object' && it !== null && ('service' in it || 'name' in it),
          )
          .slice(0, 5)
          .map((it) => ({
            service: String(it.service ?? it.name ?? ''),
            price: it.price ?? '',
            unit: (it.unit as string | undefined) ?? undefined,
            photoUrl: (it.photoUrl as string | null | undefined) ?? null,
          }))
      }
    } catch {
      /* ignore */
    }
    return null
  }, [business.priceGrid])

  /** Construit une URL WhatsApp pré-remplie pour commander. */
  const buildWhatsAppOrderUrl = (): string | null => {
    if (!business.whatsapp) return null
    let msg = `Bonjour ${business.name}, je souhaite commander : `
    if (menuItems && menuItems.length > 0) {
      msg += menuItems.map((m) => `${m.name} (${m.price})`).join(', ')
    } else {
      msg += '(précisez votre commande)'
    }
    return `https://wa.me/${business.whatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`
  }

  const orderUrl = buildWhatsAppOrderUrl()
  const isRestaurantWithMenu =
    business.isPremium &&
    (business.category?.toLowerCase() === 'restaurant') &&
    !!menuItems &&
    menuItems.length > 0

  return (
    <article
      className="relative rounded-2xl bg-white p-4 shadow-sm"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      {/* Badge Sponsorisé (or) */}
      {business.isSponsored && (
        <span className="absolute -top-2 right-3 inline-flex items-center gap-1 rounded-full bg-[#C9A961] px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow">
          <Sparkles className="size-2.5" />
          Sponsorisé
        </span>
      )}

      {/* Photo circulaire + badge promo overlay (style carte restaurant moderne) */}
      <div className="relative mx-auto mb-3 w-24">
        {business.photoUrl ? (
          <img
            src={business.photoUrl}
            alt={business.name}
            className="h-24 w-24 rounded-full object-cover mx-auto shadow-sm ring-2 ring-white"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full mx-auto shadow-sm ring-2 ring-white"
            style={{ backgroundColor: `${color}15` }}
          >
            {business.category?.toLowerCase() === 'restaurant' ? (
              <Utensils className="size-8" style={{ color }} />
            ) : business.category?.toLowerCase() === 'coiffure' ? (
              <Scissors className="size-8" style={{ color }} />
            ) : (
              <ShoppingBag className="size-8" style={{ color }} />
            )}
          </div>
        )}
        {/* Badge promo / réduction (overlay circulaire) */}
        {business.offerText && (
          <span className="absolute -right-1 -top-1 flex size-9 items-center justify-center rounded-full bg-[#E30613] text-[10px] font-bold text-white shadow-md ring-2 ring-white">
            {business.offerText.match(/-?\d+%/)?.[0] || 'Promo'}
          </span>
        )}
      </div>

      {/* Nom centré */}
      <div className="text-center">
        <h3 className="text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          {business.name}
        </h3>
      </div>

      {/* Tag catégorie pill (centré, pastel) */}
      <div className="mt-1 text-center">
        <span
          className="inline-block rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide"
          style={{ backgroundColor: `${color}20`, color }}
        >
          {business.category}
        </span>
      </div>

      {/* Badges vérifié/premium (centrés) */}
      <div className="mt-1.5 flex justify-center gap-1">
        {business.verified && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0066CC]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0066CC]">
            <BadgeCheck className="size-3" />
            Vérifié
          </span>
        )}
        {business.isPremium && (
          <Badge className="bg-[#C9A961]/15 text-[#C9A961]">
            <Star className="size-3 fill-[#C9A961]" />
            Premium
          </Badge>
        )}
      </div>

      <p className="mt-1 text-center text-sm text-[#1A1A1A]/65">{business.trade}</p>

          {/* Métadonnées : distance + heures + indicateur "Ouvert maintenant" */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-[#1A1A1A]/55">
            {business.distance != null && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" />
                {Math.round(business.distance)} m
              </span>
            )}
            {business.hours && hasParsableHours(business.hours) && (
              <span
                className={cn(
                  'inline-flex items-center gap-1',
                  isOpenNow(business.hours) && 'font-semibold text-[#00A651]',
                )}
              >
                <Clock className="size-3" />
                {business.hours}
                {isOpenNow(business.hours) && (
                  <span className="ml-0.5 rounded-full bg-[#00A651]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#00A651]">
                    Ouvert
                  </span>
                )}
              </span>
            )}
            {business.hours && !hasParsableHours(business.hours) && (
              <span className="inline-flex items-center gap-1 italic text-[#1A1A1A]/40">
                <Clock className="size-3" />
                Horaires non précisés
              </span>
            )}
            {typeof business.rating === 'number' && business.rating > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#C9A961]">
                <Star className="size-3 fill-[#C9A961]" />
                {business.rating.toFixed(1)}
                {typeof business.reviewCount === 'number' && (
                  <span className="font-normal text-[#1A1A1A]/40">
                    ({business.reviewCount})
                  </span>
                )}
              </span>
            )}
          </div>

          {/* Description tronquée */}
          {business.description && (
            <p className="mt-2 line-clamp-2 text-center text-xs text-[#1A1A1A]/65">
              {business.description}
            </p>
          )}

      {/* Offre sponsorisée */}
      {business.isSponsored && business.sponsoredOffer && (
        <div className="mt-3 rounded-xl bg-[#C9A961]/10 px-3 py-2">
          <p className="text-xs font-bold text-[#C9A961]">Offre sponsorisée</p>
          <p className="text-xs text-[#1A1A1A]/70">{business.sponsoredOffer}</p>
        </div>
      )}

      {/* Menu (premium restaurant) */}
      {business.isPremium && menuItems && menuItems.length > 0 && (
        <div className="mt-3 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[#FF6B00]">🍽️ Menu</p>
          {/* Grille 2 colonnes de cartes produit avec grande image */}
          <div className="grid grid-cols-2 gap-3">
            {menuItems.map((item, idx) => (
              <div key={idx} className="overflow-hidden rounded-2xl bg-white shadow-md border border-[#EAE5DC]">
                {/* Grande image produit (45-50% de la carte) */}
                {item.photoUrl ? (
                  <div className="relative h-32 w-full overflow-hidden">
                    <img
                      src={item.photoUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                ) : (
                  <div className="flex h-32 w-full items-center justify-center bg-[#FF6B00]/8">
                    <Utensils className="size-8 text-[#FF6B00]/30" />
                  </div>
                )}
                {/* Corps : titre + prix */}
                <div className="p-2.5">
                  <p className="text-sm font-bold leading-tight text-[#1A1A1A] line-clamp-2">{item.name}</p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[#FF6B00]">
                      {typeof item.price === 'number' ? `${item.price.toLocaleString('fr-FR')} FCFA` : item.price}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grille tarifaire (premium artisan) */}
      {business.isPremium && priceGridItems && priceGridItems.length > 0 && (
        <div className="mt-2 rounded-xl bg-[#00A651]/5 px-3 py-2">
          <p className="text-xs font-bold text-[#00A651]">🔧 Tarifs</p>
          <ul className="mt-1 space-y-1.5">
            {priceGridItems.map((item, idx) => (
              <li key={idx} className="flex items-center gap-2 text-xs">
                {item.photoUrl && (
                  <img
                    src={item.photoUrl}
                    alt={item.service}
                    className="size-16 shrink-0 rounded-lg object-cover"
                    loading="lazy"
                  />
                )}
                <span className="flex-1 text-[#1A1A1A]/80">{item.service}{item.unit ? ` (${item.unit})` : ''}</span>
                <span className="font-bold text-[#1A1A1A]">{typeof item.price === 'number' ? `${item.price.toLocaleString('fr-FR')} FCFA` : item.price}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Boutons d'action */}
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={`tel:${business.phone}`}
          onClick={() => {
            // VOIX — Aminata confirme dans le geste utilisateur (iOS Safari).
            try {
              parler(`Contact lancé avec ${business.name}.`)
            } catch {
              /* ignore — synthèse vocale indisponible */
            }
            onContact(business)
          }}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#00A651] py-2.5 text-sm font-bold text-white transition hover:bg-[#008a44]"
        >
          <Phone className="size-4" />
          Appeler
        </a>
        {business.whatsapp && (
          <a
            href={`https://wa.me/${business.whatsapp.replace(/[^\d]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              // VOIX — Aminata confirme l'ouverture de WhatsApp (iOS Safari).
              try {
                parler(`Ouverture de WhatsApp pour ${business.name}.`)
              } catch {
                /* ignore — synthèse vocale indisponible */
              }
              onContact(business)
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white transition hover:bg-[#1da851]"
          >
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        )}
        {isRestaurantWithMenu && onOpenMenu && (
          <button
            type="button"
            onClick={() => onOpenMenu(business)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#9A3412] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#7C2D12]"
          >
            <Utensils className="size-4" />
            Commander
          </button>
        )}
        {isRestaurantWithMenu && !onOpenMenu && orderUrl && (
          <a
            href={orderUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onContact(business)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#FF6B00]/40 px-4 py-2.5 text-sm font-bold text-[#FF6B00] transition hover:bg-[#FF6B00]/5"
          >
            <Send className="size-4" />
            Commander
          </a>
        )}
      </div>
    </article>
  )
}

// ============================================================
// MairieServiceCard — carte de service municipal réutilisable
// (État civil, Impôts, Légalisation, Urbanisme, Secrétariat)
// Utilise les couleurs signalétiques bleu #0026A3 / jaune #FFD700.
// ============================================================

function MairieServiceCard({
  icon: Icon,
  title,
  description,
  procedures,
  requiredDocs,
  price,
  hours,
  contactPhone,
  contactLabel = 'Contacter le secrétariat',
  email,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  procedures?: string[]
  requiredDocs?: string[]
  price?: string
  hours?: string
  contactPhone?: string
  contactLabel?: string
  email?: string
}) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      {/* En-tête : icône bleue + titre + description */}
      <div className="mb-3 flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#0026A3]/10">
          <Icon className="size-5 text-[#0026A3]" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-[#1A1A1A]/60">{description}</p>
        </div>
      </div>

      {/* Démarches proposées */}
      {procedures && procedures.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            Démarches
          </p>
          <ul className="space-y-1.5">
            {procedures.map((p) => (
              <li
                key={p}
                className="flex items-start gap-2 text-sm text-[#1A1A1A]/80"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#0026A3]" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Documents requis */}
      {requiredDocs && requiredDocs.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            Documents requis
          </p>
          <ul className="space-y-1.5">
            {requiredDocs.map((d) => (
              <li
                key={d}
                className="flex items-start gap-2 text-sm text-[#1A1A1A]/80"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#E30613]" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tarif */}
      {price && (
        <div className="mb-3 rounded-xl bg-[#FFD700]/15 px-3 py-2">
          <p className="text-xs font-bold text-[#1A1A1A]">
            Tarif : <span className="text-[#1A1A1A]">{price}</span>
          </p>
        </div>
      )}

      {/* Horaires */}
      {hours && (
        <p className="mb-3 inline-flex items-center gap-1.5 text-xs text-[#1A1A1A]/60">
          <Clock className="size-3.5" />
          {hours}
        </p>
      )}

      {/* Boutons d'action */}
      <div className="flex flex-wrap gap-2">
        {contactPhone && (
          <a
            href={`tel:${contactPhone}`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0026A3] py-2.5 text-sm font-bold text-white transition hover:bg-[#001d7a]"
          >
            <Phone className="size-4" />
            {contactLabel}
          </a>
        )}
        {email && (
          <a
            href={`mailto:${email}`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0026A3]/30 py-2.5 text-sm font-bold text-[#0026A3] transition hover:bg-[#0026A3]/5"
          >
            <Mail className="size-4" />
            Email
          </a>
        )}
      </div>
    </section>
  )
}

// ============================================================
// SubTabList — liste verticale d'onglets (style signalétique)
// ------------------------------------------------------------
// Patron unifié pour tous les modules (Mairie, Artisans, TaxFraud,
// Santé, Annonces quartier, Écoles). Chaque onglet est une ligne
// horizontale pleine largeur :
//   • tuile icône 40×40 (couleur de fond = tab.bg, icône = tab.text)
//   • libellé gras uppercase (signalétique)
//   • chevron droite (ChevronRight)
//   • actif : bordure gauche bleue 4px #0026A3 + teinte #0026A310
//   • inactif : fond blanc + séparateur bas subtil
// Le conteneur est une carte arrondie (rounded-2xl) avec ombre douce.
// ============================================================

function SubTabList<T extends string>({
  tabs,
  activeId,
  onSelect,
  ariaLabel,
}: {
  tabs: ReadonlyArray<{
    id: T
    label: string
    icon: React.ComponentType<{ className?: string }>
    bg: string
    text: string
  }>
  activeId: T
  onSelect: (id: T) => void
  ariaLabel: string
}) {
  return (
    <div
      className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#1A1A1A]/5"
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab, idx) => {
        const active = activeId === tab.id
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(tab.id)}
            className={cn(
              'flex w-full items-center gap-3 px-3 py-3 text-left transition-colors',
              active ? 'bg-[#0026A310] hover:bg-[#0026A315]' : 'bg-white hover:bg-[#0026A305]',
              idx < tabs.length - 1 && 'border-b border-[#EAE5DC]/70',
            )}
            style={{
              borderLeft: active ? '4px solid #0026A3' : '4px solid transparent',
            }}
          >
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: tab.bg, color: tab.text }}
              aria-hidden
            >
              <Icon className="size-5" />
            </div>
            <span
              className="flex-1 truncate text-xs font-bold uppercase tracking-wide"
              style={{ fontFamily: 'Arial, Helvetica, sans-serif', color: '#1A1A1A' }}
            >
              {tab.label}
            </span>
            <ChevronRight
              className={cn(
                'size-4 shrink-0 transition-colors',
                active ? 'text-[#0026A3]' : 'text-[#1A1A1A]/30',
              )}
              aria-hidden
            />
          </button>
        )
      })}
    </div>
  )
}

// ============================================================
// ServiceCardList — cartes pleine largeur style page d'accueil
// ------------------------------------------------------------
// Rend une liste de cartes colorées IDENTIQUES au design des modules de
// la page d'accueil du QR code : fond coloré + tuile icône blanche avec
// emoji + titre uppercase + sous-titre + label + cercle flèche blanc.
// Utilisé par MairieView, ArtisansView, QuartierAdsView, SanteView,
// SchoolsView pour un pattern de navigation cohérent :
//   carte → clic → page d'infos (avec bouton retour)
// ============================================================

type ServiceCard = {
  id: string
  label: string
  emoji: string
  desc: string
  sub: string
  bg: string
  text: string
}

function ServiceCardList({
  cards,
  onSelect,
}: {
  cards: ReadonlyArray<ServiceCard>
  onSelect: (id: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {cards.map((card) => {
        const isInverted = card.text === '#FFFFFF'
        return (
          <button
            key={card.id}
            onClick={() => onSelect(card.id)}
            className="group relative flex items-center gap-4 rounded-2xl p-4 shadow-lg transition-all hover:-translate-y-1 hover:shadow-2xl active:scale-[0.98]"
            style={{ background: card.bg, borderRadius: '16px', color: card.text }}
          >
            {/* Tuile photo réelle (gauche) — remplace l'émoji de la carte */}
            <div
              className="h-14 w-14 shrink-0 overflow-hidden transition-transform group-hover:scale-110"
              style={{ borderRadius: '12px' }}
            >
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, card.id)}
                alt={card.label}
                className="h-14 w-14"
              />
            </div>
            {/* Texte central */}
            <div className="min-w-0 flex-1 text-left">
              <h2
                className="text-base font-bold uppercase leading-tight tracking-wide"
                style={{ color: card.text, fontFamily: 'Arial, Helvetica, sans-serif' }}
              >
                {card.label}
              </h2>
              <p
                className="mt-0.5 text-xs leading-snug"
                style={{ color: isInverted ? 'rgba(255,255,255,0.7)' : 'rgba(26,26,26,0.6)' }}
              >
                {card.desc}
              </p>
              <p
                className="mt-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: isInverted ? 'rgba(255,255,255,0.5)' : '#0026A3' }}
              >
                {card.sub}
              </p>
            </div>
            {/* Cercle flèche blanche (droite) */}
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-1"
              style={{ background: '#FFFFFF' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A1A1A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </div>
          </button>
        )
      })}
    </div>
  )
}

// Bouton "Retour aux ..." réutilisable pour la navigation carte → page d'infos
function ServiceBackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold uppercase tracking-wide text-[#0026A3] shadow-sm transition hover:shadow-md"
    >
      <ArrowLeft className="size-4" />
      {label}
    </button>
  )
}

// Onglets de la Mairie dynamique — barre horizontale scrollable.
// L'ordre correspond à la spec Task 4 (1 à 8).
const MAIRIE_TABS: ReadonlyArray<{
  id: 'projets' | 'etat-civil' | 'impots' | 'legalisation' | 'urbanisme' | 'secretariat' | 'rdv' | 'chef-quartier' | 'autorisations' | 'salle-fetes'
  label: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
}> = [
  { id: 'projets',      label: 'Projets en cours',               icon: Building2,  bg: '#0026A3', text: '#FFFFFF', emoji: '🏗️', desc: 'Projets municipaux par secteur', sub: 'CHANTIERS & TRAVAUX' },
  { id: 'salle-fetes',   label: 'Salle des Fêtes',               icon: DoorOpen,   bg: '#0D9488', text: '#FFFFFF', emoji: '🏛️', desc: 'Réserver une salle pour votre événement', sub: 'RÉSERVATION EN LIGNE' },
  { id: 'etat-civil',    label: 'État civil',                    icon: FileText,   bg: '#F59E0B', text: '#1A1A1A', emoji: '📄', desc: 'Naissances, mariages, décès, extraits', sub: 'ACTES & EXTRAITS' },
  { id: 'impots',        label: 'Impôts et taxes',               icon: Landmark,   bg: '#059669', text: '#FFFFFF', emoji: '🏦', desc: 'Taxe habitation, foncier, patentes', sub: 'PAIEMENTS' },
  { id: 'legalisation',  label: 'Légalisation',                  icon: Stamp,      bg: '#7C3AED', text: '#FFFFFF', emoji: '✍️', desc: 'Authentification de documents', sub: 'SIGNATURES OFFICIELLES' },
  { id: 'urbanisme',     label: 'Urbanisme',                     icon: Building2,  bg: '#DC2626', text: '#FFFFFF', emoji: '🏗️', desc: 'Permis construire, certificats', sub: 'PLANS & PERMIS' },
  { id: 'autorisations', label: 'Autorisations & Événements',    icon: FileCheck,  bg: '#059669', text: '#FFFFFF', emoji: '📋', desc: 'Organiser une cérémonie, événement sportif, occupation de voie', sub: 'PERMIS EN LIGNE' },
  { id: 'secretariat',   label: 'Secrétariat',                   icon: Phone,      bg: '#1A1A1A', text: '#FFFFFF', emoji: '📞', desc: 'Courrier, réclamations, renseignements', sub: 'CONTACT GÉNÉRAL' },
  { id: 'rdv',           label: 'Rendez-vous Maire',             icon: Calendar,   bg: '#FFD700', text: '#1A1A1A', emoji: '📅', desc: 'Demander un rendez-vous', sub: 'PRISE DE RDV' },
  { id: 'chef-quartier', label: 'Chef de quartier',              icon: UserCheck,  bg: '#0EA5E9', text: '#FFFFFF', emoji: '👤', desc: 'Contacter votre chef de quartier', sub: 'REPRÉSENTANT LOCAL' },
]

// Configuration du badge de priorité des annonces municipales (réutilisé
// par l'onglet « Annonces municipales » de la MairieView). Miroir du
// priorityConfig local à AnnoncesView — gardé ici au niveau module pour
// éviter une duplication dans le rendu de l'onglet.
const MAIRIE_ANNONCE_PRIORITY: Record<
  Announcement['priority'],
  { label: string; bg: string; text: string }
> = {
  urgent: { label: 'URGENT', bg: '#E30613', text: '#FFFFFF' },
  info:   { label: 'INFO',    bg: '#0066CC', text: '#FFFFFF' },
  normal: { label: 'NORMAL',  bg: '#6B4C9A', text: '#FFFFFF' },
}

// ============================================================
// 5. MairieView (violet) — contenu dynamique selon l'heure
// ============================================================

function MairieView({
  currentHour,
  plate,
  qrConfig,
}: {
  currentHour: number
  plate: CityPlate
  qrConfig?: {
    qrTitle: string
    qrSubtitle: string
    mairieServices: Array<{ label: string; phone: string }>
    servicePhones?: ServicePhones
    mairieOpenDays?: string
    mairieOpenHour?: number
    mairieCloseHour?: number
  } | null
}) {
  const { toast } = useToast()
  // Jour de la semaine (0=dimanche…6=samedi) + horaires configurés
  const dayOfWeek = typeof window !== 'undefined' ? new Date().getDay() : 1
  const greeting = getMairieGreeting(
    currentHour,
    dayOfWeek,
    qrConfig?.mairieOpenDays,
    qrConfig?.mairieOpenHour,
    qrConfig?.mairieCloseHour,
  )

  // --- Formulaire de rendez-vous avec le Maire ---
  const [rdvName, setRdvName] = useState('')
  const [rdvPhone, setRdvPhone] = useState('')
  const [rdvMotif, setRdvMotif] = useState('')
  const [rdvPreferredDate, setRdvPreferredDate] = useState('')
  const [rdvSubmitting, setRdvSubmitting] = useState(false)
  // Référence renvoyée par l'API après création du RDV (ex: "RDV-1544DFF").
  const [rdvReference, setRdvReference] = useState<string | null>(null)

  // --- Navigation Mairie dynamique ---
  // null = liste des services (cartes style page d'accueil).
  // Non-null = page d'infos du service sélectionné (avec bouton retour).
  const [activeMairieTab, setActiveMairieTab] = useState<
    'projets' | 'etat-civil' | 'impots' | 'legalisation' | 'urbanisme' | 'secretariat' | 'rdv' | 'chef-quartier' | 'autorisations' | 'salle-fetes' | null
  >(null)

  // --- Onglet « Contacter le chef de quartier » : lecture depuis la plaque ---
  // Task 11B : on ne fait plus d'appel réseau. Les coordonnées du chef de
  // quartier (chefName / chefPhone / chefWhatsapp / chefAddress) sont désormais
  // stockées directement sur la plaque — elles ont été saisies côté mairie et
  // renvoyées par /api/city/plates. Si chefName est vide/null, on affiche le
  // message de fallback (contacter le secrétariat).

  // Résout un numéro de téléphone municipal à partir du libellé du service
  // (configuration mairie prioritaire, sinon valeur codée MAIRIE_SERVICES,
  // sinon standard principal). Utilisé pour les replis ponctuels (ex: carte
  // « chef de quartier » non configuré).
  const mairiePhone = (label: string): string =>
    qrConfig?.mairieServices?.find((s) => s.label.toLowerCase().includes(label))?.phone ??
    MAIRIE_SERVICES.find((s) => s.label.toLowerCase().includes(label))?.phone ??
    '+221338000000'

  // servicePhones résolus : pour chaque service on prend la valeur configurée
  // par la mairie (qrConfig.servicePhones) ou, à défaut / si vide, la valeur
  // codée dans DEFAULT_SERVICE_PHONES. Les cartes MairieServiceCard consomment
  // directement ces entrées (phone / hours / email / price) au lieu de valeurs
  // en dur — la mairie pilote désormais l'intégralité du contenu affiché.
  const sp = qrConfig?.servicePhones
  const svc = {
    etatCivil:    resolveServicePhone(sp?.etatCivil,    DEFAULT_SERVICE_PHONES.etatCivil!),
    impots:       resolveServicePhone(sp?.impots,       DEFAULT_SERVICE_PHONES.impots!),
    legalisation: resolveServicePhone(sp?.legalisation, DEFAULT_SERVICE_PHONES.legalisation!),
    urbanisme:    resolveServicePhone(sp?.urbanisme,    DEFAULT_SERVICE_PHONES.urbanisme!),
    secretariat:  resolveServicePhone(sp?.secretariat,  DEFAULT_SERVICE_PHONES.secretariat!),
    rdvMaire:     resolveServicePhone(sp?.rdvMaire,     DEFAULT_SERVICE_PHONES.rdvMaire!),
  }

  // Soumission du formulaire de RDV → POST /api/city/appointments
  // Référence renvoyée par l'API (ex: "RDV-1544DFF") affichée en confirmation.
  const handleRdvSubmit = async () => {
    if (rdvName.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez votre nom et prénom.' })
      return
    }
    if (rdvPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    if (rdvMotif.trim().length < 4) {
      toast({ title: 'Motif requis', description: 'Décrivez le motif de votre rendez-vous.' })
      return
    }
    // VOIX — Aminata confirme la demande DANS le geste utilisateur (clic sur
    // le bouton d'envoi). iOS Safari et Chrome mobile exigent que
    // speechSynthesis.speak() soit appelé synchronement dans un handler de
    // geste ; un appel différé (après await fetch) est ignoré silencieusement.
    try {
      parler('Votre demande de rendez-vous a été envoyée. Vous recevrez une confirmation par téléphone.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setRdvSubmitting(true)
    try {
      const res = await fetch('/api/city/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: rdvName.trim(),
          phone: rdvPhone.trim(),
          motif: rdvMotif.trim(),
          plateId: plate.id,
          qrToken: plate.qrToken,
          preferredDate: rdvPreferredDate.trim() || null,
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        data?: { appointment?: { reference?: string } }
        error?: string
      } | null
      if (json?.ok && json.data?.appointment?.reference) {
        setRdvReference(json.data.appointment.reference)
      } else {
        toast({
          title: 'Envoi impossible',
          description: json?.error || 'Réessayez dans quelques instants.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setRdvSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Message dynamique */}
      <section
        className="rounded-2xl p-5 text-white shadow-sm"
        style={{
          background: `linear-gradient(135deg, ${COLORS.purple} 0%, #5a3d82 100%)`,
        }}
      >
        <div className="mb-2 flex items-center gap-2">
          <Building2 className="size-5 text-white/80" />
          <span className="text-xs font-bold uppercase tracking-wide text-white/70">
            Mairie de Dakar
          </span>
        </div>
        <h2 className="text-xl font-bold text-white" style={TITLE_FONT}>
          {greeting.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-white/85">
          {greeting.detail}
        </p>
        <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
          <span
            className={cn(
              'size-2 rounded-full',
              greeting.isOpen ? 'bg-[#00A651]' : 'bg-[#E30613]',
            )}
          />
          {greeting.isOpen ? 'Mairie ouverte' : 'Mairie fermée'}
        </div>
      </section>

      {/* === Liste des services — cartes pleine largeur style page d'accueil === */}
      {/* Chaque service est une carte colorée (fond propre + tuile icône blanche
          + titre uppercase + sous-titre + flèche), identique au design des
          modules de la page d'accueil du QR code. Cliquer ouvre la page d'infos
          dédiée (avec bouton retour). */}
      {!activeMairieTab && (
        <div className="flex flex-col gap-3">
          {MAIRIE_TABS.map((tab) => {
            const isInverted = tab.text === '#FFFFFF'
            return (
              <button
                key={tab.id}
                onClick={() => setActiveMairieTab(tab.id)}
                className="group relative flex items-center gap-4 rounded-2xl p-4 shadow-lg transition-all hover:-translate-y-1 hover:shadow-2xl active:scale-[0.98]"
                style={{ background: tab.bg, borderRadius: '16px', color: tab.text }}
              >
                {/* Tuile photo réelle (gauche) — remplace l'émoji du service */}
                <div
                  className="h-14 w-14 shrink-0 overflow-hidden transition-transform group-hover:scale-110"
                  style={{ borderRadius: '12px' }}
                >
                  <SmartImg
                    sources={imageSourcesFor(CITY_MAIRIE_PHOTOS, tab.id)}
                    alt={tab.label}
                    className="h-14 w-14"
                  />
                </div>

                {/* Texte central */}
                <div className="min-w-0 flex-1 text-left">
                  <h2
                    className="text-base font-bold uppercase leading-tight tracking-wide"
                    style={{ color: tab.text, fontFamily: 'Arial, Helvetica, sans-serif' }}
                  >
                    {tab.label}
                  </h2>
                  <p
                    className="mt-0.5 text-xs leading-snug"
                    style={{ color: isInverted ? 'rgba(255,255,255,0.7)' : 'rgba(26,26,26,0.6)' }}
                  >
                    {tab.desc}
                  </p>
                  <p
                    className="mt-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: isInverted ? 'rgba(255,255,255,0.5)' : '#0026A3' }}
                  >
                    {tab.sub}
                  </p>
                </div>

                {/* Cercle flèche blanche (droite) */}
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-1"
                  style={{ background: '#FFFFFF' }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A1A1A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* === Page d'infos du service sélectionné === */}
      {activeMairieTab && (
        <div className="space-y-4">
          {/* Bouton retour vers la liste des services */}
          <button
            onClick={() => setActiveMairieTab(null)}
            className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold uppercase tracking-wide text-[#0026A3] shadow-sm transition hover:shadow-md"
          >
            <ArrowLeft className="size-4" />
            Retour aux services
          </button>

      {/* === Onglet : Projets en cours === */}
      {activeMairieTab === 'projets' && (
        <ProjetsView plate={plate} />
      )}

      {/* === Onglet 2 : État civil === */}
      {activeMairieTab === 'etat-civil' && (
        <MairieServiceCard
          icon={FileText}
          title="État Civil"
          description="Naissances, mariages, décès, extraits d'acte."
          procedures={[
            'Déclaration de naissance',
            'Extrait de naissance',
            'Certificat de mariage',
            'Acte de décès',
            'Livret de famille',
          ]}
          hours={svc.etatCivil.hours}
          contactPhone={svc.etatCivil.phone}
          contactLabel="Contacter le secrétariat"
          email={svc.etatCivil.email}
        />
      )}

      {/* === Onglet 3 : Impôts et taxes === */}
      {activeMairieTab === 'impots' && (
        <MairieServiceCard
          icon={Landmark}
          title="Impôts et Taxes"
          description="Taxe d'habitation, impôt foncier, patentes."
          procedures={[
            "Taxe d'habitation",
            'Impôt foncier',
            'Patente commerciale',
            'Déclaration de revenus',
            'Certificat de versement',
          ]}
          hours={svc.impots.hours}
          contactPhone={svc.impots.phone}
          contactLabel="Contacter le secrétariat"
        />
      )}

      {/* === Onglet 4 : Légalisation === */}
      {activeMairieTab === 'legalisation' && (
        <MairieServiceCard
          icon={Stamp}
          title="Légalisation de signature"
          description="Authentification de documents administratifs."
          requiredDocs={[
            'Pièce d\'identité (CNI ou passeport)',
            'Document à légaliser',
          ]}
          price={svc.legalisation.price}
          hours={svc.legalisation.hours}
          contactPhone={svc.legalisation.phone}
          contactLabel="Contacter le secrétariat"
        />
      )}

      {/* === Onglet 5 : Urbanisme === */}
      {activeMairieTab === 'urbanisme' && (
        <MairieServiceCard
          icon={Building2}
          title="Urbanisme & Permis de construire"
          description="Permis de construire, certificat d'urbanisme, plans."
          procedures={[
            'Permis de construire',
            'Certificat d\'urbanisme',
            'Déclaration préalable de travaux',
            "Plan d'aménagement",
            'Conformité de travaux',
          ]}
          hours={svc.urbanisme.hours}
          contactPhone={svc.urbanisme.phone}
          contactLabel="Contacter le secrétariat"
        />
      )}

      {/* === Onglet 6 : Secrétariat de la mairie === */}
      {activeMairieTab === 'secretariat' && (
        <MairieServiceCard
          icon={Phone}
          title="Secrétariat"
          description="Courrier, réclamations, renseignements généraux."
          hours={svc.secretariat.hours}
          contactPhone={svc.secretariat.phone}
          contactLabel="Appeler le secrétariat"
          email={svc.secretariat.email}
        />
      )}

      {/* === Onglet 7 : Rendez-vous avec le Maire === */}
      {activeMairieTab === 'rdv' && (
      <section className="rounded-2xl bg-gradient-to-br from-[#6B4C9A] to-[#5a3d82] p-4 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Calendar className="size-6 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-white" style={TITLE_FONT}>
              Rendez-vous avec le Maire
            </h2>
            <p className="mt-0.5 text-xs text-white/75">
              Demandez un créneau auprès du secrétariat du Maire.
            </p>
          </div>
        </div>

        {/* --- Confirmation (référence affichée après envoi) --- */}
        {rdvReference ? (
          <div className="mt-4 rounded-xl bg-white p-4 text-[#1A1A1A] shadow-inner">
            <div className="flex items-center gap-2">
              <Check className="size-5 text-[#00A651]" />
              <p className="text-sm font-bold text-[#00A651]" style={TITLE_FONT}>
                Demande envoyée
              </p>
            </div>
            <div className="mt-3 rounded-lg bg-[#6B4C9A]/10 p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B4C9A]">
                Votre référence
              </p>
              <p
                className="mt-1 text-2xl font-bold tracking-wider text-[#1A1A1A]"
                style={TITLE_FONT}
              >
                {rdvReference}
              </p>
            </div>
            <p className="mt-3 text-center text-sm text-[#1A1A1A]/70">
              Vous recevrez une confirmation par téléphone.
            </p>
            <button
              type="button"
              onClick={() => {
                setRdvReference(null)
                setRdvName('')
                setRdvPhone('')
                setRdvMotif('')
                setRdvPreferredDate('')
              }}
              className="mt-3 w-full rounded-xl border border-[#6B4C9A]/30 py-2.5 text-xs font-bold uppercase tracking-wide text-[#6B4C9A] transition hover:bg-[#6B4C9A]/5"
            >
              Faire une autre demande
            </button>
          </div>
        ) : (
          /* --- Formulaire de demande de RDV --- */
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleRdvSubmit()
            }}
            className="mt-4 space-y-3"
          >
            {/* Nom et prénom */}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-white/80">
                Nom et prénom <span className="text-[#FFD700]">*</span>
              </label>
              <input
                type="text"
                value={rdvName}
                onChange={(e) => setRdvName(e.target.value)}
                placeholder="Ex : Aminata Diop"
                maxLength={80}
                required
                className="w-full rounded-xl border-0 bg-white px-3 py-2.5 text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
              />
            </div>

            {/* Téléphone */}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-white/80">
                Téléphone <span className="text-[#FFD700]">*</span>
              </label>
              <input
                type="tel"
                value={rdvPhone}
                onChange={(e) => setRdvPhone(e.target.value)}
                placeholder="Ex : 77 123 45 67"
                maxLength={20}
                required
                className="w-full rounded-xl border-0 bg-white px-3 py-2.5 text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
              />
            </div>

            {/* Motif du RDV */}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-white/80">
                Motif du RDV <span className="text-[#FFD700]">*</span>
              </label>
              <textarea
                value={rdvMotif}
                onChange={(e) => setRdvMotif(e.target.value)}
                placeholder="Ex : Demande d'attestation de résidence, rencontre concernant mon quartier…"
                maxLength={500}
                rows={3}
                required
                className="w-full rounded-xl border-0 bg-white px-3 py-2.5 text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
              />
              <p className="mt-0.5 text-right text-[10px] text-white/50">
                {rdvMotif.length}/500
              </p>
            </div>

            {/* Date souhaitée (optionnel) */}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-white/80">
                Date souhaitée <span className="text-white/40">(optionnel)</span>
              </label>
              <input
                type="text"
                value={rdvPreferredDate}
                onChange={(e) => setRdvPreferredDate(e.target.value)}
                placeholder="Ex : Mardi prochain matin"
                maxLength={100}
                className="w-full rounded-xl border-0 bg-white px-3 py-2.5 text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
              />
            </div>

            {/* Bouton soumettre */}
            <button
              type="submit"
              disabled={rdvSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#6B4C9A] transition hover:bg-white/90 disabled:opacity-60"
            >
              {rdvSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              {rdvSubmitting ? 'Envoi en cours…' : 'Demander le rendez-vous'}
            </button>
          </form>
        )}

        {/* --- Contact direct du secrétariat du Maire --- */}
        {/* Numéro / email configurés par la mairie (servicePhones.rdvMaire).
            Affichés sous le formulaire pour permettre un contact direct en
            dehors d'une demande formelle de RDV. */}
        <div className="mt-4 flex flex-wrap gap-2">
          {svc.rdvMaire.phone && (
            <a
              href={`tel:${svc.rdvMaire.phone}`}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2.5 text-sm font-bold text-white transition hover:bg-white/25"
            >
              <Phone className="size-4" />
              Appeler le secrétariat
            </a>
          )}
          {svc.rdvMaire.email && (
            <a
              href={`mailto:${svc.rdvMaire.email}`}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/30 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
            >
              <Mail className="size-4" />
              Email
            </a>
          )}
        </div>
      </section>
      )}

      {/* === Onglet 8 : Contacter le chef de quartier === */}
      {activeMairieTab === 'chef-quartier' && (
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <UserCheck className="size-4 text-[#0026A3]" />
            <h2 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Contacter le Chef de Quartier
            </h2>
          </div>

          {plate.chefName && plate.chefName.trim().length > 0 ? (
            <div className="space-y-3">
              <div className="rounded-xl border-2 border-[#0026A3]/15 bg-[#0026A3]/5 p-3">
                <p className="text-sm font-bold text-[#1A1A1A]">{plate.chefName}</p>
                <p className="text-xs text-[#0026A3]">Chef de Quartier</p>
                {plate.district && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#1A1A1A]/50">
                    <MapPin className="size-3" />
                    Zone : {plate.district}
                  </p>
                )}
                {plate.chefAddress && plate.chefAddress.trim().length > 0 && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#1A1A1A]/50">
                    <MapPin className="size-3" />
                    {plate.chefAddress}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {plate.chefPhone && plate.chefPhone.trim().length > 0 && (
                  <a
                    href={`tel:${plate.chefPhone}`}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0026A3] py-2.5 text-sm font-bold text-white transition hover:bg-[#001d7a]"
                  >
                    <Phone className="size-4" />
                    Appeler
                  </a>
                )}
                {plate.chefWhatsapp && plate.chefWhatsapp.trim().length > 0 && (
                  <a
                    href={`https://wa.me/${plate.chefWhatsapp.replace(/[^\d]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white transition hover:bg-[#1da851]"
                  >
                    <MessageCircle className="size-4" />
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#FF6B00]/5 p-4 text-center">
              <UserCheck className="mx-auto size-8 text-[#FF6B00]/50" />
              <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
                Aucun chef de quartier configuré pour ce quartier.
              </p>
              <p className="mt-1 text-xs text-[#1A1A1A]/60">
                Contactez le secrétariat de la mairie.
              </p>
              <a
                href={`tel:${svc.secretariat.phone}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0026A3] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#001d7a]"
              >
                <Phone className="size-4" />
                Appeler le secrétariat
              </a>
            </div>
          )}
        </section>
      )}

      {/* === Onglet : Autorisations & Événements === */}
      {activeMairieTab === 'autorisations' && (
        <AutorisationsView plate={plate} />
      )}
      {activeMairieTab === 'salle-fetes' && (
        <SalleFetesView plate={plate} />
      )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// AutorisationsView — Demande + suivi des permis municipaux
// ------------------------------------------------------------
// Onglet intégré à la MairieView. Permet au citoyen de :
//   1. Demander une autorisation (cérémonie / sportif / voie publique /
//      marché temporaire) → POST /api/city/authorizations.
//      Le montant est calculé côté UI selon le type (miroir des tarifs
//      côté serveur) et affiché avant l'envoi. Paiement à la mairie,
//      réponse sous 24h.
//   2. Suivre une demande existante par numéro de téléphone →
//      GET /api/city/authorizations?phone=… → liste les demandes avec
//      statut (pending/approved/rejected), n° de permis et montant.
//      Si approuvé + payé → lien de téléchargement du permis.
// ============================================================

type CityAuthorization = {
  id: string
  permitNumber: string
  type: string // ceremony | sportif | voie_publique | marche_temporaire
  title: string
  description: string | null
  eventDate: string
  location: string | null
  district: string | null
  applicantName: string
  applicantPhone: string
  applicantEmail: string | null
  status: string // pending | approved | rejected
  amount: number
  paidAt: string | null
  permitUrl: string | null
  reviewedAt: string | null
  createdAt: string
}

const AUTHORIZATION_TYPES: ReadonlyArray<{
  id: string
  label: string
  emoji: string
  amount: number
  desc: string
}> = [
  { id: 'ceremony',          label: 'Cérémonie familiale',     emoji: '🎊', amount: 5000,  desc: 'Mariage, baptême, anniversaire…' },
  { id: 'sportif',           label: 'Événement sportif',       emoji: '⚽', amount: 10000, desc: 'Tournoi, course, match…' },
  { id: 'voie_publique',     label: 'Occupation voie publique', emoji: '🚧', amount: 15000, desc: 'Trottoir, place, rue…' },
  { id: 'marche_temporaire', label: 'Marché temporaire',       emoji: '🏪', amount: 20000, desc: 'Stand, foraine, exposition…' },
]

function authorizationTypeLabel(type: string): string {
  return AUTHORIZATION_TYPES.find((t) => t.id === type)?.label ?? type
}

function authorizationTypeAmount(type: string): number {
  return AUTHORIZATION_TYPES.find((t) => t.id === type)?.amount ?? 0
}

/** Badge coloré selon le statut de l&apos;autorisation. */
function authorizationStatusBadge(status: string): { label: string; bg: string; text: string } {
  if (status === 'approved') return { label: 'APPROUVÉ', bg: '#059669', text: '#FFFFFF' }
  if (status === 'rejected') return { label: 'REFUSÉ',   bg: '#E30613', text: '#FFFFFF' }
  return { label: 'EN ATTENTE', bg: '#FF6B00', text: '#FFFFFF' }
}

function AutorisationsView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  // --- Formulaire de demande ---
  const [type, setType] = useState<string>('ceremony')
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [applicantName, setApplicantName] = useState('')
  const [applicantPhone, setApplicantPhone] = useState('')
  const [applicantEmail, setApplicantEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [permitReference, setPermitReference] = useState<string | null>(null)
  // --- Suivi de demande ---
  const [trackPhone, setTrackPhone] = useState('')
  const [tracking, setTracking] = useState(false)
  const [trackedAuths, setTrackedAuths] = useState<CityAuthorization[]>([])
  const [trackLoaded, setTrackLoaded] = useState(false)

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      toast({ title: 'Titre requis', description: 'Indiquez un titre d&apos;au moins 3 caractères.' })
      return
    }
    if (!eventDate) {
      toast({ title: 'Date requise', description: 'Sélectionnez la date de l&apos;événement.' })
      return
    }
    if (applicantName.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez votre nom et prénom.' })
      return
    }
    if (applicantPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    // VOIX — Aminata confirme la demande DANS le geste utilisateur.
    try {
      parler('Votre demande d&apos;autorisation a été envoyée. Réponse sous 24 heures.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/authorizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          title: title.trim(),
          description: description.trim() || null,
          eventDate,
          location: location.trim() || null,
          district: plate.district ?? null,
          applicantName: applicantName.trim(),
          applicantPhone: applicantPhone.trim(),
          applicantEmail: applicantEmail.trim() || null,
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        data?: { authorization?: { permitNumber?: string } }
        error?: string
      } | null
      if (json?.ok && json.data?.authorization?.permitNumber) {
        setPermitReference(json.data.authorization.permitNumber)
      } else {
        toast({
          title: 'Envoi impossible',
          description: json?.error || 'Réessayez dans quelques instants.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleTrack = async () => {
    if (trackPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez le numéro utilisé pour la demande.' })
      return
    }
    setTracking(true)
    setTrackLoaded(false)
    try {
      const res = await fetch(
        `/api/city/authorizations?phone=${encodeURIComponent(trackPhone.trim())}`,
        { cache: 'no-store' },
      )
      const json = (await res.json().catch(() => null)) as
        | { ok: true; data: { authorizations?: CityAuthorization[] } }
        | { ok: false; error?: string }
        | null
      if (json?.ok && Array.isArray(json.data?.authorizations)) {
        setTrackedAuths(json.data.authorizations)
      } else {
        setTrackedAuths([])
        if (json && !json.ok) {
          toast({ title: 'Suivi impossible', description: json.error ?? 'Réessayez plus tard.' })
        }
      }
    } catch {
      setTrackedAuths([])
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setTracking(false)
      setTrackLoaded(true)
    }
  }

  const currentAmount = authorizationTypeAmount(type)

  return (
    <div className="space-y-4">
      {/* Bandeau d&apos;introduction */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{
          background: `linear-gradient(135deg, #059669 0%, #047857 100%)`,
        }}
      >
        <div className="mb-2 flex items-center gap-2">
          <FileCheck className="size-5 text-white/80" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/90">
            Permis en ligne
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-white/85">
          Organisez une cérémonie, un événement sportif, une occupation de voie
          publique ou un marché temporaire. Déposez votre demande en ligne,
          payez à la mairie et recevez votre permis sous 24h.
        </p>
      </section>

      {/* === Confirmation (permis envoyé) === */}
      {permitReference ? (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Check className="size-5 text-[#059669]" />
            <p className="text-sm font-bold text-[#059669]" style={TITLE_FONT}>
              Demande envoyée
            </p>
          </div>
          <div className="mt-3 rounded-xl bg-[#059669]/10 p-3 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#059669]">
              N° de suivi
            </p>
            <p
              className="mt-1 text-2xl font-bold tracking-wider text-[#1A1A1A]"
              style={TITLE_FONT}
            >
              {permitReference}
            </p>
          </div>
          <p className="mt-3 text-center text-sm text-[#1A1A1A]/70">
            Paiement de <span className="font-bold">{currentAmount.toLocaleString('fr-FR')} FCFA</span> à la mairie.
            Réponse sous 24h.
          </p>
          <button
            type="button"
            onClick={() => {
              setPermitReference(null)
              setTitle('')
              setEventDate('')
              setLocation('')
              setDescription('')
              setApplicantName('')
              setApplicantPhone('')
              setApplicantEmail('')
            }}
            className="mt-3 w-full rounded-xl border border-[#059669]/30 py-2.5 text-xs font-bold uppercase tracking-wide text-[#059669] transition hover:bg-[#059669]/5"
          >
            Faire une autre demande
          </button>
        </section>
      ) : (
        /* === Formulaire de demande === */
        <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardList className="size-4 text-[#059669]" />
            <h3 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Demander une autorisation
            </h3>
          </div>

          {/* Type select */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Type d&apos;autorisation <span className="text-[#E30613]">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {AUTHORIZATION_TYPES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setType(opt.id)}
                  className={cn(
                    'flex flex-col items-start gap-0.5 rounded-xl border-2 px-3 py-2.5 text-left transition-all',
                    type === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
                  )}
                  style={
                    type === opt.id
                      ? { backgroundColor: '#059669', borderColor: '#059669' }
                      : { borderColor: '#d5d3d4' }
                  }
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
                    <SmartImg
                      sources={imageSourcesFor(CITY_AUTORIZATION_PHOTOS, opt.id)}
                      alt={opt.label}
                      className="size-6 rounded-full"
                      imgClassName="rounded-full"
                    />
                    {opt.label}
                  </span>
                  <span
                    className="text-[10px] opacity-80"
                    style={{ color: type === opt.id ? '#FFFFFF' : '#1A1A1A' }}
                  >
                    {opt.desc}
                  </span>
                  <span className="mt-0.5 text-[11px] font-extrabold">
                    {opt.amount.toLocaleString('fr-FR')} FCFA
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Montant mis en avant + note */}
          <div className="rounded-xl bg-[#059669]/10 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[#059669]">
                Montant à payer
              </span>
              <span className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                {currentAmount.toLocaleString('fr-FR')} FCFA
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#1A1A1A]/60">
              Paiement à la mairie. Réponse sous 24h.
            </p>
          </div>

          {/* Titre */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Titre <span className="text-[#E30613]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Mariage de Aminata Diop, Tournoi de foot…"
              maxLength={120}
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Date */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Date et heure <span className="text-[#E30613]">*</span>
            </label>
            <input
              type="datetime-local"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Lieu */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Lieu
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex : Place de l&apos;Indépendance, terrain de foot…"
              maxLength={120}
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Détails de l&apos;événement, nombre de participants, équipements…"
              rows={3}
              maxLength={800}
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Demandeur — nom */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Nom et prénom <span className="text-[#E30613]">*</span>
            </label>
            <input
              type="text"
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
              placeholder="Ex : Aminata Diop"
              maxLength={80}
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Demandeur — téléphone */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Téléphone <span className="text-[#E30613]">*</span>
            </label>
            <input
              type="tel"
              value={applicantPhone}
              onChange={(e) => setApplicantPhone(e.target.value)}
              placeholder="Ex : 77 123 45 67"
              maxLength={20}
              autoComplete="tel"
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Demandeur — email (optionnel) */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/70">
              Email <span className="text-[#1A1A1A]/40">(optionnel)</span>
            </label>
            <input
              type="email"
              value={applicantEmail}
              onChange={(e) => setApplicantEmail(e.target.value)}
              placeholder="Ex : aminata.diop@email.com"
              maxLength={100}
              autoComplete="email"
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Submit */}
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-xl bg-[#059669] py-4 text-sm font-bold uppercase tracking-wide text-white transition hover:bg-[#047857]"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Envoi en cours…
              </>
            ) : (
              <>
                <Send className="size-4" />
                Envoyer la demande
              </>
            )}
          </Button>
        </section>
      )}

      {/* === Suivre ma demande === */}
      <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Search className="size-4 text-[#059669]" />
          <h3 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Suivre ma demande
          </h3>
        </div>
        <p className="text-xs text-[#1A1A1A]/60">
          Entrez le numéro de téléphone utilisé lors de la demande pour consulter
          le statut de vos autorisations.
        </p>
        <div className="flex gap-2">
          <input
            type="tel"
            value={trackPhone}
            onChange={(e) => setTrackPhone(e.target.value)}
            placeholder="Ex : 77 123 45 67"
            maxLength={20}
            autoComplete="tel"
            className="flex-1 rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
          />
          <button
            type="button"
            onClick={handleTrack}
            disabled={tracking}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#047857] disabled:opacity-60"
          >
            {tracking ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            Suivre
          </button>
        </div>

        {/* Résultats du suivi */}
        {trackLoaded && (
          <div className="mt-2 space-y-2">
            {trackedAuths.length === 0 ? (
              <div className="rounded-xl bg-[#FF6B00]/5 p-4 text-center">
                <FileCheck className="mx-auto size-7 text-[#FF6B00]/50" />
                <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
                  Aucune demande trouvée pour ce numéro.
                </p>
                <p className="mt-1 text-xs text-[#1A1A1A]/60">
                  Vérifiez le numéro saisi ou déposez une nouvelle demande ci-dessus.
                </p>
              </div>
            ) : (
              trackedAuths.map((auth) => {
                const badge = authorizationStatusBadge(auth.status)
                const isApproved = auth.status === 'approved'
                return (
                  <article
                    key={auth.id}
                    className="relative overflow-hidden rounded-xl bg-[#FAFAF7] p-3"
                    style={{ borderLeft: `4px solid ${badge.bg}` }}
                  >
                    {/* En-tête : n° permis + badge statut */}
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#1A1A1A]/45">
                          N° de permis
                        </p>
                        <p className="truncate font-mono text-xs font-bold text-[#1A1A1A]">
                          {auth.permitNumber}
                        </p>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{ backgroundColor: badge.bg, color: badge.text }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Titre + type */}
                    <p className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                      {auth.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#1A1A1A]/60">
                      <SmartImg
                        sources={imageSourcesFor(CITY_AUTORIZATION_PHOTOS, auth.type)}
                        alt={authorizationTypeLabel(auth.type)}
                        className="size-5 rounded-full"
                        imgClassName="rounded-full"
                      />
                      {authorizationTypeLabel(auth.type)}
                    </p>

                    {/* Montant */}
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs text-[#1A1A1A]/55">Montant</span>
                      <span className="text-sm font-bold text-[#1A1A1A]">
                        {auth.amount.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>

                    {/* Si approuvé : lien permis + paiement */}
                    {isApproved && (
                      <div className="mt-3 rounded-lg bg-[#059669]/10 p-2.5">
                        <p className="text-xs font-semibold text-[#059669]">
                          ✓ Permis approuvé
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#1A1A1A]/70">
                          {auth.paidAt
                            ? 'Payé — permis disponible :'
                            : `Réglez ${auth.amount.toLocaleString('fr-FR')} FCFA à la mairie pour récupérer votre permis.`}
                        </p>
                        {auth.permitUrl && auth.paidAt && (
                          <a
                            href={auth.permitUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#047857]"
                          >
                            <FileText className="size-3.5" />
                            Télécharger le permis
                          </a>
                        )}
                      </div>
                    )}

                    {/* Si refusé : note */}
                    {auth.status === 'rejected' && (
                      <p className="mt-2 text-[11px] text-[#E30613]">
                        Pour plus d&apos;informations, contactez le secrétariat de la mairie.
                      </p>
                    )}
                  </article>
                )
              })
            )}
          </div>
        )}
      </section>
    </div>
  )
}

// ============================================================
// ConfirmationView (shared) — après toute action
// ============================================================

// Construit la phrase vocale qu'Aminata prononce pour confirmer
// l'envoi d'une demande. Le message s'adapte au module (urgence,
// signalement, radar taxes) et au service notifié (Police, Senelec,
// ONAS, Mairie…), ainsi qu'à la transmission GPS.
function buildAminataConfirmation(c: Confirmation): string {
  // Cas Radar Taxes — récompense citoyenne
  if (c.service && c.service.toLowerCase().includes('récompense')) {
    return `Signalement envoyé avec succès. ${c.service}. Merci pour votre contribution citoyenne.`
  }
  // Cas standard — on annonce le titre + le service notifié
  const base = c.title || 'Votre demande a bien été envoyée.'
  if (c.service) {
    // Le champ service contient parfois un séparateur "·" (ex: "Police alerté · GPS transmis")
    // — on le remplace par une virgule pour une lecture plus naturelle.
    const servicePhrase = c.service.replace(/\s*·\s*/g, ', ')
    return `${base}. ${servicePhrase}.`
  }
  return `${base}.`
}

/**
 * Sources d'image pour l'écran de confirmation — remplace l'émoji géant
 * par une VRAIE PHOTO selon le type de confirmation (émoji → photo).
 */
function confirmationImageSources(c: Confirmation): string[] {
  switch (c.emoji) {
    case '🆘':
    case '🚨':
      return imageSourcesFor(CITY_SOS_IMAGES, 'sos')
    case '🟠':
      return imageSourcesFor(CITY_INCIDENT_IMAGES, 'voirie')
    case '🔵':
      return imageSourcesFor(CITY_MODULE_IMAGES, 'orientation')
    default:
      return imageSourcesFor(CITY_DEMARCHE_IMAGES, 'document')
  }
}

function ConfirmationView({
  confirmation,
  plateNumber,
  onBack,
}: {
  confirmation: Confirmation
  plateNumber: string
  onBack: () => void
}) {
  // NOTE — La voix de confirmation est désormais déclenchée DANS le
  // geste utilisateur (clic sur le bouton d'envoi), voir
  // handleSubmitIncident et TaxFraudView.handleSubmit. On ne parle
  // PAS ici car cet effet s'exécute après un await fetch() — hors
  // geste utilisateur — ce que iOS Safari et Chrome mobile ignorent
  // silencieusement. Le message détaillé (avec GPS éventuel) reste
  // affiché à l'écran.
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      {/* Photo réelle — remplace l'émoji géant */}
      <div
        className="size-28 overflow-hidden rounded-full bg-white shadow-lg"
        aria-hidden
      >
        <SmartImg
          sources={confirmationImageSources(confirmation)}
          alt={confirmation.title}
          className="size-28 rounded-full"
        />
      </div>

      {/* Titre */}
      <h1
        className="mt-6 text-2xl font-bold text-[#1A1A1A]"
        style={TITLE_FONT}
      >
        {confirmation.title}
      </h1>

      {/* Service notifié */}
      <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-sm">
        <Check className="size-4 text-[#00A651]" />
        <span className="text-sm font-semibold text-[#1A1A1A]">
          {confirmation.service}
        </span>
      </div>

      {confirmation.gpsSent && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC]">
          <MapPin className="size-3.5" />
          Position GPS transmise aux secours
        </p>
      )}

      {/* Métadonnées */}
      <div className="mt-6 w-full rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#1A1A1A]/50">Plaque</span>
          <span className="font-mono font-bold text-[#1A1A1A]">{plateNumber}</span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-[#1A1A1A]/50">Heure</span>
          <span className="font-mono font-bold text-[#1A1A1A]">
            {formatHeure(confirmation.timestamp)} ·{' '}
            {relTime(confirmation.timestamp)}
          </span>
        </div>
      </div>

      {/* Bouton retour */}
      <Button
        onClick={onBack}
        className="mt-8 w-full rounded-xl bg-[#1A1A1A] py-5 text-base text-white hover:bg-[#333]"
      >
        <ArrowLeft className="size-4" />
        Faire une autre demande
      </Button>
    </div>
  )
}

// ============================================================
// TaxFraudView — Module 🚨 Radar Taxes & Dépôts
// ============================================================

// Sous-onglets du module « Protégez mon quartier » — liste verticale
// (patron SubTabList). Chaque type de signalement pré-remplit le champ
// `category` envoyé au POST /api/city/tax-reports (dechet / voirie / eau /
// urbanisme / proprete) et affiche un hint + placeholder différent. Le
// formulaire (photo, GPS, description, plaque, téléphone) reste identique
// quel que soit l'onglet — seul le contexte pré-rempli change.
type TaxFraudTabId =
  | 'dechargement'
  | 'rue-barree'
  | 'canalisation'
  | 'chantier'
  | 'depot-sauvage'

const TAX_FRAUD_TABS: ReadonlyArray<{
  id: TaxFraudTabId
  label: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
  category: string
  hint: string
  placeholder: string
}> = [
  {
    id: 'dechargement',
    label: 'Déchargement de conteneur',
    icon: Truck,
    bg: '#8B0000',
    text: '#FFFFFF',
    emoji: '🚛',
    desc: 'Camion, conteneur, dépôt',
    sub: 'DÉCHARGEMENT ILLÉGAL',
    category: 'dechet',
    hint: 'Photographiez le camion, conteneur ou gravats non déclaré. Avec la plaque d\'immatriculation visible si possible.',
    placeholder: 'ex: Camion de gravats déchargé sur le trottoir depuis 2h…',
  },
  {
    id: 'rue-barree',
    label: 'Rue barrée',
    icon: Ban,
    bg: '#FF6B00',
    text: '#FFFFFF',
    emoji: '🚧',
    desc: 'Rue bloquée, barricade',
    sub: 'VOIRIE',
    category: 'voirie',
    hint: 'Photographiez la rue barrée, l\'obstacle ou le blocage illégal de la circulation.',
    placeholder: 'ex: Rue barrée par des plots et un panneau non officiel depuis hier…',
  },
  {
    id: 'canalisation',
    label: 'Canalisation qui déborde',
    icon: Droplet,
    bg: '#0066CC',
    text: '#FFFFFF',
    emoji: '💧',
    desc: 'Égout, drainage, inondation',
    sub: 'EAU & ONAS',
    category: 'eau',
    hint: 'Photographiez la canalisation qui déborde, l\'égout bouché ou l\'inondation d\'eaux usées.',
    placeholder: 'ex: Égout qui déborde devant le numéro 12 depuis ce matin…',
  },
  {
    id: 'chantier',
    label: 'Chantier illégal',
    icon: HardHat,
    bg: '#DC2626',
    text: '#FFFFFF',
    emoji: '🏗️',
    desc: 'Construction sans permis',
    sub: 'URBANISME',
    category: 'urbanisme',
    hint: 'Photographiez le chantier sans autorisation, les travaux non déclarés ou la construction illégale.',
    placeholder: 'ex: Chantier sans autorisation, coulage de dalle sans permis…',
  },
  {
    id: 'depot-sauvage',
    label: 'Dépôt sauvage',
    icon: Trash2,
    bg: '#059669',
    text: '#FFFFFF',
    emoji: '🗑️',
    desc: 'Déchets sauvages, dépôt',
    sub: 'PROPRETÉ',
    category: 'proprete',
    hint: 'Photographiez le dépôt sauvage d\'ordures ou d\'encombrants sur la voie publique.',
    placeholder: 'ex: Tas d\'ordures déposé au coin de la rue depuis plusieurs jours…',
  },
]

function TaxFraudView({
  plate,
  gpsConsent,
  setGpsConsent,
  gpsLoading,
  setGpsLoading,
  submitting,
  setSubmitting,
  registeredPhone,
  onSubmitSuccess,
}: {
  plate: CityPlate
  gpsConsent: boolean
  setGpsConsent: (v: boolean) => void
  gpsLoading: boolean
  setGpsLoading: (v: boolean) => void
  submitting: boolean
  setSubmitting: (v: boolean) => void
  /** Téléphone du citoyen si inscrit (pré-remplit le champ récompense). */
  registeredPhone?: string | null
  onSubmitSuccess: (data: { gpsLat?: number; gpsLng?: number; reward?: { amount: number } }) => void
}) {
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [description, setDescription] = useState('')
  // Pré-rempli avec le téléphone inscrit (registration state) — le citoyen
  // peut le modifier si nécessaire.
  const [citizenPhone, setCitizenPhone] = useState(registeredPhone ?? '')
  const [gpsLat, setGpsLat] = useState<number | null>(null)
  const [gpsLng, setGpsLng] = useState<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // --- Sous-onglets « Protégez mon quartier » ---
  // Pattern « page d'accueil → page d'infos » : null = liste des cartes
  // catégories (style page d'accueil) ; non-null = page d'infos du type de
  // signalement sélectionné avec bouton retour. L'onglet actif détermine la
  // `category` envoyée au POST /api/city/tax-reports ainsi que le hint et le
  // placeholder affichés. Le formulaire reste identique quel que soit l'onglet
  // — seul le contexte pré-rempli change. Onglet par défaut : null (liste).
  const [activeTab, setActiveTab] = useState<TaxFraudTabId | null>(null)
  // Sélection courante : quand activeTab est null (liste des cartes), on
  // retombe sur le premier onglet pour qu'activeTabConfig reste défini et que
  // les références (category, hint, placeholder) ci-dessous ne plantent pas
  // en TypeScript. Ces valeurs ne sont utilisées que dans le rendu du
  // formulaire, lui-même conditionné par `activeTab !== null`.
  const activeTabConfig =
    TAX_FRAUD_TABS.find((t) => t.id === activeTab) ?? TAX_FRAUD_TABS[0]

  // --- Anti-fraude IA (VLM) — Task 3 ---
  // L'analyse IA est OPTIONNELLE : le citoyen peut la déclencher manuellement
  // après avoir pris la photo, ou ignorer et soumettre le signalement tel quel.
  const [aiLoading, setAiLoading] = useState(false)
  const [aiBanner, setAiBanner] = useState<
    | { kind: 'success'; depositType: string; vehiclePlate: string | null; confidence: number | null }
    | { kind: 'warning'; message: string }
    | null
  >(null)

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    // On remet à zéro le banner IA quand la photo change : l'analyse
    // précédente ne correspond plus à la nouvelle photo capturée.
    setAiBanner(null)
    const reader = new FileReader()
    reader.onload = () => {
      // Resize image to max 800px to keep dataURL manageable
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 800
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.7))
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  }

  // --- Analyse IA anti-fraude (VLM) — Task 3 ---
  // Le citoyen déclenche manuellement l'analyse après avoir pris la photo.
  // On POST { photoDataUrl } à /api/city/tax-reports/analyze (VLM z-ai-web-dev-sdk).
  // En succès : on pré-remplit vehiclePlate + description et on affiche un
  //   banner vert « ✓ IA: {depositType} détecté… ».
  // En échec (réseau, VLM indisponible, payload invalide) : banner orange non
  //   bloquant — le citoyen peut continuer et soumettre manuellement.
  const handleAnalyzePhoto = async () => {
    if (!photoDataUrl || aiLoading) return
    setAiLoading(true)
    setAiBanner(null)
    try {
      const res = await fetch('/api/city/tax-reports/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoDataUrl }),
      })
      const json = await res.json()
      if (!json?.ok) {
        setAiBanner({
          kind: 'warning',
          message: 'Analyse IA indisponible — vous pouvez continuer manuellement',
        })
        return
      }
      // L'API renvoie { data: { analysis: { depositType, hasVehicle,
      // vehiclePlate, description, confidence? } } }. Le champ confidence
      // est optionnel selon l'implémentation du VLM — on reste défensif.
      const analysis = (json.data?.analysis ?? {}) as {
        depositType?: string
        hasVehicle?: boolean
        vehiclePlate?: string | null
        description?: string
        confidence?: number | null
      }

      // Pré-remplissage des champs du formulaire (uniquement si le VLM
      // a détecté un véhicule avec plaque, et si la description n'est
      // pas vide — on n'écrase pas une saisie citoyenne existante).
      if (analysis.hasVehicle && typeof analysis.vehiclePlate === 'string') {
        const plate = analysis.vehiclePlate.trim()
        if (plate.length > 0 && vehiclePlate.trim().length === 0) {
          setVehiclePlate(plate.toUpperCase())
        }
      }
      if (typeof analysis.description === 'string') {
        const desc = analysis.description.trim()
        if (desc.length > 0 && description.trim().length === 0) {
          setDescription(desc)
        }
      }

      const depositType =
        typeof analysis.depositType === 'string' && analysis.depositType.trim().length > 0
          ? analysis.depositType.trim()
          : 'dépôt'
      const plate =
        analysis.hasVehicle && typeof analysis.vehiclePlate === 'string'
          ? analysis.vehiclePlate.trim() || null
          : null
      const confidence =
        typeof analysis.confidence === 'number' && !Number.isNaN(analysis.confidence)
          ? Math.round(analysis.confidence)
          : null

      setAiBanner({
        kind: 'success',
        depositType,
        vehiclePlate: plate,
        confidence,
      })
    } catch {
      // Réseau coupé ou fetch rejeté — non bloquant.
      setAiBanner({
        kind: 'warning',
        message: 'Analyse IA indisponible — vous pouvez continuer manuellement',
      })
    } finally {
      setAiLoading(false)
    }
  }

  const handleCaptureGps = () => {
    setGpsLoading(true)
    if (!navigator.geolocation) {
      setGpsLoading(false)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(pos.coords.latitude)
        setGpsLng(pos.coords.longitude)
        setGpsConsent(true)
        setGpsLoading(false)
      },
      () => setGpsLoading(false),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const handleSubmit = async () => {
    if (!photoDataUrl) return
    // VOIX — Aminata confirme DANS le geste utilisateur (avant await).
    // Voir handleSubmitIncident pour le rationale mobile (iOS/Chrome).
    try {
      parler('Signalement envoyé. Agent de recouvrement notifié.')
    } catch {
      /* ignore */
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/tax-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken: plate.qrToken,
          photoUrl: photoDataUrl,
          vehiclePlate: vehiclePlate.trim() || null,
          description: description.trim() || null,
          // `category` est pré-rempli par le sous-onglet actif (dechet /
          // voirie / eau / urbanisme / proprete). L'API l'utilise pour
          // router le signalement vers le service municipal compétent.
          category: activeTabConfig.category,
          gpsLat: gpsConsent ? gpsLat : null,
          gpsLng: gpsConsent ? gpsLng : null,
          citizenPhone: citizenPhone.trim() || null,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        onSubmitSuccess({
          gpsLat: gpsConsent ? gpsLat ?? undefined : undefined,
          gpsLng: gpsConsent ? gpsLng ?? undefined : undefined,
        })
      }
    } catch {
      // ignore
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* === Cartes catégories (style page d'accueil) ===
          null = liste des cartes catégories. non-null = formulaire + retour.
          5 types de signalement (Déchargement, Rue barrée, Canalisation,
          Chantier illégal, Dépôt sauvage) — chaque carte pré-remplit la
          `category` envoyée à l'API et adapte le hint + placeholder. */}
      {!activeTab ? (
        <ServiceCardList
          cards={TAX_FRAUD_TABS}
          onSelect={(id) => setActiveTab(id as TaxFraudTabId)}
        />
      ) : (
        <div className="space-y-4">
          <ServiceBackButton
            label="Retour aux catégories"
            onClick={() => setActiveTab(null)}
          />

          <p className="text-sm text-[#1A1A1A]/70">
            {activeTabConfig.hint}
          </p>

          {/* Photo capture */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhoto}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="relative rounded-2xl overflow-hidden">
                <img src={photoDataUrl} alt="Signalement" className="w-full rounded-2xl" />
                <button
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute top-2 right-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Changer
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#8B0000]/30 bg-[#8B0000]/5 py-12 transition hover:border-[#8B0000]/60 hover:bg-[#8B0000]/8"
              >
                <Camera className="size-10 text-[#8B0000]/50" />
                <span className="text-sm font-bold text-[#8B0000]">📷 Prendre une photo</span>
                <span className="text-xs text-[#1A1A1A]/50">Camion, conteneur, dépôt sauvage…</span>
              </button>
            )}
          </div>

          {/* --- Analyse IA anti-fraude (Task 3) — bouton + banniers --- */}
          {/* Visible uniquement quand une photo est sélectionnée. L'analyse
              est OPTIONNELLE : le citoyen peut la déclencher pour pré-remplir
              le formulaire, ou ignorer et soumettre manuellement. */}
          {photoDataUrl && (
            <div className="space-y-2">
              <button
                onClick={handleAnalyzePhoto}
                disabled={aiLoading || submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#8B0000]/30 bg-gradient-to-r from-[#8B0000]/8 to-[#FF6B00]/8 py-3 text-sm font-bold text-[#8B0000] transition hover:border-[#8B0000]/60 hover:from-[#8B0000]/12 hover:to-[#FF6B00]/12 disabled:opacity-50 disabled:hover:border-[#8B0000]/30 disabled:hover:from-[#8B0000]/8 disabled:hover:to-[#FF6B00]/8"
              >
                {aiLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                {aiLoading ? 'Analyse IA en cours…' : '✨ Analyser avec l’IA'}
              </button>

              {/* Bannier succès (vert) — pré-remplissage effectué */}
              {aiBanner?.kind === 'success' && (
                <div
                  className="rounded-xl border border-[#4A7C59]/30 bg-[#4A7C59]/8 px-4 py-2.5 text-xs font-semibold text-[#4A7C59]"
                  role="status"
                >
                  ✓ IA : {aiBanner.depositType} détecté
                  {aiBanner.vehiclePlate ? `, plaque ${aiBanner.vehiclePlate}` : ''}{' '}
                  (confiance {aiBanner.confidence !== null ? `${aiBanner.confidence}%` : 'N/A'})
                </div>
              )}

              {/* Bannier avertissement (orange) — non bloquant */}
              {aiBanner?.kind === 'warning' && (
                <div
                  className="rounded-xl border border-[#FF6B00]/30 bg-[#FF6B00]/8 px-4 py-2.5 text-xs font-medium text-[#FF6B00]"
                  role="status"
                >
                  ⚠ {aiBanner.message}
                </div>
              )}
            </div>
          )}

          {/* Plaque véhicule (optionnel) */}
          <div>
            <label className="block text-sm font-medium text-[#1A1A1A]/70 mb-1.5">
              Plaque d'immatriculation du véhicule (optionnel)
            </label>
            <input
              type="text"
              value={vehiclePlate}
              onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
              placeholder="ex: DK-2024-AB"
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-2.5 text-sm uppercase focus:border-[#8B0000] focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#1A1A1A]/50">+500 FCFA de récompense si la plaque est fournie</p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-[#1A1A1A]/70 mb-1.5">Description (optionnel)</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={activeTabConfig.placeholder}
              rows={2}
              className="border-[#EAE5DC] bg-[#FAFAF7]"
            />
          </div>

          {/* GPS */}
          <div className="rounded-xl bg-[#FAFAF7] p-3">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={gpsConsent}
                onChange={(e) => {
                  if (e.target.checked) {
                    handleCaptureGps()
                  } else {
                    setGpsConsent(false)
                    setGpsLat(null)
                    setGpsLng(null)
                  }
                }}
                className="size-5 accent-[#8B0000]"
              />
              <span className="text-sm font-medium text-[#1A1A1A]">
                {gpsLoading ? 'Localisation en cours…' : gpsConsent ? `GPS capté: ${gpsLat?.toFixed(4)}, ${gpsLng?.toFixed(4)}` : 'Partager ma position GPS'}
              </span>
            </label>
            <p className="mt-1 pl-8 text-xs text-[#1A1A1A]/50">Le GPS est envoyé à l'agent de recouvrement pour intervention rapide.</p>
          </div>

          {/* Téléphone (pour récompense) */}
          <div>
            <label className="block text-sm font-medium text-[#1A1A1A]/70 mb-1.5">
              Votre numéro (pour la récompense)
            </label>
            <input
              type="tel"
              value={citizenPhone}
              onChange={(e) => setCitizenPhone(e.target.value)}
              placeholder="+221 77 000 00 00"
              className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-2.5 text-sm focus:border-[#8B0000] focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#1A1A1A]/50">Récompense envoyée via Wave / Orange Money si la taxe est recouvrée.</p>
          </div>

          {/* Récompense info */}
          <div className="rounded-xl bg-[#4A7C59]/8 border border-[#4A7C59]/20 px-4 py-3">
            <p className="text-sm font-bold text-[#4A7C59]">💰 Récompense citoyenne</p>
            <p className="mt-1 text-xs text-[#1A1A1A]/60">
              500 FCFA (signalement simple) ou 1000 FCFA (avec plaque véhicule). Crédit téléphonique envoyé dès que l'agent municipal encaisse la taxe.
            </p>
          </div>

          {/* Submit */}
          <Button
            onClick={handleSubmit}
            disabled={!photoDataUrl || submitting}
            className="w-full rounded-xl bg-[#8B0000] py-5 text-base text-white hover:bg-[#6B0000] disabled:opacity-50"
          >
            {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
            {submitting ? 'Envoi en cours…' : '🚨 ENVOYER L\'ALERTE'}
          </Button>
          {!photoDataUrl && (
            <p className="text-center text-xs text-[#1A1A1A]/40">Prenez une photo pour activer l'envoi</p>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// ProjetsView — Projets municipaux en cours (onglet Mairie Dynamique)
// ============================================================

type CityProject = {
  id: string
  title: string
  description: string | null
  sector: string
  status: string
  progress: number
  startDate: string | null
  endDate: string | null
  location: string | null
  district: string | null
  imageUrl: string | null
  budget: number
}

const PROJECT_SECTOR_META: Record<string, { emoji: string; color: string }> = {
  Voirie:        { emoji: '🛣️', color: '#3B82F6' },
  'Éclairage':   { emoji: '💡', color: '#F59E0B' },
  Eau:           { emoji: '💧', color: '#06B6D4' },
  Urbanisme:     { emoji: '🏗️', color: '#DC2626' },
  Transport:     { emoji: '🚌', color: '#8B5CF6' },
  Environnement: { emoji: '🌳', color: '#059669' },
  Santé:         { emoji: '⚕️', color: '#10B981' },
  Éducation:     { emoji: '🎓', color: '#0EA5E9' },
  Culture:       { emoji: '🎭', color: '#7C3AED' },
  Sport:         { emoji: '⚽', color: '#F97316' },
  Autre:         { emoji: '📋', color: '#6B7280' },
}

const PROJECT_STATUS_META: Record<string, { label: string; color: string }> = {
  planned:    { label: 'Planifié',   color: '#F59E0B' },
  ongoing:    { label: 'En cours',   color: '#0D4FA5' },
  completed:  { label: 'Terminé',    color: '#059669' },
}

function ProjetsView({ plate }: { plate: CityPlate }) {
  const [projects, setProjects] = useState<CityProject[]>([])
  const [loading, setLoading] = useState(true)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const url = plate.district
          ? `/api/city/projects?district=${encodeURIComponent(plate.district)}`
          : '/api/city/projects'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { projects?: CityProject[] } }
          | null
        if (cancelled) return
        setProjects(json?.ok && Array.isArray(json.data?.projects) ? json.data.projects : [])
      } catch {
        if (!cancelled) setProjects([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [plate.district])

  const sectors = useMemo(() => {
    const set = new Set(projects.map((p) => p.sector))
    return ['all', ...Array.from(set)]
  }, [projects])

  const filtered = useMemo(() => {
    if (sectorFilter === 'all') return projects
    return projects.filter((p) => p.sector === sectorFilter)
  }, [projects, sectorFilter])

  return (
    <div className="space-y-4">
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{ background: 'linear-gradient(135deg, #0026A3 0%, #0A3D82 100%)' }}
      >
        <div className="mb-1 flex items-center gap-2">
          <Building2 className="size-5 text-white/80" />
          <span className="text-xs font-bold uppercase tracking-wide text-white/70">Chantiers & Travaux</span>
        </div>
        <h2 className="text-lg font-bold" style={TITLE_FONT}>Projets en cours</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/85">
          Découvrez les projets municipaux par secteur dans votre quartier.
        </p>
      </section>

      {/* Filtres secteur */}
      {sectors.length > 2 && (
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'thin' }}>
          {sectors.map((s) => {
            const meta = PROJECT_SECTOR_META[s] ?? { emoji: '📋', color: '#6B7280' }
            const active = sectorFilter === s
            return (
              <button
                key={s}
                onClick={() => setSectorFilter(s)}
                className={cn(
                  'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition',
                  active ? 'text-white shadow-sm' : 'bg-white text-[#1A1A1A]/70 hover:bg-white/80',
                )}
                style={active ? { backgroundColor: meta.color } : undefined}
              >
                <SmartImg
                  sources={imageSourcesFor(CITY_SECTOR_PHOTOS, s)}
                  alt={s === 'all' ? 'Tout' : s}
                  className="size-5 rounded-full"
                  imgClassName="rounded-full"
                />
                {s === 'all' ? 'Tout' : s}
              </button>
            )
          })}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10">
          <Loader2 className="size-7 animate-spin text-[#0026A3]" />
          <p className="text-sm text-[#1A1A1A]/55">Chargement des projets…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <Building2 className="mx-auto size-8 text-[#1A1A1A]/30" />
          <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>Aucun projet pour le moment.</p>
          <p className="mt-1 text-xs text-[#1A1A1A]/55">Les projets de la mairie apparaîtront ici.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const sMeta = PROJECT_SECTOR_META[p.sector] ?? { emoji: '📋', color: '#6B7280' }
            const stMeta = PROJECT_STATUS_META[p.status] ?? { label: p.status, color: '#6B7280' }
            return (
              <article key={p.id} className="overflow-hidden rounded-2xl bg-white shadow-sm" style={{ borderLeft: `4px solid ${sMeta.color}` }}>
                {p.imageUrl && (
                  <div className="h-28 w-full overflow-hidden bg-[#F5F5F5]">
                    <img src={p.imageUrl} alt={p.title} className="size-full object-cover" />
                  </div>
                )}
                <div className="p-4">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white" style={{ backgroundColor: sMeta.color }}>
                      <SmartImg
                        sources={imageSourcesFor(CITY_SECTOR_PHOTOS, p.sector)}
                        alt={p.sector}
                        className="size-4 rounded-full"
                        imgClassName="rounded-full"
                      />
                      {p.sector}
                    </span>
                    <span className="rounded-md px-2 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: stMeta.color }}>
                      {stMeta.label}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>{p.title}</h3>
                  {p.description && <p className="mt-1 text-xs leading-relaxed text-[#1A1A1A]/65">{p.description}</p>}
                  {p.location && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#1A1A1A]/55">
                      <MapPin className="size-3" /> {p.location}
                    </p>
                  )}
                  {/* Barre de progression */}
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                      <span className="text-[#1A1A1A]/55">Avancement</span>
                      <span style={{ color: stMeta.color }}>{p.progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F5F5F5]">
                      <div className="h-full rounded-full transition-all" style={{ width: `${p.progress}%`, backgroundColor: stMeta.color }} />
                    </div>
                  </div>
                  {p.endDate && (
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-[#1A1A1A]/50">
                      <Calendar className="size-3" /> Fin prévue : {new Date(p.endDate).toLocaleDateString('fr-FR')}
                    </p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ============================================================
// BonsPlansView — Agenda des bons plans & sorties du week-end
// ------------------------------------------------------------
// Onglet intégré à la MairieView. Affiche l'agenda loisirs publié
// par la mairie (concerts, festivals, marchés, gastronomie,
// nightlife…). Filtrage par catégorie + district de la plaque.
// ============================================================

/** Champ texte unifié (label + input) utilisé par les formulaires
 *  citoyens (réservation salle, inscription livreur). La valeur est
 *  contrôlée via props value/onChange où onChange renvoie directement
 *  la string (pas l'event React) pour rester concise. */
function Input({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
      />
    </div>
  )
}

type WeekendDeal = {
  id: string
  title: string
  description: string | null
  category: string
  eventDate: string
  endDate: string | null
  location: string | null
  district: string | null
  city: string | null
  price: number
  priceLabel: string | null
  imageUrl: string | null
  organizerName: string | null
  organizerPhone: string | null
  website: string | null
  isFeatured: boolean
  status: string
}

const DEAL_CATEGORIES: ReadonlyArray<{ id: string; emoji: string; label: string; tint: string }> = [
  { id: 'all',         emoji: '🎯', label: 'Tout',        tint: '#1A1A1A' },
  { id: 'concert',     emoji: '🎵', label: 'Concerts',    tint: '#7C3AED' },
  { id: 'festival',    emoji: '🎪', label: 'Festivals',   tint: '#DB2777' },
  { id: 'marche',      emoji: '🛍️', label: 'Marchés',     tint: '#F59E0B' },
  { id: 'exposition',  emoji: '🖼️', label: 'Expos',       tint: '#0EA5E9' },
  { id: 'sport',       emoji: '⚽', label: 'Sport',       tint: '#059669' },
  { id: 'famille',     emoji: '👨‍👩‍👧', label: 'Famille',     tint: '#0D9488' },
  { id: 'gastronomie', emoji: '🍽️', label: 'Gastro',      tint: '#DC2626' },
  { id: 'nightlife',   emoji: '🌃', label: 'Nightlife',   tint: '#6B21A8' },
  { id: 'culture',     emoji: '🎭', label: 'Culture',     tint: '#B45309' },
  { id: 'loisir',      emoji: '🎲', label: 'Loisirs',     tint: '#0369A1' },
]

function dealCategoryMeta(id: string) {
  return DEAL_CATEGORIES.find((c) => c.id === id) ?? { id, emoji: '🎟️', label: id, tint: '#1A1A1A' }
}

function dealPriceLabel(deal: WeekendDeal): string {
  if (deal.priceLabel) return deal.priceLabel
  if (deal.price === 0) return 'Gratuit'
  return `${deal.price.toLocaleString('fr-FR')} FCFA`
}

function dealDateLabel(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) +
      ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return iso
  }
}

function BonsPlansView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [deals, setDeals] = useState<WeekendDeal[]>([])
  const [loading, setLoading] = useState(true)
  const [catFilter, setCatFilter] = useState<string>('all')
  // Formulaire "Créer un événement" (soumission citoyen → pending)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [createTitle, setCreateTitle] = useState('')
  const [createCategory, setCreateCategory] = useState('concert')
  const [createDate, setCreateDate] = useState('')
  const [createLocation, setCreateLocation] = useState('')
  const [createDescription, setCreateDescription] = useState('')
  const [createName, setCreateName] = useState('')
  const [createPhone, setCreatePhone] = useState('')
  const [createSubmitting, setCreateSubmitting] = useState(false)
  const [createSubmitted, setCreateSubmitted] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const url = plate.district
          ? `/api/city/weekend-deals?district=${encodeURIComponent(plate.district)}`
          : '/api/city/weekend-deals'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { deals?: WeekendDeal[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.deals)) {
          setDeals(json.data.deals)
        } else {
          setDeals([])
        }
      } catch {
        if (!cancelled) setDeals([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [plate.district])

  const filtered = useMemo(() => {
    if (catFilter === 'all') return deals
    return deals.filter((d) => d.category === catFilter)
  }, [deals, catFilter])

  const featured = filtered.filter((d) => d.isFeatured)
  const rest = filtered.filter((d) => !d.isFeatured)

  /** Soumet un nouvel événement (citoyen) → statut pending, la mairie valide. */
  const handleCreateEvent = async () => {
    if (createTitle.trim().length < 3) {
      toast({ title: 'Titre requis', description: 'Indiquez un titre d au moins 3 caractères.' })
      return
    }
    if (!createDate) {
      toast({ title: 'Date requise', description: 'Sélectionnez la date de l événement.' })
      return
    }
    try { parler('Votre événement a été soumis. La mairie le validera.') } catch { /* ignore */ }
    setCreateSubmitting(true)
    try {
      const res = await fetch('/api/city/weekend-deals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: createTitle.trim(),
          category: createCategory,
          eventDate: createDate,
          description: createDescription.trim() || null,
          location: createLocation.trim() || null,
          organizerName: createName.trim() || null,
          organizerPhone: createPhone.trim() || null,
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null
      if (json?.ok) {
        setCreateSubmitted(true)
      } else {
        toast({ title: 'Envoi impossible', description: json?.error || 'Réessayez dans quelques instants.' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setCreateSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Bandeau d'introduction */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{ background: 'linear-gradient(135deg, #DB2777 0%, #9D174D 100%)' }}
      >
        <div className="mb-1 flex items-center gap-2">
          <PartyPopper className="size-5 text-white/80" />
          <span className="text-xs font-bold uppercase tracking-wide text-white/70">Agenda loisirs</span>
        </div>
        <h2 className="text-lg font-bold" style={TITLE_FONT}>Bons Plans &amp; Sorties du week-end</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/85">
          Concerts, festivals, marchés, gastronomie et sorties autour de vous. La mairie publie ici les bons plans de votre quartier.
        </p>
      </section>

      {/* Bouton "Créer un événement" — le citoyen propose un bon plan */}
      {/* (soumis à validation de la mairie avant publication) */}
      {!showCreateForm && !createSubmitted && (
        <button
          onClick={() => setShowCreateForm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#9D174D]"
        >
          <Plus className="size-4" />
          Créer un événement
        </button>
      )}

      {/* Confirmation de soumission */}
      {createSubmitted && (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#059669]">
            <Check className="size-6 text-white" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>Événement soumis</h3>
          <p className="mt-1 text-xs text-[#1A1A1A]/60">
            Votre événement est en attente de validation par la mairie. Il apparaîtra ici une fois approuvé.
          </p>
          <button
            onClick={() => {
              setCreateSubmitted(false)
              setShowCreateForm(false)
              setCreateTitle(''); setCreateDate(''); setCreateDescription(''); setCreateLocation('')
            }}
            className="mt-4 w-full rounded-xl bg-[#DB2777] py-2.5 text-sm font-bold text-white hover:bg-[#9D174D]"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Formulaire de création d événement */}
      {showCreateForm && !createSubmitted && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-[#DB2777]">Proposer un événement</p>
            <button
              onClick={() => setShowCreateForm(false)}
              className="rounded-md p-1 text-[#1A1A1A]/50 hover:bg-[#F5F5F5]"
              aria-label="Fermer"
            >
              <X className="size-4" />
            </button>
          </div>
          <Input label="Titre de l événement" value={createTitle} onChange={setCreateTitle} placeholder="Concert, marché, expo…" />
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">Catégorie</label>
            <div className="flex flex-wrap gap-1.5">
              {DEAL_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCreateCategory(c.id)}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition',
                    createCategory === c.id ? 'text-white' : 'bg-[#F5F5F5] text-[#1A1A1A]/70',
                  )}
                  style={createCategory === c.id ? { backgroundColor: c.tint } : undefined}
                >
                  <SmartImg
                    sources={imageSourcesFor(CITY_DEAL_PHOTOS, c.id)}
                    alt={c.label}
                    className="size-4 rounded-full"
                    imgClassName="rounded-full"
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <Input label="Date et heure" value={createDate} onChange={setCreateDate} type="datetime-local" />
          <Input label="Lieu" value={createLocation} onChange={setCreateLocation} placeholder="Place Soweto, Rue X…" />
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">Description</label>
            <Textarea
              value={createDescription}
              onChange={(e) => setCreateDescription(e.target.value)}
              placeholder="Décrivez l événement en quelques lignes…"
              className="min-h-[70px] resize-none rounded-xl text-sm"
            />
          </div>
          <Input label="Votre nom (optionnel)" value={createName} onChange={setCreateName} placeholder="Awa Ndiaye" />
          <Input label="Votre téléphone (optionnel)" value={createPhone} onChange={setCreatePhone} placeholder="+221 77 000 00 00" type="tel" />
          <button
            onClick={handleCreateEvent}
            disabled={createSubmitting}
            className="w-full rounded-xl bg-[#DB2777] py-3.5 text-sm font-bold text-white hover:bg-[#9D174D] disabled:opacity-50"
          >
            {createSubmitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
            {createSubmitting ? 'Envoi en cours…' : 'SOUMETTRE L ÉVÉNEMENT'}
          </button>
        </div>
      )}

      {/* Filtres par catégorie — chips scrollables */}
      <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'thin' }}>
        {DEAL_CATEGORIES.map((c) => {
          const active = catFilter === c.id
          return (
            <button
              key={c.id}
              onClick={() => setCatFilter(c.id)}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition',
                active ? 'text-white shadow-sm' : 'bg-white text-[#1A1A1A]/70 hover:bg-white/80',
              )}
              style={active ? { backgroundColor: c.tint } : undefined}
            >
              <SmartImg
                sources={imageSourcesFor(CITY_DEAL_PHOTOS, c.id)}
                alt={c.label}
                className="size-6 rounded-full"
                imgClassName="rounded-full"
              />
              {c.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10">
          <Loader2 className="size-7 animate-spin text-[#DB2777]" />
          <p className="text-sm text-[#1A1A1A]/55">Chargement des bons plans…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <PartyPopper className="mx-auto size-8 text-[#1A1A1A]/30" />
          <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>Aucun bon plan pour le moment.</p>
          <p className="mt-1 text-xs text-[#1A1A1A]/55">Les sorties et événements apparaîtront ici.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Bons plans mis en avant */}
          {featured.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#DB2777]">À la une</p>
              {featured.map((deal) => (
                <DealCard key={deal.id} deal={deal} featured />
              ))}
            </div>
          )}
          {/* Autres bons plans */}
          {rest.length > 0 && (
            <div className="space-y-2">
              {featured.length > 0 && (
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1A1A1A]/40">Tous les bons plans</p>
              )}
              {rest.map((deal) => (
                <DealCard key={deal.id} deal={deal} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DealCard({ deal, featured }: { deal: WeekendDeal; featured?: boolean }) {
  const cat = dealCategoryMeta(deal.category)

  const handleCall = () => {
    if (!deal.organizerPhone) return
    try { parler(`Mise en relation avec ${deal.organizerName ?? 'l organisateur'}.`) } catch { /* ignore */ }
    window.location.href = `tel:${deal.organizerPhone.replace(/\s/g, '')}`
  }

  const handleWebsite = () => {
    if (!deal.website) return
    window.open(deal.website, '_blank', 'noopener,noreferrer')
  }

  // Format date pour le badge (ex: "15" + "DEC")
  const dateObj = new Date(deal.eventDate)
  const dayNum = dateObj.getDate()
  const monthShort = dateObj.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').toUpperCase()
  const timeStr = dateObj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  return (
    <article
      className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md"
      style={featured ? { boxShadow: '0 0 0 2px #DB2777' } : undefined}
    >
      {/* Bannière image ou couleur catégorie */}
      {deal.imageUrl ? (
        <div className="relative h-32 w-full overflow-hidden bg-[#F5F5F5]">
          <img src={deal.imageUrl} alt={deal.title} className="size-full object-cover" />
          <span
            className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
            style={{ backgroundColor: cat.tint }}
          >
            <SmartImg
              sources={imageSourcesFor(CITY_DEAL_PHOTOS, deal.category)}
              alt={cat.label}
              className="size-4 rounded-full"
              imgClassName="rounded-full"
            />
            {cat.label}
          </span>
          {deal.isFeatured && (
            <span className="absolute right-2 top-2 rounded-md bg-[#FFD700] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1A1A1A]">
              À la une
            </span>
          )}
        </div>
      ) : (
        // Pas d'image fournie → photo réelle de la catégorie (SmartImg)
        <SmartImg
          sources={imageSourcesFor(CITY_DEAL_PHOTOS, deal.category)}
          alt={cat.label}
          className="h-20 w-full"
        />
      )}

      {/* Contenu carte — style event card avec badge date */}
      <div className="p-4">
        <div className="flex items-start gap-3">
          {/* Badge date circulaire (style image jointe) */}
          <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#1A1A1A] text-white">
            <span className="text-lg font-bold leading-none">{dayNum}</span>
            <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">{monthShort}</span>
          </div>

          {/* Titre + lieu + organisateur */}
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold leading-tight text-[#1A1A1A]" style={TITLE_FONT}>{deal.title}</h3>
            {deal.location && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#1A1A1A]/60">
                <MapPin className="size-3" /> {deal.location}
              </p>
            )}
            <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#1A1A1A]/70">
              <Clock className="size-3" /> {timeStr}
            </p>
            {deal.organizerName && (
              <p className="mt-0.5 text-[10px] text-[#1A1A1A]/45">par {deal.organizerName}</p>
            )}
          </div>
        </div>

        {deal.description && (
          <p className="mt-2 text-xs leading-relaxed text-[#1A1A1A]/65">{deal.description}</p>
        )}

        {/* Prix + actions */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className="rounded-md px-2 py-1 text-[11px] font-bold"
            style={{ backgroundColor: deal.price === 0 ? '#059669' : '#0D4FA5', color: '#FFFFFF' }}
          >
            {dealPriceLabel(deal)}
          </span>
          {deal.organizerPhone && (
            <button
              onClick={handleCall}
              className="flex items-center gap-1 rounded-md bg-[#0D4FA5]/10 px-2 py-1 text-[11px] font-bold text-[#0D4FA5] transition hover:bg-[#0D4FA5]/20"
            >
              <Phone className="size-3" /> Appeler
            </button>
          )}
          {deal.website && (
            <button
              onClick={handleWebsite}
              className="flex items-center gap-1 rounded-md bg-[#7C3AED]/10 px-2 py-1 text-[11px] font-bold text-[#7C3AED] transition hover:bg-[#7C3AED]/20"
            >
              <ExternalLink className="size-3" /> Site web
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

// ============================================================
// SalleFetesView — Réservation de salles des fêtes en ligne
// ------------------------------------------------------------
// Onglet intégré à la MairieView. Le citoyen consulte les salles
// municipales disponibles (capacité, tarif, équipements) et
// dépose une demande de réservation (référence SDF-...).
// Suivi des demandes existantes par numéro de téléphone.
// ============================================================

type PartyHall = {
  id: string
  name: string
  description: string | null
  capacity: number
  pricePerDay: number
  pricePerHour: number
  address: string | null
  district: string | null
  city: string | null
  photos: string | null
  amenities: string | null
  contactPhone: string | null
  available: boolean
  status: string
}

type PartyHallBooking = {
  id: string
  bookingRef: string
  hallName: string
  citizenName: string
  citizenPhone: string
  eventDate: string
  startTime: string | null
  endTime: string | null
  eventType: string
  guestCount: number
  amount: number
  status: string
  createdAt: string
}

const PARTY_EVENT_TYPES: ReadonlyArray<{ id: string; label: string; emoji: string }> = [
  { id: 'wedding',    label: 'Mariage',      emoji: '💍' },
  { id: 'baptism',    label: 'Baptême',      emoji: '⛪' },
  { id: 'birthday',   label: 'Anniversaire', emoji: '🎂' },
  { id: 'conference', label: 'Conférence',   emoji: '🎤' },
  { id: 'ceremony',   label: 'Cérémonie',    emoji: '🎊' },
  { id: 'other',      label: 'Autre',        emoji: '📋' },
]

function partyEventTypeLabel(id: string): string {
  return PARTY_EVENT_TYPES.find((t) => t.id === id)?.label ?? id
}

function bookingStatusBadge(status: string): { label: string; bg: string; text: string } {
  if (status === 'approved') return { label: 'APPROUVÉ', bg: '#059669', text: '#FFFFFF' }
  if (status === 'rejected') return { label: 'REFUSÉ', bg: '#E30613', text: '#FFFFFF' }
  if (status === 'cancelled') return { label: 'ANNULÉ', bg: '#6B7280', text: '#FFFFFF' }
  return { label: 'EN ATTENTE', bg: '#FF6B00', text: '#FFFFFF' }
}

function SalleFetesView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [halls, setHalls] = useState<PartyHall[]>([])
  const [loading, setLoading] = useState(true)
  const [bookingRef, setBookingRef] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Formulaire de réservation (direct, envoyé à la mairie)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [motif, setMotif] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const url = plate.district
          ? `/api/city/party-halls?district=${encodeURIComponent(plate.district)}`
          : '/api/city/party-halls'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { halls?: PartyHall[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.halls)) {
          setHalls(json.data.halls.filter((h) => h.available))
        } else {
          setHalls([])
        }
      } catch {
        if (!cancelled) setHalls([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [plate.district])

  const handleBook = async () => {
    if (name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez votre nom et prénom.' })
      return
    }
    if (phone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    if (!eventDate) {
      toast({ title: 'Date requise', description: 'Sélectionnez la date souhaitée.' })
      return
    }
    try {
      parler('Votre demande de réservation a été envoyée. La mairie vous recontactera.')
    } catch { /* ignore */ }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/party-hall-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hallName: 'Salle municipale',
          citizenName: name.trim(),
          citizenPhone: phone.trim(),
          citizenEmail: email.trim() || null,
          eventDate,
          eventType: 'other',
          notes: motif.trim() || null,
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        data?: { booking?: { bookingRef?: string } }
        error?: string
      } | null
      if (json?.ok && json.data?.booking?.bookingRef) {
        setBookingRef(json.data.booking.bookingRef)
      } else {
        toast({ title: 'Envoi impossible', description: json?.error || 'Réessayez dans quelques instants.' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  // --- Vue confirmation (réservation envoyée) ---
  if (bookingRef) {
    return (
      <div className="space-y-3">
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#059669]">
            <Check className="size-7 text-white" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>Demande envoyée</h3>
          <p className="mt-1 text-xs text-[#1A1A1A]/60">Votre référence de réservation :</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#0D9488]">{bookingRef}</p>
          <p className="mt-2 text-xs text-[#1A1A1A]/55">
            La mairie étudie votre demande et vous recontacte. Paiement à la mairie après accord.
          </p>
          <button
            onClick={() => { setBookingRef(null); setName(''); setPhone(''); setEventDate(''); setMotif('') }}
            className="mt-4 w-full rounded-xl bg-[#0D9488] py-3 text-sm font-bold text-white hover:bg-[#0F766E]"
          >
            Nouvelle demande
          </button>
        </div>
      </div>
    )
  }

  // --- Formulaire de réservation direct + salles de référence ---
  return (
    <div className="space-y-4">
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{ background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' }}
      >
        <div className="mb-1 flex items-center gap-2">
          <DoorOpen className="size-5 text-white/80" />
          <span className="text-xs font-bold uppercase tracking-wide text-white/70">Réservation en ligne</span>
        </div>
        <h2 className="text-lg font-bold" style={TITLE_FONT}>Salle des Fêtes</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/85">
          Vous souhaitez réserver la salle des fêtes ? Merci de remplir le formulaire ci-dessous. La mairie étudie votre demande et vous recontacte.
        </p>
      </section>

      {/* Formulaire de réservation — champs essentiels */}
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-[#0D9488]">Votre demande de réservation</p>
        <Input label="Nom et prénom" value={name} onChange={setName} placeholder="Awa Ndiaye" />
        <Input label="Date souhaitée" value={eventDate} onChange={setEventDate} type="date" />
        <Input label="Numéro de téléphone" value={phone} onChange={setPhone} placeholder="+221 77 000 00 00" type="tel" />
        <Input label="Adresse mail" value={email} onChange={setEmail} placeholder="awa@email.com" type="email" />
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">Motif de la salle</label>
          <Textarea
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder="Mariage, baptême, anniversaire, conférence… Décrivez votre besoin."
            className="min-h-[80px] resize-none rounded-xl text-sm"
          />
        </div>
        <button
          onClick={handleBook}
          disabled={submitting}
          className="w-full rounded-xl bg-[#0D9488] py-4 text-sm font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
        >
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          {submitting ? 'Envoi en cours…' : 'ENVOYER LA DEMANDE'}
        </button>
      </div>

      {/* Salles disponibles — référence (informatif) */}
      {!loading && halls.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#1A1A1A]/40">Salles municipales disponibles</p>
          {halls.map((hall) => {
            const amenities = hall.amenities ? hall.amenities.split(',').map((a) => a.trim()).filter(Boolean) : []
            return (
              <article key={hall.id} className="rounded-2xl bg-white p-3 shadow-sm">
                <h3 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>{hall.name}</h3>
                {hall.address && (
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#1A1A1A]/55">
                    <MapPin className="size-3" /> {hall.address}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="flex items-center gap-1 rounded-md bg-[#0D9488]/10 px-2 py-0.5 font-bold text-[#0D9488]">
                    <Users className="size-3" /> {hall.capacity} pers
                  </span>
                  <span className="rounded-md bg-[#059669]/10 px-2 py-0.5 font-bold text-[#059669]">
                    {hall.pricePerDay.toLocaleString('fr-FR')} FCFA / jour
                  </span>
                </div>
                {amenities.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {amenities.slice(0, 4).map((a, i) => (
                      <span key={i} className="rounded-md bg-[#F5F5F5] px-1.5 py-0.5 text-[10px] text-[#1A1A1A]/65">{a}</span>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ============================================================
// LivraisonView — Module Livraison (livreurs de quartier)
// ------------------------------------------------------------
// Deux modes :
//   1. Liste des livreurs approuvés (filtrage par district).
//   2. Inscription livreur (formulaire → statut pending, la
//      mairie approuve ensuite depuis le dashboard).
// Suivi d'inscription par numéro de téléphone.
// ============================================================

type DeliveryDriver = {
  id: string
  name: string
  phone: string
  email: string | null
  vehicleType: string
  vehiclePlate: string | null
  licenseNumber: string | null
  zones: string | null
  experience: string | null
  status: string
  rating: number
  totalDeliveries: number
  createdAt: string
}

const VEHICLE_TYPES: ReadonlyArray<{ id: string; label: string; emoji: string }> = [
  { id: 'moto',     label: 'Moto',     emoji: '🏍️' },
  { id: 'voiture',  label: 'Voiture',  emoji: '🚗' },
  { id: 'velo',     label: 'Vélo',     emoji: '🚲' },
  { id: 'tricycle', label: 'Tricycle', emoji: '🛺' },
]

function vehicleLabel(id: string): string {
  return VEHICLE_TYPES.find((v) => v.id === id)?.label ?? id
}

/** Sources d'image du véhicule d'un livreur (remplace l'émoji véhicule). */
function vehicleImageSources(id: string): string[] {
  return imageSourcesFor(CITY_VEHICLE_PHOTOS, id)
}

function driverStatusBadge(status: string): { label: string; bg: string; text: string } {
  if (status === 'approved') return { label: 'APPROUVÉ', bg: '#059669', text: '#FFFFFF' }
  if (status === 'rejected') return { label: 'REFUSÉ', bg: '#E30613', text: '#FFFFFF' }
  return { label: 'EN ATTENTE', bg: '#FF6B00', text: '#FFFFFF' }
}

function LivraisonView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [mode, setMode] = useState<'list' | 'register' | 'track'>('list')
  const [drivers, setDrivers] = useState<DeliveryDriver[]>([])
  const [loading, setLoading] = useState(true)
  // Formulaire inscription
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [vehicleType, setVehicleType] = useState('moto')
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [licenseNumber, setLicenseNumber] = useState('')
  const [zones, setZones] = useState(plate.district ?? '')
  const [experience, setExperience] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [registered, setRegistered] = useState(false)
  // Suivi
  const [trackPhone, setTrackPhone] = useState('')
  const [tracking, setTracking] = useState(false)
  const [trackedDrivers, setTrackedDrivers] = useState<DeliveryDriver[]>([])
  const [trackLoaded, setTrackLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const url = plate.district
          ? `/api/city/delivery-drivers?district=${encodeURIComponent(plate.district)}`
          : '/api/city/delivery-drivers'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { drivers?: DeliveryDriver[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.drivers)) {
          setDrivers(json.data.drivers)
        } else {
          setDrivers([])
        }
      } catch {
        if (!cancelled) setDrivers([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [plate.district])

  const handleRegister = async () => {
    if (name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez votre nom et prénom.' })
      return
    }
    if (phone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    try {
      parler('Votre inscription livreur a été envoyée. La mairie validera votre compte.')
    } catch { /* ignore */ }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/delivery-drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          vehicleType,
          vehiclePlate: vehiclePlate.trim() || null,
          licenseNumber: licenseNumber.trim() || null,
          zones: zones.trim() || null,
          experience: experience.trim() || null,
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null
      if (json?.ok) {
        setRegistered(true)
      } else {
        toast({ title: 'Inscription impossible', description: json?.error || 'Réessayez dans quelques instants.' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleTrack = async () => {
    if (trackPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez le numéro utilisé pour l inscription.' })
      return
    }
    setTracking(true)
    setTrackLoaded(false)
    try {
      const res = await fetch(
        `/api/city/delivery-drivers?phone=${encodeURIComponent(trackPhone.trim())}`,
        { cache: 'no-store' },
      )
      const json = (await res.json().catch(() => null)) as
        | { ok: true; data: { drivers?: DeliveryDriver[] } }
        | { ok: false; error?: string }
        | null
      if (json?.ok && Array.isArray(json.data?.drivers)) {
        setTrackedDrivers(json.data.drivers)
      } else {
        setTrackedDrivers([])
        if (json && !json.ok) {
          toast({ title: 'Suivi impossible', description: json.error ?? 'Réessayez plus tard.' })
        }
      }
    } catch {
      setTrackedDrivers([])
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setTracking(false)
      setTrackLoaded(true)
    }
  }

  return (
    <div className="space-y-4">
      {/* Bandeau d'introduction */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{ background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' }}
      >
        <div className="mb-1 flex items-center gap-2">
          <Truck className="size-5 text-white/80" />
          <span className="text-xs font-bold uppercase tracking-wide text-white/70">Livraison de quartier</span>
        </div>
        <h2 className="text-lg font-bold" style={TITLE_FONT}>Livraison</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/85">
          Trouvez un livreur vérifié par la mairie, ou devenez livreur. Les livreurs inscrits sont validés par la mairie avant d apparaître dans la liste.
        </p>
      </section>

      {/* Sélecteur de mode */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => setMode('list')}
          className={cn('rounded-xl py-2.5 text-xs font-bold transition', mode === 'list' ? 'bg-[#0D9488] text-white' : 'bg-white text-[#1A1A1A]/70')}
        >
          Livreurs
        </button>
        <button
          onClick={() => setMode('register')}
          className={cn('rounded-xl py-2.5 text-xs font-bold transition', mode === 'register' ? 'bg-[#0D9488] text-white' : 'bg-white text-[#1A1A1A]/70')}
        >
          Devenir livreur
        </button>
        <button
          onClick={() => setMode('track')}
          className={cn('rounded-xl py-2.5 text-xs font-bold transition', mode === 'track' ? 'bg-[#0D9488] text-white' : 'bg-white text-[#1A1A1A]/70')}
        >
          Mon statut
        </button>
      </div>

      {/* Mode : liste des livreurs */}
      {mode === 'list' && (
        loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10">
            <Loader2 className="size-7 animate-spin text-[#0D9488]" />
            <p className="text-sm text-[#1A1A1A]/55">Chargement des livreurs…</p>
          </div>
        ) : drivers.length === 0 ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
            <Truck className="mx-auto size-8 text-[#1A1A1A]/30" />
            <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>Aucun livreur disponible.</p>
            <p className="mt-1 text-xs text-[#1A1A1A]/55">Soyez le premier à vous inscrire !</p>
            <button
              onClick={() => setMode('register')}
              className="mt-3 rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-bold text-white hover:bg-[#0F766E]"
            >
              Devenir livreur
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {drivers.map((d) => {
              const zoneList = d.zones ? d.zones.split(',').map((z) => z.trim()).filter(Boolean) : []
              return (
                <article key={d.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    {/* Photo réelle du véhicule — remplace l'émoji */}
                    <SmartImg
                      sources={vehicleImageSources(d.vehicleType)}
                      alt={vehicleLabel(d.vehicleType)}
                      className="size-12 shrink-0 rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>{d.name}</h3>
                      <p className="text-[11px] text-[#1A1A1A]/55">{vehicleLabel(d.vehicleType)}{d.vehiclePlate ? ` · ${d.vehiclePlate}` : ''}</p>
                      {d.rating > 0 && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-[#F59E0B]">
                          <Star className="size-3 fill-current" /> {d.rating.toFixed(1)} · {d.totalDeliveries} livraisons
                        </p>
                      )}
                      {zoneList.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {zoneList.map((z, i) => (
                            <span key={i} className="rounded-md bg-[#F5F5F5] px-1.5 py-0.5 text-[10px] text-[#1A1A1A]/65">{z}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => { window.location.href = `tel:${d.phone.replace(/\s/g, '')}` }}
                    className="mt-3 w-full rounded-xl bg-[#0D9488]/10 py-2.5 text-sm font-bold text-[#0D9488] hover:bg-[#0D9488]/20"
                  >
                    <Phone className="size-4" /> Contacter
                  </button>
                </article>
              )
            })}
          </div>
        )
      )}

      {/* Mode : inscription */}
      {mode === 'register' && (
        registered ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#059669]">
              <Check className="size-7 text-white" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>Inscription validée</h3>
            <p className="mt-1 text-xs text-[#1A1A1A]/60">Vous êtes maintenant inscrit comme livreur de quartier.</p>
            <p className="mt-1 text-xs text-[#1A1A1A]/55">Votre profil est visible immédiatement par les citoyens.</p>
            <button
              onClick={() => { setRegistered(false); setName(''); setPhone(''); setVehiclePlate(''); setLicenseNumber(''); setExperience('') }}
              className="mt-4 w-full rounded-xl bg-[#0D9488] py-3 text-sm font-bold text-white hover:bg-[#0F766E]"
            >
              Nouvelle inscription
            </button>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
            <Input label="Nom et prénom" value={name} onChange={setName} placeholder="Mamadou Sow" />
            <Input label="Téléphone" value={phone} onChange={setPhone} placeholder="+221 77 000 00 00" type="tel" />
            <Input label="Email (optionnel)" value={email} onChange={setEmail} placeholder="mamadou@email.com" type="email" />

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">Type de véhicule</label>
              <div className="grid grid-cols-4 gap-2">
                {VEHICLE_TYPES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVehicleType(v.id)}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold transition',
                      vehicleType === v.id ? 'bg-[#0D9488] text-white' : 'bg-[#F5F5F5] text-[#1A1A1A]/70',
                    )}
                  >
                    <span className="text-xl">{v.emoji}</span>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <Input label="Plaque immatriculation (optionnel)" value={vehiclePlate} onChange={setVehiclePlate} placeholder="DK-2024-1234" />
            <Input label="N° pièce / permis (optionnel)" value={licenseNumber} onChange={setLicenseNumber} placeholder="CNI ou n° permis" />
            <Input label="Quartiers desservis (séparés par virgule)" value={zones} onChange={setZones} placeholder="Plateau, Médina, Fann" />
            <Input label="Expérience (optionnel)" value={experience} onChange={setExperience} placeholder="2 ans, débutant…" />

            <button
              onClick={handleRegister}
              disabled={submitting}
              className="w-full rounded-xl bg-[#0D9488] py-4 text-sm font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
              {submitting ? 'Envoi en cours…' : 'ENVOYER MON INSCRIPTION'}
            </button>
          </div>
        )
      )}

      {/* Mode : suivi statut */}
      {mode === 'track' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-[#0D9488]">Suivre mon inscription</p>
          <div className="mt-2 flex gap-2">
            <input
              value={trackPhone}
              onChange={(e) => setTrackPhone(e.target.value)}
              placeholder="Votre téléphone"
              className="flex-1 rounded-xl border border-[#E5E5E5] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
            />
            <button
              onClick={handleTrack}
              disabled={tracking}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              {tracking ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            </button>
          </div>
          {trackLoaded && (
            <div className="mt-3 space-y-2">
              {trackedDrivers.length === 0 ? (
                <p className="text-center text-xs text-[#1A1A1A]/50">Aucune inscription trouvée pour ce numéro.</p>
              ) : (
                trackedDrivers.map((d) => {
                  const st = driverStatusBadge(d.status)
                  return (
                    <div key={d.id} className="rounded-xl border border-[#E5E5E5] p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#1A1A1A]">{d.name}</span>
                        <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.text }}>{st.label}</span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#1A1A1A]/60">
                        <SmartImg
                          sources={vehicleImageSources(d.vehicleType)}
                          alt={vehicleLabel(d.vehicleType)}
                          className="size-4 rounded-full"
                          imgClassName="rounded-full"
                        />
                        {vehicleLabel(d.vehicleType)}{d.vehiclePlate ? ` · ${d.vehiclePlate}` : ''}
                      </p>
                      {d.zones && <p className="text-[11px] text-[#1A1A1A]/50">Zones : {d.zones}</p>}
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// 6. ItineraireView — Guidage Google Maps vers destinations clés
// ============================================================

type Destination = {
  id: string
  emoji: string
  name: string
  category: string
  lat: number
  lng: number
}

const ITINERAIRE_DESTINATIONS: ReadonlyArray<Destination> = [
  { id: 'senelec',    emoji: '⚡', name: 'Senelec',            category: 'Service public',     lat: 14.6700, lng: -17.4400 },
  { id: 'mairie',     emoji: '🏛️', name: 'Mairie de Dakar',    category: 'Administration',     lat: 14.6680, lng: -17.4390 },
  { id: 'ecole',      emoji: '🏫', name: 'École Ousmane Diop', category: 'Éducation',          lat: 14.6720, lng: -17.4380 },
  { id: 'pharmacie',  emoji: '💊', name: 'Pharmacie Plateau',  category: 'Santé',              lat: 14.6710, lng: -17.4395 },
  { id: 'marche',     emoji: '🛒', name: 'Marché Sandaga',     category: 'Commerce',           lat: 14.6655, lng: -17.4366 },
  { id: 'gare',       emoji: '🚌', name: 'Gare Routière',      category: 'Transport',          lat: 14.6690, lng: -17.4410 },
]

function ItineraireView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [locating, setLocating] = useState(false)
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(
    plate.lat != null && plate.lng != null ? { lat: plate.lat, lng: plate.lng } : null,
  )

  /**
   * Lance la navigation piétonne Google Maps vers une destination.
   * L'origine est forcée sur la position GPS de la plaque (plate.lat/lng)
   * — cela permet à un citoyen arrivant sur la plaque de lancer immédiatement
   * le guidage sans avoir à capter sa propre position (souvent refusée ou
   * imprécise en intérieur). Ouvre Google Maps dans un nouvel onglet et
   * déclenche l'annonce vocale d'Aminata DANS le geste utilisateur (clic)
   * — iOS Safari et Chrome mobile exigent ce synchronisme pour speechSynthesis.
   *
   * Si la plaque n'a pas de coordonnées GPS, on ouvre Google Maps à la
   * destination seule (l'utilisateur devra saisir son point de départ).
   */
  const launchWalkingNavigation = (dest: Destination) => {
    const params = new URLSearchParams({
      api: '1',
      destination: `${dest.lat},${dest.lng}`,
      travelmode: 'walking',
    })
    if (plate.lat != null && plate.lng != null) {
      params.set('origin', `${plate.lat},${plate.lng}`)
    }
    const url = `https://www.google.com/maps/dir/?${params.toString()}`
    // VOIX — Aminata confirme dans le geste utilisateur (iOS Safari).
    try {
      parler(
        `Je lance Google Maps pour vous guider à pied jusqu'à ${dest.name}.`,
      )
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  /** Capture la position GPS du citoyen et ouvre Google Maps. */
  const handleJeSuisIci = async () => {
    setLocating(true)
    const pos = await captureGps()
    setLocating(false)
    if (!pos) {
      toast({
        title: 'Position indisponible',
        description:
          "La géolocalisation a échoué. Autorisez l'accès à votre position.",
      })
      return
    }
    setMyPos(pos)
    toast({
      title: 'Vous êtes ici',
      description: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`,
    })
    // Optionnel : ouvrir Google Maps avec la position de l'utilisateur.
    window.open(
      `https://www.google.com/maps?q=${pos.lat},${pos.lng}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  return (
    <div className="space-y-5">
      {/* En-tête —titre + icône Map */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <Map className="size-5 text-[#0066CC]" />
          <h2 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Itinéraire
          </h2>
        </div>
        <p className="text-xs text-[#1A1A1A]/60">
          Sélectionnez une destination ci-dessous pour lancer le guidage Google
          Maps. À pied par défaut.
        </p>
      </section>

      {/* Je suis ici */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{
          background: `linear-gradient(135deg, ${COLORS.blue} 0%, #004a99 100%)`,
        }}
      >
        <div className="mb-3 flex items-center gap-2">
          <Navigation className="size-5 text-white/80" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/90">
            Ma position
          </h2>
        </div>
        <Button
          onClick={handleJeSuisIci}
          disabled={locating}
          className="w-full rounded-xl bg-white py-5 text-base text-[#0066CC] hover:bg-white/90"
        >
          {locating ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <MapPin className="size-5" />
          )}
          {locating ? 'Localisation…' : 'Je suis ici'}
        </Button>
        {myPos && (
          <div className="mt-3 rounded-xl bg-white/15 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/70">
              Point de départ
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-white">
              {myPos.lat.toFixed(5)}, {myPos.lng.toFixed(5)}
            </p>
            {plate.lat != null && plate.lng != null &&
              myPos.lat === plate.lat &&
              myPos.lng === plate.lng && (
                <p className="mt-1 text-xs text-white/70">
                  Position de la plaque #{plate.plateNumber}
                </p>
              )}
          </div>
        )}
      </section>

      {/* Liste des destinations */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Route className="size-5 text-[#0066CC]" />
          <h2 className="text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Destinations fréquentes
          </h2>
        </div>
        <ul className="space-y-2">
          {ITINERAIRE_DESTINATIONS.map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-3 rounded-xl bg-[#0066CC]/5 p-3"
            >
              {/* Photo réelle de la destination — remplace l'émoji */}
              <SmartImg
                sources={imageSourcesFor(CITY_DESTINATION_PHOTOS, d.id)}
                alt={d.name}
                className="h-10 w-10 shrink-0 rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#1A1A1A]">
                  {d.name}
                </p>
                <p className="truncate text-xs text-[#1A1A1A]/55">
                  {d.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => launchWalkingNavigation(d)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0066CC] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0055aa]"
              >
                <Footprints className="size-3.5" />
                Navigation piétonne
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

// ============================================================
// 6bis. AgendaView — Agenda Citoyen (événements du quartier)
// ------------------------------------------------------------
// Module violet #7C3AED. Fetch /api/city/events?district=…
// Affiche les événements à venir sous forme de cartes (titre, badge type,
// date, lieu, organisateur + bouton "Contacter" en tel:). Bouton
// "Publier un événement" → formulaire de création (POST /api/city/events).
// Pas d'inscription : info + contact uniquement.
// ============================================================

type CityEvent = {
  id: string
  title: string
  type: string // culturel | sportif | associatif | marche | festival
  description: string | null
  eventDate: string
  endDate: string | null
  location: string | null
  district: string | null
  organizerName: string
  organizerPhone: string
  status: string
  createdAt: string
}

const EVENT_TYPES: ReadonlyArray<{ id: string; label: string; emoji: string; color: string }> = [
  { id: 'culturel',   label: 'Culturel',          emoji: '🎭', color: '#7C3AED' },
  { id: 'sportif',    label: 'Sportif',           emoji: '⚽', color: '#059669' },
  { id: 'associatif', label: 'Associatif',        emoji: '🤝', color: '#0066CC' },
  { id: 'marche',     label: 'Marché',            emoji: '🛒', color: '#FF6B00' },
  { id: 'festival',   label: 'Festival',          emoji: '🎉', color: '#E30613' },
]

function eventTypeLabel(type: string): string {
  return EVENT_TYPES.find((t) => t.id === type)?.label ?? type
}

function eventTypeColor(type: string): string {
  return EVENT_TYPES.find((t) => t.id === type)?.color ?? '#7C3AED'
}

/** Formate une date ISO en "sam. 12 oct. · 18:00" (français compact). */
function formatEventDate(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    }) + ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return iso
  }
}

function AgendaView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [events, setEvents] = useState<CityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetchEvents = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const url = plate.district
        ? `/api/city/events?district=${encodeURIComponent(plate.district)}`
        : '/api/city/events'
      const res = await fetch(url, { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as
        | { ok: true; data: { events?: CityEvent[] } }
        | { ok: false; error?: string }
        | null
      if (json?.ok && Array.isArray(json.data?.events)) {
        setEvents(json.data.events)
      } else {
        setEvents([])
        if (json && !json.ok) setError(json.error ?? 'Service indisponible')
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau.')
      setEvents([])
    } finally {
      setLoading(false)
    }
  }, [plate.district])

  useEffect(() => {
    fetchEvents()
  }, [fetchEvents])

  if (showForm) {
    return (
      <AgendaEventForm
        plate={plate}
        onCancel={() => setShowForm(false)}
        onSuccess={() => {
          setShowForm(false)
          fetchEvents()
        }}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Bandeau d'introduction */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{
          background: `linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)`,
        }}
      >
        <div className="mb-2 flex items-center gap-2">
          <Calendar className="size-5 text-white/80" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/90">
            Événements de votre quartier
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-white/85">
          Concerts, tournois, marchés, festivals, actions associatives :
          tout ce qui se prépare près de chez vous. Contactez directement
          l&apos;organisateur pour plus d&apos;informations.
        </p>
      </section>

      {/* Bouton "Publier un événement" */}
      <button
        type="button"
        onClick={() => setShowForm(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] px-4 py-4 text-sm font-bold uppercase tracking-wide text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#6D28D9]"
      >
        <Plus className="size-5" />
        Publier un événement
      </button>

      {/* Liste des événements */}
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <Loader2 className="size-7 animate-spin text-[#7C3AED]" />
          <p className="text-sm text-[#1A1A1A]/55">Chargement de l&apos;agenda…</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-8 text-[#E30613]" />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
            {error}
          </p>
          <p className="mt-1 text-xs text-[#1A1A1A]/55">
            Réessayez dans quelques instants.
          </p>
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          {/* Photo réelle — remplace l'émoji d'état vide */}
          <SmartImg
            sources={imageSourcesFor(CITY_MODULE_IMAGES, 'evenements')}
            alt="Événements à venir"
            className="h-28 w-full rounded-xl"
          />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
            Aucun événement à venir dans votre quartier
          </p>
          <p className="mt-1 text-xs text-[#1A1A1A]/55">
            Soyez le premier à publier un événement culturel, sportif ou associatif.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Compteur résultats */}
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">
              {events.length} événement{events.length > 1 ? 's' : ''} à venir
            </span>
          </div>

          {/* Cartes événements — style event card avec badge date noir */}
          {events.map((ev) => {
            const color = eventTypeColor(ev.type)
            const typeLabel = eventTypeLabel(ev.type)
            // Badge date style DealCard (ex: "15" + "DEC")
            const dateObj = new Date(ev.eventDate)
            const dayNum = dateObj.getDate()
            const monthShort = dateObj
              .toLocaleDateString('fr-FR', { month: 'short' })
              .replace('.', '')
              .toUpperCase()
            const timeStr = dateObj.toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            })
            return (
              <article
                key={ev.id}
                className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md"
              >
                {/* Bandeau couleur type événement */}
                <div
                  className="flex h-16 w-full items-center justify-between px-4"
                  style={{ backgroundColor: color }}
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                    <SmartImg
                      sources={imageSourcesFor(CITY_EVENT_PHOTOS, ev.type)}
                      alt={typeLabel}
                      className="size-8 rounded-full ring-1 ring-white/40"
                      imgClassName="rounded-full"
                    />
                    {typeLabel}
                  </span>
                </div>

                {/* Corps carte */}
                <div className="p-4">
                  <div className="flex items-start gap-3">
                    {/* Badge date circulaire noir (style image jointe) */}
                    <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#1A1A1A] text-white">
                      <span className="text-lg font-bold leading-none">{dayNum}</span>
                      <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">{monthShort}</span>
                    </div>

                    {/* Titre + lieu + heure + organisateur */}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold leading-tight text-[#1A1A1A]" style={TITLE_FONT}>
                        {ev.title}
                      </h3>
                      {ev.location && ev.location.trim().length > 0 && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#1A1A1A]/60">
                          <MapPin className="size-3" /> {ev.location}
                        </p>
                      )}
                      <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#1A1A1A]/70">
                        <Clock className="size-3" /> {timeStr}
                      </p>
                      {ev.organizerName && (
                        <p className="mt-0.5 text-[10px] text-[#1A1A1A]/45">par {ev.organizerName}</p>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  {ev.description && ev.description.trim().length > 0 && (
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#1A1A1A]/65">
                      {ev.description}
                    </p>
                  )}

                  {/* Bouton Contacter */}
                  {ev.organizerPhone && (
                    <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#1A1A1A]/5 pt-3">
                      <a
                        href={`tel:${ev.organizerPhone}`}
                        onClick={() => {
                          // VOIX — Aminata confirme l'appel (geste iOS).
                          try {
                            parler(`J'appelle ${ev.organizerName}.`)
                          } catch {
                            /* ignore — synthèse vocale indisponible */
                          }
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#6D28D9]"
                      >
                        <Phone className="size-3.5" />
                        Contacter
                      </a>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Formulaire de publication d&apos;un événement — POST /api/city/events. */
function AgendaEventForm({
  plate,
  onCancel,
  onSuccess,
}: {
  plate: CityPlate
  onCancel: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const [type, setType] = useState<'culturel' | 'sportif' | 'associatif' | 'marche' | 'festival'>('culturel')
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [organizerName, setOrganizerName] = useState('')
  const [organizerPhone, setOrganizerPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      toast({ title: 'Titre requis', description: 'Indiquez un titre d&apos;au moins 3 caractères.' })
      return
    }
    if (!eventDate) {
      toast({ title: 'Date requise', description: 'Sélectionnez la date de l&apos;événement.' })
      return
    }
    if (organizerName.trim().length < 2) {
      toast({ title: 'Organisateur requis', description: 'Indiquez le nom de l&apos;organisateur.' })
      return
    }
    if (organizerPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    // VOIX — Aminata confirme la publication DANS le geste utilisateur.
    try {
      parler('Votre événement a été publié.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          title: title.trim(),
          description: description.trim() || null,
          eventDate,
          location: location.trim() || null,
          district: plate.district ?? null,
          organizerName: organizerName.trim(),
          organizerPhone: organizerPhone.trim(),
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        error?: string
      } | null
      if (json?.ok) {
        setSubmitted(true)
      } else {
        toast({
          title: 'Erreur',
          description: json?.error || 'Publication impossible.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-full shadow-lg"
          style={{ background: '#7C3AED' }}
        >
          <Check className="size-10 text-white" />
        </div>
        <h2 className="mt-5 text-xl font-bold text-[#7C3AED]" style={TITLE_FONT}>
          Événement publié !
        </h2>
        <p className="mt-2 text-sm text-[#1A1A1A]/70">
          Votre événement « {title.trim()} » est désormais visible par les
          citoyens du quartier.
        </p>
        <Button
          onClick={onSuccess}
          className="mt-6 w-full rounded-xl py-4 text-white"
          style={{ background: '#7C3AED' }}
        >
          Retour à l&apos;agenda
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header avec retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1A1A1A] shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Publier un événement
          </h2>
          <p className="text-xs text-[#1A1A1A]/55">
            Plaque #{plate.plateNumber} · {plate.district ?? 'Dakar'}
          </p>
        </div>
      </div>

      {/* Type select */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-2 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Type d&apos;événement <span className="text-[#E30613]">*</span>
        </label>
        <div className="grid grid-cols-3 gap-2">
          {EVENT_TYPES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id as typeof type)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-2.5 text-xs font-bold uppercase tracking-wide transition-all',
                type === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
              )}
              style={
                type === opt.id
                  ? { backgroundColor: opt.color, borderColor: opt.color }
                  : { borderColor: '#d5d3d4' }
              }
            >
              <SmartImg
                sources={imageSourcesFor(CITY_EVENT_PHOTOS, opt.id)}
                alt={opt.label}
                className="size-8 rounded-full"
                imgClassName="rounded-full"
              />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Titre */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Titre <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex : Concert de fin d&apos;année, Tournoi de foot…"
          maxLength={120}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Date */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Date et heure <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="datetime-local"
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Lieu */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Lieu
        </label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Ex : Place publique, Salle des fêtes…"
          maxLength={120}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Description */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Description
        </label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Programme, tarifs, informations pratiques…"
          rows={3}
          maxLength={800}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Organisateur — nom */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Nom de l&apos;organisateur <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="text"
          value={organizerName}
          onChange={(e) => setOrganizerName(e.target.value)}
          placeholder="Ex : Association Joal-Jack, Comité de quartier…"
          maxLength={80}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Organisateur — téléphone */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Téléphone <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="tel"
          value={organizerPhone}
          onChange={(e) => setOrganizerPhone(e.target.value)}
          placeholder="+221 77 000 00 00"
          maxLength={20}
          autoComplete="tel"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
        />
      </div>

      {/* Submit */}
      <Button
        onClick={handleSubmit}
        disabled={submitting}
        className="w-full rounded-xl py-5 text-base font-bold uppercase tracking-wide text-white"
        style={{ background: '#7C3AED' }}
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Publication…
          </>
        ) : (
          <>
            <Send className="size-4" />
            Publier l&apos;événement
          </>
        )}
      </Button>
    </div>
  )
}

// ============================================================
// 6ter. LostFoundView — Objets trouvés / perdus du quartier
// ------------------------------------------------------------
// Module vert #059669. Fetch /api/city/lost-found?district=…
// Deux sous-onglets « Objets perdus » (type=lost) / « Objets trouvés »
// (type=found) via ServiceCardList. Bouton "Déclarer un objet" →
// formulaire de création (POST /api/city/lost-found). Note d&apos;expiration
// affichée si expiresAt est dans moins de 7 jours (transfert mairie).
// ============================================================

type CityLostFound = {
  id: string
  type: string // lost | found
  itemCategory: string // identite | telephone | cles | portefeuille | autre
  title: string
  description: string | null
  district: string | null
  depositLocation: string | null
  depositType: string // commerce | mairie
  contactPhone: string
  status: string
  expiresAt: string | null
  createdAt: string
}

const LOST_FOUND_TABS: ReadonlyArray<ServiceCard> = [
  { id: 'lost',  label: 'Objets perdus',  emoji: '🔎', desc: 'Vous avez perdu quelque chose', sub: 'DÉCLARATIONS DE PERTE',       bg: '#FF6B00', text: '#FFFFFF' },
  { id: 'found', label: 'Objets trouvés', emoji: '💎', desc: 'Vous avez trouvé quelque chose', sub: 'OBJETS RÉCUPÉRÉS', bg: '#059669', text: '#FFFFFF' },
]

const LOST_FOUND_CATEGORIES: ReadonlyArray<{
  id: string
  label: string
  emoji: string
  color: string
}> = [
  { id: 'identite',     label: 'Identité',     emoji: '🪪', color: '#0066CC' },
  { id: 'telephone',    label: 'Téléphone',    emoji: '📱', color: '#7C3AED' },
  { id: 'cles',         label: 'Clés',         emoji: '🔑', color: '#FF6B00' },
  { id: 'portefeuille', label: 'Portefeuille', emoji: '👛', color: '#E30613' },
  { id: 'autre',        label: 'Autre',        emoji: '📦', color: '#6B7280' },
]

function lostFoundCategoryLabel(cat: string): string {
  return LOST_FOUND_CATEGORIES.find((c) => c.id === cat)?.label ?? cat
}

function lostFoundCategoryColor(cat: string): string {
  return LOST_FOUND_CATEGORIES.find((c) => c.id === cat)?.color ?? '#059669'
}

/**
 * Calcule le nombre de jours avant expiration d&apos;un objet.
 * Retourne null si expiresAt est absent ou déjà dépassé.
 */
function daysUntilExpiry(expiresAt: string | null): number | null {
  if (!expiresAt) return null
  const diff = new Date(expiresAt).getTime() - Date.now()
  if (diff <= 0) return null
  return Math.ceil(diff / (24 * 60 * 60 * 1000))
}

function LostFoundView({ plate }: { plate: CityPlate }) {
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [items, setItems] = useState<CityLostFound[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetchItems = useCallback(async (type: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ type })
      if (plate.district) params.set('district', plate.district)
      const res = await fetch(`/api/city/lost-found?${params.toString()}`, {
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: true; data: { items?: CityLostFound[] } }
        | { ok: false; error?: string }
        | null
      if (json?.ok && Array.isArray(json.data?.items)) {
        setItems(json.data.items)
      } else {
        setItems([])
        if (json && !json.ok) setError(json.error ?? 'Service indisponible')
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau.')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [plate.district])

  useEffect(() => {
    if (selectedType) fetchItems(selectedType)
  }, [selectedType, fetchItems])

  if (showForm) {
    return (
      <LostFoundForm
        plate={plate}
        onCancel={() => setShowForm(false)}
        onSuccess={() => {
          setShowForm(false)
          if (selectedType) fetchItems(selectedType)
        }}
      />
    )
  }

  // Page d&apos;accueil du module : deux cartes (perdus / trouvés) + bouton déclarer.
  if (!selectedType) {
    return (
      <div className="space-y-4">
        {/* Bandeau d&apos;introduction */}
        <section
          className="rounded-2xl p-4 text-white shadow-sm"
          style={{
            background: `linear-gradient(135deg, #059669 0%, #047857 100%)`,
          }}
        >
          <div className="mb-2 flex items-center gap-2">
            <Package className="size-5 text-white/80" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-white/90">
              Solidarité du quartier
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-white/85">
            Vous avez perdu ou trouvé un objet ? Déclarez-le ici pour que vos
            voisins puissent vous contacter. Les objets trouvés sont conservés
            30 jours puis transférés à la mairie.
          </p>
        </section>

        {/* Bouton "Déclarer un objet" */}
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 py-4 text-sm font-bold uppercase tracking-wide text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#047857]"
        >
          <Plus className="size-5" />
          Déclarer un objet
        </button>

        {/* Deux cartes : perdus / trouvés */}
        <ServiceCardList
          cards={LOST_FOUND_TABS}
          onSelect={(id) => setSelectedType(id)}
        />
      </div>
    )
  }

  // Page d&apos;une catégorie (perdus OU trouvés)
  return (
    <div className="space-y-3">
      <ServiceBackButton
        label="Retour aux catégories"
        onClick={() => setSelectedType(null)}
      />

      {/* En-tête couleur selon le type */}
      <section
        className="rounded-2xl p-4 text-white shadow-sm"
        style={{
          background:
            selectedType === 'lost'
              ? `linear-gradient(135deg, #FF6B00 0%, #EA580C 100%)`
              : `linear-gradient(135deg, #059669 0%, #047857 100%)`,
        }}
      >
        <div className="flex items-center gap-2">
          <SmartImg
            sources={imageSourcesFor(CITY_CARD_PHOTOS, selectedType ?? 'lost')}
            alt={selectedType === 'lost' ? 'Objets perdus' : 'Objets trouvés'}
            className="size-9 rounded-full ring-2 ring-white/40"
            imgClassName="rounded-full"
          />
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/90">
            {selectedType === 'lost' ? 'Objets perdus' : 'Objets trouvés'}
          </h2>
        </div>
        <p className="mt-1 text-xs text-white/85">
          {selectedType === 'lost'
            ? 'Aidez vos voisins à retrouver leurs biens perdus.'
            : 'Vous avez perdu quelque chose ? Contactez la personne qui l\'a trouvé.'}
        </p>
      </section>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <Loader2 className="size-7 animate-spin text-[#059669]" />
          <p className="text-sm text-[#1A1A1A]/55">Chargement…</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-8 text-[#E30613]" />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
            {error}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          {/* Photo réelle — remplace l'émoji d'état vide */}
          <SmartImg
            sources={imageSourcesFor(CITY_MODULE_IMAGES, 'recherche')}
            alt="Objets déclarés"
            className="h-28 w-full rounded-xl"
          />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
            Aucun objet déclaré pour le moment
          </p>
          <p className="mt-1 text-xs text-[#1A1A1A]/55">
            Soyez le premier à déclarer un objet perdu ou trouvé.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#047857]"
          >
            <Plus className="size-3.5" />
            Déclarer un objet
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Compteur */}
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#059669]">
              {items.length} objet{items.length > 1 ? 's' : ''}
            </span>
          </div>

          {items.map((item) => {
            const catColor = lostFoundCategoryColor(item.itemCategory)
            const days = daysUntilExpiry(item.expiresAt)
            const showExpiry = days != null && days <= 7
            const depositLabel =
              item.depositType === 'mairie'
                ? 'Déposé à la mairie'
                : item.depositLocation
                  ? `Déposé à : ${item.depositLocation}`
                  : null
            return (
              <article
                key={item.id}
                className="relative overflow-hidden rounded-2xl bg-white p-4 shadow-sm"
                style={{ borderLeft: `4px solid ${catColor}` }}
              >
                {/* En-tête : badge catégorie + date relative */}
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{ backgroundColor: `${catColor}15`, color: catColor }}
                  >
                    <SmartImg
                      sources={imageSourcesFor(CITY_ITEM_PHOTOS, item.itemCategory)}
                      alt={lostFoundCategoryLabel(item.itemCategory)}
                      className="size-4 rounded-full"
                      imgClassName="rounded-full"
                    />
                    {lostFoundCategoryLabel(item.itemCategory)}
                  </span>
                  <span className="text-[10px] font-medium text-[#1A1A1A]/55">
                    {relTime(item.createdAt)}
                  </span>
                </div>

                {/* Titre */}
                <h3 className="text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                  {item.title}
                </h3>

                {/* Description */}
                {item.description && item.description.trim().length > 0 && (
                  <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-[#1A1A1A]/75">
                    {item.description}
                  </p>
                )}

                {/* Lieu de dépôt */}
                {depositLabel && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-[#1A1A1A]/65">
                    <MapPin className="size-3" />
                    {depositLabel}
                  </p>
                )}

                {/* Note d&apos;expiration (≤ 7 jours) */}
                {showExpiry && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#FF6B00]/10 px-2 py-1 text-[11px] font-semibold text-[#FF6B00]">
                    <AlertTriangle className="size-3" />
                    Expire dans {days} jour{days! > 1 ? 's' : ''} — sera déposé à la mairie
                  </p>
                )}

                {/* Bouton Contacter */}
                <div className="mt-3 flex items-center justify-end border-t border-[#1A1A1A]/5 pt-3">
                  <a
                    href={`tel:${item.contactPhone}`}
                    onClick={() => {
                      // VOIX — Aminata confirme l&apos;appel (geste iOS).
                      try {
                        parler('Mise en relation avec le contact.')
                      } catch {
                        /* ignore — synthèse vocale indisponible */
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#047857]"
                  >
                    <Phone className="size-3.5" />
                    Contacter
                  </a>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Formulaire de déclaration d&apos;objet perdu/trouvé — POST /api/city/lost-found. */
function LostFoundForm({
  plate,
  onCancel,
  onSuccess,
}: {
  plate: CityPlate
  onCancel: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const [type, setType] = useState<'lost' | 'found'>('lost')
  const [itemCategory, setItemCategory] = useState<string>('identite')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [depositLocation, setDepositLocation] = useState('')
  const [depositType, setDepositType] = useState<'commerce' | 'mairie'>('commerce')
  const [contactPhone, setContactPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      toast({ title: 'Titre requis', description: 'Indiquez un titre d&apos;au moins 3 caractères.' })
      return
    }
    if (contactPhone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone.' })
      return
    }
    // VOIX — Aminata confirme la déclaration DANS le geste utilisateur.
    try {
      parler('Votre déclaration a été enregistrée.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/lost-found', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          itemCategory,
          title: title.trim(),
          description: description.trim() || null,
          district: plate.district ?? null,
          depositLocation: depositType === 'mairie' ? null : depositLocation.trim() || null,
          depositType,
          contactPhone: contactPhone.trim(),
          plateId: plate.id,
          qrToken: plate.qrToken,
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        error?: string
      } | null
      if (json?.ok) {
        setSubmitted(true)
      } else {
        toast({
          title: 'Erreur',
          description: json?.error || 'Déclaration impossible.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-full shadow-lg"
          style={{ background: '#059669' }}
        >
          <Check className="size-10 text-white" />
        </div>
        <h2 className="mt-5 text-xl font-bold text-[#059669]" style={TITLE_FONT}>
          Déclaration enregistrée !
        </h2>
        <p className="mt-2 text-sm text-[#1A1A1A]/70">
          Votre déclaration « {title.trim()} » est visible par les citoyens du quartier.
        </p>
        <Button
          onClick={onSuccess}
          className="mt-6 w-full rounded-xl bg-[#059669] py-4 text-white hover:bg-[#047857]"
        >
          Retour aux objets
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header avec retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1A1A1A] shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Déclarer un objet
          </h2>
          <p className="text-xs text-[#1A1A1A]/55">
            Plaque #{plate.plateNumber} · {plate.district ?? 'Dakar'}
          </p>
        </div>
      </div>

      {/* Type : perdu / trouvé */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-2 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Type de déclaration <span className="text-[#E30613]">*</span>
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'lost',  label: 'Objet perdu',  color: '#FF6B00', emoji: '🔎' },
              { id: 'found', label: 'Objet trouvé', color: '#059669', emoji: '💎' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-bold uppercase tracking-wide transition-all',
                type === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
              )}
              style={
                type === opt.id
                  ? { backgroundColor: opt.color, borderColor: opt.color }
                  : { borderColor: '#d5d3d4' }
              }
            >
              <SmartImg
                sources={imageSourcesFor(CITY_CARD_PHOTOS, opt.id)}
                alt={opt.label}
                className="size-6 rounded-full"
                imgClassName="rounded-full"
              />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catégorie */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Catégorie <span className="text-[#E30613]">*</span>
        </label>
        <select
          value={itemCategory}
          onChange={(e) => setItemCategory(e.target.value)}
          className="w-full rounded-xl border-2 border-[#d5d3d4] bg-white px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
        >
          {LOST_FOUND_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </div>

      {/* Titre */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Titre <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex : CNI perdue rue 12, iPhone 11 noir trouvé…"
          maxLength={120}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
        />
      </div>

      {/* Description */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Description
        </label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Couleur, marque, particularités, circonstances…"
          rows={3}
          maxLength={500}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
        />
      </div>

      {/* Type de dépôt (commerce / mairie) */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-2 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Lieu de dépôt
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'commerce', label: 'Chez un commerce', emoji: '🏪' },
              { id: 'mairie',   label: 'À la mairie',       emoji: '🏛️' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDepositType(opt.id)}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-xs font-bold uppercase tracking-wide transition-all',
                depositType === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
              )}
              style={
                depositType === opt.id
                  ? { backgroundColor: '#059669', borderColor: '#059669' }
                  : { borderColor: '#d5d3d4' }
              }
            >
              <SmartImg
                sources={imageSourcesFor(CITY_ITEM_PHOTOS, opt.id)}
                alt={opt.label}
                className="size-6 rounded-full"
                imgClassName="rounded-full"
              />
              {opt.label}
            </button>
          ))}
        </div>
        {depositType === 'commerce' && (
          <input
            type="text"
            value={depositLocation}
            onChange={(e) => setDepositLocation(e.target.value)}
            placeholder="Nom du commerce : Ex : Boutique Alizé"
            maxLength={120}
            className="mt-3 w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
          />
        )}
      </div>

      {/* Téléphone de contact */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>
          Téléphone de contact <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="tel"
          value={contactPhone}
          onChange={(e) => setContactPhone(e.target.value)}
          placeholder="+221 77 000 00 00"
          maxLength={20}
          autoComplete="tel"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
        />
        <p className="mt-1 text-xs text-[#1A1A1A]/50">
          Visible par les citoyens pour vous contacter.
        </p>
      </div>

      {/* Submit */}
      <Button
        onClick={handleSubmit}
        disabled={submitting}
        className="w-full rounded-xl bg-[#059669] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#047857]"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Enregistrement…
          </>
        ) : (
          <>
            <Send className="size-4" />
            Déclarer l&apos;objet
          </>
        )}
      </Button>
    </div>
  )
}

// ============================================================
// 7. AnnoncesView — Annonces municipales (avec TTS)
// ============================================================

type Announcement = {
  id: string
  title: string
  message: string
  priority: 'urgent' | 'info' | 'normal'
  targetDistrict: string | null
  status: 'active' | 'scheduled' | 'archived'
  broadcastHours: string | null
  audioText?: string | null
}

function AnnoncesView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [annonces, setAnnonces] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Empêche la double lecture automatique de la première annonce en StrictMode.
  const autoSpokenRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    ;(async () => {
      try {
        const res = await fetch('/api/city/announcements', {
          cache: 'no-store',
        })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { announcements?: Announcement[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (!json?.ok || !Array.isArray(json.data?.announcements)) {
          setError(json?.error ?? 'Service indisponible')
          setAnnonces([])
          return
        }
        // Filtre : status active/scheduled + ciblage district (null = tous).
        const filtered = json.data.announcements.filter((a) => {
          const statusOk = a.status === 'active' || a.status === 'scheduled'
          const districtOk =
            a.targetDistrict == null ||
            a.targetDistrict === '' ||
            a.targetDistrict === plate.district
          return statusOk && districtOk
        })
        setAnnonces(filtered)
        // Lecture automatique de la première annonce après le fetch.
        // (On évite la double exécution en StrictMode via un ref.)
        if (filtered.length > 0 && !autoSpokenRef.current) {
          autoSpokenRef.current = true
          try {
            parler(
              filtered[0].audioText || filtered[0].message,
            )
          } catch {
            /* synthèse vocale indisponible */
          }
        }
      } catch {
        if (cancelled) return
        setError('Connexion impossible. Vérifiez votre réseau.')
        setAnnonces([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [plate.district])

  const handleEcouter = (a: Announcement) => {
    try {
      parler(a.audioText || a.message)
    } catch {
      /* ignore */
    }
    toast({
      title: 'Lecture en cours',
      description: a.title,
    })
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16">
        <Loader2 className="size-8 animate-spin text-[#FF6B00]" />
        <p className="text-sm text-[#1A1A1A]/55">
          Chargement des annonces municipales…
        </p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        <AlertTriangle className="mx-auto size-10 text-[#E30613]" />
        <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
          {error}
        </p>
        <p className="mt-1 text-xs text-[#1A1A1A]/55">
          Réessayez dans quelques instants.
        </p>
      </div>
    )
  }

  if (annonces.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        {/* Photo réelle — remplace l'émoji d'état vide */}
        <SmartImg
          sources={imageSourcesFor(CITY_MODULE_IMAGES, 'annonce')}
          alt="Annonces municipales"
          className="h-28 w-full rounded-xl"
        />
        <p className="mt-3 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
          Aucune annonce municipale pour le moment.
        </p>
        <p className="mt-1 text-xs text-[#1A1A1A]/55">
          Les messages de la mairie apparaîtront ici.
        </p>
      </div>
    )
  }

  const priorityConfig: Record<
    Announcement['priority'],
    { label: string; bg: string; text: string }
  > = {
    urgent: { label: 'URGENT', bg: '#E30613', text: '#FFFFFF' },
    info:   { label: 'INFO',    bg: '#0066CC', text: '#FFFFFF' },
    normal: { label: 'NORMAL',  bg: '#6B4C9A', text: '#FFFFFF' },
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-[#1A1A1A]/60">
          {annonces.length} annonce{annonces.length > 1 ? 's' : ''} municipale{annonces.length > 1 ? 's' : ''}
        </h2>
        <Badge className="bg-[#FF6B00]/10 text-[#FF6B00]">
          <Check className="size-3" />
          Info mairie
        </Badge>
      </div>

      {annonces.map((a) => {
        const p = priorityConfig[a.priority]
        return (
          <article
            key={a.id}
            className="rounded-2xl bg-white p-4 shadow-sm"
            style={{ borderLeft: `4px solid ${p.bg}` }}
          >
            {/* Badge priorité */}
            <div className="mb-2 flex items-center gap-2">
              <span
                className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: p.bg, color: p.text }}
              >
                {p.label}
              </span>
              {a.targetDistrict && (
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#1A1A1A]/45">
                  {a.targetDistrict}
                </span>
              )}
            </div>

            {/* Titre */}
            <h3 className="text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              {a.title}
            </h3>

            {/* Message */}
            <p className="mt-1.5 text-sm leading-relaxed text-[#1A1A1A]/75">
              {a.message}
            </p>

            {/* Heures de diffusion */}
            {a.broadcastHours && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-[#1A1A1A]/55">
                <Clock className="size-3" />
                Diffusion : {a.broadcastHours}
              </p>
            )}

            {/* Bouton écouter */}
            <button
              onClick={() => handleEcouter(a)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FF6B00] py-2.5 text-sm font-bold text-white transition hover:bg-[#e55f00]"
            >
              <Volume2 className="size-4" />
              Écouter
            </button>
          </article>
        )
      })}
    </div>
  )
}

// ============================================================
// 8. SanteView — Pharmacie de garde + pharmacies + centres de santé
//    & cliniques + médecins de la ville
// ============================================================

// Fournisseur de santé — Task 11B : données dynamiques depuis
// /api/city/health-providers (public, no auth). Chaque provider possède un
// `type` qui détermine à quel sous-onglet il appartient :
//   • 'pharmacie'     → onglet « Pharmacie de garde » (isOnDuty si de garde)
//   • 'medecin'       → onglet « Médecins » (specialty affichée si dispo)
//   • 'clinique'      → onglet « Cliniques »
//   • 'centre_sante'  → onglet « Centre de santé »
type HealthProvider = {
  id: string
  type: 'pharmacie' | 'medecin' | 'clinique' | 'centre_sante'
  name: string
  phone?: string | null
  whatsapp?: string | null
  address?: string | null
  hours?: string | null
  specialty?: string | null
  isOnDuty?: boolean | null
  isOpenNow?: boolean | null
  lat?: number | null
  lng?: number | null
}

// Sous-onglets du module Santé — liste verticale (patron SubTabList).
// Chaque onglet filtre côté client les providers renvoyés par
// /api/city/health-providers (par champ `type`) :
//   • pharmacie    → type === 'pharmacie'    (badge « De garde » si isOnDuty)
//   • medecins     → type === 'medecin'      (specialty affichée si dispo)
//   • cliniques    → type === 'clinique'
//   • centre-sante → type === 'centre_sante'
// Onglet par défaut : « Pharmacie de garde ».
type SanteTabId = 'pharmacie' | 'medecins' | 'cliniques' | 'centre-sante'

const SANTE_TABS: ReadonlyArray<{
  id: SanteTabId
  label: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
}> = [
  { id: 'pharmacie',    label: 'Pharmacie de garde', icon: Pill,        bg: AMINATA_TOKENS.vert,      text: '#FFFFFF', emoji: '💊',     desc: 'Pharmacies ouvertes maintenant',          sub: 'URGENCES & GARDE' },
  { id: 'medecins',     label: 'Médecins',           icon: Stethoscope, bg: AMINATA_TOKENS.violet,   text: '#FFFFFF', emoji: '👨‍⚕️',  desc: 'Médecins généralistes et spécialistes',   sub: 'CONSULTATIONS' },
  { id: 'cliniques',    label: 'Cliniques',          icon: Building2,   bg: AMINATA_TOKENS.bleu,     text: '#FFFFFF', emoji: '🏥',     desc: 'Cliniques et polycliniques',              sub: 'SOINS SPÉCIALISÉS' },
  { id: 'centre-sante', label: 'Centre de santé',    icon: HeartPulse,  bg: AMINATA_TOKENS.bleuClair, text: '#FFFFFF', emoji: '❤️',    desc: 'Centres de santé de quartier',            sub: 'SOINS PRIMAIRES' },
]

function SanteView({ plate }: { plate: CityPlate }) {
  // Helper générique — accepte tout objet ayant lat/lng (pharmacie,
  // centre de santé, médecin). Si lat/lng manquant, on renvoie l'accueil
  // Google Maps (pas de destination sans coordonnées).
  const buildDirectionsUrl = (place: {
    lat?: number | null
    lng?: number | null
  }): string => {
    if (place.lat == null || place.lng == null) {
      return 'https://www.google.com/maps'
    }
    const params = new URLSearchParams({
      api: '1',
      destination: `${place.lat},${place.lng}`,
      travelmode: 'walking',
    })
    if (plate.lat != null && plate.lng != null) {
      params.set('origin', `${plate.lat},${plate.lng}`)
    }
    return `https://www.google.com/maps/dir/?${params.toString()}`
  }

  // Gradient de bordure gauche par section (vert / bleu / violet).
  const gradientVert = `linear-gradient(180deg, ${AMINATA_TOKENS.vertClair} 0%, ${AMINATA_TOKENS.vert} 100%)`
  const gradientBleu = `linear-gradient(180deg, ${AMINATA_TOKENS.bleuClair} 0%, ${AMINATA_TOKENS.bleu} 100%)`
  const gradientViolet = `linear-gradient(180deg, #8B5CB8 0%, ${AMINATA_TOKENS.violet} 100%)`

  const plateSubtitle = plate.district
    ? `Plaque #${plate.plateNumber} · ${plate.district}`
    : `Plaque #${plate.plateNumber}`

  // --- Sous-onglets Santé (cartes pleine largeur style page d'accueil) ---
  // null = liste des cartes catégories (style page d'accueil).
  // non-null = page d'infos de la catégorie sélectionnée + bouton retour.
  // On filtre côté client les providers renvoyés par /api/city/health-providers
  // selon l'onglet actif (champ `type`).
  const [activeSanteTab, setActiveSanteTab] = useState<SanteTabId | null>(null)

  // --- Fetch des fournisseurs de santé depuis /api/city/health-providers ---
  // Route publique (citoyen), pas d'auth. Si la plaque a un district, on le
  // passe en query param pour filtrer côté serveur. Chargement au mount,
  // non paginé, sans rechargement au changement d'onglet (cache local).
  const [providers, setProviders] = useState<HealthProvider[]>([])
  const [loadingProviders, setLoadingProviders] = useState(true)
  const [providerError, setProviderError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoadingProviders(true)
    setProviderError(null)
    ;(async () => {
      try {
        const url = plate.district
          ? `/api/city/health-providers?district=${encodeURIComponent(plate.district)}`
          : '/api/city/health-providers'
        const res = await fetch(url, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { providers?: HealthProvider[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.providers)) {
          setProviders(json.data.providers)
        } else {
          setProviders([])
          if (json && !json.ok) {
            setProviderError(json.error ?? 'Service indisponible')
          }
        }
      } catch {
        if (!cancelled) {
          setProviders([])
          setProviderError('Connexion impossible. Vérifiez votre réseau.')
        }
      } finally {
        if (!cancelled) setLoadingProviders(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [plate.district])

  // Filtres par type — useMemo pour éviter le recalcul à chaque render.
  const pharmacieList = useMemo(
    () => providers.filter((p) => p.type === 'pharmacie'),
    [providers],
  )
  const medecinList = useMemo(
    () => providers.filter((p) => p.type === 'medecin'),
    [providers],
  )
  const cliniqueList = useMemo(
    () => providers.filter((p) => p.type === 'clinique'),
    [providers],
  )
  const centreSanteList = useMemo(
    () => providers.filter((p) => p.type === 'centre_sante'),
    [providers],
  )

  // État vide partagé — affiché quand un sous-onglet ne contient aucun
  // provider. Le message explique que la mairie n'a pas encore saisi les
  // données et propose un repli vers le secrétariat municipal.
  const renderEmpty = () => (
    <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
      <HeartPulse className="mx-auto size-8 text-[#FF6B00]/50" />
      <p className="mt-2 text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
        Aucun établissement de santé enregistré pour le moment.
      </p>
      <p className="mt-1 text-xs text-[#1A1A1A]/60">
        La mairie n'a pas encore saisi ces données.
      </p>
      <p className="mt-2 text-xs text-[#1A1A1A]/55">
        Contactez le secrétariat de la mairie pour plus d'informations.
      </p>
    </div>
  )

  // État de chargement partagé — spinner + message discret.
  const renderLoading = () => (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <Loader2 className="size-6 animate-spin text-[#00A651]" />
      <p className="text-sm text-[#1A1A1A]/55">Chargement des établissements…</p>
    </div>
  )

  // État d'erreur réseau partagé — message + repli.
  const renderError = () => (
    <div className="rounded-2xl bg-[#FF6B00]/5 p-6 text-center">
      <p className="text-sm font-semibold text-[#1A1A1A]" style={TITLE_FONT}>
        Impossible de charger les établissements de santé.
      </p>
      <p className="mt-1 text-xs text-[#1A1A1A]/60">
        {providerError ?? 'Vérifiez votre connexion et réessayez.'}
      </p>
    </div>
  )

  // Carte générique d'un fournisseur de santé — réutilise la mise en page
  // existante (carte blanche + bordure gauche dégradée + boutons Appeler /
  // Y aller + WhatsApp optionnel + badges Ouvert maintenant / De garde).
  // `accentColor` / `gradient` varient selon le type (vert pharmacie, bleu
  // clinique/centre, violet médecin).
  const renderProviderCard = (
    p: HealthProvider,
    idx: number,
    accentColor: string,
    gradient: string,
    voiceConfirm: string,
  ) => (
    <li
      key={p.id}
      className="aminata-card-enter relative overflow-hidden rounded-2xl bg-white p-3.5 transition-all duration-300 hover:-translate-y-0.5"
      style={{
        borderLeft: `4px solid`,
        borderImageSlice: 1,
        borderImageSource: gradient,
        boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
        animationDelay: `${Math.min(idx * 0.07, 0.4)}s`,
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-1"
        style={{ background: gradient }}
      />
      <div className="flex items-start justify-between gap-2">
        <p
          className="truncate text-[14px] font-bold"
          style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
        >
          {p.name}
        </p>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {p.isOpenNow && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
              style={{ backgroundColor: AMINATA_TOKENS.vert }}
            >
              <span className="aminata-pulse inline-block size-1.5 rounded-full bg-white" aria-hidden />
              Ouvert maintenant
            </span>
          )}
          {p.type === 'pharmacie' && p.isOnDuty && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm"
              style={{ color: AMINATA_TOKENS.vert }}
            >
              🌙 De garde
            </span>
          )}
        </div>
      </div>
      {p.type === 'medecin' && p.specialty && p.specialty.trim().length > 0 && (
        <p className="mt-0.5 text-[11px] font-bold" style={{ color: AMINATA_TOKENS.violet }}>
          {p.specialty}
        </p>
      )}
      {p.address && p.address.trim().length > 0 && (
        <p className="mt-0.5 truncate text-[11px]" style={{ color: AMINATA_TOKENS.gris }}>
          {p.address}
        </p>
      )}
      {p.hours && p.hours.trim().length > 0 && (
        <p className="mt-0.5 text-[11px] font-bold" style={{ color: accentColor }}>
          {p.hours}
        </p>
      )}
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {p.phone && p.phone.trim().length > 0 ? (
          <a
            href={`tel:${p.phone}`}
            onClick={() => {
              // VOIX — Aminata confirme l'appel (geste iOS).
              try {
                parler(voiceConfirm)
              } catch {
                /* ignore — synthèse vocale indisponible */
              }
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-bold text-white transition-all hover:-translate-y-0.5"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 3px 8px ${accentColor}38`,
            }}
          >
            <Phone className="size-3.5" />
            Appeler
          </a>
        ) : (
          <span
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#1A1A1A]/5 py-2 text-[12px] font-bold text-[#1A1A1A]/40"
            aria-disabled
          >
            <Phone className="size-3.5" />
            N° indispo.
          </span>
        )}
        {p.whatsapp && p.whatsapp.trim().length > 0 ? (
          <a
            href={`https://wa.me/${p.whatsapp.replace(/[^\d]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] py-2 text-[12px] font-bold text-white transition-all hover:-translate-y-0.5"
            style={{ boxShadow: '0 3px 8px rgba(37,211,102,0.22)' }}
          >
            <MessageCircle className="size-3.5" />
            WhatsApp
          </a>
        ) : (
          <a
            href={buildDirectionsUrl(p)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-white py-2 text-[12px] font-bold transition-all hover:-translate-y-0.5"
            style={{
              color: accentColor,
              border: `2px solid ${accentColor}`,
            }}
          >
            <Navigation className="size-3.5" />
            Y aller
          </a>
        )}
      </div>
    </li>
  )

  return (
    <div
      className="aminata-screen-enter space-y-5"
      style={{ ...INTER_FONT, backgroundColor: AMINATA_TOKENS.blanc, color: AMINATA_TOKENS.texte }}
    >
      {AMINATA_FONT_LINK}
      {AMINATA_KEYFRAMES_STYLE}

      {/* Header — green emerald gradient + HeartPulse icon tile (white) */}
      <AminataModuleHeader
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.vert} 0%, #047857 100%)`}
        icon={<HeartPulse className="size-6" style={{ color: AMINATA_TOKENS.vert }} />}
        title="Santé"
        subtitle={plateSubtitle}
      />

      {/* Bannière descriptive */}
      <AminataBanner
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.vertClair} 0%, ${AMINATA_TOKENS.vert} 100%)`}
        eyebrow="Santé · Pharmacies · Cliniques · Médecins"
        text="Pharmacie de garde 24h/24, centres de santé & cliniques, et médecins de la ville. Appelez ou lancez le guidage Google Maps en un geste."
      />

      {/* === Sous-onglets Santé — cartes pleine largeur (style page d'accueil) ===
          null = liste des cartes catégories. non-null = page d'infos + retour. */}
      {!activeSanteTab ? (
        <ServiceCardList
          cards={SANTE_TABS}
          onSelect={(id) => setActiveSanteTab(id as SanteTabId)}
        />
      ) : (
        <div className="space-y-3">
          <ServiceBackButton label="Retour aux catégories" onClick={() => setActiveSanteTab(null)} />

      {/* === État loading / erreur — commun à tous les sous-onglets === */}
      {loadingProviders && renderLoading()}
      {!loadingProviders && providerError && renderError()}

      {/* === Onglet « Pharmacie de garde » === */}
      {!loadingProviders && !providerError && activeSanteTab === 'pharmacie' && (
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-0.5">
          <Pill className="size-5" style={{ color: AMINATA_TOKENS.vert }} />
          <h3
            className="text-base font-bold"
            style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
          >
            Pharmacies
          </h3>
        </div>
        {pharmacieList.length === 0 ? (
          renderEmpty()
        ) : (
          <ul className="space-y-2.5">
            {pharmacieList.map((p, idx) =>
              renderProviderCard(
                p,
                idx,
                AMINATA_TOKENS.vert,
                gradientVert,
                'Appel de la pharmacie.',
              ),
            )}
          </ul>
        )}
      </section>
      )}

      {/* === Onglet « Cliniques » / « Centre de santé » === */}
      {!loadingProviders && !providerError &&
        (activeSanteTab === 'cliniques' || activeSanteTab === 'centre-sante') && (
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-0.5">
          {/* Photo réelle — remplace l'émoji de section */}
          <SmartImg
            sources={imageSourcesFor(CITY_CARD_PHOTOS, activeSanteTab === 'cliniques' ? 'cliniques' : 'centre-sante')}
            alt={activeSanteTab === 'cliniques' ? 'Cliniques' : 'Centres de santé'}
            className="size-8 rounded-xl"
          />
          <h3
            className="text-base font-bold"
            style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
          >
            {activeSanteTab === 'cliniques' ? 'Cliniques' : 'Centres de santé'}
          </h3>
        </div>
        {(activeSanteTab === 'cliniques' ? cliniqueList : centreSanteList).length === 0 ? (
          renderEmpty()
        ) : (
          <ul className="space-y-2.5">
            {(activeSanteTab === 'cliniques' ? cliniqueList : centreSanteList).map((p, idx) =>
              renderProviderCard(
                p,
                idx,
                AMINATA_TOKENS.bleuClair,
                gradientBleu,
                'Appel en cours.',
              ),
            )}
          </ul>
        )}
      </section>
      )}

      {/* === Onglet « Médecins » === */}
      {!loadingProviders && !providerError && activeSanteTab === 'medecins' && (
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-0.5">
          {/* Photo réelle — remplace l'émoji de section */}
          <SmartImg
            sources={imageSourcesFor(CITY_CARD_PHOTOS, 'medecins')}
            alt="Médecins"
            className="size-8 rounded-xl"
          />
          <h3
            className="text-base font-bold"
            style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
          >
            Médecins
          </h3>
        </div>
        {medecinList.length === 0 ? (
          renderEmpty()
        ) : (
          <ul className="space-y-2.5">
            {medecinList.map((p, idx) =>
              renderProviderCard(
                p,
                idx,
                AMINATA_TOKENS.violet,
                gradientViolet,
                'Appel en cours.',
              ),
            )}
          </ul>
        )}
      </section>
      )}
        </div>
      )}
    </div>
  )
}

// ============================================================
// QuartierAdsView — Annonces entre particuliers (ventes · dons · services)
//    Green section header + Luggage icon. Filtres type, cartes avec photo
//    large, prix prominent, boutons Appeler / WhatsApp, temps relatif.
//    Form self-service: type, titre, description, prix, photo, téléphone.
// ============================================================

type QuartierAd = {
  id: string
  type: 'vente' | 'don' | 'service'
  title: string
  description: string | null
  price: string | null // "15000 FCFA", "Gratuit", "À débattre"
  photoUrl: string | null
  phone: string
  whatsapp?: string | null
  district?: string | null
  distance?: number | null
  createdAt: string
  status?: string
}

// Sous-onglets des annonces de quartier — liste verticale (patron
// SubTabList). L'entrée « TOUS » (id 'all') est retirée : chaque sous-onglet
// filtre directement côté API (params.set('type', id)). L'onglet par défaut
// est « Vente ». Couleurs reprises de QUARTIER_AD_TYPES (orange / bleu / vert).
const QUARTIER_AD_TYPES: ReadonlyArray<{
  id: string
  label: string
  color: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
}> = [
  { id: 'vente',   label: 'Vente',    color: AMINATA_TOKENS.orange,    icon: Tag,       bg: AMINATA_TOKENS.orange,    text: '#FFFFFF', emoji: '🏷️', desc: 'Produits à vendre',           sub: 'VENTES PARTICULIERS' },
  { id: 'service', label: 'Services', color: AMINATA_TOKENS.bleuClair, icon: Briefcase, bg: AMINATA_TOKENS.bleuClair, text: '#FFFFFF', emoji: '🛠️', desc: 'Services entre particuliers', sub: 'SERVICES LOCAUX' },
  { id: 'don',     label: 'Don',      color: AMINATA_TOKENS.vertClair, icon: Gift,      bg: AMINATA_TOKENS.vertClair, text: '#FFFFFF', emoji: '🎁', desc: 'Dons et gratuit',             sub: 'SOLIDARITÉ' },
]

/** Bordure gauche dégradée selon le type d'annonce (orange→rouge / vert / bleu). */
function quartierAdBorderGradient(type: string): string {
  if (type === 'vente') {
    return `linear-gradient(180deg, ${AMINATA_TOKENS.orange} 0%, ${AMINATA_TOKENS.rouge} 100%)`
  }
  if (type === 'don') {
    return `linear-gradient(180deg, ${AMINATA_TOKENS.vertClair} 0%, ${AMINATA_TOKENS.vert} 100%)`
  }
  // service
  return `linear-gradient(180deg, ${AMINATA_TOKENS.bleuClair} 0%, ${AMINATA_TOKENS.bleu} 100%)`
}

/** Couleur unie (pour badge / prix) selon le type d'annonce. */
function quartierAdTypeColor(type: string): string {
  if (type === 'vente') return AMINATA_TOKENS.rouge
  if (type === 'don') return AMINATA_TOKENS.vert
  // service
  return AMINATA_TOKENS.bleu
}

function QuartierAdsView({
  plate,
  citizenPhone,
  toast: toastProp,
}: {
  plate: CityPlate
  /** Téléphone du citoyen si inscrit (pour créditer les points après publication). */
  citizenPhone?: string | null
  /** Toast injecté depuis le parent (pour afficher "Vous avez gagné X points !"). */
  toast?: (opts: { title: string; description?: string }) => void
}) {
  const { toast: localToast } = useToast()
  const toast = toastProp ?? localToast
  const [ads, setAds] = useState<QuartierAd[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Onglet par défaut : null = liste des cartes catégories (style page
  // d'accueil). Non-null = page d'infos du type sélectionné + bouton retour.
  // Chaque sous-onglet filtre directement par type côté API.
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetchAds = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (selectedType) params.set('type', selectedType)
      if (plate.district) params.set('district', plate.district)
      const res = await fetch(`/api/city/quartier-ads?${params.toString()}`, {
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: true; data: { ads?: QuartierAd[] } }
        | { ok: false; error?: string }
        | null
      if (json?.ok && Array.isArray(json.data?.ads)) {
        setAds(json.data.ads)
      } else {
        setAds([])
        if (json && !json.ok) setError(json.error ?? 'Service indisponible')
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau.')
      setAds([])
    } finally {
      setLoading(false)
    }
  }, [selectedType, plate.district])

  useEffect(() => {
    fetchAds()
  }, [fetchAds])

  if (showForm) {
    return (
      <QuartierAdForm
        plate={plate}
        onCancel={() => setShowForm(false)}
        onSuccess={() => {
          setShowForm(false)
          fetchAds()
          // Gamification — +5 points pour publication d'annonce de quartier.
          // Best-effort : si le citoyen n'est pas inscrit, l'appel 404 et on
          // ignore silencieusement (l'annonce reste publiée).
          void firePointsAward(citizenPhone, 'quartier_ad', undefined, toast)
        }}
      />
    )
  }

  const plateSubtitle = plate.district
    ? `Plaque #${plate.plateNumber} · ${plate.district}`
    : `Plaque #${plate.plateNumber}`

  return (
    <div
      className="aminata-screen-enter space-y-4"
      style={{ ...INTER_FONT, backgroundColor: AMINATA_TOKENS.blanc, color: AMINATA_TOKENS.texte }}
    >
      {AMINATA_FONT_LINK}
      {AMINATA_KEYFRAMES_STYLE}

      {/* Header — yellow gradient + Luggage icon tile (white) */}
      <AminataModuleHeader
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.jaune} 0%, ${AMINATA_TOKENS.jauneDark} 100%)`}
        icon={<Luggage className="size-6" style={{ color: AMINATA_TOKENS.jauneDark }} />}
        title="Annonces du Quartier"
        subtitle={plateSubtitle}
      />

      {/* Bannière descriptive */}
      <AminataBanner
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.vert} 0%, #047857 100%)`}
        eyebrow="Annonces du Quartier · Entre particuliers"
        text="Ventes, dons et services de vos voisins. Contactez directement par téléphone ou WhatsApp. Déposez votre propre annonce en un geste."
      />

      {/* Bouton Déposer une annonce — green #059669, prominent */}
      <AminataPrimaryButton
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.vert} 0%, #047857 100%)`}
        icon={<Plus className="size-5" />}
        label="Déposer une annonce"
        onClick={() => setShowForm(true)}
      />

      {/* === Sous-onglets « Annonces du quartier » — cartes pleine largeur
          (style page d'accueil) : Vente / Services / Don.
          null = liste des cartes catégories. non-null = page d'infos + retour.
          Le selectedType pilote directement le paramètre `type` de l'API. */}
      {!selectedType ? (
        <ServiceCardList
          cards={QUARTIER_AD_TYPES}
          onSelect={(id) => setSelectedType(id)}
        />
      ) : (
        <div className="space-y-3">
          <ServiceBackButton label="Retour aux catégories" onClick={() => setSelectedType(null)} />

      {/* Liste */}
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-white py-16 shadow-sm">
          <Loader2 className="size-8 animate-spin" style={{ color: AMINATA_TOKENS.vert }} />
          <p className="text-sm" style={{ color: AMINATA_TOKENS.gris }}>
            Chargement des annonces…
          </p>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-10" style={{ color: AMINATA_TOKENS.rouge }} />
          <p className="mt-3 text-sm font-semibold" style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}>
            {error}
          </p>
          <p className="mt-1 text-xs" style={{ color: AMINATA_TOKENS.gris }}>
            Réessayez dans quelques instants.
          </p>
        </div>
      ) : ads.length === 0 ? (
        // Empty state — friendly message with Luggage icon
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <div
            className="mx-auto flex size-16 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${AMINATA_TOKENS.jauneDark}18` }}
          >
            <Luggage className="size-8" style={{ color: AMINATA_TOKENS.jauneDark }} />
          </div>
          <p className="mt-3 text-base font-bold" style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}>
            Aucune annonce pour le moment.
          </p>
          <p className="mt-1 text-xs" style={{ color: AMINATA_TOKENS.gris }}>
            Soyez le premier à déposer une annonce dans votre quartier.
          </p>
        </div>
      ) : (
        <>
          {/* Header résultats : nombre + badge "Particuliers" */}
          <div className="flex items-center justify-between px-0.5">
            <span
              className="text-[11px] font-extrabold uppercase tracking-[0.12em]"
              style={{ color: AMINATA_TOKENS.texte }}
            >
              {ads.length} annonce{ads.length > 1 ? 's' : ''}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold"
              style={{
                backgroundColor: `${AMINATA_TOKENS.vert}15`,
                color: AMINATA_TOKENS.vert,
              }}
            >
              <Check className="size-3" />
              Particuliers
            </span>
          </div>

          {/* Cartes — cascade animation via animation-delay */}
          {ads.map((ad, idx) => (
            <QuartierAdCard key={ad.id} ad={ad} index={idx} />
          ))}
        </>
      )}
        </div>
      )}
    </div>
  )
}

function QuartierAdCard({ ad, index = 0 }: { ad: QuartierAd; index?: number }) {
  const color = quartierAdTypeColor(ad.type)
  const borderGradient = quartierAdBorderGradient(ad.type)
  const typeLabel =
    ad.type === 'vente' ? 'VENTE' : ad.type === 'don' ? 'DON' : 'SERVICE'

  // Icône associée au type (Tag pour Vente, Gift pour Don, Briefcase pour Service)
  const TypeIcon =
    ad.type === 'vente' ? Tag : ad.type === 'don' ? Gift : Briefcase

  const whatsappUrl = ad.whatsapp
    ? `https://wa.me/${ad.whatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(
        `Bonjour, je suis intéressé(e) par votre annonce: ${ad.title}`,
      )}`
    : null

  // Price display — "Gratuit" for dons, value, or "À débattre" fallback.
  const priceDisplay =
    ad.type === 'don'
      ? 'Gratuit'
      : ad.price && ad.price.trim().length > 0
        ? ad.price
        : 'À débattre'

  // Cascade delay (0 → 0.4s max)
  const cascadeDelay = `${Math.min(index * 0.07, 0.4)}s`

  return (
    <article
      className="aminata-card-enter group relative overflow-hidden rounded-2xl bg-white p-4 transition-all duration-300 hover:-translate-y-0.5"
      style={{
        borderLeft: `4px solid`,
        borderImageSlice: 1,
        borderImageSource: borderGradient,
        boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
        animationDelay: cascadeDelay,
      }}
    >
      {/* Liseré gauche dégradé — fallback navigateurs sans border-image :
          on ajoute aussi un pseudo-élément visuel via inline style sur un div. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-1"
        style={{ background: borderGradient }}
      />

      {/* Top : badge type + temps relatif */}
      <div className="mb-2 flex items-center justify-between">
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em]"
          style={{ backgroundColor: `${color}15`, color }}
        >
          <TypeIcon className="size-3" />
          {typeLabel}
        </span>
        <span className="text-[10px] font-medium" style={{ color: AMINATA_TOKENS.gris }}>
          {relTime(ad.createdAt)}
        </span>
      </div>

      {/* Photo — large, full-width rounded */}
      {ad.photoUrl && (
        <img
          src={ad.photoUrl}
          alt={ad.title}
          className="mb-3 h-40 w-full rounded-xl object-cover"
          loading="lazy"
        />
      )}

      {/* Title — bold, Playfair Display */}
      <h3
        className="text-base font-bold leading-tight"
        style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
      >
        {ad.title}
      </h3>

      {/* Description (truncated 3 lines) */}
      {ad.description && (
        <p
          className="mt-1 line-clamp-3 text-[13px] leading-relaxed"
          style={{ color: AMINATA_TOKENS.gris }}
        >
          {ad.description}
        </p>
      )}

      {/* Price (prominent — pill colored by type) */}
      <div
        className="mt-2 inline-flex items-center rounded-lg px-3 py-1.5 text-[15px] font-extrabold"
        style={{
          backgroundColor: `${color}12`,
          color,
          fontFamily: '"Playfair Display", serif',
        }}
      >
        {priceDisplay}
      </div>

      {/* District / distance info */}
      <div
        className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-medium"
        style={{ color: AMINATA_TOKENS.gris }}
      >
        {ad.district && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3" />
            {ad.district}
          </span>
        )}
        {ad.distance != null && (
          <span className="inline-flex items-center gap-1">
            <Navigation className="size-3" />
            {Math.round(ad.distance)} m
          </span>
        )}
      </div>

      {/* Boutons d'action — Appeler (dark) + WhatsApp (green #25D366) */}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <a
          href={`tel:${ad.phone}`}
          className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5"
          style={{
            backgroundColor: AMINATA_TOKENS.texte,
            boxShadow: '0 4px 10px rgba(0,0,0,0.18)',
          }}
        >
          <Phone className="size-4" />
          Appeler
        </a>
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5"
            style={{
              backgroundColor: '#25D366',
              boxShadow: '0 4px 10px rgba(37,211,102,0.25)',
            }}
          >
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        ) : (
          // Quand pas de WhatsApp : on garde une seule colonne pleine largeur
          // pour Appeler (grille sm:grid-cols-2 → on ajoute un spacer invisible)
          <span aria-hidden className="hidden sm:block" />
        )}
      </div>
    </article>
  )
}

function QuartierAdForm({
  plate,
  onCancel,
  onSuccess,
}: {
  plate: CityPlate
  onCancel: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [type, setType] = useState<'vente' | 'don' | 'service'>('vente')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 800
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.7))
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      toast({
        title: 'Titre requis',
        description: "Indiquez un titre d'au moins 3 caractères.",
      })
      return
    }
    if (phone.trim().length < 6) {
      toast({
        title: 'Téléphone requis',
        description: 'Indiquez un numéro de téléphone.',
      })
      return
    }
    // VOIX — Aminata confirme la publication DANS le geste utilisateur
    // (clic sur le bouton d'envoi). iOS Safari et Chrome mobile exigent
    // que speechSynthesis.speak() soit appelé synchronement dans un handler
    // de geste ; un appel différé (après await fetch) est ignoré.
    try {
      parler('Votre annonce a été publiée.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setSubmitting(true)
    try {
      const body: Record<string, unknown> = {
        type,
        title: title.trim(),
        description: description.trim() || null,
        price: type === 'don' ? 'Gratuit' : price.trim() || 'À débattre',
        photoUrl: photoUrl ?? null,
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        plateId: plate.id,
        qrToken: plate.qrToken,
        district: plate.district ?? null,
        lat: plate.lat ?? null,
        lng: plate.lng ?? null,
      }
      const res = await fetch('/api/city/quartier-ads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        error?: string
      } | null
      if (json?.ok) {
        setSubmitted(true)
      } else {
        toast({
          title: 'Erreur',
          description: json?.error || 'Publication impossible.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-full shadow-lg"
          style={{ background: '#00A651' }}
        >
          <Check className="size-10 text-white" />
        </div>
        <h2 className="mt-5 text-xl font-bold text-[#00A651]" style={TITLE_FONT}>
          Annonce publiée !
        </h2>
        <p className="mt-2 text-sm text-[#1A1A1A]/70">
          Votre annonce « {title.trim()} » est désormais visible par les
          citoyens du quartier.
        </p>
        <Button
          onClick={onSuccess}
          className="mt-6 w-full rounded-xl bg-[#00A651] py-4 text-white hover:bg-[#008a44]"
        >
          Retour aux annonces
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header avec retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1A1A1A] shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Déposer une annonce
          </h2>
          <p className="text-xs text-[#1A1A1A]/55">
            Plaque #{plate.plateNumber} · {plate.district ?? 'Dakar'}
          </p>
        </div>
      </div>

      {/* Type select */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label
          className="mb-2 block text-sm font-bold text-[#1A1A1A]"
          style={TITLE_FONT}
        >
          Type d&apos;annonce
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'vente', label: 'Vente', color: AMINATA_TOKENS.rouge },
              { id: 'don', label: 'Don', color: AMINATA_TOKENS.vert },
              { id: 'service', label: 'Service', color: AMINATA_TOKENS.bleu },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={cn(
                'rounded-xl border-2 px-3 py-2.5 text-sm font-bold uppercase tracking-wide transition-all',
                type === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
              )}
              style={
                type === opt.id
                  ? { backgroundColor: opt.color, borderColor: opt.color }
                  : { borderColor: '#d5d3d4' }
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Title */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Titre <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: Vélo VTT en bon état"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#00A651] focus:outline-none focus:ring-2 focus:ring-[#00A651]/20"
        />
      </div>

      {/* Description */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Description
        </label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Décrivez votre annonce (état, dimensions, conditions…)"
          rows={3}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] focus:border-[#00A651] focus:outline-none focus:ring-2 focus:ring-[#00A651]/20"
        />
      </div>

      {/* Price (hidden for dons — forced to "Gratuit") */}
      {type !== 'don' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
            Prix
          </label>
          <input
            type="text"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="15000 FCFA · Gratuit · À débattre"
            className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#00A651] focus:outline-none focus:ring-2 focus:ring-[#00A651]/20"
          />
          <p className="mt-1 text-xs text-[#1A1A1A]/50">
            Indiquez le prix en FCFA, « Gratuit » ou « À débattre ».
          </p>
        </div>
      )}

      {/* Photo */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Photo
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhoto}
          className="hidden"
        />
        {photoUrl ? (
          <div className="relative">
            <img
              src={photoUrl}
              alt="Aperçu"
              className="h-40 w-full rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => setPhotoUrl(null)}
              className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"
              aria-label="Supprimer la photo"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#00A651]/30 bg-[#00A651]/5 px-4 py-6 text-[#00A651] transition hover:bg-[#00A651]/10"
          >
            <Camera className="size-6" />
            <span className="text-sm font-semibold">Prendre une photo</span>
          </button>
        )}
      </div>

      {/* Phone (required) */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Téléphone <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+221 77 000 00 00"
          autoComplete="tel"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#00A651] focus:outline-none focus:ring-2 focus:ring-[#00A651]/20"
        />
      </div>

      {/* WhatsApp (optional) */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          WhatsApp <span className="text-[#1A1A1A]/40">(optionnel)</span>
        </label>
        <input
          type="tel"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="+221 77 000 00 00"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#00A651] focus:outline-none focus:ring-2 focus:ring-[#00A651]/20"
        />
      </div>

      {/* Submit */}
      <Button
        onClick={handleSubmit}
        disabled={submitting}
        className="w-full rounded-xl bg-[#00A651] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#008a44]"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Publication…
          </>
        ) : (
          <>
            <Send className="size-4" />
            Publier l&apos;annonce
          </>
        )}
      </Button>
    </div>
  )
}

// ============================================================
// SchoolsView — Écoles & cours (établissements · soutien · formation)
//    Blue section header + GraduationCap icon. Filtres type (crèche, primaire,
//    collège, lycée, institut, formation, répétiteur). Cartes avec photo,
//    niveaux, horaires, prix cours, badges premium/vérifié, boutons Appeler /
//    WhatsApp / Y aller. Form self-service pour référencer une école.
// ============================================================

type School = {
  id: string
  name: string
  type: string // creche | primaire | college | lycee | institut | formation | repetiteur
  levels: string | null
  phone: string
  whatsapp?: string | null
  address: string | null
  hours: string | null
  description: string | null
  photoUrl: string | null
  lat?: number | null
  lng?: number | null
  price?: string | null
  district?: string | null
  distance?: number | null
  verified?: boolean
  isPremium?: boolean
}

const SCHOOL_TYPES: ReadonlyArray<{ id: string; label: string; color: string }> = [
  { id: 'all',        label: 'TOUS',         color: AMINATA_TOKENS.bleu },
  { id: 'primaire',   label: 'PRIMAIRE',     color: AMINATA_TOKENS.vert },
  { id: 'college',    label: 'COLLÈGE',      color: AMINATA_TOKENS.bleuClair },
  { id: 'lycee',      label: 'LYCÉE',        color: AMINATA_TOKENS.violet },
  { id: 'institut',   label: 'INSTITUT',     color: AMINATA_TOKENS.rouge },
  { id: 'formation',  label: 'FORMATION',    color: AMINATA_TOKENS.jauneDark },
  { id: 'repetiteur', label: 'RÉPÉTITEUR',   color: AMINATA_TOKENS.vertClair },
  { id: 'creche',     label: 'CRÈCHE',       color: AMINATA_TOKENS.orange },
]

/** Couleur unie associée au type d'établissement. */
function schoolTypeColor(type: string): string {
  const found = SCHOOL_TYPES.find((t) => t.id === type)
  return found ? found.color : AMINATA_TOKENS.bleu
}

/** Dégradé vertical (clair→foncé) pour la bordure gauche, selon le type. */
function schoolTypeBorderGradient(type: string): string {
  const color = schoolTypeColor(type)
  // Variante foncée pour le bas du dégradé — on dérive une teinte plus sombre
  // via une seconde couleur fixe par type pour garder un contraste net.
  const dark: Record<string, string> = {
    primaire: '#047857',
    college: AMINATA_TOKENS.bleu,
    lycee: '#4A2D6E',
    institut: '#8B0000',
    formation: AMINATA_TOKENS.jauneDark,
    repetiteur: AMINATA_TOKENS.vert,
    creche: AMINATA_TOKENS.rouge,
  }
  const end = dark[type] ?? color
  return `linear-gradient(180deg, ${color} 0%, ${end} 100%)`
}

function schoolTypeLabel(type: string): string {
  const found = SCHOOL_TYPES.find((t) => t.id === type)
  return found ? found.label.toUpperCase() : type.toUpperCase()
}

// Sous-onglets du module Écoles — liste verticale (patron SubTabList).
// 3 onglets groupant plusieurs types d'établissements :
//   • prive    → type contient 'prive' / 'lycee' / 'institut' / 'formation'
//   • maternel → type === 'creche' OU type contient 'maternel'
//   • primaire → type === 'primaire' OU type === 'college'
// L'onglet par défaut est « Écoles privées ». Le filtrage se fait côté client
// (on fetch toutes les écoles puis on filtre par sous-onglet). Les types non
// couverts (ex: 'repetiteur') n'apparaissent dans aucun sous-onglet —
// comportement attendu selon la spec.
type SchoolSubTabId = 'prive' | 'maternel' | 'primaire'

const SCHOOL_SUBTABS: ReadonlyArray<{
  id: SchoolSubTabId
  label: string
  icon: React.ComponentType<{ className?: string }>
  bg: string
  text: string
  emoji: string
  desc: string
  sub: string
}> = [
  { id: 'prive',    label: 'Écoles privées',              icon: GraduationCap, bg: AMINATA_TOKENS.violet,    text: '#FFFFFF', emoji: '🎓', desc: 'Écoles privées, lycées, instituts',       sub: 'ENSEIGNEMENT PRIVÉ' },
  { id: 'maternel', label: 'Maternel & Garde d\'enfant',  icon: Baby,          bg: AMINATA_TOKENS.orange,    text: '#FFFFFF', emoji: '🧒', desc: 'Crèches, maternelles, garde',             sub: 'PETITE ENFANCE' },
  { id: 'primaire', label: 'École primaire',              icon: Building2,     bg: AMINATA_TOKENS.vert,      text: '#FFFFFF', emoji: '🏫', desc: 'Écoles primaires et collèges',            sub: 'ENSEIGNEMENT DE BASE' },
]

/** Renvoie true si l'école `s` appartient au sous-onglet `sub`. */
function matchesSchoolSubTab(s: School, sub: SchoolSubTabId): boolean {
  const t = (s.type ?? '').toLowerCase()
  if (sub === 'prive') {
    return t.includes('prive') || t.includes('lycee') || t.includes('institut') || t.includes('formation')
  }
  if (sub === 'maternel') {
    return t === 'creche' || t.includes('maternel')
  }
  // 'primaire'
  return t === 'primaire' || t === 'college'
}

function SchoolsView({ plate }: { plate: CityPlate }) {
  const { toast } = useToast()
  const [schools, setSchools] = useState<School[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Sous-onglets Écoles (cartes pleine largeur style page d'accueil) —
  // 3 onglets : Écoles privées / Maternel & Garde d'enfant / École primaire.
  // null = liste des cartes catégories. non-null = page d'infos + retour.
  // Le filtrage par sous-onglet se fait côté client (matchesSchoolSubTab)
  // sur la liste complète des écoles fetchée depuis l'API.
  const [activeSchoolTab, setActiveSchoolTab] = useState<SchoolSubTabId | null>(null)
  const [showForm, setShowForm] = useState(false)
  // Filtre "Ouvert maintenant" — jaune #FFD700 quand actif, badge count.
  const [showOpenOnly, setShowOpenOnly] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    ;(async () => {
      try {
        // On ne filtre plus par type côté API : on récupère toutes les
        // écoles du district et on filtre côté client par sous-onglet.
        const params = new URLSearchParams()
        if (plate.district) params.set('district', plate.district)
        const res = await fetch(`/api/city/schools?${params.toString()}`, {
          cache: 'no-store',
        })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { schools?: School[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && Array.isArray(json.data?.schools)) {
          setSchools(json.data.schools)
        } else {
          setSchools([])
          if (json && !json.ok) setError(json.error ?? 'Service indisponible')
        }
      } catch {
        if (cancelled) return
        setError('Connexion impossible. Vérifiez votre réseau.')
        setSchools([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [plate.district])

  if (showForm) {
    return (
      <SchoolRegistrationForm
        plate={plate}
        onCancel={() => setShowForm(false)}
        onSuccess={() => {
          setShowForm(false)
        }}
      />
    )
  }

  const plateSubtitle = plate.district
    ? `Plaque #${plate.plateNumber} · ${plate.district}`
    : `Plaque #${plate.plateNumber}`

  // Filtrage par sous-onglet actif (premier niveau) — appliqué côté client
  // sur la liste complète des écoles. Puis filtre "Ouvert maintenant"
  // (second niveau) si activé. Quand activeSchoolTab est null (liste des
  // cartes catégories affichée), on renvoie [] — la liste n'est pas rendue.
  const subTabFiltered = activeSchoolTab
    ? schools.filter((s) => matchesSchoolSubTab(s, activeSchoolTab))
    : []
  // Nombre d'écoles actuellement OUVERTES dans le sous-onglet actif (badge).
  const openCount = subTabFiltered.filter((s) => isOpenNow(s.hours)).length
  // Liste filtrée si "Ouvert maintenant" est actif.
  const visibleSchools = showOpenOnly
    ? subTabFiltered.filter((s) => isOpenNow(s.hours))
    : subTabFiltered

  return (
    <div
      className="aminata-screen-enter space-y-4"
      style={{ ...INTER_FONT, backgroundColor: AMINATA_TOKENS.blanc, color: AMINATA_TOKENS.texte }}
    >
      {AMINATA_FONT_LINK}
      {AMINATA_KEYFRAMES_STYLE}

      {/* Header — blue gradient + GraduationCap icon tile (white) */}
      <AminataModuleHeader
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.bleu} 0%, #1E40AF 100%)`}
        icon={<GraduationCap className="size-6" style={{ color: AMINATA_TOKENS.bleu }} />}
        title="Écoles & Cours"
        subtitle={plateSubtitle}
      />

      {/* Bannière descriptive */}
      <AminataBanner
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.bleu} 0%, #1E40AF 100%)`}
        eyebrow="Écoles & Cours · Autour de vous"
        text="Crèches, primaires, collèges, lycées, instituts, centres de formation et répétiteurs. Appelez ou lancez le guidage en un geste."
      />

      {/* Bouton Référencer une école — blue premium #1E3A8A, shadow */}
      <AminataPrimaryButton
        gradient={`linear-gradient(135deg, ${AMINATA_TOKENS.bleu} 0%, #1E40AF 100%)`}
        icon={<Plus className="size-5" />}
        label="Référencer une école"
        onClick={() => setShowForm(true)}
      />

      {/* === Sous-onglets Écoles — cartes pleine largeur (style page d'accueil) :
          Écoles privées / Maternel & Garde d'enfant / École primaire.
          null = liste des cartes catégories. non-null = page d'infos + retour.
          Le filtrage par type se fait côté client (matchesSchoolSubTab). */}
      {!activeSchoolTab ? (
        <ServiceCardList
          cards={SCHOOL_SUBTABS}
          onSelect={(id) => setActiveSchoolTab(id as SchoolSubTabId)}
        />
      ) : (
        <div className="space-y-3">
          <ServiceBackButton label="Retour aux catégories" onClick={() => setActiveSchoolTab(null)} />

      {/* Toggle "Ouvert maintenant" — jaune #FFD700 quand actif, badge count */}
      <button
        type="button"
        onClick={() => setShowOpenOnly((v) => !v)}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold uppercase tracking-wide transition-all hover:-translate-y-0.5 active:scale-[0.98]',
          showOpenOnly
            ? 'text-[#1A1A1A] shadow-lg'
            : 'bg-white text-[#1F2937]/70 ring-1 ring-[#E5E7EB] hover:ring-[#9CA3AF]',
        )}
        style={
          showOpenOnly
            ? {
                backgroundColor: '#FFD700',
                boxShadow: '0 8px 20px rgba(255,215,0,0.35)',
              }
            : undefined
        }
        aria-pressed={showOpenOnly}
      >
        <Clock className="size-4" />
        <span>Ouvert maintenant</span>
        {openCount > 0 && (
          <span
            className={cn(
              'ml-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold',
              showOpenOnly
                ? 'bg-[#1A1A1A]/15 text-[#1A1A1A]'
                : 'bg-[#1E3A8A]/15 text-[#1E3A8A]',
            )}
          >
            {openCount}
          </span>
        )}
      </button>

      {/* Liste */}
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-white py-16 shadow-sm">
          <Loader2 className="size-8 animate-spin" style={{ color: AMINATA_TOKENS.bleu }} />
          <p className="text-sm" style={{ color: AMINATA_TOKENS.gris }}>
            Chargement des écoles…
          </p>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-10" style={{ color: AMINATA_TOKENS.rouge }} />
          <p className="mt-3 text-sm font-semibold" style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}>
            {error}
          </p>
          <p className="mt-1 text-xs" style={{ color: AMINATA_TOKENS.gris }}>
            Réessayez dans quelques instants.
          </p>
        </div>
      ) : visibleSchools.length === 0 ? (
        // Empty state — friendly message with GraduationCap icon
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <div
            className="mx-auto flex size-16 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${AMINATA_TOKENS.bleu}18` }}
          >
            <GraduationCap className="size-8" style={{ color: AMINATA_TOKENS.bleu }} />
          </div>
          <p className="mt-3 text-base font-bold" style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}>
            {showOpenOnly ? 'Aucune école ouverte actuellement.' : 'Aucun établissement pour ce filtre.'}
          </p>
          <p className="mt-1 text-xs" style={{ color: AMINATA_TOKENS.gris }}>
            {showOpenOnly
              ? 'Désactivez le filtre « Ouvert maintenant » pour voir tous les établissements.'
              : 'Référencez une école ou un cours dans votre quartier.'}
          </p>
          {showOpenOnly && (
            <Button
              variant="outline"
              className="mt-3 rounded-full"
              onClick={() => setShowOpenOnly(false)}
            >
              Voir toutes les écoles
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Header résultats : nombre + badge "Écoles" */}
          <div className="flex items-center justify-between px-0.5">
            <span
              className="text-[11px] font-extrabold uppercase tracking-[0.12em]"
              style={{ color: AMINATA_TOKENS.texte }}
            >
              {visibleSchools.length} établissement{visibleSchools.length > 1 ? 's' : ''}
              {showOpenOnly ? ' ouvert(s)' : ''}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold"
              style={{
                backgroundColor: `${AMINATA_TOKENS.bleu}15`,
                color: AMINATA_TOKENS.bleu,
              }}
            >
              <GraduationCap className="size-3" />
              Écoles
            </span>
          </div>

          {/* Cartes — cascade animation */}
          {visibleSchools.map((s, idx) => (
            <SchoolCard key={s.id} school={s} plate={plate} index={idx} />
          ))}
        </>
      )}
        </div>
      )}
    </div>
  )
}

function SchoolCard({
  school,
  plate,
  index = 0,
}: {
  school: School
  plate: CityPlate
  index?: number
}) {
  const color = schoolTypeColor(school.type)
  const borderGradient = schoolTypeBorderGradient(school.type)

  const directionsUrl =
    school.lat != null && school.lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${school.lat},${school.lng}&travelmode=walking`
      : null

  const whatsappUrl = school.whatsapp
    ? `https://wa.me/${school.whatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(
        `Bonjour, je vous contacte au sujet de ${school.name}.`,
      )}`
    : null

  return (
    <article
      className="aminata-card-enter group relative overflow-hidden rounded-2xl bg-white p-4 transition-all duration-300 hover:-translate-y-0.5"
      style={{
        borderLeft: `4px solid`,
        borderImageSlice: 1,
        borderImageSource: borderGradient,
        boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
        animationDelay: `${Math.min(index * 0.07, 0.4)}s`,
      }}
    >
      {/* Liseré gauche dégradé (fallback visuel pour les navigateurs sans border-image) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-1"
        style={{ background: borderGradient }}
      />

      {/* Premium (gold) / Verified (blue checkmark) badges */}
      {(school.isPremium || school.verified) && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {school.verified && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: `${AMINATA_TOKENS.bleuClair}18`,
                color: AMINATA_TOKENS.bleu,
              }}
            >
              <BadgeCheck className="size-3" />
              Vérifié
            </span>
          )}
          {school.isPremium && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: `${AMINATA_TOKENS.jauneDark}18`,
                color: AMINATA_TOKENS.jauneDark,
              }}
            >
              <Star className="size-3" style={{ fill: AMINATA_TOKENS.jauneDark }} />
              Premium
            </span>
          )}
        </div>
      )}

      {/* Photo — prominent, full-width rounded */}
      {school.photoUrl && (
        <img
          src={school.photoUrl}
          alt={school.name}
          className="mb-3 h-40 w-full rounded-xl object-cover"
          loading="lazy"
        />
      )}

      {/* Name + type badge */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3
          className="text-base font-bold leading-tight"
          style={{ ...PLAYFAIR_FONT, color: AMINATA_TOKENS.texte }}
        >
          {school.name}
        </h3>
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em]"
          style={{ backgroundColor: `${color}18`, color }}
        >
          {schoolTypeLabel(school.type)}
        </span>
      </div>

      {/* Levels */}
      {school.levels && (
        <p className="mt-1 text-[13px] font-semibold" style={{ color: AMINATA_TOKENS.texte }}>
          {school.levels}
        </p>
      )}

      {/* Hours + Address — compact meta row + indicateur "Ouvert maintenant" */}
      {(school.hours || school.address) && (
        <div
          className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium"
          style={{ color: AMINATA_TOKENS.gris }}
        >
          {school.hours && hasParsableHours(school.hours) && (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                isOpenNow(school.hours) && 'font-semibold',
              )}
              style={isOpenNow(school.hours) ? { color: AMINATA_TOKENS.vert } : undefined}
            >
              <Clock className="size-3" />
              {school.hours}
              {isOpenNow(school.hours) && (
                <span
                  className="ml-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                  style={{
                    backgroundColor: `${AMINATA_TOKENS.vert}15`,
                    color: AMINATA_TOKENS.vert,
                  }}
                >
                  Ouvert
                </span>
              )}
            </span>
          )}
          {school.hours && !hasParsableHours(school.hours) && (
            <span className="inline-flex items-center gap-1 italic" style={{ color: AMINATA_TOKENS.grisClair }}>
              <Clock className="size-3" />
              Horaires non précisés
            </span>
          )}
          {school.address && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" />
              {school.address}
            </span>
          )}
        </div>
      )}

      {/* Description (truncated 2 lines) */}
      {school.description && (
        <p
          className="mt-2 line-clamp-2 text-[12px] leading-relaxed"
          style={{ color: AMINATA_TOKENS.gris }}
        >
          {school.description}
        </p>
      )}

      {/* Course price (for repetiteur / formation) */}
      {school.price && (
        <div
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] font-extrabold"
          style={{
            backgroundColor: `${color}12`,
            color,
            fontFamily: '"Playfair Display", serif',
          }}
        >
          {school.price}
        </div>
      )}

      {/* Distance */}
      {school.distance != null && (
        <p
          className="mt-2 inline-flex items-center gap-1 text-[11px]"
          style={{ color: AMINATA_TOKENS.gris }}
        >
          <Navigation className="size-3" />
          {Math.round(school.distance)} m
        </p>
      )}

      {/* Boutons d'action — 3 colonnes : Appeler (bleu) / WhatsApp (vert) / Y aller (blanc bordé) */}
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <a
          href={`tel:${school.phone}`}
          className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-bold text-white transition-all hover:-translate-y-0.5"
          style={{
            backgroundColor: AMINATA_TOKENS.bleuClair,
            boxShadow: '0 4px 10px rgba(59,130,246,0.25)',
          }}
        >
          <Phone className="size-4" />
          Appeler
        </a>
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-bold text-white transition-all hover:-translate-y-0.5"
            style={{
              backgroundColor: '#25D366',
              boxShadow: '0 4px 10px rgba(37,211,102,0.25)',
            }}
          >
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        ) : (
          <span aria-hidden className="hidden sm:block" />
        )}
        {directionsUrl ? (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-[13px] font-bold transition-all hover:-translate-y-0.5"
            style={{
              color: AMINATA_TOKENS.bleu,
              border: `2px solid ${AMINATA_TOKENS.bleu}`,
            }}
          >
            <Navigation className="size-4" />
            Y aller
          </a>
        ) : (
          <span aria-hidden className="hidden sm:block" />
        )}
      </div>

      {/* For école-type plates: link to Check-in école */}
      {plate.plateType === 'ecole' && (
        <div
          className="mt-3 rounded-xl px-3 py-2 text-center"
          style={{ backgroundColor: `${AMINATA_TOKENS.bleu}08` }}
        >
          <p className="text-xs" style={{ color: AMINATA_TOKENS.bleu }}>
            <DoorOpen className="mr-1 inline size-3" />
            Pointage école disponible sur cette plaque
          </p>
        </div>
      )}
    </article>
  )
}

function SchoolRegistrationForm({
  plate,
  onCancel,
  onSuccess,
}: {
  plate: CityPlate
  onCancel: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<string>('primaire')
  const [levels, setLevels] = useState('')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [address, setAddress] = useState(plate.address ?? '')
  const [hours, setHours] = useState('')
  const [description, setDescription] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 800
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.7))
        }
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async () => {
    if (name.trim().length < 2) {
      toast({
        title: 'Nom requis',
        description: "Indiquez le nom de l'établissement.",
      })
      return
    }
    if (phone.trim().length < 6) {
      toast({
        title: 'Téléphone requis',
        description: 'Indiquez un numéro de téléphone.',
      })
      return
    }
    // VOIX — Aminata confirme la soumission DANS le geste utilisateur
    // (clic sur le bouton d'envoi). iOS Safari et Chrome mobile exigent
    // que speechSynthesis.speak() soit appelé synchronement dans un handler
    // de geste ; un appel différé (après await fetch) est ignoré.
    try {
      parler('Établissement soumis. Validation sous 48 heures.')
    } catch {
      /* ignore — synthèse vocale indisponible */
    }
    setSubmitting(true)
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        type,
        levels: levels.trim() || null,
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        address: address.trim() || null,
        hours: hours.trim() || null,
        description: description.trim() || null,
        photoUrl: photoUrl ?? null,
        district: plate.district ?? null,
        lat: plate.lat ?? null,
        lng: plate.lng ?? null,
        plateId: plate.id,
        qrToken: plate.qrToken,
      }
      const res = await fetch('/api/city/schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => null)) as {
        ok: boolean
        error?: string
      } | null
      if (json?.ok) {
        setSubmitted(true)
      } else {
        toast({
          title: 'Erreur',
          description: json?.error || 'Soumission impossible.',
        })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Vérifiez votre connexion.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-full shadow-lg"
          style={{ background: '#0066CC' }}
        >
          <Check className="size-10 text-white" />
        </div>
        <h2 className="mt-5 text-xl font-bold text-[#0066CC]" style={TITLE_FONT}>
          Établissement soumis !
        </h2>
        <p className="mt-2 text-sm text-[#1A1A1A]/70">
          Votre fiche « {name.trim()} » sera visible après validation de la mairie.
        </p>
        <p className="mt-1 text-xs font-semibold text-[#1A1A1A]/55">
          Validation sous 48h.
        </p>
        <Button
          onClick={onSuccess}
          className="mt-6 w-full rounded-xl bg-[#0066CC] py-4 text-white hover:bg-[#0055aa]"
        >
          Retour à la liste
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header avec retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1A1A1A] shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
            Référencer une école
          </h2>
          <p className="text-xs text-[#1A1A1A]/55">
            Plaque #{plate.plateNumber} · {plate.district ?? 'Dakar'}
          </p>
        </div>
      </div>

      {/* Name */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Nom de l&apos;établissement <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: École Élémentaire Dakar"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Type select */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label
          className="mb-2 block text-sm font-bold text-[#1A1A1A]"
          style={TITLE_FONT}
        >
          Type d&apos;établissement
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCHOOL_TYPES.filter((t) => t.id !== 'all').map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={cn(
                'rounded-xl border-2 px-2 py-2 text-xs font-bold uppercase tracking-wide transition-all',
                type === opt.id ? 'text-white shadow' : 'bg-white text-[#1A1A1A]/70',
              )}
              style={
                type === opt.id
                  ? { backgroundColor: opt.color, borderColor: opt.color }
                  : { borderColor: '#d5d3d4' }
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Levels */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Niveaux
        </label>
        <input
          type="text"
          value={levels}
          onChange={(e) => setLevels(e.target.value)}
          placeholder="Ex: Maternelle à CM2"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Phone */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Téléphone <span className="text-[#E30613]">*</span>
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+221 33 800 00 00"
          autoComplete="tel"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* WhatsApp */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          WhatsApp <span className="text-[#1A1A1A]/40">(optionnel)</span>
        </label>
        <input
          type="tel"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="+221 77 000 00 00"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Address */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Adresse
        </label>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Rue, quartier, ville"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Hours */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Horaires
        </label>
        <input
          type="text"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          placeholder="Ex: Lun–Ven · 8h–17h"
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Description */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Description
        </label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Présentation, spécialités, pédagogie…"
          rows={3}
          className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] focus:border-[#0066CC] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
        />
      </div>

      {/* Photo */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-sm font-bold text-[#1A1A1A]">
          Photo
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhoto}
          className="hidden"
        />
        {photoUrl ? (
          <div className="relative">
            <img
              src={photoUrl}
              alt="Aperçu"
              className="h-40 w-full rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => setPhotoUrl(null)}
              className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"
              aria-label="Supprimer la photo"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#0066CC]/30 bg-[#0066CC]/5 px-4 py-6 text-[#0066CC] transition hover:bg-[#0066CC]/10"
          >
            <Camera className="size-6" />
            <span className="text-sm font-semibold">Prendre une photo</span>
          </button>
        )}
      </div>

      {/* Submit */}
      <Button
        onClick={handleSubmit}
        disabled={submitting}
        className="w-full rounded-xl bg-[#0066CC] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#0055aa]"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Soumission…
          </>
        ) : (
          <>
            <Send className="size-4" />
            Soumettre l&apos;établissement
          </>
        )}
      </Button>

      <p className="text-center text-xs text-[#1A1A1A]/50">
        Validation sous 48h par la mairie.
      </p>
    </div>
  )
}

// ============================================================
// 9. CitizenRegistrationModal — inscription légère (téléphone + OTP)
//    Réutilisable pour SchoolCheckinView (mode 'school') et SOS
//    silencieux (mode 'general'). Flow en 3 étapes :
//      (1) téléphone → POST /api/city/citizens/otp
//      (2) code OTP  → POST /api/city/citizens/verify-otp
//      (3) profil    → POST /api/city/citizens (verifiedOtp: true)
//    Le mode démo (pilote) affiche le code OTP à l'écran tant que
//    l'envoi SMS / WhatsApp réel n'est pas intégré.
// ============================================================

function CitizenRegistrationModal({
  open,
  mode,
  plateLabel,
  submitting,
  onSubmit,
  onClose,
}: {
  open: boolean
  mode: 'general' | 'school'
  plateLabel?: string | null
  submitting: boolean
  onSubmit: (data: {
    phone: string
    name?: string
    schoolName?: string
    parentPhone?: string
  }) => Promise<boolean> | void
  onClose: () => void
}) {
  const isSchool = mode === 'school'

  // Étapes : téléphone → code OTP → profil (nom / parent).
  const [step, setStep] = useState<'phone' | 'otp' | 'profile'>('phone')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [parentPhone, setParentPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  // Mode démo (pilote) : code renvoyé par /otp pour affichage à l'écran.
  const [demoCode, setDemoCode] = useState<string | null>(null)
  const [otpSending, setOtpSending] = useState(false)
  const [otpVerifying, setOtpVerifying] = useState(false)
  const [localSubmitting, setLocalSubmitting] = useState(false)
  const [otpError, setOtpError] = useState<string | null>(null)
  // Anti-spam UI : secondes restantes avant de pouvoir renvoyer un code.
  const [resendCooldown, setResendCooldown] = useState(0)

  // Reset complet quand le modal se ferme.
  useEffect(() => {
    if (!open) {
      setStep('phone')
      setPhone('')
      setName('')
      setParentPhone('')
      setOtpCode('')
      setDemoCode(null)
      setOtpSending(false)
      setOtpVerifying(false)
      setLocalSubmitting(false)
      setOtpError(null)
      setResendCooldown(0)
    }
  }, [open])

  // Compte à rebours du bouton « Renvoyer le code ».
  useEffect(() => {
    if (resendCooldown <= 0) return
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendCooldown])

  if (!open) return null

  const phoneClean = phone.replace(/[^\d+]/g, '')
  const phoneValid = phoneClean.length >= 8
  const otpClean = otpCode.replace(/\D/g, '').slice(0, 4)
  const otpValid = otpClean.length === 4
  const resendDisabled = otpSending || resendCooldown > 0

  // ---------------------------------------------------------------
  // Étape 1 — envoyer le code OTP
  // ---------------------------------------------------------------
  const sendOtp = async () => {
    if (!phoneValid || otpSending) return
    setOtpSending(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/city/citizens/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneClean }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        data?: { sent?: boolean; demoCode?: string }
        error?: string
      } | null
      if (json?.ok && json.data?.sent) {
        // Mode démo (pilote) : on récupère le code pour l'afficher.
        setDemoCode(json.data.demoCode ?? null)
        setOtpCode('')
        setStep('otp')
        setResendCooldown(30)
      } else {
        setOtpError(json?.error ?? 'Envoi du code impossible. Réessayez.')
      }
    } catch {
      setOtpError('Erreur réseau. Réessayez.')
    } finally {
      setOtpSending(false)
    }
  }

  // ---------------------------------------------------------------
  // Étape 2 — vérifier le code OTP
  // ---------------------------------------------------------------
  const verifyOtp = async () => {
    if (!otpValid || otpVerifying) return
    setOtpVerifying(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/city/citizens/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneClean, code: otpClean }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        data?: { verified?: boolean }
        error?: string
      } | null
      if (json?.ok && json.data?.verified) {
        setStep('profile')
      } else {
        setOtpError('Code invalide')
        setOtpCode('')
      }
    } catch {
      setOtpError('Erreur réseau. Réessayez.')
    } finally {
      setOtpVerifying(false)
    }
  }

  // ---------------------------------------------------------------
  // Étape 3 — envoi du profil final (POST /api/city/citizens via
  //           onSubmit ; le helper postCitizen joint verifiedOtp: true)
  // ---------------------------------------------------------------
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting || localSubmitting) return
    setLocalSubmitting(true)
    const data: {
      phone: string
      name?: string
      schoolName?: string
      parentPhone?: string
    } = { phone: phoneClean }
    if (name.trim()) data.name = name.trim()
    if (isSchool) {
      if (plateLabel) data.schoolName = plateLabel
      if (parentPhone.trim()) data.parentPhone = parentPhone.trim()
    }
    try {
      await onSubmit(data)
    } finally {
      setLocalSubmitting(false)
    }
  }

  const subtitle =
    step === 'phone'
      ? 'Votre numéro suffit — aucune appli à installer.'
      : step === 'otp'
        ? 'Saisissez le code reçu par SMS / WhatsApp.'
        : 'Numéro vérifié — complétez votre profil.'

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Inscription citoyenne"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        style={{ borderTop: '6px solid #0026A3' }}
      >
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Photo réelle — remplace l'émoji (école / pièce d'identité) */}
            <SmartImg
              sources={isSchool ? imageSourcesFor(CITY_MODULE_IMAGES, 'education') : imageSourcesFor(CITY_DEMARCHE_IMAGES, 'document')}
              alt={isSchool ? 'Pointage école' : 'Identification rapide'}
              className="h-12 w-12 rounded-xl ring-2 ring-[#FFD700]"
            />
            <div>
              <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
                {isSchool ? 'Pointage école' : 'Identification rapide'}
              </h2>
              <p className="text-xs text-[#1A1A1A]/55">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-full p-1 text-[#1A1A1A]/40 transition hover:bg-[#F5F5F5] hover:text-[#1A1A1A]"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* --------------------------------------------------------------- */}
        {/* Étape 1 — Téléphone + envoi du code OTP                          */}
        {/* --------------------------------------------------------------- */}
        {step === 'phone' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendOtp()
            }}
            className="space-y-4"
          >
            {/* Téléphone (required) */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1A1A1A]">
                Téléphone <span className="text-[#E30613]">*</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+221 77 000 00 00"
                autoComplete="tel"
                required
                className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0026A3] focus:outline-none focus:ring-2 focus:ring-[#0026A3]/20"
              />
              <p className="mt-1 text-xs text-[#1A1A1A]/50">
                Nous vous identifierons par ce numéro pour vos prochaines visites.
              </p>
            </div>

            {otpError && (
              <p className="rounded-lg bg-[#E30613]/10 px-3 py-2 text-xs font-semibold text-[#E30613]">
                {otpError}
              </p>
            )}

            {/* Note privacy */}
            <div className="rounded-xl bg-[#0026A3]/5 px-3 py-2.5">
              <p className="text-xs leading-relaxed text-[#1A1A1A]/65">
                <Shield className="mr-1 inline size-3 text-[#0026A3]" />
                Vos données restent confidentielles et ne sont partagées qu&apos;avec
                les services municipaux pour votre sécurité.
              </p>
            </div>

            <Button
              type="submit"
              disabled={!phoneValid || otpSending}
              className="w-full rounded-xl bg-[#0026A3] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#1E40AF]"
            >
              {otpSending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Envoi du code…
                </>
              ) : (
                <>
                  <MessageCircle className="size-4" />
                  Envoyer le code
                </>
              )}
            </Button>
          </form>
        )}

        {/* --------------------------------------------------------------- */}
        {/* Étape 2 — Saisie + vérification du code OTP                      */}
        {/* --------------------------------------------------------------- */}
        {step === 'otp' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              verifyOtp()
            }}
            className="space-y-4"
          >
            {/* Succès : code « envoyé » */}
            <div className="rounded-xl bg-[#00A651]/10 px-3 py-2.5">
              <p className="text-xs font-semibold leading-relaxed text-[#00A651]">
                <Check className="mr-1 inline size-3" />
                Code envoyé par SMS / WhatsApp.
              </p>
            </div>

            {/* Mode démo (pilote) : on affiche le code à l'écran tant qu'on
                n'a pas d'envoi SMS / WhatsApp réel. À supprimer ensuite. */}
            {demoCode && (
              <div
                className="px-3 py-3"
                style={{ background: '#FFD700', borderRadius: '14px' }}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1A1A1A]/60">
                  Mode démonstration
                </p>
                <p className="mt-1 text-sm font-semibold text-[#1A1A1A]">
                  Code de démonstration :&nbsp;
                  <span className="text-lg font-extrabold tracking-[0.3em]">
                    {demoCode}
                  </span>
                </p>
                <p className="mt-1 text-[10px] text-[#1A1A1A]/55">
                  Pilotage en cours — l&apos;envoi réel par SMS / WhatsApp sera
                  activé prochainement.
                </p>
              </div>
            )}

            {/* Saisie du code (4 chiffres) */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1A1A1A]">
                Code de vérification <span className="text-[#E30613]">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="0000"
                autoComplete="one-time-code"
                required
                className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] focus:border-[#0026A3] focus:outline-none focus:ring-2 focus:ring-[#0026A3]/20"
              />
              <p className="mt-1 text-xs text-[#1A1A1A]/50">
                Saisissez les 4 chiffres reçus.
              </p>
            </div>

            {otpError && (
              <p className="rounded-lg bg-[#E30613]/10 px-3 py-2 text-xs font-semibold text-[#E30613]">
                {otpError}
              </p>
            )}

            {/* Liens : changer le numéro / renvoyer le code */}
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep('phone')
                  setOtpCode('')
                  setDemoCode(null)
                  setOtpError(null)
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#0026A3] transition hover:underline"
              >
                <ArrowLeft className="size-3" />
                Changer le numéro
              </button>
              <button
                type="button"
                onClick={sendOtp}
                disabled={resendDisabled}
                className="inline-flex items-center gap-1 font-semibold text-[#0026A3] transition hover:underline disabled:cursor-not-allowed disabled:text-[#1A1A1A]/30 disabled:no-underline"
              >
                <RefreshCw className="size-3" />
                {resendCooldown > 0
                  ? `Renvoyer (${resendCooldown}s)`
                  : 'Renvoyer le code'}
              </button>
            </div>

            {/* Note privacy */}
            <div className="rounded-xl bg-[#0026A3]/5 px-3 py-2.5">
              <p className="text-xs leading-relaxed text-[#1A1A1A]/65">
                <Shield className="mr-1 inline size-3 text-[#0026A3]" />
                Vos données restent confidentielles et ne sont partagées qu&apos;avec
                les services municipaux pour votre sécurité.
              </p>
            </div>

            <Button
              type="submit"
              disabled={!otpValid || otpVerifying}
              className="w-full rounded-xl bg-[#0026A3] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#1E40AF]"
            >
              {otpVerifying ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Vérification…
                </>
              ) : (
                <>
                  <Check className="size-4" />
                  Vérifier
                </>
              )}
            </Button>
          </form>
        )}

        {/* --------------------------------------------------------------- */}
        {/* Étape 3 — Profil (nom / parent) + inscription finale             */}
        {/* --------------------------------------------------------------- */}
        {step === 'profile' && (
          <form onSubmit={handleFinalSubmit} className="space-y-4">
            {/* Rappel du numéro vérifié */}
            <div className="rounded-xl bg-[#00A651]/10 px-3 py-2.5">
              <p className="text-xs font-semibold leading-relaxed text-[#00A651]">
                <Check className="mr-1 inline size-3" />
                Numéro vérifié : {phone}
              </p>
            </div>

            {/* Nom (optional) */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1A1A1A]">
                Nom <span className="text-[#1A1A1A]/40">(optionnel)</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aminata Diop"
                autoComplete="name"
                className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0026A3] focus:outline-none focus:ring-2 focus:ring-[#0026A3]/20"
              />
            </div>

            {/* Mode école : téléphone du parent */}
            {isSchool && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#1A1A1A]">
                  Téléphone du parent / tuteur{' '}
                  <span className="text-[#1A1A1A]/40">(optionnel)</span>
                </label>
                <input
                  type="tel"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="+221 77 123 45 67"
                  autoComplete="tel"
                  className="w-full rounded-xl border border-[#EAE5DC] bg-[#FAFAF7] px-4 py-3 text-base focus:border-[#0026A3] focus:outline-none focus:ring-2 focus:ring-[#0026A3]/20"
                />
                <p className="mt-1 text-xs text-[#1A1A1A]/50">
                  Un SMS sera envoyé à votre parent à chaque pointage.
                </p>
              </div>
            )}

            {/* Note privacy */}
            <div className="rounded-xl bg-[#0026A3]/5 px-3 py-2.5">
              <p className="text-xs leading-relaxed text-[#1A1A1A]/65">
                <Shield className="mr-1 inline size-3 text-[#0026A3]" />
                Vos données restent confidentielles et ne sont partagées qu&apos;avec
                les services municipaux pour votre sécurité.
              </p>
            </div>

            {/* Submit */}
            <Button
              type="submit"
              disabled={submitting || localSubmitting}
              className="w-full rounded-xl bg-[#0026A3] py-5 text-base font-bold uppercase tracking-wide text-white hover:bg-[#1E40AF]"
            >
              {submitting || localSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Inscription…
                </>
              ) : (
                <>
                  <LogIn className="size-4" />
                  Continuer
                </>
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

// ============================================================
// 10. SchoolCheckinView — vue pointage pour plaques de type 'ecole'
//     Affiche 3 gros boutons (arrivé / parti / souci) + confirmation
//     vocale Aminata + notification parent mockée. Lien "Menu complet"
//     pour basculer vers la MainView standard.
// ============================================================

type SchoolCheckinPhase = 'actions' | 'confirm'

function SchoolCheckinView({
  plate,
  citizenPhone,
  citizenName,
  currentHour,
  aminataName,
  onEnsureCitizen,
  onOpenFullMenu,
}: {
  plate: CityPlate
  citizenPhone: string | null
  citizenName: string | null
  currentHour: number
  aminataName?: string
  onEnsureCitizen: (mode?: 'general' | 'school') => Promise<string | null>
  onOpenFullMenu: () => void
}) {
  const { toast } = useToast()
  const [localPhase, setLocalPhase] = useState<SchoolCheckinPhase>('actions')
  const [submitting, setSubmitting] = useState(false)
  const [lastCheckin, setLastCheckin] = useState<{
    status: 'arrived' | 'left' | 'sos'
    time: string
    parentNotified: boolean
  } | null>(null)

  // Nom de l'assistante vocale (personnalisable par la mairie).
  const voiceName = aminataName ?? 'Aminata'
  // Salutation adaptée à l'heure : 18h-06h → "Bonsoir", sinon "Bonjour".
  // (Task 4 — gestion unifiée avec la MainView.)
  const isEvening = currentHour >= 18 || currentHour < 6

  /** Effectue un check-in école (POST /api/city/checkins). */
  const handleCheckin = async (status: 'arrived' | 'left' | 'sos') => {
    // 1. Identifier le citoyen si nécessaire (mode 'school').
    let phone: string | null = citizenPhone
    if (!phone) {
      try {
        phone = await onEnsureCitizen('school')
      } catch {
        phone = null
      }
    }
    if (!phone) {
      // L'utilisateur a annulé l'identification — on abandonne.
      return
    }

    // 2. VOIX — Aminata confirme DANS le geste utilisateur (avant await).
    // iOS Safari et Chrome mobile exigent un appel synchrone au speak().
    try {
      const msg =
        status === 'arrived'
          ? `${voiceName} confirme votre arrivée à l'école ${plate.label}. Pointage enregistré. Le parent sera notifié à la prochaine synchronisation.`
          : status === 'left'
            ? `${voiceName} confirme votre départ de l'école ${plate.label}. Bon retour à la maison.`
            : `${voiceName} a transmis votre signalement à l'école ${plate.label}. Un responsable va vous contacter.`
      parler(msg)
    } catch {
      /* ignore */
    }

    setSubmitting(true)
    const result = await postCheckin({
      plateId: plate.id,
      citizenPhone: phone,
      status,
    })
    setSubmitting(false)

    if (result.ok) {
      setLastCheckin({
        status,
        time: result.checkin.createdAt,
        // Mock : on suppose que la notification parent part à chaque fois.
        parentNotified: true,
      })
      // Gamification — +2 points pour un check-in école (arrivée / départ).
      // On n'gamifie PAS le SOS ('sos') — la sécurité n'est jamais récompensée.
      if (status === 'arrived' || status === 'left') {
        void firePointsAward(phone, 'checkin', result.checkin.id, toast)
      }
      setLocalPhase('confirm')
    } else {
      toast({
        title: 'Pointage impossible',
        description: result.error,
      })
    }
  }

  // --- Phase confirmation ---
  if (localPhase === 'confirm' && lastCheckin) {
    return (
      <SchoolCheckinConfirmation
        plate={plate}
        status={lastCheckin.status}
        time={lastCheckin.time}
        parentNotified={lastCheckin.parentNotified}
        citizenName={citizenName}
        aminataName={voiceName}
        onContinue={() => setLocalPhase('actions')}
        onOpenFullMenu={onOpenFullMenu}
      />
    )
  }

  // --- Phase actions ---
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-white">
      {/* Header signalétique bleu */}
      <header
        className="px-5 pb-6 pt-5 shadow-xl"
        style={{ background: '#0026A3', borderRadius: '0 0 24px 24px' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Photo réelle de l'école — remplace l'émoji */}
            <SmartImg
              sources={imageSourcesFor(CITY_MODULE_IMAGES, 'education')}
              alt="Pointage école"
              className="h-12 w-12 rounded-xl"
            />
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-white">
                Pointage école
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/60">
                Ville Connectée
              </p>
            </div>
          </div>
          <button
            onClick={onOpenFullMenu}
            className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-white/20"
          >
            Menu complet
          </button>
        </div>

        {/* Carte école */}
        <div
          className="mt-5 flex items-center gap-3 bg-white px-4 py-3"
          style={{ borderRadius: '16px' }}
        >
          <div
            className="flex h-10 w-10 items-center justify-center bg-[#0026A3]"
            style={{ borderRadius: '10px' }}
          >
            <span className="text-xl">📍</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#1A1A1A]">{plate.label}</p>
            <p className="truncate text-xs text-[#1A1A1A]/60">
              {plate.district ? `${plate.district} · ` : ''}Dakar · #{plate.plateNumber}
            </p>
          </div>
        </div>

        <h1 className="mt-4 text-xl font-bold leading-tight text-white">
          {isEvening ? 'Bonsoir.' : 'Bonjour.'}
        </h1>
        <p className="mt-1 text-sm text-white/80">
          {citizenPhone
            ? `Connecté${citizenName ? ` · ${citizenName}` : ''}. Pointez votre présence ci-dessous.`
            : 'Identifiez-vous une fois pour pointer votre présence.'}
        </p>
      </header>

      {/* Contenu */}
      <main className="flex-1 space-y-4 px-4 py-6">
        {/* Bannière identification si pas encore inscrit */}
        {!citizenPhone && (
          <div
            className="rounded-2xl border border-[#FFD700]/40 bg-[#FFD700]/10 p-4"
          >
            <div className="mb-2 flex items-center gap-2">
              <LogIn className="size-4 text-[#0026A3]" />
              <p className="text-sm font-bold text-[#1A1A1A]">Identifiez-vous</p>
            </div>
            <p className="text-xs text-[#1A1A1A]/65">
              Votre numéro de téléphone suffit pour pointer. Une seule
              inscription pour tous les pointages de l&apos;année.
            </p>
            <Button
              onClick={() => void onEnsureCitizen('school')}
              className="mt-3 w-full rounded-xl bg-[#0026A3] py-3 text-sm font-bold text-white hover:bg-[#1E40AF]"
            >
              <LogIn className="size-4" />
              S&apos;identifier
            </Button>
          </div>
        )}

        <h2 className="text-sm font-bold uppercase tracking-wide text-[#1A1A1A]/60">
          Que faites-vous ?
        </h2>

        {/* Bouton 1 — Arrivée (vert) */}
        <button
          onClick={() => void handleCheckin('arrived')}
          disabled={submitting || !citizenPhone}
          className="flex w-full items-center gap-4 rounded-2xl p-5 text-left shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: '#00A651', color: '#FFFFFF' }}
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Check className="size-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold" style={TITLE_FONT}>
              Je suis bien arrivé
            </p>
            <p className="text-xs text-white/80">Pointage d&apos;arrivée · parent notifié</p>
          </div>
          <span className="text-2xl">✅</span>
        </button>

        {/* Bouton 2 — Départ (bleu) */}
        <button
          onClick={() => void handleCheckin('left')}
          disabled={submitting || !citizenPhone}
          className="flex w-full items-center gap-4 rounded-2xl p-5 text-left shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: '#0066CC', color: '#FFFFFF' }}
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <DoorOpen className="size-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold" style={TITLE_FONT}>
              Je quitte l&apos;école
            </p>
            <p className="text-xs text-white/80">Pointage de sortie · parent notifié</p>
          </div>
          <span className="text-2xl">🚪</span>
        </button>

        {/* Bouton 3 — Souci (rouge) */}
        <button
          onClick={() => void handleCheckin('sos')}
          disabled={submitting || !citizenPhone}
          className="flex w-full items-center gap-4 rounded-2xl p-5 text-left shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: '#E30613', color: '#FFFFFF' }}
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <AlertTriangle className="size-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold" style={TITLE_FONT}>
              J&apos;ai un souci
            </p>
            <p className="text-xs text-white/80">Signaler un problème · école alertée</p>
          </div>
          <span className="text-2xl">⚠️</span>
        </button>

        {submitting && (
          <p className="flex items-center justify-center gap-2 text-xs text-[#1A1A1A]/55">
            <Loader2 className="size-3 animate-spin" />
            Envoi du pointage…
          </p>
        )}

        {/* Lien menu complet */}
        <button
          onClick={onOpenFullMenu}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#1A1A1A]/10 py-3 text-sm font-semibold text-[#0026A3] transition hover:bg-[#F5F5F5]"
        >
          Menu complet des services
          <ArrowLeft className="size-3 rotate-180" />
        </button>
      </main>

      {/* Footer */}
      <footer className="px-4 pb-6 pt-2 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1A1A1A]/40">
          ✨ {voiceName.toUpperCase()} — VOTRE ÉCOLE CONNECTÉE
        </p>
      </footer>
    </div>
  )
}

// ============================================================
// SchoolCheckinConfirmation — écran de confirmation après pointage
// ============================================================

function SchoolCheckinConfirmation({
  plate,
  status,
  time,
  parentNotified,
  citizenName,
  aminataName,
  onContinue,
  onOpenFullMenu,
}: {
  plate: CityPlate
  status: 'arrived' | 'left' | 'sos'
  time: string
  parentNotified: boolean
  citizenName?: string | null
  aminataName?: string
  onContinue: () => void
  onOpenFullMenu: () => void
}) {
  const voiceName = aminataName ?? 'Aminata'
  const config = {
    arrived: {
      emoji: '✅',
      title: 'Arrivée confirmée',
      color: '#00A651',
      bg: '#00A651',
    },
    left: {
      emoji: '🚪',
      title: 'Départ confirmé',
      color: '#0066CC',
      bg: '#0066CC',
    },
    sos: {
      emoji: '⚠️',
      title: 'Signalement envoyé',
      color: '#E30613',
      bg: '#E30613',
    },
  }[status]

  // Photo réelle du cercle de confirmation — remplace l'émoji géant.
  const checkinImageSources =
    status === 'sos'
      ? imageSourcesFor(CITY_SOS_IMAGES, 'sos')
      : status === 'left'
        ? imageSourcesFor(CITY_MODULE_IMAGES, 'transport')
        : imageSourcesFor(CITY_MODULE_IMAGES, 'education')

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      {/* Cercle de confirmation — photo réelle */}
      <div
        className="size-28 overflow-hidden rounded-full shadow-lg"
        style={{ background: config.bg }}
        aria-hidden
      >
        <SmartImg
          sources={checkinImageSources}
          alt={config.title}
          className="size-28 rounded-full"
        />
      </div>

      {/* Titre */}
      <h1 className="mt-6 text-2xl font-bold text-[#1A1A1A]" style={TITLE_FONT}>
        {config.title}
      </h1>

      {/* Aminata confirme… */}
      <p className="mt-2 text-sm text-[#1A1A1A]/65">
        {voiceName} confirme {citizenName ? `à ${citizenName}` : 'votre action'} à{' '}
        <strong className="font-semibold text-[#1A1A1A]">{plate.label}</strong>.
      </p>

      {/* Notification parent */}
      {parentNotified && (
        <div
          className="mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 shadow-sm"
          style={{ background: `${config.bg}15`, color: config.color }}
        >
          <Check className="size-4" />
          <span className="text-sm font-semibold">
            Pointage enregistré. Le parent sera notifié à la prochaine synchronisation.
          </span>
        </div>
      )}

      {/* Métadonnées */}
      <div className="mt-6 w-full rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#1A1A1A]/50">École</span>
          <span className="font-mono font-bold text-[#1A1A1A]">
            {plate.label}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-[#1A1A1A]/50">Heure</span>
          <span className="font-mono font-bold text-[#1A1A1A]">
            {formatHeure(time)} · {relTime(time)}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-[#1A1A1A]/50">Plaque</span>
          <span className="font-mono font-bold text-[#1A1A1A]">#{plate.plateNumber}</span>
        </div>
      </div>

      {/* Boutons */}
      <div className="mt-8 w-full space-y-2">
        <Button
          onClick={onContinue}
          className="w-full rounded-xl py-5 text-base text-white"
          style={{ background: config.bg }}
        >
          <Check className="size-4" />
          Faire un autre pointage
        </Button>
        <Button
          onClick={onOpenFullMenu}
          variant="outline"
          className="w-full rounded-xl border-[#1A1A1A]/20 py-3 text-sm"
        >
          Menu complet des services
          <ArrowLeft className="size-3 rotate-180" />
        </Button>
      </div>
    </div>
  )
}

// ============================================================
// MesSignalementsView — historique citoyen ("Mes signalements")
// ------------------------------------------------------------
// Task 2-E · Feature #1 — Citizen incident history.
//
// Le citoyen (identifié par son téléphone) consulte l'historique des
// incidents qu'il a créés depuis les plaques QR. Route publique :
// GET /api/city/citizens/[phone]/incidents — aucun token requis.
//
// Affichage :
//   - Liste de cartes (type icône, catégorie badge, description
//     courte, status pill coloré, date, plaque label).
//   - Chaque carte est expansible pour afficher la timeline
//     (created → arrivedAt → resolvedAt) + lien Google Maps si GPS.
//   - Empty state : "Vous n'avez pas encore de signalements…"
//   - Si citoyen non inscrit : invite à s'identifier d'abord
//     (réutilise CitizenRegistrationModal).
//   - Bouton retour + bouton refresh (re-fetch).
// ============================================================

/** Format DTO renvoyé par /api/city/citizens/[phone]/incidents. */
type CitizenIncidentDto = {
  id: string
  type: string
  category: string | null
  description: string | null
  status: string // pending | assigned | in_progress | resolved
  assignedTo: string | null
  createdAt: string
  arrivedAt: string | null
  resolvedAt: string | null
  plateLabel: string | null
  plateDistrict: string | null
  plateNumber: string | null
  gpsLat: number | null
  gpsLng: number | null
}

/** Map type d'incident → emoji + couleur pour la carte. */
function incidentTypeVisual(type: string): { emoji: string; color: string; label: string } {
  switch (type) {
    case 'emergency':
      return { emoji: '🚨', color: '#E30613', label: 'Urgence' }
    case 'report':
      return { emoji: '📢', color: '#FF6B00', label: 'Signalement' }
    case 'orientation':
      return { emoji: '🗺️', color: '#0066CC', label: 'Orientation' }
    case 'artisan':
      return { emoji: '🛠️', color: '#00A651', label: 'Artisan' }
    case 'mairie':
      return { emoji: '🏛️', color: '#6B4C9A', label: 'Mairie' }
    default:
      return { emoji: '📋', color: '#6B7280', label: type }
  }
}

/** Map status → couleur + label de la pill de statut. */
function incidentStatusPill(status: string): { bg: string; color: string; label: string } {
  switch (status) {
    case 'pending':
      return { bg: '#FFA50015', color: '#FFA500', label: 'En attente' }
    case 'assigned':
      return { bg: '#0066CC15', color: '#0066CC', label: 'Assigné' }
    case 'in_progress':
      return { bg: '#0066CC15', color: '#0066CC', label: 'En cours' }
    case 'resolved':
      return { bg: '#00A65115', color: '#00A651', label: 'Résolu' }
    default:
      return { bg: '#6B728015', color: '#6B7280', label: status }
  }
}

function MesSignalementsView({
  plate,
  onBack,
}: {
  plate: CityPlate
  onBack: () => void
}) {
  const [incidents, setIncidents] = useState<MyIncident[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  /** Fetch les signalements de cet appareil (par IDs stockés en localStorage).
   *  Aucune identification (téléphone / OTP) requise. */
  const fetchIncidents = useCallback(async () => {
    setLoading(true)
    try {
      const list = await fetchMyIncidents()
      setIncidents(list)
    } catch {
      setIncidents([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Au montage : fetch direct (pas d'identification nécessaire).
  useEffect(() => {
    void fetchIncidents()
  }, [fetchIncidents])

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FAFAF7]">
      {/* Header signalétique bleu */}
      <header
        className="px-5 pb-5 pt-5 shadow-xl"
        style={{ background: '#0026A3', borderRadius: '0 0 24px 24px' }}
      >
        {/* Bouton retour */}
        <button
          onClick={onBack}
          className="mb-4 flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider transition hover:bg-white/90"
          style={{ color: '#1A1A1A' }}
        >
          <ArrowLeft className="size-3.5" />
          <span>Retour</span>
        </button>

        <div className="flex items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-white"
            style={{ borderRadius: '14px' }}
          >
            <ClipboardList className="size-6 text-[#0026A3]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white" style={TITLE_FONT}>
              Mes signalements
            </h1>
            <p className="text-xs text-white/70">
              {loading
                ? 'Chargement…'
                : `${incidents.length} signalement${incidents.length > 1 ? 's' : ''}`}
            </p>
          </div>
        </div>
      </header>

      {/* Contenu */}
      <main className="space-y-3 px-4 py-6">
        {/* Cas : chargement */}
        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <Loader2 className="size-8 animate-spin text-[#0026A3]" />
            <p className="text-sm text-[#1A1A1A]/55">Chargement de vos signalements…</p>
          </div>
        )}

        {/* Cas : empty state */}
        {!loading && incidents.length === 0 && (
          <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
            <ClipboardList className="mx-auto size-12 text-[#1A1A1A]/25" />
            <p className="mt-3 text-base font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Aucun signalement pour l&apos;instant
            </p>
            <p className="mt-1 text-xs text-[#1A1A1A]/55">
              Vous n&apos;avez pas encore de signalements. Utilisez les modules
              ci-dessus pour signaler un incident.
            </p>
            <Button
              className="mt-4 w-full rounded-xl bg-[#FF6B00] py-3 text-sm font-bold text-white hover:bg-[#e55f00]"
              onClick={onBack}
            >
              <ArrowLeft className="size-4 rotate-180" />
              Signaler un incident
            </Button>
          </div>
        )}

        {/* Cas : liste des incidents */}
        {!loading && incidents.length > 0 && (
          <>
            {/* Toolbar refresh */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
                {incidents.length} signalement{incidents.length > 1 ? 's' : ''}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void fetchIncidents()}
              >
                <RefreshCw className="size-3.5" />
                Actualiser
              </Button>
            </div>

            {/* Cartes */}
            {incidents.map((inc) => {
              const tv = incidentTypeVisual(inc.type)
              const sp = incidentStatusPill(inc.status)
              const expanded = expandedId === inc.id
              const mapsUrl =
                inc.gpsLat != null && inc.gpsLng != null
                  ? `https://www.google.com/maps?q=${inc.gpsLat},${inc.gpsLng}`
                  : null
              return (
                <article
                  key={inc.id}
                  className="overflow-hidden rounded-2xl bg-white shadow-sm"
                  style={{ borderLeft: `4px solid ${tv.color}` }}
                >
                  {/* En-tête cliquable (expand/collapse) */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : inc.id)}
                    className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-[#FAFAF7]"
                    aria-expanded={expanded}
                  >
                    {/* Photo réelle du type d'incident — remplace l'émoji */}
                    <SmartImg
                      sources={imageSourcesFor(CITY_MODULE_PHOTOS, inc.type)}
                      alt={tv.label}
                      className="h-12 w-12 shrink-0 rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inc.category && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                            style={{ backgroundColor: `${tv.color}18`, color: tv.color }}
                          >
                            {inc.category}
                          </span>
                        )}
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                          style={{ backgroundColor: sp.bg, color: sp.color }}
                        >
                          {sp.label}
                        </span>
                      </div>
                      {inc.description && (
                        <p className="mt-1.5 line-clamp-2 text-sm text-[#1A1A1A]/80">
                          {inc.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#1A1A1A]/55">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3" />
                          {relTime(inc.createdAt)}
                        </span>
                        {inc.plateLabel && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {inc.plateLabel}
                          </span>
                        )}
                        {inc.assignedTo && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#1A1A1A]/70">
                            <User className="size-3" />
                            {inc.assignedTo}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronDown
                      className={cn(
                        'size-4 shrink-0 text-[#1A1A1A]/40 transition-transform',
                        expanded && 'rotate-180',
                      )}
                    />
                  </button>

                  {/* Détails expansés — timeline + GPS */}
                  {expanded && (
                    <div className="border-t border-[#EAE5DC] px-4 py-3">
                      <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">
                        Suivi
                      </h3>
                      <ol className="mt-2 space-y-2">
                        <li className="flex items-start gap-2 text-xs">
                          <span className="mt-0.5 size-2 rounded-full bg-[#FF6B00]" />
                          <div>
                            <p className="font-semibold text-[#1A1A1A]">Signalement créé</p>
                            <p className="text-[#1A1A1A]/55">
                              {new Date(inc.createdAt).toLocaleString('fr-FR')}
                            </p>
                          </div>
                        </li>
                        {inc.arrivedAt && (
                          <li className="flex items-start gap-2 text-xs">
                            <span className="mt-0.5 size-2 rounded-full bg-[#0066CC]" />
                            <div>
                              <p className="font-semibold text-[#1A1A1A]">Agent arrivé sur place</p>
                              <p className="text-[#1A1A1A]/55">
                                {new Date(inc.arrivedAt).toLocaleString('fr-FR')}
                              </p>
                            </div>
                          </li>
                        )}
                        {inc.resolvedAt && (
                          <li className="flex items-start gap-2 text-xs">
                            <span className="mt-0.5 size-2 rounded-full bg-[#00A651]" />
                            <div>
                              <p className="font-semibold text-[#1A1A1A]">Incident résolu</p>
                              <p className="text-[#1A1A1A]/55">
                                {new Date(inc.resolvedAt).toLocaleString('fr-FR')}
                              </p>
                            </div>
                          </li>
                        )}
                      </ol>

                      {/* GPS link */}
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0066CC]/10 px-3 py-2 text-xs font-bold text-[#0066CC] transition hover:bg-[#0066CC]/15"
                        >
                          <ExternalLink className="size-3.5" />
                          Voir sur Google Maps
                          <span className="text-[#1A1A1A]/40">
                            ({inc.gpsLat?.toFixed(4)}, {inc.gpsLng?.toFixed(4)})
                          </span>
                        </a>
                      )}

                      {/* Référence */}
                      <p className="mt-3 text-[10px] text-[#1A1A1A]/40">
                        Référence : #{inc.id.slice(-6)}
                        {inc.plateNumber ? ` · Plaque ${inc.plateNumber}` : ''}
                      </p>
                    </div>
                  )}
                </article>
              )
            })}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="px-4 pb-6 pt-2 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1A1A1A]/40">
          ✨ VOS SIGNALEMENTS — VILLE CONNECTÉE
        </p>
      </footer>
    </div>
  )
}

// ============================================================
// Export par défaut
// ============================================================

export default CityScanView

// ============================================================
// ShopView — Page commerce directe (QR code artisan)
// ------------------------------------------------------------
// Quand un client scanne le QR code d'un commerce (?shop=<token>),
// cette vue s'affiche à la place du menu citoyen général. Elle montre
// UNIQUEMENT le commerce : photo, nom, menu/tarifs, contact, commande.
// ============================================================

function ShopView({ token, onExit }: { token: string; onExit?: () => void }) {
  const { toast } = useToast()
  const [business, setBusiness] = useState<CityBusiness | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const res = await fetch(`/api/city/artisans?shop=${encodeURIComponent(token)}`, { cache: 'no-store' })
        const json = (await res.json().catch(() => null)) as
          | { ok: true; data: { artisans?: CityBusiness[] } }
          | { ok: false; error?: string }
          | null
        if (cancelled) return
        if (json?.ok && json.data?.artisans && json.data.artisans.length > 0) {
          setBusiness(json.data.artisans[0])
        } else {
          setError(json && !json.ok ? (json.error ?? 'Commerce introuvable') : 'Commerce introuvable')
        }
      } catch {
        if (!cancelled) setError('Erreur réseau. Vérifiez votre connexion.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [token])

  // Parse le menu (restaurants premium)
  const menuItems = useMemo<Array<{ name: string; price: string | number; photoUrl?: string | null }> | null>(() => {
    if (!business?.menu) return null
    try {
      const parsed = typeof business.menu === 'string' ? JSON.parse(business.menu) : business.menu
      if (Array.isArray(parsed)) {
        return parsed
          .filter((it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && 'name' in it)
          .slice(0, 8)
          .map((it) => ({
            name: String(it.name ?? ''),
            price: it.price ?? '',
            photoUrl: (it.photoUrl as string | null | undefined) ?? null,
          }))
      }
    } catch { /* ignore */ }
    return null
  }, [business?.menu])

  // Parse la grille tarifaire (artisans premium)
  const priceGridItems = useMemo<Array<{ service: string; price: string | number; unit?: string }> | null>(() => {
    if (!business?.priceGrid) return null
    try {
      const parsed = typeof business.priceGrid === 'string' ? JSON.parse(business.priceGrid) : business.priceGrid
      if (Array.isArray(parsed)) {
        return parsed
          .filter((it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && ('service' in it || 'name' in it))
          .slice(0, 6)
          .map((it) => ({
            service: String(it.service ?? it.name ?? ''),
            price: it.price ?? '',
            unit: (it.unit as string | undefined) ?? undefined,
          }))
      }
    } catch { /* ignore */ }
    return null
  }, [business?.priceGrid])

  /** URL WhatsApp pré-remplie pour commander. */
  const buildWhatsAppOrderUrl = (): string | null => {
    if (!business?.whatsapp) return null
    let msg = `Bonjour ${business.name}, je souhaite commander : `
    if (menuItems && menuItems.length > 0) {
      msg += menuItems.map((m) => `${m.name} (${m.price})`).join(', ')
    } else {
      msg += '(précisez votre commande)'
    }
    return `https://wa.me/${business.whatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`
  }

  const color = business ? businessCategoryColor(business.category) : '#0D4FA5'
  const orderUrl = business ? buildWhatsAppOrderUrl() : null

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF7]">
        <Loader2 className="size-8 animate-spin text-[#0D4FA5]" />
      </div>
    )
  }

  if (error || !business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAFAF7] p-6 text-center">
        <AlertTriangle className="size-10 text-[#E30613]" />
        <p className="text-sm font-semibold text-[#1A1A1A]">{error || 'Commerce introuvable'}</p>
        <p className="text-xs text-[#1A1A1A]/50">Ce QR code n'est peut-être plus actif.</p>
        {onExit && (
          <button onClick={onExit} className="mt-4 rounded-xl bg-[#0D4FA5] px-4 py-2 text-sm font-bold text-white">
            Retour
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAFAF7]">
      <main className="mx-auto max-w-md px-4 py-6">
        {/* Header commerce */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {/* Bannière — photo pleine largeur (h-32) ou dégradé couleur catégorie.
              Affichée AVANT la photo circulaire, qui chevauche son bord
              inférieur à la manière d'un avatar de profil. */}
          {business.photoUrl ? (
            <div className="h-32 w-full overflow-hidden">
              <img src={business.photoUrl} alt={business.name} className="h-full w-full object-cover" />
            </div>
          ) : (
            <div
              className="h-32 w-full"
              style={{
                background: `linear-gradient(135deg, ${color} 0%, ${color}99 100%)`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Contenu centré sous la bannière */}
          <div className="px-6 pb-6 pt-0 text-center">
            {/* Photo circulaire + badge promo — avatar plus petit chevauchant
                le bas de la bannière (effet overlap via -mt-10 + ring blanc). */}
            <div className="relative mx-auto -mt-10 mb-3 w-20">
              {business.photoUrl ? (
                <img src={business.photoUrl} alt={business.name} className="h-20 w-20 rounded-full object-cover mx-auto shadow-md ring-4 ring-white" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full mx-auto shadow-md ring-4 ring-white" style={{ backgroundColor: `${color}15` }}>
                  {business.category?.toLowerCase() === 'restaurant' ? (
                    <Utensils className="size-7" style={{ color }} />
                  ) : business.category?.toLowerCase() === 'coiffure' ? (
                    <Scissors className="size-7" style={{ color }} />
                  ) : (
                    <ShoppingBag className="size-7" style={{ color }} />
                  )}
                </div>
              )}
              {business.offerText && (
                <span className="absolute -right-1 -top-1 flex size-8 items-center justify-center rounded-full bg-[#E30613] text-[10px] font-bold text-white shadow-md ring-2 ring-white">
                  {business.offerText.match(/-?\d+%/)?.[0] || 'Promo'}
                </span>
              )}
            </div>

            <h1 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>{business.name}</h1>
          <span className="mt-1 inline-block rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ backgroundColor: `${color}20`, color }}>
            {business.category}
          </span>
          <p className="mt-1 text-sm text-[#1A1A1A]/65">{business.trade}</p>

          {/* Offre flash */}
          {business.offerText && (
            <div className="mt-3 rounded-xl bg-[#E30613]/5 px-3 py-2">
              <p className="text-xs font-bold text-[#E30613]">🔥 {business.offerText}</p>
            </div>
          )}

          {/* Horaires */}
          {business.hours && (
            <p className="mt-2 flex items-center justify-center gap-1 text-xs text-[#1A1A1A]/55">
              <Clock className="size-3" /> {business.hours}
            </p>
          )}

          {/* Adresse */}
          {business.address && (
            <p className="mt-1 flex items-center justify-center gap-1 text-xs text-[#1A1A1A]/55">
              <MapPin className="size-3" /> {business.address}
            </p>
          )}

          {/* Note */}
          {typeof business.rating === 'number' && business.rating > 0 && (
            <p className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold text-[#C9A961]">
              <Star className="size-3 fill-[#C9A961]" /> {business.rating.toFixed(1)}
              {typeof business.reviewCount === 'number' && business.reviewCount > 0 && (
                <span className="font-normal text-[#1A1A1A]/40">({business.reviewCount})</span>
              )}
            </p>
          )}
          </div>
        </div>

        {/* Description */}
        {business.description && (
          <div className="mt-3 rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-sm leading-relaxed text-[#1A1A1A]/70">{business.description}</p>
          </div>
        )}

        {/* Menu (restaurants) */}
        {menuItems && menuItems.length > 0 && (
          <div className="mt-3 rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#FF6B00]">🍽️ Menu</h2>
            <div className="grid grid-cols-2 gap-3">
              {menuItems.map((item, idx) => (
                <div key={idx} className="overflow-hidden rounded-xl bg-[#FAFAF7] border border-[#EAE5DC]">
                  {item.photoUrl ? (
                    <div className="h-20 w-full overflow-hidden">
                      <img src={item.photoUrl} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
                    </div>
                  ) : null}
                  <div className="p-2">
                    <p className="text-xs font-bold text-[#1A1A1A]">{item.name}</p>
                    <p className="text-xs font-semibold" style={{ color }}>{item.price}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Grille tarifaire (artisans) */}
        {priceGridItems && priceGridItems.length > 0 && (
          <div className="mt-3 rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#00A651]">🔧 Tarifs</h2>
            <div className="space-y-2">
              {priceGridItems.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-lg bg-[#FAFAF7] px-3 py-2">
                  <span className="text-xs font-medium text-[#1A1A1A]">{item.service}</span>
                  <span className="text-xs font-bold" style={{ color }}>{item.price}{item.unit ? ` / ${item.unit}` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Boutons d'action */}
        <div className="mt-4 space-y-2">
          {/* Appeler */}
          <button
            onClick={() => {
              try { parler(`Mise en relation avec ${business.name}.`) } catch { /* ignore */ }
              window.location.href = `tel:${business.phone.replace(/\s/g, '')}`
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D4FA5] py-4 text-sm font-bold text-white shadow-lg transition hover:bg-[#0A3D82]"
          >
            <Phone className="size-5" />
            Appeler
          </button>

          {/* Commander WhatsApp */}
          {orderUrl && (
            <button
              onClick={() => {
                try { parler('Ouverture de WhatsApp pour commander.') } catch { /* ignore */ }
                window.open(orderUrl, '_blank', 'noopener,noreferrer')
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-4 text-sm font-bold text-white shadow-lg transition hover:bg-[#047857]"
            >
              <MessageCircle className="size-5" />
              Commander sur WhatsApp
            </button>
          )}

          {/* Bouton WhatsApp direct (sans commande) */}
          {business.whatsapp && !orderUrl && (
            <button
              onClick={() => window.open(`https://wa.me/${business.whatsapp.replace(/[^\d]/g, '')}`, '_blank', 'noopener,noreferrer')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-4 text-sm font-bold text-white shadow-lg transition hover:bg-[#047857]"
            >
              <MessageCircle className="size-5" />
              Contacter sur WhatsApp
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <img src="/feedvoice/logo@2x.png" alt="FeedVoice" className="mx-auto h-8 w-auto opacity-60" />
          <p className="mt-1 text-[10px] text-[#1A1A1A]/40">Powered by FeedVoice · Ville Connectée</p>
        </div>
      </main>
    </div>
  )
}

// ============================================================
// SmartSearchBar — Barre de recherche intelligente par langage naturel
// ------------------------------------------------------------
// Le citoyen tape (ou parle via 🎤) ce qu'il veut faire.
// detectIntent() analyse les mots-clés → route vers le bon module.
// Aminata prononce l'intro du module à l'ouverture.
//
// Exemples :
//   "je signale un dégât des eaux" → Signalement (category=eau)
//   "publier un événement"         → Agenda (createMode)
//   "créer ma page restaurant"     → CommerceCreateForm
//   "pharmacie de garde"           → Santé (onDuty=true)
//   "j'ai perdu mon téléphone"     → Objets (type=lost)
// ============================================================

function SmartSearchBar({
  onRoute,
  onNoMatch,
}: {
  onRoute: (
    module: import('@/lib/city-intent-router').IntentModule,
    preselect?: import('@/lib/city-intent-router').IntentPreselect,
    voiceIntro?: string,
  ) => void
  onNoMatch: () => void
}) {
  const [query, setQuery] = useState('')
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault()
    const q = query.trim()
    if (!q) return
    const intent = detectIntent(q)
    if (intent) {
      onRoute(intent.module, intent.preselect, intent.voiceIntro)
    } else {
      onNoMatch()
    }
  }

  // --- Saisie vocale (ASR via /api/city/voice/asr) ---
  const startListening = async () => {
    if (listening || transcribing) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        // Convert blob to base64
        const reader = new FileReader()
        reader.onloadend = async () => {
          const base64 = (reader.result as string).replace(/^data:audio\/[a-zA-Z]+;base64,/, '')
          setTranscribing(true)
          try {
            const res = await fetch('/api/city/voice/asr', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audio: base64 }),
            })
            const json = await res.json()
            if (json?.ok && typeof json.text === 'string') {
              setQuery(json.text)
              // Auto-submit après transcription
              const intent = detectIntent(json.text)
              if (intent) {
                onRoute(intent.module, intent.preselect, intent.voiceIntro)
              } else {
                onNoMatch()
              }
            } else {
              // Erreur ASR — on garde le texte tapé s'il y en a
            }
          } catch {
            /* erreur réseau — ignore */
          } finally {
            setTranscribing(false)
          }
        }
        reader.readAsDataURL(blob)
      }
      mediaRecorderRef.current = mr
      mr.start()
      setListening(true)
      // Auto-stop après 5 secondes max
      setTimeout(() => {
        if (mr.state === 'recording') mr.stop()
      }, 5000)
    } catch {
      /* micro indisponible ou refusé — ignore */
      setListening(false)
    }
  }

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
    setListening(false)
  }

  return (
    <div className="w-full">
      {/* Barre de recherche */}
      <form onSubmit={handleSubmit} className="relative">
        <div className="flex items-center gap-1.5 rounded-2xl bg-white p-1.5 shadow-md ring-2 ring-[#0026A3]/10">
          {/* Microphone */}
          <button
            type="button"
            onClick={listening ? stopListening : startListening}
            disabled={transcribing}
            aria-label={listening ? 'Arrêter l\'enregistrement' : 'Parler'}
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl transition',
              listening
                ? 'animate-pulse bg-[#E30613] text-white'
                : 'bg-[#0026A3]/10 text-[#0026A3] hover:bg-[#0026A3]/20',
              transcribing && 'opacity-50',
            )}
          >
            {transcribing ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <Mic className="size-5" />
            )}
          </button>

          {/* Input texte */}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={listening ? 'Je vous écoute…' : 'Posez votre question ou dites ce que vous voulez faire…'}
            className="min-w-0 flex-1 bg-transparent text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 focus:outline-none"
            style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
          />

          {/* Submit */}
          <button
            type="submit"
            disabled={!query.trim() || transcribing}
            aria-label="Rechercher"
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl transition',
              query.trim()
                ? 'bg-[#FFD700] text-[#1A1A1A] hover:bg-[#FFC700]'
                : 'bg-[#F5F5F5] text-[#1A1A1A]/30',
            )}
          >
            <ArrowRight className="size-5" />
          </button>
        </div>
      </form>

      {/* Chips de suggestions rapides */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {QUICK_SUGGESTIONS.slice(0, 5).map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setQuery(s.query)
              const intent = detectIntent(s.query)
              if (intent) {
                onRoute(intent.module, intent.preselect, intent.voiceIntro)
              } else {
                onNoMatch()
              }
            }}
            className="rounded-full bg-[#0026A3]/5 px-2.5 py-1 text-[10px] font-semibold text-[#0026A3] transition hover:bg-[#0026A3]/10"
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Indicateur d'écoute */}
      {listening && (
        <p className="mt-2 text-center text-[10px] font-medium text-[#E30613]">
          🎤 Parlez maintenant… (cliquez pour arrêter)
        </p>
      )}
    </div>
  )
}

// ============================================================
// CommerceCreateForm — Formulaire public création commerce
// ------------------------------------------------------------
// Le commerçant scanne le QR code de la plaque de son quartier,
// tape "créer ma page restaurant" dans la SmartSearchBar, et
// arrive sur ce formulaire. Il remplit nom, métier, téléphone…
// Le commerce est créé avec verified=false (status=pending) →
// la mairie valide sous 48h via le dashboard.
//
// POST /api/city/artisans (endpoint existant) crée l'artisan
// avec un qrToken unique → le commerçant reçoit son QR code
// commerce à afficher dans sa boutique.
// ============================================================

const COMMERCE_TRADES: ReadonlyArray<{ id: string; label: string; emoji: string }> = [
  { id: 'Restaurant', label: 'Restaurant', emoji: '🍽️' },
  { id: 'Boutique', label: 'Boutique / Commerce', emoji: '🛍️' },
  { id: 'Plombier', label: 'Plombier', emoji: '🔧' },
  { id: 'Électricien', label: 'Électricien', emoji: '⚡' },
  { id: 'Menuisier', label: 'Menuisier', emoji: '🪚' },
  { id: 'Coiffeuse', label: 'Coiffeuse', emoji: '💇' },
  { id: 'Couturière', label: 'Couturière', emoji: '🧵' },
  { id: 'Mécanicien', label: 'Mécanicien', emoji: '🔧' },
  { id: 'Maçon', label: 'Maçon', emoji: '🏗️' },
  { id: 'Pharmacie', label: 'Pharmacie', emoji: '⚕️' },
  { id: 'Autre', label: 'Autre', emoji: '🏪' },
]

function CommerceCreateForm({
  plate,
  onBack,
}: {
  plate: CityPlate
  onBack: () => void
}) {
  const { toast } = useToast()
  const [name, setName] = useState('')
  const [trade, setTrade] = useState('Restaurant')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [address, setAddress] = useState('')
  const [hours, setHours] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [qrToken, setQrToken] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Indiquez le nom de votre commerce (min. 2 caractères).' })
      return
    }
    if (phone.trim().length < 6) {
      toast({ title: 'Téléphone requis', description: 'Indiquez un numéro de téléphone valide.' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/city/artisans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          trade: trade,
          phone: phone.trim(),
          whatsapp: whatsapp.trim() || undefined,
          district: plate.district ?? undefined,
          address: address.trim() || undefined,
          hours: hours.trim() || undefined,
          description: description.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok && json.data?.artisan) {
        setQrToken(json.data.artisan.qrToken ?? null)
        setSubmitted(true)
        try { parler('Votre commerce est inscrit. La mairie validera votre profil sous 48 heures. Vous recevrez votre QR code à afficher dans votre boutique.') } catch { /* ignore */ }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Inscription impossible. Réessayez.' })
      }
    } catch {
      toast({ title: 'Connexion impossible', description: 'Vérifiez votre réseau et réessayez.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#FAFAF7] px-4 py-6">
        <div className="mx-auto max-w-md">
          <button
            onClick={onBack}
            className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-[#0026A3]"
          >
            <ArrowLeft className="size-4" /> Retour
          </button>
          <div className="rounded-2xl bg-white p-6 text-center shadow-md">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-[#059669]/10">
              <CheckCircle2 className="size-8 text-[#059669]" />
            </div>
            <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>
              Inscription envoyée !
            </h2>
            <p className="mt-2 text-sm text-[#1A1A1A]/70">
              Votre commerce <strong>{name}</strong> est enregistré. La mairie validera votre profil sous 48 heures.
            </p>
            {qrToken && (
              <div className="mt-4 rounded-xl bg-[#FFD700]/10 p-3">
                <p className="text-xs font-semibold text-[#1A1A1A]">
                  Votre QR code commerce :
                </p>
                <p className="mt-1 text-[10px] text-[#1A1A1A]/60 break-all">
                  ?shop={qrToken}
                </p>
                <p className="mt-2 text-[10px] text-[#1A1A1A]/50">
                  Une fois validé, vos clients scanneront ce QR code pour voir votre page et commander.
                </p>
              </div>
            )}
            <button
              onClick={onBack}
              className="mt-5 w-full rounded-xl bg-[#0026A3] py-3 text-sm font-bold text-white transition hover:bg-[#001A6E]"
            >
              Retour aux services
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAFAF7] px-4 py-6">
      <div className="mx-auto max-w-md">
        <button
          onClick={onBack}
          className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-[#0026A3]"
        >
          <ArrowLeft className="size-4" /> Retour
        </button>

        <div className="mb-4 rounded-2xl bg-gradient-to-br from-[#059669] to-[#047857] p-4 text-white shadow-md">
          <div className="flex items-center gap-2">
            <Store className="size-5" />
            <h2 className="text-sm font-bold uppercase tracking-wide" style={TITLE_FONT}>
              Créer ma page commerce
            </h2>
          </div>
          <p className="mt-1 text-xs text-white/85">
            Inscrivez votre commerce gratuitement. La mairie valide votre profil sous 48h, puis vous recevrez votre QR code à afficher dans votre boutique.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-md">
          {/* Nom du commerce */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Nom du commerce *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={() => { try { parler('Indiquez le nom de votre commerce.') } catch { /* ignore */ } }}
              placeholder="Ex : Le Plateau Gourmet"
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Type de commerce */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Type de commerce *
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {COMMERCE_TRADES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrade(t.id)}
                  onFocus={() => { try { parler(`Vous êtes ${t.label}`) } catch { /* ignore */ } }}
                  className={cn(
                    'flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition',
                    trade === t.id
                      ? 'bg-[#059669] text-white'
                      : 'bg-[#F5F5F5] text-[#1A1A1A]/70 hover:bg-[#EAEAEA]',
                  )}
                >
                  <SmartImg
                    sources={imageSourcesFor(CITY_TRADE_PHOTOS, t.id)}
                    alt={t.label}
                    className="size-6 rounded-full"
                    imgClassName="rounded-full"
                  />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Téléphone */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Téléphone *
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onFocus={() => { try { parler('Votre numéro de téléphone pour que les clients vous contactent.') } catch { /* ignore */ } }}
              placeholder="+221 77 000 00 00"
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* WhatsApp */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              WhatsApp (optionnel)
            </label>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              onFocus={() => { try { parler('Numéro WhatsApp si différent du téléphone.') } catch { /* ignore */ } }}
              placeholder="+221 77 000 00 00"
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Adresse */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Adresse (optionnel)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onFocus={() => { try { parler('L\'adresse de votre commerce dans le quartier.') } catch { /* ignore */ } }}
              placeholder="Ex : Rue 10, près du marché"
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Horaires */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Horaires (optionnel)
            </label>
            <input
              type="text"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              onFocus={() => { try { parler('Vos horaires d\'ouverture, par exemple lundi à vendredi de 8h à 18h.') } catch { /* ignore */ } }}
              placeholder="Ex : Lun-Ven 8h-18h, Sam 8h-12h"
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Description (optionnel)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onFocus={() => { try { parler('Décrivez en une phrase ce que vous proposez.') } catch { /* ignore */ } }}
              placeholder="Ex : Cuisine sénégalaise traditionnelle. Thieboudienne, yassa, mafé."
              rows={2}
              className="w-full rounded-xl border border-[#1A1A1A]/10 px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          {/* Quartier (auto du QR code) */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              Quartier
            </label>
            <input
              type="text"
              value={plate.district ?? plate.label ?? ''}
              disabled
              className="w-full rounded-xl border border-[#1A1A1A]/10 bg-[#F5F5F5] px-3 py-2.5 text-sm text-[#1A1A1A]/50"
            />
            <p className="mt-1 text-[10px] text-[#1A1A1A]/45">
              Détecté automatiquement depuis la plaque QR scannée.
            </p>
          </div>

          {/* Bouton submit */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-3.5 text-sm font-bold uppercase tracking-wide text-white shadow-md transition hover:bg-[#047857] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Envoi en cours…
              </>
            ) : (
              <>
                <Send className="size-4" />
                Inscrire mon commerce
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
