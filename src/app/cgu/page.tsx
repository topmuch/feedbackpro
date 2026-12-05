export const dynamic = "force-dynamic"

// ============================================================
// FeedVoice - Page légale : Conditions Générales d'Utilisation
// Route réelle : GET /cgu
// Multi-secteur · Droit sénégalais (OHADA + Acte Uniforme sur le
// Commerce Électronique) · Tarification FCFA.
// ============================================================

import type { Metadata } from "next"
import { LegalLayout, SectionLegale } from "@/components/feedbackpro/legal-layout"

export const metadata: Metadata = {
  title: "Conditions Générales d'Utilisation — FeedVoice",
  description:
    "Conditions générales d'utilisation de la plateforme multi-secteur FeedVoice : compte, abonnements, services par secteur (Ville Connectée, Airport, VIP Lounge, Commerce, Airline), engagements, propriété intellectuelle, résiliation et droit applicable.",
}

export default function CguPage() {
  return (
    <LegalLayout
      titre="Conditions Générales d'Utilisation"
      description="Les présentes Conditions Générales d'Utilisation (ci-après « CGU ») encadrent l'accès et l'utilisation de la plateforme FeedVoice par les Établissements abonnés et leurs Usagers, pour l'ensemble des secteurs couverts par la Plateforme."
      dateMiseAJour="1er février 2026"
      pageActive="/cgu"
    >
      <SectionLegale titre="1. Objet">
        <p>
          <strong>FeedVoice</strong> (ci-après « la Plateforme ») est une plateforme SaaS
          multi-secteur éditée depuis Dakar (Sénégal) qui permet à tout type d&apos;Établissement
          — mairie, aéroport, salon VIP, commerce (restaurant, hôtel, boutique), compagnie
          aérienne — de déployer des <strong>QR codes contextuels</strong> afin de collecter des
          signalements, retours, requêtes ou litiges auprès de ses Usagers, et de les piloter
          depuis un tableau de bord unifié.
        </p>
        <p>
          La Plateforme couvre cinq (5) secteurs d&apos;activité :
          la <strong>Ville Connectée</strong> (citoyens, mairies, services publics), l&apos;<strong>Airport</strong>
          (supervision opérationnelle aéroportuaire), le <strong>VIP Lounge</strong> (service premium
          et reconnaissance client), le <strong>Commerce</strong> (retours clients et Coach IA) et l&apos;<strong>Airline</strong>
          (gestion des litiges bagages). Les présentes CGU s&apos;appliquent à l&apos;ensemble de
          ces secteurs, sous réserve des règles spécifiques décrites à l&apos;article 4.
        </p>
        <p>
          L&apos;utilisation de la Plateforme implique l&apos;acceptation pleine et entière des
          présentes CGU. Tout Utilisateur qui ne respecte pas ces conditions s&apos;expose à une
          suspension ou une résiliation de son accès, dans les conditions prévues à l&apos;article 10.
        </p>
      </SectionLegale>

      <SectionLegale titre="2. Définitions">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Plateforme</strong> : l&apos;ensemble des services logiciels FeedVoice
            accessibles via le site web, les applications mobiles et les interfaces PWA associées.
          </li>
          <li>
            <strong>Établissement</strong> : personne morale ou physique titulaire d&apos;un compte
            FeedVoice ; selon le secteur, il s&apos;agit d&apos;une mairie, d&apos;un opérateur
            aéroportuaire, d&apos;un gestionnaire de salon VIP, d&apos;un commerce (restaurant,
            hôtel, boutique) ou d&apos;une compagnie aérienne.
          </li>
          <li>
            <strong>Usager</strong> : toute personne physique qui interagit avec un QR code FeedVoice
            ou un module déployé par un Établissement — selon le secteur : un citoyen, un voyageur,
            un client, un hôte de salon, un passager.
          </li>
          <li>
            <strong>QR code</strong> : support physique ou numérique généré par la Plateforme,
            permettant à un Usager d&apos;accéder à un module contextuel (signalement, retour,
            requête, litige).
          </li>
          <li>
            <strong>Module</strong> : fonctionnalité métier accessible via QR code ou tableau de bord
            (signalement citoyen, wallboard aéroport, reconnaissance client VIP, Coach IA commerce,
            litige bagage, etc.).
          </li>
          <li>
            <strong>Compte Établissement</strong> : espace privé accessible après inscription,
            permettant à l&apos;Établissement de gérer ses QR codes, modules, équipes et données.
          </li>
          <li>
            <strong>Coach IA</strong> : service d&apos;analyse automatique des retours collectés,
            disponible pour le secteur Commerce, produisant rapports et recommandations.
          </li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="3. Accès et compte">
        <p>
          L&apos;inscription à la Plateforme est réservée aux Établissements représentés par une
          personne physique majeure disposant de la capacité juridique de contracter. La création
          d&apos;un Compte Établissement suppose la fourniture d&apos;informations exactes et
          actualisées : raison sociale, secteur d&apos;activité, adresse au Sénégal, contact
          téléphonique et adresse email valide.
        </p>
        <p>
          L&apos;inscription se fait par secteur : l&apos;Établissement choisit, lors de la création
          du compte, le ou les secteurs qui le concernent (Ville Connectée, Airport, VIP Lounge,
          Commerce, Airline). L&apos;activation d&apos;un secteur supplémentaire s&apos;effectue
          depuis le tableau de bord et peut nécessiter un abonnement Premium distinct.
        </p>
        <p>
          Le titulaire du Compte Établissement est responsable de la confidentialité de ses
          identifiants (mot de passe, code PIN staff, clés d&apos;API) et de l&apos;exactitude des
          informations fournies. Toute activité réalisée depuis son compte est réputée effectuée
          par lui ou sous sa responsabilité. Il s&apos;engage à notifier sans délai FeedVoice de
          toute utilisation frauduleuse de son compte.
        </p>
        <p>
          Les Usagers qui scannent un QR code utilisent la Plateforme sans création de compte,
          dans la limite des modules accessibles au public. Certaines fonctionnalités
          (signalements citoyens, suivi de litige bagage) peuvent exiger une authentification par
          OTP SMS afin de prévenir les usages abusifs ; le numéro de téléphone est alors traité
          conformément à la <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>.
        </p>
      </SectionLegale>

      <SectionLegale titre="4. Services par secteur">
        <p>
          FeedVoice propose des modules spécifiques à chaque secteur. L&apos;Établissement
          souscrit au(x) secteur(s) pertinent(s) pour son activité ; les modules non couverts par
          son abonnement ne sont pas accessibles.
        </p>

        <p className="font-medium text-foreground">4.1. Ville Connectée (citoyens &amp; mairies)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Plaques QR citoyennes</strong> : génération de QR codes à apposer dans les quartiers, marchés, écoles, arrêts de transport, permettant aux citoyens de contacter la mairie ou de laisser un retour.</li>
          <li><strong>Signalements</strong> : collecte de signalements (éclairage, voirie, propreté, insalubrité) avec photo, position GPS et description.</li>
          <li><strong>SOS citoyen</strong> : bouton d&apos;alerte prioritaire pouvant être transmis aux autorités compétentes (Police, Pompiers, services techniques) le cas échéant.</li>
          <li><strong>Check-in scolaire</strong> : notification aux parents lors du scan d&apos;un QR code à l&apos;entrée de l&apos;école.</li>
          <li><strong>Annonces &amp; informations</strong> : diffusion d&apos;annonces municipales aux citoyens ayant scanné une plaque.</li>
        </ul>

        <p className="font-medium text-foreground">4.2. Airport (supervision aéroportuaire)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Wallboard opérationnel</strong> : affichage temps réel des incidents, alertes et indicateurs de qualité sur écrans dédiés.</li>
          <li><strong>PWA staff</strong> : application mobile légère permettant aux agents de prendre en charge et résoudre les incidents directement sur le terrain.</li>
          <li><strong>Supervision temps réel</strong> : suivi des temps de prise en charge, des SLA par zone et des performances par équipe.</li>
          <li><strong>QR zones</strong> : QR codes par zone aéroportuaire permettant aux voyageurs de signaler un incident ou une demande d&apos;assistance.</li>
        </ul>

        <p className="font-medium text-foreground">4.3. VIP Lounge (service premium)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Reconnaissance client</strong> : identification à l&apos;entrée du salon via QR code ou recherche, permettant un accueil personnalisé.</li>
          <li><strong>Service silencieux</strong> : prise de commande et requêtes via tablette ou QR code, sans interruption de l&apos;hôte.</li>
          <li><strong>Notes &amp; préférences</strong> : mémorisation des préférences client (alimentaires, confort) dans le respect du droit à l&apos;oubli.</li>
          <li><strong>Pilotage salon</strong> : wallboard salon pour suivi de l&apos;affluence, des tables, des douches et des incidents.</li>
        </ul>

        <p className="font-medium text-foreground">4.4. Commerce (retours clients &amp; Coach IA)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>QR codes par zone</strong> : déployés en salle, à l&apos;accueil, aux toilettes, permettant aux clients de laisser un retour anonyme ou signé.</li>
          <li><strong>Coach IA</strong> : analyse automatique des retours, génération de rapports périodiques, priorités du jour et recommandations.</li>
          <li><strong>Alertes réclamation</strong> : notification SMS/WhatsApp à l&apos;Établissement en cas de retour très négatif.</li>
          <li><strong>Statistiques &amp; leaderboard</strong> : indicateurs de satisfaction et classement interne des équipes.</li>
        </ul>

        <p className="font-medium text-foreground">4.5. Airline (litiges bagages)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Ouverture de litige</strong> : QR code permettant à un passager de déclarer un litige bagage (perte, retard, dégradation).</li>
          <li><strong>Suivi &amp; escalade</strong> : pilotage du litige jusqu&apos;à résolution, avec escalade automatique selon les SLA définis par la compagnie.</li>
          <li><strong>Numéro de vol &amp; plaque bagage</strong> : collecte structurée des informations nécessaires au traitement.</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="5. Abonnements et tarifs">
        <p>
          La Plateforme propose deux (2) formules d&apos;abonnement par secteur, facturées en
          Francs CFA (FCFA) et dues mensuellement. Les tarifs en vigueur sont les suivants :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Standard</strong> — <strong>gratuit</strong>, sans engagement : accès aux
            fonctionnalités de base du secteur choisi, QR codes limités, retours/signalements
            plafonnés par mois, pas de rapport Coach IA.
          </li>
          <li>
            <strong>Premium</strong> — <strong>10 000 FCFA / mois</strong> par secteur, sans
            engagement : QR codes illimités, retours/signalements illimités, rapports Coach IA
            (secteur Commerce), wallboard complet, PWA staff (secteur Airport), escalade et SLA
            avancés, support prioritaire.
          </li>
        </ul>
        <p>
          Les abonnements Premium sont facturés mensuellement, à terme à échoir, via le
          prestataire de paiement intégré à la Plateforme. Aucune donnée bancaire n&apos;est
          stockée par FeedVoice (voir <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>).
          Le changement de formule est effectif immédiatement ; un prorata est calculé
          automatiquement en cas de passage du Standard au Premium en cours de mois.
        </p>
        <p>
          L&apos;Établissement peut résilier son abonnement Premium à tout moment depuis son
          tableau de bord, sans frais ni préavis. La résiliation prend effet à la fin de la
          période en cours ; aucune reconduction tacite n&apos;a lieu.
        </p>
      </SectionLegale>

      <SectionLegale titre="6. Engagements de l'Établissement">
        <p>L&apos;Établissement s&apos;engage à :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>utiliser la Plateforme conformément à sa destination et au droit sénégalais applicable ;</li>
          <li>ne pas collecter, saisir ni exposer de données sensibles (santé, opinions, origine, religion) via les QR codes ou modules ;</li>
          <li>respecter les droits de ses Usagers (citoyens, voyageurs, clients, passagers) et notamment leur droit à l&apos;information et à l&apos;effacement ;</li>
          <li>
            <strong>ne pas discriminer</strong> un Usager sur la base des retours collectés (les
            données de retour ne peuvent servir à pénaliser un client, un employé ou un citoyen
            au-delà des finalités déclarées) ;
          </li>
          <li>ne pas tenter de contourner les limites de son abonnement, d&apos;accéder aux comptes d&apos;autres Établissements, ni d&apos;extraire massivement les données de la Plateforme ;</li>
          <li>garantir la licéité des contenus qu&apos;il publie (annonces municipales, informations salon, etc.) et disposer des droits nécessaires sur les logos et visuels fournis.</li>
        </ul>
        <p>
          En cas de manquement, FeedVoice peut, après notification par email et sauf urgence,
          suspendre le compte concerné. La suspension est levée dès régularisation. En cas de
          manquement grave, de fraude ou de récidive, FeedVoice peut résilier le compte
          immédiatement, sans préjudice des dommages et intérêts qui pourraient être réclamés.
        </p>
      </SectionLegale>

      <SectionLegale titre="7. Données et confidentialité">
        <p>
          FeedVoice traite des données à caractère personnel dans le cadre de la fourniture de ses
          services. Le détail des données collectées par secteur, des finalités, des bases légales,
          des durées de conservation et des destinataires est décrit dans la{" "}
          <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>,
          et les règles spécifiques par secteur dans la{" "}
          <a className="text-primary underline underline-offset-2" href="/rgpd">page RGPD par secteur</a>.
        </p>
        <p>
          FeedVoice applique le principe de minimisation : seules les données strictement
          nécessaires à la fourniture du service sont collectées. Les commentaires libres et
          données sensibles éventuelles sont chiffrés au repos (AES-GCM). Aucune donnée n&apos;est
          revendue à un tiers.
        </p>
      </SectionLegale>

      <SectionLegale titre="8. Responsabilité et force majeure">
        <p>
          FeedVoice met la Plateforme à disposition avec diligence, mais ne saurait garantir une
          disponibilité ininterrompue (opérations de maintenance, mises à jour, incidents
          techniques). FeedVoice ne saurait être tenue responsable des contenus saisis par les
          Usagers ou les Établissements, ni des décisions prises sur la base des statistiques ou
          des rapports du Coach IA, qui constituent une aide à la décision et non un avis
          juridique.
        </p>
        <p>
          La responsabilité de FeedVoice est plafonnée au montant des sommes effectivement
          versées par l&apos;Établissement au cours des douze (12) mois précédant le fait
          générateur, sauf en cas de faute lourde, de dol ou de violation du droit applicable.
        </p>
        <p>
          Aucune des parties ne sera responsable des manquements résultant d&apos;un cas de force
          majeure tel que défini par la jurisprudence sénégalaise et l&apos;Acte Uniforme OHADA
          relatif au droit des obligations.
        </p>
      </SectionLegale>

      <SectionLegale titre="9. Propriété intellectuelle">
        <p>
          La Plateforme, ses modules, la marque <strong>FeedVoice</strong>, ses logos, ses
          interfaces, son code source et ses contenus éditoriaux sont la propriété exclusive de
          FeedVoice et sont protégés par le Code de la propriété intellectuelle du Sénégal et les
          conventions internationales applicables.
        </p>
        <p>
          L&apos;Établissement dispose, pour la durée de son abonnement, d&apos;un droit
          d&apos;usage non exclusif, non transmissible, sur la Plateforme et sur les QR codes
          générés depuis son compte. Les contenus fournis par l&apos;Établissement (logos,
          annonces, informations) restent sa propriété ; il concède à FeedVoice une licence
          non exclusive d&apos;hébergement et d&apos;affichage le temps de l&apos;abonnement.
        </p>
        <p>
          Toute reproduction, représentation, modification ou exploitation de la Plateforme ou de
          ses éléments hors du cadre prévu par les présentes CGU est interdite et engage la
          responsabilité de son auteur.
        </p>
      </SectionLegale>

      <SectionLegale titre="10. Résiliation et effacement">
        <p>
          L&apos;Établissement peut supprimer son Compte Établissement à tout moment depuis la
          rubrique « Paramètres » de son tableau de bord. La suppression entraîne l&apos;effacement
          des données associées (compte, QR codes, configurations, retours, signalements) dans les
          délais décrits en <a className="text-primary underline underline-offset-2" href="/confidentialite">Politique de confidentialité</a>,
          sous réserve des obligations légales de conservation (factures, documents comptables).
        </p>
        <p>
          FeedVoice peut résilier le compte en cas de manquement grave de l&apos;Établissement,
          après notification par email et sauf urgence, avec un délai de mise en conformité de
          quinze (15) jours. À l&apos;expiration de ce délai sans régularisation, la résiliation
          est effective et les données sont traitées comme indiqué ci-dessus.
        </p>
      </SectionLegale>

      <SectionLegale titre="11. Droit applicable et juridiction compétente">
        <p>
          Les présentes CGU sont régies par le <strong>droit sénégalais</strong>, et notamment :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>l&apos;<strong>Acte Uniforme OHADA</strong> relatif au droit des obligations ;</li>
          <li>l&apos;<strong>Acte Uniforme OHADA</strong> relatif au droit commercial général ;</li>
          <li>l&apos;<strong>Acte Uniforme OHADA</strong> sur le <strong>Commerce Électronique</strong> ;</li>
          <li>la <strong>Loi n°2008-12</strong> du 22 janvier 2008 sur la protection des données à caractère personnel au Sénégal ;</li>
          <li>le Code des obligations civiles et commerciales du Sénégal.</li>
        </ul>
        <p>
          Tout litige relatif à l&apos;interprétation ou à l&apos;exécution des présentes CGU fera,
          à défaut de résolution amiable, l&apos;objet d&apos;une procédure devant les
          <strong> juridictions compétentes de Dakar</strong>. Pour les Utilisateurs ressortissants
          d&apos;un État membre de l&apos;Union européenne, le Règlement Général sur la Protection
          des Données (RGPD - UE 2016/679) s&apos;applique pour tout ce qui concerne le traitement
          des données personnelles, conformément à notre <a className="text-primary underline underline-offset-2" href="/rgpd">page RGPD par secteur</a>.
        </p>
      </SectionLegale>

      <SectionLegale titre="12. Contact">
        <p>
          Pour toute question relative aux présentes CGU, à l&apos;utilisation de la Plateforme ou
          à votre compte, vous pouvez contacter FeedVoice à l&apos;adresse suivante :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Email : <a className="text-primary underline underline-offset-2" href="mailto:contact@feedvoice.sn">contact@feedvoice.sn</a></li>
          <li>Siège : Dakar, Sénégal (voir nos <a className="text-primary underline underline-offset-2" href="/mentions-legales">mentions légales</a>).</li>
        </ul>
      </SectionLegale>
    </LegalLayout>
  )
}
