'use client'

// ============================================================
// <HotelStaffView /> — PWA employés Hôtellerie Connectée
// ------------------------------------------------------------
// Page employés (gouvernantes, serveurs, barman, conciergerie…)
// Sert à réceptionner en temps réel les demandes + incidents
// assignés au membre du staff connecté, et à les prendre en
// charge / résoudre depuis un téléphone mobile.
//
// Fonctionnement
//   1. Login par PIN : on récupère la liste du staff de l'hôtel
//      via /api/hotel/staff-list?hotelId=<id>. L'employé choisit
//      son nom dans un dropdown et saisit son PIN (4 chiffres).
//      POST /api/hotel/staff-auth { staffId, pin } valide le PIN.
//      La session PWA (staffId + name + role + hotelId) est
//      persistée en localStorage pour la prochaine ouverture.
//   2. Après login : fetch /api/hotel/staff-tasks?staffId=<id> →
//      liste des tâches du secteur du staff (routage par rôle)
//      + tâches non assignées qu'il peut prendre. Polling 5s.
//   3. Annonce vocale française (SpeechSynthesis fr-FR, rate=1.1)
//      quand une NOUVELLE tâche est assignée au staff :
//      « Nouvelle demande. Chambre 101. Ménage. »
//      (ou « Nouveau signalement. Chambre 101. Maintenance. »)
//   4. Boutons d'action :
//      - « Prendre en charge » → POST /api/hotel/staff-action
//        action=take (status=in_progress + assignedTo=me).
//      - « Résolu » → POST /api/hotel/staff-action
//        action=resolve (status=resolved + resolvedAt=now).
//   5. Onglet « Historique » : tâches résolues par le staff
//      (GET /api/hotel/staff-history?staffId=<id>), tri DESC
//      resolvedAt, avec durée d'intervention (createdAt → resolvedAt).
//   6. Mode nuit automatique (22h-6h) : thème encore plus sombre,
//      annonces vocales coupées (vibrations seulement), indicateur
//      « Mode nuit » dans l'en-tête.
//   7. Escalade 10 min : les tâches pending non assignées et
//      anciennes de plus de 10 minutes sont marquées visuellement
//      (bordure rouge pulsée + badge « En retard »).
//
// Thème : Violet Premium Dark (même palette que le dashboard
// hôtelier et la PWA client — bg #0F0820, cards #1E1235,
// texte #E8DFF5, accent #A855F7).
// Mobile-first, installable en PWA (SW existant).
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Loader2,
  Volume2,
  VolumeX,
  LogOut,
  RefreshCw,
  Bell,
  CheckCircle2,
  Clock,
  HandHelping,
  AlertTriangle,
  BedDouble,
  UtensilsCrossed,
  Wine,
  Waves,
  MapPin,
  Sparkles,
  UserCircle2,
  Hash,
  History,
  ListTodo,
  Moon,
} from 'lucide-react'

// ----------------------------------------------------------------
// Types
// ----------------------------------------------------------------
type StaffMember = {
  id: string
  name: string
  role: string
  roleLabel?: string
}

type StaffSession = StaffMember & {
  hotelId: string
}

type StaffTask = {
  id: string
  type: 'request' | 'incident'
  ref: string
  title: string
  status: 'pending' | 'in_progress' | 'resolved'
  loc: string | null
  locRef: string | null
  details: string | null
  createdAt: string
  assignedTo: string | null
}

type HistoryItem = {
  id: string
  type: 'request' | 'incident'
  ref: string
  title: string
  loc: string | null
  locRef: string | null
  createdAt: string
  resolvedAt: string
  durationMin: number
}

// ----------------------------------------------------------------
// Palette Violet Premium Dark
// ----------------------------------------------------------------
const PAGE_BG = 'bg-gradient-to-b from-[#0F0820] via-[#1A0B2E] to-[#0F0820] text-[#E8DFF5]'
const PAGE_BG_NIGHT = 'bg-gradient-to-b from-[#06030F] via-[#0E0524] to-[#06030F] text-[#E8DFF5]'
const CARD = 'bg-[#1E1235] border border-[#A855F7]/15'
const CARD_NIGHT = 'bg-[#150A26] border border-[#A855F7]/10'
const CARD_SOFT = 'bg-white/[0.06] border border-[#A855F7]/10'
const TEXT_MAIN = 'text-[#E8DFF5]'
const TEXT_SOFT = 'text-[#E8DFF5]/60'
const TEXT_FAINT = 'text-[#E8DFF5]/40'
const INPUT_CLS =
  'bg-white/[0.06] border-[#A855F7]/25 text-white placeholder:text-white/30 focus:border-[#A855F7] focus:ring-2 focus:ring-[#A855F7]/30'
const ACCENT_BTN = 'bg-[#A855F7] text-white hover:bg-[#C084FC] active:bg-[#9333EA]'
const SUCCESS_BTN = 'bg-[#10B981] text-white hover:bg-[#34D399] active:bg-[#059669]'
const OUTLINE_BTN = 'border border-[#A855F7]/40 bg-transparent text-[#E8DFF5] hover:bg-[#A855F7]/10'

// Status badges
const STATUS_INFO: Record<string, { label: string; cls: string }> = {
  pending: {
    label: 'À faire',
    cls: 'bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/30',
  },
  in_progress: {
    label: 'En cours',
    cls: 'bg-[#A855F7]/20 text-[#C084FC] border border-[#A855F7]/40',
  },
  resolved: {
    label: 'Résolu',
    cls: 'bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/30',
  },
}

