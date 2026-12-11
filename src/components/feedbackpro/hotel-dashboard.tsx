'use client'

// ============================================================
// HotelDashboard — Centre de Supervision Hôtelière
// ------------------------------------------------------------
// Dashboard hotelier pour le secteur HotelHub.
// Design Tropical/Resort : turquoise #06B6D4 + corail #F87171.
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
  Monitor, ExternalLink, ImagePlus, BellRing, Image as ImageIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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

/** Image intelligente — chaîne de secours Unsplash, jamais cassée. */
function ImgSmart({ sources, alt, className }: { sources: string[]; alt: string; className?: string }) {
  const [idx, setIdx] = useState(0)
  if (idx >= sources.length) {
    return <div className={cn('bg-gradient-to-br from-[#06B6D4]/40 to-[#F87171]/40', className)} aria-label={alt} role="img" />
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

// --- Types ---

type HotelOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  items: string
  total: number
  paymentMode: string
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
  createdAt: string
}

type HotelFeedback = {
  id: string
  guestName: string | null
  stars: number
  tags: string | null
  comment: string | null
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
  status: string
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
}

type HotelTouristPlace = {
  id: string
  name: string
  category: string
  description: string | null
  distance: string | null
  isFeatured: boolean
}

type HotelStaff = {
  id: string
  name: string
  role: string
  phone: string | null
  active: boolean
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
  bannerRoomUrl: string | null
  bannerRestaurantUrl: string | null
  bannerPoolUrl: string | null
}

// --- Constants ---

const COLOR_TURQUOISE = '#06B6D4'
const COLOR_CORAIL = '#F87171'
const COLOR_DARK = '#064e3b'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'
const COLOR_RED = '#DC2626'

const ORDER_STATUS_INFO: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: COLOR_CORAIL },
  preparing: { label: 'En préparation', color: COLOR_AMBER },
  ready: { label: 'Prête', color: COLOR_TURQUOISE },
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
}

