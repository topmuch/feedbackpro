"use client"

// ============================================================
// OrderAppView — App de commande (style Uber Eats / Jumia Food)
// ------------------------------------------------------------
// Transforme l'onglet Restaurants/Commerces en vraie app de commande:
//   - Liste restaurants avec bannière photo, note, heures
//   - Page restaurant: menu items avec photo + quantité +/-
//   - Panier flottant: compteur + total + bouton Commander
//   - Checkout: WhatsApp avec commande formatée
// ============================================================

import { useState, useMemo, useCallback } from 'react'
import { ArrowLeft, Search, Star, Clock, MapPin, Plus, Minus, ShoppingCart, Phone, MessageCircle, Flame } from 'lucide-react'
import { parler } from '@/lib/staff-tts'

type OrderBusiness = {
  id: string
  name: string
  trade: string
  category: string
  phone: string
  whatsapp?: string | null
  photoUrl?: string | null
  hours?: string | null
  address?: string | null
  district?: string | null
  description?: string | null
  rating?: number
  reviewCount?: number
  distance?: number | null
  offerText?: string | null
  isSponsored?: boolean
  menu?: string | null
}

type MenuItem = {
  name: string
  price: string | number
  photoUrl?: string | null
}

type CartItem = {
  name: string
  price: number
  qty: number
}

const CATEGORY_COLORS: Record<string, string> = {
  restaurant: '#FF6B00',
  commerce: '#0066CC',
  telephonie: '#0066CC',
  artisan: '#00A651',
  coiffure: '#7C3AED',
}

// Convertit un nombre en mots français (5000 → "cinq mille")
const TITLE_FONT: React.CSSProperties = { fontFamily: 'Arial, Helvetica, sans-serif' }

function nombreEnLettres(n: number): string {
  if (n === 0) return 'zéro'
  const unités = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
  const dizaines = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']
  let mots = ''
  const milliers = Math.floor(n / 1000)
  const reste = n % 1000
  if (milliers > 0) {
    mots += milliers === 1 ? 'mille' : `${unités[milliers]} mille`
    if (reste > 0) mots += ' '
  }
  const centaines = Math.floor(reste / 100)
  const resteDizaine = reste % 100
  if (centaines > 0) {
    if (centaines === 1) mots += 'cent'
    else if (centaines === 9 && resteDizaine === 0) mots += `${unités[centaines]} cents`
    else mots += `${unités[centaines]} cent`
    if (resteDizaine > 0) mots += ' '
  }
  if (resteDizaine > 0) {
    if (resteDizaine < 17) {
      mots += unités[resteDizaine]
    } else if (resteDizaine === 80) {
      mots += 'quatre-vingts'
    } else {
      const d = Math.floor(resteDizaine / 10)
      const u = resteDizaine % 10
      if (d === 7 || d === 9) {
        const base = dizaines[d]
        const suivant = u === 1 && d !== 9 ? ' et un' : `-${unités[10 + u]}`
        mots += base + suivant
      } else if (u === 1 && d > 1 && d !== 8) {
        mots += `${dizaines[d]} et un`
      } else if (u === 0) {
        mots += dizaines[d] + (d === 8 ? 's' : '')
      } else {
        mots += `${dizaines[d]}-${unités[u]}`
      }
    }
  }
  return mots.trim()
}

// Parle un message puis exécute un callback APRÈS la fin de la voix
function parlerPuisCallback(message: string, callback: () => void) {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel() // Annule toute voix en cours
      const utterance = new SpeechSynthesisUtterance(message)
      utterance.lang = 'fr-FR'
      utterance.rate = 0.95
      utterance.onend = () => callback()
      utterance.onerror = () => callback() // En cas d'erreur, ouvre quand même
      window.speechSynthesis.speak(utterance)
      // Safety timeout: si la voix ne se termine pas en 10s, ouvre quand même
      setTimeout(() => callback(), 10000)
    } else {
      callback()
    }
  } catch {
    callback()
  }
}

