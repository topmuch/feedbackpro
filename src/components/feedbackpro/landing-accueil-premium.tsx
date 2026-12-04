"use client"

// ============================================================
// FeedVoice — Landing Accueil Premium (refonte Guesty-style)
// ------------------------------------------------------------
// Landing multi-secteur équilibrée (5 secteurs traités à parité) :
// Airport, Commerce, Ville Connectée, VIP Lounge, Airline.
//
//   1. NAV fixe verre blanc (scrolled -> ombre), Se connecter + CTA démo.
//   2. HERO plein viewport : titre Playfair + 2 CTA + mockup SPLIT
//      (3 mini-écrans empilés représentant Airport / Ville / Commerce)
//      pour afficher immédiatement la nature multi-secteur.
//   3. TRUST BAR : bandeau gris clair, "Ils nous font confiance",
//      logos sectoriels élargis (mairie, aéroport, salons VIP,
//      restaurants, compagnies aériennes).
//   4. MULTI-SECTEUR : 5 sections alternées (image / texte) — ordre
//      Airport, Commerce, Ville, VIP, Airline — chacune avec mockup
//      CSS + 3 features à coches, parité visuelle stricte.
//   5. STATS : bandeau anthracite, 4 compteurs animés (5 secteurs,
//      10+ modules, 24/7 supervision, 53 communes couvertes).
//   6. COMMENT ÇA MARCHE : 3 étapes génériques pour tous secteurs.
//   7. TÉMOIGNAGES : 3 cartes blanches couvrant Airport, Commerce, Ville.
//   8. PRICING : 2 offres sector-agnostic (Standard / Premium).
//   9. CTA FINAL : dégradé subtil or/bleu sur blanc.
//  10. FOOTER complet : logo + 4 colonnes + barre copyright.
//
// Design : blanc #FFFFFF, alternance #FAFAFA, anthracite #1A1A1A
// pour les stats. Accent royal blue #0D4FA5 (CTA primaires) + bleu
// #0026A3 (accents secondaires). Titres en Playfair Display (serif),
// corps en Inter. Mockups 100 % CSS (divs + gradients + bordures),
// aucune image externe hormis le logo BrandMark. Animations scroll
// via framer-motion (fade + translate) avec repli prefers-reduced-motion.
// Aucun emoji — icônes lucide-react. Classes CSS préfixées `fh-`.
// ============================================================

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react"
import { motion } from "framer-motion"
import {
  ArrowRight,
  ArrowDown,
  BarChart3,
  BellRing,
  Building2,
  Check,
  Clock,
  Globe,
  Plane,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Users,
  Wifi,
  Wine,
  Zap,
} from "lucide-react"
import { BrandMark } from "@/components/feedbackpro/brand-mark"

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

/** Pages SPA internes atteignables depuis l'accueil premium. */
type NavTarget =
  | "restaurant"
  | "aeroport"
  | "hotel"
  | "gare"
  | "hopital"
  | "erp"
  | "apropos"
  | "contact"

// ------------------------------------------------------------
// CSS — préfixe fh-, injecté une seule fois par ce composant
// ------------------------------------------------------------

