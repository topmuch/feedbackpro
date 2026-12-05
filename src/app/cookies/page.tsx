export const dynamic = "force-dynamic"

// ============================================================
// FeedVoice - Page légale : Politique Cookies
// Route réelle : GET /cookies
// Cadre : Loi sénégalaise n°2008-12 + RGPD (UE) + directives
// ePrivacy pour les utilisateurs ressortissants de l'UE.
// ============================================================

import type { Metadata } from "next"
import { LegalLayout, SectionLegale } from "@/components/feedbackpro/legal-layout"

export const metadata: Metadata = {
  title: "Politique cookies — FeedVoice",
  description:
    "Politique cookies de FeedVoice : types de cookies utilisés (essentiels, fonctionnels, analytiques), tableau des cookies, gestion via le navigateur, cookies tiers et modalités de mise à jour.",
}

export default function CookiesPage() {
  return (
    <LegalLayout
      titre="Politique cookies"
      description="La présente politique cookies décrit les cookies et technologies assimilées (localStorage) déposés par FeedVoice, leur finalité, leur durée de conservation et les moyens dont vous disposez pour les gérer. FeedVoice privilégie une approche minimaliste : seuls les cookies strictement nécessaires au fonctionnement du service sont déposés."
      dateMiseAJour="1er février 2026"
      pageActive="/cookies"
    >
      <SectionLegale titre="1. Qu'est-ce qu'un cookie ?">
        <p>
          Un <strong>cookie</strong> est un petit fichier texte déposé sur votre terminal
          (ordinateur, tablette, smartphone) par le site web que vous visitez. Il permet au site
          de conserver des informations d&apos;état entre deux pages ou deux visites
          (identifiant de session, préférences de langue, etc.).
        </p>
        <p>
          FeedVoice utilise également des technologies assimilées au sens de la directive
          ePrivacy et de la Loi sénégalaise n°2008-12, notamment le{" "}
          <strong>localStorage</strong> du navigateur, qui permet de stocker localement des
          données déjà visibles à l&apos;écran (préférences d&apos;interface, thème).
        </p>
        <p>
          Pour mémoire, conformément à l&apos;article 82 de la loi française Informatique et
          Libertés (transposant la directive ePrivacy) et aux recommandations des autorités
          sénégalaise (CDP) et européenne (RGPD), seuls les cookies <strong>strictement
          nécessaires</strong> au service demandé peuvent être déposés sans consentement
          préalable. Tous les autres types de cookies requièrent un consentement explicite.
        </p>
      </SectionLegale>

      <SectionLegale titre="2. Types de cookies utilisés">
        <p>FeedVoice classe les cookies en quatre catégories :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Essentiels</strong> : strictement nécessaires au fonctionnement de la
            Plateforme (authentification, session, sécurité). Aucun consentement requis.
          </li>
          <li>
            <strong>Fonctionnels</strong> : améliorent l&apos;expérience utilisateur (langue,
            thème, préférences d&apos;affichage). Conservés avec votre consentement ou sur la
            base de votre intérêt légitime.
          </li>
          <li>
            <strong>Analytiques</strong> : mesurent l&apos;audience de la Plateforme à des fins
            d&apos;amélioration. Actuellement, <strong>aucun cookie analytique tiers</strong>{" "}
            n&apos;est déposé. Toute évolution ferait l&apos;objet d&apos;un consentement
            préalable et d&apos;une mise à jour de la présente politique.
          </li>
          <li>
            <strong>Publicitaires</strong> : servent à afficher des publicités ciblées.
            <strong> Aucun cookie publicitaire</strong> n&apos;est déposé par FeedVoice.
          </li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="3. Tableau des cookies">
        <p>
          Le tableau ci-dessous recense l&apos;ensemble des cookies et technologies assimilées
          actuellement déposés par FeedVoice :
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-140 border-collapse text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Nom</th>
                <th className="py-2 pr-4 font-medium">Finalité</th>
                <th className="py-2 pr-4 font-medium">Durée</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 font-medium">Base légale</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-2 pr-4">
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">fp_session</code>
                </td>
                <td className="py-2 pr-4">
                  Authentification du Compte Établissement : contient uniquement un identifiant
                  aléatoire de session (httpOnly, Secure, inaccessible en JavaScript).
                </td>
                <td className="py-2 pr-4">30 jours</td>
                <td className="py-2 pr-4">Essentiel</td>
                <td className="py-2">Intérêt légitime (sécurité, exécution du contrat)</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4">
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">fp_theme</code>
                </td>
                <td className="py-2 pr-4">
                  Mémorisation du thème d&apos;affichage (clair/sombre) choisi par l&apos;Utilisateur.
                </td>
                <td className="py-2 pr-4">12 mois</td>
                <td className="py-2 pr-4">Fonctionnel</td>
                <td className="py-2">Consentement / intérêt légitime</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4">
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">fp_lang</code>
                </td>
                <td className="py-2 pr-4">
                  Mémorisation de la langue d&apos;interface préférée (français, anglais…).
                </td>
                <td className="py-2 pr-4">12 mois</td>
                <td className="py-2 pr-4">Fonctionnel</td>
                <td className="py-2">Consentement / intérêt légitime</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">localStorage</code>
                </td>
                <td className="py-2 pr-4">
                  Stockage local d&apos;informations déjà visibles à l&apos;écran (état
                  d&apos;interface, plan de l&apos;application). Aucune donnée sensible (mot de
                  passe, bancaire).
                </td>
                <td className="py-2 pr-4">Persistant (jusqu&apos;à purge navigateur)</td>
                <td className="py-2 pr-4">Fonctionnel</td>
                <td className="py-2">Intérêt légitime (fluidité d&apos;interface)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="rounded-lg border border-[#A8C5E8] bg-[#EAF2FB] p-3 text-[#0A3D82]">
          FeedVoice <strong>ne dépose aucun cookie analytique tiers</strong> (pas de Google
          Analytics) et <strong>aucun cookie publicitaire</strong> (pas de pixel Facebook, Google
          Ads ou autre). Aucun bandeau de consentement n&apos;est donc affiché par défaut, les
          cookies utilisés étant strictement nécessaires ou fonctionnels.
        </p>
      </SectionLegale>

      <SectionLegale titre="4. Gestion des cookies">
        <p>
          Vous pouvez à tout moment accepter, refuser ou supprimer les cookies déposés par
          FeedVoice. Deux moyens sont à votre disposition :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Depuis votre navigateur</strong> : la plupart des navigateurs permettent de
            visualiser, bloquer ou supprimer les cookies via leur menu Paramètres &gt; Vie privée
            et sécurité. Les liens utiles sont fournis ci-dessous.
          </li>
          <li>
            <strong>Depuis la Plateforme</strong> : les préférences d&apos;interface (thème,
            langue) sont effaçables depuis la rubrique « Paramètres » du Compte Établissement. La
            suppression du cookie <code className="rounded bg-muted px-1 py-0.5 text-xs">fp_session</code>{" "}
            vous déconnectera simplement de votre tableau de bord, sans aucune perte de données.
          </li>
        </ul>
        <p className="font-medium text-foreground">Liens utiles par navigateur :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <a className="text-primary underline underline-offset-2" href="https://support.mozilla.org/fr/kb/activer-desactiver-cookies" target="_blank" rel="noopener noreferrer">Firefox — Gérer les cookies</a>
          </li>
          <li>
            <a className="text-primary underline underline-offset-2" href="https://support.google.com/chrome/answer/95647?hl=fr" target="_blank" rel="noopener noreferrer">Chrome — Effacer les cookies</a>
          </li>
          <li>
            <a className="text-primary underline underline-offset-2" href="https://support.apple.com/fr-fr/guide/safari/sfri11471/mac" target="_blank" rel="noopener noreferrer">Safari — Gérer les cookies</a>
          </li>
          <li>
            <a className="text-primary underline underline-offset-2" href="https://support.microsoft.com/fr-fr/microsoft-edge/supprimer-les-cookies-dans-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a5ae9d4" target="_blank" rel="noopener noreferrer">Microsoft Edge — Supprimer les cookies</a>
          </li>
        </ul>
        <p>
          À noter : le blocage des cookies essentiels peut empêcher la connexion à votre tableau
          de bord ou le bon fonctionnement de certains modules.
        </p>
      </SectionLegale>

      <SectionLegale titre="5. Cookies tiers">
        <p>
          La Plateforme ne fait pas appel à des régies publicitaires ni à des services d&apos;audience
          tiers. Cependant, certaines ressources intégrées peuvent déposer des cookies tiers dans
          les cas suivants :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Prestataire de paiement</strong> (lors du règlement d&apos;un abonnement
            Premium) : la page de paiement est hébergée chez le prestataire ; FeedVoice ne reçoit
            aucun numéro de carte bancaire. Les cookies éventuels relèvent de la politique du
            prestataire.
          </li>
          <li>
            <strong>Polices web</strong> (Google Fonts ou équivalent) : si FeedVoice charge des
            polices depuis un CDN externe, des cookies ou en-têtes peuvent être déposés. Une
            alternative auto-hébergée est privilégiée autant que possible.
          </li>
          <li>
            <strong>Vidéos / cartes embarquées</strong> : si un Établissement embarque du contenu
            externe (carte, vidéo), des cookies tiers peuvent être déposés par le fournisseur.
            Ces contenus sont soumis à la politique cookies de leur éditeur.
          </li>
        </ul>
        <p>
          FeedVoice ne contrôle pas les cookies déposés par ces tiers. Pour les gérer, nous vous
          invitons à consulter la politique cookies du prestataire concerné.
        </p>
      </SectionLegale>

      <SectionLegale titre="6. Mise à jour de la politique">
        <p>
          La présente Politique cookies peut être mise à jour à tout moment afin de refléter
          l&apos;évolution des pratiques de FeedVoice, des technologies utilisées ou du droit
          applicable (notamment la Loi sénégalaise n°2008-12 et le RGPD).
        </p>
        <p>
          La date de « Dernière mise à jour » figurant en haut de cette page est automatiquement
          actualisée. En cas de modification substantielle (ajout d&apos;un cookie non essentiel,
          nouveau prestataire tiers), une information est diffusée aux Établissements abonnés par
          email et, le cas échéant, un bandeau de consentement est affiché conformément aux
          exigences légales.
        </p>
        <p>
          Une question sur cette politique ? Écrivez à{" "}
          <a className="text-primary underline underline-offset-2" href="mailto:dpo@feedvoice.sn">dpo@feedvoice.sn</a>{" "}
          ou consultez notre <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>.
        </p>
      </SectionLegale>
    </LegalLayout>
  )
}
