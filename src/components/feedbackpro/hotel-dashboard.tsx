'use client'

// ============================================================
// HotelDashboard — Centre de Supervision Hôtelière
// ------------------------------------------------------------
// Dashboard hotelier pour le secteur HotelHub.
// Design Tropical/Resort : turquoise #2F3EA8 + corail #F87171.
//
// Onglets :
//   Supervision : Vue d'ensemble, Commandes, Demandes, Signalements, Feedback
//   Services    : Menu, QR Codes, Tourisme, Staff
//   Admin       : Paramètres
// ============================================================

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  LayoutDashboard, UtensilsCrossed, Bell, AlertTriangle, Star,
  QrCode, MapPin, Users, Settings, Plus, RefreshCw, LogOut, Volume2, VolumeX,
  Check, Clock, X, Loader2, MapPinned, Briefcase, BedDouble, Waves,
  ShoppingBag, MessageCircle, ChevronRight, Pencil, Trash2, ToggleLeft,
  Monitor, ExternalLink, ImagePlus, BellRing, BellOff, Image as ImageIcon,
  Eye, Mic, UserPlus, UserX, UserCheck, AudioLines, ConciergeBell, PackageOpen,
  Menu, Search, CloudSun, PanelLeftClose, PanelLeftOpen, Home,
  Sun, Moon, KeyRound, Copy, CheckCircle2, Handshake, BadgePercent, Wine, Phone,
  Zap, Wifi, TrendingUp, CalendarHeart, CalendarPlus, CalendarCheck, Users as UsersIcon,
  Sparkles, Hotel, Download, Info,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/store/app-store'
import {
  HOTELHUB_LOGO,
  dishImageSources,
  tourismImageSources,
} from '@/lib/hotel-images'
import { HOTEL_TEMPLATES } from '@/lib/hotel-templates'

/** Image intelligente — chaîne de secours Unsplash, jamais cassée. */
function ImgSmart({ sources, alt, className }: { sources: string[]; alt: string; className?: string }) {
  const [idx, setIdx] = useState(0)
  if (idx >= sources.length) {
    return <div className={cn('bg-gradient-to-br from-[#2F3EA8]/40 to-[#F87171]/40', className)} aria-label={alt} role="img" />
  }
  return (
    <img
      src={sources[idx]}
      alt={alt}
      className={cn('object-cover', className)}
      loading="lazy"
      onError={() => setIdx((i) => i + 1)}
    />
  )
}

/**
 * Aperçu d'upload résilient — si le fichier référencé n'existe plus
 * (ex: base réinitialisée), affiche un placeholder « image introuvable »
 * au lieu du pictogramme d'image cassée du navigateur.
 */
function UploadPreviewImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div
        className={cn('flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-[#DC2626]/40 bg-[#DC2626]/5 text-[#DC2626]', className)}
        title="Fichier introuvable — re-téléchargez l'image"
      >
        <ImagePlus className="size-5" />
        <span className="text-[8px] font-bold uppercase leading-none">Introuvable</span>
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}

// --- Types ---

type HotelOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  guestPhone: string | null
  items: string | Array<{ name: string; price: number; qty: number }>
  total: number
  paymentMode: string
  channel: string
  status: string
  notes: string | null
  createdAt: string
  preparedAt: string | null
  readyAt: string | null
  servedAt: string | null
}

type HotelServiceRequest = {
  id: string
  requestRef: string
  type: string
  loc: string | null
  locRef: string | null
  guestName: string | null
  details: string | null
  preferredTime: string | null
  status: string
  assignedTo: string | null
  createdAt: string
}

type HotelIncident = {
  id: string
  incidentRef: string
  type: string
  loc: string | null
  locRef: string | null
  guestName: string | null
  description: string | null
  photoUrl: string | null
  status: string
  assignedTo: string | null
  createdAt: string
}

type HotelFeedback = {
  id: string
  guestName: string | null
  stars: number
  tags: string | null
  categoryRatings?: string | null
  comment: string | null
  callbackRequested?: boolean
  googleReviewSubmitted: boolean
  createdAt: string
}

type HotelLocation = {
  id: string
  qrToken: string
  loc: string
  ref: string
  label: string | null
  floor: number | null
  capacity: number | null
  guestName: string | null
  guestPhone: string | null
  // Séjour — dates d'arrivée / départ du client en chambre (ISO string).
  checkIn: string | null
  checkOut: string | null
  status: string
  // Sécurité #1 — Code PIN dynamique de chambre (null = non activé).
  // Affiché dans l'onglet QR Codes avec boutons Activer / Libérer.
  roomPin: string | null
  roomPinActivatedAt: string | null
}

type HotelMenuItem = {
  id: string
  name: string
  description: string | null
  category: string
  price: number
  priceLabel: string | null
  photoUrl: string | null
  availableAt: string
  isAvailable: boolean
  isFeatured: boolean
  prepTime: number
  dietTags: string | null // CSV : "vegetarian,gluten-free,halal"
}

// Produit minibar (catalogue en chambre — déclaration client, facturée au check-out)
type HotelMinibarItem = {
  id: string
  name: string
  description: string | null
  category: string // drink | snack | alcohol | care
  price: number
  photoUrl: string | null
  isAvailable: boolean
  sortOrder: number
}

type HotelTouristPlace = {
  id: string
  name: string
  category: string
  description: string | null
  address: string | null
  photoUrl: string | null
  rating: number
  distance: string | null
  walkingTime: string | null
  isFeatured: boolean
  reviewsCount: number // nombre de clients de l'hôtel y étant allés
  isPartner?: boolean
  partnerPerk?: string | null
  partnerUrl?: string | null
}

type HotelStaff = {
  id: string
  hotelId: string
  name: string
  role: string
  email?: string | null
  userId?: string | null
  hasLogin?: boolean
  phone: string | null
  pin: string | null
  active: boolean
}

// Avis vocal (capsule temporelle déposée par un client)
type HotelVoiceReview = {
  id: string
  roomRef: string
  guestName: string | null
  message: string
  audioUrl: string | null
  mood: string
  isRead: boolean
  createdAt: string
  moderation?: string // 'pending' | 'approved' | 'rejected'
}

type HotelAlert = {
  id: string
  alertRef: string
  type: string
  message: string | null
  loc: string | null
  locRef: string | null
  guestName: string | null
  status: string
  createdAt: string
}

type HotelSettings = {
  name: string
  phone: string | null
  whatsapp: string | null
  emergencyPhone: string | null
  conciergePhone: string | null
  googleReviewUrl: string | null
  logoUrl: string | null
  seoTitle: string | null
  seoDescription: string | null
  seoKeywords: string | null
  bannerRoomUrl: string | null
  bannerRestaurantUrl: string | null
  bannerPoolUrl: string | null
  flashMessage: string | null // "Flash du jour" affiché sur l'app client
  qrTheme: string // design des pages QR : classic | mint
  wifiNetwork: string | null
  wifiPassword: string | null
  breakfastHours: string | null
  restaurantHours: string | null
  roomServiceHours: string | null
  barHours: string | null
  poolHours: string | null
  spaHours: string | null
  receptionHours: string | null
  assistantName: string | null
  designTemplate: string | null
}

type HotelFlashAlert = {
  id: string
  type: string // event | maintenance | offer
  title: string
  message: string | null
  emoji: string | null
  targetLoc: string // all | room | restaurant | pool | bar | spa
  startAt: string
  endAt: string | null
  isActive: boolean
  createdAt: string
}

// --- Constants ---

const COLOR_PRIMARY = '#2F3EA8'
const COLOR_CORAIL = '#F87171'
const COLOR_DARK = '#1D2B64'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'
const COLOR_RED = '#DC2626'
// --- Palette "smart-home" (refonte dashboard DASH-REDESIGN-1) — thème violet ---
// (les constantes turquoise/corail ci-dessus sont conservées pour les autres onglets)
const COLOR_BLUE = '#2F3EA8' // primaire
const COLOR_BLUE_DEEP = '#1E2A8C' // dégradé bas de rail / cartes profondes
const COLOR_BLUE_LIGHT = '#5C6FE0' // accent clair (graphique, icônes)
const COLOR_BLUE_PALE = '#E3E8FA' // violet très clair (badges, avatars)
const COLOR_PAGE = '#EEF1F8' // fond de page
const COLOR_INK = '#1D2B64' // texte titre
const COLOR_MUTED = '#8A94B8' // texte secondaire
const COLOR_BORDER = '#E3E8F4' // bordures de cartes

const ORDER_STATUS_INFO: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: COLOR_CORAIL },
  preparing: { label: 'En préparation', color: COLOR_AMBER },
  ready: { label: 'Prête', color: COLOR_PRIMARY },
  served: { label: 'Servie', color: COLOR_GREEN },
  cancelled: { label: 'Annulée', color: COLOR_RED },
}

const REQUEST_STATUS_INFO: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: COLOR_CORAIL },
  in_progress: { label: 'En cours', color: COLOR_AMBER },
  resolved: { label: 'Résolu', color: COLOR_GREEN },
}

const LOC_LABELS: Record<string, string> = {
  room: 'Chambre',
  restaurant: 'Restaurant',
  pool: 'Piscine',
  bar: 'Bar',
  spa: 'Spa',
  visitor: 'Visiteur',
}

const ALERT_TYPE_INFO: Record<string, { label: string; color: string }> = {
  call_waiter: { label: 'Appel serveur', color: COLOR_PRIMARY },
  call_barman: { label: 'Appel barman', color: COLOR_GREEN },
  reception: { label: 'Réception', color: '#1D2B64' },
  concierge: { label: 'Conciergerie', color: COLOR_AMBER },
  emergency: { label: 'Urgence', color: COLOR_RED },
}

/** Notifications « Avis vocal » activées par l'hôtelier (bouton de l'onglet Avis vocal, persisté en localStorage). */
function voiceNotifyEnabled(): boolean {
  try { return typeof window !== 'undefined' && localStorage.getItem('hotel_voice_notify') === '1' } catch { return false }
}

/** Ids des déclarations d'objets perdus (QR) déjà consultées par l'hôtelier — persisté. */
function loadSeenLostIds(): Set<string> {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('hotel_lost_seen') : null
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set()
  } catch { return new Set() }
}

function saveSeenLostIds(ids: Set<string>): void {
  try { localStorage.setItem('hotel_lost_seen', JSON.stringify([...ids].slice(-500))) } catch { /* ignore */ }
}

const MENU_AVAILABLE_AT: Array<{ id: string; label: string }> = [
  { id: 'room', label: 'Room Service (chambre)' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'pool', label: 'Piscine' },
  { id: 'bar', label: 'Bar' },
]

const MENU_CATEGORIES = ['breakfast', 'starter', 'main', 'dessert', 'drink', 'cocktail', 'snack']
const MENU_CAT_LABELS: Record<string, string> = {
  breakfast: 'Petit-déjeuner', starter: 'Entrée', main: 'Plat', dessert: 'Dessert',
  drink: 'Boisson', cocktail: 'Cocktail', snack: 'Snack',
}

const MENU_DIET_TAGS: Array<{ id: string; label: string }> = [
  { id: 'vegetarian', label: 'Végétarien' },
  { id: 'gluten-free', label: 'Sans gluten' },
  { id: 'halal', label: 'Halal' },
]
const MENU_DIET_LABELS: Record<string, string> = Object.fromEntries(MENU_DIET_TAGS.map((d) => [d.id, d.label]))

const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage', spa: 'Spa', restaurant_booking: 'Réservation restaurant',
  concierge: 'Conciergerie', wakeup: 'Réveil', laundry: 'Blanchisserie',
  late_checkout: 'Départ tardif', luggage: 'Bagages',
  taxi_transfer: 'Transfert / Taxi', transfer: 'Transfert / Taxi',
  dnd: 'Ne pas déranger (activé)', dnd_off: 'Ne pas déranger (désactivé)',
  call_server: 'Appel serveur', call_barman: 'Appel barman',
  minibar_restock: 'Réassort minibar', partner_booking: 'Réservation partenaire',
  info: 'Question visiteur',
  other: 'Autre',
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  maintenance: 'Maintenance', cleanliness: 'Propreté', noise: 'Nuisance sonore',
  safety: 'Sécurité', other: 'Autre',
}

/**
 * Extrait un résumé court des détails d'une demande pour l'annonce vocale.
 * - Si JSON (réveil intelligent) → extrait le champ "summary"
 * - Sinon → tronque à 80 caractères
 * Retourne '' si pas de détails exploitables.
 */
function extractDetailsForVoice(details: string | null | undefined): string {
  if (!details || !details.trim()) return ''
  const raw = details.trim()
  // JSON (réveil intelligent) → extraire le summary
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { summary?: string; kind?: string }
      if (parsed.summary) return parsed.summary.slice(0, 100)
      if (parsed.kind) return parsed.kind
      return ''
    } catch { /* pas du JSON valide → texte brut */ }
  }
  // Texte brut → tronquer à 100 caractères
  return raw.length > 100 ? raw.slice(0, 100) + '…' : raw
}

const TOURISM_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'culture', label: 'Culture' },
  { id: 'gastronomy', label: 'Gastronomie' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'nightlife', label: 'Vie nocturne' },
  { id: 'nature', label: 'Nature' },
  { id: 'beach', label: 'Plage' },
  { id: 'monument', label: 'Monument' },
  { id: 'other', label: 'Autre' },
]

const STAFF_ROLES: Array<{ id: string; label: string }> = [
  { id: 'hotelier', label: 'Hotelier' },
  { id: 'receptionist', label: 'Réceptionniste' },
  { id: 'server', label: 'Serveur' },
  { id: 'barman', label: 'Barman' },
  { id: 'housekeeping', label: 'Femme/Homme de chambre' },
  { id: 'concierge', label: 'Concierge' },
  { id: 'security', label: 'Sécurité' },
]

const MOOD_INFO: Record<string, { label: string; color: string; emoji: string }> = {
  positive: { label: 'Positif', color: '#059669', emoji: '😊' },
  neutral: { label: 'Neutre', color: '#6B7280', emoji: '🙂' },
  romantic: { label: 'Romantique', color: '#DB2777', emoji: '💗' },
  family: { label: 'Famille', color: '#F59E0B', emoji: '👨‍👩‍👧' },
  business: { label: 'Affaires', color: '#1D2B64', emoji: '💼' },
  celebration: { label: 'Célébration', color: '#A855F7', emoji: '🎉' },
}

// Modération des avis vocaux (capsules) — badges + filtres
const VOICE_MOD_INFO: Record<string, { label: string; cls: string }> = {
  pending: { label: 'En attente', cls: 'bg-[#F59E0B]/10 text-[#F59E0B]' },
  approved: { label: 'Publié', cls: 'bg-[#059669]/10 text-[#059669]' },
  rejected: { label: 'Rejeté', cls: 'bg-[#DC2626]/10 text-[#DC2626]' },
}
const VOICE_MOD_FILTERS: Array<{ id: 'all' | 'pending' | 'approved' | 'rejected'; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'pending', label: 'En attente' },
  { id: 'approved', label: 'Approuvés' },
  { id: 'rejected', label: 'Rejetés' },
]

// --- Navigation ---

type NavId =
  | 'overview' | 'orders' | 'requests' | 'servercalls' | 'incidents' | 'feedback' | 'voicereviews'
  | 'menu' | 'minibar' | 'events' | 'banner' | 'qrcodes' | 'tourism' | 'lostfound' | 'staff' | 'settings' | 'serviceprices'
  | 'wallboard-kitchen' | 'wallboard-admin' | 'flashalerts' | 'veille'

// Special nav items that open in a new tab (external wallboard pages)
// `short` = libellé compact utilisé par le rail latéral vertical
const WALLBOARD_LINKS: Array<{ id: NavId; label: string; short: string; icon: React.ElementType; href: string; color: string }> = [
  { id: 'wallboard-kitchen', label: 'Wallboard Cuisine', short: 'Cuisine', icon: UtensilsCrossed, href: '/hotel-wallboard-kitchen', color: '#2F3EA8' },
  { id: 'wallboard-admin', label: 'Wallboard Admin', short: 'Admin TV', icon: Monitor, href: '/hotel-wallboard-admin', color: '#1D2B64' },
]

const NAV_SECTIONS = [
  {
    title: 'Supervision',
    items: [
      { id: 'overview' as NavId, label: "Vue d'ensemble", short: 'Accueil', icon: LayoutDashboard },
      { id: 'orders' as NavId, label: 'Commandes', short: 'Commandes', icon: UtensilsCrossed },
      { id: 'requests' as NavId, label: 'Demandes', short: 'Demandes', icon: Bell },
      { id: 'servercalls' as NavId, label: 'Notification serveur', short: 'Serveur', icon: ConciergeBell },
      { id: 'incidents' as NavId, label: 'Signalements', short: 'Incidents', icon: AlertTriangle },
      { id: 'feedback' as NavId, label: 'Feedback', short: 'Avis', icon: Star },
      { id: 'voicereviews' as NavId, label: 'Avis vocal', short: 'Vocal', icon: AudioLines },
    ],
  },
  {
    title: 'Wallboards TV',
    items: WALLBOARD_LINKS.map(w => ({ id: w.id, label: w.label, short: w.short, icon: w.icon })),
  },
  {
    title: 'Services',
    items: [
      { id: 'menu' as NavId, label: 'Menu', short: 'Menu', icon: ShoppingBag },
      { id: 'minibar' as NavId, label: 'Minibar', short: 'Minibar', icon: Wine },
      { id: 'events' as NavId, label: 'Événements', short: 'Événements', icon: CalendarHeart },
      { id: 'serviceprices' as NavId, label: 'Tarifs Services', short: 'Tarifs', icon: BadgePercent },
      { id: 'banner' as NavId, label: 'Bannière', short: 'Bannière', icon: ImageIcon },
      { id: 'qrcodes' as NavId, label: 'QR Codes', short: 'QR', icon: QrCode },
      { id: 'tourism' as NavId, label: 'Tourisme', short: 'Tourisme', icon: MapPinned },
      { id: 'lostfound' as NavId, label: 'Objets perdus / trouvés', short: 'Objets', icon: PackageOpen },
      { id: 'staff' as NavId, label: 'Staff', short: 'Staff', icon: Users },
    ],
  },
  {
    title: 'Communication',
    items: [
      { id: 'flashalerts' as NavId, label: 'Alertes Flash', short: 'Flash', icon: Zap },
    ],
  },
  {
    title: 'Administration',
    items: [
      { id: 'veille' as NavId, label: 'Veille', short: 'Veille', icon: TrendingUp },
      { id: 'settings' as NavId, label: 'Paramètres', short: 'Réglages', icon: Settings },
    ],
  },
]

// --- Helpers ---

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "À l'instant"
  if (mins < 60) return `Il y a ${mins} min`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `Il y a ${hrs}h`
  return `Il y a ${Math.floor(hrs / 24)}j`
}

/** Date + heure complète : « 16/01 à 14:32 » */
function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

function formatFCFA(amount: number): string {
  return amount.toLocaleString('fr-FR') + ' FCFA'
}

function parseItems(items: string | Array<{ name: string; price: number; qty: number }>): Array<{ name: string; price: number; qty: number }> {
  // L'API peut renvoyer un tableau déjà parsé OU une chaîne JSON (compat)
  if (Array.isArray(items)) return items
  try {
    return JSON.parse(items)
  } catch {
    return []
  }
}

// ============================================================
// Composant principal
// ============================================================

