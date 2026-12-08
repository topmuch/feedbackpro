"use client"

// ============================================================
// DemoView — Page démo Aminata multi-secteurs
// ------------------------------------------------------------
// Présente 4 scénarios vocaux : Aéroport, Salon VIP, Ville
// Connectée, Hôtel. Chaque scénario simule l'accueil Aminata
// avec un script réaliste + lecture vocale (TTS navigateur).
// ============================================================

import { useState, useCallback } from "react"
import { ArrowLeft, Volume2, Plane, Crown, Building2, Hotel, Check } from "lucide-react"
import { parler } from "@/lib/staff-tts"

type SectorId = "airport" | "vip" | "city" | "hotel"

type Scenario = {
  id: SectorId
  label: string
  icon: typeof Plane
  emoji: string
  color: string
  bg: string
  title: string
  subtitle: string
  script: string
  mockup: { title: string; lines: string[] }
}

const SCENARIOS: Scenario[] = [
  {
    id: "airport",
    label: "Aéroport",
    icon: Plane,
    emoji: "🛫",
    color: "#0D4FA5",
    bg: "linear-gradient(135deg, #0D4FA5 0%, #0A3D82 100%)",
    title: "Aminata — Aéroport",
    subtitle: "Assistante vocale passagers & ops",
    script: "Bienvenue à l'aéroport. Je suis Aminata, votre assistante. Vol Air France AF 123 à destination de Paris, embarquement porte B12 à 14h30. Le salon VIP est accessible niveau 2. Souhaitez-vous être guidé vers la porte d'embarquement ?",
    mockup: {
      title: "✈️ Aéroport — Scan QR Passager",
      lines: [
        "Bonjour, je suis Aminata.",
        "Vol AF123 → Paris CDG",
        "Porte B12 · Embarquement 14h30",
        "Salon VIP : Niveau 2",
        "🟢 Vol à l'heure",
      ],
    },
  },
  {
    id: "vip",
    label: "Salon VIP",
    icon: Crown,
    emoji: "💎",
    color: "#B8860B",
    bg: "linear-gradient(135deg, #B8860B 0%, #8B6914 100%)",
    title: "Nathalie — Salon VIP",
    subtitle: "Service silencieux & reconnaissance client",
    script: "Bienvenue au salon VIP, je suis Nathalie. Votre table 5 est prête, vue sur la piste. Le buffet est servi jusqu'à 16 heures. Un thé à la menthe vous sera apporté. Pour toute demande, scannez le QR code sur votre table, je recevrai votre demande en silence.",
    mockup: {
      title: "💎 Salon VIP — QR Table",
      lines: [
        "Bienvenue, je suis Nathalie.",
        "Table 5 · Vue piste",
        "Buffet servi jusqu'à 16h",
        "Thé à la menthe en cours",
        "🔇 Service silencieux actif",
      ],
    },
  },
  {
    id: "city",
    label: "Ville Connectée",
    icon: Building2,
    emoji: "🏛️",
    color: "#6B4C9A",
    bg: "linear-gradient(135deg, #6B4C9A 0%, #4A3570 100%)",
    title: "Aminata — Ville Connectée",
    subtitle: "Assistante citoyenne (Français & Wolof)",
    script: "Bonjour, je suis Aminata, votre guide citoyenne. La mairie de Dakar est ouverte de 8 heures à 17 heures. Vous pouvez signaler un incident, contacter un artisan, ou réserver la salle des fêtes. Pour les urgences, composez le 17. Comment puis-je vous aider aujourd'hui ?",
    mockup: {
      title: "🏛️ Ville Connectée — QR Plaque",
      lines: [
        "Bonjour, je suis Aminata.",
        "Mairie ouverte 8h-17h",
        "Signaler · Artisans · Santé",
        "Salle des fêtes · Projets",
        "🚨 Urgences : 17",
      ],
    },
  },
  {
    id: "hotel",
    label: "Hôtel",
    icon: Hotel,
    emoji: "🏨",
    color: "#059669",
    bg: "linear-gradient(135deg, #059669 0%, #047857 100%)",
    title: "Aminata — Hôtel",
    subtitle: "Conciergerie vocale & services chambres",
    script: "Bienvenue à l'hôtel, je suis Aminata, votre concierge. Votre chambre 304 est au troisième étage, côté jardin. Le petit-déjeuner est servi de 6h30 à 10h au restaurant. La piscine est ouverte jusqu'à 21h. Pour commander un service en chambre, scannez le QR code sur votre table de nuit.",
    mockup: {
      title: "🏨 Hôtel — QR Chambre",
      lines: [
        "Bienvenue, je suis Aminata.",
        "Chambre 304 · 3e étage",
        "Petit-déj : 6h30-10h",
        "Piscine : jusqu'à 21h",
        "Room service via QR",
      ],
    },
  },
]

