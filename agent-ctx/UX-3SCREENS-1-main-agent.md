# Task UX-3SCREENS-1 — Refonte UX de 3 écrans du PWA hôtel

**Agent**: main agent
**Date**: 2026-12-15
**Commit**: `607ab7b` — `feat: UX Mon séjour (payer + contester + chrono) + Objets perdus (catégories + photo) + Signalement (sous-cat + urgence + photo + succès)`
**Fichiers modifiés**:
- `src/components/feedbackpro/hotel-scan-view.tsx` (3 composants réécrits)
- `src/app/api/hotel/lostfound/route.ts` (champ `photoUrl` ajouté)
- `Dockerfile` (CACHEBUST → `v57-ux-3screens`)

## Résumé des changements

### Screen 1 — MyOrdersView « Mon séjour »
- **1a. Payer à l'hôtel + Facture PDF** — 2 boutons (h-12) ajoutés dans la carte récapitulatif des dépenses :
  - « 💳 Payer à l'hôtel » → POST `/api/hotel/alerts` (type=`reception`, message=`Demande de paiement: {totalSpent} FCFA — {locRef}`) + toast « La réception a été notifiée pour votre paiement »
  - « 📄 Télécharger facture » → génère un PDF A4 via `jsPDF` (en-tête violet premium, tableau des commandes servies, total) ; fallback fenêtre d'impression si jsPDF échoue
- **1b. Tri chronologique corrigé** — `ordersByDay` utilise maintenant une clé `YYYY-MM-DD` (`d.toISOString().slice(0, 10)`) puis trie par cette clé (= tri chronologique réel). Avant : tri sur libellé français (`'lundi 1 janvier'` vs `'dimanche 31 décembre'`) → ordre alphabétique faux.
- **1c. Bouton « ⚠️ Signaler un problème »** — sur chaque carte de commande, un bouton (h-9) en bas de carte crée une demande `POST /api/hotel/requests` (type=`other`, details=`Contestation commande {orderRef}…`) + toast + voix TTS. État busy par commande (`contestBusy[orderId]`).
- **1d. Répartition des demandes par type** — dans l'onglet Demandes, carte dédiée en haut avec chips (emoji + label + compteur violet) pour chaque type présent (Ménage, Spa, Blanchisserie, Réservation, Conciergerie, Réveil, DND, Fin DND, Autre).
- **Bonus** : `MyOrdersView` reçoit maintenant la prop `location` (call site mis à jour ligne 1828) pour accéder à `locRef`, `guestName`. Couleurs turquoise `#06B6D4` remplacées par violet premium `#A855F7` partout dans cette vue pour cohérence theme.

### Screen 2 — LostItemView « Objets perdus »
Forme initiale (5 inputs: itemName, location, guestName, contact, description) entièrement remplacée par :

- **Catégories** (grille 3 cols, boutons h-16) : 📱 Électronique · 👕 Vêtement · 📄 Document · 💍 Bijou · 🔑 Clés · 👜 Sac · 📦 Autre
- **Description** — input simple h-12 (placeholder: « Chargeur iPhone blanc avec câble... »)
- **Photo upload** (optionnel) — 2 boutons :
  - « 📷 Prendre une photo » → input caché `accept="image/*" capture="environment"`
  - « 🖼️ Galerie » → input caché `accept="image/*"`
  - Upload via `POST /api/hotel/upload` (FormData, qrToken)
  - Aperçu thumbnail 24x24 avec bouton X pour retirer
- **Lieu** (boutons, pré-sélection « Chambre {ref} » si `location.loc === 'room'`) : 🛏️ Chambre {ref} · 🏊 Piscine · 🍽️ Restaurant · 🚗 Parking · 🛎️ Réception
- **Date** (boutons) : Aujourd'hui · Hier · Cette semaine
- **Submit** « 📢 Déclarer l'objet perdu » → POST `/api/hotel/lostfound` avec :
  - `itemName`: `{catLabel} — {description}`
  - `description`: `{description} (Vu {dateLabel})`
  - `location`: label du lieu sélectionné
  - `guestName`: `location.guestName`
  - `contact`: `location.guestPhone`
  - `photoUrl`: URL uploadée (si présente)
- Champs supprimés : `itemName` (input), `guestName` (input), `contact` (input), `location` (input texte), `description` (textarea). Bannière de succès passée du vert au violet premium pour cohérence.