const FH_CSS = `
.fh-root {
  --gold: #0D4FA5;
  --gold-light: #3A78C9;
  --gold-deep: #0A3D82;
  --blue: #0D4FA5;
  --blue-soft: #E8F0FC;
  --anthracite: #1A1A1A;
  --anthracite-soft: #2C2C2C;
  --ink: #1A1A1A;
  --ink-soft: #4A4A4A;
  --paper: #FFFFFF;
  --paper-alt: #FAFAFA;
  --line: #ECECEC;
  --line-strong: #E0E0E0;
  --sage: #4A7C59;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  background: var(--paper);
  color: var(--ink);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  overflow-x: hidden;
  min-height: 100vh;
}
.fh-root * { box-sizing: border-box; }
.fh-root button { font-family: inherit; }
.fh-serif { font-family: 'Playfair Display', Georgia, serif; }

/* ============================================ */
/* NAVIGATION                                   */
/* ============================================ */
.fh-nav {
  position: fixed;
  top: 0; left: 0; right: 0;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid transparent;
  z-index: 100;
  transition: background 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease;
}
.fh-nav.fh-scrolled {
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 1px 24px rgba(0, 0, 0, 0.06);
  border-bottom-color: var(--line);
}
.fh-nav-container {
  max-width: 1280px;
  margin: 0 auto;
  padding: 1rem 1.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
.fh-nav-logo {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
.fh-nav-logo img { height: 28px; width: auto; display: block; }
.fh-nav-links { display: flex; gap: 2rem; align-items: center; }
.fh-nav-link {
  color: var(--ink-soft);
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  transition: color 0.25s ease;
  position: relative;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
.fh-nav-link:hover { color: var(--gold); }
.fh-nav-link::after {
  content: '';
  position: absolute;
  bottom: 8px; left: 0;
  width: 0; height: 2px;
  background: var(--gold);
  transition: width 0.3s ease;
}
.fh-nav-link:hover::after { width: 100%; }
.fh-nav-right { display: flex; gap: 0.75rem; align-items: center; }
.fh-nav-login {
  color: var(--ink);
  background: none;
  border: none;
  padding: 0.6rem 1rem;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 600;
  transition: color 0.25s ease;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
.fh-nav-login:hover { color: var(--gold); }
.fh-btn-primary {
  background: var(--gold);
  color: var(--ink);
  padding: 0.75rem 1.4rem;
  border-radius: 8px;
  border: none;
  font-weight: 600;
  font-size: 0.9rem;
  transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.25s ease;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  min-height: 44px;
  text-decoration: none;
}
.fh-btn-primary:hover {
  background: var(--gold-deep);
  color: #fff;
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(13, 79, 165, 0.35);
}
.fh-btn-primary:active { transform: translateY(0); }
.fh-btn-secondary {
  background: transparent;
  color: var(--ink);
  padding: 0.75rem 1.4rem;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.9rem;
  transition: border-color 0.25s ease, color 0.25s ease, background 0.25s ease;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: 1.5px solid var(--line-strong);
  cursor: pointer;
  min-height: 44px;
  text-decoration: none;
}
.fh-btn-secondary:hover {
  border-color: var(--ink);
  color: var(--ink);
  background: var(--paper-alt);
}
.fh-btn-ghost-light {
  background: transparent;
  color: #fff;
  padding: 0.75rem 1.4rem;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.9rem;
  transition: background 0.25s ease;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: 1.5px solid rgba(255, 255, 255, 0.35);
  cursor: pointer;
  min-height: 44px;
}
.fh-btn-ghost-light:hover { background: rgba(255, 255, 255, 0.1); }

/* ============================================ */
/* HERO                                         */
/* ============================================ */
.fh-hero {
  min-height: 100vh;
  display: flex;
  align-items: center;
  background:
    radial-gradient(circle at 85% 15%, rgba(13, 79, 165, 0.06) 0%, transparent 50%),
    radial-gradient(circle at 10% 90%, rgba(0, 38, 163, 0.04) 0%, transparent 50%),
    #FFFFFF;
  padding: 8rem 1.5rem 5rem;
  position: relative;
}
.fh-hero-inner {
  max-width: 1280px;
  margin: 0 auto;
  width: 100%;
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 3.5rem;
  align-items: center;
}
.fh-hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  background: var(--paper-alt);
  border: 1px solid var(--line);
  padding: 0.45rem 0.9rem;
  border-radius: 50px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-soft);
  margin-bottom: 1.5rem;
}
.fh-hero-eyebrow-dot {
  width: 7px; height: 7px;
  background: var(--gold);
  border-radius: 50%;
  animation: fh-pulse 2.4s ease-in-out infinite;
  flex-shrink: 0;
}
@keyframes fh-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(1.35); }
}
.fh-hero-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: clamp(2.4rem, 5vw, 4rem);
  font-weight: 600;
  line-height: 1.08;
  color: var(--ink);
  margin: 0 0 1.5rem;
  letter-spacing: -0.02em;
}
.fh-hero-title em {
  font-style: italic;
  color: var(--gold);
}
.fh-hero-sub {
  font-size: clamp(1rem, 1.4vw, 1.15rem);
  color: var(--ink-soft);
  line-height: 1.65;
  margin: 0 0 2.2rem;
  max-width: 540px;
}
.fh-hero-ctas {
  display: flex;
  gap: 0.85rem;
  flex-wrap: wrap;
  margin-bottom: 2.5rem;
}
.fh-hero-trust {
  display: flex;
  gap: 1.75rem;
  flex-wrap: wrap;
  font-size: 0.85rem;
  color: var(--ink-soft);
}
.fh-hero-trust span { display: inline-flex; align-items: center; gap: 0.4rem; }
.fh-hero-trust svg { color: var(--gold); flex-shrink: 0; }

.fh-scroll-cue {
  position: absolute;
  bottom: 1.75rem; left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  color: var(--ink-soft);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  opacity: 0.7;
}
.fh-scroll-cue svg { animation: fh-bob 2s ease-in-out infinite; }
@keyframes fh-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(6px); }
}

/* ============================================ */
/* HERO MOCKUP — phone scanning QR + Aminata    */
/* ============================================ */
.fh-hero-visual {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  animation: fh-float-soft 6s ease-in-out infinite;
}
@keyframes fh-float-soft {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-12px); }
}
.fh-phone {
  width: 300px;
  height: 600px;
  background: var(--ink);
  border-radius: 42px;
  padding: 10px;
  box-shadow:
    0 40px 80px rgba(0, 0, 0, 0.25),
    0 12px 32px rgba(0, 0, 0, 0.12),
    inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  position: relative;
}
.fh-phone-notch {
  position: absolute;
  top: 18px; left: 50%;
  transform: translateX(-50%);
  width: 110px; height: 26px;
  background: var(--ink);
  border-radius: 0 0 18px 18px;
  z-index: 3;
}
.fh-phone-screen {
  width: 100%; height: 100%;
  background: linear-gradient(180deg, #FAFAFA 0%, #FFFFFF 100%);
  border-radius: 34px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.fh-phone-status {
  height: 44px;
  padding: 14px 22px 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink);
}
.fh-phone-status-icons { display: flex; gap: 0.35rem; align-items: center; }
.fh-phone-status-icons svg { width: 12px; height: 12px; }

.fh-phone-scan {
  padding: 0.5rem 1.25rem 1rem;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.fh-phone-scan-label {
  font-size: 0.68rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--ink-soft);
  font-weight: 600;
  margin-bottom: 0.65rem;
}
.fh-qr-frame {
  position: relative;
  width: 150px; height: 150px;
  background: #fff;
  border-radius: 14px;
  padding: 8px;
  border: 1px solid var(--line);
}
.fh-qr-corner {
  position: absolute;
  width: 18px; height: 18px;
  border: 3px solid var(--gold);
}
.fh-qr-corner.fh-tl { top: -2px; left: -2px; border-right: none; border-bottom: none; border-radius: 6px 0 0 0; }
.fh-qr-corner.fh-tr { top: -2px; right: -2px; border-left: none; border-bottom: none; border-radius: 0 6px 0 0; }
.fh-qr-corner.fh-bl { bottom: -2px; left: -2px; border-right: none; border-top: none; border-radius: 0 0 0 6px; }
.fh-qr-corner.fh-br { bottom: -2px; right: -2px; border-left: none; border-top: none; border-radius: 0 0 6px 0; }
.fh-qr {
  display: grid;
  gap: 0;
  width: 100%; height: 100%;
}
.fh-qr-cell { background: transparent; }
.fh-qr-cell.fh-qr-on { background: var(--ink); }
.fh-qr-scanline {
  position: absolute;
  left: 8px; right: 8px;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--gold), transparent);
  box-shadow: 0 0 10px rgba(13, 79, 165, 0.6);
  animation: fh-scan 2.4s ease-in-out infinite;
}
@keyframes fh-scan {
  0%, 100% { top: 8px; }
  50% { top: calc(100% - 10px); }
}

.fh-phone-greeting {
  margin: 0.85rem 1.25rem 0;
  background: linear-gradient(135deg, var(--gold) 0%, var(--gold-deep) 100%);
  border-radius: 14px;
  padding: 0.85rem 1rem;
  color: #fff;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  box-shadow: 0 8px 20px rgba(13, 79, 165, 0.25);
}
.fh-phone-greeting-avatar {
  width: 36px; height: 36px;
  background: rgba(255, 255, 255, 0.22);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Playfair Display', Georgia, serif;
  font-weight: 600;
  font-size: 0.9rem;
  flex-shrink: 0;
}
.fh-phone-greeting-text { min-width: 0; line-height: 1.25; }
.fh-phone-greeting-hello { font-size: 0.7rem; opacity: 0.9; font-weight: 500; }
.fh-phone-greeting-name {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.05rem;
  font-weight: 600;
}
.fh-phone-modules {
  margin: 0.85rem 1.25rem 1.25rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.fh-phone-module {
  border-radius: 12px;
  padding: 0.7rem 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink);
  min-height: 56px;
}
.fh-phone-module svg { width: 14px; height: 14px; opacity: 0.85; }
.fh-phone-module small { font-size: 0.6rem; font-weight: 500; opacity: 0.6; }
.fh-pm-1 { background: #FFF3D6; }
.fh-pm-2 { background: #DDE7FF; color: #0026A3; }
.fh-pm-3 { background: #D9F2E2; }
.fh-pm-4 { background: #FCE4DD; }

/* Floating badge near phone */
.fh-hero-badge-float {
  position: absolute;
  background: #fff;
  border-radius: 14px;
  padding: 0.7rem 1rem;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink);
  z-index: 4;
}
.fh-hero-badge-float.fh-top {
  top: 8%;
  left: -10px;
  animation: fh-float-soft 5s ease-in-out infinite;
  animation-delay: -1.5s;
}
.fh-hero-badge-float.fh-bot {
  bottom: 12%;
  right: -10px;
  animation: fh-float-soft 5.5s ease-in-out infinite;
  animation-delay: -2.5s;
}
.fh-hero-badge-icon {
  width: 30px; height: 30px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.fh-hero-badge-icon.fh-gold { background: rgba(13, 79, 165, 0.15); color: var(--gold-deep); }
.fh-hero-badge-icon.fh-blue { background: rgba(0, 38, 163, 0.1); color: var(--blue); }
.fh-hero-badge-text small { display: block; font-size: 0.65rem; font-weight: 500; opacity: 0.6; }

/* ============================================ */
/* HERO SPLIT MOCKUP — 3 mini-écrans multi-secteur */
/* (Airport wallboard / Ville QR / Commerce dashboard) */
/* ============================================ */
.fh-hero-split {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  width: 100%;
  max-width: 380px;
  animation: fh-float-soft 6s ease-in-out infinite;
}
.fh-hero-split-screen {
  border-radius: 16px;
  overflow: hidden;
  box-shadow:
    0 18px 40px rgba(0, 0, 0, 0.12),
    0 4px 12px rgba(0, 0, 0, 0.06);
  border: 1px solid var(--line);
  background: #fff;
  position: relative;
}
.fh-hero-split-screen.fh-dark {
  background: linear-gradient(180deg, #0F172A 0%, #1A1A1A 100%);
  border-color: #2C2C2C;
}

/* Mini airport wallboard (top) */
.fh-hero-mini-airport-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.55rem 0.85rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.fh-hero-mini-airport-title {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.78rem;
  font-weight: 600;
  color: #fff;
}
.fh-hero-mini-airport-live {
  font-size: 0.55rem;
  color: #FF6B6B;
  font-weight: 700;
  letter-spacing: 0.12em;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.fh-hero-mini-airport-live::before {
  content: '';
  width: 5px; height: 5px;
  background: #FF6B6B;
  border-radius: 50%;
  animation: fh-pulse 1.6s ease-in-out infinite;
}
.fh-hero-mini-airport-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45rem;
  padding: 0.7rem 0.85rem;
}
.fh-hero-mini-airport-kpi {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 0.5rem 0.4rem;
}
.fh-hero-mini-airport-kpi-l {
  font-size: 0.5rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.5);
  font-weight: 600;
  margin-bottom: 0.25rem;
}
.fh-hero-mini-airport-kpi-v {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1rem;
  font-weight: 700;
  color: #fff;
  line-height: 1;
}

/* Mini Ville QR citizen (middle) */
.fh-hero-mini-city-head {
  padding: 0.55rem 0.85rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(135deg, var(--ink) 0%, var(--anthracite-soft) 100%);
  color: #fff;
}
.fh-hero-mini-city-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.78rem;
  font-weight: 600;
}
.fh-hero-mini-city-tag {
  font-size: 0.55rem;
  background: var(--gold);
  color: var(--ink);
  padding: 0.12rem 0.45rem;
  border-radius: 16px;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.fh-hero-mini-city-greet {
  padding: 0.55rem 0.85rem 0.4rem;
  font-size: 0.68rem;
  color: var(--ink-soft);
}
.fh-hero-mini-city-greet strong { color: var(--ink); }
.fh-hero-mini-city-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.4rem;
  padding: 0 0.85rem 0.75rem;
}
.fh-hero-mini-city-tile {
  border-radius: 8px;
  padding: 0.5rem 0.3rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  font-size: 0.6rem;
  font-weight: 600;
  color: var(--ink);
  min-height: 46px;
  text-align: center;
}
.fh-hero-mini-city-tile svg {
  width: 12px;
  height: 12px;
  opacity: 0.85;
}

/* Mini Commerce dashboard (bottom) */
.fh-hero-mini-commerce-head {
  padding: 0.55rem 0.85rem;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.fh-hero-mini-commerce-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink);
}
.fh-hero-mini-commerce-pill {
  font-size: 0.5rem;
  background: var(--blue-soft);
  color: var(--blue);
  padding: 0.15rem 0.45rem;
  border-radius: 16px;
  font-weight: 700;
  letter-spacing: 0.04em;
}
.fh-hero-mini-commerce-body { padding: 0.65rem 0.85rem 0.75rem; }
.fh-hero-mini-commerce-chart {
  display: flex;
  align-items: flex-end;
  gap: 0.3rem;
  height: 50px;
  margin-bottom: 0.5rem;
}
.fh-hero-mini-commerce-bar {
  flex: 1;
  background: linear-gradient(180deg, var(--gold) 0%, var(--gold-light) 100%);
  border-radius: 3px 3px 0 0;
  min-height: 6px;
}
.fh-hero-mini-commerce-bar.fh-blue {
  background: linear-gradient(180deg, var(--blue) 0%, #4A6FD8 100%);
}
.fh-hero-mini-commerce-alert {
  background: #FCE4DD;
  border-radius: 6px;
  padding: 0.35rem 0.55rem;
  font-size: 0.6rem;
  color: #8B2828;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.fh-hero-mini-commerce-alert svg {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
}

/* Sector labels floating on each mini-screen */
.fh-hero-split-label {
  position: absolute;
  font-size: 0.58rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  font-weight: 700;
  background: #fff;
  color: var(--gold-deep);
  padding: 0.22rem 0.6rem;
  border-radius: 50px;
  border: 1px solid var(--line);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
  z-index: 5;
  white-space: nowrap;
}
.fh-hero-split-label.fh-l1 { top: 16px; right: -14px; }
.fh-hero-split-label.fh-l2 { top: 50%; left: -14px; transform: translateY(-50%); }
.fh-hero-split-label.fh-l3 { bottom: 14px; right: -14px; }

/* ============================================ */
/* TRUST BAR                                    */
/* ============================================ */
.fh-trust {
  background: var(--paper-alt);
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  padding: 2.25rem 1.5rem;
}
.fh-trust-inner {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
}
.fh-trust-label {
  font-size: 0.72rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: var(--ink-soft);
  font-weight: 600;
  opacity: 0.8;
}
.fh-trust-logos {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2.5rem;
  align-items: center;
}
.fh-trust-logo {
  color: #8A8A8A;
  font-weight: 700;
  font-size: 0.95rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  opacity: 0.7;
  transition: opacity 0.25s ease, color 0.25s ease;
}
.fh-trust-logo:hover { opacity: 1; color: var(--ink); }
.fh-trust-logo.fh-serif-l {
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: none;
  font-size: 1.15rem;
}
.fh-trust-logo.fh-mono-l {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.05em;
  font-size: 0.82rem;
}
.fh-trust-logo.fh-wide-l { letter-spacing: 0.3em; font-size: 0.82rem; }

/* ============================================ */
/* SECTION SHELL                                */
/* ============================================ */
.fh-section { padding: 6rem 1.5rem; }
.fh-section.fh-alt { background: var(--paper-alt); }
.fh-section.fh-dark { background: var(--ink); color: #fff; }
.fh-container { max-width: 1280px; margin: 0 auto; }
.fh-eyebrow {
  font-size: 0.75rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: var(--gold);
  font-weight: 600;
  margin-bottom: 0.85rem;
}
.fh-h2 {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: clamp(1.9rem, 3.6vw, 2.85rem);
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 1rem;
  letter-spacing: -0.02em;
  line-height: 1.15;
}
.fh-h2 em { font-style: italic; color: var(--gold); }
.fh-section.fh-dark .fh-h2 { color: #fff; }
.fh-section.fh-dark .fh-eyebrow { color: var(--gold-light); }
.fh-lead {
  font-size: 1.05rem;
  color: var(--ink-soft);
  line-height: 1.7;
  max-width: 620px;
  margin: 0;
}
.fh-head-center { text-align: center; }
.fh-head-center .fh-lead { margin: 0 auto; }

/* ============================================ */
/* SECTOR SHOWCASE (alternating)                */
/* ============================================ */
.fh-sector-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4rem;
  align-items: center;
  margin-bottom: 6rem;
}
.fh-sector-row:last-child { margin-bottom: 0; }
.fh-sector-row.fh-reverse .fh-sector-media { order: 2; }
.fh-sector-row.fh-reverse .fh-sector-text { order: 1; }
.fh-sector-icon-badge {
  width: 56px; height: 56px;
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(13, 79, 165, 0.16) 0%, rgba(13, 79, 165, 0.04) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--gold-deep);
  margin-bottom: 1.5rem;
}
.fh-sector-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: clamp(1.6rem, 2.6vw, 2.1rem);
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 1rem;
  letter-spacing: -0.015em;
  line-height: 1.2;
}
.fh-sector-desc {
  font-size: 1rem;
  color: var(--ink-soft);
  line-height: 1.7;
  margin: 0 0 1.5rem;
}
.fh-sector-features {
  list-style: none;
  padding: 0;
  margin: 0 0 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.fh-sector-feature {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  font-size: 0.95rem;
  color: var(--ink);
  line-height: 1.5;
}
.fh-sector-check {
  width: 22px; height: 22px;
  background: var(--gold);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  flex-shrink: 0;
  margin-top: 1px;
}
.fh-sector-link {
  color: var(--gold-deep);
  font-weight: 600;
  font-size: 0.9rem;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  transition: gap 0.25s ease;
  background: none; border: none; padding: 0;
  cursor: pointer;
  min-height: 44px;
}
.fh-sector-link:hover { gap: 0.7rem; color: var(--gold); }

.fh-sector-media {
  position: relative;
  border-radius: 20px;
  padding: 1.5rem;
  background: var(--paper-alt);
  border: 1px solid var(--line);
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.06);
  min-height: 360px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ============================================ */
/* MOCKUPS — Ville Connectée                    */
/* ============================================ */
.fh-mock-ville {
  width: 100%;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.05);
  border: 1px solid var(--line);
}
.fh-mock-ville-head {
  padding: 0.85rem 1rem;
  background: linear-gradient(135deg, var(--ink) 0%, var(--anthracite-soft) 100%);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.fh-mock-ville-head-left { display: flex; align-items: center; gap: 0.5rem; }
.fh-mock-ville-head-name {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.95rem;
  font-weight: 600;
}
.fh-mock-ville-head-tag {
  font-size: 0.65rem;
  background: var(--gold);
  color: var(--ink);
  padding: 0.15rem 0.5rem;
  border-radius: 20px;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.fh-mock-ville-body { padding: 1rem; }
.fh-mock-ville-greeting {
  font-size: 0.78rem;
  color: var(--ink-soft);
  margin-bottom: 0.75rem;
}
.fh-mock-ville-greeting strong { color: var(--ink); }
.fh-mock-ville-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.fh-mock-ville-tile {
  border-radius: 10px;
  padding: 0.7rem;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-height: 62px;
}
.fh-mock-ville-tile svg { width: 14px; height: 14px; opacity: 0.8; }
.fh-mock-ville-tile small { font-size: 0.6rem; font-weight: 500; opacity: 0.55; }
.fh-mvt-1 { background: #FFF3D6; }
.fh-mvt-2 { background: #DDE7FF; color: var(--blue); }
.fh-mvt-3 { background: #D9F2E2; color: var(--sage); }
.fh-mvt-4 { background: #FCE4DD; color: #B23A3A; }
.fh-mvt-5 { background: #EEE8FF; color: #5B3FA8; }
.fh-mvt-6 { background: #FFF0E0; }
.fh-mvt-7 { background: #E0F0F5; color: #1A6B83; }
.fh-mvt-8 { background: #F5E8D0; }

/* ============================================ */
/* MOCKUPS — Airport wallboard                  */
/* ============================================ */
.fh-mock-airport {
  width: 100%;
  background: linear-gradient(180deg, #0F172A 0%, #1A1A1A 100%);
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid #2C2C2C;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
}
.fh-mock-airport-head {
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.fh-mock-airport-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: #fff;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.fh-mock-airport-live {
  font-size: 0.62rem;
  color: #FF6B6B;
  display: flex;
  align-items: center;
  gap: 0.3rem;
  font-weight: 700;
  letter-spacing: 0.1em;
}
.fh-mock-airport-live::before {
  content: '';
  width: 6px; height: 6px;
  background: #FF6B6B;
  border-radius: 50%;
  animation: fh-pulse 1.6s ease-in-out infinite;
}
.fh-mock-airport-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.6rem;
  padding: 1rem;
}
.fh-mock-airport-kpi {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 0.7rem;
}
.fh-mock-airport-kpi-label {
  font-size: 0.6rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.5);
  margin-bottom: 0.3rem;
  font-weight: 600;
}
.fh-mock-airport-kpi-value {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.4rem;
  font-weight: 700;
  color: #fff;
  line-height: 1;
}
.fh-mock-airport-kpi-delta {
  font-size: 0.62rem;
  margin-top: 0.3rem;
  font-weight: 600;
}
.fh-mock-airport-kpi-delta.fh-up { color: #4ADE80; }
.fh-mock-airport-kpi-delta.fh-down { color: #FF6B6B; }
.fh-mock-airport-feed {
  padding: 0 1rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fh-mock-airport-row {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 8px;
  padding: 0.5rem 0.7rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.7rem;
  color: rgba(255, 255, 255, 0.85);
}
.fh-mock-airport-row span:first-child { display: flex; align-items: center; gap: 0.4rem; }
.fh-mock-airport-row-dot {
  width: 7px; height: 7px;
  border-radius: 50%;
}
.fh-mock-airport-row-status {
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.fh-mock-airport-row-status.fh-ok { color: #4ADE80; }
.fh-mock-airport-row-status.fh-warn { color: var(--gold-light); }
.fh-mock-airport-row-status.fh-crit { color: #FF6B6B; }

/* ============================================ */
/* MOCKUPS — VIP Lounge                         */
/* ============================================ */
.fh-mock-vip {
  width: 100%;
  background: linear-gradient(160deg, #1A1A1A 0%, #2A2118 100%);
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(13, 79, 165, 0.3);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
  position: relative;
}
.fh-mock-vip::before {
  content: '';
  position: absolute;
  top: -40%; right: -20%;
  width: 240px; height: 240px;
  background: radial-gradient(circle, rgba(13, 79, 165, 0.18) 0%, transparent 70%);
  border-radius: 50%;
}
.fh-mock-vip-head {
  padding: 1.2rem 1.2rem 1rem;
  border-bottom: 1px solid rgba(13, 79, 165, 0.2);
  position: relative;
  z-index: 1;
}
.fh-mock-vip-tag {
  font-size: 0.62rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: var(--gold);
  font-weight: 600;
  margin-bottom: 0.5rem;
}
.fh-mock-vip-h {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.05rem;
  font-weight: 600;
  color: #fff;
  font-style: italic;
}
.fh-mock-vip-body { padding: 1rem 1.2rem 1.2rem; position: relative; z-index: 1; }
.fh-mock-vip-client {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(13, 79, 165, 0.18);
  border-radius: 10px;
  padding: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.75rem;
}
.fh-mock-vip-avatar {
  width: 34px; height: 34px;
  background: linear-gradient(135deg, var(--gold) 0%, var(--gold-deep) 100%);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-family: 'Playfair Display', Georgia, serif;
  font-weight: 600;
  font-size: 0.85rem;
  flex-shrink: 0;
}
.fh-mock-vip-client-name { font-size: 0.78rem; color: #fff; font-weight: 600; }
.fh-mock-vip-client-meta { font-size: 0.65rem; color: rgba(255, 255, 255, 0.55); }
.fh-mock-vip-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fh-mock-vip-item {
  background: rgba(13, 79, 165, 0.05);
  border-left: 2px solid var(--gold);
  padding: 0.55rem 0.75rem;
  border-radius: 0 8px 8px 0;
  font-size: 0.72rem;
  color: rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.fh-mock-vip-item small { color: var(--gold-light); font-weight: 600; font-size: 0.62rem; }

/* ============================================ */
/* MOCKUPS — Commerce dashboard                 */
/* ============================================ */
.fh-mock-commerce {
  width: 100%;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.05);
}
.fh-mock-commerce-head {
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.fh-mock-commerce-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink);
}
.fh-mock-commerce-pill {
  font-size: 0.6rem;
  background: var(--blue-soft);
  color: var(--blue);
  padding: 0.2rem 0.55rem;
  border-radius: 20px;
  font-weight: 700;
}
.fh-mock-commerce-body { padding: 1rem; }
.fh-mock-commerce-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.fh-mock-commerce-kpi {
  background: var(--paper-alt);
  border-radius: 8px;
  padding: 0.55rem;
  text-align: center;
}
.fh-mock-commerce-kpi-v {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1;
}
.fh-mock-commerce-kpi-l {
  font-size: 0.58rem;
  color: var(--ink-soft);
  margin-top: 0.25rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 600;
}
.fh-mock-commerce-chart {
  background: var(--paper-alt);
  border-radius: 8px;
  padding: 0.75rem;
  display: flex;
  align-items: flex-end;
  gap: 0.35rem;
  height: 90px;
}
.fh-mock-commerce-bar {
  flex: 1;
  background: linear-gradient(180deg, var(--gold) 0%, var(--gold-light) 100%);
  border-radius: 4px 4px 0 0;
  min-height: 8px;
}
.fh-mock-commerce-bar.fh-blue {
  background: linear-gradient(180deg, var(--blue) 0%, #4A6FD8 100%);
}
.fh-mock-commerce-alerts {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.fh-mock-commerce-alert {
  background: #FCE4DD;
  border-radius: 8px;
  padding: 0.45rem 0.65rem;
  font-size: 0.68rem;
  color: #8B2828;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 600;
}
.fh-mock-commerce-alert svg { width: 12px; height: 12px; flex-shrink: 0; }

/* ============================================ */
/* MOCKUPS — Airline incident tracking          */
/* ============================================ */
.fh-mock-airline {
  width: 100%;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.05);
}
.fh-mock-airline-head {
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.fh-mock-airline-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink);
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.fh-mock-airline-count {
  font-size: 0.62rem;
  color: var(--ink-soft);
  font-weight: 600;
}
.fh-mock-airline-list {
  padding: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fh-mock-airline-card {
  background: var(--paper-alt);
  border-radius: 10px;
  padding: 0.6rem 0.75rem;
  border-left: 3px solid var(--gold);
}
.fh-mock-airline-card.fh-crit { border-left-color: #B23A3A; }
.fh-mock-airline-card.fh-ok { border-left-color: var(--sage); }
.fh-mock-airline-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.3rem;
}
.fh-mock-airline-ref {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.fh-mock-airline-status {
  font-size: 0.58rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 0.15rem 0.45rem;
  border-radius: 20px;
}
.fh-mock-airline-status.fh-open { background: #FCE4DD; color: #B23A3A; }
.fh-mock-airline-status.fh-esc { background: #FFF3D6; color: var(--gold-deep); }
.fh-mock-airline-status.fh-res { background: #D9F2E2; color: var(--sage); }
.fh-mock-airline-meta {
  font-size: 0.65rem;
  color: var(--ink-soft);
  display: flex;
  gap: 0.75rem;
}
.fh-mock-airline-meta span { display: inline-flex; align-items: center; gap: 0.25rem; }

/* ============================================ */
/* STATS (dark)                                 */
/* ============================================ */
.fh-stats {
  background: var(--ink);
  color: #fff;
  padding: 5rem 1.5rem;
  position: relative;
  overflow: hidden;
}
.fh-stats::before {
  content: '';
  position: absolute;
  top: -30%; right: -10%;
  width: 500px; height: 500px;
  background: radial-gradient(circle, rgba(13, 79, 165, 0.1) 0%, transparent 70%);
  border-radius: 50%;
}
.fh-stats-inner {
  max-width: 1280px;
  margin: 0 auto;
  position: relative;
  z-index: 1;
}
.fh-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 2rem;
}
.fh-stat {
  text-align: center;
  padding: 1.5rem 1rem;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}
.fh-stat:last-child { border-right: none; }
.fh-stat-value {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: clamp(2.6rem, 5vw, 3.8rem);
  font-weight: 700;
  color: var(--gold);
  line-height: 1;
  margin-bottom: 0.75rem;
  letter-spacing: -0.02em;
}
.fh-stat-value .fh-stat-suffix { color: var(--gold-light); }
.fh-stat-label {
  font-size: 0.92rem;
  color: rgba(255, 255, 255, 0.7);
  font-weight: 500;
  letter-spacing: 0.02em;
}

/* ============================================ */
/* HOW IT WORKS                                 */
/* ============================================ */
.fh-steps {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2rem;
  position: relative;
  margin-top: 3.5rem;
}
.fh-steps::before {
  content: '';
  position: absolute;
  top: 44px;
  left: 16.66%;
  right: 16.66%;
  height: 2px;
  background: repeating-linear-gradient(90deg, var(--gold) 0, var(--gold) 6px, transparent 6px, transparent 12px);
  opacity: 0.4;
  z-index: 0;
}
.fh-step {
  text-align: center;
  position: relative;
  z-index: 1;
  padding: 0 0.5rem;
}
.fh-step-num {
  width: 88px; height: 88px;
  margin: 0 auto 1.5rem;
  background: #fff;
  border: 2px solid var(--gold);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--gold-deep);
  position: relative;
  box-shadow: 0 12px 30px rgba(13, 79, 165, 0.15);
}
.fh-step-num-badge {
  position: absolute;
  top: -8px; right: -8px;
  width: 28px; height: 28px;
  background: var(--ink);
  color: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78rem;
  font-weight: 700;
  font-family: 'Playfair Display', Georgia, serif;
}
.fh-step-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 0.6rem;
}
.fh-step-desc {
  font-size: 0.92rem;
  color: var(--ink-soft);
  line-height: 1.6;
  max-width: 280px;
  margin: 0 auto;
}

/* ============================================ */
/* TESTIMONIALS                                 */
/* ============================================ */
.fh-testimonials {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  margin-top: 3.5rem;
}
.fh-testimonial {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 2rem;
  transition: transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease;
  display: flex;
  flex-direction: column;
  height: 100%;
}
.fh-testimonial:hover {
  transform: translateY(-4px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.08);
  border-color: var(--gold);
}
.fh-t-stars {
  color: var(--gold);
  display: flex;
  gap: 0.15rem;
  margin-bottom: 1.2rem;
}
.fh-t-text {
  font-size: 0.98rem;
  line-height: 1.65;
  color: var(--ink);
  margin: 0 0 1.5rem;
  flex: 1;
  font-style: italic;
}
.fh-t-author {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--line);
}
.fh-t-avatar {
  width: 44px; height: 44px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--gold) 0%, var(--gold-deep) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 600;
  font-size: 0.9rem;
  font-family: 'Playfair Display', Georgia, serif;
  flex-shrink: 0;
}
.fh-t-name { font-size: 0.92rem; font-weight: 600; color: var(--ink); }
.fh-t-role { font-size: 0.78rem; color: var(--ink-soft); margin-top: 1px; }
.fh-t-sector {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.5rem;
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--gold-deep);
  background: rgba(13, 79, 165, 0.1);
  padding: 0.2rem 0.55rem;
  border-radius: 20px;
  width: fit-content;
}

/* ============================================ */
/* PRICING                                      */
/* ============================================ */
.fh-pricing {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.75rem;
  margin-top: 3.5rem;
  max-width: 880px;
  margin-left: auto;
  margin-right: auto;
}
.fh-price-card {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 2.25rem;
  display: flex;
  flex-direction: column;
  position: relative;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}
.fh-price-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.06);
}
.fh-price-card.fh-featured {
  border: 2px solid var(--gold);
  box-shadow: 0 16px 40px rgba(13, 79, 165, 0.15);
}
.fh-price-badge {
  position: absolute;
  top: -12px; left: 50%;
  transform: translateX(-50%);
  background: var(--gold);
  color: var(--ink);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 0.3rem 1rem;
  border-radius: 20px;
}
.fh-price-name {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 1.4rem;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 0.4rem;
}
.fh-price-desc {
  font-size: 0.88rem;
  color: var(--ink-soft);
  margin: 0 0 1.5rem;
}
.fh-price-amount {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  margin-bottom: 1.75rem;
}
.fh-price-value {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 2.4rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1;
}
.fh-price-period { font-size: 0.9rem; color: var(--ink-soft); font-weight: 500; }
.fh-price-features {
  list-style: none;
  padding: 0;
  margin: 0 0 2rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  flex: 1;
}
.fh-price-feature {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  font-size: 0.9rem;
  color: var(--ink);
  line-height: 1.5;
}
.fh-price-check {
  width: 20px; height: 20px;
  background: rgba(13, 79, 165, 0.15);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--gold-deep);
  flex-shrink: 0;
  margin-top: 1px;
}
.fh-price-cta {
  width: 100%;
  justify-content: center;
}

/* ============================================ */
/* FINAL CTA                                    */
/* ============================================ */
.fh-cta {
  background:
    radial-gradient(circle at 20% 30%, rgba(13, 79, 165, 0.1) 0%, transparent 50%),
    radial-gradient(circle at 80% 70%, rgba(0, 38, 163, 0.06) 0%, transparent 50%),
    linear-gradient(180deg, #FFFFFF 0%, #FAFAFA 100%);
  padding: 6.5rem 1.5rem;
  text-align: center;
  border-top: 1px solid var(--line);
}
.fh-cta-inner {
  max-width: 720px;
  margin: 0 auto;
}
.fh-cta-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: clamp(2rem, 4vw, 3rem);
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 1.2rem;
  letter-spacing: -0.02em;
  line-height: 1.15;
}
.fh-cta-title em { font-style: italic; color: var(--gold); }
.fh-cta-sub {
  font-size: 1.08rem;
  color: var(--ink-soft);
  margin: 0 0 2.25rem;
  line-height: 1.65;
}
.fh-cta-row {
  display: flex;
  gap: 1rem;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
}
.fh-cta-link {
  color: var(--ink);
  font-weight: 600;
  font-size: 0.95rem;
  background: none; border: none;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-color: var(--gold);
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  transition: color 0.25s ease;
}
.fh-cta-link:hover { color: var(--gold-deep); }

/* ============================================ */
/* FOOTER                                       */
/* ============================================ */
.fh-footer {
  background: var(--ink);
  color: rgba(255, 255, 255, 0.85);
  padding: 4.5rem 1.5rem 2rem;
}
.fh-footer-inner { max-width: 1280px; margin: 0 auto; }
.fh-footer-grid {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr 1fr 1fr;
  gap: 2.5rem;
  margin-bottom: 3rem;
}
.fh-footer-brand-block { max-width: 280px; }
.fh-footer-logo {
  background: none; border: none;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  margin-bottom: 1rem;
  min-height: 44px;
}
.fh-footer-logo img { height: 28px; width: auto; display: block; }
.fh-footer-desc {
  font-size: 0.9rem;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.6);
  margin: 0 0 1.25rem;
}
.fh-footer-status {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.78rem;
  color: var(--gold-light);
  font-weight: 600;
}
.fh-footer-status::before {
  content: '';
  width: 7px; height: 7px;
  background: var(--gold);
  border-radius: 50%;
  animation: fh-pulse 2.4s ease-in-out infinite;
}
.fh-footer-title {
  font-size: 0.72rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--gold);
  margin-bottom: 1.25rem;
  font-weight: 600;
}
.fh-footer-links {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.fh-footer-links button {
  color: rgba(255, 255, 255, 0.7);
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  font-size: 0.9rem;
  transition: color 0.25s ease, padding-left 0.25s ease;
  text-align: left;
  min-height: 28px;
  display: inline-flex;
  align-items: center;
}
.fh-footer-links button:hover {
  color: #fff;
  padding-left: 4px;
}
.fh-footer-bottom {
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  padding-top: 1.75rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  font-size: 0.85rem;
  color: rgba(255, 255, 255, 0.5);
}
.fh-footer-bottom a {
  color: rgba(255, 255, 255, 0.6);
  text-decoration: none;
  margin-left: 1.25rem;
}
.fh-footer-bottom a:hover { color: var(--gold-light); }

/* ============================================ */
/* RESPONSIVE                                   */
/* ============================================ */
@media (max-width: 1024px) {
  .fh-hero-inner { grid-template-columns: 1fr; gap: 3rem; }
  .fh-sector-row { grid-template-columns: 1fr; gap: 2.5rem; margin-bottom: 4rem; }
  .fh-sector-row.fh-reverse .fh-sector-media,
  .fh-sector-row.fh-reverse .fh-sector-text { order: unset; }
  .fh-stats-grid { grid-template-columns: repeat(2, 1fr); gap: 1rem; }
  .fh-stat { border-right: none; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 2rem; }
  .fh-stat:nth-child(3), .fh-stat:nth-child(4) { border-bottom: none; padding-bottom: 1.5rem; }
  .fh-steps { grid-template-columns: 1fr; gap: 2.5rem; }
  .fh-steps::before { display: none; }
  .fh-testimonials { grid-template-columns: 1fr; }
  .fh-pricing { grid-template-columns: 1fr; }
  .fh-footer-grid { grid-template-columns: 1fr 1fr; }
  .fh-footer-brand-block { grid-column: 1 / -1; max-width: none; }
}
@media (max-width: 768px) {
  .fh-nav-links { display: none; }
  .fh-nav-login { display: none; }
  .fh-hero { padding: 7rem 1.25rem 4rem; }
  .fh-section { padding: 4.5rem 1.25rem; }
  .fh-sector-media { min-height: 320px; padding: 1.25rem; }
  .fh-hero-badge-float.fh-top { left: 8px; }
  .fh-hero-badge-float.fh-bot { right: 8px; }
  .fh-trust-logos { gap: 1.5rem; }
  .fh-trust-logo { font-size: 0.82rem; }
  .fh-footer-grid { grid-template-columns: 1fr; gap: 2rem; }
  .fh-cta-row { flex-direction: column; }
}
@media (max-width: 540px) {
  .fh-hero-ctas { flex-direction: column; align-items: stretch; }
  .fh-hero-ctas button { justify-content: center; }
  .fh-phone { width: 270px; height: 540px; }
  .fh-hero-badge-float { display: none; }
  .fh-hero-split-label { display: none; }
  .fh-hero-split { max-width: 320px; }
  .fh-price-card { padding: 1.75rem; }
}

@media print {
  .fh-nav { position: static; }
}
@media (prefers-reduced-motion: reduce) {
  .fh-hero-visual,
  .fh-hero-split,
  .fh-hero-badge-float,
  .fh-scanline,
  .fh-scroll-cue svg,
  .fh-hero-eyebrow-dot,
  .fh-mock-airport-live::before,
  .fh-hero-mini-airport-live::before,
  .fh-footer-status::before {
    animation: none !important;
  }
}
`

