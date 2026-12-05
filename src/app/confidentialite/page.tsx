export const dynamic = "force-dynamic"

// ============================================================
// FeedVoice - Page légale : Politique de confidentialité
// Route réelle : GET /confidentialite
// Multi-secteur · Loi sénégalaise n°2008-12 + RGPD (UE 2016/679).
// ============================================================

import type { Metadata } from "next"
import { LegalLayout, SectionLegale } from "@/components/feedbackpro/legal-layout"

export const metadata: Metadata = {
  title: "Politique de confidentialité — FeedVoice",
  description:
    "Politique de confidentialité de FeedVoice : données collectées par secteur (Ville Connectée, Airport, VIP Lounge, Commerce, Airline), finalités, bases légales, durées de conservation, destinataires, transferts, droits des personnes et sécurité.",
}

export default function ConfidentialitePage() {
  return (
    <LegalLayout
      titre="Politique de confidentialité"
      description="FeedVoice traite des données à caractère personnel dans le respect de la Loi sénégalaise n°2008-12 du 22 janvier 2008 sur la protection des données personnelles et du Règlement Général sur la Protection des Données (RGPD - UE 2016/679) pour ses utilisateurs ressortissants de l'Union européenne."
      dateMiseAJour="1er février 2026"
      pageActive="/confidentialite"
    >
      <SectionLegale titre="1. Responsable du traitement">
        <p>
          Le responsable du traitement des données est <strong>FeedVoice</strong>, société éditrice
          de la Plateforme, dont le siège est situé à <strong>Dakar, Sénégal</strong> (voir nos{" "}
          <a className="text-primary underline underline-offset-2" href="/mentions-legales">mentions légales</a>
          pour les coordonnées complètes).
        </p>
        <p>
          Pour toute question relative à la protection des données, vous pouvez contacter le
          Délégué à la Protection des Données (DPO) de FeedVoice à l&apos;adresse suivante :{" "}
          <a className="text-primary underline underline-offset-2" href="mailto:dpo@feedvoice.sn">dpo@feedvoice.sn</a>.
        </p>
        <p>
          L&apos;autorité de contrôle compétente au Sénégal est la{" "}
          <strong>Commission de protection des données personnelles (CDP)</strong>. Les
          Utilisateurs ressortissants de l&apos;Union européenne peuvent également saisir
          l&apos;autorité de contrôle de leur État membre.
        </p>
      </SectionLegale>

      <SectionLegale titre="2. Données collectées par secteur">
        <p>
          Conformément au principe de minimisation, FeedVoice ne collecte que les données
          strictement nécessaires à la fourniture du service souscrit par l&apos;Établissement.
          Le détail est le suivant, par secteur :
        </p>

        <p className="font-medium text-foreground">2.1. Ville Connectée</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Téléphone citoyen</strong> (numéro mobile) : collecté lors de l&apos;authentification OTP pour les signalements citoyens, afin de prévenir les usages abusifs et de permettre le suivi du signalement.</li>
          <li><strong>Signalements</strong> : description textuelle, photographie (facultative), position GPS (latitude/longitude), catégorie (éclairage, voirie, propreté…), date et heure.</li>
          <li><strong>Check-in scolaire</strong> : numéro de téléphone du parent, identifiant de l&apos;école, horodatage du scan.</li>
          <li><strong>SOS citoyen</strong> : position GPS, numéro de téléphone, description de l&apos;urgence (lorsque le SOS est transmis aux autorités).</li>
        </ul>

        <p className="font-medium text-foreground">2.2. Airport</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Signalements staff</strong> : description, photographie (facultative), position GPS (zone aéroportuaire), catégorie, horodatage.</li>
          <li><strong>Comptes staff</strong> : identifiant, nom (facultatif), code PIN, zone d&apos;affectation, historique de prise en charge et de résolution.</li>
          <li><strong>Indicateurs opérationnels</strong> : temps de prise en charge, respect des SLA, performance agrégée par équipe.</li>
        </ul>

        <p className="font-medium text-foreground">2.3. VIP Lounge</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Profil client</strong> : nom (facultatif), numéro de vol (facultatif), préférences alimentaires et de confort, notes internes saisies par le personnel du salon.</li>
          <li><strong>Reconnaissance client</strong> : identifiant de visite, horodatage d&apos;entrée et de sortie, table/douche/zone assignée.</li>
          <li><strong>Requêtes &amp; commandes</strong> : historique des demandes effectuées depuis la tablette ou le QR code (service silencieux).</li>
        </ul>

        <p className="font-medium text-foreground">2.4. Commerce</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Retours clients</strong> : note de 1 à 5, tags de satisfaction, commentaire libre (facultatif). Les retours peuvent être <strong>anonymes</strong> ou, si le client le souhaite, accompagnés d&apos;un nom et d&apos;un commentaire signé.</li>
          <li><strong>Compte Établissement</strong> : raison sociale, adresse, contact téléphonique, adresse email, logo (facultatif).</li>
          <li><strong>Statistiques agrégées</strong> : scores de satisfaction par zone et par période, leaderboard interne.</li>
        </ul>

        <p className="font-medium text-foreground">2.5. Airline</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Litiges bagages</strong> : numéro de vol, numéro de plaque bagage (tag), description du litige (perte, retard, dégradation), coordonnées du passager (nom, téléphone, email), statut du litige.</li>
          <li><strong>Pièces jointes</strong> : photographies facultatives du bagage endommagé ou du reçu.</li>
        </ul>

        <p className="rounded-lg border border-[#A8C5E8] bg-[#EAF2FB] p-3 text-[#0A3D82]">
          FeedVoice <strong>ne collecte aucune donnée sensible</strong> (santé, opinions
          politiques, origine ethnique, religion, orientation) hors des cas strictement prévus
          par la loi. Aucune donnée bancaire n&apos;est stockée (le paiement est délégué à un
          prestataire certifié). Aucune donnée n&apos;est revendue à un tiers.
        </p>
      </SectionLegale>

      <SectionLegale titre="3. Finalités">
        <p>Les données collectées sont traitées pour les finalités suivantes :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Fourniture du service</strong> : gestion des QR codes, modules, signalements, retours, litiges et requêtes (par secteur).</li>
          <li><strong>Suivi &amp; pilotage</strong> : tableau de bord Établissement, wallboard, indicateurs, rapports Coach IA.</li>
          <li><strong>Notifications</strong> : alertes SMS/WhatsApp/email à l&apos;Établissement (réclamation, incident, litige), notifications aux parents pour le check-in scolaire, annonces municipales.</li>
          <li><strong>Facturation &amp; gestion des abonnements</strong> : émission des factures, suivi des paiements, gestion des formules Standard/Premium.</li>
          <li><strong>Sécurité &amp; prévention d&apos;abus</strong> : authentification OTP, journalisation des accès, détection des usages frauduleux.</li>
          <li><strong>Obligations légales</strong> : conservation des pièces comptables et factures, transmission à une autorité compétente en cas de réquisition ou de SOS citoyen.</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="4. Base légale">
        <p>
          Chaque traitement s&apos;appuie sur l&apos;une des bases légales suivantes, conformément
          à l&apos;article 9 de la Loi sénégalaise n°2008-12 et à l&apos;article 6 du RGPD :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Consentement</strong> : pour la collecte de photographies, préférences VIP, commentaires signés et pour les notifications push/WhatsApp (opt-in explicite).</li>
          <li><strong>Exécution du contrat</strong> : fourniture des services souscrits par l&apos;Établissement, gestion du compte, suivi des signalements et litiges.</li>
          <li><strong>Obligation légale</strong> : conservation des documents comptables et factures (10 ans), transmission d&apos;un SOS citoyen aux autorités compétentes.</li>
          <li><strong>Intérêt légitime</strong> : sécurité de la Plateforme, prévention des abus (OTP, journalisation), statistiques agrégées anonymisées, récapitulatifs périodiques (désactivables).</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="5. Durée de conservation">
        <p>Les données sont conservées selon les durées suivantes, par type :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Compte Établissement</strong> : durée de la relation contractuelle, puis 12 mois après résiliation (avant effacement définitif).</li>
          <li><strong>Retours et signalements</strong> (Ville, Commerce, Airport) : 24 mois glissants, puis anonymisation ou suppression.</li>
          <li><strong>Litiges bagages</strong> (Airline) : 36 mois à compter de la clôture du litige (délai de prescription applicable), puis suppression.</li>
          <li><strong>Profils clients VIP</strong> : 24 mois après la dernière visite, puis anonymisation des préférences.</li>
          <li><strong>SMS OTP</strong> (Ville, Airline) : code conservé 24 heures, journal des OTP 90 jours, puis suppression.</li>
          <li><strong>Sessions</strong> : 30 jours après la dernière connexion (cookie <code className="rounded bg-muted px-1 py-0.5 text-xs">fp_session</code>).</li>
          <li><strong>Documents de facturation</strong> : 10 ans (obligation comptable OHADA).</li>
          <li><strong>SOS citoyen transmis</strong> : durée nécessaire au traitement par l&apos;autorité destinataire, selon sa propre réglementation.</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="6. Destinataires">
        <p>
          Les données collectées sont accessibles, dans la limite de leur attributions, aux
          destinataires suivants :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>L&apos;Établissement abonné</strong> (mairie, opérateur aéroport, salon VIP, commerce, compagnie aérienne) : pour la gestion des signalements, retours et litiges le concernant.</li>
          <li><strong>Prestataires techniques</strong> : hébergement cloud, prestataire SMS, prestataire email, prestataire de paiement (chacun agit en qualité de sous-traitant et n&apos;accède aux données que dans la mesure nécessaire à sa prestation).</li>
          <li><strong>Autorités compétentes</strong> : Police, Gendarmerie ou Pompiers en cas de SOS citoyen le nécessitant ; administration fiscale ou judiciaire en cas de réquisition légale.</li>
          <li><strong>Personnel FeedVoice</strong> : accès strictement limité au nécessaire pour l&apos;exploitation et le support, sur habilitation nominative et tracée.</li>
        </ul>
        <p>
          Les données ne sont jamais cédées ni vendues à un tiers à des fins commerciales.
        </p>
      </SectionLegale>

      <SectionLegale titre="7. Transferts hors Sénégal">
        <p>
          La Plateforme est principalement hébergée sur une infrastructure cloud dont les centres
          de données peuvent être situés hors du Sénégal (notamment pour des raisons de
          performance et de redondance). Dans ce cas, FeedVoice s&apos;assure que le transfert
          est encadré par des garanties appropriées : clauses contractuelles types, décision
          d&apos;adéquation ou, à défaut, garanties spécifiques au prestataire.
        </p>
        <p>
          Les prestataires techniques susceptibles d&apos;accéder aux données à des fins
          d&apos;exploitation (hébergement, SMS, email, paiement) sont sélectionnés en fonction
          de leur niveau de sécurité et de conformité. La liste détaillée est publiée sur la{" "}
          <a className="text-primary underline underline-offset-2" href="/rgpd">page RGPD par secteur</a>.
        </p>
      </SectionLegale>

      <SectionLegale titre="8. Droits des personnes">
        <p>
          Conformément à la Loi sénégalaise n°2008-12 (articles 40 à 45) et au RGPD (articles 15
          à 22), toute personne concernée dispose des droits suivants sur ses données :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Droit d&apos;accès</strong> : obtenir copie des données la concernant.</li>
          <li><strong>Droit de rectification</strong> : corriger des données inexactes ou incomplètes.</li>
          <li><strong>Droit à l&apos;effacement</strong> (« droit à l&apos;oubli ») : demander la suppression de ses données, sous réserve des obligations légales de conservation.</li>
          <li><strong>Droit d&apos;opposition</strong> : s&apos;opposer à un traitement fondé sur l&apos;intérêt légitime ou le consentement.</li>
          <li><strong>Droit à la portabilité</strong> : recevoir ses données dans un format structuré et réutilisable.</li>
          <li><strong>Droit à la limitation</strong> : demander la suspension temporaire d&apos;un traitement.</li>
        </ul>
        <p>
          Pour exercer ces droits, vous pouvez adresser votre demande à{" "}
          <a className="text-primary underline underline-offset-2" href="mailto:dpo@feedvoice.sn">dpo@feedvoice.sn</a>{" "}
          en précisant le secteur et l&apos;Établissement concernés. Une réponse vous sera apportée
          dans un délai d&apos;<strong>un (1) mois</strong>, prolongeable de deux (2) mois en cas
          de complexité, avec information de ce délai prolongé.
        </p>
        <p>
          Vous pouvez à tout moment introduire une réclamation auprès de la{" "}
          <strong>Commission de protection des données personnelles (CDP) du Sénégal</strong>,
          ou, pour les Utilisateurs ressortissants de l&apos;Union européenne, auprès de
          l&apos;autorité de contrôle de votre État membre.
        </p>
      </SectionLegale>

      <SectionLegale titre="9. Sécurité">
        <p>
          FeedVoice met en œuvre les mesures techniques et organisationnelles appropriées pour
          assurer la sécurité des données traitées :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Chiffrement</strong> des données sensibles au repos (AES-GCM) et des communications en transit (HTTPS/TLS).</li>
          <li><strong>Mots de passe hachés</strong> (bcrypt), <strong>sessions révocables</strong> stockées en base, cookies <code className="rounded bg-muted px-1 py-0.5 text-xs">httpOnly</code> et <code className="rounded bg-muted px-1 py-0.5 text-xs">Secure</code>.</li>
          <li><strong>Authentification OTP</strong> par SMS pour les Usagers (Ville, Airline) et codes PIN pour les staffs (Airport, VIP).</li>
          <li><strong>Habilitation minimale</strong> : accès aux données limité au strict nécessaire, sur habilitation nominative et tracée.</li>
          <li><strong>Audits &amp; journalisation</strong> : journal des accès et des actions sensibles, revues périodiques de sécurité.</li>
          <li><strong>Procédure de violation</strong> : en cas de breach avéré, notification à la CDP et aux personnes concernées dans les délais légaux (72 heures pour le RGPD).</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="10. Cookies">
        <p>
          La Plateforme utilise des cookies et technologies assimilées (localStorage) uniquement
          pour des finalités techniques strictement nécessaires (session d&apos;authentification,
          préférences d&apos;interface). Aucun cookie publicitaire ni traceur de mesure
          d&apos;audience tiers n&apos;est déposé. Le détail complet est décrit sur notre{" "}
          <a className="text-primary underline underline-offset-2" href="/cookies">page Politique Cookies</a>.
        </p>
      </SectionLegale>

      <SectionLegale titre="11. Contact">
        <p>Pour toute question relative à cette Politique de confidentialité :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Délégué à la Protection des Données (DPO) : <a className="text-primary underline underline-offset-2" href="mailto:dpo@feedvoice.sn">dpo@feedvoice.sn</a></li>
          <li>Contact général : <a className="text-primary underline underline-offset-2" href="mailto:contact@feedvoice.sn">contact@feedvoice.sn</a></li>
          <li>Adresse postale : voir nos <a className="text-primary underline underline-offset-2" href="/mentions-legales">mentions légales</a>.</li>
        </ul>
      </SectionLegale>
    </LegalLayout>
  )
}
