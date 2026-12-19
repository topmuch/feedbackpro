// ============================================================
// Page /hotel-wallboard-admin — Écran TV Admin/Réception
// ------------------------------------------------------------
// Design dashboard HotelHub : hero glassmorphique violet sombre
// (#1A0B2E + accents #A855F7), cartes modules violettes pour les
// KPI, cartes claires pour les listes — identique au dashboard
// admin et au wallboard cuisine. Les pastilles critiques
// (incidents, notifications) clignotent en rouge tant que leur
// compteur n'est pas à zéro.
//
// Affichage plein écran pour la réception/admin. Montre TOUTES
// les demandes en temps réel :
//   - Commandes (pending + preparing + ready)
//   - Demandes de service (housekeeping, spa, etc.)
//   - Signalements / incidents
//   - Messages conciergerie non lus
//   - Notifications client (appels serveur / barman / urgence)
//   - Réservations restaurant
//
// Polling /api/hotel/wallboard toutes les 5s.
// NB : racine avec classe `dash-rounded` — globals.css écrase les
// tokens --radius-* à 0px ; ce wrapper restaure les arrondis.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Volume2, VolumeX, Loader2, LayoutDashboard,
  UtensilsCrossed, Bell, AlertTriangle, MessageCircle, Star,
  Maximize, Minimize, BellRing, Check,
  CalendarCheck, Sun, Moon, Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type WallOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  items: string | Array<{ name: string; qty: number }>
  total: number
  status: string
  notes: string | null
  createdAt: string
}

type WallRequest = {
  id: string
  requestRef: string
  type: string
  guestName: string | null
  loc: string | null
  locRef: string | null
  details: string | null
  status: string
  createdAt: string
}

type WallIncident = {
  id: string
  incidentRef: string
  type: string
  description: string | null
  status: string
  createdAt: string
}

type WallMessage = {
  id: string
  message: string
  sender: string
  guestName: string | null
  read: boolean
  createdAt: string
}

type WallAlert = {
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

type WallBooking = {
  id: string
  bookingRef: string
  guestName: string
  guestPhone: string | null
  roomNumber: string | null
  partySize: number
  preferredDate: string
  preferredTime: string
  specialRequest: string | null
  status: string
  createdAt: string
}

// Libellés humains en français pour les types techniques
const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage', spa: 'Spa', restaurant_booking: 'Réservation restaurant',
  concierge: 'Conciergerie', wakeup: 'Réveil', laundry: 'Blanchisserie',
  late_checkout: 'Départ tardif', luggage: 'Bagages', taxi_transfer: 'Transfert / Taxi',
  transfer: 'Transfert / Taxi',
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

/** Extrait un résumé court des détails pour l'annonce vocale. */
function extractDetailsForVoice(details: string | null | undefined): string {
  if (!details || !details.trim()) return ''
  const raw = details.trim()
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { summary?: string; kind?: string }
      if (parsed.summary) return parsed.summary.slice(0, 100)
      if (parsed.kind) return parsed.kind
      return ''
    } catch { /* pas du JSON → texte brut */ }
  }
  return raw.length > 100 ? raw.slice(0, 100) + '…' : raw
}

type WallboardData = {
  pendingOrders: number
  preparingOrders: number
  readyOrders: number
  activeRequests: number
  unresolvedIncidents: number
  unreadConciergeMessages: number
  newAlerts: number
  pendingBookings?: number
  todayStats: {
    ordersToday: number
    requestsToday: number
    incidentsToday: number
    feedbacksToday: number
    avgStars: number | string
    revenueToday: number
  }
  recentOrders: WallOrder[]
  recentRequests: WallRequest[]
  recentIncidents: WallIncident[]
  recentMessages: WallMessage[]
  recentAlerts: WallAlert[]
  recentBookings?: WallBooking[]
}

// ---------- Palette dashboard HotelHub (hero violet + cartes claires) ----------
const COLOR_CORAIL = '#F87171'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'
const COLOR_TURQUOISE = '#06B6D4'
const COLOR_RED = '#DC2626'
const COLOR_VIOLET = '#A855F7'
const COLOR_PINK = '#EC4899'
const COLOR_EMERALD = '#10B981'
const COLOR_GOLD = '#EAB308'

/** Variantes de statut lisibles sur fond clair (badges). */
const ON_LIGHT: Record<string, string> = {
  [COLOR_CORAIL]: '#DC2626',
  [COLOR_AMBER]: '#B45309',
  [COLOR_GREEN]: '#047857',
  [COLOR_TURQUOISE]: '#0E7490',
  '#999': '#64748B',
}

const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: COLOR_CORAIL },
  preparing: { label: 'Préparation', color: COLOR_AMBER },
  ready: { label: 'Prête', color: COLOR_TURQUOISE },
  served: { label: 'Servie', color: COLOR_GREEN },
}