// ------------------------------------------------------------
// Données locales
// ------------------------------------------------------------

/** Faux logos du bandeau de confiance (secteurs couverts par la plateforme). */
const TRUST_LOGOS: { label: string; variant?: "serif" | "mono" | "wide" }[] = [
  { label: "MAIRIE DE DAKAR", variant: "serif" },
  { label: "AÉROPORT INTERNATIONAL", variant: "wide" },
  { label: "Salons VIP", variant: "serif" },
  { label: "RESTAURANTS", variant: "mono" },
  { label: "COMPAGNIES AÉRIENNES", variant: "wide" },
]

/** Secteurs présentés en alternance (image / texte). */
type SectorShowcase = {
  key: string
  Icon: typeof Building2
  eyebrow: string
  title: string
  desc: string
  features: string[]
  Mockup: () => ReactElement
  reverse?: boolean
}

const SECTOR_SHOWCASES: SectorShowcase[] = [
  {
    key: "airport",
    Icon: Plane,
    eyebrow: "Airport",
    title: "La supervision ops en temps réel",
    desc: "Un wallboard TV en salle d'opération, une PWA pour le staff au sol, et Aminata qui annonce vocalement chaque incident prioritaire. Vos équipes gardent les yeux sur le terrain.",
    features: [
      "Wallboard TV — KPIs ops en direct",
      "PWA staff — signalements mobiles mains libres",
      "Aminata — annonces vocales adaptatives",
    ],
    Mockup: AirportMockup,
    reverse: false,
  },
  {
    key: "commerce",
    Icon: Store,
    eyebrow: "Commerce",
    title: "Le feedback qui devient action",
    desc: "Restaurants, hôtels, boutiques : chaque retour client est analysé par le Coach IA, priorisé, et poussé en alerte WhatsApp à l'équipe. Les avis négatifs se traitent avant de paraître.",
    features: [
      "Coach IA — analyse et priorise chaque retour",
      "Alertes WhatsApp instantanées au manager",
      "Tableau de bord tendances & pics d'affluence",
    ],
    Mockup: CommerceMockup,
    reverse: true,
  },
  {
    key: "ville",
    Icon: Building2,
    eyebrow: "Ville Connectée",
    title: "La citoyenneté au bout d'un scan",
    desc: "QR codes installés dans les quartiers, marchés et mairies. Les citoyens signalent incidents, demandes et idées en quelques secondes — Aminata, l'assistante vocale, les guide pas à pas.",
    features: [
      "Modules citoyens personnalisables",
      "Signalements temps réel, géolocalisés",
      "Aminata, l'assistante vocale 24/7",
    ],
    Mockup: VilleMockup,
    reverse: false,
  },
  {
    key: "vip",
    Icon: Wine,
    eyebrow: "VIP Lounge",
    title: "Le service silencieux, élégant",
    desc: "Reconnaissance client à l'entrée, préférences mémorisées, alertes discrètes au staff. Le luxe sans interruption, l'attention sans friction.",
    features: [
      "Reconnaissance client à l'entrée",
      "Préférences mémorisées, service personnalisé",
      "Alertes discrètes au staff — mode silencieux",
    ],
    Mockup: VIPMockup,
    reverse: true,
  },
  {
    key: "airline",
    Icon: Plane,
    eyebrow: "Airline",
    title: "Le litige bagages maîtrisé",
    desc: "Du scan du ticket bagage à la résolution : chaque litige est tracé, escaladé automatiquement selon sa criticité, et suivi jusqu'à clôture. Le client est informé à chaque étape.",
    features: [
      "Traçabilité complète du litige bagages",
      "Escalade automatique selon criticité",
      "Notifications client à chaque étape",
    ],
    Mockup: AirlineMockup,
    reverse: false,
  },
]

