export const dynamic = "force-dynamic"

// ============================================================
// FeedVoice - Page RGPD par secteur (multi-secteur)
// Route réelle : GET /rgpd
// Droit applicable : Loi sénégalaise n°2008-12 (CDP) + RGPD UE
// pour les utilisateurs ressortissants de l'Union européenne.
// ============================================================

import type { Metadata } from "next"
import { LegalLayout, SectionLegale } from "@/components/feedbackpro/legal-layout"

export const metadata: Metadata = {
  title: "RGPD par secteur — FeedVoice",
  description:
    "Règles de protection des données par secteur d'activité : Ville Connectée, Airport, VIP Lounge, Commerce, Airline. Droits, sous-traitants et procédure de notification de violation.",
}

export default function RgpdPage() {
  return (
    <LegalLayout
      titre="RGPD & règles par secteur"
      description="FeedVoice applique la Loi sénégalaise n°2008-12 du 22 janvier 2008 sur la protection des données personnelles à l'ensemble de ses Utilisateurs, ainsi que le Règlement Général sur la Protection des Données (RGPD - UE 2016/679) à ses Utilisateurs ressortissants de l'Union européenne. Cette page détaille, par secteur, les données collectées, finalités, durées de conservation et mesures de sécurité spécifiques."
      dateMiseAJour="1er février 2026"
      pageActive="/rgpd"
    >
      <SectionLegale titre="1. Introduction & cadre légal">
        <p>
          En tant que plateforme éditée depuis Dakar (Sénégal) et susceptible d&apos;être utilisée
          par des Usagers situés hors du Sénégal, FeedVoice applique une double conformité :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Loi sénégalaise n°2008-12</strong> du 22 janvier 2008 sur la protection des
            données à caractère personnel, sous le contrôle de la{" "}
            <strong>Commission de protection des données personnelles (CDP)</strong> du Sénégal ;
          </li>
          <li>
            <strong>RGPD (Règlement UE 2016/679)</strong> pour les Utilisateurs ressortissants
            d&apos;un État membre de l&apos;Union européenne, sous le contrôle de l&apos;autorité
            compétente de leur État.
          </li>
        </ul>
        <p>
          Le détail des données collectées et de leurs finalités est consultable dans notre{" "}
          <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>.
          La présente page expose les règles <strong>spécifiques à chaque secteur</strong> couvert
          par FeedVoice (Ville Connectée, Airport, VIP Lounge, Commerce, Airline).
        </p>
        <p>
          FeedVoice applique, transversalement à tous les secteurs, les principes suivants :
          <strong> minimisation</strong> (collecte strictement nécessaire),{" "}
          <strong>anonymisation par défaut</strong> pour les retours Usager,{" "}
          <strong>chiffrement au repos</strong> (AES-GCM) des commentaires libres et données
          sensibles éventuelles, <strong>pas de revente</strong> de données à un tiers.
        </p>
      </SectionLegale>

      {/* ============================================================
          VILLE CONNECTÉE
          ============================================================ */}
      <SectionLegale titre="2. Ville Connectée (citoyens & mairies)">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Données collectées</strong> : numéro de téléphone citoyen (OTP), signalements (description, photo facultative, position GPS, catégorie), check-in scolaire (numéro parent, école, horodatage), annonces municipales.</li>
          <li><strong>Finalité</strong> : permettre au citoyen de signaler un problème, d&apos;être informé et de recevoir une réponse ; permettre à la mairie de piloter et traiter les signalements.</li>
          <li><strong>Durée de conservation</strong> : 24 mois glissants pour les signalements, puis anonymisation ; OTP conservés 90 jours ; check-in scolaire 12 mois ; annonces 6 mois après diffusion.</li>
          <li><strong>Mesures de sécurité spécifiques</strong> :
            <ul className="list-[circle] space-y-1 pl-5">
              <li><strong>authentification OTP</strong> par SMS avant tout signalement, pour limiter les usages abusifs ;</li>
              <li><strong>masquage GPS</strong> optionnel : le citoyen peut refiner la précision de la position transmise (zone plutôt que coordonnées exactes) ;</li>
              <li><strong>transmission du SOS</strong> aux autorités (Police, Pompiers) chiffrée et tracée, uniquement en cas d&apos;urgence explicite ;</li>
              <li><strong>opt-in explicite</strong> pour les notifications push et annonces municipales.</li>
            </ul>
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          AIRPORT
          ============================================================ */}
      <SectionLegale titre="3. Airport (supervision aéroportuaire)">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Données collectées</strong> : signalements staff/voyageurs (description, photo facultative, position GPS par zone aéroportuaire), comptes staff (identifiant, code PIN, zone d&apos;affectation, historique de prise en charge), indicateurs opérationnels agrégés.</li>
          <li><strong>Finalité</strong> : supervision en temps réel des incidents aéroportuaires, prise en charge par les équipes terrain (PWA staff), pilotage des SLA par zone.</li>
          <li><strong>Durée de conservation</strong> : 24 mois glissants pour les signalements, puis anonymisation ; comptes staff : durée du contrat de l&apos;agent + 6 mois ; journaux de prise en charge 12 mois.</li>
          <li><strong>Mesures de sécurité spécifiques</strong> :
            <ul className="list-[circle] space-y-1 pl-5">
              <li><strong>codes PIN individuels</strong> par staff, rotation périodique imposée ;</li>
              <li><strong>zones sensibles</strong> (sûreté, zone de contrôle) : photographie <strong>désactivée</strong> par défaut, signalements restreints à la description textuelle ;</li>
              <li><strong>tracabilité</strong> complète des prises en charge et résolutions (qui, quand, quelle action) ;</li>
              <li><strong>accès wallboard</strong> en lecture seule pour les écrans publics, sans donnée nominative.</li>
            </ul>
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          VIP LOUNGE
          ============================================================ */}
      <SectionLegale titre="4. VIP Lounge (service premium)">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Données collectées</strong> : profil client (nom facultatif, préférences alimentaires et de confort, notes internes), reconnaissance à l&apos;entrée (identifiant de visite, horodatage), historique des requêtes et commandes (service silencieux).</li>
          <li><strong>Finalité</strong> : offrir un service personnalisé et silencieux, mémoriser les préférences client (avec son consentement), piloter l&apos;activité du salon.</li>
          <li><strong>Durée de conservation</strong> : 24 mois après la dernière visite, puis anonymisation des préférences ; notes internes 12 mois ; historique commandes 24 mois.</li>
          <li><strong>Mesures de sécurité spécifiques</strong> :
            <ul className="list-[circle] space-y-1 pl-5">
              <li><strong>consentement explicite</strong> requis pour la création d&apos;un profil client ; refus possible sans incidence sur l&apos;accès au salon ;</li>
              <li><strong>chiffrement AES-GCM</strong> des notes internes et préférences ;</li>
              <li><strong>accès limité</strong> au personnel du salon habilité, sur trace ;</li>
              <li><strong>droit à l&apos;oubli</strong> exerçable sur demande du client ou à l&apos;expiration du délai de 24 mois.</li>
            </ul>
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          COMMERCE
          ============================================================ */}
      <SectionLegale titre="5. Commerce (retours clients & Coach IA)">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Données collectées</strong> : retours clients (note 1-5, tags, commentaire libre facultatif, anonyme ou signé), compte Établissement (raison sociale, adresse, email, logo), statistiques agrégées.</li>
          <li><strong>Finalité</strong> : collecter des retours de qualité, générer des rapports et recommandations via le Coach IA, alerter l&apos;Établissement en cas de réclamation.</li>
          <li><strong>Durée de conservation</strong> : 24 mois glissants pour les retours, puis anonymisation ; compte Établissement 12 mois après résiliation ; documents de facturation 10 ans (obligation comptable OHADA).</li>
          <li><strong>Mesures de sécurité spécifiques</strong> :
            <ul className="list-[circle] space-y-1 pl-5">
              <li><strong>anonymisation par défaut</strong> : le client peut laisser un retour sans nom ni email ;</li>
              <li><strong>chiffrement AES-GCM</strong> des commentaires libres ;</li>
              <li><strong>Coach IA</strong> : fournit une aide à la décision, ne produit pas de jugement opposable sur le personnel ; l&apos;Établissement reste seul responsable des décisions managériales ;</li>
              <li><strong>alertes réclamation</strong> (SMS/WhatsApp) activables et désactivables par l&apos;Établissement.</li>
            </ul>
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          AIRLINE
          ============================================================ */}
      <SectionLegale titre="6. Airline (litiges bagages)">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Données collectées</strong> : numéro de vol, numéro de plaque bagage (tag), description du litige (perte, retard, dégradation), coordonnées du passager (nom, téléphone, email), pièces jointes facultatives (photos du bagage ou du reçu).</li>
          <li><strong>Finalité</strong> : ouvrir, suivre et résoudre un litige bagage, avec escalade automatique selon les SLA définis par la compagnie.</li>
          <li><strong>Durée de conservation</strong> : 36 mois à compter de la clôture du litige (délai de prescription applicable), puis suppression ; OTP passager 24 heures ; journaux d&apos;escalade 12 mois.</li>
          <li><strong>Mesures de sécurité spécifiques</strong> :
            <ul className="list-[circle] space-y-1 pl-5">
              <li><strong>authentification OTP</strong> par SMS du passager déclarant ;</li>
              <li><strong>chiffrement AES-GCM</strong> des pièces jointes et descriptions libres ;</li>
              <li><strong>accès compartimenté</strong> : chaque compagnie ne voit que ses propres litiges ;</li>
              <li><strong>tracabilité</strong> complète des escalades et communications avec le passager.</li>
            </ul>
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          DROITS
          ============================================================ */}
      <SectionLegale titre="7. Exercice de vos droits">
        <p>
          Conformément à la Loi sénégalaise n°2008-12 et au RGPD, vous disposez d&apos;un droit
          d&apos;<strong>accès</strong>, de <strong>rectification</strong>, d&apos;<strong>effacement</strong>,
          de <strong>limitation</strong>, de <strong>portabilité</strong> et d&apos;<strong>opposition</strong>.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Par email</strong> : adressez votre demande à{" "}
            <a className="text-primary underline underline-offset-2" href="mailto:dpo@feedvoice.sn">dpo@feedvoice.sn</a>,
            en précisant le secteur et l&apos;Établissement concernés.
          </li>
          <li>
            <strong>Délai de réponse</strong> : un (1) mois, prolongeable de deux (2) mois en cas
            de complexité, avec information préalable de ce délai prolongé.
          </li>
          <li>
            <strong>Vérification d&apos;identité</strong> : afin de protéger vos données,
            FeedVoice peut vous demander une preuve d&apos;identité avant de traiter votre demande.
          </li>
          <li>
            <strong>Réclamation</strong> : vous pouvez introduire une réclamation auprès de la{" "}
            <strong>CDP du Sénégal</strong> ou, pour les Usagers de l&apos;Union européenne, auprès
            de l&apos;autorité de contrôle de votre État membre.
          </li>
        </ul>
      </SectionLegale>

      {/* ============================================================
          SOUS-TRAITANTS
          ============================================================ */}
      <SectionLegale titre="8. Sous-traitants">
        <p>
          FeedVoice recourt aux sous-traitants techniques suivants, chacun agissant dans la limite
          de sa prestation et sous des engagements contractuels de confidentialité et de sécurité :
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-140 border-collapse text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Prestataire</th>
                <th className="py-2 pr-4 font-medium">Prestation</th>
                <th className="py-2 pr-4 font-medium">Localisation</th>
                <th className="py-2 font-medium">Garanties</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-2 pr-4 font-medium">Hébergeur cloud</td>
                <td className="py-2 pr-4">Hébergement de la Plateforme, sauvegardes</td>
                <td className="py-2 pr-4">Multi-régions (dont UE)</td>
                <td className="py-2">ISO 27001, DPA signé, chiffrement au repos</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4 font-medium">Passerelle SMS</td>
                <td className="py-2 pr-4">Envoi des OTP, alertes réclamation, SOS</td>
                <td className="py-2 pr-4">Sénégal / UE</td>
                <td className="py-2">DPA signé, pas de revente de données</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4 font-medium">Prestataire email</td>
                <td className="py-2 pr-4">Emails transactionnels, récapitulatifs</td>
                <td className="py-2 pr-4">UE</td>
                <td className="py-2">RGPD-compliant, DPA signé</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4 font-medium">Prestataire de paiement</td>
                <td className="py-2 pr-4">Encaissement des abonnements Premium</td>
                <td className="py-2 pr-4">Selon pays</td>
                <td className="py-2">PCI-DSS, aucun numéro de carte stocké par FeedVoice</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium">Prestataire push / WhatsApp</td>
                <td className="py-2 pr-4">Notifications aux Usagers (opt-in)</td>
                <td className="py-2 pr-4">Multi-régions</td>
                <td className="py-2">Opt-in explicite, DPA signé</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Tout nouveau sous-traitant fera l&apos;objet d&apos;une mise à jour de la présente liste.
          En cas de transfert hors du Sénégal, FeedVoice s&apos;assure de l&apos;existence de
          garanties appropriées (clauses contractuelles types, décision d&apos;adéquation).
        </p>
      </SectionLegale>

      {/* ============================================================
          NOTIFICATION DE VIOLATION
          ============================================================ */}
      <SectionLegale titre="9. Notification de violation de données">
        <p>
          En cas de <strong>violation de données à caractère personnel</strong> (perte,
          divulgation, accès non autorisé), FeedVoice applique la procédure suivante :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Détection &amp; qualification</strong> : le incident est consigné dans un registre interne, évalué par le DPO et classé selon sa gravité (risque pour les droits et libertés des personnes concernées).</li>
          <li><strong>Notification à l&apos;autorité</strong> : en cas de risque pour les personnes, la CDP du Sénégal est notifiée sans tarder et, pour les Utilisateurs de l&apos;Union européenne, l&apos;autorité compétente est notifiée dans un délai de <strong>72 heures</strong> après la prise de connaissance de la violation, conformément à l&apos;article 33 du RGPD.</li>
          <li><strong>Information des personnes concernées</strong> : lorsque la violation présente un risque élevé pour leurs droits et libertés, FeedVoice les informe sans tarder (article 34 du RGPD), en décrivant la nature de la violation, les mesures prises et les précautions recommandées.</li>
          <li><strong>Mesures correctives</strong> : clôture de la faille, renforcement des contrôles, audit post-incident et, le cas échéant, réinitialisation des identifiants concernés.</li>
          <li><strong>Registre des violations</strong> : toute violation est documentée et conservée pour permettre le contrôle de l&apos;autorité compétente.</li>
        </ul>
      </SectionLegale>
    </LegalLayout>
  )
}
