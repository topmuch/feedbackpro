// ============================================================
// FeedVoice - Helpers de session côté serveur (API routes)
// Cookie httpOnly → Session en base → User (+ Pro)
// ============================================================

import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Pro } from "@prisma/client"

export const SESSION_COOKIE = "fp_session"
const SESSION_DAYS = 30

/** Utilisateur résolu depuis le cookie de session (champs pivot Session 1) */
export type SessionUser = {
  id: string
  email: string
  role: string
  proId: string | null
  nomEtablissement: string | null
  plan: string
  onboardingDone: boolean
  // TENANT-3 — Type de tenant pour le routage dashboard
  tenantType: string
}

/** Données Pro sérialisées renvoyées au frontend (même forme que ProData du store) */
export type ProData = {
  id: string
  nomEtablissement: string
  typeEtablissement: string
  adresse: string
  ville: string
  whatsapp: string | null
  email: string
  logoUrl: string | null
  plan: string
  frequenceRapport: string
  recompense: string | null
  /** Récompenses structurées (Session 3) : toggle, type et code promo */
  recompenseActive: boolean
  recompenseType: string
  recompenseCode: string
  /** Limite d'utilisation affichée au client (ex: "1 par client / jour") — audit UX */
  recompenseLimite: string | null
  messageWhatsapp: string | null
  onboardingDone: boolean
  /** Task 1 — Programme d'onboarding "First Week" (0..5) */
  onboardingStep: number
  suspendu: boolean
  smsAlertes: boolean
  /** D7 : ID du Pro parent (multi-établissements), null si établissement principal */
  proId: string | null
  /** D8 : Google Business Profile (saisie manuelle, pas d'API réelle) */
  googlePlaceId: string | null
  googleReviewUrl: string | null
  /** Task 2-a — Réputation Google : interrupteur du CTA avis Google sur le scan client */
  googleReviewEnabled: boolean
  /** Task 4 — White-label pour agences */
  whiteLabel: boolean
  brandName: string | null
  brandColor: string | null
  brandLogoUrl: string | null
  /** Task 6 — Webhooks sortants (Slack / Discord) */
  webhookSlackUrl: string | null
  webhookDiscordUrl: string | null
  createdAt: string
}

/**
 * Sérialise un Pro pour les réponses API (forme stable, champs pivot uniquement).
 * Centralisé ici pour garantir l'identité du contrat entre /auth/*, /pro/settings, /pro/plan…
 */
export function serializePro(pro: Pro): ProData {
  return {
    id: pro.id,
    nomEtablissement: pro.nomEtablissement,
    typeEtablissement: pro.typeEtablissement,
    adresse: pro.adresse,
    ville: pro.ville,
    whatsapp: pro.whatsapp,
    email: pro.email,
    logoUrl: pro.logoUrl,
    plan: pro.plan,
    frequenceRapport: pro.frequenceRapport,
    recompense: pro.recompense,
    // Récompenses structurées (Session 3)
    recompenseActive: pro.recompenseActive,
    recompenseType: pro.recompenseType,
    recompenseCode: pro.recompenseCode,
    // recompenseLimite : colonne ajoutée en audit UX. En dev, le Prisma Client
    // peut ne pas connaître ce champ tant que le serveur n'est pas redémarré :
    // on lit la valeur de façon défensive (fallback null).
    recompenseLimite:
      (pro as unknown as { recompenseLimite?: string | null }).recompenseLimite ?? null,
    messageWhatsapp: pro.messageWhatsapp,
    onboardingDone: pro.onboardingDone,
    // Task 1 — onboardingStep (lecture défensive pour la migration)
    onboardingStep:
      (pro as unknown as { onboardingStep?: number }).onboardingStep ?? 0,
    suspendu: pro.suspendu,
    smsAlertes: pro.smsAlertes,
    // D7 + D8
    proId: pro.proId,
    googlePlaceId: pro.googlePlaceId,
    googleReviewUrl: pro.googleReviewUrl,
    // Task 2-a — Réputation Google (lecture défensive pour la migration :
    // le client Prisma peut ne pas connaître la colonne tant que le
    // db:push de l'orchestrateur n'a pas été exécuté). Défaut true.
    googleReviewEnabled:
      (pro as unknown as { googleReviewEnabled?: boolean }).googleReviewEnabled ?? true,
    // Task 4 — White-label (lecture défensive pour la migration)
    whiteLabel: (pro as unknown as { whiteLabel?: boolean }).whiteLabel ?? false,
    brandName: (pro as unknown as { brandName?: string | null }).brandName ?? null,
    brandColor: (pro as unknown as { brandColor?: string | null }).brandColor ?? null,
    brandLogoUrl:
      (pro as unknown as { brandLogoUrl?: string | null }).brandLogoUrl ?? null,
    // Task 6 — Webhooks (lecture défensive pour la migration)
    webhookSlackUrl:
      (pro as unknown as { webhookSlackUrl?: string | null }).webhookSlackUrl ?? null,
    webhookDiscordUrl:
      (pro as unknown as { webhookDiscordUrl?: string | null }).webhookDiscordUrl ?? null,
    createdAt: pro.createdAt.toISOString(),
  }
}

/** Crée une session en base et pose le cookie httpOnly sur la réponse */
export async function createSession(userId: string): Promise<string> {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000)
  const session = await db.session.create({ data: { userId, expiresAt } })
  return session.id
}

/** Attache le cookie de session à une NextResponse */
export function attachSessionCookie(res: NextResponse, sessionId: string) {
  res.cookies.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // sandbox HTTP : secure=false obligatoire
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  })
  return res
}

/** Efface le cookie de session */
export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 })
  return res
}

/** Récupère l'utilisateur courant depuis le cookie de session (ou null) */
export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const sid = req.cookies.get(SESSION_COOKIE)?.value
  if (!sid) return null

  const session = await db.session.findUnique({
    where: { id: sid },
    include: { user: { include: { pro: true } } },
  })

  if (!session || session.expiresAt < new Date()) return null

  const u = session.user
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    proId: u.pro?.id ?? null,
    nomEtablissement: u.pro?.nomEtablissement ?? null,
    plan: u.pro?.plan ?? "STARTER",
    onboardingDone: u.pro?.onboardingDone ?? false,
    // TENANT-3 — Lecture défensive pour la migration (colonne User.tenantType
    // nouvellement ajoutée). Fallback 'classic' si non renseigné.
    tenantType:
      (u as unknown as { tenantType?: string }).tenantType ?? 'classic',
  }
}

/** Réponses JSON standardisées : { ok: true, data } | { ok: false, error, ...extra } */
export function ok(data: unknown = null, status = 200) {
  return NextResponse.json({ ok: true, data }, { status })
}

/**
 * Réponse d'erreur standardisée.
 *
 * @param error   Message court affiché côté UI.
 * @param status  Code HTTP (défaut 400).
 * @param extra   Champs complémentaires fusionnés dans le payload
 *                (ex: `{ needPin: true }` pour signaler au PWA qu'il
 *                doit ouvrir le dialog de saisie du PIN chambre).
 */
export function fail(error: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...(extra ?? {}) }, { status })
}