/** Compteurs de la section stats — plateforme multi-secteur. */
const STATS: { to: number; suffix?: string; label: string }[] = [
  { to: 5, label: "Secteurs" },
  { to: 10, suffix: "+", label: "Modules" },
  { to: 24, suffix: "/7", label: "Supervision" },
  { to: 53, label: "Communes couvertes" },
]

/** Étapes "Comment ça marche" — génériques pour tous secteurs. */
const STEPS: { num: number; Icon: typeof QrCode; title: string; desc: string }[] = [
  {
    num: 1,
    Icon: QrCode,
    title: "Déployez vos QR codes",
    desc: "Créez des QR codes par secteur, par zone ou par établissement en quelques clics. Personnalisez l'interface d'accueil.",
  },
  {
    num: 2,
    Icon: Smartphone,
    title: "Vos usagers interagissent",
    desc: "Citoyens, voyageurs, clients ou hôtes accèdent instantanément à l'interface dédiée. Aucune app à installer — c'est immédiat.",
  },
  {
    num: 3,
    Icon: BarChart3,
    title: "Vous supervisez en temps réel",
    desc: "Tableau de bord live, alertes WhatsApp, wallboard TV. Tout est centralisé et actionnable par vos équipes.",
  },
]

/** Témoignages — couvre plusieurs secteurs (Airport, Commerce, Ville). */
const TESTIMONIALS: {
  initials: string
  name: string
  role: string
  sector: string
  text: string
}[] = [
  {
    initials: "MD",
    name: "Mamadou Diop",
    role: "Directeur Opérations · Aéroport AIBD",
    sector: "Airport",
    text: "Le wallboard TV a transformé notre salle d'opération. Aminata annonce les incidents prioritaires — nos équipes ne ratent plus rien, même en plein pic.",
  },
  {
    initials: "AM",
    name: "Awa Mbaye",
    role: "Gérante · Restaurant Le Plateau",
    sector: "Commerce",
    text: "Le Coach IA nous alerte sur WhatsApp dès qu'un avis négatif arrive. Nous traitons les retours avant qu'ils ne partent en ligne — notre note est passée à 4.8.",
  },
  {
    initials: "AS",
    name: "Aminata Sow",
    role: "Maire adjointe · Mairie de Dakar",
    sector: "Ville Connectée",
    text: "Avec FeedVoice, nos citoyens signalent les incidents en scannant un QR code. Le taux de résolution a doublé et le dialogue avec les quartiers s'est densifié.",
  },
]

