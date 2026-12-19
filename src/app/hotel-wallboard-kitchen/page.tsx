// ============================================================
// Page /hotel-wallboard-kitchen — Écran TV Cuisine
// ------------------------------------------------------------
// Affichage plein écran pour la cuisine. Montre les commandes
// en temps réel avec SLA (temps écoulé), photos, bouton "Prête".
// Son ding + voix Aminata sur nouvelle commande.
// Polling /api/hotel/wallboard toutes les 5s.
// Design dashboard HotelHub : hero glassmorphique violet sombre
// (#1A0B2E + accents #A855F7), pastilles d'alerte live qui
// clignotent tant que les compteurs ne sont pas à zéro, cartes
// modules violettes — identique au dashboard admin.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Clock, Check, Loader2, AlertTriangle, Maximize, Minimize, ChefHat, Flame, BellRing, X, Sun, Moon, Trash2 } from 'lucide-react'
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

/** Date + heure : « 16/01 · 14:32 » */
function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

export default function HotelWallboardKitchen() {
  const [data, setData] = useState<WallboardData | null>(null)
  const [loading, setLoading] = useState(true)
  // null côté SSR → évite le mismatch d'hydratation (heure serveur ≠ heure client)
  const [clock, setClock] = useState<Date | null>(null)
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('hotel_kitchen_sound') === '1' } catch { return false }
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  // Mode sombre / clair — persisté localement (TV cuisine)
  const [dark, setDark] = useState(false)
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

  // Suppression définitive de la commande (bouton corbeille)
  const deleteOrder = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette commande ?')) return
    try {
      await fetch(`/api/hotel/orders/${id}`, { method: 'DELETE' })
      poll()
    } catch { /* ignore */ }
  }

  useEffect(() => {
    // poll() is async (fetch.then) — setState happens asynchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    try { localStorage.setItem('hotel_kitchen_sound', v ? '1' : '0') } catch { /* ignore */ }
    if (v) speak('Son activé.')
  }

  const activeOrders = data?.recentOrders?.filter(o => o.status === 'pending' || o.status === 'preparing') ?? []
  const readyOrders = data?.recentOrders?.filter(o => o.status === 'ready') ?? []
  const allDisplayOrders = [...activeOrders, ...readyOrders]

  // Pastilles d'alerte live — même modèle que le dashboard (clignotent tant que non traité)
  const ALERT_PILLS: Array<{ label: string; icon: React.ElementType; count: number; fast?: boolean }> = [
    { label: 'À lancer', icon: Clock, count: data?.pendingOrders ?? 0, fast: true },
    { label: 'En préparation', icon: Flame, count: data?.preparingOrders ?? 0 },
    { label: 'Prêtes à servir', icon: Check, count: data?.readyOrders ?? 0 },
  ]

  return (
    // dash-rounded : restaure les arrondis Tailwind (le thème global les écrase à 0px)
    <div className={cn('dash-rounded min-h-screen', dark ? 'bg-[#120A24] text-[#EDE9F7]' : 'bg-[#F3EFFA] text-[#1D2B64]')}>
      {/* Bannière de notification flottante — style glassmorphique violet */}
      {notification && (
        <div className="fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-2xl border border-[#A855F7]/30 bg-[#1A0B2E]/90 px-6 py-2.5 text-sm font-bold text-white shadow-xl shadow-[#A855F7]/20 backdrop-blur-xl">
          <BellRing className="mr-2 inline size-4 text-[#C084FC]" />
          {notification}
        </div>
      )}

      {/* Header — hero glassmorphique violet, identique au dashboard */}
      <header className="px-3 pt-4 sm:px-6">
        <section className="relative overflow-hidden rounded-2xl border border-[#A855F7]/15 bg-[#1A0B2E]/80 p-5 backdrop-blur-xl sm:p-6">
          {/* Décor : blobs gradient comme le hero du dashboard */}
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-gradient-to-br from-[#A855F7]/40 via-[#7C3AED]/20 to-transparent blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-gradient-to-tr from-[#EC4899]/30 to-transparent blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {/* Gauche : médaillon circulaire + titre serif */}
            <div className="flex items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] text-white shadow-lg shadow-[#A855F7]/30 ring-2 ring-white/10 sm:size-16">
                <ChefHat className="size-6 sm:size-7" />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-xl font-bold leading-tight text-white sm:text-2xl" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                  Cuisine — Commandes en temps réel
                </h1>
                <p className="mt-1 text-xs text-white/70 sm:text-sm">HotelHub · Kitchen Display System</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#06B6D4] sm:text-[11px]">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#06B6D4] opacity-75" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-[#06B6D4]" />
                  </span>
                  Système actif · mise à jour toutes les 5 s
                </p>
              </div>
            </div>
            {/* Droite : pastilles d'alerte live + horloge + contrôles */}
            <div className="w-full space-y-2 sm:w-auto">
              <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:justify-end [&::-webkit-scrollbar]:hidden">
                {ALERT_PILLS.map((p) => {
                  const active = p.count > 0
                  return (
                    <div
                      key={p.label}
                      className={cn(
                        'flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-2',
                        active
                          ? cn('hotel-alert-blink text-white', p.fast && 'hotel-alert-blink-fast')
                          : 'border-white/10 bg-white/5 text-white/45',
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
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="text-left sm:text-right">
                  <p className="text-xl font-extrabold tabular-nums leading-tight text-white sm:text-2xl">{clock ? clock.toLocaleTimeString('fr-FR') : '--:--:--'}</p>
                  <p className="text-[10px] font-semibold text-white/60">
                    {clock ? clock.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : ''}
                  </p>
                </div>
                <button onClick={toggleFullscreen} className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 transition hover:border-[#A855F7]/30 hover:bg-[#A855F7]/10 hover:text-white" title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}>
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
                >
                  {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
                </button>
                <button onClick={toggleSound} className={cn(
                  'flex size-10 items-center justify-center rounded-xl border transition',
                  soundOn ? 'border-[#A855F7]/40 bg-[#7C3AED] text-white' : 'border-white/10 bg-white/5 text-white/70 hover:border-[#A855F7]/30 hover:bg-[#A855F7]/10 hover:text-white',
                )} title={soundOn ? 'Désactiver le son' : 'Activer le son'}>
                  {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
                </button>
              </div>
            </div>
          </div>
        </section>
      </header>

      {/* Cartes modules — style dashboard (verre violet + icône colorée) */}
      <div className="mx-auto grid max-w-[1600px] gap-3 px-3 pt-5 sm:grid-cols-3 sm:px-6">
        <DomeStat label="En attente" value={data?.pendingOrders ?? 0} color={COLOR_CORAIL} icon={Clock} sub="Nouvelles commandes à lancer" />
        <DomeStat label="En préparation" value={data?.preparingOrders ?? 0} color={COLOR_AMBER} icon={Flame} sub="Sur le feu en ce moment" />
        <DomeStat label="Prêtes à servir" value={data?.readyOrders ?? 0} color={COLOR_GREEN} icon={Check} sub="À remettre au service" />
      </div>

      <main className="mx-auto max-w-[1600px] px-3 py-5 sm:px-6">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="size-10 animate-spin text-[#7C3AED]" />
          </div>
        ) : allDisplayOrders.length === 0 ? (
          <div className={cn(
            'flex flex-col items-center justify-center rounded-2xl border py-20',
            dark ? 'border-[#A855F7]/25 bg-[#1E1235] text-white/50' : 'border-[#A855F7]/10 bg-white text-[#8A94B8] shadow-sm',
          )}>
            <span className="flex size-20 items-center justify-center rounded-full bg-[#F1E8FB]">
              <Check className="size-10 text-[#7C3AED]" />
            </span>
            <p className={cn('mt-4 text-2xl font-extrabold', dark ? 'text-white' : 'text-[#1D2B64]')}>Aucune commande en cours</p>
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
                  className={cn(
                    'overflow-hidden rounded-2xl shadow-md transition hover:shadow-xl',
                    dark ? 'border border-[#A855F7]/20 bg-[#1E1235] text-[#EDE9F7]' : 'bg-white text-[#1D2B64]',
                  )}
                  style={{ borderTop: `5px solid ${borderColor}` }}
                >
                  <div className={cn('flex items-center justify-between gap-2 px-4 py-2.5', dark ? 'bg-[#160E2B]' : 'bg-[#F3EFFA]')}>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold">{o.orderRef}</p>
                      <p className={cn('text-xs font-semibold', dark ? 'text-white/50' : 'text-[#8A94B8]')}>{LOC_LABELS[o.loc] ?? o.loc} {o.locRef}</p>
                      {/* Date et heure de la commande */}
                      <p className={cn('text-[10px] font-semibold tabular-nums', dark ? 'text-white/40' : 'text-[#8A94B8]')}>
                        {formatDateTime(o.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white" style={{ backgroundColor: borderColor }}>
                        {statusLabel}
                      </span>
                      <div className={`text-right ${isLate ? 'animate-pulse text-[#DC2626]' : ''}`}>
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
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-xs font-extrabold text-white">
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
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#7C3AED] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#6D28D9] active:scale-[0.99]"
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
                    {/* Suppression définitive */}
                    <button
                      onClick={() => deleteOrder(o.id)}
                      title="Supprimer définitivement cette commande"
                      aria-label="Supprimer cette commande"
                      className="flex size-[46px] shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/40 bg-transparent text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white active:scale-[0.99]"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      <footer className={cn('pb-6 text-center text-[11px] font-semibold', dark ? 'text-white/40' : 'text-[#8A94B8]')}>
        HotelHub · Wallboard Cuisine · mise à jour automatique toutes les 5 s
      </footer>
    </div>
  )
}

// --- Carte module — style dashboard (verre violet + carré d'icône coloré) ---
function DomeStat({ label, value, color, icon: Icon, sub }: {
  label: string
  value: number
  color: string
  icon: React.ElementType
  sub: string
}) {
  return (
    <div className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-[#A855F7]/10 bg-[#1E1235]/80 p-4 backdrop-blur-xl">
      {/* Halo coloré (comme les cartes modules du dashboard) */}
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full opacity-30 blur-2xl" style={{ backgroundColor: color }} />
      <div
        className="flex size-12 shrink-0 items-center justify-center rounded-xl shadow-md"
        style={{ backgroundColor: `${color}22`, color, boxShadow: `0 6px 16px -6px ${color}66` }}
      >
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-white">{label}</p>
        <p className="mt-0.5 text-3xl font-black leading-tight" style={{ color }}>{value}</p>
        <p className="mt-0.5 truncate text-[11px] text-white/55">{sub}</p>
      </div>
    </div>
  )
}