export function DemoView({ onBack }: { onBack: () => void }) {
  const [active, setActive] = useState<Scenario | null>(null)
  const [speaking, setSpeaking] = useState(false)

  const handlePlay = useCallback((scenario: Scenario) => {
    setSpeaking(true)
    try {
      parler(scenario.script)
    } catch {
      /* TTS indisponible */
    }
    // Reset after estimated speech duration (~10s for these scripts)
    setTimeout(() => setSpeaking(false), 12000)
  }, [])

  return (
    <div className="min-h-screen bg-[#FAFAF7]">
      {/* Header fixe */}
      <header className="sticky top-0 z-50 border-b border-[#EAE5DC] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-[#0D4FA5] transition hover:bg-[#0D4FA5]/5"
          >
            <ArrowLeft size={18} />
            Retour
          </button>
          <div className="flex items-center gap-2">
            <img src="/feedvoice/logo@2x.png" alt="FeedVoice" className="h-7 w-auto" />
            <span className="rounded-full bg-[#FFD700]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#B8860B]">
              Démo
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* Hero */}
        <div className="mb-8 text-center">
          <img src="/feedvoice/logo@2x.png" alt="FeedVoice" className="mx-auto mb-4 h-14 w-auto" />
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#0D4FA5]/5 px-4 py-1.5">
            <Volume2 size={16} className="text-[#0D4FA5]" />
            <span className="text-xs font-bold uppercase tracking-wide text-[#0D4FA5]">Assistante vocale IA</span>
          </div>
          <h1 className="text-3xl font-bold text-[#1A1A1A] sm:text-4xl" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
            Démo Aminata
          </h1>
          <p className="mt-2 text-base text-[#1A1A1A]/60">
            Découvrez comment Aminata accueille et guide vos clients dans 4 secteurs.
            <br className="hidden sm:block" />
            Cliquez sur un secteur pour écouter le scénario vocal.
          </p>
        </div>

        {/* Cartes secteurs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SCENARIOS.map((s) => {
            const Icon = s.icon
            const isActive = active?.id === s.id
            return (
              <button
                key={s.id}
                onClick={() => {
                  setActive(s)
                  handlePlay(s)
                }}
                className="group relative overflow-hidden rounded-2xl p-5 text-left shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl"
                style={{ background: s.bg, minHeight: "180px" }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-3xl">{s.emoji}</span>
                  <Icon size={24} className="text-white/40" />
                </div>
                <h3 className="text-lg font-bold text-white" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
                  {s.label}
                </h3>
                <p className="mt-1 text-xs text-white/70">{s.subtitle}</p>
                {isActive && (
                  <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white/20 px-2 py-1 text-[10px] font-bold text-white">
                    {speaking ? (
                      <>
                        <Volume2 size={12} className="animate-pulse" /> En cours…
                      </>
                    ) : (
                      <>
                        <Check size={12} /> Sélectionné
                      </>
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* Scénario actif — mockup + script */}
        {active && (
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {/* Mockup téléphone */}
            <div className="flex flex-col items-center">
              <div className="w-full max-w-sm rounded-[2rem] border-4 border-[#1A1A1A] bg-white p-1 shadow-2xl">
                <div className="rounded-[1.5rem] overflow-hidden" style={{ background: active.bg }}>
                  {/* Header */}
                  <div className="px-5 pb-4 pt-6 text-center text-white">
                    <span className="text-3xl">{active.emoji}</span>
                    <h4 className="mt-2 text-sm font-bold" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
                      {active.title}
                    </h4>
                  </div>
                  {/* Contenu simulé */}
                  <div className="space-y-2 bg-white/95 px-5 pb-6 pt-4">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#1A1A1A]/40">
                      {active.mockup.title}
                    </p>
                    {active.mockup.lines.map((line, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-[#F5F5F5] px-3 py-2 text-sm text-[#1A1A1A]"
                        style={{ animation: `demoFadeIn 0.3s ease ${i * 0.15}s both` }}
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* Bouton rejouer */}
              <button
                onClick={() => handlePlay(active)}
                className="mt-4 flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:scale-105"
                style={{ background: active.color }}
              >
                <Volume2 size={18} className={speaking ? "animate-pulse" : ""} />
                {speaking ? "Aminata parle…" : "Réécouter Aminata"}
              </button>
            </div>

            {/* Script */}
            <div className="rounded-2xl border border-[#EAE5DC] bg-white p-6 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <span
                  className="flex size-8 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: active.color }}
                >
                  {active.emoji}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#1A1A1A]">{active.label} — Script vocal</h3>
                  <p className="text-xs text-[#1A1A1A]/50">Ce que Aminata dit au client</p>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#1A1A1A]/75" style={{ fontStyle: "italic" }}>
                « {active.script} »
              </p>
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#0D4FA5]/5 p-3">
                <Volume2 size={18} className="shrink-0 text-[#0D4FA5]" />
                <p className="text-xs text-[#1A1A1A]/60">
                  Activez le son de votre appareil pour entendre Aminata. La synthèse vocale utilise la voix du navigateur (français).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Section informative */}
        <div className="mt-12 rounded-2xl bg-[#0D4FA5] p-6 text-center text-white">
          <h2 className="text-lg font-bold" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
            Une seule plateforme, cinq secteurs
          </h2>
          <p className="mt-2 text-sm text-white/80">
            Aéroport · Salon VIP · Ville Connectée · Commerce · Compagnie aérienne
          </p>
          <p className="mt-1 text-xs text-white/60">
            Chaque secteur dispose de son assistant vocal dédié avec scénarios sur mesure.
          </p>
        </div>
      </main>

      <style>{`
        @keyframes demoFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
