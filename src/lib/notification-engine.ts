// ============================================================
// notification-engine.ts — Moteur central de dispatch de notifications
// ------------------------------------------------------------
// Pour chaque déclencheur (new_incident, city_new_rdv, …), ce moteur :
//   1. Récupère le NotificationTemplate associé en base
//   2. Si le template est inactif → return (pas d'envoi)
//   3. Pour chaque canal actif (push_pwa, sms_mtarget, whatsapp, email, bell) :
//      - Vérifie que le canal est activé globalement (NotificationSetting)
//      - Résout le destinataire (assigned_staff / supervisor / secretariat /
//        citizen / manager / director / terminal_staff)
//      - Envoie via le provider approprié (push interne tenant-aware,
//        Mtarget SMS, email, bell interne)
//      - Logge l'envoi dans NotificationLog (succès + échec + tenantType)
//   4. Fire-and-forget : ne lève jamais, ne bloque jamais l'appelant
//
// Variables de template supportées (aéroport + ville) :
//   {STAFF_NOM} {INCIDENT_ID} {ZONE} {TYPE} {LIEN_DIRECT} {HEURE} {TEMPS}
//   {NAME} {MOTIF} {REFERENCE} {CATEGORY} {PLATE} {DESCRIPTION} {SERVICE}
//   {COUNT} {ZONES} {TOTAL} {RESOLVED} {PENDING} {PLAN} {GPS} {CITIZEN_PHONE}
// ============================================================

import { db } from '@/lib/db'
import { sendSmsMtarget, parseMtargetConfig } from '@/lib/mtarget-sms'
import { triggerPushNotification } from '@/lib/push-notifier'
import { sendEmail } from '@/lib/email'

// ---------- Types ----------

export interface NotificationContext {
  /** Projet/tenant : "airport" | "city" | "vip" | "classic" | "airline" | "platform".
   *  Détermine le routing push (airport → /api/airport/push/send, city → /api/city/push/send). */
  tenant?: string
  /** Nom de l'employé assigné / du citoyen / du chef de quartier. */
  staffName?: string
  /** ID complet du signalement (sera tronqué pour {INCIDENT_ID}). */
  incidentId?: string
  /** Nom de la zone / quartier. */
  zone?: string
  /** Type de problème / motif RDV. */
  type?: string
  /** URL directe vers le signalement / la page d'action. */
  link?: string
  /** Durée écoulée depuis la création. */
  temps?: string
  /** Numéro de téléphone du destinataire (override). */
  recipientPhone?: string
  /** Email du destinataire (override). */
  recipientEmail?: string
  /** Coût forcé (sinon calculé par le provider). */
  cost?: number

  // --- Variables Ville Connectée ---
  /** Nom du citoyen / enfant ({NAME}). */
  name?: string
  /** Motif de RDV ({MOTIF}). */
  motif?: string
  /** Référence de RDV / commande ({REFERENCE}). */
  reference?: string
  /** Catégorie d'incident ({CATEGORY}). */
  category?: string
  /** Label de plaque / école ({PLATE}). */
  plate?: string
  /** Description libre ({DESCRIPTION}). */
  description?: string
  /** Service assigné / résolu ({SERVICE}). */
  service?: string
  /** Compteur agrégé ({COUNT}). */
  count?: string
  /** Zones agrégées ({ZONES}). */
  zones?: string
  /** Total FCFA / points ({TOTAL}). */
  total?: string
  /** Nb résolus ({RESOLVED}). */
  resolved?: string
  /** Nb en attente ({PENDING}). */
  pending?: string
  /** Plan d'inscription ({PLAN}). */
  plan?: string
  /** Coordonnées GPS ({GPS}). */
  gps?: string
  /** Téléphone du citoyen ({CITIZEN_PHONE}). */
  citizenPhone?: string
  /** UserId cible pour le canal bell (null = broadcast). */
  targetUserId?: string
  /** mairieId (User.id du compte mairie) — permet de résoudre les emails
   *  secretariat/director PAR MAIRIE depuis CityMairie (multi-tenant). */
  mairieId?: string
}

type Canal = 'email' | 'whatsapp' | 'sms_mtarget' | 'push_pwa' | 'bell'

// ---------- Helpers ----------

/** Parse un tableau de canaux stocké en JSON dans NotificationTemplate.channels. */
function parseChannels(json: string): string[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json)
    return Array.isArray(arr) ? arr.filter((c) => typeof c === 'string') : []
  } catch {
    return []
  }
}