const ALERT_TYPE_INFO: Record<string, { label: string; color: string }> = {
  call_waiter: { label: 'Appel serveur', color: COLOR_TURQUOISE },
  call_barman: { label: 'Appel barman', color: COLOR_GREEN },
  reception: { label: 'Réception', color: '#064e3b' },
  concierge: { label: 'Conciergerie', color: COLOR_AMBER },
  emergency: { label: 'Urgence', color: COLOR_RED },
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

// --- Navigation ---

type NavId =
  | 'overview' | 'orders' | 'requests' | 'incidents' | 'feedback'
  | 'menu' | 'banner' | 'qrcodes' | 'tourism' | 'staff' | 'settings'
  | 'wallboard-kitchen' | 'wallboard-admin'

// Special nav items that open in a new tab (external wallboard pages)
const WALLBOARD_LINKS: Array<{ id: NavId; label: string; icon: React.ElementType; href: string; color: string }> = [
  { id: 'wallboard-kitchen', label: 'Wallboard Cuisine', icon: UtensilsCrossed, href: '/hotel-wallboard-kitchen', color: '#06B6D4' },
  { id: 'wallboard-admin', label: 'Wallboard Admin', icon: Monitor, href: '/hotel-wallboard-admin', color: '#064e3b' },
]

const NAV_SECTIONS = [
  {
    title: 'Supervision',
    items: [
      { id: 'overview' as NavId, label: "Vue d'ensemble", icon: LayoutDashboard },
      { id: 'orders' as NavId, label: 'Commandes', icon: UtensilsCrossed },
      { id: 'requests' as NavId, label: 'Demandes', icon: Bell },
      { id: 'incidents' as NavId, label: 'Signalements', icon: AlertTriangle },
      { id: 'feedback' as NavId, label: 'Feedback', icon: Star },
    ],
  },
  {
    title: 'Wallboards TV',
    items: WALLBOARD_LINKS.map(w => ({ id: w.id, label: w.label, icon: w.icon })),
  },
  {
    title: 'Services',
    items: [
      { id: 'menu' as NavId, label: 'Menu', icon: ShoppingBag },
      { id: 'banner' as NavId, label: 'Bannière', icon: ImageIcon },
      { id: 'qrcodes' as NavId, label: 'QR Codes', icon: QrCode },
      { id: 'tourism' as NavId, label: 'Tourisme', icon: MapPinned },
      { id: 'staff' as NavId, label: 'Staff', icon: Users },
    ],
  },
  {
    title: 'Administration',
    items: [
      { id: 'settings' as NavId, label: 'Paramètres', icon: Settings },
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

function formatFCFA(amount: number): string {
  return amount.toLocaleString('fr-FR') + ' FCFA'
}

function parseItems(itemsJson: string): Array<{ name: string; price: number; qty: number }> {
  try {
    return JSON.parse(itemsJson)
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
  const [clock, setClock] = useState(new Date())

  // Data
  const [orders, setOrders] = useState<HotelOrder[]>([])
  const [requests, setRequests] = useState<HotelServiceRequest[]>([])
  const [incidents, setIncidents] = useState<HotelIncident[]>([])
  const [feedback, setFeedback] = useState<HotelFeedback[]>([])
  const [menuItems, setMenuItems] = useState<HotelMenuItem[]>([])
  const [locations, setLocations] = useState<HotelLocation[]>([])
  const [touristPlaces, setTouristPlaces] = useState<HotelTouristPlace[]>([])
  const [staff, setStaff] = useState<HotelStaff[]>([])
  const [alerts, setAlerts] = useState<HotelAlert[]>([])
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
  const firstLoad = useRef(true)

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
    try {
      const [ordRes, reqRes, incRes, fbRes, menuRes, locRes, tourRes, staffRes, alertRes] = await Promise.all([
        fetch('/api/hotel/orders', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/requests', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/incidents', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/feedback', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/menu', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/locations', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/tourism', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/staff', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/hotel/alerts', { cache: 'no-store' }).then((r) => r.json()),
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
      if (newOrders.length > 0) { playDing(); speak(`Nouvelle commande. ${newOrders[0].locRef}.`) }
      if (newRequests.length > 0) { playDing(); speak(`Nouvelle demande. ${newRequests[0].type}.`) }
      if (newIncidents.length > 0) { playDing(); speak(`Nouveau signalement. ${newIncidents[0].type}.`) }
      if (newAlerts.length > 0) {
        playDing()
        const info = ALERT_TYPE_INFO[newAlerts[0].type]
        speak(`Notification client. ${info?.label ?? newAlerts[0].type}. ${newAlerts[0].loc ?? ''} ${newAlerts[0].locRef ?? ''}.`)
      }
    }
    firstLoad.current = false
    nextOrders.forEach((o) => seenOrderIds.current.add(o.id))
    nextRequests.forEach((r) => seenRequestIds.current.add(r.id))
    nextIncidents.forEach((i) => seenIncidentIds.current.add(i.id))
    nextAlerts.forEach((a) => seenAlertIds.current.add(a.id))
  }, [playDing, speak])

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 30000)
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

  const toggleSound = () => {
    const v = !soundOn
    setSoundOn(v)
    try { localStorage.setItem('hotel_dash_sound', v ? '1' : '0') } catch { /* ignore */ }
    if (v) speak('Son activé.')
  }

  return (
    <div className="flex min-h-screen bg-[#F0FDFA]">
      {/* Sidebar */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 transform bg-[#064e3b] text-white transition-transform lg:relative lg:translate-x-0',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full',
      )}>
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-4">
          <ImgSmart sources={HOTELHUB_LOGO} alt="HotelHub" className="size-9 shrink-0 rounded-lg" />
          <div>
            <p className="text-sm font-bold">HotelHub</p>
            <p className="text-[10px] text-white/50">Supervision hôtelière</p>
          </div>
        </div>
        <nav className="space-y-4 p-3">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-white/40">{section.title}</p>
              {section.items.map((item) => {
                // Wallboard links open in a new tab
                const wallboardLink = WALLBOARD_LINKS.find((w) => w.id === item.id)
                if (wallboardLink) {
                  return (
                    <a
                      key={item.id}
                      href={wallboardLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white"
                    >
                      <item.icon className="size-4" style={{ color: wallboardLink.color }} />
                      {item.label}
                      <ExternalLink className="ml-auto size-3 text-white/30" />
                    </a>
                  )
                }
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActiveNav(item.id); setSidebarOpen(false) }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition',
                      activeNav === item.id
                        ? 'bg-[#06B6D4] text-white shadow'
                        : 'text-white/70 hover:bg-white/5 hover:text-white',
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="absolute bottom-0 w-full border-t border-white/10 p-3">
          <button onClick={() => logout()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/5">
            <LogOut className="size-4" /> Déconnexion
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <header className="flex h-16 items-center justify-between border-b bg-white px-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden">
              <LayoutDashboard className="size-5 text-[#064e3b]" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-[#064e3b]">Centre de Supervision Hôtelière</h1>
              <p className="text-[10px] text-[#1A1A1A]/50">{clock.toLocaleString('fr-FR')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={toggleSound} title={soundOn ? 'Désactiver le son' : 'Activer le son'}>
              {soundOn ? <Volume2 className="size-4 text-[#06B6D4]" /> : <VolumeX className="size-4 text-[#1A1A1A]/40" />}
            </Button>
            <Button size="sm" variant="ghost" onClick={handleRefresh} disabled={refreshing}>
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => logout()}>
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20">
              <Loader2 className="size-8 animate-spin text-[#06B6D4]" />
              <p className="text-sm text-[#1A1A1A]/50">Chargement des données...</p>
            </div>
          ) : (
            <>
              {activeNav === 'overview' && <OverviewTab stats={stats} orders={orders.slice(0, 5)} feedback={feedback.slice(0, 3)} alerts={alerts.slice(0, 6)} onAck={updateAlertStatus} />}
              {activeNav === 'orders' && <OrdersTab orders={orders} onUpdateStatus={updateOrderStatus} />}
              {activeNav === 'requests' && <RequestsTab requests={requests} onUpdateStatus={updateRequestStatus} />}
              {activeNav === 'incidents' && <IncidentsTab incidents={incidents} onUpdateStatus={updateIncidentStatus} />}
              {activeNav === 'feedback' && <FeedbackTab feedback={feedback} />}
              {activeNav === 'menu' && <MenuTab items={menuItems} onRefresh={loadData} />}
              {activeNav === 'banner' && <BannerTab />}
              {activeNav === 'qrcodes' && <QRCodesTab locations={locations} onRefresh={loadData} />}
              {activeNav === 'tourism' && <TourismTab places={touristPlaces} onRefresh={loadData} />}
              {activeNav === 'staff' && <StaffTab staff={staff} onRefresh={loadData} />}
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

function OverviewTab({ stats, orders, feedback, alerts, onAck }: {
  stats: { pendingOrders: number; preparingOrders: number; activeRequests: number; openIncidents: number; newAlerts: number; avgStars: string; totalFeedback: number }
  orders: HotelOrder[]
  feedback: HotelFeedback[]
  alerts: HotelAlert[]
  onAck: (id: string, status: string) => void
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={UtensilsCrossed} label="Commandes en attente" value={stats.pendingOrders} color={COLOR_CORAIL} sub={`${stats.preparingOrders} en préparation`} />
        <StatCard icon={Bell} label="Demandes actives" value={stats.activeRequests} color={COLOR_AMBER} />
        <StatCard icon={AlertTriangle} label="Incidents ouverts" value={stats.openIncidents} color={COLOR_RED} />
        <StatCard icon={Star} label="Satisfaction" value={stats.avgStars} color={COLOR_TURQUOISE} sub={`${stats.totalFeedback} avis`} />
      </div>

      {/* Notifications client (wallboard) — appels serveur/barman, réception, urgence */}
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#064e3b]">
            <BellRing className="size-4 text-[#F59E0B]" /> Notifications client
            {stats.newAlerts > 0 && (
              <span className="rounded-full bg-[#F87171] px-2 py-0.5 text-[10px] font-bold text-white">{stats.newAlerts} nouvelle(s)</span>
            )}
          </h3>
          <span className="text-[10px] text-[#1A1A1A]/40">Appels serveur / barman / réception / urgence</span>
        </div>
        {alerts.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#1A1A1A]/40">Aucune notification client</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => {
              const info = ALERT_TYPE_INFO[a.type] ?? { label: a.type, color: '#999' }
              return (
                <div key={a.id} className={cn('flex items-center gap-2 rounded-lg px-3 py-2', a.status === 'new' ? 'bg-[#F59E0B]/10' : 'bg-[#F0FDFA]')}>
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: info.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#064e3b]">
                      {info.label} · {LOC_LABELS[a.loc ?? ''] ?? a.loc} {a.locRef}
                      {a.status === 'new' && <span className="ml-2 rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-bold text-white">NOUVEAU</span>}
                    </p>
                    <p className="text-[10px] text-[#1A1A1A]/50">{a.guestName ?? 'Client'} · {timeAgo(a.createdAt)}</p>
                  </div>
                  {a.status === 'new' && (
                    <button onClick={() => onAck(a.id, 'acknowledged')} className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#064e3b] shadow-sm hover:bg-[#F0FDFA]">
                      Vu
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Wallboard links */}
      <div className="grid gap-3 sm:grid-cols-2">
        <a href="/hotel-wallboard-kitchen" target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-[#06B6D4] to-[#0891B2] p-4 text-white shadow-sm transition hover:shadow-md">
          <UtensilsCrossed className="size-8" />
          <div>
            <p className="text-sm font-bold">Wallboard Cuisine</p>
            <p className="text-[10px] text-white/80">Écran TV — commandes temps réel + SLA</p>
          </div>
        </a>
        <a href="/hotel-wallboard-admin" target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-[#064e3b] to-[#065f46] p-4 text-white shadow-sm transition hover:shadow-md">
          <LayoutDashboard className="size-8" />
          <div>
            <p className="text-sm font-bold">Wallboard Admin</p>
            <p className="text-[10px] text-white/80">Écran TV — toutes demandes temps réel</p>
          </div>
        </a>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Recent orders */}
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-[#064e3b]">Commandes récentes</h3>
          {orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#1A1A1A]/40">Aucune commande</p>
          ) : (
            <div className="space-y-2">
              {orders.map((o) => {
                const st = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#999' }
                return (
                  <div key={o.id} className="flex items-center gap-2 rounded-lg bg-[#F0FDFA] px-3 py-2">
                    <span className="size-2 rounded-full" style={{ backgroundColor: st.color }} />
                    <span className="text-xs font-bold text-[#064e3b]">{o.orderRef}</span>
                    <span className="text-xs text-[#1A1A1A]/60">{LOC_LABELS[o.loc] ?? o.loc} {o.locRef}</span>
                    <span className="ml-auto text-xs font-semibold text-[#1A1A1A]">{formatFCFA(o.total)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent feedback */}
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-[#064e3b]">Avis récents</h3>
          {feedback.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#1A1A1A]/40">Aucun avis</p>
          ) : (
            <div className="space-y-2">
              {feedback.map((f) => (
                <div key={f.id} className="rounded-lg bg-[#F0FDFA] px-3 py-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className={cn('size-3', s <= f.stars ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#1A1A1A]/20')} />
                    ))}
                    <span className="ml-2 text-xs font-semibold text-[#064e3b]">{f.guestName ?? 'Anonyme'}</span>
                  </div>
                  {f.comment && <p className="mt-1 text-xs text-[#1A1A1A]/60 line-clamp-2">{f.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, color, sub }: { icon: React.ElementType; label: string; value: string | number; color: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex size-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}15` }}>
          <Icon className="size-4" style={{ color }} />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/50">{label}</p>
      </div>
      <p className="text-2xl font-bold" style={{ color }}>{value}</p>
      {sub && <p className="text-[10px] text-[#1A1A1A]/40">{sub}</p>}
    </div>
  )
}

// ============================================================
// Orders Tab
// ============================================================

function OrdersTab({ orders, onUpdateStatus }: { orders: HotelOrder[]; onUpdateStatus: (id: string, status: string) => void }) {
  const [filter, setFilter] = useState<string>('all')
  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'preparing', 'ready', 'served'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-bold transition',
              filter === f ? 'bg-[#06B6D4] text-white' : 'bg-white text-[#1A1A1A]/60 hover:bg-[#F0FDFA]',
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
            <thead className="bg-[#F0FDFA]">
              <tr>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Réf</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Lieu</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Client</th>
                <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Articles</th>
                <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Total</th>
                <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Statut</th>
                <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucune commande</td></tr>
              ) : (
                filtered.map((o) => {
                  const st = ORDER_STATUS_INFO[o.status] ?? { label: o.status, color: '#999' }
                  const items = parseItems(o.items)
                  return (
                    <tr key={o.id} className="border-t border-[#EAE5DC]/50 hover:bg-[#F0FDFA]/50">
                      <td className="px-3 py-2.5">
                        <p className="text-xs font-bold text-[#064e3b]">{o.orderRef}</p>
                        <p className="text-[10px] text-[#1A1A1A]/40">{timeAgo(o.createdAt)}</p>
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
                      <td className="px-3 py-2.5 text-right text-xs font-bold text-[#064e3b]">{formatFCFA(o.total)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          {o.status === 'pending' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#F59E0B]" onClick={() => onUpdateStatus(o.id, 'preparing')}>
                              Préparer
                            </Button>
                          )}
                          {o.status === 'preparing' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#06B6D4]" onClick={() => onUpdateStatus(o.id, 'ready')}>
                              Prête
                            </Button>
                          )}
                          {o.status === 'ready' && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-[#059669]" onClick={() => onUpdateStatus(o.id, 'served')}>
                              Servie
                            </Button>
                          )}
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
    </div>
  )
}

// ============================================================
// Requests Tab
// ============================================================

function RequestsTab({ requests, onUpdateStatus }: {
  requests: HotelServiceRequest[]
  onUpdateStatus: (id: string, status: string) => void
}) {
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#F0FDFA]">
          <tr>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Réf</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Type</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Client</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Détails</th>
            <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Statut</th>
            <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {requests.length === 0 ? (
            <tr><td colSpan={6} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucune demande</td></tr>
          ) : (
            requests.map((r) => {
              const st = REQUEST_STATUS_INFO[r.status] ?? { label: r.status, color: '#999' }
              return (
                <tr key={r.id} className="border-t border-[#EAE5DC]/50">
                  <td className="px-3 py-2.5 text-xs font-bold text-[#064e3b]">{r.requestRef}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{r.type}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{r.guestName ?? '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/60">{r.details ?? '—'} {r.preferredTime && `(${r.preferredTime})`}</td>
                  <td className="px-3 py-2.5 text-center">
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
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
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}

// ============================================================
// Incidents Tab
// ============================================================

function IncidentsTab({ incidents, onUpdateStatus }: {
  incidents: HotelIncident[]
  onUpdateStatus: (id: string, status: string) => void
}) {
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#F0FDFA]">
          <tr>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Réf</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Type</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Lieu</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Description</th>
            <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Statut</th>
            <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {incidents.length === 0 ? (
            <tr><td colSpan={6} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun incident</td></tr>
          ) : (
            incidents.map((i) => {
              const st = REQUEST_STATUS_INFO[i.status] ?? { label: i.status, color: '#999' }
              return (
                <tr key={i.id} className="border-t border-[#EAE5DC]/50">
                  <td className="px-3 py-2.5 text-xs font-bold text-[#064e3b]">{i.incidentRef}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{i.type}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{i.loc ? `${LOC_LABELS[i.loc] ?? i.loc} ${i.locRef ?? ''}` : '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/60">{i.description ?? '—'}</td>
                  <td className="px-3 py-2.5 text-center">
                    <Badge className="text-[10px]" style={{ backgroundColor: `${st.color}20`, color: st.color }}>{st.label}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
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
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}

// ============================================================
// Feedback Tab
// ============================================================

function FeedbackTab({ feedback }: { feedback: HotelFeedback[] }) {
  const avg = feedback.length > 0 ? (feedback.reduce((s, f) => s + f.stars, 0) / feedback.length).toFixed(1) : '—'
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Star className="size-8 fill-[#F59E0B] text-[#F59E0B]" />
          <div>
            <p className="text-3xl font-bold text-[#064e3b]">{avg}</p>
            <p className="text-xs text-[#1A1A1A]/50">{feedback.length} avis au total</p>
          </div>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {feedback.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-[#1A1A1A]/40">Aucun avis pour le moment</p>
          </div>
        ) : (
          feedback.map((f) => (
            <div key={f.id} className="rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className={cn('size-4', s <= f.stars ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#1A1A1A]/20')} />
                ))}
                <span className="ml-2 text-xs font-semibold text-[#064e3b]">{f.guestName ?? 'Anonyme'}</span>
                {f.googleReviewSubmitted && (
                  <Badge className="ml-auto bg-[#059669]/10 text-[10px] text-[#059669]">Google Avis</Badge>
                )}
              </div>
              {f.comment && <p className="mt-2 text-sm text-[#1A1A1A]/70">{f.comment}</p>}
              <p className="mt-2 text-[10px] text-[#1A1A1A]/40">{timeAgo(f.createdAt)}</p>
            </div>
          ))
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
    prepTime: '15', isFeatured: false,
  })

  const KNOWN_LOCS = MENU_AVAILABLE_AT.map((l) => l.id)

  const toggleVisible = (locId: string) => {
    setForm((f) => ({
      ...f,
      visible: f.visible.includes(locId) ? f.visible.filter((v) => v !== locId) : [...f.visible, locId],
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
    setForm({ name: '', description: '', category: 'main', price: '', photoUrl: '', visible: ['room', 'restaurant', 'pool'], prepTime: '15', isFeatured: false })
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
        <h2 className="text-sm font-bold text-[#064e3b]">Menu ({items.length} plats)</h2>
        <Button size="sm" className="bg-[#06B6D4] hover:bg-[#0891B2]" onClick={openAdd}>
          <Plus className="size-4" /> Ajouter un plat
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-[#F0FDFA]">
            <tr>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Nom</th>
              <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Catégorie</th>
              <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Prix</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Dispo</th>
              <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Lieux</th>
              <th className="px-3 py-2 text-right text-[10px] font-bold uppercase text-[#064e3b]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun plat. Cliquez sur « Ajouter » pour créer votre premier plat.</td></tr>
            ) : (
              items.map((m) => (
                <tr key={m.id} className="border-t border-[#EAE5DC]/50 hover:bg-[#F0FDFA]/50">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ImgSmart sources={dishImageSources(m)} alt={m.name} className="size-12 shrink-0 rounded-lg" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#064e3b]">{m.name} {m.isFeatured && <Star className="inline size-3 fill-[#F59E0B] text-[#F59E0B]" />}</p>
                        {m.description && <p className="text-[10px] text-[#1A1A1A]/50 line-clamp-1">{m.description}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5"><Badge className="bg-[#06B6D4]/10 text-[10px] text-[#06B6D4]">{MENU_CAT_LABELS[m.category] ?? m.category}</Badge></td>
                  <td className="px-3 py-2.5 text-right text-xs font-bold text-[#064e3b]">{formatFCFA(m.price)}</td>
                  <td className="px-3 py-2.5 text-center">
                    <button onClick={() => toggleAvailable(m)} title={m.isAvailable ? 'Désactiver' : 'Activer'}>
                      <span className={cn('inline-block size-2.5 rounded-full transition', m.isAvailable ? 'bg-[#059669]' : 'bg-[#DC2626]')} />
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap justify-center gap-1">
                      {m.availableAt.split(',').map((s) => s.trim()).filter(Boolean).map((loc) => (
                        <span key={loc} className="rounded-full bg-[#06B6D4]/10 px-2 py-0.5 text-[9px] font-bold text-[#06B6D4]">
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
            <DialogTitle className="text-[#064e3b]">{editing ? 'Modifier le plat' : 'Nouveau plat'}</DialogTitle>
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
                    form.visible.includes(l.id) ? 'border-[#06B6D4] bg-[#06B6D4]/5' : 'border-[#EAE5DC]',
                  )}>
                    <input
                      type="checkbox"
                      checked={form.visible.includes(l.id)}
                      onChange={() => toggleVisible(l.id)}
                      className="size-4 accent-[#06B6D4]"
                    />
                    <span className="text-xs font-semibold text-[#1A1A1A]/80">{l.label}</span>
                  </label>
                ))}
              </div>
              {form.visible.length === 0 && (
                <p className="mt-1 text-[10px] text-[#DC2626]">Aucun lieu coché — le produit ne sera visible nulle part.</p>
              )}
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
                    'inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#06B6D4] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0891B2]',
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
              <input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))} className="size-4 accent-[#06B6D4]" />
              <span className="text-xs font-semibold text-[#1A1A1A]/70">Mis en avant (vedette)</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving} className="bg-[#06B6D4] hover:bg-[#0891B2]">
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

function QRCodesTab({ locations, onRefresh }: { locations: HotelLocation[]; onRefresh: () => void }) {
  const { toast } = useToast()
  const [locFilter, setLocFilter] = useState<string>('room')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ ref: '', label: '', floor: '', capacity: '', guestName: '', guestPhone: '' })

  // Couleurs par type de lieu pour le bandeau dégradé des cartes QR
  const locColors: Record<string, { bg: string; text: string; img: string }> = {
    room: { bg: 'from-[#06B6D4] to-[#0891B2]', text: 'Chambre', img: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=200&fit=crop' },
    restaurant: { bg: 'from-[#F59E0B] to-[#D97706]', text: 'Table', img: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=200&fit=crop' },
    pool: { bg: 'from-[#0EA5E9] to-[#0284C7]', text: 'Transat', img: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=400&h=200&fit=crop' },
  }

  const filtered = locations.filter((l) => l.loc === locFilter)

  const locTabs = [
    { id: 'room', label: 'Chambres', icon: BedDouble },
    { id: 'restaurant', label: 'Tables Restaurant', icon: UtensilsCrossed },
    { id: 'pool', label: 'Transats Piscine', icon: Waves },
  ]

  const locLabels: Record<string, string> = { room: 'Chambre', restaurant: 'Table', pool: 'Transat' }

  const openAdd = () => {
    setForm({ ref: '', label: '', floor: '', capacity: '', guestName: '', guestPhone: '' })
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
      const res = await fetch('/api/hotel/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json?.ok) {
        toast({ title: `${locLabels[locFilter]} créé`, description: `QR token: ${json.data.location?.qrToken?.slice(0, 12) ?? ''}...` })
        setModalOpen(false)
        onRefresh()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Création impossible', variant: 'destructive' })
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
                locFilter === t.id ? 'bg-[#06B6D4] text-white' : 'bg-white text-[#1A1A1A]/60',
              )}
            >
              <t.icon className="size-3.5" /> {t.label} ({locations.filter((l) => l.loc === t.id).length})
            </button>
          ))}
        </div>
        <Button size="sm" className="bg-[#06B6D4] hover:bg-[#0891B2]" onClick={openAdd}>
          <Plus className="size-4" /> Créer {locLabels[locFilter]}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                </div>
                {/* Guest name si présent */}
                {loc.guestName && (
                  <p className="px-4 pt-2 text-xs text-white/60">👤 {loc.guestName}</p>
                )}
                {/* QR code 200x200 sur fond sombre — cliquable */}
                <div className="flex justify-center py-3">
                  <a href={scanUrl} target="_blank" rel="noopener noreferrer" className="group block">
                    <div className="relative rounded-2xl bg-white p-3 transition group-hover:shadow-xl group-hover:ring-2 group-hover:ring-[#06B6D4]">
                      <img
                        src={qrUrl}
                        alt={`QR ${loc.ref} — cliquez pour ouvrir`}
                        width={180}
                        height={180}
                        className="rounded-lg"
                      />
                      <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[#06B6D4]/0 opacity-0 transition group-hover:bg-[#06B6D4]/10 group-hover:opacity-100">
                        <ExternalLink className="size-8 text-[#06B6D4]" />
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
                    className="flex w-full items-center justify-center gap-1 rounded-xl bg-[#06B6D4] px-2 py-2 text-[10px] font-bold text-white transition hover:bg-[#0891B2]"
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
                    className="mt-1 block break-all text-center text-[9px] text-[#06B6D4]/60 hover:text-[#06B6D4]"
                  >
                    {scanUrl}
                  </a>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Dialog Create */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-[#064e3b]">Créer un{locFilter === 'room' ? 'e' : ''} {locLabels[locFilter].toLowerCase()}</DialogTitle>
            <DialogDescription>Un QR code unique sera généré automatiquement.</DialogDescription>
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
            <Button onClick={handleCreate} disabled={saving} className="bg-[#06B6D4] hover:bg-[#0891B2]">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />}
              Créer + générer QR
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// Tourism Tab
// ============================================================

function TourismTab({ places }: { places: HotelTouristPlace[]; onRefresh: () => void }) {
  return (
    <div className="space-y-3">
      <h2 className="text-sm font-bold text-[#064e3b]">Lieux touristiques recommandés ({places.length})</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {places.length === 0 ? (
          <div className="col-span-full rounded-xl bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-[#1A1A1A]/40">Aucun lieu touristique</p>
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
              </div>
              <div className="p-4">
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#064e3b]">{p.name}</p>
                    <Badge className="mt-1 bg-[#06B6D4]/10 text-[10px] text-[#06B6D4]">{p.category}</Badge>
                  </div>
                </div>
                {p.description && <p className="text-xs text-[#1A1A1A]/60">{p.description}</p>}
                {p.distance && <p className="mt-2 text-[10px] text-[#1A1A1A]/40">{p.distance}</p>}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ============================================================
// Staff Tab
// ============================================================

function StaffTab({ staff }: { staff: HotelStaff[]; onRefresh: () => void }) {
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#F0FDFA]">
          <tr>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Nom</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Rôle</th>
            <th className="px-3 py-2 text-left text-[10px] font-bold uppercase text-[#064e3b]">Téléphone</th>
            <th className="px-3 py-2 text-center text-[10px] font-bold uppercase text-[#064e3b]">Statut</th>
          </tr>
        </thead>
        <tbody>
          {staff.length === 0 ? (
            <tr><td colSpan={4} className="py-8 text-center text-xs text-[#1A1A1A]/40">Aucun staff</td></tr>
          ) : (
            staff.map((s) => (
              <tr key={s.id} className="border-t border-[#EAE5DC]/50">
                <td className="px-3 py-2.5 text-xs font-bold text-[#064e3b]">{s.name}</td>
                <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{s.role}</td>
                <td className="px-3 py-2.5 text-xs text-[#1A1A1A]/70">{s.phone ?? '—'}</td>
                <td className="px-3 py-2.5 text-center">
                  <span className={cn('inline-block size-2.5 rounded-full', s.active ? 'bg-[#059669]' : 'bg-[#DC2626]')} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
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
        <Loader2 className="size-7 animate-spin text-[#06B6D4]" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#064e3b]">
          <ImageIcon className="size-4 text-[#06B6D4]" /> Bannières des pages QR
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
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#06B6D4] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#0891B2]',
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
// Settings Tab (Paramètres — fonctionnels)
// ============================================================

function SettingsTab() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<HotelSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '', phone: '', whatsapp: '', emergencyPhone: '', conciergePhone: '', googleReviewUrl: '',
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
        })
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [])

  useEffect(() => { loadSettings() }, [loadSettings])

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
        <Loader2 className="size-7 animate-spin text-[#06B6D4]" />
      </div>
    )
  }

  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-sm font-bold text-[#064e3b]">Paramètres de l&apos;hôtel</h2>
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
      <div className="mt-4 flex items-center gap-3">
        <Button className="bg-[#06B6D4] hover:bg-[#0891B2]" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Enregistrer
        </Button>
        {settings?.whatsapp && (
          <p className="text-[10px] text-[#1A1A1A]/50">WhatsApp configuré — les clients peuvent commander via WhatsApp.</p>
        )}
      </div>
    </div>
  )
}