/** Offres de pricing — sector-agnostic, valables pour les 5 secteurs. */
const PRICING: {
  name: string
  desc: string
  price: string
  period?: string
  features: string[]
  featured?: boolean
}[] = [
  {
    name: "Standard",
    desc: "Pour démarrer et tester la valeur, dans n'importe quel secteur.",
    price: "Gratuit",
    features: [
      "QR codes illimités",
      "Collecte de feedback structurée",
      "Tableau de bord en ligne",
      "1 établissement",
      "Support communauté",
    ],
  },
  {
    name: "Premium",
    desc: "Pour les structures qui veulent piloter, sur tous secteurs.",
    price: "10 000 FCFA",
    period: "/mois",
    featured: true,
    features: [
      "Tout Standard, inclus",
      "IA vocale — analyse & priorisation des retours",
      "Alertes WhatsApp instantanées",
      "Wallboard TV — supervision ops",
      "Multi-sites illimités",
      "Personnalisation sectorielle complète",
    ],
  },
]

// ------------------------------------------------------------
// Helpers — usePrefersReducedMotion & CountUp (conservés)
// ------------------------------------------------------------

/**
 * true si l'utilisateur préfère un mouvement réduit (client uniquement).
 * useSyncExternalStore : snapshot serveur = false → aucune erreur
 * d'hydratation, et mise à jour réactive si le réglage change.
 */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
      mq.addEventListener("change", onChange)
      return () => mq.removeEventListener("change", onChange)
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  )
}

