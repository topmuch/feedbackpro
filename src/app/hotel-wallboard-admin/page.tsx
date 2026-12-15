// ============================================================
// Page /hotel-wallboard-admin — Écran TV Admin/Réception
// ------------------------------------------------------------
// Redesign « signalétique aéroportuaire » : panneaux directionnels
// horizontaux (flèche + texte majuscule + carré d'icônes sombre),
// déclinés en BLEU ROYAL FeedVoice (#2F3EA8) sur fond clair — mode « jour » :
// panneaux bleu royal + carrés d'icônes navy sur fond gris-bleu très clair,
// lignes blanches à texte navy. Même signalétique, coloris lumineux.
//
// Affichage plein écran pour la réception/admin. Montre TOUTES
// les demandes en temps réel :
//   - Commandes (pending + preparing + ready)
//   - Demandes de service (housekeeping, spa, etc.)
//   - Signalements / incidents
//   - Messages conciergerie non lus
//   - Notifications client (appels serveur / barman / urgence)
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
  ArrowUp, ArrowDown, ArrowLeft, ArrowRight,
  ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight,
  ChevronRight, CalendarCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type WallOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  items: string
  total: number
  status: string
  createdAt: string
}

type WallRequest = {
  id: string
  requestRef: string
  type: string
  guestName: string | null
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

// ---------- Palette « signalétique aéroport » en bleu — mode clair ----------
const SIGN_BLUE = '#2F3EA8'      // panneau principal (≈ jaune du design)
const SIGN_BLUE_HI = '#3D4EC9'   // panneau actif / nouveau
const PAGE_BG = '#EEF1F9'        // fond de page clair (mur « blanc » du design)
const PAGE_BG_2 = '#E2E7F5'      // fond dégradé bas

const COLOR_CORAIL = '#F87171'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'
const COLOR_TURQUOISE = '#06B6D4'
const COLOR_RED = '#DC2626'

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
  room: 'Chambre', restaurant: 'Table', pool: 'Piscine', bar: 'Bar',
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

function formatFCFA(n: number): string {
  return n.toLocaleString('fr-FR') + ' FCFA'
}

// ============================================================
// Briques « signalétique »
// ============================================================

/** Carré d'icônes sombre — pictogramme blanc sur noir navy (design aéroport). */
function IconSquare({ icon: Icon, className }: { icon: React.ElementType; className?: string }) {
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-white/15', className)}>
      <Icon className="size-5 text-white" strokeWidth={2.4} />
    </span>
  )
}

/** Grand panneau directionnel — en-tête de section (flèche + label majuscule + carré). */
function SignPanel({
  arrow: Arrow, icon: Icon, label, count, alert,
}: {
  arrow: React.ElementType | null
  icon: React.ElementType
  label: string
  count?: number
  alert?: boolean
}) {
  return (
    <div className={cn(
      'flex items-center gap-3 rounded-lg px-3 py-2.5 shadow-[0_3px_0_rgba(19,28,78,0.22)] ring-1 ring-[#131C4E]/20',
      alert ? 'bg-[#3D4EC9]' : 'bg-[#2F3EA8]',
    )}>
      {Arrow && <Arrow className="size-6 shrink-0 text-white" strokeWidth={3} aria-hidden />}
      <div className="min-w-0 flex-1 text-center">
        <span className="text-sm font-extrabold uppercase tracking-[0.18em] text-white sm:text-base">{label}</span>
      </div>
      {typeof count === 'number' && count > 0 && (
        <span className={cn(
          'mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-black text-white',
          alert ? 'animate-pulse bg-[#F59E0B]' : 'bg-[#0A0F2E] ring-1 ring-white/20',
        )}>
          {count}
        </span>
      )}
      <IconSquare icon={Icon} />
    </div>
  )
}

