'use client'

// ============================================================
// HotelScanView — Super-PWA Hôtelière Contextuelle
// ------------------------------------------------------------
// Le client scanne un QR code (?hotel=<token>) et obtient une
// interface adaptée au lieu :
//   - Mode Chambre (loc=room) → Room Service, Ménage, Spa, etc.
//   - Mode Restaurant (loc=restaurant) → Menu, Commander, Serveur
//   - Mode Piscine/Bar (loc=pool) → Cocktails, Snacks, Barman
//
// Voix Aminata : accueille le client au scan + guide les formulaires.
// Design Tropical/Resort : turquoise #06B6D4 + corail #F87171.
//
// 2025 — Refonte visuelle :
//   • Mode sombre / mode clair (bascule dans l'en-tête, persistée)
//   • TOUTES les icônes / émojis remplacés par de VRAIES PHOTOS
//     haute qualité (Unsplash) — voir src/lib/hotel-images.ts
//   • Grandes images héro + grilles de photos (plats circulaires)
// ============================================================

import { useEffect, useState, useCallback, useMemo, useRef, createContext, useContext, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import {
  Loader2, ArrowLeft, ArrowRight, Phone, MessageCircle, Plus, Minus,
  ShoppingBag, AlertTriangle, Star, Navigation, Send,
  Sun, Moon, BellRing, Mic, Square, X,
  Check, CheckCircle2, CalendarCheck, CalendarHeart, CalendarPlus, Megaphone, Sparkles, Play, Pause, BellOff, Heart,
  Coffee, Music, CloudSun, Clock, CarTaxiFront, User, Users, UtensilsCrossed,
  Zap, Luggage, Plane, Wine, Waves, ReceiptText, Handshake, BadgePercent, BedDouble,
  ShieldCheck, RefreshCcw, ExternalLink, Timer, PackageOpen,
  Home, Search, Wifi, Car, ConciergeBell, MapPin,
  Copy, KeyRound, Compass, Volume2, VolumeX,
  Camera, ImagePlus, FileText, Printer,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { parler, setTtsLang, setTtsMuted } from '@/lib/staff-tts'
import { jsPDF } from 'jspdf'
import { detectHotelLang, makeHotelT, buildWelcomeVoice, ttsLangCode, type HotelLang } from '@/lib/hotel-i18n'
import {
  HERO_IMAGES, HERO_HOTEL,
  dishImageSources, categoryImageSources,
  serviceImageSources, roomCardImageSources,
  incidentImageSources, tourismImageSources,
  minibarImageSources,
} from '@/lib/hotel-images'
import { getTemplate } from '@/lib/hotel-templates'

// --- Types ---

type HotelConfig = {
  name: string
  stars: number
  logoUrl?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  seoKeywords?: string | null
  primaryColor: string
  accentColor: string
  phone: string | null
  whatsapp: string | null
  emergencyPhone: string | null
  conciergePhone: string | null
  googleReviewUrl: string | null
  lat: number | null
  lng: number | null
  city?: string | null
  address?: string | null
  flashMessage?: string | null
  // Design des pages QR — « classic » (Navy Signature) ou « mint » (Travel Mint)
  qrTheme?: string
  bannerRoomUrl: string | null
  bannerRestaurantUrl: string | null
  bannerPoolUrl: string | null
  wifiNetwork?: string | null
  wifiPassword?: string | null
  assistantName?: string | null
  designTemplate?: string | null
}

type HotelFlashAlert = {
  id: string
  type: string
  title: string
  message: string | null
  emoji: string | null
  targetLoc: string
  startAt: string
  endAt: string | null
}

type HotelLocationInfo = {
  loc: string // room | restaurant | pool | bar | spa
  ref: string
  label: string | null
  guestName: string | null
  guestPhone: string | null
  checkIn: string | null
  checkOut: string | null
  status?: string | null // active | occupied | cleaning | vacant
  roomPin?: string | null // PIN 4 chiffres chambre (sécurité commandes) — null si désactivé
}

type MenuItem = {
  id: string
  name: string
  description: string | null
  category: string
  price: number
  priceLabel: string | null
  photoUrl: string | null
  prepTime: number
  isFeatured: boolean
  dietTags: string
}

type CartItem = {
  itemId: string
  name: string
  price: number
  qty: number
}

// --- Données du séjour client (API /api/hotel/stay — PUBLIC) ---

type StayOrderItem = { itemId: string | null; name: string; price: number; qty: number }

type StayOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  items: StayOrderItem[]
  total: number
  paymentMode: string
  channel: string
  status: string
  notes: string | null
  createdAt: string
}

type StayRequest = {
  id: string
  requestRef: string
  type: string
  details: string | null
  preferredTime: string | null
  status: string
  assignedTo: string | null
  createdAt: string
  updatedAt: string
  resolvedAt: string | null
}

type StayData = {
  orders: StayOrder[]
  requests: StayRequest[]
  activeRequests: StayRequest[]
  housekeepingStatus: { id: string; type: string; status: string; preferredTime: string | null; details: string | null; updatedAt: string } | null
  incidents: Array<{ id: string; incidentRef: string; type: string; description: string | null; status: string; createdAt: string }>
  spaBookings: Array<{ id: string; bookingRef: string; treatment: string; preferredDate: string; preferredTime: string; status: string; price: number }>
  restaurantBookings: Array<{ id: string; bookingRef: string; partySize: number; preferredDate: string; preferredTime: string; status: string }>
  minibarItems: Array<{ id: string; name: string; description: string | null; category: string; price: number; photoUrl: string | null }>
  totals: { totalSpent: number; minibarSpent: number; ordersCount: number; requestsCount: number }
  lastOrder: StayOrder | null
}

// --- Constants ---

const COLOR_TURQUOISE = '#06B6D4'
const COLOR_CORAIL = '#F87171'

const MENU_CAT_LABELS: Record<string, string> = {
  breakfast: 'Petit-déjeuner', starter: 'Entrées', main: 'Plats', dessert: 'Desserts',
  drink: 'Boissons', cocktail: 'Cocktails', snack: 'Snacks',
}

const SERVICE_REQUEST_TYPES = [
  { id: 'housekeeping', label: 'Ménage / Linge', voice: 'Demande de ménage ou de linge. Indiquez ce dont vous avez besoin.' },
  { id: 'spa', label: 'Réservation Spa', voice: 'Réservation spa. Quel soin souhaitez-vous ?' },
  { id: 'wakeup', label: 'Réveil', voice: 'Réveil. À quelle heure souhaitez-vous être réveillé ?' },
  { id: 'laundry', label: 'Blanchisserie', voice: 'Service de blanchisserie. Indiquez les vêtements.' },
]

const INCIDENT_TYPES = [
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'cleanliness', label: 'Propreté' },
  { id: 'noise', label: 'Nuisance sonore' },
  { id: 'safety', label: 'Sécurité' },
  { id: 'other', label: 'Autre' },
]

// ============================================================
// Sécurité #2 — Géofencing GPS (helper haversine)
// ------------------------------------------------------------
// Calcul de la distance (en mètres) entre deux coordonnées GPS
// WGS84. Utilisé pour vérifier que le client est dans l'enceinte
// de l'hôtel (< 150 m) avant de commander au pool/restaurant.
// ============================================================
function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371e3 // Earth radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c // distance in meters
}

// ============================================================
// Thème sombre / clair — context + palette
// ============================================================

type HotelTheme = 'dark' | 'light'

const HotelThemeCtx = createContext<{ theme: HotelTheme; toggle: () => void; p: Palette }>({
  theme: 'dark',
  toggle: () => {},
  p: paletteFor('dark'),
})

type Palette = {
  page: string
  header: string
  card: string
  cardSoft: string
  textMain: string
  textSoft: string
  textFaint: string
  input: string
  chip: string
  chipOn: string
  footer: string
  overlayFrom: string
  divider: string
  btnTurquoise: string
  btnDark: string
  btnOutline: string
}

function paletteFor(theme: HotelTheme, mint = false): Palette {
  if (mint && theme === 'dark') {
    // --- Violet Premium Dark (Mint layout) — luxueux, profond ---
    return {
      page: 'bg-gradient-to-b from-[#0F0820] via-[#1A0B2E] to-[#0F0820] text-[#E8DFF5]',
      header: 'bg-[#1A0B2E]/95 backdrop-blur-md border-b border-[#A855F7]/20',
      card: 'bg-[#1E1235] border border-[#A855F7]/15',
      cardSoft: 'bg-white/[0.06] border border-[#A855F7]/10',
      textMain: 'text-[#E8DFF5]',
      textSoft: 'text-[#E8DFF5]/60',
      textFaint: 'text-[#E8DFF5]/40',
      input: 'bg-white/[0.06] border-[#A855F7]/20 text-white placeholder:text-white/30',
      chip: 'bg-white/10 text-[#E8DFF5]/70',
      chipOn: 'bg-[#A855F7] text-white',
      footer: 'bg-[#1A0B2E]/95 backdrop-blur-md border-t border-[#A855F7]/20',
      overlayFrom: 'from-[#0F0820] via-[#0F0820]/45 to-transparent',
      divider: 'border-[#A855F7]/15',
      btnTurquoise: 'bg-[#A855F7] text-white hover:bg-[#C084FC]',
      btnDark: 'bg-[#2D1B4E] text-white hover:bg-[#3D2B5E]',
      btnOutline: 'border-[#A855F7]/30 bg-transparent text-[#E8DFF5] hover:bg-[#A855F7]/10',
    }
  }
  if (mint && theme === 'light') {
    // --- Violet Premium Light (Mint layout) — élégant, lumineux ---
    return {
      page: 'bg-gradient-to-b from-[#F3EFFA] via-[#EDE7F6] to-[#F8F5FC] text-[#2D1B4E]',
      header: 'bg-white/95 backdrop-blur-md border-b border-[#A855F7]/15',
      card: 'bg-white border border-[#A855F7]/10 shadow-sm',
      cardSoft: 'bg-[#A855F7]/[0.04] border border-[#A855F7]/10',
      textMain: 'text-[#2D1B4E]',
      textSoft: 'text-[#2D1B4E]/60',
      textFaint: 'text-[#2D1B4E]/40',
      input: 'bg-white border-[#A855F7]/20 text-[#2D1B4E] placeholder:text-[#2D1B4E]/30',
      chip: 'bg-[#A855F7]/[0.08] text-[#2D1B4E]/70',
      chipOn: 'bg-[#A855F7] text-white',
      footer: 'bg-white/95 backdrop-blur-md border-t border-[#A855F7]/15',
      overlayFrom: 'from-[#2D1B4E] via-[#2D1B4E]/40 to-transparent',
      divider: 'border-[#A855F7]/10',
      btnTurquoise: 'bg-[#A855F7] text-white hover:bg-[#9333EA]',
      btnDark: 'bg-[#2D1B4E] text-white hover:bg-[#3D2B5E]',
      btnOutline: 'border-[#A855F7]/25 bg-transparent text-[#2D1B4E] hover:bg-[#A855F7]/5',
    }
  }
  if (theme === 'dark') {
    // --- Violet Premium Dark — luxueux, profond, accent violet ---
    return {
      page: 'bg-gradient-to-b from-[#0F0820] via-[#1A0B2E] to-[#0F0820] text-[#E8DFF5]',
      header: 'bg-[#1A0B2E]/95 backdrop-blur-md border-b border-[#A855F7]/20',
      card: 'bg-[#1E1235] border border-[#A855F7]/15',
      cardSoft: 'bg-white/[0.06] border border-[#A855F7]/10',
      textMain: 'text-[#E8DFF5]',
      textSoft: 'text-[#E8DFF5]/60',
      textFaint: 'text-[#E8DFF5]/40',
      input: 'bg-white/[0.06] border-[#A855F7]/20 text-white placeholder:text-white/30',
      chip: 'bg-white/10 text-[#E8DFF5]/70',
      chipOn: 'bg-[#A855F7] text-white',
      footer: 'bg-[#1A0B2E]/95 backdrop-blur-md border-t border-[#A855F7]/20',
      overlayFrom: 'from-[#0F0820] via-[#0F0820]/45 to-transparent',
      divider: 'border-[#A855F7]/15',
      btnTurquoise: 'bg-[#A855F7] text-white hover:bg-[#C084FC]',
      btnDark: 'bg-[#2D1B4E] text-white hover:bg-[#3D2B5E]',
      btnOutline: 'border-[#A855F7]/30 bg-transparent text-[#E8DFF5] hover:bg-[#A855F7]/10',
    }
  }
  // --- Violet Premium Light — élégant, lumineux, accent violet ---
  return {
    page: 'bg-gradient-to-b from-[#F3EFFA] via-[#EDE7F6] to-[#F8F5FC] text-[#2D1B4E]',
    header: 'bg-white/95 backdrop-blur-md border-b border-[#A855F7]/15',
    card: 'bg-white border border-[#A855F7]/10 shadow-sm',
    cardSoft: 'bg-[#A855F7]/[0.04] border border-[#A855F7]/10',
    textMain: 'text-[#2D1B4E]',
    textSoft: 'text-[#2D1B4E]/60',
    textFaint: 'text-[#2D1B4E]/40',
    input: 'bg-white border-[#A855F7]/20 text-[#2D1B4E] placeholder:text-[#2D1B4E]/30',
    chip: 'bg-[#A855F7]/[0.08] text-[#2D1B4E]/70',
    chipOn: 'bg-[#A855F7] text-white',
    footer: 'bg-white/95 backdrop-blur-md border-t border-[#A855F7]/15',
    overlayFrom: 'from-[#2D1B4E] via-[#2D1B4E]/40 to-transparent',
    divider: 'border-[#A855F7]/10',
    btnTurquoise: 'bg-[#A855F7] text-white hover:bg-[#9333EA]',
    btnDark: 'bg-[#2D1B4E] text-white hover:bg-[#3D2B5E]',
    btnOutline: 'border-[#A855F7]/25 bg-transparent text-[#2D1B4E] hover:bg-[#A855F7]/5',
  }
}

// ============================================================
// Palettes dédiées au template « roomservice » (sous-vues)
// ------------------------------------------------------------
// Les sous-vues (conciergerie, services, menu, séjour…) sont rendues
// DANS le wrapper .tpl-wrapper dont le fond est imposé par le template
// (crème #FAF6EF). La palette classique (texte clair #E8DFF5) y devient
// illisible — c'est elle qui rendait « bouton retour » et infos invisibles.
// On fournit donc deux palettes alignées sur le design Room Service :
//   • claire — crème/violet (cartes blanches, texte #241634, accents #7C3AED)
//   • sombre — violet nuit #160D26 (identique au mode sombre de la home)
// ============================================================
const RS_LIGHT_PALETTE: Palette = {
  page: 'bg-[#FAF6EF] text-[#241634]',
  header: 'bg-[#FAF6EF]/95 backdrop-blur-md border-b border-[#ECE4D4]',
  card: 'bg-white border border-[#EDE6DA] shadow-sm',
  cardSoft: 'bg-[#F4EEE2] border border-[#EDE6DA]',
  textMain: 'text-[#241634]',
  textSoft: 'text-[#6E655B]',
  textFaint: 'text-[#A39780]',
  input: 'bg-white border-[#D9CFC0] text-[#241634] placeholder:text-[#A39780]',
  chip: 'bg-[#F1EADC] text-[#5B4A73]',
  chipOn: 'bg-[#7C3AED] text-white',
  footer: 'bg-[#FAF6EF]/95 backdrop-blur-md border-t border-[#ECE4D4]',
  overlayFrom: 'from-[#241634] via-[#241634]/45 to-transparent',
  divider: 'border-[#ECE4D4]',
  btnTurquoise: 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]',
  btnDark: 'bg-[#241634] text-white hover:bg-[#3A2A58]',
  btnOutline: 'border-[#7C3AED]/30 bg-transparent text-[#241634] hover:bg-[#7C3AED]/10',
}
const RS_DARK_PALETTE: Palette = {
  page: 'bg-[#160D26] text-[#F5F0FA]',
  header: 'bg-[#160D26]/95 backdrop-blur-md border-b border-[#2E1F47]',
  card: 'bg-[#1F1433] border border-[#31214E] shadow-sm',
  cardSoft: 'bg-[#241738] border border-[#31214E]',
  textMain: 'text-[#F5F0FA]',
  textSoft: 'text-[#B9AECB]',
  textFaint: 'text-[#7E7194]',
  input: 'bg-white/[0.06] border-[#3A2A58] text-[#F5F0FA] placeholder:text-[#7E7194]',
  chip: 'bg-[#241738] text-[#EDE6F7]',
  chipOn: 'bg-[#A855F7] text-white',
  footer: 'bg-[#160D26]/95 backdrop-blur-md border-t border-[#2E1F47]',
  overlayFrom: 'from-[#160D26] via-[#160D26]/45 to-transparent',
  divider: 'border-[#2E1F47]',
  btnTurquoise: 'bg-[#A855F7] text-white hover:bg-[#C084FC]',
  btnDark: 'bg-[#2D1B4E] text-white hover:bg-[#3D2B5E]',
  btnOutline: 'border-[#A855F7]/30 bg-transparent text-[#F5F0FA] hover:bg-[#A855F7]/10',
}
// Variables CSS du wrapper .tpl-wrapper en roomservice + mode sombre —
// le fond crème du template bascule en violet nuit (cohérent avec la home).
const RS_DARK_CSS_VARS: Record<string, string> = {
  '--tpl-bg': '#160D26',
  '--tpl-bg-gradient': 'linear-gradient(180deg, #160D26, #1D1130, #160D26)',
  '--tpl-card': '#1F1433',
  '--tpl-card-border': 'rgba(168, 85, 247, 0.18)',
  '--tpl-text': '#F5F0FA',
  '--tpl-text-soft': 'rgba(245, 240, 250, 0.6)',
  '--tpl-accent': '#A855F7',
  '--tpl-accent-hover': '#C084FC',
  '--tpl-shadow': '0 8px 32px rgba(0, 0, 0, 0.45)',
}

/** Image intelligente : chaîne de secours — jamais d'image cassée. */
function SmartImg({ sources, alt, className, imgClassName }: {
  sources: string[]
  alt: string
  className?: string
  imgClassName?: string
}) {
  const [idx, setIdx] = useState(0)
  if (idx >= sources.length) {
    return (
      <div
        className={cn('flex items-center justify-center bg-gradient-to-br from-[#06B6D4]/40 via-[#0891B2]/30 to-[#F87171]/40', className)}
        aria-label={alt}
        role="img"
      >
        <span className="text-[10px] font-bold text-white/90">{alt.slice(0, 3).toUpperCase()}</span>
      </div>
    )
  }
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img
        src={sources[idx]}
        alt={alt}
        className={cn('size-full object-cover', imgClassName)}
        loading="lazy"
        onError={() => setIdx((i) => i + 1)}
      />
    </div>
  )
}

// ============================================================
// PremiumImageCard — grande carte image pleine largeur (style
// maquette OTA premium « Discover Stays ») : chaque élément (lieu,
// plat, boisson) s'affiche UNE GRANDE IMAGE À LA FOIS, défilées
// une à une verticalement.
//   - Badges posés SUR l'image (doré = remise / vedette, vert =
//     vérifié / végétarien, navy = partenaire)
//   - Bouton cœur blanc (favori) en haut à droite
//   - Badge rouge d'urgence en bas de l'image (« Only 2 rooms left »)
//   - Titre + pastille verte de note (★ 4.7)
//   - Ligne de localisation (pin) + ligne de score d'excellence
//   - Pilules d'atouts grises + description
//   - Prix barré + prix fort + bouton sombre « Réserver / Ajouter »
// ============================================================

type PremiumBadgeTone = 'gold' | 'green' | 'navy' | 'emerald'

const PREMIUM_BADGE_STYLES: Record<PremiumBadgeTone, string> = {
  gold: 'bg-[#F59E0B] text-white shadow-lg',
  green: 'bg-white/95 text-[#0C1F17] shadow-lg',
  navy: 'bg-[#2F3EA8] text-white shadow-lg',
  emerald: 'bg-[#10B981] text-white shadow-lg',
}

/** Note déterministe 4.5–4.9 (démo) — stable par identifiant. */
function demoRating(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return 4.5 + (h % 5) * 0.1 // 4.5 → 4.9
}

const DIET_BADGE_LABELS: Record<string, string> = {
  vegetarian: 'Végétarien',
  'gluten-free': 'Sans gluten',
  halal: 'Halal',
}

/** dietTags "vegetarian, halal" → badges verts posés sur l'image. */
function dietBadges(tags: string | null | undefined): Array<{ label: string; tone: PremiumBadgeTone }> {
  return (tags ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => !!DIET_BADGE_LABELS[s])
    .map((s) => ({ label: DIET_BADGE_LABELS[s], tone: 'green' as PremiumBadgeTone }))
}

function PremiumImageCard({
  sources,
  alt,
  badges,
  urgency,
  favorite,
  onToggleFavorite,
  title,
  rating,
  locationLine,
  scoreStrong,
  scoreRest,
  perks,
  description,
  oldPrice,
  price,
  priceSuffix,
  ctaLabel,
  ctaIcon: CtaIcon,
  onCta,
  ctaDisabled,
  secondary,
  footer,
}: {
  sources: string[]
  alt: string
  badges?: Array<{ icon?: ComponentType<{ className?: string }>; label: string; tone: PremiumBadgeTone }>
  urgency?: string | null
  favorite?: boolean
  onToggleFavorite?: () => void
  title: string
  rating?: number | null
  locationLine?: string | null
  scoreStrong?: string | null
  scoreRest?: string | null
  perks?: string[]
  description?: string | null
  oldPrice?: number | null
  price?: number | null
  priceSuffix?: string | null
  ctaLabel?: string | null
  ctaIcon?: ComponentType<{ className?: string }>
  onCta?: () => void
  ctaDisabled?: boolean
  secondary?: Array<{ icon?: ComponentType<{ className?: string }>; label: string; onClick: () => void }>
  footer?: ReactNode
}) {
  const { p } = useContext(HotelThemeCtx)
  return (
    <article className={cn('group overflow-hidden rounded-[28px] shadow-md ring-1 ring-black/5 transition hover:shadow-xl', p.card)}>
      {/* IMAGE — grande, pleine largeur, une à la fois */}
      <div className="relative">
        <SmartImg
          sources={sources}
          alt={alt}
          className="aspect-[4/3] w-full"
          imgClassName="transition duration-500 group-hover:scale-[1.04]"
        />
        {/* Badges haut-gauche — remise dorée / vérifié vert / partenaire navy */}
        {badges && badges.length > 0 && (
          <div className="absolute left-3 top-3 flex max-w-[75%] flex-wrap gap-1.5">
            {badges.map((b, i) => (
              <span
                key={i}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold',
                  PREMIUM_BADGE_STYLES[b.tone],
                )}
              >
                {b.icon && <b.icon className="size-3" />}
                {b.label}
              </span>
            ))}
          </div>
        )}
        {/* Bouton cœur — favori (blanc, cœur rouge si actif) */}
        {onToggleFavorite && (
          <button
            onClick={onToggleFavorite}
            className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-white shadow-lg transition active:scale-90"
            aria-label={favorite ? `Retirer ${alt} des favoris` : `Ajouter ${alt} aux favoris`}
            aria-pressed={!!favorite}
          >
            <Heart className={cn('size-4', favorite ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#0C1F17]/60')} />
          </button>
        )}
        {/* Badge urgence — bas de l'image (« Only 2 rooms left ») */}
        {urgency && (
          <span className="absolute bottom-3 left-3 rounded-full bg-[#DC2626] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-lg">
            {urgency}
          </span>
        )}
      </div>

      {/* CONTENU — titre, note, localisation, score, atouts, prix + CTA */}
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className={cn('text-[15px] font-extrabold leading-tight', p.textMain)}>{title}</h3>
          {rating != null && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#059669]/10 px-2 py-0.5 text-[11px] font-extrabold text-[#059669]">
              <Star className="size-3 fill-[#059669] text-[#059669]" /> {rating.toFixed(1)}
            </span>
          )}
        </div>
        {locationLine && (
          <p className={cn('flex items-center gap-1 text-[11px] font-medium', p.textSoft)}>
            <MapPin className="size-3 shrink-0" /> {locationLine}
          </p>
        )}
        {(scoreStrong || scoreRest) && (
          <p className="text-[11px]">
            {scoreStrong && <span className={cn('font-extrabold', p.textMain)}>{scoreStrong}</span>}
            {scoreRest && <span className={cn('font-medium', p.textSoft)}> {scoreRest}</span>}
          </p>
        )}
        {perks && perks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {perks.map((perk, i) => (
              <span key={i} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold', p.chip)}>
                {perk}
              </span>
            ))}
          </div>
        )}
        {description && (
          <p className={cn('text-[11px] leading-snug line-clamp-2', p.textSoft)}>{description}</p>
        )}

        {/* Prix barré + prix fort + CTA sombre (format maquette « Book Now ») */}
        {(price != null || (ctaLabel && onCta)) && (
          <div className="flex items-end justify-between gap-2 pt-1">
            <div className="min-w-0">
              {oldPrice != null && (
                <p className={cn('text-[10px] line-through', p.textFaint)}>{formatFCFA(oldPrice)}</p>
              )}
              {price != null && (
                <p className={cn('text-[17px] font-black leading-tight', p.textMain)}>
                  {formatFCFA(price)}
                  {priceSuffix && <span className={cn('text-[10px] font-semibold', p.textSoft)}> {priceSuffix}</span>}
                </p>
              )}
            </div>
            {ctaLabel && onCta && (
              <button
                onClick={onCta}
                disabled={ctaDisabled}
                className={cn(
                  'flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-95 disabled:opacity-50',
                  p.btnDark,
                )}
              >
                {CtaIcon && <CtaIcon className="size-4" />}
                {ctaLabel}
              </button>
            )}
          </div>
        )}

        {/* Boutons secondaires (itinéraire, site partenaire…) */}
        {secondary && secondary.length > 0 && (
          <div className="flex gap-2 pt-0.5">
            {secondary.map((s, i) => (
              <button
                key={i}
                onClick={s.onClick}
                className={cn('flex flex-1 items-center justify-center gap-1 rounded-full py-2 text-[10px] font-bold transition active:scale-[0.98]', p.chip)}
              >
                {s.icon && <s.icon className="size-3" />}
                {s.label}
              </button>
            ))}
          </div>
        )}

        {/* Footer custom (compteur minibar, etc.) */}
        {footer}
      </div>
    </article>
  )
}

// ============================================================
// SafeImg — image résiliente avec chaîne de secours
// ------------------------------------------------------------
// Essaie chaque src dans l'ordre (onError → suivante). Si toutes
// échouent (URL morte, fichier supprimé du conteneur après redéploiement,
// photo 404…), affiche `fallback` au lieu du pictogramme cassé du
// navigateur. Utilisé pour les logos hôtel et les photos du QR Hôtel.
// ============================================================

function SafeImg({ srcs, alt, className, fallback }: {
  srcs: Array<string | null | undefined>
  alt: string
  className?: string
  fallback: ReactNode
}) {
  const list = useMemo(() => srcs.filter((s): s is string => Boolean(s)), [srcs])
  const [idx, setIdx] = useState(0)
  if (list.length === 0 || idx >= list.length) return <>{fallback}</>
  return (
    <img
      src={list[idx]}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setIdx((i) => i + 1)}
    />
  )
}

// ============================================================
// HotelSplash — écran d'introduction affiché à l'ouverture du QR
// ------------------------------------------------------------
// Bannière floue de l'hôtel + logo + nom bicolore. Deux habillages :
// classic (navy + or, style DTHotel) et mint (dégradé menthe clair +
// émeraude). Pendant le chargement : points animés. Une fois la
// configuration chargée : le splash RESTE à l'écran avec un bouton
// « Entrer » — l'app ne s'ouvre qu'après le clic du client.
// ============================================================

function HotelSplash({ config, mint, phase, onEnter }: {
  config: HotelConfig | null
  mint: boolean
  phase: 'hold' | 'ready' | 'out' | 'gone'
  onEnter?: () => void
}) {
  const words = (config?.name ?? 'Hôtel').trim().split(/\s+/)
  const lastWord = words.length > 1 ? words.pop()! : ''
  const firstPart = words.join(' ')
  const banner = config?.bannerRoomUrl
  const accent = mint ? '#10B981' : '#D9B36A' // or élégant sur navy / émeraude sur menthe

  return (
    <div
      className={cn(
        'dash-rounded fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500',
        mint ? 'bg-gradient-to-b from-[#C7E8D8] via-[#EAF6EF] to-white' : 'bg-gradient-to-b from-[#0E1B33] via-[#12244A] to-[#0A1428]',
        phase === 'out' ? 'pointer-events-none opacity-0' : 'opacity-100',
      )}
      aria-hidden={phase === 'out'}
    >
      {/* Bannière de l'hôtel en fond, floutée */}
      {banner && (
        <>
          <img
            src={banner}
            alt=""
            className={cn('absolute inset-0 size-full scale-110 object-cover blur-2xl', mint ? 'opacity-25' : 'opacity-35')}
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
          />
          <div className={cn('absolute inset-0', mint ? 'bg-gradient-to-b from-white/40 to-white/70' : 'bg-[#0B1526]/55')} />
        </>
      )}

      {/* Contenu central */}
      <div className="relative flex flex-col items-center px-8 text-center">
        {/* Logo — affiché CARRÉMENT (sans cercle ni anneau), agrandi.
            Si le fichier logo est introuvable → initiale élégante. */}
        {config?.logoUrl ? (
          <SafeImg
            srcs={[config.logoUrl]}
            alt={`Logo ${config.name}`}
            className="size-44 rounded-[2rem] object-cover drop-shadow-2xl ring-1 ring-white/20"
            fallback={
              <div
                className={cn(
                  'flex size-44 items-center justify-center overflow-hidden rounded-[2rem] shadow-2xl ring-1 ring-white/20 transition',
                  mint ? 'bg-white/85' : 'bg-white/10 backdrop-blur-md',
                )}
              >
                <span className="text-7xl font-black" style={{ color: accent }}>
                  {(config?.name || 'H').charAt(0).toUpperCase()}
                </span>
              </div>
            }
          />
        ) : (
          <div
            className={cn(
              'flex size-44 items-center justify-center overflow-hidden rounded-[2rem] shadow-2xl ring-1 ring-white/20 transition',
              mint ? 'bg-white/85' : 'bg-white/10 backdrop-blur-md',
            )}
          >
            <span className="text-7xl font-black" style={{ color: accent }}>
              {(config?.name || 'H').charAt(0).toUpperCase()}
            </span>
          </div>
        )}

        {/* Nom de l'hôtel — bicolore comme la maquette (DT**Hotel**) */}
        <p
          className={cn('mt-6 text-3xl font-extrabold tracking-tight', mint ? 'text-[#0C1F17]' : 'text-white')}
          style={{ textShadow: mint ? undefined : '0 2px 12px rgba(0,0,0,0.35)' }}
        >
          {firstPart}
          {lastWord && (
            <span style={{ color: accent }}> {lastWord}</span>
          )}
        </p>

        {/* Sous-titre — ville · étoiles */}
        {(config?.city || (config?.stars ?? 0) > 0) && (
          <p className={cn('mt-1.5 text-[11px] font-bold uppercase tracking-[0.28em]', mint ? 'text-[#0C1F17]/55' : 'text-white/60')}>
            {[
              config?.city ?? '',
              (config?.stars ?? 0) > 0 ? `${'★'.repeat(Math.min(config?.stars ?? 0, 5))}` : '',
            ].filter(Boolean).join(' · ')}
          </p>
        )}

        {/* Chargement : points animés — prêt : bouton ENTRER (l'app s'ouvre au clic) */}
        {phase === 'hold' ? (
          <div className="mt-8 flex items-center gap-2" role="status" aria-label="Chargement">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="size-2.5 animate-bounce rounded-full"
                style={{ backgroundColor: accent, animationDelay: `${i * 0.16}s` }}
              />
            ))}
          </div>
        ) : (
          <button
            onClick={onEnter}
            autoFocus={phase === 'ready'}
            className="group mt-8 flex items-center gap-2.5 rounded-full px-10 py-4 text-sm font-extrabold uppercase tracking-[0.22em] text-white shadow-2xl transition hover:brightness-110 active:scale-95"
            style={{ backgroundColor: accent }}
            aria-label="Entrer dans les services de l'hôtel"
          >
            Entrer
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </button>
        )}
      </div>

      {/* Pied — connexion en cours */}
      <div className="absolute bottom-10 flex flex-col items-center gap-1">
        <p className={cn('text-xs font-medium', mint ? 'text-[#0C1F17]/55' : 'text-white/55')}>
          {phase === 'hold' ? 'Connexion à votre hôtel...' : 'Votre hôtel vous attend'}
        </p>
        <p className={cn('text-[9px] font-semibold uppercase tracking-widest', mint ? 'text-[#0C1F17]/30' : 'text-white/30')}>
          FeedVoice · PWA séjour
        </p>
      </div>
    </div>
  )
}

// --- Helpers ---

function formatFCFA(n: number): string {
  return n.toLocaleString('fr-FR') + ' FCFA'
}

/** Formate une date ISO YYYY-MM-DD en « jeudi 5 juin » (français, lisible). */
function formatFrenchDate(iso: string): string {
  try {
    const d = new Date(iso + 'T00:00:00')
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  } catch {
    return iso
  }
}

/**
 * WaveformPlayer — lecteur audio avec forme d'onde visuelle.
 * Barres pseudo-aléatoires déterministes (sans dépendance), progression
 * colorée pendant la lecture, temps courant / durée.
 */
function WaveformPlayer({ src, className }: { src: string; className?: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0) // 0..1
  const [duration, setDuration] = useState(0)
  const [current, setCurrent] = useState(0)
  const BARS = 36
  const heights = useMemo(
    () => Array.from({ length: BARS }, (_, i) => {
      const v = Math.abs(Math.sin(i * 2.7) * 0.6 + Math.sin(i * 1.3) * 0.4)
      return 25 + v * 75
    }),
    [],
  )
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (playing) a.pause()
    else void a.play()
  }
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl bg-[#A855F7]/10 px-3 py-2.5', className)}>
      <button
        onClick={toggle}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#A855F7] text-white shadow transition hover:bg-[#9333EA]"
        aria-label={playing ? 'Pause' : 'Lecture'}
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <div className="flex h-10 min-w-0 flex-1 items-center gap-[2px]">
        {heights.map((h, i) => {
          const filled = i / BARS <= progress
          return (
            <span
              key={i}
              className={cn('max-w-[5px] flex-1 rounded-full transition-colors', filled ? 'bg-[#A855F7]' : 'bg-current opacity-20')}
              style={{ height: `${h}%` }}
            />
          )
        })}
      </div>
      <span className="w-16 shrink-0 text-right text-[10px] font-bold tabular-nums opacity-60">
        {fmt(current)} / {duration > 0 ? fmt(duration) : '0:00'}
      </span>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); setCurrent(0) }}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
        onTimeUpdate={() => {
          const a = audioRef.current
          if (!a) return
          setCurrent(a.currentTime)
          setProgress(a.duration ? a.currentTime / a.duration : 0)
        }}
      />
    </div>
  )
}

// ============================================================
// Composant principal
// ============================================================

/** Vues du mode chambre — navigation par cartes (grille d'accueil). */
type RoomView = 'home' | 'menu' | 'restaurant' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge' | 'capsule' | 'minibar' | 'orders' | 'ai_concierge' | 'navigate' | 'lostfound' | 'events'


export function HotelScanView({ qrToken, onExit }: { qrToken: string; onExit: () => void }) {
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [config, setConfig] = useState<HotelConfig | null>(null)
  // Cache local (par token QR) — le splash affiche le LOGO et le nom de
  // l'hôtel INSTANTANÉMENT dès l'ouverture du QR, pendant que la config
  // fraîche se charge en arrière-plan (visites répétées, réseau lent).
  const [cachedConfig] = useState<HotelConfig | null>(() => {
    try {
      const raw = typeof window === 'undefined' ? null : localStorage.getItem(`hotel_cfg_${qrToken}`)
      return raw ? (JSON.parse(raw) as HotelConfig) : null
    } catch { return null }
  })
  const [location, setLocation] = useState<HotelLocationInfo | null>(null)
  const [flashAlerts, setFlashAlerts] = useState<HotelFlashAlert[]>([])
  const [view, setView] = useState<RoomView>('home')
  // Dialogue contact (Réception / Conciergerie / Urgence / Serveur / Barman)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  // Multi-langue FR/EN/ES — auto-détection navigateur + sélection manuelle
  const [lang, setLang] = useState<HotelLang>(() => detectHotelLang())
  const t = makeHotelT(lang)
  // Thème sombre / clair — persisté, sombre par défaut (design resort)
  const [theme, setTheme] = useState<HotelTheme>('dark')
  // Un thème a-t-il déjà été choisi par le visiteur ? (pour le défaut clair roomservice)
  const savedThemeRef = useRef(false)
  const mint = config?.qrTheme === 'mint'
  // Template de design actif — calculé TÔT pour piloter la palette des
  // sous-vues via le contexte de thème (et le routing des templates).
  const tplId = (() => {
    const v = config?.designTemplate
    if (v === 'editorial' || v === 'artisan' || v === 'beauty' || v === 'roomservice') return v
    return 'classic'
  })()
  // Palette des sous-vues : pour le template roomservice, la palette
  // classique (texte clair sur fond sombre) devient illisible sur le fond
  // crème / violet nuit du wrapper — on utilise les palettes dédiées.
  const p = useMemo(
    () => (tplId === 'roomservice' ? (theme === 'dark' ? RS_DARK_PALETTE : RS_LIGHT_PALETTE) : paletteFor(theme, mint)),
    [tplId, theme, mint],
  )
  // Splash d'introduction — hold (chargement) → ready (bouton ENTRER
  // affiché, le splash attend le clic du client) → out (fondu 500 ms)
  // → gone (démonté). L'app ne s'ouvre jamais automatiquement.
  const [splashPhase, setSplashPhase] = useState<'hold' | 'ready' | 'out' | 'gone'>('hold')
  // Voix de bienvenue d'Aminata — préparée après le chargement, parlée au clic « Entrer »
  const pendingWelcomeRef = useRef<string | null>(null)
  // --- PIN session : saisi 1 fois après le splash, stocké en sessionStorage
  // pour toute la durée du séjour (clé par qrToken). Toutes les commandes
  // (minibar, inventaire, ...) réutilisent ce PIN sans redemander au client.
  // Le serveur valide le PIN à chaque commande — la porte locale est juste
  // un confort UX (évite de le resaisir à chaque fois).
  const [pinSession, setPinSession] = useState<string | null>(() => {
    try { return sessionStorage.getItem('hotel_pin_' + qrToken) } catch { return null }
  })
  // Affiche la barrière PIN (modale) après le clic « Entrer » du splash,
  // si la chambre a un PIN actif et qu'aucun PIN n'est déjà en session.
  const [showPinGate, setShowPinGate] = useState(false)
  const [pinGateInput, setPinGateInput] = useState('')
  const [pinGateError, setPinGateError] = useState(false)
  useEffect(() => {
    if (error && splashPhase !== 'gone') { setSplashPhase('gone'); return }
    if (loading || splashPhase !== 'hold') return
    // Config chargée → le splash reste à l'écran avec le bouton « Entrer »
    setSplashPhase('ready')
  }, [loading, splashPhase, error])

  // Transition réelle vers l'app (splash → out → gone + voix de bienvenue).
  const proceedIntoApp = useCallback(() => {
    setSplashPhase((prev) => (prev === 'ready' ? 'out' : prev))
    window.setTimeout(() => setSplashPhase('gone'), 600)
    // Bienvenue vocale — après l'entrée dans l'app (pas derrière le splash)
    const welcome = pendingWelcomeRef.current
    pendingWelcomeRef.current = null
    if (welcome) { try { parler(welcome) } catch { /* ignore */ } }
  }, [])

  // Clic « Entrer » sur le splash :
  //  • Si la chambre a un PIN actif ET qu'aucun PIN n'est en session →
  //    on affiche la barrière PIN (le splash reste à l'écran dessous).
  //  • Sinon → on entre directement dans l'app.
  const enterApp = useCallback(() => {
    const needsPin = !!location?.roomPin && !pinSession
    if (needsPin) {
      setShowPinGate(true)
      setPinGateInput('')
      setPinGateError(false)
      return
    }
    proceedIntoApp()
  }, [location, pinSession, proceedIntoApp])

  // Valide le PIN saisi dans la barrière : on exige 4 chiffres. Le PIN est
  // stocké en sessionStorage (pas de validation serveur ici — le serveur
  // vérifiera le PIN à chaque commande ; si le client s'est trompé, la
  // commande sera rejetée et il pourra resaisir via la modale d'ordre).
  const submitPinGate = useCallback(() => {
    if (pinGateInput.length !== 4) { setPinGateError(true); return }
    try { sessionStorage.setItem('hotel_pin_' + qrToken, pinGateInput) } catch { /* ignore */ }
    setPinSession(pinGateInput)
    setShowPinGate(false)
    setPinGateInput('')
    setPinGateError(false)
    proceedIntoApp()
  }, [pinGateInput, qrToken, proceedIntoApp])
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      try { localStorage.setItem('hotel_theme', next) } catch { /* ignore */ }
      return next
    })
  }, [])
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hotel_theme')
      if (saved === 'dark' || saved === 'light') {
        savedThemeRef.current = true
        setTheme(saved)
      }
    } catch { /* ignore */ }
  }, [])
  const changeLang = (l: HotelLang) => {
    setLang(l)
    setTtsLang(ttsLangCode(l))
    try { localStorage.setItem('hotel_lang', l) } catch { /* ignore */ }
  }
  // Mute / démuter la voix Aminata (persisté)
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem('hotel_muted') === '1' } catch { return false }
  })
  useEffect(() => { setTtsMuted(muted) }, [muted])
  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev
      try { localStorage.setItem('hotel_muted', next ? '1' : '0') } catch { /* ignore */ }
      return next
    })
  }
  // Restore saved language on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hotel_lang') as HotelLang | null
      if (saved && ['fr', 'en', 'es'].includes(saved)) {
        setLang(saved)
        setTtsLang(ttsLangCode(saved))
      } else {
        setTtsLang(ttsLangCode(detectHotelLang()))
      }
    } catch { /* ignore */ }
  }, [])

  // Fetch hotel config + location info
  const fetchConfig = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/hotel/config?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && json.data) {
        setConfig(json.data.hotel ?? null)
        // Mémorise la config → splash instantané (logo réel) aux prochaines ouvertures
        if (json.data.hotel) {
          try { localStorage.setItem(`hotel_cfg_${qrToken}`, JSON.stringify(json.data.hotel)) } catch { /* ignore */ }
        }
        // Template roomservice — la signature est le crème : si le visiteur
        // n'a jamais choisi de thème, on démarre en mode clair (design fidèle
        // à la page reproduite). Le bouton sombre/clair reste disponible.
        if (json.data.hotel?.designTemplate === 'roomservice' && !savedThemeRef.current) setTheme('light')
        setLocation(json.data.location ?? null)
        setFlashAlerts(json.data.activeFlashAlerts ?? [])
        // Voix Aminata — message d'accueil contextuel multilingue,
        // préparé maintenant et parlé au clic « Entrer » du splash
        const loc = json.data.location
        const hotel = json.data.hotel
        if (loc && hotel) {
          pendingWelcomeRef.current = buildWelcomeVoice(lang, loc.loc, loc.ref, hotel.name, loc.guestName)
        }
      } else {
        setError(json?.error ?? 'QR code introuvable')
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau.')
    } finally {
      setLoading(false)
    }
  }, [qrToken])

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  if (loading) {
    // Splash d'introduction — bannière floue + logo de l'hôtel pendant le
    // chargement. Le cache local affiche le logo RÉEL dès la première frame
    // (sinon initiale élégante en attendant la config fraîche).
    const splashConfig = cachedConfig ?? config
    return (
      <div
        className={cn(
          'dash-rounded min-h-screen',
          splashConfig?.qrTheme === 'mint'
            ? 'bg-gradient-to-b from-[#C7E8D8] via-[#EAF6EF] to-white'
            : 'bg-[#0B1424]',
        )}
      >
        <HotelSplash config={splashConfig} mint={splashConfig?.qrTheme === 'mint'} phase="hold" />
      </div>
    )
  }

  if (error || !config || !location) {
    return (
      <div className={cn('flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center', p.page)}>
        <AlertTriangle className="size-12 text-[#F87171]" />
        <h1 className={cn('text-xl font-bold', p.textMain)}>QR code introuvable</h1>
        <p className={cn('text-sm', p.textSoft)}>{error ?? 'Ce QR code nest pas valide ou a été désactivé.'}</p>
        <Button onClick={onExit} variant="outline" className={p.btnOutline}>Retour</Button>
      </div>
    )
  }

  const loc = location.loc
  const heroSources = HERO_IMAGES[loc] ?? HERO_HOTEL

  const locLabel =
    loc === 'room' ? `${t('room')} ${location.ref}`
    : loc === 'restaurant' ? `${t('restaurant')} ${location.ref}`
    : loc === 'pool' ? (location.label ?? `${t('pool')} ${location.ref}`)
    : loc === 'bar' ? `${t('bar')} ${location.ref}`
    : loc === 'spa' ? t('spa')
    : loc === 'visitor' ? 'Accueil'
    : ''

  // --- Template de design (5 applications mobiles) ---
  // Les variables CSS --tpl-* sont appliquées au wrapper racine et
  // surchargent automatiquement l'accent du template. Le template
  // « classic » réutilise le routing qrTheme existant (mint / classic).
  // editorial : dark + rouge + Playfair (Vogue/fashion editorial)
  // artisan   : cream + crimson + bottom tab bar (warm marketplace)
  // beauty    : cream + black + sparkles ✦ (luxury minimalism)
  // roomservice : cream + violet + Georgia (design page visiteur)
  // NOTE : tplId et la palette p sont calculés plus haut (avant le
  // return) pour piloter header/footer/wrapper ET les sous-vues.
  const tpl = getTemplate(config.designTemplate)
  const tplStyle = (() => {
    const vars: Record<string, string> = { ...tpl.cssVars }
    // roomservice + mode sombre → le fond du wrapper bascule en violet nuit
    if (tplId === 'roomservice' && theme === 'dark') {
      Object.assign(vars, RS_DARK_CSS_VARS)
    }
    return vars as CSSProperties
  })()

  return (
    <HotelThemeCtx.Provider value={{ theme, toggle: toggleTheme, p }}>
      {/* dash-rounded : restaure les arrondis Tailwind (globals.css) — le thème global écrase
          --radius-* à 0px pour les dashboards smart-home ; les pages invités QR doivent rester
          douces et arrondies (cartes, images, boutons).
          tpl-wrapper : applique le template de design (classic/editorial/artisan/beauty/roomservice) via
          les variables CSS --tpl-* (couleurs, polices, ombres). */}
      <div className={cn('dash-rounded tpl-wrapper min-h-screen transition-colors', p.page)} style={tplStyle}>
        {/* Header — sombre / clair */}
        <header className={cn('sticky top-0 z-40 px-4 py-3 shadow-md', p.header)}>
          <div className="mx-auto flex max-w-md items-center justify-between gap-2">
            {/* Logo de l'hôtel (paramétrable dans Paramètres du dashboard) —
                fallback élégant : initiale de l'hôtel si aucun logo chargé ou
                si le fichier est introuvable (redéploiement conteneur) */}
            {config.logoUrl ? (
              <SafeImg
                srcs={[config.logoUrl]}
                alt={`Logo ${config.name}`}
                className="size-14 shrink-0 rounded-xl border border-white/15 bg-white/70 object-contain p-1"
                fallback={
                  <span
                    aria-hidden
                    className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2F3EA8] to-[#1E2A8C] text-base font-black text-white ring-1 ring-white/25"
                  >
                    {(config.name || 'H').charAt(0).toUpperCase()}
                  </span>
                }
              />
            ) : (
              <span
                aria-hidden
                className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2F3EA8] to-[#1E2A8C] text-base font-black text-white ring-1 ring-white/25"
              >
                {(config.name || 'H').charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-bold', p.textMain)}>{config.name}</p>
              <p className={cn('truncate text-[10px]', p.textSoft)}>{locLabel}</p>
            </div>
            {/* Language toggle FR/EN/ES */}
            <div className="flex shrink-0 items-center gap-1">
              {(['fr', 'en', 'es'] as HotelLang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => changeLang(l)}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase transition',
                    lang === l ? 'bg-[#06B6D4] text-white' : cn(p.chip, 'hover:opacity-80'),
                  )}
                  aria-label={`Language ${l}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {/* Basculer sombre / clair */}
            <button
              onClick={toggleTheme}
              className={cn('flex size-8 shrink-0 items-center justify-center rounded-full transition', p.chip, 'hover:opacity-80')}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            {/* Mute / démuter la voix Aminata */}
            <button
              onClick={toggleMute}
              className={cn('flex size-8 shrink-0 items-center justify-center rounded-full transition', p.chip, 'hover:opacity-80')}
              aria-label={muted ? 'Activer le son' : 'Couper le son'}
              title={muted ? 'Activer le son' : 'Couper le son'}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </div>
        </header>

        <main className={cn('mx-auto max-w-md px-4 py-4', tplId !== 'classic' && view === 'home' ? 'pb-32' : 'pb-24')}>
          {/* Flash Alerts — bannière PWA visible (événements, coupures, offres) */}
          {flashAlerts.length > 0 && (
            <div className="space-y-2">
              {flashAlerts.map((a) => {
                const bg = a.type === 'maintenance' ? 'from-[#DC2626] to-[#991B1B]' : a.type === 'offer' ? 'from-[#059669] to-[#047857]' : 'from-[#7C3AED] to-[#6D28D9]'
                return (
                  <div
                    key={a.id}
                    className={cn('rounded-2xl bg-gradient-to-r p-4 text-white shadow-lg', bg)}
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-2xl shrink-0">{a.emoji || (a.type === 'maintenance' ? '🔧' : a.type === 'offer' ? '🎉' : '📢')}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-tight">{a.title}</p>
                        {a.message && <p className="mt-1 text-xs text-white/85 leading-relaxed">{a.message}</p>}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Mode-specific content — la bulle IA flottante ouvre Aminata
              depuis TOUS les lieux (chambre, table restaurant, transat, spa) */}
          {loc === 'room' && <RoomMode config={config} location={location} qrToken={qrToken} lang={lang} view={view} setView={setView} />}
          {loc === 'restaurant' && (view === 'ai_concierge'
            ? <AIConciergeView qrToken={qrToken} assistantName={config.assistantName ?? null} onBack={() => setView('home')} />
            : <RestaurantMode config={config} location={location} qrToken={qrToken} lang={lang} />)}
          {(loc === 'pool' || loc === 'bar') && (view === 'ai_concierge'
            ? <AIConciergeView qrToken={qrToken} assistantName={config.assistantName ?? null} onBack={() => setView('home')} />
            : <PoolMode config={config} location={location} qrToken={qrToken} lang={lang} />)}
          {loc === 'spa' && (view === 'ai_concierge'
            ? <AIConciergeView qrToken={qrToken} assistantName={config.assistantName ?? null} onBack={() => setView('home')} />
            : <SpaMode config={config} location={location} qrToken={qrToken} />)}
          {loc === 'visitor' && <VisitorMode config={config} location={location} qrToken={qrToken} />}
        </main>

        {/* Sticky footer: onglets mint (mode chambre) ou Réception / Conciergerie / Urgence
            — MASQUÉ quand un template custom (editorial/artisan/beauty/roomservice) est sur la home
            car ces templates ont leur propre navigation en bas. */}
        {(() => {
          const hasCustomNav = tplId !== 'classic' && view === 'home'
          if (hasCustomNav) return null
          return mint && loc === 'room' ? (
          <footer className={cn('fixed bottom-0 left-0 right-0 z-30 px-4 py-1.5 shadow-lg', p.footer)}>
            <div className="mx-auto flex max-w-md items-center justify-between">
              {([
                { id: 'home', icon: Home, label: 'Accueil' },
                { id: 'services', icon: ConciergeBell, label: 'Services' },
                { id: 'orders', icon: ReceiptText, label: 'Mon séjour' },
                { id: 'concierge', icon: MessageCircle, label: 'Conciergerie' },
              ] as const).map((tab) => {
                const active = view === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => { setView(tab.id); try { parler(`Vous avez choisi ${tab.label}.`) } catch { /* ignore */ } }}
                    className={cn(
                      'flex min-w-[74px] flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 transition active:scale-95',
                      active ? 'text-[#10B981]' : p.textSoft,
                    )}
                    aria-label={tab.label}
                    aria-current={active ? 'page' : undefined}
                  >
                    <tab.icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                    <span className="text-[9px] font-bold leading-none">{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </footer>
        ) : (
          <footer className={cn('fixed bottom-0 left-0 right-0 z-30 px-4 py-2 shadow-lg', p.footer)}>
            <div className="mx-auto flex max-w-md items-center gap-2">
              <button
                onClick={() => { setContactTarget('reception'); try { parler('Réception. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#064e3b] px-3 py-2.5 text-xs font-bold text-white"
              >
                <Phone className="size-4" /> {t('reception')}
              </button>
              <button
                onClick={() => { setContactTarget('concierge'); try { parler('Conciergerie. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#06B6D4] px-3 py-2.5 text-xs font-bold text-white"
              >
                <Phone className="size-4" /> {t('concierge')}
              </button>
              <button
                onClick={() => { setContactTarget('emergency'); try { parler('Urgence. Souhaitez-vous appeler ou envoyer une alerte ?') } catch { /* ignore */ } }}
                className="flex flex-[1.35] items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-3 py-2.5 text-xs font-extrabold text-white shadow-[0_0_0_2px_rgba(255,255,255,0.15),0_4px_14px_rgba(220,38,38,0.5)] ring-2 ring-red-300/40 transition active:scale-95"
              >
                <span className="absolute inset-0 animate-pulse rounded-xl bg-red-500/30" aria-hidden />
                <AlertTriangle className="relative size-4" /> {t('emergency')}
              </button>
            </div>
          </footer>
        )
        })()}

        {/* Bulle flottante — Assistant IA Aminata (remplace le SOS)
            — MASQUÉE quand un template custom est sur la home (nav intégrée) */}
        {view !== 'ai_concierge' && !(tplId !== 'classic' && view === 'home') && (
          <button
            onClick={() => { setView('ai_concierge'); try { parler(`Assistant ${config.assistantName ?? 'Aminata'}. Posez-moi vos questions sur votre séjour.`) } catch { /* ignore */ } }}
            className="fixed bottom-[72px] right-3 z-40 flex size-14 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#10B981] to-[#047857] text-white shadow-xl transition active:scale-95"
            aria-label={`Assistant IA — ${config.assistantName ?? 'Aminata'}`}
          >
            <span className="absolute inset-0 animate-pulse rounded-full bg-[#10B981]/40" aria-hidden />
            <Sparkles className="relative size-5" />
            <span className="relative text-[9px] font-extrabold tracking-widest">IA</span>
          </button>
        )}

        {/* Dialogue : Appeler ou envoyer une notification (wallboard) */}
        {contactTarget && (
          <ContactActionDialog
            target={contactTarget}
            config={config}
            qrToken={qrToken}
            lang={lang}
            onClose={() => setContactTarget(null)}
          />
        )}

        {/* Splash d'introduction — bouton ENTRER : l'app s'ouvre uniquement au clic */}
        {splashPhase !== 'gone' && (
          <HotelSplash config={config} mint={mint} phase={splashPhase} onEnter={enterApp} />
        )}

        {/* Barrière PIN (violet premium) — apparaît après le clic « Entrer »
            du splash si la chambre a un PIN actif et qu'aucun PIN n'est en
            sessionStorage. Le PIN saisi est stocké pour la durée du séjour. */}
        {showPinGate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm overflow-hidden rounded-[28px] bg-gradient-to-b from-[#3B0764] via-[#4C1D95] to-[#1E1B4B] p-6 shadow-2xl ring-1 ring-white/10">
              <div className="mb-4 flex flex-col items-center text-center">
                <span className="mb-3 flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-lg shadow-violet-900/50 ring-4 ring-white/10">
                  <KeyRound className="size-7" />
                </span>
                <h2 className="text-lg font-extrabold text-white">Sécurité chambre</h2>
                <p className="mt-1 text-xs text-violet-200/80">
                  Saisissez le code à 4 chiffres remis à la réception. Il sera mémorisé pour votre séjour — vous ne le resaisirez plus.
                </p>
              </div>
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                autoFocus
                maxLength={4}
                value={pinGateInput}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                  setPinGateInput(v)
                  if (pinGateError) setPinGateError(false)
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') submitPinGate() }}
                aria-label="Code PIN à 4 chiffres"
                className={cn(
                  'w-full rounded-2xl border bg-white/10 px-4 py-3.5 text-center text-3xl font-black tracking-[0.6em] text-white placeholder:text-violet-300/40 focus:outline-none',
                  pinGateError ? 'border-[#F87171] ring-2 ring-[#F87171]/40' : 'border-white/20 focus:border-[#A78BFA] focus:ring-2 focus:ring-[#A78BFA]/40',
                )}
                placeholder="••••"
              />
              {pinGateError && (
                <p className="mt-2 text-center text-xs font-semibold text-[#FCA5A5]">
                  Veuillez saisir 4 chiffres.
                </p>
              )}
              <button
                onClick={submitPinGate}
                disabled={pinGateInput.length !== 4}
                className="mt-4 w-full rounded-2xl bg-gradient-to-r from-[#A78BFA] to-[#7C3AED] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-900/40 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Valider et entrer
              </button>
              <button
                onClick={() => { setShowPinGate(false); setPinGateInput(''); setPinGateError(false) }}
                className="mt-2 w-full rounded-2xl px-4 py-2 text-xs font-semibold text-violet-200/70 transition hover:text-violet-100"
              >
                Annuler
              </button>
              <p className="mt-3 text-center text-[10px] text-violet-300/50">
                Code confidentiel — ne le communiquez qu'aux occupants de la chambre.
              </p>
            </div>
          </div>
        )}
      </div>
    </HotelThemeCtx.Provider>
  )
}

// ============================================================
// Hero contextuel — grande image réelle par lieu
// ============================================================

function LocationHero({ loc, hotelName, title, subtitle, checkOut, heroSources, bannerUrl }: {
  loc: string
  hotelName: string
  title: string
  subtitle: string
  checkOut?: string | null
  heroSources: string[]
  bannerUrl?: string | null
}) {
  // Bannière personnalisée (onglet Bannière du dashboard) en priorité,
  // avec chaîne de secours vers les photos Unsplash par défaut.
  const sources = bannerUrl ? [bannerUrl, ...heroSources] : heroSources
  // Icône contextuelle du lieu — badge doré signature premium
  const LocIcon = loc === 'restaurant' ? UtensilsCrossed
    : loc === 'pool' ? Waves
    : loc === 'bar' ? Wine
    : loc === 'spa' ? Sparkles
    : BedDouble
  return (
    <div className="relative overflow-hidden rounded-[28px] shadow-xl ring-1 ring-black/5">
      {/* GRANDE image pleine largeur — format premium 4:3, une à la fois */}
      <SmartImg sources={sources} alt={hotelName} className="aspect-[4/3] w-full" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
      {/* Badges posés sur l'image : hôtel (doré) + note (blanche) */}
      <div className="absolute left-3 top-3 flex max-w-[80%] flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-lg">
          <LocIcon className="size-3" /> {hotelName}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-[#0C1F17] shadow-lg">
          <Star className="size-3 fill-[#059669] text-[#059669]" /> {demoRating(`hero-${loc}-${hotelName}`).toFixed(1)}
        </span>
      </div>
      <div className="absolute bottom-4 left-4 right-4">
        <p className="text-xl font-extrabold leading-tight text-white drop-shadow-lg">{title}</p>
        <p className="mt-0.5 text-[11px] font-medium text-white/85 drop-shadow">{subtitle}</p>
        {checkOut && (
          <p className="mt-0.5 text-[10px] text-white/65">Séjour jusqu'au {new Date(checkOut).toLocaleDateString('fr-FR')}</p>
        )}
      </div>
    </div>
  )
}

// ============================================================
// ContactActionDialog — Appeler OU notifier le wallboard
// ------------------------------------------------------------
// Depuis le footer QR (Réception / Conciergerie / Urgence) et les
// boutons "Appeler le serveur / barman", le client choisit :
//   1. Appeler maintenant (tel:)
//   2. Envoyer une notification → wallboard + dashboard (HotelAlert)
//   3. WhatsApp (si configuré)
// ============================================================

type ContactTarget = 'reception' | 'concierge' | 'emergency' | 'call_waiter' | 'call_barman'

const CONTACT_META: Record<ContactTarget, {
  title: string
  desc: string
  alertType: string
  alertLabel: string
  phoneOf: (c: HotelConfig) => string | null
  accent: string
}> = {
  reception: {
    title: 'Réception',
    desc: 'Joindre la réception de l\u2019hôtel',
    alertType: 'reception',
    alertLabel: 'Réception',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#064e3b',
  },
  concierge: {
    title: 'Conciergerie',
    desc: 'Demandes, conseils, réservations',
    alertType: 'concierge',
    alertLabel: 'Conciergerie',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#06B6D4',
  },
  emergency: {
    title: 'Urgence',
    desc: 'Assistance immédiate 24/7',
    alertType: 'emergency',
    alertLabel: 'Urgence',
    phoneOf: (c) => c.emergencyPhone ?? c.phone,
    accent: '#DC2626',
  },
  call_waiter: {
    title: 'Appeler le serveur',
    desc: 'Table — restaurant',
    alertType: 'call_waiter',
    alertLabel: 'Appel serveur',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#06B6D4',
  },
  call_barman: {
    title: 'Appeler le barman',
    desc: 'Piscine / bar',
    alertType: 'call_barman',
    alertLabel: 'Appel barman',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#064e3b',
  },
}

function ContactActionDialog({ target, config, qrToken, lang, onClose }: {
  target: ContactTarget
  config: HotelConfig
  qrToken: string
  lang: HotelLang
  onClose: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [sending, setSending] = useState(false)
  const meta = CONTACT_META[target]
  const phone = meta.phoneOf(config)
  const whatsappDigits = config.whatsapp?.replace(/[^\d]/g, '') ?? ''

  const sendNotification = async () => {
    setSending(true)
    try {
      const res = await fetch('/api/hotel/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken, type: meta.alertType }),
      })
      const json = await res.json()
      if (json?.ok) {
        const sentMsg = lang === 'en'
          ? 'Notification sent to the team. Help is on the way!'
          : lang === 'es'
            ? '¡Notificación enviada al equipo. Ayuda en camino!'
            : `Notification envoyée à l'équipe (${meta.alertLabel}). Une réponse arrive !`
        try { parler(sentMsg) } catch { /* ignore */ }
        toast({
          title: lang === 'en' ? 'Notification sent' : lang === 'es' ? 'Notificación enviada' : 'Notification envoyée',
          description: `${meta.alertLabel} · Réf ${json.data?.alert?.alertRef ?? ''}`,
        })
        onClose()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={meta.title}>
      <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-label="Fermer" />
      <div className={cn('relative w-full max-w-md rounded-t-3xl p-5 pb-6 shadow-2xl', p.card)}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className={cn('text-lg font-extrabold', p.textMain)} style={{ color: meta.accent }}>
              {meta.title}
            </h3>
            <p className={cn('text-xs', p.textSoft)}>{meta.desc}</p>
          </div>
          <button onClick={onClose} className={cn('flex size-8 items-center justify-center rounded-full', p.chip)} aria-label="Fermer">
            <X className="size-4" />
          </button>
        </div>
        <p className={cn('mt-3 text-xs font-bold uppercase tracking-wide', p.textSoft)}>Comment souhaitez-vous continuer ?</p>

        <div className="mt-3 space-y-2.5">
          {/* 1. Appeler maintenant */}
          {phone ? (
            <a
              href={`tel:${phone}`}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99]"
            >
              <Phone className="size-5" /> Appeler maintenant
            </a>
          ) : (
            <div className={cn('flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold', p.cardSoft, p.textFaint)}>
              <Phone className="size-5" /> Appeler maintenant (numéro non configuré)
            </div>
          )}

          {/* 2. Notification wallboard */}
          <button
            onClick={sendNotification}
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F59E0B] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
          >
            {sending ? <Loader2 className="size-5 animate-spin" /> : <BellRing className="size-5" />}
            Envoyer une notification
          </button>

          {/* 3. WhatsApp (si configuré) */}
          {whatsappDigits && (
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn('flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold shadow transition active:scale-[0.99]', p.btnDark)}
            >
              <MessageCircle className="size-5" /> WhatsApp
            </a>
          )}

          <button onClick={onClose} className={cn('w-full rounded-2xl py-2.5 text-xs font-bold', p.chip)}>
            Annuler
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Réservation Restaurant — nouvel onglet du mode chambre
// ------------------------------------------------------------
// Le client réserve une table depuis son QR chambre : date,
// heure, nombre de couverts, demande spéciale. La demande
// arrive sur le wallboard + dashboard (statut pending → confirmé).
// API : POST /api/hotel/restaurant-bookings.
// ============================================================

const BOOKING_TIME_SLOTS = [
  '12h00', '12h30', '13h00', '13h30', '14h00',
  '19h00', '19h30', '20h00', '20h30', '21h00', '21h30', '22h00',
]

function RestaurantBookingView({ config, qrToken, location, lang, onBack }: {
  config: HotelConfig
  qrToken: string
  location: HotelLocationInfo
  lang: HotelLang
  onBack: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)
  // Plus de saisie manuelle du nom / téléphone — on utilise location.guestName
  // et location.guestPhone (déjà connus depuis le check-in / token QR chambre).
  const [partySize, setPartySize] = useState<number>(2)
  const [partyMode, setPartyMode] = useState<'preset' | 'custom'>('preset')
  const [partyCustom, setPartyCustom] = useState<string>('')
  const [preferredDate, setPreferredDate] = useState('')
  const [dateMode, setDateMode] = useState<'tonight' | 'tomorrow' | 'other' | null>(null)
  const [preferredTime, setPreferredTime] = useState('')
  const [tablePref, setTablePref] = useState<string>('')
  const [specialRequest, setSpecialRequest] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<{ bookingRef: string; preferredDate: string; preferredTime: string } | null>(null)

  // Date du jour + lendemain (ISO YYYY-MM-DD) — fuseau local
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const tomorrowIso = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().slice(0, 10)
  }, [])

  // Taille effective de la table (preset ou custom)
  const effectivePartySize = partyMode === 'custom'
    ? Math.max(1, Math.min(50, parseInt(partyCustom, 10) || 0))
    : partySize

  // Libellé lisible de la date sélectionnée (Ce soir / Demain / date formatée)
  const dateLabel = dateMode === 'tonight'
    ? 'Ce soir'
    : dateMode === 'tomorrow'
      ? 'Demain'
      : (preferredDate ? formatFrenchDate(preferredDate) : '')

  // Soumet la réservation à l'API
  const submit = async () => {
    if (!preferredDate) {
      toast({ title: 'Date requise', description: 'Choisissez la date de votre réservation.' })
      return
    }
    if (!preferredTime) {
      toast({ title: 'Heure requise', description: 'Choisissez l\u2019heure d\u2019arrivée.' })
      return
    }
    if (effectivePartySize < 1) {
      toast({ title: 'Nombre de personnes', description: 'Indiquez le nombre de convives.' })
      return
    }
    setSending(true)
    try {
      // La préférence de table est compilée dans la demande spéciale
      const tablePart = tablePref && tablePref !== 'Aucune préférence' ? `[Table: ${tablePref}] ` : ''
      const finalSpecialRequest = (tablePart + specialRequest.trim()).trim() || undefined
      const res = await fetch('/api/hotel/restaurant-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          guestName: (location.guestName ?? '').trim() || 'Client',
          guestPhone: (location.guestPhone ?? '').trim() || undefined,
          roomNumber: location.ref,
          partySize: effectivePartySize,
          preferredDate,
          preferredTime,
          specialRequest: finalSpecialRequest,
        }),
      })
      const json = await res.json()
      if (json?.ok && json.data?.booking) {
        const b = json.data.booking
        setDone({ bookingRef: b.bookingRef, preferredDate: b.preferredDate, preferredTime: b.preferredTime })
        try { parler('Votre réservation restaurant a été envoyée.') } catch { /* ignore */ }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Réservation impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  // --- Confirmation ---
  if (done) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
          <ArrowLeft className="size-4" /> {t('back')}
        </Button>
        <div className={cn('rounded-3xl p-6 text-center shadow-lg', p.card)}>
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#059669]/15">
            <CheckCircle2 className="size-9 text-[#059669]" />
          </div>
          <h2 className={cn('mt-3 text-lg font-bold', p.textMain)}>{config.name}</h2>
          <p className={cn('mt-1 text-sm font-semibold leading-snug', p.textMain)}>
            {t('bookingSent')}
          </p>
          <div className={cn('mt-4 rounded-2xl px-4 py-3', p.cardSoft)}>
            <p className={cn('text-[10px] font-bold uppercase tracking-widest', p.textSoft)}>{t('bookingRef')}</p>
            <p className="mt-1 text-2xl font-black tracking-wider text-[#A855F7]">{done.bookingRef}</p>
            <p className={cn('mt-2 text-xs font-bold', p.textMain)}>
              {done.preferredDate} · {done.preferredTime} · {effectivePartySize} {t('guests')}
            </p>
            <p className={cn('mt-1 text-[10px] font-semibold uppercase tracking-widest', p.textSoft)}>
              {t('bookingPending')}
            </p>
          </div>
          <button
            onClick={() => { setDone(null); setPreferredTime(''); setSpecialRequest('') }}
            className={cn('mt-4 w-full rounded-2xl py-2.5 text-xs font-bold', p.chip)}
          >
            {t('reserveATable')}
          </button>
        </div>
      </div>
    )
  }

  // --- Formulaire ---
  // Préférences de table (boutons)
  const TABLE_PREFS = [
    { id: 'Terrasse', label: '🌿 Terrasse' },
    { id: 'Intérieur', label: '🏠 Intérieur' },
    { id: 'VIP', label: '⭐ VIP' },
    { id: 'Bord piscine', label: '🏊 Bord piscine' },
    { id: 'Aucune préférence', label: 'Aucune préférence' },
  ]
  const PARTY_PRESETS = [1, 2, 3, 4, 5, 6]
  const canSubmit = !!preferredDate && !!preferredTime && effectivePartySize >= 1

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> {t('back')}
      </Button>

      {/* Héro restaurant — GRANDE image pleine largeur (format premium) */}
      <div className="relative overflow-hidden rounded-[28px] shadow-xl ring-1 ring-black/5">
        <SmartImg
          sources={roomCardImageSources('restaurant')}
          alt={t('bookRestaurant')}
          className="aspect-[4/3] w-full"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        <div className="absolute left-3 top-3 flex max-w-[80%] flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-lg">
            <UtensilsCrossed className="size-3" /> {config.name}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-[#0C1F17] shadow-lg">
            <Star className="size-3 fill-[#059669] text-[#059669]" /> {demoRating('restaurant-hero').toFixed(1)}
          </span>
        </div>
        <div className="absolute bottom-4 left-4 right-4">
          <p className="text-xl font-extrabold leading-tight text-white drop-shadow-lg">{t('reserveATable')}</p>
          <p className="mt-0.5 text-[11px] font-medium text-white/85">
            {config.city ? `Cuisine locale · ${config.city}` : 'Cuisine locale & saveurs du chef'}
          </p>
        </div>
      </div>

      {/* Formulaire de réservation — boutons larges (pas de dropdowns) */}
      <div className={cn('space-y-4 rounded-3xl p-4 shadow-md', p.card)}>

        {/* Date — boutons Ce soir / Demain / Autre date */}
        <div>
          <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>📅 Quand ?</label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              onClick={() => { setDateMode('tonight'); setPreferredDate(todayIso) }}
              className={cn(
                'flex h-12 items-center justify-center rounded-xl text-xs font-bold transition active:scale-[0.98]',
                dateMode === 'tonight' ? p.chipOn : cn(p.chip),
              )}
            >
              Ce soir
            </button>
            <button
              onClick={() => { setDateMode('tomorrow'); setPreferredDate(tomorrowIso) }}
              className={cn(
                'flex h-12 items-center justify-center rounded-xl text-xs font-bold transition active:scale-[0.98]',
                dateMode === 'tomorrow' ? p.chipOn : cn(p.chip),
              )}
            >
              Demain
            </button>
            <button
              onClick={() => setDateMode('other')}
              className={cn(
                'flex h-12 items-center justify-center rounded-xl text-xs font-bold transition active:scale-[0.98]',
                dateMode === 'other' ? p.chipOn : cn(p.chip),
              )}
            >
              Autre date
            </button>
          </div>
          {dateMode === 'other' && (
            <input
              type="date"
              min={todayIso}
              className={cn('mt-2 w-full rounded-xl border px-3 py-2.5 text-sm outline-none', p.input)}
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
            />
          )}
        </div>

        {/* Heure — boutons larges pour chaque créneau */}
        <div>
          <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>🕐 Heure</label>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {BOOKING_TIME_SLOTS.map((slot) => (
              <button
                key={slot}
                onClick={() => setPreferredTime(slot)}
                className={cn(
                  'flex h-12 items-center justify-center rounded-xl text-xs font-bold transition active:scale-[0.98]',
                  preferredTime === slot ? p.chipOn : cn(p.chip),
                )}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>

        {/* Nombre de personnes — boutons 1 à 6 + 7+ */}
        <div>
          <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>👥 Combien de personnes ?</label>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
            {PARTY_PRESETS.map((n) => (
              <button
                key={n}
                onClick={() => { setPartyMode('preset'); setPartySize(n) }}
                className={cn(
                  'flex h-12 items-center justify-center rounded-xl text-sm font-extrabold transition active:scale-[0.98]',
                  partyMode === 'preset' && partySize === n ? p.chipOn : cn(p.chip),
                )}
              >
                {n}
              </button>
            ))}
            <button
              onClick={() => setPartyMode('custom')}
              className={cn(
                'flex h-12 items-center justify-center rounded-xl text-sm font-extrabold transition active:scale-[0.98]',
                partyMode === 'custom' ? p.chipOn : cn(p.chip),
              )}
            >
              7+
            </button>
          </div>
          {partyMode === 'custom' && (
            <input
              type="number"
              min={7}
              max={50}
              autoFocus
              className={cn('mt-2 w-full rounded-xl border px-3 py-2.5 text-sm outline-none', p.input)}
              value={partyCustom}
              onChange={(e) => setPartyCustom(e.target.value.replace(/\D/g, '').slice(0, 2))}
              placeholder="Nombre de personnes (ex : 8)"
            />
          )}
        </div>

        {/* Préférence de table (optionnel) */}
        <div>
          <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>🪑 Préférence de table (optionnel)</label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TABLE_PREFS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setTablePref(opt.id)}
                className={cn(
                  'flex h-12 items-center justify-center rounded-xl text-[11px] font-bold transition active:scale-[0.98]',
                  tablePref === opt.id ? p.chipOn : cn(p.chip),
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Demande spéciale (optionnel) */}
        <div>
          <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>💬 Demande spéciale (optionnel)</label>
          <textarea
            className={cn('mt-2 w-full rounded-xl border px-3 py-2.5 text-sm outline-none', p.input)}
            rows={2}
            value={specialRequest}
            onChange={(e) => setSpecialRequest(e.target.value)}
            placeholder="Anniversaire, chaise bébé, allergie..."
          />
        </div>

        {/* Récapitulatif avant envoi */}
        {(canSubmit || !!tablePref) && (
          <div className={cn('rounded-2xl p-3', p.cardSoft)}>
            <p className={cn('text-[10px] font-bold uppercase tracking-widest', p.textSoft)}>📋 Récapitulatif</p>
            <div className="mt-2 space-y-1 text-xs font-semibold">
              <p className={p.textMain}>
                📅 {dateLabel || '—'}{preferredTime ? ` à ${preferredTime}` : ''}
              </p>
              <p className={p.textMain}>👥 {effectivePartySize >= 1 ? effectivePartySize : '—'} personne{(effectivePartySize > 1 ? 's' : '')}</p>
              {tablePref && <p className={p.textMain}>🪑 {tablePref}</p>}
            </div>
          </div>
        )}

        {/* Bouton d'envoi */}
        <button
          onClick={submit}
          disabled={sending || !canSubmit}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60',
            p.btnTurquoise,
          )}
        >
          {sending ? <Loader2 className="size-5 animate-spin" /> : <CalendarCheck className="size-5" />}
          {t('send')}
        </button>

        {/* Message de reassurance */}
        <p className={cn('text-center text-[11px] font-medium', p.textSoft)}>
          ℹ️ Vous recevrez une confirmation dans votre chambre sous 5 minutes.
        </p>
      </div>
    </div>
  )
}

// ============================================================
// Hook séjour — données client agrégées (commandes, demandes,
// minibar, dépenses) avec rafraîchissement automatique 15 s.
// ============================================================

function useStay(qrToken: string) {
  const [stay, setStay] = useState<StayData | null>(null)
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/stay?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setStay(json.data)
    } catch { /* silencieux — données séjour indisponibles */ }
  }, [qrToken])
  useEffect(() => {
    // Première charge en microtask (évite le setState synchrone dans l'effet)
    const t0 = setTimeout(refresh, 0)
    const iv = setInterval(refresh, 15000)
    return () => { clearTimeout(t0); clearInterval(iv) }
  }, [refresh])
  return { stay, refresh }
}

/** Statut lisible d'une demande (En attente / En cours / Terminé). */
function requestStatusInfo(status: string): { label: string; color: string; bg: string } {
  if (status === 'in_progress') return { label: 'En cours', color: '#B45309', bg: '#FEF3C7' }
  if (status === 'resolved') return { label: 'Terminé', color: '#047857', bg: '#D1FAE5' }
  return { label: 'En attente', color: '#0E7490', bg: '#CFFAFE' }
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente', preparing: 'En préparation', ready: 'Prête',
  served: 'Servie', cancelled: 'Annulée',
}

// ============================================================
// Mode Chambre
// ============================================================
// --- WifiCard — mot de passe masqué par défaut, bouton afficher + copier ---
function WifiCard({ network, password, toast }: { network: string; password: string | null; toast: (t: { title: string; description?: string }) => void }) {
  const [showPassword, setShowPassword] = useState(false)
  return (
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#1E293B] to-[#0F172A] p-4 shadow-md ring-1 ring-white/10">
      <div className="flex items-center gap-3">
        {/* Icône Wi-Fi */}
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#06B6D4]/20">
          <span className="text-xl">📶</span>
        </div>
        {/* Réseau + mot de passe */}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#06B6D4]">Wi-Fi Hôtel</p>
          <p className="truncate text-sm font-bold text-white">{network}</p>
          {password && (
            <div className="mt-0.5 flex items-center gap-1">
              <p className="truncate text-xs text-white/50">{showPassword ? password : '••••••••••'}</p>
              <button
                onClick={() => setShowPassword(!showPassword)}
                className="shrink-0 text-[10px] font-bold text-[#06B6D4] hover:text-[#0891B2]"
              >
                {showPassword ? 'Cacher' : 'Afficher'}
              </button>
            </div>
          )}
        </div>
        {/* Bouton copier */}
        {password && (
          <button
            onClick={() => {
              navigator.clipboard?.writeText(password)
              toast({ title: 'Mot de passe Wi-Fi copié' })
            }}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#06B6D4]/20 text-[#06B6D4] transition hover:bg-[#06B6D4]/30"
            title="Copier le mot de passe"
          >
            <Copy className="size-4" />
          </button>
        )}
      </div>
    </div>
  )
}

function RoomMode({ config, location, qrToken, lang, view, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
  view: RoomView
  setView: (v: RoomView) => void
}) {
  const { p } = useContext(HotelThemeCtx)
  const { toast } = useToast()
  const t = makeHotelT(lang)
  // Données du séjour — commande express, statut ménage en direct, mon séjour
  const { stay, refresh } = useStay(qrToken)
  // Météo locale en temps réel (Open-Meteo via /api/hotel/weather, cache 10 min)
  const [weather, setWeather] = useState<{ temperature: number; label: string; advice: string } | null>(null)
  useEffect(() => {
    const lat = config.lat ?? 14.6928
    const lng = config.lng ?? -17.4467
    const ctrl = new AbortController()
    fetch(`/api/hotel/weather?lat=${lat}&lng=${lng}&city=${encodeURIComponent(config.city ?? 'Dakar')}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && j.data?.weather) setWeather(j.data.weather) })
      .catch(() => { /* météo indisponible — silencieux */ })
    return () => ctrl.abort()
  }, [config.lat, config.lng, config.city])

  // Salutation personnalisée selon l'heure (traduite FR/EN/ES)
  const hour = new Date().getHours()
  const greeting = hour >= 5 && hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening')

  // Template de design actif (classic/editorial/artisan/beauty/roomservice)
  const tplId = (() => {
    const v = config.designTemplate
    if (v === 'editorial' || v === 'artisan' || v === 'beauty' || v === 'roomservice') return v
    return 'classic'
  })()
  if (view === 'menu') return <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'restaurant') return <RestaurantBookingView config={config} qrToken={qrToken} location={location} lang={lang} onBack={() => setView('home')} />
  if (view === 'services') return <ServiceRequests qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'incidents') return <IncidentReport qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'feedback') return <FeedbackForm qrToken={qrToken} location={location} config={config} onBack={() => setView('home')} />
  if (view === 'tourism') return <TourismView qrToken={qrToken} config={config} onBack={() => setView('home')} />
  if (view === 'concierge') return <ConciergeChat qrToken={qrToken} location={location} stay={stay} refresh={refresh} onBack={() => setView('home')} />
  if (view === 'capsule') return <VoiceReviewView qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'minibar') return <MinibarView qrToken={qrToken} location={location} stay={stay} refresh={refresh} onBack={() => setView('home')} />
  if (view === 'orders') return <MyOrdersView qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'lostfound') return <LostItemView qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'ai_concierge') return <AIConciergeView qrToken={qrToken} assistantName={config.assistantName ?? null} onBack={() => setView('home')} setView={setView} currentPage={view} />
  if (view === 'navigate') return <NavigationView config={config} location={location} onBack={() => setView('home')} onGoTourism={() => setView('tourism')} />
  if (view === 'events') return <EventsView qrToken={qrToken} location={location} onBack={() => setView('home')} />

  // --- Routing par template de design (5 applications mobiles) ---
  // tplId est défini plus haut (avant le return du wrapper principal).
  if (tplId === 'editorial') {
    return <EditorialHome config={config} location={location} qrToken={qrToken} lang={lang} weather={weather} greeting={greeting} setView={setView} p={p} />
  }
  if (tplId === 'artisan') {
    return <ArtisanHome config={config} location={location} qrToken={qrToken} lang={lang} weather={weather} greeting={greeting} setView={setView} p={p} />
  }
  if (tplId === 'beauty') {
    return <BeautyHome config={config} location={location} qrToken={qrToken} lang={lang} weather={weather} greeting={greeting} setView={setView} p={p} />
  }
  if (tplId === 'roomservice') {
    return <RoomServiceHome config={config} location={location} qrToken={qrToken} greeting={greeting} setView={setView} />
  }

  // classic (défaut) — Design « Travel Mint » si qrTheme=mint, sinon accueil classic historique.
  // Design « Travel Mint » — accueil entièrement repensé (layout maquette OTA)
  if (config.qrTheme === 'mint') {
    return (
      <MintHome
        config={config}
        location={location}
        qrToken={qrToken}
        lang={lang}
        weather={weather}
        greeting={greeting}
        setView={setView}
      />
    )
  }

  // Default: grille de services — VRAIES PHOTOS (rubriques renommées, traduites FR/EN/ES)
  // Grille de services — ordre optimisé par fréquence d'usage :
  // Room Service → Minibar → Ménage/Spa → Restaurant → Conciergerie →
  // Visiter la ville → Où suis-je ? → Signalement → Objets perdus →
  // Mon séjour → Témoignage audio
  const services = [
    { id: 'menu', label: t('roomService'), desc: t('orderFood') },
    { id: 'minibar', label: 'Minibar', desc: 'Consommations en chambre' },
    { id: 'services', label: t('housekeeping'), desc: t('roomServices') },
    { id: 'restaurant', label: t('bookRestaurant'), desc: t('reserveATable') },
    { id: 'concierge', label: t('concierge'), desc: t('talkReception') },
    { id: 'tourism', label: t('visitCity'), desc: t('cityTour') },
    { id: 'events', label: 'Événements', desc: 'Soirées et activités' },
    { id: 'navigate', label: 'Où suis-je ?', desc: 'Retrouvez votre chemin' },
    { id: 'incidents', label: t('incidents'), desc: t('reportProblem') },
    { id: 'lostfound', label: 'Objets perdus', desc: 'Déclarez un objet égaré' },
    { id: 'orders', label: 'Mon séjour', desc: 'Historique et dépenses' },
    { id: 'capsule', label: t('capsule'), desc: t('voiceForNext') },
  ]

  return (
    <div className="space-y-5">
      {/* Welcome card — GRANDE image hero réelle (bannière personnalisable) */}
      <LocationHero
        loc={location.loc}
        hotelName={config.name}
        title={`${greeting}${location.guestName ? `, ${location.guestName}` : ''}`}
        subtitle={`${t('room')} ${location.ref} · ${config.name}`}
        checkOut={location.checkOut}
        heroSources={HERO_IMAGES.room}
        bannerUrl={config.bannerRoomUrl}
      />

      {/* Flash du jour — bannière éditoriale paramétrable (Paramètres du dashboard) */}
      {config.flashMessage && (
        <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#F59E0B] to-[#F97316] px-4 py-3 text-white shadow-md">
          <Megaphone className="size-6 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-90">{t('flashOfDay')}</p>
            <p className="truncate text-xs font-bold leading-tight">{config.flashMessage}</p>
          </div>
        </div>
      )}

      {/* Météo locale temps réel */}
      {weather && (
        <div className={cn('flex items-center gap-3 rounded-2xl px-4 py-2.5', p.card)}>
          <CloudSun className="size-7 shrink-0 text-[#F59E0B]" />
          <div className="min-w-0 flex-1">
            <p className={cn('text-xs font-bold', p.textMain)}>
              {weather.temperature}°C{config.city ? ` à ${config.city}` : ''} · {weather.label}
            </p>
            <p className={cn('text-[10px]', p.textSoft)}>{weather.advice}</p>
          </div>
        </div>
      )}

      {/* Statut de la chambre (check-in / ménage) */}
      {location.loc === 'room' && (
        <div className={cn('flex items-center gap-2 rounded-2xl px-3 py-2', p.cardSoft)}>
          <Clock className="size-4 shrink-0 text-[#06B6D4]" />
          <p className={cn('text-[11px] font-medium leading-snug', p.textSoft)}>
            {location.status === 'cleaning'
              ? t('cleaningNow')
              : location.status === 'occupied'
                ? t('roomReady')
                : location.checkIn
                  ? `${t('arrivalOn')} ${new Date(location.checkIn).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
                  : t('roomAvailable')}
          </p>
        </div>
      )}

      {/* Wi-Fi hôtel — réseau + mot de passe masqué (bouton afficher + copier) */}
      {config.wifiNetwork && (
        <WifiCard network={config.wifiNetwork} password={config.wifiPassword ?? null} toast={toast} />
      )}

      {/* Services — GRANDES IMAGES pleine largeur, une à une (format premium) */}
      <div className="space-y-4">
        {services.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setView(s.id as RoomView)
              try { parler(`Vous avez choisi ${s.label}.`) } catch { /* ignore */ }
            }}
            className="group relative block w-full overflow-hidden rounded-[28px] text-left shadow-md ring-1 ring-black/5 transition hover:shadow-xl active:scale-[0.99]"
            aria-label={s.label}
          >
            <SmartImg
              sources={roomCardImageSources(s.id)}
              alt={s.label}
              className="aspect-[4/3] w-full"
              imgClassName="transition duration-500 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-tight text-white drop-shadow-lg">{s.label}</p>
                <p className="mt-0.5 text-[11px] font-medium text-white/85 drop-shadow">{s.desc}</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#0C1F17] shadow-lg transition group-hover:translate-x-0.5">
                <ArrowRight className="size-5" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// MintHome — accueil « Travel Mint » (design maquette OTA moderne)
// ------------------------------------------------------------
// Salutation XXL + cloche, barre d'actions rapide (recherche),
// grande carte héro (bannière de l'hôtel + CTA pilule), chips
// statut/météo, rail horizontal « Offres du moment » (plats
// vedettes, badge de prix émeraude — même format que la maquette),
// cartes séjour réutilisées (express / ménage en direct / départ),
// grille de services arrondie 28px.
// ============================================================

function MintHome({ config, location, qrToken, lang, weather, greeting, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
  weather: { temperature: number; label: string; advice: string } | null
  greeting: string
  setView: (v: RoomView) => void
}) {
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)

  // Offres du moment — plats vedettes du menu (rail horizontal)
  const [offers, setOffers] = useState<Array<{ id: string; name: string; description: string | null; category: string; price: number; photoUrl: string | null }>>([])
  useEffect(() => {
    fetch(`/api/hotel/menu?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.ok || !Array.isArray(j.data?.items)) return
        const items = j.data.items as Array<{ id: string; name: string; description: string | null; category: string; price: number; photoUrl: string | null; isFeatured: boolean }>
        const featured = items.filter((i) => i.isFeatured)
        const picked = (featured.length > 0 ? featured : items).slice(0, 8)
        setOffers(picked.map(({ id, name, description, category, price, photoUrl }) => ({ id, name, description, category, price, photoUrl })))
      })
      .catch(() => { /* offres indisponibles — rail masqué */ })
  }, [qrToken])

  // Statut de chambre (chip — même logique que l'accueil classic)
  const statusChip = location.status === 'cleaning'
    ? t('cleaningNow')
    : location.status === 'occupied'
      ? t('roomReady')
      : location.checkIn
        ? `${t('arrivalOn')} ${new Date(location.checkIn).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
        : t('roomAvailable')

  // Grille de services (traductions identiques à l'accueil classic)
  // Grille de services — ordre optimisé par fréquence d'usage :
  // Room Service → Minibar → Ménage/Spa → Restaurant → Conciergerie →
  // Visiter la ville → Où suis-je ? → Signalement → Objets perdus →
  // Mon séjour → Témoignage audio
  const services = [
    { id: 'menu', label: t('roomService'), desc: t('orderFood') },
    { id: 'minibar', label: 'Minibar', desc: 'Consommations en chambre' },
    { id: 'services', label: t('housekeeping'), desc: t('roomServices') },
    { id: 'restaurant', label: t('bookRestaurant'), desc: t('reserveATable') },
    { id: 'concierge', label: t('concierge'), desc: t('talkReception') },
    { id: 'tourism', label: t('visitCity'), desc: t('cityTour') },
    { id: 'events', label: 'Événements', desc: 'Soirées et activités' },
    { id: 'navigate', label: 'Où suis-je ?', desc: 'Retrouvez votre chemin' },
    { id: 'incidents', label: t('incidents'), desc: t('reportProblem') },
    { id: 'lostfound', label: 'Objets perdus', desc: 'Déclarez un objet égaré' },
    { id: 'orders', label: 'Mon séjour', desc: 'Historique et dépenses' },
    { id: 'capsule', label: t('capsule'), desc: t('voiceForNext') },
  ]

  // Titre héro — message flash de l'hôtel sinon titre SEO sinon nom
  const heroTitle = config.flashMessage || config.seoTitle || config.name
  const heroSubtitle = config.city
    ? `Le meilleur de ${config.city} pendant votre séjour`
    : `${t('room')} ${location.ref} · ${config.name}`

  // Dégradé héro selon l'heure — matin / après-midi / soir / nuit
  const hNow = new Date().getHours()
  const heroGrad = hNow >= 5 && hNow < 12
    ? { bg: 'bg-gradient-to-br from-amber-400 via-orange-400 to-yellow-300', text: 'text-white', isDark: false }
    : hNow >= 12 && hNow < 18
      ? { bg: 'bg-gradient-to-br from-sky-400 via-blue-400 to-cyan-300', text: 'text-white', isDark: false }
      : hNow >= 18 && hNow < 22
        ? { bg: 'bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700', text: 'text-white', isDark: true }
        : { bg: 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-800', text: 'text-white', isDark: true }

  return (
    <div className="space-y-4">
      {/* Salutation XXL + cloche conciergerie — bannière dégradée selon l'heure */}
      <div className={cn('relative overflow-hidden rounded-[28px] px-5 py-4 shadow-lg ring-1 ring-black/10', heroGrad.bg)}>
        {/* Étoiles la nuit */}
        {heroGrad.isDark && hNow >= 22 && (
          <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden>
            {[...Array(12)].map((_, i) => (
              <span key={i} className="absolute rounded-full bg-white"
                style={{
                  left: `${(i * 37) % 90 + 5}%`,
                  top: `${(i * 53) % 70 + 10}%`,
                  width: i % 3 === 0 ? '2px' : '1.5px',
                  height: i % 3 === 0 ? '2px' : '1.5px',
                  opacity: 0.4 + (i % 5) * 0.12,
                }} />
            ))}
          </div>
        )}
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className={cn('text-[24px] font-extrabold leading-snug', heroGrad.text)}>
              {greeting}{location.guestName ? `, ${location.guestName}` : ''} 👋
            </h1>
            <p className={cn('mt-0.5 truncate text-xs font-medium', heroGrad.text, 'opacity-80')}>
              {t('room')} {location.ref} · {config.name}
            </p>
          </div>
          <button
            onClick={() => setView('concierge')}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-white shadow-md ring-1 ring-white/30 backdrop-blur transition active:scale-95"
            aria-label="Notifications conciergerie"
          >
            <BellRing className="size-5" />
          </button>
        </div>
      </div>

      {/* Barre d'actions rapide — pill recherche + raccourcis ronds */}
      <div
        className="flex items-center gap-2 rounded-full bg-white px-2 py-2 shadow-lg ring-1 ring-black/5"
        role="group"
        aria-label="Actions rapides"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
          <Search className="size-4 shrink-0 text-[#0C1F17]/40" />
          <span className="truncate text-xs font-medium text-[#0C1F17]/45">
            {t('room')} {location.ref} — Que puis-je faire pour vous ?
          </span>
        </div>
        {([
          { icon: Zap, target: 'menu' as RoomView, label: 'Commander' },
          { icon: BedDouble, target: 'services' as RoomView, label: 'Ménage / services' },
          { icon: ReceiptText, target: 'orders' as RoomView, label: 'Mon séjour' },
        ]).map((a) => (
          <button
            key={a.target}
            onClick={() => { setView(a.target); try { parler(`Vous avez choisi ${a.label}.`) } catch { /* ignore */ } }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#10B981]/10 text-[#10B981] transition hover:bg-[#10B981]/20 active:scale-95"
            aria-label={a.label}
            title={a.label}
          >
            <a.icon className="size-4" />
          </button>
        ))}
      </div>

      {/* Grande carte héro — bannière de l'hôtel + titre overlay + CTA pilule */}
      <div className="relative overflow-hidden rounded-[28px] shadow-xl">
        <SmartImg
          sources={[config.bannerRoomUrl, ...HERO_IMAGES.room].filter(Boolean) as string[]}
          alt={config.name}
          className="h-56 w-full"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5">
          <p className="text-[22px] font-extrabold leading-tight text-white drop-shadow-lg">{heroTitle}</p>
          <p className="mt-1 text-xs font-medium text-white/80 drop-shadow">{heroSubtitle}</p>
          <button
            onClick={() => { setView('menu'); try { parler('Room Service. Parcourez la carte et commandez.') } catch { /* ignore */ } }}
            className="mt-3 rounded-full bg-white/25 px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-white/35 active:scale-95"
          >
            {t('roomService')} · {t('orderFood')}
          </button>
        </div>
      </div>

      {/* Chips — météo + statut de chambre */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Informations séjour">
        {weather && (
          <span className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-sm ring-1', p.card)}>
            <CloudSun className="size-3.5 text-[#F59E0B]" />
            {weather.temperature}°C {config.city ? `· ${config.city}` : ''}
          </span>
        )}
        <span className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-sm ring-1', p.card)}>
          <Clock className="size-3.5 text-[#10B981]" />
          {statusChip}
        </span>
        {location.checkOut && (
          <span className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-sm ring-1', p.card)}>
            <ReceiptText className="size-3.5 text-[#10B981]" />
            Départ : {new Date(location.checkOut).toLocaleDateString('fr-FR')}
          </span>
        )}
      </div>

      {/* Offres du moment — rail horizontal (plats vedettes, badge prix émeraude) */}
      {offers.length > 0 && (
        <section aria-label="Offres du moment">
          <div className="flex items-center justify-between">
            <h2 className={cn('text-lg font-extrabold', p.textMain)}>Offres du moment</h2>
            <button onClick={() => setView('menu')} className="text-xs font-bold text-[#10B981] transition hover:underline">
              Tout voir
            </button>
          </div>
          <div className="mt-2 flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {offers.map((o) => (
              <div key={o.id} className="w-72 shrink-0">
                <PremiumImageCard
                  sources={dishImageSources({ name: o.name, category: o.category, photoUrl: o.photoUrl })}
                  alt={o.name}
                  badges={[{ icon: Star, label: 'Vedette', tone: 'gold' }]}
                  title={o.name}
                  rating={demoRating(o.id)}
                  perks={[MENU_CAT_LABELS[o.category] ?? 'Suggestion du chef']}
                  description={o.description}
                  price={o.price}
                  ctaLabel="Commander"
                  ctaIcon={Zap}
                  onCta={() => { setView('menu'); try { parler(`Découvrez ${o.name} sur la carte du room service.`) } catch { /* ignore */ } }}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tous les services — GRANDES IMAGES pleine largeur, une à une (format premium) */}
      <section aria-label="Tous les services">
        <h2 className={cn('text-lg font-extrabold', p.textMain)}>Tous les services</h2>
        <div className="mt-2 space-y-4">
          {services.map((s) => (
            <button
              key={s.id}
              onClick={() => { setView(s.id as RoomView); try { parler(`Vous avez choisi ${s.label}.`) } catch { /* ignore */ } }}
              className="group relative block w-full overflow-hidden rounded-[28px] text-left shadow-lg ring-1 ring-black/10 transition hover:shadow-2xl active:scale-[0.99]"
              aria-label={s.label}
            >
              <SmartImg
                sources={roomCardImageSources(s.id)}
                alt={s.label}
                className="aspect-[4/3] w-full"
                imgClassName="transition duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-extrabold leading-tight text-white drop-shadow-lg">{s.label}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-white/85 drop-shadow">{s.desc}</p>
                </div>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#0C1F17] shadow-lg transition-transform duration-200 group-hover:translate-x-1 group-active:translate-x-2.5">
                  <ArrowRight className="size-5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

// ============================================================
// Statut de chambre en direct & Préférence de passage
// ------------------------------------------------------------
// Le client choisit quand passer (maintenant / après-midi /
// ne pas déranger + serviettes fraîches) et voit où en est sa
// demande en temps réel (En attente / En cours / Terminé).
// ============================================================

function HousekeepingLiveCard({ stay, qrToken, p, refresh }: {
  stay: StayData | null
  qrToken: string
  p: Palette
  refresh: () => Promise<void>
}) {
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const hk = stay?.housekeepingStatus ?? null

  const send = async (kind: 'now' | 'afternoon' | 'dnd' | 'towels') => {
    setBusy(kind)
    try {
      const payload =
        kind === 'dnd'
          ? {
              qrToken,
              type: 'dnd',
              details: 'Ne pas déranger AUJOURD\u2019HUI — pas de ménage, serviettes fraîches simplement devant la porte',
              preferredTime: 'Aujourd\u2019hui',
            }
          : kind === 'towels'
            ? { qrToken, type: 'housekeeping', details: 'Serviettes fraîches uniquement (pas de ménage complet)', preferredTime: 'Quand possible' }
            : kind === 'now'
              ? { qrToken, type: 'housekeeping', details: 'Passage demandé immédiatement', preferredTime: 'Maintenant' }
              : { qrToken, type: 'housekeeping', details: 'Passage souhaité dans l\u2019après-midi', preferredTime: 'Après-midi' }
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({
          title: kind === 'dnd' ? 'Ne pas déranger activé' : 'Préférence envoyée',
          description: `Réf ${json.data.request?.requestRef ?? ''}`,
        })
        try {
          parler(
            kind === 'dnd'
              ? 'Ne pas déranger activé. Nous poserons simplement des serviettes fraîches devant votre porte.'
              : kind === 'towels'
                ? 'Vos serviettes fraîches seront livrées bientôt.'
                : kind === 'now'
                  ? 'La gouvernante a été prévenue. Passage immédiat demandé.'
                  : 'La gouvernante passera dans l\u2019après-midi.',
          )
        } catch { /* ignore */ }
        await refresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  // Statut en direct de la demande en cours (ou la plus récente)
  const st = hk ? requestStatusInfo(hk.status) : null
  const isDnd = hk?.type === 'dnd' && hk.status !== 'resolved'

  return (
    <div className={cn('rounded-3xl p-4 shadow-sm', p.card)}>
      <div className="flex items-center gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#059669]/15">
          <BedDouble className="size-5 text-[#059669]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-bold', p.textMain)}>Passage chambre — en direct</p>
          <p className={cn('text-[10px]', p.textSoft)}>Choisissez quand passer, suivez le statut en temps réel</p>
        </div>
        {/* Statut en direct */}
        {st && (
          <span
            className="shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide"
            style={{ color: st.color, backgroundColor: st.bg }}
          >
            {isDnd ? 'DND actif' : st.label}
          </span>
        )}
      </div>

      {hk && (
        <p className={cn('mt-2 rounded-xl px-3 py-2 text-[10px] leading-snug', p.cardSoft, p.textSoft)}>
          {isDnd ? 'Ne pas déranger — ' : ''}
          {hk.preferredTime ? `Passage souhaité : ${hk.preferredTime}. ` : ''}
          Dernière mise à jour {new Date(hk.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => send('now')}
          disabled={busy !== null}
          className={cn('flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-60', p.cardSoft, 'hover:opacity-80')}
        >
          {busy === 'now' ? <Loader2 className="size-4 animate-spin text-[#059669]" /> : <Clock className="size-4 text-[#059669]" />}
          <span className={cn('text-[11px] font-bold leading-tight', p.textMain)}>Faire la chambre maintenant</span>
        </button>
        <button
          onClick={() => send('afternoon')}
          disabled={busy !== null}
          className={cn('flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-60', p.cardSoft, 'hover:opacity-80')}
        >
          {busy === 'afternoon' ? <Loader2 className="size-4 animate-spin text-[#F59E0B]" /> : <Timer className="size-4 text-[#F59E0B]" />}
          <span className={cn('text-[11px] font-bold leading-tight', p.textMain)}>Cet après-midi</span>
        </button>
        <button
          onClick={() => send('towels')}
          disabled={busy !== null}
          className={cn('flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-60', p.cardSoft, 'hover:opacity-80')}
        >
          {busy === 'towels' ? <Loader2 className="size-4 animate-spin text-[#06B6D4]" /> : <Sparkles className="size-4 text-[#06B6D4]" />}
          <span className={cn('text-[11px] font-bold leading-tight', p.textMain)}>Juste des serviettes fraîches</span>
        </button>
        <button
          onClick={() => send('dnd')}
          disabled={busy !== null || isDnd}
          className={cn(
            'flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-60',
            isDnd ? 'bg-[#DC2626] text-white' : cn(p.cardSoft, 'hover:opacity-80'),
          )}
        >
          {busy === 'dnd' ? <Loader2 className="size-4 animate-spin" /> : <BellOff className={cn('size-4', isDnd ? 'text-white' : 'text-[#DC2626]')} />}
          <span className={cn('text-[11px] font-bold leading-tight', isDnd ? 'text-white' : p.textMain)}>
            {isDnd ? 'Ne pas déranger (actif)' : 'Ne pas déranger aujourd\u2019hui'}
          </span>
        </button>
      </div>
    </div>
  )
}

// ============================================================
// Assistant Bagages & Départ Anticipé — « Préparer mon départ »
// ------------------------------------------------------------
// 3 actions rapides : départ tardif, bagages (monter / garder /
// porter), transfert taxi à l'heure exacte du vol.
// ============================================================

function DepartureAssistantCard({ qrToken, location, p, refresh }: {
  qrToken: string
  location: HotelLocationInfo
  p: Palette
  refresh: () => Promise<void>
}) {
  const { toast } = useToast()
  // null = fermé · 'late' | 'luggage' | 'transfer' = mini-formulaire ouvert
  const [openAction, setOpenAction] = useState<'late' | 'luggage' | 'transfer' | null>(null)
  const [time, setTime] = useState('15:00')
  const [flightTime, setFlightTime] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const type = openAction
    if (!type) return
    if (type === 'transfer' && !flightTime) {
      toast({ title: 'Heure de vol requise', description: 'Indiquez l\u2019heure de votre vol.' })
      return
    }
    setBusy(true)
    try {
      const details =
        type === 'late'
          ? `Départ tardif demandé à ${time}${note.trim() ? ` — ${note.trim()}` : ''}`
          : type === 'luggage'
            ? `Bagages : ${time === 'up' ? 'faire monter' : time === 'keep' ? 'garder en consigne' : 'porter en bas'}${note.trim() ? ` — ${note.trim()}` : ''}`
            : `Transfert taxi-aéroport, vol à ${flightTime}${note.trim() ? ` — ${note.trim()}` : ''}`
      const preferredTime =
        type === 'late' ? time
          : type === 'transfer' ? flightTime
            : undefined
      // Map local action id → API type ('late' → 'late_checkout')
      const apiType = type === 'late' ? 'late_checkout' : type
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: apiType,
          details,
          preferredTime,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({
          title: type === 'late' ? 'Départ tardif demandé' : type === 'luggage' ? 'Demande bagages envoyée' : 'Transfert réservé',
          description: `Réf ${json.data.request?.requestRef ?? ''}`,
        })
        try {
          parler(
            type === 'late'
              ? `Départ tardif demandé à ${time}. La réception vous confirmera.`
              : type === 'luggage'
                ? 'Votre demande bagages a été envoyée.'
                : `Transfert taxi programmé pour votre vol de ${flightTime}.`,
          )
        } catch { /* ignore */ }
        setOpenAction(null)
        setNote('')
        await refresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const ACTIONS = [
    { id: 'late' as const, icon: Clock, color: '#F59E0B', label: 'Départ tardif', desc: 'Garder la chambre plus longtemps' },
    { id: 'luggage' as const, icon: Luggage, color: '#06B6D4', label: 'Mes bagages', desc: 'Monter, garder ou porter' },
    { id: 'transfer' as const, icon: CarTaxiFront, color: '#059669', label: 'Transfert taxi', desc: "À l'heure exacte de votre vol" },
  ]

  return (
    <div className={cn('rounded-3xl p-4 shadow-sm', p.card)}>
      <div className="flex items-center gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1D2B64]/10">
          <Plane className="size-5 text-[#1D2B64]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-bold', p.textMain)}>Préparer mon départ</p>
          <p className={cn('text-[10px]', p.textSoft)}>Départ tardif, bagages, transfert — en 2 appuis</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {ACTIONS.map((a) => (
          <button
            key={a.id}
            onClick={() => { setOpenAction(a.id); setNote('') }}
            className={cn('flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center transition hover:opacity-80 active:scale-[0.98]', p.cardSoft)}
          >
            <a.icon className="size-4" style={{ color: a.color }} />
            <span className={cn('text-[11px] font-bold leading-tight', p.textMain)}>{a.label}</span>
            <span className={cn('text-[9px] leading-tight', p.textSoft)}>{a.desc}</span>
          </button>
        ))}
      </div>

      {/* Mini-formulaire contextuel */}
      {openAction && (
        <div className={cn('mt-3 space-y-2.5 rounded-2xl border p-3', p.cardSoft)}>
          <div className="flex items-center justify-between">
            <p className={cn('text-xs font-bold', p.textMain)}>
              {openAction === 'late' ? 'Départ tardif' : openAction === 'luggage' ? 'Mes bagages' : 'Transfert taxi-aéroport'}
            </p>
            <button onClick={() => setOpenAction(null)} className={cn('rounded-full p-1', p.chip)} aria-label="Fermer">
              <X className="size-3.5" />
            </button>
          </div>

          {openAction === 'late' && (
            <div>
              <label className={cn('text-[10px] font-bold uppercase', p.textSoft)}>Heure de départ souhaitée</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)}
                className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} />
            </div>
          )}

          {openAction === 'luggage' && (
            <div className="flex gap-2">
              {[
                { v: 'up', label: 'Faire monter' },
                { v: 'keep', label: 'Garder en consigne' },
                { v: 'down', label: 'Porter en bas' },
              ].map((o) => (
                <button
                  key={o.v}
                  onClick={() => setTime(o.v)}
                  className={cn('flex-1 rounded-lg px-2 py-2 text-[11px] font-bold transition', time === o.v ? 'bg-[#06B6D4] text-white' : p.chip)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}

          {openAction === 'transfer' && (
            <div>
              <label className={cn('text-[10px] font-bold uppercase', p.textSoft)}>Heure de votre vol</label>
              <input type="time" value={flightTime} onChange={(e) => setFlightTime(e.target.value)}
                className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} />
              <p className={cn('mt-1 text-[9px]', p.textFaint)}>Le taxi viendra vous chercher ~3h30 avant (international) ou 1h30 (domestique) — ajustable.</p>
            </div>
          )}

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={cn('w-full rounded-lg border px-3 py-2 text-sm', p.input)}
            placeholder={openAction === 'transfer' ? 'Ex : terminal, bagages volumineux…' : 'Précisions (optionnel)…'}
          />

          <button
            onClick={submit}
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1D2B64] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-[#2F3EA8] active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {openAction === 'late' ? 'Demander un départ tardif' : openAction === 'luggage' ? 'Envoyer la demande bagages' : 'Réserver mon transfert'}
          </button>
        </div>
      )}
    </div>
  )
}

// ============================================================
// Minibar — consommations sans friction
// ------------------------------------------------------------
// Catalogue en chambre : le client déclare ce qu'il consomme
// (commande channel=minibar, facturée au check-out) ou demande
// un réassort (request type='minibar_restock'). Récapitulatif
// clair avant le départ.
//
// 2026-12 — Refonte UX : 2 modes clairs (Déclarer / Commander),
// recherche par nom, sections par catégorie repliables, total
// collant en bas, articles de courtoisie séparés.
// ============================================================

// Sections de catégorie pour l'affichage minibar (ordre logique)
const MINIBAR_SECTIONS: Array<{
  id: string
  emoji: string
  label: string
  filter: (i: { category: string; price: number }) => boolean
}> = [
  { id: 'drink', emoji: '🥤', label: 'BOISSONS', filter: (i) => i.category === 'drink' && i.price > 0 },
  { id: 'alcohol', emoji: '🍺', label: 'ALCOOL', filter: (i) => i.category === 'alcohol' && i.price > 0 },
  { id: 'snack', emoji: '🍿', label: 'SNACKS', filter: (i) => i.category === 'snack' && i.price > 0 },
  { id: 'courtesy', emoji: '🎁', label: 'ARTICLES DE COURTOISIE (GRATUITS)', filter: (i) => i.category === 'care' || i.price === 0 },
]

function MinibarView({ qrToken, location, stay, refresh, onBack }: {
  qrToken: string
  location: HotelLocationInfo
  stay: StayData | null
  refresh: () => Promise<void>
  onBack: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const items = stay?.minibarItems ?? []
  // Quantités déclarées / réassort : itemId → qty
  const [consumed, setConsumed] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  // Mode actif : Déclarer / Commander / Inventaire / Consommés
  const [mode, setMode] = useState<'declare' | 'restock' | 'inventory' | 'consumed'>('declare')
  // Recherche (filtre par nom, insensible à la casse/accents)
  const [search, setSearch] = useState('')
  // Sections repliables : id de section → true si repliée
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  // Demande spéciale (mode réassort)
  const [restockNotes, setRestockNotes] = useState('')
  // Inventaire : itemId → 'present' | 'missing' | null (non coché)
  const [inventory, setInventory] = useState<Record<string, 'present' | 'missing'>>({})
  const [invBusy, setInvBusy] = useState(false)
  // PIN code : requis pour consommation (sécurité chambre)
  const [pinPrompt, setPinPrompt] = useState<null | 'consume'>(null)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState(false)

  // Récapitulatif minibar du séjour (commandes channel=minibar)
  const minibarOrders = (stay?.orders ?? []).filter((o) => o.channel === 'minibar' && o.status !== 'cancelled')
  const minibarTotal = minibarOrders.reduce((s, o) => s + o.total, 0)

  const declareTotal = items.reduce((s, i) => s + (consumed[i.id] ?? 0) * i.price, 0)
  const hasDeclaration = Object.values(consumed).some((q) => q > 0)
  const hasRestockSelection = hasDeclaration // même état partagé pour réassort

  // Recherche normalisée (sans accents, minuscule)
  const normalizedSearch = search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const matchesSearch = (name: string) => {
    if (!normalizedSearch) return true
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(normalizedSearch)
  }

  const bump = (id: string, delta: number) => {
    setConsumed((prev) => {
      const q = Math.max(0, (prev[id] ?? 0) + delta)
      return { ...prev, [id]: q }
    })
  }

  const setQty = (id: string, qty: number) => {
    setConsumed((prev) => ({ ...prev, [id]: Math.max(0, qty) }))
  }

  const declare = () => {
    if (!hasDeclaration) return
    // PIN de session : saisi 1 fois après le splash, stocké en sessionStorage.
    // S'il est présent → on soumet directement sans redemander au client.
    const storedPin = (() => { try { return sessionStorage.getItem('hotel_pin_' + qrToken) } catch { return null } })()
    if (storedPin) {
      setPinInput(storedPin)
      void declareWithPin()
    } else {
      setPinPrompt('consume')
      setPinInput('')
      setPinError(false)
    }
  }

  // Soumet la consommation avec le PIN (appelé après saisie du PIN)
  const declareWithPin = async () => {
    if (pinInput.length !== 4) { setPinError(true); return }
    setBusy(true)
    try {
      const lines = items
        .filter((i) => (consumed[i.id] ?? 0) > 0)
        .map((i) => ({ itemId: i.id, name: i.name, price: i.price, qty: consumed[i.id] }))
      const res = await fetch('/api/hotel/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          items: lines,
          total: declareTotal,
          paymentMode: 'room',
          channel: 'minibar',
          pin: pinInput,
          notes: 'Déclaration minibar par le client (facturée au check-out)',
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Consommation déclarée', description: `Ajouté à votre chambre · ${formatFCFA(declareTotal)}` })
        try { parler('Consommation enregistrée. Elle sera ajoutée à votre note de séjour, merci.') } catch { /* ignore */ }
        // Mémorise le PIN pour la session (plus de ressaisie aux prochaines commandes)
        try { sessionStorage.setItem('hotel_pin_' + qrToken, pinInput) } catch { /* ignore */ }
        setConsumed({})
        setPinPrompt(null)
        await refresh()
      } else if (json?.needPin) {
        // PIN erroné — on purge la session (le PIN stocké était faux) et
        // on bascule sur la saisie manuelle via la modale.
        try { sessionStorage.removeItem('hotel_pin_' + qrToken) } catch { /* ignore */ }
        setPinError(true)
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const restock = async () => {
    const selected = items.filter((i) => (consumed[i.id] ?? 0) > 0)
    const itemsLine = selected.length > 0
      ? selected.map((i) => `${consumed[i.id]}× ${i.name}`).join(', ')
      : 'Réassort complet du minibar demandé'
    const notes = restockNotes.trim() ? ` — Notes: ${restockNotes.trim()}` : ''
    const label = `Réassort demandé : ${itemsLine}${notes}`
    setBusy(true)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'minibar_restock',
          details: label,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Réassort demandé', description: `Réf ${json.data.request?.requestRef ?? ''}` })
        try { parler('Un réassort du minibar a été demandé, nous intervenons rapidement.') } catch { /* ignore */ }
        setConsumed({})
        setRestockNotes('')
        await refresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  // Soumettre l'inventaire — pas de PIN (c'est une demande de service,
  // pas une transaction financière).
  const submitInventory = async () => {
    const missing = items.filter((i) => inventory[i.id] === 'missing')
    const present = items.filter((i) => inventory[i.id] === 'present')
    if (missing.length === 0 && present.length === 0) {
      toast({ title: 'Cochez les produits', description: 'Indiquez ce qui est présent ou manquant.' })
      return
    }
    setInvBusy(true)
    try {
      const details = missing.length > 0
        ? `Inventaire minibar — MANQUANTS : ${missing.map((i) => i.name).join(', ')}${present.length > 0 ? ` | PRÉSENTS : ${present.map((i) => i.name).join(', ')}` : ''}`
        : `Inventaire minibar — tous les produits cochés présents (${present.length}/${items.length})`
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'other',
          details,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Inventaire envoyé', description: `Réf ${json.data.request?.requestRef ?? ''} — la réception vérifie.` })
        try { parler('Inventaire envoyé à la réception. Merci.') } catch { /* ignore */ }
        setInventory({})
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setInvBusy(false)
    }
  }

  // Miniature d'article minibar — utilise photoUrl ou minibarImageSources
  const renderThumb = (i: { id: string; name: string; category: string; photoUrl: string | null }) => (
    <SmartImg
      sources={minibarImageSources({ name: i.name, category: i.category, photoUrl: i.photoUrl })}
      alt={i.name}
      className="size-12 shrink-0 overflow-hidden rounded-lg"
    />
  )

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <div className="flex items-center gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#A855F7]/15">
          <Wine className="size-5 text-[#A855F7]" />
        </span>
        <div>
          <h2 className={cn('text-lg font-bold', p.textMain)}>Minibar en chambre</h2>
          <p className={cn('text-[10px]', p.textSoft)}>Déclarez vos consommations ou demandez un réassort — sans contact</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className={cn('rounded-3xl p-6 text-center', p.card)}>
          <Wine className={cn('mx-auto size-10', p.textFaint)} />
          <p className={cn('mt-2 text-sm', p.textSoft)}>Le minibar de cet hôtel n&apos;est pas encore configuré.</p>
        </div>
      ) : (
        <>
          {/* --- 2 boutons de mode clairs en haut --- */}
          {mode !== 'inventory' && mode !== 'consumed' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setMode('declare')}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-bold transition active:scale-[0.98]',
                  mode === 'declare' ? p.chipOn : cn(p.chip),
                )}
              >
                <span className="text-base">📋</span>
                <span className="text-center leading-tight">Déclarer une consommation</span>
              </button>
              <button
                onClick={() => setMode('restock')}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-bold transition active:scale-[0.98]',
                  mode === 'restock' ? p.chipOn : cn(p.chip),
                )}
              >
                <span className="text-base">🛒</span>
                <span className="text-center leading-tight">Commander un réassort</span>
              </button>
            </div>
          )}

          {/* --- Petits liens : Inventaire / Consommés --- */}
          {mode !== 'inventory' && mode !== 'consumed' && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <button
                onClick={() => setMode('inventory')}
                className={cn('text-[11px] font-semibold underline-offset-2 hover:underline', p.textSoft)}
              >
                📋 Faire l&apos;inventaire du minibar
              </button>
              <button
                onClick={() => setMode('consumed')}
                className={cn('text-[11px] font-semibold underline-offset-2 hover:underline', p.textSoft)}
              >
                🧾 Voir mes consommations
              </button>
            </div>
          )}

          {/* ============ MODE DÉCLARER ============ */}
          {mode === 'declare' && (
            <>
              {/* Recherche par nom */}
              <div className={cn('flex items-center gap-2 rounded-2xl px-3 py-2', p.input)}>
                <Search className="size-4 shrink-0 opacity-60" />
                <input
                  className={cn('w-full bg-transparent text-sm outline-none placeholder:opacity-60')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="🔍 Rechercher un produit..."
                  aria-label="Rechercher un produit"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="shrink-0 text-xs opacity-70 hover:opacity-100"
                    aria-label="Effacer la recherche"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>

              {/* Sections par catégorie — en-têtes repliables */}
              <div className="space-y-3">
                {MINIBAR_SECTIONS.map((section) => {
                  const sectionItems = items.filter((i) => section.filter(i) && matchesSearch(i.name))
                  if (sectionItems.length === 0) return null
                  const isCollapsed = collapsed[section.id] ?? false
                  return (
                    <div key={section.id} className={cn('overflow-hidden rounded-2xl', p.card)}>
                      <button
                        onClick={() => setCollapsed((prev) => ({ ...prev, [section.id]: !isCollapsed }))}
                        className={cn('flex w-full items-center justify-between px-3 py-2.5 text-left')}
                      >
                        <span className={cn('text-[11px] font-extrabold tracking-wider', p.textMain)}>
                          {section.emoji} {section.label}
                          <span className={cn('ml-2 text-[10px] font-bold', p.textSoft)}>({sectionItems.length})</span>
                        </span>
                        <span className={cn('text-[10px] font-bold', p.textSoft)}>{isCollapsed ? '▸' : '▾'}</span>
                      </button>
                      {!isCollapsed && (
                        <div className="space-y-1.5 px-2 pb-2">
                          {sectionItems.map((i) => {
                            const isFree = i.price === 0
                            return (
                              <div key={i.id} className={cn('flex items-center gap-3 rounded-xl p-2', p.cardSoft)}>
                                {renderThumb(i)}
                                <div className="min-w-0 flex-1">
                                  <p className={cn('truncate text-sm font-bold', p.textMain)}>{i.name}</p>
                                  <p className={cn('text-[10px] font-bold', isFree ? 'text-[#10B981]' : p.textSoft)}>
                                    {isFree ? 'GRATUIT' : formatFCFA(i.price)}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    onClick={() => bump(i.id, -1)}
                                    disabled={(consumed[i.id] ?? 0) === 0}
                                    className="flex size-8 items-center justify-center rounded-lg bg-[#F87171]/15 text-[#F87171] transition active:scale-95 disabled:opacity-30"
                                    aria-label={`Retirer ${i.name}`}
                                  >
                                    <Minus className="size-3.5" />
                                  </button>
                                  <input
                                    inputMode="numeric"
                                    value={consumed[i.id] ?? 0}
                                    onChange={(e) => setQty(i.id, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)}
                                    className={cn('w-9 rounded-md border px-1 py-1 text-center text-sm font-black outline-none', p.input)}
                                    aria-label={`Quantité de ${i.name}`}
                                  />
                                  <button
                                    onClick={() => bump(i.id, 1)}
                                    className="flex size-8 items-center justify-center rounded-lg bg-[#A855F7]/15 text-[#A855F7] transition active:scale-95"
                                    aria-label={`Ajouter ${i.name}`}
                                  >
                                    <Plus className="size-3.5" />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
                {items.filter((i) => matchesSearch(i.name)).length === 0 && (
                  <div className={cn('rounded-2xl p-6 text-center', p.card)}>
                    <p className="text-2xl">🔍</p>
                    <p className={cn('mt-1 text-sm font-bold', p.textMain)}>Aucun produit trouvé</p>
                    <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Essayez un autre mot-clé.</p>
                  </div>
                )}
              </div>

              {/* Récap séjour minibar (déjà consommé) */}
              {minibarOrders.length > 0 && (
                <div className={cn('rounded-3xl p-4', p.card)}>
                  <p className={cn('text-xs font-bold', p.textMain)}>Vos consommations du séjour</p>
                  <div className="mt-2 space-y-1.5">
                    {minibarOrders.slice(0, 6).map((o) => (
                      <div key={o.id} className={cn('flex items-center justify-between gap-2 rounded-xl px-3 py-1.5', p.cardSoft)}>
                        <span className={cn('truncate text-[11px]', p.textMain)}>
                          {(o.items ?? []).map((it) => `${it.qty}× ${it.name}`).join(', ')}
                        </span>
                        <span className="shrink-0 text-[11px] font-bold text-[#A855F7]">{formatFCFA(o.total)}</span>
                      </div>
                    ))}
                  </div>
                  <p className={cn('mt-2 border-t pt-2 text-right text-xs font-extrabold', p.divider, p.textMain)}>
                    Total minibar : {formatFCFA(minibarTotal)}
                  </p>
                </div>
              )}

              {/* Barre total collante (bas d'écran) — visible si déclaration non vide */}
              {hasDeclaration && (
                <div className="sticky bottom-3 z-30">
                  <div className={cn('flex items-center gap-3 rounded-2xl p-3 shadow-xl ring-1', p.card, 'ring-[#A855F7]/30')}>
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-[10px] font-bold uppercase tracking-wider', p.textSoft)}>📦 Total</p>
                      <p className="text-base font-extrabold text-[#A855F7]">{formatFCFA(declareTotal)}</p>
                    </div>
                    <button
                      onClick={declare}
                      disabled={busy}
                      className={cn(
                        'flex h-12 items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-50',
                        p.btnTurquoise,
                      )}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                      Déclarer
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ============ MODE COMMANDER (RÉASSORT) ============ */}
          {mode === 'restock' && (
            <>
              <div className={cn('rounded-2xl p-3', p.card)}>
                <p className={cn('text-sm font-bold', p.textMain)}>Indiquez ce que vous souhaitez qu&apos;on vous apporte en chambre</p>
                <p className={cn('mt-0.5 text-[11px]', p.textSoft)}>Sélectionnez les produits puis ajoutez vos instructions. La réception prépare votre réassort.</p>
              </div>

              {/* Liste des produits avec boutons [+] */}
              <div className="space-y-1.5">
                {items.map((i) => {
                  const isFree = i.price === 0
                  const qty = consumed[i.id] ?? 0
                  return (
                    <div key={i.id} className={cn('flex items-center gap-3 rounded-2xl p-2', p.card)}>
                      {renderThumb(i)}
                      <div className="min-w-0 flex-1">
                        <p className={cn('truncate text-sm font-bold', p.textMain)}>{i.name}</p>
                        <p className={cn('text-[10px] font-bold', isFree ? 'text-[#10B981]' : p.textSoft)}>
                          {isFree ? 'GRATUIT' : formatFCFA(i.price)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={() => bump(i.id, -1)}
                          disabled={qty === 0}
                          className="flex size-8 items-center justify-center rounded-lg bg-[#F87171]/15 text-[#F87171] transition active:scale-95 disabled:opacity-30"
                          aria-label={`Retirer ${i.name}`}
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className={cn('w-6 text-center text-sm font-black', p.textMain)}>{qty}</span>
                        <button
                          onClick={() => bump(i.id, 1)}
                          className="flex size-8 items-center justify-center rounded-lg bg-[#A855F7]/15 text-[#A855F7] transition active:scale-95"
                          aria-label={`Ajouter ${i.name}`}
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Instructions spéciales */}
              <div>
                <label className={cn('text-xs font-bold uppercase tracking-wider', p.textSoft)}>💬 Instructions (optionnel)</label>
                <textarea
                  className={cn('mt-2 w-full rounded-xl border px-3 py-2.5 text-sm outline-none', p.input)}
                  rows={2}
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  placeholder="Ex : 2 bouteilles d&apos;eau fraîche, sans alcool svp..."
                />
              </div>

              {/* Bouton de commande */}
              <button
                onClick={restock}
                disabled={busy || !hasRestockSelection}
                className={cn(
                  'flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold text-white shadow transition active:scale-[0.99] disabled:opacity-50',
                  p.btnTurquoise,
                )}
              >
                {busy ? <Loader2 className="size-5 animate-spin" /> : <RefreshCcw className="size-5" />}
                🛒 Commander un réassort
              </button>
              {!hasRestockSelection && (
                <p className={cn('text-center text-[11px]', p.textSoft)}>Sélectionnez au moins un produit pour commander.</p>
              )}
            </>
          )}

          {/* ============ MODE INVENTAIRE ============ */}
          {mode === 'inventory' && (
            <div className="space-y-3">
              <button
                onClick={() => setMode('declare')}
                className={cn('flex items-center gap-1 text-[11px] font-bold', p.textSoft)}
              >
                <ArrowLeft className="size-3" /> Retour au minibar
              </button>
              <div className={cn('rounded-2xl p-3', p.card)}>
                <p className={cn('text-sm font-bold', p.textMain)}>Vérifiez le contenu du minibar</p>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Cochez les produits présents ou manquants. L&apos;inventaire est envoyé à la réception pour vérification.</p>
              </div>
              {items.map((i) => {
                const state = inventory[i.id]
                return (
                  <div key={i.id} className={cn('flex items-center gap-3 rounded-2xl p-3', p.card)}>
                    {renderThumb(i)}
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm font-bold', p.textMain)}>{i.name}</p>
                      <p className={cn('text-[10px] font-bold', i.price === 0 ? 'text-[#10B981]' : p.textSoft)}>
                        {i.price === 0 ? 'GRATUIT' : formatFCFA(i.price)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        onClick={() => setInventory((prev) => ({ ...prev, [i.id]: state === 'present' ? undefined : 'present' }))}
                        className={cn('flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition', state === 'present' ? 'bg-[#10B981] text-white' : cn(p.cardSoft, p.textSoft))}
                      >
                        <Check className="size-3" /> Présent
                      </button>
                      <button
                        onClick={() => setInventory((prev) => ({ ...prev, [i.id]: state === 'missing' ? undefined : 'missing' }))}
                        className={cn('flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition', state === 'missing' ? 'bg-[#DC2626] text-white' : cn(p.cardSoft, p.textSoft))}
                      >
                        <X className="size-3" /> Manquant
                      </button>
                    </div>
                  </div>
                )
              })}
              <button
                onClick={() => { void submitInventory() }}
                disabled={invBusy}
                className={cn('flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white transition active:scale-95 disabled:opacity-50', p.btnTurquoise)}
              >
                {invBusy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                Envoyer l&apos;inventaire à la réception
              </button>
            </div>
          )}

          {/* ============ MODE CONSOMMÉS ============ */}
          {mode === 'consumed' && (
            <div className="space-y-3">
              <button
                onClick={() => setMode('declare')}
                className={cn('flex items-center gap-1 text-[11px] font-bold', p.textSoft)}
              >
                <ArrowLeft className="size-3" /> Retour au minibar
              </button>
              <div className={cn('rounded-2xl p-3', p.card)}>
                <p className={cn('text-sm font-bold', p.textMain)}>Vos consommations minibar du séjour</p>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Total : {formatFCFA(minibarTotal)} — facturé au check-out</p>
              </div>
              {minibarOrders.length === 0 ? (
                <div className={cn('rounded-2xl p-6 text-center', p.card)}>
                  <p className="text-3xl mb-2">🧾</p>
                  <p className={cn('text-sm font-bold', p.textMain)}>Aucune consommation pour le moment</p>
                  <p className={cn('mt-1 text-[10px]', p.textSoft)}>Déclarez vos consommations via « Déclarer une consommation ».</p>
                </div>
              ) : (
                minibarOrders.map((o) => (
                  <div key={o.id} className={cn('rounded-2xl p-3', p.card)}>
                    <div className="flex items-center justify-between">
                      <span className={cn('text-[10px] font-bold', p.textSoft)}>{o.orderRef}</span>
                      <span className={cn('text-xs font-extrabold', p.textMain)}>{formatFCFA(o.total)}</span>
                    </div>
                    <div className={cn('mt-1.5 space-y-1')}>
                      {(o.items ?? []).map((it, j) => (
                        <div key={j} className={cn('flex items-center justify-between text-[11px]', p.textSoft)}>
                          <span>{it.qty > 1 ? `${it.qty}× ` : ''}{it.name}</span>
                          <span>{formatFCFA(it.price * (it.qty ?? 1))}</span>
                        </div>
                      ))}
                    </div>
                    <p className={cn('mt-1.5 text-[9px]', p.textFaint)}>
                      {new Date(o.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · {o.status === 'served' ? 'servie' : o.status === 'ready' ? 'prête' : o.status}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Modal PIN — requis pour consommation */}
      {pinPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setPinPrompt(null)}>
          <div className={cn('mx-4 w-full max-w-xs rounded-3xl p-5 shadow-2xl', p.card)} onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 text-center">
              <span className="mb-2 inline-flex size-12 items-center justify-center rounded-full bg-[#A855F7]/15">
                <KeyRound className="size-6 text-[#A855F7]" />
              </span>
              <h3 className={cn('text-sm font-bold', p.textMain)}>Code PIN chambre</h3>
              <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>
                Saisissez votre PIN pour valider la consommation.
              </p>
            </div>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => { setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinError(false) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { void declareWithPin() } }}
              className={cn('w-full rounded-xl border px-4 py-3 text-center text-2xl font-black tracking-[0.5em]', p.input, pinError && 'border-[#DC2626]')}
              placeholder="••••"
            />
            {pinError && (
              <p className="mt-1.5 text-center text-[10px] font-bold text-[#DC2626]">PIN incorrect. Réessayez.</p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => setPinPrompt(null)}
                className={cn('flex-1 rounded-xl py-2.5 text-xs font-bold', p.btnOutline)}
              >
                Annuler
              </button>
              <button
                onClick={() => { void declareWithPin() }}
                disabled={pinInput.length !== 4 || busy}
                className={cn('flex-1 rounded-xl py-2.5 text-xs font-bold text-white transition disabled:opacity-50', p.btnTurquoise)}
              >
                {busy ? <Loader2 className="mx-auto size-4 animate-spin" /> : 'Valider'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// Menu (Room Service / Restaurant / Pool) — GRANDES PHOTOS
// ============================================================

function RoomServiceMenu({ config, qrToken, location, onBack }: {
  config: HotelConfig
  qrToken: string
  location: HotelLocationInfo
  onBack: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [cart, setCart] = useState<CartItem[]>([])
  const [category, setCategory] = useState<string>('all')
  const [diet, setDiet] = useState<string>('all') // all | vegetarian | gluten-free | halal
  const [submitting, setSubmitting] = useState(false)
  const [notes, setNotes] = useState('')
  const [paymentMode, setPaymentMode] = useState<'room' | 'onsite'>('room')
  const [deliveryMode, setDeliveryMode] = useState<'standard' | 'express'>('standard')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [guestPhone, setGuestPhone] = useState(location.guestPhone ?? '')
  const [showCart, setShowCart] = useState(false)
  // Confirmation visuelle : le bouton + se transforme en ✓ vert pendant 1,2 s
  const [justAddedId, setJustAddedId] = useState<string | null>(null)
  const justAddedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Favoris — cœur blanc sur les grandes cartes premium (style maquette)
  const [menuFavs, setMenuFavs] = useState<Set<string>>(new Set())
  const toggleMenuFav = (id: string) => {
    setMenuFavs((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  // ---------------------------------------------------------------
  // Sécurité #4 — deviceToken (rate limiting max 2 commandes pending)
  // ---------------------------------------------------------------
  // Généré une fois par appareil, persisté en localStorage. Envoyé
  // avec chaque POST /orders pour que l'API compte les commandes
  // pending de cet appareil et bloque au-delà de 2.
  // ---------------------------------------------------------------
  const deviceToken = useMemo(() => {
    try {
      const existing = localStorage.getItem('hotel_device_token')
      if (existing) return existing
      const fresh = Math.random().toString(36).slice(2) + Date.now().toString(36)
      localStorage.setItem('hotel_device_token', fresh)
      return fresh
    } catch {
      return Math.random().toString(36).slice(2) + Date.now().toString(36)
    }
  }, [])

  // ---------------------------------------------------------------
  // Sécurité #1 — Code PIN chambre (dialog de saisie)
  // ---------------------------------------------------------------
  // Si le client commande en mode chambre avec paiement « porté sur
  // la chambre », l'API exige un PIN 4 chiffres (activé par la
  // réception au check-in). On stocke le PIN validé en localStorage
  // pour le séjour — il ne sera redemandé qu'en cas d'erreur.
  // ---------------------------------------------------------------
  const pinStorageKey = `hotel_pin_${qrToken}`
  const [showPinDialog, setShowPinDialog] = useState(false)
  const [pinInput, setPinInput] = useState('')
  // 'kitchen' | 'whatsapp' | null — pour reprendre le bon submit
  // après validation du PIN.
  const [pendingSubmit, setPendingSubmit] = useState<'kitchen' | 'whatsapp' | null>(null)

  const getStoredPin = (): string | undefined => {
    try {
      // sessionStorage = PIN saisi 1 fois après le splash (porte PIN premium).
      // localStorage = ancien flux (saisie dans la modale Room Service).
      // On privilégie sessionStorage (plus récent, défini par la porte).
      const ss = sessionStorage.getItem(pinStorageKey)
      if (ss && /^\d{4}$/.test(ss)) return ss
      const v = localStorage.getItem(pinStorageKey)
      return v && /^\d{4}$/.test(v) ? v : undefined
    } catch { return undefined }
  }
  const storePin = (pin: string) => {
    // On stocke dans localStorage ET sessionStorage pour que tous les flux
    // (Room Service, Minibar, Inventaire) partagent le même PIN de séjour,
    // saisi une seule fois (porte PIN après splash ou première commande).
    try { localStorage.setItem(pinStorageKey, pin) } catch { /* ignore */ }
    try { sessionStorage.setItem(pinStorageKey, pin) } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------
  // Sécurité #2 — Géofencing GPS (pool / restaurant)
  // ---------------------------------------------------------------
  // Avant de poster une commande pool/restaurant, on demande la
  // position GPS du client et on vérifie qu'il est à moins de
  // 150 m de l'hôtel. Si l'hôtel n'a pas de coords GPS OU si la
  // géoloc échoue (permission refusée), on autorise (avec warning).
  // ---------------------------------------------------------------
  const geofenceCheck = useCallback((): Promise<{ ok: boolean; message?: string }> => {
    return new Promise((resolve) => {
      const lat = config.lat
      const lng = config.lng
      if (typeof lat !== 'number' || typeof lng !== 'number' || lat === null || lng === null) {
        resolve({ ok: true })
        return
      }
      if (typeof navigator === 'undefined' || !navigator?.geolocation) {
        resolve({ ok: true })
        return
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const dist = haversineDistance(pos.coords.latitude, pos.coords.longitude, lat, lng)
          if (dist > 150) {
            resolve({
              ok: false,
              message: 'Ce service est réservé aux clients présents dans l\'enceinte de l\'hôtel',
            })
          } else {
            resolve({ ok: true })
          }
        },
        (err) => {
          console.warn('[geofence] GPS indisponible:', err.message)
          resolve({ ok: true }) // GPS failed → allow order with warning
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      )
    })
  }, [config.lat, config.lng])

  // Pré-flight : indique si cette commande exigera un PIN chambre.
  // (l'affichage du badge « PIN actif » dans le panier s'en sert)
  const orderNeedsPin = location.loc === 'room' && paymentMode === 'room'

  // Ouvre le dialog PIN et note quel submit reprendre ensuite.
  const promptPin = (channel: 'kitchen' | 'whatsapp') => {
    setPinInput('')
    setPendingSubmit(channel)
    setShowPinDialog(true)
    try { parler('Saisissez le code PIN de votre chambre.') } catch { /* ignore */ }
  }

  // L'utilisateur valide le PIN dialog → on relance le bon submit.
  const confirmPinDialog = () => {
    const pin = pinInput.trim()
    if (!/^\d{4}$/.test(pin)) {
      toast({ title: 'PIN invalide', description: 'Saisissez 4 chiffres.', variant: 'destructive' })
      return
    }
    setShowPinDialog(false)
    const channel = pendingSubmit
    setPendingSubmit(null)
    if (channel === 'kitchen') void submitOrder(pin)
    else if (channel === 'whatsapp') void submitWhatsappOrder(pin)
  }

  const fetchMenu = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/menu?qrToken=${encodeURIComponent(qrToken)}&loc=${location.loc}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setItems(json.data.items ?? [])
    } catch { /* ignore */ }
    setLoading(false)
  }, [qrToken, location.loc])

  useEffect(() => { fetchMenu() }, [fetchMenu])

  const categories = useMemo(() => {
    const cats = new Set(items.map((i) => i.category))
    return ['all', ...Array.from(cats)]
  }, [items])

  const DIET_FILTERS: Array<{ id: string; label: string }> = [
    { id: 'all', label: 'Tous' },
    { id: 'vegetarian', label: 'Végétarien' },
    { id: 'gluten-free', label: 'Sans gluten' },
    { id: 'halal', label: 'Halal' },
  ]
  const dietOk = useCallback(
    (tags: string | null | undefined) =>
      diet === 'all' || (tags ?? '').split(',').map((s) => s.trim()).includes(diet),
    [diet],
  )

  const filtered = useMemo(
    () =>
      (category === 'all' ? items : items.filter((i) => i.category === category))
        .filter((i) => dietOk(i.dietTags)),
    [items, category, dietOk],
  )

  // "Recommandé pour vous" — selon l'heure : petit-déj le matin, plats
  // légers l'après-midi, plats + cocktails le soir.
  const recommended = useMemo(() => {
    const h = new Date().getHours()
    const prefs = h < 11 ? ['breakfast', 'drink'] : h < 14 ? ['main', 'starter'] : h < 18 ? ['snack', 'dessert'] : ['main', 'cocktail']
    return items.filter((i) => prefs.includes(i.category) && dietOk(i.dietTags)).slice(0, 4)
  }, [items, dietOk])

  const featured = filtered.find((i) => i.isFeatured)
  const rest = filtered.filter((i) => i.id !== featured?.id)

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === item.id)
      if (existing) {
        return prev.map((c) => c.itemId === item.id ? { ...c, qty: c.qty + 1 } : c)
      }
      return [...prev, { itemId: item.id, name: item.name, price: item.price, qty: 1 }]
    })
    // Feedback immédiat : toast + bouton ✓ vert temporaire
    setJustAddedId(item.id)
    if (justAddedTimer.current) clearTimeout(justAddedTimer.current)
    justAddedTimer.current = setTimeout(() => setJustAddedId(null), 1200)
    toast({ title: `${item.name} ajouté au panier` })
    try { parler(`${item.name} ajouté au panier.`) } catch { /* ignore */ }
  }

  const removeFromCart = (itemId: string) => {
    setCart((prev) => prev.flatMap((c) => {
      if (c.itemId !== itemId) return [c]
      if (c.qty > 1) return [{ ...c, qty: c.qty - 1 }]
      return []
    }))
  }

  const cartTotal = cart.reduce((sum, c) => sum + c.price * c.qty, 0)

  // Livraison express (+500 FCFA, priorisée par la cuisine)
  const EXPRESS_FEE = 500
  const deliveryFee = deliveryMode === 'express' ? EXPRESS_FEE : 0
  const grandTotal = cartTotal + deliveryFee
  // Notes enrichies avec le mode de livraison
  const finalNotes = [
    notes.trim(),
    deliveryMode === 'express' ? 'Livraison express demandée (+500 FCFA, ~5 min)' : null,
  ].filter(Boolean).join(' — ') || undefined

  const submitOrder = async (explicitPin?: string) => {
    if (cart.length === 0) return

    // Sécurité #2 — Géofencing GPS (pool/restaurant uniquement)
    if (location.loc === 'pool' || location.loc === 'restaurant') {
      const geo = await geofenceCheck()
      if (!geo.ok) {
        toast({ title: 'Commande bloquée', description: geo.message ?? 'Géolocalisation requise.', variant: 'destructive' })
        return
      }
    }

    // Sécurité #1 — PIN chambre (room + paymentMode='room')
    const needsPin = location.loc === 'room' && paymentMode === 'room'
    const pin = explicitPin ?? (needsPin ? getStoredPin() : undefined)
    if (needsPin && !pin) {
      promptPin('kitchen')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          items: cart,
          total: grandTotal,
          paymentMode,
          channel: 'kitchen',
          notes: finalNotes,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          pin,
          deviceToken,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        // PIN valide → on le stocke pour le séjour (évite de le redemander).
        if (pin) storePin(pin)
        try { parler('Votre commande a été envoyée en cuisine. Préparation en cours.') } catch { /* ignore */ }
        toast({ title: 'Commande envoyée à la cuisine', description: `Réf ${json.data.order?.orderRef ?? ''}` })
        setCart([])
        setNotes('')
        setDeliveryMode('standard')
        setShowCart(false)
        onBack()
      } else if (json?.needPin) {
        // PIN manquant/incorrect → ouvrir le dialog (le client retente).
        promptPin('kitchen')
        toast({ title: 'PIN requis', description: json?.error ?? 'Saisissez le PIN de votre chambre.', variant: 'destructive' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  // Commande via WhatsApp : enregistre la commande (channel=whatsapp)
  // puis ouvre WhatsApp avec le récapitulatif pré-rempli.
  const whatsappDigits = config.whatsapp?.replace(/[^\d]/g, '') ?? ''
  const buildWhatsappMessage = (): string => {
    const locLabelShort =
      location.loc === 'room' ? `Chambre ${location.ref}`
      : location.loc === 'restaurant' ? `Table ${location.ref}`
      : location.loc === 'pool' ? `Transat ${location.ref}`
      : location.loc === 'bar' ? `Bar ${location.ref}`
      : location.loc
    const lines = cart.map((c) => `• ${c.qty}× ${c.name} — ${formatFCFA(c.price * c.qty)}`)
    return [
      `Bonjour ${config.name} ! Je souhaite commander :`,
      '',
      ...lines,
      '',
      deliveryFee > 0 ? `Livraison express : +${formatFCFA(EXPRESS_FEE)}` : null,
      `Total : ${formatFCFA(grandTotal)}`,
      `Paiement : ${paymentMode === 'room' ? 'porté sur la chambre' : 'sur place'}`,
      `Emplacement : ${locLabelShort}`,
      guestName.trim() ? `Nom : ${guestName.trim()}` : null,
      notes.trim() ? `Notes : ${notes.trim()}` : null,
    ].filter((x) => x !== null).join('\n')
  }

  const submitWhatsappOrder = async (explicitPin?: string) => {
    if (cart.length === 0) return
    if (!whatsappDigits) {
      toast({ title: 'WhatsApp non configuré', description: 'L\'hôtel n\'a pas renseigné de numéro WhatsApp.', variant: 'destructive' })
      return
    }

    // Sécurité #2 — Géofencing GPS (pool/restaurant uniquement)
    if (location.loc === 'pool' || location.loc === 'restaurant') {
      const geo = await geofenceCheck()
      if (!geo.ok) {
        toast({ title: 'Commande bloquée', description: geo.message ?? 'Géolocalisation requise.', variant: 'destructive' })
        return
      }
    }

    // Sécurité #1 — PIN chambre (room + paymentMode='room')
    const needsPin = location.loc === 'room' && paymentMode === 'room'
    const pin = explicitPin ?? (needsPin ? getStoredPin() : undefined)
    if (needsPin && !pin) {
      promptPin('whatsapp')
      return
    }

    setSubmitting(true)
    try {
      // Enregistrement de la commande dans le système (trace + historique)
      const res = await fetch('/api/hotel/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          items: cart,
          total: grandTotal,
          paymentMode,
          channel: 'whatsapp',
          notes: finalNotes,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          pin,
          deviceToken,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        if (pin) storePin(pin)
        try { parler('Ouverture de WhatsApp avec votre commande.') } catch { /* ignore */ }
        toast({ title: 'Commande enregistrée', description: 'Ouverture de WhatsApp…' })
        const waUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(buildWhatsappMessage())}`
        const win = window.open(waUrl, '_blank')
        if (!win) window.location.href = waUrl
        setCart([])
        setNotes('')
        setDeliveryMode('standard')
        setShowCart(false)
        onBack()
      } else if (json?.needPin) {
        promptPin('whatsapp')
        toast({ title: 'PIN requis', description: json?.error ?? 'Saisissez le PIN de votre chambre.', variant: 'destructive' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-12">
        <Loader2 className="size-6 animate-spin text-[#06B6D4]" />
        <p className={cn('text-sm', p.textSoft)}>Chargement du menu...</p>
      </div>
    )
  }

  if (showCart) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setShowCart(false)} className={p.textMain}>
            <ArrowLeft className="size-4" /> Continuer
          </Button>
          <h2 className={cn('text-sm font-bold', p.textMain)}>Panier ({cart.length})</h2>
        </div>

        {/* Cart items */}
        <div className={cn('space-y-2 rounded-3xl p-4', p.card)}>
          {cart.map((c) => (
            <div key={c.itemId} className="flex items-center gap-2">
              <div className="flex-1">
                <p className={cn('text-sm font-semibold', p.textMain)}>{c.name}</p>
                <p className={cn('text-xs', p.textSoft)}>{formatFCFA(c.price)}</p>
              </div>
              <button onClick={() => removeFromCart(c.itemId)} className="flex size-7 items-center justify-center rounded-lg bg-[#F87171]/15 text-[#F87171]">
                <Minus className="size-3" />
              </button>
              <span className={cn('w-6 text-center text-sm font-bold', p.textMain)}>{c.qty}</span>
              <button onClick={() => addToCart({ id: c.itemId, name: c.name, description: null, category: '', price: c.price, priceLabel: null, photoUrl: null, prepTime: 0, isFeatured: false, dietTags: '' })} className="flex size-7 items-center justify-center rounded-lg bg-[#06B6D4]/15 text-[#06B6D4]">
                <Plus className="size-3" />
              </button>
            </div>
          ))}
          <div className={cn('border-t pt-2', p.divider)}>
            {deliveryFee > 0 && (
              <div className={cn('flex justify-between pb-1 text-xs font-medium', p.textSoft)}>
                <span>Livraison express</span>
                <span>+{formatFCFA(EXPRESS_FEE)}</span>
              </div>
            )}
            <div className={cn('flex justify-between text-sm font-bold', p.textMain)}>
              <span>Total</span>
              <span>{formatFCFA(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Guest info */}
        {location.loc === 'room' && (
          <div className={cn('space-y-2 rounded-3xl p-4', p.card)}>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)} onFocus={() => { try { parler('Votre nom pour la commande.') } catch { /* ignore */ } }}
              className={cn('w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
          </div>
        )}

        {/* Payment mode */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Paiement</label>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setPaymentMode('room')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'room' ? 'bg-[#06B6D4] text-white' : p.chip)}>
              Porté sur la chambre
            </button>
            <button onClick={() => setPaymentMode('onsite')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'onsite' ? 'bg-[#06B6D4] text-white' : p.chip)}>
              Sur place
            </button>
          </div>

          {/* Sécurité #1 — Indicateur PIN chambre actif / requis */}
          {orderNeedsPin && (
            <div className={cn('mt-2.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold', getStoredPin() ? 'bg-[#06B6D4]/15 text-[#06B6D4]' : 'bg-[#F59E0B]/15 text-[#F59E0B]')}>
              <KeyRound className="size-3" />
              {getStoredPin() ? 'PIN chambre enregistré pour ce séjour' : 'PIN chambre requis (4 chiffres) — vous sera demandé au moment de commander'}
            </div>
          )}

          {/* Sécurité #2 — Indicateur géofencing (pool/restaurant) */}
          {(location.loc === 'pool' || location.loc === 'restaurant') && (
            <div className={cn('mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold', 'bg-[#06B6D4]/10 text-[#06B6D4]')}>
              <MapPin className="size-3" />
              Réservé aux clients présents dans l'enceinte de l'hôtel (vérification GPS au moment de commander)
            </div>
          )}
        </div>

        {/* Livraison : standard ou express */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Livraison</label>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setDeliveryMode('standard')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', deliveryMode === 'standard' ? 'bg-[#06B6D4] text-white' : p.chip)}>
              Standard (incluse)
            </button>
            <button onClick={() => setDeliveryMode('express')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', deliveryMode === 'express' ? 'bg-[#F59E0B] text-white' : p.chip)}>
              Express +500 · ~5 min
            </button>
          </div>
          <p className={cn('mt-1.5 text-[10px]', p.textFaint)}>
            Express : votre commande est priorisée par la cuisine et livrée en ~5 minutes (frais +500 FCFA).
          </p>
        </div>

        {/* Notes */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Notes (optionnel)</label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} onFocus={() => { try { parler('Ajoutez des notes, par exemple sans oignon.') } catch { /* ignore */ } }}
            className={cn('mt-1', p.input)} placeholder="Ex: sans oignon, bien cuit..." rows={2} />
        </div>

        {/* Choix du canal de commande : cuisine OU WhatsApp */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Mode d'envoi de la commande</label>
          <div className="mt-3 space-y-2.5">
            <button
              onClick={() => submitOrder()}
              disabled={submitting || cart.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#06B6D4] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
              Commander à la cuisine ({formatFCFA(grandTotal)})
            </button>
            {whatsappDigits && (
              <button
                onClick={() => submitWhatsappOrder()}
                disabled={submitting || cart.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? <Loader2 className="size-5 animate-spin" /> : <MessageCircle className="size-5" />}
                Commander via WhatsApp ({formatFCFA(grandTotal)})
              </button>
            )}
            {!whatsappDigits && (
              <p className={cn('text-center text-[10px]', p.textFaint)}>
                WhatsApp non configuré par l'hôtel — la commande s'effectue via la cuisine.
              </p>
            )}
          </div>
        </div>

        {/* Sécurité #1 — Dialog PIN chambre (4 chiffres) */}
        {showPinDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" role="dialog" aria-modal="true" aria-label="Code PIN chambre">
            <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setShowPinDialog(false); setPendingSubmit(null) }} aria-label="Annuler" />
            <div className={cn('relative w-full max-w-xs rounded-3xl p-5 shadow-2xl', p.card)}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-[#06B6D4]/15 text-[#06B6D4]">
                    <KeyRound className="size-5" />
                  </div>
                  <div>
                    <h3 className={cn('text-sm font-extrabold', p.textMain)}>Code PIN chambre</h3>
                    <p className={cn('text-[10px]', p.textSoft)}>Saisissez les 4 chiffres communiqués par la réception.</p>
                  </div>
                </div>
                <button onClick={() => { setShowPinDialog(false); setPendingSubmit(null) }} className={cn('flex size-7 items-center justify-center rounded-full', p.chip)} aria-label="Annuler">
                  <X className="size-4" />
                </button>
              </div>
              <input
                inputMode="numeric"
                pattern="\d*"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmPinDialog() }}
                className={cn('mt-4 w-full rounded-xl border px-3 py-3 text-center text-2xl font-extrabold tracking-[0.5em]', p.input)}
                placeholder="----"
                aria-label="PIN 4 chiffres"
              />
              <div className="mt-3 flex gap-2">
                <button onClick={() => { setShowPinDialog(false); setPendingSubmit(null) }} className={cn('flex-1 rounded-xl py-2.5 text-xs font-bold', p.chip)}>
                  Annuler
                </button>
                <button
                  onClick={confirmPinDialog}
                  disabled={pinInput.length !== 4}
                  className="flex-1 rounded-xl bg-[#06B6D4] py-2.5 text-xs font-bold text-white transition hover:brightness-105 disabled:opacity-50"
                >
                  Valider
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Back button */}
      {location.loc === 'room' && (
        <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
      )}

      {/* Category filter */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition',
              category === cat ? p.chipOn : p.chip,
            )}
          >
            {cat === 'all' ? 'Tout' : MENU_CAT_LABELS[cat] ?? cat}
          </button>
        ))}
      </div>

      {/* Filtres diététiques (clientèle internationale) */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {DIET_FILTERS.map((d) => (
          <button
            key={d.id}
            onClick={() => setDiet(d.id)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition',
              diet === d.id ? 'border-[#059669] bg-[#059669] text-white' : cn(p.chip, 'border-transparent'),
            )}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Recommandé pour vous — selon l'heure de la journée */}
      {recommended.length > 0 && category === 'all' && diet === 'all' && (
        <div>
          <div className="flex items-center gap-1.5 px-1">
            <Sparkles className="size-4 text-[#F59E0B]" />
            <h3 className={cn('text-sm font-extrabold', p.textMain)}>Recommandé pour vous</h3>
          </div>
          <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
            {recommended.map((item) => (
              <button
                key={item.id}
                onClick={() => addToCart(item)}
                className={cn('w-40 shrink-0 overflow-hidden rounded-3xl text-left shadow-sm transition active:scale-[0.98] hover:shadow-md', p.card)}
              >
                <SmartImg sources={dishImageSources(item)} alt={item.name} className="aspect-[16/9] w-full" />
                <div className="p-2">
                  <p className={cn('truncate text-xs font-bold', p.textMain)}>{item.name}</p>
                  <p className="text-[10px] font-bold text-[#F87171]">{formatFCFA(item.price)} · {item.prepTime}min</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Plat du chef — grande image pleine largeur, badge Recommandé */}
      {featured && (
        <button
          onClick={() => addToCart(featured)}
          className={cn('group block w-full overflow-hidden rounded-3xl text-left shadow-md transition hover:shadow-lg active:scale-[0.99]', p.card)}
        >
          <div className="relative">
            <SmartImg sources={dishImageSources(featured)} alt={featured.name} className="h-44 w-full" imgClassName="transition duration-300 group-hover:scale-105" />
            <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-[#F87171] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow">
              <Star className="size-3 fill-white" /> Plat du chef
            </span>
            <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[#F87171] shadow">
              Recommandé
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className={cn('truncate text-sm font-extrabold', p.textMain)}>{featured.name}</p>
              {featured.description && <p className={cn('text-[10px] line-clamp-1', p.textSoft)}>{featured.description}</p>}
              <p className="mt-0.5 text-xs font-bold text-[#F87171]">{formatFCFA(featured.price)} · {featured.prepTime}min</p>
            </div>
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md transition active:scale-90', justAddedId === featured.id ? 'bg-[#059669]' : 'bg-[#06B6D4]')}>
              {justAddedId === featured.id ? <Check className="size-5" /> : <Plus className="size-5" />}
            </span>
          </div>
        </button>
      )}

      {/* Menu items — GRANDES CARTES IMAGE une à une (style premium « Discover Stays ») */}
      <div className="space-y-5">
        {filtered.length === 0 ? (
          <p className={cn('py-8 text-center text-sm', p.textFaint)}>Aucun plat disponible</p>
        ) : (
          rest.map((item) => (
            <PremiumImageCard
              key={item.id}
              sources={dishImageSources(item)}
              alt={item.name}
              badges={dietBadges(item.dietTags)}
              urgency={item.prepTime > 0 && item.prepTime <= 10 ? `Prêt en ${item.prepTime} min` : null}
              favorite={menuFavs.has(item.id)}
              onToggleFavorite={() => toggleMenuFav(item.id)}
              title={item.name}
              rating={demoRating(item.id)}
              perks={[MENU_CAT_LABELS[item.category] ?? item.category]}
              description={item.description}
              price={item.price}
              priceSuffix={`${item.prepTime} min`}
              ctaLabel={justAddedId === item.id ? 'Ajouté' : 'Ajouter'}
              ctaIcon={justAddedId === item.id ? Check : Plus}
              onCta={() => addToCart(item)}
            />
          ))
        )}
      </div>

      {/* Floating cart bar — Voir le panier (badge rouge nombre d'articles) */}
      {cart.length > 0 && (
        <button
          onClick={() => setShowCart(true)}
          className="fixed bottom-16 left-3 right-16 z-20 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-[#064e3b] px-4 py-3 text-white shadow-xl"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <span className="relative">
              <ShoppingBag className="size-4" />
              <span className="absolute -right-2 -top-2 flex size-4 items-center justify-center rounded-full bg-[#F87171] text-[9px] font-extrabold text-white shadow">
                {cart.reduce((s, c) => s + c.qty, 0)}
              </span>
            </span>
            Voir le panier
          </span>
          <span className="text-sm font-bold">{formatFCFA(cartTotal)}</span>
        </button>
      )}
    </div>
  )
}

// ============================================================
// Mode Restaurant
// ============================================================

function RestaurantMode({ config, location, qrToken, lang }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
}) {
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  return (
    <div className="space-y-4">
      <LocationHero
        loc="restaurant"
        hotelName={config.name}
        title={`Table ${location.ref}`}
        subtitle={config.city ? `Cuisine locale · ${config.city}` : 'Cuisine locale & saveurs du chef'}
        heroSources={HERO_IMAGES.restaurant}
        bannerUrl={config.bannerRestaurantUrl}
      />
      {/* Flash du jour — harmonisé avec l'accueil chambre */}
      {config.flashMessage && (
        <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#F59E0B] to-[#F97316] px-4 py-3 text-white shadow-md">
          <Megaphone className="size-6 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-90">{t('flashOfDay')}</p>
            <p className="truncate text-xs font-bold leading-tight">{config.flashMessage}</p>
          </div>
        </div>
      )}
      <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <button
          onClick={() => { setContactTarget('call_waiter'); try { parler('Appeler le serveur. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
          className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-sm font-bold shadow-sm transition', p.btnDark)}
        >
          <Phone className="size-4" /> {t('callServer')}
        </button>
      </div>
      {contactTarget && (
        <ContactActionDialog target={contactTarget} config={config} qrToken={qrToken} lang={lang} onClose={() => setContactTarget(null)} />
      )}
    </div>
  )
}

// ============================================================
// Mode Piscine / Bar
// ============================================================

function PoolMode({ config, location, qrToken, lang }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
}) {
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  return (
    <div className="space-y-4">
      <LocationHero
        loc={location.loc}
        hotelName={config.name}
        title={location.label ?? `Bar Piscine ${location.ref}`}
        subtitle="Cocktails · Snacks · Rafraîchissements"
        heroSources={HERO_IMAGES.pool}
        bannerUrl={config.bannerPoolUrl}
      />
      {/* Flash du jour — harmonisé avec l'accueil chambre */}
      {config.flashMessage && (
        <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#F59E0B] to-[#F97316] px-4 py-3 text-white shadow-md">
          <Megaphone className="size-6 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-90">{t('flashOfDay')}</p>
            <p className="truncate text-xs font-bold leading-tight">{config.flashMessage}</p>
          </div>
        </div>
      )}
      <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <button
          onClick={() => { setContactTarget('call_barman'); try { parler('Appeler le barman. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
          className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-sm font-bold shadow-sm transition', p.btnDark)}
        >
          <Phone className="size-4" /> {t('callBartender')}
        </button>
      </div>
      {contactTarget && (
        <ContactActionDialog target={contactTarget} config={config} qrToken={qrToken} lang={lang} onClose={() => setContactTarget(null)} />
      )}
    </div>
  )
}

// ============================================================
// Mode Spa
// ============================================================

function SpaMode({ config, location, qrToken }: { config: HotelConfig; location: HotelLocationInfo; qrToken: string }) {
  void config
  return <ServiceRequests qrToken={qrToken} location={location} onBack={() => {}} />
}

// ============================================================
// Service Requests (Ménage, Spa, etc.) — VRAIES PHOTOS
// ============================================================

function ServiceRequests({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [details, setDetails] = useState('')
  const [preferredTime, setPreferredTime] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // --- Refonte UX SERVICE-UX-1 : Récap + Succès flow ---
  const [phase, setPhase] = useState<'form' | 'recap' | 'success'>('form')
  const [successRef, setSuccessRef] = useState('')

  // Ménage — quick actions + créneau horaire
  const [hkActions, setHkActions] = useState<Set<string>>(new Set())
  const [hkTime, setHkTime] = useState('Maintenant')
  const [hkTimeCustom, setHkTimeCustom] = useState('')

  // Blanchisserie — quantités par article + ramassage + livraison
  const [laundryQty, setLaundryQty] = useState<Record<string, number>>({})
  const [laundryPickup, setLaundryPickup] = useState('')
  const [laundryDelivery, setLaundryDelivery] = useState('')

  // Spa — soin sélectionné + date + créneau + nb personnes
  const [spaTreatment, setSpaTreatment] = useState<string | null>(null)
  const [spaDate, setSpaDate] = useState('')
  const [spaTime, setSpaTime] = useState('')
  const [spaPersons, setSpaPersons] = useState(1)
  // Ne pas déranger — bloque les visites + informe la gouvernante
  const [dnd, setDnd] = useState(false)
  const [dndBusy, setDndBusy] = useState(false)
  // Réveil intelligent — heure + musique + café
  const [wakeupTime, setWakeupTime] = useState('07:00')
  const [wakeupMusic, setWakeupMusic] = useState('aucune')
  const [wakeupCoffee, setWakeupCoffee] = useState(false)
  // Réveil intelligent v2 — méthode de réveil + options matinales (JSON details)
  const [wakeupMethod, setWakeupMethod] = useState<'call' | 'whatsapp' | 'notification'>('call')
  const [wakeupMorning, setWakeupMorning] = useState<Record<'coffee' | 'tea' | 'curtains' | 'breakfast', boolean>>({
    coffee: false, tea: false, curtains: false, breakfast: false,
  })

  const WAKEUP_MUSICS = [
    { id: 'aucune', label: 'Aucune' },
    { id: 'douce', label: 'Douce' },
    { id: 'jazz', label: 'Jazz' },
    { id: 'nature', label: 'Nature' },
  ]

  const WAKEUP_METHODS: Array<{ id: 'call' | 'whatsapp' | 'notification'; label: string; emoji: string }> = [
    { id: 'call', label: 'Appel', emoji: '📞' },
    { id: 'whatsapp', label: 'WhatsApp', emoji: '💬' },
    { id: 'notification', label: 'Notification', emoji: '🔔' },
  ]

  const WAKEUP_MORNING_OPTIONS: Array<{ id: 'coffee' | 'tea' | 'curtains' | 'breakfast'; label: string; emoji: string }> = [
    { id: 'coffee', label: 'Café', emoji: '☕' },
    { id: 'tea', label: 'Thé', emoji: '🍵' },
    { id: 'curtains', label: 'Rideaux', emoji: '🪟' },
    { id: 'breakfast', label: 'Petit-déjeuner', emoji: '🍳' },
  ]

  // Estimations blanchisserie (affichées au client avant envoi)
  const LAUNDRY_PRICES = [
    { item: 'Chemise', price: 1500, delay: '4h' },
    { item: 'Pantalon', price: 1800, delay: '12h' },
    { item: 'Robe', price: 2500, delay: '24h' },
    { item: 'Costume complet', price: 3000, delay: '24h' },
    { item: 'Manteau / Veste', price: 3500, delay: '48h' },
  ]

  // --- Refonte UX SERVICE-UX-1 : catalogues Ménage / Spa / Blanchisserie ---

  // Ménage — actions rapides (boutons toggle, multi-sélection)
  const HK_QUICK_ACTIONS: Array<{ id: string; label: string; emoji: string; danger?: boolean }> = [
    { id: 'refaire_lit', label: 'Refaire le lit', emoji: '🛏️' },
    { id: 'serviettes', label: 'Serviettes supplémentaires', emoji: '🧻' },
    { id: 'produits_toilette', label: 'Produits de toilette', emoji: '🧴' },
    { id: 'menage_complet', label: 'Ménage complet', emoji: '🧹' },
    { id: 'ne_pas_deranger', label: 'Ne pas déranger', emoji: '🚫', danger: true },
  ]

  // Ménage — créneaux horaires (boutons, le dernier ouvre un input texte)
  const HK_TIMES = ['Maintenant', '14h00', '16h00', 'Autre'] as const

  // Blanchisserie — créneaux de ramassage / livraison (boutons mono-sélection)
  const LAUNDRY_PICKUP_TIMES = ["Aujourd'hui 14h", "Aujourd'hui 16h", 'Demain 10h']
  const LAUNDRY_DELIVERY_TIMES = ['Demain 18h', 'Après-demain 10h']

  // Spa — catalogue de soins (cartes avec photo, durée, prix)
  const SPA_TREATMENTS: Array<{
    id: string
    apiTreatment: 'massage' | 'facial' | 'hammam' | 'other'
    label: string
    duration: number
    price: number
    image: string
  }> = [
    { id: 'massage_relaxant', apiTreatment: 'massage', label: 'Massage relaxant', duration: 60, price: 25000, image: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=400&h=300&q=80&auto=format&fit=crop' },
    { id: 'massage_profond', apiTreatment: 'massage', label: 'Massage profond', duration: 90, price: 35000, image: 'https://images.unsplash.com/photo-1600334129128-685c5582fd35?w=400&h=300&q=80&auto=format&fit=crop' },
    { id: 'soin_visage', apiTreatment: 'facial', label: 'Soin du visage', duration: 45, price: 20000, image: 'https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?w=400&h=300&q=80&auto=format&fit=crop' },
    { id: 'gommage_corps', apiTreatment: 'other', label: 'Gommage corps', duration: 30, price: 15000, image: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=400&h=300&q=80&auto=format&fit=crop' },
    { id: 'enveloppement_algues', apiTreatment: 'other', label: 'Enveloppement algues', duration: 45, price: 18000, image: 'https://images.unsplash.com/photo-1519823551278-64ac92734fb1?w=400&h=300&q=80&auto=format&fit=crop' },
  ]

  // Spa — créneaux horaires (boutons mono-sélection)
  const SPA_TIME_SLOTS = ['10h00', '11h00', '14h00', '15h00', '16h00', '17h00']

  // Date du jour au format YYYY-MM-DD (min du champ date spa)
  const TODAY_STR = new Date().toISOString().slice(0, 10)

  // Total blanchisserie calculé (somme qty × prix)
  const laundryTotal = LAUNDRY_PRICES.reduce((sum, l) => sum + (laundryQty[l.item] ?? 0) * l.price, 0)

  const toggleDnd = async () => {
    setDndBusy(true)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: dnd ? 'dnd_off' : 'dnd',
          details: dnd
            ? 'Mode Ne pas déranger désactivé'
            : 'Mode Ne pas déranger ACTIVÉ — ne pas frapper à la porte, pas de ménage',
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setDnd(!dnd)
        toast({
          title: dnd ? 'Ne pas déranger désactivé' : 'Ne pas déranger activé',
          description: dnd ? 'La gouvernante peut de nouveau passer.' : 'La gouvernante a été prévenue : ne pas frapper.',
        })
        try { parler(dnd ? 'Mode ne pas déranger désactivé.' : 'Mode ne pas déranger activé. Personne ne frappera à votre porte.') } catch { /* ignore */ }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setDndBusy(false)
    }
  }

  // --- Refonte UX SERVICE-UX-1 : helpers (récap + succès) ---

  const toggleHkAction = (id: string) => {
    setHkActions((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Formate une date ISO (YYYY-MM-DD) en JJ/MM
  function fmtSpaDate(iso: string): string {
    if (!iso) return ''
    const parts = iso.split('-')
    if (parts.length !== 3) return iso
    return `${parts[2]}/${parts[1]}`
  }

  // Construit les détails + preferredTime + résumés (recap + succès) en fonction du type
  function buildRequestPayload(): { details: string | undefined; preferredTime: string | undefined; recapSummary: string; successSummary: string } {
    if (selectedType === 'housekeeping') {
      const actions = HK_QUICK_ACTIONS.filter((a) => hkActions.has(a.id)).map((a) => `${a.emoji} ${a.label}`)
      const resolvedTime = hkTime === 'Autre' ? hkTimeCustom.trim() : hkTime
      const details = `Ménage: ${actions.join(', ')}${resolvedTime ? ` — Heure: ${resolvedTime}` : ''}`
      return {
        details,
        preferredTime: resolvedTime || undefined,
        recapSummary: details,
        successSummary: `Votre demande de ménage sera traitée${resolvedTime ? ` à ${resolvedTime}` : ' dès que possible'}.`,
      }
    }
    if (selectedType === 'laundry') {
      const items = LAUNDRY_PRICES
        .map((l) => ({ ...l, qty: laundryQty[l.item] ?? 0 }))
        .filter((l) => l.qty > 0)
      const itemsStr = items.map((l) => `${l.qty} ${l.item}`).join(', ')
      const total = items.reduce((s, l) => s + l.qty * l.price, 0)
      const details = `Blanchisserie: ${itemsStr} — Total: ${total.toLocaleString('fr-FR')} FCFA — Ramassage: ${laundryPickup} — Livraison: ${laundryDelivery}`
      return {
        details,
        preferredTime: laundryPickup || undefined,
        recapSummary: details,
        successSummary: `Votre blanchisserie sera ramassée à ${laundryPickup} et livrée à ${laundryDelivery}.`,
      }
    }
    if (selectedType === 'spa') {
      const t = SPA_TREATMENTS.find((s) => s.id === spaTreatment)
      const dateFmt = fmtSpaDate(spaDate)
      const details = `Spa: ${t?.label} (${t?.duration}min) — ${(t?.price ?? 0).toLocaleString('fr-FR')} FCFA — Date: ${dateFmt} — Heure: ${spaTime} — ${spaPersons} personne${spaPersons > 1 ? 's' : ''}`
      return {
        details,
        preferredTime: spaTime || undefined,
        recapSummary: details,
        successSummary: `Votre soin spa « ${t?.label} » est réservé le ${dateFmt} à ${spaTime}.`,
      }
    }
    if (selectedType === 'wakeup') {
      const morningPicks = WAKEUP_MORNING_OPTIONS
        .filter((o) => wakeupMorning[o.id])
        .map((o) => `${o.emoji} ${o.label}`)
      const human = [
        `Réveil à ${wakeupTime}`,
        `Méthode : ${WAKEUP_METHODS.find((m) => m.id === wakeupMethod)?.label ?? wakeupMethod}`,
        `Musique : ${WAKEUP_MUSICS.find((m) => m.id === wakeupMusic)?.label ?? 'aucune'}`,
        wakeupCoffee ? 'Café noir livré au réveil (+500 FCFA)' : null,
        morningPicks.length > 0 ? `Options matinales : ${morningPicks.join(', ')}` : null,
      ].filter(Boolean).join(' — ')
      const json = JSON.stringify({
        kind: 'wakeup',
        time: wakeupTime,
        method: wakeupMethod,
        music: wakeupMusic,
        coffee: wakeupCoffee,
        morning: wakeupMorning,
        summary: human,
      })
      return {
        details: json,
        preferredTime: wakeupTime,
        recapSummary: human,
        successSummary: `Votre réveil est programmé à ${wakeupTime}.`,
      }
    }
    // default (concierge, restaurant_booking, other)
    return {
      details: details.trim() || undefined,
      preferredTime: preferredTime.trim() || undefined,
      recapSummary: details.trim() || 'Demande personnalisée',
      successSummary: 'Votre demande a été envoyée à la réception.',
    }
  }

  // Construit la liste des éléments affichés sur l'écran de récap
  function buildRecapItems(): Array<{ label: string; value: string }> {
    if (selectedType === 'housekeeping') {
      const actions = HK_QUICK_ACTIONS.filter((a) => hkActions.has(a.id)).map((a) => a.label)
      const resolvedTime = hkTime === 'Autre' ? hkTimeCustom.trim() : hkTime
      return [
        { label: 'Actions', value: actions.join(', ') || '—' },
        { label: 'Créneau', value: resolvedTime || '—' },
      ]
    }
    if (selectedType === 'laundry') {
      const items = LAUNDRY_PRICES
        .map((l) => ({ ...l, qty: laundryQty[l.item] ?? 0 }))
        .filter((l) => l.qty > 0)
      const itemsStr = items.map((l) => `${l.qty} × ${l.item}`).join(', ')
      return [
        { label: 'Articles', value: itemsStr || '—' },
        { label: 'Total', value: formatFCFA(laundryTotal) },
        { label: 'Ramassage', value: laundryPickup || '—' },
        { label: 'Livraison', value: laundryDelivery || '—' },
      ]
    }
    if (selectedType === 'spa') {
      const t = SPA_TREATMENTS.find((s) => s.id === spaTreatment)
      return [
        { label: 'Soin', value: t ? `${t.label} (${t.duration} min)` : '—' },
        { label: 'Prix', value: t ? formatFCFA(t.price) : '—' },
        { label: 'Date', value: fmtSpaDate(spaDate) || '—' },
        { label: 'Heure', value: spaTime || '—' },
        { label: 'Personnes', value: String(spaPersons) },
      ]
    }
    if (selectedType === 'wakeup') {
      const morningPicks = WAKEUP_MORNING_OPTIONS
        .filter((o) => wakeupMorning[o.id])
        .map((o) => o.label)
      return [
        { label: 'Heure', value: wakeupTime },
        { label: 'Méthode', value: WAKEUP_METHODS.find((m) => m.id === wakeupMethod)?.label ?? wakeupMethod },
        { label: 'Musique', value: WAKEUP_MUSICS.find((m) => m.id === wakeupMusic)?.label ?? 'aucune' },
        ...(wakeupCoffee ? [{ label: 'Café', value: 'Oui (+500 FCFA)' }] : []),
        ...(morningPicks.length > 0 ? [{ label: 'Options matinales', value: morningPicks.join(', ') }] : []),
      ]
    }
    return [
      { label: 'Détails', value: details.trim() || '—' },
      { label: 'Heure souhaitée', value: preferredTime.trim() || '—' },
    ]
  }

  // Valide le formulaire avant d'aller au récap — renvoie un message d'erreur ou null
  function validateForm(): string | null {
    if (selectedType === 'housekeeping') {
      if (hkActions.size === 0) return 'Sélectionnez au moins une action de ménage.'
    }
    if (selectedType === 'laundry') {
      if (laundryTotal === 0) return 'Ajoutez au moins un article à laver.'
      if (!laundryPickup) return 'Choisissez un horaire de ramassage.'
      if (!laundryDelivery) return 'Choisissez un horaire de livraison.'
    }
    if (selectedType === 'spa') {
      if (!spaTreatment) return 'Choisissez un soin spa.'
      if (!spaDate) return 'Choisissez une date.'
      if (!spaTime) return 'Choisissez un créneau horaire.'
    }
    return null
  }

  const goToRecap = () => {
    const err = validateForm()
    if (err) {
      toast({ title: 'Demande incomplète', description: err, variant: 'destructive' })
      return
    }
    setPhase('recap')
  }

  const handleConfirm = async () => {
    if (!selectedType) return
    const payload = buildRequestPayload()
    setSubmitting(true)
    try {
      // --- Spa : créer également une réservation spa dédiée ---
      if (selectedType === 'spa') {
        const t = SPA_TREATMENTS.find((s) => s.id === spaTreatment)
        if (t) {
          try {
            await fetch('/api/hotel/spa-bookings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                qrToken,
                guestName: location.guestName ?? 'Client',
                guestPhone: location.guestPhone ?? undefined,
                roomNumber: location.ref,
                treatment: t.apiTreatment,
                duration: t.duration,
                price: t.price,
                preferredDate: spaDate,
                preferredTime: spaTime,
                notes: `${spaPersons} personne${spaPersons > 1 ? 's' : ''}`,
              }),
            })
          } catch { /* ignore booking error — on continue avec la demande */ }
        }
      }

      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: selectedType,
          details: payload.details,
          preferredTime: payload.preferredTime,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        const ref = json.data.request?.requestRef ?? ''
        setSuccessRef(ref)
        setPhase('success')
        try { parler('Votre demande a été envoyée à la réception.') } catch { /* ignore */ }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  // Réinitialise le flow quand on change de type de service
  const selectType = (id: string) => {
    setSelectedType(id)
    setPhase('form')
    setSuccessRef('')
  }

  // ============================================================
  // RENDU — Phase SUCCÈS
  // ============================================================
  if (phase === 'success') {
    const payload = buildRequestPayload()
    return (
      <div className="space-y-4">
        <div className={cn('rounded-3xl p-6 shadow-md', p.card)}>
          <div className="text-center space-y-4">
            <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-[#10B981]/15">
              <CheckCircle2 className="size-10 text-[#10B981]" />
            </div>
            <h2 className={cn('text-xl font-bold', p.textMain)}>Demande envoyée !</h2>
            <p className={cn('text-sm', p.textSoft)}>{payload.successSummary}</p>
            {successRef && (
              <p className={cn('text-xs font-mono', p.textSoft)}>N° de suivi : {successRef}</p>
            )}
            <Button onClick={onBack} className={cn('w-full py-5', p.btnTurquoise)}>
              <Home className="size-5" /> Retour à l&apos;accueil
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ============================================================
  // RENDU — Phase RÉCAP
  // ============================================================
  if (phase === 'recap' && selectedType) {
    const svc = SERVICE_REQUEST_TYPES.find((s) => s.id === selectedType)
    const items = buildRecapItems()
    const payload = buildRequestPayload()
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setPhase('form')} className={p.textMain}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
        <div className={cn('overflow-hidden rounded-3xl shadow-md', p.card)}>
          <SmartImg sources={serviceImageSources(selectedType)} alt={svc?.label ?? 'Service'} className="h-32 w-full" />
          <div className="px-4 py-3">
            <h2 className={cn('text-lg font-bold', p.textMain)}>📋 Récapitulatif de votre demande</h2>
            <p className={cn('mt-0.5 text-xs', p.textSoft)}>{svc?.label}</p>
          </div>
        </div>
        <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
          {items.map((it, i) => (
            <div
              key={i}
              className={cn('flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0', p.divider)}
            >
              <span className={cn('shrink-0 text-xs font-bold uppercase', p.textSoft)}>{it.label}</span>
              <span className={cn('text-right text-sm font-semibold', p.textMain)}>{it.value}</span>
            </div>
          ))}
        </div>
        <p className={cn('px-2 text-center text-xs', p.textSoft)}>{payload.successSummary}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setPhase('form')} className={cn('h-14', p.btnOutline)}>
            ✏️ Modifier
          </Button>
          <Button onClick={handleConfirm} disabled={submitting} className={cn('h-14', p.btnTurquoise)}>
            {submitting ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" />}
            ✅ Confirmer
          </Button>
        </div>
      </div>
    )
  }

  // ============================================================
  // RENDU — Phase FORMULAIRE (type sélectionné)
  // ============================================================
  if (selectedType) {
    const svc = SERVICE_REQUEST_TYPES.find((s) => s.id === selectedType)
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setSelectedType(null)} className={p.textMain}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
        <div className={cn('overflow-hidden rounded-3xl shadow-md', p.card)}>
          <SmartImg sources={serviceImageSources(selectedType)} alt={svc?.label ?? 'Service'} className="h-32 w-full" />
          <p className={cn('px-4 py-3 text-lg font-bold', p.textMain)}>{svc?.label}</p>
        </div>

        <div className={cn('space-y-4 rounded-3xl p-4', p.card)}>
          {/* ---------- MÉNAGE — quick actions + créneau ---------- */}
          {selectedType === 'housekeeping' && (
            <>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Actions de ménage</label>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Sélectionnez une ou plusieurs actions.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {HK_QUICK_ACTIONS.map((a) => {
                    const on = hkActions.has(a.id)
                    return (
                      <button
                        key={a.id}
                        onClick={() => toggleHkAction(a.id)}
                        className={cn(
                          'flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-center text-xs font-bold transition active:scale-[0.98]',
                          a.danger && on
                            ? 'bg-[#DC2626] text-white shadow-md'
                            : a.danger
                              ? 'border border-[#DC2626]/40 text-[#F87171]'
                              : on
                                ? cn(p.chipOn, 'shadow-md')
                                : p.cardSoft,
                        )}
                        aria-pressed={on}
                      >
                        <span className="text-lg" aria-hidden>{a.emoji}</span>
                        <span className="leading-tight">{a.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Quand ?</label>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {HK_TIMES.map((t) => (
                    <button
                      key={t}
                      onClick={() => setHkTime(t)}
                      className={cn(
                        'h-12 rounded-xl text-xs font-bold transition active:scale-[0.98]',
                        hkTime === t ? cn(p.chipOn, 'shadow-md') : p.cardSoft,
                      )}
                      aria-pressed={hkTime === t}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {hkTime === 'Autre' && (
                  <input
                    value={hkTimeCustom}
                    onChange={(e) => setHkTimeCustom(e.target.value)}
                    className={cn('mt-2 w-full rounded-lg border px-3 py-2 text-sm', p.input)}
                    placeholder="Ex: 18h30"
                  />
                )}
              </div>
            </>
          )}

          {/* ---------- BLANCHISSERIE — quantités + ramassage + livraison ---------- */}
          {selectedType === 'laundry' && (
            <>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Articles à laver</label>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Indiquez les quantités. Prix par article.</p>
                <div className="mt-3 space-y-2">
                  {LAUNDRY_PRICES.map((l) => {
                    const qty = laundryQty[l.item] ?? 0
                    return (
                      <div key={l.item} className={cn('flex items-center gap-2 rounded-2xl p-2.5', p.cardSoft)}>
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-sm font-bold', p.textMain)}>{l.item}</p>
                          <p className="text-[10px] font-bold text-[#F87171]">
                            {formatFCFA(l.price)} <span className={p.textSoft}>· prêt dans {l.delay}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setLaundryQty((prev) => ({ ...prev, [l.item]: Math.max(0, (prev[l.item] ?? 0) - 1) }))}
                            className={cn('flex size-10 items-center justify-center rounded-xl transition active:scale-95', qty > 0 ? p.chipOn : p.cardSoft)}
                            aria-label={`Retirer ${l.item}`}
                          >
                            <Minus className="size-4" />
                          </button>
                          <span className={cn('w-6 text-center text-sm font-extrabold', p.textMain)}>{qty}</span>
                          <button
                            onClick={() => setLaundryQty((prev) => ({ ...prev, [l.item]: (prev[l.item] ?? 0) + 1 }))}
                            className={cn('flex size-10 items-center justify-center rounded-xl transition active:scale-95', p.chipOn)}
                            aria-label={`Ajouter ${l.item}`}
                          >
                            <Plus className="size-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {laundryTotal > 0 && (
                  <div className={cn('mt-3 flex items-center justify-between rounded-2xl px-4 py-3', p.chipOn)}>
                    <span className="text-xs font-bold uppercase text-white">Total estimé</span>
                    <span className="text-base font-extrabold text-white">{formatFCFA(laundryTotal)}</span>
                  </div>
                )}
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Heure de ramassage</label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {LAUNDRY_PICKUP_TIMES.map((t) => (
                    <button
                      key={t}
                      onClick={() => setLaundryPickup(t)}
                      className={cn('h-12 rounded-xl text-[11px] font-bold transition active:scale-[0.98]', laundryPickup === t ? cn(p.chipOn, 'shadow-md') : p.cardSoft)}
                      aria-pressed={laundryPickup === t}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Heure de livraison</label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {LAUNDRY_DELIVERY_TIMES.map((t) => (
                    <button
                      key={t}
                      onClick={() => setLaundryDelivery(t)}
                      className={cn('h-12 rounded-xl text-[11px] font-bold transition active:scale-[0.98]', laundryDelivery === t ? cn(p.chipOn, 'shadow-md') : p.cardSoft)}
                      aria-pressed={laundryDelivery === t}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------- SPA — catalogue + date + créneau + personnes ---------- */}
          {selectedType === 'spa' && (
            <>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nos soins</label>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>Sélectionnez un soin à réserver.</p>
                <div className="mt-3 space-y-2">
                  {SPA_TREATMENTS.map((t) => {
                    const on = spaTreatment === t.id
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSpaTreatment(t.id)}
                        className={cn(
                          'flex w-full items-center gap-3 overflow-hidden rounded-2xl text-left transition active:scale-[0.99]',
                          on ? cn(p.chipOn, 'shadow-md') : cn(p.cardSoft, 'ring-1 ring-[#A855F7]/10'),
                        )}
                        aria-pressed={on}
                      >
                        <div className="size-16 shrink-0 overflow-hidden">
                          <img src={t.image} alt={t.label} className="size-full object-cover" loading="lazy" />
                        </div>
                        <div className="min-w-0 flex-1 py-2 pr-2">
                          <p className={cn('text-sm font-bold', on ? 'text-white' : p.textMain)}>{t.label}</p>
                          <p className={cn('text-[10px]', on ? 'text-white/80' : p.textSoft)}>
                            {t.duration} min · {formatFCFA(t.price)}
                          </p>
                        </div>
                        <div className={cn('mr-2 flex size-7 items-center justify-center rounded-full', on ? 'bg-white text-[#A855F7]' : p.chip)}>
                          {on ? <Check className="size-4" /> : <Plus className="size-4" />}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Date</label>
                <input
                  type="date"
                  value={spaDate}
                  min={TODAY_STR}
                  onChange={(e) => setSpaDate(e.target.value)}
                  className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)}
                />
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Créneau horaire</label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {SPA_TIME_SLOTS.map((t) => (
                    <button
                      key={t}
                      onClick={() => setSpaTime(t)}
                      className={cn('h-12 rounded-xl text-xs font-bold transition active:scale-[0.98]', spaTime === t ? cn(p.chipOn, 'shadow-md') : p.cardSoft)}
                      aria-pressed={spaTime === t}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nombre de personnes</label>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    onClick={() => setSpaPersons((v) => Math.max(1, v - 1))}
                    className={cn('flex size-12 items-center justify-center rounded-xl transition active:scale-95', p.cardSoft)}
                    aria-label="Moins"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className={cn('min-w-8 text-center text-xl font-extrabold', p.textMain)}>{spaPersons}</span>
                  <button
                    onClick={() => setSpaPersons((v) => Math.min(8, v + 1))}
                    className={cn('flex size-12 items-center justify-center rounded-xl transition active:scale-95', p.chipOn)}
                    aria-label="Plus"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ---------- RÉVEIL intelligent v2 ---------- */}
          {selectedType === 'wakeup' && (
            <>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Heure de réveil</label>
                <input
                  type="time"
                  value={wakeupTime}
                  onChange={(e) => setWakeupTime(e.target.value)}
                  className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)}
                />
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Méthode de réveil</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WAKEUP_METHODS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setWakeupMethod(m.id)}
                      className={cn('flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-bold transition', wakeupMethod === m.id ? p.chipOn : p.chip)}
                    >
                      <span aria-hidden>{m.emoji}</span> {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Musique de réveil</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WAKEUP_MUSICS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setWakeupMusic(m.id)}
                      className={cn('flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-bold transition', wakeupMusic === m.id ? p.chipOn : p.chip)}
                    >
                      {m.id !== 'aucune' && <Music className="size-3" />} {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={() => setWakeupCoffee((v) => !v)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left transition active:scale-[0.99]',
                  wakeupCoffee ? p.chipOn : p.cardSoft,
                )}
                aria-pressed={wakeupCoffee}
              >
                <Coffee className={cn('size-4', wakeupCoffee ? 'text-white' : 'text-[#F59E0B]')} />
                <span className={cn('text-xs font-bold', wakeupCoffee ? 'text-white' : p.textMain)}>Café noir livré au réveil (+500 FCFA)</span>
              </button>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Options matinales</label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {WAKEUP_MORNING_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      onClick={() => setWakeupMorning((prev) => ({ ...prev, [o.id]: !prev[o.id] }))}
                      className={cn(
                        'flex h-12 items-center gap-2 rounded-xl px-3 text-xs font-bold transition active:scale-[0.98]',
                        wakeupMorning[o.id] ? p.chipOn : p.cardSoft,
                      )}
                      aria-pressed={wakeupMorning[o.id]}
                    >
                      <span aria-hidden>{o.emoji}</span>
                      <span className={cn(wakeupMorning[o.id] ? 'text-white' : p.textMain)}>{o.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------- Défaut (concierge, restaurant_booking, other) ---------- */}
          {selectedType !== 'housekeeping' && selectedType !== 'laundry' && selectedType !== 'spa' && selectedType !== 'wakeup' && (
            <>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Détails</label>
                <Textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  onFocus={() => { try { parler(svc?.voice ?? 'Décrivez votre demande.') } catch { /* ignore */ } }}
                  className={cn('mt-1', p.input)}
                  placeholder="Décrivez votre demande..."
                  rows={3}
                />
              </div>
              <div>
                <label className={cn('text-xs font-bold uppercase', p.textMain)}>Heure souhaitée (optionnel)</label>
                <input
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  onFocus={() => { try { parler('Heure souhaitée.') } catch { /* ignore */ } }}
                  className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)}
                  placeholder="Ex: 14h00"
                />
              </div>
            </>
          )}
        </div>

        {/* Bouton d'action principal — passe au récap (valide avant) */}
        <Button onClick={goToRecap} className={cn('h-14 w-full', p.btnTurquoise)}>
          <ArrowRight className="size-5" /> Voir le récapitulatif
        </Button>
      </div>
    )
  }

  // ============================================================
  // RENDU — Liste des services (aucun type sélectionné)
  // ============================================================
  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Services de chambre</h2>

      {/* Ne pas déranger — un seul appui, notifie la gouvernante */}
      <button
        onClick={toggleDnd}
        disabled={dndBusy}
        className={cn(
          'flex w-full items-center gap-3 rounded-3xl p-4 text-left shadow-sm transition active:scale-[0.99] disabled:opacity-60',
          dnd ? 'bg-[#DC2626] text-white shadow-md' : p.card,
        )}
        aria-pressed={dnd}
      >
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', dnd ? 'bg-white/20' : 'bg-[#DC2626]/15')}>
          <BellOff className={cn('size-5', dnd ? 'text-white' : 'text-[#DC2626]')} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block text-sm font-bold', dnd ? 'text-white' : p.textMain)}>Ne pas déranger</span>
          <span className={cn('block text-[10px] leading-snug', dnd ? 'text-white/85' : p.textSoft)}>
            Bloque les visites et prévient la gouvernante de ne pas frapper.
          </span>
        </span>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide', dnd ? 'bg-white text-[#DC2626]' : p.chip)}>
          {dndBusy ? '...' : dnd ? 'Actif' : 'Off'}
        </span>
      </button>

      <div className="space-y-4">
        {SERVICE_REQUEST_TYPES.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              selectType(s.id)
              try { parler(s.voice) } catch { /* ignore */ }
            }}
            className="group relative block w-full overflow-hidden rounded-[28px] text-left shadow-md ring-1 ring-black/5 transition hover:shadow-xl active:scale-[0.99]"
            aria-label={s.label}
            aria-pressed={selectedType === s.id}
          >
            <SmartImg
              sources={serviceImageSources(s.id)}
              alt={s.label}
              className="aspect-[4/3] w-full"
              imgClassName="transition duration-500 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
              <p className="text-lg font-extrabold leading-tight text-white drop-shadow-lg">{s.label}</p>
              <span
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-full shadow-lg transition',
                  selectedType === s.id ? 'bg-[#059669] text-white' : 'bg-white text-[#0C1F17]',
                )}
              >
                {selectedType === s.id ? <Check className="size-5" /> : <ArrowRight className="size-5" />}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Mes Commandes — suivi en temps réel (orders + requests par qrToken)
// ============================================================

type MyOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  items: string | Array<{ name: string; qty: number }>
  total: number
  status: string
  notes: string | null
  paymentMode?: string
  createdAt: string
}

type MyRequest = {
  id: string
  requestRef: string
  type: string
  loc: string | null
  locRef: string | null
  details: string | null
  preferredTime: string | null
  status: string
  createdAt: string
}

const ORDER_STATUS_INFO: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: '#F87171' },
  preparing: { label: 'En préparation', color: '#F59E0B' },
  ready: { label: 'Prête', color: '#06B6D4' },
  served: { label: 'Servie', color: '#059669' },
  cancelled: { label: 'Annulée', color: '#DC2626' },
}

const REQUEST_STATUS_INFO: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: '#F87171' },
  in_progress: { label: 'En cours', color: '#F59E0B' },
  resolved: { label: 'Résolu', color: '#059669' },
}

const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage', spa: 'Spa', restaurant_booking: 'Réservation',
  concierge: 'Conciergerie', wakeup: 'Réveil', laundry: 'Blanchisserie',
  dnd: 'Ne pas déranger', dnd_off: 'Fin DND', other: 'Autre',
  info: 'Question visiteur',
}

// ============================================================
// OrderTracker — Timeline style « Uber Eats »
// ------------------------------------------------------------
// 4 étapes : pending → preparing → ready → served
//  • Étape complétée  : pastille verte avec ✓
//  • Étape courante   : pastille turquoise pulsante
//  • Étape à venir    : pastille grise
//  • Temps estimé     : ~15 min par défaut (restaurant cuisine)
//
// Affiché uniquement pour les commandes « actives » (pas servie
// ni annulée) dans la vue « Mon séjour » du PWA client.
// ============================================================

const TRACKER_STEPS: Array<{ id: string; label: string }> = [
  { id: 'pending', label: 'Reçue' },
  { id: 'preparing', label: 'En cuisine' },
  { id: 'ready', label: 'Prête' },
  { id: 'served', label: 'Servie' },
]

function OrderTracker({ status, createdAt, p }: {
  status: string
  createdAt: string
  p: Palette
}) {
  const currentIdx = TRACKER_STEPS.findIndex((s) => s.id === status)
  // Statut inconnu (ex: cancelled) → on n'affiche pas le tracker.
  if (currentIdx < 0) return null

  // Temps estimé : 15 min par défaut, calculé depuis createdAt.
  const elapsedMin = Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000)
  const estimatedMin = 15
  const remainingMin = Math.max(0, estimatedMin - elapsedMin)

  return (
    <div className={cn('px-4 py-3', p.divider)}>
      <p className={cn('mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide', p.textSoft)}>
        <Clock className="size-3 text-[#06B6D4]" />
        {remainingMin > 0 ? `Temps estimé: ~${remainingMin} min` : 'Préparation en cours…'}
      </p>
      {/* Timeline horizontale */}
      <div className="flex items-center justify-between">
        {TRACKER_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx
          const isCurrent = idx === currentIdx
          const isFuture = idx > currentIdx
          const isLast = idx === TRACKER_STEPS.length - 1

          return (
            <div key={step.id} className="flex flex-1 items-center">
              {/* Pastille */}
              <div className="flex flex-col items-center gap-1">
                <div
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold',
                    isCompleted && 'bg-[#059669] text-white',
                    isCurrent && 'bg-[#06B6D4] text-white animate-pulse ring-4 ring-[#06B6D4]/30',
                    isFuture && cn('bg-white/10 text-white/40', p.textFaint),
                  )}
                >
                  {isCompleted ? <Check className="size-3.5" /> : isCurrent ? '●' : '○'}
                </div>
                <span
                  className={cn(
                    'text-[9px] font-bold leading-tight text-center',
                    isCurrent ? 'text-[#06B6D4]' : isCompleted ? 'text-[#059669]' : p.textFaint,
                  )}
                >
                  {step.label}
                </span>
              </div>
              {/* Lien entre pastilles */}
              {!isLast && (
                <div className="relative h-0.5 flex-1 mx-1 mb-3.5 rounded-full bg-white/10">
                  <div
                    className={cn(
                      'absolute inset-y-0 left-0 rounded-full transition-all duration-500',
                      idx < currentIdx ? 'w-full bg-[#059669]' : 'w-0',
                    )}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MyOrdersView({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { p } = useContext(HotelThemeCtx)
  const { toast } = useToast()
  const [orders, setOrders] = useState<MyOrder[]>([])
  const [requests, setRequests] = useState<MyRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      const [ordRes, reqRes] = await Promise.all([
        fetch(`/api/hotel/orders?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch(`/api/hotel/requests?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' }).then((r) => r.json()),
      ])
      if (ordRes?.ok) setOrders(ordRes.data.orders ?? [])
      if (reqRes?.ok) setRequests(reqRes.data.requests ?? [])
    } catch { /* ignore */ }
    setLoading(false)
  }, [qrToken])

  // Polling 5 s pour les commandes actives (pending/preparing/ready),
  // sinon 10 s — économie de batterie/data quand tout est terminé.
  const hasActive = useMemo(
    () => orders.some((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'),
    [orders],
  )

  useEffect(() => {
    // fetchData() is async (fetch.then) — setState happens asynchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData()
    const interval = setInterval(fetchData, hasActive ? 5000 : 10000)
    return () => clearInterval(interval)
  }, [fetchData, hasActive])

  function parseItems(raw: string | Array<{ name: string; qty: number }>): Array<{ name: string; qty: number }> {
    if (Array.isArray(raw)) return raw
    try { return JSON.parse(raw) } catch { return [] }
  }

  // --- Sous-onglets Commandes / Demandes ---
  const [stayTab, setStayTab] = useState<'orders' | 'requests'>('orders')

  // Grouper les commandes par jour (clé YYYY-MM-DD pour tri chronologique réel)
  const ordersByDay = useMemo(() => {
    const groups: Record<string, { date: Date; orders: typeof orders }> = {}
    for (const o of orders) {
      const d = new Date(o.createdAt)
      const dayKey = d.toISOString().slice(0, 10) // YYYY-MM-DD
      if (!groups[dayKey]) groups[dayKey] = { date: d, orders: [] }
      groups[dayKey].orders.push(o)
    }
    return Object.entries(groups)
      .sort((a, b) => b[0].localeCompare(a[0])) // tri par YYYY-MM-DD = chronologique inverse
      .map(([key, val]) => {
        const dayLabel = val.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        return [dayLabel, val.orders] as const
      })
  }, [orders])

  // --- Récapitulatif des dépenses (calculé une fois pour les boutons + l'affichage) ---
  const servedOrders = useMemo(() => orders.filter((o) => o.status === 'served'), [orders])
  const totalSpent = useMemo(() => servedOrders.reduce((sum, o) => sum + (o.total || 0), 0), [servedOrders])
  const pendingTotal = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready').reduce((sum, o) => sum + (o.total || 0), 0),
    [orders],
  )

  // --- 1a. Payer à l'hôtel — alerte réception ---
  const handlePayAtHotel = async () => {
    if (totalSpent <= 0) {
      toast({ title: 'Aucun montant à payer', description: 'Vous n\'avez pas de commandes servies.', variant: 'destructive' })
      return
    }
    setPaying(true)
    try {
      const locRef = location.loc === 'room' ? `Chambre ${location.ref}` : (location.label ?? location.ref)
      const res = await fetch('/api/hotel/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'reception',
          message: `Demande de paiement: ${totalSpent.toLocaleString('fr-FR')} FCFA — ${locRef}`,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('La réception a été notifiée pour votre paiement.') } catch { /* ignore */ }
        toast({ title: 'La réception a été notifiée pour votre paiement', description: `${totalSpent.toLocaleString('fr-FR')} FCFA — un membre de la réception vous contacte.` })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setPaying(false)
    }
  }

  // --- 1a. Télécharger facture PDF ---
  const handleDownloadInvoice = () => {
    if (servedOrders.length === 0) {
      toast({ title: 'Aucune facture à générer', description: 'Vous n\'avez pas encore de commandes servies.', variant: 'destructive' })
      return
    }
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      const W = 210
      const locRef = location.loc === 'room' ? `Chambre ${location.ref}` : (location.label ?? location.ref)
      const now = new Date()

      // En-tête
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(22)
      doc.setTextColor(168, 85, 247) // violet premium
      doc.text('FACTURE — Récapitulatif de séjour', W / 2, 24, { align: 'center' })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(11)
      doc.setTextColor(60, 60, 60)
      doc.text(`Émise le : ${now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, W / 2, 33, { align: 'center' })
      doc.text(`Emplacement : ${locRef}`, W / 2, 39, { align: 'center' })
      if (location.guestName) {
        doc.text(`Client : ${location.guestName}`, W / 2, 45, { align: 'center' })
      }

      // Tableau des commandes
      let y = 58
      doc.setDrawColor(168, 85, 247)
      doc.setLineWidth(0.4)
      doc.setFillColor(245, 240, 252)
      doc.rect(14, y - 6, W - 28, 9, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(45, 27, 78)
      doc.text('Réf', 18, y)
      doc.text('Date', 60, y)
      doc.text('Lieu', 100, y)
      doc.text('Statut', 130, y)
      doc.text('Montant', W - 18, y, { align: 'right' })
      y += 8

      doc.setFont('helvetica', 'normal')
      doc.setTextColor(40, 40, 40)
      for (const o of servedOrders) {
        if (y > 270) {
          doc.addPage()
          y = 20
        }
        doc.text(String(o.orderRef ?? '').slice(0, 16), 18, y)
        doc.text(new Date(o.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), 60, y)
        const li = LOC_INFO[o.loc ?? 'room'] ?? { label: o.loc ?? '' }
        doc.text(String(li.label).slice(0, 16), 100, y)
        doc.text('Servie', 130, y)
        doc.text(`${(o.total || 0).toLocaleString('fr-FR')} FCFA`, W - 18, y, { align: 'right' })
        y += 7
      }

      // Total
      y += 4
      doc.setDrawColor(168, 85, 247)
      doc.setLineWidth(0.6)
      doc.line(14, y, W - 14, y)
      y += 8
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(14)
      doc.setTextColor(45, 27, 78)
      doc.text('TOTAL À PAYER', 18, y)
      doc.text(`${totalSpent.toLocaleString('fr-FR')} FCFA`, W - 18, y, { align: 'right' })

      // Pied
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(140, 140, 140)
      doc.text('Présentez cette facture à la réception pour régler votre séjour.', W / 2, 285, { align: 'center' })

      const safeRef = String(locRef).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()
      doc.save(`facture-${safeRef}-${now.toISOString().slice(0, 10)}.pdf`)
      toast({ title: 'Facture téléchargée', description: `${totalSpent.toLocaleString('fr-FR')} FCFA — ${servedOrders.length} commande(s)` })
    } catch {
      // Fallback : ouvrir une fenêtre d'impression
      try {
        const printWin = window.open('', '_blank')
        if (!printWin) {
          toast({ title: 'Impossible d\'ouvrir la facture', description: 'Autorisez les pop-ups ou réessayez.', variant: 'destructive' })
          return
        }
        const rows = servedOrders.map((o) => `<tr><td>${o.orderRef}</td><td>${new Date(o.createdAt).toLocaleDateString('fr-FR')}</td><td>Servie</td><td style="text-align:right">${(o.total || 0).toLocaleString('fr-FR')} FCFA</td></tr>`).join('')
        printWin.document.write(`<html><head><title>Facture</title></head><body style="font-family:sans-serif;padding:24px">
          <h1 style="color:#A855F7">Facture — Récapitulatif de séjour</h1>
          <p>Émise le ${new Date().toLocaleDateString('fr-FR')}</p>
          <p>Emplacement : ${location.loc === 'room' ? `Chambre ${location.ref}` : (location.label ?? location.ref)}</p>
          <table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%;margin-top:16px"><thead><tr><th>Réf</th><th>Date</th><th>Statut</th><th>Montant</th></tr></thead><tbody>${rows}</tbody></table>
          <h2 style="margin-top:16px;text-align:right">TOTAL : ${totalSpent.toLocaleString('fr-FR')} FCFA</h2>
          <script>window.print()</script>
        </body></html>`)
        printWin.document.close()
      } catch {
        toast({ title: 'Génération de la facture impossible', variant: 'destructive' })
      }
    }
  }

  // --- 1c. Signaler un problème sur une commande ---
  const [contestBusy, setContestBusy] = useState<Record<string, boolean>>({})
  const handleContestOrder = async (orderRef: string, orderId: string) => {
    setContestBusy((s) => ({ ...s, [orderId]: true }))
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'other',
          details: `Contestation commande ${orderRef} — client demandant à être recontacté par la réception`,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre signalement a été envoyé à la réception.') } catch { /* ignore */ }
        toast({ title: 'Signalement envoyé', description: `Réf ${json.data.request?.requestRef ?? ''} — la réception vous recontacte.` })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setContestBusy((s) => ({ ...s, [orderId]: false }))
    }
  }

  // --- 1d. Répartition des demandes par type ---
  const requestsByType = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of requests) {
      counts[r.type] = (counts[r.type] ?? 0) + 1
    }
    return counts
  }, [requests])

  const REQUEST_TYPE_META: Record<string, { emoji: string; label: string }> = {
    housekeeping: { emoji: '🧹', label: 'Ménage' },
    spa: { emoji: '💆', label: 'Spa' },
    laundry: { emoji: '🧺', label: 'Blanchisserie' },
    restaurant_booking: { emoji: '🍽️', label: 'Réservation' },
    concierge: { emoji: '🛎️', label: 'Conciergerie' },
    wakeup: { emoji: '⏰', label: 'Réveil' },
    dnd: { emoji: '🚫', label: 'DND' },
    dnd_off: { emoji: '✅', label: 'Fin DND' },
    other: { emoji: '📝', label: 'Autre' },
  }

  // Emoji + label par lieu
  const LOC_INFO: Record<string, { emoji: string; label: string }> = {
    room: { emoji: '🛏️', label: 'Chambre' },
    restaurant: { emoji: '🍽️', label: 'Restaurant' },
    pool: { emoji: '🏊', label: 'Piscine' },
    bar: { emoji: '🍹', label: 'Bar' },
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Mon séjour</h2>

      {/* Récapitulatif des dépenses */}
      {orders.length > 0 && (() => {
        return (
          <div className={cn('rounded-2xl p-4', p.card)}>
            <div className="flex items-center justify-between">
              <div>
                <p className={cn('text-[10px] font-bold uppercase tracking-wide', p.textSoft)}>Total dépensé</p>
                <p className="text-2xl font-extrabold text-[#A855F7]">{totalSpent.toLocaleString('fr-FR')} FCFA</p>
              </div>
              <div className="text-right">
                <p className={cn('text-[10px]', p.textSoft)}>{orders.length} commande{orders.length > 1 ? 's' : ''}</p>
                <p className={cn('text-[10px]', p.textSoft)}>{requests.length} demande{requests.length > 1 ? 's' : ''}</p>
              </div>
            </div>
            {pendingTotal > 0 && (
              <p className={cn('mt-2 text-[10px]', p.textSoft)}>En attente : {pendingTotal.toLocaleString('fr-FR')} FCFA</p>
            )}
            {/* 1a. Boutons Payer à l'hôtel + Télécharger facture */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={handlePayAtHotel}
                disabled={paying || totalSpent <= 0}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#C084FC] text-xs font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
              >
                {paying ? <Loader2 className="size-4 animate-spin" /> : <span>💳</span>}
                Payer à l'hôtel
              </button>
              <button
                onClick={handleDownloadInvoice}
                disabled={servedOrders.length === 0}
                className={cn('flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50', p.btnOutline)}
              >
                <FileText className="size-4" />
                Télécharger facture
              </button>
            </div>
          </div>
        )
      })()}

      {/* Sous-onglets */}
      <div className="flex gap-2">
        <button
          onClick={() => setStayTab('orders')}
          className={cn('flex-1 rounded-xl py-2.5 text-xs font-bold transition', stayTab === 'orders' ? 'bg-[#A855F7] text-white' : cn(p.cardSoft, p.textMain))}
        >
          📋 Commandes ({orders.length})
        </button>
        <button
          onClick={() => setStayTab('requests')}
          className={cn('flex-1 rounded-xl py-2.5 text-xs font-bold transition', stayTab === 'requests' ? 'bg-[#A855F7] text-white' : cn(p.cardSoft, p.textMain))}
        >
          🛎️ Demandes ({requests.length})
        </button>
      </div>

      {loading ? (
        <div className={cn('flex flex-col items-center justify-center gap-2 py-10', p.cardSoft)}>
          <Loader2 className="size-6 animate-spin text-[#A855F7]" />
          <p className={cn('text-xs', p.textSoft)}>Chargement…</p>
        </div>
      ) : stayTab === 'orders' ? (
        /* === ONGLET COMMANDES — groupées par jour + lieu === */
        orders.length === 0 ? (
          <div className={cn('flex flex-col items-center justify-center rounded-3xl py-12 text-center', p.card)}>
            <ShoppingBag className={cn('size-12 mb-3', p.textFaint)} />
            <p className={cn('text-sm font-bold', p.textMain)}>Aucune commande pour le moment</p>
            <p className={cn('mt-1 text-[11px]', p.textSoft)}>Vos commandes apparaîtront ici, groupées par jour.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {ordersByDay.map(([day, dayOrders]) => {
              // Sous-grouper par lieu dans la journée
              const byLoc: Record<string, typeof orders> = {}
              for (const o of dayOrders) {
                const lk = o.loc ?? 'room'
                if (!byLoc[lk]) byLoc[lk] = []
                byLoc[lk].push(o)
              }
              return (
                <div key={day}>
                  {/* En-tête du jour */}
                  <div className={cn('mb-2 flex items-center gap-2 rounded-xl px-3 py-2', p.cardSoft)}>
                    <CalendarCheck className="size-4 text-[#A855F7]" />
                    <p className={cn('text-xs font-bold capitalize', p.textMain)}>{day}</p>
                    <span className={cn('ml-auto text-[10px]', p.textSoft)}>
                      {dayOrders.length} commande{dayOrders.length > 1 ? 's' : ''} · {dayOrders.reduce((s, o) => s + (o.total || 0), 0).toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  {/* Commandes par lieu */}
                  {Object.entries(byLoc).map(([lk, locOrders]) => {
                    const li = LOC_INFO[lk] ?? { emoji: '📦', label: lk }
                    return (
                      <div key={lk} className="mb-2 ml-2 space-y-2">
                        <p className={cn('text-[10px] font-bold uppercase tracking-wide', p.textSoft)}>
                          {li.emoji} {li.label} · {locOrders.length}
                        </p>
                        {locOrders.map((o) => {
                          const items = parseItems(o.items)
                          const info = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#8A94B8' }
                          const isTrackerVisible = o.status !== 'served' && o.status !== 'cancelled'
                          return (
                            <div key={o.id} className={cn('overflow-hidden rounded-2xl', p.card)}>
                              <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                                <div className="min-w-0">
                                  <p className={cn('text-sm font-bold', p.textMain)}>{o.orderRef}</p>
                                  <p className={cn('text-[10px] font-semibold', p.textSoft)}>
                                    {new Date(o.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                    {o.locRef && ` · ${li.emoji} ${o.locRef}`}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white" style={{ backgroundColor: info.color }}>
                                  {info.label}
                                </span>
                              </div>
                              {isTrackerVisible && (
                                <OrderTracker status={o.status} createdAt={o.createdAt} p={p} />
                              )}
                              <div className={cn('space-y-1 px-4 pb-3', p.divider)}>
                                {items.map((it, i) => (
                                  <div key={i} className="flex items-center gap-2">
                                    <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-[#A855F7]/20 text-[10px] font-bold text-[#A855F7]">
                                      {it.qty}
                                    </span>
                                    <span className={cn('flex-1 text-xs font-medium', p.textMain)}>{it.name}</span>
                                  </div>
                                ))}
                                {o.notes && (
                                  <p className="rounded-md bg-[#F87171]/10 px-2 py-1 text-[10px] font-bold text-[#F87171]">
                                    {o.notes}
                                  </p>
                                )}
                                <div className="flex items-center justify-between pt-1">
                                  <span className={cn('text-[10px]', p.textSoft)}>{o.paymentMode === 'room' ? 'Sur la chambre' : 'Sur place'}</span>
                                  <span className={cn('text-sm font-bold', p.textMain)}>{(o.total || 0).toLocaleString('fr-FR')} FCFA</span>
                                </div>
                              </div>
                              {/* 1c. Bouton Signaler un problème */}
                              <div className={cn('border-t px-4 py-2', p.divider)}>
                                <button
                                  onClick={() => handleContestOrder(o.orderRef, o.id)}
                                  disabled={contestBusy[o.id]}
                                  className={cn('flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition active:scale-[0.99]', p.cardSoft, p.textSoft, 'hover:text-[#F87171]')}
                                >
                                  {contestBusy[o.id] ? <Loader2 className="size-3.5 animate-spin" /> : <AlertTriangle className="size-3.5" />}
                                  Signaler un problème
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )
      ) : (
        /* === ONGLET DEMANDES === */
        requests.length === 0 ? (
          <div className={cn('flex flex-col items-center justify-center rounded-3xl py-12 text-center', p.card)}>
            <BellRing className={cn('size-12 mb-3', p.textFaint)} />
            <p className={cn('text-sm font-bold', p.textMain)}>Aucune demande pour le moment</p>
            <p className={cn('mt-1 text-[11px]', p.textSoft)}>Vos demandes (ménage, spa, départ...) apparaîtront ici.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* 1d. Répartition des demandes par type */}
            <div className={cn('rounded-2xl p-3', p.card)}>
              <p className={cn('mb-2 text-[10px] font-bold uppercase tracking-wide', p.textSoft)}>Répartition par type</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(requestsByType).map(([type, count]) => {
                  const meta = REQUEST_TYPE_META[type] ?? { emoji: '📝', label: type }
                  return (
                    <span
                      key={type}
                      className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold', p.chip)}
                    >
                      <span>{meta.emoji}</span>
                      <span>{meta.label}</span>
                      <span className={cn('ml-0.5 rounded-full bg-[#A855F7] px-1.5 text-[9px] text-white')}>{count}</span>
                    </span>
                  )
                })}
              </div>
            </div>
            {/* Liste des demandes */}
            <div className="space-y-2">
              {requests.map((r) => {
                const info = REQUEST_STATUS_INFO[r.status] ?? { label: r.status, color: '#8A94B8' }
                return (
                  <div key={r.id} className={cn('rounded-2xl px-4 py-3', p.card)}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className={cn('text-sm font-bold', p.textMain)}>
                          {REQUEST_TYPE_LABELS[r.type] ?? r.type}
                          {r.preferredTime && <span className={cn(' ml-2 text-[10px] font-semibold', p.textSoft)}>· {r.preferredTime}</span>}
                        </p>
                        <p className={cn('text-[10px] font-semibold', p.textSoft)}>
                          {r.requestRef} · {new Date(r.createdAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white" style={{ backgroundColor: info.color }}>
                        {info.label}
                      </span>
                    </div>
                    {r.details && <p className={cn('mt-2 text-[11px]', p.textSoft)}>{r.details}</p>}
                  </div>
                )
              })}
            </div>
          </div>
        )
      )}
    </div>
  )
}

// ============================================================
// Incident Report — cartes avec VRAIES PHOTOS
// ============================================================

// ============================================================
// LostItemView — « Objets perdus » — déclaration client via QR
// ------------------------------------------------------------
// Le voyageur déclare un objet égaré (objet*, description, lieu,
// nom + contact pré-remplis depuis l'emplacement). La réception
// reçoit la déclaration dans l'onglet « Objets perdus / trouvés »
// avec badge visuel. Côté client : notification visuelle verte de
// confirmation + toast + voix, et liste « Mes déclarations » avec
// statut (À résoudre / Retrouvé & restitué).
// ============================================================

type GuestLostItem = {
  id: string
  itemName: string
  description: string | null
  location: string | null
  status: string
  createdAt: string
}

const GUEST_LOST_STATUS_INFO: Record<string, { label: string; cls: string }> = {
  open: { label: 'Recherche en cours', cls: 'bg-[#F59E0B]/15 text-[#D97706]' },
  returned: { label: 'Retrouvé & restitué', cls: 'bg-[#059669]/15 text-[#059669]' },
  discarded: { label: 'Clôturé', cls: 'bg-[#1A1A1A]/10 text-[#1A1A1A]/50' },
}

function LostItemView({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { p } = useContext(HotelThemeCtx)
  const { toast } = useToast()

  // --- Catalogues (catégories + lieux + dates) ---
  const CATEGORIES: Array<{ id: string; emoji: string; label: string }> = [
    { id: 'electronique', emoji: '📱', label: 'Électronique' },
    { id: 'vetement', emoji: '👕', label: 'Vêtement' },
    { id: 'document', emoji: '📄', label: 'Document' },
    { id: 'bijou', emoji: '💍', label: 'Bijou' },
    { id: 'cles', emoji: '🔑', label: 'Clés' },
    { id: 'sac', emoji: '👜', label: 'Sac' },
    { id: 'autre', emoji: '📦', label: 'Autre' },
  ]

  const roomLabel = location.loc === 'room' ? `Chambre ${location.ref}` : (location.label ?? location.ref)
  const LOCATIONS: Array<{ id: string; emoji: string; label: string }> = [
    { id: 'room', emoji: '🛏️', label: roomLabel },
    { id: 'pool', emoji: '🏊', label: 'Piscine' },
    { id: 'restaurant', emoji: '🍽️', label: 'Restaurant' },
    { id: 'parking', emoji: '🚗', label: 'Parking' },
    { id: 'reception', emoji: '🛎️', label: 'Réception' },
  ]

  const DATES: Array<{ id: string; label: string }> = [
    { id: 'today', label: "Aujourd'hui" },
    { id: 'yesterday', label: 'Hier' },
    { id: 'week', label: 'Cette semaine' },
  ]

  // --- État du formulaire ---
  const [category, setCategory] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [locId, setLocId] = useState<string>(location.loc === 'room' ? 'room' : 'reception')
  const [dateId, setDateId] = useState<string>('today')
  const [sending, setSending] = useState(false)
  const [sentItem, setSentItem] = useState<GuestLostItem | null>(null)
  const [mine, setMine] = useState<GuestLostItem[]>([])
  const [loadingMine, setLoadingMine] = useState(true)
  const fileCameraRef = useRef<HTMLInputElement>(null)
  const fileGalleryRef = useRef<HTMLInputElement>(null)

  const fetchMine = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/lostfound?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setMine(json.data.items ?? [])
    } catch { /* ignore */ }
    setLoadingMine(false)
  }, [qrToken])

  useEffect(() => {
    fetchMine()
  }, [fetchMine])

  // --- Upload photo (caméra ou galerie) ---
  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop volumineuse', description: 'Max 8 Mo.', variant: 'destructive' })
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('qrToken', qrToken)
      const upRes = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const upJson = await upRes.json()
      if (upJson?.ok && upJson.data?.url) {
        setPhotoUrl(upJson.data.url)
        toast({ title: 'Photo ajoutée', description: 'Votre image a été jointe à la déclaration.' })
      } else {
        toast({ title: 'Upload impossible', description: upJson?.error ?? 'Réessayez.', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Upload impossible.', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async () => {
    if (!category) {
      toast({ title: 'Sélectionnez une catégorie', description: 'Choisissez le type d\'objet égaré.', variant: 'destructive' })
      return
    }
    if (!description.trim()) {
      toast({ title: 'Description requise', description: 'Décrivez l\'objet pour faciliter la recherche.', variant: 'destructive' })
      return
    }
    const catLabel = CATEGORIES.find((c) => c.id === category)?.label ?? 'Objet'
    const locLabel = LOCATIONS.find((l) => l.id === locId)?.label ?? roomLabel
    const dateLabel = DATES.find((d) => d.id === dateId)?.label ?? "Aujourd'hui"

    setSending(true)
    try {
      const res = await fetch('/api/hotel/lostfound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          kind: 'lost',
          itemName: `${catLabel} — ${description.trim()}`,
          description: `${description.trim()} (Vu ${dateLabel})`,
          location: locLabel,
          guestName: location.guestName ?? undefined,
          contact: location.guestPhone ?? undefined,
          photoUrl: photoUrl ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        const item = json.data.item as GuestLostItem
        setSentItem(item)
        // Reset form
        setCategory(null)
        setDescription('')
        setPhotoUrl(null)
        setDateId('today')
        try { parler('Votre déclaration a été transmise à la réception. Nous revenons vers vous rapidement.') } catch { /* ignore */ }
        toast({ title: 'Déclaration transmise', description: 'La réception a été notifiée.' })
        fetchMine()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>

      {/* Héro — image + titre */}
      <div className="relative overflow-hidden rounded-[28px] shadow-md ring-1 ring-black/5">
        <SmartImg sources={roomCardImageSources('lostfound')} alt="Objets perdus" className="aspect-[4/3] w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4">
          <p className="text-lg font-extrabold text-white drop-shadow-lg">Objets perdus</p>
          <p className="mt-0.5 text-[11px] font-medium text-white/85">Déclarez un objet égaré — la réception s&apos;occupe du reste</p>
        </div>
      </div>

      {/* NOTIFICATION VISUELLE — confirmation de déclaration */}
      {sentItem && (
        <div className="flex items-start gap-3 rounded-3xl bg-gradient-to-r from-[#A855F7] to-[#C084FC] p-4 text-white shadow-lg" role="status">
          <span className="mt-0.5 flex size-10 shrink-0 animate-pulse items-center justify-center rounded-full bg-white/20">
            <CheckCircle2 className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold">Déclaration transmise à la réception</p>
            <p className="mt-0.5 text-xs leading-snug text-white/90">
              « {sentItem.itemName} » — l&apos;équipe recherche votre objet et vous contactera{sentItem.location ? ` (${sentItem.location})` : ''}.
            </p>
          </div>
          <button
            onClick={() => setSentItem(null)}
            className="shrink-0 rounded-full p-1 transition hover:bg-white/20"
            aria-label="Fermer la notification"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Formulaire de déclaration — refactor UX : catégories + photo + boutons */}
      <div className={cn('space-y-4 rounded-3xl p-4', p.card)}>
        <p className={cn('text-sm font-bold', p.textMain)}>Déclarer un objet perdu</p>

        {/* Catégories — grille 3 colonnes */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Catégorie *</label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={cn(
                  'flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 text-center text-[11px] font-bold transition active:scale-[0.97]',
                  category === c.id
                    ? 'border-[#A855F7] bg-[#A855F7]/15 ' + p.textMain
                    : cn(p.cardSoft, p.textSoft, 'hover:' + p.textMain),
                )}
                aria-pressed={category === c.id}
              >
                <span className="text-xl">{c.emoji}</span>
                <span className="leading-tight">{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Description — input simple */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Description *</label>
          <Input
            className={cn('mt-1.5 h-12', p.input)}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Chargeur iPhone blanc avec câble..."
            aria-label="Description de l'objet"
          />
        </div>

        {/* Photo — boutons caméra + galerie */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textSoft)}>Photo (optionnel)</label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileCameraRef.current?.click()}
              disabled={uploading}
              className={cn('flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-50', p.cardSoft, p.textMain)}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              Prendre une photo
            </button>
            <button
              type="button"
              onClick={() => fileGalleryRef.current?.click()}
              disabled={uploading}
              className={cn('flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-50', p.cardSoft, p.textMain)}
            >
              <ImagePlus className="size-4" />
              Galerie
            </button>
          </div>
          {/* Hidden file inputs — caméra = capture="environment" */}
          <input
            ref={fileCameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
          />
          <input
            ref={fileGalleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
          />
          {/* Aperçu de la photo */}
          {photoUrl && (
            <div className="relative mt-2 inline-block">
              <img src={photoUrl} alt="Aperçu de l'objet" className="h-24 w-24 rounded-xl object-cover ring-1 ring-[#A855F7]/30" />
              <button
                type="button"
                onClick={() => setPhotoUrl(null)}
                className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-[#F87171] text-white shadow-md"
                aria-label="Retirer la photo"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Lieu — boutons (pré-sélection Chambre si room) */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Lieu présumé *</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {LOCATIONS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLocId(l.id)}
                className={cn(
                  'flex h-12 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-bold transition active:scale-[0.98]',
                  locId === l.id
                    ? 'border-[#A855F7] bg-[#A855F7]/15 ' + p.textMain
                    : cn(p.cardSoft, p.textSoft),
                )}
                aria-pressed={locId === l.id}
              >
                <span>{l.emoji}</span>
                <span>{l.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Date — boutons */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Date de la perte *</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {DATES.map((d) => (
              <button
                key={d.id}
                onClick={() => setDateId(d.id)}
                className={cn(
                  'flex h-12 items-center rounded-xl border-2 px-4 text-xs font-bold transition active:scale-[0.98]',
                  dateId === d.id
                    ? 'border-[#A855F7] bg-[#A855F7]/15 ' + p.textMain
                    : cn(p.cardSoft, p.textSoft),
                )}
                aria-pressed={dateId === d.id}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Submit */}
        <Button
          onClick={handleSubmit}
          disabled={sending || uploading}
          className="h-12 w-full bg-gradient-to-r from-[#A855F7] to-[#C084FC] text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-[0.99]"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />}
          Déclarer l'objet perdu
        </Button>
        <p className={cn('text-center text-[10px] font-medium', p.textSoft)}>
          La réception est notifiée immédiatement.
        </p>
      </div>

      {/* Mes déclarations */}
      {mine.length > 0 && (
        <div className="space-y-2">
          <p className={cn('text-sm font-bold', p.textMain)}>Mes déclarations</p>
          {mine.map((it) => {
            const st = GUEST_LOST_STATUS_INFO[it.status] ?? GUEST_LOST_STATUS_INFO.open
            return (
              <div key={it.id} className={cn('rounded-2xl p-3', p.cardSoft)}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn('min-w-0 flex-1 truncate text-sm font-bold', p.textMain)}>{it.itemName}</p>
                  <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-extrabold', st.cls)}>{st.label}</span>
                </div>
                <p className={cn('mt-0.5 text-[10px]', p.textSoft)}>
                  Déclaré le {new Date(it.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                  {it.location ? ` · ${it.location}` : ''}
                </p>
              </div>
            )
          })}
        </div>
      )}
      {loadingMine && (
        <p className={cn('text-center text-xs', p.textSoft)}>Chargement de vos déclarations…</p>
      )}
    </div>
  )
}

function IncidentReport({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [type, setType] = useState<string | null>(null)
  const [subcategory, setSubcategory] = useState<string | null>(null)
  const [urgency, setUrgency] = useState<'low' | 'medium' | 'high' | null>(null)
  const [description, setDescription] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [incidentRef, setIncidentRef] = useState<string | null>(null)
  const filePhotoRef = useRef<HTMLInputElement>(null)

  // --- Sous-catégories par type ---
  const SUBCATEGORIES: Record<string, Array<{ id: string; emoji: string; label: string }>> = {
    maintenance: [
      { id: 'clim', emoji: '❄️', label: 'Clim en panne' },
      { id: 'tv', emoji: '📺', label: 'TV ne marche pas' },
      { id: 'fuite', emoji: '💧', label: 'Fuite d\'eau' },
      { id: 'porte', emoji: '🚪', label: 'Porte bloquée' },
      { id: 'ampoule', emoji: '💡', label: 'Ampoule grillée' },
      { id: 'autre_maint', emoji: '🔧', label: 'Autre' },
    ],
    cleanliness: [
      { id: 'wc', emoji: '🚽', label: 'WC sale' },
      { id: 'draps', emoji: '🛏️', label: 'Draps sales' },
      { id: 'produits', emoji: '🧴', label: 'Produits manquants' },
      { id: 'poubelle', emoji: '🗑️', label: 'Poubelle pleine' },
      { id: 'autre_clean', emoji: '🧹', label: 'Autre' },
    ],
    noise: [
      { id: 'voisin', emoji: '🎵', label: 'Voisin bruyant' },
      { id: 'travaux', emoji: '🔧', label: 'Travaux' },
      { id: 'evenement', emoji: '🎉', label: 'Événement' },
      { id: 'autre_noise', emoji: '🔊', label: 'Autre' },
    ],
    safety: [
      { id: 'porte_ferme', emoji: '🔒', label: 'Porte ne ferme pas' },
      { id: 'intrusion', emoji: '🚨', label: 'Intrusion' },
      { id: 'securite_pers', emoji: '📍', label: 'Sécurité personne' },
      { id: 'autre_safety', emoji: '⚠️', label: 'Autre' },
    ],
    other: [],
  }

  const URGENCIES: Array<{ id: 'low' | 'medium' | 'high'; emoji: string; label: string; ring: string; bg: string }> = [
    { id: 'low', emoji: '🟢', label: 'Faible', ring: 'border-[#10B981]', bg: 'bg-[#10B981]/15' },
    { id: 'medium', emoji: '🟡', label: 'Moyen', ring: 'border-[#F59E0B]', bg: 'bg-[#F59E0B]/15' },
    { id: 'high', emoji: '🔴', label: 'Urgent', ring: 'border-[#F87171]', bg: 'bg-[#F87171]/15' },
  ]

  const URGENCY_LABEL_MAP: Record<string, string> = {
    low: 'Faible',
    medium: 'Moyenne',
    high: 'Élevée',
  }

  // Réinitialise la sous-catégorie quand on change de type
  const selectType = (t: string) => {
    setType(t)
    setSubcategory(null)
    try { parler(`Vous signalez ${INCIDENT_TYPES.find((it) => it.id === t)?.label ?? ''}`) } catch { /* ignore */ }
  }

  // --- Upload photo ---
  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop volumineuse', description: 'Max 8 Mo.', variant: 'destructive' })
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('qrToken', qrToken)
      const upRes = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const upJson = await upRes.json()
      if (upJson?.ok && upJson.data?.url) {
        setPhotoUrl(upJson.data.url)
        toast({ title: 'Photo ajoutée', description: 'Votre image a été jointe au signalement.' })
      } else {
        toast({ title: 'Upload impossible', description: upJson?.error ?? 'Réessayez.', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', description: 'Upload impossible.', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  // --- Submit ---
  const handleSubmit = async () => {
    if (!type) return
    // Pour 'other', description obligatoire ; sinon sous-catégorie obligatoire
    if (type === 'other' && !description.trim()) {
      toast({ title: 'Description requise', description: 'Décrivez votre signalement.', variant: 'destructive' })
      return
    }
    if (type !== 'other' && !subcategory) {
      toast({ title: 'Sélectionnez une sous-catégorie', description: 'Précisez la nature du problème.', variant: 'destructive' })
      return
    }

    // Compilation de la description
    const parts: string[] = []
    if (urgency) parts.push(`[Urgence: ${URGENCY_LABEL_MAP[urgency]}]`)
    if (subcategory) parts.push(`Sous-catégorie: ${subcategory}`)
    if (description.trim()) parts.push(description.trim())
    if (photoUrl) parts.push(`Photo: ${photoUrl}`)
    const compiledDesc = parts.join(' · ')

    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type,
          description: compiledDesc || undefined,
          photoUrl: photoUrl ?? undefined,
          guestName: location.guestName ?? undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        const ref = json.data.incident?.incidentRef ?? ''
        setIncidentRef(ref)
        try { parler("Votre signalement a été envoyé. Un technicien va vous contacter sous 15 minutes.") } catch { /* ignore */ }
        toast({ title: 'Signalement envoyé', description: `Réf ${ref}` })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  // --- Écran de succès ---
  if (incidentRef) {
    return (
      <div className="space-y-4">
        <div className={cn('rounded-3xl p-6 shadow-md', p.card)}>
          <div className="text-center space-y-4">
            <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-[#10B981]/15">
              <CheckCircle2 className="size-10 text-[#10B981]" />
            </div>
            <h2 className={cn('text-xl font-bold', p.textMain)}>Signalement envoyé !</h2>
            <p className={cn('text-sm', p.textSoft)}>
              Un technicien va vous contacter sous 15 minutes.
            </p>
            <p className={cn('text-xs font-mono', p.textSoft)}>N° de suivi : {incidentRef}</p>
            <Button onClick={onBack} className={cn('w-full py-5', p.btnTurquoise)}>
              <Home className="size-5" /> Retour à l&apos;accueil
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const subcats = type ? SUBCATEGORIES[type] ?? [] : []
  const showDescription = type === 'other' || subcats.length === 0 || !!subcategory

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold text-[#F87171]')}>Signalement</h2>
      <div className={cn('space-y-4 rounded-3xl p-4', p.card)}>
        {/* Type — cartes existantes */}
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Type de problème</label>
          <div className="mt-2 space-y-4">
            {INCIDENT_TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => selectType(t.id)}
                className={cn(
                  'group relative block w-full overflow-hidden rounded-[28px] text-left shadow-md transition active:scale-[0.99]',
                  type === t.id ? 'ring-2 ring-[#F87171]' : 'ring-1 ring-black/5',
                )}
                aria-pressed={type === t.id}
              >
                <SmartImg
                  sources={incidentImageSources(t.id)}
                  alt={t.label}
                  className="h-36 w-full"
                  imgClassName="transition duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                  <p className="text-base font-extrabold leading-tight text-white drop-shadow-lg">{t.label}</p>
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-full shadow-lg transition',
                      type === t.id ? 'bg-[#F87171] text-white' : 'bg-white text-[#0C1F17]',
                    )}
                  >
                    {type === t.id ? <Check className="size-5" /> : <ArrowRight className="size-5" />}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Sous-catégories — boutons (sauf 'other') */}
        {type && subcats.length > 0 && (
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Précision *</label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {subcats.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSubcategory(s.label)}
                  className={cn(
                    'flex h-12 items-center gap-1.5 rounded-xl border-2 px-3 text-left text-xs font-bold transition active:scale-[0.98]',
                    subcategory === s.label
                      ? cn('border-[#F87171] ' + s.bg, p.textMain)
                      : cn(p.cardSoft, p.textSoft),
                  )}
                  aria-pressed={subcategory === s.label}
                >
                  <span className="text-base">{s.emoji}</span>
                  <span className="leading-tight">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Niveau d'urgence — 3 boutons colorés */}
        {type && (
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Niveau d&apos;urgence</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {URGENCIES.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setUrgency(u.id)}
                  className={cn(
                    'flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl border-2 text-[11px] font-bold transition active:scale-[0.98]',
                    urgency === u.id
                      ? cn(u.ring + ' ' + u.bg, p.textMain)
                      : cn(p.cardSoft, p.textSoft),
                  )}
                  aria-pressed={urgency === u.id}
                >
                  <span className="text-base">{u.emoji}</span>
                  <span>{u.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Photo — bouton upload */}
        {type && (
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textSoft)}>Photo (optionnel)</label>
            <button
              type="button"
              onClick={() => filePhotoRef.current?.click()}
              disabled={uploading}
              className={cn('mt-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-50', p.cardSoft, p.textMain)}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              {photoUrl ? 'Changer la photo' : 'Ajouter une photo'}
            </button>
            <input
              ref={filePhotoRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
            />
            {photoUrl && (
              <div className="relative mt-2 inline-block">
                <img src={photoUrl} alt="Aperçu du signalement" className="h-24 w-24 rounded-xl object-cover ring-1 ring-[#F87171]/30" />
                <button
                  type="button"
                  onClick={() => setPhotoUrl(null)}
                  className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-[#F87171] text-white shadow-md"
                  aria-label="Retirer la photo"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Description — optionnelle si sous-catégorie, obligatoire si 'other' */}
        {type && showDescription && (
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>
              Description {type === 'other' ? '*' : '(optionnel)'}
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onFocus={() => { try { parler('Décrivez le problème.') } catch { /* ignore */ } }}
              className={cn('mt-1', p.input)}
              placeholder="Décrivez le problème..."
              rows={3}
            />
          </div>
        )}
      </div>
      <Button
        onClick={handleSubmit}
        disabled={submitting || !type || uploading || (type !== 'other' && !subcategory) || (type === 'other' && !description.trim())}
        className="w-full bg-[#F87171] py-5 text-white hover:bg-[#DC2626]"
      >
        {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        Envoyer le signalement
      </Button>
    </div>
  )
}

// ============================================================
// Feedback Form — Boucle Qualité avant le départ
// ------------------------------------------------------------
// Note globale + 4 critères (Accueil, Propreté, Chambre,
// Restauration). Note élevée (>= 4) → invitation Google Avis
// (protège l'e-réputation). Note basse (<= 3) → formulaire
// PRIVÉ transmis directement à la direction (option rappel),
// pour détecter l'insatisfaction avant qu'elle ne devienne un
// avis public négatif.
// ============================================================

const QUALITY_CRITERIA: Array<{ id: string; label: string }> = [
  { id: 'accueil', label: 'Accueil' },
  { id: 'proprete', label: 'Propreté' },
  { id: 'chambre', label: 'Chambre' },
  { id: 'restauration', label: 'Restauration' },
]

function FeedbackForm({ qrToken, location, config, onBack }: {
  qrToken: string
  location: HotelLocationInfo
  config: HotelConfig
  onBack: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [stars, setStars] = useState(0)
  // Boucle Qualité — notes par critère (optionnel)
  const [criteria, setCriteria] = useState<Record<string, number>>({})
  const [comment, setComment] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [guestPhone, setGuestPhone] = useState(location.guestPhone ?? '')
  const [callbackRequested, setCallbackRequested] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleRedirect, setGoogleRedirect] = useState(false)
  const [privateSent, setPrivateSent] = useState(false)
  const [lowScore, setLowScore] = useState(0)

  const setCrit = (id: string, v: number) => {
    setCriteria((prev) => ({ ...prev, [id]: v }))
    try { parler(`Critère ${QUALITY_CRITERIA.find((c) => c.id === id)?.label ?? ''} : ${v} étoile${v > 1 ? 's' : ''}.`) } catch { /* ignore */ }
  }

  const handleSubmit = async () => {
    if (stars === 0) {
      toast({ title: 'Note requise', description: 'Sélectionnez 1 à 5 étoiles.' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          stars,
          categoryRatings: Object.keys(criteria).length > 0 ? criteria : undefined,
          comment: comment.trim() || undefined,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          callbackRequested: stars <= 3 && callbackRequested,
          roomNumber: location.loc === 'room' ? location.ref : undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        if (stars >= 4 && config.googleReviewUrl) {
          setGoogleRedirect(true)
          try { parler('Merci pour votre avis. Vous pouvez maintenant laisser un avis public sur Google.') } catch { /* ignore */ }
        } else {
          setLowScore(stars)
          setPrivateSent(true)
          try {
            parler('Merci pour votre retour. Votre message a été transmis directement à la direction, qui va vous répondre très vite.')
          } catch { /* ignore */ }
        }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  // Note élevée → invitation Google Avis (e-réputation)
  if (googleRedirect && config.googleReviewUrl) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-[#059669] to-[#047857] p-6 text-center text-white shadow-lg">
          <Star className="mx-auto size-12 fill-white" />
          <p className="mt-3 text-sm font-bold">Merci pour votre avis positif !</p>
          <p className="mt-1 text-xs text-white/80">Votre note nous encourage. Partagez votre expérience sur Google Avis pour aider d'autres voyageurs.</p>
        </div>
        <a
          href={config.googleReviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4285F4] py-4 text-sm font-bold text-white"
        >
          <Star className="size-5" /> Laisser un avis Google
        </a>
        <Button variant="outline" className={cn('w-full', p.btnOutline)} onClick={onBack}>Plus tard</Button>
      </div>
    )
  }

  // Note basse → confirmation PRIVÉE (direction), jamais publique
  if (privateSent) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-[#1D2B64] to-[#2F3EA8] p-6 text-center text-white shadow-lg">
          <ShieldCheck className="mx-auto size-12" />
          <p className="mt-3 text-sm font-bold">Merci — votre retour est en privé, uniquement pour la direction</p>
          <p className="mt-1 text-xs text-white/80">
            {lowScore <= 3
              ? 'Votre message a été transmis directement à la direction de l\u2019hôtel, sans passer par les avis publics. '
              : ''}
            Nous vous rappelons très vite{callbackRequested ? ' (vous avez demandé un rappel)' : ''} — votre séjour doit se terminer sur une note parfaite.
          </p>
        </div>
        <Button variant="outline" className={cn('w-full', p.btnOutline)} onClick={onBack}>Retour à l&apos;accueil</Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Noter mon séjour</h2>
      <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
        <div className="text-center">
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Votre note</label>
          <div className="mt-2 flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                onClick={() => { setStars(s); try { parler(`${s} étoile${s > 1 ? 's' : ''}`) } catch { /* ignore */ } }}
              >
                <Star className={cn('size-8 transition', s <= stars ? 'fill-[#F59E0B] text-[#F59E0B]' : p.textFaint)} />
              </button>
            ))}
          </div>
          {stars > 0 && stars < 4 && (
            <p className="mt-1.5 text-[10px] font-medium text-[#F59E0B]">
              Un souci ? Dites-nous tout : votre message reste privé et va directement à la direction.
            </p>
          )}
        </div>

        {/* Boucle Qualité — 4 critères rapides */}
        <div className={cn('rounded-2xl p-3', p.cardSoft)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Détaillez votre expérience (optionnel)</label>
          <div className="mt-2 space-y-1.5">
            {QUALITY_CRITERIA.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2">
                <span className={cn('text-[11px] font-semibold', p.textMain)}>{c.label}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      onClick={() => setCrit(c.id, s)}
                      aria-label={`${c.label} ${s} étoiles`}
                    >
                      <Star className={cn('size-4 transition', s <= (criteria[c.id] ?? 0) ? 'fill-[#F59E0B] text-[#F59E0B]' : p.textFaint)} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Commentaire (optionnel)</label>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} onFocus={() => { try { parler('Laissez un commentaire.') } catch { /* ignore */ } }}
            className={cn('mt-1', p.input)} placeholder="Votre expérience..." rows={3} />
        </div>

        {/* Note basse : rappel privé par la direction */}
        {stars > 0 && stars < 4 && (
          <label className={cn('flex cursor-pointer items-start gap-2 rounded-2xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2.5')}>
            <input
              type="checkbox"
              checked={callbackRequested}
              onChange={(e) => setCallbackRequested(e.target.checked)}
              className="mt-0.5 size-4 accent-[#F59E0B]"
            />
            <span className="text-[11px] font-semibold leading-snug text-[#B45309]">
              Je souhaite être rappelé(e) par la direction — sans avis public, en toute discrétion
            </span>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom (optionnel)</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
              className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Tél. (rappel)</label>
            <input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)}
              className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Pour vous rappeler" />
          </div>
        </div>
      </div>
      <Button onClick={handleSubmit} disabled={submitting || stars === 0} className={cn('w-full py-5', p.btnTurquoise)}>
        {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        Envoyer mon avis
      </Button>
    </div>
  )
}

// ============================================================
// Tourism View — cartes avec VRAIES PHOTOS des lieux
// ============================================================

function TourismView({ qrToken, config, onBack }: { qrToken: string; config: HotelConfig; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [places, setPlaces] = useState<Array<{ id: string; name: string; category: string; description: string | null; distance: string | null; walkingTime: string | null; lat: number | null; lng: number | null; rating: number; reviewsCount: number; isFeatured: boolean; isPartner?: boolean; partnerPerk?: string | null; partnerType?: string | null; partnerUrl?: string | null }>>([])
  const [loading, setLoading] = useState(true)
  // Filtres : distance max + temps disponible + partenaires uniquement
  const [maxKm, setMaxKm] = useState<0 | 2 | 5>(0)
  const [timeAvail, setTimeAvail] = useState<'any' | '1h' | 'half' | 'day'>('any')
  const [partnerOnly, setPartnerOnly] = useState(false)
  // Favoris — cœur blanc sur les grandes cartes premium (style maquette)
  const [favs, setFavs] = useState<Set<string>>(new Set())
  const toggleFav = (id: string) => {
    setFavs((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }
  // Demande réservation / devis partenaire
  const [quoteFor, setQuoteFor] = useState<{ id: string; name: string; perk: string | null } | null>(null)
  const [quoteNote, setQuoteNote] = useState('')
  const [quoteDate, setQuoteDate] = useState('')
  const [quoteTime, setQuoteTime] = useState('')
  const [quotePeople, setQuotePeople] = useState(2)
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [quoteDone, setQuoteDone] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/hotel/tourism?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => { if (json?.ok) setPlaces(json.data.places ?? []) })
      .finally(() => setLoading(false))
  }, [qrToken])

  const whatsappDigits = config.whatsapp?.replace(/[^\d]/g, '') ?? ''
  const taxiHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(`Bonjour ${config.name} ! Je souhaite réserver un taxi pour visiter la ville depuis votre hôtel.`)}`
    : `tel:${config.conciergePhone ?? config.phone ?? ''}`

  /** Parse "500m" / "2km" / "2 km" → kilomètres. */
  const parseKm = (d: string | null): number | null => {
    if (!d) return null
    const m = d.toLowerCase().match(/([\d.,]+)\s*(km|m)\b/)
    if (!m) return null
    const v = parseFloat(m[1].replace(',', '.'))
    if (!Number.isFinite(v)) return null
    return m[2] === 'm' ? v / 1000 : v
  }
  /** Parse "15 min" / "1h" → minutes. */
  const parseWalkMin = (d: string | null): number | null => {
    if (!d) return null
    const m = d.toLowerCase().match(/(\d+)\s*(min|h)\b/)
    if (!m) return null
    const v = parseInt(m[1], 10)
    if (!Number.isFinite(v)) return null
    return m[2] === 'h' ? v * 60 : v
  }

  const filteredPlaces = places.filter((pl) => {
    if (partnerOnly && !pl.isPartner) return false
    const km = parseKm(pl.distance)
    if (maxKm > 0 && (km === null || km > maxKm)) return false
    if (timeAvail === '1h') {
      const wt = parseWalkMin(pl.walkingTime)
      if (wt !== null ? wt > 15 : (km !== null ? km > 1.5 : false)) return false
    }
    if (timeAvail === 'half' && km !== null && km > 8) return false
    return true
  })

  // Les partenaires de l'hôtel remontent en tête de liste
  const sortedPlaces = useMemo(() => {
    const partners = filteredPlaces.filter((pl) => pl.isPartner)
    const others = filteredPlaces.filter((pl) => !pl.isPartner)
    return [...partners, ...others]
  }, [filteredPlaces])

  /** Demande réservation / devis chez un partenaire → conciergerie. */
  const submitQuote = async () => {
    if (!quoteFor) return
    setQuoteBusy(true)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'partner_booking',
          details: `Réservation / devis — ${quoteFor.name}${quoteFor.perk ? ` (avantage client : ${quoteFor.perk})` : ''}${quoteDate ? ` — date : ${quoteDate}` : ''}${quoteTime ? ` — heure : ${quoteTime}` : ''}${quotePeople ? ` — ${quotePeople} pers.` : ''}${quoteNote.trim() ? ` — ${quoteNote.trim()}` : ''}`,
          preferredTime: quoteTime || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setQuoteDone(quoteFor.name)
        setQuoteFor(null)
        setQuoteNote('')
        setQuoteDate('')
        setQuoteTime('')
        try { parler('Votre demande a été transmise à la conciergerie. Elle vous recontacte très vite.') } catch { /* ignore */ }
        toast({ title: 'Demande envoyée à la conciergerie', description: `Réf ${json.data.request?.requestRef ?? ''}` })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setQuoteBusy(false)
    }
  }

  const catColors: Record<string, string> = {
    culture: '#6B4C9A', gastronomy: '#F59E0B', shopping: '#F87171',
    nightlife: '#0D4FA5', nature: '#059669', beach: '#06B6D4', monument: '#92400E', other: '#666',
  }

  const DIST_FILTERS: Array<{ id: 0 | 2 | 5; label: string }> = [
    { id: 0, label: 'Toutes distances' },
    { id: 2, label: 'Moins de 2 km' },
    { id: 5, label: 'Moins de 5 km' },
  ]
  const TIME_FILTERS: Array<{ id: 'any' | '1h' | 'half' | 'day'; label: string }> = [
    { id: 'any', label: 'Tous' },
    { id: '1h', label: "J'ai 1h" },
    { id: 'half', label: 'Demi-journée' },
    { id: 'day', label: 'Journée' },
  ]

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      {/* Titre premium — centré, filets dorés (format maquette « Discover Stays ») */}
      <div className="flex items-center justify-center gap-3 pt-1">
        <span className="h-px w-10 bg-[#F59E0B]/70" aria-hidden />
        <h2 className="text-[11px] font-black uppercase tracking-[0.35em] text-[#B45309]">Visiter la ville</h2>
        <span className="h-px w-10 bg-[#F59E0B]/70" aria-hidden />
      </div>
      {sortedPlaces.length > 0 && (
        <p className={cn('text-center text-xs font-medium', p.textSoft)}>
          {sortedPlaces.length} lieu{sortedPlaces.length > 1 ? 'x' : ''} à découvrir autour de {config.name}
        </p>
      )}

      {/* Retour à l'hôtel — GPS + adresse + appel réception + taxi (sécurité batterie/data) */}
      <div className={cn('overflow-hidden rounded-3xl shadow-lg')}>
        <div className="relative">
          <SmartImg sources={HERO_HOTEL} alt={config.name} className="h-28 w-full" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06B6D4]/90 to-[#0891B2]/70" />
          <div className="absolute inset-0 flex items-center gap-2 px-4">
            <Navigation className="size-6 text-white" />
            <div>
              <p className="text-sm font-bold text-white">Retour à l'hôtel</p>
              <p className="text-[10px] text-white/85">{config.name}</p>
            </div>
          </div>
        </div>
        <div className="space-y-2 bg-[#0891B2] p-3">
          {config.lat && config.lng && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${config.lat},${config.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/20 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/30"
            >
              <Navigation className="size-4" /> Itinéraire GPS Google Maps
            </a>
          )}
          {/* Réserver un taxi via WhatsApp (partenaire local) ou appel réception */}
          <a
            href={taxiHref}
            target={whatsappDigits ? '_blank' : undefined}
            rel={whatsappDigits ? 'noopener noreferrer' : undefined}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2.5 text-xs font-bold text-white transition hover:brightness-105"
          >
            <CarTaxiFront className="size-4" /> Réserver un taxi {whatsappDigits ? 'via WhatsApp' : ''}
          </a>
          <a
            href={`tel:${config.conciergePhone ?? config.phone ?? ''}`}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/20 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/30"
          >
            <Phone className="size-4" /> Appeler la réception
          </a>
        </div>
      </div>

      {/* Filtres distance + temps disponible + partenaires */}
      <div className="space-y-1.5">
        {(places.some((pl) => pl.isPartner) || partnerOnly) && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setPartnerOnly(false)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                !partnerOnly ? p.chipOn : p.chip,
              )}
            >
              Tous
            </button>
            <button
              onClick={() => setPartnerOnly(true)}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                partnerOnly ? 'bg-[#2F3EA8] text-white' : 'bg-[#2F3EA8]/10 text-[#2F3EA8]',
              )}
            >
              <Handshake className="size-3" /> Partenaires de l&apos;hôtel
            </button>
          </div>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {DIST_FILTERS.map((d) => (
            <button
              key={d.id}
              onClick={() => setMaxKm(d.id)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                maxKm === d.id ? p.chipOn : p.chip,
              )}
            >
              <Navigation className="mr-1 inline size-3" /> {d.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {TIME_FILTERS.map((d) => (
            <button
              key={d.id}
              onClick={() => setTimeAvail(d.id)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                timeAvail === d.id ? p.chipOn : p.chip,
              )}
            >
              <Clock className="mr-1 inline size-3" /> {d.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#06B6D4]" /></div>
      ) : sortedPlaces.length === 0 ? (
        <p className={cn('py-8 text-center text-sm', p.textFaint)}>Aucun lieu ne correspond à ces filtres</p>
      ) : (
        /* GRANDES CARTES IMAGE une à une (style premium « Discover Stays ») */
        <div className="space-y-5">
          {sortedPlaces.map((pl) => (
            <PremiumImageCard
              key={pl.id}
              sources={tourismImageSources(pl)}
              alt={pl.name}
              badges={[
                ...(pl.isPartner ? [{ icon: Handshake, label: 'Recommandé par l\'hôtel', tone: 'navy' as PremiumBadgeTone }] : []),
                ...(pl.isPartner && pl.partnerPerk ? [{ icon: BadgePercent, label: pl.partnerPerk, tone: 'gold' as PremiumBadgeTone }] : []),
                ...(!pl.isPartner && pl.isFeatured ? [{ icon: Sparkles, label: 'Populaire', tone: 'gold' as PremiumBadgeTone }] : []),
              ]}
              urgency={pl.isFeatured ? 'Très demandé cette semaine' : null}
              favorite={favs.has(pl.id)}
              onToggleFavorite={() => toggleFav(pl.id)}
              title={pl.name}
              rating={pl.rating ?? null}
              locationLine={[pl.distance, pl.walkingTime ? `${pl.walkingTime} à pied` : null].filter(Boolean).join(' · ') || null}
              scoreStrong={pl.reviewsCount > 0 ? `${pl.reviewsCount}` : null}
              scoreRest={pl.reviewsCount > 0 ? `client${pl.reviewsCount > 1 ? 's' : ''} de l\'hôtel y ${pl.reviewsCount > 1 ? 'sont' : 'est'} allé${pl.reviewsCount > 1 ? 's' : ''}` : null}
              perks={[
                pl.category.charAt(0).toUpperCase() + pl.category.slice(1),
                ...(pl.isPartner && pl.partnerPerk ? [`Avantage : ${pl.partnerPerk}`] : []),
              ]}
              description={pl.description}
              ctaLabel={pl.isPartner ? 'Réserver' : (pl.lat && pl.lng ? 'Itinéraire' : null)}
              ctaIcon={pl.isPartner ? Send : Navigation}
              onCta={pl.isPartner
                ? () => { setQuoteFor({ id: pl.id, name: pl.name, perk: pl.partnerPerk ?? null }); setQuoteDone(null) }
                : () => { if (pl.lat && pl.lng) window.open(`https://www.google.com/maps/dir/?api=1&destination=${pl.lat},${pl.lng}`, '_blank', 'noopener,noreferrer') }}
              secondary={pl.isPartner && pl.partnerUrl
                ? [{
                    icon: ExternalLink,
                    label: 'Site du partenaire',
                    onClick: () => { if (pl.partnerUrl) window.open(pl.partnerUrl, '_blank', 'noopener,noreferrer') },
                  }]
                : undefined}
            />
          ))}
        </div>
      )}

      {/* Confirmation demande partenaire envoyée */}
      {quoteDone && (
        <div className="rounded-3xl bg-gradient-to-br from-[#2F3EA8] to-[#1D2B64] p-4 text-center text-white shadow-lg">
          <CheckCircle2 className="mx-auto size-8" />
          <p className="mt-2 text-sm font-bold">Demande envoyée pour « {quoteDone} »</p>
          <p className="mt-1 text-[11px] text-white/80">
            La conciergerie reçoit votre demande maintenant et vous recontacte très vite. Votre avantage client est indiqué à la réservation.
          </p>
        </div>
      )}

      {/* Mini-formulaire : réservation / devis partenaire */}
      {quoteFor && (
        <div className={cn('fixed inset-0 z-50 flex items-end justify-center bg-black/50 px-4 pb-6', '')} onClick={() => setQuoteFor(null)}>
          <div
            className={cn('w-full max-w-md space-y-3 rounded-3xl p-4 shadow-2xl', p.card)}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`Réservation ${quoteFor.name}`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className={cn('text-sm font-bold', p.textMain)}>{quoteFor.name}</p>
                <p className={cn('text-[10px]', p.textSoft)}>Recommandé par l&apos;hôtel{quoteFor.perk ? ` · ${quoteFor.perk}` : ''}</p>
              </div>
              <button onClick={() => setQuoteFor(null)} className={cn('rounded-full p-1.5', p.chip)} aria-label="Fermer">
                <X className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={cn('text-[10px] font-bold uppercase', p.textSoft)}>Date souhaitée</label>
                <input type="date" value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)}
                  className={cn('mt-1 w-full rounded-lg border px-2.5 py-2 text-sm', p.input)} />
              </div>
              <div>
                <label className={cn('text-[10px] font-bold uppercase', p.textSoft)}>Heure</label>
                <input type="time" value={quoteTime} onChange={(e) => setQuoteTime(e.target.value)}
                  className={cn('mt-1 w-full rounded-lg border px-2.5 py-2 text-sm', p.input)} />
              </div>
            </div>
            <div>
              <label className={cn('text-[10px] font-bold uppercase', p.textSoft)}>Personnes</label>
              <div className="mt-1 flex gap-1.5">
                {[1, 2, 3, 4, 6, 8].map((n) => (
                  <button
                    key={n}
                    onClick={() => setQuotePeople(n)}
                    className={cn('flex-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition', quotePeople === n ? 'bg-[#06B6D4] text-white' : p.chip)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <input
              value={quoteNote}
              onChange={(e) => setQuoteNote(e.target.value)}
              className={cn('w-full rounded-lg border px-3 py-2 text-sm', p.input)}
              placeholder="Précisions (optionnel)…"
            />
            <button
              onClick={submitQuote}
              disabled={quoteBusy}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2F3EA8] px-3 py-3 text-xs font-bold text-white transition hover:bg-[#3D4EC9] disabled:opacity-60"
            >
              {quoteBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Envoyer à la conciergerie
            </button>
            <p className={cn('text-center text-[9px]', p.textFaint)}>
              Votre demande est transmise à la conciergerie de l&apos;hôtel, qui organise avec le partenaire et vous répond.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// Concierge Chat
// ============================================================

function ConciergeChat({ qrToken, location, stay, refresh, onBack }: { qrToken: string; location: HotelLocationInfo; stay: StayData | null; refresh: () => Promise<void>; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [messages, setMessages] = useState<Array<{ id: string; message: string; sender: string; createdAt: string }>>([])
  const [input, setInput] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [sending, setSending] = useState(false)

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/concierge?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setMessages(json.data.messages ?? [])
    } catch { /* ignore */ }
  }, [qrToken])

  useEffect(() => {
    fetchMessages()
    const interval = setInterval(fetchMessages, 5000)
    return () => clearInterval(interval)
  }, [fetchMessages])

  const send = async () => {
    if (!input.trim()) return
    setSending(true)
    try {
      const res = await fetch('/api/hotel/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          message: input.trim(),
          guestName: guestName.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setInput('')
        fetchMessages()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-col space-y-3">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Conciergerie</h2>

      {/* Passage chambre — en direct (déplacé depuis l'accueil) */}
      {location.loc === 'room' && (
        <HousekeepingLiveCard stay={stay} qrToken={qrToken} p={p} refresh={refresh} />
      )}

      {/* Préparer mon départ (déplacé depuis l'accueil) */}
      <DepartureAssistantCard qrToken={qrToken} location={location} p={p} refresh={refresh} />

      <div className={cn('flex-1 space-y-2 overflow-y-auto rounded-3xl p-3', p.card)}>
        {messages.length === 0 ? (
          <p className={cn('py-8 text-center text-sm', p.textFaint)}>Aucun message. Écrivez à la réception !</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn('flex', m.sender === 'guest' ? 'justify-end' : 'justify-start')}>
              <div className={cn(
                'max-w-[80%] rounded-2xl px-3 py-2 text-xs',
                m.sender === 'guest' ? 'bg-[#06B6D4] text-white' : p.cardSoft,
              )}>
                <p>{m.message}</p>
                <p className="mt-1 text-[8px] opacity-60">{new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !sending) send() }}
          onFocus={() => { try { parler('Écrivez votre message à la conciergerie.') } catch { /* ignore */ } }}
          className={cn('flex-1 rounded-xl border px-3 py-2 text-sm', p.input)}
          placeholder="Votre message..."
        />
        <Button onClick={send} disabled={sending || !input.trim()} className={p.btnTurquoise}>
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

// ============================================================
// Témoignage audio — Message (texte + voix) pour le prochain client
// ------------------------------------------------------------
// Le client découvre un message laissé par le précédent client
// dans la même chambre, puis peut laisser le sien — en TEXTE
// ou en MESSAGE VOCAL (micro, MediaRecorder).
// Crée une connexion humaine entre les voyageurs.
// ============================================================

function VoiceReviewView({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [discovery, setDiscovery] = useState<{ guestName: string | null; message: string; audioUrl: string | null; mood: string; createdAt: string } | null>(null)
  // Compteur d'avis publiés pour cette chambre ("12 voyageurs ont déjà...")
  const [totalApproved, setTotalApproved] = useState(0)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [signed, setSigned] = useState(true) // Anonyme ou Signé
  const [mood, setMood] = useState('positive')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // Idées de prompts pour lancer l'enregistrement
  const VOICE_PROMPTS = [
    'Parlez-nous de votre plat préféré au restaurant de l\'hôtel…',
    'Un conseil pour le prochain voyageur qui dormira dans cette chambre ?',
    'Quel est votre endroit secret à Dakar ?',
    'Racontez votre plus beau moment de ce séjour…',
  ]

  // --- Enregistrement vocal (MediaRecorder) — max 60 secondes ---
  const MAX_RECORDING_S = 60
  const [recording, setRecording] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)

  const stopMic = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
  }

  // Compteur d'enregistrement + arrêt automatique à 60 s
  useEffect(() => {
    if (!recording) return
    const iv = setInterval(() => setRecSeconds((s) => s + 1), 1000)
    return () => clearInterval(iv)
  }, [recording])
  useEffect(() => {
    if (recording && recSeconds >= MAX_RECORDING_S) {
      stopRecording()
      toast({ title: '60 secondes atteintes', description: 'Enregistrement arrêté automatiquement.' })
    }
  }, [recSeconds, recording])

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      // Candidats larges : Chrome (webm/opus), Firefox (ogg/opus), Safari (mp4)
      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/mp4',
        'audio/aac',
      ]
      const mimeType = candidates.find((m) => {
        try { return MediaRecorder.isTypeSupported(m) } catch { return false }
      })
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      audioChunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        setAudioBlob(blob)
        setAudioPreviewUrl(URL.createObjectURL(blob))
        stopMic()
      }
      recorder.start()
      mediaRecorderRef.current = recorder
      setRecSeconds(0)
      setRecording(true)
      try { parler('Enregistrement en cours. Maximum 60 secondes. Appuyez sur arrêter quand vous avez terminé.') } catch { /* ignore */ }
    } catch {
      toast({ title: 'Micro indisponible', description: 'Autorisez le microphone pour enregistrer un message vocal.', variant: 'destructive' })
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    setRecording(false)
    try { parler('Message vocal enregistré.') } catch { /* ignore */ }
  }

  const discardAudio = () => {
    setAudioBlob(null)
    setAudioPreviewUrl(null)
  }

  // Discover existing message (texte ou vocal) du précédent client + compteur
  useEffect(() => {
    fetch(`/api/hotel/capsule?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok) {
          if (json.data?.capsule) setDiscovery(json.data.capsule)
          setTotalApproved(json.data?.totalApproved ?? 0)
        }
      })
      .finally(() => setLoading(false))
    return () => { try { stopMic() } catch { /* ignore */ } }
  }, [qrToken])

  const handleSubmit = async () => {
    if (message.trim().length < 5 && !audioBlob) {
      toast({ title: 'Message trop court', description: 'Écrivez au moins 5 caractères ou enregistrez un message vocal.' })
      return
    }
    setSubmitting(true)
    try {
      // 1. Upload de la note vocale si présente
      let uploadedAudioUrl: string | undefined
      if (audioBlob) {
        const fd = new FormData()
        const t = (audioBlob.type || '').toLowerCase()
        const ext = t.includes('mp4') || t.includes('aac')
          ? 'm4a'
          : t.includes('ogg') || t.includes('opus')
            ? 'ogg'
            : t.includes('wav')
              ? 'wav'
              : t.includes('mpeg') || t.includes('mp3')
                ? 'mp3'
                : 'webm'
        fd.append('file', audioBlob, `voice.${ext}`)
        fd.append('qrToken', qrToken)
        const upRes = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
        let upJson: { ok?: boolean; data?: { url?: string }; error?: string } | null = null
        try { upJson = await upRes.json() } catch { /* réponse non JSON */ }
        if (upJson?.ok && upJson.data?.url) {
          uploadedAudioUrl = upJson.data.url
        } else {
          toast({
            title: 'Envoi du vocal impossible',
            description: `${upJson?.error ?? 'Erreur inconnue'} — votre navigateur a produit un format (${t || 'inconnu'}). Réessayez ou utilisez le texte.`,
            variant: 'destructive',
          })
          setSubmitting(false)
          return
        }
      }

      // 2. Dépôt de l'avis (capsule) — texte obligatoire, audio optionnel
      // Modération : l'hôtelier valide avant publication. Anonyme → nom omis.
      const res = await fetch('/api/hotel/capsule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          message: message.trim() || '(Message vocal)',
          guestName: signed ? (guestName.trim() || undefined) : undefined,
          mood,
          audioUrl: uploadedAudioUrl,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre message a été déposé. Il sera publié après validation par l hôtel.') } catch { /* ignore */ }
        toast({ title: 'Avis envoyé — en attente de validation', description: "L'hôtelier le publiera bientôt. Merci !" })
        setSubmitted(true)
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Dépôt impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const moodEmoji: Record<string, string> = { positive: '😊', neutral: '😐', romantic: '❤️', family: '👨‍👩‍👧', business: '💼', celebration: '🎉' }

  if (submitted) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
        <div className="rounded-3xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] p-8 text-center text-white shadow-lg">
          <SmartImg sources={roomCardImageSources('capsule')} alt="Témoignage audio" className="mx-auto h-32 w-32 rounded-3xl shadow-lg" />
          <h2 className="mt-4 text-xl font-bold">Avis envoyé !</h2>
          <p className="mt-2 text-sm text-white/85">Merci ! Votre message sera publié après validation par l&apos;hôtel, puis découvert par le prochain client de la chambre {location.ref}.</p>
          <p className="mt-2 text-[10px] text-white/70">Modération automatique activée — aucun contenu inapproprié ne sera publié.</p>
        </div>
        <Button onClick={onBack} className="w-full bg-[#A855F7] py-5 text-white hover:bg-[#7C3AED]">Retour aux services</Button>
      </div>
    )
  }

  if (showForm) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setShowForm(false)} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
        <h2 className={cn('text-lg font-bold text-[#A855F7]')}>Laisser un témoignage audio</h2>
        <p className={cn('text-xs', p.textSoft)}>Le prochain client dans la chambre {location.ref} découvrira votre message à son arrivée. Enregistrez votre voix ou écrivez un message !</p>
        <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
          {/* Idées de prompts pour lancer l'enregistrement */}
          {!audioBlob && !recording && (
            <div>
              <label className={cn('text-xs font-bold uppercase', p.textMain)}>
                <Sparkles className="mr-1 inline size-3 text-[#F59E0B]" /> Idées pour démarrer
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {VOICE_PROMPTS.map((pr) => (
                  <button
                    key={pr}
                    onClick={() => setMessage(pr)}
                    className={cn('rounded-full px-2.5 py-1 text-left text-[10px] font-bold transition hover:opacity-80', p.chip)}
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Enregistrement vocal — max 60 secondes */}
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Message vocal (max 60 s)</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {!audioBlob && !recording && (
                <button
                  onClick={startRecording}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#A855F7] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#7C3AED]"
                >
                  <Mic className="size-4" /> Enregistrer un message vocal
                </button>
              )}
              {recording && (
                <button
                  onClick={stopRecording}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-3 text-sm font-bold text-white animate-pulse"
                >
                  <Square className="size-4" /> Arrêter ({recSeconds}s / {MAX_RECORDING_S}s)
                </button>
              )}
              {audioBlob && audioPreviewUrl && (
                <div className="flex w-full items-center gap-2">
                  <WaveformPlayer src={audioPreviewUrl} className="flex-1" />
                  <button onClick={discardAudio} className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', p.chip)} aria-label="Supprimer l'enregistrement">
                    <X className="size-4" />
                  </button>
                </div>
              )}
            </div>
            <p className={cn('mt-1 text-[10px]', p.textFaint)}>Optionnel — vous pouvez aussi écrire un message ci-dessous.</p>
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Message écrit {audioBlob ? '(optionnel)' : '*'}</label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} onFocus={() => { try { parler('Écrivez un message pour le prochain client.') } catch { /* ignore */ } }}
              className={cn('mt-1', p.input)} placeholder="Cher futur voyageur, ne manquez pas le coucher de soleil depuis le balcon..." rows={4} maxLength={500} />
            <p className={cn('text-right text-[10px]', p.textFaint)}>{message.length}/500</p>
          </div>
          {/* Anonyme ou Signé */}
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Signature</label>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => setSigned(true)}
                className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition', signed ? 'bg-[#A855F7] text-white' : p.chip)}
              >
                <User className="size-3.5" /> Signé
              </button>
              <button
                onClick={() => setSigned(false)}
                className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition', !signed ? 'bg-[#A855F7] text-white' : p.chip)}
              >
                Anonyme
              </button>
            </div>
            {signed && (
              <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
                className={cn('mt-2 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre prénom (optionnel)" />
            )}
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Humeur</label>
            <div className="mt-2 flex gap-2">
              {Object.entries(moodEmoji).map(([id, emoji]) => (
                <button key={id} onClick={() => setMood(id)}
                  className={cn('flex size-10 items-center justify-center rounded-lg text-lg transition', mood === id ? 'bg-[#A855F7] text-white ring-2 ring-[#A855F7]' : p.chip)}>
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className="w-full bg-[#A855F7] py-5 text-white hover:bg-[#7C3AED]">
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Déposer mon avis
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
      <h2 className={cn('text-lg font-bold text-[#A855F7]')}>Témoignage audio</h2>

      {/* Compteur d'avis publiés pour cette chambre */}
      {totalApproved > 0 && (
        <div className={cn('flex items-center gap-2 rounded-2xl px-3 py-2', p.cardSoft)}>
          <Users className="size-4 shrink-0 text-[#A855F7]" />
          <p className={cn('text-[11px] font-medium', p.textSoft)}>
            {totalApproved > 1
              ? `${totalApproved} voyageurs ont déjà laissé un message dans cette chambre`
              : '1 voyageur a déjà laissé un message dans cette chambre'}
          </p>
        </div>
      )}

      {/* Discovery — message (texte / vocal) du précédent client */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#A855F7]" /></div>
      ) : discovery ? (
        <div className={cn('overflow-hidden rounded-3xl shadow-sm', p.card)}>
          <SmartImg sources={roomCardImageSources('capsule')} alt="Avis du précédent voyageur" className="h-28 w-full" />
          <div className="space-y-2 p-5">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{moodEmoji[discovery.mood] ?? '💌'}</span>
              <div>
                <p className="text-xs font-bold text-[#A855F7]">Message d&apos;un précédent voyageur</p>
                <p className={cn('text-[10px]', p.textSoft)}>{discovery.guestName ?? 'Anonyme'} · {new Date(discovery.createdAt).toLocaleDateString('fr-FR')}</p>
              </div>
            </div>
            {discovery.audioUrl && (
              <WaveformPlayer src={discovery.audioUrl} />
            )}
            <p className={cn('text-sm italic leading-relaxed', p.textSoft)}>&quot;{discovery.message}&quot;</p>
          </div>
        </div>
      ) : (
        <div className={cn('overflow-hidden rounded-3xl text-center', p.card)}>
          <SmartImg sources={roomCardImageSources('capsule')} alt="Aucun avis" className="h-32 w-full" />
          <div className="space-y-1 p-5">
            <p className={cn('text-sm font-semibold', p.textMain)}>Aucun message trouvé</p>
            <p className={cn('text-xs', p.textSoft)}>Soyez le premier à laisser un témoignage audio pour le prochain client !</p>
          </div>
        </div>
      )}

      {/* Leave a message button */}
      <button onClick={() => { setShowForm(true); try { parler('Laissez un message vocal ou écrit pour le prochain client de cette chambre.') } catch { /* ignore */ } }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#A855F7] to-[#7C3AED] py-4 text-sm font-bold text-white shadow-md transition hover:shadow-lg">
        <Mic className="size-4" /> Laisser un témoignage audio pour le prochain client
      </button>
    </div>
  )
}

// ============================================================
// IA Concierge — Assistant IA « Aminata » (LLM chatbot)
// ------------------------------------------------------------
// Chat client léger qui interroge /api/hotel/ai-concierge.
// L'historique est éphémère (state React, PAS de localStorage).
// La voix Aminata lit la réponse à voix haute (parler()).
// Design : bulles utilisateur (turquoise droite) / IA (dark gauche),
// chips de suggestions rapides, état de chargement pendant l'appel.
// ============================================================

interface AiSuggestion {
  label: string
  action: 'navigate' | 'call' | 'open_form'
  target?: string
  phone?: string
  data?: string
}

interface AiMessage {
  role: 'user' | 'assistant'
  content: string
  suggestions?: AiSuggestion[]
}

const AI_QUICK_SUGGESTIONS = [
  'À quelle heure le petit-déjeuner ?',
  'Où est la piscine ?',
  'Numéro du room service',
  'Le Wi-Fi ?',
]

function AIConciergeView({ qrToken, assistantName, onBack, setView, currentPage }: { qrToken: string; assistantName?: string | null; onBack: () => void; setView: (v: RoomView) => void; currentPage: string }) {
  const { p } = useContext(HotelThemeCtx)
  const displayName = assistantName && assistantName.trim().length > 0 ? assistantName.trim() : 'Aminata'
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      role: 'assistant',
      content: `Bonjour 👋 Je suis ${displayName}, votre assistante IA. Posez-moi vos questions — je peux aussi vous ouvrir directement les services de l'hôtel !`,
      suggestions: [
        { label: '🍽️ Room Service', action: 'navigate', target: 'menu' },
        { label: '📋 Mon séjour', action: 'navigate', target: 'orders' },
        { label: '🎉 Événements', action: 'navigate', target: 'events' },
      ],
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  // Auto-scroll en bas à chaque nouveau message.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loading])

  // Exécute une action suggérée par l'IA (navigate, call, open_form)
  const handleSuggestion = (sug: AiSuggestion) => {
    if (sug.action === 'call' && (sug.phone || sug.data)) {
      window.location.href = `tel:${sug.phone || sug.data}`
      return
    }
    if ((sug.action === 'navigate' || sug.action === 'open_form') && sug.target) {
      setView(sug.target as RoomView)
      return
    }
  }

  const send = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    // Historique envoyé à l'API (sans le message d'accueil ni ce tour-ci).
    const history = messages
      .filter((m) => !(m.role === 'assistant' && m === messages[0]))
      .map((m) => ({ role: m.role, content: m.content }))

    const newMessages: AiMessage[] = [...messages, { role: 'user', content: trimmed }]
    setMessages(newMessages)
    setInput('')
    setLoading(true)
    try {
      const res = await fetch('/api/hotel/ai-concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken, message: trimmed, history, page: currentPage }),
      })
      const json = await res.json()
      if (json?.ok && json.data) {
        const data = json.data as { response: string; suggestions?: AiSuggestion[]; action?: { type: string; target?: string; phone?: string } | null }
        const reply = data.response || 'Désolée, je n\'ai pas pu répondre.'
        const suggestions = Array.isArray(data.suggestions) ? data.suggestions : []
        setMessages([...newMessages, { role: 'assistant', content: reply, suggestions }])
        try { parler(reply) } catch { /* ignore */ }
        // Auto-exécute l'action si l'IA en propose une (navigate uniquement, pas call auto)
        if (data.action?.type === 'navigate' && data.action.target) {
          setTimeout(() => setView(data.action!.target as RoomView), 1500)
        }
      } else {
        const errMsg = json?.error ?? 'Assistant indisponible pour le moment.'
        setMessages([...newMessages, { role: 'assistant', content: errMsg }])
      }
    } catch {
      const errMsg = 'Connexion impossible. Vérifiez votre réseau et réessayez.'
      setMessages([...newMessages, { role: 'assistant', content: errMsg }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-[72vh] flex-col space-y-3">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#06B6D4] to-[#0E8FB0] text-lg shadow">
          🤖
        </span>
        <div>
          <h2 className={cn('text-lg font-bold', p.textMain)}>Assistant IA</h2>
          <p className={cn('text-[10px]', p.textSoft)}>{displayName} — votre agente contextuelle</p>
        </div>
      </div>

      {/* Bulles de conversation */}
      <div ref={scrollRef} className={cn('flex-1 space-y-2.5 overflow-y-auto rounded-3xl p-3', p.card)}>
        {messages.map((m, i) => (
          <div key={i} className={cn('flex flex-col', m.role === 'user' ? 'items-end' : 'items-start')}>
            <div
              className={cn(
                'max-w-[82%] rounded-2xl px-3.5 py-2 text-xs whitespace-pre-wrap break-words',
                m.role === 'user'
                  ? 'bg-[#06B6D4] text-white rounded-br-md'
                  : cn(p.cardSoft, p.textMain, 'rounded-bl-md'),
              )}
            >
              {m.content}
            </div>
            {/* Boutons d'action suggérés par l'IA */}
            {m.suggestions && m.suggestions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {m.suggestions.map((sug, j) => (
                  <button
                    key={j}
                    onClick={() => handleSuggestion(sug)}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95',
                      sug.action === 'call'
                        ? 'bg-[#DC2626] text-white'
                        : cn(p.chip, p.textMain),
                    )}
                  >
                    {sug.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className={cn('flex items-center gap-1.5 rounded-2xl rounded-bl-md px-3.5 py-3', p.cardSoft)}>
              <span className="size-2 animate-bounce rounded-full bg-[#06B6D4]" style={{ animationDelay: '0ms' }} />
              <span className="size-2 animate-bounce rounded-full bg-[#06B6D4]" style={{ animationDelay: '120ms' }} />
              <span className="size-2 animate-bounce rounded-full bg-[#06B6D4]" style={{ animationDelay: '240ms' }} />
            </div>
          </div>
        )}
      </div>

      {/* Suggestions rapides (chips) — masquées pendant le chargement */}
      {!loading && messages.length <= 2 && (
        <div className="flex flex-wrap gap-1.5">
          {AI_QUICK_SUGGESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => send(q)}
              className={cn('rounded-full px-3 py-1.5 text-[11px] font-bold transition hover:opacity-80', p.chip)}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Saisie */}
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
          className={cn('flex-1 rounded-xl border px-3 py-2.5 text-sm', p.input)}
          placeholder="Posez votre question…"
          disabled={loading}
        />
        <Button
          onClick={() => send(input)}
          disabled={loading || !input.trim()}
          className={cn('shrink-0', p.btnTurquoise)}
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

// ============================================================
// NavigationView — Répertoire de destinations + Google Maps
// ------------------------------------------------------------
// Version simplifiée de la « réalité augmentée » : un répertoire
// des lieux clés de l'hôtel avec lien Google Maps (itinéraire
// vers les coordonnées GPS de l'hôtel) + une boussole statique
// (ou pilotée par l'orientation appareil si available).
//
// L'overlay caméra AR.js/WebXR pourra être ajouté plus tard —
// pour l'instant on garde une UX simple et fiable.
// ============================================================

interface NavDestination {
  id: string
  label: string
  emoji: string
  walkMin: number
  hint: string
}

const NAV_DESTINATIONS: NavDestination[] = [
  { id: 'room', label: 'Ma chambre', emoji: '🛏️', walkMin: 1, hint: 'Rejoignez votre chambre' },
  { id: 'restaurant', label: 'Restaurant', emoji: '🍽️', walkMin: 2, hint: 'Salle de restaurant' },
  { id: 'pool', label: 'Piscine', emoji: '🏊', walkMin: 3, hint: 'Piscine & transats' },
  { id: 'bar', label: 'Bar', emoji: '🍹', walkMin: 2, hint: 'Bar de l\'hôtel' },
  { id: 'reception', label: 'Réception', emoji: '🛎️', walkMin: 1, hint: 'Accueil 24h/24' },
  { id: 'exit', label: 'Sortie', emoji: '🚪', walkMin: 2, hint: 'Sortie principale' },
]

// ============================================================
// VisitorMode — Page « Accueil Visiteurs » (QR Hôtel)
// ------------------------------------------------------------
// QR global affiché à l'entrée / réception / ascenseurs. Le
// visiteur (non client) scanne et découvre l'hôtel : rubriques
// infos (restaurant, piscine, spa, sport, événements, services),
// plan interactif + « Une question ? » (demande d'infos → dashboard
// Demandes, badge Visiteur, annoncée par Aminata côté staff).
//
// Design luxe dédié : crème/blanc + accents violet — indépendant
// des 4 templates chambre. Pas de PIN, pas de séjour.
// ============================================================

/** Palette locale du design visiteur (compatible Palette pour le plan SVG). */
const VISITOR_PALETTE: Palette = {
  page: 'bg-[#FAF6EF]',
  header: 'bg-[#FAF6EF]/90 backdrop-blur border-b border-[#ECE4D4]',
  card: 'bg-white border border-[#EDE6DA] shadow-sm',
  cardSoft: 'bg-[#F4EEE2]',
  textMain: 'text-[#241634]',
  textSoft: 'text-[#6E655B]',
  textFaint: 'text-[#A39780]',
  input: 'bg-white border-[#E3DACA]',
  chip: 'bg-[#F1EADC] text-[#241634]',
  chipOn: 'bg-[#7C3AED] text-white',
  footer: 'bg-white border-t border-[#ECE4D4]',
  overlayFrom: 'from-[#241634]',
  divider: 'border-[#ECE4D4]',
  btnTurquoise: 'bg-[#7C3AED] text-white',
  btnDark: 'bg-[#241634] text-white',
  btnOutline: 'border border-[#D8CFC0] text-[#241634]',
}

/** Variante sombre de la palette visiteur (mode nuit — bouton en-tête). */
const VISITOR_PALETTE_DARK: Palette = {
  page: 'bg-[#160D26]',
  header: 'bg-[#1F1433] border border-[#31214E]',
  card: 'bg-[#241738] border border-[#3A2A58] shadow-sm',
  cardSoft: 'bg-[#2A1B44]',
  textMain: 'text-[#F5F0FA]',
  textSoft: 'text-[#B9AECB]',
  textFaint: 'text-[#7E7194]',
  input: 'bg-[#241738] border-[#3A2A58]',
  chip: 'bg-[#2A1B44] text-[#F5F0FA]',
  chipOn: 'bg-[#7C3AED] text-white',
  footer: 'bg-[#1F1433] border-t border-[#31214E]',
  overlayFrom: 'from-[#160D26]',
  divider: 'border-[#31214E]',
  btnTurquoise: 'bg-[#7C3AED] text-white',
  btnDark: 'bg-[#F5F0FA] text-[#241634]',
  btnOutline: 'border border-[#3A2A58] text-[#F5F0FA]',
}

interface VisitorInfoItem {
  id: string
  category: string
  title: string
  body: string | null
  schedule: string | null
  price: string | null
  floorHint: string | null
  image: string | null
}

const VISITOR_CATS: Array<{ id: string; label: string; short: string; emoji: string; img: string }> = [
  { id: 'restaurant', label: 'Restaurant & Gastronomie', short: 'Restaurant', emoji: '🍽️', img: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&h=500&fit=crop' },
  { id: 'pool', label: 'Piscine & Détente', short: 'Piscine', emoji: '🏊', img: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&h=500&fit=crop' },
  { id: 'spa', label: 'Spa & Bien-être', short: 'Spa', emoji: '💆', img: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800&h=500&fit=crop' },
  { id: 'sport', label: 'Sport & Loisirs', short: 'Sport', emoji: '🏋️', img: 'https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=800&h=500&fit=crop' },
  { id: 'events', label: 'Événements & Réceptions', short: 'Événements', emoji: '🎉', img: 'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?w=800&h=500&fit=crop' },
  { id: 'services', label: 'Autres services', short: 'Services', emoji: '🛎️', img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&h=500&fit=crop' },
]

function VisitorMode({ config, location, qrToken }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
}) {
  const [sections, setSections] = useState<VisitorInfoItem[]>([])
  const [events, setEvents] = useState<HotelEventItem[]>([])
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [qForm, setQForm] = useState({ name: '', phone: '', message: '' })
  const [qBusy, setQBusy] = useState(false)
  const [qSentRef, setQSentRef] = useState<string | null>(null)
  const [qError, setQError] = useState<string | null>(null)

  // Thème clair / sombre de la page visiteur — persisté, bouton dans l'en-tête
  const [vDark, setVDark] = useState(() => {
    try { return localStorage.getItem('hotel_visitor_dark') === '1' } catch { return false }
  })
  const toggleDark = () => {
    const nv = !vDark
    setVDark(nv)
    try { localStorage.setItem('hotel_visitor_dark', nv ? '1' : '0') } catch { /* ignore */ }
  }

  // Chargement : rubriques d'infos + événements publics
  useEffect(() => {
    fetch(`/api/hotel/info-sections?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && Array.isArray(j.data?.sections)) setSections(j.data.sections.filter((s: VisitorInfoItem & { active: boolean }) => s.active)) })
      .catch(() => { /* silent */ })
    fetch(`/api/hotel/events?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && Array.isArray(j.data?.events)) setEvents(j.data.events) })
      .catch(() => { /* silent */ })
  }, [qrToken])

  /** Clic sur un chip → ouvre la rubrique + scroll doux. */
  const goToCat = (id: string) => {
    setOpenCat(id)
    window.setTimeout(() => {
      document.getElementById(`vis-cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
  }

  /** Envoi « Une question ? » → demande type 'info' (badge Visiteur dashboard). */
  const sendQuestion = async () => {
    if (qForm.message.trim().length === 0) {
      setQError('Écrivez votre question avant d\'envoyer.')
      return
    }
    setQBusy(true)
    setQError(null)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'info',
          guestName: qForm.name.trim() || undefined,
          guestPhone: qForm.phone.trim() || undefined,
          details: qForm.message.trim(),
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setQSentRef(json.data?.request?.requestRef ?? 'DEM')
        try { parler('Merci. Votre question a été transmise à notre équipe.') } catch { /* ignore */ }
      } else {
        setQError(json?.error ?? 'Envoi impossible — réessayez.')
      }
    } catch {
      setQError('Erreur réseau — vérifiez votre connexion.')
    }
    setQBusy(false)
  }

  const hotelInitial = (config.name ?? 'H').trim()[0]?.toUpperCase() ?? 'H'
  const hotelPhone = config.phone || config.conciergePhone || null

  // Palette claire / sombre de la page visiteur
  const V = vDark ? {
    page: 'bg-[#160D26]', headerBg: 'bg-[#160D26]/90', headerBorder: 'border-[#2E1F47]',
    textMain: 'text-[#F5F0FA]', textSoft: 'text-[#B9AECB]', textFaint: 'text-[#7E7194]',
    card: 'bg-[#1F1433] border border-[#31214E] shadow-sm',
    cardSoft: 'bg-[#241738]',
    chipOff: 'bg-[#241738] text-[#EDE6F7] shadow-sm border border-[#3A2A58]',
    itemCard: 'bg-[#241738] border border-[#3A2A58]',
    empty: 'bg-[#241738] text-[#B9AECB]',
    accentText: 'text-[#A855F7]',
    accentChip: 'bg-[#A855F7]/15 text-[#C084FC]',
    price: 'bg-[#A855F7]/15 text-[#C084FC]',
    contactCard: 'bg-[#1F1433]',
    contactQuestion: 'bg-[#A855F7]/10 text-[#E9D5FF]',
    overlay: 'from-[#160D26]/85 via-[#160D26]/30 to-transparent',
  } : {
    page: 'bg-[#FAF6EF]', headerBg: 'bg-[#FAF6EF]/90', headerBorder: 'border-[#ECE4D4]',
    textMain: 'text-[#241634]', textSoft: 'text-[#6E655B]', textFaint: 'text-[#A39780]',
    card: 'bg-white border border-[#EDE6DA] shadow-sm',
    cardSoft: 'bg-[#F4EEE2]',
    chipOff: 'bg-white text-[#241634] shadow-sm border border-[#EDE6DA]',
    itemCard: 'bg-white border border-[#F0E9DB]',
    empty: 'bg-[#F4EEE2] text-[#6E655B]',
    accentText: 'text-[#7C3AED]',
    accentChip: 'bg-[#7C3AED]/10 text-[#7C3AED]',
    price: 'bg-[#7C3AED]/10 text-[#7C3AED]',
    contactCard: 'bg-white',
    contactQuestion: 'bg-[#F5F0FF] text-[#5B21B6]',
    overlay: 'from-[#241634]/85 via-[#241634]/30 to-transparent',
  }
  const hasGps = typeof config.lat === 'number' && typeof config.lng === 'number' && config.lat !== null && config.lng !== null
  const mapsUrl = hasGps ? `https://www.google.com/maps/dir/?api=1&destination=${config.lat},${config.lng}` : null

  return (
    <div className={cn('fixed inset-0 z-50 overflow-y-auto', V.page)}>
      {/* En-tête sticky — médaillon + nom hôtel + bascule clair/sombre */}
      <header className={cn('sticky top-0 z-10 border-b backdrop-blur', V.headerBg, V.headerBorder)}>
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
          {/* Logo de l'hôtel (Paramètres) — médaillon initiale si absent/introuvable */}
          {config.logoUrl ? (
            <SafeImg
              srcs={[config.logoUrl]}
              alt={`Logo ${config.name}`}
              className="size-11 shrink-0 rounded-2xl bg-white object-cover shadow-md shadow-[#A855F7]/25 ring-1 ring-[#7C3AED]/20"
              fallback={
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-lg font-black text-white shadow-md shadow-[#A855F7]/25">
                  {hotelInitial}
                </div>
              }
            />
          ) : (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-lg font-black text-white shadow-md shadow-[#A855F7]/25">
              {hotelInitial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-serif text-base font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              {config.name ?? 'Bienvenue'}
            </p>
            <p className={cn('text-[10px] font-semibold uppercase tracking-wider', V.textFaint)}>Accueil visiteurs</p>
          </div>
          {/* Bascule mode sombre / clair (persistée) */}
          <button
            type="button"
            onClick={toggleDark}
            aria-label={vDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            title={vDark ? 'Mode clair' : 'Mode sombre'}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#A855F7]/30 bg-[#7C3AED]/10 transition active:scale-90"
          >
            {vDark ? <Sun className="size-4 text-[#FDE68A]" /> : <Moon className="size-4 text-[#7C3AED]" />}
          </button>
          <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-bold', V.accentChip)}>QR Hôtel</span>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pb-16">
        {/* Hero — Que souhaitez-vous découvrir ? */}
        <section className="pb-4 pt-6">
          <h1 className={cn('font-serif text-3xl font-bold leading-tight', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
            Que souhaitez-vous
            <br />
            découvrir&nbsp;<span className={V.accentText}>?</span>
          </h1>
          <p className={cn('mt-2 text-xs leading-relaxed', V.textSoft)}>
            Découvrez les restaurants, la piscine, le spa et tous les services de l&apos;hôtel.
          </p>
          {/* Chips catégories */}
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {VISITOR_CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => goToCat(c.id)}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95',
                  openCat === c.id ? 'bg-[#7C3AED] text-white shadow-md shadow-[#7C3AED]/25' : V.chipOff,
                )}
              >
                <span aria-hidden>{c.emoji}</span> {c.short}
              </button>
            ))}
            {/* Contact — scroll vers le bloc « Contacter l'hôtel */}
            <button
              type="button"
              onClick={() => document.getElementById('vis-contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95', V.chipOff)}
            >
              <span aria-hidden>📞</span> Contact
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('vis-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95', V.chipOff)}
            >
              <span aria-hidden>🗺️</span> Plan
            </button>
          </div>
        </section>

        {/* Rubriques — cartes image + accordéon */}
        <section className="space-y-4">
          {VISITOR_CATS.map((cat) => {
            const items = sections.filter((s) => s.category === cat.id)
            const isOpen = openCat === cat.id
            return (
              <div key={cat.id} id={`vis-cat-${cat.id}`} className={cn('overflow-hidden rounded-3xl shadow-sm', V.card)}>
                {/* En-tête image */}
                <button
                  type="button"
                  onClick={() => setOpenCat(isOpen ? null : cat.id)}
                  className="relative block w-full text-left"
                  aria-expanded={isOpen}
                >
                  <SafeImg
                    srcs={[cat.img]}
                    alt={cat.label}
                    className="h-32 w-full object-cover"
                    fallback={<div className="h-32 w-full bg-gradient-to-br from-[#7C3AED]/80 via-[#5B21B6] to-[#241634]" />}
                  />
                  <div className={cn('absolute inset-0 bg-gradient-to-t', V.overlay)} />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-white/70">{`0${VISITOR_CATS.findIndex((c) => c.id === cat.id) + 1}`}</p>
                      <h2 className="truncate font-serif text-lg font-bold text-white" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        {cat.emoji} {cat.label}
                      </h2>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                      {items.length > 0 ? `${items.length} infos` : 'À découvrir'}
                    </span>
                  </div>
                </button>
                {/* Contenu accordéon */}
                {isOpen && (
                  <div className="space-y-3 p-4">
                    {items.length === 0 && (
                      <p className={cn('rounded-2xl px-4 py-3 text-xs', V.empty)}>
                        Contenu en préparation — renseignez-vous à la réception.
                      </p>
                    )}
                    {items.map((item) => (
                      <div key={item.id} className={cn('flex gap-3 rounded-2xl p-3', V.itemCard)}>
                        <SafeImg
                          srcs={[item.image, cat.img]}
                          alt={item.title}
                          className="size-16 shrink-0 rounded-xl object-cover"
                          fallback={
                            <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-[#F1EADC] text-xl" aria-hidden>
                              🛎️
                            </div>
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-sm font-bold leading-tight', V.textMain)}>{item.title}</p>
                          {item.schedule && (
                            <p className={cn('mt-1 flex items-center gap-1 text-[10px] font-semibold', V.accentText)}>
                              <Clock className="size-3" /> {item.schedule}
                            </p>
                          )}
                          {item.floorHint && (
                            <p className={cn('mt-0.5 flex items-center gap-1 text-[10px]', V.textSoft)}>
                              <MapPin className="size-3" /> {item.floorHint}
                            </p>
                          )}
                          {item.body && <p className={cn('mt-1.5 text-[11px] leading-relaxed', V.textSoft)}>{item.body}</p>}
                          {item.price && (
                            <p className={cn('mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black', V.price)}>{item.price}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </section>

        {/* Contacter l'hôtel — CTA juste sous les services proposés */}
        <section className="mt-6" id="vis-contact">
          <div className={cn('flex flex-wrap items-center gap-3 rounded-3xl border border-[#7C3AED]/25 p-4 shadow-sm', V.contactCard)}>
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-white shadow-md shadow-[#A855F7]/25">
              <Phone className="size-5" />
            </div>
            <div className="min-w-[140px] flex-1">
              <p className={cn('text-sm font-bold', V.textMain)}>Contacter l&apos;hôtel</p>
              <p className={cn('text-[10px]', V.textSoft)}>Réception disponible 24h/24</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {hotelPhone && (
                <a
                  href={`tel:${hotelPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-2 text-[11px] font-bold text-white shadow-md shadow-[#7C3AED]/25 transition active:scale-95"
                >
                  <Phone className="size-3.5" /> Appeler
                </a>
              )}
              <button
                type="button"
                onClick={() => document.getElementById('vis-question')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={cn('flex items-center gap-1.5 rounded-xl border border-[#A855F7]/40 px-3 py-2 text-[11px] font-bold transition active:scale-95', V.contactQuestion)}
              >
                <MessageCircle className="size-3.5" /> Question
              </button>
            </div>
          </div>
        </section>

        {/* Événements à venir (public) */}
        {events.length > 0 && (
          <section className="mt-6" id="vis-events">
            <h2 className={cn('mb-3 flex items-center gap-2 font-serif text-lg font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              🎊 Événements à venir
            </h2>
            <div className="space-y-2.5">
              {events.slice(0, 5).map((ev) => {
                const d = new Date(ev.eventDate)
                return (
                  <div key={ev.id} className={cn('flex items-center gap-3 rounded-2xl p-3 shadow-sm', V.card)}>
                    <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#7C3AED] text-white">
                      <span className="text-[9px] font-bold uppercase leading-none">{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>
                      <span className="text-base font-black leading-tight">{d.getDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm font-bold', V.textMain)}>{ev.emoji} {ev.title}</p>
                      <p className={cn('text-[10px]', V.textSoft)}>
                        {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        {ev.location ? ` · ${ev.location}` : ''}
                        {ev.price > 0 ? ` · ${ev.price} FCFA` : ' · Gratuit'}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Plan de l'hôtel — même modèle que le mode chambre (Où suis-je ?) */}
        <section className="mt-6" id="vis-plan">
          <h2 className={cn('mb-3 flex items-center gap-2 font-serif text-lg font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
            🗺️ Plan de l&apos;hôtel
          </h2>
          <div className={cn('rounded-3xl p-3 shadow-sm', V.card)}>
            <HotelMapInteractive location={location} p={vDark ? VISITOR_PALETTE_DARK : VISITOR_PALETTE} />
            {/* Adresse + Google Maps */}
            <div className={cn('mt-3 flex items-center gap-3 rounded-2xl p-3', V.cardSoft)}>
              <MapPin className="size-4 shrink-0 text-[#7C3AED]" />
              <div className="min-w-0 flex-1">
                <p className={cn('text-xs font-bold', V.textMain)}>{config.address ?? 'Adresse non renseignée'}</p>
                <p className={cn('text-[10px]', V.textFaint)}>Touchez un lieu sur le plan pour l&apos;itinéraire</p>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1 rounded-xl bg-[#7C3AED] px-3 py-2 text-[10px] font-bold text-white shadow-md shadow-[#7C3AED]/25"
                >
                  <Navigation className="size-3.5" /> Maps
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Une question ? — formulaire visiteur */}
        <section className="mt-6" id="vis-question">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] p-5 shadow-lg shadow-[#7C3AED]/20">
            <h2 className="font-serif text-xl font-bold text-white" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              Une question&nbsp;?
            </h2>
            <p className="mt-1 text-xs text-white/80">Notre équipe est disponible pour vous renseigner.</p>

            {qSentRef ? (
              /* État succès */
              <div className="mt-4 rounded-2xl bg-white/10 p-4 text-center backdrop-blur">
                <CheckCircle2 className="mx-auto size-10 text-white" />
                <p className="mt-2 text-sm font-bold text-white">Question envoyée&nbsp;!</p>
                <p className="mt-1 text-[11px] text-white/80">
                  Référence <span className="font-black">{qSentRef}</span> — notre équipe vous répond très vite.
                </p>
                <button
                  type="button"
                  onClick={() => { setQSentRef(null); setQForm({ name: '', phone: '', message: '' }) }}
                  className="mt-3 rounded-xl bg-white/15 px-4 py-2 text-[11px] font-bold text-white"
                >
                  Poser une autre question
                </button>
              </div>
            ) : (
              /* Formulaire */
              <div className="mt-4 space-y-2.5">
                <input
                  value={qForm.name}
                  onChange={(e) => setQForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Votre nom (optionnel)"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                <input
                  value={qForm.phone}
                  onChange={(e) => setQForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Votre téléphone (optionnel)"
                  inputMode="tel"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                <textarea
                  value={qForm.message}
                  onChange={(e) => setQForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Votre question…"
                  rows={3}
                  className="w-full resize-none rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                {qError && <p className="text-[11px] font-semibold text-[#FBCFE8]">{qError}</p>}
                <button
                  type="button"
                  onClick={sendQuestion}
                  disabled={qBusy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-black text-[#5B21B6] shadow-md transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  {qBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {qBusy ? 'Envoi…' : 'Envoyer ma question'}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Pied — réception */}
        <p className={cn('mt-6 text-center text-[10px] leading-relaxed', V.textFaint)}>
          {config.name ?? 'Hôtel'} · Accueil visiteurs
          <br />
          Une équipe vous accueille à la réception 24h/24
        </p>
      </main>
    </div>
  )
}

// ============================================================
// HotelMapInteractive — Plan SVG de l'hôtel avec position client
// ------------------------------------------------------------
// Plan vue de dessus simplifié : réception, restaurant, piscine,
// bar, spa, chambres, sortie. Le client (point bleu pulsant) est
// positionné selon son QR code (chambre/restaurant/piscine).
// Tap sur un POI → trace l'itinéraire (ligne pointillée animée).
// ============================================================

interface MapPoi { id: string; label: string; emoji: string; x: number; y: number; color: string }

const MAP_POIS: MapPoi[] = [
  { id: 'reception', label: 'Réception', emoji: '🛎️', x: 45, y: 155, color: '#06B6D4' },
  { id: 'restaurant', label: 'Restaurant', emoji: '🍽️', x: 220, y: 155, color: '#F59E0B' },
  { id: 'pool', label: 'Piscine', emoji: '🏊', x: 245, y: 55, color: '#0EA5E9' },
  { id: 'bar', label: 'Bar', emoji: '🍹', x: 175, y: 100, color: '#8B5CF6' },
  { id: 'spa', label: 'Spa', emoji: '💆', x: 55, y: 55, color: '#EC4899' },
  { id: 'exit', label: 'Sortie', emoji: '🚪', x: 150, y: 180, color: '#10B981' },
  { id: 'rooms', label: 'Chambres', emoji: '🛏️', x: 110, y: 55, color: '#6366F1' },
]

/** Position du client sur la carte selon le lieu scanné. */
function clientPosFor(loc: string): { x: number; y: number } {
  switch (loc) {
    case 'restaurant': return { x: 220, y: 140 }
    case 'pool': return { x: 245, y: 70 }
    case 'bar': return { x: 175, y: 115 }
    case 'spa': return { x: 55, y: 70 }
    case 'visitor': return { x: 45, y: 140 } // visiteur → à la réception
    default: return { x: 110, y: 70 } // room
  }
}

function HotelMapInteractive({ location, p }: { location: HotelLocationInfo; p: Palette }) {
  const client = clientPosFor(location.loc)
  const [selected, setSelected] = useState<string | null>(null)
  const target = MAP_POIS.find((m) => m.id === selected)

  // Construit un chemin L-simple du client vers le POI sélectionné
  // (avec un coude midpoint pour un rendu « couloir » réaliste)
  const pathD = target
    ? `M ${client.x} ${client.y} L ${(client.x + target.x) / 2} ${client.y} L ${(client.x + target.x) / 2} ${target.y} L ${target.x} ${target.y}`
    : null

  return (
    <div className={cn('overflow-hidden rounded-3xl p-3', p.card)}>
      <div className="mb-2 flex items-center justify-between">
        <p className={cn('text-xs font-bold', p.textMain)}>Plan de l&apos;hôtel</p>
        <span className={cn('text-[10px]', p.textSoft)}>Touchez un lieu</span>
      </div>
      <svg viewBox="0 0 300 200" className="w-full touch-manipulation" style={{ maxHeight: 240 }}>
        {/* Bâtiment — contour */}
        <rect x="10" y="10" width="280" height="180" rx="12" fill="none" stroke="currentColor" strokeWidth="1.5" className={p.textFaint} opacity={0.3} />
        {/* Couloir central */}
        <line x1="10" y1="100" x2="290" y2="100" stroke="currentColor" strokeWidth="1" strokeDasharray="4 3" className={p.textFaint} opacity={0.2} />
        <line x1="150" y1="10" x2="150" y2="190" stroke="currentColor" strokeWidth="1" strokeDasharray="4 3" className={p.textFaint} opacity={0.2} />

        {/* Itinéraire tracé si un POI est sélectionné */}
        {pathD && (
          <path d={pathD} fill="none" stroke="#06B6D4" strokeWidth="3" strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" opacity={0.8}>
            <animate attributeName="stroke-dashoffset" from="0" to="-20" dur="0.8s" repeatCount="indefinite" />
          </path>
        )}

        {/* POIs */}
        {MAP_POIS.map((poi) => {
          const isSel = selected === poi.id
          return (
            <g key={poi.id} onClick={() => setSelected(isSel ? null : poi.id)} style={{ cursor: 'pointer' }}>
              <circle cx={poi.x} cy={poi.y} r={isSel ? 14 : 11} fill={poi.color} opacity={isSel ? 1 : 0.85} stroke="white" strokeWidth={2} />
              {isSel && <circle cx={poi.x} cy={poi.y} r={18} fill="none" stroke={poi.color} strokeWidth={2} opacity={0.4} />}
              <text x={poi.x} y={poi.y + 1} textAnchor="middle" dominantBaseline="central" fontSize={11}>{poi.emoji}</text>
              <text x={poi.x} y={poi.y + 22} textAnchor="middle" fontSize={7} fontWeight={700} fill="currentColor" className={p.textSoft}>{poi.label}</text>
            </g>
          )
        })}

        {/* Position client — point bleu pulsant */}
        <g>
          <circle cx={client.x} cy={client.y} r={8} fill="#3B82F6" opacity={0.25}>
            <animate attributeName="r" values="8;16;8" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.25;0;0.25" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx={client.x} cy={client.y} r={6} fill="#3B82F6" stroke="white" strokeWidth={2} />
          <text x={client.x} y={client.y + 1} textAnchor="middle" dominantBaseline="central" fontSize={8} fill="white" fontWeight={800}>●</text>
        </g>
      </svg>

      {/* Bouton itinéraire */}
      {target && (
        <div className={cn('mt-2 flex items-center gap-2 rounded-xl px-3 py-2', p.cardSoft)}>
          <Navigation className="size-4 shrink-0 text-[#06B6D4]" />
          <p className={cn('flex-1 text-xs font-bold', p.textMain)}>
            Itinéraire vers {target.label}
          </p>
          <span className={cn('text-[10px]', p.textSoft)}>~{Math.max(1, Math.round(Math.hypot(target.x - client.x, target.y - client.y) / 25))} min</span>
        </div>
      )}
    </div>
  )
}

function NavigationView({ config, location, onBack, onGoTourism }: {
  config: HotelConfig
  location: HotelLocationInfo
  onBack: () => void
  onGoTourism: () => void
}) {
  const { p } = useContext(HotelThemeCtx)
  const [heading, setHeading] = useState<number | null>(null)
  const hasGps = typeof config.lat === 'number' && typeof config.lng === 'number' &&
    config.lat !== null && config.lng !== null

  // Boussole : écoute l'orientation appareil si disponible
  // (DeviceOrientationEvent). Sinon flèche statique vers le Nord.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handler = (e: DeviceOrientationEvent) => {
      // alpha = rotation autour de l'axe Z (0..360), le « heading ».
      if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
        setHeading(360 - e.alpha)
      }
    }
    try {
      window.addEventListener('deviceorientation', handler as EventListener)
    } catch { /* ignore */ }
    return () => {
      try { window.removeEventListener('deviceorientation', handler as EventListener) } catch { /* ignore */ }
    }
  }, [])

  // URL Google Maps directions : destination = GPS hôtel
  const mapsUrl = hasGps
    ? `https://www.google.com/maps/dir/?api=1&destination=${config.lat},${config.lng}`
    : null

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <div className="flex items-center gap-2">
        <MapPin className="size-6 text-[#06B6D4]" />
        <div>
          <h2 className={cn('text-lg font-bold', p.textMain)}>Où suis-je ?</h2>
          <p className={cn('text-[10px]', p.textSoft)}>Trouvez votre chemin dans l'hôtel</p>
        </div>
      </div>

      {/* Plan interactif SVG — position client + POIs + itinéraire */}
      <HotelMapInteractive location={location} p={p} />

      {/* Boussole + position hôtel */}
      <div className={cn('flex items-center gap-4 rounded-3xl p-4', p.card)}>
        <div className="relative flex size-20 shrink-0 items-center justify-center rounded-full border-2 border-[#06B6D4]/40">
          <span className={cn('absolute top-1 text-[9px] font-bold', p.textSoft)}>N</span>
          <span className={cn('absolute bottom-1 text-[9px] font-bold', p.textSoft)}>S</span>
          <span className={cn('absolute left-1 text-[9px] font-bold', p.textSoft)}>O</span>
          <span className={cn('absolute right-1 text-[9px] font-bold', p.textSoft)}>E</span>
          <Compass
            className="size-10 text-[#06B6D4] transition-transform duration-200"
            style={{ transform: heading !== null ? `rotate(${heading}deg)` : 'rotate(0deg)' }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('text-xs font-bold', p.textMain)}>{config.name}</p>
          {config.address ? (
            <p className={cn('text-[10px] leading-snug', p.textSoft)}>{config.address}</p>
          ) : (
            <p className={cn('text-[10px]', p.textFaint)}>Adresse non renseignée</p>
          )}
          <p className={cn('mt-1 text-[10px]', p.textFaint)}>
            {heading !== null ? `Cap: ${Math.round(heading)}°` : 'Boussole — orientez votre téléphone'}
          </p>
        </div>
      </div>

      {/* Liste des destinations — clic → Google Maps directions */}
      <div className="space-y-2">
        {NAV_DESTINATIONS.map((d) => {
          const target = mapsUrl ?? '#'
          return (
            <a
              key={d.id}
              href={target}
              target={mapsUrl ? '_blank' : undefined}
              rel={mapsUrl ? 'noopener noreferrer' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-2xl p-3 transition hover:brightness-110 active:scale-[0.99]',
                p.card,
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#06B6D4]/15 text-xl">
                {d.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm font-bold leading-tight', p.textMain)}>{d.label}</p>
                <p className={cn('text-[10px] leading-snug', p.textSoft)}>{d.hint}</p>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <span className="flex items-center gap-0.5 text-[10px] font-bold text-[#06B6D4]">
                  <Clock className="size-3" /> {d.walkMin} min
                </span>
                <Navigation className="size-4 text-[#06B6D4]" />
              </div>
            </a>
          )
        })}
      </div>

      {/* Ma chambre — info sur la chambre scannée (ref + étage via label) */}
      {location.loc === 'room' && (
        <div className={cn('rounded-2xl p-4', p.cardSoft)}>
          <p className={cn('mb-1 text-[10px] font-bold uppercase tracking-wide', p.textSoft)}>Votre chambre</p>
          <p className={cn('text-sm font-bold', p.textMain)}>
            Chambre {location.ref}
            {location.label ? ` · ${location.label}` : ''}
          </p>
        </div>
      )}

      {/* Lien vers la vue tourisme (où « Retour à l'hôtel » existe déjà) */}
      <button
        onClick={onGoTourism}
        className={cn('flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition', p.btnOutline)}
      >
        <Navigation className="size-4" /> Retour à l&apos;hôtel (itinéraire GPS)
      </button>
    </div>
  )
}

// ============================================================
// EventsView — Événements de l'hôtel (soirées, concerts, yoga…)
// ------------------------------------------------------------
// Liste les événements à venir + bouton « Je participe » qui
// incrémente/décrémente le compteur. Lien d'ajout au calendrier
// (Google Calendar) pour chaque événement.
// ============================================================

interface HotelEventItem {
  id: string
  title: string
  description: string | null
  emoji: string
  category: string
  location: string | null
  eventDate: string
  durationMin: number
  price: number
  capacity: number
  participantCount: number
  isParticipating: boolean
  spotsLeft: number
}

const EVENT_CATEGORY_LABELS: Record<string, string> = {
  party: 'Soirée', concert: 'Concert', wellness: 'Bien-être', tasting: 'Dégustation', general: 'Événement',
}

function EventsView({ qrToken, location, onBack }: {
  qrToken: string
  location: HotelLocationInfo
  onBack: () => void
}) {
  const { p } = useContext(HotelThemeCtx)
  const [events, setEvents] = useState<HotelEventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/events?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && Array.isArray(json.data?.events)) {
        setEvents(json.data.events)
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [qrToken])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch(`/api/hotel/events?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
        const json = await res.json()
        if (!cancelled && json?.ok && Array.isArray(json.data?.events)) {
          setEvents(json.data.events)
        }
      } catch { /* ignore */ }
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [qrToken])

  const toggleParticipation = async (ev: HotelEventItem) => {
    setToggling(ev.id)
    try {
      const res = await fetch(`/api/hotel/events/${ev.id}/participate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken, guestName: location.guestName }),
      })
      const json = await res.json()
      if (json?.ok) {
        setEvents((prev) => prev.map((e) =>
          e.id === ev.id
            ? { ...e, isParticipating: json.data.isParticipating, participantCount: json.data.participantCount, spotsLeft: Math.max(0, e.capacity - json.data.participantCount) }
            : e
        ))
      }
    } catch { /* ignore */ }
    setToggling(null)
  }

  // Lien Google Calendar pour un événement
  const gcalUrl = (ev: HotelEventItem) => {
    const start = new Date(ev.eventDate)
    const end = new Date(start.getTime() + ev.durationMin * 60000)
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${ev.emoji} ${ev.title}`,
      dates: `${fmt(start)}/${fmt(end)}`,
      details: ev.description ?? '',
      location: ev.location ?? '',
    })
    return `https://calendar.google.com/calendar/render?${params.toString()}`
  }

  const fmtDate = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' +
      d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <div className="flex items-center gap-2">
        <CalendarHeart className="size-6 text-[#EC4899]" />
        <div>
          <h2 className={cn('text-lg font-bold', p.textMain)}>Événements</h2>
          <p className={cn('text-[10px]', p.textSoft)}>Soirées, concerts et activités de l'hôtel</p>
        </div>
      </div>

      {loading ? (
        <div className={cn('rounded-2xl p-6 text-center text-xs', p.card)}>
          <Loader2 className="mx-auto size-5 animate-spin" />
        </div>
      ) : events.length === 0 ? (
        <div className={cn('rounded-2xl p-6 text-center', p.card)}>
          <p className="text-3xl mb-2">📅</p>
          <p className={cn('text-sm font-bold', p.textMain)}>Aucun événement à venir</p>
          <p className={cn('mt-1 text-[10px]', p.textSoft)}>Revenez plus tard — l'hôtel programme régulièrement des activités.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => {
            const isFull = ev.spotsLeft === 0 && !ev.isParticipating
            return (
              <div key={ev.id} className={cn('overflow-hidden rounded-3xl shadow-md ring-1 ring-black/5', p.card)}>
                {/* Bandeau emoji + catégorie */}
                <div className="flex items-center justify-between bg-gradient-to-r from-[#EC4899]/15 to-[#8B5CF6]/15 px-4 py-2.5">
                  <span className="text-2xl">{ev.emoji}</span>
                  <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#EC4899]">
                    {EVENT_CATEGORY_LABELS[ev.category] ?? ev.category}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className={cn('text-base font-extrabold leading-tight', p.textMain)}>{ev.title}</h3>
                  {ev.description && (
                    <p className={cn('mt-1 text-[11px] leading-snug', p.textSoft)}>{ev.description}</p>
                  )}
                  <div className={cn('mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px]', p.textSoft)}>
                    <span className="flex items-center gap-1"><Clock className="size-3" /> {fmtDate(ev.eventDate)}</span>
                    {ev.location && <span className="flex items-center gap-1"><MapPin className="size-3" /> {ev.location}</span>}
                    {ev.price > 0 ? (
                      <span className="flex items-center gap-1"><ReceiptText className="size-3" /> {ev.price.toLocaleString('fr-FR')} FCFA</span>
                    ) : (
                      <span className="flex items-center gap-1 font-bold text-[#10B981]"><ReceiptText className="size-3" /> Gratuit</span>
                    )}
                  </div>
                  {/* Compteurs */}
                  <div className="mt-2 flex items-center gap-3 text-[10px]">
                    <span className={cn('flex items-center gap-1', p.textSoft)}>
                      <Users className="size-3" /> {ev.participantCount}/{ev.capacity} participants
                    </span>
                    {ev.spotsLeft > 0 && !ev.isParticipating && (
                      <span className="font-bold text-[#F59E0B]">{ev.spotsLeft} place{ev.spotsLeft > 1 ? 's' : ''} restante{ev.spotsLeft > 1 ? 's' : ''}</span>
                    )}
                  </div>
                  {/* Actions */}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      onClick={() => toggleParticipation(ev)}
                      disabled={toggling === ev.id || isFull}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition active:scale-95',
                        ev.isParticipating
                          ? 'bg-[#10B981] text-white'
                          : isFull
                            ? cn('cursor-not-allowed opacity-50', p.card)
                            : 'bg-[#EC4899] text-white',
                      )}
                    >
                      {toggling === ev.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : ev.isParticipating ? (
                        <><Check className="size-4" /> Je participe</>
                      ) : isFull ? (
                        'Complet'
                      ) : (
                        <><Plus className="size-4" /> Je participe</>
                      )}
                    </button>
                    <a
                      href={gcalUrl(ev)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl transition active:scale-95', p.cardSoft)}
                      title="Ajouter à mon calendrier"
                      aria-label="Ajouter à mon calendrier"
                    >
                      <CalendarPlus className="size-4" />
                    </a>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ============================================================
// TEMPLATE HOMES — 3 dispositions complètement différentes
// (editorial / artisan / beauty) — mockups mobiles 2025
// ============================================================

const TEMPLATE_SERVICES: Array<{ id: string; label: string; desc: string; icon: ComponentType }> = [
  { id: 'menu', label: 'Room Service', desc: 'Commander à manger', icon: UtensilsCrossed },
  { id: 'minibar', label: 'Minibar', desc: 'Consommations en chambre', icon: Wine },
  { id: 'services', label: 'Ménage & Spa', desc: 'Services de chambre', icon: BedDouble },
  { id: 'restaurant', label: 'Restaurant', desc: 'Réserver une table', icon: UtensilsCrossed },
  { id: 'concierge', label: 'Conciergerie', desc: 'Parler à la réception', icon: ConciergeBell },
  { id: 'tourism', label: 'Visiter la ville', desc: 'Découvrir la ville', icon: MapPin },
  { id: 'events', label: 'Événements', desc: 'Soirées et activités', icon: CalendarHeart },
  { id: 'navigate', label: 'Où suis-je ?', desc: 'Retrouvez votre chemin', icon: Navigation },
  { id: 'incidents', label: 'Signalement', desc: 'Signaler un problème', icon: AlertTriangle },
  { id: 'lostfound', label: 'Objets perdus', desc: 'Déclarer un objet', icon: PackageOpen },
  { id: 'orders', label: 'Mon séjour', desc: 'Historique et dépenses', icon: ReceiptText },
  { id: 'capsule', label: 'Témoignage', desc: 'Message au prochain client', icon: Mic },
]

function useTemplateOffers(qrToken: string) {
  const [offers, setOffers] = useState<Array<{ id: string; name: string; price: number; photoUrl: string | null }>>([])
  useEffect(() => {
    let cancelled = false
    fetch(`/api/hotel/menu?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (cancelled || !j?.ok || !Array.isArray(j.data?.items)) return
        const items = j.data.items as Array<{ id: string; name: string; price: number; photoUrl: string | null; isFeatured: boolean }>
        const featured = items.filter((i) => i.isFeatured)
        const picked = (featured.length > 0 ? featured : items).slice(0, 4)
        setOffers(picked.map(({ id, name, price, photoUrl }) => ({ id, name, price, photoUrl })))
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [qrToken])
  return offers
}

// ============================================================
// 1. EDITORIAL — Luxe Mode Éditorial (dark + rouge + Playfair)
// ------------------------------------------------------------
// Esthétique Vogue / fashion house : fond charbon #0F0F0F, rouge
// #B01E23 (accent), Playfair Display centré, cartes circulaires
// (pas rectangulaires), bouton cloche flottant glassmorphique,
// pilule noire pleine largeur pour l'action principale.
// ============================================================
function EditorialHome({ config, location, qrToken, lang, weather, greeting, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
  weather: { temperature: number; label: string; advice: string } | null
  greeting: string
  setView: (v: RoomView) => void
  p: Palette
}) {
  const offers = useTemplateOffers(qrToken)
  // Catégories circulaires — rail horizontal (initiales façon magazine)
  const circles = [
    { id: 'menu', label: 'Room Service', initials: 'RS' },
    { id: 'minibar', label: 'Minibar', initials: 'MB' },
    { id: 'services', label: 'Spa', initials: 'SP' },
    { id: 'restaurant', label: 'Restaurant', initials: 'RT' },
    { id: 'concierge', label: 'Conciergerie', initials: 'CO' },
    { id: 'tourism', label: 'Visiter', initials: 'VI' },
  ]
  // Cartes circulaires — photo + nom overlay (les 6 services vedettes)
  const featured = TEMPLATE_SERVICES.slice(0, 6)

  return (
    <div className="tpl-editorial relative mx-auto max-w-md px-6 pt-10 pb-28 text-center">
      {/* Bouton cloche flottant — glassmorphique (top-right) */}
      <button
        onClick={() => setView('concierge')}
        className="tpl-ed-bell absolute right-5 top-5 z-20 flex size-12 items-center justify-center rounded-full"
        aria-label="Conciergerie"
      >
        <BellRing className="size-5 text-white" />
      </button>

      {/* Logo centré — initiale/sparkle si le fichier logo est introuvable */}
      <div className="mb-6 flex justify-center">
        {config.logoUrl ? (
          <SafeImg
            srcs={[config.logoUrl]}
            alt={config.name}
            className="size-16 rounded-full object-cover ring-1 ring-white/20"
            fallback={
              <div className="flex size-16 items-center justify-center rounded-full bg-white/[0.04] ring-1 ring-white/10">
                <Sparkles className="size-7 text-[#B01E23]" />
              </div>
            }
          />
        ) : (
          <div className="flex size-16 items-center justify-center rounded-full bg-white/[0.04] ring-1 ring-white/10">
            <Sparkles className="size-7 text-[#B01E23]" />
          </div>
        )}
      </div>

      {/* Salutation Playfair centrée */}
      <p className="tpl-ed-eyebrow">Bienvenue</p>
      <h1 className="tpl-ed-hero mt-2 text-[34px] font-bold leading-tight text-white">
        {greeting}{location.guestName ? `, ${location.guestName}` : ''}
      </h1>
      <p className="tpl-ed-hotel mt-3 text-base font-semibold tracking-[0.18em] uppercase">
        {config.name}
      </p>
      <p className="mt-1.5 text-[11px] text-white/40">
        {config.city ? `Le meilleur de ${config.city}` : `Chambre ${location.ref}`}
        {weather && ` · ${weather.temperature}°C · ${weather.label}`}
      </p>

      {/* Diviseur décoratif */}
      <div className="tpl-ed-divider my-8" />

      {/* Rail d'icônes circulaires — scroll horizontal */}
      <div className="-mx-6 mb-9 flex gap-4 overflow-x-auto px-6 pb-2" role="list" aria-label="Catégories">
        {circles.map((c) => (
          <button
            key={c.id}
            onClick={() => setView(c.id as RoomView)}
            className="flex shrink-0 flex-col items-center gap-2"
            aria-label={c.label}
          >
            <span className="tpl-ed-circle flex size-16 items-center justify-center rounded-full text-sm font-bold tracking-[0.15em] text-white">
              {c.initials}
            </span>
            <span className="max-w-[64px] truncate text-[10px] font-medium uppercase tracking-wider text-white/50">{c.label}</span>
          </button>
        ))}
      </div>

      {/* Section label */}
      <p className="tpl-ed-eyebrow mb-5">La Collection</p>

      {/* Grille de cartes circulaires (photo + nom overlay) */}
      <div className="grid grid-cols-2 gap-x-5 gap-y-7">
        {featured.map((s) => (
          <button
            key={s.id}
            onClick={() => setView(s.id as RoomView)}
            className="flex flex-col items-center gap-2.5"
            aria-label={s.label}
          >
            <span className="tpl-ed-card relative block size-32 overflow-hidden rounded-full">
              <SmartImg
                sources={roomCardImageSources(s.id)}
                alt={s.label}
                className="size-full"
                imgClassName="transition duration-500 hover:scale-105"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <span className="absolute inset-x-0 bottom-3 flex justify-center">
                <span className="flex size-9 items-center justify-center rounded-full bg-white text-black shadow-md">
                  <s.icon className="size-4" />
                </span>
              </span>
            </span>
            <span className="text-xs font-semibold text-white">{s.label}</span>
          </button>
        ))}
      </div>

      {/* Spécialités du Chef — rail horizontal (petits cercles) */}
      {offers.length > 0 && (
        <>
          <p className="tpl-ed-eyebrow mt-10 mb-4">Spécialités du Chef</p>
          <div className="-mx-6 flex gap-4 overflow-x-auto px-6 pb-2">
            {offers.map((o) => (
              <button
                key={o.id}
                onClick={() => setView('menu')}
                className="flex w-32 shrink-0 flex-col items-center gap-2 text-center"
              >
                <span className="block size-20 overflow-hidden rounded-full ring-1 ring-white/10">
                  <SmartImg
                    sources={o.photoUrl ? [o.photoUrl, ...roomCardImageSources('menu')] : roomCardImageSources('menu')}
                    alt={o.name}
                    className="size-full"
                  />
                </span>
                <span className="text-[10px] font-medium leading-tight text-white/80">{o.name}</span>
                <span className="text-[11px] font-bold text-[#B01E23]">{formatFCFA(o.price)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Pilule noire pleine largeur — action principale */}
      <button
        onClick={() => setView('menu')}
        className="tpl-ed-cta mt-10 flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-bold uppercase tracking-[0.25em]"
      >
        Découvrir <ArrowRight className="size-4" />
      </button>

      {/* Flash message — panneau glassmorphique */}
      {config.flashMessage && (
        <div className="tpl-ed-glass mt-6 flex items-start gap-3 rounded-2xl px-5 py-4 text-left">
          <Megaphone className="mt-0.5 size-4 shrink-0 text-[#B01E23]" />
          <p className="text-xs font-medium leading-snug text-white/80">{config.flashMessage}</p>
        </div>
      )}
    </div>
  )
}

// ============================================================
// 2. ARTISAN — Marketplace Chaleureux (cream + crimson)
// ------------------------------------------------------------
// Esthétique marketplace éditoriale : fond crème #F6F1EC, cramoisi
// #A93226 (accents), titres serif (Playfair), grille 2 colonnes de
// cartes colorées avec cœur flottant, bannière promo sombre,
// barre d'onglets bas (5 icônes).
// ============================================================
function ArtisanHome({ config, location, qrToken, lang, weather, greeting, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
  weather: { temperature: number; label: string; advice: string } | null
  greeting: string
  setView: (v: RoomView) => void
  p: Palette
}) {
  const offers = useTemplateOffers(qrToken)
  // Couleurs de fond alternées (tons chauds marketplace)
  const cardBgs = [
    'bg-[#F4E4D8]', 'bg-[#E8DCC8]', 'bg-[#F0D9CE]', 'bg-[#DCE4D8]',
    'bg-[#EFE0D0]', 'bg-[#E5D5C0]', 'bg-[#F2E2D2]', 'bg-[#DCE0D8]',
    'bg-[#F0DBD0]', 'bg-[#E2DCC8]', 'bg-[#E8D8C8]', 'bg-[#DCE5DC]',
  ]

  return (
    <div className="tpl-artisan mx-auto max-w-md px-4 pb-28">
      {/* En-tête — avatar + Bienvenue + recherche + cloche */}
      <header className="flex items-center gap-3 pt-5 pb-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#A93226] text-sm font-bold text-white">
          {(location.guestName ?? config.name ?? 'H').charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-medium uppercase tracking-wide text-[#2A1F1A]/50">Bienvenue</p>
          <p className="truncate text-sm font-bold text-[#2A1F1A]">{location.guestName ?? config.name}</p>
        </div>
        <button
          onClick={() => setView('tourism')}
          className="flex size-10 items-center justify-center rounded-2xl bg-white text-[#2A1F1A] shadow-sm ring-1 ring-[#A93226]/10 transition active:scale-95"
          aria-label="Rechercher"
        >
          <Search className="size-4" />
        </button>
        <button
          onClick={() => setView('concierge')}
          className="relative flex size-10 items-center justify-center rounded-2xl bg-white text-[#2A1F1A] shadow-sm ring-1 ring-[#A93226]/10 transition active:scale-95"
          aria-label="Notifications"
        >
          <BellRing className="size-4" />
          <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[#A93226]" />
        </button>
      </header>

      {/* Bannière promo — carte sombre arrondie */}
      <div className="relative mt-2 overflow-hidden rounded-3xl bg-[#1F1814] px-5 py-6 text-white shadow-md">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#E8DCC8]/60">Marché local</p>
        <h2 className="tpl-art-serif mt-1.5 text-2xl leading-tight">
          {config.flashMessage ?? `Le meilleur de ${config.city ?? config.name}`}
        </h2>
        <p className="mt-2 text-xs text-white/60">
          {config.name} · Chambre {location.ref}
          {weather && ` · ${weather.temperature}°C`}
        </p>
        <button
          onClick={() => setView('menu')}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#A93226] px-5 py-2.5 text-xs font-bold text-white transition active:scale-95"
        >
          Réserver <ArrowRight className="size-3.5" />
        </button>
        <span className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-[#A93226]/15" aria-hidden />
        <span className="pointer-events-none absolute -bottom-10 right-12 size-20 rounded-full bg-[#E8DCC8]/5" aria-hidden />
      </div>

      {/* Section Services — serif + Voir tout › */}
      <div className="mt-7 mb-3 flex items-end justify-between">
        <h3 className="tpl-art-serif text-2xl font-bold text-[#2A1F1A]">Services</h3>
        <button
          onClick={() => setView('services')}
          className="text-xs font-semibold text-[#A93226] transition active:scale-95"
        >
          Voir tout ›
        </button>
      </div>

      {/* Grille 2 colonnes — cartes colorées + cœur flottant */}
      <div className="grid grid-cols-2 gap-3">
        {TEMPLATE_SERVICES.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setView(s.id as RoomView)}
            className={cn(
              'relative flex flex-col gap-2 rounded-3xl p-4 text-left shadow-sm ring-1 ring-black/5 transition active:scale-[0.98]',
              cardBgs[i % cardBgs.length],
            )}
            aria-label={s.label}
          >
            <span className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-full bg-white/80 text-[#A93226] shadow-sm backdrop-blur">
              <Heart className="size-3.5" />
            </span>
            <span className="flex size-11 items-center justify-center rounded-2xl bg-white/60 text-[#A93226]">
              <s.icon className="size-5" />
            </span>
            <div className="mt-1">
              <p className="text-sm font-bold leading-tight text-[#2A1F1A]">{s.label}</p>
              <p className="mt-0.5 text-[10px] leading-tight text-[#2A1F1A]/55">{s.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Spécialités — 2 colonnes photo + prix */}
      {offers.length > 0 && (
        <>
          <div className="mt-7 mb-3 flex items-end justify-between">
            <h3 className="tpl-art-serif text-2xl font-bold text-[#2A1F1A]">Spécialités</h3>
            <button onClick={() => setView('menu')} className="text-xs font-semibold text-[#A93226]">Voir tout ›</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {offers.slice(0, 4).map((o, i) => (
              <button
                key={o.id}
                onClick={() => setView('menu')}
                className={cn(
                  'relative flex flex-col gap-2 overflow-hidden rounded-3xl text-left shadow-sm ring-1 ring-black/5 transition active:scale-[0.98]',
                  cardBgs[(i + 4) % cardBgs.length],
                )}
              >
                <span className="aspect-[4/3] w-full overflow-hidden">
                  <SmartImg sources={o.photoUrl ? [o.photoUrl, ...roomCardImageSources('menu')] : roomCardImageSources('menu')} alt={o.name} className="size-full" />
                </span>
                <div className="flex items-center justify-between gap-2 p-3 pt-1">
                  <p className="truncate text-xs font-bold text-[#2A1F1A]">{o.name}</p>
                  <p className="text-[11px] font-bold text-[#A93226]">{formatFCFA(o.price)}</p>
                </div>
                <span className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-full bg-white/80 text-[#A93226] shadow-sm backdrop-blur">
                  <Heart className="size-3.5" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Barre d'onglets bas — 5 icônes (home, concierge, séjour, events, aide) */}
      <nav className="tpl-art-tabbar fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md items-center justify-around bg-white px-2 py-2.5 shadow-[0_-4px_20px_rgba(42,31,26,0.08)]">
        {[
          { icon: Home, target: 'home' as RoomView, label: 'Accueil' },
          { icon: ConciergeBell, target: 'concierge' as RoomView, label: 'Conciergerie' },
          { icon: ReceiptText, target: 'orders' as RoomView, label: 'Séjour' },
          { icon: CalendarHeart, target: 'events' as RoomView, label: 'Événements' },
          { icon: ShieldCheck, target: 'incidents' as RoomView, label: 'Aide' },
        ].map((tab) => (
          <button
            key={tab.label}
            onClick={() => setView(tab.target)}
            className="flex flex-1 flex-col items-center gap-1 py-1 text-[#2A1F1A]/50 transition active:scale-95"
            aria-label={tab.label}
          >
            <tab.icon className="size-5" />
            <span className="text-[9px] font-semibold">{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

// ============================================================
// 3. BEAUTY — Luxe Minimaliste (cream + black + sparkles ✦)
// ------------------------------------------------------------
// Esthétique éditoriale beauté : fond crème #E8E4DC, noir #0D0D0D
// (boutons, cartes, badges), Playfair Display + motifs ✦ (sparkles),
// underscore "_" décoratif, barres noires pleine largeur avec flèche
// diagonale ↙, navigation pilule noire en bas.
// ============================================================
function BeautyHome({ config, location, qrToken, lang, weather, greeting, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
  weather: { temperature: number; label: string; advice: string } | null
  greeting: string
  setView: (v: RoomView) => void
  p: Palette
}) {
  const offers = useTemplateOffers(qrToken)

  return (
    <div className="tpl-beauty relative mx-auto max-w-md px-6 pb-32 pt-9">
      {/* Label vertical rotatif sur le bord gauche */}
      <span
        className="tpl-bty-vert pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-[0.5em] text-[#0D0D0D]/40"
        aria-hidden
      >
        Hôtel · Services
      </span>

      {/* Motifs ✦ décoratifs (sparkles) */}
      <span className="pointer-events-none absolute right-6 top-10 text-lg text-[#0D0D0D]/30" aria-hidden>✦</span>
      <span className="pointer-events-none absolute left-12 top-32 text-xs text-[#0D0D0D]/25" aria-hidden>✦</span>
      <span className="pointer-events-none absolute right-10 bottom-44 text-sm text-[#0D0D0D]/25" aria-hidden>✦</span>
      <span className="pointer-events-none absolute left-10 bottom-24 text-[10px] text-[#0D0D0D]/20" aria-hidden>✦</span>

      {/* Logo centré ✦ [hotelName] ✦ — masqué proprement si introuvable */}
      <div className="text-center">
        {config.logoUrl && (
          <SafeImg
            srcs={[config.logoUrl]}
            alt={config.name}
            className="mx-auto mb-3 size-12 rounded-full object-cover ring-1 ring-[#0D0D0D]/15"
            fallback={<span className="hidden" aria-hidden />}
          />
        )}
        <p className="tpl-bty-logo text-base font-bold tracking-[0.25em] text-[#0D0D0D]">
          ✦ {config.name} ✦
        </p>
      </div>

      {/* Hero — grand titre serif + underscore "_" + paragraphe + CTA noir */}
      <div className="mt-10">
        <p className="tpl-bty-eyebrow mb-2 text-[10px] font-bold uppercase tracking-[0.4em] text-[#0D0D0D]/50">
          {greeting}{location.guestName ? `, ${location.guestName}` : ''}
        </p>
        <h1 className="tpl-bty-hero text-[36px] font-bold leading-[1.05] text-[#0D0D0D]">
          Votre séjour
          <br />
          de rêve<span className="tpl-bty-underscore">_</span>
        </h1>
        <p className="mt-4 text-xs leading-relaxed text-[#0D0D0D]/60">
          {config.city ? `Le meilleur de ${config.city}, ` : ''}au creux de votre chambre {location.ref}.
          {weather ? ` ${weather.temperature}°C · ${weather.label}.` : ''}
        </p>

        {/* Barre noire pleine largeur — CTA + flèche diagonale ↙ */}
        <button
          onClick={() => setView('menu')}
          className="tpl-bty-cta mt-5 flex w-full items-center justify-between gap-3 bg-[#0D0D0D] px-5 py-4 text-white transition active:scale-[0.98]"
        >
          <span className="text-xs font-bold uppercase tracking-[0.3em]">Commencer</span>
          <ArrowRight className="size-4 rotate-45" />
        </button>
      </div>

      {/* Section Services ✦ */}
      <div className="mt-10 mb-4 flex items-end justify-between">
        <h3 className="tpl-bty-section text-xl font-bold text-[#0D0D0D]">
          Services <span className="text-sm">✦</span>
        </h3>
        <button
          onClick={() => setView('services')}
          className="text-[10px] font-bold uppercase tracking-widest text-[#0D0D0D]/60 transition active:scale-95"
        >
          Tout voir
        </button>
      </div>

      {/* Liste services — cartes noires, texte serif blanc + flèche ↙ */}
      <div className="space-y-3">
        {TEMPLATE_SERVICES.slice(0, 6).map((s) => (
          <button
            key={s.id}
            onClick={() => setView(s.id as RoomView)}
            className="tpl-bty-card group flex w-full items-center gap-4 bg-[#0D0D0D] px-5 py-4 text-left transition active:scale-[0.98]"
            aria-label={s.label}
          >
            <s.icon className="size-5 shrink-0 text-white/80" strokeWidth={1.5} />
            <div className="min-w-0 flex-1">
              <p className="tpl-bty-card-title truncate text-sm font-semibold text-white">{s.label}</p>
              <p className="truncate text-[10px] text-white/45">{s.desc}</p>
            </div>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition group-hover:bg-white/20">
              <ArrowRight className="size-3.5 rotate-45" strokeWidth={2} />
            </span>
          </button>
        ))}
      </div>

      {/* Spécialités — liste textuelle avec prix */}
      {offers.length > 0 && (
        <>
          <div className="mt-9 mb-3 flex items-end justify-between">
            <h3 className="tpl-bty-section text-xl font-bold text-[#0D0D0D]">
              Spécialités <span className="text-sm">✦</span>
            </h3>
          </div>
          <ul className="divide-y divide-[#0D0D0D]/10">
            {offers.slice(0, 3).map((o) => (
              <li key={o.id}>
                <button
                  onClick={() => setView('menu')}
                  className="flex w-full items-center justify-between py-3 text-left transition active:opacity-70"
                >
                  <span className="tpl-bty-list-name text-sm font-medium text-[#0D0D0D]">{o.name}</span>
                  <span className="text-xs font-bold text-[#0D0D0D]">{formatFCFA(o.price)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Flash message — bloc avec barre verticale noire */}
      {config.flashMessage && (
        <div className="mt-7 border-l-2 border-[#0D0D0D] pl-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-[#0D0D0D]/50">Information</p>
          <p className="mt-1 text-xs leading-relaxed text-[#0D0D0D]/75">{config.flashMessage}</p>
        </div>
      )}

      {/* Navigation pilule noire — bas (icônes blanches) */}
      <nav className="tpl-bty-nav fixed inset-x-0 bottom-5 z-30 mx-auto flex w-[calc(100%-3rem)] max-w-md items-center justify-around rounded-full bg-[#0D0D0D] px-2 py-3 shadow-xl">
        {[
          { icon: Home, target: 'home' as RoomView, label: 'Accueil' },
          { icon: Search, target: 'tourism' as RoomView, label: 'Explorer' },
          { icon: Heart, target: 'orders' as RoomView, label: 'Favoris' },
          { icon: User, target: 'concierge' as RoomView, label: 'Profil' },
        ].map((tab) => (
          <button
            key={tab.label}
            onClick={() => setView(tab.target)}
            className="flex size-10 items-center justify-center rounded-full text-white/70 transition active:scale-95 hover:text-white"
            aria-label={tab.label}
          >
            <tab.icon className="size-4" strokeWidth={1.5} />
          </button>
        ))}
      </nav>
    </div>
  )
}

// ============================================================
// 5. ROOMSERVICE — Room Service Élégance (crème + violet)
// ------------------------------------------------------------
// Reproduction fidèle du design de la page visiteur (VisitorMode)
// adaptée à la chambre : crème #FAF6EF / violet #7C3AED, Georgia
// serif, chips arrondis, cartes images avec accordéon, CTA
// « Contacter l'hôtel », événements, plan interactif et
// formulaire « Une question ? ». Mode sombre violet nuit
// #160D26 (bouton dans l'en-tête, persisté).
// ============================================================

const RS_CATS: Array<{ id: string; label: string; short: string; emoji: string; img: string; desc: string; view: RoomView; cta: string }> = [
  {
    id: 'menu',
    label: 'Room Service',
    short: 'Commander',
    emoji: '🍽️',
    img: 'https://images.unsplash.com/photo-1484723091739-30a097e8f929?w=800&h=500&fit=crop',
    desc: 'Petit-déjeuner, déjeuner, dîner — servi directement dans votre chambre, à l\'heure qui vous convient.',
    view: 'menu',
    cta: 'Voir tout le menu',
  },
  {
    id: 'minibar',
    label: 'Minibar',
    short: 'Minibar',
    emoji: '🍸',
    img: 'https://images.unsplash.com/photo-1437418747212-8d9709afab22?w=800&h=500&fit=crop',
    desc: 'Boissons fraîches, vins et collations — consommés en quelques touches depuis votre chambre.',
    view: 'minibar',
    cta: 'Ouvrir le minibar',
  },
  {
    id: 'housekeeping',
    label: 'Ménage & Spa',
    short: 'Ménage',
    emoji: '🛏️',
    img: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=800&h=500&fit=crop',
    desc: 'Nettoyage, serviettes fraîches, spa et bien-être — sur simple demande, en un instant.',
    view: 'services',
    cta: 'Demander un service',
  },
  {
    id: 'restaurant',
    label: 'Restaurant',
    short: 'Restaurant',
    emoji: '🥂',
    img: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&h=500&fit=crop',
    desc: 'Réservez votre table dans le restaurant de l\'hôtel et laissez-vous guider par nos saveurs.',
    view: 'restaurant',
    cta: 'Réserver une table',
  },
  {
    id: 'concierge',
    label: 'Conciergerie',
    short: 'Conciergerie',
    emoji: '🛎️',
    img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&h=500&fit=crop',
    desc: 'Une demande particulière ? Notre réception vous répond en direct, 24h/24.',
    view: 'concierge',
    cta: 'Parler à la réception',
  },
  {
    id: 'tourism',
    label: 'Visiter la ville',
    short: 'Visiter',
    emoji: '🗺️',
    img: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&h=500&fit=crop',
    desc: 'Plages, excursions et découvertes recommandées par l\'hôtel pour un séjour inoubliable.',
    view: 'tourism',
    cta: 'Explorer la ville',
  },
]

function RoomServiceHome({ config, location, qrToken, greeting, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  greeting: string
  setView: (v: RoomView) => void
}) {
  const [offers, setOffers] = useState<Array<{ id: string; name: string; price: number; photoUrl: string | null }>>([])
  const [events, setEvents] = useState<HotelEventItem[]>([])
  const [openCat, setOpenCat] = useState<string | null>('menu')
  const [qForm, setQForm] = useState({ name: '', phone: '', message: '' })
  const [qBusy, setQBusy] = useState(false)
  const [qSentRef, setQSentRef] = useState<string | null>(null)
  const [qError, setQError] = useState<string | null>(null)

  // Thème clair / sombre — PARTAGÉ avec toute l'app (home + sous-vues)
  // via le contexte de thème : un seul bouton bascule tout, persisté
  // (avant : état local « hotel_room_dark » désynchronisé des sous-vues).
  const { theme: rsTheme, toggle: toggleDark } = useContext(HotelThemeCtx)
  const vDark = rsTheme === 'dark'

  // Chargement : spécialités du chef (menu) + événements publics
  useEffect(() => {
    fetch(`/api/hotel/menu?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.ok || !Array.isArray(j.data?.items)) return
        const items = j.data.items as Array<{ id: string; name: string; price: number; photoUrl: string | null; isFeatured: boolean }>
        const featured = items.filter((i) => i.isFeatured)
        const picked = (featured.length > 0 ? featured : items).slice(0, 4)
        setOffers(picked.map(({ id, name, price, photoUrl }) => ({ id, name, price, photoUrl })))
      })
      .catch(() => { /* silent */ })
    fetch(`/api/hotel/events?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && Array.isArray(j.data?.events)) setEvents(j.data.events) })
      .catch(() => { /* silent */ })
  }, [qrToken])

  /** Clic sur un chip → ouvre la rubrique + scroll doux. */
  const goToCat = (id: string) => {
    setOpenCat(id)
    window.setTimeout(() => {
      document.getElementById(`rs-cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
  }

  /** Envoi « Une question ? » → demande type 'info' transmise à la réception. */
  const sendQuestion = async () => {
    if (qForm.message.trim().length === 0) {
      setQError('Écrivez votre question avant d\'envoyer.')
      return
    }
    setQBusy(true)
    setQError(null)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: 'info',
          guestName: qForm.name.trim() || undefined,
          guestPhone: qForm.phone.trim() || undefined,
          details: `Chambre ${location.ref} — ${qForm.message.trim()}`,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setQSentRef(json.data?.request?.requestRef ?? 'DEM')
        try { parler('Merci. Votre question a été transmise à notre équipe.') } catch { /* ignore */ }
      } else {
        setQError(json?.error ?? 'Envoi impossible — réessayez.')
      }
    } catch {
      setQError('Erreur réseau — vérifiez votre connexion.')
    }
    setQBusy(false)
  }

  const hotelInitial = (config.name ?? 'H').trim()[0]?.toUpperCase() ?? 'H'
  const hotelPhone = config.phone || config.conciergePhone || null

  // Palette claire / sombre — identique à la page visiteur
  const V = vDark ? {
    page: 'bg-[#160D26]', headerBg: 'bg-[#160D26]/90', headerBorder: 'border-[#2E1F47]',
    textMain: 'text-[#F5F0FA]', textSoft: 'text-[#B9AECB]', textFaint: 'text-[#7E7194]',
    card: 'bg-[#1F1433] border border-[#31214E] shadow-sm',
    cardSoft: 'bg-[#241738]',
    chipOff: 'bg-[#241738] text-[#EDE6F7] shadow-sm border border-[#3A2A58]',
    itemCard: 'bg-[#241738] border border-[#3A2A58]',
    empty: 'bg-[#241738] text-[#B9AECB]',
    accentText: 'text-[#A855F7]',
    accentChip: 'bg-[#A855F7]/15 text-[#C084FC]',
    price: 'bg-[#A855F7]/15 text-[#C084FC]',
    contactCard: 'bg-[#1F1433]',
    contactQuestion: 'bg-[#A855F7]/10 text-[#E9D5FF]',
    overlay: 'from-[#160D26]/85 via-[#160D26]/30 to-transparent',
  } : {
    page: 'bg-[#FAF6EF]', headerBg: 'bg-[#FAF6EF]/90', headerBorder: 'border-[#ECE4D4]',
    textMain: 'text-[#241634]', textSoft: 'text-[#6E655B]', textFaint: 'text-[#A39780]',
    card: 'bg-white border border-[#EDE6DA] shadow-sm',
    cardSoft: 'bg-[#F4EEE2]',
    chipOff: 'bg-white text-[#241634] shadow-sm border border-[#EDE6DA]',
    itemCard: 'bg-white border border-[#F0E9DB]',
    empty: 'bg-[#F4EEE2] text-[#6E655B]',
    accentText: 'text-[#7C3AED]',
    accentChip: 'bg-[#7C3AED]/10 text-[#7C3AED]',
    price: 'bg-[#7C3AED]/10 text-[#7C3AED]',
    contactCard: 'bg-white',
    contactQuestion: 'bg-[#F5F0FF] text-[#5B21B6]',
    overlay: 'from-[#241634]/85 via-[#241634]/30 to-transparent',
  }
  const hasGps = typeof config.lat === 'number' && typeof config.lng === 'number' && config.lat !== null && config.lng !== null
  const mapsUrl = hasGps ? `https://www.google.com/maps/dir/?api=1&destination=${config.lat},${config.lng}` : null

  return (
    <div className={cn('fixed inset-0 z-50 overflow-y-auto', V.page)}>
      {/* En-tête sticky — médaillon + hôtel + chambre + bascule clair/sombre */}
      <header className={cn('sticky top-0 z-10 border-b backdrop-blur', V.headerBg, V.headerBorder)}>
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
          {/* Logo de l'hôtel (Paramètres) — médaillon initiale si absent/introuvable */}
          {config.logoUrl ? (
            <SafeImg
              srcs={[config.logoUrl]}
              alt={`Logo ${config.name}`}
              className="size-11 shrink-0 rounded-2xl bg-white object-cover shadow-md shadow-[#A855F7]/25 ring-1 ring-[#7C3AED]/20"
              fallback={
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-lg font-black text-white shadow-md shadow-[#A855F7]/25">
                  {hotelInitial}
                </div>
              }
            />
          ) : (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-lg font-black text-white shadow-md shadow-[#A855F7]/25">
              {hotelInitial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-serif text-base font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              {config.name ?? 'Bienvenue'}
            </p>
            <p className={cn('text-[10px] font-semibold uppercase tracking-wider', V.textFaint)}>
              Chambre {location.ref} · Room Service
            </p>
          </div>
          {/* Bascule mode sombre / clair (persistée) */}
          <button
            type="button"
            onClick={toggleDark}
            aria-label={vDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            title={vDark ? 'Mode clair' : 'Mode sombre'}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#A855F7]/30 bg-[#7C3AED]/10 transition active:scale-90"
          >
            {vDark ? <Sun className="size-4 text-[#FDE68A]" /> : <Moon className="size-4 text-[#7C3AED]" />}
          </button>
          <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-bold', V.accentChip)}>Room Service</span>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pb-16">
        {/* Hero — Que souhaitez-vous commander ? */}
        <section className="pb-4 pt-6">
          <p className={cn('text-[11px] font-bold uppercase tracking-widest', V.accentText)}>
            {greeting}{location.guestName ? `, ${location.guestName}` : ''}
          </p>
          <h1 className={cn('mt-1.5 font-serif text-3xl font-bold leading-tight', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
            Que souhaitez-vous
            <br />
            commander&nbsp;<span className={V.accentText}>?</span>
          </h1>
          <p className={cn('mt-2 text-xs leading-relaxed', V.textSoft)}>
            Room service, minibar, ménage et tous les services de l&apos;hôtel — directement depuis votre chambre.
          </p>
          {/* Chips catégories */}
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {RS_CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => goToCat(c.id)}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95',
                  openCat === c.id ? 'bg-[#7C3AED] text-white shadow-md shadow-[#7C3AED]/25' : V.chipOff,
                )}
              >
                <span aria-hidden>{c.emoji}</span> {c.short}
              </button>
            ))}
            {/* Contact — scroll vers le bloc « Contacter l'hôtel » */}
            <button
              type="button"
              onClick={() => document.getElementById('rs-contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95', V.chipOff)}
            >
              <span aria-hidden>📞</span> Contact
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('rs-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95', V.chipOff)}
            >
              <span aria-hidden>🗺️</span> Plan
            </button>
          </div>
        </section>

        {/* Flash du jour — information paramétrable (Paramètres du dashboard) */}
        {config.flashMessage && (
          <section className="pb-4">
            <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] px-4 py-3 text-white shadow-md shadow-[#7C3AED]/20">
              <Megaphone className="size-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-90">Information</p>
                <p className="truncate text-xs font-bold leading-tight">{config.flashMessage}</p>
              </div>
            </div>
          </section>
        )}

        {/* Rubriques — cartes image + accordéon (design page visiteur) */}
        <section className="space-y-4">
          {RS_CATS.map((cat, catIdx) => {
            const isOpen = openCat === cat.id
            const isMenu = cat.id === 'menu'
            return (
              <div key={cat.id} id={`rs-cat-${cat.id}`} className={cn('overflow-hidden rounded-3xl shadow-sm', V.card)}>
                {/* En-tête image */}
                <button
                  type="button"
                  onClick={() => setOpenCat(isOpen ? null : cat.id)}
                  className="relative block w-full text-left"
                  aria-expanded={isOpen}
                >
                  <SafeImg
                    srcs={[cat.img]}
                    alt={cat.label}
                    className="h-32 w-full object-cover"
                    fallback={<div className="h-32 w-full bg-gradient-to-br from-[#7C3AED]/80 via-[#5B21B6] to-[#241634]" />}
                  />
                  <div className={cn('absolute inset-0 bg-gradient-to-t', V.overlay)} />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-white/70">{`0${catIdx + 1}`}</p>
                      <h2 className="truncate font-serif text-lg font-bold text-white" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        {cat.emoji} {cat.label}
                      </h2>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                      {isMenu && offers.length > 0 ? `${offers.length} plats` : 'Découvrir'}
                    </span>
                  </div>
                </button>
                {/* Contenu accordéon */}
                {isOpen && (
                  <div className="space-y-3 p-4">
                    {/* Room Service — spécialités du chef (menu réel de l'hôtel) */}
                    {isMenu && offers.length > 0 && offers.map((o) => (
                      <div key={o.id} className={cn('flex gap-3 rounded-2xl p-3', V.itemCard)}>
                        <SafeImg
                          srcs={[o.photoUrl, cat.img]}
                          alt={o.name}
                          className="size-16 shrink-0 rounded-xl object-cover"
                          fallback={
                            <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-[#F1EADC] text-xl" aria-hidden>
                              🍽️
                            </div>
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-sm font-bold leading-tight', V.textMain)}>{o.name}</p>
                          <p className={cn('mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black', V.price)}>{formatFCFA(o.price)}</p>
                        </div>
                      </div>
                    ))}
                    {/* Description de la rubrique */}
                    {(!isMenu || offers.length === 0) && (
                      <p className={cn('rounded-2xl px-4 py-3 text-xs', V.empty)}>{cat.desc}</p>
                    )}
                    {/* CTA — ouvre la vue correspondante */}
                    <button
                      type="button"
                      onClick={() => setView(cat.view)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-md shadow-[#7C3AED]/25 transition active:scale-[0.98]"
                    >
                      {cat.cta} <ArrowRight className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </section>

        {/* Contacter l'hôtel — CTA juste sous les services proposés */}
        <section className="mt-6" id="rs-contact">
          <div className={cn('flex flex-wrap items-center gap-3 rounded-3xl border border-[#7C3AED]/25 p-4 shadow-sm', V.contactCard)}>
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-white shadow-md shadow-[#A855F7]/25">
              <Phone className="size-5" />
            </div>
            <div className="min-w-[140px] flex-1">
              <p className={cn('text-sm font-bold', V.textMain)}>Contacter l&apos;hôtel</p>
              <p className={cn('text-[10px]', V.textSoft)}>Réception disponible 24h/24 · Chambre {location.ref}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {hotelPhone && (
                <a
                  href={`tel:${hotelPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-2 text-[11px] font-bold text-white shadow-md shadow-[#7C3AED]/25 transition active:scale-95"
                >
                  <Phone className="size-3.5" /> Appeler
                </a>
              )}
              <button
                type="button"
                onClick={() => document.getElementById('rs-question')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={cn('flex items-center gap-1.5 rounded-xl border border-[#A855F7]/40 px-3 py-2 text-[11px] font-bold transition active:scale-95', V.contactQuestion)}
              >
                <MessageCircle className="size-3.5" /> Question
              </button>
            </div>
          </div>
        </section>

        {/* Événements à venir (public) */}
        {events.length > 0 && (
          <section className="mt-6" id="rs-events">
            <h2 className={cn('mb-3 flex items-center gap-2 font-serif text-lg font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              🎊 Événements à venir
            </h2>
            <div className="space-y-2.5">
              {events.slice(0, 5).map((ev) => {
                const d = new Date(ev.eventDate)
                return (
                  <div key={ev.id} className={cn('flex items-center gap-3 rounded-2xl p-3 shadow-sm', V.card)}>
                    <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#7C3AED] text-white">
                      <span className="text-[9px] font-bold uppercase leading-none">{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>
                      <span className="text-base font-black leading-tight">{d.getDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm font-bold', V.textMain)}>{ev.emoji} {ev.title}</p>
                      <p className={cn('text-[10px]', V.textSoft)}>
                        {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        {ev.location ? ` · ${ev.location}` : ''}
                        {ev.price > 0 ? ` · ${ev.price} FCFA` : ' · Gratuit'}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Plan de l'hôtel — même modèle que la page visiteur */}
        <section className="mt-6" id="rs-plan">
          <h2 className={cn('mb-3 flex items-center gap-2 font-serif text-lg font-bold', V.textMain)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
            🗺️ Plan de l&apos;hôtel
          </h2>
          <div className={cn('rounded-3xl p-3 shadow-sm', V.card)}>
            <HotelMapInteractive location={location} p={vDark ? VISITOR_PALETTE_DARK : VISITOR_PALETTE} />
            {/* Adresse + Google Maps */}
            <div className={cn('mt-3 flex items-center gap-3 rounded-2xl p-3', V.cardSoft)}>
              <MapPin className="size-4 shrink-0 text-[#7C3AED]" />
              <div className="min-w-0 flex-1">
                <p className={cn('text-xs font-bold', V.textMain)}>{config.address ?? 'Adresse non renseignée'}</p>
                <p className={cn('text-[10px]', V.textFaint)}>Touchez un lieu sur le plan pour l&apos;itinéraire</p>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1 rounded-xl bg-[#7C3AED] px-3 py-2 text-[10px] font-bold text-white shadow-md shadow-[#7C3AED]/25"
                >
                  <Navigation className="size-3.5" /> Maps
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Une question ? — formulaire (demande type 'info', badge Chambre côté staff) */}
        <section className="mt-6" id="rs-question">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] p-5 shadow-lg shadow-[#7C3AED]/20">
            <h2 className="font-serif text-xl font-bold text-white" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              Une question&nbsp;?
            </h2>
            <p className="mt-1 text-xs text-white/80">Notre équipe est disponible pour vous renseigner.</p>

            {qSentRef ? (
              /* État succès */
              <div className="mt-4 rounded-2xl bg-white/10 p-4 text-center backdrop-blur">
                <CheckCircle2 className="mx-auto size-10 text-white" />
                <p className="mt-2 text-sm font-bold text-white">Question envoyée&nbsp;!</p>
                <p className="mt-1 text-[11px] text-white/80">
                  Référence <span className="font-black">{qSentRef}</span> — notre équipe vous répond très vite.
                </p>
                <button
                  type="button"
                  onClick={() => { setQSentRef(null); setQForm({ name: '', phone: '', message: '' }) }}
                  className="mt-3 rounded-xl bg-white/15 px-4 py-2 text-[11px] font-bold text-white"
                >
                  Poser une autre question
                </button>
              </div>
            ) : (
              /* Formulaire */
              <div className="mt-4 space-y-2.5">
                <input
                  value={qForm.name}
                  onChange={(e) => setQForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Votre nom (optionnel)"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                <input
                  value={qForm.phone}
                  onChange={(e) => setQForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Votre téléphone (optionnel)"
                  inputMode="tel"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                <textarea
                  value={qForm.message}
                  onChange={(e) => setQForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Votre question…"
                  rows={3}
                  className="w-full resize-none rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                {qError && <p className="text-[11px] font-semibold text-[#FBCFE8]">{qError}</p>}
                <button
                  type="button"
                  onClick={sendQuestion}
                  disabled={qBusy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-black text-[#5B21B6] shadow-md transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  {qBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {qBusy ? 'Envoi en cours…' : 'Envoyer ma question'}
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
