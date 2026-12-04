"use client"

// ============================================================
// FeedVoice — LOGIN-2 : DEUX pages de connexion distinctes
// ------------------------------------------------------------
// 1. <AuthView />          — ÉTABLISSEMENTS (/login)
//    Design premium crème #ffffff + bleu #0D4FA5 + anthracite,
//    Playfair Display (titres) + Inter (corps) — aligné sur la
//    landing premium. Split-screen desktop (panneau noir/bleu à
//    gauche), formulaire + toggle Connexion/Inscription à droite.
//    Comptes démo Restaurant + lien discret vers l'espace admin.
//
// 2. <AuthViewAdmin />     — SUPERADMIN (/admin-login)
//    Design exclusif noir #1A1A1A + or, carte centrée, AUCUNE
//    inscription ni bouton démo restaurant. Si des identifiants
//    non-SUPERADMIN sont saisis ici : session refusée + nettoyée.
//
// 3. <TenantSelectionStep /> — onboarding post-inscription (TENANT-3),
//    logique inchangée, surface restylée crème/bleu.
//
// Le store reste la source de vérité : authMode / setAuthMode /
// demoLogin / prefillLogin / refreshSession / setView. Après un
// succès : refreshSession() puis setView selon le rôle.
//
// BUG « identifiants saisis 2 fois » — corrigé côté SW (network-first
// sur /api/*) et ceinture de sécurité côté formulaire : après login,
// on navigue selon le rôle RENVOYÉ PAR L'API (pas seulement la
// session re-fetchée), et un filet de sécurité force la sortie de
// la vue auth si refreshSession échoue.
// ============================================================

import { createElement, useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AnimatePresence, motion } from "framer-motion"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Star,
  Store,
  Plane,
  PlaneTakeoff,
  Wine,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { useAppStore } from "@/store/app-store"
import { BrandMark } from "@/components/feedbackpro/brand-mark"

// ============================================================
// Design tokens — alignés sur la landing premium
//   crème #ffffff · bleu #0D4FA5 / #0D4FA5 · anthracite #1A1A1A
//   noir #1A1A1A · Playfair Display (titres) · Inter (corps)
// ============================================================

const AUTH_CSS = `
@keyframes fbp-aurora1 { 0%,100%{transform:translate(0,0) scale(1)} 33%{transform:translate(60px,-40px) scale(1.1)} 66%{transform:translate(-30px,30px) scale(0.95)} }
@keyframes fbp-aurora2 { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(-50px,40px) scale(1.05)} }
@keyframes fbp-aurora3 { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(40px,-30px) scale(0.9)} }
.fbp-aurora1 { animation: fbp-aurora1 22s ease-in-out infinite; }
.fbp-aurora2 { animation: fbp-aurora2 27s ease-in-out infinite; }
.fbp-aurora3 { animation: fbp-aurora3 32s ease-in-out infinite; }
@keyframes fbp-shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
.fbp-shimmer { background-size:200% auto; animation: fbp-shimmer 3.2s linear infinite; }
@keyframes fbp-glow { 0%,100%{opacity:.55} 50%{opacity:.95} }
.fbp-glow { animation: fbp-glow 5s ease-in-out infinite; }
.fbp-serif { font-family:'Playfair Display', Georgia, serif; }
.fbp-input { border-color:#E5E7EB; }
.fbp-input:focus-visible {
  border-color: var(--fbp-accent, #0D4FA5) !important;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--fbp-accent, #0D4FA5) 14%, transparent) !important;
  outline: none !important;
}
.fbp-tab-underline {
  transform-origin: left center;
}
@media (prefers-reduced-motion: reduce) {
  .fbp-aurora1, .fbp-aurora2, .fbp-aurora3, .fbp-shimmer, .fbp-glow { animation: none; }
}
`

// ============================================================
// Schémas de validation locaux (messages 100 % français)
// Le endpoint /api/auth/register exige aussi adresse + ville
// (min 5 / min 2) — le formulaire simplifié ne les collecte
// pas : on envoie des valeurs-joker valides que l'utilisateur
// complètera ensuite dans son dashboard (Paramètres).
// ============================================================

const emailChamp = z
  .string()
  .trim()
  .min(1, "L'adresse email est requise")
  .pipe(z.email("Adresse email invalide"))

const motDePasseChamp = z
  .string()
  .min(6, "Le mot de passe doit contenir au moins 6 caractères")

const connexionSchema = z.object({
  email: emailChamp,
  password: z.string().min(1, "Le mot de passe est requis"),
})

// Le « Secteur » n'est plus demandé séparément à l'inscription :
// il est déduit automatiquement du type de tenant choisi (carte
// Aéroport / Compagnie / Salon VIP / Ville Connectée / Commerce).
// L'utilisateur pourra affiner son secteur en Paramètres après
// inscription. Voir TENANT_LABEL ci-dessous dans InscriptionForm.

const inscriptionSchema = z.object({
  nomEtablissement: z
    .string()
    .trim()
    .min(2, "Indiquez le nom de votre établissement")
    .max(80, "Le nom ne peut pas dépasser 80 caractères"),
  email: emailChamp,
  password: motDePasseChamp,
})

type ValeursConnexion = z.infer<typeof connexionSchema>
type ValeursInscription = z.infer<typeof inscriptionSchema>

// ============================================================
// Retour landing avec nettoyage de l'URL (/login → /)
// ============================================================

function retourLanding(setView: (v: "landing") => void) {
  try {
    if (typeof window !== "undefined" && window.location.pathname === "/login") {
      window.history.replaceState({}, "", "/")
    }
  } catch {
    /* ignore */
  }
  setView("landing")
}

// ============================================================
// SECTOR_CONFIG — Pages de connexion sectorisées
// ------------------------------------------------------------
// /login?sector=<id> affiche un split layout dédié par secteur :
// branding & features à gauche (couleurs du secteur), formulaire
// de connexion à droite (PanneauForm existant, inchangé).
// Sans ?sector=, AuthView conserve son design premium crème/bleu.
// Secteurs : airport · city · vip · classic · airline.
// ============================================================

type SectorConfig = {
  id: string
  name: string
  tagline: string
  bgColor: string
  accentColor: string
  textColor: string
  features: string[]
  emoji: string
  description: string
}