/** Parse la config JSON d'un NotificationSetting. */
function parseConfig(json: string): Record<string, unknown> {
  if (!json) return {}
  try {
    return JSON.parse(json) as Record<string, unknown>
  } catch {
    return {}
  }
}

/**
 * Récupère un setting ville depuis la table Setting (key-value).
 * Utilisé uniquement pour les settings GLOBAUX (pas les emails par mairie).
 */
async function getCitySetting(key: string): Promise<string | null> {
  try {
    const row = await db.setting.findUnique({ where: { key } })
    return row?.value ?? null
  } catch {
    return null
  }
}

/**
 * Résout les coordonnées d'une mairie (secretariatEmail, directorEmail,
 * directorPhone) depuis CityMairie par mairieId. Chaque mairie configure
 * les SIENS dans son dashboard — plus de variable d'env globale.
 * Renvoie null si la mairie n'est pas trouvée ou les champs sont vides.
 */
async function getMairieContacts(mairieId?: string): Promise<{
  secretariatEmail?: string
  directorEmail?: string
  directorPhone?: string
}> {
  if (!mairieId) return {}
  try {
    const mairie = await db.cityMairie.findUnique({
      where: { userId: mairieId },
      select: { secretariatEmail: true, directorEmail: true, directorPhone: true },
    })
    if (!mairie) return {}
    return {
      secretariatEmail: mairie.secretariatEmail ?? undefined,
      directorEmail: mairie.directorEmail ?? undefined,
      directorPhone: mairie.directorPhone ?? undefined,
    }
  } catch {
    return {}
  }
}

/**
 * Substitue les variables {VAR} dans le template.
 * Les variables non fournies sont remplacées par une chaîne vide.
 */
function renderTemplate(template: string, ctx: NotificationContext): string {
  const vars: Record<string, string> = {
    STAFF_NOM: ctx.staffName ?? '',
    INCIDENT_ID: ctx.incidentId ? ctx.incidentId.slice(0, 8) : '',
    ZONE: ctx.zone ?? '',
    TYPE: ctx.type ?? '',
    LIEN_DIRECT: ctx.link ?? '',
    HEURE: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    TEMPS: ctx.temps ?? '',
    // Ville Connectée
    NAME: ctx.name ?? '',
    MOTIF: ctx.motif ?? '',
    REFERENCE: ctx.reference ?? '',
    CATEGORY: ctx.category ?? '',
    PLATE: ctx.plate ?? '',
    DESCRIPTION: ctx.description ?? '',
    SERVICE: ctx.service ?? '',
    COUNT: ctx.count ?? '',
    ZONES: ctx.zones ?? '',
    TOTAL: ctx.total ?? '',
    RESOLVED: ctx.resolved ?? '',
    PENDING: ctx.pending ?? '',
    PLAN: ctx.plan ?? '',
    GPS: ctx.gps ?? '',
    CITIZEN_PHONE: ctx.citizenPhone ?? '',
  }
  return template.replace(/\{([A-Z_]+)\}/g, (_match, key: string) => {
    return vars[key] !== undefined ? vars[key] : ''
  })
}

/**
 * Résout le destinataire selon le type demandé par le template.
 *
 * Rôles aéroport : assigned_staff, terminal_staff, supervisor.
 * Rôles ville    : secretariat, citizen, manager, director.
 *
 * En l'absence d'un système d'attribution complet, on s'appuie sur les
 * overrides passés dans le contexte (recipientPhone / recipientEmail).
 * Pour les rôles ville, on résout depuis la table Setting (email
 * secretariat / director) ou depuis ctx.recipientPhone (citoyen).
 */
