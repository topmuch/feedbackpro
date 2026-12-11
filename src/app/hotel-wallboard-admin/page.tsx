// ============================================================
// Page /hotel-wallboard-admin — Écran TV Admin/Réception
// ------------------------------------------------------------
// Affichage plein écran pour la réception/admin. Montre TOUTES
// les demandes en temps réel :
//   - Commandes (pending + preparing + ready)
//   - Demandes de service (housekeeping, spa, etc.)
//   - Signalements / incidents
//   - Messages conciergerie non lus
//
// Polling /api/hotel/wallboard toutes les 5s.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Volume2, VolumeX, Clock, Loader2, LayoutDashboard,
  UtensilsCrossed, Bell, AlertTriangle, MessageCircle, Star,
  Maximize, Minimize, BellRing, Check,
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

type WallboardData = {
  pendingOrders: number
  preparingOrders: number
  readyOrders: number
  activeRequests: number
  unresolvedIncidents: number
  unreadConciergeMessages: number
  newAlerts: number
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
}

const COLOR_CORAIL = '#F87171'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'
const COLOR_TURQUOISE = '#06B6D4'
const COLOR_RED = '#DC2626'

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

function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return "à l'instant"
  if (mins < 60) return `${mins}min`
  return `${Math.floor(mins / 60)}h${(mins % 60).toString().padStart(2, '0')}`
}

function formatFCFA(n: number): string {
  return n.toLocaleString('fr-FR') + ' FCFA'
}

