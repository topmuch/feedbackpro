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
} from 'lucide-react'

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

type WallboardData = {
  pendingOrders: number
  preparingOrders: number
  readyOrders: number
  activeRequests: number
  unresolvedIncidents: number
  unreadConciergeMessages: number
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
  const seenOrderIdsRef = useRef<Set<string>>(new Set())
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

  const poll = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/wallboard', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && json.data) {
        const oldIds = seenOrderIdsRef.current
        const newOrders = (json.data.recentOrders ?? []).filter(
          (o: WallOrder) => !oldIds.has(o.id)
        )
        if (!firstPollRef.current && newOrders.length > 0) {
          playDing()
        }
        firstPollRef.current = false
        ;(json.data.recentOrders ?? []).forEach((o: WallOrder) => seenOrderIdsRef.current.add(o.id))
        setData(json.data)
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [playDing])

  useEffect(() => {
    // poll() is async (fetch.then) — setState happens asynchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#064e3b]">
        <Loader2 className="size-10 animate-spin text-[#06B6D4]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#064e3b] text-white">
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
          <button onClick={toggleSound} className="flex size-10 items-center justify-center rounded-lg bg-white/10">
            {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
        </div>
      </header>

      {/* KPI bar */}
      <div className="grid grid-cols-3 gap-3 border-b border-white/10 px-6 py-3 sm:grid-cols-6">
        <KPI icon={UtensilsCrossed} label="Commandes" value={data?.pendingOrders ?? 0} sub="en attente" color={COLOR_CORAIL} />
        <KPI icon={UtensilsCrossed} label="Préparation" value={data?.preparingOrders ?? 0} sub="en cuisine" color={COLOR_AMBER} />
        <KPI icon={Bell} label="Demandes" value={data?.activeRequests ?? 0} sub="actives" color={COLOR_TURQUOISE} />
        <KPI icon={AlertTriangle} label="Incidents" value={data?.unresolvedIncidents ?? 0} sub="non résolus" color={COLOR_RED} />
        <KPI icon={MessageCircle} label="Conciergerie" value={data?.unreadConciergeMessages ?? 0} sub="non lus" color={COLOR_AMBER} />
        <KPI icon={Star} label="Satisfaction" value={data?.todayStats?.avgStars ?? '—'} sub={`${data?.todayStats?.feedbacksToday ?? 0} avis`} color={COLOR_GREEN} />
      </div>

      {/* Main grid */}
      <main className="grid gap-4 p-6 lg:grid-cols-2">
        {/* Left: Orders + Requests */}
        <div className="space-y-4">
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
