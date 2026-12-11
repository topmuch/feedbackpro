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
//
// 2025 — Refonte visuelle :
//   • Mode sombre / mode clair (bascule dans l'en-tête, persistée)
//   • TOUTES les icônes / émojis remplacés par de VRAIES PHOTOS
//     haute qualité (Unsplash) — voir src/lib/hotel-images.ts
//   • Grandes images héro + grilles de photos (plats circulaires)
// ============================================================

import { useEffect, useState, useCallback, useMemo, useRef, createContext, useContext } from 'react'
import {
  Loader2, ArrowLeft, ArrowRight, Phone, MessageCircle, Plus, Minus,
  ShoppingBag, AlertTriangle, Star, Navigation, Send,
  Sun, Moon, BellRing, Mic, Square, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { parler } from '@/lib/staff-tts'
import { detectHotelLang, makeHotelT, buildWelcomeVoice, ttsLangCode, type HotelLang } from '@/lib/hotel-i18n'
import { setTtsLang } from '@/lib/staff-tts'
import {
  HERO_IMAGES, HERO_HOTEL,
  dishImageSources, categoryImageSources,
  serviceImageSources, roomCardImageSources,
  incidentImageSources, tourismImageSources,
} from '@/lib/hotel-images'

// --- Types ---

type HotelConfig = {
  name: string
  stars: number
  logoUrl?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  seoKeywords?: string | null
  primaryColor: string
  accentColor: string
  phone: string | null
  whatsapp: string | null
  emergencyPhone: string | null
  conciergePhone: string | null
  googleReviewUrl: string | null
  lat: number | null
  lng: number | null
  bannerRoomUrl: string | null
  bannerRestaurantUrl: string | null
  bannerPoolUrl: string | null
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

const MENU_CAT_LABELS: Record<string, string> = {
  breakfast: 'Petit-déjeuner', starter: 'Entrées', main: 'Plats', dessert: 'Desserts',
  drink: 'Boissons', cocktail: 'Cocktails', snack: 'Snacks',
}

const SERVICE_REQUEST_TYPES = [
  { id: 'housekeeping', label: 'Ménage / Linge', voice: 'Demande de ménage ou de linge. Indiquez ce dont vous avez besoin.' },
  { id: 'spa', label: 'Réservation Spa', voice: 'Réservation spa. Quel soin souhaitez-vous ?' },
  { id: 'restaurant_booking', label: 'Réservation Restaurant', voice: 'Réservation au restaurant. Pour combien de personnes et à quelle heure ?' },
  { id: 'wakeup', label: 'Réveil', voice: 'Réveil. À quelle heure souhaitez-vous être réveillé ?' },
  { id: 'laundry', label: 'Blanchisserie', voice: 'Service de blanchisserie. Indiquez les vêtements.' },
  { id: 'concierge', label: 'Conciergerie', voice: 'Demande à la conciergerie. Que puis-je faire pour vous ?' },
]

const INCIDENT_TYPES = [
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'cleanliness', label: 'Propreté' },
  { id: 'noise', label: 'Nuisance sonore' },
  { id: 'safety', label: 'Sécurité' },
  { id: 'other', label: 'Autre' },
]

// ============================================================
// Thème sombre / clair — context + palette
// ============================================================

type HotelTheme = 'dark' | 'light'

const HotelThemeCtx = createContext<{ theme: HotelTheme; toggle: () => void; p: Palette }>({
  theme: 'dark',
  toggle: () => {},
  p: paletteFor('dark'),
})

type Palette = {
  page: string
  header: string
  card: string
  cardSoft: string
  textMain: string
  textSoft: string
  textFaint: string
  input: string
  chip: string
  chipOn: string
  footer: string
  overlayFrom: string
  divider: string
  btnTurquoise: string
  btnDark: string
  btnOutline: string
}

function paletteFor(theme: HotelTheme): Palette {
  if (theme === 'dark') {
    return {
      page: 'bg-[#0B1424] text-white',
      header: 'bg-[#111C30]/95 backdrop-blur-md border-b border-white/10',
      card: 'bg-[#16223A] border border-white/10',
      cardSoft: 'bg-white/[0.06] border border-white/10',
      textMain: 'text-white',
      textSoft: 'text-white/60',
      textFaint: 'text-white/40',
      input: 'bg-white/[0.06] border-white/15 text-white placeholder:text-white/30',
      chip: 'bg-white/10 text-white/70',
      chipOn: 'bg-[#06B6D4] text-white',
      footer: 'bg-[#111C30]/95 backdrop-blur-md border-t border-white/10',
      overlayFrom: 'from-[#0B1424] via-[#0B1424]/45 to-transparent',
      divider: 'border-white/10',
      btnTurquoise: 'bg-[#06B6D4] text-white hover:bg-[#0FA8C6]',
      btnDark: 'bg-[#1B2A44] text-white hover:bg-[#243656]',
      btnOutline: 'border-white/20 bg-transparent text-white hover:bg-white/10',
    }
  }
  return {
    page: 'bg-[#F7F5F0] text-[#14243B]',
    header: 'bg-white/95 backdrop-blur-md border-b border-[#14243B]/10',
    card: 'bg-white border border-[#14243B]/10 shadow-sm',
    cardSoft: 'bg-[#14243B]/[0.04] border border-[#14243B]/10',
    textMain: 'text-[#14243B]',
    textSoft: 'text-[#14243B]/60',
    textFaint: 'text-[#14243B]/40',
    input: 'bg-white border-[#14243B]/15 text-[#14243B] placeholder:text-[#14243B]/30',
    chip: 'bg-[#14243B]/[0.08] text-[#14243B]/70',
    chipOn: 'bg-[#06B6D4] text-white',
    footer: 'bg-white/95 backdrop-blur-md border-t border-[#14243B]/10',
    overlayFrom: 'from-[#1A2B45] via-[#1A2B45]/40 to-transparent',
    divider: 'border-[#14243B]/10',
    btnTurquoise: 'bg-[#06B6D4] text-white hover:bg-[#0891B2]',
    btnDark: 'bg-[#14243B] text-white hover:bg-[#1F3557]',
    btnOutline: 'border-[#14243B]/20 bg-transparent text-[#14243B] hover:bg-[#14243B]/5',
  }
}

/** Image intelligente : chaîne de secours — jamais d'image cassée. */
function SmartImg({ sources, alt, className, imgClassName }: {
  sources: string[]
  alt: string
  className?: string
  imgClassName?: string
}) {
  const [idx, setIdx] = useState(0)
  if (idx >= sources.length) {
    return (
      <div
        className={cn('flex items-center justify-center bg-gradient-to-br from-[#06B6D4]/40 via-[#0891B2]/30 to-[#F87171]/40', className)}
        aria-label={alt}
        role="img"
      >
        <span className="text-[10px] font-bold text-white/90">{alt.slice(0, 3).toUpperCase()}</span>
      </div>
    )
  }
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img
        src={sources[idx]}
        alt={alt}
        className={cn('size-full object-cover', imgClassName)}
        loading="lazy"
        onError={() => setIdx((i) => i + 1)}
      />
    </div>
  )
}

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
  // Dialogue contact (Réception / Conciergerie / Urgence / Serveur / Barman)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  // Multi-langue FR/EN/ES — auto-détection navigateur + sélection manuelle
  const [lang, setLang] = useState<HotelLang>(() => detectHotelLang())
  const t = makeHotelT(lang)
  // Thème sombre / clair — persisté, sombre par défaut (design resort)
  const [theme, setTheme] = useState<HotelTheme>('dark')
  const p = useMemo(() => paletteFor(theme), [theme])
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      try { localStorage.setItem('hotel_theme', next) } catch { /* ignore */ }
      return next
    })
  }, [])
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hotel_theme')
      if (saved === 'dark' || saved === 'light') setTheme(saved)
    } catch { /* ignore */ }
  }, [])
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
      <div className={cn('flex min-h-screen flex-col items-center justify-center gap-3', p.page)}>
        <Loader2 className="size-8 animate-spin text-[#06B6D4]" />
        <p className={cn('text-sm', p.textSoft)}>Connexion à votre hôtel...</p>
      </div>
    )
  }

  if (error || !config || !location) {
    return (
      <div className={cn('flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center', p.page)}>
        <AlertTriangle className="size-12 text-[#F87171]" />
        <h1 className={cn('text-xl font-bold', p.textMain)}>QR code introuvable</h1>
        <p className={cn('text-sm', p.textSoft)}>{error ?? 'Ce QR code nest pas valide ou a été désactivé.'}</p>
        <Button onClick={onExit} variant="outline" className={p.btnOutline}>Retour</Button>
      </div>
    )
  }

  const loc = location.loc
  const heroSources = HERO_IMAGES[loc] ?? HERO_HOTEL

  const locLabel =
    loc === 'room' ? `${t('room')} ${location.ref}`
    : loc === 'restaurant' ? `${t('restaurant')} ${location.ref}`
    : loc === 'pool' ? (location.label ?? `${t('pool')} ${location.ref}`)
    : loc === 'bar' ? `${t('bar')} ${location.ref}`
    : loc === 'spa' ? t('spa')
    : ''

  return (
    <HotelThemeCtx.Provider value={{ theme, toggle: toggleTheme, p }}>
      <div className={cn('min-h-screen transition-colors', p.page)}>
        {/* Header — sombre / clair */}
        <header className={cn('sticky top-0 z-30 px-4 py-3 shadow-md', p.header)}>
          <div className="mx-auto flex max-w-md items-center justify-between gap-2">
            {/* Logo de l'hôtel (paramétrable dans Paramètres du dashboard) */}
            {config.logoUrl ? (
              <img
                src={config.logoUrl}
                alt={`Logo ${config.name}`}
                className="size-9 shrink-0 rounded-lg border border-white/15 bg-white/70 object-contain p-0.5"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-bold', p.textMain)}>{config.name}</p>
              <p className={cn('truncate text-[10px]', p.textSoft)}>{locLabel}</p>
            </div>
            {/* Language toggle FR/EN/ES */}
            <div className="flex shrink-0 items-center gap-1">
              {(['fr', 'en', 'es'] as HotelLang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => changeLang(l)}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase transition',
                    lang === l ? 'bg-[#06B6D4] text-white' : cn(p.chip, 'hover:opacity-80'),
                  )}
                  aria-label={`Language ${l}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {/* Basculer sombre / clair */}
            <button
              onClick={toggleTheme}
              className={cn('flex size-8 shrink-0 items-center justify-center rounded-full transition', p.chip, 'hover:opacity-80')}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-md px-4 py-4 pb-24">
          {/* Mode-specific content */}
          {loc === 'room' && <RoomMode config={config} location={location} qrToken={qrToken} view={view} setView={setView as (v: 'home' | 'menu' | 'services' | 'incidents' | 'feedback' | 'tourism' | 'concierge') => void} />}
          {loc === 'restaurant' && <RestaurantMode config={config} location={location} qrToken={qrToken} lang={lang} />}
          {(loc === 'pool' || loc === 'bar') && <PoolMode config={config} location={location} qrToken={qrToken} lang={lang} />}
          {loc === 'spa' && <SpaMode config={config} location={location} qrToken={qrToken} />}
        </main>

        {/* Sticky footer: Réception + Conciergerie + Urgence */}
        <footer className={cn('fixed bottom-0 left-0 right-0 z-30 px-4 py-2 shadow-lg', p.footer)}>
          <div className="mx-auto flex max-w-md items-center gap-2">
            <button
              onClick={() => { setContactTarget('reception'); try { parler('Réception. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#064e3b] px-3 py-2.5 text-xs font-bold text-white"
            >
              <Phone className="size-4" /> {t('reception')}
            </button>
            <button
              onClick={() => { setContactTarget('concierge'); try { parler('Conciergerie. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#06B6D4] px-3 py-2.5 text-xs font-bold text-white"
            >
              <Phone className="size-4" /> {t('concierge')}
            </button>
            <button
              onClick={() => { setContactTarget('emergency'); try { parler('Urgence. Souhaitez-vous appeler ou envoyer une alerte ?') } catch { /* ignore */ } }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-3 py-2.5 text-xs font-bold text-white"
            >
              <AlertTriangle className="size-4" /> {t('emergency')}
            </button>
          </div>
        </footer>

        {/* Dialogue : Appeler ou envoyer une notification (wallboard) */}
        {contactTarget && (
          <ContactActionDialog
            target={contactTarget}
            config={config}
            qrToken={qrToken}
            lang={lang}
            onClose={() => setContactTarget(null)}
          />
        )}
      </div>
    </HotelThemeCtx.Provider>
  )
}

// ============================================================
// Hero contextuel — grande image réelle par lieu
// ============================================================

function LocationHero({ loc, hotelName, title, subtitle, checkOut, heroSources, bannerUrl }: {
  loc: string
  hotelName: string
  title: string
  subtitle: string
  checkOut?: string | null
  heroSources: string[]
  bannerUrl?: string | null
}) {
  const { p } = useContext(HotelThemeCtx)
  void loc
  // Bannière personnalisée (onglet Bannière du dashboard) en priorité,
  // avec chaîne de secours vers les photos Unsplash par défaut.
  const sources = bannerUrl ? [bannerUrl, ...heroSources] : heroSources
  return (
    <div className="relative overflow-hidden rounded-3xl shadow-xl">
      <SmartImg sources={sources} alt={hotelName} className="h-48 w-full" />
      <div className={cn('absolute inset-0 bg-gradient-to-t', p.overlayFrom)} />
      <div className="absolute bottom-4 left-4 right-4">
        <p className="text-xl font-extrabold text-white drop-shadow-lg">{title}</p>
        <p className="text-xs font-medium text-white/85 drop-shadow">{subtitle}</p>
        {checkOut && (
          <p className="mt-0.5 text-[10px] text-white/65">Séjour jusqu'au {new Date(checkOut).toLocaleDateString('fr-FR')}</p>
        )}
      </div>
    </div>
  )
}

// ============================================================
// ContactActionDialog — Appeler OU notifier le wallboard
// ------------------------------------------------------------
// Depuis le footer QR (Réception / Conciergerie / Urgence) et les
// boutons "Appeler le serveur / barman", le client choisit :
//   1. Appeler maintenant (tel:)
//   2. Envoyer une notification → wallboard + dashboard (HotelAlert)
//   3. WhatsApp (si configuré)
// ============================================================

type ContactTarget = 'reception' | 'concierge' | 'emergency' | 'call_waiter' | 'call_barman'

const CONTACT_META: Record<ContactTarget, {
  title: string
  desc: string
  alertType: string
  alertLabel: string
  phoneOf: (c: HotelConfig) => string | null
  accent: string
}> = {
  reception: {
    title: 'Réception',
    desc: 'Joindre la réception de l\u2019hôtel',
    alertType: 'reception',
    alertLabel: 'Réception',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#064e3b',
  },
  concierge: {
    title: 'Conciergerie',
    desc: 'Demandes, conseils, réservations',
    alertType: 'concierge',
    alertLabel: 'Conciergerie',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#06B6D4',
  },
  emergency: {
    title: 'Urgence',
    desc: 'Assistance immédiate 24/7',
    alertType: 'emergency',
    alertLabel: 'Urgence',
    phoneOf: (c) => c.emergencyPhone ?? c.phone,
    accent: '#DC2626',
  },
  call_waiter: {
    title: 'Appeler le serveur',
    desc: 'Table — restaurant',
    alertType: 'call_waiter',
    alertLabel: 'Appel serveur',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#06B6D4',
  },
  call_barman: {
    title: 'Appeler le barman',
    desc: 'Piscine / bar',
    alertType: 'call_barman',
    alertLabel: 'Appel barman',
    phoneOf: (c) => c.conciergePhone ?? c.phone,
    accent: '#064e3b',
  },
}

function ContactActionDialog({ target, config, qrToken, lang, onClose }: {
  target: ContactTarget
  config: HotelConfig
  qrToken: string
  lang: HotelLang
  onClose: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [sending, setSending] = useState(false)
  const meta = CONTACT_META[target]
  const phone = meta.phoneOf(config)
  const whatsappDigits = config.whatsapp?.replace(/[^\d]/g, '') ?? ''

  const sendNotification = async () => {
    setSending(true)
    try {
      const res = await fetch('/api/hotel/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken, type: meta.alertType }),
      })
      const json = await res.json()
      if (json?.ok) {
        const sentMsg = lang === 'en'
          ? 'Notification sent to the team. Help is on the way!'
          : lang === 'es'
            ? '¡Notificación enviada al equipo. Ayuda en camino!'
            : `Notification envoyée à l'équipe (${meta.alertLabel}). Une réponse arrive !`
        try { parler(sentMsg) } catch { /* ignore */ }
        toast({
          title: lang === 'en' ? 'Notification sent' : lang === 'es' ? 'Notificación enviada' : 'Notification envoyée',
          description: `${meta.alertLabel} · Réf ${json.data?.alert?.alertRef ?? ''}`,
        })
        onClose()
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
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={meta.title}>
      <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-label="Fermer" />
      <div className={cn('relative w-full max-w-md rounded-t-3xl p-5 pb-6 shadow-2xl', p.card)}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className={cn('text-lg font-extrabold', p.textMain)} style={{ color: meta.accent }}>
              {meta.title}
            </h3>
            <p className={cn('text-xs', p.textSoft)}>{meta.desc}</p>
          </div>
          <button onClick={onClose} className={cn('flex size-8 items-center justify-center rounded-full', p.chip)} aria-label="Fermer">
            <X className="size-4" />
          </button>
        </div>
        <p className={cn('mt-3 text-xs font-bold uppercase tracking-wide', p.textSoft)}>Comment souhaitez-vous continuer ?</p>

        <div className="mt-3 space-y-2.5">
          {/* 1. Appeler maintenant */}
          {phone ? (
            <a
              href={`tel:${phone}`}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99]"
            >
              <Phone className="size-5" /> Appeler maintenant
            </a>
          ) : (
            <div className={cn('flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold', p.cardSoft, p.textFaint)}>
              <Phone className="size-5" /> Appeler maintenant (numéro non configuré)
            </div>
          )}

          {/* 2. Notification wallboard */}
          <button
            onClick={sendNotification}
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F59E0B] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
          >
            {sending ? <Loader2 className="size-5 animate-spin" /> : <BellRing className="size-5" />}
            Envoyer une notification
          </button>

          {/* 3. WhatsApp (si configuré) */}
          {whatsappDigits && (
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn('flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold shadow transition active:scale-[0.99]', p.btnDark)}
            >
              <MessageCircle className="size-5" /> WhatsApp
            </a>
          )}

          <button onClick={onClose} className={cn('w-full rounded-2xl py-2.5 text-xs font-bold', p.chip)}>
            Annuler
          </button>
        </div>
      </div>
    </div>
  )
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
  const { p } = useContext(HotelThemeCtx)
  if (view === 'menu') return <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'services') return <ServiceRequests qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'incidents') return <IncidentReport qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'feedback') return <FeedbackForm qrToken={qrToken} location={location} config={config} onBack={() => setView('home')} />
  if (view === 'tourism') return <TourismView qrToken={qrToken} config={config} onBack={() => setView('home')} />
  if (view === 'concierge') return <ConciergeChat qrToken={qrToken} location={location} onBack={() => setView('home')} />
  if (view === 'capsule') return <VoiceReviewView qrToken={qrToken} location={location} onBack={() => setView('home')} />

  // Default: grille de services — VRAIES PHOTOS (rubriques renommées)
  const services = [
    { id: 'menu', label: 'Room Service', desc: 'Commander à manger' },
    { id: 'services', label: 'Ménage / Spa', desc: 'Services de chambre' },
    { id: 'concierge', label: 'Conciergerie', desc: 'Discuter avec la réception' },
    { id: 'incidents', label: 'Signalement', desc: 'Problème / objet perdu' },
    { id: 'tourism', label: 'Visiter la ville', desc: 'Découvrir la ville + retour hôtel' },
    { id: 'capsule', label: 'Avis vocal', desc: 'Message vocal pour le prochain client' },
    { id: 'feedback', label: 'Noter mon séjour', desc: 'Laisser un avis' },
  ]

  return (
    <div className="space-y-5">
      {/* Welcome card — GRANDE image hero réelle (bannière personnalisable) */}
      <LocationHero
        loc={location.loc}
        hotelName={config.name}
        title={`Bienvenue${location.guestName ? `, ${location.guestName}` : ''}`}
        subtitle={`Chambre ${location.ref} · ${config.name}`}
        checkOut={location.checkOut}
        heroSources={HERO_IMAGES.room}
        bannerUrl={config.bannerRoomUrl}
      />

      {/* Services grid — grandes photos réelles */}
      <div className="grid grid-cols-2 gap-3">
        {services.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setView(s.id as typeof view)
              try { parler(`Vous avez choisi ${s.label}.`) } catch { /* ignore */ }
            }}
            className={cn(
              'group flex flex-col overflow-hidden rounded-3xl text-center shadow-sm transition hover:shadow-md active:scale-[0.98]',
              p.card,
            )}
          >
            <SmartImg sources={roomCardImageSources(s.id)} alt={s.label} className="aspect-[4/3] w-full" imgClassName="transition duration-300 group-hover:scale-105" />
            <div className="flex flex-1 flex-col justify-center gap-0.5 px-2 py-2.5">
              <span className={cn('text-[13px] font-bold leading-tight', p.textMain)}>{s.label}</span>
              <span className={cn('text-[10px] leading-tight', p.textSoft)}>{s.desc}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Menu (Room Service / Restaurant / Pool) — GRANDES PHOTOS