// Location labels (FR)
const LOC_LABELS: Record<string, string> = {
  room: 'Chambre',
  restaurant: 'Table',
  pool: 'Piscine',
  bar: 'Bar',
  spa: 'Spa',
}

// Libellés humains français des types de demandes (voix + affichage)
// — utilisés pour formuler les annonces vocales d'Aminata.
const REQUEST_TYPE_LABELS: Record<string, string> = {
  housekeeping: 'Ménage',
  spa: 'Spa',
  restaurant_booking: 'Réservation restaurant',
  concierge: 'Conciergerie',
  wakeup: 'Réveil',
  laundry: 'Blanchisserie',
  late_checkout: 'Départ tardif',
  luggage: 'Bagages',
  taxi_transfer: 'Transfert / Taxi',
  transfer: 'Transfert / Taxi',
  dnd: 'Ne pas déranger',
  dnd_off: 'Fin ne pas déranger',
  call_server: 'Appel serveur',
  call_barman: 'Appel barman',
  minibar_restock: 'Réassort minibar',
  partner_booking: 'Réservation partenaire',
  other: 'Autre',
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  maintenance: 'Maintenance',
  cleanliness: 'Propreté',
  noise: 'Nuisance sonore',
  safety: 'Sécurité',
  other: 'Autre',
}

// Seuil d'escalade (en minutes) — une tâche pending non assignée
// âgée de plus de ESCALATION_MIN minutes est marquée « En retard ».
const ESCALATION_MIN = 10

// Icône par type de lieu
function LocIcon({ loc }: { loc: string | null }) {
  if (loc === 'room') return <BedDouble className="size-3.5" aria-hidden />
  if (loc === 'restaurant') return <UtensilsCrossed className="size-3.5" aria-hidden />
  if (loc === 'bar') return <Wine className="size-3.5" aria-hidden />
  if (loc === 'pool') return <Waves className="size-3.5" aria-hidden />
  return <MapPin className="size-3.5" aria-hidden />
}

// ----------------------------------------------------------------
// Session persistence (localStorage)
// ----------------------------------------------------------------
const SESSION_KEY = 'fp-hotel-staff-session'
const SOUND_KEY = 'fp-hotel-staff-sound'

function loadSession(): StaffSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StaffSession
    if (!parsed?.id || !parsed?.hotelId) return null
    return parsed
  } catch {
    return null
  }
}

function saveSession(s: StaffSession) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  } catch {
    /* ignore */
  }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------
function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return "à l'instant"
  if (mins < 60) return `il y a ${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h < 24) return `il y a ${h}h${m.toString().padStart(2, '0')}`
  const d = Math.floor(h / 24)
  return `il y a ${d} j`
}

function locText(loc: string | null, locRef: string | null): string {
  if (!loc) return ''
  const label = LOC_LABELS[loc] ?? loc
  if (!locRef) return label
  return `${label} ${locRef}`
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/** Indique si l'heure courante est en mode nuit (22h–6h). */
function isNightHour(d: Date): boolean {
  const h = d.getHours()
  return h >= 22 || h < 6
}

/** Formate une date ISO en « JJ/MM HH:mm » pour l'historique. */
function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso)
    const jj = d.getDate().toString().padStart(2, '0')
    const mm = (d.getMonth() + 1).toString().padStart(2, '0')
    const hh = d.getHours().toString().padStart(2, '0')
    const mi = d.getMinutes().toString().padStart(2, '0')
    return `${jj}/${mm} ${hh}:${mi}`
  } catch {
    return iso
  }
}

/** Formate une durée en minutes en « Xh YYmin » ou « X min ». */
function formatDuration(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h}h ${m.toString().padStart(2, '0')}min`
}