async function resolveRecipient(
  recipient: string,
  ctx: NotificationContext,
): Promise<{ phone?: string; email?: string; staffName?: string }> {
  // 1. Overrides explicites depuis le contexte (priorité maximale)
  if (ctx.recipientPhone || ctx.recipientEmail) {
    return {
      phone: ctx.recipientPhone,
      email: ctx.recipientEmail,
      staffName: ctx.staffName,
    }
  }

  // 2. Rôle "citizen" : le téléphone du citoyen est dans ctx.citizenPhone
  if (recipient === 'citizen') {
    return { phone: ctx.citizenPhone, staffName: ctx.name ?? ctx.staffName }
  }

  // 3. Rôles ville : résolution PAR MAIRIE depuis CityMairie (multi-tenant).
  // Chaque mairie configure ses propres emails secretariat/director dans
  // son dashboard — plus de variable d'env globale.
  if (recipient === 'secretariat' || recipient === 'manager') {
    const contacts = await getMairieContacts(ctx.mairieId)
    if (contacts.secretariatEmail) {
      return { email: contacts.secretariatEmail, staffName: ctx.staffName }
    }
    return { staffName: ctx.staffName }
  }
  if (recipient === 'director') {
    const contacts = await getMairieContacts(ctx.mairieId)
    return {
      email: contacts.directorEmail,
      phone: contacts.directorPhone,
      staffName: ctx.staffName,
    }
  }

  // 4. Rôle "supervisor" aéroport : email du premier Pro "Aéroport"
  if (ctx.incidentId && recipient === 'supervisor') {
    try {
      const proAeroport = await db.pro.findFirst({
        where: { typeEtablissement: 'Aéroport', suspendu: false },
        include: { user: { select: { email: true } } },
      })
      const managerEmail = proAeroport?.user?.email
      if (managerEmail) {
        return { email: managerEmail, staffName: ctx.staffName }
      }
    } catch {
      /* Pro peut ne pas exister — on ignore silencieusement */
    }
  }

  // 5. Fallback : push/whatsapp fonctionnent sans numéro
  return { staffName: ctx.staffName }
}

/** Construit l'URL du service worker pour le PWA staff concerné. */
function staffPwaUrl(tenant: string, staffName?: string): string {
  const base = typeof window !== 'undefined' ? window.location.origin : ''
  if (tenant === 'city') {
    return `${base}/?cityStaff=${encodeURIComponent(staffName ?? 'staff')}`
  }
  if (tenant === 'vip') {
    return `${base}/?vipStaff=${encodeURIComponent(staffName ?? 'staff')}`
  }
  return `${base}/?staff=${encodeURIComponent(staffName ?? 'staff')}`
}

/**
 * Envoie une notification via le canal demandé.
 * Le routing push est tenant-aware : city → /api/city/push/send, sinon airport.
 */
async function sendViaCanal(
  canal: Canal,
  renderedMessage: string,
  recipient: { phone?: string; email?: string; staffName?: string },
  config: Record<string, unknown>,
  ctx: NotificationContext,
  trigger: string,
): Promise<{ ok: boolean; cost?: number; error?: string }> {
  switch (canal) {
    case 'push_pwa': {
      await triggerPushNotification({
        title: ctx.tenant === 'city' ? 'Alerte Ville Connectée' : 'Alerte FeedVoice',
        body: renderedMessage.slice(0, 200),
        url: ctx.link ?? staffPwaUrl(ctx.tenant ?? 'airport', recipient.staffName),
        tag: ctx.incidentId ? `incident-${ctx.incidentId}` : trigger,
        staffName: recipient.staffName,
        tenant: ctx.tenant,
      })
      return { ok: true, cost: 0 }
    }

    case 'sms_mtarget': {
      if (!recipient.phone) {
        return { ok: false, error: 'Numéro de téléphone manquant pour SMS' }
      }
      const mtargetConfig = parseMtargetConfig(JSON.stringify(config))
      const result = await sendSmsMtarget(recipient.phone, renderedMessage, mtargetConfig)
      return { ok: result.ok, cost: result.cost, error: result.error }
    }

    case 'email': {
      if (!recipient.email) {
        return { ok: false, error: 'Email manquant' }
      }
      const sujet = ctx.tenant === 'city' ? 'Alerte Ville Connectée' : 'Alerte FeedVoice — Incident'
      const accent = ctx.tenant === 'city' ? '#0026A3' : '#0f0f1c'
      const html = `<div style="font-family: -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
        <h2 style="color: ${accent}; margin: 0 0 16px 0;">${sujet}</h2>
        <p style="font-size: 14px; color: #334155; line-height: 1.6;">${renderedMessage.replace(/\n/g, '<br/>')}</p>
        ${ctx.link ? `<p style="margin-top: 24px;"><a href="${ctx.link}" style="display: inline-block; background: ${accent}; color: #fff; font-weight: 700; padding: 10px 24px; border-radius: 8px; text-decoration: none;">Voir le détail →</a></p>` : ''}
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 11px; color: #64748b;">Notification automatique FeedVoice.</p>
      </div>`
      const sent = await sendEmail(recipient.email, sujet, html)
      return { ok: sent, cost: 0, error: sent ? undefined : 'Échec envoi email' }
    }

    case 'whatsapp': {
      // WhatsApp Business API non implémenté — loggué pour audit.
      // Le canal reste "simulé" tant que Meta Cloud API n'est pas câblée.
      console.log(
        `[notification-engine] WhatsApp (simulé) pour ${recipient.phone ?? recipient.staffName ?? 'inconnu'} : "${renderedMessage.slice(0, 80)}…"`,
      )
      return { ok: true, cost: 0, error: undefined }
    }

    case 'bell': {
      // Bell = notification in-app dans la cloche du dashboard (table Notification).
      // Pas d'envoi externe — l'UI poll /api/notifications et affiche le compteur.
      // userId null = broadcast à tous les mairies/staff concernés.
      try {
        await db.notification.create({
          data: {
            type: trigger,
            titre: ctx.tenant === 'city' ? 'Ville Connectée' : 'FeedVoice',
            message: renderedMessage.slice(0, 300),
            userId: ctx.targetUserId ?? null,
            lu: false,
          },
        })
        return { ok: true, cost: 0 }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Échec bell' }
      }
    }

    default:
      return { ok: false, error: `Canal inconnu: ${canal}` }
  }
}

