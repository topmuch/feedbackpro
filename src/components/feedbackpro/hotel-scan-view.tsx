'use client'

// ============================================================
// HotelScanView — Super-PWA Hôtelière Contextuelle
// ------------------------------------------------------------
// Le client scanne un QR code (?hotel=<token>) et obtient une
// interface adaptée au lieu :
//   - Mode Chambre (loc=room) → Room Service, Ménage, Spa, etc.
//   - Mode Restaurant (loc=restaurant) → Menu, Commander, Serveur
//   - Mode Piscine/Bar (loc=pool) → Cocktails, Snacks, Barman
//
// Voix Aminata : accueille le client au scan + guide les formulaires.
// Design Tropical/Resort : turquoise #06B6D4 + corail #F87171.
// ============================================================

import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Loader2, ArrowLeft, ArrowRight, Phone, MessageCircle, Plus, Minus,
  ShoppingBag, UtensilsCrossed, Bell, AlertTriangle, Star, MapPin,
  Waves, BedDouble, Sparkles, Shield, Navigation, Send, Check,
  Coffee, Droplet, ConciergeBell, KeyRound, Clock,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { parler } from '@/lib/staff-tts'
import { detectHotelLang, makeHotelT, buildWelcomeVoice, ttsLangCode, type HotelLang } from '@/lib/hotel-i18n'
import { setTtsLang } from '@/lib/staff-tts'

// --- Types ---

type HotelConfig = {
  name: string
  stars: number
  primaryColor: string
  accentColor: string
  phone: string | null
  whatsapp: string | null
  emergencyPhone: string | null
  conciergePhone: string | null
  googleReviewUrl: string | null
  lat: number | null
  lng: number | null
}

type HotelLocationInfo = {
  loc: string // room | restaurant | pool | bar | spa
  ref: string
  label: string | null
  guestName: string | null
  guestPhone: string | null
  checkIn: string | null
  checkOut: string | null
}

type MenuItem = {
  id: string
  name: string
  description: string | null
  category: string
  price: number
  priceLabel: string | null
  photoUrl: string | null
  prepTime: number
  isFeatured: boolean
}

type CartItem = {
  itemId: string
  name: string
  price: number
  qty: number
}

// --- Constants ---

const COLOR_TURQUOISE = '#06B6D4'
const COLOR_CORAIL = '#F87171'
const COLOR_DARK = '#064e3b'

const MENU_CAT_LABELS: Record<string, string> = {
  breakfast: 'Petit-déjeuner', starter: 'Entrées', main: 'Plats', dessert: 'Desserts',
  drink: 'Boissons', cocktail: 'Cocktails', snack: 'Snacks',
}

const MENU_CAT_EMOJI: Record<string, string> = {
  breakfast: '🥐', starter: '🥗', main: '🍽️', dessert: '🍰',
  drink: '🥤', cocktail: '🍹', snack: '🍔',
}

const SERVICE_REQUEST_TYPES = [
  { id: 'housekeeping', label: 'Ménage / Linge', emoji: '🧺', voice: 'Demande de ménage ou de linge. Indiquez ce dont vous avez besoin.' },
  { id: 'spa', label: 'Réservation Spa', emoji: '💆', voice: 'Réservation spa. Quel soin souhaitez-vous ?' },
  { id: 'restaurant_booking', label: 'Réservation Restaurant', emoji: '🍴', voice: 'Réservation au restaurant. Pour combien de personnes et à quelle heure ?' },
  { id: 'wakeup', label: 'Réveil', emoji: '⏰', voice: 'Réveil. À quelle heure souhaitez-vous être réveillé ?' },
  { id: 'laundry', label: 'Blanchisserie', emoji: '👔', voice: 'Service de blanchisserie. Indiquez les vêtements.' },
  { id: 'concierge', label: 'Conciergerie', emoji: '🛎️', voice: 'Demande à la conciergerie. Que puis-je faire pour vous ?' },
]

const INCIDENT_TYPES = [
  { id: 'maintenance', label: 'Maintenance', emoji: '🔧' },
  { id: 'cleanliness', label: 'Propreté', emoji: '🧹' },
  { id: 'noise', label: 'Nuisance sonore', emoji: '🔊' },
  { id: 'safety', label: 'Sécurité', emoji: '🚨' },
  { id: 'other', label: 'Autre', emoji: '📋' },
]

// --- Helpers ---

function formatFCFA(n: number): string {
  return n.toLocaleString('fr-FR') + ' FCFA'
}

// ============================================================
// Composant principal
// ============================================================

