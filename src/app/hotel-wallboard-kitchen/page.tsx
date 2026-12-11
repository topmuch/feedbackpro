// ============================================================
// Page /hotel-wallboard-kitchen — Écran TV Cuisine
// ------------------------------------------------------------
// Affichage plein écran pour la cuisine. Montre les commandes
// en temps réel avec SLA (temps écoulé), photos, bouton "Prête".
// Son ding + voix Aminata sur nouvelle commande.
// Polling /api/hotel/wallboard toutes les 5s.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Clock, Check, Loader2, UtensilsCrossed, AlertTriangle, Maximize, Minimize } from 'lucide-react'

type WallOrder = {
  id: string
  orderRef: string
  loc: string
  locRef: string
  guestName: string | null
  items: string
  total: number
  status: string
  notes: string | null
  createdAt: string
  preparedAt: string | null
}

type WallboardData = {
  pendingOrders: number
  preparingOrders: number
  readyOrders: number
  recentOrders: WallOrder[]
}

const COLOR_CORAIL = '#F87171'
const COLOR_AMBER = '#F59E0B'
const COLOR_GREEN = '#059669'

const LOC_LABELS: Record<string, string> = {
  room: 'Chambre',
  restaurant: 'Table',
  pool: 'Piscine',
  bar: 'Bar',
}

function timeElapsed(iso: string): { mins: number; label: string } {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  const secs = Math.floor((diff % 60000) / 1000)
  return { mins, label: `${mins}:${secs.toString().padStart(2, '0')}` }
}

function parseItems(raw: string): Array<{ name: string; qty: number }> {
  try { return JSON.parse(raw) } catch { return [] }
}