const SECTOR_CONFIG: Record<string, SectorConfig> = {
  airport: {
    id: "airport",
    name: "FeedVoice Airport",
    tagline: "Supervision aéroportuaire temps réel",
    bgColor: "#000d10",
    accentColor: "#0D4FA5",
    textColor: "#FAFAF7",
    features: [
      "Wallboard TV — alertes vocales automatiques",
      "PWA Staff — assignation & résolution mobile",
      "IA prédictive — anticipation des pics d'affluence",
      "Notifications push, SMS, WhatsApp multi-canal",
    ],
    emoji: "✈️",
    description: "La plateforme de supervision la plus avancée pour aéroports.",
  },
  city: {
    id: "city",
    name: "Ville Connectée",
    tagline: "Votre quartier, connecté",
    bgColor: "#0026A3",
    accentColor: "#0D4FA5",
    textColor: "#FFFFFF",
    features: [
      "Aminata — assistante vocale citoyenne (Wolof & Français)",
      "Plaques QR — 53 communes de Dakar pré-chargeables",
      "Signalements citoyens avec routage automatique (Police, Senelec, ONAS)",
      "SOS silencieux, check-in école, annonces municipales",
    ],
    emoji: "🏙️",
    description: "La plateforme citoyenne qui connecte la mairie aux habitants.",
  },
  vip: {
    id: "vip",
    name: "FeedVoice VIP Lounge",
    tagline: "L'art de recevoir en toute discrétion",
    bgColor: "#0F0F0F",
    accentColor: "#0D4FA5",
    textColor: "#F5F5F0",
    features: [
      "Nathalie — reconnaissance client VIP (Gold/Platinum/Diamond)",
      "Service silencieux — push discret, aucun son",
      "Gestion objets perdus, prêts, douches, menu",
      "Rapport mensuel automatique",
    ],
    emoji: "🥂",
    description: "Le standard du service VIP pour salons premium.",
  },
  classic: {
    id: "classic",
    name: "FeedVoice Commerce",
    tagline: "Le Coach IA d'audit qualité continu",
    bgColor: "#FAF6F0",
    accentColor: "#0D4FA5",
    textColor: "#1F2937",
    features: [
      "QR codes — collecte de retours clients en 1 scan",
      "Coach IA — rapport quotidien avec recommandations",
      "Alertes WhatsApp/SMS sur retours négatifs",
      "Onboarding guidé J0/J3/J7 + recap hebdomadaire",
    ],
    emoji: "🏪",
    description: "La plateforme qui transforme les retours clients en actions.",
  },
  airline: {
    id: "airline",
    name: "FeedVoice Airline",
    tagline: "Gestion des litiges & opérations compagnie",
    bgColor: "#1E3A8A",
    accentColor: "#0D4FA5",
    textColor: "#FFFFFF",
    features: [
      "Gestion des litiges bagages en temps réel",
      "Escalade automatique au duty manager (>10 min)",
      "Suivi par gate et par vol",
      "Notifications push au personnel de piste",
    ],
    emoji: "🛫",
    description: "La plateforme de gestion des opérations pour compagnies aériennes.",
  },
}

// ============================================================
// Helpers — icônes sectorisées & couleur accent (défaut or)
// ============================================================

type LucideIcon = typeof Plane

const SECTOR_ICON_MAP: Record<string, LucideIcon> = {
  airport: Plane,
  city: Building2,
  vip: Wine,
  classic: Store,
  airline: PlaneTakeoff,
}

function sectorIcon(id: string): LucideIcon {
  return SECTOR_ICON_MAP[id] ?? Building2
}

/** Couleur accent par défaut (or) si pas de secteur fourni. */
function accentOf(c?: SectorConfig): string {
  return c?.accentColor ?? "#0D4FA5"
}

// ============================================================
// SECTOR_SELECT — Page de choix du secteur (/secteurs)
// ------------------------------------------------------------
// Grille de cartes (Aéroport, Ville Connectée, VIP Lounge,
// Commerce, Compagnie) + carte SuperAdmin. Chaque carte mène
// vers la page de connexion sectorisée /login?sector=<id> qui
// affiche un split layout dédié (infos secteur à gauche,
// formulaire de connexion à droite, couleurs propres).
// ============================================================