export default function HotelDashboard() {
  const { toast } = useToast()
  const [activeNav, setActiveNav] = useState<NavId>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [clock, setClock] = useState(new Date())

  // --- Mode sombre / clair (persisté, clair par défaut) ---
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('hotel_dash_theme') === 'dark' } catch { return false }
  })
  const toggleDarkMode = useCallback(() => {
    setDarkMode((v) => {
      const next = !v
      try { localStorage.setItem('hotel_dash_theme', next ? 'dark' : 'light') } catch { /* ignore */ }
      return next
    })
  }, [])

  // Data
  const [orders, setOrders] = useState<HotelOrder[]>([])
  const [requests, setRequests] = useState<HotelServiceRequest[]>([])
  const [incidents, setIncidents] = useState<HotelIncident[]>([])
  const [feedback, setFeedback] = useState<HotelFeedback[]>([])
  const [menuItems, setMenuItems] = useState<HotelMenuItem[]>([])
  const [minibarItems, setMinibarItems] = useState<HotelMinibarItem[]>([])
  const [locations, setLocations] = useState<HotelLocation[]>([])
  const [touristPlaces, setTouristPlaces] = useState<HotelTouristPlace[]>([])
  const [staff, setStaff] = useState<HotelStaff[]>([])
  const [alerts, setAlerts] = useState<HotelAlert[]>([])
  const [capsules, setCapsules] = useState<HotelVoiceReview[]>([])
  const [lostItems, setLostItems] = useState<LostItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // --- Notifications (sound + voice Aminata) ---
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_dash_sound') === '1' } catch { return false }
  })
  const seenOrderIds = useRef<Set<string>>(new Set())
  const seenRequestIds = useRef<Set<string>>(new Set())
  const seenIncidentIds = useRef<Set<string>>(new Set())
  const seenAlertIds = useRef<Set<string>>(new Set())
  const seenCapsuleIds = useRef<Set<string>>(new Set())
  const firstLoad = useRef(true)

  // Objets perdus déclarés par les clients (QR) — ids déjà vus (persistés)
  const seenLostIdsRef = useRef<Set<string>>(loadSeenLostIds())
  const lostFirstLoadRef = useRef(true)
  const [lostSeenTick, setLostSeenTick] = useState(0)
  // Ids des déclarations arrivées pendant cette session (chip « Nouveau » visible dans l'onglet)
  const [recentLostIds, setRecentLostIds] = useState<Set<string>>(() => new Set())

  const playDing = useCallback(() => {
    if (!soundOn) return
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.setValueAtTime(880, ctx.currentTime)
      osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.15)
      gain.gain.setValueAtTime(0.2, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4)
      osc.start()
      osc.stop(ctx.currentTime + 0.4)
    } catch { /* ignore */ }
  }, [soundOn])

  const speak = useCallback((text: string) => {
    if (!soundOn) return
    try {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'fr-FR'
      u.rate = 1.1
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(u)
    } catch { /* ignore */ }
  }, [soundOn])

  const logout = useAppStore((s) => s.logout)

  const loadData = useCallback(async () => {
    let nextOrders: HotelOrder[] = []
    let nextRequests: HotelServiceRequest[] = []
    let nextIncidents: HotelIncident[] = []
    let nextAlerts: HotelAlert[] = []
    let nextCapsules: HotelVoiceReview[] = []
    try {
      const [ordRes, reqRes, incRes, fbRes, menuRes, locRes, tourRes, staffRes, alertRes, capRes, miniRes, lostRes] = await Promise.all([
        fetch('/api/hotel/orders', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/requests', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/incidents', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/feedback', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/menu', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/locations', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/tourism', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/staff', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/alerts', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/capsule', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/minibar', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/lostfound', { cache: 'no-store' }).then((r) => r.json()),
      ])
      if (ordRes?.ok) { nextOrders = ordRes.data.orders ?? []; setOrders(nextOrders) }
      if (reqRes?.ok) { nextRequests = reqRes.data.requests ?? []; setRequests(nextRequests) }
      if (incRes?.ok) { nextIncidents = incRes.data.incidents ?? []; setIncidents(nextIncidents) }
      if (fbRes?.ok) setFeedback(fbRes.data.feedback ?? [])
      if (menuRes?.ok) setMenuItems(menuRes.data.items ?? menuRes.data.menuItems ?? [])
      if (locRes?.ok) setLocations(locRes.data.locations ?? [])
      if (tourRes?.ok) setTouristPlaces(tourRes.data.places ?? [])
      if (staffRes?.ok) setStaff(staffRes.data.staff ?? [])
      if (alertRes?.ok) { nextAlerts = alertRes.data.alerts ?? []; setAlerts(nextAlerts) }
      if (capRes?.ok) { nextCapsules = capRes.data.capsules ?? []; setCapsules(nextCapsules) }
      if (miniRes?.ok) setMinibarItems(miniRes.data.items ?? [])
      if (lostRes?.ok) setLostItems(lostRes.data.items ?? [])
    } catch (e) {
      console.error('[hotel-dashboard] fetch error:', e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }

    // Notifications : détecter les nouveaux items et annoncer
    if (!firstLoad.current) {
      const newOrders = nextOrders.filter((o) => !seenOrderIds.current.has(o.id) && o.status === 'pending')
      const newRequests = nextRequests.filter((r) => !seenRequestIds.current.has(r.id))
      const newIncidents = nextIncidents.filter((i) => !seenIncidentIds.current.has(i.id))
      const newAlerts = nextAlerts.filter((a) => !seenAlertIds.current.has(a.id) && a.status === 'new')
      if (newOrders.length > 0) {
        playDing()
        // Sécurité #3 — Annonce vocale prioritaire pour les commandes élevées
        // (> 25 000 FCFA) : la réception est invitée à valider humainement.
        const hv = newOrders.find((o) => o.total > 25000)
        if (hv) {
          speak(`Attention, commande élevée. ${LOC_LABELS[hv.loc] ?? hv.loc} ${hv.locRef}. Montant ${hv.total} francs CFA.`)
        } else {
          speak(`Nouvelle commande de la ${LOC_LABELS[newOrders[0].loc] ?? newOrders[0].loc} ${newOrders[0].locRef}.`)
        }
      }
      if (newRequests.length > 0) {
        playDing()
        const r = newRequests[0]
        const typeFr = REQUEST_TYPE_LABELS[r.type] ?? r.type
        const locFr = r.loc ? `${LOC_LABELS[r.loc] ?? r.loc} ${r.locRef ?? ''}`.trim() : ''
        // Inclure les détails dans l'annonce (ex: "Serviettes supplémentaires")
        const detailsVoice = extractDetailsForVoice(r.details)
        speak(`Nouvelle demande${locFr ? ` de la ${locFr}.` : ''} ${typeFr}.${detailsVoice ? ` ${detailsVoice}.` : ''}`)
      }
      if (newIncidents.length > 0) {
        playDing()
        const i = newIncidents[0]
        const typeFr = INCIDENT_TYPE_LABELS[i.type] ?? i.type
        const locFr = i.loc ? `${LOC_LABELS[i.loc] ?? i.loc} ${i.locRef ?? ''}`.trim() : ''
        speak(`Nouveau signalement${locFr ? ` de la ${locFr}.` : ''} ${typeFr}.`)
      }
      if (newAlerts.length > 0) {
        playDing()
        const info = ALERT_TYPE_INFO[newAlerts[0].type]
        const locFr = newAlerts[0].loc ? `${LOC_LABELS[newAlerts[0].loc] ?? newAlerts[0].loc} ${newAlerts[0].locRef ?? ''}`.trim() : ''
        speak(`Notification client. ${info?.label ?? newAlerts[0].type}${locFr ? `. ${locFr}` : ''}.`)
      }
      // Nouveaux avis vocaux (capsules) — sonore si l'hôtelier a activé le
      // bouton « Notification » de l'onglet Avis vocal (persisté).
      const newCapsules = nextCapsules.filter((c) => !seenCapsuleIds.current.has(c.id) && (c.moderation ?? 'approved') !== 'rejected')
      if (newCapsules.length > 0 && voiceNotifyEnabled()) {
        playDing()
        speak(`Nouvel avis vocal. ${newCapsules[0].roomRef ? `Chambre ${newCapsules[0].roomRef}.` : ''}`)
      }
    }
    firstLoad.current = false
    nextOrders.forEach((o) => seenOrderIds.current.add(o.id))
    nextRequests.forEach((r) => seenRequestIds.current.add(r.id))
    nextIncidents.forEach((i) => seenIncidentIds.current.add(i.id))
    nextAlerts.forEach((a) => seenAlertIds.current.add(a.id))
    nextCapsules.forEach((c) => seenCapsuleIds.current.add(c.id))
  }, [playDing, speak])

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 10000)
    return () => clearInterval(interval)
  }, [loadData])

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  // --- Stats ---
  const stats = useMemo(() => {
    const pendingOrders = orders.filter((o) => o.status === 'pending').length
    const preparingOrders = orders.filter((o) => o.status === 'preparing').length
    const activeRequests = requests.filter((r) => r.status !== 'resolved').length
    const openIncidents = incidents.filter((i) => i.status !== 'resolved').length
    const newAlerts = alerts.filter((a) => a.status === 'new').length
    const avgStars = feedback.length > 0
      ? (feedback.reduce((sum, f) => sum + f.stars, 0) / feedback.length).toFixed(1)
      : '—'
    return { pendingOrders, preparingOrders, activeRequests, openIncidents, newAlerts, avgStars, totalFeedback: feedback.length }
  }, [orders, requests, incidents, feedback, alerts])

  // --- Alert status update ---
  const updateAlertStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/hotel/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Notification mise à jour' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Order status update ---
  const updateOrderStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/hotel/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Statut mis à jour' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Mise à jour impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Request status update ---
  const updateRequestStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/hotel/requests/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Statut mis à jour' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Incident status update ---
  const updateIncidentStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/hotel/incidents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Statut mis à jour' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Suppression d'une commande ---
  const deleteOrder = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette commande ?')) return
    try {
      const res = await fetch(`/api/hotel/orders/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Commande supprimée' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Suppression d'une demande ---
  const deleteRequest = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette demande ?')) return
    try {
      const res = await fetch(`/api/hotel/requests/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Demande supprimée' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Suppression d'un signalement ---
  const deleteIncident = async (id: string) => {
    if (!window.confirm('Supprimer définitivement ce signalement ?')) return
    try {
      const res = await fetch(`/api/hotel/incidents/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Signalement supprimé' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Assignation d'une demande à un membre du staff ---
  const assignRequest = async (id: string, assignedTo: string | null) => {
    try {
      const res = await fetch(`/api/hotel/requests/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: assignedTo ? `Demande assignée à ${assignedTo}` : 'Assignation retirée' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // --- Assignation d'un signalement à un membre du staff ---
  const assignIncident = async (id: string, assignedTo: string | null) => {
    try {
      const res = await fetch(`/api/hotel/incidents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: assignedTo ? `Signalement assigné à ${assignedTo}` : 'Assignation retirée' })
        loadData()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  const toggleSound = () => {
    const v = !soundOn
    setSoundOn(v)
    try { localStorage.setItem('hotel_dash_sound', v ? '1' : '0') } catch { /* ignore */ }
    if (v) speak('Son activé.')
  }

  // --- Recherche de sections (header) — filtre par label / short ---
  const [navQuery, setNavQuery] = useState('')
  const navMatches = useMemo(() => {
    const q = navQuery.trim().toLowerCase()
    if (!q) return []
    return NAV_SECTIONS
      .flatMap((s) => s.items)
      .filter((it) => it.label.toLowerCase().includes(q) || it.short.toLowerCase().includes(q))
      .slice(0, 6)
  }, [navQuery])
  const activeItem = NAV_SECTIONS.flatMap((s) => s.items).find((it) => it.id === activeNav)
  const newAlertCount = alerts.filter((a) => a.status === 'new').length
  // Appels serveur / barman en attente + avis vocaux non lus (badges nav)
  const newServerCallCount = alerts.filter((a) => (a.type === 'call_waiter' || a.type === 'call_barman') && a.status === 'new').length
  const unreadCapsuleCount = capsules.filter((c) => !c.isRead && (c.moderation ?? 'approved') !== 'rejected').length

  // --- Objets perdus déclarés par les clients (QR) — NOTIFICATION VISUELLE ---
  // Toast à chaque nouvelle déclaration + badge rouge pulsant sur l'onglet
  // « Objets perdus / trouvés » jusqu'à ce que l'hôtelier l'ouvre.
  useEffect(() => {
    if (lostFirstLoadRef.current) {
      lostFirstLoadRef.current = false
      return
    }
    const newLost = lostItems.filter((i) => i.kind === 'lost' && i.status === 'open' && i.qrToken && !seenLostIdsRef.current.has(i.id))
    if (newLost.length > 0) {
      const first = newLost[0]
      toast({
        title: 'Objet perdu déclaré depuis un QR',
        description: `${first.itemName}${first.location ? ` — ${first.location}` : ''}`,
      })
      setRecentLostIds((prev) => {
        const next = new Set(prev)
        for (const i of newLost) next.add(i.id)
        return next
      })
    }
  }, [lostItems, toast])

  // Onglet ouvert → toutes les déclarations affichées sont marquées comme vues
  useEffect(() => {
    if (activeNav !== 'lostfound') return
    if (lostItems.length === 0) return
    let changed = false
    for (const i of lostItems) {
      if (!seenLostIdsRef.current.has(i.id)) {
        seenLostIdsRef.current.add(i.id)
        changed = true
      }
    }
    if (changed) {
      saveSeenLostIds(seenLostIdsRef.current)
      setLostSeenTick((t) => t + 1)
    }
    // Nettoyer les ids « Nouveau » qui ne sont plus ouverts / présents
    setRecentLostIds((prev) => {
      const next = new Set([...prev].filter((id) => lostItems.some((x) => x.id === id && x.status === 'open')))
      return next.size === prev.size ? prev : next
    })
  }, [activeNav, lostItems])

  const newLostCount = useMemo(
    () => lostItems.filter((i) => i.kind === 'lost' && i.status === 'open' && i.qrToken && !seenLostIdsRef.current.has(i.id)).length,
    [lostItems, lostSeenTick],
  )

  // --- Badges visuels des onglets (notifications en attente) ---
  // Toute commande / demande / signalement / alerte non traitée affiche un
  // compteur sur son onglet — visible aussi côté wallboard (Aminata).
  const navBadges = useMemo<Partial<Record<NavId, { count: number; color: string }>>>(() => ({
    orders: stats.pendingOrders > 0 ? { count: stats.pendingOrders, color: '#F59E0B' } : undefined,
    requests: stats.activeRequests > 0 ? { count: stats.activeRequests, color: '#2F3EA8' } : undefined,
    incidents: stats.openIncidents > 0 ? { count: stats.openIncidents, color: '#DC2626' } : undefined,
    servercalls: newServerCallCount > 0 ? { count: newServerCallCount, color: '#059669' } : undefined,
    voicereviews: unreadCapsuleCount > 0 ? { count: unreadCapsuleCount, color: '#F59E0B' } : undefined,
    lostfound: newLostCount > 0 ? { count: newLostCount, color: '#DC2626' } : undefined,
  }), [stats, newServerCallCount, unreadCapsuleCount, newLostCount])

  return (
    // App-shell : hauteur = viewport (h-dvh) + overflow-hidden ⇒ seul <main> défile,
    // le header (h-16) et le rail latéral restent toujours visibles. Le drawer
    // mobile (aside fixed) et le backdrop fixed ne sont pas affectés par le clip.
    // .dash-rounded restaure les arrondis (voir globals.css) pour ce dashboard uniquement.
    // .hotel-dark active le mode sombre (tokens + couleurs réinterprétées, voir globals.css).
    <div className={cn('hotel-dashboard-root dash-rounded flex h-dvh overflow-hidden bg-[#F3EFFA]', darkMode && 'hotel-dark')}>
      {/* Backdrop mobile — ferme le rail */}
      {sidebarOpen && (
        <button
          aria-label="Fermer le menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      {/* Sidebar — style admin « Key » : logo + raccourcis + navigation libellés,
          repliable en rail d'icônes sur desktop (railCollapsed), drawer sur mobile */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 flex shrink-0 transform flex-col bg-gradient-to-b from-[#1A0B2E] via-[#2D1B4E] to-[#1A0B2E] transition-[width,transform] duration-200 lg:relative lg:translate-x-0',
        railCollapsed ? 'lg:w-[78px]' : 'lg:w-[264px]',
        'w-[264px]',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full',
      )}>
        {/* Logo + nom */}
        <div className={cn('flex shrink-0 items-center gap-3 border-b border-white/10 px-4', railCollapsed ? 'lg:h-[64px] lg:justify-center lg:px-0' : 'h-[64px]')}>
          <ImgSmart sources={[HOTELHUB_LOGO]} alt="HotelHub" className="size-10 shrink-0 rounded-xl ring-2 ring-white/30" />
          {!railCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold leading-tight text-white">HotelHub</p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/50">Supervision</p>
            </div>
          )}
        </div>

        {/* Raccourcis rapides — masqués en rail compact */}
        {!railCollapsed && (
          <div className="flex shrink-0 items-center justify-center gap-2 border-b border-white/10 py-3">
            {([
              { icon: Settings, nav: 'settings' as NavId, label: 'Paramètres' },
              { icon: Users, nav: 'staff' as NavId, label: 'Staff' },
              { icon: BellRing, nav: 'overview' as NavId, label: 'Notifications' },
              { icon: QrCode, nav: 'qrcodes' as NavId, label: 'QR Codes' },
            ]).map((q) => (
              <button
                key={q.nav}
                onClick={() => { setActiveNav(q.nav); setSidebarOpen(false) }}
                title={q.label}
                className="relative flex size-9 items-center justify-center rounded-lg bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              >
                <q.icon className="size-4" />
                {q.icon === BellRing && newAlertCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[8px] font-bold text-white">
                    {newAlertCount > 9 ? '9+' : newAlertCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Navigation — icône + libellé (rail : icône seule) */}
        <nav className={cn(
          'flex-1 overflow-y-auto py-2',
          railCollapsed ? 'flex flex-col items-center px-2 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20' : 'px-3 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20',
        )}>
          {NAV_SECTIONS.map((section, si) => (
            <div key={section.title} className="w-full">
              {si > 0 && <div className="mx-3 my-2 border-t border-white/10" />}
              {!railCollapsed && (
                <p className="mb-1 px-2 text-[9px] font-bold uppercase tracking-widest text-white/40">{section.title}</p>
              )}
              {section.items.map((item) => {
                // Wallboard links open in a new tab
                const wallboardLink = WALLBOARD_LINKS.find((w) => w.id === item.id)
                const badge = navBadges[item.id]
                const inner = (
                  <>
                    <item.icon className="size-5 shrink-0" />
                    {!railCollapsed && (
                      <>
                        <span className="truncate text-[13px] font-semibold">{item.label}</span>
                        {badge ? (
                          <span
                            className={cn(
                              'ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-black text-white',
                              badge.count > 0 && 'animate-pulse',
                            )}
                            style={{ backgroundColor: badge.color }}
                          >
                            {badge.count > 9 ? '9+' : badge.count}
                          </span>
                        ) : wallboardLink ? (
                          <ExternalLink className="ml-auto size-3.5 text-white/40" />
                        ) : null}
                      </>
                    )}
                    {/* Rail compact : point coloré en pastille sur l'icône */}
                    {railCollapsed && badge && (
                      <span
                        className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[8px] font-black text-white"
                        style={{ backgroundColor: badge.color }}
                      >
                        {badge.count > 9 ? '9+' : badge.count}
                      </span>
                    )}
                  </>
                )
                const activeCls = 'relative bg-gradient-to-r from-[#7C3AED]/40 to-[#A855F7]/20 text-white ring-1 ring-[#A855F7]/40 after:absolute after:left-0 after:top-1/2 after:h-6 after:w-1 after:-translate-y-1/2 after:rounded-r-full after:bg-[#A855F7]'
                const idleCls = 'text-white/60 hover:bg-white/10 hover:text-white'
                if (wallboardLink) {
                  return (
                    <a
                      key={item.id}
                      href={wallboardLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={item.label}
                      className={cn('relative mb-0.5 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 transition', idleCls, !railCollapsed && 'justify-start', railCollapsed && 'justify-center')}
                    >
                      {inner}
                    </a>
                  )
                }
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActiveNav(item.id); setSidebarOpen(false) }}
                    title={item.label}
                    className={cn(
                      'mb-0.5 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 transition',
                      activeNav === item.id ? activeCls : idleCls,
                      !railCollapsed && 'justify-start',
                      railCollapsed && 'justify-center',
                    )}
                  >
                    {inner}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        {/* Déconnexion */}
        <div className={cn('shrink-0 border-t border-white/10 p-3', railCollapsed && 'lg:flex lg:justify-center')}>
          <button
            onClick={() => logout()}
            title="Déconnexion"
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-white/60 transition hover:bg-white/10 hover:text-white',
              railCollapsed && 'lg:w-auto lg:justify-center',
            )}
          >
            <LogOut className="size-5 shrink-0" />
            {!railCollapsed && <span className="text-[13px] font-semibold">Déconnexion</span>}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header — style « Key » : bouton repli + recherche + cloche + avatar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E3E8F4] bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {/* Burger mobile / bouton repli desktop */}
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
              className="flex size-9 shrink-0 items-center justify-center rounded-full transition hover:bg-[#EEF1F8] lg:hidden"
            >
              <Menu className="size-5 text-[#1D2B64]" />
            </button>
            <button
              onClick={() => setRailCollapsed((v) => !v)}
              aria-label={railCollapsed ? 'Déplier le menu' : 'Replier le menu'}
              title={railCollapsed ? 'Déplier le menu' : 'Replier le menu'}
              className="hidden size-9 shrink-0 items-center justify-center rounded-lg border border-[#E3E8F4] text-[#1D2B64] transition hover:bg-[#EEF1F8] lg:flex"
            >
              {railCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          </div>

          {/* Recherche de sections */}
          <div className="relative hidden w-full max-w-md md:block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8A94B8]" />
            <input
              value={navQuery}
              onChange={(e) => setNavQuery(e.target.value)}
              placeholder="Rechercher une section… (commandes, menu, staff)"
              className="h-10 w-full rounded-full bg-[#EEF1F8] pl-10 pr-4 text-xs font-medium text-[#1D2B64] outline-none ring-1 ring-transparent transition placeholder:text-[#8A94B8] focus:bg-white focus:ring-[#9FB0F0]"
            />
            {navMatches.length > 0 && (
              <div className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-2xl border border-[#E3E8F4] bg-white p-1.5 shadow-lg">
                {navMatches.map((m) => {
                  const wb = WALLBOARD_LINKS.find((w) => w.id === m.id)
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (wb) { window.open(wb.href, '_blank', 'noopener,noreferrer') } else { setActiveNav(m.id) }
                        setNavQuery('')
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-[#EEF1F8]"
                    >
                      <m.icon className="size-4 text-[#2F3EA8]" />
                      <span className="text-xs font-bold text-[#1D2B64]">{m.label}</span>
                      {wb && <ExternalLink className="ml-auto size-3 text-[#8A94B8]" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Mode sombre / clair */}
            <button
              onClick={toggleDarkMode}
              title={darkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
              aria-label={darkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="flex size-9 items-center justify-center rounded-full transition hover:bg-[#A855F7]/10"
            >
              {darkMode ? <Sun className="size-4 text-[#F59E0B]" /> : <Moon className="size-4 text-[#7C3AED]" />}
            </button>
            <button
              onClick={() => setActiveNav('overview')}
              title="Notifications client"
              className="relative flex size-9 items-center justify-center rounded-full transition hover:bg-[#EEF1F8]"
            >
              <BellRing className="size-4 text-[#1D2B64]" />
              {newAlertCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[8px] font-bold text-white">
                  {newAlertCount > 9 ? '9+' : newAlertCount}
                </span>
              )}
            </button>
            <button
              onClick={toggleSound}
              title={soundOn ? 'Désactiver le son' : 'Activer le son'}
              className="flex size-9 items-center justify-center rounded-full transition hover:bg-[#EEF1F8]"
            >
              {soundOn ? <Volume2 className="size-4 text-[#2F3EA8]" /> : <VolumeX className="size-4 text-[#8A94B8]" />}
            </button>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              title="Actualiser"
              className="flex size-9 items-center justify-center rounded-full transition hover:bg-[#EEF1F8] disabled:opacity-50"
            >
              <RefreshCw className={cn('size-4 text-[#1D2B64]', refreshing && 'animate-spin')} />
            </button>
            {/* Avatar établissement (initiales) */}
            <span
              title="Établissement connecté"
              className="ml-1 flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2F3EA8] to-[#1E2A8C] text-[11px] font-extrabold text-white ring-2 ring-[#E3E8FA]"
            >
              HB
            </span>
          </div>
        </header>

        {/* Barre fil d'Ariane + mini-stats vagues (style « Key ») */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#E3E8F4] bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#E3E8F4] bg-white shadow-sm">
              <Home className="size-3.5 text-[#2F3EA8]" />
            </span>
            <span className="font-semibold text-[#8A94B8]">Accueil</span>
            <ChevronRight className="size-3.5 shrink-0 text-[#8A94B8]" />
            <span className="truncate font-bold text-[#1D2B64]">{activeItem?.label ?? "Vue d'ensemble"}</span>
            <span className="ml-3 hidden text-[10px] font-medium text-[#8A94B8] md:inline">{clock.toLocaleTimeString('fr-FR')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <div className="hidden items-center gap-2 sm:flex">
              <svg viewBox="0 0 64 24" className="h-6 w-14" aria-hidden>
                <path d="M0 18 C 8 6, 16 6, 24 14 S 40 22, 48 10 S 58 4, 64 8" stroke="#F87171" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              </svg>
              <div className="leading-tight">
                <p className="text-sm font-extrabold text-[#1D2B64]">{orders.length}</p>
                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#8A94B8]">Commandes</p>
              </div>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <svg viewBox="0 0 64 24" className="h-6 w-14" aria-hidden>
                <path d="M0 14 C 10 20, 18 6, 28 12 S 44 18, 52 8 S 60 6, 64 10" stroke="#2F3EA8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              </svg>
              <div className="leading-tight">
                <p className="text-sm font-extrabold text-[#1D2B64]">{stats.avgStars}</p>
                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#8A94B8]">Satisfaction</p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20">
              <Loader2 className="size-8 animate-spin text-[#2F3EA8]" />
              <p className="text-sm text-[#8A94B8]">Chargement des données...</p>
            </div>
          ) : (
            <>
              {activeNav === 'overview' && (
                <OverviewTab
                  stats={stats}
                  orders={orders}
                  requests={requests}
                  incidents={incidents}
                  feedback={feedback}
                  alerts={alerts.slice(0, 6)}
                  onAck={updateAlertStatus}
                  locations={locations}
                  staff={staff}
                  onNavigate={setActiveNav}
                />
              )}
              {activeNav === 'orders' && <OrdersTab orders={orders} onUpdateStatus={updateOrderStatus} onDelete={deleteOrder} />}
              {activeNav === 'requests' && <RequestsTab requests={requests} staff={staff} onUpdateStatus={updateRequestStatus} onAssign={assignRequest} onDelete={deleteRequest} />}
              {activeNav === 'servercalls' && <ServerCallsTab alerts={alerts} onAck={updateAlertStatus} />}
              {activeNav === 'incidents' && <IncidentsTab incidents={incidents} staff={staff} onUpdateStatus={updateIncidentStatus} onAssign={assignIncident} onDelete={deleteIncident} />}
              {activeNav === 'feedback' && <FeedbackTab feedback={feedback} />}
              {activeNav === 'voicereviews' && <VoiceReviewsTab capsules={capsules} onRefresh={loadData} />}
              {activeNav === 'menu' && <MenuTab items={menuItems} onRefresh={loadData} />}
              {activeNav === 'minibar' && <MinibarTab items={minibarItems} onRefresh={loadData} />}
              {activeNav === 'events' && <EventsTab />}
              {activeNav === 'serviceprices' && <ServicePricesTab />}
              {activeNav === 'banner' && <BannerTab />}
              {activeNav === 'qrcodes' && <QRCodesTab locations={locations} onRefresh={loadData} />}
              {activeNav === 'tourism' && <TourismTab places={touristPlaces} onRefresh={loadData} />}
              {activeNav === 'lostfound' && <LostFoundTab newGuestIds={recentLostIds} />}
              {activeNav === 'staff' && <StaffTab staff={staff} onRefresh={loadData} />}
              {activeNav === 'flashalerts' && <FlashAlertsTab />}
              {activeNav === 'veille' && <CompetitorWatchTab menuItems={menuItems} />}
              {activeNav === 'settings' && <SettingsTab />}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

// ============================================================
// Overview Tab
// ============================================================

function OverviewTab({ stats, orders, requests, incidents, feedback, alerts, onAck, locations, staff, onNavigate }: {
  stats: { pendingOrders: number; preparingOrders: number; activeRequests: number; openIncidents: number; newAlerts: number; avgStars: string; totalFeedback: number }
  orders: HotelOrder[]
  requests: HotelServiceRequest[]
  incidents: HotelIncident[]
  feedback: HotelFeedback[]
  alerts: HotelAlert[]
  onAck: (id: string, status: string) => void
  locations: HotelLocation[]
  staff: HotelStaff[]
  onNavigate: (id: NavId) => void
}) {
  // --- Nom de l'hôtel (récupéré depuis /api/hotel/settings) ---
  const [hotelName, setHotelName] = useState<string>('Hôtel')
  useEffect(() => {
    let active = true
    fetch('/api/hotel/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (active && j?.ok && j.data?.hotel?.name) setHotelName(j.data.hotel.name) })
      .catch(() => { /* silent fallback */ })
    return () => { active = false }
  }, [])

  // --- Heure courante (pour la ligne de statut du hero) ---
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(t)
  }, [])

  // --- Salutation selon l'heure ---
  const hour = now.getHours()
  const greeting = hour >= 5 && hour < 12 ? 'Bonjour' : hour >= 12 && hour < 18 ? 'Bon après-midi' : 'Bonsoir'

  // --- Initiale du nom de l'hôtel (pour le médaillon hero) ---
  const hotelInitial = (hotelName.trim()[0] ?? 'H').toUpperCase()

  // --- Donut data (4 jauges) ---
  // Commandes du jour (créées aujourd'hui)
  const todayOrders = useMemo(() => {
    const d = new Date()
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    return orders.filter((o) => {
      const t = new Date(o.createdAt).getTime()
      return !isNaN(t) && t >= start
    })
  }, [orders])

  // Demandes actives (non résolues)
  const activeRequests = useMemo(
    () => requests.filter((r) => r.status !== 'resolved'),
    [requests],
  )

  // Avis non lus — proxy : avis récents (< 24h) sans réponse callback.
  // HotelFeedback n'expose pas d'isRead ; on prend les avis des dernières 24h
  // comme étant "à traiter" + nombre total pour max.
  const unreadFeedback = useMemo(() => {
    const dayAgo = Date.now() - 24 * 3600 * 1000
    return feedback.filter((f) => new Date(f.createdAt).getTime() >= dayAgo)
  }, [feedback])

  // Incidents non résolus
  const unresolvedIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'resolved'),
    [incidents],
  )

  // --- Activité récente (timeline) : 5 derniers événements (orders/requests/incidents) ---
  type ActivityItem = {
    id: string
    icon: React.ElementType
    color: string
    title: string
    desc: string
    time: string
    iso: number
  }
  const recentActivity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = []
    orders.slice(0, 12).forEach((o) => {
      const st = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#94A3B8' }
      const t = new Date(o.createdAt).getTime()
      if (isNaN(t)) return
      items.push({
        id: `ord-${o.id}`,
        icon: UtensilsCrossed,
        color: st.color,
        title: `Commande ${o.orderRef} · ${st.label}`,
        desc: `${LOC_LABELS[o.loc] ?? o.loc} ${o.locRef}${o.guestName ? ` · ${o.guestName}` : ''}`,
        time: timeAgo(o.createdAt),
        iso: t,
      })
    })
    requests.slice(0, 12).forEach((r) => {
      const st = REQUEST_STATUS_INFO[r.status] ?? { label: r.status, color: '#94A3B8' }
      const t = new Date(r.createdAt).getTime()
      if (isNaN(t)) return
      items.push({
        id: `req-${r.id}`,
        icon: Bell,
        color: st.color,
        title: `Demande ${r.requestRef} · ${REQUEST_TYPE_LABELS[r.type] ?? r.type}`,
        desc: r.loc ? `${LOC_LABELS[r.loc] ?? r.loc} ${r.locRef ?? ''}`.trim() : (r.guestName ?? 'Client'),
        time: timeAgo(r.createdAt),
        iso: t,
      })
    })
    incidents.slice(0, 12).forEach((i) => {
      const t = new Date(i.createdAt).getTime()
      if (isNaN(t)) return
      items.push({
        id: `inc-${i.id}`,
        icon: AlertTriangle,
        color: '#EF4444',
        title: `Signalement ${i.incidentRef} · ${INCIDENT_TYPE_LABELS[i.type] ?? i.type}`,
        desc: i.loc ? `${LOC_LABELS[i.loc] ?? i.loc} ${i.locRef ?? ''}`.trim() : (i.guestName ?? 'Client'),
        time: timeAgo(i.createdAt),
        iso: t,
      })
    })
    feedback.slice(0, 6).forEach((f) => {
      const t = new Date(f.createdAt).getTime()
      if (isNaN(t)) return
      items.push({
        id: `fb-${f.id}`,
        icon: Star,
        color: '#EC4899',
        title: `Avis ${f.stars}/5 reçu`,
        desc: f.guestName ?? 'Un client',
        time: timeAgo(f.createdAt),
        iso: t,
      })
    })
    return items.sort((a, b) => b.iso - a.iso).slice(0, 5)
  }, [orders, requests, incidents, feedback])

  // --- Grille de modules (16 cartes) ---
  // wallboard-admin ouvre une nouvelle fenêtre (TV), les autres changent d'onglet.
  const handleModuleClick = (id: string) => {
    if (id === 'wallboard-admin') {
      window.open('/hotel-wallboard-admin', '_blank', 'noopener,noreferrer')
      return
    }
    if (id === 'wallboard-kitchen') {
      window.open('/hotel-wallboard-kitchen', '_blank', 'noopener,noreferrer')
      return
    }
    onNavigate(id as NavId)
  }

  const MODULES: Array<{ id: string; label: string; desc: string; icon: React.ElementType; color: string; external?: boolean }> = [
    { id: 'overview', label: "Vue d'ensemble", desc: 'Tableau de bord', icon: LayoutDashboard, color: '#A855F7' },
    { id: 'orders', label: 'Commandes', desc: 'Room service & restaurant', icon: UtensilsCrossed, color: '#06B6D4' },
    { id: 'requests', label: 'Demandes', desc: 'Services & conciergerie', icon: Bell, color: '#F59E0B' },
    { id: 'incidents', label: 'Signalements', desc: 'Incidents & maintenance', icon: AlertTriangle, color: '#EF4444' },
    { id: 'feedback', label: 'Avis', desc: 'Retours clients', icon: Star, color: '#10B981' },
    { id: 'voicereviews', label: 'Avis vocal', desc: 'Capsules temporelles', icon: AudioLines, color: '#EC4899' },
    { id: 'wallboard-admin', label: 'Wallboard Admin', desc: 'Écran TV réception', icon: Monitor, color: '#8B5CF6', external: true },
    { id: 'wallboard-kitchen', label: 'Wallboard Cuisine', desc: 'Écran TV cuisine (KDS)', icon: UtensilsCrossed, color: '#F97316', external: true },
    { id: 'menu', label: 'Menu', desc: 'Carte du restaurant', icon: ShoppingBag, color: '#F97316' },
    { id: 'minibar', label: 'Minibar', desc: 'Produits en chambre', icon: Wine, color: '#DC2626' },
    { id: 'events', label: 'Événements', desc: 'Soirées & activités', icon: CalendarHeart, color: '#7C3AED' },
    { id: 'servercalls', label: 'Notifications Serveur', desc: 'Appels serveur/barman', icon: BellRing, color: '#06B6D4' },
    { id: 'flashalerts', label: 'Alertes Flash', desc: 'Notifications clients', icon: Zap, color: '#F59E0B' },
    { id: 'veille', label: 'Veille', desc: 'Concurrence & prix', icon: TrendingUp, color: '#10B981' },
    { id: 'banner', label: 'Bannières', desc: 'Images QR personnalisables', icon: ImageIcon, color: '#0891B2' },
    { id: 'qrcodes', label: 'QR Codes', desc: 'Chambres, tables, transats', icon: QrCode, color: '#059669' },
    { id: 'tourism', label: 'Tourisme', desc: 'Lieux à proximité', icon: MapPinned, color: '#D97706' },
    { id: 'lostfound', label: 'Objets perdus', desc: 'Déclarations clients', icon: PackageOpen, color: '#6366F1' },
    { id: 'staff', label: 'Équipe', desc: 'Personnel & rôles', icon: Users, color: '#0EA5E9' },
    { id: 'settings', label: 'Paramètres', desc: 'Configuration hôtel', icon: Settings, color: '#64748B' },
  ]

  // --- Quick actions (2x2 grid) ---
  const QUICK_ACTIONS: Array<{ id: string; label: string; emoji: string; filled?: boolean }> = [
    { id: 'qrcodes', label: 'Scanner QR Code', emoji: '📲', filled: true },
    { id: 'orders', label: 'Nouvelle commande', emoji: '➕' },
    { id: 'flashalerts', label: 'Alerte Flash', emoji: '🔔' },
    { id: 'settings', label: 'Paramètres', emoji: '⚙️' },
  ]

  // --- Cluster d'alertes live (hero) ---
  // 4 catégories triées par urgence. Une pastille clignote en rouge tant que
  // son compteur n'est pas à zéro (items non traités). Clic = ouvre l'onglet.
  const ALERT_PILLS: Array<{ id: NavId; label: string; icon: React.ElementType; count: number; fast?: boolean }> = [
    { id: 'incidents', label: 'Signalements', icon: AlertTriangle, count: stats.openIncidents, fast: true },
    { id: 'flashalerts', label: 'Alertes Flash', icon: Zap, count: stats.newAlerts },
    { id: 'orders', label: 'Commandes', icon: UtensilsCrossed, count: stats.pendingOrders },
    { id: 'requests', label: 'Demandes', icon: Bell, count: stats.activeRequests },
  ]

  const syncTime = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="space-y-6">
      {/* 1. Hero bannière (glassmorphic violet sombre) */}
      <section className="relative overflow-hidden rounded-2xl border border-[#A855F7]/15 bg-[#1A0B2E]/80 p-5 backdrop-blur-xl sm:p-6">
        {/* Décor : blob gradient en arrière-plan */}
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-gradient-to-br from-[#A855F7]/40 via-[#7C3AED]/20 to-transparent blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-gradient-to-tr from-[#EC4899]/30 to-transparent blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Gauche : médaillon circulaire + initiale */}
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-xl font-black text-white shadow-lg shadow-[#A855F7]/30 ring-2 ring-white/10 sm:size-16 sm:text-2xl">
              {hotelInitial}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-bold leading-tight text-white sm:text-2xl" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                {greeting}, {hotelName}
              </h2>
              <p className="mt-1 text-xs text-white/70 sm:text-sm">
                Bienvenue dans votre espace de supervision. Voici un aperçu de votre activité.
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#06B6D4] sm:text-[11px]">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#06B6D4] opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-[#06B6D4]" />
                </span>
                Système actif · Dernière sync : {syncTime}
              </p>
            </div>
          </div>
          {/* Droite : cluster d'alertes live — clignote en rouge tant que non traité */}
          <div
            role="group"
            aria-label="Alertes en temps réel"
            className="flex w-full gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:w-auto sm:flex-col sm:gap-2 sm:overflow-visible sm:pb-0 [&::-webkit-scrollbar]:hidden"
          >
            {ALERT_PILLS.map((p) => {
              const active = p.count > 0
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onNavigate(p.id)}
                  aria-label={active ? `${p.count} ${p.label.toLowerCase()} à traiter` : `${p.label} : rien à signaler`}
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/50 sm:w-full',
                    active
                      ? cn('hotel-alert-blink text-white', p.fast && 'hotel-alert-blink-fast')
                      : 'border-white/10 bg-white/5 text-white/45 hover:border-[#A855F7]/30 hover:bg-[#A855F7]/10 hover:text-white/70',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <p.icon className="size-4 shrink-0" />
                    <span className="whitespace-nowrap text-[11px] font-bold">{p.label}</span>
                  </span>
                  <span
                    className={cn(
                      'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-black leading-none',
                      active ? 'bg-[#EF4444] text-white shadow-sm shadow-[#EF4444]/40' : 'bg-white/10 text-white/40',
                    )}
                  >
                    {p.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 2. Statistiques en donut (4 colonnes) */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <DonutStat value={todayOrders.length} max={Math.max(10, orders.length)} color="#06B6D4" label="Commandes du jour" />
        <DonutStat value={activeRequests.length} max={Math.max(10, requests.length)} color="#F59E0B" label="Demandes actives" />
        <DonutStat value={unreadFeedback.length} max={Math.max(10, feedback.length)} color="#EC4899" label="Avis non lus" />
        <DonutStat value={unresolvedIncidents.length} max={Math.max(10, incidents.length)} color="#EF4444" label="Incidents ouverts" />
      </section>

      {/* 3. Grille de modules (16 cartes) */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#1D2B64]">Modules de l&apos;hôtel</h3>
          <span className="text-[10px] font-semibold text-[#8A94B8]">{MODULES.length} modules</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModuleClick(m.id)}
              className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-[#A855F7]/10 bg-[#1E1235]/80 p-4 text-left backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[#A855F7]/30 hover:shadow-lg hover:shadow-[#A855F7]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]/50"
            >
              {/* Halo coloré au survol */}
              <div
                aria-hidden
                className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
                style={{ backgroundColor: m.color }}
              />
              {/* Icône circulaire colorée */}
              <div
                className="flex size-12 shrink-0 items-center justify-center rounded-xl shadow-md"
                style={{ backgroundColor: `${m.color}22`, color: m.color, boxShadow: `0 6px 16px -6px ${m.color}66` }}
              >
                <m.icon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{m.label}</p>
                <p className="mt-0.5 truncate text-[11px] text-white/55">{m.desc}</p>
              </div>
              {/* Flèche / indicateur d'action */}
              <span className="absolute right-3 top-3 text-white/20 transition-all duration-200 group-hover:right-2.5 group-hover:text-white/60">
                <ChevronRight className="size-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Quick actions (2x2 grid) */}
      <section>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#1D2B64]">Actions rapides</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => handleModuleClick(a.id)}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5',
                a.filled
                  ? 'bg-[#06B6D4] text-white shadow-md shadow-[#06B6D4]/30 hover:bg-[#0891B2]'
                  : 'border border-[#A855F7]/20 bg-white text-[#1D2B64] hover:border-[#A855F7]/40 hover:bg-[#F5F3FF]',
              )}
            >
              <span aria-hidden className="text-sm">{a.emoji}</span>
              <span className="truncate">{a.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Activité récente (timeline 5 derniers événements) */}
      <section className="rounded-2xl border border-[#E3E8F4] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#A855F7]/10">
              <Clock className="size-3.5 text-[#A855F7]" />
            </span>
            <h3 className="text-sm font-extrabold text-[#1D2B64]">Activité récente</h3>
          </div>
          <span className="text-[10px] font-semibold text-[#8A94B8]">5 derniers événements</span>
        </div>
        {recentActivity.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#8A94B8]">Aucune activité pour le moment</p>
        ) : (
          <ol className="relative max-h-96 space-y-3 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#E3E8F4]">
            {recentActivity.map((item, idx) => (
              <li key={item.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${item.color}1A`, color: item.color }}
                  >
                    <item.icon className="size-4" />
                  </span>
                  {idx < recentActivity.length - 1 && (
                    <span aria-hidden className="mt-1 w-px flex-1 bg-[#E3E8F4]" />
                  )}
                </div>
                <div className="min-w-0 flex-1 pb-1">
                  <p className="truncate text-xs font-bold text-[#1D2B64]">{item.title}</p>
                  <p className="truncate text-[11px] text-[#8A94B8]">{item.desc}</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-[#8A94B8]">{item.time}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

// --- Donut SVG (jauge circulaire avec valeur au centre) ---
function DonutStat({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0
  const circumference = 2 * Math.PI * 28
  const dashOffset = circumference * (1 - pct)
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#A855F7]/10 bg-[#1E1235]/80 p-4 backdrop-blur-xl">
      <div className="relative size-16">
        <svg className="size-full -rotate-90" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
          <circle
            cx="32"
            cy="32"
            r="28"
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-black text-white">{value}</span>
      </div>
      <span className="text-center text-[9px] font-bold uppercase tracking-wider text-[#A855F7]">{label}</span>
    </div>
  )
}

// --- Carte dôme (style « Key » : demi-cercle coloré à gauche, badge variation) ---
function DomeStatCard({ icon: Icon, label, value, color, badge, badgeUp, sub, red }: {
  icon: React.ElementType
  label: string
  value: string
  color: string
  badge?: string
  badgeUp?: boolean
  sub?: string
  red?: boolean
}) {
  return (
    <div className="relative flex items-center overflow-hidden rounded-2xl bg-white p-4 pl-14 shadow-sm">
      {/* Dôme : cercle dont le centre est sur le bord gauche de la carte */}
      <span aria-hidden className="absolute -left-11 top-1/2 flex size-[88px] -translate-y-1/2 items-center justify-center rounded-full" style={{ backgroundColor: color }}>
        <Icon className="size-6 translate-x-[24px] text-white" />
      </span>
      <div className="relative min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-xs font-semibold text-[#8A94B8]">{label}</p>
          {badge && (
            <span className={cn(
              'flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[9px] font-extrabold',
              badgeUp ? 'bg-[#059669]/10 text-[#059669]' : 'bg-[#DC2626]/10 text-[#DC2626]',
            )}>
              {badgeUp ? '▲' : '▼'} {badge}
            </span>
          )}
        </div>
        <p className={cn('mt-1 text-2xl font-extrabold leading-tight', red ? 'text-[#E64545]' : 'text-[#1D2B64]')}>{value}</p>
        {sub && <p className="mt-0.5 truncate text-[10px] font-medium text-[#8A94B8]">{sub}</p>}
      </div>
    </div>
  )
}

// --- Carte KPI « OVERALL » (label uppercase, delta vert, sparkline dégradée) ---
function KpiCard({ label, value, delta, icon: Icon, color, points, sub }: {
  label: string
  value: string
  delta?: number
  icon: React.ElementType
  color: string
  points: number[]
  sub?: string
}) {
  const gid = `spark-${color.replace('#', '')}`
  const max = Math.max(1, ...points)
  const step = points.length > 1 ? 100 / (points.length - 1) : 100
  const pts = points.map((v, i) => `${i * step},${30 - (v / max) * 26 - 2}`).join(' ')
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#8A94B8]">{label}</p>
          <p className="mt-1 truncate text-lg font-extrabold text-[#1D2B64]">{value}</p>
          {delta !== undefined ? (
            <p className={cn('mt-0.5 text-[10px] font-bold', delta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]')}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% vs hier
            </p>
          ) : sub ? (
            <p className="mt-0.5 text-[10px] font-semibold text-[#8A94B8]">{sub}</p>
          ) : null}
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2" style={{ borderColor: color, color }}>
          <Icon className="size-5" />
        </span>
      </div>
      {points.length > 1 && (
        <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-2 h-10 w-full" aria-hidden>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,32 ${pts} 100,32`} fill={`url(#${gid})`} />
          <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  )
}

// ============================================================
// Orders Tab
// ============================================================

function OrdersTab({ orders, onUpdateStatus, onDelete }: { orders: HotelOrder[]; onUpdateStatus: (id: string, status: string) => void; onDelete: (id: string) => void }) {
  const [filter, setFilter] = useState<string>('all')
  const [detailOrder, setDetailOrder] = useState<HotelOrder | null>(null)
  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter)
  // Sécurité #3 — Validation humaine express : commande > 25 000 FCFA.
  // Le total est souligné visuellement (ligne orange) + badge « Commande élevée »
  // pour alerter la réception. L'API ajoute aussi `highValue` au POST response.
  const HIGH_VALUE_THRESHOLD = 25000
  const highValueCount = filtered.filter((o) => o.total > HIGH_VALUE_THRESHOLD).length

  return (
    <div className="space-y-3">
      {/* Sécurité #3 — Bandeau d'alerte commandes élevées */}
      {highValueCount > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-2 text-xs font-bold text-[#B45309]">
          <AlertTriangle className="size-4" />
          {highValueCount} commande{highValueCount > 1 ? 's' : ''} élevée{highValueCount > 1 ? 's' : ''} (&gt; 25 000 FCFA) à surveiller en priorité
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'preparing', 'ready', 'served'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-bold transition',
              filter === f ? 'bg-[#2F3EA8] text-white' : 'bg-white text-[#1A1A1A]/60 hover:bg-[#E9EEFB]',
            )}
          >
            {f === 'all' ? 'Tous' : ORDER_STATUS_INFO[f]?.label ?? f}
            <span className="ml-1 opacity-60">({f === 'all' ? orders.length : orders.filter((o) => o.status === f).length})</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#E9EEFB]">
              <tr>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Réf</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Lieu</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Client</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Articles</th>
                <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Total</th>
                <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Statut</th>
                <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucune commande</td></tr>
              ) : (
                filtered.map((o) => {
                  const st = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#999' }
                  const items = parseItems(o.items)
                  const highValue = o.total > 25000
                  return (
                    <tr key={o.id} className={cn('border-t border-[#EAE5DC]/50 hover:bg-[#E9EEFB]/50', highValue && 'bg-[#F59E0B]/[0.08] hover:bg-[#F59E0B]/[0.13]')}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-[#1D2B64]">{o.orderRef}</p>
                          {highValue && (
                            <Badge className="bg-[#F59E0B]/20 text-[10px] text-[#B45309]" title="Commande > 25 000 FCFA">
                              <AlertTriangle className="mr-0.5 size-2.5" /> Élevée
                            </Badge>
                          )}
                        </div>
                        <p className="text-[10px] text-[#1A1A1A]/40">{timeAgo(o.createdAt)} · {formatDateTime(o.createdAt)}</p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">
                        {LOC_LABELS[o.loc] ?? o.loc} {o.locRef}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{o.guestName ?? '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">
                        {items.map((it, i) => (
                          <span key={i} className="block">{it.qty}x {it.name}</span>
                        ))}
                      </td>
                      <td className={cn('px-3 py-2.5 text-right text-xs font-bold', highValue ? 'text-[#B45309]' : 'text-[#1D2B64]')}>{formatFCFA(o.total)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#1D2B64]"
                            onClick={() => setDetailOrder(o)} title="Voir le détail"
                          >
                            <Eye className="size-3" /> Détail
                          </Button>
                          {o.status === 'pending' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#F59E0B]" onClick={() => onUpdateStatus(o.id, 'preparing')}>
                              Préparer
                            </Button>
                          )}
                          {o.status === 'preparing' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#2F3EA8]" onClick={() => onUpdateStatus(o.id, 'ready')}>
                              Prête
                            </Button>
                          )}
                          {o.status === 'ready' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#059669]" onClick={() => onUpdateStatus(o.id, 'served')}>
                              Servie
                            </Button>
                          )}
                          <Button
                            size="sm" variant="ghost"
                            className="h-7 gap-1 px-2 text-[10px] text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#B91C1C]"
                            onClick={() => onDelete(o.id)}
                            title="Supprimer cette commande"
                          >
                            <Trash2 className="size-3" /> Supprimer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Détail de la commande */}
      <Dialog open={!!detailOrder} onOpenChange={(v) => !v && setDetailOrder(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          {detailOrder && (() => {
            const o = detailOrder
            const st = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#999' }
            const items = parseItems(o.items)
            const itemsTotal = items.reduce((s, it) => s + it.price * it.qty, 0)
            const steps = [
              { label: 'Reçue', at: o.createdAt },
              { label: 'En préparation', at: o.preparedAt },
              { label: 'Prête', at: o.readyAt },
              { label: 'Servie', at: o.servedAt },
            ]
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-[#1D2B64]">
                    Commande {o.orderRef}
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </DialogTitle>
                  <DialogDescription>
                    {LOC_LABELS[o.loc] ?? o.loc} {o.locRef} · {new Date(o.createdAt).toLocaleString('fr-FR')}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-1">
                  {/* Client */}
                  <div className="rounded-lg bg-[#E9EEFB] p-3 text-xs">
                    <p className="font-bold text-[#1D2B64]">Client</p>
                    <p className="mt-1 text-[#1A1A1A]/70">Nom : {o.guestName ?? '—'}</p>
                    <p className="text-[#1A1A1A]/70">Téléphone : {o.guestPhone ?? '—'}</p>
                    <p className="text-[#1A1A1A]/70">
                      Canal : {o.channel === 'whatsapp' ? 'WhatsApp' : 'Cuisine'} · Paiement : {o.paymentMode === 'room' ? 'Sur la chambre' : 'Sur place'}
                    </p>
                  </div>

                  {/* Articles */}
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">Articles ({items.length})</p>
                    <div className="divide-y rounded-lg border border-[#EAE5DC]">
                      {items.map((it, i) => (
                        <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                          <span className="font-semibold text-[#1A1A1A]">{it.qty}x {it.name}</span>
                          <span className="font-bold text-[#1D2B64]">{formatFCFA(it.price * it.qty)}</span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between bg-[#E9EEFB] px-3 py-2 text-xs">
                        <span className="font-bold text-[#1D2B64]">Total</span>
                        <span className="font-extrabold text-[#1D2B64]">
                          {formatFCFA(o.total)}
                          {itemsTotal !== o.total && <span className="ml-1 font-normal text-[#1A1A1A]/40">(articles : {formatFCFA(itemsTotal)})</span>}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Notes */}
                  {o.notes && (
                    <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-xs text-[#1A1A1A]/80">
                      <p className="font-bold text-[#B45309]">Notes du client</p>
                      <p className="mt-1">{o.notes}</p>
                    </div>
                  )}

                  {/* Timeline */}
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">Suivi</p>
                    <div className="space-y-1.5">
                      {steps.map((s) => (
                        <div key={s.label} className="flex items-center gap-2 text-xs">
                          {s.at ? <Check className="size-3.5 text-[#059669]" /> : <Clock className="size-3.5 text-[#1A1A1A]/25" />}
                          <span className={cn(s.at ? 'text-[#1A1A1A]/80' : 'text-[#1A1A1A]/35')}>{s.label}</span>
                          {s.at && <span className="ml-auto text-[10px] text-[#1A1A1A]/40">{new Date(s.at).toLocaleString('fr-FR')}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// AssignDialog — choisir un membre du staff pour une assignation
// ============================================================

function AssignDialog({ open, title, staff, current, onClose, onConfirm }: {
  open: boolean
  title: string
  staff: HotelStaff[]
  current: string | null
  onClose: () => void
  onConfirm: (name: string | null) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-[#1D2B64]">{title}</DialogTitle>
          <DialogDescription>Sélectionnez un membre du staff à assigner.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {staff.filter((s) => s.active).length === 0 && (
            <p className="py-6 text-center text-xs text-[#1A1A1A]/40">Aucun staff actif — ajoutez du personnel dans l&apos;onglet Staff.</p>
          )}
          {staff.filter((s) => s.active).map((s) => (
            <button
              key={s.id}
              onClick={() => onConfirm(s.name)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition hover:bg-[#E9EEFB]',
                current === s.name ? 'border-[#2F3EA8] bg-[#2F3EA8]/10' : 'border-[#EAE5DC]',
              )}
            >
              <UserCheck className="size-4 text-[#2F3EA8]" />
              <span className="font-bold text-[#1D2B64]">{s.name}</span>
              <span className="text-[#1A1A1A]/50">{STAFF_ROLES.find((r) => r.id === s.role)?.label ?? s.role}</span>
              {current === s.name && <Check className="ml-auto size-4 text-[#2F3EA8]" />}
            </button>
          ))}
        </div>
        {current && (
          <Button variant="outline" size="sm" className="w-full" onClick={() => onConfirm(null)}>
            Retirer l&apos;assignation actuelle ({current})
          </Button>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Requests Tab
// ============================================================

function RequestsTab({ requests, staff, onUpdateStatus, onAssign, onDelete }: {
  requests: HotelServiceRequest[]
  staff: HotelStaff[]
  onUpdateStatus: (id: string, status: string) => void
  onAssign: (id: string, assignedTo: string | null) => void
  onDelete: (id: string) => void
}) {
  const [detailRequest, setDetailRequest] = useState<HotelServiceRequest | null>(null)
  const [assignRequest, setAssignRequest] = useState<HotelServiceRequest | null>(null)

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#E9EEFB]">
          <tr>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Réf</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Type</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Client</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Détails</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Assigné à</th>
            <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Statut</th>
            <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {requests.length === 0 ? (
            <tr><td colSpan={7} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucune demande</td></tr>
          ) : (
            requests.map((r) => {
              const st = REQUEST_STATUS_INFO[r.status] ?? { label: r.status, color: '#999' }
              return (
                <tr key={r.id} className="border-t border-[#EAE5DC]/50">
                  <td className="px-3 py-2.5">
                    <p className="text-xs font-bold text-[#1D2B64]">{r.requestRef}</p>
                    <p className="text-[10px] text-[#1A1A1A]/40">{timeAgo(r.createdAt)} · {formatDateTime(r.createdAt)}</p>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{REQUEST_TYPE_LABELS[r.type] ?? r.type}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{r.guestName ?? '—'}</td>
                  <td className="max-w-44 truncate px-3 py-2.5 text-xs text-[#1A1A1A]/60" title={r.details ?? ''}>
                    {r.details ?? '—'} {r.preferredTime && `(${r.preferredTime})`}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {r.assignedTo ? (
                      <Badge className="bg-[#2F3EA8]/10 text-[10px] text-[#2F3EA8]">{r.assignedTo}</Badge>
                    ) : (
                      <span className="text-[#1A1A1A]/30">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#1D2B64]" onClick={() => setDetailRequest(r)} title="Voir le détail">
                        <Eye className="size-3" /> Détail
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#0D4FA5]" onClick={() => setAssignRequest(r)} title="Assigner à un membre du staff">
                        <UserPlus className="size-3" /> Assigner
                      </Button>
                      {r.status === 'pending' && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#F59E0B]" onClick={() => onUpdateStatus(r.id, 'in_progress')}>
                          Prendre en charge
                        </Button>
                      )}
                      {r.status === 'in_progress' && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#059669]" onClick={() => onUpdateStatus(r.id, 'resolved')}>
                          Résoudre
                        </Button>
                      )}
                      {r.status === 'resolved' && (
                        <Check className="ml-auto size-4 text-[#059669]" />
                      )}
                      <Button
                        size="sm" variant="ghost"
                        className="h-7 gap-1 px-2 text-[10px] text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#B91C1C]"
                        onClick={() => onDelete(r.id)}
                        title="Supprimer cette demande"
                      >
                        <Trash2 className="size-3" /> Supprimer
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>

      {/* Détail de la demande */}
      <Dialog open={!!detailRequest} onOpenChange={(v) => !v && setDetailRequest(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          {detailRequest && (() => {
            const r = detailRequest
            const st = REQUEST_STATUS_INFO[r.status] ?? { label: r.status, color: '#999' }
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-[#1D2B64]">
                    Demande {r.requestRef}
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </DialogTitle>
                  <DialogDescription>
                    {REQUEST_TYPE_LABELS[r.type] ?? r.type} · {new Date(r.createdAt).toLocaleString('fr-FR')}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-1 text-xs">
                  <div className="rounded-lg bg-[#E9EEFB] p-3">
                    <p className="text-[#1A1A1A]/70">Client : <span className="font-bold text-[#1D2B64]">{r.guestName ?? '—'}</span></p>
                    <p className="text-[#1A1A1A]/70">Lieu : {r.loc ? `${LOC_LABELS[r.loc] ?? r.loc} ${r.locRef ?? ''}` : '—'}</p>
                    <p className="text-[#1A1A1A]/70">Créneaux souhaité : {r.preferredTime ?? '—'}</p>
                    <p className="text-[#1A1A1A]/70">Assigné à : {r.assignedTo ?? 'non assigné'}</p>
                  </div>
                  <div>
                    <p className="mb-1 font-bold uppercase tracking-wide text-[#1A1A1A]/50">Détails de la demande</p>
                    <p className="whitespace-pre-wrap rounded-lg border border-[#EAE5DC] p-3 text-[#1A1A1A]/80">{r.details ?? '—'}</p>
                  </div>
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <AssignDialog
        open={!!assignRequest}
        title={`Assigner la demande ${assignRequest?.requestRef ?? ''}`}
        staff={staff}
        current={assignRequest?.assignedTo ?? null}
        onClose={() => setAssignRequest(null)}
        onConfirm={(name) => {
          if (assignRequest) onAssign(assignRequest.id, name)
          setAssignRequest(null)
        }}
      />
    </div>
  )
}

// ============================================================
// Incidents Tab
// ============================================================

function IncidentsTab({ incidents, staff, onUpdateStatus, onAssign, onDelete }: {
  incidents: HotelIncident[]
  staff: HotelStaff[]
  onUpdateStatus: (id: string, status: string) => void
  onAssign: (id: string, assignedTo: string | null) => void
  onDelete: (id: string) => void
}) {
  const [detailIncident, setDetailIncident] = useState<HotelIncident | null>(null)
  const [assignIncident, setAssignIncident] = useState<HotelIncident | null>(null)

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#E9EEFB]">
          <tr>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Réf</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Type</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Lieu</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Description</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Assigné à</th>
            <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Statut</th>
            <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {incidents.length === 0 ? (
            <tr><td colSpan={7} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun incident</td></tr>
          ) : (
            incidents.map((i) => {
              const st = REQUEST_STATUS_INFO[i.status] ?? { label: i.status, color: '#999' }
              return (
                <tr key={i.id} className="border-t border-[#EAE5DC]/50">
                  <td className="px-3 py-2.5">
                    <p className="text-xs font-bold text-[#1D2B64]">{i.incidentRef}</p>
                    <p className="text-[10px] text-[#1A1A1A]/40">{timeAgo(i.createdAt)} · {formatDateTime(i.createdAt)}</p>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{INCIDENT_TYPE_LABELS[i.type] ?? i.type}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{i.loc ? `${LOC_LABELS[i.loc] ?? i.loc} ${i.locRef ?? ''}` : '—'}</td>
                  <td className="max-w-44 truncate px-3 py-2.5 text-xs text-[#1A1A1A]/60" title={i.description ?? ''}>{i.description ?? '—'}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {i.assignedTo ? (
                      <Badge className="bg-[#2F3EA8]/10 text-[10px] text-[#2F3EA8]">{i.assignedTo}</Badge>
                    ) : (
                      <span className="text-[#1A1A1A]/30">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#1D2B64]" onClick={() => setDetailIncident(i)} title="Voir le détail">
                        <Eye className="size-3" /> Détail
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#0D4FA5]" onClick={() => setAssignIncident(i)} title="Assigner à un membre du staff">
                        <UserPlus className="size-3" /> Assigner
                      </Button>
                      {i.status === 'pending' && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#F59E0B]" onClick={() => onUpdateStatus(i.id, 'in_progress')}>
                          Prendre en charge
                        </Button>
                      )}
                      {i.status === 'in_progress' && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#059669]" onClick={() => onUpdateStatus(i.id, 'resolved')}>
                          Résoudre
                        </Button>
                      )}
                      {i.status === 'resolved' && (
                        <Check className="ml-auto size-4 text-[#059669]" />
                      )}
                      <Button
                        size="sm" variant="ghost"
                        className="h-7 gap-1 px-2 text-[10px] text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#B91C1C]"
                        onClick={() => onDelete(i.id)}
                        title="Supprimer ce signalement"
                      >
                        <Trash2 className="size-3" /> Supprimer
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>

      {/* Détail du signalement */}
      <Dialog open={!!detailIncident} onOpenChange={(v) => !v && setDetailIncident(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          {detailIncident && (() => {
            const inc = detailIncident
            const st = REQUEST_STATUS_INFO[inc.status] ?? { label: inc.status, color: '#999' }
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-[#1D2B64]">
                    Signalement {inc.incidentRef}
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </DialogTitle>
                  <DialogDescription>
                    {INCIDENT_TYPE_LABELS[inc.type] ?? inc.type} · {new Date(inc.createdAt).toLocaleString('fr-FR')}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-1 text-xs">
                  {inc.photoUrl && (
                    <div className="overflow-hidden rounded-lg border border-[#EAE5DC]">
                      <img src={inc.photoUrl} alt={`Photo du signalement ${inc.incidentRef}`} className="max-h-64 w-full object-contain" />
                    </div>
                  )}
                  <div className="rounded-lg bg-[#E9EEFB] p-3">
                    <p className="text-[#1A1A1A]/70">Client : <span className="font-bold text-[#1D2B64]">{inc.guestName ?? '—'}</span></p>
                    <p className="text-[#1A1A1A]/70">Lieu : {inc.loc ? `${LOC_LABELS[inc.loc] ?? inc.loc} ${inc.locRef ?? ''}` : '—'}</p>
                    <p className="text-[#1A1A1A]/70">Assigné à : {inc.assignedTo ?? 'non assigné'}</p>
                  </div>
                  <div>
                    <p className="mb-1 font-bold uppercase tracking-wide text-[#1A1A1A]/50">Description</p>
                    <p className="whitespace-pre-wrap rounded-lg border border-[#EAE5DC] p-3 text-[#1A1A1A]/80">{inc.description ?? '—'}</p>
                  </div>
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <AssignDialog
        open={!!assignIncident}
        title={`Assigner le signalement ${assignIncident?.incidentRef ?? ''}`}
        staff={staff}
        current={assignIncident?.assignedTo ?? null}
        onClose={() => setAssignIncident(null)}
        onConfirm={(name) => {
          if (assignIncident) onAssign(assignIncident.id, name)
          setAssignIncident(null)
        }}
      />
    </div>
  )
}

// ============================================================
// Feedback Tab
// ============================================================

const QUALITY_CRITERIA_LABELS: Record<string, string> = {
  accueil: 'Accueil', proprete: 'Propreté', chambre: 'Chambre', restauration: 'Restauration',
}

function FeedbackTab({ feedback }: { feedback: HotelFeedback[] }) {
  const avg = feedback.length > 0 ? (feedback.reduce((s, f) => s + f.stars, 0) / feedback.length).toFixed(1) : '—'
  const callbacks = feedback.filter((f) => f.callbackRequested).length
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Star className="size-8 fill-[#F59E0B] text-[#F59E0B]" />
          <div>
            <p className="text-3xl font-bold text-[#1D2B64]">{avg}</p>
            <p className="text-xs text-[#1A1A1A]/50">{feedback.length} avis au total</p>
          </div>
          {callbacks > 0 && (
            <div className="ml-auto rounded-xl bg-[#DC2626]/10 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-[#DC2626]">{callbacks}</p>
              <p className="text-[10px] font-bold text-[#DC2626]">Rappel(s) demandé(s)</p>
            </div>
          )}
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {feedback.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-[#1A1A1A]/40">Aucun avis pour le moment</p>
          </div>
        ) : (
          feedback.map((f) => {
            let criteria: Record<string, number> | null = null
            try {
              criteria = f.categoryRatings ? JSON.parse(f.categoryRatings) : null
            } catch { criteria = null }
            return (
              <div key={f.id} className={cn('rounded-xl bg-white p-4 shadow-sm', f.callbackRequested && 'ring-2 ring-[#DC2626]/40')}>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className={cn('size-4', s <= f.stars ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#1A1A1A]/20')} />
                  ))}
                  <span className="ml-2 text-xs font-semibold text-[#1D2B64]">{f.guestName ?? 'Anonyme'}</span>
                  {f.googleReviewSubmitted && (
                    <Badge className="ml-auto bg-[#059669]/10 text-[10px] text-[#059669]">Google Avis</Badge>
                  )}
                  {f.callbackRequested && (
                    <Badge className="bg-[#DC2626]/10 text-[10px] text-[#DC2626]">
                      <Phone className="mr-1 inline size-3" /> Rappel demandé
                    </Badge>
                  )}
                </div>
                {/* Boucle Qualité — notes par critère */}
                {criteria && Object.keys(criteria).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Object.entries(criteria).map(([k, v]) => (
                      <span key={k} className="inline-flex items-center gap-1 rounded-full bg-[#2F3EA8]/8 px-2 py-0.5 text-[10px] font-semibold text-[#1D2B64]">
                        {QUALITY_CRITERIA_LABELS[k] ?? k}
                        <span className="font-bold text-[#F59E0B]">{v}/5</span>
                      </span>
                    ))}
                  </div>

                )}
                {f.comment && <p className="mt-2 text-sm text-[#1A1A1A]/70">{f.comment}</p>}
                <p className="mt-2 text-[10px] text-[#1A1A1A]/40">{timeAgo(f.createdAt)}</p>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// ============================================================
// Voice Reviews Tab — Avis vocaux déposés par les clients (capsules)
// ============================================================

function VoiceReviewsTab({ capsules, onRefresh }: { capsules: HotelVoiceReview[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [items, setItems] = useState<HotelVoiceReview[]>(capsules)
  const [modFilter, setModFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')
  const [busy, setBusy] = useState<{ id: string; action: 'approved' | 'rejected' } | null>(null)
  // Suppression définitive d'un avis vocal
  const [deletingId, setDeletingId] = useState<string | null>(null)
  // Bouton de notification — alerte sonore à chaque nouvel avis vocal
  // (persisté : l'alerte fonctionne même quand l'onglet est fermé)
  const [voiceNotify, setVoiceNotify] = useState(() => voiceNotifyEnabled())

  // Resynchronise quand le parent recharge les données (toutes les 30 s)
  useEffect(() => { setItems(capsules) }, [capsules])

  const refreshAfter = () => {
    // Recharge la liste complète depuis l'API (stats + nouveaux avis éventuels)
    try { onRefresh() } catch { /* ignore — refresh best-effort */ }
  }

  const toggleVoiceNotify = () => {
    const next = !voiceNotify
    setVoiceNotify(next)
    try { localStorage.setItem('hotel_voice_notify', next ? '1' : '0') } catch { /* ignore */ }
    toast({
      title: next ? 'Notification activée' : 'Notification désactivée',
      description: next ? 'Une alerte sonore retentira à chaque nouvel avis vocal.' : undefined,
    })
  }

  const handleDelete = async (c: HotelVoiceReview) => {
    if (!window.confirm('Supprimer définitivement cet avis vocal ?')) return
    setDeletingId(c.id)
    try {
      const res = await fetch('/api/hotel/capsule', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ capsuleId: c.id }),
      })
      const json = await res.json()
      if (json?.ok) {
        setItems((prev) => prev.filter((it) => it.id !== c.id))
        toast({ title: 'Avis vocal supprimé' })
        refreshAfter()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setDeletingId(null)
    }
  }

  const pendingCount = items.filter((c) => (c.moderation ?? 'pending') === 'pending').length
  const unread = items.filter((c) => !c.isRead).length
  const withAudio = items.filter((c) => c.audioUrl).length

  const filtered = modFilter === 'all' ? items : items.filter((c) => (c.moderation ?? 'pending') === modFilter)

  const handleModerate = async (c: HotelVoiceReview, moderation: 'approved' | 'rejected') => {
    setBusy({ id: c.id, action: moderation })
    try {
      const res = await fetch('/api/hotel/capsule', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ capsuleId: c.id, moderation }),
      })
      const json = await res.json()
      if (json?.ok) {
        // 1. Mise à jour locale immédiate (UI réactive)
        setItems((prev) => prev.map((it) => (it.id === c.id ? { ...it, moderation } : it)))
        toast({ title: moderation === 'approved' ? 'Avis validé' : 'Avis rejeté' })
        // 2. Rafraîchit la liste complète depuis l'API (stats + sync parent)
        refreshAfter()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Modération impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      {/* Résumé */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Avis vocaux</p>
          <p className="text-2xl font-bold text-[#1D2B64]">{items.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">En attente</p>
          <p className="text-2xl font-bold text-[#F59E0B]">{pendingCount}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Non lus</p>
          <p className="text-2xl font-bold text-[#F59E0B]">{unread}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Avec audio</p>
          <p className="text-2xl font-bold text-[#2F3EA8]">{withAudio}</p>
        </div>
      </div>

      <p className="text-xs text-[#1A1A1A]/50">
        Messages vocaux et écrits déposés par les clients dans la rubrique « Avis vocal » des QR codes — destinés au prochain occupant de la chambre.
      </p>

      {pendingCount > 0 && (
        <p className="text-xs font-semibold text-[#F59E0B]">
          {pendingCount} avis en attente de validation — approuvez ou rejetez pour contrôler ce qui apparaît sur l&apos;application client.
        </p>
      )}

      {/* Filtres de modération + bouton de notification des nouveaux avis */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {VOICE_MOD_FILTERS.map((t) => (
            <button
              key={t.id}
              onClick={() => setModFilter(t.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                modFilter === t.id ? 'bg-[#2F3EA8] text-white' : 'bg-white text-[#1A1A1A]/60',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={toggleVoiceNotify}
          className={cn(
            'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
            voiceNotify
              ? 'bg-[#059669] text-white shadow-sm hover:bg-[#047857]'
              : 'bg-white text-[#1A1A1A]/60 ring-1 ring-[#1A1A1A]/10 hover:bg-[#1A1A1A]/5',
          )}
          aria-label={voiceNotify ? 'Désactiver la notification des avis vocaux' : 'Activer la notification des avis vocaux'}
        >
          {voiceNotify ? <BellRing className="size-3.5" /> : <BellOff className="size-3.5" />}
          Notification {voiceNotify ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Liste */}
      <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
        {items.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <AudioLines className="mx-auto size-10 text-[#1A1A1A]/20" />
            <p className="mt-3 text-sm text-[#1A1A1A]/40">Aucun avis vocal pour le moment</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <AudioLines className="mx-auto size-10 text-[#1A1A1A]/20" />
            <p className="mt-3 text-sm text-[#1A1A1A]/40">Aucun avis dans ce filtre</p>
          </div>
        ) : (
          filtered.map((c) => {
            const mood = MOOD_INFO[c.mood] ?? { label: c.mood, color: '#6B7280', emoji: '🙂' }
            const mod = c.moderation ?? 'pending'
            const modBadge = VOICE_MOD_INFO[mod] ?? VOICE_MOD_INFO.pending
            const isBusy = busy?.id === c.id
            return (
              <div key={c.id} className={cn('rounded-xl bg-white p-4 shadow-sm', !c.isRead && 'border-l-4 border-[#F59E0B]')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#1D2B64] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white">
                    {LOC_LABELS.room} {c.roomRef}
                  </span>
                  <Badge className="text-[10px]" style={{ backgroundColor: `${mood.color}20`, color: mood.color }}>
                    {mood.emoji} {mood.label}
                  </Badge>
                  <Badge className={cn('text-[10px]', modBadge.cls)}>{modBadge.label}</Badge>
                  {!c.isRead && (
                    <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[9px] font-bold text-white">NOUVEAU</span>
                  )}
                  <span className="ml-auto text-[10px] text-[#1A1A1A]/40">
                    {c.guestName ?? 'Anonyme'} · {timeAgo(c.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#1A1A1A]/75">{c.message}</p>
                {c.audioUrl && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#E9EEFB] p-2">
                    <AudioLines className="size-4 shrink-0 text-[#2F3EA8]" />
                    <audio controls preload="none" src={c.audioUrl} className="h-9 w-full max-w-sm" />
                  </div>
                )}
                {/* Boutons de modération — Valider (vert) / Rejeter (rouge) */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {mod !== 'approved' && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleModerate(c, 'approved')}
                      className="h-7 bg-[#059669] px-2 text-[10px] text-white hover:bg-[#047857]"
                    >
                      {isBusy && busy?.action === 'approved' ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
                      Valider
                    </Button>
                  )}
                  {mod !== 'rejected' && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleModerate(c, 'rejected')}
                      className="h-7 bg-[#DC2626] px-2 text-[10px] text-white hover:bg-[#B91C1C]"
                    >
                      {isBusy && busy?.action === 'rejected' ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" />}
                      Rejeter
                    </Button>
                  )}
                  {/* Supprimer définitivement l'avis vocal (avec confirmation) */}
                  <Button
                    size="sm"
                    disabled={deletingId === c.id}
                    onClick={() => handleDelete(c)}
                    className="h-7 bg-white px-2 text-[10px] text-[#DC2626] ring-1 ring-[#DC2626]/30 hover:bg-[#DC2626]/10"
                  >
                    {deletingId === c.id ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                    Supprimer
                  </Button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// ============================================================
// Notification serveur — tous les appels « serveur » (QR restaurant)
// et « barman » (QR piscine / bar) atterrissent ici en temps réel.
// ============================================================

function ServerCallsTab({ alerts, onAck }: { alerts: HotelAlert[]; onAck: (id: string, status: string) => void }) {
  const calls = alerts.filter((a) => a.type === 'call_waiter' || a.type === 'call_barman')
  const newCalls = calls.filter((a) => a.status === 'new')
  const ackCalls = calls.filter((a) => a.status === 'acknowledged')
  const doneCalls = calls.filter((a) => a.status === 'done')

  return (
    <div className="space-y-3">
      {/* Résumé */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Appels total</p>
          <p className="text-2xl font-bold text-[#1D2B64]">{calls.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Nouveaux</p>
          <p className="text-2xl font-bold text-[#DC2626]">{newCalls.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">En cours</p>
          <p className="text-2xl font-bold text-[#F59E0B]">{ackCalls.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Terminés</p>
          <p className="text-2xl font-bold text-[#059669]">{doneCalls.length}</p>
        </div>
      </div>

      <p className="text-xs text-[#1A1A1A]/50">
        Tous les appels « Appeler le serveur » (QR restaurant) et « Appeler le barman » (QR piscine/bar) atterrissent automatiquement ici.
      </p>

      {/* Liste — appels les plus récents d'abord */}
      <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
        {calls.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <ConciergeBell className="mx-auto size-10 text-[#1A1A1A]/20" />
            <p className="mt-3 text-sm text-[#1A1A1A]/40">Aucun appel serveur / barman pour le moment</p>
          </div>
        ) : (
          calls.map((a) => {
            const info = ALERT_TYPE_INFO[a.type] ?? { label: a.type, color: '#999' }
            const isNew = a.status === 'new'
            return (
              <div key={a.id} className={cn('rounded-xl bg-white p-4 shadow-sm', isNew && 'border-l-4 border-[#DC2626]')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white"
                    style={{ backgroundColor: info.color }}
                  >
                    {info.label}
                  </span>
                  {a.loc && (
                    <span className="rounded-full bg-[#1D2B64] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white">
                      {LOC_LABELS[a.loc] ?? a.loc} {a.locRef}
                    </span>
                  )}
                  {isNew && (
                    <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[9px] font-bold text-white">NOUVEAU</span>
                  )}
                  {a.guestName && <span className="text-[10px] font-semibold text-[#1A1A1A]/60">{a.guestName}</span>}
                  <span className="ml-auto text-[10px] text-[#1A1A1A]/40">{timeAgo(a.createdAt)}</span>
                </div>
                {a.message && <p className="mt-2 text-sm text-[#1A1A1A]/75">{a.message}</p>}
                {/* Actions : Pris en charge → Terminé */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {a.status === 'new' && (
                    <Button
                      size="sm"
                      onClick={() => onAck(a.id, 'acknowledged')}
                      className="h-7 bg-[#F59E0B] px-2 text-[10px] text-white hover:bg-[#D97706]"
                    >
                      <BellRing className="size-3" /> Pris en charge
                    </Button>
                  )}
                  {a.status !== 'done' && (
                    <Button
                      size="sm"
                      onClick={() => onAck(a.id, 'done')}
                      className="h-7 bg-[#059669] px-2 text-[10px] text-white hover:bg-[#047857]"
                    >
                      <CheckCircle2 className="size-3" /> Terminé
                    </Button>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// ============================================================
// Objets perdus ou trouvés — registre tenu par la réception
// ============================================================

type LostItem = {
  id: string
  kind: string
  itemName: string
  description: string | null
  location: string | null
  guestName: string | null
  contact: string | null
  status: string
  handledBy: string | null
  photoUrl?: string | null
  qrToken?: string | null
  createdAt: string
  returnedAt: string | null
}

const LOSTFOUND_STATUS_INFO: Record<string, { label: string; cls: string }> = {
  open: { label: 'À résoudre', cls: 'bg-[#F59E0B]/15 text-[#D97706]' },
  returned: { label: 'Restitué', cls: 'bg-[#059669]/15 text-[#059669]' },
  discarded: { label: 'Classé sans suite', cls: 'bg-[#1A1A1A]/10 text-[#1A1A1A]/50' },
}

function LostFoundTab({ newGuestIds }: { newGuestIds?: Set<string> }) {
  const { toast } = useToast()
  const [items, setItems] = useState<LostItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'open' | 'returned'>('all')
  const [form, setForm] = useState({
    kind: 'found',
    itemName: '',
    description: '',
    location: '',
    guestName: '',
    contact: '',
    handledBy: '',
  })

  const fetchItems = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/lostfound', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setItems(json.data.items ?? [])
    } catch { /* silencieux */ }
    setLoading(false)
  }, [])

  useEffect(() => { fetchItems() }, [fetchItems])

  const handleAdd = async () => {
    if (!form.itemName.trim()) {
      toast({ title: 'Nom de l\u2019objet requis', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/hotel/lostfound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: form.kind === 'lost' ? 'Objet perdu enregistré' : 'Objet trouvé enregistré' })
        setForm({ kind: form.kind, itemName: '', description: '', location: '', guestName: '', contact: '', handledBy: '' })
        fetchItems()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Enregistrement impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleStatus = async (item: LostItem, status: string) => {
    setBusyId(item.id)
    try {
      const res = await fetch('/api/hotel/lostfound', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id, status }),
      })
      const json = await res.json()
      if (json?.ok) {
        setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, status } : it)))
        toast({ title: status === 'returned' ? 'Objet marqué restitué' : 'Statut mis à jour' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Mise à jour impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item: LostItem) => {
    if (!window.confirm(`Supprimer définitivement « ${item.itemName} » du registre ?`)) return
    setBusyId(item.id)
    try {
      const res = await fetch(`/api/hotel/lostfound?itemId=${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        setItems((prev) => prev.filter((it) => it.id !== item.id))
        toast({ title: 'Objet supprimé du registre' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const openCount = items.filter((i) => i.status === 'open').length
  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter)

  return (
    <div className="space-y-3">
      {/* Résumé */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Total registre</p>
          <p className="text-2xl font-bold text-[#1D2B64]">{items.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">À résoudre</p>
          <p className="text-2xl font-bold text-[#F59E0B]">{openCount}</p>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Restitués</p>
          <p className="text-2xl font-bold text-[#059669]">{items.filter((i) => i.status === 'returned').length}</p>
        </div>
      </div>

      {/* Formulaire d'enregistrement */}
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <p className="text-sm font-bold text-[#1D2B64]">Enregistrer un objet</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Type</Label>
            <Select value={form.kind} onValueChange={(v) => setForm((f) => ({ ...f, kind: v }))}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="found">Objet trouvé</SelectItem>
                <SelectItem value="lost">Objet perdu (signalé par un client)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Objet *</Label>
            <Input
              className="mt-1"
              value={form.itemName}
              onChange={(e) => setForm((f) => ({ ...f, itemName: e.target.value }))}
              placeholder="Chargeur iPhone, livre, bijou…"
            />
          </div>
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Lieu</Label>
            <Input
              className="mt-1"
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              placeholder="Chambre 302, piscine, restaurant T5…"
            />
          </div>
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Client</Label>
            <Input
              className="mt-1"
              value={form.guestName}
              onChange={(e) => setForm((f) => ({ ...f, guestName: e.target.value }))}
              placeholder="Nom du client (si connu)"
            />
          </div>
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Contact restitution</Label>
            <Input
              className="mt-1"
              value={form.contact}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              placeholder="Téléphone / email"
            />
          </div>
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Géré par</Label>
            <Input
              className="mt-1"
              value={form.handledBy}
              onChange={(e) => setForm((f) => ({ ...f, handledBy: e.target.value }))}
              placeholder="Membre du staff"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">Description</Label>
            <Textarea
              className="mt-1 min-h-[60px]"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Détails, signes distinctifs…"
            />
          </div>
        </div>
        <Button
          onClick={handleAdd}
          disabled={saving}
          className="mt-3 h-9 w-full bg-[#2F3EA8] text-xs text-white hover:bg-[#1D2B64] sm:w-auto sm:px-6"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
          Enregistrer au registre
        </Button>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'all', label: 'Tous' },
          { id: 'open', label: 'À résoudre' },
          { id: 'returned', label: 'Restitués' },
        ] as const).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-bold transition',
              filter === f.id ? 'bg-[#2F3EA8] text-white' : 'bg-white text-[#1A1A1A]/60',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Liste du registre */}
      <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-white p-8 shadow-sm">
            <Loader2 className="size-5 animate-spin text-[#2F3EA8]" />
            <p className="text-sm text-[#1A1A1A]/50">Chargement du registre…</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <PackageOpen className="mx-auto size-10 text-[#1A1A1A]/20" />
            <p className="mt-3 text-sm text-[#1A1A1A]/40">Aucun objet au registre — enregistrez le premier objet trouvé ou perdu</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <PackageOpen className="mx-auto size-10 text-[#1A1A1A]/20" />
            <p className="mt-3 text-sm text-[#1A1A1A]/40">Aucun objet dans ce filtre</p>
          </div>
        ) : (
          filtered.map((i) => {
            const st = LOSTFOUND_STATUS_INFO[i.status] ?? LOSTFOUND_STATUS_INFO.open
            const isBusy = busyId === i.id
            return (
              <div key={i.id} className="rounded-xl bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white',
                      i.kind === 'lost' ? 'bg-[#DC2626]' : 'bg-[#2F3EA8]',
                    )}
                  >
                    {i.kind === 'lost' ? 'Perdu' : 'Trouvé'}
                  </span>
                  {i.qrToken && (
                    <span className="rounded-full bg-[#06B6D4]/15 px-2.5 py-1 text-[10px] font-extrabold text-[#0891B2]">Via QR client</span>
                  )}
                  {newGuestIds?.has(i.id) && (
                    <span className="animate-pulse rounded-full bg-[#DC2626] px-2.5 py-1 text-[10px] font-extrabold text-white">Nouveau</span>
                  )}
                  <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-extrabold', st.cls)}>{st.label}</span>
                  <span className="ml-auto text-[10px] text-[#1A1A1A]/40">{timeAgo(i.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm font-bold text-[#1A1A1A]/85">{i.itemName}</p>
                {i.description && <p className="mt-1 text-xs text-[#1A1A1A]/60">{i.description}</p>}
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#1A1A1A]/55">
                  {i.location && <span>📍 {i.location}</span>}
                  {i.guestName && <span>👤 {i.guestName}</span>}
                  {i.contact && <span>📞 {i.contact}</span>}
                  {i.handledBy && <span>🛎 {i.handledBy}</span>}
                  {i.returnedAt && <span>✅ Restitué le {new Date(i.returnedAt).toLocaleDateString('fr-FR')}</span>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {i.status !== 'returned' && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleStatus(i, 'returned')}
                      className="h-7 bg-[#059669] px-2 text-[10px] text-white hover:bg-[#047857]"
                    >
                      {isBusy ? <Loader2 className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />}
                      Restitué
                    </Button>
                  )}
                  {i.status === 'returned' && (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleStatus(i, 'open')}
                      className="h-7 bg-[#F59E0B] px-2 text-[10px] text-white hover:bg-[#D97706]"
                    >
                      {isBusy ? <Loader2 className="size-3 animate-spin" /> : <Clock className="size-3" />}
                      Rouvrir
                    </Button>
                  )}
                  <Button
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleDelete(i)}
                    className="h-7 bg-white px-2 text-[10px] text-[#DC2626] ring-1 ring-[#DC2626]/30 hover:bg-[#DC2626]/10"
                  >
                    <Trash2 className="size-3" /> Supprimer
                  </Button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// ============================================================
// Menu Tab
// ============================================================

function MenuTab({ items, onRefresh }: { items: HotelMenuItem[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HotelMenuItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '', description: '', category: 'main', price: '', photoUrl: '',
    visible: ['room', 'restaurant', 'pool'] as string[],
    dietTags: [] as string[],
    prepTime: '15', isFeatured: false,
  })

  const KNOWN_LOCS = MENU_AVAILABLE_AT.map((l) => l.id)

  const toggleVisible = (locId: string) => {
    setForm((f) => ({
      ...f,
      visible: f.visible.includes(locId) ? f.visible.filter((v) => v !== locId) : [...f.visible, locId],
    }))
  }

  const toggleDiet = (dietId: string) => {
    setForm((f) => ({
      ...f,
      dietTags: f.dietTags.includes(dietId) ? f.dietTags.filter((d) => d !== dietId) : [...f.dietTags, dietId],
    }))
  }

  /** Calcule availableAt : cases cochées + valeurs personnalisées préservées (ex: spa). */
  const computeAvailableAt = (visible: string[], original?: string): string => {
    const extras = (original ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !KNOWN_LOCS.includes(s))
    return [...visible, ...extras].join(',') || 'room'
  }

  const openAdd = () => {
    setEditing(null)
    setForm({ name: '', description: '', category: 'main', price: '', photoUrl: '', visible: ['room', 'restaurant', 'pool'], dietTags: [], prepTime: '15', isFeatured: false })
    setModalOpen(true)
  }

  const openEdit = (item: HotelMenuItem) => {
    setEditing(item)
    const locs = item.availableAt.split(',').map((s) => s.trim()).filter(Boolean)
    setForm({
      name: item.name,
      description: item.description ?? '',
      category: item.category,
      price: String(item.price),
      photoUrl: item.photoUrl ?? '',
      visible: KNOWN_LOCS.filter((id) => locs.includes(id)),
      dietTags: (item.dietTags ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      prepTime: String(item.prepTime),
      isFeatured: item.isFeatured,
    })
    setModalOpen(true)
  }

  // Upload d'image (téléchargement depuis l'appareil) → /api/hotel/upload
  const handleUploadImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Fichier invalide', description: 'Choisissez une image (jpg, png, webp…).' })
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop lourde', description: 'Maximum 8 Mo.' })
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const json = await res.json()
      if (json?.ok && json.data?.url) {
        setForm((f) => ({ ...f, photoUrl: json.data.url }))
        toast({ title: 'Image téléchargée' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Upload impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  const toggleAvailable = async (item: HotelMenuItem) => {
    try {
      const res = await fetch(`/api/hotel/menu/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAvailable: !item.isAvailable }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: item.isAvailable ? 'Plat désactivé' : 'Plat activé' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  const handleSave = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Min. 2 caractères' })
      return
    }
    const price = parseInt(form.price, 10)
    if (isNaN(price) || price < 0) {
      toast({ title: 'Prix invalide' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        category: form.category,
        price,
        photoUrl: form.photoUrl.trim() || undefined,
        availableAt: computeAvailableAt(form.visible, editing?.availableAt),
        dietTags: [...form.dietTags],
        prepTime: parseInt(form.prepTime, 10) || 15,
        isFeatured: form.isFeatured,
      }
      const url = editing ? `/api/hotel/menu/${editing.id}` : '/api/hotel/menu'
      const method = editing ? 'PATCH' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: editing ? 'Plat modifié' : 'Plat créé' })
        setModalOpen(false)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingId) return
    try {
      const res = await fetch(`/api/hotel/menu/${deletingId}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Plat supprimé' })
        setDeletingId(null)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#1D2B64]">Menu ({items.length} plats)</h2>
        <Button size="sm" className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={openAdd}>
          <Plus className="size-4" /> Ajouter un plat
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-[#E9EEFB]">
            <tr>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Nom</th>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Catégorie</th>
              <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Prix</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Dispo</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Lieux</th>
              <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun plat. Cliquez sur « Ajouter » pour créer votre premier plat.</td></tr>
            ) : (
              items.map((m) => (
                <tr key={m.id} className="border-t border-[#EAE5DC]/50 hover:bg-[#E9EEFB]/50">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ImgSmart sources={dishImageSources(m)} alt={m.name} className="size-12 shrink-0 rounded-lg" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1D2B64]">{m.name} {m.isFeatured && <Star className="inline size-3 fill-[#F59E0B] text-[#F59E0B]" />}</p>
                        {m.description && <p className="text-[10px] text-[#1A1A1A]/50 line-clamp-1">{m.description}</p>}
                        {(m.dietTags ?? '').trim().length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(m.dietTags ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((tag) => (
                              <span key={tag} className="rounded-full bg-[#059669]/10 px-2 py-0.5 text-[9px] font-bold text-[#059669]">
                                {MENU_DIET_LABELS[tag] ?? tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5"><Badge className="bg-[#2F3EA8]/10 text-[10px] text-[#2F3EA8]">{MENU_CAT_LABELS[m.category] ?? m.category}</Badge></td>
                  <td className="px-3 py-2.5 text-right text-xs font-bold text-[#1D2B64]">{formatFCFA(m.price)}</td>
                  <td className="px-3 py-2.5 text-center">
                    <button onClick={() => toggleAvailable(m)} title={m.isAvailable ? 'Désactiver' : 'Activer'}>
                      <span className={cn('inline-block size-2.5 rounded-full transition', m.isAvailable ? 'bg-[#059669]' : 'bg-[#DC2626]')} />
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap justify-center gap-1">
                      {m.availableAt.split(',').map((s) => s.trim()).filter(Boolean).map((loc) => (
                        <span key={loc} className="rounded-full bg-[#2F3EA8]/10 px-2 py-0.5 text-[9px] font-bold text-[#2F3EA8]">
                          {LOC_LABELS[loc] ?? loc}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#0D4FA5]" onClick={() => openEdit(m)}>
                        <Pencil className="size-3" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#DC2626]" onClick={() => setDeletingId(m.id)}>
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Dialog Add/Edit */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">{editing ? 'Modifier le plat' : 'Nouveau plat'}</DialogTitle>
            <DialogDescription>{editing ? 'Modifiez les informations du plat.' : 'Renseignez les informations du plat.'}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom du plat *</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ex: Thieboudienne poisson" className="mt-1" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Riz au poisson, légumes..." className="mt-1" rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Catégorie</Label>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm">
                  {MENU_CATEGORIES.map((c) => <option key={c} value={c}>{MENU_CAT_LABELS[c] ?? c}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Prix (FCFA) *</Label>
                <Input type="number" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="6500" className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Temps préparation (min)</Label>
                <Input type="number" value={form.prepTime} onChange={(e) => setForm((f) => ({ ...f, prepTime: e.target.value }))} className="mt-1" />
              </div>
              <div />
            </div>

            {/* Visibilité par emplacement (cases à cocher) */}
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Afficher ce produit sur</Label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {MENU_AVAILABLE_AT.map((l) => (
                  <label key={l.id} className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2.5 transition cursor-pointer',
                    form.visible.includes(l.id) ? 'border-[#2F3EA8] bg-[#2F3EA8]/5' : 'border-[#EAE5DC]',
                  )}>
                    <input
                      type="checkbox"
                      checked={form.visible.includes(l.id)}
                      onChange={() => toggleVisible(l.id)}
                      className="size-4 accent-[#2F3EA8]"
                    />
                    <span className="text-xs font-semibold text-[#1A1A1A]/80">{l.label}</span>
                  </label>
                ))}
              </div>
              {form.visible.length === 0 && (
                <p className="mt-1 text-[10px] text-[#DC2626]">Aucun lieu coché — le produit ne sera visible nulle part.</p>
              )}
            </div>

            {/* Régimes alimentaires (cases à cocher) */}
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Régimes alimentaires</Label>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {MENU_DIET_TAGS.map((d) => (
                  <label key={d.id} className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2.5 transition cursor-pointer',
                    form.dietTags.includes(d.id) ? 'border-[#2F3EA8] bg-[#2F3EA8]/5' : 'border-[#EAE5DC]',
                  )}>
                    <input
                      type="checkbox"
                      checked={form.dietTags.includes(d.id)}
                      onChange={() => toggleDiet(d.id)}
                      className="size-4 accent-[#2F3EA8]"
                    />
                    <span className="text-xs font-semibold text-[#1A1A1A]/80">{d.label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-[#1A1A1A]/40">Aide les clients à filtrer le menu selon leurs préférences (affiché sur l&apos;application client).</p>
            </div>

            {/* Photo : téléchargement depuis l'appareil + aperçu */}
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Photo du produit</Label>
              <div className="mt-2 flex items-start gap-3">
                {form.photoUrl ? (
                  <ImgSmart sources={[form.photoUrl]} alt="Aperçu" className="size-16 shrink-0 rounded-lg border border-[#EAE5DC]" />
                ) : (
                  <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#EAE5DC] text-[#1A1A1A]/30">
                    <ImagePlus className="size-6" />
                  </div>
                )}
                <div className="flex-1 space-y-2">
                  <label className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#2F3EA8] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#24349A]',
                    uploading && 'opacity-60 pointer-events-none',
                  )}>
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                    {uploading ? 'Téléchargement…' : 'Télécharger une image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleUploadImage(f)
                        e.target.value = ''
                      }}
                    />
                  </label>
                  <Input
                    value={form.photoUrl}
                    onChange={(e) => setForm((f) => ({ ...f, photoUrl: e.target.value }))}
                    placeholder="ou collez une URL https://…"
                    className="text-xs"
                  />
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))} className="size-4 accent-[#2F3EA8]" />
              <span className="text-xs font-semibold text-[#1A1A1A]/70">Mis en avant (vedette)</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving} className="bg-[#2F3EA8] hover:bg-[#24349A]">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editing ? 'Enregistrer' : 'Créer le plat'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deletingId} onOpenChange={(v) => !v && setDeletingId(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-[#DC2626]">Supprimer ce plat ?</DialogTitle>
            <DialogDescription>Cette action est irréversible.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 py-2">
            <Button variant="outline" onClick={() => setDeletingId(null)}>Annuler</Button>
            <Button onClick={handleDelete} className="bg-[#DC2626] hover:bg-[#B91C1C]">
              <Trash2 className="size-4" /> Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// QR Codes Tab (Locations)
// ============================================================

// ============================================================
// VisitorQRTab — Onglet « QR Hôtel » (Accueil Visiteurs)
// ------------------------------------------------------------
// 1 QR global par hôtel : à afficher à l'entrée / réception /
// ascenseurs. Le visiteur découvre l'hôtel (rubriques infos,
// plan interactif, événements) et peut poser une question →
// demande type 'info' (badge Visiteur dans Demandes, annoncée
// par Aminata côté staff). Inclut l'éditeur du contenu des
// 6 rubriques : restaurant | pool | spa | sport | events | services
// ============================================================

interface VisitorSection {
  id: string
  category: string
  title: string
  body: string | null
  schedule: string | null
  price: string | null
  floorHint: string | null
  image: string | null
  sortOrder: number
  active: boolean
}

const VISITOR_CAT_LABELS: Record<string, string> = {
  restaurant: 'Restaurant & Gastronomie',
  pool: 'Piscine & Détente',
  spa: 'Spa & Bien-être',
  sport: 'Sport & Loisirs',
  events: 'Événements & Réceptions',
  services: 'Autres services',
}

const VISITOR_CAT_ORDER = ['restaurant', 'pool', 'spa', 'sport', 'events', 'services']

function VisitorQRTab({ visitorLoc, onRefresh }: { visitorLoc: HotelLocation | undefined; onRefresh: () => void }) {
  const { toast } = useToast()
  const [sections, setSections] = useState<VisitorSection[]>([])
  const [creatingQr, setCreatingQr] = useState(false)
  const [dlgOpen, setDlgOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ category: 'restaurant', title: '', body: '', schedule: '', price: '', floorHint: '', image: '', sortOrder: '0', active: true })

  const loadSections = useCallback(() => {
    fetch('/api/hotel/info-sections', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok) setSections(j.data?.sections ?? []) })
      .catch(() => { /* silent */ })
  }, [])

  useEffect(() => { loadSections() }, [loadSections])

  // Création du QR Accueil Visiteurs (location type 'visitor')
  const handleCreateQr = async () => {
    setCreatingQr(true)
    try {
      const res = await fetch('/api/hotel/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loc: 'visitor', ref: 'ACCUEIL', label: 'Accueil visiteurs' }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'QR Hôtel créé', description: "À afficher à l'entrée, à la réception et près des ascenseurs" })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Création impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
    setCreatingQr(false)
  }

  const openAdd = () => {
    setEditingId(null)
    setForm({ category: 'restaurant', title: '', body: '', schedule: '', price: '', floorHint: '', image: '', sortOrder: '0', active: true })
    setDlgOpen(true)
  }

  const openEdit = (s: VisitorSection) => {
    setEditingId(s.id)
    setForm({
      category: s.category, title: s.title, body: s.body ?? '', schedule: s.schedule ?? '',
      price: s.price ?? '', floorHint: s.floorHint ?? '', image: s.image ?? '',
      sortOrder: String(s.sortOrder), active: s.active,
    })
    setDlgOpen(true)
  }

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Titre requis', description: 'Ex : Restaurant principal, Petit-déjeuner…' })
      return
    }
    setBusy(true)
    try {
      const payload: Record<string, unknown> = {
        category: form.category,
        title: form.title.trim(),
        body: form.body.trim() || null,
        schedule: form.schedule.trim() || null,
        price: form.price.trim() || null,
        floorHint: form.floorHint.trim() || null,
        image: form.image.trim() || null,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        active: form.active,
      }
      const res = await fetch(
        editingId ? `/api/hotel/info-sections?id=${editingId}` : '/api/hotel/info-sections',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      const json = await res.json()
      if (json?.ok) {
        toast({ title: editingId ? 'Rubrique mise à jour' : 'Rubrique créée' })
        setDlgOpen(false)
        loadSections()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Enregistrement impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
    setBusy(false)
  }

  const handleDeleteSection = async (id: string) => {
    if (!confirm('Supprimer cette rubrique ?')) return
    try {
      const res = await fetch(`/api/hotel/info-sections?id=${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Rubrique supprimée' })
        loadSections()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Suppression impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  const scanUrl = visitorLoc ? `https://feedback.qrbags.com/?hotel=${visitorLoc.qrToken}` : null
  const qrBig = scanUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(scanUrl)}` : null

  return (
    <div className="space-y-4">
      {/* ---------- Bloc QR Accueil Visiteurs ---------- */}
      {!visitorLoc ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <Hotel className="mx-auto size-12 text-[#7C3AED]" />
          <p className="mt-3 text-sm font-bold text-[#1D2B64]">QR Accueil Visiteurs</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#8A94B8]">
            Un QR code global à afficher à l&apos;entrée, à la réception et près des ascenseurs.
            Les visiteurs découvrent l&apos;hôtel (restaurant, piscine, spa, sport, événements,
            services), visualisent le plan interactif et peuvent poser une question à votre équipe.
          </p>
          <Button className="mt-4 bg-[#7C3AED] hover:bg-[#6D28D9]" onClick={handleCreateQr} disabled={creatingQr}>
            {creatingQr ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Créer le QR Accueil Visiteurs
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
          {/* Carte QR (fond sombre, cohérente avec les autres QR) */}
          <div className="rounded-2xl bg-[#0F172A] p-5 text-center shadow-lg">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">QR Accueil Visiteurs</p>
            {qrBig && (
              <img src={qrBig} alt="QR Accueil Visiteurs" className="mx-auto mt-3 size-52 rounded-2xl bg-white p-2" />
            )}
            <p className="mt-3 break-all rounded-xl bg-white/[0.06] p-2 text-[9px] text-white/50">{scanUrl}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => { navigator.clipboard?.writeText(scanUrl ?? ''); toast({ title: 'Lien copié', description: scanUrl ?? '' }) }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-bold text-white/80 transition hover:bg-white/20"
              >
                <Copy className="size-3.5" /> Copier
              </button>
              <a
                href={qrBig ?? '#'}
                download="qr-hotel-visiteurs.png"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-bold text-white/80 transition hover:bg-white/20"
              >
                <Download className="size-3.5" /> PNG
              </a>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-white/40">À afficher à l&apos;entrée, réception et ascenseurs</p>
          </div>
          {/* Carte info */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm font-bold text-[#1D2B64]">Page « Accueil Visiteurs »</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8A94B8]">
              Le visiteur scanne et découvre&nbsp;: rubriques d&apos;informations, événements publics,
              plan interactif (même modèle que le mode chambre) et formulaire «&nbsp;Une question&nbsp;?&nbsp;».
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F5F3FF] p-3">
                <p className="text-lg font-black text-[#7C3AED]">{sections.filter((s) => s.active).length}</p>
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#8A94B8]">Rubriques</p>
              </div>
              <div className="rounded-xl bg-[#F5F3FF] p-3">
                <p className="text-lg font-black text-[#7C3AED]">6</p>
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#8A94B8]">Catégories</p>
              </div>
              <div className="rounded-xl bg-[#F5F3FF] p-3">
                <p className="text-lg font-black text-[#7C3AED]">24h/24</p>
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#8A94B8]">Disponible</p>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-[#A855F7]/20 bg-[#F5F3FF]/60 p-3">
              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[#1D2B64]">
                <BellRing className="mt-0.5 size-3.5 shrink-0 text-[#7C3AED]" />
                Les questions visiteurs arrivent dans l&apos;onglet <b>Demandes</b> avec le badge
                {' '}<b>Visiteur</b> et sont annoncées par Aminata côté personnel.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Éditeur du contenu des rubriques ---------- */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-[#1D2B64]">Contenu de la page visiteur</p>
            <p className="text-[11px] text-[#8A94B8]">Informations affichées dans les 6 rubriques du QR Hôtel</p>
          </div>
          <Button size="sm" className="bg-[#7C3AED] hover:bg-[#6D28D9]" onClick={openAdd}>
            <Plus className="size-4" /> Ajouter
          </Button>
        </div>

        {sections.length === 0 ? (
          <div className="rounded-xl bg-[#F8FAFC] p-6 text-center">
            <Info className="mx-auto size-8 text-[#94A3B8]/50" />
            <p className="mt-2 text-xs text-[#8A94B8]">
              Aucune rubrique pour le moment — ajoutez vos infos (restaurant, spa, sport…) pour alimenter la page visiteur.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {VISITOR_CAT_ORDER.map((catId) => {
              const items = sections.filter((s) => s.category === catId)
              if (items.length === 0) return null
              return (
                <div key={catId}>
                  <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#7C3AED]" />
                    {VISITOR_CAT_LABELS[catId]} ({items.length})
                  </p>
                  <div className="space-y-1.5">
                    {items.map((s) => (
                      <div
                        key={s.id}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border border-[#E2E8F0] p-2.5 transition hover:border-[#A855F7]/40',
                          !s.active && 'opacity-50',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#1D2B64]">
                            {s.title}
                            {!s.active && <span className="ml-2 rounded bg-[#94A3B8]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#64748B]">Masquée</span>}
                          </p>
                          <p className="truncate text-[10px] text-[#8A94B8]">
                            {[s.schedule, s.floorHint, s.price].filter(Boolean).join(' · ') || 'Aucun détail'}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-bold text-[#64748B]">#{s.sortOrder}</span>
                        <button
                          onClick={() => openEdit(s)}
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#64748B] transition hover:bg-[#7C3AED] hover:text-white"
                          title="Modifier"
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          onClick={() => handleDeleteSection(s.id)}
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#64748B] transition hover:bg-[#DC2626] hover:text-white"
                          title="Supprimer"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ---------- Dialog création / édition rubrique ---------- */}
      <Dialog open={dlgOpen} onOpenChange={setDlgOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">{editingId ? 'Modifier la rubrique' : 'Nouvelle rubrique'}</DialogTitle>
            <DialogDescription>
              Cette information sera affichée sur la page Accueil Visiteurs du QR Hôtel.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-1">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Catégorie *</Label>
              <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {VISITOR_CAT_ORDER.map((c) => (
                    <SelectItem key={c} value={c}>{VISITOR_CAT_LABELS[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Titre *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ex : Restaurant principal · Petit-déjeuner · Pool bar"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Description (optionnel)</Label>
              <Textarea
                value={form.body}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                placeholder="Ex : Cuisine sénégalaise et internationale, buffet varié…"
                rows={3}
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Horaires</Label>
                <Input value={form.schedule} onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))} placeholder="06h - 10h30" className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Tarif</Label>
                <Input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="15 000 FCFA · Gratuit" className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Localisation</Label>
                <Input value={form.floorHint} onChange={(e) => setForm((f) => ({ ...f, floorHint: e.target.value }))} placeholder="Rez-de-chaussée, aile est" className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Ordre d&apos;affichage</Label>
                <Input type="number" value={form.sortOrder} onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))} className="mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Photo (URL, optionnel)</Label>
              <Input value={form.image} onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))} placeholder="https://…" className="mt-1" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2.5">
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Visible sur la page visiteur</Label>
              <Switch checked={form.active} onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlgOpen(false)}>Annuler</Button>
            <Button className="bg-[#7C3AED] hover:bg-[#6D28D9]" onClick={handleSave} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editingId ? 'Enregistrer' : 'Créer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function QRCodesTab({ locations, onRefresh }: { locations: HotelLocation[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [locFilter, setLocFilter] = useState<string>('room')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ ref: '', label: '', floor: '', capacity: '', guestName: '', guestPhone: '', checkIn: '', checkOut: '' })
  // Mode édition : null = création, string = édition de l'emplacement [id].
  const [editingId, setEditingId] = useState<string | null>(null)
  // Sécurité #1 — PIN chambre : pour désactiver les boutons pendant
  // l'appel API (POST/DELETE /api/hotel/locations/[id]/pin).
  const [pinBusyId, setPinBusyId] = useState<string | null>(null)
  // PIN fraîchement activé — affiché en toast + dialog de confirmation
  // avec le code à communiquer au client au check-in.
  const [activatedPin, setActivatedPin] = useState<{ ref: string; pin: string } | null>(null)

  // Couleurs par type de lieu pour le bandeau dégradé des cartes QR
  const locColors: Record<string, { bg: string; text: string; img: string }> = {
    room: { bg: 'from-[#2F3EA8] to-[#24349A]', text: 'Chambre', img: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=200&fit=crop' },
    restaurant: { bg: 'from-[#F59E0B] to-[#D97706]', text: 'Table', img: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=200&fit=crop' },
    pool: { bg: 'from-[#0EA5E9] to-[#0284C7]', text: 'Transat', img: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=400&h=200&fit=crop' },
  }

  const filtered = locations.filter((l) => l.loc === locFilter)

  const locTabs = [
    { id: 'room', label: 'Chambres', icon: BedDouble },
    { id: 'restaurant', label: 'Tables Restaurant', icon: UtensilsCrossed },
    { id: 'pool', label: 'Transats Piscine', icon: Waves },
    { id: 'visitor', label: 'QR Hôtel', icon: Hotel },
  ]

  const locLabels: Record<string, string> = { room: 'Chambre', restaurant: 'Table', pool: 'Transat', visitor: 'QR Hôtel' }

  // ---------------------------------------------------------------
  // Helpers dates séjour — formatage FR + détection expiration.
  // ---------------------------------------------------------------
  /** ISO → "JJ/MM/AAAA" (ex: 04/07/2026). */
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })

  /** Retourne la classe de couleur pour la date de départ, selon état. */
  const expiryClassFor = (checkOutIso: string | null): string => {
    if (!checkOutIso) return 'text-white/70'
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const checkout = new Date(checkOutIso)
    const checkoutDay = new Date(checkout.getFullYear(), checkout.getMonth(), checkout.getDate())
    if (checkoutDay.getTime() < today.getTime()) return 'text-[#F87171]'      // Expiré
    if (checkoutDay.getTime() === today.getTime()) return 'text-[#FCD34D]'    // Départ aujourd'hui
    return 'text-white/70'
  }

  /** Retourne le texte de la date de départ, avec mention si expiré / départ aujourd'hui. */
  const expiryLabelFor = (checkOutIso: string | null): string => {
    if (!checkOutIso) return '—'
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const checkout = new Date(checkOutIso)
    const checkoutDay = new Date(checkout.getFullYear(), checkout.getMonth(), checkout.getDate())
    if (checkoutDay.getTime() < today.getTime()) {
      return `Expiré le ${checkout.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`
    }
    if (checkoutDay.getTime() === today.getTime()) {
      return `Départ aujourd'hui (${formatDate(checkOutIso)})`
    }
    return formatDate(checkOutIso)
  }

  const openAdd = () => {
    setEditingId(null)
    setForm({ ref: '', label: '', floor: '', capacity: '', guestName: '', guestPhone: '', checkIn: '', checkOut: '' })
    setModalOpen(true)
  }

  const openEdit = (loc: HotelLocation) => {
    setEditingId(loc.id)
    setForm({
      ref: loc.ref,
      label: loc.label ?? '',
      floor: loc.floor?.toString() ?? '',
      capacity: loc.capacity?.toString() ?? '',
      guestName: loc.guestName ?? '',
      guestPhone: loc.guestPhone ?? '',
      // ISO → YYYY-MM-DD pour l'<input type="date">
      checkIn: loc.checkIn ? loc.checkIn.slice(0, 10) : '',
      checkOut: loc.checkOut ? loc.checkOut.slice(0, 10) : '',
    })
    setModalOpen(true)
  }

  const handleCreate = async () => {
    if (form.ref.trim().length === 0) {
      toast({ title: 'Référence requise', description: `Ex: ${locFilter === 'room' ? '302' : locFilter === 'restaurant' ? 'T5' : 'P3'}` })
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        loc: locFilter,
        ref: form.ref.trim(),
        label: form.label.trim() || undefined,
        guestName: form.guestName.trim() || undefined,
        guestPhone: form.guestPhone.trim() || undefined,
      }
      if (form.floor) payload.floor = parseInt(form.floor, 10)
      if (form.capacity) payload.capacity = parseInt(form.capacity, 10)
      // Dates séjour (ISO string ; null si vide)
      if (form.checkIn) payload.checkIn = new Date(form.checkIn).toISOString()
      else payload.checkIn = null
      if (form.checkOut) payload.checkOut = new Date(form.checkOut).toISOString()
      else payload.checkOut = null

      // Édition → PATCH ; création → POST
      const isEdit = !!editingId
      const url = isEdit ? `/api/hotel/locations/${editingId}` : '/api/hotel/locations'
      const method = isEdit ? 'PATCH' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json?.ok) {
        if (isEdit) {
          toast({ title: `${locLabels[locFilter]} modifié` })
        } else {
          toast({ title: `${locLabels[locFilter]} créé`, description: `QR token: ${json.data.location?.qrToken?.slice(0, 12) ?? ''}...` })
        }
        setModalOpen(false)
        setEditingId(null)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Opération impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet emplacement ? Le QR code ne fonctionnera plus.')) return
    try {
      const res = await fetch(`/api/hotel/locations/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Emplacement supprimé' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  // ---------------------------------------------------------------
  // Sécurité #1 — Activer / Libérer le PIN chambre
  // ---------------------------------------------------------------
  // POST /api/hotel/locations/[id]/pin → génère un PIN 4 chiffres,
  // passe la chambre en status='occupied'. Le PIN est affiché en
  // dialog pour que la réception le communique au client au check-in.
  // DELETE /api/hotel/locations/[id]/pin → libère le PIN (check-out),
  // passe la chambre en status='vacant'.
  // ---------------------------------------------------------------
  const handleActivatePin = async (id: string, ref: string) => {
    setPinBusyId(id)
    try {
      const res = await fetch(`/api/hotel/locations/${id}/pin`, { method: 'POST' })
      const json = await res.json()
      if (json?.ok) {
        setActivatedPin({ ref, pin: json.data.pin ?? '' })
        toast({ title: `PIN activé — Chambre ${ref}`, description: `Code : ${json.data.pin}` })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Activation impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setPinBusyId(null)
    }
  }

  const handleReleasePin = async (id: string, ref: string) => {
    if (!confirm(`Libérer le PIN de la chambre ${ref} ? (check-out)`)) return
    setPinBusyId(id)
    try {
      const res = await fetch(`/api/hotel/locations/${id}/pin`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: `PIN libéré — Chambre ${ref}`, description: 'La chambre est maintenant disponible (vacant).' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Libération impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setPinBusyId(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {locTabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setLocFilter(t.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
                locFilter === t.id ? 'bg-[#2F3EA8] text-white' : 'bg-white text-[#1A1A1A]/60',
              )}
            >
              <t.icon className="size-3.5" /> {t.label} ({locations.filter((l) => l.loc === t.id).length})
            </button>
          ))}
        </div>
        {locFilter !== 'visitor' && (
          <Button size="sm" className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={openAdd}>
            <Plus className="size-4" /> Créer {locLabels[locFilter]}
          </Button>
        )}
      </div>

      {/* Onglet « QR Hôtel » — contenu dédié (QR global + éditeur de rubriques) */}
      {locFilter === 'visitor' && (
        <VisitorQRTab visitorLoc={locations.find((l) => l.loc === 'visitor')} onRefresh={onRefresh} />
      )}

      <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', locFilter === 'visitor' && 'hidden')}>
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl bg-white p-8 text-center shadow-sm">
            <QrCode className="mx-auto size-12 text-[#1A1A1A]/20" />
            <p className="mt-2 text-sm text-[#1A1A1A]/40">Aucun{locFilter === 'room' ? 'e chambre' : ''} {locLabels[locFilter].toLowerCase()} pour le moment</p>
            <p className="text-xs text-[#1A1A1A]/30">Cliquez sur « Créer » pour générer un QR code</p>
          </div>
        ) : (
          filtered.map((loc) => {
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https://feedback.qrbags.com/?hotel=${loc.qrToken}`
            const scanUrl = `https://feedback.qrbags.com/?hotel=${loc.qrToken}`
            const locColor = locColors[loc.loc] ?? locColors.room
            return (
              <div key={loc.id} className="overflow-hidden rounded-2xl bg-[#0F172A] shadow-lg">
                {/* Grande image réelle en hero avec overlay sombre */}
                <div className="relative h-32 w-full overflow-hidden">
                  <img src={locColor.img} alt={locColor.text} className="size-full object-cover" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/40 to-transparent" />
                  {/* Texte sur l'image */}
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between">
                    <div>
                      <p className="text-2xl font-bold leading-none text-white drop-shadow-lg">{loc.ref}</p>
                      <p className="mt-0.5 text-[10px] font-medium text-white/80 drop-shadow">{loc.label ?? locColor.text}</p>
                    </div>
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[9px] font-bold uppercase text-white backdrop-blur-sm">
                      {locColor.text}
                    </span>
                  </div>
                  {/* Bouton supprimer */}
                  <button
                    onClick={() => handleDelete(loc.id)}
                    className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-lg bg-black/40 text-white/70 transition hover:bg-[#DC2626] hover:text-white"
                    title="Supprimer"
                  >
                    <Trash2 className="size-3" />
                  </button>
                  {/* Bouton modifier */}
                  <button
                    onClick={() => openEdit(loc)}
                    className="absolute left-2 top-2 flex size-6 items-center justify-center rounded-lg bg-black/40 text-white/70 transition hover:bg-[#7C3AED] hover:text-white"
                    title="Modifier"
                  >
                    <Pencil className="size-3" />
                  </button>
                </div>
                {/* Guest name si présent */}
                {loc.guestName && (
                  <p className="px-4 pt-2 text-xs text-white/60">👤 {loc.guestName}</p>
                )}

                {/* Séjour — dates check-in / expire (uniquement pour les chambres) */}
                {loc.loc === 'room' && (
                  <div className="mx-4 mt-2 rounded-xl bg-white/[0.06] p-2.5">
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-white/50">Séjour</p>
                    {(!loc.checkIn && !loc.checkOut) ? (
                      <p className="text-[11px] italic text-white/40">Dates non définies</p>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <CalendarCheck className="size-3.5 text-[#A855F7]" />
                          <span className="text-white/70">
                            {loc.checkIn ? formatDate(loc.checkIn) : '—'}
                          </span>
                        </div>
                        <span className="text-white/30">→</span>
                        <div className="flex items-center gap-1.5">
                          <Clock className="size-3.5 text-[#F59E0B]" />
                          <span className={expiryClassFor(loc.checkOut)}>
                            {expiryLabelFor(loc.checkOut)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Sécurité #1 — Code PIN chambre (uniquement pour les chambres) */}
                {loc.loc === 'room' && (
                  <div className="mx-4 mt-3 rounded-xl bg-white/[0.06] p-2.5">
                    {loc.roomPin ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <KeyRound className="size-3.5 text-[#22C55E]" />
                            <span className="text-[10px] font-bold uppercase tracking-wide text-white/70">PIN actif</span>
                          </div>
                          <span className="rounded-md bg-[#22C55E]/20 px-2 py-0.5 font-mono text-sm font-extrabold tracking-[0.3em] text-[#22C55E]">
                            {loc.roomPin}
                          </span>
                        </div>
                        <button
                          onClick={() => handleReleasePin(loc.id, loc.ref)}
                          disabled={pinBusyId === loc.id}
                          className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#DC2626]/90 px-2 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#DC2626] disabled:opacity-60"
                        >
                          {pinBusyId === loc.id ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" />}
                          Libérer (check-out)
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleActivatePin(loc.id, loc.ref)}
                        disabled={pinBusyId === loc.id}
                        className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#22C55E] px-2 py-1.5 text-[10px] font-bold text-white transition hover:brightness-105 disabled:opacity-60"
                      >
                        {pinBusyId === loc.id ? <Loader2 className="size-3 animate-spin" /> : <KeyRound className="size-3" />}
                        Activer le PIN
                      </button>
                    )}
                  </div>
                )}

                {/* QR code 200x200 sur fond sombre — cliquable */}
                <div className="flex justify-center py-3">
                  <a href={scanUrl} target="_blank" rel="noopener noreferrer" className="group block">
                    <div className="relative rounded-3xl bg-white p-3 transition group-hover:shadow-xl group-hover:ring-2 group-hover:ring-[#7C3AED]">
                      <img
                        src={qrUrl}
                        alt={`QR ${loc.ref} — cliquez pour ouvrir`}
                        width={180}
                        height={180}
                        className="rounded-2xl"
                      />
                      <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-[#7C3AED]/0 opacity-0 transition group-hover:bg-[#7C3AED]/10 group-hover:opacity-100">
                        <ExternalLink className="size-8 text-[#7C3AED]" />
                      </div>
                    </div>
                  </a>
                </div>
                {/* Boutons d'action sur fond sombre */}
                <div className="space-y-1.5 px-4 pb-4">
                  <a
                    href={scanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1 rounded-xl bg-[#2F3EA8] px-2 py-2 text-[10px] font-bold text-white transition hover:bg-[#24349A]"
                  >
                    <ExternalLink className="size-3" /> Ouvrir la page
                  </a>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => { navigator.clipboard?.writeText(scanUrl); toast({ title: 'Lien copié', description: scanUrl }) }}
                      className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-[10px] font-bold text-white/80 transition hover:bg-white/20"
                    >
                      Copier
                    </button>
                    <a
                      href={qrUrl.replace('size=200x200', 'size=400x400')}
                      download={`qr-${loc.loc}-${loc.ref}.png`}
                      className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-center text-[10px] font-bold text-white/80 transition hover:bg-white/20"
                    >
                      Télécharger
                    </a>
                  </div>
                  <a
                    href={scanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block break-all text-center text-[9px] text-[#2F3EA8]/60 hover:text-[#2F3EA8]"
                  >
                    {scanUrl}
                  </a>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Dialog Create / Edit */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">{editingId ? 'Modifier' : 'Créer'} {locLabels[locFilter].toLowerCase()}</DialogTitle>
            <DialogDescription>
              {editingId
                ? 'Modifiez les informations de cet emplacement.'
                : 'Un QR code unique sera généré automatiquement.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">
                {locFilter === 'room' ? 'Numéro de chambre *' : locFilter === 'restaurant' ? 'Numéro de table *' : 'Numéro de transat *'}
              </Label>
              <Input value={form.ref} onChange={(e) => setForm((f) => ({ ...f, ref: e.target.value }))}
                placeholder={locFilter === 'room' ? 'Ex: 302' : locFilter === 'restaurant' ? 'Ex: T5' : 'Ex: P3'} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Libellé (optionnel)</Label>
              <Input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder={locFilter === 'room' ? 'Ex: Chambre 302 — Suite Deluxe' : 'Ex: Table 5 — Terrasse'} className="mt-1" />
            </div>
            {locFilter === 'room' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Étage</Label>
                    <Input type="number" value={form.floor} onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))} placeholder="3" className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Client (optionnel)</Label>
                    <Input value={form.guestName} onChange={(e) => setForm((f) => ({ ...f, guestName: e.target.value }))} placeholder="M. Dupont" className="mt-1" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs font-semibold text-[#1A1A1A]/70">Téléphone client (optionnel)</Label>
                  <Input value={form.guestPhone} onChange={(e) => setForm((f) => ({ ...f, guestPhone: e.target.value }))} placeholder="+221 77 000 00 00" className="mt-1" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Arrivée (check-in)</Label>
                    <Input className="mt-1" type="date" value={form.checkIn} onChange={(e) => setForm((f) => ({ ...f, checkIn: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Départ (check-out)</Label>
                    <Input className="mt-1" type="date" value={form.checkOut} onChange={(e) => setForm((f) => ({ ...f, checkOut: e.target.value }))} />
                  </div>
                </div>
              </>
            )}
            {locFilter === 'restaurant' && (
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Capacité (nombre de places)</Label>
                <Input type="number" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))} placeholder="4" className="mt-1" />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button onClick={handleCreate} disabled={saving} className="bg-[#2F3EA8] hover:bg-[#24349A]">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />}
              {editingId ? 'Enregistrer' : 'Créer + générer QR'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sécurité #1 — Dialog confirmation PIN activé (à communiquer au client) */}
      <Dialog open={!!activatedPin} onOpenChange={(v) => !v && setActivatedPin(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1D2B64]">
              <KeyRound className="size-5 text-[#22C55E]" />
              PIN activé — Chambre {activatedPin?.ref}
            </DialogTitle>
            <DialogDescription>
              Communiquez ce code à 4 chiffres au client au check-in. Il sera exigé
              pour toute commande portée sur la chambre (room service).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 py-3">
            <div className="rounded-2xl bg-[#22C55E]/10 px-6 py-4">
              <span className="font-mono text-4xl font-extrabold tracking-[0.4em] text-[#22C55E]">
                {activatedPin?.pin}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (activatedPin) navigator.clipboard?.writeText(activatedPin.pin)
                toast({ title: 'PIN copié' })
              }}
            >
              <Copy className="size-3.5" /> Copier le code
            </Button>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setActivatedPin(null)} className="bg-[#2F3EA8] hover:bg-[#24349A]">
              <CheckCircle2 className="size-4" /> J'ai communiqué le code
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// ============================================================
// Minibar Tab — catalogue en chambre (consommations client)
// ============================================================

const MINIBAR_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'drink', label: 'Boissons' },
  { id: 'snack', label: 'Snacks' },
  { id: 'alcohol', label: 'Alcools' },
  { id: 'care', label: 'Soins' },
]

function MinibarTab({ items, onRefresh }: { items: HotelMinibarItem[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', category: 'drink', price: '', description: '', photoUrl: '' })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const CAT_LABELS: Record<string, string> = Object.fromEntries(MINIBAR_CATEGORIES.map((c) => [c.id, c.label]))

  const openAdd = () => {
    setForm({ name: '', category: 'drink', price: '', description: '', photoUrl: '' })
    setEditingId(null)
    setModalOpen(true)
  }

  const openEdit = (it: HotelMinibarItem) => {
    setForm({
      name: it.name,
      category: it.category,
      price: String(it.price),
      description: it.description ?? '',
      photoUrl: it.photoUrl ?? '',
    })
    setEditingId(it.id)
    setModalOpen(true)
  }

  // Upload photo → POST /api/hotel/upload (multipart)
  const handlePhotoUpload = async (file: File) => {
    setUploadingPhoto(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const json = await res.json()
      if (json?.ok && json.data?.url) {
        setForm((f) => ({ ...f, photoUrl: json.data.url }))
        toast({ title: 'Photo ajoutée' })
      } else {
        toast({ title: 'Erreur upload', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau upload', variant: 'destructive' })
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSave = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Min. 2 caractères' })
      return
    }
    const price = Math.max(0, Number(form.price.replace(/[^\d]/g, '')) || 0)
    if (price <= 0) {
      toast({ title: 'Prix requis', description: 'Indiquez le prix en FCFA.' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        price,
        description: form.description.trim() || null,
        photoUrl: form.photoUrl.trim() || null,
      }
      if (editingId) {
        // Édition → PATCH
        const res = await fetch(`/api/hotel/minibar/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json?.ok) {
          toast({ title: 'Produit modifié' })
          setModalOpen(false)
          setEditingId(null)
          onRefresh()
        } else {
          toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
        }
      } else {
        // Création → POST
        const res = await fetch('/api/hotel/minibar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, sortOrder: items.length }),
        })
        const json = await res.json()
        if (json?.ok) {
          toast({ title: 'Produit ajouté au minibar' })
          setModalOpen(false)
          onRefresh()
        } else {
          toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
        }
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const toggleAvailable = async (it: HotelMinibarItem) => {
    setBusyId(it.id)
    try {
      const res = await fetch(`/api/hotel/minibar/${it.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAvailable: !it.isAvailable }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: it.isAvailable ? 'Produit masqué de la chambre' : 'Produit de nouveau disponible' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async () => {
    if (!deletingId) return
    try {
      const res = await fetch(`/api/hotel/minibar/${deletingId}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Produit supprimé' })
        setDeletingId(null)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-[#1D2B64]">Minibar en chambre ({items.length})</h2>
          <p className="mt-0.5 text-[10px] text-[#1A1A1A]/50">
            Les clients déclarent leurs consommations depuis le QR de la chambre — facturées au check-out, sans contact ni oubli.
          </p>
        </div>
        <Button size="sm" className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={openAdd}>
          <Plus className="size-4" /> Ajouter un produit
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center shadow-sm">
          <Wine className="mx-auto size-8 text-[#1A1A1A]/25" />
          <p className="mt-2 text-sm text-[#1A1A1A]/40">
            Aucun produit minibar. Ajoutez les boissons et snacks disponibles en chambre.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <div key={it.id} className={cn('rounded-xl bg-white p-4 shadow-sm', !it.isAvailable && 'opacity-55')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#1D2B64]">{it.name}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge className="bg-[#2F3EA8]/10 text-[10px] text-[#2F3EA8]">{CAT_LABELS[it.category] ?? it.category}</Badge>
                    <span className="text-xs font-bold text-[#F59E0B]">{formatFCFA(it.price)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-[10px] text-[#2F3EA8]"
                    onClick={() => openEdit(it)}
                    title="Modifier"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-[10px] text-[#0D4FA5]"
                    onClick={() => toggleAvailable(it)}
                    disabled={busyId === it.id}
                    title={it.isAvailable ? 'Masquer de la chambre' : 'Remettre en vente'}
                  >
                    {busyId === it.id ? <Loader2 className="size-3 animate-spin" /> : it.isAvailable ? <ToggleLeft className="size-4" /> : <CheckCircle2 className="size-4" />}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#DC2626]" onClick={() => setDeletingId(it.id)} title="Supprimer">
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              </div>
              {it.photoUrl && (
                <img src={it.photoUrl} alt={it.name} className="mt-2 h-20 w-full rounded-lg object-cover" />
              )}
              {it.description && <p className="mt-2 line-clamp-2 text-[11px] text-[#1A1A1A]/55">{it.description}</p>}
              <p className={cn('mt-2 inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold', it.isAvailable ? 'bg-[#059669]/10 text-[#059669]' : 'bg-[#1A1A1A]/8 text-[#1A1A1A]/50')}>
                {it.isAvailable ? 'Disponible en chambre' : 'Indisponible'}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Formulaire ajout produit */}
      <Dialog open={modalOpen} onOpenChange={(v) => { setModalOpen(v); if (!v) setEditingId(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">{editingId ? 'Modifier le produit' : 'Ajouter un produit minibar'}</DialogTitle>
            <DialogDescription>Le produit apparaît dans la rubrique « Minibar » du QR de la chambre.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom du produit *</Label>
              <Input className="mt-1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ex : Eau minérale 50cl" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Catégorie</Label>
                <select
                  className="mt-1 w-full rounded-lg border border-[#EAE5DC] bg-white px-3 py-2 text-sm"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {MINIBAR_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Prix (FCFA) *</Label>
                <Input className="mt-1" type="number" min={0} value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="1000" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Description</Label>
              <Textarea className="mt-1" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Ex : Bouteille fraîche, marque locale…" />
            </div>
            {/* Photo du produit */}
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Photo du produit</Label>
              <div className="mt-1 flex items-center gap-3">
                {form.photoUrl ? (
                  <img src={form.photoUrl} alt="Aperçu" className="size-16 rounded-lg object-cover" />
                ) : (
                  <div className="flex size-16 items-center justify-center rounded-lg bg-[#EAE5DC]">
                    <Wine className="size-6 text-[#1A1A1A]/30" />
                  </div>
                )}
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#EAE5DC] px-3 py-2 text-xs font-bold text-[#1A1A1A]/70 transition hover:bg-[#DDD8CE]">
                  {uploadingPhoto ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                  {form.photoUrl ? 'Changer' : 'Téléverser'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingPhoto}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) handlePhotoUpload(f)
                    }}
                  />
                </label>
                {form.photoUrl && (
                  <button onClick={() => setForm((f) => ({ ...f, photoUrl: '' }))} className="text-xs text-[#DC2626]">Retirer</button>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setModalOpen(false); setEditingId(null) }}>Annuler</Button>
            <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editingId ? 'Enregistrer' : 'Ajouter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation suppression */}
      <Dialog open={!!deletingId} onOpenChange={(v) => !v && setDeletingId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[#DC2626]">Supprimer ce produit ?</DialogTitle>
            <DialogDescription>Le produit ne sera plus visible dans le minibar des chambres. Action irréversible.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)}>Annuler</Button>
            <Button className="bg-[#DC2626] hover:bg-[#B91C1C]" onClick={handleDelete}>
              <Trash2 className="size-4" /> Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Tourism Tab
// ============================================================

function TourismTab({ places, onRefresh }: { places: HotelTouristPlace[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HotelTouristPlace | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '', category: 'culture', description: '', distance: '', walkingTime: '',
    photoUrl: '', reviewsCount: '', isFeatured: false,
    isPartner: false, partnerPerk: '', partnerUrl: '',
  })

  const CAT_LABELS: Record<string, string> = Object.fromEntries(TOURISM_CATEGORIES.map((c) => [c.id, c.label]))

  const openAdd = () => {
    setEditing(null)
    setForm({ name: '', category: 'culture', description: '', distance: '', walkingTime: '', photoUrl: '', reviewsCount: '', isFeatured: false, isPartner: false, partnerPerk: '', partnerUrl: '' })
    setModalOpen(true)
  }

  const openEdit = (p: HotelTouristPlace) => {
    setEditing(p)
    setForm({
      name: p.name, category: p.category, description: p.description ?? '',
      distance: p.distance ?? '', walkingTime: p.walkingTime ?? '',
      photoUrl: p.photoUrl ?? '', reviewsCount: String(p.reviewsCount ?? 0), isFeatured: p.isFeatured,
      isPartner: p.isPartner ?? false, partnerPerk: p.partnerPerk ?? '', partnerUrl: p.partnerUrl ?? '',
    })
    setModalOpen(true)
  }

  const handleUploadImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Fichier invalide', description: 'Choisissez une image (jpg, png, webp…).' })
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop lourde', description: 'Maximum 8 Mo.' })
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const json = await res.json()
      if (json?.ok && json.data?.url) {
        setForm((f) => ({ ...f, photoUrl: json.data.url }))
        toast({ title: 'Image téléchargée' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Upload impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Min. 2 caractères' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        distance: form.distance.trim() || null,
        walkingTime: form.walkingTime.trim() || null,
        photoUrl: form.photoUrl.trim() || null,
        reviewsCount: Math.max(0, Number(form.reviewsCount) || 0),
        isFeatured: form.isFeatured,
        isPartner: form.isPartner,
        partnerPerk: form.isPartner ? (form.partnerPerk.trim() || null) : null,
        partnerUrl: form.isPartner ? (form.partnerUrl.trim() || null) : null,
      }
      const url = editing ? `/api/hotel/tourism/${editing.id}` : '/api/hotel/tourism'
      const method = editing ? 'PATCH' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: editing ? 'Lieu mis à jour' : 'Lieu ajouté' })
        setModalOpen(false)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingId) return
    try {
      const res = await fetch(`/api/hotel/tourism/${deletingId}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Lieu supprimé' })
        setDeletingId(null)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#1D2B64]">Lieux touristiques recommandés ({places.length})</h2>
        <Button size="sm" className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={openAdd}>
          <Plus className="size-4" /> Ajouter un lieu
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {places.length === 0 ? (
          <div className="col-span-full rounded-xl bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-[#1A1A1A]/40">Aucun lieu touristique. Cliquez sur « Ajouter un lieu » pour créer votre première recommandation.</p>
          </div>
        ) : (
          places.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-xl bg-white shadow-sm">
              <div className="relative">
                <ImgSmart sources={tourismImageSources(p)} alt={p.name} className="aspect-[16/9] w-full" />
                {p.isFeatured && (
                  <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-1 shadow">
                    <Star className="size-4 fill-[#F59E0B] text-[#F59E0B]" />
                  </span>
                )}
                {p.isPartner && (
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#2F3EA8] px-2 py-1 text-[9px] font-extrabold text-white shadow">
                    <Handshake className="size-3" /> Recommandé par l&apos;hôtel
                  </span>
                )}
              </div>
              <div className="p-4">
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#1D2B64]">{p.name}</p>
                    <Badge className="mt-1 bg-[#2F3EA8]/10 text-[10px] text-[#2F3EA8]">{CAT_LABELS[p.category] ?? p.category}</Badge>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#0D4FA5]" onClick={() => openEdit(p)} title="Mettre à jour">
                      <Pencil className="size-3" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#DC2626]" onClick={() => setDeletingId(p.id)} title="Supprimer">
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
                {p.description && <p className="text-xs text-[#1A1A1A]/60 line-clamp-3">{p.description}</p>}
                {p.isPartner && p.partnerPerk && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[9px] font-bold text-[#B45309]">
                    <BadgePercent className="size-3" /> Avantage client : {p.partnerPerk}
                  </p>
                )}
                <p className="mt-2 text-[10px] text-[#1A1A1A]/40">
                  {[p.distance, p.walkingTime].filter(Boolean).join(' · ') || ''}
                </p>
                {p.reviewsCount > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#059669]/10 px-2 py-0.5 text-[9px] font-bold text-[#059669]">
                    <Users className="size-3" /> Vu par {p.reviewsCount} client{p.reviewsCount > 1 ? 's' : ''}
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Formulaire ajout / mise à jour */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">{editing ? 'Mettre à jour le lieu' : 'Ajouter un lieu touristique'}</DialogTitle>
            <DialogDescription>Ce lieu apparaît dans la rubrique « Visiter la ville » des QR codes.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom du lieu *</Label>
              <Input className="mt-1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Île de Gorée" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Catégorie</Label>
              <select
                className="mt-1 w-full rounded-lg border border-[#EAE5DC] bg-white px-3 py-2 text-sm"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {TOURISM_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Description</Label>
              <Textarea className="mt-1" rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Courte description du lieu…" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Distance</Label>
                <Input className="mt-1" value={form.distance} onChange={(e) => setForm((f) => ({ ...f, distance: e.target.value }))} placeholder="500m" />
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Temps à pied</Label>
                <Input className="mt-1" value={form.walkingTime} onChange={(e) => setForm((f) => ({ ...f, walkingTime: e.target.value }))} placeholder="5 min" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nombre de clients y étant allés</Label>
              <Input className="mt-1" type="number" min={0} step={1} value={form.reviewsCount} onChange={(e) => setForm((f) => ({ ...f, reviewsCount: e.target.value }))} placeholder="Ex: 23" />
              <p className="mt-1 text-[10px] text-[#1A1A1A]/40">Nombre de clients de l&apos;hôtel ayant visité ce lieu (preuve sociale affichée sur l&apos;app client).</p>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Photo du lieu</Label>
              <div className="mt-2 flex items-center gap-3">
                {form.photoUrl ? (
                  <UploadPreviewImg src={form.photoUrl} alt="Aperçu" className="size-16 rounded-lg border border-[#EAE5DC] object-cover" />
                ) : (
                  <div className="flex size-16 items-center justify-center rounded-lg border border-dashed border-[#EAE5DC] text-[#1A1A1A]/30">
                    <ImagePlus className="size-5" />
                  </div>
                )}
                <div className="flex-1 space-y-2">
                  <label className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2F3EA8] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#24349A]',
                    uploading && 'pointer-events-none opacity-60',
                  )}>
                    {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                    {uploading ? 'Envoi…' : 'Télécharger une image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleUploadImage(f)
                        e.target.value = ''
                      }}
                    />
                  </label>
                  <Input value={form.photoUrl} onChange={(e) => setForm((f) => ({ ...f, photoUrl: e.target.value }))} placeholder="ou collez une URL https://…" className="text-xs" />
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#1A1A1A]/70">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                className="size-4 accent-[#2F3EA8]"
              />
              Lieu mis en avant (étoile, affiché en premier)
            </label>
            {/* --- Partenaire commercial (Concierge Local & Bons Plans) --- */}
            <div className="rounded-xl border border-[#2F3EA8]/25 bg-[#2F3EA8]/[0.04] p-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1D2B64]">
                <input
                  type="checkbox"
                  checked={form.isPartner}
                  onChange={(e) => setForm((f) => ({ ...f, isPartner: e.target.checked }))}
                  className="size-4 accent-[#2F3EA8]"
                />
                <Handshake className="size-4 text-[#2F3EA8]" />
                Partenaire commercial — « Recommandé par l&apos;hôtel »
              </label>
              <p className="mt-1 text-[10px] text-[#1A1A1A]/50">
                Badge bleu + bouton « Demander une réservation / un devis » transmis à la conciergerie sur l&apos;app client.
              </p>
              {form.isPartner && (
                <div className="mt-3 space-y-2">
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Avantage client (ex : -10%, cocktail offert)</Label>
                    <Input
                      className="mt-1"
                      value={form.partnerPerk}
                      onChange={(e) => setForm((f) => ({ ...f, partnerPerk: e.target.value }))}
                      placeholder="Ex : -10% sur la carte avec le code SEJOUR"
                    />
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-[#1A1A1A]/70">Site web du partenaire (optionnel)</Label>
                    <Input
                      className="mt-1"
                      value={form.partnerUrl}
                      onChange={(e) => setForm((f) => ({ ...f, partnerUrl: e.target.value }))}
                      placeholder="https://…"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editing ? 'Mettre à jour' : 'Ajouter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation suppression */}
      <Dialog open={!!deletingId} onOpenChange={(v) => !v && setDeletingId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[#DC2626]">Supprimer ce lieu ?</DialogTitle>
            <DialogDescription>Le lieu ne sera plus visible dans la rubrique « Visiter la ville » des QR codes. Action irréversible.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)}>Annuler</Button>
            <Button className="bg-[#DC2626] hover:bg-[#B91C1C]" onClick={handleDelete}>
              <Trash2 className="size-4" /> Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// Staff Tab
// ============================================================

function StaffTab({ staff, onRefresh }: { staff: HotelStaff[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', role: 'receptionist', phone: '', email: '', password: '' })
  // Identifiants créés (affichés UNE fois, partageables avec le membre)
  const [credentials, setCredentials] = useState<{ name: string; email: string; password: string } | null>(null)
  // Dialogue « Gérer l'accès » d'un membre existant (créer / réinitialiser)
  const [accessTarget, setAccessTarget] = useState<HotelStaff | null>(null)
  const [accessForm, setAccessForm] = useState({ email: '', password: '' })
  const [accessSaving, setAccessSaving] = useState(false)
  // QR PWA staff — modal affichant le QR code d'accès à la PWA employé
  const [qrStaff, setQrStaff] = useState<HotelStaff | null>(null)

  const ROLE_LABELS: Record<string, string> = Object.fromEntries(STAFF_ROLES.map((r) => [r.id, r.label]))

  /** Génère un mot de passe pronounceable 10 caractères (partageable). */
  const genPassword = () => {
    const syllables = ['ba', 'ob', 'di', 'ka', 'mi', 'na', 'so', 'la', 'te', 'fu', 'ri', 'go']
    let pw = ''
    for (let i = 0; i < 4; i++) pw += syllables[Math.floor(Math.random() * syllables.length)]
    pw = pw.charAt(0).toUpperCase() + pw.slice(1) + Math.floor(10 + Math.random() * 90)
    setForm((f) => ({ ...f, password: pw }))
  }

  const handleAdd = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Min. 2 caractères' })
      return
    }
    if (form.email.trim() && form.password.length < 6) {
      toast({ title: 'Mot de passe trop court', description: 'Min. 6 caractères pour l\'accès plateforme.' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/hotel/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          role: form.role,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          password: form.password || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Staff ajouté', description: `${form.name.trim()} fait maintenant partie de votre équipe.` })
        if (json.data?.credentials) {
          setCredentials({ name: form.name.trim(), email: json.data.credentials.email, password: json.data.credentials.password })
        }
        setModalOpen(false)
        setForm({ name: '', role: 'receptionist', phone: '', email: '', password: '' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  /** Créer / réinitialiser les identifiants d'un membre existant. */
  const handleSaveAccess = async () => {
    if (!accessTarget) return
    if (accessForm.email.trim() && accessForm.password.length < 6) {
      toast({ title: 'Mot de passe trop court', description: 'Min. 6 caractères.' })
      return
    }
    if (!accessForm.email.trim() && !accessForm.password) {
      toast({ title: 'Rien à enregistrer' })
      return
    }
    setAccessSaving(true)
    try {
      const res = await fetch(`/api/hotel/staff/${accessTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(accessForm.email.trim() ? { email: accessForm.email.trim() } : {}),
          ...(accessForm.password ? { password: accessForm.password } : {}),
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Accès plateforme enregistré', description: `${accessTarget.name} peut se connecter avec ces identifiants.` })
        setCredentials({ name: accessTarget.name, email: accessForm.email.trim() || accessTarget.email || '', password: accessForm.password })
        setAccessTarget(null)
        setAccessForm({ email: '', password: '' })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setAccessSaving(false)
    }
  }

  const handleToggleActive = async (s: HotelStaff) => {
    try {
      const res = await fetch(`/api/hotel/staff/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !s.active }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: s.active ? `${s.name} suspendu` : `${s.name} réactivé` })
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  const handleDelete = async () => {
    if (!deletingId) return
    try {
      const res = await fetch(`/api/hotel/staff/${deletingId}`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Membre supprimé' })
        setDeletingId(null)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#1D2B64]">Équipe ({staff.length})</h2>
        <Button size="sm" className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={() => setModalOpen(true)}>
          <Plus className="size-4" /> Ajouter
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-[#E9EEFB]">
            <tr>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Nom</th>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Rôle</th>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Accès plateforme</th>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#1D2B64]">Téléphone</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">Statut</th>
              <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#1D2B64]">Actions</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#1D2B64]">PWA</th>
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun staff. Cliquez sur « Ajouter » pour créer votre premier membre.</td></tr>
            ) : (
              staff.map((s) => (
                <tr key={s.id} className={cn('border-t border-[#EAE5DC]/50', !s.active && 'opacity-60')}>
                  <td className="px-3 py-2.5 text-xs font-bold text-[#1D2B64]">{s.name}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{ROLE_LABELS[s.role] ?? s.role}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {s.hasLogin || s.userId ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/10 px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                        <CheckCircle2 className="size-3" /> {s.email ?? 'Actif'}
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#1A1A1A]/40">Pas d'accès</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{s.phone ?? '—'}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={cn('inline-block size-2.5 rounded-full', s.active ? 'bg-[#059669]' : 'bg-[#DC2626]')} title={s.active ? 'Actif' : 'Suspendu'} />
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm" variant="ghost"
                        className="h-7 px-2 text-[10px] text-[#2F3EA8]"
                        onClick={() => { setAccessTarget(s); setAccessForm({ email: s.email ?? '', password: '' }) }}
                        title="Créer / réinitialiser les identifiants de connexion"
                      >
                        <KeyRound className="size-3" /> {s.hasLogin || s.userId ? 'Accès' : 'Créer accès'}
                      </Button>
                      <Button
                        size="sm" variant="ghost"
                        className={cn('h-7 px-2 text-[10px]', s.active ? 'text-[#F59E0B]' : 'text-[#059669]')}
                        onClick={() => handleToggleActive(s)}
                        title={s.active ? 'Suspendre ce membre' : 'Réactiver ce membre'}
                      >
                        <UserX className="size-3" /> {s.active ? 'Suspendre' : 'Réactiver'}
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#DC2626]" onClick={() => setDeletingId(s.id)} title="Supprimer définitivement">
                        <Trash2 className="size-3" /> Supprimer
                      </Button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      onClick={() => setQrStaff(s)}
                      className="inline-flex size-8 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] transition hover:bg-[#7C3AED]/20"
                      title="QR code PWA employé"
                    >
                      <QrCode className="size-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Formulaire ajout */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#1D2B64]">Ajouter un membre du staff</DialogTitle>
            <DialogDescription>Le membre pourra être assigné aux demandes et signalements. Avec un email + mot de passe, il peut aussi SE CONNECTER à la plateforme.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom complet *</Label>
              <Input className="mt-1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Awa Diop" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Rôle</Label>
              <select
                className="mt-1 w-full rounded-lg border border-[#EAE5DC] bg-white px-3 py-2 text-sm"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Téléphone</Label>
              <Input className="mt-1" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+221 77 000 00 00" />
            </div>

            {/* Identifiants de connexion — partageables */}
            <div className="rounded-xl border border-[#2F3EA8]/25 bg-[#E9EEFB]/60 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#2F3EA8]">
                <KeyRound className="size-3.5" /> Accès plateforme (optionnel)
              </p>
              <div className="mt-2 space-y-2">
                <div>
                  <Label className="text-xs font-semibold text-[#1A1A1A]/70">Email de connexion</Label>
                  <Input
                    className="mt-1" type="email" value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="aminata@lebaobab.sn"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold text-[#1A1A1A]/70">Mot de passe (min. 6, chiffré SHA-256)</Label>
                  <div className="mt-1 flex gap-2">
                    <Input
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="Mot de passe partageable"
                    />
                    <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={genPassword} title="Générer un mot de passe">
                      Générer
                    </Button>
                  </div>
                </div>
                <p className="text-[10px] leading-snug text-[#1A1A1A]/50">
                  Le membre se connectera sur la page de connexion avec cet email et ce mot de passe. Les identifiants s'afficheront une fois après la création pour les partager.
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={handleAdd} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Ajouter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Identifiants créés — partageables (affichés une seule fois) */}
      <Dialog open={!!credentials} onOpenChange={(v) => !v && setCredentials(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#059669]"><CheckCircle2 className="size-5" /> Accès créé</DialogTitle>
            <DialogDescription>
              {credentials?.name} peut maintenant se connecter à la plateforme. Partagez ces identifiants — ils ne seront plus affichés.
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-2 rounded-xl border border-[#2F3EA8]/25 bg-[#E9EEFB]/60 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-[#1A1A1A]/50">Email</p>
                  <p className="truncate font-bold text-[#1D2B64]">{credentials.email}</p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => { try { navigator.clipboard.writeText(credentials.email) } catch { /* ignore */ }}}>
                  <Copy className="size-3" />
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-[#1A1A1A]/50">Mot de passe</p>
                  <p className="truncate font-mono font-bold text-[#1D2B64]">{credentials.password}</p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => { try { navigator.clipboard.writeText(credentials.password) } catch { /* ignore */ }}}>
                  <Copy className="size-3" />
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={() => setCredentials(null)}>Terminé</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Gérer l'accès d'un membre existant (créer / réinitialiser) */}
      <Dialog open={!!accessTarget} onOpenChange={(v) => !v && setAccessTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1D2B64]"><KeyRound className="size-5" /> Accès plateforme</DialogTitle>
            <DialogDescription>
              Créez ou réinitialisez les identifiants de connexion de <strong>{accessTarget?.name}</strong>. Le mot de passe est chiffré (SHA-256) avant stockage.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Email de connexion *</Label>
              <Input className="mt-1" type="email" value={accessForm.email} onChange={(e) => setAccessForm((f) => ({ ...f, email: e.target.value }))} placeholder="prenom@lebaobab.sn" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">{accessTarget?.hasLogin || accessTarget?.userId ? 'Nouveau mot de passe (laisser vide pour conserver)' : 'Mot de passe *'}</Label>
              <Input className="mt-1" value={accessForm.password} onChange={(e) => setAccessForm((f) => ({ ...f, password: e.target.value }))} placeholder="Min. 6 caractères" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAccessTarget(null)}>Annuler</Button>
            <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={handleSaveAccess} disabled={accessSaving}>
              {accessSaving ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Enregistrer l'accès
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation suppression */}
      <Dialog open={!!deletingId} onOpenChange={(v) => !v && setDeletingId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[#DC2626]">Supprimer ce membre ?</DialogTitle>
            <DialogDescription>Le membre sera retiré définitivement de l&apos;équipe. Pour une absence temporaire, préférez « Suspendre ».</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)}>Annuler</Button>
            <Button className="bg-[#DC2626] hover:bg-[#B91C1C]" onClick={handleDelete}>
              <Trash2 className="size-4" /> Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR code PWA employé — scanner pour accéder à la PWA staff */}
      <Dialog open={!!qrStaff} onOpenChange={(v) => !v && setQrStaff(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center text-[#7C3AED]">QR PWA — {qrStaff?.name}</DialogTitle>
            <DialogDescription className="text-center">
              {ROLE_LABELS[qrStaff?.role ?? ''] ?? qrStaff?.role}. Le membre scanne ce QR avec son téléphone pour accéder à sa PWA employé et saisir son PIN.
            </DialogDescription>
          </DialogHeader>
          {qrStaff && (() => {
            const pwaUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://feedback.qrbags.com'}/hotel-staff?hotelId=${qrStaff.hotelId}&staffId=${qrStaff.id}`
            const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(pwaUrl)}`
            return (
              <div className="flex flex-col items-center gap-3">
                {/* QR code — bordures rondes harmonisées */}
                <div className="rounded-3xl bg-white p-4 shadow-lg ring-1 ring-[#7C3AED]/15">
                  <img src={qrImg} alt={`QR PWA ${qrStaff.name}`} width={200} height={200} className="rounded-2xl" />
                </div>
                <div className="w-full rounded-xl bg-[#F3EFFA] p-2 text-center">
                  <p className="text-[10px] font-bold text-[#7C3AED]">PIN : {qrStaff.pin ?? 'Non défini'}</p>
                  <p className="mt-0.5 text-[9px] text-[#2D1B4E]/60">Le membre saisit ce code PIN après avoir scanné le QR.</p>
                </div>
                <div className="flex w-full gap-2">
                  <button
                    onClick={() => { navigator.clipboard?.writeText(pwaUrl); toast({ title: 'Lien copié' }) }}
                    className="flex-1 rounded-xl bg-[#EAE5DC] py-2 text-[10px] font-bold text-[#1A1A1A]/70 transition hover:bg-[#DDD8CE]"
                  >
                    Copier le lien
                  </button>
                  <a
                    href={qrImg.replace('size=240x240', 'size=500x500')}
                    download={`qr-pwa-${qrStaff.name.replace(/\s/g, '-').toLowerCase()}.png`}
                    className="flex-1 rounded-xl bg-[#7C3AED] py-2 text-center text-[10px] font-bold text-white transition hover:bg-[#6D28D9]"
                  >
                    Télécharger
                  </a>
                </div>
                <a
                  href={pwaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#7C3AED]/30 py-2 text-[10px] font-bold text-[#7C3AED] transition hover:bg-[#7C3AED]/5"
                >
                  <ExternalLink className="size-3" /> Ouvrir la PWA
                </a>
              </div>
            )
          })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// Settings Tab
// ============================================================

// ============================================================
// Bannière Tab — Personnaliser les bannières des pages QR
// ------------------------------------------------------------
// Les bannières définies ici remplacent l'image d'accueil des
// pages QR codes : room service (chambre), restaurant, piscine/bar.
// ============================================================

const BANNER_TARGETS: Array<{ key: 'bannerRoomUrl' | 'bannerRestaurantUrl' | 'bannerPoolUrl'; label: string; desc: string; fallbackImg: string }> = [
  { key: 'bannerRoomUrl', label: 'Chambre — Room Service', desc: 'Page QR scannée dans les chambres', fallbackImg: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=600&q=80&auto=format&fit=crop' },
  { key: 'bannerRestaurantUrl', label: 'Restaurant', desc: 'Page QR scannée aux tables du restaurant', fallbackImg: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=600&q=80&auto=format&fit=crop' },
  { key: 'bannerPoolUrl', label: 'Piscine / Bar', desc: 'Page QR scannée aux transats et au bar', fallbackImg: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&q=80&auto=format&fit=crop' },
]

// ============================================================
// QrThemePicker — choix du design des pages QR (Ancien / Nouveau)
// ------------------------------------------------------------
// Applique immédiatement via PATCH /api/hotel/settings { qrTheme }.
// Mini-aperçus CSS des deux designs (Navy Signature / Travel Mint).
// ============================================================

function QrThemePicker({ settings, onSaved }: {
  settings: HotelSettings | null
  onSaved: (h: HotelSettings) => void
}) {
  const { toast } = useToast()
  const [saving, setSaving] = useState<string | null>(null)
  const current = settings?.qrTheme === 'mint' ? 'mint' : 'classic'

  const pick = async (theme: 'classic' | 'mint') => {
    if (theme === current || saving) return
    setSaving(theme)
    try {
      const res = await fetch('/api/hotel/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrTheme: theme }),
      })
      const json = await res.json()
      if (json?.ok) {
        onSaved(json.data.hotel)
        toast({
          title: theme === 'mint' ? 'Design Travel Mint activé' : 'Design Navy Signature activé',
          description: 'Vos pages QR affichent le nouveau design immédiatement.',
        })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(null)
    }
  }

  const themes = [
    {
      id: 'classic' as const,
      title: 'Navy Signature',
      desc: 'Design historique — sombre, turquoise & photos',
      preview: (
        <div className="relative h-24 w-full overflow-hidden rounded-lg bg-[#0B1424]" aria-hidden>
          <div className="absolute left-2 top-2 h-10 w-[65%] rounded-md bg-[#16223A] ring-1 ring-white/10" />
          <div className="absolute right-2 top-2 h-4 w-10 rounded-full bg-[#06B6D4]" />
          <div className="absolute bottom-2 left-2 h-6 w-9 rounded-md bg-[#06B6D4]" />
          <div className="absolute bottom-2 left-[52px] h-6 w-9 rounded-md bg-[#16223A] ring-1 ring-white/10" />
          <div className="absolute bottom-2 left-[88px] h-6 w-9 rounded-md bg-[#16223A] ring-1 ring-white/10" />
        </div>
      ),
    },
    {
      id: 'mint' as const,
      title: 'Travel Mint (nouveau)',
      desc: 'Design moderne — vert menthe, façon OTA',
      preview: (
        <div className="relative h-24 w-full overflow-hidden rounded-lg bg-gradient-to-b from-[#C7E8D8] to-white" aria-hidden>
          <div className="absolute left-2 top-2 h-11 w-[65%] rounded-lg bg-[#10B981]/85" />
          <div className="absolute right-2 top-2 size-6 rounded-full bg-white shadow" />
          <div className="absolute bottom-6 left-2 h-6 w-14 rounded-xl bg-white shadow-sm ring-1 ring-black/5" />
          <div className="absolute bottom-6 left-[68px] h-6 w-14 rounded-xl bg-white shadow-sm ring-1 ring-black/5" />
          <div className="absolute bottom-2 left-2 h-4 w-16 rounded-full bg-[#111318]" />
        </div>
      ),
    },
  ]

  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D2B64]">
        <QrCode className="size-4 text-[#2F3EA8]" /> Design des pages QR
      </h2>
      <p className="mt-1 text-xs text-[#1A1A1A]/60">
        Choisissez le design que vos clients voient en scannant le QR code. Le changement est appliqué immédiatement.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {themes.map((th) => {
          const active = current === th.id
          return (
            <button
              key={th.id}
              onClick={() => pick(th.id)}
              disabled={saving !== null}
              className={cn(
                'relative rounded-xl p-3 text-left ring-1 transition disabled:opacity-60',
                active
                  ? 'bg-[#2F3EA8]/[0.06] ring-2 ring-[#2F3EA8]'
                  : 'bg-white ring-[#1D2B64]/15 hover:ring-[#2F3EA8]/40',
              )}
              aria-pressed={active}
            >
              {th.preview}
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#1D2B64]">{th.title}</p>
                  <p className="truncate text-[11px] text-[#1A1A1A]/55">{th.desc}</p>
                </div>
                {active ? (
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2F3EA8] text-white">
                    <Check className="size-3.5" />
                  </span>
                ) : saving === th.id ? (
                  <Loader2 className="size-5 shrink-0 animate-spin text-[#2F3EA8]" />
                ) : (
                  <span className="size-6 shrink-0 rounded-full ring-1 ring-[#1D2B64]/25" />
                )}
              </div>
              {active && (
                <span className="absolute right-3 top-3 rounded-full bg-[#2F3EA8] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white">
                  Actif
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function BannerTab() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<HotelSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/settings', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setSettings(json.data.hotel)
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  useEffect(() => { loadSettings() }, [loadSettings])

  const valueOf = (key: string) => edits[key] ?? settings?.[key as keyof HotelSettings] ?? ''

  const handleUpload = async (key: string, file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Fichier invalide', description: 'Choisissez une image (jpg, png, webp…).' })
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop lourde', description: 'Maximum 8 Mo.' })
      return
    }
    setUploadingKey(key)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const json = await res.json()
      if (json?.ok && json.data?.url) {
        setEdits((e) => ({ ...e, [key]: json.data.url }))
        toast({ title: 'Image téléchargée', description: 'Cliquez sur Enregistrer pour appliquer.' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Upload impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setUploadingKey(null)
    }
  }

  const handleSave = async (key: string) => {
    setSavingKey(key)
    try {
      const res = await fetch('/api/hotel/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: valueOf(key).trim() || null }),
      })
      const json = await res.json()
      if (json?.ok) {
        setSettings(json.data.hotel)
        setEdits((e) => { const n = { ...e }; delete n[key]; return n })
        toast({ title: 'Bannière enregistrée', description: 'Les pages QR affichent la nouvelle bannière immédiatement.' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSavingKey(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-[#2F3EA8]" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Design des pages QR — choix Ancien / Nouveau (immédiat, sans bouton) */}
      <QrThemePicker settings={settings} onSaved={setSettings} />

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D2B64]">
          <ImageIcon className="size-4 text-[#2F3EA8]" /> Bannières des pages QR
        </h2>
        <p className="mt-1 text-xs text-[#1A1A1A]/60">
          Changez la grande image d&apos;accueil affichée sur les QR codes du room service (chambres), du restaurant et de la piscine.
          Laissez vide pour utiliser la photo par défaut.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {BANNER_TARGETS.map((t) => {
          const val = valueOf(t.key)
          return (
            <div key={t.key} className="overflow-hidden rounded-xl bg-white shadow-sm">
              <div className="relative h-36">
                <ImgSmart sources={val ? [val, t.fallbackImg] : [t.fallbackImg]} alt={t.label} className="h-36 w-full" />
                <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white">
                  {t.label}
                </span>
              </div>
              <div className="space-y-2 p-3">
                <p className="text-[10px] text-[#1A1A1A]/50">{t.desc}</p>
                <div className="flex items-center gap-2">
                  <label className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2F3EA8] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#24349A]',
                    uploadingKey === t.key && 'pointer-events-none opacity-60',
                  )}>
                    {uploadingKey === t.key ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                    {uploadingKey === t.key ? 'Envoi…' : 'Télécharger'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleUpload(t.key, f)
                        e.target.value = ''
                      }}
                    />
                  </label>
                  <button
                    onClick={() => handleSave(t.key)}
                    disabled={savingKey === t.key}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-60"
                  >
                    {savingKey === t.key ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                    Enregistrer
                  </button>
                </div>
                <Input
                  value={val}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [t.key]: e.target.value }))}
                  placeholder="URL image (optionnel)"
                  className="text-xs"
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ============================================================
// Flash Alerts Tab — événements, coupures, offres (bannières PWA)
// ============================================================

const FLASH_ALERT_TYPES: Array<{ id: string; label: string; emoji: string; color: string }> = [
  { id: 'event', label: 'Événement', emoji: '🎉', color: '#A855F7' },
  { id: 'maintenance', label: 'Maintenance', emoji: '🔧', color: '#F59E0B' },
  { id: 'offer', label: 'Offre', emoji: '🎁', color: '#059669' },
]

const FLASH_TARGET_LOCS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Tous les emplacements' },
  { id: 'room', label: 'Chambres' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'pool', label: 'Piscine' },
  { id: 'bar', label: 'Bar' },
  { id: 'spa', label: 'Spa' },
]

function FlashAlertsTab() {
  const { toast } = useToast()
  const [alerts, setAlerts] = useState<HotelFlashAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    type: 'event',
    title: '',
    message: '',
    emoji: '',
    targetLoc: 'all',
    endAt: '',
  })

  const loadAlerts = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/alerts?kind=flash', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setAlerts(json.data.alerts ?? [])
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  useEffect(() => { loadAlerts() }, [loadAlerts])

  const resetForm = () => {
    setForm({
      type: 'event',
      title: '',
      message: '',
      emoji: '',
      targetLoc: 'all',
      endAt: '',
    })
    setEditingId(null)
  }

  const openCreate = () => {
    resetForm()
    setDialogOpen(true)
  }

  const openEdit = (a: HotelFlashAlert) => {
    setForm({
      type: a.type,
      title: a.title,
      message: a.message ?? '',
      emoji: a.emoji ?? '',
      targetLoc: a.targetLoc,
      endAt: a.endAt ? a.endAt.slice(0, 16) : '',
    })
    setEditingId(a.id)
    setDialogOpen(true)
  }

  const handleSubmit = async () => {
    if (form.title.trim().length < 2) {
      toast({ title: 'Titre requis', description: 'Min. 2 caractères' })
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        kind: 'flash',
        type: form.type,
        title: form.title.trim(),
        message: form.message.trim() || null,
        emoji: form.emoji.trim() || null,
        targetLoc: form.targetLoc,
        endAt: form.endAt ? new Date(form.endAt).toISOString() : null,
      }
      if (editingId) {
        // PATCH (update fields) — on envoie le payload sans `kind` (kind reste en query)
        const res = await fetch(`/api/hotel/alerts/${editingId}?kind=flash`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json?.ok) {
          toast({ title: 'Alerte mise à jour' })
          setDialogOpen(false)
          resetForm()
          loadAlerts()
        } else {
          toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
        }
      } else {
        const res = await fetch('/api/hotel/alerts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json?.ok) {
          toast({ title: 'Alerte créée', description: 'Elle est active immédiatement sur la PWA.' })
          setDialogOpen(false)
          resetForm()
          loadAlerts()
        } else {
          toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
        }
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (a: HotelFlashAlert) => {
    try {
      const res = await fetch(`/api/hotel/alerts/${a.id}?kind=flash`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !a.isActive }),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: a.isActive ? 'Alerte désactivée' : 'Alerte activée' })
        loadAlerts()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  const handleDelete = async (a: HotelFlashAlert) => {
    if (!window.confirm(`Supprimer l'alerte « ${a.title} » ?`)) return
    try {
      const res = await fetch(`/api/hotel/alerts/${a.id}?kind=flash`, { method: 'DELETE' })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: 'Alerte supprimée' })
        loadAlerts()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-[#2F3EA8]" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* En-tête + action créer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D2B64]">
            <Zap className="size-4 text-[#A855F7]" /> Alertes Flash
          </h2>
          <p className="mt-0.5 text-[11px] text-[#8A94B8]">
            Messages éphémères (événements, coupures, offres) affichés en bannière sur la PWA client.
          </p>
        </div>
        <Button onClick={openCreate} className="bg-[#7C3AED] hover:bg-[#6D28D9]">
          <Plus className="size-4" /> Nouvelle alerte
        </Button>
      </div>

      {/* Tableau des alertes */}
      {alerts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-white py-16 text-[#8A94B8] shadow-sm">
          <span className="flex size-16 items-center justify-center rounded-full bg-[#F3E8FF]">
            <Zap className="size-8 text-[#A855F7]" />
          </span>
          <p className="mt-3 text-base font-extrabold text-[#1D2B64]">Aucune alerte flash</p>
          <p className="text-xs">Créez votre première alerte pour qu&apos;elle apparaisse sur la PWA client.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wide text-[#8A94B8]">
                <tr>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Titre</th>
                  <th className="px-4 py-3">Cible</th>
                  <th className="px-4 py-3">Fin</th>
                  <th className="px-4 py-3 text-center">Active</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E8F4]">
                {alerts.map((a) => {
                  const tInfo = FLASH_ALERT_TYPES.find((t) => t.id === a.type)
                  const tLoc = FLASH_TARGET_LOCS.find((t) => t.id === a.targetLoc)
                  return (
                    <tr key={a.id} className="transition hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white"
                          style={{ backgroundColor: tInfo?.color ?? '#8A94B8' }}
                        >
                          {tInfo?.emoji} {tInfo?.label ?? a.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#1D2B64]">{a.emoji ? `${a.emoji} ` : ''}{a.title}</p>
                        {a.message && <p className="text-[11px] text-[#8A94B8] line-clamp-1">{a.message}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#1D2B64]">{tLoc?.label ?? a.targetLoc}</td>
                      <td className="px-4 py-3 text-xs text-[#8A94B8]">
                        {a.endAt ? new Date(a.endAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Switch checked={a.isActive} onCheckedChange={() => toggleActive(a)} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(a)} className="size-8 p-0 text-[#2F3EA8]">
                            <Pencil className="size-4" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDelete(a)} className="size-8 p-0 text-[#DC2626]">
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <div className="divide-y divide-[#E3E8F4] md:hidden">
            {alerts.map((a) => {
              const tInfo = FLASH_ALERT_TYPES.find((t) => t.id === a.type)
              const tLoc = FLASH_TARGET_LOCS.find((t) => t.id === a.targetLoc)
              return (
                <div key={a.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white"
                        style={{ backgroundColor: tInfo?.color ?? '#8A94B8' }}
                      >
                        {tInfo?.emoji} {tInfo?.label ?? a.type}
                      </span>
                      <p className="mt-2 font-bold text-[#1D2B64]">{a.emoji ? `${a.emoji} ` : ''}{a.title}</p>
                      {a.message && <p className="text-[11px] text-[#8A94B8]">{a.message}</p>}
                      <p className="mt-1 text-[10px] text-[#8A94B8]">
                        Cible : {tLoc?.label ?? a.targetLoc}
                        {a.endAt && ` · Fin : ${new Date(a.endAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                      </p>
                    </div>
                    <Switch checked={a.isActive} onCheckedChange={() => toggleActive(a)} />
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(a)} className="text-[#2F3EA8]">
                      <Pencil className="size-3.5" /> Modifier
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(a)} className="text-[#DC2626]">
                      <Trash2 className="size-3.5" /> Supprimer
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Dialog créer / modifier */}
      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) resetForm() }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1D2B64]">
              <Zap className="size-4 text-[#A855F7]" />
              {editingId ? 'Modifier l\'alerte' : 'Nouvelle alerte flash'}
            </DialogTitle>
            <DialogDescription>
              Les alertes actives s&apos;affichent en bannière sur la PWA client (en-tête violet, sous le header).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FLASH_ALERT_TYPES.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.emoji} {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Titre</Label>
              <Input className="mt-1" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Ex: Happy Hour -20% sur les cocktails" maxLength={200} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Message (optionnel)</Label>
              <Textarea className="mt-1" rows={2} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="Détails de l'alerte…" maxLength={1000} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Emoji (optionnel)</Label>
                <Input className="mt-1" value={form.emoji} onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))} placeholder="⚡ 🎉 🎁 🔧" maxLength={16} />
              </div>
              <div>
                <Label className="text-xs font-semibold text-[#1A1A1A]/70">Cible</Label>
                <Select value={form.targetLoc} onValueChange={(v) => setForm((f) => ({ ...f, targetLoc: v }))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FLASH_TARGET_LOCS.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Date/heure de fin (optionnel)</Label>
              <Input className="mt-1" type="datetime-local" value={form.endAt} onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))} />
              <p className="mt-1 text-[10px] text-[#1A1A1A]/40">Laissez vide pour une alerte perpetuelle (jusqu&apos;à désactivation).</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDialogOpen(false); resetForm() }}>
              Annuler
            </Button>
            <Button onClick={handleSubmit} disabled={saving} className="bg-[#7C3AED] hover:bg-[#6D28D9]">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editingId ? 'Enregistrer' : 'Créer l\'alerte'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// Veille Concurrentielle (CompetitorWatchTab)
// ------------------------------------------------------------
// Veille manuelle des prix des hôtels concurrents.
//  • Liste des concurrents (nom + URL) stockée en localStorage —
//    pas de backend dédié (simple, léger, par hôtelier).
//  • Pour chaque concurrent : bouton « Rechercher le prix » qui
//    interroge /api/hotel/competitor-search (web search via
//    z-ai-web-dev-sdk).
//  • Résultats affichés dans une table : Hôtel | Prix estimé |
//    Dernière recherche.
//  • Comparaison avec le prix moyen des plats du menu de l'hôtel
//    (proxy rapide du positionnement tarifaire — pas idéal mais
//    évite une saisie manuelle supplémentaire).
// ============================================================

interface Competitor {
  id: string
  name: string
  url: string
  // Prix extrait du snippet de recherche (string brute) — null si non trouvé
  priceEstimate: string | null
  lastSearchedAt: string | null
  // Snippet source le plus pertinent (premier résultat avec « FCFA » / « € » / « XOF »)
  snippet: string | null
}

const COMPETITOR_LS_KEY = 'hotel_competitors_v1'

function loadCompetitors(): Competitor[] {
  try {
    const raw = localStorage.getItem(COMPETITOR_LS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((c): c is Competitor =>
      c && typeof c === 'object' &&
      typeof c.id === 'string' && typeof c.name === 'string' && typeof c.url === 'string'
    )
  } catch { return [] }
}

function saveCompetitors(items: Competitor[]) {
  try { localStorage.setItem(COMPETITOR_LS_KEY, JSON.stringify(items)) } catch { /* ignore */ }
}

/**
 * Extrait une estimation de prix depuis un texte libre (snippet web search).
 * Cherche des motifs : « 35 000 FCFA », « 35000 F », « 120 € », « XOF 40000 ».
 * Retourne une string lisible (ex: "35 000 FCFA") ou null si rien trouvé.
 */
function extractPrice(text: string): string | null {
  if (!text) return null
  // Motif « NNN NNN FCFA » (ou NNNN FCFA, ou N NNN F CFA)
  const fcfa = text.match(/(\d[\d\s.,]*)\s*(?:FCFA|F\s*CFA|CFA|XOF)/i)
  if (fcfa) {
    const num = fcfa[1].replace(/[^\d]/g, '')
    if (num && num.length >= 3) return `${parseInt(num, 10).toLocaleString('fr-FR')} FCFA`
  }
  // Motif euros
  const eur = text.match(/(\d[\d\s.,]*)\s*€/i)
  if (eur) {
    const num = eur[1].replace(/[^\d]/g, '')
    if (num) return `${parseInt(num, 10).toLocaleString('fr-FR')} €`
  }
  // Motif « à partir de NNNN » ou « dès NNNN »
  const from = text.match(/(?:à partir de|dès|dès un|à partir d')\s*(\d[\d\s.,]*)/i)
  if (from) {
    const num = from[1].replace(/[^\d]/g, '')
    if (num && num.length >= 3) return `${parseInt(num, 10).toLocaleString('fr-FR')} FCFA`
  }
  return null
}

function CompetitorWatchTab({ menuItems }: { menuItems: HotelMenuItem[] }) {
  const { toast } = useToast()
  const [competitors, setCompetitors] = useState<Competitor[]>([])
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [searchingId, setSearchingId] = useState<string | null>(null)
  const [hotelName, setHotelName] = useState<string>('')

  // Chargement initial : localStorage + nom de l'hôtel (pour comparaison)
  useEffect(() => {
    setCompetitors(loadCompetitors())
    fetch('/api/hotel/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && j.data?.hotel?.name) setHotelName(j.data.hotel.name) })
      .catch(() => { /* ignore */ })
  }, [])

  const persist = (next: Competitor[]) => {
    setCompetitors(next)
    saveCompetitors(next)
  }

  const addCompetitor = () => {
    const name = newName.trim()
    const url = newUrl.trim()
    if (!name) {
      toast({ title: 'Nom requis', description: 'Indiquez le nom du concurrent.' })
      return
    }
    if (competitors.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: 'Concurrent déjà ajouté', description: `${name} est déjà dans votre veille.` })
      return
    }
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    persist([{ id, name, url, priceEstimate: null, lastSearchedAt: null, snippet: null }, ...competitors])
    setNewName('')
    setNewUrl('')
  }

  const removeCompetitor = (id: string) => {
    persist(competitors.filter((c) => c.id !== id))
  }

  const searchPrice = async (c: Competitor) => {
    setSearchingId(c.id)
    try {
      const query = `${c.name} Dakar prix chambre`
      const res = await fetch('/api/hotel/competitor-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      const json = await res.json()
      if (!json?.ok) {
        toast({ title: 'Recherche impossible', description: json?.error ?? 'Réessayez plus tard.', variant: 'destructive' })
        return
      }
      const results: Array<{ title?: string; url?: string; snippet?: string }> = json.data?.results ?? []
      if (results.length === 0) {
        toast({ title: 'Aucun résultat', description: `Aucun prix trouvé pour « ${c.name} ».` })
      }
      // Parcourt les snippets jusqu'à en trouver un avec un prix exploitable
      let price: string | null = null
      let snippet: string | null = null
      for (const r of results) {
        const text = `${r.title ?? ''} ${r.snippet ?? ''}`
        const p = extractPrice(text)
        if (p) { price = p; snippet = (r.snippet ?? r.title ?? '').slice(0, 240); break }
      }
      // Si aucun prix exploitable : on garde le 1er snippet comme info
      if (!snippet) snippet = (results[0]?.snippet ?? results[0]?.title ?? '').slice(0, 240)

      persist(competitors.map((it) =>
        it.id === c.id
          ? { ...it, priceEstimate: price, lastSearchedAt: new Date().toISOString(), snippet }
          : it,
      ))
      if (price) {
        toast({ title: 'Prix estimé', description: `${c.name} : ${price}` })
      } else {
        toast({ title: 'Aucun prix exploitable', description: 'Voir les snippets pour analyse manuelle.' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSearchingId(null)
    }
  }

  // Prix moyen des plats du menu (proxy de positionnement tarifaire)
  const avgMenuPrice = useMemo(() => {
    const prices = menuItems.map((m) => m.price).filter((p) => p > 0)
    if (prices.length === 0) return null
    return Math.round(prices.reduce((s, p) => s + p, 0) / prices.length)
  }, [menuItems])

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D2B64]">
          <TrendingUp className="size-4 text-[#2F3EA8]" /> Veille concurrentielle
        </h2>
        <p className="mt-1 text-xs text-[#1A1A1A]/60">
          Ajoutez les hôtels concurrents et lancez une recherche de prix public (web search IA).
          Les données restent dans ce navigateur (localStorage) — veille manuelle, sans back-office.
        </p>
      </div>

      {/* Référence : prix moyen du menu (proxy tarifaire de l'hôtel) */}
      <div className="rounded-xl bg-[#E3E8FA] p-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[#1D2B64]/60">Votre positionnement</p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-[#2F3EA8]">
            {avgMenuPrice ? formatFCFA(avgMenuPrice) : '—'}
          </span>
          <span className="text-[10px] text-[#1A1A1A]/60">
            prix moyen d&apos;un plat de votre menu ({menuItems.length} référencés){hotelName ? ` · ${hotelName}` : ''}
          </span>
        </div>
      </div>

      {/* Ajout d'un concurrent */}
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">Ajouter un concurrent</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Hôtel Le Baobab"
            onKeyDown={(e) => { if (e.key === 'Enter') addCompetitor() }}
          />
          <Input
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://www.booking.com/… (optionnel)"
            onKeyDown={(e) => { if (e.key === 'Enter') addCompetitor() }}
          />
          <Button onClick={addCompetitor} className="bg-[#2F3EA8] hover:bg-[#24349A]">
            <Plus className="size-4" /> Ajouter
          </Button>
        </div>
      </div>

      {/* Table des concurrents */}
      {competitors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E3E8F4] bg-white p-10 text-center">
          <TrendingUp className="mx-auto size-8 text-[#8A94B8]" />
          <p className="mt-2 text-sm font-bold text-[#1D2B64]">Aucun concurrent suivi</p>
          <p className="mt-1 text-xs text-[#1A1A1A]/50">Ajoutez votre premier concurrent ci-dessus pour démarrer la veille.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F7FC] text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/60">
              <tr>
                <th className="px-4 py-2.5">Hôtel</th>
                <th className="px-4 py-2.5">Prix estimé</th>
                <th className="px-4 py-2.5">Dernière recherche</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8F4]">
              {competitors.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-bold text-[#1D2B64]">{c.name}</p>
                    {c.url && (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-[#2F3EA8] hover:underline"
                      >
                        <ExternalLink className="size-3" /> {c.url.replace(/^https?:\/\//, '').slice(0, 40)}
                      </a>
                    )}
                    {c.snippet && (
                      <p className="mt-1 max-w-md text-[10px] text-[#1A1A1A]/50 line-clamp-2">{c.snippet}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.priceEstimate ? (
                      <span className="font-extrabold text-[#059669]">{c.priceEstimate}</span>
                    ) : (
                      <span className="text-[#8A94B8]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#1A1A1A]/60">
                    {c.lastSearchedAt ? timeAgo(c.lastSearchedAt) : 'Jamais'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => searchPrice(c)}
                        disabled={searchingId === c.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F3EA8] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#24349A] disabled:opacity-60"
                      >
                        {searchingId === c.id ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
                        Rechercher
                      </button>
                      <button
                        onClick={() => removeCompetitor(c.id)}
                        className="inline-flex size-7 items-center justify-center rounded-lg text-[#DC2626] transition hover:bg-[#DC2626]/10"
                        title="Supprimer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10px] text-[#1A1A1A]/40">
        Les prix extraits proviennent de snippets publics (Booking, Jumago, TripAdvisor…).
        Ils sont indicatifs et peuvent ne pas refléter le tarif exact du jour.
      </p>
    </div>
  )
}

// ============================================================
// Settings Tab (Paramètres — fonctionnels)
// ============================================================

function SettingsTab() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<HotelSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [form, setForm] = useState({
    name: '', phone: '', whatsapp: '', emergencyPhone: '', conciergePhone: '', googleReviewUrl: '',
    logoUrl: '', flashMessage: '', seoTitle: '', seoDescription: '', seoKeywords: '',
    wifiNetwork: '', wifiPassword: '',
    breakfastHours: '', restaurantHours: '', roomServiceHours: '', barHours: '', poolHours: '', spaHours: '', receptionHours: '', assistantName: '', designTemplate: 'classic',
  })

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/settings', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) {
        const h = json.data.hotel as HotelSettings
        setSettings(h)
        setForm({
          name: h.name ?? '',
          phone: h.phone ?? '',
          whatsapp: h.whatsapp ?? '',
          emergencyPhone: h.emergencyPhone ?? '',
          conciergePhone: h.conciergePhone ?? '',
          googleReviewUrl: h.googleReviewUrl ?? '',
          logoUrl: h.logoUrl ?? '',
          flashMessage: h.flashMessage ?? '',
          seoTitle: h.seoTitle ?? '',
          seoDescription: h.seoDescription ?? '',
          seoKeywords: h.seoKeywords ?? '',
          wifiNetwork: h.wifiNetwork ?? '',
          wifiPassword: h.wifiPassword ?? '',
          breakfastHours: h.breakfastHours ?? '',
          restaurantHours: h.restaurantHours ?? '',
          roomServiceHours: h.roomServiceHours ?? '',
          barHours: h.barHours ?? '',
          poolHours: h.poolHours ?? '',
          spaHours: h.spaHours ?? '',
          receptionHours: h.receptionHours ?? '',
          assistantName: h.assistantName ?? '',
          designTemplate: h.designTemplate ?? 'classic',
        })
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  useEffect(() => { loadSettings() }, [loadSettings])

  const handleUploadLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Fichier invalide', description: 'Choisissez une image (jpg, png, webp…).' })
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image trop lourde', description: 'Maximum 8 Mo.' })
      return
    }
    setUploadingLogo(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
      const json = await res.json()
      if (json?.ok && json.data?.url) {
        setForm((f) => ({ ...f, logoUrl: json.data.url }))
        toast({ title: 'Logo téléchargé', description: 'Cliquez sur Enregistrer pour appliquer.' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Upload impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSave = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Nom requis', description: 'Min. 2 caractères' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/hotel/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          whatsapp: form.whatsapp.trim() || null,
          emergencyPhone: form.emergencyPhone.trim() || null,
          conciergePhone: form.conciergePhone.trim() || null,
          googleReviewUrl: form.googleReviewUrl.trim() || null,
          logoUrl: form.logoUrl.trim() || null,
          flashMessage: form.flashMessage.trim() || null,
          seoTitle: form.seoTitle.trim() || null,
          seoDescription: form.seoDescription.trim() || null,
          seoKeywords: form.seoKeywords.trim() || null,
          wifiNetwork: form.wifiNetwork.trim() || null,
          wifiPassword: form.wifiPassword.trim() || null,
          breakfastHours: form.breakfastHours.trim() || null,
          restaurantHours: form.restaurantHours.trim() || null,
          roomServiceHours: form.roomServiceHours.trim() || null,
          barHours: form.barHours.trim() || null,
          poolHours: form.poolHours.trim() || null,
          spaHours: form.spaHours.trim() || null,
          receptionHours: form.receptionHours.trim() || null,
          assistantName: form.assistantName.trim() || null,
          designTemplate: form.designTemplate,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setSettings(json.data.hotel)
        toast({ title: 'Paramètres enregistrés', description: 'Les pages QR utilisent ces informations immédiatement.' })
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-[#2F3EA8]" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-sm font-bold text-[#1D2B64]">Paramètres de l&apos;hôtel</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom de l&apos;hôtel</Label>
            <Input className="mt-1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Hôtel Le Baobab" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Téléphone réception</Label>
            <Input className="mt-1" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+221 33 820 00 00" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">WhatsApp réception (commandes)</Label>
            <Input className="mt-1" value={form.whatsapp} onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))} placeholder="+221 77 000 01 11" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Téléphone urgence</Label>
            <Input className="mt-1" value={form.emergencyPhone} onChange={(e) => setForm((f) => ({ ...f, emergencyPhone: e.target.value }))} placeholder="+221 33 820 00 01" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Téléphone conciergerie</Label>
            <Input className="mt-1" value={form.conciergePhone} onChange={(e) => setForm((f) => ({ ...f, conciergePhone: e.target.value }))} placeholder="+221 33 820 00 02" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Google Business URL (avis ≥ 4 étoiles)</Label>
            <Input className="mt-1" value={form.googleReviewUrl} onChange={(e) => setForm((f) => ({ ...f, googleReviewUrl: e.target.value }))} placeholder="https://www.google.com/maps/place/..." />
          </div>
        </div>

        {/* Wi-Fi de l'hôtel — affiché sur la PWA client avec bouton copier */}
        <div className="mt-5 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            <Wifi className="size-3.5" /> Wi-Fi de l&apos;hôtel
          </p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">Affiché en carte dédiée sur l&apos;application client (mode chambre) avec un bouton « Copier » pour le mot de passe.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom du réseau (SSID)</Label>
              <Input className="mt-1" value={form.wifiNetwork} onChange={(e) => setForm((f) => ({ ...f, wifiNetwork: e.target.value }))} placeholder="HôtelBaobab_Guest" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Mot de passe</Label>
              <Input className="mt-1" value={form.wifiPassword} onChange={(e) => setForm((f) => ({ ...f, wifiPassword: e.target.value }))} placeholder="••••••••" />
            </div>
          </div>
        </div>

        {/* Horaires des services — utilisés par l'IA Concierge */}
        <div className="mt-5 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            <Clock className="size-3.5" /> Horaires des services
          </p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">L&apos;IA Concierge « Aminata » utilise ces horaires pour répondre aux questions des clients (« À quelle heure est le petit-déjeuner ? » etc.).</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Petit-déjeuner</Label>
              <Input className="mt-1" value={form.breakfastHours} onChange={(e) => setForm((f) => ({ ...f, breakfastHours: e.target.value }))} placeholder="7h00 - 10h30" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Restaurant</Label>
              <Input className="mt-1" value={form.restaurantHours} onChange={(e) => setForm((f) => ({ ...f, restaurantHours: e.target.value }))} placeholder="12h00 - 14h30 / 19h00 - 22h30" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Room service</Label>
              <Input className="mt-1" value={form.roomServiceHours} onChange={(e) => setForm((f) => ({ ...f, roomServiceHours: e.target.value }))} placeholder="6h00 - 23h00" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Bar</Label>
              <Input className="mt-1" value={form.barHours} onChange={(e) => setForm((f) => ({ ...f, barHours: e.target.value }))} placeholder="17h00 - 23h00" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Piscine</Label>
              <Input className="mt-1" value={form.poolHours} onChange={(e) => setForm((f) => ({ ...f, poolHours: e.target.value }))} placeholder="7h00 - 19h00" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Spa</Label>
              <Input className="mt-1" value={form.spaHours} onChange={(e) => setForm((f) => ({ ...f, spaHours: e.target.value }))} placeholder="9h00 - 18h00 sur RDV" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Réception</Label>
              <Input className="mt-1" value={form.receptionHours} onChange={(e) => setForm((f) => ({ ...f, receptionHours: e.target.value }))} placeholder="24h/24" />
            </div>
          </div>
        </div>

        {/* Template de design — style visuel de l'application client (PWA QR) */}
        <div className="mt-5 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            <Sparkles className="size-3.5" /> Design de l&apos;application
          </p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">Choisissez le style visuel de l&apos;application client (QR code).</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {HOTEL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, designTemplate: tpl.id }))}
                className={cn(
                  'rounded-xl border-2 p-3 text-left transition',
                  form.designTemplate === tpl.id ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20' : 'border-[#EAE5DC] hover:border-[#7C3AED]/30',
                )}
              >
                {/* Aperçu visuel — fond + texte + accent du template */}
                <div className="mb-2 flex h-16 items-center justify-center rounded-lg" style={{ background: tpl.preview.bg }}>
                  <div className="flex flex-col items-center">
                    <span className="text-xs font-bold" style={{ color: tpl.preview.text, fontFamily: tpl.fontTitle }}>{tpl.label}</span>
                    <span className="mt-1 h-1.5 w-8 rounded-full" style={{ background: tpl.preview.accent }} />
                  </div>
                </div>
                <p className="text-[11px] font-bold text-[#1A1A1A]">{tpl.label}</p>
                <p className="mt-0.5 text-[9px] leading-snug text-[#1A1A1A]/50">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Nom de l'assistant IA */}
        <div className="mt-5 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            <Sparkles className="size-3.5" /> Assistant IA
          </p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">Personnalisez le nom de l&apos;assistant IA affiché sur le QR code et utilisé dans les conversations. Par défaut : « Aminata ».</p>
          <div>
            <Label className="text-xs font-semibold text-[#1A1A1A]/70">Nom de l&apos;assistant</Label>
            <Input className="mt-1" value={form.assistantName} onChange={(e) => setForm((f) => ({ ...f, assistantName: e.target.value }))} placeholder="Aminata" maxLength={60} />
          </div>
        </div>

        {/* Logo de l'hôtel */}
        <div className="mt-5 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">Logo de l&apos;hôtel</p>
          <div className="flex flex-wrap items-center gap-4">
            {form.logoUrl ? (
              <UploadPreviewImg src={form.logoUrl} alt="Logo de l'hôtel" className="size-20 rounded-xl border border-[#EAE5DC] object-contain" />
            ) : (
              <div className="flex size-20 items-center justify-center rounded-xl border border-dashed border-[#EAE5DC] text-[#1A1A1A]/30">
                <ImagePlus className="size-6" />
              </div>
            )}
            <div className="flex-1 space-y-2">
              <label className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2F3EA8] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#24349A]',
                uploadingLogo && 'pointer-events-none opacity-60',
              )}>
                {uploadingLogo ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                {uploadingLogo ? 'Envoi…' : 'Télécharger un logo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleUploadLogo(f)
                    e.target.value = ''
                  }}
                />
              </label>
              <Input value={form.logoUrl} onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))} placeholder="ou collez une URL https://…" className="text-xs" />
              <p className="text-[10px] text-[#1A1A1A]/40">Format carré recommandé (PNG transparent). Affiché sur les pages QR et les supports de l&apos;hôtel.</p>
            </div>
            {form.logoUrl && (
              <Button size="sm" variant="ghost" className="text-[10px] text-[#DC2626]" onClick={() => setForm((f) => ({ ...f, logoUrl: '' }))}>
                <X className="size-3" /> Retirer
              </Button>
            )}
          </div>
        </div>

        {/* Flash du jour — message éphémère affiché sur l'app client */}
        <div className="mt-4 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">Flash du jour</p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">Message éphémère affiché bien en évidence sur l&apos;application client (pages QR). Idéal pour une promotion ou une info du jour.</p>
          <Label className="text-xs font-semibold text-[#1A1A1A]/70">
            Flash du jour (affiché sur l&apos;application client) <span className="font-normal text-[#1A1A1A]/40">({form.flashMessage.length}/200)</span>
          </Label>
          <Textarea className="mt-1" rows={2} value={form.flashMessage} onChange={(e) => setForm((f) => ({ ...f, flashMessage: e.target.value }))} placeholder="Ex: Happy Hour au bar : -20% sur les cocktails jusqu'à 20h" maxLength={200} />
          <p className="mt-1 text-[10px] text-[#1A1A1A]/40">Laissez vide pour ne rien afficher sur l&apos;application.</p>
        </div>

        {/* SEO */}
        <div className="mt-4 rounded-xl border border-[#EAE5DC] p-4">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">SEO — Référencement</p>
          <p className="mb-3 text-[10px] text-[#1A1A1A]/40">Améliorez la visibilité de votre hôtel sur Google. Ces informations sont utilisées dans les métadonnées des pages publiques.</p>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">
                Titre SEO <span className="font-normal text-[#1A1A1A]/40">({form.seoTitle.length}/60 recommandé)</span>
              </Label>
              <Input className="mt-1" value={form.seoTitle} onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))} placeholder="Hôtel Le Baobab — Hôtel 4 étoiles à Dakar" maxLength={120} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">
                Meta description <span className="font-normal text-[#1A1A1A]/40">({form.seoDescription.length}/160 recommandé)</span>
              </Label>
              <Textarea className="mt-1" rows={2} value={form.seoDescription} onChange={(e) => setForm((f) => ({ ...f, seoDescription: e.target.value }))} placeholder="Hôtel boutique au cœur de Dakar : chambres climatisées, piscine, restaurant… Réservez direct au meilleur tarif." maxLength={500} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Mots-clés (séparés par des virgules)</Label>
              <Input className="mt-1" value={form.seoKeywords} onChange={(e) => setForm((f) => ({ ...f, seoKeywords: e.target.value }))} placeholder="hôtel dakar, hôtel baobab, réservation hôtel sénégal, room service" maxLength={500} />
            </div>
            {/* Aperçu Google */}
            {(form.seoTitle || form.seoDescription) && (
              <div className="rounded-lg border border-[#EAE5DC] bg-[#FAFAFA] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/40">Aperçu Google</p>
                <p className="mt-1 text-sm text-[#1A0DAB]">{form.seoTitle || form.name}</p>
                <p className="text-[10px] text-[#006621]">feedback.qrbags.com › {form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}</p>
                <p className="mt-0.5 text-xs text-[#1A1A1A]/70 line-clamp-2">{form.seoDescription || 'Description de votre hôtel…'}</p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button className="bg-[#2F3EA8] hover:bg-[#24349A]" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Enregistrer
          </Button>
          {settings?.whatsapp && (
            <p className="text-[10px] text-[#1A1A1A]/50">WhatsApp configuré — les clients peuvent commander via WhatsApp.</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================
// EventsTab — Gestion des événements de l'hôtel (CRUD)
// ============================================================

interface DashboardEvent {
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
  isActive: boolean
  spotsLeft: number
}

const EVENT_CATEGORIES = [
  { value: 'party', label: 'Soirée' },
  { value: 'concert', label: 'Concert' },
  { value: 'wellness', label: 'Bien-être' },
  { value: 'tasting', label: 'Dégustation' },
  { value: 'general', label: 'Général' },
]

function EventsTab() {
  const { toast } = useToast()
  const [events, setEvents] = useState<DashboardEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<DashboardEvent | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '', description: '', emoji: '🎉', category: 'general', location: '',
    eventDate: '', durationMin: 120, price: 0, capacity: 50,
  })

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/events', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && Array.isArray(json.data?.events)) {
        setEvents(json.data.events)
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const res = await fetch('/api/hotel/events', { cache: 'no-store' })
        const json = await res.json()
        if (!cancelled && json?.ok && Array.isArray(json.data?.events)) {
          setEvents(json.data.events)
        }
      } catch { /* ignore */ }
      if (!cancelled) setLoading(false)
    }
    run()
    return () => { cancelled = true }
  }, [])

  const resetForm = () => {
    setForm({ title: '', description: '', emoji: '🎉', category: 'general', location: '', eventDate: '', durationMin: 120, price: 0, capacity: 50 })
    setEditing(null)
    setShowForm(false)
  }

  const startEdit = (ev: DashboardEvent) => {
    const d = new Date(ev.eventDate)
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    setForm({
      title: ev.title, description: ev.description ?? '', emoji: ev.emoji, category: ev.category,
      location: ev.location ?? '', eventDate: local, durationMin: ev.durationMin, price: ev.price, capacity: ev.capacity,
    })
    setEditing(ev)
    setShowForm(true)
  }

  const handleSave = async () => {
    if (form.title.trim().length < 2) { toast({ title: 'Titre requis' }); return }
    if (!form.eventDate) { toast({ title: 'Date requise' }); return }
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        emoji: form.emoji.trim() || '🎉',
        category: form.category,
        location: form.location.trim() || null,
        eventDate: new Date(form.eventDate).toISOString(),
        durationMin: Number(form.durationMin) || 120,
        price: Number(form.price) || 0,
        capacity: Number(form.capacity) || 50,
      }
      if (editing) {
        const res = await fetch(`/api/hotel/events/${editing.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json?.ok) toast({ title: 'Événement modifié' })
        else toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      } else {
        const res = await fetch('/api/hotel/events', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json?.ok) toast({ title: 'Événement créé' })
        else toast({ title: 'Erreur', description: json?.error ?? 'Échec', variant: 'destructive' })
      }
      resetForm()
      load()
    } catch { toast({ title: 'Erreur réseau', variant: 'destructive' }) }
    setSaving(false)
  }

  const handleDelete = async (ev: DashboardEvent) => {
    if (!confirm(`Supprimer « ${ev.title} » ?`)) return
    try {
      await fetch(`/api/hotel/events/${ev.id}`, { method: 'DELETE' })
      toast({ title: 'Événement supprimé' })
      load()
    } catch { toast({ title: 'Erreur', variant: 'destructive' }) }
  }

  const toggleActive = async (ev: DashboardEvent) => {
    try {
      await fetch(`/api/hotel/events/${ev.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !ev.isActive }),
      })
      load()
    } catch { /* ignore */ }
  }

  const fmtDate = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' +
      d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#1A1A1A]">
            <CalendarHeart className="size-5 text-[#EC4899]" /> Événements de l&apos;hôtel
          </h2>
          <p className="text-xs text-[#1A1A1A]/50">Créez et gérez les événements affichés sur l&apos;application client (soirées, concerts, yoga, dégustations).</p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(true) }} size="sm" className="gap-1.5">
          <Plus className="size-4" /> Nouvel événement
        </Button>
      </div>

      {showForm && (
        <div className="rounded-xl border border-[#EAE5DC] bg-white p-4 shadow-sm">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/50">
            {editing ? 'Modifier l\'événement' : 'Nouvel événement'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Titre</Label>
              <Input className="mt-1" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Soirée Sénégalaise" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Emoji</Label>
              <Input className="mt-1" value={form.emoji} onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))} placeholder="🎉" maxLength={4} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Catégorie</Label>
              <select className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Description</Label>
              <Textarea className="mt-1" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Buffet traditionnel + musique live" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Lieu</Label>
              <Input className="mt-1" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="Restaurant / Bar / Piscine" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Date & heure</Label>
              <Input className="mt-1" type="datetime-local" value={form.eventDate} onChange={(e) => setForm((f) => ({ ...f, eventDate: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Durée (min)</Label>
              <Input className="mt-1" type="number" value={form.durationMin} onChange={(e) => setForm((f) => ({ ...f, durationMin: Number(e.target.value) }))} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Prix (FCFA, 0 = gratuit)</Label>
              <Input className="mt-1" type="number" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))} />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#1A1A1A]/70">Capacité</Label>
              <Input className="mt-1" type="number" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))} />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={handleSave} disabled={saving} size="sm">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {editing ? 'Modifier' : 'Créer'}
            </Button>
            <Button onClick={resetForm} variant="outline" size="sm">Annuler</Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-[#1A1A1A]/30" />
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#EAE5DC] p-8 text-center">
          <CalendarHeart className="mx-auto size-8 text-[#1A1A1A]/20" />
          <p className="mt-2 text-sm font-semibold text-[#1A1A1A]/60">Aucun événement</p>
          <p className="text-xs text-[#1A1A1A]/40">Cliquez sur « Nouvel événement » pour commencer.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {events.map((ev) => {
            const isPast = new Date(ev.eventDate) < new Date()
            return (
              <div key={ev.id} className={cn('flex items-center gap-3 rounded-xl border p-3', ev.isActive ? 'border-[#EAE5DC] bg-white' : 'border-[#EAE5DC]/50 bg-[#F8F6F2] opacity-60')}>
                <span className="text-2xl">{ev.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#1A1A1A]">{ev.title}</p>
                  <p className="truncate text-[10px] text-[#1A1A1A]/50">
                    {fmtDate(ev.eventDate)} · {ev.location ?? '—'} · {ev.price > 0 ? `${ev.price.toLocaleString('fr-FR')} FCFA` : 'Gratuit'}
                  </p>
                  <p className="text-[10px] text-[#1A1A1A]/40">
                    <UsersIcon className="inline size-3" /> {ev.participantCount}/{ev.capacity} participants
                    {isPast && ' · passé'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button onClick={() => toggleActive(ev)} title={ev.isActive ? 'Désactiver' : 'Activer'} className="rounded-lg p-1.5 text-[#1A1A1A]/40 hover:bg-[#EAE5DC]">
                    <ToggleLeft className={cn('size-4', ev.isActive && 'text-[#10B981]')} />
                  </button>
                  <button onClick={() => startEdit(ev)} title="Modifier" className="rounded-lg p-1.5 text-[#1A1A1A]/40 hover:bg-[#EAE5DC]">
                    <Pencil className="size-4" />
                  </button>
                  <button onClick={() => handleDelete(ev)} title="Supprimer" className="rounded-lg p-1.5 text-red-500/60 hover:bg-red-50">
                    <Trash2 className="size-4" />
                  </button>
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
// ServicePricesTab — Tarifs Services (Blanchisserie / Spa / Ménage)
// ------------------------------------------------------------
// Onglet dashboard permettant à l'hôtelier de visualiser et
// personnaliser la grille tarifaire des services de chambre.
//
// Pour cet MVP, les tarifs sont stockés en localStorage (clé
// `hotel_service_prices`) — la PWA client utilise les valeurs par
// défaut. Cet onglet sert d'aperçu / d'aide-mémoire imprimable
// pour le personnel de réception.
// ============================================================

const SERVICE_PRICES_STORAGE_KEY = 'hotel_service_prices'

type LaundryPriceRow = { item: string; price: number; delay: string }
type SpaTreatmentRow = { id: string; label: string; duration: number; price: number }
type HousekeepingActionRow = { id: string; label: string; emoji: string }

type ServicePricesData = {
  laundry: LaundryPriceRow[]
  spa: SpaTreatmentRow[]
  housekeeping: HousekeepingActionRow[]
}

const DEFAULT_SERVICE_PRICES: ServicePricesData = {
  laundry: [
    { item: 'Chemise', price: 1500, delay: '4h' },
    { item: 'Pantalon', price: 1800, delay: '12h' },
    { item: 'Robe', price: 2500, delay: '24h' },
    { item: 'Costume complet', price: 3000, delay: '24h' },
    { item: 'Manteau / Veste', price: 3500, delay: '48h' },
  ],
  spa: [
    { id: 'massage_relaxant', label: 'Massage relaxant', duration: 60, price: 25000 },
    { id: 'massage_profond', label: 'Massage profond', duration: 90, price: 35000 },
    { id: 'soin_visage', label: 'Soin du visage', duration: 45, price: 20000 },
    { id: 'gommage_corps', label: 'Gommage corps', duration: 30, price: 15000 },
    { id: 'enveloppement_algues', label: 'Enveloppement algues', duration: 45, price: 18000 },
  ],
  housekeeping: [
    { id: 'refaire_lit', label: 'Refaire le lit', emoji: '🛏️' },
    { id: 'serviettes', label: 'Serviettes supplémentaires', emoji: '🧻' },
    { id: 'produits_toilette', label: 'Produits de toilette', emoji: '🧴' },
    { id: 'menage_complet', label: 'Ménage complet', emoji: '🧹' },
    { id: 'ne_pas_deranger', label: 'Ne pas déranger', emoji: '🚫' },
  ],
}

function ServicePricesTab() {
  const { toast } = useToast()
  const [data, setData] = useState<ServicePricesData>(DEFAULT_SERVICE_PRICES)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Chargement depuis localStorage (ou défauts)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SERVICE_PRICES_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as ServicePricesData
        setData({
          laundry: Array.isArray(parsed.laundry) && parsed.laundry.length > 0 ? parsed.laundry : DEFAULT_SERVICE_PRICES.laundry,
          spa: Array.isArray(parsed.spa) && parsed.spa.length > 0 ? parsed.spa : DEFAULT_SERVICE_PRICES.spa,
          housekeeping: Array.isArray(parsed.housekeeping) && parsed.housekeeping.length > 0 ? parsed.housekeeping : DEFAULT_SERVICE_PRICES.housekeeping,
        })
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  const handleSave = () => {
    setSaving(true)
    try {
      localStorage.setItem(SERVICE_PRICES_STORAGE_KEY, JSON.stringify(data))
      toast({ title: 'Tarifs enregistrés', description: 'Les tarifs ont été sauvegardés localement (aperçu / impression).' })
    } catch {
      toast({ title: 'Erreur', description: 'Sauvegarde impossible (localStorage indisponible).', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    if (!confirm('Réinitialiser les tarifs par défaut ? Vos modifications seront perdues.')) return
    setData(DEFAULT_SERVICE_PRICES)
    try { localStorage.removeItem(SERVICE_PRICES_STORAGE_KEY) } catch { /* ignore */ }
    toast({ title: 'Tarifs réinitialisés' })
  }

  const handlePrint = () => {
    window.print()
  }

  // --- Blanchisserie : édition des lignes (article / prix / délai) ---
  const updateLaundryRow = (idx: number, field: keyof LaundryPriceRow, value: string | number) => {
    setData((d) => ({
      ...d,
      laundry: d.laundry.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    }))
  }
  const addLaundryRow = () => {
    setData((d) => ({
      ...d,
      laundry: [...d.laundry, { item: 'Nouvel article', price: 1000, delay: '24h' }],
    }))
  }
  const removeLaundryRow = (idx: number) => {
    setData((d) => ({ ...d, laundry: d.laundry.filter((_, i) => i !== idx) }))
  }

  // --- Spa : édition des lignes (soin / durée / prix) ---
  const updateSpaRow = (idx: number, field: keyof SpaTreatmentRow, value: string | number) => {
    setData((d) => ({
      ...d,
      spa: d.spa.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    }))
  }
  const addSpaRow = () => {
    setData((d) => ({
      ...d,
      spa: [...d.spa, { id: `soin_${Date.now()}`, label: 'Nouveau soin', duration: 60, price: 20000 }],
    }))
  }
  const removeSpaRow = (idx: number) => {
    setData((d) => ({ ...d, spa: d.spa.filter((_, i) => i !== idx) }))
  }

  // --- Ménage : édition des actions rapides ---
  const updateHkRow = (idx: number, field: keyof HousekeepingActionRow, value: string) => {
    setData((d) => ({
      ...d,
      housekeeping: d.housekeeping.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    }))
  }
  const addHkRow = () => {
    setData((d) => ({
      ...d,
      housekeeping: [...d.housekeeping, { id: `action_${Date.now()}`, label: 'Nouvelle action', emoji: '✨' }],
    }))
  }
  const removeHkRow = (idx: number) => {
    setData((d) => ({ ...d, housekeeping: d.housekeeping.filter((_, i) => i !== idx) }))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-[#2F3EA8]" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* En-tête + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#1A1A1A]">
            <BadgePercent className="size-5 text-[#A855F7]" /> Tarifs des services
          </h2>
          <p className="text-xs text-[#1A1A1A]/50">
            Grille tarifaire affichée sur l&apos;application client (Ménage, Spa, Blanchisserie). Aperçu imprimable pour la réception.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={handlePrint} variant="outline" size="sm">
            <ExternalLink className="size-4" /> Imprimer
          </Button>
          <Button onClick={handleReset} variant="outline" size="sm">
            <RefreshCw className="size-4" /> Réinitialiser
          </Button>
          <Button onClick={handleSave} disabled={saving} size="sm">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Enregistrer
          </Button>
        </div>
      </div>

      <div className="rounded-lg bg-[#FFF7ED] px-4 py-2 text-[11px] text-[#9A3412]">
        ℹ️ Pour cet aperçu, les tarifs sont sauvegardés localement dans ce navigateur. La PWA client utilise actuellement les valeurs par défaut.
      </div>

      {/* Section Blanchisserie */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
            <span className="text-lg" aria-hidden>🧺</span> Blanchisserie
          </h3>
          <Button onClick={addLaundryRow} variant="outline" size="sm">
            <Plus className="size-4" /> Article
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE5DC] text-[10px] uppercase tracking-wide text-[#1A1A1A]/50">
                <th className="py-2 pr-2 font-semibold">Article</th>
                <th className="px-2 py-2 font-semibold">Prix (FCFA)</th>
                <th className="px-2 py-2 font-semibold">Délai</th>
                <th className="py-2 pl-2" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.laundry.map((row, idx) => (
                <tr key={idx} className="border-b border-[#F3F0EA] last:border-0">
                  <td className="py-2 pr-2">
                    <Input
                      value={row.item}
                      onChange={(e) => updateLaundryRow(idx, 'item', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      value={row.price}
                      onChange={(e) => updateLaundryRow(idx, 'price', Number(e.target.value) || 0)}
                      className="h-8 w-28 text-xs"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      value={row.delay}
                      onChange={(e) => updateLaundryRow(idx, 'delay', e.target.value)}
                      className="h-8 w-20 text-xs"
                      placeholder="24h"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <button
                      onClick={() => removeLaundryRow(idx)}
                      title="Supprimer"
                      className="rounded-lg p-1.5 text-red-500/60 hover:bg-red-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section Spa */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
            <span className="text-lg" aria-hidden>💆</span> Spa
          </h3>
          <Button onClick={addSpaRow} variant="outline" size="sm">
            <Plus className="size-4" /> Soin
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE5DC] text-[10px] uppercase tracking-wide text-[#1A1A1A]/50">
                <th className="py-2 pr-2 font-semibold">Soin</th>
                <th className="px-2 py-2 font-semibold">Durée (min)</th>
                <th className="px-2 py-2 font-semibold">Prix (FCFA)</th>
                <th className="py-2 pl-2" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.spa.map((row, idx) => (
                <tr key={row.id} className="border-b border-[#F3F0EA] last:border-0">
                  <td className="py-2 pr-2">
                    <Input
                      value={row.label}
                      onChange={(e) => updateSpaRow(idx, 'label', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      value={row.duration}
                      onChange={(e) => updateSpaRow(idx, 'duration', Number(e.target.value) || 0)}
                      className="h-8 w-24 text-xs"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      value={row.price}
                      onChange={(e) => updateSpaRow(idx, 'price', Number(e.target.value) || 0)}
                      className="h-8 w-28 text-xs"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <button
                      onClick={() => removeSpaRow(idx)}
                      title="Supprimer"
                      className="rounded-lg p-1.5 text-red-500/60 hover:bg-red-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section Ménage */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
            <span className="text-lg" aria-hidden>🧹</span> Ménage — actions rapides
          </h3>
          <Button onClick={addHkRow} variant="outline" size="sm">
            <Plus className="size-4" /> Action
          </Button>
        </div>
        <div className="space-y-2">
          {data.housekeeping.map((row, idx) => (
            <div key={row.id} className="flex items-center gap-2 rounded-lg border border-[#F3F0EA] p-2">
              <Input
                value={row.emoji}
                onChange={(e) => updateHkRow(idx, 'emoji', e.target.value)}
                className="h-8 w-14 text-center text-base"
                maxLength={4}
                aria-label="Emoji"
              />
              <Input
                value={row.label}
                onChange={(e) => updateHkRow(idx, 'label', e.target.value)}
                className="h-8 flex-1 text-xs"
              />
              <button
                onClick={() => removeHkRow(idx)}
                title="Supprimer"
                className="rounded-lg p-1.5 text-red-500/60 hover:bg-red-50"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Bouton de sauvegarde bas */}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving} className="gap-1.5">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Enregistrer les tarifs
        </Button>
      </div>
    </div>
  )
}
