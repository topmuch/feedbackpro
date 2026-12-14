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
//      liste des tâches assignées au staff + tâches non assignées
//      qu'il peut prendre. Polling toutes les 5 s.
//   3. Annonce vocale française (SpeechSynthesis fr-FR, rate=1.1)
//      quand une NOUVELLE tâche est assignée au staff :
//      « Nouvelle tâche assignée. Chambre 101. Ménage. »
//   4. Boutons d'action :
//      - « Prendre en charge » → POST /api/hotel/staff-action
//        action=take (status=in_progress + assignedTo=me).
//      - « Résolu » → POST /api/hotel/staff-action
//        action=resolve (status=resolved + resolvedAt=now).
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

// ----------------------------------------------------------------
// Palette Violet Premium Dark
// ----------------------------------------------------------------
const PAGE_BG = 'bg-gradient-to-b from-[#0F0820] via-[#1A0B2E] to-[#0F0820] text-[#E8DFF5]'
const CARD = 'bg-[#1E1235] border border-[#A855F7]/15'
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

  // --- Sound ---
  const [soundOn, setSoundOn] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)

  // --- Refs ---
  const seenIdsRef = useRef<Set<string>>(new Set())
  const firstPollRef = useRef(true)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ============================================================
  // Effet : au montage, restaurer la session + init son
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
    setBooting(false)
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
  // ============================================================
  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined') return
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

  const announce = useCallback(
    (text: string) => {
      setBanner(text)
      setTimeout(() => setBanner(null), 6000)
      if (soundOn) speak(text)
    },
    [soundOn, speak],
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
              const verb =
                t.type === 'incident' ? 'Nouvel incident assigné.' : 'Nouvelle tâche assignée.'
              const msg = loc
                ? `${verb} ${loc}. ${t.title}.`
                : `${verb} ${t.title}.`
              announce(msg)
              // vibration courte (mobile)
              try {
                navigator.vibrate?.(180)
              } catch {
                /* ignore */
              }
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
      if (action === 'resolve') {
        try {
          navigator.vibrate?.([80, 40, 80])
        } catch {
          /* ignore */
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
  // ============================================================
  function toggleSound() {
    const next = !soundOn
    setSoundOn(next)
    try {
      localStorage.setItem(SOUND_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
    if (next) {
      // Petit feedback vocal au moment de l'activation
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

  return (
    <div className={`${PAGE_BG} min-h-screen flex flex-col`}>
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
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Couper le son' : 'Activer le son'}
            className={`flex size-10 items-center justify-center rounded-lg transition ${OUTLINE_BTN}`}
          >
            {soundOn ? (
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
      </header>

      {/* KPIs */}
      <section className="mx-auto w-full max-w-3xl px-4 pt-4">
        <div className="grid grid-cols-3 gap-2">
          <KpiCard
            icon={<Clock className="size-4" aria-hidden />}
            label="À faire"
            value={countTodo}
            colorCls="text-[#FCD34D]"
          />
          <KpiCard
            icon={<HandHelping className="size-4" aria-hidden />}
            label="En cours"
            value={countInProgress}
            colorCls="text-[#C084FC]"
          />
          <KpiCard
            icon={<Bell className="size-4" aria-hidden />}
            label="À prendre"
            value={countPickup}
            colorCls="text-[#34D399]"
          />
        </div>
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
          <div className={`${CARD} rounded-xl p-4 text-sm text-[#FCA5A5]`}>
            {tasksError}
          </div>
        ) : tasks.length === 0 ? (
          <div className={`${CARD_SOFT} flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16`}>
            <CheckCircle2 className="size-10 text-[#10B981]" aria-hidden />
            <p className={`text-sm font-semibold ${TEXT_MAIN}`}>Aucune tâche en attente</p>
            <p className={`text-xs ${TEXT_SOFT}`}>Bon travail, vous êtes à jour !</p>
          </div>
        ) : (
          <ul className="flex max-h-[calc(100vh-340px)] flex-col gap-3 overflow-y-auto pr-1">
            {tasks.map((t) => (
              <TaskCard
                key={`${t.type}-${t.id}`}
                task={t}
                isMine={t.assignedTo === myName}
                busy={pendingActionId === t.id}
                onTake={() => void handleAction(t, 'take')}
                onResolve={() => void handleAction(t, 'resolve')}
              />
            ))}
          </ul>
        )}
      </main>

      {/* Footer mini */}
      <footer className={`mt-auto border-t border-[#A855F7]/15 bg-[#1A0B2E]/80 px-4 py-2`}>
        <p className={`mx-auto max-w-3xl text-center text-[10px] ${TEXT_FAINT}`}>
          Polling 5s · {tasks.length} tâche{tasks.length > 1 ? 's' : ''} active{tasks.length > 1 ? 's' : ''}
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
}: {
  icon: React.ReactNode
  label: string
  value: number
  colorCls: string
}) {
  return (
    <div className={`${CARD} flex flex-col items-center gap-1 rounded-xl px-2 py-3`}>
      <span className={colorCls}>{icon}</span>
      <span className={`text-xl font-black ${TEXT_MAIN}`}>{value}</span>
      <span className={`text-[10px] uppercase tracking-wider ${TEXT_FAINT}`}>{label}</span>
    </div>
  )
}

function TaskCard({
  task,
  isMine,
  busy,
  onTake,
  onResolve,
}: {
  task: StaffTask
  isMine: boolean
  busy: boolean
  onTake: () => void
  onResolve: () => void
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

  return (
    <li className={`${CARD} rounded-xl p-4`}>
      {/* Top row : ref + type badge + status */}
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