const REQUEST_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: COLOR_CORAIL },
  in_progress: { label: 'En cours', color: COLOR_AMBER },
  resolved: { label: 'Résolu', color: COLOR_GREEN },
}

const LOC_LABELS: Record<string, string> = {
  room: 'Chambre', restaurant: 'Table', pool: 'Piscine', visitor: 'Accueil',
}

const ALERT_TYPE_INFO: Record<string, { label: string; color: string }> = {
  call_waiter: { label: 'Appel serveur', color: COLOR_TURQUOISE },
  call_barman: { label: 'Appel barman', color: COLOR_GREEN },
  reception: { label: 'Réception', color: '#2DD4BF' },
  concierge: { label: 'Conciergerie', color: COLOR_AMBER },
  emergency: { label: 'Urgence', color: COLOR_RED },
}

const BOOKING_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'À confirmer', color: COLOR_CORAIL },
  confirmed: { label: 'Confirmée', color: COLOR_TURQUOISE },
  seated: { label: 'Installée', color: COLOR_GREEN },
  completed: { label: 'Terminée', color: COLOR_GREEN },
  cancelled: { label: 'Annulée', color: COLOR_RED },
}

function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return "à l'instant"
  if (mins < 60) return `${mins}min`
  return `${Math.floor(mins / 60)}h${(mins % 60).toString().padStart(2, '0')}`
}

/** Date + heure : « 16/01 · 14:32 » */
function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

function formatFCFA(n: number): string {
  return n.toLocaleString('fr-FR') + ' FCFA'
}

// ============================================================
// Briques « dashboard » (verre violet + cartes claires)
// ============================================================

/** En-tête de section — carré d'icône coloré + label majuscule + badge rouge si actif. */
function SectionHead({ icon: Icon, color, label, count, dark }: {
  icon: React.ElementType
  color: string
  label: string
  count?: number
  dark?: boolean
}) {
  const active = typeof count === 'number' && count > 0
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-xl shadow-md"
        style={{ backgroundColor: `${color}22`, color, boxShadow: `0 6px 16px -6px ${color}66` }}
      >
        <Icon className="size-4" />
      </span>
      <h2 className={cn('min-w-0 flex-1 truncate text-sm font-bold uppercase tracking-wider', dark ? 'text-white' : 'text-[#1D2B64]')}>{label}</h2>
      {active && (
        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#EF4444] px-1.5 text-[10px] font-black leading-none text-white shadow-sm shadow-[#EF4444]/40">
          {count}
        </span>
      )}
    </div>
  )
}

/** Carte section — blanche sur fond lavande, teintée ambre si élément actif. */
function SectionCard({ children, highlight, dark }: { children: React.ReactNode; highlight?: boolean; dark?: boolean }) {
  return (
    <section
      className={cn(
        'space-y-2.5 rounded-2xl border p-4 shadow-sm transition-colors',
        highlight
          ? dark
            ? 'border-[#F59E0B]/60 bg-[#3A2A10] ring-2 ring-[#F59E0B]/30'
            : 'border-[#F59E0B]/50 bg-[#FFF8EB] ring-2 ring-[#F59E0B]/25'
          : dark
            ? 'border-[#A855F7]/25 bg-[#1E1235]'
            : 'border-[#A855F7]/10 bg-white',
      )}
    >
      {children}
    </section>
  )
}

/** Ligne d'activité — carte claire, teintée ambre si l'élément est nouveau/pending. */
function ActivityRow({ children, highlight, dark }: { children: React.ReactNode; highlight?: boolean; dark?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors',
        highlight
          ? dark
            ? 'border-[#F59E0B]/50 bg-[#4A3512]'
            : 'border-[#F59E0B]/45 bg-[#FFF6E0]'
          : dark
            ? 'border-[#A855F7]/20 bg-[#2A1B47]'
            : 'border-[#ECE1F8] bg-[#FAF7FD]',
      )}
    >
      {children}
    </div>
  )
}

/** État vide — bordure pointillée violette discrète. */
function EmptyState({ text, dark }: { text: string; dark?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#A855F7]/25 px-3 py-4">
      <p className={cn('text-[10px] font-bold uppercase tracking-widest', dark ? 'text-white/40' : 'text-[#8A94B8]')}>{text}</p>
    </div>
  )
}