export function HotelScanView({ qrToken, onExit }: { qrToken: string; onExit: () => void }) {
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [config, setConfig] = useState<HotelConfig | null>(null)
  const [location, setLocation] = useState<HotelLocationInfo | null>(null)
  const [view, setView] = useState<'home' | 'menu' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge' | 'capsule'>('home')
  // Multi-langue FR/EN/ES — auto-détection navigateur + sélection manuelle
  const [lang, setLang] = useState<HotelLang>(() => detectHotelLang())
  const t = makeHotelT(lang)
  const changeLang = (l: HotelLang) => {
    setLang(l)
    setTtsLang(ttsLangCode(l))
    try { localStorage.setItem('hotel_lang', l) } catch { /* ignore */ }
  }
  // Restore saved language on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hotel_lang') as HotelLang | null
      if (saved && ['fr', 'en', 'es'].includes(saved)) {
        setLang(saved)
        setTtsLang(ttsLangCode(saved))
      } else {
        setTtsLang(ttsLangCode(detectHotelLang()))
      }
    } catch { /* ignore */ }
  }, [])

  // Fetch hotel config + location info
  const fetchConfig = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/hotel/config?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok && json.data) {
        setConfig(json.data.hotel ?? null)
        setLocation(json.data.location ?? null)
        // Voix Aminata — message d'accueil contextuel multilingue
        const loc = json.data.location
        const hotel = json.data.hotel
        if (loc && hotel) {
          setTimeout(() => {
            try {
              const welcome = buildWelcomeVoice(lang, loc.loc, loc.ref, hotel.name, loc.guestName)
              parler(welcome)
            } catch { /* ignore */ }
          }, 500)
        }
      } else {
        setError(json?.error ?? 'QR code introuvable')
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau.')
    } finally {
      setLoading(false)
    }
  }, [qrToken])

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0F172A] text-white">
        <Loader2 className="size-8 animate-spin text-[#06B6D4]" />
        <p className="text-sm text-white/60">Connexion à votre hôtel...</p>
      </div>
    )
  }

  if (error || !config || !location) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0F172A] px-6 text-center">
        <AlertTriangle className="size-12 text-[#F87171]" />
        <h1 className="text-xl font-bold text-white">QR code introuvable</h1>
        <p className="text-sm text-white/60">{error ?? 'Ce QR code nest pas valide ou a été désactivé.'}</p>
        <Button onClick={onExit} variant="outline">Retour</Button>
      </div>
    )
  }

  const loc = location.loc

  return (
    <div className="min-h-screen bg-[#0F172A]">
      {/* Header — thème sombre */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#1E293B] px-4 py-3 text-white shadow-md">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{config.name}</p>
            <p className="text-[10px] text-white/80">
              {loc === 'room' && `🛏️ ${t('room')} ${location.ref}`}
              {loc === 'restaurant' && `🍽️ ${t('restaurant')} ${location.ref}`}
              {loc === 'pool' && `🏊 ${location.label ?? t('pool') + ' ' + location.ref}`}
              {loc === 'bar' && `🍹 ${t('bar')} ${location.ref}`}
              {loc === 'spa' && `💆 ${t('spa')}`}
            </p>
          </div>
          {/* Language toggle FR/EN/ES */}
          <div className="flex shrink-0 items-center gap-1">
            {(['fr', 'en', 'es'] as HotelLang[]).map((l) => (
              <button
                key={l}
                onClick={() => changeLang(l)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase transition',
                  lang === l ? 'bg-white text-[#06B6D4]' : 'bg-white/20 text-white/70',
                )}
                aria-label={`Language ${l}`}
              >
                {l}
              </button>
            ))}
          </div>
          {location.guestName && loc === 'room' && (
            <p className="hidden shrink-0 truncate text-xs text-white/90 sm:block">👤 {location.guestName}</p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-4 pb-20">
        {/* Mode-specific content */}
        {loc === 'room' && <RoomMode config={config} location={location} qrToken={qrToken} view={view} setView={setView as (v: 'home' | 'menu' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge') => void} />}
        {loc === 'restaurant' && <RestaurantMode config={config} location={location} qrToken={qrToken} />}
        {(loc === 'pool' || loc === 'bar') && <PoolMode config={config} location={location} qrToken={qrToken} />}
        {loc === 'spa' && <SpaMode config={config} location={location} qrToken={qrToken} />}
      </main>

      {/* Sticky footer: Urgence + Conciergerie — thème sombre */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#1E293B] px-4 py-2 shadow-lg">
        <div className="mx-auto flex max-w-md items-center gap-2">
          <a
            href={`tel:${config.emergencyPhone ?? config.phone ?? ''}`}
            onClick={() => { try { parler(lang === 'en' ? "Emergency call started." : lang === 'es' ? "Llamada de emergencia iniciada." : "Appel d'urgence lancé.") } catch { /* ignore */ } }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-3 py-2.5 text-xs font-bold text-white"
          >
            <Shield className="size-4" /> {t('emergency')}
          </a>
          <a
            href={`tel:${config.conciergePhone ?? config.phone ?? ''}`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#064e3b] px-3 py-2.5 text-xs font-bold text-white"
          >
            <Phone className="size-4" /> {t('concierge')}
          </a>
          {config.whatsapp && (
            <a
              href={`https://wa.me/${config.whatsapp.replace(/[^\d]/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 py-2.5 text-xs font-bold text-white"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          )}
        </div>
      </footer>
    </div>
  )
}

// --- Welcome message builder ---

function buildWelcomeMessage(loc: HotelLocationInfo, hotelName: string): string {
  const hour = new Date().getHours()
  const greeting = hour < 6 ? 'Bonsoir' : hour < 18 ? 'Bonjour' : 'Bonsoir'
  if (loc.loc === 'room') {
    return `${greeting}, bienvenue à ${hotelName}. Vous êtes dans la chambre ${loc.ref}. ${loc.guestName ? `${loc.guestName}, ` : ''}scannez les services ci-dessous : room service, ménage, spa, ou signalez un problème. Je suis Aminata, votre assistante.`
  }
  if (loc.loc === 'restaurant') {
    return `${greeting}, bienvenue au restaurant de ${hotelName}. Vous êtes à la table ${loc.ref}. Consultez le menu et commandez directement depuis votre téléphone. Bon appétit !`
  }
  if (loc.loc === 'pool') {
    return `${greeting}, bienvenue à la piscine de ${hotelName}. Commandez vos cocktails et snacks directement depuis votre transat. Profitez bien !`
  }
  if (loc.loc === 'bar') {
    return `${greeting}, bienvenue au bar de ${hotelName}. Consultez la carte des cocktails et commandez directement.`
  }
  return `${greeting}, bienvenue à ${hotelName}.`
}

// ============================================================
// Mode Chambre
// ============================================================

function RoomMode({ config, location, qrToken, view, setView }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  view: 'home' | 'menu' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge'
  setView: (v: 'home' | 'menu' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge') => void
}) {
  if (view === 'menu') return <RoomServiceMenu qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'services') return <ServiceRequests qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'incidents') return <IncidentReport qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'feedback') return <FeedbackForm qrToken={qrToken} location={location} config={config} onBack={() => setView('home')} />
  if (view === 'tourism') return <TourismView qrToken={qrToken} config={config} onBack={() => setView('home')} />
  if (view === 'concierge') return <ConciergeChat qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'capsule') return <CapsuleView qrToken={qrToken} location={location} onBack={() => setView('home')} />

  // Default: service grid
  const services = [
    { id: 'menu', label: 'Room Service', emoji: '🍽️', desc: 'Commander à manger', color: '#06B6D4' },
    { id: 'services', label: 'Ménage / Spa', emoji: '🧺', desc: 'Services de chambre', color: '#F59E0B' },
    { id: 'concierge', label: 'Conciergerie', emoji: '🛎️', desc: 'Discuter avec la réception', color: '#064e3b' },
    { id: 'incidents', label: 'Signaler', emoji: '⚠️', desc: 'Problème / objet perdu', color: '#F87171' },
    { id: 'tourism', label: 'Tourisme', emoji: '🗺️', desc: "Découvrir la ville + retour hôtel", color: '#059669' },
    { id: 'capsule', label: 'Capsule Temporelle', emoji: '💌', desc: 'Message pour le prochain client', color: '#A855F7' },
    { id: 'feedback', label: 'Noter mon séjour', emoji: '⭐', desc: 'Laisser un avis', color: '#F59E0B' },
  ]

  return (
    <div className="space-y-4">
      {/* Welcome card — grande image hero sur thème sombre */}
      <div className="relative overflow-hidden rounded-2xl shadow-lg">
        <img
          src={loc === 'room' ? 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=200&fit=crop'
            : loc === 'restaurant' ? 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=200&fit=crop'
            : 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=400&h=200&fit=crop'}
          alt={config.name}
          className="h-32 w-full object-cover"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/50 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4">
          <p className="text-lg font-bold text-white drop-shadow-lg">{t('welcome')}{location.guestName ? `, ${location.guestName}` : ''}</p>
          <p className="text-xs text-white/80 drop-shadow">{t('room')} {location.ref} · {config.name}</p>
          {location.checkOut && (
            <p className="mt-0.5 text-[10px] text-white/60">{lang === 'en' ? 'Until' : lang === 'es' ? 'Hasta' : "Séjour jusqu'au"} {new Date(location.checkOut).toLocaleDateString('fr-FR')}</p>
          )}
        </div>
      </div>

      {/* Services grid */}
      <div className="grid grid-cols-2 gap-3">
        {services.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setView(s.id as typeof view)
              try { parler(`Vous avez choisi ${s.label}.`) } catch { /* ignore */ }
            }}
            className="flex flex-col items-center gap-2 rounded-2xl bg-[#1E293B] p-4 text-center shadow-sm transition hover:bg-[#334155]"
            style={{ borderTop: `3px solid ${s.color}` }}
          >
            <span className="text-3xl">{s.emoji}</span>
            <span className="text-sm font-bold text-white">{s.label}</span>
            <span className="text-[10px] text-white/50">{s.desc}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Room Service Menu (also used by Restaurant & Pool modes)
// ============================================================

function RoomServiceMenu({ qrToken, location, onBack }: {
  qrToken: string
  location: HotelLocationInfo
  onBack: () => void
}) {
  const { toast } = useToast()
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [cart, setCart] = useState<CartItem[]>([])
  const [category, setCategory] = useState<string>('all')
  const [submitting, setSubmitting] = useState(false)
  const [notes, setNotes] = useState('')
  const [paymentMode, setPaymentMode] = useState<'room' | 'onsite'>('room')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [guestPhone, setGuestPhone] = useState(location.guestPhone ?? '')
  const [showCart, setShowCart] = useState(false)

  const fetchMenu = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/menu?qrToken=${encodeURIComponent(qrToken)}&loc=${location.loc}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setItems(json.data.items ?? [])
    } catch { /* ignore */ }
    setLoading(false)
  }, [qrToken, location.loc])

  useEffect(() => { fetchMenu() }, [fetchMenu])

  const categories = useMemo(() => {
    const cats = new Set(items.map((i) => i.category))
    return ['all', ...Array.from(cats)]
  }, [items])

  const filtered = category === 'all' ? items : items.filter((i) => i.category === category)

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === item.id)
      if (existing) {
        return prev.map((c) => c.itemId === item.id ? { ...c, qty: c.qty + 1 } : c)
      }
      return [...prev, { itemId: item.id, name: item.name, price: item.price, qty: 1 }]
    })
  }

  const removeFromCart = (itemId: string) => {
    setCart((prev) => prev.flatMap((c) => {
      if (c.itemId !== itemId) return [c]
      if (c.qty > 1) return [{ ...c, qty: c.qty - 1 }]
      return []
    }))
  }

  const cartTotal = cart.reduce((sum, c) => sum + c.price * c.qty, 0)

  const submitOrder = async () => {
    if (cart.length === 0) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          items: cart,
          total: cartTotal,
          paymentMode,
          notes: notes.trim() || undefined,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre commande a été envoyée en cuisine. Préparation en cours.') } catch { /* ignore */ }
        toast({ title: 'Commande envoyée', description: `Réf ${json.data.order?.orderRef ?? ''}` })
        setCart([])
        setNotes('')
        setShowCart(false)
        onBack()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-12">
        <Loader2 className="size-6 animate-spin text-[#06B6D4]" />
        <p className="text-sm text-[#1A1A1A]/50">Chargement du menu...</p>
      </div>
    )
  }

  if (showCart) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setShowCart(false)}>
            <ArrowLeft className="size-4" /> Continuer
          </Button>
          <h2 className="text-sm font-bold text-[#064e3b]">Panier ({cart.length})</h2>
        </div>

        {/* Cart items */}
        <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
          {cart.map((c) => (
            <div key={c.itemId} className="flex items-center gap-2">
              <div className="flex-1">
                <p className="text-sm font-semibold text-[#064e3b]">{c.name}</p>
                <p className="text-xs text-[#1A1A1A]/50">{formatFCFA(c.price)}</p>
              </div>
              <button onClick={() => removeFromCart(c.itemId)} className="flex size-7 items-center justify-center rounded-lg bg-[#F87171]/10 text-[#F87171]">
                <Minus className="size-3" />
              </button>
              <span className="w-6 text-center text-sm font-bold">{c.qty}</span>
              <button onClick={() => addToCart({ id: c.itemId, name: c.name, description: null, category: '', price: c.price, priceLabel: null, photoUrl: null, prepTime: 0, isFeatured: false })} className="flex size-7 items-center justify-center rounded-lg bg-[#06B6D4]/10 text-[#06B6D4]">
                <Plus className="size-3" />
              </button>
            </div>
          ))}
          <div className="border-t border-[#EAE5DC] pt-2">
            <div className="flex justify-between text-sm font-bold text-[#064e3b]">
              <span>Total</span>
              <span>{formatFCFA(cartTotal)}</span>
            </div>
          </div>
        </div>

        {/* Guest info */}
        {location.loc === 'room' && (
          <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
            <label className="text-xs font-bold uppercase text-[#064e3b]">Nom</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)} onFocus={() => { try { parler('Votre nom pour la commande.') } catch { /* ignore */ } }}
              className="w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Votre nom" />
          </div>
        )}

        {/* Payment mode */}
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <label className="text-xs font-bold uppercase text-[#064e3b]">Paiement</label>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setPaymentMode('room')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'room' ? 'bg-[#06B6D4] text-white' : 'bg-[#F0FDFA] text-[#1A1A1A]/60')}>
              Porté sur la chambre
            </button>
            <button onClick={() => setPaymentMode('onsite')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'onsite' ? 'bg-[#06B6D4] text-white' : 'bg-[#F0FDFA] text-[#1A1A1A]/60')}>
              Sur place
            </button>
          </div>
        </div>

        {/* Notes */}
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <label className="text-xs font-bold uppercase text-[#064e3b]">Notes (optionnel)</label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} onFocus={() => { try { parler('Ajoutez des notes, par exemple sans oignon.') } catch { /* ignore */ } }}
            className="mt-1" placeholder="Ex: sans oignon, bien cuit..." rows={2} />
        </div>

        <Button onClick={submitOrder} disabled={submitting || cart.length === 0} className="w-full bg-[#06B6D4] py-6 text-base hover:bg-[#0891B2]">
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Commander ({formatFCFA(cartTotal)})
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Back button */}
      {location.loc === 'room' && (
        <Button size="sm" variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
      )}

      {/* Category filter */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition',
              category === cat ? 'bg-[#06B6D4] text-white' : 'bg-white text-[#1A1A1A]/60',
            )}
          >
            {cat === 'all' ? '🍽️ Tout' : `${MENU_CAT_EMOJI[cat] ?? ''} ${MENU_CAT_LABELS[cat] ?? cat}`}
          </button>
        ))}
      </div>

      {/* Menu items */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#1A1A1A]/40">Aucun plat disponible</p>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
              {item.photoUrl ? (
                <img src={item.photoUrl} alt={item.name} className="size-16 rounded-lg object-cover" />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-lg bg-[#F0FDFA] text-2xl">
                  {MENU_CAT_EMOJI[item.category] ?? '🍽️'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#064e3b]">{item.name}</p>
                {item.description && <p className="text-[10px] text-[#1A1A1A]/50 line-clamp-2">{item.description}</p>}
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-xs font-bold text-[#F87171]">{formatFCFA(item.price)}</span>
                  <span className="text-[10px] text-[#1A1A1A]/40">⏱️ {item.prepTime}min</span>
                </div>
              </div>
              <button
                onClick={() => addToCart(item)}
                className="flex size-9 items-center justify-center rounded-lg bg-[#06B6D4] text-white transition hover:bg-[#0891B2]"
              >
                <Plus className="size-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Floating cart bar */}
      {cart.length > 0 && (
        <button
          onClick={() => setShowCart(true)}
          className="fixed bottom-16 left-1/2 z-20 flex w-[90%] max-w-md -translate-x-1/2 items-center justify-between rounded-xl bg-[#064e3b] px-4 py-3 text-white shadow-lg"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag className="size-4" /> {cart.reduce((s, c) => s + c.qty, 0)} article(s)
          </span>
          <span className="text-sm font-bold">{formatFCFA(cartTotal)}</span>
        </button>
      )}
    </div>
  )
}

// ============================================================
// Mode Restaurant
// ============================================================

function RestaurantMode({ config, location, qrToken }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
}) {
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl shadow-lg">
        <img src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=200&fit=crop" alt="Restaurant" className="h-32 w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/50 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4">
          <p className="text-lg font-bold text-white drop-shadow-lg">🍽️ Table {location.ref}</p>
          <p className="text-xs text-white/80 drop-shadow">{config.name} — Restaurant</p>
        </div>
      </div>
      <RoomServiceMenu qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <a href={`tel:${config.conciergePhone ?? config.phone ?? ''}`} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1E293B] px-3 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#334155]">
          <ConciergeBell className="size-4" /> Appeler Serveur
        </a>
      </div>
    </div>
  )
}

// ============================================================
// Mode Piscine / Bar
// ============================================================

function PoolMode({ config, location, qrToken }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
}) {
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl shadow-lg">
        <img src="https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=400&h=200&fit=crop" alt="Piscine" className="h-32 w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/50 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4">
          <p className="text-lg font-bold text-white drop-shadow-lg">🍹 {location.label ?? 'Bar Piscine ' + location.ref}</p>
          <p className="text-xs text-white/80 drop-shadow">{config.name}</p>
        </div>
      </div>
      <RoomServiceMenu qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <a href={`tel:${config.conciergePhone ?? config.phone ?? ''}`} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1E293B] px-3 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#334155]">
          <Coffee className="size-4" /> Appeler Barman
        </a>
      </div>
    </div>
  )
}

// ============================================================
// Mode Spa
// ============================================================

function SpaMode({ config, location, qrToken }: { config: HotelConfig; location: HotelLocationInfo; qrToken: string }) {
  return <ServiceRequests qrToken={qrToken} location={location} onBack={() => {}} />
}

// ============================================================
// Service Requests (Ménage, Spa, etc.)
// ============================================================

function ServiceRequests({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [details, setDetails] = useState('')
  const [preferredTime, setPreferredTime] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!selectedType) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type: selectedType,
          details: details.trim() || undefined,
          preferredTime: preferredTime.trim() || undefined,
          guestName: guestName.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre demande a été envoyée à la réception.') } catch { /* ignore */ }
        toast({ title: 'Demande envoyée', description: `Réf ${json.data.request?.requestRef ?? ''}` })
        onBack()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  if (selectedType) {
    const svc = SERVICE_REQUEST_TYPES.find((s) => s.id === selectedType)
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setSelectedType(null)}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
        <h2 className="text-lg font-bold text-[#064e3b]">{svc?.emoji} {svc?.label}</h2>
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Détails</label>
            <Textarea value={details} onChange={(e) => setDetails(e.target.value)} onFocus={() => { try { parler(svc?.voice ?? 'Décrivez votre demande.') } catch { /* ignore */ } }}
              className="mt-1" placeholder="Décrivez votre demande..." rows={3} />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Heure souhaitée (optionnel)</label>
            <input value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} onFocus={() => { try { parler('Heure souhaitée.') } catch { /* ignore */ } }}
              className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Ex: 14h00" />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Nom</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Votre nom" />
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className="w-full bg-[#06B6D4] py-5 hover:bg-[#0891B2]">
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Envoyer la demande
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className="text-lg font-bold text-[#064e3b]">Services de chambre</h2>
      <div className="grid grid-cols-2 gap-3">
        {SERVICE_REQUEST_TYPES.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSelectedType(s.id)
              try { parler(s.voice) } catch { /* ignore */ }
            }}
            className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center shadow-sm"
          >
            <span className="text-3xl">{s.emoji}</span>
            <span className="text-xs font-bold text-[#064e3b]">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Incident Report
// ============================================================

function IncidentReport({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const [type, setType] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!type) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          type,
          description: description.trim() || undefined,
          guestName: guestName.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler("Votre signalement a été envoyé. L'équipe intervient.") } catch { /* ignore */ }
        toast({ title: 'Signalement envoyé', description: `Réf ${json.data.incident?.incidentRef ?? ''}` })
        onBack()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className="text-lg font-bold text-[#F87171]">⚠️ Signaler un problème</h2>
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <div>
          <label className="text-xs font-bold uppercase text-[#064e3b]">Type de problème</label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {INCIDENT_TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => { setType(t.id); try { parler(`Vous signalez ${t.label}`) } catch { /* ignore */ } }}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition',
                  type === t.id ? 'bg-[#F87171] text-white' : 'bg-[#F0FDFA] text-[#1A1A1A]/60',
                )}
              >
                {t.emoji} {t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-[#064e3b]">Description</label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} onFocus={() => { try { parler('Décrivez le problème.') } catch { /* ignore */ } }}
            className="mt-1" placeholder="Décrivez le problème..." rows={3} />
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-[#064e3b]">Nom (optionnel)</label>
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Votre nom" />
        </div>
      </div>
      <Button onClick={handleSubmit} disabled={submitting || !type} className="w-full bg-[#F87171] py-5 hover:bg-[#DC2626]">
        {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        Envoyer le signalement
      </Button>
    </div>
  )
}

// ============================================================
// Feedback Form (with Google Avis redirect)
// ============================================================

function FeedbackForm({ qrToken, location, config, onBack }: {
  qrToken: string
  location: HotelLocationInfo
  config: HotelConfig
  onBack: () => void
}) {
  const { toast } = useToast()
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [googleRedirect, setGoogleRedirect] = useState(false)

  const handleSubmit = async () => {
    if (stars === 0) {
      toast({ title: 'Note requise', description: 'Sélectionnez 1 à 5 étoiles.' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          stars,
          comment: comment.trim() || undefined,
          guestName: guestName.trim() || undefined,
          roomNumber: location.loc === 'room' ? location.ref : undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        if (stars >= 4 && config.googleReviewUrl) {
          setGoogleRedirect(true)
          try { parler('Merci pour votre avis. Vous pouvez maintenant laisser un avis public sur Google.') } catch { /* ignore */ }
        } else {
          try { parler('Merci pour votre feedback. Nous prenons vos remarques en compte.') } catch { /* ignore */ }
          toast({ title: 'Avis envoyé', description: 'Merci pour votre feedback !' })
          onBack()
        }
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  if (googleRedirect && config.googleReviewUrl) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#059669] to-[#047857] p-6 text-center text-white shadow-lg">
          <Star className="mx-auto size-12 fill-white" />
          <p className="mt-3 text-sm font-bold">Merci pour votre avis positif !</p>
          <p className="mt-1 text-xs text-white/80">Votre note nous encourage. Partagez votre expérience sur Google Avis pour aider d'autres voyageurs.</p>
        </div>
        <a
          href={config.googleReviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4285F4] py-4 text-sm font-bold text-white"
        >
          <Star className="size-5" /> Laisser un avis Google
        </a>
        <Button variant="outline" className="w-full" onClick={onBack}>Plus tard</Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className="text-lg font-bold text-[#064e3b]">⭐ Noter mon séjour</h2>
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <div className="text-center">
          <label className="text-xs font-bold uppercase text-[#064e3b]">Votre note</label>
          <div className="mt-2 flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                onClick={() => { setStars(s); try { parler(`${s} étoile${s > 1 ? 's' : ''}`) } catch { /* ignore */ } }}
              >
                <Star className={cn('size-8 transition', s <= stars ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#1A1A1A]/20')} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-[#064e3b]">Commentaire (optionnel)</label>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} onFocus={() => { try { parler('Laissez un commentaire.') } catch { /* ignore */ } }}
            className="mt-1" placeholder="Votre expérience..." rows={3} />
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-[#064e3b]">Nom (optionnel)</label>
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Votre nom" />
        </div>
      </div>
      <Button onClick={handleSubmit} disabled={submitting || stars === 0} className="w-full bg-[#06B6D4] py-5 hover:bg-[#0891B2]">
        {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        Envoyer mon avis
      </Button>
    </div>
  )
}

// ============================================================
// Tourism View
// ============================================================

function TourismView({ qrToken, config, onBack }: { qrToken: string; config: HotelConfig; onBack: () => void }) {
  const [places, setPlaces] = useState<Array<{ id: string; name: string; category: string; description: string | null; distance: string | null; lat: number | null; lng: number | null; isFeatured: boolean }>>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/hotel/tourism?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => { if (json?.ok) setPlaces(json.data.places ?? []) })
      .finally(() => setLoading(false))
  }, [qrToken])

  const catColors: Record<string, string> = {
    culture: '#6B4C9A', gastronomy: '#F59E0B', shopping: '#F87171',
    nightlife: '#0D4FA5', nature: '#059669', beach: '#06B6D4', monument: '#92400E', other: '#666',
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className="text-lg font-bold text-[#064e3b]">🗺️ Découvrir la ville</h2>

      {/* Retour à l'hôtel — GPS + adresse + appel réception (sécurité batterie/data) */}
      <div className="rounded-2xl bg-gradient-to-br from-[#06B6D4] to-[#0891B2] p-5 text-white shadow-lg">
        <div className="mb-3 flex items-center gap-2">
          <Navigation className="size-6" />
          <div>
            <p className="text-sm font-bold">Retour à l'hôtel</p>
            <p className="text-[10px] text-white/80">{config.name}</p>
          </div>
        </div>
        {/* Adresse complète en clair (sécurité batterie/data) */}
        {config.lat && config.lng && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${config.lat},${config.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/20 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/30"
          >
            <Navigation className="size-4" /> Itinéraire GPS Google Maps
          </a>
        )}
        {/* Appel direct réception (à côté du GPS) */}
        <a
          href={`tel:${config.conciergePhone ?? config.phone ?? ''}`}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/20 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/30"
        >
          <Phone className="size-4" /> Appeler la réception
        </a>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#06B6D4]" /></div>
      ) : (
        <div className="space-y-2">
          {places.map((p) => (
            <div key={p.id} className="rounded-2xl bg-white p-3 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#064e3b]">{p.name}</p>
                  <Badge className="mt-1 text-[10px]" style={{ backgroundColor: `${catColors[p.category] ?? '#666'}15`, color: catColors[p.category] ?? '#666' }}>
                    {p.category}
                  </Badge>
                  {p.description && <p className="mt-1 text-xs text-[#1A1A1A]/60">{p.description}</p>}
                  {p.distance && <p className="mt-1 text-[10px] text-[#1A1A1A]/40">📍 {p.distance}</p>}
                </div>
                {p.lat && p.lng && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex size-8 items-center justify-center rounded-lg bg-[#06B6D4]/10 text-[#06B6D4]"
                  >
                    <Navigation className="size-4" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================
// Concierge Chat
// ============================================================

function ConciergeChat({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const [messages, setMessages] = useState<Array<{ id: string; message: string; sender: string; createdAt: string }>>([])
  const [input, setInput] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [sending, setSending] = useState(false)

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/hotel/concierge?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json?.ok) setMessages(json.data.messages ?? [])
    } catch { /* ignore */ }
  }, [qrToken])

  useEffect(() => {
    fetchMessages()
    const interval = setInterval(fetchMessages, 5000)
    return () => clearInterval(interval)
  }, [fetchMessages])

  const send = async () => {
    if (!input.trim()) return
    setSending(true)
    try {
      const res = await fetch('/api/hotel/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          message: input.trim(),
          guestName: guestName.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        setInput('')
        fetchMessages()
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Envoi impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-[70vh] flex-col space-y-3">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className="text-lg font-bold text-[#064e3b]">🛎️ Conciergerie</h2>
      <div className="flex-1 space-y-2 overflow-y-auto rounded-2xl bg-white p-3 shadow-sm">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#1A1A1A]/40">Aucun message. Écrivez à la réception !</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn('flex', m.sender === 'guest' ? 'justify-end' : 'justify-start')}>
              <div className={cn(
                'max-w-[80%] rounded-2xl px-3 py-2 text-xs',
                m.sender === 'guest' ? 'bg-[#06B6D4] text-white' : 'bg-[#F0FDFA] text-[#1A1A1A]',
              )}>
                <p>{m.message}</p>
                <p className="mt-1 text-[8px] opacity-60">{new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !sending) send() }}
          onFocus={() => { try { parler('Écrivez votre message à la conciergerie.') } catch { /* ignore */ } }}
          className="flex-1 rounded-xl border border-[#EAE5DC] px-3 py-2 text-sm"
          placeholder="Votre message..."
        />
        <Button onClick={send} disabled={sending || !input.trim()} className="bg-[#06B6D4] hover:bg-[#0891B2]">
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

// ============================================================
// Capsule Temporelle — Message pour le prochain client
// ------------------------------------------------------------
// Le client découvre un message laissé par le précédent client
// dans la même chambre, puis peut laisser le sien.
// Crée une connexion humaine entre les voyageurs.
// ============================================================

function CapsuleView({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const [discovery, setDiscovery] = useState<{ guestName: string | null; message: string; mood: string; createdAt: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [mood, setMood] = useState('positive')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // Discover existing capsule
  useEffect(() => {
    fetch(`/api/hotel/capsule?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && json.data?.capsule) {
          setDiscovery(json.data.capsule)
        }
      })
      .finally(() => setLoading(false))
  }, [qrToken])

  const handleSubmit = async () => {
    if (message.trim().length < 5) {
      toast({ title: 'Message trop court', description: 'Min. 5 caractères' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/hotel/capsule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          message: message.trim(),
          guestName: guestName.trim() || undefined,
          mood,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre capsule temporelle a été déposée. Le prochain client la découvrira.') } catch { /* ignore */ }
        toast({ title: 'Capsule déposée !', description: 'Le prochain client la découvrira à son arrivée.' })
        setSubmitted(true)
      } else {
        toast({ title: 'Erreur', description: json?.error ?? 'Dépôt impossible', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erreur réseau', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const moodEmoji: Record<string, string> = { positive: '😊', neutral: '中性', romantic: '❤️', family: '👨‍👩‍👧', business: '💼', celebration: '🎉' }

  if (submitted) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="size-4" /> Retour</Button>
        <div className="rounded-2xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] p-8 text-center text-white shadow-lg">
          <span className="text-6xl">💌</span>
          <h2 className="mt-4 text-xl font-bold">Capsule temporelle déposée !</h2>
          <p className="mt-2 text-sm text-white/80">Le prochain client dans la chambre {location.ref} découvrira votre message à son arrivée.</p>
        </div>
        <Button onClick={onBack} className="w-full bg-[#A855F7] hover:bg-[#7C3AED]">Retour aux services</Button>
      </div>
    )
  }

  if (showForm) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}><ArrowLeft className="size-4" /> Retour</Button>
        <h2 className="text-lg font-bold text-[#A855F7]">💌 Laisser un message</h2>
        <p className="text-xs text-[#1A1A1A]/60">Le prochain client dans la chambre {location.ref} découvrira votre message à son arrivée. Créez une connexion humaine entre voyageurs !</p>
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Votre message *</label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} onFocus={() => { try { parler('Écrivez un message pour le prochain client.') } catch { /* ignore */ } }}
              className="mt-1" placeholder="Cher futur voyageur, ne manquez pas le coucher de soleil depuis le balcon..." rows={4} maxLength={500} />
            <p className="text-right text-[10px] text-[#1A1A1A]/40">{message.length}/500</p>
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Votre nom (optionnel)</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAE5DC] px-3 py-2 text-sm" placeholder="Anonyme" />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-[#064e3b]">Humeur</label>
            <div className="mt-2 flex gap-2">
              {Object.entries(moodEmoji).map(([id, emoji]) => (
                <button key={id} onClick={() => setMood(id)}
                  className={cn('flex size-10 items-center justify-center rounded-lg text-lg transition', mood === id ? 'bg-[#A855F7] ring-2 ring-[#A855F7]' : 'bg-[#F0FDFA]')}>
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className="w-full bg-[#A855F7] py-5 hover:bg-[#7C3AED]">
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Déposer ma capsule
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="size-4" /> Retour</Button>
      <h2 className="text-lg font-bold text-[#A855F7]">💌 Capsule Temporelle</h2>

      {/* Discovery — message from previous guest */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#A855F7]" /></div>
      ) : discovery ? (
        <div className="rounded-2xl bg-gradient-to-br from-[#A855F7]/10 to-[#7C3AED]/5 p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-2xl">{moodEmoji[discovery.mood] ?? '💌'}</span>
            <div>
              <p className="text-xs font-bold text-[#A855F7]">Message d'un précédent voyageur</p>
              <p className="text-[10px] text-[#1A1A1A]/50">{discovery.guestName ?? 'Anonyme'} · {new Date(discovery.createdAt).toLocaleDateString('fr-FR')}</p>
            </div>
          </div>
          <p className="text-sm italic leading-relaxed text-[#1A1A1A]/80">"{discovery.message}"</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#F0FDFA] p-6 text-center">
          <span className="text-4xl">📭</span>
          <p className="mt-2 text-sm font-semibold text-[#064e3b]">Aucun message trouvé</p>
          <p className="text-xs text-[#1A1A1A]/50">Soyez le premier à laisser une capsule pour le prochain client !</p>
        </div>
      )}

      {/* Leave a message button */}
      <button onClick={() => { setShowForm(true); try { parler('Laissez un message pour le prochain client de cette chambre.') } catch { /* ignore */ } }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#A855F7] to-[#7C3AED] py-4 text-sm font-bold text-white shadow-md transition hover:shadow-lg">
        <Send className="size-4" /> Laisser un message pour le prochain client
      </button>
    </div>
  )
}