/** Tuile KPI — panneau directionnel compact (compteur dans le carré sombre). */
function SignKPI({
  arrow: Arrow, icon: Icon, label, value, sub,
}: {
  arrow: React.ElementType
  icon: React.ElementType
  label: string
  value: string | number
  sub: string
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg bg-[#2F3EA8] px-1 py-1.5 shadow-[0_3px_0_rgba(19,28,78,0.22)] ring-1 ring-[#131C4E]/20 sm:flex-row sm:items-center sm:gap-2 sm:px-2.5 sm:py-2">
      {Arrow && <Arrow className="hidden size-5 shrink-0 text-white lg:block" strokeWidth={3} aria-hidden />}
      <div className="min-w-0 text-center sm:flex-1 sm:text-center">
        <p className="truncate text-[8px] font-extrabold uppercase tracking-[0.04em] text-white sm:text-[11px] sm:tracking-[0.08em]">{label}</p>
        <p className="hidden truncate text-[8px] font-semibold uppercase tracking-wider text-white/55 sm:block">{sub}</p>
      </div>
      <span className="flex size-7 shrink-0 flex-col items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-white/15 sm:size-9">
        <Icon className="hidden size-3 text-white/60 sm:block" strokeWidth={2.5} aria-hidden />
        <span className="text-xs font-black leading-none text-white sm:text-sm">{value}</span>
      </span>
    </div>
  )
}

/** Ligne d'activité — barre de signalétique secondaire. */
function SignRow({
  children, highlight,
}: {
  children: React.ReactNode
  highlight?: boolean
}) {
  return (
    <div className={cn(
      'flex items-center gap-3 rounded-md px-3 py-2 shadow-[0_2px_0_rgba(19,28,78,0.08)] ring-1',
      highlight ? 'bg-[#FFFBEB] ring-2 ring-[#F59E0B]' : 'bg-white ring-[#2F3EA8]/15',
    )}>
      {children}
    </div>
  )
}

/** État vide — flèche + message discret, façon « volet sans trafic ». */
function SignEmpty({ text }: { text: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-[#2F3EA8]/25 px-3 py-4">
      <ChevronRight className="size-4 text-[#2F3EA8]/35" aria-hidden />
      <p className="text-[11px] font-bold uppercase tracking-widest text-[#2F3EA8]/55">{text}</p>
      <ChevronRight className="size-4 text-[#2F3EA8]/35" aria-hidden />
    </div>
  )
}

// ============================================================
// Écran principal
// ============================================================

export default function HotelWallboardAdmin() {
  const [data, setData] = useState<WallboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [clock, setClock] = useState(new Date())
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_admin_sound') === '1' } catch { return false }
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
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
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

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

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#EEF1F9]">
        <div className="flex items-center gap-3 rounded-lg bg-[#2F3EA8] px-6 py-3 shadow-[0_3px_0_rgba(19,28,78,0.22)] ring-1 ring-[#131C4E]/20">
          <ArrowRight className="size-6 text-white" strokeWidth={3} />
          <span className="text-sm font-extrabold uppercase tracking-[0.2em] text-white">Chargement du wallboard</span>
          <span className="flex size-9 items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-white/15">
            <Loader2 className="size-5 animate-spin text-white" />
          </span>
        </div>
      </div>
    )
  }

  return (
    // dash-rounded : globals.css force --radius-* à 0px (thème dashboards) ;
    // ce wrapper restaure les arrondis des panneaux signalétiques.
    <div className="dash-rounded flex min-h-screen flex-col text-[#1D2B64]"
      style={{ background: `linear-gradient(180deg, ${PAGE_BG} 0%, ${PAGE_BG_2} 100%)` }}>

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

      {/* Bannière de notification flottante — panneau directionnel « NEW » */}
      {notification && (
        <div className="fixed left-1/2 top-16 z-50 w-[min(92vw,560px)] -translate-x-1/2">
          <div className="flex items-center gap-3 rounded-lg bg-[#3D4EC9] px-4 py-3 shadow-[0_10px_30px_rgba(19,28,78,0.35)] ring-2 ring-[#F59E0B]">
            <ArrowUpRight className="size-6 shrink-0 text-white" strokeWidth={3} aria-hidden />
            <p className="min-w-0 flex-1 truncate text-center text-sm font-extrabold uppercase tracking-wider text-white">
              {notification}
            </p>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-white/15">
              <BellRing className="size-5 animate-pulse text-[#F59E0B]" strokeWidth={2.4} />
            </span>
          </div>
        </div>
      )}

      {/* ================= Header ================= */}
      <header className="border-b border-[#131C4E]/10 bg-white/85 px-3 py-2 backdrop-blur sm:px-6 sm:py-3">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {/* Panneau-titre façon « DEPARTURES » */}
            <div className="flex min-w-0 items-center gap-2 rounded-lg bg-[#2F3EA8] px-2 py-1.5 shadow-[0_3px_0_rgba(19,28,78,0.22)] ring-1 ring-[#131C4E]/20 sm:px-3 sm:py-2 sm:gap-3">
              <ArrowUpRight className="size-5 shrink-0 text-white sm:size-7" strokeWidth={3} aria-hidden />
              <div className="min-w-0 text-center">
                <h1 className="truncate text-xs font-extrabold uppercase tracking-[0.12em] text-white sm:text-lg sm:tracking-[0.18em]">
                  Supervision Hôtelière
                </h1>
                <p className="truncate text-[8px] font-bold uppercase tracking-[0.2em] text-white/60 sm:text-[10px] sm:tracking-[0.25em]">
                  HotelHub · Wallboard Admin
                </p>
              </div>
              <IconSquare icon={LayoutDashboard} className="hidden sm:flex size-11" />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="text-right">
              <p className="text-lg font-black tabular-nums tracking-wider text-[#1D2B64] sm:text-3xl">{clock.toLocaleTimeString('fr-FR')}</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#1D2B64]/55 sm:text-[10px] sm:tracking-[0.2em]">
                {clock.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
              </p>
            </div>
            {/* Boutons = carrés d'icônes sombres, cohérents avec la signalétique */}
            <button
              onClick={toggleFullscreen}
              className="flex size-10 items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-[#131C4E]/15 transition-colors hover:bg-[#2F3EA8]"
              title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
              aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            >
              {isFullscreen ? <Minimize className="size-5 text-white" /> : <Maximize className="size-5 text-white" />}
            </button>
            <button
              onClick={toggleSound}
              className={cn(
                'flex size-10 items-center justify-center rounded-md ring-1 transition-colors',
                soundOn ? 'bg-[#2F3EA8] ring-[#131C4E]/20' : 'bg-[#0A0F2E] ring-[#131C4E]/15 hover:bg-[#2F3EA8]',
              )}
              title={soundOn ? 'Désactiver le son' : 'Activer le son'}
              aria-label={soundOn ? 'Désactiver le son' : 'Activer le son'}
            >
              {soundOn ? <Volume2 className="size-5 text-white" /> : <VolumeX className="size-5 text-white" />}
            </button>
          </div>
        </div>
      </header>

      {/* ================= Bandeau KPI — panneaux directionnels ================= */}
      <div className="border-b border-[#131C4E]/10 bg-white/55 px-2 py-2 sm:px-6 sm:py-3">
        <div className="mx-auto grid max-w-[1600px] grid-cols-4 gap-1.5 sm:gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          <SignKPI arrow={ArrowUp} icon={UtensilsCrossed} label="Commandes" value={data?.pendingOrders ?? 0} sub="en attente" />
          <SignKPI arrow={ArrowDownRight} icon={UtensilsCrossed} label="Préparation" value={data?.preparingOrders ?? 0} sub="en cuisine" />
          <SignKPI arrow={ArrowRight} icon={Bell} label="Demandes" value={data?.activeRequests ?? 0} sub="actives" />
          <SignKPI arrow={ArrowUpRight} icon={BellRing} label="Notifications" value={data?.newAlerts ?? 0} sub="non traitées" />
          <SignKPI arrow={ArrowDownLeft} icon={AlertTriangle} label="Incidents" value={data?.unresolvedIncidents ?? 0} sub="non résolus" />
          <SignKPI arrow={null} icon={MessageCircle} label="Conciergerie" value={data?.unreadConciergeMessages ?? 0} sub="non lus" />
          <SignKPI arrow={ArrowUpLeft} icon={CalendarCheck} label="Réservations" value={data?.pendingBookings ?? 0} sub="à confirmer" />
          <SignKPI arrow={ArrowUpLeft} icon={Star} label="Satisfaction" value={data?.todayStats?.avgStars ?? '—'} sub={`${data?.todayStats?.feedbacksToday ?? 0} avis`} />
        </div>
      </div>

      {/* ================= Grille principale ================= */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-3 p-2 sm:gap-5 sm:p-6 lg:grid-cols-2">
        {/* ---------- Colonne gauche ---------- */}
        <div className="space-y-5">
          {/* Notifications client (appels serveur / barman / réception / urgence) */}
          <section className={cn(
            'space-y-2.5 rounded-xl p-3 ring-1',
            data && (data.newAlerts ?? 0) > 0 ? 'bg-[#F59E0B]/10 ring-2 ring-[#F59E0B]/60' : 'bg-white ring-[#131C4E]/10',
          )}>
            <SignPanel
              arrow={ArrowUpRight}
              icon={BellRing}
              label="Notifications client"
              count={data?.newAlerts ?? 0}
              alert={!!data && (data.newAlerts ?? 0) > 0}
            />
            <div className="space-y-2">
              {(data?.recentAlerts ?? []).slice(0, 8).map((a) => {
                const info = ALERT_TYPE_INFO[a.type] ?? { label: a.type, color: '#999' }
                const isNew = a.status === 'new'
                return (
                  <SignRow key={a.id} highlight={isNew}>
                    <span className="size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10" style={{ backgroundColor: info.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 truncate text-xs font-extrabold uppercase tracking-wide text-[#1D2B64]">
                        {info.label} · {LOC_LABELS[a.loc ?? ''] ?? a.loc} {a.locRef}
                        {isNew && (
                          <span className="animate-pulse rounded-sm bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-black tracking-widest text-white">
                            NOUVEAU
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] font-semibold text-[#1D2B64]/60">{a.guestName ?? 'Client'} · {timeAgo(a.createdAt)}</p>
                    </div>
                    {isNew ? (
                      <button
                        onClick={() => ackAlert(a.id)}
                        className="flex shrink-0 items-center gap-1 rounded-md bg-[#131C4E] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-widest text-white shadow-[0_2px_0_rgba(19,28,78,0.35)] transition-transform hover:scale-[1.04]"
                        title="Marquer comme pris en charge"
                      >
                        <Check className="size-3.5" strokeWidth={3} /> Vu
                      </button>
                    ) : (
                      <Check className="size-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden />
                    )}
                  </SignRow>
                )
              })}
              {(data?.recentAlerts ?? []).length === 0 && <SignEmpty text="Aucune notification client" />}
            </div>
          </section>

          {/* Commandes */}
          <section className="space-y-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#131C4E]/10">
            <SignPanel arrow={ArrowRight} icon={UtensilsCrossed} label="Commandes récentes" />
            <div className="space-y-2">
              {(data?.recentOrders ?? []).slice(0, 8).map((o) => {
                const st = ORDER_STATUS[o.status] ?? { label: o.status, color: '#999' }
                return (
                  <SignRow key={o.id} highlight={o.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold uppercase tracking-wide text-[#1D2B64]">
                        {o.orderRef} · {LOC_LABELS[o.loc] ?? o.loc} {o.locRef}
                      </p>
                      <p className="truncate text-[10px] font-semibold text-[#1D2B64]/60">{o.guestName ?? '—'} · {timeAgo(o.createdAt)}</p>
                    </div>
                    <span className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                    <span className="w-24 shrink-0 text-right text-xs font-black tabular-nums text-[#1D2B64]">{formatFCFA(o.total)}</span>
                  </SignRow>
                )
              })}
              {(data?.recentOrders ?? []).length === 0 && <SignEmpty text="Aucune commande" />}
            </div>
          </section>

          {/* Demandes de service */}
          <section className="space-y-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#131C4E]/10">
            <SignPanel arrow={ArrowDownRight} icon={Bell} label="Demandes de service" />
            <div className="space-y-2">
              {(data?.recentRequests ?? []).slice(0, 6).map((r) => {
                const st = REQUEST_STATUS[r.status] ?? { label: r.status, color: '#999' }
                return (
                  <SignRow key={r.id} highlight={r.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold uppercase tracking-wide text-[#1D2B64]">{r.requestRef} · {REQUEST_TYPE_LABELS[r.type] ?? r.type}</p>
                      <p className="truncate text-[10px] font-semibold text-[#1D2B64]/60">{r.guestName ?? '—'} · {r.details ?? '—'} · {timeAgo(r.createdAt)}</p>
                    </div>
                    <span className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                  </SignRow>
                )
              })}
              {(data?.recentRequests ?? []).length === 0 && <SignEmpty text="Aucune demande" />}
            </div>
          </section>
        </div>

        {/* ---------- Colonne droite ---------- */}
        <div className="space-y-5">
          {/* Signalements */}
          <section className="space-y-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#131C4E]/10">
            <SignPanel arrow={ArrowDownLeft} icon={AlertTriangle} label="Signalements" count={data?.unresolvedIncidents ?? 0} alert={!!data && (data.unresolvedIncidents ?? 0) > 0} />
            <div className="space-y-2">
              {(data?.recentIncidents ?? []).slice(0, 6).map((i) => {
                const st = REQUEST_STATUS[i.status] ?? { label: i.status, color: '#999' }
                return (
                  <SignRow key={i.id} highlight={i.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold uppercase tracking-wide text-[#1D2B64]">{i.incidentRef} · {INCIDENT_TYPE_LABELS[i.type] ?? i.type}</p>
                      <p className="truncate text-[10px] font-semibold text-[#1D2B64]/60">{i.description ?? '—'} · {timeAgo(i.createdAt)}</p>
                    </div>
                    <span className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                  </SignRow>
                )
              })}
              {(data?.recentIncidents ?? []).length === 0 && <SignEmpty text="Aucun incident" />}
            </div>
          </section>

          {/* Conciergerie */}
          <section className="space-y-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#131C4E]/10">
            <SignPanel arrow={null} icon={MessageCircle} label="Conciergerie" count={data?.unreadConciergeMessages ?? 0} alert={!!data && (data.unreadConciergeMessages ?? 0) > 0} />
            <div className="space-y-2">
              {(data?.recentMessages ?? []).slice(0, 6).map((m) => (
                <SignRow key={m.id} highlight={!m.read}>
                  <span className={cn('size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10', m.read ? 'bg-[#131C4E]/25' : 'bg-[#06B6D4]')} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1D2B64]">{m.message}</p>
                    <p className="text-[10px] font-semibold text-[#1D2B64]/60">{m.guestName ?? 'Invité'} · {timeAgo(m.createdAt)}</p>
                  </div>
                  {!m.read && (
                    <span className="shrink-0 rounded-sm bg-[#06B6D4]/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E7490]">
                      Non lu
                    </span>
                  )}
                </SignRow>
              ))}
              {(data?.recentMessages ?? []).length === 0 && <SignEmpty text="Aucun message" />}
            </div>
          </section>

          {/* Réservations restaurant — passent par le wallboard (réception / maître d'hôtel) */}
          <section className={cn(
            'space-y-2.5 rounded-xl p-3 ring-1',
            (data?.pendingBookings ?? 0) > 0 ? 'bg-[#F59E0B]/10 ring-2 ring-[#F59E0B]/60' : 'bg-white ring-[#131C4E]/10',
          )}>
            <SignPanel
              arrow={ArrowDown}
              icon={CalendarCheck}
              label="Réservations restaurant"
              count={data?.pendingBookings ?? 0}
              alert={(data?.pendingBookings ?? 0) > 0}
            />
            <div className="space-y-2">
              {(data?.recentBookings ?? []).slice(0, 6).map((b) => {
                const st = BOOKING_STATUS[b.status] ?? { label: b.status, color: '#999' }
                return (
                  <SignRow key={b.id} highlight={b.status === 'pending'}>
                    <span className="size-2.5 shrink-0 rounded-full ring-2 ring-[#131C4E]/10" style={{ backgroundColor: st.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold uppercase tracking-wide text-[#1D2B64]">
                        {b.bookingRef} · {b.guestName} · {b.partySize} couv.
                        {b.roomNumber ? ` · Ch. ${b.roomNumber}` : ''}
                      </p>
                      <p className="truncate text-[10px] font-semibold text-[#1D2B64]/60">
                        {b.preferredDate} · {b.preferredTime}{b.specialRequest ? ` · ${b.specialRequest}` : ''} · {timeAgo(b.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ color: ON_LIGHT[st.color] ?? st.color, backgroundColor: `${st.color}1f` }}>
                      {st.label}
                    </span>
                  </SignRow>
                )
              })}
              {(data?.recentBookings ?? []).length === 0 && <SignEmpty text="Aucune réservation" />}
            </div>
          </section>

          {/* Statistiques du jour — panneau récapitulatif */}
          <section className="space-y-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-[#131C4E]/10">
            <SignPanel arrow={ArrowDown} icon={Star} label="Aujourd'hui" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Commandes', value: data?.todayStats?.ordersToday ?? 0, arrow: ArrowUp },
                { label: 'Demandes', value: data?.todayStats?.requestsToday ?? 0, arrow: ArrowRight },
                { label: 'Incidents', value: data?.todayStats?.incidentsToday ?? 0, arrow: ArrowDownLeft },
                { label: 'Avis', value: data?.todayStats?.feedbacksToday ?? 0, arrow: ArrowUpRight },
              ].map(({ label, value, arrow: Arrow }) => (
                <div key={label} className="flex flex-col items-center gap-1 rounded-md bg-[#EEF1FA] px-2 py-3 ring-1 ring-[#2F3EA8]/15">
                  <Arrow className="size-4 text-[#2F3EA8]" strokeWidth={3} aria-hidden />
                  <span className="text-xl font-black tabular-nums text-[#1D2B64]">{value}</span>
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#1D2B64]/55">{label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* ================= Footer — panneau « revenus » ================= */}
      <footer className="border-t border-[#131C4E]/10 bg-white/85 px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-[1600px]">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-[#2F3EA8] px-4 py-2.5 shadow-[0_3px_0_rgba(19,28,78,0.22)] ring-1 ring-[#131C4E]/20">
            <ArrowRight className="size-5 shrink-0 text-white" strokeWidth={3} aria-hidden />
            <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-white sm:text-sm">
              Revenus du jour :
              <strong className="ml-2 text-base font-black tracking-normal text-white sm:text-lg">
                {formatFCFA(data?.todayStats?.revenueToday ?? 0)}
              </strong>
            </p>
            <span className="hidden h-5 w-px bg-white/25 sm:block" aria-hidden />
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">
              {data?.todayStats?.ordersToday ?? 0} commandes · {data?.todayStats?.requestsToday ?? 0} demandes · {data?.todayStats?.incidentsToday ?? 0} incidents
            </p>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#0A0F2E] ring-1 ring-white/15">
              <ArrowDown className="size-4 text-white" strokeWidth={3} aria-hidden />
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