### Screen 3 — IncidentReport « Signalement »
Réécriture complète du formulaire :

- **Type** — cartes existantes conservées (Maintenance, Propreté, Nuisance sonore, Sécurité, Autre) avec photos `incidentImageSources`
- **Sous-catégories** (grille 2 cols, boutons h-12, affichées après sélection du type, sauf `other`) :
  - maintenance : ❄️ Clim en panne · 📺 TV ne marche pas · 💧 Fuite d'eau · 🚪 Porte bloquée · 💡 Ampoule grillée · 🔧 Autre
  - cleanliness : 🚽 WC sale · 🛏️ Draps sales · 🧴 Produits manquants · 🗑️ Poubelle pleine · 🧹 Autre
  - noise : 🎵 Voisin bruyant · 🔧 Travaux · 🎉 Événement · 🔊 Autre
  - safety : 🔒 Porte ne ferme pas · 🚨 Intrusion · 📍 Sécurité personne · ⚠️ Autre
- **Niveau d'urgence** (3 boutons h-12, couleurs) : 🟢 Faible (vert) · 🟡 Moyen (orange) · 🔴 Urgent (rouge)
- **Photo upload** (optionnel) — bouton unique « 📷 Ajouter une photo » → input caché → upload → aperçu 24x24 avec bouton X
- **Description** (optionnelle si sous-catégorie sélectionnée, obligatoire si type=`other`) — textarea, label adaptatif « Description * » vs « Description (optionnel) »
- **Submit** « Envoyer le signalement » → POST `/api/hotel/incidents` avec :
  - `type`: type sélectionné
  - `description`: compilation `[Urgence: Faible/Moyenne/Élevée] · Sous-catégorie: {subcat} · {description} · Photo: {photoUrl}`
  - `photoUrl`: URL uploadée (champ dédié, pas seulement dans la description)
  - `guestName`: `location.guestName` (champ « Nom » supprimé du formulaire)
- **Écran de succès** (pattern ServiceRequests) :
  - ✅ CheckCircle2 vert
  - « Signalement envoyé ! »
  - « Un technicien va vous contacter sous 15 minutes. »
  - « N° de suivi : {incidentRef} »
  - Bouton « 🏠 Retour à l'accueil » (`p.btnTurquoise`)
- Bouton submit désactivé tant que : pas de type OU (type ≠ `other` ET pas de sous-catégorie) OU (type = `other` ET description vide) OU upload en cours.

### Backend
- `POST /api/hotel/lostfound` — la branche publique (PWA client) accepte maintenant le champ `photoUrl` (string, max 2000 chars) et le stocke sur `HotelLostItem.photoUrl` (champ déjà présent en BDD Prisma). Avant : champ ignoré côté API malgré l'existence de la colonne.

### Imports
Ajoutés dans `hotel-scan-view.tsx` :
- `Camera`, `ImagePlus`, `FileText`, `Printer` (lucide-react)
- `jsPDF` (déjà installé comme dépendance, utilisé dans `qrcode-tab.tsx`)

### Dockerfile
`ARG CACHEBUST` passé de `force-2026-12-14-v56-service-ux-recap-success` à `force-2026-12-14-v57-ux-3screens`.

## Vérifications
- `bun run lint` → 0 errors, 4 warnings (3 pré-existants sur `city-scan-view.tsx` + 1 pré-existant `react-hooks/set-state-in-effect` sur `hotel-scan-view.tsx` ligne 4888, non touché).
- `curl http://localhost:3000/?hotel=demo-token` → HTTP 200 (page compile et se rend).
- Push `git push origin main` réussi : `dd0c3c5..607ab7b main -> main`.

## Notes pour les agents suivants
- Les 3 écrans utilisent maintenant systématiquement le violet premium `#A855F7` (au lieu du turquoise `#06B6D4` résiduel dans MyOrdersView) pour cohérence avec le thème défini dans `paletteFor`.
- Le pattern `handlePhotoUpload(file)` (FormData + `/api/hotel/upload` + qrToken) est désormais dupliqué entre LostItemView et IncidentReport — pourrait être extrait en hook `useHotelPhotoUpload(qrToken)` si d'autres écrans en ont besoin.
- `MyOrdersView` a maintenant besoin de `location` — toute nouvelle utilisation doit passer la prop.
- Le PDF facture utilise `jsPDF` directement côté client (pas d'endpoint serveur) — pas de dépendance nouvelle à installer.