export function SectorSelectionView() {
  const setAuthMode = useAppStore((s) => s.setAuthMode)
  const setView = useAppStore((s) => s.setView)

  const choisir = (id: string) => {
    try {
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", `/login?sector=${id}`)
      }
    } catch {
      /* ignore */
    }
    setAuthMode("login")
  }

  const retourAccueil = () => {
    try {
      if (typeof window !== "undefined" && window.location.pathname === "/secteurs") {
        window.history.replaceState({}, "", "/")
      }
    } catch {
      /* ignore */
    }
    setView("landing")
  }

  const secteurs = Object.values(SECTOR_CONFIG)

  return (
    <div
      className="relative min-h-screen overflow-hidden text-[#1A1A1A]"
      style={{
        background:
          "radial-gradient(ellipse 80% 60% at 50% 0%, #FFFFFF 0%, #FAFAFA 70%)",
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        {/* Header */}
        <header className="mb-12 flex flex-col items-center text-center lg:mb-16">
          <button
            onClick={retourAccueil}
            className="mb-8 inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 transition hover:text-gray-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Retour à l&apos;accueil
          </button>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-[#0D4FA5]">
            FeedVoice
          </p>
          <h1 className="fbp-serif text-3xl font-bold text-[#1A1A1A] sm:text-4xl lg:text-5xl">
            Choisissez votre plateforme
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-gray-500 sm:text-base">
            Sélectionnez la plateforme correspondant à votre activité. Chaque secteur dispose de son propre espace de connexion et de ses fonctionnalités dédiées.
          </p>
        </header>

        {/* Grille de cartes secteur */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {secteurs.map((s) => {
            const Icon = sectorIcon(s.id)
            return (
              <button
                key={s.id}
                onClick={() => choisir(s.id)}
                className="group relative flex flex-col rounded-2xl border border-gray-100 bg-white p-7 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                {/* Liseré accentué animé (apparaît au survol) */}
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 w-1 origin-top scale-y-0 opacity-0 transition-all duration-300 group-hover:scale-y-100 group-hover:opacity-100"
                  style={{ background: s.accentColor }}
                  aria-hidden
                />

                {/* Pastille icône colorée (32px) */}
                <div
                  className="mb-5 flex h-8 w-8 items-center justify-center rounded-full shadow-sm"
                  style={{ background: s.accentColor }}
                >
                  <Icon className="h-4 w-4 text-white" strokeWidth={2.25} aria-hidden />
                </div>

                <h2 className="fbp-serif text-lg font-bold leading-tight text-[#1A1A1A]">
                  {s.name}
                </h2>
                <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">
                  {s.tagline}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">
                  {s.description}
                </p>

                {/* Features */}
                <ul className="mt-5 space-y-2">
                  {s.features.slice(0, 3).map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2 text-xs leading-relaxed text-gray-600"
                    >
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: s.accentColor }}
                        aria-hidden
                      />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA bas : lien texte discret avec flèche */}
                <div className="mt-6 border-t border-gray-100 pt-4">
                  <span
                    className="inline-flex items-center gap-1.5 text-sm font-medium transition-all group-hover:gap-2.5"
                    style={{ color: s.accentColor }}
                  >
                    Accéder <ArrowRight className="h-4 w-4" aria-hidden />
                  </span>
                </div>
              </button>
            )
          })}

          {/* Carte SuperAdmin — même design, accent gris discret */}
          <button
            onClick={() => {
              try {
                if (typeof window !== "undefined") window.history.replaceState({}, "", "/admin-login")
              } catch {
                /* ignore */
              }
              setView("auth-admin")
            }}
            className="group relative flex flex-col rounded-2xl border border-gray-100 bg-white p-7 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
          >
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-1 origin-top scale-y-0 opacity-0 transition-all duration-300 group-hover:scale-y-100 group-hover:opacity-100"
              style={{ background: "#0D4FA5" }}
              aria-hidden
            />
            <div className="mb-5 flex h-8 w-8 items-center justify-center rounded-full bg-[#0D4FA5] shadow-sm">
              <ShieldCheck className="h-4 w-4 text-white" strokeWidth={2.25} aria-hidden />
            </div>
            <h2 className="fbp-serif text-lg font-bold leading-tight text-[#1A1A1A]">
              Espace SuperAdmin
            </h2>
            <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">
              Pilotage de la plateforme
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-600">
              Console d&apos;administration globale : utilisateurs, secteurs, notifications, revenus et opérations.
            </p>
            <ul className="mt-5 space-y-2">
              <li className="flex items-start gap-2 text-xs leading-relaxed text-gray-600">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                <span>Gestion des utilisateurs & secteurs</span>
              </li>
              <li className="flex items-start gap-2 text-xs leading-relaxed text-gray-600">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                <span>Supervision des opérations globales</span>
              </li>
              <li className="flex items-start gap-2 text-xs leading-relaxed text-gray-600">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                <span>Statistiques, notifications & revenus</span>
              </li>
            </ul>
            <div className="mt-6 border-t border-gray-100 pt-4">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-all group-hover:gap-2.5">
                Accéder <ArrowRight className="h-4 w-4" aria-hidden />
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// VUE 1 — ÉTABLISSEMENTS (crème/bleu premium, split screen)
// Page /login — restaurants, hôtels, aéroports, salons VIP…
// Avec ?sector=<id> : split layout sectorisé (branding gauche,
// formulaire droite). Sans secteur : design premium par défaut.
// ============================================================

export function AuthView({ sector }: { sector?: string | null } = {}) {
  const config = sector ? SECTOR_CONFIG[sector] : undefined

  // --- Page sectorisée : branding secteur à gauche, formulaire à droite ---
  if (config) {
    return (
      <div className="relative grid min-h-screen grid-cols-1 bg-white lg:grid-cols-5">
        <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />

        {/* LEFT — branding secteur (desktop only, 60%) — fond blanc, tint sectoriel très subtil */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-white p-12 lg:flex lg:col-span-3 lg:p-20">
          {/* Dégradé sectoriel très subtil dans le coin bas-droit */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(135deg, transparent 60%, ${config.accentColor}0a 100%)`,
            }}
            aria-hidden
          />

          {/* Watermark — grande icône sectorielle en filigrane (bottom-right) */}
          <div
            className="pointer-events-none absolute bottom-6 right-6"
            style={{ opacity: 0.04 }}
            aria-hidden
          >
            {createElement(sectorIcon(config.id), {
              className: "h-[300px] w-[300px]",
              strokeWidth: 0.5,
              style: { color: config.accentColor },
            })}
          </div>

          {/* En-tête : pastille icône (40px) + nom sectoriel accentué */}
          <div className="relative flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full shadow-sm"
              style={{ background: config.accentColor }}
            >
              {createElement(sectorIcon(config.id), {
                className: "h-5 w-5 text-white",
                strokeWidth: 2,
                "aria-hidden": true,
              })}
            </div>
            <div>
              <h1
                className="text-base font-semibold leading-tight"
                style={{ color: config.accentColor }}
              >
                {config.name}
              </h1>
              <p className="text-xs text-gray-400">{config.tagline}</p>
            </div>
          </div>

          {/* Centre : description + features */}
          <div className="relative space-y-8">
            <h2 className="fbp-serif max-w-md text-3xl font-bold leading-[1.15] text-[#1A1A1A] lg:text-4xl">
              {config.description}
            </h2>
            <ul className="max-w-md space-y-3.5">
              {config.features.map((f, i) => (
                <li key={i} className="flex items-start gap-3">
                  <Check
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{ color: config.accentColor }}
                    aria-hidden
                  />
                  <span className="text-sm leading-relaxed text-gray-700">{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bas : copyright minimal */}
          <p className="relative text-xs text-gray-400">© FeedVoice</p>
        </div>

        {/* RIGHT — formulaire de connexion (40% desktop, plein sur mobile) */}
        <div className="lg:col-span-2">
          <PanneauForm sectorConfig={config} />
        </div>
      </div>
    )
  }

  // --- Page par défaut (sans secteur) : design premium crème/bleu inchangé ---
  return (
    <div className="relative grid grid-cols-1 bg-[#ffffff] lg:grid-cols-2">
      <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />
      <PanneauVisuelEtab />
      <PanneauForm />
    </div>
  )
}

// ============================================================
// Panneau visuel (gauche, desktop) — noir & or, aurora dorées,
// grille subtile, logo, tagline Playfair, témoignage glass,
// rangée de secteurs desservis, stats sociales.
// ============================================================

function PanneauVisuelEtab() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden overflow-hidden bg-gradient-to-br from-[#1A1A1A] via-[#1A1A1A] to-[#1A1A1A] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
    >
      {/* Aurora dorées (3, floues, loops lents) */}
      <div className="fbp-aurora1 pointer-events-none absolute -top-32 -left-24 h-[40rem] w-[40rem] rounded-full bg-[#0D4FA5]/15 blur-[120px]" />
      <div className="fbp-aurora2 pointer-events-none absolute top-1/4 -right-32 h-[36rem] w-[36rem] rounded-full bg-[#0D4FA5]/10 blur-[120px]" />
      <div className="fbp-aurora3 pointer-events-none absolute -bottom-32 left-1/3 h-[32rem] w-[32rem] rounded-full bg-[#0A3D82]/10 blur-[120px]" />

      {/* Grille subtile en arrière-plan */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(13,79,165,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(13,79,165,0.7) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Liseré doré vertical */}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-[#0D4FA5]/40 to-transparent" />

      {/* ---------- En-tête : logo sur carte claire ---------- */}
      <div className="relative flex items-center gap-3">
        <BrandMark tone="white" className="h-7" />
      </div>

      {/* ---------- Centre : tagline + témoignage + secteurs ---------- */}
      <div className="relative space-y-8">
        <h2 className="max-w-lg text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-white xl:text-5xl">
          L&apos;excellence opérationnelle,{" "}
          <em className="italic text-[#0D4FA5]">mesurée en temps réel</em>.
        </h2>

        {/* Témoignage glass dark */}
        <figure className="max-w-md rounded-none border border-white/15 bg-white/5 p-6 backdrop-blur-md">
          <div className="mb-3 flex gap-1" aria-hidden>
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className="h-4 w-4 fill-[#0D4FA5] text-[#0D4FA5]" />
            ))}
          </div>
          <blockquote className="text-lg font-medium leading-relaxed text-white/95">
            « FeedVoice a transformé notre gestion des incidents. Nous réagissons avant
            même que le client ne parte. »
          </blockquote>
          <figcaption className="mt-4 text-sm font-medium text-[#0D4FA5]">
            — Gérant de restaurant
          </figcaption>
        </figure>

        {/* Secteurs desservis */}
        <div className="flex flex-wrap gap-2">
          {[
            { emoji: "✈️", label: "Aéroports" },
            { emoji: "🥂", label: "Salons VIP" },
            { emoji: "🏪", label: "Commerces" },
            { emoji: "🍽️", label: "Restaurants" },
          ].map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-2 rounded-full border border-[#0D4FA5]/30 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur-sm"
            >
              <span aria-hidden>{s.emoji}</span>
              {s.label}
            </span>
          ))}
        </div>
      </div>

      {/* ---------- Bas : ligne de stats sociales ---------- */}
      <div className="relative flex items-center gap-6 text-white">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-[#0D4FA5] text-[#0D4FA5]" aria-hidden />
          <span className="text-sm font-semibold">4.9/5</span>
        </div>
        <div className="h-4 w-px bg-white/25" aria-hidden />
        <span className="text-sm font-semibold">+2M feedbacks</span>
        <div className="h-4 w-px bg-white/25" aria-hidden />
        <span className="text-sm font-semibold">98% satisfaction</span>
      </div>
    </aside>
  )
}

// ============================================================
// Panneau formulaire (droite, toujours visible) — fond blanc.
// Badge secteur pilule (mobile + desktop), tabs texte subtils
// avec soulignement accentué, puis AnimatePresence pour le
// slide-in du formulaire actif. Accent couleur sectorielle
// (défaut bleu #0D4FA5) propagé aux formulaires enfants.
// ============================================================

function PanneauForm({ sectorConfig }: { sectorConfig?: SectorConfig } = {}) {
  const authMode = useAppStore((s) => s.authMode)
  const setAuthMode = useAppStore((s) => s.setAuthMode)
  const setView = useAppStore((s) => s.setView)
  const accent = accentOf(sectorConfig)

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-white px-6 py-12 sm:px-8 lg:px-10"
      style={{ ["--fbp-accent" as string]: accent } as React.CSSProperties}
    >
      <div className="w-full max-w-md space-y-8">
        {/* Badge secteur — pilule discrète avec emoji + nom (mobile + desktop) */}
        {sectorConfig && (
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-1.5">
              <span className="text-sm" aria-hidden>
                {sectorConfig.emoji}
              </span>
              <span className="text-xs font-medium text-gray-700">
                {sectorConfig.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                try {
                  if (typeof window !== "undefined") {
                    window.history.replaceState({}, "", "/secteurs")
                  }
                } catch {
                  /* ignore */
                }
                setView("sector-select")
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 transition hover:text-gray-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Autres secteurs
            </button>
          </div>
        )}

        {/* Logo mobile (panneau visuel caché sur petit écran) */}
        {!sectorConfig && (
          <div className="flex items-center justify-between lg:hidden">
            <button
              type="button"
              onClick={() => retourLanding(setView)}
              className="flex items-center gap-2"
              aria-label="Retour à l'accueil"
            >
              <BrandMark className="h-6" />
            </button>
            <button
              type="button"
              onClick={() => retourLanding(setView)}
              className="text-xs font-medium text-gray-400 transition-colors hover:text-[#1A1A1A]"
            >
              Accueil
            </button>
          </div>
        )}

        {/* ---------- Toggle Connexion / Inscription — tabs texte subtils ---------- */}
        <div className="flex gap-6 border-b border-gray-100">
          {(["login", "signup"] as const).map((mode) => {
            const actif = authMode === mode
            const label = mode === "login" ? "Connexion" : "Inscription"
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setAuthMode(mode)}
                className="relative pb-3 text-sm transition-colors"
                style={{
                  color: actif ? accent : "#9CA3AF",
                  fontWeight: actif ? 600 : 400,
                }}
                aria-pressed={actif}
              >
                {label}
                {actif && (
                  <motion.div
                    layoutId="auth-tab-underline"
                    className="fbp-tab-underline absolute -bottom-px left-0 right-0 h-0.5"
                    style={{ background: accent }}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* ---------- Formulaires : slide-in (opacity + x) au switch ---------- */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={authMode}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.32, ease: "easeOut" }}
          >
            {authMode === "login" ? (
              <ConnexionForm accent={accent} />
            ) : (
              <InscriptionForm accent={accent} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

// ============================================================
// FORMULAIRE DE CONNEXION ÉTABLISSEMENTS
// Email + mot de passe (show/hide) + bouton anthracite/bleu +
// mot de passe oublié + divider « ou » + compte démo Restaurant
// + lien discret vers l'espace SuperAdmin (/admin-login).
// ============================================================

// Classe utilitaire des champs — enterprise net : bordure fine arrondie,
// focus state accentué (couleur sectorielle via --fbp-accent).
const CHAMP_ETAB =
  "fbp-input h-11 rounded-lg border bg-white pl-11 pr-11 text-sm text-[#1A1A1A] placeholder:text-gray-400"

function ConnexionForm({ accent = "#0D4FA5" }: { accent?: string }) {
  const prefillLogin = useAppStore((s) => s.prefillLogin)
  const demoLogin = useAppStore((s) => s.demoLogin)
  const refreshSession = useAppStore((s) => s.refreshSession)
  const setView = useAppStore((s) => s.setView)
  const setAuthMode = useAppStore((s) => s.setAuthMode)
  // TENANT-3 — Login classique : on ne déclenche PAS l'onboarding tenant.
  // Les utilisateurs existants ont déjà choisi leur tenant (classic par
  // défaut pour les comptes pré-TENANT-3) et vont directement à leur
  // dashboard selon leur tenantType.
  const setJustRegistered = useAppStore((s) => s.setJustRegistered)

  const [showPassword, setShowPassword] = useState(false)
  const [erreurApi, setErreurApi] = useState<string | null>(null)
  const [demoLoading, setDemoLoading] = useState<"pro" | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ValeursConnexion>({
    resolver: zodResolver(connexionSchema),
    defaultValues: { email: "", password: "" },
  })

  // Pré-remplissage automatique quand demoLogin(kind) est invoqué
  // ailleurs dans l'app (ex : CTA landing, page /demo). On évite la
  // boucle en ne déclenchant l'effet que sur l'identifiant du payload.
  useEffect(() => {
    if (!prefillLogin) return
    setValue("email", prefillLogin.email)
    setValue("password", prefillLogin.password)
  }, [prefillLogin, setValue])

  /** Soumission classique (email + password saisis) */
  async function aLaSoumission(valeurs: ValeursConnexion) {
    await tenterConnexion(valeurs.email, valeurs.password)
  }

  /** Quick login démo : pré-remplit + envoie directement la requête. */
  async function demoRapide(kind: "pro") {
    const creds = { email: "demo@pizzeria.fr", password: "demo1234" }
    // Synchronise le store (au cas où d'autres composants suivent prefillLogin)
    demoLogin(kind)
    // Reflète les valeurs dans le formulaire (transparence UX)
    setValue("email", creds.email)
    setValue("password", creds.password)
    setDemoLoading(kind)
    await tenterConnexion(creds.email, creds.password, kind)
    setDemoLoading(null)
  }

  /** Appel réel à /api/auth/login + refreshSession + redirection. */
  async function tenterConnexion(email: string, password: string, kindDemo?: "pro") {
    setErreurApi(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const brut = typeof json?.error === "string" ? json.error : ""
        if (brut.toLowerCase().includes("suspendu")) {
          setErreurApi("Votre compte a été suspendu. Contactez le support.")
        } else if (kindDemo) {
          setErreurApi("Compte de démo indisponible pour le moment. Réessayez plus tard.")
        } else {
          setErreurApi(brut || "Email ou mot de passe incorrect.")
        }
        return
      }
      // Succès : rôle renvoyé par l'API (source de vérité immédiate).
      // refreshSession() recharge la session complète puis deriveView
      // route vers la bonne vue (admin pour SUPERADMIN, dashboard sinon).
      // LOGIN-2 — Ceinture de sécurité anti « double saisie » : si
      // refreshSession échouait (réponse périmée), on force quand même
      // la sortie de la vue auth vers le bon dashboard.
      const roleApi: string = json?.data?.user?.role ?? ""
      setJustRegistered(false)
      await refreshSession()
      const st = useAppStore.getState()
      const roleFinal = roleApi || st.session?.user.role || ""
      if (st.view === "auth" || st.view === "auth-admin") {
        setView(roleFinal === "SUPERADMIN" ? "admin" : "dashboard")
      }
    } catch {
      setErreurApi("Impossible de contacter le serveur. Vérifiez votre connexion.")
    }
  }

  return (
    <form onSubmit={handleSubmit(aLaSoumission)} className="space-y-6" noValidate>
      {/* Titre + sous-titre */}
      <div className="space-y-1.5">
        <h2 className="fbp-serif text-2xl font-bold tracking-[-0.01em] text-[#1A1A1A]">
          Bon retour <em className="italic" style={{ color: accent }}>!</em>
        </h2>
        <p className="text-sm text-gray-500">Accédez à votre espace établissement</p>
      </div>

      {/* Email */}
      <div className="space-y-2">
        <Label htmlFor="email-connexion" className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Email
        </Label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <Input
            id="email-connexion"
            type="email"
            inputMode="email"
            placeholder="vous@etablissement.fr"
            autoComplete="email"
            aria-invalid={!!errors.email}
            {...register("email")}
            className={CHAMP_ETAB}
          />
        </div>
        <ErreurChamp message={errors.email?.message} />
      </div>

      {/* Mot de passe (show/hide) */}
      <div className="space-y-2">
        <Label htmlFor="password-connexion" className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Mot de passe
        </Label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <Input
            id="password-connexion"
            type={showPassword ? "text" : "password"}
            placeholder="Votre mot de passe"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...register("password")}
            className={CHAMP_ETAB}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-700"
            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <ErreurChamp message={errors.password?.message} />
      </div>

      {erreurApi && <ErreurApi message={erreurApi} />}

      {/* Bouton « Se connecter » — accent sectoriel, plein largeur, hover assombri */}
      <button
        type="submit"
        disabled={isSubmitting || !!demoLoading}
        className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-sm transition-all hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60"
        style={{ background: accent }}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Connexion en cours…
          </>
        ) : (
          <>
            Se connecter
            <ArrowRight className="h-4 w-4" aria-hidden />
          </>
        )}
      </button>

      {/* Mot de passe oublié — lien texte discret aligné à droite */}
      <div className="-mt-2 flex justify-end">
        <a
          href="mailto:support@feedvoice.fr?subject=Mot%20de%20passe%20oubli%C3%A9"
          className="text-xs text-gray-400 transition hover:text-gray-700"
        >
          Mot de passe oublié ?
        </a>
      </div>

      {/* Essayer la démo — ghost button (outline) */}
      <button
        type="button"
        onClick={() => demoRapide("pro")}
        disabled={!!demoLoading || isSubmitting}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-all hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {demoLoading === "pro" ? (
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: accent }} aria-hidden />
        ) : (
          <Building2 className="h-4 w-4" style={{ color: accent }} aria-hidden />
        )}
        Essayer la démo
      </button>

      {/* ---------- Lien bascule vers l'inscription ---------- */}
      <p className="text-center text-sm text-gray-500">
        Pas encore de compte ?{" "}
        <button
          type="button"
          onClick={() => setAuthMode("signup")}
          className="font-medium transition hover:underline"
          style={{ color: accent }}
        >
          S&apos;inscrire
        </button>
      </p>

      {/* ---------- Accès SuperAdmin — lien discret en bas ---------- */}
      <p className="text-center text-xs text-gray-400">
        Vous êtes SuperAdmin ?{" "}
        <a
          href="/admin-login"
          className="font-medium text-gray-500 transition hover:text-gray-700 hover:underline"
        >
          Espace dédié
        </a>
      </p>
    </form>
  )
}

// ============================================================
// FORMULAIRE D'INSCRIPTION (simplifié)
// 5 champs uniquement : nom établissement, email, mot de passe,
// secteur (select). Les champs adresse/ville/whatsapp/zones/logo
// non collectés ici sont envoyés avec des valeurs-joker valides
// (l'utilisateur les complétera dans son dashboard Paramètres).
// Promesse : « 5 minutes de setup. Pas de carte bancaire. »
// ============================================================

function InscriptionForm({ accent = "#0D4FA5" }: { accent?: string }) {
  const refreshSession = useAppStore((s) => s.refreshSession)
  const setAuthMode = useAppStore((s) => s.setAuthMode)
  const setJustRegistered = useAppStore((s) => s.setJustRegistered)
  const { toast } = useToast()

  const [showPassword, setShowPassword] = useState(false)
  const [erreurApi, setErreurApi] = useState<string | null>(null)
  const [tenantChoice, setTenantChoice] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ValeursInscription>({
    resolver: zodResolver(inscriptionSchema),
    mode: "onTouched",
    defaultValues: {
      nomEtablissement: "",
      email: "",
      password: "",
    },
  })

  // Secteur déduit du type de tenant choisi (plus de select dédié).
  const TENANT_LABEL: Record<string, string> = {
    airport: "Aéroport",
    airline: "Compagnie Aérienne",
    vip_lounge: "Salon VIP",
    city: "Ville Connectée",
    classic: "Commerce",
  }

  async function aLaSoumission(valeurs: ValeursInscription) {
    setErreurApi(null)
    if (!tenantChoice) {
      setErreurApi("Veuillez choisir un type d'établissement ci-dessus.")
      return
    }
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: valeurs.email,
          password: valeurs.password,
          nomEtablissement: valeurs.nomEtablissement,
          typeEtablissement: TENANT_LABEL[tenantChoice] ?? "Commerce",
          tenantType: tenantChoice,
          adresse: "À compléter dans les paramètres",
          ville: "À compléter",
          whatsapp: "",
          logoUrl: "",
          zones: [],
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setErreurApi(json?.error || "Impossible de créer votre compte. Réessayez dans un instant.")
        return
      }
      // Le tenantType est déjà sauvé côté serveur. On refresh la session
      // et deriveView route vers le bon dashboard selon le tenantType.
      setJustRegistered(false)
      try { localStorage.removeItem("fp_just_registered") } catch {}
      await refreshSession()
      toast({
        title: "Bienvenue sur FeedVoice",
        description: "Votre compte est créé. Votre dashboard est prêt.",
      })
    } catch {
      setErreurApi("Impossible de contacter le serveur. Vérifiez votre connexion.")
    }
  }

  // 4 cartes tenant — remplace le select secteur (style enterprise cohérent)
  const TENANT_CARDS = [
    { value: "airport", emoji: "✈️", titre: "Aéroport", desc: "Infrastructure & ops — wallboard, supervision" },
    { value: "airline", emoji: "🛫", titre: "Compagnie Aérienne", desc: "Escale & passager — check-in, litiges bagages" },
    { value: "vip_lounge", emoji: "🥂", titre: "Salon VIP", desc: "Luxe & discrétion — buffet, douches, conciergerie" },
    { value: "city", emoji: "🏙️", titre: "Ville Connectée", desc: "Établissements publics — plaques QR citoyennes, Aminata" },
    { value: "classic", emoji: "🏪", titre: "Commerce classique", desc: "Restaurant, hôtel, boutique — dashboard standard" },
  ]

  return (
    <form onSubmit={handleSubmit(aLaSoumission)} className="space-y-6" noValidate>
      {/* Titre + sous-titre */}
      <div className="space-y-1.5">
        <h2 className="fbp-serif text-2xl font-bold tracking-[-0.01em] text-[#1A1A1A]">
          Créer votre <em className="italic" style={{ color: accent }}>compte</em>
        </h2>
        <p className="text-sm text-gray-500">5 minutes de setup. Pas de carte bancaire.</p>
      </div>

      {/* CHOIX DU TENANT — cartes épurées */}
      <div className="space-y-3">
        <Label className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Quel type d&apos;établissement gérez-vous ?
        </Label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {TENANT_CARDS.map((card) => {
            const actif = tenantChoice === card.value
            return (
              <button
                key={card.value}
                type="button"
                onClick={() => setTenantChoice(card.value)}
                aria-pressed={actif}
                className="group relative flex flex-col items-start gap-2 rounded-lg border bg-white p-4 text-left transition-all hover:border-gray-300 hover:shadow-sm"
                style={
                  actif
                    ? { borderColor: accent, boxShadow: `0 0 0 3px color-mix(in srgb, ${accent} 15%, transparent)` }
                    : { borderColor: "#E5E7EB" }
                }
              >
                <span className="text-2xl" aria-hidden>{card.emoji}</span>
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#1A1A1A]">{card.titre}</h3>
                  <p className="text-xs leading-snug text-gray-500">{card.desc}</p>
                </div>
                {actif && (
                  <span
                    className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-full text-white"
                    style={{ background: accent }}
                    aria-hidden
                  >
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {erreurApi && !tenantChoice && (
          <p className="text-xs font-medium text-rose-500">{erreurApi}</p>
        )}
      </div>

      {/* Nom de l'établissement */}
      <div className="space-y-2">
        <Label htmlFor="nom-etablissement" className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Nom de l&apos;établissement
        </Label>
        <div className="relative">
          <Building2
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <Input
            id="nom-etablissement"
            placeholder="Ex : Le Petit Bistrot"
            autoComplete="organization"
            aria-invalid={!!errors.nomEtablissement}
            {...register("nomEtablissement")}
            className={`${CHAMP_ETAB} pr-4`}
          />
        </div>
        <ErreurChamp message={errors.nomEtablissement?.message} />
      </div>

      {/* Email */}
      <div className="space-y-2">
        <Label htmlFor="email-inscription" className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Email
        </Label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <Input
            id="email-inscription"
            type="email"
            inputMode="email"
            placeholder="vous@etablissement.fr"
            autoComplete="email"
            aria-invalid={!!errors.email}
            {...register("email")}
            className={`${CHAMP_ETAB} pr-4`}
          />
        </div>
        <ErreurChamp message={errors.email?.message} />
      </div>

      {/* Mot de passe (show/hide) */}
      <div className="space-y-2">
        <Label htmlFor="password-inscription" className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Mot de passe
        </Label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <Input
            id="password-inscription"
            type={showPassword ? "text" : "password"}
            placeholder="6 caractères minimum"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register("password")}
            className={CHAMP_ETAB}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-700"
            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <ErreurChamp message={errors.password?.message} />
      </div>

      {erreurApi && <ErreurApi message={erreurApi} />}

      {/* Bouton « Créer mon compte » — accent sectoriel, plein largeur */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-sm transition-all hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60"
        style={{ background: accent }}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Création en cours…
          </>
        ) : (
          <>
            Créer mon compte
            <ArrowRight className="h-4 w-4" aria-hidden />
          </>
        )}
      </button>

      {/* Lien bascule vers la connexion */}
      <p className="text-center text-sm text-gray-500">
        Déjà un compte ?{" "}
        <button
          type="button"
          onClick={() => setAuthMode("login")}
          className="font-medium transition hover:underline"
          style={{ color: accent }}
        >
          Se connecter
        </button>
      </p>
    </form>
  )
}

// ============================================================
// VUE 2 — SUPERADMIN (/admin-login)
// Design exclusif noir #1A1A1A + bleu : carte centrée, badge
// « Espace SuperAdmin », AUCUNE inscription, aucun bouton démo
// restaurant. Les identifiants non-SUPERADMIN sont refusés et
// la session créée est immédiatement nettoyée côté serveur.
// ============================================================

export function AuthViewAdmin() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#1A1A1A] px-4 py-10 sm:px-6">
      <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />

      {/* Halo doré central + aurora */}
      <div className="fbp-glow pointer-events-none absolute left-1/2 top-1/3 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0D4FA5]/10 blur-[130px]" />
      <div className="fbp-aurora2 pointer-events-none absolute -bottom-40 -left-24 h-[28rem] w-[28rem] rounded-full bg-[#0A3D82]/10 blur-[120px]" />
      <div className="fbp-aurora3 pointer-events-none absolute -top-40 right-0 h-[26rem] w-[26rem] rounded-full bg-[#0D4FA5]/8 blur-[120px]" />

      {/* Grille subtile */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(13,79,165,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(13,79,165,0.8) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />

      {/* Lien retour (haut gauche) */}
      <a
        href="/login"
        className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white/50 transition-colors hover:text-[#0D4FA5] sm:left-6 sm:top-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Espace établissement
      </a>

      <CarteAdmin />
    </div>
  )
}

function CarteAdmin() {
  const refreshSession = useAppStore((s) => s.refreshSession)
  const setView = useAppStore((s) => s.setView)
  const setJustRegistered = useAppStore((s) => s.setJustRegistered)

  const [showPassword, setShowPassword] = useState(false)
  const [erreurApi, setErreurApi] = useState<string | null>(null)
  const [demoLoading, setDemoLoading] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ValeursConnexion>({
    resolver: zodResolver(connexionSchema),
    defaultValues: { email: "", password: "" },
  })

  async function aLaSoumission(valeurs: ValeursConnexion) {
    await tenterConnexionAdmin(valeurs.email, valeurs.password)
  }

  /** Pré-remplit + soumet le compte démo SuperAdmin. */
  async function demoAdmin() {
    const creds = { email: "admin@feedbackpro.fr", password: "admin123" }
    setValue("email", creds.email)
    setValue("password", creds.password)
    setDemoLoading(true)
    await tenterConnexionAdmin(creds.email, creds.password)
    setDemoLoading(false)
  }

  /**
   * Connexion SuperAdmin :
   *  - identifiants invalides → erreur classique
   *  - identifiants valides MAIS rôle ≠ SUPERADMIN → session refusée,
   *    nettoyée côté serveur (logout) et erreur dédiée : un Pro ne doit
   *    PAS se retrouver connecté en revenant sur la landing.
   *  - SUPERADMIN → refreshSession (network-first) → deriveView route
   *    vers "admin" ; filet de sécurité si la vue n'a pas changé.
   */
  async function tenterConnexionAdmin(email: string, password: string) {
    setErreurApi(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const brut = typeof json?.error === "string" ? json.error : ""
        if (brut.toLowerCase().includes("suspendu")) {
          setErreurApi("Votre compte a été suspendu. Contactez le support.")
        } else {
          setErreurApi(brut || "Identifiants incorrects.")
        }
        return
      }

      const role: string = json?.data?.user?.role ?? ""
      if (role !== "SUPERADMIN") {
        // Refus : ces identifiants ne sont pas ceux du back-office.
        // On supprime la session qui vient d'être créée pour ce compte Pro
        // (sinon il resterait connecté en arrière-plan côté navigateur).
        try {
          await fetch("/api/auth/logout", { method: "POST" })
        } catch {
          /* ignore */
        }
        setErreurApi("Ces identifiants ne donnent pas accès à l'espace SuperAdmin.")
        return
      }

      // Succès SUPERADMIN
      setJustRegistered(false)
      await refreshSession()
      const st = useAppStore.getState()
      if (st.view === "auth-admin" || st.view === "auth" || st.view === "landing") {
        setView("admin")
      }
    } catch {
      setErreurApi("Impossible de contacter le serveur. Vérifiez votre connexion.")
    }
  }

  return (
    <div className="relative z-10 w-full max-w-md">
      {/* Carte noir/bleu */}
      <div className="rounded-none border border-[#0D4FA5]/35 bg-[#1A1A1A]/90 p-8 shadow-2xl shadow-black/60 backdrop-blur-md sm:p-10">
        {/* Badge espace superadmin */}
        <div className="mb-6 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#0D4FA5]/40 bg-[#0D4FA5]/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A3D82]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            Espace SuperAdmin
          </span>
          <BrandMark tone="white" className="h-6 opacity-90" />
        </div>

        <form onSubmit={handleSubmit(aLaSoumission)} className="space-y-5" noValidate>
          {/* Titre */}
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold tracking-[-0.02em] text-white">
              Accès <em className="italic text-[#0D4FA5]">Direction</em>
            </h1>
            <p className="text-sm text-white/50">
              Back-office FeedVoice — accès restreint.
            </p>
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="admin-email" className="text-sm font-medium text-[#A8C5E8]">
              Email administrateur
            </Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35"
                aria-hidden
              />
              <Input
                id="admin-email"
                type="email"
                inputMode="email"
                placeholder="admin@feedbackpro.fr"
                autoComplete="email"
                autoFocus
                aria-invalid={!!errors.email}
                {...register("email")}
                className="h-12 rounded-xl border border-[#0D4FA5]/25 bg-[#1A1A1A] pl-11 pr-4 text-[#E8F0FC] placeholder:text-white/30 focus-visible:border-[#0D4FA5] focus-visible:ring-2 focus-visible:ring-[#0D4FA5]/30"
              />
            </div>
            <ErreurChamp message={errors.email?.message} />
          </div>

          {/* Mot de passe */}
          <div className="space-y-1.5">
            <Label htmlFor="admin-password" className="text-sm font-medium text-[#A8C5E8]">
              Mot de passe
            </Label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35"
                aria-hidden
              />
              <Input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                {...register("password")}
                className="h-12 rounded-xl border border-[#0D4FA5]/25 bg-[#1A1A1A] pl-11 pr-11 text-[#E8F0FC] placeholder:text-white/30 focus-visible:border-[#0D4FA5] focus-visible:ring-2 focus-visible:ring-[#0D4FA5]/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-white/35 transition-colors hover:bg-white/5 hover:text-[#0D4FA5]"
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <ErreurChamp message={errors.password?.message} />
          </div>

          {erreurApi && <ErreurApi message={erreurApi} sombre />}

          {/* Bouton « Accéder » — gradient doré */}
          <button
            type="submit"
            disabled={isSubmitting || demoLoading}
            className="fbp-shimmer flex w-full items-center justify-center gap-2 rounded-full bg-[#0D4FA5] px-4 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#0A3D82] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Vérification…
              </>
            ) : (
              <>
                Accéder au back-office
                <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
        </form>

        {/* Accès démo (discret) */}
        <div className="mt-6 border-t border-[#0D4FA5]/15 pt-4">
          <button
            type="button"
            onClick={demoAdmin}
            disabled={demoLoading || isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white/40 transition-colors hover:text-[#0D4FA5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {demoLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            )}
            Pré-remplir l&apos;accès démo SuperAdmin
          </button>
        </div>
      </div>

      {/* Mention bas de carte */}
      <p className="mt-6 text-center text-xs text-white/30">
        Connexion surveillée — FeedVoice Direction
      </p>
    </div>
  )
}

// ============================================================
// Blocs d'erreur (API + champ) — variante sombre pour /admin-login
// ============================================================

function ErreurApi({ message, sombre = false }: { message: string; sombre?: boolean }) {
  return (
    <p
      className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm leading-snug ${
        sombre
          ? "border border-rose-500/30 bg-rose-500/10 text-rose-300"
          : "bg-rose-50 text-rose-700"
      }`}
      role="alert"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      {message}
    </p>
  )
}

function ErreurChamp({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="text-xs text-rose-600" role="alert">
      {message}
    </p>
  )
}

// ============================================================
// TENANT-3 — Étape de sélection du type d'établissement
// ------------------------------------------------------------
// Affichée après inscription réussie (view === "onboarding-tenant").
// L'utilisateur choisit son type d'établissement parmi 4 options :
//   - Aéroport       (infrastructure & ops)
//   - Compagnie      (escale & passager)
//   - Salon VIP      (luxe & discrétion)
//   - Commerce       (restaurant, hôtel, etc.)
//
// Au clic : POST /api/auth/tenant avec le tenantType choisi →
// refreshSession() pour recharger la session avec le nouveau
// tenantType → setJustRegistered(false) pour sortir de l'onboarding
// → deriveView route vers le dashboard correspondant :
//   - airport    → "dashboard" (ProDashboard + onglets aéroport)
//   - airline    → "airline"
//   - vip_lounge → "vip"
//   - classic    → "dashboard"
// ============================================================

type TenantOption = {
  value: "airport" | "airline" | "vip_lounge" | "city" | "classic"
  emoji: string
  titre: string
  description: string
  icon: typeof Plane
  accent: string // classes tailwind pour le hover/border
}

const TENANT_OPTIONS: readonly TenantOption[] = [
  {
    value: "airport",
    emoji: "✈️",
    titre: "Aéroport",
    description: "Infrastructure & ops — wallboard, salle de supervision",
    icon: Plane,
    accent: "hover:border-[#0D4FA5]/70 hover:bg-[#E8F0FC]",
  },
  {
    value: "airline",
    emoji: "🛫",
    titre: "Compagnie Aérienne",
    description: "Escale & passager — check-in, embarquement, litiges bagages",
    icon: Plane,
    accent: "hover:border-[#0D4FA5]/70 hover:bg-[#E8F0FC]",
  },
  {
    value: "vip_lounge",
    emoji: "🥂",
    titre: "Salon VIP",
    description: "Luxe & discrétion — buffet, douches, conciergerie",
    icon: Wine,
    accent: "hover:border-[#0D4FA5]/70 hover:bg-[#E8F0FC]",
  },
  {
    value: "city",
    emoji: "🏙️",
    titre: "Ville Connectée",
    description: "Établissements publics — plaques QR citoyennes, Aminata",
    icon: Building2,
    accent: "hover:border-[#0D4FA5]/60 hover:bg-[#0D4FA5]/5",
  },
  {
    value: "classic",
    emoji: "🏪",
    titre: "Commerce classique",
    description: "Restaurant, hôtel, etc. — dashboard FeedVoice standard",
    icon: Store,
    accent: "hover:border-stone-400 hover:bg-[#E8F0FC]",
  },
] as const

export function TenantSelectionStep() {
  const refreshSession = useAppStore((s) => s.refreshSession)
  const setJustRegistered = useAppStore((s) => s.setJustRegistered)
  const setView = useAppStore((s) => s.setView)
  const logout = useAppStore((s) => s.logout)
  const { toast } = useToast()

  const [selection, setSelection] = useState<TenantOption["value"] | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [erreurApi, setErreurApi] = useState<string | null>(null)

  async function choisirTenant(value: TenantOption["value"]) {
    setErreurApi(null)
    setSelection(value)
    setSubmitting(true)
    try {
      const res = await fetch("/api/auth/tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantType: value }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setErreurApi(json?.error || "Impossible d'enregistrer votre choix. Réessayez.")
        setSubmitting(false)
        return
      }
      // Succès : on recharge la session avec le nouveau tenantType.
      // setJustRegistered(false) avant refreshSession pour que deriveView
      // route vers le dashboard final (pas vers onboarding-tenant).
      setJustRegistered(false)
      try { localStorage.removeItem("fp_just_registered") } catch {}
      await refreshSession()
      // Safety net : si deriveView n'a pas changé la vue, on force le
      // dashboard Pro classique (compatible classic + airport).
      const st = useAppStore.getState()
      if (st.view === "onboarding-tenant") {
        setView("dashboard")
      }
      toast({
        title: "Type d'établissement enregistré",
        description: "Votre dashboard est prêt.",
      })
    } catch {
      setErreurApi("Impossible de contacter le serveur. Vérifiez votre connexion.")
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#ffffff] px-4 py-8 sm:px-6 lg:px-8">
      <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />
      <div className="w-full max-w-2xl space-y-6">
        {/* Logo + retour */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => logout()}
            className="flex items-center gap-2"
            aria-label="Se déconnecter"
          >
            <BrandMark className="h-6" />
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="text-xs font-medium text-stone-400 hover:text-[#1A1A1A]"
          >
            Se déconnecter
          </button>
        </div>

        {/* Titre */}
        <div className="space-y-2 text-center">
          <h2 className="text-3xl font-bold tracking-[-0.02em] text-[#1A1A1A]">
            Quel type d&apos;établissement <em className="italic text-[#0D4FA5]">gérez-vous</em> ?
          </h2>
          <p className="text-sm text-stone-500">
            Votre tableau de bord sera adapté à votre activité. Vous pourrez le modifier
            plus tard dans les Paramètres.
          </p>
        </div>

        {/* Grille 4 cartes (2x2 sur desktop, 1 colonne sur mobile) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TENANT_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const actif = selection === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => choisirTenant(opt.value)}
                disabled={submitting}
                aria-pressed={actif}
                className={`group relative flex flex-col items-start gap-3 rounded-2xl border-2 border-[#d5d3d4] bg-white p-6 text-left transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70 ${opt.accent} ${
                  actif ? "border-[#0D4FA5] ring-2 ring-[#0D4FA5]/20" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl" aria-hidden>
                    {opt.emoji}
                  </span>
                  <Icon className="h-6 w-6 text-stone-400 transition-colors group-hover:text-[#0D4FA5]" aria-hidden />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[#1A1A1A]">{opt.titre}</h3>
                  <p className="text-sm leading-snug text-stone-500">{opt.description}</p>
                </div>
                {actif && submitting && (
                  <Loader2 className="absolute right-4 top-4 h-4 w-4 animate-spin text-[#0D4FA5]" aria-hidden />
                )}
              </button>
            )
          })}
        </div>

        {erreurApi && <ErreurApi message={erreurApi} />}

        {/* Lien bas */}
        <p className="text-center text-xs text-stone-400">
          FeedVoice s&apos;adapte à votre métier — aéroport, compagnie, salon VIP ou commerce.
        </p>
      </div>
    </div>
  )
}
