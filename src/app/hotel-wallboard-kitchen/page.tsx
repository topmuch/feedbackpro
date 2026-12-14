// ============================================================
// Page /hotel-wallboard-kitchen — Écran TV Cuisine
// ------------------------------------------------------------
// Affichage plein écran pour la cuisine. Montre les commandes
// en temps réel avec SLA (temps écoulé), photos, bouton "Prête".
// Son ding + voix Aminata sur nouvelle commande.
// Polling /api/hotel/wallboard toutes les 5s.
// Design admin « Key » : header bleu royal, cartes dôme, KDS blanc.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Clock, Check, Loader2, AlertTriangle, Maximize, Minimize, ChefHat, Flame, BellRing, X } from 'lucide-react'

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

function parseItems(raw: string | Array<{ name: string; qty: number }>): Array<{ name: string; qty: number }> {
  // L'API renvoie un tableau déjà parsé (compat : chaîne JSON acceptée aussi)
  if (Array.isArray(raw)) return raw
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

  const cancelOrder = (id: string) => {
    if (!window.confirm('Annuler cette commande ?')) return
    void markStatus(id, 'cancelled')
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
            const locLabel = `${LOC_LABELS[o.loc] ?? o.loc} ${o.locRef}`
            const items = parseItems(o.items)
            const itemsTxt = items.length > 0
              ? items.slice(0, 3).map(i => `${i.qty > 1 ? `${i.qty} ` : ''}${i.name}`).join(', ')
              : ''
            if (!prev && o.status === 'pending') {
              // Nouvelle commande — détail avec chambre + plats
              playDing()
              announce(`Nouvelle commande de la ${locLabel}.${itemsTxt ? ` ${itemsTxt}.` : ''}`)
            } else if (prev === 'pending' && o.status === 'preparing') {
              announce(`Commande ${locLabel} en préparation.${itemsTxt ? ` ${itemsTxt}.` : ''}`)
            } else if (prev === 'preparing' && o.status === 'ready') {
              playDing()
              announce(`Commande ${locLabel} prête à servir.${itemsTxt ? ` ${itemsTxt}.` : ''}`)
            } else if (prev && prev !== 'cancelled' && o.status === 'cancelled') {
              playDing()
              announce(`Commande ${locLabel} annulée.`)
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
    // dash-rounded : restaure les arrondis Tailwind (le thème global les écrase à 0px)
    <div className="dash-rounded min-h-screen bg-[#EEF1F8] text-[#1D2B64]">
      {/* Bannière de notification flottante */}
      {notification && (
        <div className="fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full bg-[#2F3EA8] px-6 py-2.5 text-sm font-bold text-white shadow-xl ring-4 ring-white/40">
          <BellRing className="mr-2 inline size-4" />
          {notification}
        </div>
      )}

      {/* Header bleu royal — style « Key » */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#2F3EA8] via-[#2B39A0] to-[#1E2A8C] shadow-lg">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <ChefHat className="size-6" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold leading-tight">Cuisine — Commandes en temps réel</h1>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">HotelHub · Kitchen Display System</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-2xl font-extrabold tabular-nums leading-tight">{clock.toLocaleTimeString('fr-FR')}</p>
              <p className="text-[11px] font-semibold text-white/60">
                {clock.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
            </div>
            <button onClick={toggleFullscreen} className="flex size-10 items-center justify-center rounded-xl bg-white/10 transition hover:bg-white/20" title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}>
              {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
            </button>
            <button onClick={toggleSound} className="flex size-10 items-center justify-center rounded-xl bg-white/10 transition hover:bg-white/20" title={soundOn ? 'Désactiver le son' : 'Activer le son'}>
              {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Cartes dôme — style « Key » */}
      <div className="mx-auto grid max-w-[1600px] gap-3 px-6 pt-5 sm:grid-cols-3">
        <DomeStat label="En attente" value={data?.pendingOrders ?? 0} color={COLOR_CORAIL} icon={Clock} sub="Nouvelles commandes à lancer" />
        <DomeStat label="En préparation" value={data?.preparingOrders ?? 0} color={COLOR_AMBER} icon={Flame} sub="Sur le feu en ce moment" />
        <DomeStat label="Prêtes à servir" value={data?.readyOrders ?? 0} color={COLOR_GREEN} icon={Check} sub="À remettre au service" />
      </div>

      <main className="mx-auto max-w-[1600px] px-6 py-5">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="size-10 animate-spin text-[#2F3EA8]" />
          </div>
        ) : allDisplayOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-white py-20 text-[#8A94B8] shadow-sm">
            <span className="flex size-20 items-center justify-center rounded-full bg-[#E3E8FA]">
              <Check className="size-10 text-[#2F3EA8]" />
            </span>
            <p className="mt-4 text-2xl font-extrabold text-[#1D2B64]">Aucune commande en cours</p>
            <p className="text-sm">Les nouvelles commandes apparaîtront ici automatiquement</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {allDisplayOrders.map((o) => {
              const items = parseItems(o.items)
              const elapsed = timeElapsed(o.createdAt)
              const isLate = elapsed.mins >= 15
              const borderColor = o.status === 'pending' ? COLOR_CORAIL : o.status === 'preparing' ? COLOR_AMBER : COLOR_GREEN
              const statusLabel = o.status === 'pending' ? 'À lancer' : o.status === 'preparing' ? 'En préparation' : 'Prête'
              return (
                <div
                  key={o.id}
                  className="overflow-hidden rounded-2xl bg-white text-[#1D2B64] shadow-md transition hover:shadow-xl"
                  style={{ borderTop: `5px solid ${borderColor}` }}
                >
                  <div className="flex items-center justify-between gap-2 bg-[#EEF1F8] px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold">{o.orderRef}</p>
                      <p className="text-xs font-semibold text-[#8A94B8]">{LOC_LABELS[o.loc] ?? o.loc} {o.locRef}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white" style={{ backgroundColor: borderColor }}>
                        {statusLabel}
                      </span>
                      <div className={`text-right ${isLate ? 'animate-pulse text-[#DC2626]' : 'text-[#1D2B64]'}`}>
                        <p className="flex items-center gap-1 text-lg font-extrabold tabular-nums leading-none">
                          <Clock className="size-3.5" />
                          {elapsed.label}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2 p-4">
                    {items.map((it, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#2F3EA8] text-xs font-extrabold text-white">
                          {it.qty}
                        </span>
                        <span className="flex-1 text-sm font-semibold">{it.name}</span>
                      </div>
                    ))}
                    {o.notes && (
                      <p className="rounded-lg bg-[#F87171]/10 px-2.5 py-1.5 text-xs font-bold text-[#DC2626]">
                        <AlertTriangle className="mr-1 inline size-3.5" /> {o.notes}
                      </p>
                    )}
                    {isLate && (
                      <p className="rounded-lg bg-[#DC2626]/10 px-2.5 py-1.5 text-xs font-extrabold text-[#DC2626]">
                        <AlertTriangle className="mr-1 inline size-3.5" /> SLA dépassé — {elapsed.mins} min
                      </p>
                    )}
                  </div>
                  {/* Barre d'actions : bouton principal (flex-1) + bouton Annuler (icône X rouge) */}
                  <div className="flex gap-2 p-2">
                    {o.status === 'pending' ? (
                      <button
                        onClick={() => markStatus(o.id, 'preparing')}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#F59E0B] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#D97706] active:scale-[0.99]"
                      >
                        <Flame className="size-4" /> Commencer la préparation
                      </button>
                    ) : o.status === 'preparing' ? (
                      <button
                        onClick={() => markStatus(o.id, 'ready')}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#2F3EA8] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#24349A] active:scale-[0.99]"
                      >
                        <Check className="size-4" /> Marquer comme prête
                      </button>
                    ) : o.status === 'ready' ? (
                      <button
                        onClick={() => markStatus(o.id, 'served')}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#059669] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#047857] active:scale-[0.99]"
                      >
                        <Check className="size-4" /> Marquer comme servie
                      </button>
                    ) : (
                      <div className="flex-1" />
                    )}
                    <button
                      onClick={() => cancelOrder(o.id)}
                      title="Annuler cette commande"
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#DC2626] px-4 py-3.5 text-xs font-extrabold text-white transition hover:bg-[#B91C1C] active:scale-[0.99]"
                    >
                      <X className="size-4" />
                      Annuler
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      <footer className="pb-6 text-center text-[11px] font-semibold text-[#8A94B8]">
        HotelHub · Wallboard Cuisine · mise à jour automatique toutes les 5 s
      </footer>
    </div>
  )
}

// --- Carte dôme (style « Key » : demi-cercle coloré collé au bord gauche) ---
function DomeStat({ label, value, color, icon: Icon, sub }: {
  label: string
  value: number
  color: string
  icon: React.ElementType
  sub: string
}) {
  return (
    <div className="relative flex items-center overflow-hidden rounded-2xl bg-white p-4 pl-14 shadow-sm">
      <span aria-hidden className="absolute -left-11 top-1/2 flex size-[88px] -translate-y-1/2 items-center justify-center rounded-full" style={{ backgroundColor: color }}>
        <Icon className="size-6 translate-x-[24px] text-white" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-[#8A94B8]">{label}</p>
        <p className="mt-0.5 text-3xl font-extrabold leading-tight" style={{ color }}>{value}</p>
        <p className="mt-0.5 truncate text-[10px] font-medium text-[#8A94B8]">{sub}</p>
      </div>
    </div>
  )
}