/** Carte KPI — style module du dashboard (verre violet + carré d'icône coloré). */
function KpiCard({ icon: Icon, color, label, value, sub, blink, fast }: {
  icon: React.ElementType
  color: string
  label: string
  value: string | number
  sub: string
  blink?: boolean
  fast?: boolean
}) {
  const active = typeof value === 'number' && value > 0
  return (
    <div
      className={cn(
        'relative flex flex-col gap-2.5 overflow-hidden rounded-2xl border p-3.5 backdrop-blur-xl',
        active && blink
          ? cn('hotel-alert-blink text-white', fast && 'hotel-alert-blink-fast')
          : 'border-[#A855F7]/10 bg-[#1E1235]/80',
      )}
    >
      {/* Halo coloré (comme les cartes modules du dashboard) */}
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 size-20 rounded-full opacity-30 blur-2xl" style={{ backgroundColor: color }} />
      <div
        className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-md"
        style={{ backgroundColor: `${color}22`, color, boxShadow: `0 6px 16px -6px ${color}66` }}
      >
        <Icon className="size-4.5" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold text-white">{label}</p>
        <p className="mt-0.5 text-2xl font-black leading-tight" style={{ color }}>{value}</p>
        <p className="mt-0.5 truncate text-[10px] text-white/55">{sub}</p>
      </div>
    </div>
  )
}

// ============================================================
// Écran principal
// ============================================================