// ============================================================

function RoomServiceMenu({ config, qrToken, location, onBack }: {
  config: HotelConfig
  qrToken: string
  location: HotelLocationInfo
  onBack: () => void
}) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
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
  const featured = filtered.find((i) => i.isFeatured)
  const rest = filtered.filter((i) => i.id !== featured?.id)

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
          channel: 'kitchen',
          notes: notes.trim() || undefined,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler('Votre commande a été envoyée en cuisine. Préparation en cours.') } catch { /* ignore */ }
        toast({ title: 'Commande envoyée à la cuisine', description: `Réf ${json.data.order?.orderRef ?? ''}` })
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

  // Commande via WhatsApp : enregistre la commande (channel=whatsapp)
  // puis ouvre WhatsApp avec le récapitulatif pré-rempli.
  const whatsappDigits = config.whatsapp?.replace(/[^\d]/g, '') ?? ''
  const buildWhatsappMessage = (): string => {
    const locLabelShort =
      location.loc === 'room' ? `Chambre ${location.ref}`
      : location.loc === 'restaurant' ? `Table ${location.ref}`
      : location.loc === 'pool' ? `Transat ${location.ref}`
      : location.loc === 'bar' ? `Bar ${location.ref}`
      : location.loc
    const lines = cart.map((c) => `• ${c.qty}× ${c.name} — ${formatFCFA(c.price * c.qty)}`)
    return [
      `Bonjour ${config.name} ! Je souhaite commander :`,
      '',
      ...lines,
      '',
      `Total : ${formatFCFA(cartTotal)}`,
      `Paiement : ${paymentMode === 'room' ? 'porté sur la chambre' : 'sur place'}`,
      `Emplacement : ${locLabelShort}`,
      guestName.trim() ? `Nom : ${guestName.trim()}` : null,
      notes.trim() ? `Notes : ${notes.trim()}` : null,
    ].filter((x) => x !== null).join('\n')
  }

  const submitWhatsappOrder = async () => {
    if (cart.length === 0) return
    if (!whatsappDigits) {
      toast({ title: 'WhatsApp non configuré', description: 'L\'hôtel n\'a pas renseigné de numéro WhatsApp.', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      // Enregistrement de la commande dans le système (trace + historique)
      await fetch('/api/hotel/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          items: cart,
          total: cartTotal,
          paymentMode,
          channel: 'whatsapp',
          notes: notes.trim() || undefined,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
        }),
      })
      try { parler('Ouverture de WhatsApp avec votre commande.') } catch { /* ignore */ }
      toast({ title: 'Commande enregistrée', description: 'Ouverture de WhatsApp…' })
      const waUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(buildWhatsappMessage())}`
      const win = window.open(waUrl, '_blank')
      if (!win) window.location.href = waUrl
      setCart([])
      setNotes('')
      setShowCart(false)
      onBack()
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
        <p className={cn('text-sm', p.textSoft)}>Chargement du menu...</p>
      </div>
    )
  }

  if (showCart) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setShowCart(false)} className={p.textMain}>
            <ArrowLeft className="size-4" /> Continuer
          </Button>
          <h2 className={cn('text-sm font-bold', p.textMain)}>Panier ({cart.length})</h2>
        </div>

        {/* Cart items */}
        <div className={cn('space-y-2 rounded-3xl p-4', p.card)}>
          {cart.map((c) => (
            <div key={c.itemId} className="flex items-center gap-2">
              <div className="flex-1">
                <p className={cn('text-sm font-semibold', p.textMain)}>{c.name}</p>
                <p className={cn('text-xs', p.textSoft)}>{formatFCFA(c.price)}</p>
              </div>
              <button onClick={() => removeFromCart(c.itemId)} className="flex size-7 items-center justify-center rounded-lg bg-[#F87171]/15 text-[#F87171]">
                <Minus className="size-3" />
              </button>
              <span className={cn('w-6 text-center text-sm font-bold', p.textMain)}>{c.qty}</span>
              <button onClick={() => addToCart({ id: c.itemId, name: c.name, description: null, category: '', price: c.price, priceLabel: null, photoUrl: null, prepTime: 0, isFeatured: false })} className="flex size-7 items-center justify-center rounded-lg bg-[#06B6D4]/15 text-[#06B6D4]">
                <Plus className="size-3" />
              </button>
            </div>
          ))}
          <div className={cn('border-t pt-2', p.divider)}>
            <div className={cn('flex justify-between text-sm font-bold', p.textMain)}>
              <span>Total</span>
              <span>{formatFCFA(cartTotal)}</span>
            </div>
          </div>
        </div>

        {/* Guest info */}
        {location.loc === 'room' && (
          <div className={cn('space-y-2 rounded-3xl p-4', p.card)}>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)} onFocus={() => { try { parler('Votre nom pour la commande.') } catch { /* ignore */ } }}
              className={cn('w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
          </div>
        )}

        {/* Payment mode */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Paiement</label>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setPaymentMode('room')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'room' ? 'bg-[#06B6D4] text-white' : p.chip)}>
              Porté sur la chambre
            </button>
            <button onClick={() => setPaymentMode('onsite')} className={cn('flex-1 rounded-lg px-3 py-2 text-xs font-bold', paymentMode === 'onsite' ? 'bg-[#06B6D4] text-white' : p.chip)}>
              Sur place
            </button>
          </div>
        </div>

        {/* Notes */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Notes (optionnel)</label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} onFocus={() => { try { parler('Ajoutez des notes, par exemple sans oignon.') } catch { /* ignore */ } }}
            className={cn('mt-1', p.input)} placeholder="Ex: sans oignon, bien cuit..." rows={2} />
        </div>

        {/* Choix du canal de commande : cuisine OU WhatsApp */}
        <div className={cn('rounded-3xl p-4', p.card)}>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Mode d'envoi de la commande</label>
          <div className="mt-3 space-y-2.5">
            <button
              onClick={submitOrder}
              disabled={submitting || cart.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#06B6D4] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
              Commander à la cuisine ({formatFCFA(cartTotal)})
            </button>
            {whatsappDigits && (
              <button
                onClick={submitWhatsappOrder}
                disabled={submitting || cart.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3.5 text-sm font-bold text-white shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? <Loader2 className="size-5 animate-spin" /> : <MessageCircle className="size-5" />}
                Commander via WhatsApp ({formatFCFA(cartTotal)})
              </button>
            )}
            {!whatsappDigits && (
              <p className={cn('text-center text-[10px]', p.textFaint)}>
                WhatsApp non configuré par l'hôtel — la commande s'effectue via la cuisine.
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Back button */}
      {location.loc === 'room' && (
        <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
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
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition',
              category === cat ? p.chipOn : p.chip,
            )}
          >
            {cat === 'all' ? 'Tout' : MENU_CAT_LABELS[cat] ?? cat}
          </button>
        ))}
      </div>

      {/* Plat vedette — grande image pleine largeur */}
      {featured && (
        <button
          onClick={() => addToCart(featured)}
          className={cn('group block w-full overflow-hidden rounded-3xl text-left shadow-md transition hover:shadow-lg active:scale-[0.99]', p.card)}
        >
          <div className="relative">
            <SmartImg sources={dishImageSources(featured)} alt={featured.name} className="h-44 w-full" imgClassName="transition duration-300 group-hover:scale-105" />
            <span className="absolute left-3 top-3 rounded-full bg-[#F87171] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow">
              Vedette
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className={cn('truncate text-sm font-extrabold', p.textMain)}>{featured.name}</p>
              {featured.description && <p className={cn('text-[10px] line-clamp-1', p.textSoft)}>{featured.description}</p>}
              <p className="mt-0.5 text-xs font-bold text-[#F87171]">{formatFCFA(featured.price)} · {featured.prepTime}min</p>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#06B6D4] text-white shadow-md">
              <Plus className="size-5" />
            </span>
          </div>
        </button>
      )}

      {/* Menu items — grille de GRANDES PHOTOS circulaires */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {filtered.length === 0 ? (
          <p className={cn('col-span-2 py-8 text-center text-sm', p.textFaint)}>Aucun plat disponible</p>
        ) : (
          rest.map((item) => (
            <div key={item.id} className={cn('flex flex-col items-center rounded-3xl p-3 text-center shadow-sm transition hover:shadow-md', p.card)}>
              <SmartImg sources={dishImageSources(item)} alt={item.name} className="size-28 rounded-full shadow-inner" imgClassName="rounded-full" />
              <p className={cn('mt-2 text-[13px] font-bold leading-tight', p.textMain)}>{item.name}</p>
              {item.description && <p className={cn('mt-0.5 text-[10px] leading-snug line-clamp-2', p.textSoft)}>{item.description}</p>}
              <div className="mt-1.5 flex w-full items-center justify-between gap-1">
                <div className="text-left">
                  <p className="text-xs font-extrabold text-[#F87171]">{formatFCFA(item.price)}</p>
                  <p className={cn('text-[9px]', p.textFaint)}>{item.prepTime}min</p>
                </div>
                <button
                  onClick={() => addToCart(item)}
                  aria-label={`Ajouter ${item.name}`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#06B6D4] text-white transition hover:bg-[#0FA8C6] active:scale-90"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Floating cart bar — Voir le panier */}
      {cart.length > 0 && (
        <button
          onClick={() => setShowCart(true)}
          className="fixed bottom-16 left-1/2 z-20 flex w-[90%] max-w-md -translate-x-1/2 items-center justify-between rounded-2xl bg-[#064e3b] px-4 py-3 text-white shadow-xl"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag className="size-4" /> Voir le panier ({cart.reduce((s, c) => s + c.qty, 0)})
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

function RestaurantMode({ config, location, qrToken, lang }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
}) {
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  return (
    <div className="space-y-4">
      <LocationHero
        loc="restaurant"
        hotelName={config.name}
        title={`Table ${location.ref}`}
        subtitle={`${config.name} — Restaurant`}
        heroSources={HERO_IMAGES.restaurant}
        bannerUrl={config.bannerRestaurantUrl}
      />
      <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <button
          onClick={() => { setContactTarget('call_waiter'); try { parler('Appeler le serveur. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
          className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-sm font-bold shadow-sm transition', p.btnDark)}
        >
          <Phone className="size-4" /> {t('callServer')}
        </button>
      </div>
      {contactTarget && (
        <ContactActionDialog target={contactTarget} config={config} qrToken={qrToken} lang={lang} onClose={() => setContactTarget(null)} />
      )}
    </div>
  )
}

// ============================================================
// Mode Piscine / Bar
// ============================================================

function PoolMode({ config, location, qrToken, lang }: {
  config: HotelConfig
  location: HotelLocationInfo
  qrToken: string
  lang: HotelLang
}) {
  const { p } = useContext(HotelThemeCtx)
  const t = makeHotelT(lang)
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null)
  return (
    <div className="space-y-4">
      <LocationHero
        loc={location.loc}
        hotelName={config.name}
        title={location.label ?? `Bar Piscine ${location.ref}`}
        subtitle={config.name}
        heroSources={HERO_IMAGES.pool}
        bannerUrl={config.bannerPoolUrl}
      />
      <RoomServiceMenu config={config} qrToken={qrToken} location={location} onBack={() => {}} />
      <div className="flex gap-2">
        <button
          onClick={() => { setContactTarget('call_barman'); try { parler('Appeler le barman. Souhaitez-vous appeler ou envoyer une notification ?') } catch { /* ignore */ } }}
          className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-sm font-bold shadow-sm transition', p.btnDark)}
        >
          <Phone className="size-4" /> {t('callBartender')}
        </button>
      </div>
      {contactTarget && (
        <ContactActionDialog target={contactTarget} config={config} qrToken={qrToken} lang={lang} onClose={() => setContactTarget(null)} />
      )}
    </div>
  )
}

// ============================================================
// Mode Spa
// ============================================================

function SpaMode({ config, location, qrToken }: { config: HotelConfig; location: HotelLocationInfo; qrToken: string }) {
  void config
  return <ServiceRequests qrToken={qrToken} location={location} onBack={() => {}} />
}

// ============================================================
// Service Requests (Ménage, Spa, etc.) — VRAIES PHOTOS
// ============================================================

function ServiceRequests({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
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
        <Button size="sm" variant="ghost" onClick={() => setSelectedType(null)} className={p.textMain}>
          <ArrowLeft className="size-4" /> Retour
        </Button>
        <div className={cn('overflow-hidden rounded-3xl shadow-md', p.card)}>
          <SmartImg sources={serviceImageSources(selectedType)} alt={svc?.label ?? 'Service'} className="h-32 w-full" />
          <p className={cn('px-4 py-3 text-lg font-bold', p.textMain)}>{svc?.label}</p>
        </div>
        <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Détails</label>
            <Textarea value={details} onChange={(e) => setDetails(e.target.value)} onFocus={() => { try { parler(svc?.voice ?? 'Décrivez votre demande.') } catch { /* ignore */ } }}
              className={cn('mt-1', p.input)} placeholder="Décrivez votre demande..." rows={3} />
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Heure souhaitée (optionnel)</label>
            <input value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} onFocus={() => { try { parler('Heure souhaitée.') } catch { /* ignore */ } }}
              className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Ex: 14h00" />
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
              className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className={cn('w-full py-5', p.btnTurquoise)}>
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Envoyer la demande
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Services de chambre</h2>
      <div className="grid grid-cols-2 gap-3">
        {SERVICE_REQUEST_TYPES.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSelectedType(s.id)
              try { parler(s.voice) } catch { /* ignore */ }
            }}
            className={cn(
              'group flex flex-col overflow-hidden rounded-3xl text-center shadow-sm transition hover:shadow-md active:scale-[0.98]',
              p.card,
            )}
          >
            <SmartImg sources={serviceImageSources(s.id)} alt={s.label} className="aspect-[4/3] w-full" imgClassName="transition duration-300 group-hover:scale-105" />
            <span className={cn('px-2 py-2.5 text-xs font-bold leading-tight', p.textMain)}>{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Incident Report — cartes avec VRAIES PHOTOS
// ============================================================

function IncidentReport({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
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
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold text-[#F87171]')}>Signalement</h2>
      <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Type de problème</label>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {INCIDENT_TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => { setType(t.id); try { parler(`Vous signalez ${t.label}`) } catch { /* ignore */ } }}
                className={cn(
                  'relative flex items-end overflow-hidden rounded-3xl shadow-sm transition',
                  type === t.id ? 'ring-2 ring-[#F87171]' : '',
                )}
              >
                <SmartImg sources={incidentImageSources(t.id)} alt={t.label} className="h-20 w-full" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <span className={cn('absolute bottom-1.5 left-2 right-2 text-left text-[11px] font-bold leading-tight text-white', type === t.id && 'text-[#F87171]')}>
                  {t.label}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Description</label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} onFocus={() => { try { parler('Décrivez le problème.') } catch { /* ignore */ } }}
            className={cn('mt-1', p.input)} placeholder="Décrivez le problème..." rows={3} />
        </div>
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom (optionnel)</label>
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
            className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
        </div>
      </div>
      <Button onClick={handleSubmit} disabled={submitting || !type} className="w-full bg-[#F87171] py-5 text-white hover:bg-[#DC2626]">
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
  const { p } = useContext(HotelThemeCtx)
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
        <div className="rounded-3xl bg-gradient-to-br from-[#059669] to-[#047857] p-6 text-center text-white shadow-lg">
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
        <Button variant="outline" className={cn('w-full', p.btnOutline)} onClick={onBack}>Plus tard</Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Noter mon séjour</h2>
      <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
        <div className="text-center">
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Votre note</label>
          <div className="mt-2 flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                onClick={() => { setStars(s); try { parler(`${s} étoile${s > 1 ? 's' : ''}`) } catch { /* ignore */ } }}
              >
                <Star className={cn('size-8 transition', s <= stars ? 'fill-[#F59E0B] text-[#F59E0B]' : p.textFaint)} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Commentaire (optionnel)</label>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} onFocus={() => { try { parler('Laissez un commentaire.') } catch { /* ignore */ } }}
            className={cn('mt-1', p.input)} placeholder="Votre expérience..." rows={3} />
        </div>
        <div>
          <label className={cn('text-xs font-bold uppercase', p.textMain)}>Nom (optionnel)</label>
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
            className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Votre nom" />
        </div>
      </div>
      <Button onClick={handleSubmit} disabled={submitting || stars === 0} className={cn('w-full py-5', p.btnTurquoise)}>
        {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        Envoyer mon avis
      </Button>
    </div>
  )
}

// ============================================================
// Tourism View — cartes avec VRAIES PHOTOS des lieux
// ============================================================

function TourismView({ qrToken, config, onBack }: { qrToken: string; config: HotelConfig; onBack: () => void }) {
  const { p } = useContext(HotelThemeCtx)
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
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Visiter la ville</h2>

      {/* Retour à l'hôtel — GPS + adresse + appel réception (sécurité batterie/data) */}
      <div className={cn('overflow-hidden rounded-3xl shadow-lg')}>
        <div className="relative">
          <SmartImg sources={HERO_HOTEL} alt={config.name} className="h-28 w-full" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06B6D4]/90 to-[#0891B2]/70" />
          <div className="absolute inset-0 flex items-center gap-2 px-4">
            <Navigation className="size-6 text-white" />
            <div>
              <p className="text-sm font-bold text-white">Retour à l'hôtel</p>
              <p className="text-[10px] text-white/85">{config.name}</p>
            </div>
          </div>
        </div>
        <div className="space-y-2 bg-[#0891B2] p-3">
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
          <a
            href={`tel:${config.conciergePhone ?? config.phone ?? ''}`}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/20 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/30"
          >
            <Phone className="size-4" /> Appeler la réception
          </a>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#06B6D4]" /></div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {places.map((pl) => (
            <div key={pl.id} className={cn('overflow-hidden rounded-3xl shadow-sm transition hover:shadow-md', p.card)}>
              <SmartImg sources={tourismImageSources(pl)} alt={pl.name} className="aspect-[4/3] w-full" />
              <div className="space-y-1 p-3">
                <p className={cn('text-[13px] font-bold leading-tight', p.textMain)}>{pl.name}</p>
                <Badge className="text-[10px]" style={{ backgroundColor: `${catColors[pl.category] ?? '#666'}22`, color: catColors[pl.category] ?? '#666' }}>
                  {pl.category}
                </Badge>
                {pl.description && <p className={cn('text-[10px] leading-snug line-clamp-2', p.textSoft)}>{pl.description}</p>}
                {pl.distance && <p className={cn('text-[9px]', p.textFaint)}>{pl.distance}</p>}
                {pl.lat && pl.lng && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${pl.lat},${pl.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn('mt-1 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-bold', p.chip)}
                  >
                    <Navigation className="size-3" /> Itinéraire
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
  const { p } = useContext(HotelThemeCtx)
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
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}>
        <ArrowLeft className="size-4" /> Retour
      </Button>
      <h2 className={cn('text-lg font-bold', p.textMain)}>Conciergerie</h2>
      <div className={cn('flex-1 space-y-2 overflow-y-auto rounded-3xl p-3', p.card)}>
        {messages.length === 0 ? (
          <p className={cn('py-8 text-center text-sm', p.textFaint)}>Aucun message. Écrivez à la réception !</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn('flex', m.sender === 'guest' ? 'justify-end' : 'justify-start')}>
              <div className={cn(
                'max-w-[80%] rounded-2xl px-3 py-2 text-xs',
                m.sender === 'guest' ? 'bg-[#06B6D4] text-white' : p.cardSoft,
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
          className={cn('flex-1 rounded-xl border px-3 py-2 text-sm', p.input)}
          placeholder="Votre message..."
        />
        <Button onClick={send} disabled={sending || !input.trim()} className={p.btnTurquoise}>
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

// ============================================================
// Avis vocal — Message (texte + voix) pour le prochain client
// ------------------------------------------------------------
// Le client découvre un message laissé par le précédent client
// dans la même chambre, puis peut laisser le sien — en TEXTE
// ou en MESSAGE VOCAL (micro, MediaRecorder).
// Crée une connexion humaine entre les voyageurs.
// ============================================================

function VoiceReviewView({ qrToken, location, onBack }: { qrToken: string; location: HotelLocationInfo; onBack: () => void }) {
  const { toast } = useToast()
  const { p } = useContext(HotelThemeCtx)
  const [discovery, setDiscovery] = useState<{ guestName: string | null; message: string; audioUrl: string | null; mood: string; createdAt: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [guestName, setGuestName] = useState(location.guestName ?? '')
  const [mood, setMood] = useState('positive')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // --- Enregistrement vocal (MediaRecorder) ---
  const [recording, setRecording] = useState(false)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)

  const stopMic = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      // Candidats larges : Chrome (webm/opus), Firefox (ogg/opus), Safari (mp4)
      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/mp4',
        'audio/aac',
      ]
      const mimeType = candidates.find((m) => {
        try { return MediaRecorder.isTypeSupported(m) } catch { return false }
      })
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      audioChunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        setAudioBlob(blob)
        setAudioPreviewUrl(URL.createObjectURL(blob))
        stopMic()
      }
      recorder.start()
      mediaRecorderRef.current = recorder
      setRecording(true)
      try { parler('Enregistrement en cours. Appuyez sur arrêter quand vous avez terminé.') } catch { /* ignore */ }
    } catch {
      toast({ title: 'Micro indisponible', description: 'Autorisez le microphone pour enregistrer un message vocal.', variant: 'destructive' })
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    setRecording(false)
    try { parler('Message vocal enregistré.') } catch { /* ignore */ }
  }

  const discardAudio = () => {
    setAudioBlob(null)
    setAudioPreviewUrl(null)
  }

  // Discover existing message (texte ou vocal) du précédent client
  useEffect(() => {
    fetch(`/api/hotel/capsule?qrToken=${encodeURIComponent(qrToken)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && json.data?.capsule) {
          setDiscovery(json.data.capsule)
        }
      })
      .finally(() => setLoading(false))
    return () => { try { stopMic() } catch { /* ignore */ } }
  }, [qrToken])

  const handleSubmit = async () => {
    if (message.trim().length < 5 && !audioBlob) {
      toast({ title: 'Message trop court', description: 'Écrivez au moins 5 caractères ou enregistrez un message vocal.' })
      return
    }
    setSubmitting(true)
    try {
      // 1. Upload de la note vocale si présente
      let uploadedAudioUrl: string | undefined
      if (audioBlob) {
        const fd = new FormData()
        const t = (audioBlob.type || '').toLowerCase()
        const ext = t.includes('mp4') || t.includes('aac')
          ? 'm4a'
          : t.includes('ogg') || t.includes('opus')
            ? 'ogg'
            : t.includes('wav')
              ? 'wav'
              : t.includes('mpeg') || t.includes('mp3')
                ? 'mp3'
                : 'webm'
        fd.append('file', audioBlob, `voice.${ext}`)
        fd.append('qrToken', qrToken)
        const upRes = await fetch('/api/hotel/upload', { method: 'POST', body: fd })
        let upJson: { ok?: boolean; data?: { url?: string }; error?: string } | null = null
        try { upJson = await upRes.json() } catch { /* réponse non JSON */ }
        if (upJson?.ok && upJson.data?.url) {
          uploadedAudioUrl = upJson.data.url
        } else {
          toast({
            title: 'Envoi du vocal impossible',
            description: `${upJson?.error ?? 'Erreur inconnue'} — votre navigateur a produit un format (${t || 'inconnu'}). Réessayez ou utilisez le texte.`,
            variant: 'destructive',
          })
          setSubmitting(false)
          return
        }
      }

      // 2. Dépôt de l'avis (capsule) — texte obligatoire, audio optionnel
      const res = await fetch('/api/hotel/capsule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          message: message.trim() || '(Message vocal)',
          guestName: guestName.trim() || undefined,
          mood,
          audioUrl: uploadedAudioUrl,
        }),
      })
      const json = await res.json()
      if (json?.ok) {
        try { parler(uploadedAudioUrl ? 'Votre message vocal a été déposé. Le prochain client le découvrira.' : 'Votre avis a été déposé. Le prochain client le découvrira.') } catch { /* ignore */ }
        toast({ title: 'Avis déposé !', description: 'Le prochain client le découvrira à son arrivée.' })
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

  const moodEmoji: Record<string, string> = { positive: '😊', neutral: '😐', romantic: '❤️', family: '👨‍👩‍👧', business: '💼', celebration: '🎉' }

  if (submitted) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
        <div className="rounded-3xl bg-gradient-to-br from-[#A855F7] to-[#7C3AED] p-8 text-center text-white shadow-lg">
          <SmartImg sources={roomCardImageSources('capsule')} alt="Avis vocal" className="mx-auto h-32 w-32 rounded-full shadow-lg" />
          <h2 className="mt-4 text-xl font-bold">Avis déposé !</h2>
          <p className="mt-2 text-sm text-white/80">Le prochain client dans la chambre {location.ref} découvrira votre message à son arrivée.</p>
        </div>
        <Button onClick={onBack} className="w-full bg-[#A855F7] py-5 text-white hover:bg-[#7C3AED]">Retour aux services</Button>
      </div>
    )
  }

  if (showForm) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setShowForm(false)} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
        <h2 className={cn('text-lg font-bold text-[#A855F7]')}>Laisser un avis vocal</h2>
        <p className={cn('text-xs', p.textSoft)}>Le prochain client dans la chambre {location.ref} découvrira votre message à son arrivée. Enregistrez votre voix ou écrivez un message !</p>
        <div className={cn('space-y-3 rounded-3xl p-4', p.card)}>
          {/* Enregistrement vocal */}
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Message vocal</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {!audioBlob && !recording && (
                <button
                  onClick={startRecording}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#A855F7] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#7C3AED]"
                >
                  <Mic className="size-4" /> Enregistrer un message vocal
                </button>
              )}
              {recording && (
                <button
                  onClick={stopRecording}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-3 text-sm font-bold text-white animate-pulse"
                >
                  <Square className="size-4" /> Arrêter l&apos;enregistrement
                </button>
              )}
              {audioBlob && audioPreviewUrl && (
                <div className="flex w-full items-center gap-2 rounded-xl bg-[#A855F7]/10 px-3 py-2.5">
                  <audio controls src={audioPreviewUrl} className="h-9 flex-1" />
                  <button onClick={discardAudio} className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', p.chip)} aria-label="Supprimer l'enregistrement">
                    <X className="size-4" />
                  </button>
                </div>
              )}
            </div>
            <p className={cn('mt-1 text-[10px]', p.textFaint)}>Optionnel — vous pouvez aussi écrire un message ci-dessous.</p>
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Message écrit {audioBlob ? '(optionnel)' : '*'}</label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} onFocus={() => { try { parler('Écrivez un message pour le prochain client.') } catch { /* ignore */ } }}
              className={cn('mt-1', p.input)} placeholder="Cher futur voyageur, ne manquez pas le coucher de soleil depuis le balcon..." rows={4} maxLength={500} />
            <p className={cn('text-right text-[10px]', p.textFaint)}>{message.length}/500</p>
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Votre nom (optionnel)</label>
            <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
              className={cn('mt-1 w-full rounded-lg border px-3 py-2 text-sm', p.input)} placeholder="Anonyme" />
          </div>
          <div>
            <label className={cn('text-xs font-bold uppercase', p.textMain)}>Humeur</label>
            <div className="mt-2 flex gap-2">
              {Object.entries(moodEmoji).map(([id, emoji]) => (
                <button key={id} onClick={() => setMood(id)}
                  className={cn('flex size-10 items-center justify-center rounded-lg text-lg transition', mood === id ? 'bg-[#A855F7] text-white ring-2 ring-[#A855F7]' : p.chip)}>
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className="w-full bg-[#A855F7] py-5 text-white hover:bg-[#7C3AED]">
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          Déposer mon avis
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" onClick={onBack} className={p.textMain}><ArrowLeft className="size-4" /> Retour</Button>
      <h2 className={cn('text-lg font-bold text-[#A855F7]')}>Avis vocal</h2>

      {/* Discovery — message (texte / vocal) du précédent client */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-[#A855F7]" /></div>
      ) : discovery ? (
        <div className={cn('overflow-hidden rounded-3xl shadow-sm', p.card)}>
          <SmartImg sources={roomCardImageSources('capsule')} alt="Avis du précédent voyageur" className="h-28 w-full" />
          <div className="space-y-2 p-5">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{moodEmoji[discovery.mood] ?? '💌'}</span>
              <div>
                <p className="text-xs font-bold text-[#A855F7]">Message d&apos;un précédent voyageur</p>
                <p className={cn('text-[10px]', p.textSoft)}>{discovery.guestName ?? 'Anonyme'} · {new Date(discovery.createdAt).toLocaleDateString('fr-FR')}</p>
              </div>
            </div>
            {discovery.audioUrl && (
              <audio controls src={discovery.audioUrl} className="w-full" />
            )}
            <p className={cn('text-sm italic leading-relaxed', p.textSoft)}>&quot;{discovery.message}&quot;</p>
          </div>
        </div>
      ) : (
        <div className={cn('overflow-hidden rounded-3xl text-center', p.card)}>
          <SmartImg sources={roomCardImageSources('capsule')} alt="Aucun avis" className="h-32 w-full" />
          <div className="space-y-1 p-5">
            <p className={cn('text-sm font-semibold', p.textMain)}>Aucun message trouvé</p>
            <p className={cn('text-xs', p.textSoft)}>Soyez le premier à laisser un avis vocal pour le prochain client !</p>
          </div>
        </div>
      )}

      {/* Leave a message button */}
      <button onClick={() => { setShowForm(true); try { parler('Laissez un message vocal ou écrit pour le prochain client de cette chambre.') } catch { /* ignore */ } }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#A855F7] to-[#7C3AED] py-4 text-sm font-bold text-white shadow-md transition hover:shadow-lg">
        <Mic className="size-4" /> Laisser un avis vocal pour le prochain client
      </button>
    </div>
  )
}