/**
 * Compteur animé déclenché au scroll (IntersectionObserver, easeOutCubic).
 * Rendu final identique au HTML statique ; accessible : la valeur cible est
 * lue par les lecteurs d'écran. prefers-reduced-motion : valeur finale directe.
 */
function CountUp({
  to,
  from = 0,
  duration = 1400,
}: {
  to: number
  from?: number
  duration?: number
}) {
  const reduced = usePrefersReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const [val, setVal] = useState(from)

  useEffect(() => {
    if (reduced) return
    const el = ref.current
    if (!el) return
    let raf = 0
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver === "undefined") {
      raf = requestAnimationFrame(() => setVal(to))
      return () => cancelAnimationFrame(raf)
    }
    io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io?.disconnect()
        io = null
        const t0 = performance.now()
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / duration)
          const eased = 1 - Math.pow(1 - p, 3)
          setVal(Math.round(from + (to - from) * eased))
          if (p < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      },
      { threshold: 0.4 }
    )
    io.observe(el)
    return () => {
      io?.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [to, from, duration, reduced])

  return (
    <span ref={ref}>
      <span className="sr-only">{to}</span>
      <span aria-hidden="true">{reduced ? to : val}</span>
    </span>
  )
}

/**
 * Wrapper framer-motion pour reveal au scroll (fade + translate).
 * Repli prefers-reduced-motion : rendu statique sans transformation.
 */
function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
}) {
  const reduced = usePrefersReducedMotion()
  if (reduced) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

// ------------------------------------------------------------
// Mockups CSS — 100 % divs / gradients / bordures
// ------------------------------------------------------------

/** Mini QR code CSS (grille déterministe + 3 finder patterns). */
function QrCodeMini({ size = 21 }: { size?: number }) {
  const N = size
  const isFinder = (x: number, y: number) => {
    const inTL = x < 7 && y < 7
    const inTR = x >= N - 7 && y < 7
    const inBL = x < 7 && y >= N - 7
    return inTL || inTR || inBL
  }
  const finderOn = (x: number, y: number) => {
    let lx = x < 7 ? x : x >= N - 7 ? x - (N - 7) : x
    let ly = y < 7 ? y : y >= N - 7 ? y - (N - 7) : y
    // guardes inutiles mais apaisent le typage
    lx = Math.min(lx, 6)
    ly = Math.min(ly, 6)
    const onRing = lx === 0 || lx === 6 || ly === 0 || ly === 6
    const inCenter = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4
    return onRing || inCenter
  }
  const dataOn = (x: number, y: number) => {
    const h = ((x * 73856093) ^ (y * 19349663)) >>> 0
    return h % 100 < 48
  }
  const cells: ReactElement[] = []
  for (let yy = 0; yy < N; yy++) {
    for (let xx = 0; xx < N; xx++) {
      const on = isFinder(xx, yy) ? finderOn(xx, yy) : dataOn(xx, yy)
      cells.push(
        <div
          key={`${xx}-${yy}`}
          className={on ? "fh-qr-cell fh-qr-on" : "fh-qr-cell"}
        />
      )
    }
  }
  return (
    <div
      className="fh-qr"
      style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}
      aria-hidden="true"
    >
      {cells}
    </div>
  )
}

/**
 * Mockup hero SPLIT : 3 mini-écrans empilés représentant trois secteurs
 * (Airport wallboard / Ville QR citoyen / Commerce dashboard) pour afficher
 * immédiatement la nature multi-secteur de FeedVoice. Chaque mini-écran est
 * étiqueté par un badge flottant (Airport / Ville / Commerce).
 */