function parsePrice(p: string | number): number {
  if (typeof p === 'number') return p
  const m = String(p).match(/(\d[\d\s.]*)/)
  if (!m) return 0
  return parseInt(m[1].replace(/[\s.]/g, ''), 10) || 0
}

function parseMenu(menu: unknown): MenuItem[] {
  if (!menu) return []
  try {
    const parsed = typeof menu === 'string' ? JSON.parse(menu) : menu
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null && 'name' in it)
      .map((it) => ({
        name: String(it.name ?? ''),
        price: it.price ?? '',
        photoUrl: (it.photoUrl as string | null | undefined) ?? null,
      }))
  } catch { return [] }
}

export function OrderAppView({ businesses }: { businesses: OrderBusiness[] }) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<OrderBusiness | null>(null)
  const [cart, setCart] = useState<CartItem[]>([])

  // --- Filtre liste ---
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return businesses.filter((b) => {
      if (q) {
        const hay = `${b.name} ${b.trade} ${b.description ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [businesses, search])

  // --- Cart helpers ---
  const addToCart = useCallback((item: MenuItem) => {
    const price = parsePrice(item.price)
    setCart((prev) => {
      const existing = prev.find((c) => c.name === item.name)
      if (existing) {
        return prev.map((c) => c.name === item.name ? { ...c, qty: c.qty + 1 } : c)
      }
      return [...prev, { name: item.name, price, qty: 1 }]
    })
  }, [])

  const removeFromCart = useCallback((name: string) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.name === name)
      if (!existing) return prev
      if (existing.qty <= 1) return prev.filter((c) => c.name !== name)
      return prev.map((c) => c.name === name ? { ...c, qty: c.qty - 1 } : c)
    })
  }, [])

  const getQty = (name: string) => cart.find((c) => c.name === name)?.qty ?? 0

  const cartCount = cart.reduce((s, c) => s + c.qty, 0)
  const cartTotal = cart.reduce((s, c) => s + c.price * c.qty, 0)

  // --- WhatsApp checkout ---
  const handleCheckout = useCallback(() => {
    if (!selected || cart.length === 0) return
    const phone = selected.whatsapp || selected.phone
    if (!phone) return
    let msg = `Bonjour ${selected.name}, je souhaite commander :\n`
    cart.forEach((c) => {
      msg += `• ${c.qty}x ${c.name} (${(c.price * c.qty).toLocaleString('fr-FR')} FCFA)\n`
    })
    msg += `\nTotal : ${cartTotal.toLocaleString('fr-FR')} FCFA`
    const url = `https://wa.me/${phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`

    // Aminata parle avec les chiffres en LETTRES, puis WhatsApp s'ouvre
    // APRÈS la fin de la voix (onend callback — plus de coupure)
    const totalLettres = nombreEnLettres(cartTotal)
    const msgVocal = `Votre commande de ${cartCount} article${cartCount > 1 ? 's' : ''} pour un total de ${totalLettres} francs C F A a été envoyée sur WhatsApp.`
    parlerPuisCallback(msgVocal, () => {
      window.open(url, '_blank', 'noopener,noreferrer')
    })
  }, [selected, cart, cartCount, cartTotal])

  // === PAGE RESTAURANT (détail menu + panier) ===
  if (selected) {
    const menu = parseMenu(selected.menu)
    const color = CATEGORY_COLORS[selected.category] ?? '#FF6B00'

    return (
      <div className="min-h-screen bg-[#FAFAF7] pb-24">
        {/* Hero bannière */}
        <div className="relative h-40 w-full overflow-hidden">
          {selected.photoUrl ? (
            <img src={selected.photoUrl} alt={selected.name} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full" style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}99 100%)` }} />
          )}
          <button
            onClick={() => { setSelected(null); setCart([]) }}
            className="absolute left-3 top-3 flex size-9 items-center justify-center rounded-full bg-white/90 shadow-md"
          >
            <ArrowLeft className="size-5" style={{ color }} />
          </button>
          {selected.offerText && (
            <div className="absolute right-3 top-3 rounded-full bg-[#E30613] px-3 py-1 text-xs font-bold text-white shadow-md">
              🔥 {selected.offerText}
            </div>
          )}
        </div>

        {/* Info restaurant */}
        <div className="relative -mt-6 rounded-t-3xl bg-[#FAFAF7] px-4 pb-4 pt-6">
          <div className="flex items-start gap-3">
            {/* Avatar circulaire */}
            <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-white shadow-md ring-4 ring-[#FAFAF7]" style={{ marginTop: -28 }}>
              {selected.photoUrl ? (
                <img src={selected.photoUrl} alt={selected.name} className="size-full rounded-full object-cover" />
              ) : (
                <span className="text-2xl">🍽️</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-[#1A1A1A]" style={TITLE_FONT}>{selected.name}</h2>
              <p className="text-xs text-[#1A1A1A]/55">{selected.trade}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#1A1A1A]/60">
                {typeof selected.rating === 'number' && selected.rating > 0 && (
                  <span className="flex items-center gap-0.5 font-semibold text-[#FF6B00]">
                    <Star className="size-3 fill-current" /> {selected.rating.toFixed(1)}
                  </span>
                )}
                {selected.hours && (
                  <span className="flex items-center gap-0.5">
                    <Clock className="size-3" /> {selected.hours}
                  </span>
                )}
                {selected.distance != null && (
                  <span className="flex items-center gap-0.5">
                    <MapPin className="size-3" /> {Math.round(selected.distance)}m
                  </span>
                )}
              </div>
            </div>
          </div>
          {selected.description && (
            <p className="mt-2 text-xs leading-relaxed text-[#1A1A1A]/55">{selected.description}</p>
          )}
        </div>

        {/* Menu */}
        {menu.length > 0 ? (
          <div className="space-y-3 px-4">
            <h3 className="pt-2 text-sm font-bold uppercase tracking-wide" style={{ color, ...TITLE_FONT }}>📋 Menu</h3>
            {menu.map((item, idx) => {
              const qty = getQty(item.name)
              const price = parsePrice(item.price)
              return (
                <div key={idx} className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm">
                  {/* Photo */}
                  {item.photoUrl && (
                    <img src={item.photoUrl} alt={item.name} className="h-20 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
                  )}
                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1A1A1A]">{item.name}</p>
                    <p className="mt-0.5 text-xs font-semibold" style={{ color }}>{price.toLocaleString('fr-FR')} FCFA</p>
                  </div>
                  {/* Quantité stepper */}
                  <div className="flex flex-col items-center justify-center gap-1">
                    {qty > 0 ? (
                      <div className="flex items-center gap-2 rounded-full bg-[#FAFAF7] p-1">
                        <button onClick={() => removeFromCart(item.name)} className="flex size-7 items-center justify-center rounded-full bg-white text-[#1A1A1A] shadow-sm">
                          <Minus className="size-3.5" />
                        </button>
                        <span className="min-w-4 text-sm font-bold tabular-nums text-[#1A1A1A]">{qty}</span>
                        <button onClick={() => addToCart(item)} className="flex size-7 items-center justify-center rounded-full text-white shadow-sm" style={{ backgroundColor: color }}>
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => addToCart(item)} className="flex size-9 items-center justify-center rounded-full text-white shadow-md transition hover:scale-110" style={{ backgroundColor: color }}>
                        <Plus className="size-5" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="px-4 py-8 text-center">
            <p className="text-sm text-[#1A1A1A]/50">Aucun menu disponible pour ce commerce.</p>
            <p className="text-xs text-[#1A1A1A]/40">Contactez directement le commerce pour commander.</p>
          </div>
        )}

        {/* Boutons contact (sans menu) */}
        {menu.length === 0 && (
          <div className="space-y-2 px-4 pt-4">
            <button
              onClick={() => { try { parler(`Mise en relation avec ${selected.name}.`) } catch {} window.location.href = `tel:${selected.phone.replace(/\s/g, '')}` }}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg"
              style={{ backgroundColor: color }}
            >
              <Phone className="size-5" /> Appeler
            </button>
            {selected.whatsapp && (
              <button
                onClick={() => window.open(`https://wa.me/${selected.whatsapp.replace(/[^\d]/g, '')}`, '_blank', 'noopener,noreferrer')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-3.5 text-sm font-bold text-white shadow-lg"
              >
                <MessageCircle className="size-5" /> WhatsApp
              </button>
            )}
          </div>
        )}

        {/* Panier flottant */}
        {cartCount > 0 && (
          <div className="fixed bottom-4 left-0 right-0 z-50 px-4">
            <button
              onClick={handleCheckout}
              className="flex w-full items-center justify-between rounded-2xl px-5 py-4 text-white shadow-2xl transition active:scale-[0.98]"
              style={{ backgroundColor: color }}
            >
              <span className="flex items-center gap-2">
                <ShoppingCart className="size-5" />
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-bold">{cartCount}</span>
              </span>
              <span className="text-sm font-bold">Commander · {cartTotal.toLocaleString('fr-FR')} FCFA</span>
            </button>
          </div>
        )}
      </div>
    )
  }

  // === LISTE RESTAURANTS ===
  return (
    <div className="min-h-screen bg-[#FAFAF7]">
      {/* Header jaune/orange */}
      <div className="sticky top-0 z-40 px-4 pb-4 pt-5 shadow-md" style={{ background: 'linear-gradient(135deg, #FFD700 0%, #FF6B00 100%)' }}>
        <h1 className="mb-3 text-lg font-bold text-white" style={TITLE_FONT}>Restaurants & Commerces</h1>
        {/* Recherche */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#1A1A1A]/30" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un restaurant, un plat..."
            className="w-full rounded-full border-0 bg-white py-2.5 pl-10 pr-4 text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/40 shadow-sm focus:outline-none focus:ring-2 focus:ring-white/50"
          />
        </div>
      </div>

      {/* Liste restaurants */}
      <div className="space-y-3 px-4 py-4">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-[#1A1A1A]/50">Aucun restaurant trouvé.</p>
          </div>
        ) : (
          filtered.map((b) => {
            const color = CATEGORY_COLORS[b.category] ?? '#FF6B00'
            const menu = parseMenu(b.menu)
            return (
              <button
                key={b.id}
                onClick={() => { setSelected(b); setCart([]) }}
                className="block w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm transition hover:shadow-md active:scale-[0.99]"
              >
                {/* Bannière */}
                <div className="relative h-28 w-full overflow-hidden">
                  {b.photoUrl ? (
                    <img src={b.photoUrl} alt={b.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="h-full w-full" style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}99 100%)` }} />
                  )}
                  {/* Badge promo */}
                  {b.offerText && (
                    <span className="absolute right-2 top-2 rounded-full bg-[#E30613] px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
                      {b.offerText.match(/-?\d+%/)?.[0] || 'Promo'}
                    </span>
                  )}
                  {/* Badge sponsorisé */}
                  {b.isSponsored && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#FFD700] px-2 py-0.5 text-[10px] font-bold text-[#1A1A1A] shadow-md">
                      Sponsorisé
                    </span>
                  )}
                </div>
                {/* Info */}
                <div className="p-3">
                  <div className="flex items-center gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-[#1A1A1A]" style={TITLE_FONT}>{b.name}</h3>
                    {typeof b.rating === 'number' && b.rating > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#FF6B00]">
                        <Star className="size-3 fill-current" /> {b.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#1A1A1A]/55">{b.trade}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#1A1A1A]/50">
                    {b.hours && <span className="flex items-center gap-0.5"><Clock className="size-3" /> {b.hours}</span>}
                    {b.distance != null && <span className="flex items-center gap-0.5"><MapPin className="size-3" /> {Math.round(b.distance)}m</span>}
                    {menu.length > 0 && <span className="flex items-center gap-0.5 font-semibold" style={{ color }}>📋 {menu.length} plats</span>}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