// ----------------------------------------------------------------
// Composant principal
// ----------------------------------------------------------------
export function HotelStaffView({
  hotelId: hotelIdProp,
}: {
  hotelId?: string
}) {
  // --- hotelId : prop ou query param ?hotelId=<id> ---
  const hotelId = useMemo(() => {
    if (hotelIdProp) return hotelIdProp
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('hotelId')
      if (fromUrl) return fromUrl
    }
    return ''
  }, [hotelIdProp])

  // --- Session ---
  const [session, setSession] = useState<StaffSession | null>(null)
  const [booting, setBooting] = useState(true)

  // --- Login form ---
  const [staffList, setStaffList] = useState<StaffMember[]>([])
  const [staffListLoading, setStaffListLoading] = useState(false)
  const [staffListError, setStaffListError] = useState<string | null>(null)
  const [selectedStaffId, setSelectedStaffId] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loginBusy, setLoginBusy] = useState(false)

  // --- Tasks ---
  const [tasks, setTasks] = useState<StaffTask[]>([])
  const [tasksLoading, setTasksLoading] = useState(false)
  const [tasksError, setTasksError] = useState<string | null>(null)
  const [lastPollAt, setLastPollAt] = useState<number | null>(null)
  const [pendingActionId, setPendingActionId] = useState<string | null>(null)

  // --- History (onglet Historique) ---
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyTotals, setHistoryTotals] = useState<{
    count: number
    avgDurationMin: number
    totalDurationMin: number
  } | null>(null)

  // --- Onglet actif : 'active' (tâches en cours) | 'history' ---
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active')

  // --- Sound ---
  const [soundOn, setSoundOn] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)

  // --- Mode nuit automatique (22h–6h) ---
  const [isNight, setIsNight] = useState(false)

  // --- Refs ---
  const seenIdsRef = useRef<Set<string>>(new Set())
  const firstPollRef = useRef(true)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const nightTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const isNightRef = useRef(false)
  const soundOnRef = useRef(false)

  // Maintien des refs synchronisées avec les states pour usage
  // dans les callbacks mémoïsés (announce / fetchTasks).
  useEffect(() => { isNightRef.current = isNight }, [isNight])
  useEffect(() => { soundOnRef.current = soundOn }, [soundOn])

  // ============================================================
  // Effet : au montage, restaurer la session + init son + mode nuit
  // ============================================================
  useEffect(() => {
    const s = loadSession()
    // Si session restaurée MAIS hotelId dans l'URL diffère → on reset
    // (l'employé a scanné un QR d'un autre hôtel).
    if (s && hotelId && s.hotelId !== hotelId) {
      clearSession()
      setSession(null)
    } else if (s) {
      setSession(s)
    }
    try {
      setSoundOn(localStorage.getItem(SOUND_KEY) === '1')
    } catch {
      /* ignore */
    }
    // Mode nuit initial
    setIsNight(isNightHour(new Date()))
    setBooting(false)

    // Tick mode nuit toutes les 30s (suffisamment réactif pour
    // basculer à 22h00 / 06h00 sans attendre le prochain poll).
    nightTimerRef.current = setInterval(() => {
      setIsNight(isNightHour(new Date()))
    }, 30_000)
    return () => {
      if (nightTimerRef.current) {
        clearInterval(nightTimerRef.current)
        nightTimerRef.current = null
      }
    }
  }, [hotelId])

  // ============================================================
  // Effet : si pas de session, charger la liste du staff
  // ============================================================
  useEffect(() => {
    if (session || booting) return
    if (!hotelId) {
      setStaffListError("Aucun hôtel spécifié. URL attendue : /?hotelStaff=1&hotelId=<id>")
      return
    }
    let cancelled = false
    setStaffListLoading(true)
    setStaffListError(null)
    fetch(`/api/hotel/staff-list?hotelId=${encodeURIComponent(hotelId)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return
        if (!json?.ok) {
          setStaffListError(json?.error ?? 'Impossible de charger la liste du staff.')
          return
        }
        const list: StaffMember[] = Array.isArray(json.data?.staff) ? json.data.staff : []
        setStaffList(list)
        // Auto-select : si ?staffId=<id> dans l'URL, pré-sélectionner ce membre
        const urlStaffId = typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('staffId')
          : null
        const match = urlStaffId ? list.find((s) => s.id === urlStaffId) : null
        if (match) {
          setSelectedStaffId(match.id)
        } else if (list.length > 0 && !selectedStaffId) {
          setSelectedStaffId(list[0].id)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStaffListError('Erreur réseau. Vérifiez votre connexion.')
        }
      })
      .finally(() => {
        if (!cancelled) setStaffListLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [session, booting, hotelId])

  // ============================================================
  // Voix : annonce française (SpeechSynthesis fr-FR, rate=1.1)
  // - Coupée automatiquement en mode nuit (vibrations seulement)
  // ============================================================
  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined') return
    // Mode nuit : pas d'annonce vocale (vibrations seules).
    if (isNightRef.current) return
    try {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'fr-FR'
      u.rate = 1.1
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(u)
    } catch {
      /* ignore */
    }
  }, [])

  const vibrate = useCallback((pattern: number | number[]) => {
    try {
      navigator.vibrate?.(pattern)
    } catch {
      /* ignore */
    }
  }, [])

  const announce = useCallback(
    (text: string) => {
      setBanner(text)
      setTimeout(() => setBanner(null), 6000)
      // Son coupé en mode nuit OU si l'utilisateur a désactivé le son.
      // En mode nuit, on garde quand même la bannière visuelle.
      if (soundOnRef.current && !isNightRef.current) {
        speak(text)
      }
      // Vibration systématique (sauf si son coupé ET hors nuit →
      // l'utilisateur a explicitement coupé les notifications).
      if (soundOnRef.current || isNightRef.current) {
        vibrate(180)
      }
    },
    [speak, vibrate],
  )

  // ============================================================
  // Fetch tasks : polling 5s, détection nouvelles attributions
  // ============================================================
  const fetchTasks = useCallback(
    async (opts?: { silent?: boolean }): Promise<void> => {
      if (!session) return
      const silent = opts?.silent ?? true
      if (!silent) setTasksLoading(true)
      try {
        const res = await fetch(
          `/api/hotel/staff-tasks?staffId=${encodeURIComponent(session.id)}`,
          { cache: 'no-store' },
        )
        const json = await res.json()
        if (!res.ok || !json?.ok) {
          if (!silent) setTasksError(json?.error ?? 'Erreur de chargement.')
          return
        }
        const list: StaffTask[] = Array.isArray(json.data?.tasks) ? json.data.tasks : []
        setTasks(list)
        setTasksError(null)
        setLastPollAt(Date.now())

        // --- Détection nouvelles tâches assignées au staff ---
        // On annonce UNIQUEMENT les tâches :
        //   - assignedTo === session.name (assignées à moi)
        //   - dont l'id n'était pas vu au précédent poll
        // Au premier poll, on initialise seenIds sans annoncer.
        if (!firstPollRef.current) {
          const myName = session.name
          const known = seenIdsRef.current
          for (const t of list) {
            if (t.assignedTo === myName && !known.has(t.id)) {
              const loc = locText(t.loc, t.locRef)
              // Formulation demandée : « Nouvelle demande. Chambre 101. Ménage. »
              // ou « Nouveau signalement. Chambre 101. Maintenance. »
              const verb =
                t.type === 'incident' ? 'Nouveau signalement.' : 'Nouvelle demande.'
              const msg = loc
                ? `${verb} ${loc}. ${t.title}.`
                : `${verb} ${t.title}.`
              announce(msg)
              known.add(t.id)
            }
          }
        } else {
          // Premier poll : on seed seenIds sans announce.
          for (const t of list) seenIdsRef.current.add(t.id)
          firstPollRef.current = false
        }

        // Nettoyage : on retire des seenIds les tâches qui ne sont plus actives
        // (résolues / disparues) pour éviter une fuite mémoire.
        const activeIds = new Set(list.map((t) => t.id))
        for (const id of Array.from(seenIdsRef.current)) {
          if (!activeIds.has(id)) seenIdsRef.current.delete(id)
        }
      } catch {
        if (!silent) setTasksError('Erreur réseau.')
      } finally {
        if (!silent) setTasksLoading(false)
      }
    },
    [session, announce],
  )

  // ============================================================
  // Fetch history : tâches résolues (onglet Historique)
  // ============================================================
  const fetchHistory = useCallback(
    async (opts?: { silent?: boolean }): Promise<void> => {
      if (!session) return
      const silent = opts?.silent ?? true
      if (!silent) setHistoryLoading(true)
      try {
        const res = await fetch(
          `/api/hotel/staff-history?staffId=${encodeURIComponent(session.id)}`,
          { cache: 'no-store' },
        )
        const json = await res.json()
        if (!res.ok || !json?.ok) {
          if (!silent) setHistoryError(json?.error ?? 'Erreur de chargement de l\'historique.')
          return
        }
        const items: HistoryItem[] = Array.isArray(json.data?.items) ? json.data.items : []
        setHistory(items)
        setHistoryTotals(
          json.data?.totals ?? {
            count: items.length,
            avgDurationMin: 0,
            totalDurationMin: 0,
          },
        )
        setHistoryError(null)
      } catch {
        if (!silent) setHistoryError('Erreur réseau.')
      } finally {
        if (!silent) setHistoryLoading(false)
      }
    },
    [session],
  )

  // ============================================================
  // Effet : polling 5s quand session active
  // ============================================================
  useEffect(() => {
    if (!session) return
    firstPollRef.current = true
    seenIdsRef.current = new Set()
    void fetchTasks({ silent: false })
    pollTimerRef.current = setInterval(() => {
      void fetchTasks({ silent: true })
    }, 5000)
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [session, fetchTasks])

  // ============================================================
  // Effet : charger l'historique quand on bascule sur l'onglet
  // ============================================================
  useEffect(() => {
    if (!session) return
    if (activeTab === 'history') {
      void fetchHistory({ silent: false })
    }
  }, [activeTab, session, fetchHistory])

  // ============================================================
  // Login handler
  // ============================================================
  async function handleLogin() {
    setLoginError(null)
    const staffId = selectedStaffId.trim()
    const pin = pinInput.trim()
    if (!staffId) {
      setLoginError('Sélectionnez votre nom dans la liste.')
      return
    }
    if (!/^\d{4}$/.test(pin)) {
      setLoginError('Le PIN doit comporter 4 chiffres.')
      return
    }
    setLoginBusy(true)
    try {
      const res = await fetch('/api/hotel/staff-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId, pin }),
      })
      const json = await res.json()
      if (!res.ok || !json?.ok) {
        const msg = json?.error ?? 'Erreur d\'authentification.'
        setLoginError(msg)
        return
      }
      const d = json.data
      const newSession: StaffSession = {
        id: d.id,
        name: d.name,
        role: d.role,
        roleLabel: d.roleLabel,
        hotelId: d.hotelId,
      }
      saveSession(newSession)
      setSession(newSession)
      setPinInput('')
      setLoginError(null)
    } catch {
      setLoginError('Erreur réseau. Vérifiez votre connexion.')
    } finally {
      setLoginBusy(false)
    }
  }

  // ============================================================
  // Logout
  // ============================================================
  function handleLogout() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
    firstPollRef.current = true
    seenIdsRef.current = new Set()
    clearSession()
    setSession(null)
    setTasks([])
    setTasksError(null)
    setHistory([])
    setHistoryTotals(null)
    setHistoryError(null)
    setActiveTab('active')
    setPinInput('')
  }

  // ============================================================
  // Actions : prendre en charge / résoudre
  // ============================================================
  async function handleAction(task: StaffTask, action: 'take' | 'resolve') {
    if (!session) return
    setPendingActionId(task.id)
    try {
      const res = await fetch('/api/hotel/staff-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: session.id,
          taskId: task.id,
          taskType: task.type,
          action,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json?.ok) {
        const msg = json?.error ?? 'Action impossible.'
        announce(`Échec : ${msg}`)
        return
      }
      // Refresh immédiat pour refléter le changement de statut.
      await fetchTasks({ silent: true })
      // Si on vient de résoudre une tâche et qu'on est sur l'onglet
      // historique, rafraîchir l'historique aussi.
      if (action === 'resolve') {
        vibrate([80, 40, 80])
        if (activeTab === 'history') {
          void fetchHistory({ silent: true })
        }
      }
    } catch {
      announce('Erreur réseau.')
    } finally {
      setPendingActionId(null)
    }
  }

  // ============================================================
  // Sound toggle (persist localStorage)
  // - Désactivé automatiquement en mode nuit (vibrations seules)
  // ============================================================
  function toggleSound() {
    // En mode nuit, le son est forcé OFF — on ne permet pas
    // de l'activer (vibrations seulement pour ne pas réveiller).
    if (isNight) {
      // On autorise quand même le toggle pour préparer le jour,
      // mais l'annonce vocale reste coupée tant que isNight = true.
    }
    const next = !soundOn
    setSoundOn(next)
    try {
      localStorage.setItem(SOUND_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
    if (next && !isNight) {
      // Petit feedback vocal au moment de l'activation (hors nuit).
      speak('Annonces vocales activées.')
    } else {
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* ignore */
      }
    }
  }

  // ============================================================
  // Détection escalade : tâches pending > 10 min sans assignation
  // ============================================================
  function isEscalated(t: StaffTask): boolean {
    if (t.status !== 'pending') return false
    if (t.assignedTo !== null) return false
    const ageMin = (Date.now() - new Date(t.createdAt).getTime()) / 60000
    return ageMin > ESCALATION_MIN
  }

  // ============================================================
  // Rendu : écran de chargement
  // ============================================================
  if (booting) {
    return (
      <div className={`${PAGE_BG} min-h-screen flex items-center justify-center`}>
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-[#A855F7]" aria-hidden />
          <p className={`text-sm ${TEXT_SOFT}`}>Chargement…</p>
        </div>
      </div>
    )
  }

  // ============================================================
  // Rendu : écran de LOGIN
  // ============================================================
  if (!session) {
    return (
      <div className={`${PAGE_BG} min-h-screen flex flex-col`}>
        {/* Header */}
        <header className="px-5 pt-8 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#A855F7]/15 ring-1 ring-[#A855F7]/30">
              <Sparkles className="size-5 text-[#A855F7]" aria-hidden />
            </span>
            <div>
              <h1 className={`text-lg font-bold tracking-tight ${TEXT_MAIN}`}>
                Espace Employés
              </h1>
              <p className={`text-xs ${TEXT_SOFT}`}>Hôtellerie Connectée · FeedVoice</p>
            </div>
          </div>
        </header>

        {/* Card login */}
        <main className="flex-1 px-5 pb-10">
          <div className={`${CARD} mx-auto max-w-md rounded-2xl p-5 shadow-[0_8px_30px_rgba(168,85,247,0.08)]`}>
            <h2 className={`text-sm font-semibold uppercase tracking-wider ${TEXT_SOFT}`}>
              Connexion
            </h2>

            {/* Dropdown staff */}
            <label
              className={`mt-4 block text-xs font-medium uppercase tracking-wider ${TEXT_SOFT}`}
              htmlFor="hotel-staff-select"
            >
              Votre nom
            </label>
            {staffListLoading ? (
              <div className={`mt-2 flex items-center gap-2 text-sm ${TEXT_SOFT}`}>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Chargement de l'équipe…
              </div>
            ) : staffList.length === 0 ? (
              <div className={`mt-2 rounded-lg border border-[#A855F7]/20 bg-white/[0.04] px-3 py-3 text-sm ${TEXT_SOFT}`}>
                {staffListError ?? 'Aucun employé enregistré pour cet hôtel.'}
              </div>
            ) : (
              <select
                id="hotel-staff-select"
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                disabled={loginBusy}
                className={`mt-2 h-12 w-full rounded-lg border px-3 text-sm ${INPUT_CLS} ${
                  session ? 'opacity-60' : ''
                }`}
              >
                {staffList.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#1E1235] text-white">
                    {s.name} — {s.roleLabel ?? s.role}
                  </option>
                ))}
              </select>
            )}

            {/* PIN input */}
            <label
              className={`mt-4 block text-xs font-medium uppercase tracking-wider ${TEXT_SOFT}`}
              htmlFor="hotel-staff-pin"
            >
              PIN (4 chiffres)
            </label>
            <input
              id="hotel-staff-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="••••"
              value={pinInput}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                setPinInput(v)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && selectedStaffId && pinInput.length === 4) {
                  void handleLogin()
                }
              }}
              disabled={loginBusy || staffList.length === 0}
              className={`mt-2 h-12 w-full rounded-lg border px-3 text-center text-lg font-mono tracking-[0.5em] ${INPUT_CLS}`}
            />

            {/* Erreur */}
            {loginError && (
              <div className="mt-3 rounded-lg border border-[#F87171]/30 bg-[#F87171]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {loginError}
              </div>
            )}
            {staffListError && staffList.length === 0 && !loginError && (
              <div className="mt-3 rounded-lg border border-[#F87171]/30 bg-[#F87171]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {staffListError}
              </div>
            )}

            {/* Bouton connexion */}
            <button
              type="button"
              onClick={() => void handleLogin()}
              disabled={
                loginBusy ||
                !selectedStaffId ||
                pinInput.length !== 4 ||
                staffList.length === 0
              }
              className={`mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold tracking-wide transition disabled:opacity-50 disabled:cursor-not-allowed ${ACCENT_BTN}`}
            >
              {loginBusy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Connexion…
                </>
              ) : (
                'Se connecter'
              )}
            </button>

            {/* Aide */}
            <p className={`mt-4 text-center text-[11px] ${TEXT_FAINT}`}>
              PIN oublié ? Demandez à la direction de le régénérer depuis le dashboard.
            </p>
          </div>

          {/* Lien retour */}
          <p className={`mt-6 text-center text-[11px] ${TEXT_FAINT}`}>
            Hôtel ID : <span className="font-mono">{hotelId || '—'}</span>
          </p>
        </main>
      </div>
    )
  }

  // ============================================================
  // Rendu : écran TÂCHES (session active)
  // ============================================================
  const myName = session.name
  const myTasks = tasks.filter((t) => t.assignedTo === myName)
  const pickupTasks = tasks.filter((t) => t.assignedTo === null)
  const countTodo = myTasks.filter((t) => t.status === 'pending').length
  const countInProgress = myTasks.filter((t) => t.status === 'in_progress').length
  const countPickup = pickupTasks.length
  const countEscalated = tasks.filter(isEscalated).length

  const pageBg = isNight ? PAGE_BG_NIGHT : PAGE_BG
  const cardCls = isNight ? CARD_NIGHT : CARD

  return (
    <div className={`${pageBg} min-h-screen flex flex-col`}>
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[#A855F7]/20 bg-[#1A0B2E]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#A855F7]/20 ring-1 ring-[#A855F7]/40">
            <span className={`text-sm font-bold ${TEXT_MAIN}`}>{initials(session.name) || '?'}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-sm font-semibold ${TEXT_MAIN}`}>{session.name}</p>
            <p className={`truncate text-xs ${TEXT_SOFT}`}>
              {session.roleLabel ?? session.role}
            </p>
          </div>

          {/* Mode nuit — indicateur discret */}
          {isNight && (
            <span
              className="flex items-center gap-1 rounded-full bg-[#A855F7]/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#C084FC] ring-1 ring-[#A855F7]/30"
              title="Mode nuit activé (22h–6h) : annonces vocales coupées, vibrations uniquement."
            >
              <Moon className="size-3" aria-hidden />
              Mode nuit
            </span>
          )}

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Couper le son' : 'Activer le son'}
            className={`flex size-10 items-center justify-center rounded-lg transition ${OUTLINE_BTN} ${
              isNight ? 'opacity-60' : ''
            }`}
            title={isNight ? 'Son coupé automatiquement en mode nuit' : (soundOn ? 'Couper le son' : 'Activer le son')}
          >
            {soundOn && !isNight ? (
              <Volume2 className="size-5" aria-hidden />
            ) : (
              <VolumeX className="size-5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Déconnexion"
            className={`flex size-10 items-center justify-center rounded-lg transition ${OUTLINE_BTN}`}
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        </div>

        {/* Banner notification (annonce vocale récente) */}
        {banner && (
          <div className="mx-auto max-w-3xl px-4 pb-2">
            <div className="flex items-center gap-2 rounded-lg border border-[#A855F7]/40 bg-[#A855F7]/15 px-3 py-2 text-xs text-[#E8DFF5]">
              <Bell className="size-4 shrink-0 text-[#C084FC]" aria-hidden />
              <span className="truncate">{banner}</span>
            </div>
          </div>
        )}

        {/* Onglets : Tâches actives / Historique */}
        <div className="mx-auto max-w-3xl px-4 pb-2">
          <div className="flex gap-1 rounded-lg border border-[#A855F7]/15 bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('active')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                activeTab === 'active'
                  ? 'bg-[#A855F7] text-white'
                  : `text-[#E8DFF5]/60 hover:bg-white/[0.04]`
              }`}
            >
              <ListTodo className="size-3.5" aria-hidden />
              Tâches
              {countTodo + countInProgress > 0 && (
                <span className="ml-0.5 rounded-full bg-white/20 px-1.5 text-[10px]">
                  {countTodo + countInProgress}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                activeTab === 'history'
                  ? 'bg-[#A855F7] text-white'
                  : `text-[#E8DFF5]/60 hover:bg-white/[0.04]`
              }`}
            >
              <History className="size-3.5" aria-hidden />
              Historique
            </button>
          </div>
        </div>
      </header>

      {activeTab === 'active' ? (
        <>
          {/* KPIs */}
          <section className="mx-auto w-full max-w-3xl px-4 pt-4">
            <div className="grid grid-cols-3 gap-2">
              <KpiCard
                icon={<Clock className="size-4" aria-hidden />}
                label="À faire"
                value={countTodo}
                colorCls="text-[#FCD34D]"
                cardCls={cardCls}
              />
              <KpiCard
                icon={<HandHelping className="size-4" aria-hidden />}
                label="En cours"
                value={countInProgress}
                colorCls="text-[#C084FC]"
                cardCls={cardCls}
              />
              <KpiCard
                icon={<Bell className="size-4" aria-hidden />}
                label="À prendre"
                value={countPickup}
                colorCls="text-[#34D399]"
                cardCls={cardCls}
              />
            </div>
            {countEscalated > 0 && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-[#F87171]/40 bg-[#F87171]/10 px-3 py-2 text-xs font-semibold text-[#FCA5A5] animate-pulse"
              >
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {countEscalated} demande{countEscalated > 1 ? 's' : ''} en attente depuis plus de {ESCALATION_MIN} minutes
              </div>
            )}
          </section>

          {/* Liste des tâches */}
          <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-8">
            {/* Refresh manual + status */}
            <div className="mb-3 flex items-center justify-between">
              <h2 className={`text-xs font-semibold uppercase tracking-wider ${TEXT_SOFT}`}>
                Mes tâches
              </h2>
              <div className="flex items-center gap-2">
                {lastPollAt && (
                  <span className={`text-[11px] ${TEXT_FAINT}`}>
                    <RefreshCw className="mr-1 inline size-3" aria-hidden />
                    il y a {Math.max(0, Math.floor((Date.now() - lastPollAt) / 1000))}s
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void fetchTasks({ silent: false })}
                  disabled={tasksLoading}
                  aria-label="Rafraîchir"
                  className={`flex size-8 items-center justify-center rounded-md transition ${OUTLINE_BTN}`}
                >
                  <RefreshCw className={`size-4 ${tasksLoading ? 'animate-spin' : ''}`} aria-hidden />
                </button>
              </div>
            </div>

            {tasksLoading && tasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16">
                <Loader2 className="size-8 animate-spin text-[#A855F7]" aria-hidden />
                <p className={`text-sm ${TEXT_SOFT}`}>Chargement des tâches…</p>
              </div>
            ) : tasksError ? (
              <div className={`${cardCls} rounded-xl p-4 text-sm text-[#FCA5A5]`}>
                {tasksError}
              </div>
            ) : tasks.length === 0 ? (
              <div className={`${CARD_SOFT} flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16`}>
                <CheckCircle2 className="size-10 text-[#10B981]" aria-hidden />
                <p className={`text-sm font-semibold ${TEXT_MAIN}`}>Aucune tâche en attente</p>
                <p className={`text-xs ${TEXT_SOFT}`}>Bon travail, vous êtes à jour !</p>
              </div>
            ) : (
              <ul className="flex max-h-[calc(100vh-440px)] flex-col gap-3 overflow-y-auto pr-1">
                {tasks.map((t) => (
                  <TaskCard
                    key={`${t.type}-${t.id}`}
                    task={t}
                    isMine={t.assignedTo === myName}
                    escalated={isEscalated(t)}
                    busy={pendingActionId === t.id}
                    onTake={() => void handleAction(t, 'take')}
                    onResolve={() => void handleAction(t, 'resolve')}
                    cardCls={cardCls}
                  />
                ))}
              </ul>
            )}
          </main>
        </>
      ) : (
        <HistoryTab
          items={history}
          loading={historyLoading}
          error={historyError}
          totals={historyTotals}
          onRefresh={() => void fetchHistory({ silent: false })}
          cardCls={cardCls}
        />
      )}

      {/* Footer mini */}
      <footer className={`mt-auto border-t border-[#A855F7]/15 bg-[#1A0B2E]/80 px-4 py-2`}>
        <p className={`mx-auto max-w-3xl text-center text-[10px] ${TEXT_FAINT}`}>
          {activeTab === 'active'
            ? `Polling 5s · ${tasks.length} tâche${tasks.length > 1 ? 's' : ''} active${tasks.length > 1 ? 's' : ''}`
            : `Historique · ${history.length} intervention${history.length > 1 ? 's' : ''} résolue${history.length > 1 ? 's' : ''}`}
          {isNight && ' · Mode nuit'}
        </p>
      </footer>
    </div>
  )
}