export default function HotelWallboardKitchen() {
  const [data, setData] = useState<WallboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [clock, setClock] = useState(new Date())
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_kitchen_sound') === '1' } catch { return false }
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const seenIdsRef = useRef<Set<string>>(new Set())
  const prevStatusesRef = useRef<Map<string, string>>(new Map())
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
      osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.15)
      gain.gain.setValueAtTime(0.3, ctx.currentTime)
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

  const markStatus = async (id: string, status: string) => {
    try {
      await fetch(`/api/hotel/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
    } catch { /* ignore */ }
  }

  const poll = useCallback(async () => {
    try {
      const res = await fetch('/api/hotel/wallboard', { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && json.data) {
        const orders: WallOrder[] = json.data.recentOrders ?? []
        if (!firstPollRef.current) {
          for (const o of orders) {
            const prev = prevStatusesRef.current.get(o.id)
            if (!prev && o.status === 'pending') {
              // Nouvelle commande
              playDing()
              announce(`Nouvelle commande. ${LOC_LABELS[o.loc] ?? o.loc} ${o.locRef}.`)
            } else if (prev === 'pending' && o.status === 'preparing') {
              announce(`Commande ${o.orderRef} en préparation.`)
            } else if (prev === 'preparing' && o.status === 'ready') {
              playDing()
              announce(`Commande ${o.orderRef} prête à servir.`)
            }
          }
        }
        firstPollRef.current = false
        for (const o of orders) {
          seenIdsRef.current.add(o.id)
          prevStatusesRef.current.set(o.id, o.status)
        }
        setData(json.data)
      }
    } catch { /* ignore */ }
    setLoading(false)
  }, [playDing, announce])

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
    try { localStorage.setItem('hotel_kitchen_sound', v ? '1' : '0') } catch { /* ignore */ }
    if (v) speak('Son activé.')
  }

  const activeOrders = data?.recentOrders?.filter(o => o.status === 'pending' || o.status === 'preparing') ?? []
  const readyOrders = data?.recentOrders?.filter(o => o.status === 'ready') ?? []
  const allDisplayOrders = [...activeOrders, ...readyOrders]

  return (
    <div className="min-h-screen bg-[#064e3b] text-white">
      {/* Bannière de notification flottante */}
      {notification && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-[#06B6D4] px-6 py-2 text-sm font-bold text-white shadow-lg">
          🔔 {notification}
        </div>
      )}
      <header className="flex items-center justify-between border-b border-white/10 px-6 py-3">
        <div className="flex items-center gap-3">
          <UtensilsCrossed className="size-8 text-[#06B6D4]" />
          <div>
            <h1 className="text-xl font-bold">Cuisine — Commandes en temps réel</h1>
            <p className="text-xs text-white/50">HotelHub · Kitchen Display System</p>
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

      <div className="flex gap-4 border-b border-white/10 px-6 py-3">
        <StatPill label="En attente" value={data?.pendingOrders ?? 0} color={COLOR_CORAIL} />
        <StatPill label="En préparation" value={data?.preparingOrders ?? 0} color={COLOR_AMBER} />
        <StatPill label="Prêtes" value={data?.readyOrders ?? 0} color={COLOR_GREEN} />
      </div>

      <main className="p-6">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="size-10 animate-spin text-[#06B6D4]" />
          </div>
        ) : allDisplayOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-white/40">
            <Check className="size-16 mb-4" />
            <p className="text-2xl font-bold">Aucune commande en cours</p>
            <p className="text-sm">Les nouvelles commandes apparaîtront ici automatiquement</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {allDisplayOrders.map((o) => {
              const items = parseItems(o.items)
              const elapsed = timeElapsed(o.createdAt)
              const isLate = elapsed.mins >= 15
              const borderColor = o.status === 'pending' ? COLOR_CORAIL : o.status === 'preparing' ? COLOR_AMBER : COLOR_GREEN
              return (
                <div
                  key={o.id}
                  className="overflow-hidden rounded-2xl bg-white text-[#1A1A1A] shadow-xl"
                  style={{ borderTop: `4px solid ${borderColor}` }}
                >
                  <div className="flex items-center justify-between bg-[#F0FDFA] px-4 py-2">
                    <div>
                      <p className="text-sm font-bold text-[#064e3b]">{o.orderRef}</p>
                      <p className="text-xs text-[#1A1A1A]/60">{LOC_LABELS[o.loc] ?? o.loc} {o.locRef}</p>
                    </div>
                    <div className={`text-right ${isLate ? 'text-[#DC2626]' : 'text-[#064e3b]'}`}>
                      <Clock className="inline size-4" />
                      <p className="text-lg font-bold tabular-nums">{elapsed.label}</p>
                    </div>
                  </div>
                  <div className="space-y-2 p-4">
                    {items.map((it, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#06B6D4] text-xs font-bold text-white">
                          {it.qty}
                        </span>
                        <span className="flex-1 text-sm font-semibold">{it.name}</span>
                      </div>
                    ))}
                    {o.notes && (
                      <p className="rounded-lg bg-[#F87171]/10 px-2 py-1 text-xs text-[#F87171]">
                        ⚠ {o.notes}
                      </p>
                    )}
                    {isLate && (
                      <p className="rounded-lg bg-[#DC2626]/10 px-2 py-1 text-xs font-bold text-[#DC2626]">
                        <AlertTriangle className="inline size-3" /> SLA dépassé — {elapsed.mins} min
                      </p>
                    )}
                  </div>
                  {o.status === 'pending' ? (
                    <button
                      onClick={() => markStatus(o.id, 'preparing')}
                      className="w-full bg-[#F59E0B] py-3 text-sm font-bold text-white transition hover:bg-[#D97706]"
                    >
                      Commencer la préparation
                    </button>
                  ) : o.status === 'preparing' ? (
                    <button
                      onClick={() => markStatus(o.id, 'ready')}
                      className="w-full bg-[#06B6D4] py-3 text-sm font-bold text-white transition hover:bg-[#0891B2]"
                    >
                      <Check className="inline size-4" /> Marquer comme prête
                    </button>
                  ) : o.status === 'ready' ? (
                    <button
                      onClick={() => markStatus(o.id, 'served')}
                      className="w-full bg-[#059669] py-3 text-sm font-bold text-white transition hover:bg-[#047857]"
                    >
                      <Check className="inline size-4" /> Marquer comme servie
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full px-4 py-1.5" style={{ backgroundColor: `${color}25` }}>
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-sm font-bold" style={{ color }}>{value}</span>
      <span className="text-xs text-white/60">{label}</span>
    </div>
  )
}