export default function HotelWallboardAdmin() {
  const [data, setData] = useState<WallboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [clock, setClock] = useState(new Date())
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_admin_sound') === '1' } catch { return false }
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const seenOrderIdsRef = useRef<Set<string>>(new Set())
  const seenRequestIdsRef = useRef<Set<string>>(new Set())
  const seenIncidentIdsRef = useRef<Set<string>>(new Set())
  const seenMessageIdsRef = useRef<Set<string>>(new Set())
  const seenAlertIdsRef = useRef<Set<string>>(new Set())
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
        if (!firstPollRef.current) {
          const newOrders = orders.filter((o) => !seenOrderIdsRef.current.has(o.id))
          const newRequests = reqs.filter((r) => !seenRequestIdsRef.current.has(r.id))
          const newIncidents = incs.filter((i) => !seenIncidentIdsRef.current.has(i.id))
          const newMessages = msgs.filter((m) => !seenMessageIdsRef.current.has(m.id))
          const newAlerts = alerts.filter((a) => !seenAlertIdsRef.current.has(a.id))
          if (newOrders.length > 0) {
            playDing()
            announce(`Nouvelle commande ${newOrders[0].orderRef}.`)
          }
          if (newRequests.length > 0) {
            playDing()
            announce(`Nouvelle demande ${newRequests[0].type}.`)
          }
          if (newIncidents.length > 0) {
            playDing()
            announce(`Nouveau signalement ${newIncidents[0].type}.`)
          }
          if (newMessages.length > 0) {
            playDing()
            announce('Nouveau message conciergerie.')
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
        setData(json.data)
      }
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
      <div className="flex min-h-screen items-center justify-center bg-[#064e3b]">
        <Loader2 className="size-10 animate-spin text-[#06B6D4]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#064e3b] text-white">
      {/* Bannière de notification flottante */}
      {notification && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-[#06B6D4] px-6 py-2 text-sm font-bold text-white shadow-lg">
          🔔 {notification}
        </div>
      )}
      {/* Header */}
      <header className="flex items-center justify-between border-b border-white/10 px-6 py-3">
        <div className="flex items-center gap-3">
          <LayoutDashboard className="size-8 text-[#06B6D4]" />
          <div>
            <h1 className="text-xl font-bold">Centre de Supervision Hôtelière</h1>
            <p className="text-xs text-white/50">HotelHub · Wallboard Admin</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-2xl font-bold tabular-nums">{clock.toLocaleTimeString('fr-FR')}</p>
            <p className="text-xs text-white/50">{clock.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
          </div>
          <button onClick={toggleFullscreen} className="flex size-10 items-center justify-center rounded-lg bg-white/10" title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}>
            {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
          <button onClick={toggleSound} className="flex size-10 items-center justify-center rounded-lg bg-white/10" title={soundOn ? 'Désactiver le son' : 'Activer le son'}>
            {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
        </div>
      </header>

      {/* KPI bar */}
      <div className="grid grid-cols-4 gap-3 border-b border-white/10 px-6 py-3 sm:grid-cols-7">
        <KPI icon={UtensilsCrossed} label="Commandes" value={data?.pendingOrders ?? 0} sub="en attente" color={COLOR_CORAIL} />
        <KPI icon={UtensilsCrossed} label="Préparation" value={data?.preparingOrders ?? 0} sub="en cuisine" color={COLOR_AMBER} />
        <KPI icon={Bell} label="Demandes" value={data?.activeRequests ?? 0} sub="actives" color={COLOR_TURQUOISE} />
        <KPI icon={BellRing} label="Notifications" value={data?.newAlerts ?? 0} sub="non traitées" color={COLOR_AMBER} />
        <KPI icon={AlertTriangle} label="Incidents" value={data?.unresolvedIncidents ?? 0} sub="non résolus" color={COLOR_RED} />
        <KPI icon={MessageCircle} label="Conciergerie" value={data?.unreadConciergeMessages ?? 0} sub="non lus" color={COLOR_AMBER} />
        <KPI icon={Star} label="Satisfaction" value={data?.todayStats?.avgStars ?? '—'} sub={`${data?.todayStats?.feedbacksToday ?? 0} avis`} color={COLOR_GREEN} />
      </div>

      {/* Main grid */}
      <main className="grid gap-4 p-6 lg:grid-cols-2">
        {/* Left: Alerts + Orders */}
        <div className="space-y-4">
          {/* Notifications client (appels serveur / barman / réception / urgence) */}
          <section className={cn(data && (data.newAlerts ?? 0) > 0 ? 'rounded-2xl bg-[#F59E0B]/15 p-4 ring-1 ring-[#F59E0B]/50' : 'rounded-2xl bg-white/5 p-4')}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#F59E0B]">
              <BellRing className="size-4" /> Notifications client
              {data && (data.newAlerts ?? 0) > 0 && (
                <span className="ml-1 animate-pulse rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-bold text-white">
                  {data.newAlerts} nouvelle(s)
                </span>
              )}
            </h2>
            <div className="space-y-2">
              {(data?.recentAlerts ?? []).slice(0, 8).map((a) => {
                const info = ALERT_TYPE_INFO[a.type] ?? { label: a.type, color: '#999' }
                return (
                  <div key={a.id} className={`flex items-center gap-3 rounded-lg px-3 py-2 ${a.status === 'new' ? 'bg-[#F59E0B]/20' : 'bg-white/5'}`}>
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: info.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">
                        {info.label} · {LOC_LABELS[a.loc ?? ''] ?? a.loc} {a.locRef}
                        {a.status === 'new' && <span className="ml-2 rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-bold text-white">NOUVEAU</span>}
                      </p>
                      <p className="text-[10px] text-white/50">{a.guestName ?? 'Client'} · {timeAgo(a.createdAt)}</p>
                    </div>
                    {a.status === 'new' && (
                      <button
                        onClick={() => ackAlert(a.id)}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-[#F59E0B] px-2 py-1 text-[10px] font-bold text-white"
                        title="Marquer comme pris en charge"
                      >
                        <Check className="size-3" /> Vu
                      </button>
                    )}
                  </div>
                )
              })}
              {(data?.recentAlerts ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-white/30">Aucune notification client</p>
              )}
            </div>
          </section>

          {/* Orders */}
          <section className="rounded-2xl bg-white/5 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#06B6D4]">
              <UtensilsCrossed className="size-4" /> Commandes récentes
            </h2>
            <div className="space-y-2">
              {(data?.recentOrders ?? []).slice(0, 8).map((o) => {
                const st = ORDER_STATUS[o.status] ?? { label: o.status, color: '#999' }
                return (
                  <div key={o.id} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{o.orderRef} · {LOC_LABELS[o.loc] ?? o.loc} {o.locRef}</p>
                      <p className="text-[10px] text-white/50">{o.guestName ?? '—'} · {timeAgo(o.createdAt)}</p>
                    </div>
                    <span className="text-xs font-bold" style={{ color: st.color }}>{st.label}</span>
                    <span className="text-xs font-bold text-white/70">{formatFCFA(o.total)}</span>
                  </div>
                )
              })}
              {(data?.recentOrders ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-white/30">Aucune commande</p>
              )}
            </div>
          </section>

          {/* Requests */}
          <section className="rounded-2xl bg-white/5 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#06B6D4]">
              <Bell className="size-4" /> Demandes de service
            </h2>
            <div className="space-y-2">
              {(data?.recentRequests ?? []).slice(0, 6).map((r) => {
                const st = REQUEST_STATUS[r.status] ?? { label: r.status, color: '#999' }
                return (
                  <div key={r.id} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{r.requestRef} · {r.type}</p>
                      <p className="text-[10px] text-white/50">{r.guestName ?? '—'} · {r.details ?? '—'} · {timeAgo(r.createdAt)}</p>
                    </div>
                    <span className="text-xs" style={{ color: st.color }}>{st.label}</span>
                  </div>
                )
              })}
              {(data?.recentRequests ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-white/30">Aucune demande</p>
              )}
            </div>
          </section>
        </div>

        {/* Right: Incidents + Messages */}
        <div className="space-y-4">
          {/* Incidents */}
          <section className="rounded-2xl bg-white/5 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#F87171]">
              <AlertTriangle className="size-4" /> Signalements
            </h2>
            <div className="space-y-2">
              {(data?.recentIncidents ?? []).slice(0, 6).map((i) => {
                const st = REQUEST_STATUS[i.status] ?? { label: i.status, color: '#999' }
                return (
                  <div key={i.id} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{i.incidentRef} · {i.type}</p>
                      <p className="text-[10px] text-white/50">{i.description ?? '—'} · {timeAgo(i.createdAt)}</p>
                    </div>
                    <span className="text-xs" style={{ color: st.color }}>{st.label}</span>
                  </div>
                )
              })}
              {(data?.recentIncidents ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-white/30">Aucun incident</p>
              )}
            </div>
          </section>

          {/* Messages */}
          <section className="rounded-2xl bg-white/5 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#06B6D4]">
              <MessageCircle className="size-4" /> Conciergerie
              {data && data.unreadConciergeMessages > 0 && (
                <span className="ml-1 rounded-full bg-[#F87171] px-2 py-0.5 text-[10px] font-bold text-white">
                  {data.unreadConciergeMessages} non lu(s)
                </span>
              )}
            </h2>
            <div className="space-y-2">
              {(data?.recentMessages ?? []).slice(0, 6).map((m) => (
                <div key={m.id} className={`flex items-start gap-2 rounded-lg px-3 py-2 ${m.read ? 'bg-white/5' : 'bg-[#06B6D4]/10'}`}>
                  <span className={`size-2 mt-1 shrink-0 rounded-full ${m.read ? 'bg-white/30' : 'bg-[#06B6D4]'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-white/80">{m.message}</p>
                    <p className="text-[10px] text-white/40">{m.guestName ?? 'Invité'} · {timeAgo(m.createdAt)}</p>
                  </div>
                </div>
              ))}
              {(data?.recentMessages ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-white/30">Aucun message</p>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Revenue footer */}
      <footer className="border-t border-white/10 px-6 py-3 text-center">
        <p className="text-sm text-white/60">
          Revenus du jour : <strong className="text-[#06B6D4]">{formatFCFA(data?.todayStats?.revenueToday ?? 0)}</strong>
          {' · '}
          {data?.todayStats?.ordersToday ?? 0} commandes · {data?.todayStats?.requestsToday ?? 0} demandes · {data?.todayStats?.incidentsToday ?? 0} incidents
        </p>
      </footer>
    </div>
  )
}

function KPI({ icon: Icon, label, value, sub, color }: { icon: React.ElementType; label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className="rounded-xl bg-white/5 p-3 text-center">
      <Icon className="mx-auto size-5" style={{ color }} />
      <p className="mt-1 text-2xl font-bold" style={{ color }}>{value}</p>
      <p className="text-[10px] font-semibold uppercase text-white/50">{label}</p>
      <p className="text-[9px] text-white/30">{sub}</p>
    </div>
  )
}