// ============================================================
// Sous-composants
// ============================================================

function KpiCard({
  icon,
  label,
  value,
  colorCls,
  cardCls,
}: {
  icon: React.ReactNode
  label: string
  value: number
  colorCls: string
  cardCls: string
}) {
  return (
    <div className={`${cardCls} flex flex-col items-center gap-1 rounded-xl px-2 py-3`}>
      <span className={colorCls}>{icon}</span>
      <span className={`text-xl font-black ${TEXT_MAIN}`}>{value}</span>
      <span className={`text-[10px] uppercase tracking-wider ${TEXT_FAINT}`}>{label}</span>
    </div>
  )
}

function TaskCard({
  task,
  isMine,
  escalated,
  busy,
  onTake,
  onResolve,
  cardCls,
}: {
  task: StaffTask
  isMine: boolean
  escalated: boolean
  busy: boolean
  onTake: () => void
  onResolve: () => void
  cardCls: string
}) {
  const statusInfo = STATUS_INFO[task.status] ?? STATUS_INFO.pending
  const isIncident = task.type === 'incident'
  const loc = locText(task.loc, task.locRef)

  // Décision des boutons selon le statut + l'appartenance
  //  - assignedTo=null + pending → bouton "Prendre en charge" (claim)
  //  - assignedTo=me + pending   → boutons "Prendre en charge" (démarre) + "Résolu"
  //  - assignedTo=me + in_progress → bouton "Résolu"
  //  - resolved → la tâche n'est pas renvoyée par l'API (filtrée)
  const canTake =
    task.status !== 'resolved' &&
    (task.assignedTo === null || (isMine && task.status === 'pending'))
  const canResolve =
    task.status !== 'resolved' && (isMine || task.assignedTo === null)

  // Classe visuelle d'escalade : bordure rouge pulsée.
  const escalatedCls = escalated
    ? 'ring-2 ring-[#F87171] animate-pulse'
    : ''

  return (
    <li className={`${cardCls} rounded-xl p-4 ${escalatedCls}`}>
      {/* Top row : ref + type badge + status + escalade */}
      <div className="flex items-center gap-2">
        {isIncident ? (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#F87171]/15 ring-1 ring-[#F87171]/30">
            <AlertTriangle className="size-4 text-[#FCA5A5]" aria-hidden />
          </span>
        ) : (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#A855F7]/15 ring-1 ring-[#A855F7]/30">
            <Bell className="size-4 text-[#C084FC]" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] font-mono ${TEXT_FAINT}`}>
              <Hash className="inline size-3" aria-hidden />
              {task.ref}
            </span>
          </div>
          <p className={`truncate text-sm font-semibold ${TEXT_MAIN}`}>{task.title}</p>
        </div>
        {escalated && (
          <span className="shrink-0 animate-pulse rounded-md bg-[#F87171]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCA5A5] ring-1 ring-[#F87171]/50">
            <AlertTriangle className="mr-1 inline size-3" aria-hidden />
            En retard
          </span>
        )}
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusInfo.cls}`}>
          {statusInfo.label}
        </span>
      </div>

      {/* Location + il y a… */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {loc && (
          <span className={`inline-flex items-center gap-1 ${TEXT_SOFT}`}>
            <LocIcon loc={task.loc} />
            {loc}
          </span>
        )}
        <span className={TEXT_FAINT}>{timeAgo(task.createdAt)}</span>
        {!isMine && task.assignedTo && (
          <span className={`inline-flex items-center gap-1 ${TEXT_FAINT}`}>
            <UserCircle2 className="size-3" aria-hidden />
            {task.assignedTo}
          </span>
        )}
      </div>

      {/* Details */}
      {task.details && (
        <p className={`mt-2 line-clamp-2 rounded-md bg-white/[0.03] px-2 py-1.5 text-xs ${TEXT_SOFT}`}>
          {task.details}
        </p>
      )}

      {/* Action buttons */}
      <div className="mt-3 flex gap-2">
        {canTake && (
          <button
            type="button"
            onClick={onTake}
            disabled={busy}
            className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition disabled:opacity-50 ${ACCENT_BTN}`}
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <HandHelping className="size-4" aria-hidden />}
            Prendre en charge
          </button>
        )}
        {canResolve && (
          <button
            type="button"
            onClick={onResolve}
            disabled={busy}
            className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition disabled:opacity-50 ${SUCCESS_BTN}`}
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
            Résolu
          </button>
        )}
      </div>
    </li>
  )
}