function HeroSplitMockup() {
  // Mini barres du commerce dashboard (valeurs déterministes).
  const bars = [40, 65, 52, 78, 90, 60, 72]
  return (
    <div className="fh-hero-split" aria-hidden="true">
      {/* TOP — Airport wallboard (dark) */}
      <div className="fh-hero-split-screen fh-dark">
        <div className="fh-hero-mini-airport-head">
          <span className="fh-hero-mini-airport-title">
            <Plane size={12} color="#0D4FA5" />
            Wallboard Ops · AIBD
          </span>
          <span className="fh-hero-mini-airport-live">LIVE</span>
        </div>
        <div className="fh-hero-mini-airport-kpis">
          <div className="fh-hero-mini-airport-kpi">
            <div className="fh-hero-mini-airport-kpi-l">Vols</div>
            <div className="fh-hero-mini-airport-kpi-v">142</div>
          </div>
          <div className="fh-hero-mini-airport-kpi">
            <div className="fh-hero-mini-airport-kpi-l">Incidents</div>
            <div className="fh-hero-mini-airport-kpi-v">3</div>
          </div>
          <div className="fh-hero-mini-airport-kpi">
            <div className="fh-hero-mini-airport-kpi-l">Résol.</div>
            <div className="fh-hero-mini-airport-kpi-v">7m</div>
          </div>
        </div>
        <span className="fh-hero-split-label fh-l1">Airport</span>
      </div>

      {/* MIDDLE — Ville QR citizen */}
      <div className="fh-hero-split-screen">
        <div className="fh-hero-mini-city-head">
          <span className="fh-hero-mini-city-title">Mairie de Dakar</span>
          <span className="fh-hero-mini-city-tag">Citoyen</span>
        </div>
        <div className="fh-hero-mini-city-greet">
          Bonjour <strong>Aminata</strong> — que souhaitez-vous faire ?
        </div>
        <div className="fh-hero-mini-city-grid">
          <div className="fh-hero-mini-city-tile fh-mvt-1">
            <BellRing size={12} />
            <span>Signaler</span>
          </div>
          <div className="fh-hero-mini-city-tile fh-mvt-2">
            <Building2 size={12} />
            <span>Infos</span>
          </div>
          <div className="fh-hero-mini-city-tile fh-mvt-3">
            <ShieldCheck size={12} />
            <span>Démarches</span>
          </div>
          <div className="fh-hero-mini-city-tile fh-mvt-4">
            <Zap size={12} />
            <span>Aminata</span>
          </div>
        </div>
        <span className="fh-hero-split-label fh-l2">Ville</span>
      </div>

      {/* BOTTOM — Commerce dashboard */}
      <div className="fh-hero-split-screen">
        <div className="fh-hero-mini-commerce-head">
          <span className="fh-hero-mini-commerce-title">Le Teranga · Dashboard</span>
          <span className="fh-hero-mini-commerce-pill">Coach IA</span>
        </div>
        <div className="fh-hero-mini-commerce-body">
          <div className="fh-hero-mini-commerce-chart">
            {bars.map((h, i) => (
              <div
                key={i}
                className={`fh-hero-mini-commerce-bar ${i === 4 ? "fh-blue" : ""}`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <div className="fh-hero-mini-commerce-alert">
            <BellRing size={11} />
            <span>Table 7 — attente 15 min · serveur alerté</span>
          </div>
        </div>
        <span className="fh-hero-split-label fh-l3">Commerce</span>
      </div>
    </div>
  )
}

/** Mockup Ville Connectée : 8 modules citoyens colorés. */
function VilleMockup() {
  const tiles = [
    { label: "Signaler", sub: "Incident voirie", cls: "fh-mvt-1", Icon: BellRing },
    { label: "Infos mairie", sub: "Alertes", cls: "fh-mvt-2", Icon: Building2 },
    { label: "État civil", sub: "Démarches", cls: "fh-mvt-3", Icon: ShieldCheck },
    { label: "Sondages", sub: "Budget", cls: "fh-mvt-4", Icon: BarChart3 },
    { label: "Marchés", sub: "Horaires", cls: "fh-mvt-5", Icon: Store },
    { label: "Transport", sub: "Horaires bus", cls: "fh-mvt-6", Icon: Plane },
    { label: "Culture", sub: "Agenda", cls: "fh-mvt-7", Icon: Sparkles },
    { label: "Aminata", sub: "Assistante vocale", cls: "fh-mvt-8", Icon: Zap },
  ]
  return (
    <div className="fh-mock-ville" aria-hidden="true">
      <div className="fh-mock-ville-head">
        <div className="fh-mock-ville-head-left">
          <Building2 size={16} color="#0D4FA5" />
          <span className="fh-mock-ville-head-name">Mairie de Dakar</span>
        </div>
        <span className="fh-mock-ville-head-tag">53 communes</span>
      </div>
      <div className="fh-mock-ville-body">
        <div className="fh-mock-ville-greeting">
          Bonjour <strong>Aminata</strong> — que souhaitez-vous faire ?
        </div>
        <div className="fh-mock-ville-grid">
          {tiles.map((t) => (
            <div className={`fh-mock-ville-tile ${t.cls}`} key={t.label}>
              <t.Icon size={14} />
              <span>{t.label}</span>
              <small>{t.sub}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Mockup Airport : wallboard TV sombre avec KPIs + flux ops. */
function AirportMockup() {
  return (
    <div className="fh-mock-airport" aria-hidden="true">
      <div className="fh-mock-airport-head">
        <span className="fh-mock-airport-title">
          <Plane size={14} color="#0D4FA5" />
          Wallboard Ops · AIBD
        </span>
        <span className="fh-mock-airport-live">LIVE</span>
      </div>
      <div className="fh-mock-airport-kpis">
        <div className="fh-mock-airport-kpi">
          <div className="fh-mock-airport-kpi-label">Vols aujourd&apos;hui</div>
          <div className="fh-mock-airport-kpi-value">142</div>
          <div className="fh-mock-airport-kpi-delta fh-up">+8 vs hier</div>
        </div>
        <div className="fh-mock-airport-kpi">
          <div className="fh-mock-airport-kpi-label">Incidents ouverts</div>
          <div className="fh-mock-airport-kpi-value">3</div>
          <div className="fh-mock-airport-kpi-delta fh-down">2 critiques</div>
        </div>
        <div className="fh-mock-airport-kpi">
          <div className="fh-mock-airport-kpi-label">Temps résol.</div>
          <div className="fh-mock-airport-kpi-value">7min</div>
          <div className="fh-mock-airport-kpi-delta fh-up">-11min</div>
        </div>
      </div>
      <div className="fh-mock-airport-feed">
        <div className="fh-mock-airport-row">
          <span>
            <span className="fh-mock-airport-row-dot" style={{ background: "#4ADE80" }} />
            Gate B12 · Embauchement
          </span>
          <span className="fh-mock-airport-row-status fh-ok">OK</span>
        </div>
        <div className="fh-mock-airport-row">
          <span>
            <span className="fh-mock-airport-row-dot" style={{ background: "#0D4FA5" }} />
            Tapis 4 · Bagages lents
          </span>
          <span className="fh-mock-airport-row-status fh-warn">WARN</span>
        </div>
        <div className="fh-mock-airport-row">
          <span>
            <span className="fh-mock-airport-row-dot" style={{ background: "#FF6B6B" }} />
            Salon VIP · Panne Wi-Fi
          </span>
          <span className="fh-mock-airport-row-status fh-crit">CRIT</span>
        </div>
      </div>
    </div>
  )
}

/** Mockup VIP Lounge : interface sombre élégante. */
function VIPMockup() {
  return (
    <div className="fh-mock-vip" aria-hidden="true">
      <div className="fh-mock-vip-head">
        <div className="fh-mock-vip-tag">Salon VIP · Terra</div>
        <div className="fh-mock-vip-h">Bonsoir, Cher Hôte.</div>
      </div>
      <div className="fh-mock-vip-body">
        <div className="fh-mock-vip-client">
          <div className="fh-mock-vip-avatar">N</div>
          <div>
            <div className="fh-mock-vip-client-name">M. Ndiaye · Diamond</div>
            <div className="fh-mock-vip-client-meta">Préférence : suite calme, thé sencha</div>
          </div>
        </div>
        <div className="fh-mock-vip-list">
          <div className="fh-mock-vip-item">
            <span>Préparation suite</span>
            <small>2 min</small>
          </div>
          <div className="fh-mock-vip-item">
            <span>Service thé discret</span>
            <small>en cours</small>
          </div>
          <div className="fh-mock-vip-item">
            <span>Embarquement prioritaire</span>
            <small>18:40</small>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Mockup Commerce : dashboard avec barres + alertes. */
function CommerceMockup() {
  const bars = [40, 65, 52, 78, 60, 90, 72]
  return (
    <div className="fh-mock-commerce" aria-hidden="true">
      <div className="fh-mock-commerce-head">
        <span className="fh-mock-commerce-title">Le Teranga · Dashboard</span>
        <span className="fh-mock-commerce-pill">Coach IA</span>
      </div>
      <div className="fh-mock-commerce-body">
        <div className="fh-mock-commerce-kpis">
          <div className="fh-mock-commerce-kpi">
            <div className="fh-mock-commerce-kpi-v">4.7</div>
            <div className="fh-mock-commerce-kpi-l">Note</div>
          </div>
          <div className="fh-mock-commerce-kpi">
            <div className="fh-mock-commerce-kpi-v">218</div>
            <div className="fh-mock-commerce-kpi-l">Retours 7j</div>
          </div>
          <div className="fh-mock-commerce-kpi">
            <div className="fh-mock-commerce-kpi-v">12min</div>
            <div className="fh-mock-commerce-kpi-l">Réac. moy.</div>
          </div>
        </div>
        <div className="fh-mock-commerce-chart">
          {bars.map((h, i) => (
            <div
              key={i}
              className={`fh-mock-commerce-bar ${i === 5 ? "fh-blue" : ""}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
        <div className="fh-mock-commerce-alerts">
          <div className="fh-mock-commerce-alert">
            <BellRing size={12} />
            <span>Table 7 — attente &gt; 15 min · serveur alerté</span>
          </div>
          <div className="fh-mock-commerce-alert">
            <Zap size={12} />
            <span>Coach IA — 3 avis négatifs détectés · action suggérée</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Mockup Airline : suivi des litiges bagages. */
function AirlineMockup() {
  return (
    <div className="fh-mock-airline" aria-hidden="true">
      <div className="fh-mock-airline-head">
        <span className="fh-mock-airline-title">
          <Plane size={14} color="#0D4FA5" />
          Litiges bagages · Live
        </span>
        <span className="fh-mock-airline-count">4 ouverts</span>
      </div>
      <div className="fh-mock-airline-list">
        <div className="fh-mock-airline-card fh-crit">
          <div className="fh-mock-airline-card-top">
            <span className="fh-mock-airline-ref">DKR-CDG · BG-4821</span>
            <span className="fh-mock-airline-status fh-esc">Escaladé</span>
          </div>
          <div className="fh-mock-airline-meta">
            <span><Clock size={11} /> 2h23</span>
            <span><Users size={11} /> Client informé</span>
          </div>
        </div>
        <div className="fh-mock-airline-card">
          <div className="fh-mock-airline-card-top">
            <span className="fh-mock-airline-ref">DKR-JFK · BG-3190</span>
            <span className="fh-mock-airline-status fh-open">Ouvert</span>
          </div>
          <div className="fh-mock-airline-meta">
            <span><Clock size={11} /> 38min</span>
            <span><Users size={11} /> Enquête staff</span>
          </div>
        </div>
        <div className="fh-mock-airline-card fh-ok">
          <div className="fh-mock-airline-card-top">
            <span className="fh-mock-airline-ref">DKR-IST · BG-2204</span>
            <span className="fh-mock-airline-status fh-res">Résolu</span>
          </div>
          <div className="fh-mock-airline-meta">
            <span><Clock size={11} /> 1h04</span>
            <span><Check size={11} /> Livré au client</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Composant principal
// ------------------------------------------------------------

export function LandingAccueilPremium({
  navigate,
  onLogin,
  onSignup,
}: {
  navigate: (p: NavTarget) => void
  onLogin: () => void
  /** Optionnel : action d'inscription. Repli → page contact (demande démo). */
  onSignup?: () => void
}) {
  const [scrolled, setScrolled] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // "Demander une démo" → onSignup si fourni, sinon page contact.
  const handleDemo = () => {
    if (onSignup) onSignup()
    else navigate("contact")
  }

  // Nav : ombre au scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const scrollToId = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" })

  return (
    <div className="fh-root" ref={rootRef}>
      <style dangerouslySetInnerHTML={{ __html: FH_CSS }} />

      {/* ==================== NAVIGATION ==================== */}
      <nav className={`fh-nav ${scrolled ? "fh-scrolled" : ""}`} aria-label="Navigation principale">
        <div className="fh-nav-container">
          <button className="fh-nav-logo" onClick={scrollTop} aria-label="FeedVoice — Retour en haut">
            <BrandMark className="h-7" />
          </button>
          <div className="fh-nav-links">
            <button className="fh-nav-link" onClick={() => scrollToId("fh-secteurs")}>Secteurs</button>
            <button className="fh-nav-link" onClick={() => scrollToId("fh-stats")}>Résultats</button>
            <button className="fh-nav-link" onClick={() => scrollToId("fh-process")}>Comment ça marche</button>
            <button className="fh-nav-link" onClick={() => scrollToId("fh-pricing")}>Tarifs</button>
          </div>
          <div className="fh-nav-right">
            <button className="fh-nav-login" onClick={onLogin}>Se connecter</button>
            <button className="fh-btn-primary" onClick={handleDemo}>
              Demander une démo
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </div>
      </nav>

      {/* ==================== HERO ==================== */}
      <section className="fh-hero">
        <div className="fh-hero-inner">
          <div className="fh-hero-content">
            <div className="fh-hero-eyebrow">
              <span className="fh-hero-eyebrow-dot" aria-hidden />
              Plateforme multi-secteurs · Sénégal
            </div>

            <h1 className="fh-hero-title fh-serif">
              La plateforme feedback qui <em>s&apos;adapte</em> à votre secteur
            </h1>

            <p className="fh-hero-sub">
              QR codes intelligents, supervision temps réel, IA vocale — pour
              aéroports, salons VIP, commerces, mairies et compagnies aériennes.
              Une seule plateforme, cinq secteurs, zéro friction.
            </p>

            <div className="fh-hero-ctas">
              <button className="fh-btn-primary" onClick={handleDemo}>
                Demander une démo
                <ArrowRight size={18} aria-hidden />
              </button>
              <button className="fh-btn-secondary" onClick={onLogin}>
                Se connecter
              </button>
            </div>

            <div className="fh-hero-trust">
              <span>
                <Star size={14} fill="currentColor" aria-hidden />
                4.9/5 — satisfaction clients
              </span>
              <span>
                <Check size={14} aria-hidden />
                Setup en 5 minutes
              </span>
              <span>
                <Check size={14} aria-hidden />
                Sans carte bancaire
              </span>
            </div>
          </div>

          {/* Mockup SPLIT — 3 mini-écrans multi-secteur (Airport / Ville / Commerce) */}
          <div className="fh-hero-visual">
            <HeroSplitMockup />
            <div className="fh-hero-badge-float fh-top">
              <span className="fh-hero-badge-icon fh-gold">
                <Globe size={16} />
              </span>
              <div className="fh-hero-badge-text">
                5 secteurs
                <small>1 plateforme</small>
              </div>
            </div>
            <div className="fh-hero-badge-float fh-bot">
              <span className="fh-hero-badge-icon fh-blue">
                <BellRing size={16} />
              </span>
              <div className="fh-hero-badge-text">
                Temps réel
                <small>Supervision 24/7</small>
              </div>
            </div>
          </div>
        </div>

        <div className="fh-scroll-cue" aria-hidden="true">
          <span>Découvrir</span>
          <ArrowDown size={18} />
        </div>
      </section>

      {/* ==================== TRUST BAR ==================== */}
      <section className="fh-trust" aria-label="Ils nous font confiance">
        <div className="fh-trust-inner">
          <div className="fh-trust-label">Ils nous font confiance</div>
          <div className="fh-trust-logos">
            {TRUST_LOGOS.map((l) => (
              <span
                key={l.label}
                className={`fh-trust-logo ${
                  l.variant === "serif"
                    ? "fh-serif-l"
                    : l.variant === "mono"
                    ? "fh-mono-l"
                    : l.variant === "wide"
                    ? "fh-wide-l"
                    : ""
                }`}
              >
                {l.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== MULTI-SECTEUR ==================== */}
      <section className="fh-section" id="fh-secteurs">
        <div className="fh-container">
          <div className="fh-head-center">
            <div className="fh-eyebrow">Une plateforme, cinq secteurs</div>
            <h2 className="fh-h2 fh-serif">
              Le même moteur. <em>Adapté à chaque terrain.</em>
            </h2>
            <p className="fh-lead">
              Du quartier citoyen au salon VIP, FeedVoice s&apos;adapte aux
              spécificités de chaque environnement — sans code, sans app, sans friction.
            </p>
          </div>

          <div style={{ marginTop: "4.5rem" }}>
            {SECTOR_SHOWCASES.map((s) => {
              const Mockup = s.Mockup
              return (
                <Reveal key={s.key} className={`fh-sector-row ${s.reverse ? "fh-reverse" : ""}`}>
                  <div className="fh-sector-media">
                    <Mockup />
                  </div>
                  <div className="fh-sector-text">
                    <div className="fh-sector-icon-badge" aria-hidden>
                      <s.Icon size={26} />
                    </div>
                    <div className="fh-eyebrow">{s.eyebrow}</div>
                    <h3 className="fh-sector-title fh-serif">{s.title}</h3>
                    <p className="fh-sector-desc">{s.desc}</p>
                    <ul className="fh-sector-features">
                      {s.features.map((f) => (
                        <li className="fh-sector-feature" key={f}>
                          <span className="fh-sector-check" aria-hidden>
                            <Check size={13} strokeWidth={3} />
                          </span>
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <button className="fh-sector-link" onClick={handleDemo}>
                      Demander une démo
                      <ArrowRight size={16} aria-hidden />
                    </button>
                  </div>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* ==================== STATS (dark) ==================== */}
      <section className="fh-stats" id="fh-stats">
        <div className="fh-stats-inner">
          <div className="fh-head-center">
            <div className="fh-eyebrow">La preuve en chiffres</div>
            <h2 className="fh-h2 fh-serif" style={{ color: "#fff" }}>
              Ce que FeedVoice <em>mesure déjà</em>
            </h2>
          </div>
          <div className="fh-stats-grid" style={{ marginTop: "3rem" }}>
            {STATS.map((st) => (
              <Reveal key={st.label} className="fh-stat">
                <div className="fh-stat-value">
                  <CountUp to={st.to} />
                  {st.suffix && <span className="fh-stat-suffix">{st.suffix}</span>}
                </div>
                <div className="fh-stat-label">{st.label}</div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== COMMENT ÇA MARCHE ==================== */}
      <section className="fh-section fh-alt" id="fh-process">
        <div className="fh-container">
          <div className="fh-head-center">
            <div className="fh-eyebrow">Comment ça marche</div>
            <h2 className="fh-h2 fh-serif">
              Trois étapes. <em>Five minutes.</em>
            </h2>
            <p className="fh-lead">
              De la pose du QR code à la supervision temps réel, FeedVoice se met
              en place sans intégration technique lourde.
            </p>
          </div>

          <div className="fh-steps">
            {STEPS.map((step, i) => (
              <Reveal key={step.num} delay={i * 0.12} className="fh-step">
                <div className="fh-step-num">
                  <step.Icon size={32} />
                  <span className="fh-step-num-badge">{step.num}</span>
                </div>
                <h3 className="fh-step-title fh-serif">{step.title}</h3>
                <p className="fh-step-desc">{step.desc}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== TÉMOIGNAGES ==================== */}
      <section className="fh-section">
        <div className="fh-container">
          <div className="fh-head-center">
            <div className="fh-eyebrow">Ce qu&apos;ils en disent</div>
            <h2 className="fh-h2 fh-serif">
              Des équipes qui <em>gagnent du temps</em>
            </h2>
          </div>

          <div className="fh-testimonials">
            {TESTIMONIALS.map((t, i) => (
              <Reveal key={t.initials} delay={i * 0.1}>
                <figure className="fh-testimonial">
                  <div className="fh-t-stars" aria-label="5 étoiles sur 5">
                    {Array.from({ length: 5 }, (_, k) => (
                      <Star key={k} size={16} fill="currentColor" aria-hidden />
                    ))}
                  </div>
                  <blockquote className="fh-t-text">« {t.text} »</blockquote>
                  <figcaption className="fh-t-author">
                    <div className="fh-t-avatar" aria-hidden>{t.initials}</div>
                    <div>
                      <div className="fh-t-name">{t.name}</div>
                      <div className="fh-t-role">{t.role}</div>
                      <span className="fh-t-sector">{t.sector}</span>
                    </div>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== PRICING ==================== */}
      <section className="fh-section fh-alt" id="fh-pricing">
        <div className="fh-container">
          <div className="fh-head-center">
            <div className="fh-eyebrow">Tarifs</div>
            <h2 className="fh-h2 fh-serif">
              Des offres pour <em>chaque besoin</em>
            </h2>
            <p className="fh-lead">
              Commencez gratuitement, passez à Premium quand vous voulez piloter.
              Sans engagement.
            </p>
          </div>

          <div className="fh-pricing">
            {PRICING.map((p, i) => (
              <Reveal key={p.name} delay={i * 0.1}>
                <div className={`fh-price-card ${p.featured ? "fh-featured" : ""}`}>
                  {p.featured && <span className="fh-price-badge">Le plus choisi</span>}
                  <h3 className="fh-price-name fh-serif">{p.name}</h3>
                  <p className="fh-price-desc">{p.desc}</p>
                  <div className="fh-price-amount">
                    <span className="fh-price-value">{p.price}</span>
                    {p.period && <span className="fh-price-period">{p.period}</span>}
                  </div>
                  <ul className="fh-price-features">
                    {p.features.map((f) => (
                      <li className="fh-price-feature" key={f}>
                        <span className="fh-price-check" aria-hidden>
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    className={`fh-price-cta ${p.featured ? "fh-btn-primary" : "fh-btn-secondary"}`}
                    onClick={handleDemo}
                  >
                    Demander une démo
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== CTA FINAL ==================== */}
      <section className="fh-cta" id="fh-demo">
        <div className="fh-cta-inner">
          <h2 className="fh-cta-title fh-serif">
            Prêt à <em>connecter</em> vos usagers ?
          </h2>
          <p className="fh-cta-sub">
            Démo personnalisée avec votre équipe. Configuration adaptée à votre
            secteur en 24h. Sans carte bancaire.
          </p>
          <div className="fh-cta-row">
            <button className="fh-btn-primary" onClick={handleDemo}>
              Demander une démo
              <ArrowRight size={18} aria-hidden />
            </button>
            <button className="fh-cta-link" onClick={onLogin}>
              Se connecter
            </button>
          </div>
        </div>
      </section>

      {/* ==================== FOOTER ==================== */}
      <footer className="fh-footer">
        <div className="fh-footer-inner">
          <div className="fh-footer-grid">
            <div className="fh-footer-brand-block">
              <button className="fh-footer-logo" onClick={scrollTop} aria-label="FeedVoice — Retour en haut">
                <BrandMark tone="white" className="h-7" />
              </button>
              <p className="fh-footer-desc">
                La plateforme qui connecte vos usagers. QR codes intelligents,
                feedback temps réel, supervision vocale — pour mairies, aéroports,
                commerces et salons VIP.
              </p>
              <div className="fh-footer-status">Supervision 24/7 · Sénégal</div>
            </div>

            <div>
              <div className="fh-footer-title">Plateforme</div>
              <ul className="fh-footer-links">
                <li><button onClick={() => scrollToId("fh-secteurs")}>Secteurs</button></li>
                <li><button onClick={() => scrollToId("fh-process")}>Comment ça marche</button></li>
                <li><button onClick={() => scrollToId("fh-pricing")}>Tarifs</button></li>
                <li><button onClick={onLogin}>Se connecter</button></li>
              </ul>
            </div>

            <div>
              <div className="fh-footer-title">Secteurs</div>
              <ul className="fh-footer-links">
                <li><button onClick={handleDemo}>Ville Connectée</button></li>
                <li><button onClick={() => navigate("aeroport")}>Airport</button></li>
                <li><button onClick={handleDemo}>VIP Lounge</button></li>
                <li><button onClick={() => navigate("restaurant")}>Commerce</button></li>
                <li><button onClick={handleDemo}>Airline</button></li>
              </ul>
            </div>

            <div>
              <div className="fh-footer-title">Société</div>
              <ul className="fh-footer-links">
                <li><button onClick={() => navigate("apropos")}>À propos</button></li>
                <li><button onClick={() => navigate("apropos")}>Équipe</button></li>
                <li><button onClick={() => navigate("contact")}>Contact</button></li>
                <li><button onClick={handleDemo}>Demander une démo</button></li>
              </ul>
            </div>

            <div>
              <div className="fh-footer-title">Légal</div>
              <ul className="fh-footer-links">
                <li><button onClick={() => navigate("contact")}>Mentions légales</button></li>
                <li><button onClick={() => navigate("contact")}>CGU</button></li>
                <li><button onClick={() => navigate("contact")}>Confidentialité</button></li>
                <li><button onClick={() => navigate("contact")}>Cookies</button></li>
              </ul>
            </div>
          </div>

          <div className="fh-footer-bottom">
            <div>© {new Date().getFullYear()} FeedVoice. Tous droits réservés.</div>
            <div>
              <a href="#" onClick={(e) => { e.preventDefault(); void navigate("contact"); }}>Mentions légales</a>
              <a href="#" onClick={(e) => { e.preventDefault(); void navigate("contact"); }}>CGU</a>
              <a href="#" onClick={(e) => { e.preventDefault(); void navigate("contact"); }}>Confidentialité</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