// ---------- API publique ----------

/**
 * Dispatch une notification pour un déclencheur donné.
 * Fire-and-forget : ne lève jamais, ne bloque jamais l'appelant.
 *
 * @param trigger  Identifiant du déclencheur ("new_incident", "city_new_rdv", …)
 * @param context   Variables du template + infos destinataire + tenant
 */
export async function dispatchNotification(
  trigger: string,
  context: NotificationContext,
): Promise<void> {
  try {
    // 1. Récupère le template
    const template = await db.notificationTemplate.findUnique({
      where: { trigger },
    })

    if (!template) {
      console.warn(`[notification-engine] Template introuvable pour trigger "${trigger}"`)
      return
    }

    if (!template.active) {
      console.log(`[notification-engine] Template "${trigger}" inactif — skip`)
      return
    }

    // 2. Parse les canaux et rend le message
    const channels = parseChannels(template.channels)
    if (channels.length === 0) {
      console.warn(`[notification-engine] Aucun canal configuré pour "${trigger}"`)
      return
    }

    const renderedMessage = renderTemplate(template.template, context)
    const recipientInfo = await resolveRecipient(template.recipient, context)
    const tenantType = context.tenant ?? template.tenantType ?? 'airport'

    // 3. Récupère les settings de tous les canaux concernés
    const settings = await db.notificationSetting.findMany({
      where: { canal: { in: channels } },
    })
    const settingsMap = new Map(settings.map((s) => [s.canal, s]))

    // 4. Dispatch parallèle sur chaque canal
    const dispatches = channels.map(async (canalRaw) => {
      const canal = canalRaw as Canal
      const setting = settingsMap.get(canal)

      // Canal désactivé globalement → on logge et on skip
      // (sauf "bell" qui est interne et ne dépend pas de NotificationSetting)
      if (canal !== 'bell' && (!setting || !setting.active)) {
        console.log(
          `[notification-engine] Canal "${canal}" désactivé — skip pour trigger "${trigger}"`,
        )
        await db.notificationLog.create({
          data: {
            trigger,
            canal,
            recipient:
              recipientInfo.phone ||
              recipientInfo.email ||
              recipientInfo.staffName ||
              'inconnu',
            status: 'failed',
            message: renderedMessage,
            cost: null,
            reportId: context.incidentId ?? null,
            tenantType,
          },
        }).catch(() => {})
        return
      }

      // Envoi via le provider
      const config = parseConfig(setting?.config ?? '{}')
      const result = await sendViaCanal(canal, renderedMessage, recipientInfo, config, context, trigger)

      // Log dans NotificationLog (succès OU échec — pour audit complet)
      await db.notificationLog.create({
        data: {
          trigger,
          canal,
          recipient:
            recipientInfo.phone ||
            recipientInfo.email ||
            recipientInfo.staffName ||
            'inconnu',
          status: result.ok ? 'sent' : 'failed',
          message: renderedMessage,
          cost: result.cost ?? null,
          reportId: context.incidentId ?? null,
          tenantType,
        },
      }).catch((err) => {
        console.warn(
          `[notification-engine] Échec logging NotificationLog (${canal}):`,
          err instanceof Error ? err.message : String(err),
        )
      })
    })

    await Promise.allSettled(dispatches)
    console.log(
      `[notification-engine] Dispatch terminé pour "${trigger}" — ${channels.length} canal/canaux`,
    )
  } catch (err) {
    console.error(
      '[notification-engine] Erreur (silencieuse):',
      err instanceof Error ? err.message : String(err),
    )
  }
}