// ============================================================
// Onglet Historique — tâches résolues du staff
// ============================================================
function HistoryTab({
  items,
  loading,
  error,
  totals,
  onRefresh,
  cardCls,
}: {
  items: HistoryItem[]
  loading: boolean
  error: string | null
  totals: { count: number; avgDurationMin: number; totalDurationMin: number } | null
  onRefresh: () => void
  cardCls: string
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-8">
      {/* En-tête + KPIs */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className={`text-xs font-semibold uppercase tracking-wider ${TEXT_SOFT}`}>
          Historique d'interventions
        </h2>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Rafraîchir l'historique"
          className={`flex size-8 items-center justify-center rounded-md transition ${OUTLINE_BTN}`}
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
        </button>
      </div>

      {/* KPIs agrégés */}
      {totals && (
        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className={`${cardCls} flex flex-col items-center gap-1 rounded-xl px-2 py-3`}>
            <CheckCircle2 className="size-4 text-[#34D399]" aria-hidden />
            <span className={`text-xl font-black ${TEXT_MAIN}`}>{totals.count}</span>
            <span className={`text-[10px] uppercase tracking-wider ${TEXT_FAINT}`}>Résolues</span>
          </div>
          <div className={`${cardCls} flex flex-col items-center gap-1 rounded-xl px-2 py-3`}>
            <Clock className="size-4 text-[#C084FC]" aria-hidden />
            <span className={`text-xl font-black ${TEXT_MAIN}`}>
              {formatDuration(totals.avgDurationMin)}
            </span>
            <span className={`text-[10px] uppercase tracking-wider ${TEXT_FAINT}`}>Durée moy.</span>
          </div>
          <div className={`${cardCls} flex flex-col items-center gap-1 rounded-xl px-2 py-3`}>
            <HandHelping className="size-4 text-[#FCD34D]" aria-hidden />
            <span className={`text-xl font-black ${TEXT_MAIN}`}>
              {formatDuration(totals.totalDurationMin)}
            </span>
            <span className={`text-[10px] uppercase tracking-wider ${TEXT_FAINT}`}>Temps total</span>
          </div>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Loader2 className="size-8 animate-spin text-[#A855F7]" aria-hidden />
          <p className={`text-sm ${TEXT_SOFT}`}>Chargement de l'historique…</p>
        </div>
      ) : error ? (
        <div className={`${cardCls} rounded-xl p-4 text-sm text-[#FCA5A5]`}>
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className={`${CARD_SOFT} flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16`}>
          <History className="size-10 text-[#A855F7]/60" aria-hidden />
          <p className={`text-sm font-semibold ${TEXT_MAIN}`}>Aucune intervention résolue</p>
          <p className={`text-xs ${TEXT_SOFT}`}>Vos tâches résolues apparaîtront ici.</p>
        </div>
      ) : (
        <ul className="flex max-h-[calc(100vh-440px)] flex-col gap-2 overflow-y-auto pr-1">
          {items.map((it) => {
            const isIncident = it.type === 'incident'
            const loc = locText(it.loc, it.locRef)
            return (
              <li key={`${it.type}-${it.id}`} className={`${cardCls} rounded-xl p-3`}>
                <div className="flex items-center gap-2">
                  {isIncident ? (
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#F87171]/15 ring-1 ring-[#F87171]/30">
                      <AlertTriangle className="size-3.5 text-[#FCA5A5]" aria-hidden />
                    </span>
                  ) : (
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#A855F7]/15 ring-1 ring-[#A855F7]/30">
                      <CheckCircle2 className="size-3.5 text-[#34D399]" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold ${TEXT_MAIN}`}>{it.title}</p>
                    <p className={`text-[11px] font-mono ${TEXT_FAINT}`}>
                      <Hash className="inline size-3" aria-hidden />
                      {it.ref}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#34D399] border border-[#10B981]/30">
                    {formatDuration(it.durationMin)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  {loc && (
                    <span className={`inline-flex items-center gap-1 ${TEXT_SOFT}`}>
                      <LocIcon loc={it.loc} />
                      {loc}
                    </span>
                  )}
                  <span className={TEXT_FAINT}>
                    Résolue le {formatDateTime(it.resolvedAt)}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