export default function HotelWallboardAdmin() {
  const [data, setData] = useState<WallboardData | null>(null)
  const [loading, setLoading] = useState(true)
  // null côté SSR → évite le mismatch d'hydratation (heure serveur ≠ heure client)
  const [clock, setClock] = useState<Date | null>(null)
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_admin_sound') === '1' } catch { return false }
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  // Mode sombre / clair — persisté localement (TV réception)
  const [dark, setDark] = useState(false)
  const [escalations, setEscalations] = useState<Array<{ id: string; type: string; ref: string; title: string; loc: string | null; locRef: string | null; minutesWaiting: number }>>([])
  const escalatedAnnouncedRef = useRef<Set<string>>(new Set())
  const seenOrderIdsRef = useRef<Set<string>>(new Set())
  const seenRequestIdsRef = useRef<Set<string>>(new Set())
  const seenIncidentIdsRef = useRef<Set<string>>(new Set())
  const seenMessageIdsRef = useRef<Set<string>>(new Set())
  const seenAlertIdsRef = useRef<Set<string>>(new Set())
  const seenBookingIdsRef = useRef<Set<string>>(new Set())
  const firstPollRef = useRef(true)

  const playDing = useCallback(() => {
    if (!soundOn) return
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.setValueAtTime(880, ctx.currentTime)
      gain.gain.setValueAtTime(0.2, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
      osc.start()
      osc.stop(ctx.currentTime + 0.3)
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

  // Annonce combinée : voix + bannière visuelle temporaire
  const announce = useCallback((text: string) => {
    speak(text)
    setNotification(text)
    setTimeout(() => setNotification(null), 5000)
  }, [speak])

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }, [])

  const poll = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/wallboard', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && json.data) {
        const orders: WallOrder[] = json.data.recentOrders ?? []
        const reqs: WallRequest[] = json.data.recentRequests ?? []
        const incs: WallIncident[] = json.data.recentIncidents ?? []
        const msgs: WallMessage[] = json.data.recentMessages ?? []
        const alerts: WallAlert[] = json.data.recentAlerts ?? []
        const bookings: WallBooking[] = json.data.recentBookings ?? []
        if (!firstPollRef.current) {
          const newOrders = orders.filter((o) => !seenOrderIdsRef.current.has(o.id))
          const newRequests = reqs.filter((r) => !seenRequestIdsRef.current.has(r.id))
          const newIncidents = incs.filter((i) => !seenIncidentIdsRef.current.has(i.id))
          const newMessages = msgs.filter((m) => !seenMessageIdsRef.current.has(m.id))
          const newAlerts = alerts.filter((a) => !seenAlertIdsRef.current.has(a.id))
          const newBookings = bookings.filter((b) => !seenBookingIdsRef.current.has(b.id))
          if (newOrders.length > 0) {
            playDing()
            const o = newOrders[0]
            const locTxt = `${LOC_LABELS[o.loc] ?? o.loc} ${o.locRef}`.trim()
            announce(`Nouvelle commande de la ${locTxt}.`)
          }
          if (newRequests.length > 0) {
            playDing()
            const r = newRequests[0]
            const typeFr = REQUEST_TYPE_LABELS[r.type] ?? r.type
            const locTxt = r.loc ? `${LOC_LABELS[r.loc] ?? r.loc} ${r.locRef ?? ''}`.trim() : ''
            const detailsVoice = extractDetailsForVoice(r.details)
            announce(`Nouvelle demande${locTxt ? ` de la ${locTxt}.` : ''} ${typeFr}.${detailsVoice ? ` ${detailsVoice}.` : ''}`)
          }
          if (newIncidents.length > 0) {
            playDing()
            const i = newIncidents[0]
            const typeFr = INCIDENT_TYPE_LABELS[i.type] ?? i.type
            const locTxt = i.loc ? `${LOC_LABELS[i.loc] ?? i.loc} ${i.locRef ?? ''}`.trim() : ''
            announce(`Nouveau signalement${locTxt ? ` de la ${locTxt}.` : ''} ${typeFr}.`)
          }
          if (newMessages.length > 0) {
            playDing()
            announce('Nouveau message conciergerie.')
          }
          if (newBookings.length > 0) {
            playDing()
            const bk = newBookings[0]
            const roomTxt = bk.roomNumber ? ` Chambre ${bk.roomNumber}.` : ''
            announce(`Nouvelle réservation restaurant : ${bk.guestName}, ${bk.partySize} couverts, ${bk.preferredTime}.${roomTxt}`)
          }
          if (newAlerts.length > 0) {
            playDing()
            const info = ALERT_TYPE_INFO[newAlerts[0].type]
            const locTxt = `${LOC_LABELS[newAlerts[0].loc ?? ''] ?? ''} ${newAlerts[0].locRef ?? ''}`.trim()
            announce(`Notification client : ${info?.label ?? newAlerts[0].type}${locTxt ? ` — ${locTxt}` : ''}.`)
          }
        }
        firstPollRef.current = false
        orders.forEach((o) => seenOrderIdsRef.current.add(o.id))
        reqs.forEach((r) => seenRequestIdsRef.current.add(r.id))
        incs.forEach((i) => seenIncidentIdsRef.current.add(i.id))
        msgs.forEach((m) => seenMessageIdsRef.current.add(m.id))
        alerts.forEach((a) => seenAlertIdsRef.current.add(a.id))
        bookings.forEach((b) => seenBookingIdsRef.current.add(b.id))
        setData(json.data)
      }

      // --- Escalades : tâches pending > 10 min sans réaction ---
      try {
        const escRes = await fetch('/api/hotel/staff-escalations', { cache: 'no-store' })
        const escJson = await escRes.json()
        if (escJson?.ok && Array.isArray(escJson.data?.escalations)) {
          const newEscs = escJson.data.escalations as Array<{ id: string; type: string; ref: string; title: string; loc: string | null; locRef: string | null; minutesWaiting: number }>
          setEscalations(newEscs)
          // Annoncer les nouvelles escalades (une seule fois par tâche)
          for (const esc of newEscs) {
            if (!escalatedAnnouncedRef.current.has(esc.id)) {
              escalatedAnnouncedRef.current.add(esc.id)
              const locTxt = esc.loc ? `${esc.loc} ${esc.locRef ?? ''}`.trim() : ''
              playDing()
              announce(`Attention, demande en attente depuis plus de 10 minutes${locTxt ? ` de la ${locTxt}` : ''}. ${esc.title}.`)
            }
          }
        }
      } catch { /* ignore */ }
    } catch { /* ignore */ }
    setLoading(false)
  }, [playDing, announce])

  useEffect(() => {
    // poll() is async (fetch.then) — setState happens asynchronously
    poll()
    const interval = setInterval(poll, 5000)
    return () => clearInterval(interval)
  }, [poll])

  useEffect(() => {
    // Premier affichage après paint (setState async — règle set-state-in-effect)
    const raf = requestAnimationFrame(() => {
      setClock(new Date())
      // Thème persisté appliqué après le montage (évite le mismatch d'hydratation)
      try {
        if (localStorage.getItem('hotel_wallboard_theme') === 'dark') setDark(true)
      } catch { /* ignore */ }
    })
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(t)
    }
  }, [])

  const toggleTheme = () => {
    setDark((v) => {
      const next = !v
      try { localStorage.setItem('hotel_wallboard_theme', next ? 'dark' : 'light') } catch { /* ignore */ }
      return next
    })
  }

  const toggleSound = () => {
    const v = !soundOn
    setSoundOn(v)
    try { localStorage.setItem('hotel_admin_sound', v ? '1' : '0') } catch { /* ignore */ }
    if (v) speak('Son activé.')
  }

  // Acquitter une notification client (wallboard → statut acknowledged)
  const ackAlert = useCallback(async (id: string) => {
    try {
      await fetch(`/api/hotel/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'acknowledged' }),
      })
      poll()
    } catch { /* ignore */ }
  }, [poll])

  // --- Suppression définitive : commande / demande / signalement ---
  const deleteWallOrder = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette commande ?')) return
    try {
      await fetch(`/api/hotel/orders/${id}`, { method: 'DELETE' })
      poll()
    } catch { /* ignore */ }
  }
  const deleteWallRequest = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette demande ?')) return
    try {
      await fetch(`/api/hotel/requests/${id}`, { method: 'DELETE' })
      poll()
    } catch { /* ignore */ }
  }
  const deleteWallIncident = async (id: string) => {
    if (!window.confirm('Supprimer définitivement ce signalement ?')) return
    try {
      await fetch(`/api/hotel/incidents/${id}`, { method: 'DELETE' })
      poll()
    } catch { /* ignore */ }
  }

  if (loading) {
    return (
      <div className={cn('dash-rounded flex min-h-screen flex-col items-center justify-center gap-4', dark ? 'bg-[#120A24]' : 'bg-[#F3EFFA]')}>
        <div className="flex items-center gap-3 rounded-2xl border border-[#A855F7]/15 bg-[#1A0B2E]/80 px-6 py-3 shadow-lg shadow-[#A855F7]/20 backdrop-blur-xl">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED]">
            <Loader2 className="size-5 animate-spin text-white" />
          </span>
          <span className="font-serif text-sm font-bold text-white" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
            Chargement du wallboard…
          </span>
        </div>
      </div>
    )
  }

  return (
    // dash-rounded : globals.css force --radius-* à 0px (thème dashboards) ;
    // ce wrapper restaure les arrondis des cartes.
    <div className={cn('dash-rounded flex min-h-screen flex-col', dark ? 'bg-[#120A24] text-[#EDE9F7]' : 'bg-[#F3EFFA] text-[#1D2B64]')}>

      {/* ================= Bannière escalade — tâches > 10 min sans réaction ================= */}
      {escalations.length > 0 && (
        <div className="bg-[#DC2626] px-4 py-2 text-center">
          <p className="text-xs font-extrabold uppercase tracking-wider text-white animate-pulse">
            ⚠ {escalations.length} demande{escalations.length > 1 ? 's' : ''} en attente depuis plus de 10 minutes — intervention requise
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            {escalations.slice(0, 5).map((esc) => (
              <span key={esc.id} className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                {esc.title} {esc.loc} {esc.locRef} · {esc.minutesWaiting}min
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ================= Bannière de notification flottante — verre violet ================= */}
      {notification && (
        <div className="fixed left-1/2 top-16 z-50 w-[min(92vw,560px)] -translate-x-1/2">
          <div className="flex items-center gap-3 rounded-2xl border border-[#A855F7]/30 bg-[#1A0B2E]/90 px-4 py-3 shadow-xl shadow-[#A855F7]/25 backdrop-blur-xl">
            <BellRing className="size-6 shrink-0 text-[#C084FC]" />
            <p className="min-w-0 flex-1 text-center text-sm font-bold text-white">
              {notification}
            </p>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED]">
              <BellRing className="size-4 animate-pulse text-white" />
            </span>
          </div>
        </div>
      )}

      {/* ================= Header — hero glassmorphique violet (dashboard) ================= */}
      <header className="px-3 pt-4 sm:px-6">
        <section className="relative overflow-hidden rounded-2xl border border-[#A855F7]/15 bg-[#1A0B2E]/80 p-5 backdrop-blur-xl sm:p-6">
          {/* Décor : blobs gradient comme le hero du dashboard */}
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-gradient-to-br from-[#A855F7]/40 via-[#7C3AED]/20 to-transparent blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-gradient-to-tr from-[#EC4899]/30 to-transparent blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {/* Gauche : médaillon circulaire + titre serif */}
            <div className="flex items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-white shadow-lg shadow-[#A855F7]/30 ring-2 ring-white/10 sm:size-16">
                <LayoutDashboard className="size-6 sm:size-7" />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-xl font-bold leading-tight text-white sm:text-2xl" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                  Supervision Hôtelière
                </h1>
                <p className="mt-1 text-xs text-white/70 sm:text-sm">HotelHub · Wallboard Admin — Réception</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#06B6D4] sm:text-[11px]">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#06B6D4] opacity-75" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-[#06B6D4]" />
                  </span>
                  Système actif · mise à jour toutes les 5 s
                </p>
              </div>
            </div>
            {/* Droite : horloge + contrôles */}
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <div className="text-left sm:text-right">
                <p className="text-xl font-extrabold tabular-nums leading-tight text-white sm:text-3xl">{clock ? clock.toLocaleTimeString('fr-FR') : '--:--:--'}</p>
                <p className="text-[10px] font-semibold text-white/60">
                  {clock ? clock.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : ''}
                </p>
              </div>
              <button
                onClick={toggleFullscreen}
                className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 transition hover:border-[#A855F7]/30 hover:bg-[#A855F7]/10 hover:text-white"
                title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
              >
                {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
              </button>
              {/* Mode sombre / clair */}
              <button
                onClick={toggleTheme}
                className={cn(
                  'flex size-10 items-center justify-center rounded-xl border transition',
                  dark ? 'border-[#EAB308]/40 bg-[#EAB308]/20 text-[#FACC15] hover:bg-[#EAB308]/30' : 'border-white/10 bg-white/5 text-white/70 hover:border-[#EAB308]/30 hover:bg-[#EAB308]/10 hover:text-[#FACC15]',
                )}
                title={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              >
                {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
              </button>
              <button
                onClick={toggleSound}
                className={cn(
                  'flex size-10 items-center justify-center rounded-xl border transition',
                  soundOn ? 'border-[#A855F7]/40 bg-[#7C3AED] text-white' : 'border-white/10 bg-white/5 text-white/70 hover:border-[#A855F7]/30 hover:bg-[#A855F7]/10 hover:text-white',
                )}
                title={soundOn ? 'Désactiver le son' : 'Activer le son'}
                aria-label={soundOn ? 'Désactiver le son' : 'Activer le son'}
              >
                {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
              </button>
            </div>
          </div>
        </section>
      </header>

      {/* ================= Bandeau KPI — cartes modules (verre violet) ================= */}
      <div className="px-3 pt-5 sm:px-6">
        <div className="mx-auto grid max-w-[1600px] grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <KpiCard icon={UtensilsCrossed} color={COLOR_CORAIL} label="Commandes" value={data?.pendingOrders ?? 0} sub="en attente" />
          <KpiCard icon={UtensilsCrossed} color={COLOR_AMBER} label="Préparation" value={data?.preparingOrders ?? 0} sub="en cuisine" />
          <KpiCard icon={Bell} color={COLOR_VIOLET} label="Demandes" value={data?.activeRequests ?? 0} sub="actives" blink />
          <KpiCard icon={BellRing} color={COLOR_TURQUOISE} label="Notifications" value={data?.newAlerts ?? 0} sub="non traitées" blink fast />
          <KpiCard icon={AlertTriangle} color={COLOR_RED} label="Incidents" value={data?.unresolvedIncidents ?? 0} sub="non résolus" blink fast />
          <KpiCard icon={MessageCircle} color={COLOR_PINK} label="Conciergerie" value={data?.unreadConciergeMessages ?? 0} sub="non lus" />
          <KpiCard icon={CalendarCheck} color={COLOR_EMERALD} label="Réservations" value={data?.pendingBookings ?? 0} sub="à confirmer" />
          <KpiCard icon={Star} color={COLOR_GOLD} label="Satisfaction" value={data?.todayStats?.avgStars ?? '—'} sub={`${data?.todayStats?.feedbacksToday ?? 0} avis`} />
        </div>
      </div>

      {/* ================= Grille principale ================= */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-4 p-3 sm:gap-5 sm:p-6 lg:grid-cols-2">
        {/* ---------- Colonne gauche ---------- */}
        <div className="space-y-4">
          {/* Notifications client (appels serveur / barman / réception / urgence) */}
          <SectionCard dark={dark} highlight={!!data && (data.newAlerts ?? 0) > 0}>
            <SectionHead dark={dark} icon={BellRing} color={COLOR_TURQUOISE} label="Notifications client" count={data?.newAlerts ?? 0} />
            <div className="space-y-2">
              {(data?.recentAlerts ?? []).slice(0, 8).map((a) => {
                const info = ALERT_TYPE_INFO[a.type] ?? { label: a.type, color: '#999' }
                const isNew = a.status === 'new'
                return (
                  <ActivityRow key={a.id} dark={dark} highlight={isNew}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: info.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('flex flex-wrap items-center gap-2 truncate text-xs font-extrabold uppercase tracking-wide', dark ? 'text-white' : 'text-[#1D2B64]')}>
                        {info.label} · {LOC_LABELS[a.loc ?? ''] ?? a.loc} {a.locRef}
                        {isNew && (
                          <span className="animate-pulse rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-black tracking-widest text-white">
                            NOUVEAU
                          </span>
                        )}
                      </p>
                      <p className={cn('text-[10px] font-semibold', dark ? 'text-white/50' : 'text-[#8A94B8]')}>{a.guestName ?? 'Client'} · {timeAgo(a.createdAt)}</p>
                    </div>
                    {isNew ? (
                      <button
                        onClick={() => ackAlert(a.id)}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-widest text-white shadow-sm shadow-[#7C3AED]/40 transition-transform hover:scale-[1.04]"
                        title="Marquer comme pris en charge"
                      >
                        <Check className="size-3.5" strokeWidth={3} /> Vu
                      </button>
                    ) : (
                      <Check className="size-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden />
                    )}
                  </ActivityRow>
                )
              })}
              {(data?.recentAlerts ?? []).length === 0 && <EmptyState dark={dark} text="Aucune notification client" />}
            </div>
          </SectionCard>

          {/* Commandes */}
          <SectionCard dark={dark}>
            <SectionHead dark={dark} icon={UtensilsCrossed} color={COLOR_CORAIL} label="Commandes récentes" />
            <div className="space-y-2">
              {(data?.recentOrders ?? []).slice(0, 8).map((o) => {
                const st = ORDER_STATUS[o.status] ?? { label: o.status, color: '#999' }
                return (
                  <ActivityRow key={o.id} dark={dark} highlight={o.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-xs font-extrabold uppercase tracking-wide', dark ? 'text-white' : 'text-[#1D2B64]')}>
                        {o.orderRef} · {LOC_LABELS[o.loc] ?? o.loc} {o.locRef}
                      </p>
                      <p className={cn('truncate text-[10px] font-semibold tabular-nums', dark ? 'text-white/50' : 'text-[#8A94B8]')}>
                        {o.guestName ?? '—'} · {timeAgo(o.createdAt)} · {formatDateTime(o.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                    <span className={cn('w-24 shrink-0 text-right text-xs font-black tabular-nums', dark ? 'text-white' : 'text-[#1D2B64]')}>{formatFCFA(o.total)}</span>
                    <button
                      onClick={() => deleteWallOrder(o.id)}
                      title="Supprimer définitivement cette commande"
                      aria-label="Supprimer cette commande"
                      className="shrink-0 rounded-lg p-1.5 text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </ActivityRow>
                )
              })}
              {(data?.recentOrders ?? []).length === 0 && <EmptyState dark={dark} text="Aucune commande" />}
            </div>
          </SectionCard>

          {/* Demandes de service */}
          <SectionCard dark={dark}>
            <SectionHead dark={dark} icon={Bell} color={COLOR_VIOLET} label="Demandes de service" />
            <div className="space-y-2">
              {(data?.recentRequests ?? []).slice(0, 6).map((r) => {
                const st = REQUEST_STATUS[r.status] ?? { label: r.status, color: '#999' }
                return (
                  <ActivityRow key={r.id} dark={dark} highlight={r.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-xs font-extrabold uppercase tracking-wide', dark ? 'text-white' : 'text-[#1D2B64]')}>{r.requestRef} · {REQUEST_TYPE_LABELS[r.type] ?? r.type}</p>
                      <p className={cn('truncate text-[10px] font-semibold tabular-nums', dark ? 'text-white/50' : 'text-[#8A94B8]')}>
                        {r.guestName ?? '—'} · {r.details ?? '—'} · {timeAgo(r.createdAt)} · {formatDateTime(r.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                    <button
                      onClick={() => deleteWallRequest(r.id)}
                      title="Supprimer définitivement cette demande"
                      aria-label="Supprimer cette demande"
                      className="shrink-0 rounded-lg p-1.5 text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </ActivityRow>
                )
              })}
              {(data?.recentRequests ?? []).length === 0 && <EmptyState dark={dark} text="Aucune demande" />}
            </div>
          </SectionCard>
        </div>

        {/* ---------- Colonne droite ---------- */}
        <div className="space-y-4">
          {/* Signalements */}
          <SectionCard dark={dark} highlight={!!data && (data.unresolvedIncidents ?? 0) > 0}>
            <SectionHead dark={dark} icon={AlertTriangle} color={COLOR_RED} label="Signalements" count={data?.unresolvedIncidents ?? 0} />
            <div className="space-y-2">
              {(data?.recentIncidents ?? []).slice(0, 6).map((i) => {
                const st = REQUEST_STATUS[i.status] ?? { label: i.status, color: '#999' }
                return (
                  <ActivityRow key={i.id} dark={dark} highlight={i.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-xs font-extrabold uppercase tracking-wide', dark ? 'text-white' : 'text-[#1D2B64]')}>{i.incidentRef} · {INCIDENT_TYPE_LABELS[i.type] ?? i.type}</p>
                      <p className={cn('truncate text-[10px] font-semibold tabular-nums', dark ? 'text-white/50' : 'text-[#8A94B8]')}>
                        {i.description ?? '—'} · {timeAgo(i.createdAt)} · {formatDateTime(i.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                    <button
                      onClick={() => deleteWallIncident(i.id)}
                      title="Supprimer définitivement ce signalement"
                      aria-label="Supprimer ce signalement"
                      className="shrink-0 rounded-lg p-1.5 text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </ActivityRow>
                )
              })}
              {(data?.recentIncidents ?? []).length === 0 && <EmptyState dark={dark} text="Aucun incident" />}
            </div>
          </SectionCard>

          {/* Conciergerie */}
          <SectionCard dark={dark} highlight={!!data && (data.unreadConciergeMessages ?? 0) > 0}>
            <SectionHead dark={dark} icon={MessageCircle} color={COLOR_PINK} label="Conciergerie" count={data?.unreadConciergeMessages ?? 0} />
            <div className="space-y-2">
              {(data?.recentMessages ?? []).slice(0, 6).map((m) => (
                <ActivityRow key={m.id} dark={dark} highlight={!m.read}>
                  <span className={cn('size-2.5 shrink-0 rounded-full', m.read ? 'bg-[#C4B5FD]' : 'bg-[#7C3AED]')} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-xs font-bold', dark ? 'text-white' : 'text-[#1D2B64]')}>{m.message}</p>
                    <p className={cn('text-[10px] font-semibold', dark ? 'text-white/50' : 'text-[#8A94B8]')}>{m.guestName ?? 'Invité'} · {timeAgo(m.createdAt)}</p>
                  </div>
                  {!m.read && (
                    <span className="shrink-0 rounded-full bg-[#7C3AED]/25 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#C084FC]">
                      Non lu
                    </span>
                  )}
                </ActivityRow>
              ))}
              {(data?.recentMessages ?? []).length === 0 && <EmptyState dark={dark} text="Aucun message" />}
            </div>
          </SectionCard>

          {/* Réservations restaurant — passent par le wallboard (réception / maître d'hôtel) */}
          <SectionCard dark={dark} highlight={(data?.pendingBookings ?? 0) > 0}>
            <SectionHead dark={dark} icon={CalendarCheck} color={COLOR_EMERALD} label="Réservations restaurant" count={data?.pendingBookings ?? 0} />
            <div className="space-y-2">
              {(data?.recentBookings ?? []).slice(0, 6).map((b) => {
                const st = BOOKING_STATUS[b.status] ?? { label: b.status, color: '#999' }
                return (
                  <ActivityRow key={b.id} dark={dark} highlight={b.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-xs font-extrabold uppercase tracking-wide', dark ? 'text-white' : 'text-[#1D2B64]')}>
                        {b.bookingRef} · {b.guestName} · {b.partySize} couv.
                        {b.roomNumber ? ` · Ch. ${b.roomNumber}` : ''}
                      </p>
                      <p className={cn('truncate text-[10px] font-semibold', dark ? 'text-white/50' : 'text-[#8A94B8]')}>
                        {b.preferredDate} · {b.preferredTime}{b.specialRequest ? ` · ${b.specialRequest}` : ''} · {timeAgo(b.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                  </ActivityRow>
                )
              })}
              {(data?.recentBookings ?? []).length === 0 && <EmptyState dark={dark} text="Aucune réservation" />}
            </div>
          </SectionCard>

          {/* Statistiques du jour — récapitulatif */}
          <SectionCard dark={dark}>
            <SectionHead dark={dark} icon={Star} color={COLOR_GOLD} label="Aujourd'hui" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Commandes', value: data?.todayStats?.ordersToday ?? 0 },
                { label: 'Demandes', value: data?.todayStats?.requestsToday ?? 0 },
                { label: 'Incidents', value: data?.todayStats?.incidentsToday ?? 0 },
                { label: 'Avis', value: data?.todayStats?.feedbacksToday ?? 0 },
              ].map(({ label, value }) => (
                <div key={label} className={cn(
                  'flex flex-col items-center gap-1 rounded-xl px-2 py-3 ring-1',
                  dark ? 'bg-[#2A1B47] ring-[#A855F7]/25' : 'bg-[#FAF7FD] ring-[#A855F7]/15',
                )}>
                  <span className={cn('text-xl font-black tabular-nums', dark ? 'text-white' : 'text-[#1D2B64]')}>{value}</span>
                  <span className={cn('text-[9px] font-extrabold uppercase tracking-[0.18em]', dark ? 'text-white/45' : 'text-[#8A94B8]')}>{label}</span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </main>

      {/* ================= Footer — revenus du jour (verre violet) ================= */}
      <footer className="px-3 pb-5 sm:px-6">
        <div className="mx-auto max-w-[1600px] overflow-hidden rounded-2xl border border-[#A855F7]/15 bg-[#1A0B2E]/80 px-4 py-3 shadow-lg shadow-[#A855F7]/15 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-white sm:text-sm">
              Revenus du jour :
              <strong className="ml-2 text-base font-black tracking-normal text-[#C084FC] sm:text-lg">
                {formatFCFA(data?.todayStats?.revenueToday ?? 0)}
              </strong>
            </p>
            <span className="hidden h-5 w-px bg-white/20 sm:block" aria-hidden />
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">
              {data?.todayStats?.ordersToday ?? 0} commandes · {data?.todayStats?.requestsToday ?? 0} demandes · {data?.todayStats?.incidentsToday ?? 0} incidents
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
