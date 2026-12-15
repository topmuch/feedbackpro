# Task UX-MINIBAR-RESTAURANT-1 — Refonte UX des écrans Minibar + Restaurant

**Agent**: main agent
**Task ID**: UX-MINIBAR-RESTAURANT-1
**Date**: 2026-12-15
**Commit**: `2a7c726` — `feat: UX Minibar (déclarer/commander + recherche + total + catégories) + Restaurant (boutons ce soir/demain + créneaux + table + récap)`
**Push**: `607ab7b..2a7c726 main -> main`

## Fichiers modifiés
- `src/components/feedbackpro/hotel-scan-view.tsx` (2 composants réécrits + helper `formatFrenchDate` + import `minibarImageSources`)
- `src/lib/hotel-images.ts` (ajout de `MINIBAR_CATEGORY_IMAGES`, `MINIBAR_FALLBACK`, et fonction exportée `minibarImageSources`)
- `Dockerfile` (CACHEBUST → `force-2026-12-14-v58-ux-minibar-restaurant`)

## Résumé des changements

### Screen 1 — MinibarView « Minibar en chambre »

Refonte complète de l'UX : remplacement des 3 onglets confus (Consommation / Inventaire / Consommés) par une architecture claire en 2 modes principaux + 2 liens secondaires.

**1a. 2 boutons de mode clairs en haut** :
- `📋 Déclarer une consommation` (mode par défaut) — le client a consommé un article du minibar physique et le déclare pour facturation au check-out
- `🛒 Commander un réassort` — le client demande qu'on lui apporte des articles en chambre (POST `/api/hotel/requests` type=`minibar_restock`)

**1b. Liens secondaires sous les boutons de mode** :
- `📋 Faire l'inventaire du minibar` — accès à l'inventaire (présent / manquant)
- `🧾 Voir mes consommations` — accès à l'historique des consommations minibar du séjour

**1c. Mode Déclarer — UX réorganisée** :
- **Recherche par nom** en haut (input + bouton X pour effacer), filtre insensible à la casse et aux accents (NFD normalize)
- **Sections par catégorie repliables** (`MINIBAR_SECTIONS`) avec compteur :
  - `🥤 BOISSONS` (category=drink ET price>0)
  - `🍺 ALCOOL` (category=alcohol ET price>0)
  - `🍿 SNACKS` (category=snack ET price>0)
  - `🎁 ARTICLES DE COURTOISIE (GRATUITS)` (category=care OU price=0)
- Chaque ligne d'article : vignette `size-12 rounded-lg` (via `minibarImageSources`) + nom + prix (ou `GRATUIT` en vert si price=0) + boutons `[-]` `[input qty]` `[+]`
- L'input de quantité est désormais éditable directement (pas seulement via +/−)
- **Barre total collante en bas** (`sticky bottom-3 z-30`) — visible UNIQUEMENT si `hasDeclaration` — affiche `📦 Total: X FCFA` + bouton `✅ Déclarer`
- État vide si la recherche ne retourne rien : "🔍 Aucun produit trouvé"

**1d. Mode Commander (réassort)** :
- Message clair en haut : "Indiquez ce que vous souhaitez qu'on vous apporte en chambre"
- Liste de tous les items avec vignette + nom + prix + `[-] [qty] [+]`
- Textarea `💬 Instructions (optionnel)` (placeholder "Ex : 2 bouteilles d'eau fraîche, sans alcool svp...")
- Bouton `🛒 Commander un réassort` — désactivé tant que aucune sélection
- La fonction `restock()` compile `Réassort demandé: 2× Coca, 1× Chips — Notes: ...` et POST sur `/api/hotel/requests` type=`minibar_restock`

**1e. Articles gratuits (price=0) séparés** :
- Section dédiée `🎁 ARTICLES DE COURTOISIE (GRATUITS)`
- Libellé `GRATUIT` en vert `#10B981` (au lieu de `0 FCFA`)
- S'applique partout : mode Déclarer, mode Commander, mode Inventaire

**1f. Fix des images** :
- Nouvelle fonction `minibarImageSources(item)` dans `src/lib/hotel-images.ts` qui :
  1. Prend `item.photoUrl` en priorité (photo choisie par l'hôtelier)
  2. Tombe sur des photos Unsplash **par catégorie minibar** (drink/alcohol/snack/care)
  3. Tombe sur image générique minibar en dernier recours
- Remplace `dishImageSources({ name, category })` qui utilisait `DISH_NAME_MATCHES` (plats) et `DISH_CATEGORY_IMAGES` (petit-déj, entrées, plats, desserts) — inadapté aux articles de minibar (eau/bière/chips/kit couture)
- Constantes ajoutées : `MINIBAR_CATEGORY_IMAGES` (drink=4 photos, alcohol=4, snack=4, care=4) et `MINIBAR_FALLBACK`
- Utilisée via `renderThumb(i)` qui appelle `SmartImg` avec les sources minibar

**1g. Nettoyage** :
- Suppression de `MINIBAR_CAT_LABELS` (devenu inutile — remplacé par `MINIBAR_SECTIONS`)
- Suppression de `minibarFavs` / `toggleMinibarFav` (les grandes cartes PremiumImageCard avec cœur favori sont remplacées par des lignes compactes — la fonctionnalité favori n'avait pas de sens pour un minibar)
- Couleurs turquoise `#06B6D4` remplacées par violet premium `#A855F7` partout (icône Wine, header, barre total, bouton Déclarer, modal PIN) pour cohérence avec le thème défini dans `paletteFor`

**1h. Modal PIN simplifiée** :
- `pinPrompt` type réduit à `null | 'consume'` (plus de `'inventory'` — l'inventaire n'exige pas de PIN, c'est une demande de service)
- Modal dédiée uniquement à la consommation

### Screen 2 — RestaurantBookingView « Réserver une table »

Refonte du formulaire : suppression des champs redondants, boutons larges pour tous les choix, récapitulatif avant envoi.

**2a. Suppression des champs redondants** :
- Suppression de l'input `guestName` → utilise `location.guestName` (déjà connu depuis le check-in / token QR chambre)
- Suppression de l'input `guestPhone` → utilise `location.guestPhone`
- États `guestName` et `guestPhone` supprimés du composant

**2b. Date — boutons Ce soir / Demain / Autre date** :
- 3 boutons larges `h-12` en grid 3 colonnes
- `Ce soir` → `preferredDate = todayIso`, `dateMode = 'tonight'`
- `Demain` → `preferredDate = tomorrowIso`, `dateMode = 'tomorrow'`
- `Autre date` → `dateMode = 'other'`, affiche l'input `type=date` avec `min={todayIso}`
- États ajoutés : `dateMode: 'tonight' | 'tomorrow' | 'other' | null`, `todayIso` et `tomorrowIso` via `useMemo`

**2c. Heure — boutons pour chaque créneau** :
- Utilise `BOOKING_TIME_SLOTS` existant (`['12h00', '12h30', ..., '22h00']`)
- 12 boutons `h-12` en grid 3 cols (mobile) / 4 cols (sm+)
- Sélection unique (`preferredTime = slot`), bouton actif en `p.chipOn`

**2d. Nombre de personnes — boutons 1 à 6 + 7+** :
- 6 boutons `h-12` pour les presets 1-6
- 1 bouton `7+` qui bascule en `partyMode = 'custom'` et affiche un input `type=number` (min=7, max=50)
- États ajoutés : `partyMode: 'preset' | 'custom'`, `partyCustom: string`
- `effectivePartySize` calcule la valeur effective (preset ou custom)

**2e. Préférence de table — boutons (optionnel)** :
- 5 options : `🌿 Terrasse` · `🏠 Intérieur` · `⭐ VIP` · `🏊 Bord piscine` · `Aucune préférence`
- Boutons `h-12` en grid 2 cols (mobile) / 3 cols (sm+)
- État ajouté : `tablePref: string`

**2f. Demande spéciale — textarea préservé mais mieux labellisé** :
- Label `💬 Demande spéciale (optionnel)` en uppercase tracking-wider
- Placeholder mis à jour : "Anniversaire, chaise bébé, allergie..."

**2g. Récapitulatif avant envoi** :
- Carte `📋 RéCAPITULATIF` affichée si `canSubmit` OU `tablePref` est sélectionné
- Affiche : `📅 {dateLabel} à {preferredTime}` / `👥 {effectivePartySize} personnes` / `🪑 {tablePref}` (si défini)
- `dateLabel` est "Ce soir" / "Demain" / date formatée via nouveau helper `formatFrenchDate(iso)` → ex "jeudi 5 juin"

**2h. Message de reassurance sous le bouton submit** :
- `ℹ️ Vous recevrez une confirmation dans votre chambre sous 5 minutes.` en `p.textSoft`

**2i. Submit mis à jour** :
- `guestName: (location.guestName ?? '').trim() || 'Client'` (fallback si null)
- `guestPhone: (location.guestPhone ?? '').trim() || undefined`
- `partySize: effectivePartySize` (preset ou custom)
- `specialRequest` compilé : `[Table: {tablePref}] {specialRequest}` (si tablePref ≠ 'Aucune préférence')
- Validation : `canSubmit = !!preferredDate && !!preferredTime && effectivePartySize >= 1`
- Bouton submit désactivé tant que `!canSubmit` ou `sending`
- Couleur bouton : `p.btnTurquoise` (violet premium) au lieu du bleu `#2F3EA8` précédent — cohérence avec le thème
- Écran de succès conservé (déjà existant), couleur de la réf passée du turquoise `#06B6D4` au violet `#A855F7` pour cohérence

### Helper ajouté

`formatFrenchDate(iso: string): string` — formate une date ISO `YYYY-MM-DD` en "jeudi 5 juin" via `toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })`. Utilisé dans le récapitulatif restaurant pour `dateMode === 'other'`.

## Backend
Aucun changement backend — les endpoints existants sont réutilisés tels quels :
- `POST /api/hotel/orders` (channel=minibar, pin, paymentMode=room) — pour la déclaration
- `POST /api/hotel/requests` (type=minibar_restock) — pour le réassort
- `POST /api/hotel/requests` (type=other) — pour l'inventaire
- `POST /api/hotel/restaurant-bookings` — pour la réservation restaurant (champs inchangés, juste guestName/guestPhone viennent de `location` au lieu d'un input)

## Imports
Ajoutés dans `hotel-scan-view.tsx` :
- `minibarImageSources` (depuis `@/lib/hotel-images`)

Supprimés implicitement :
- Utilisation de `dishImageSources` pour les items minibar (remplacé par `minibarImageSources`)
- `PremiumImageCard` pour les items minibar (remplacé par lignes compactes)
- `minibarFavs` / `toggleMinibarFav` (favoris supprimés)
- `MINIBAR_CAT_LABELS` (remplacé par `MINIBAR_SECTIONS`)

## Vérifications
- `bun run lint` → **0 errors, 4 warnings** (3 pré-existants sur `city-scan-view.tsx` + 1 pré-existant sur `hotel-scan-view.tsx` ligne 5211 — `Unused eslint-disable directive` non touché).
- Push `git push origin main` réussi : `607ab7b..2a7c726 main -> main`.

## Notes pour les agents suivants
- `minibarImageSources` est désormais la fonction à utiliser pour tout thumbnail d'article minibar — ne PAS réutiliser `dishImageSources` qui retourne des photos de plats.
- `formatFrenchDate(iso)` est disponible dans `hotel-scan-view.tsx` pour formater une date ISO en français lisible (peut être réutilisé pour d'autres écrans type spa, demandes de réveil, etc.).
- Le `RestaurantBookingView` n'a plus de state `guestName`/`guestPhone` — toute nouvelle logique doit utiliser `location.guestName` et `location.guestPhone` directement.
- La préférence de table restaurant est compilée dans `specialRequest` au format `[Table: {Terrasse|Intérieur|VIP|Bord piscine}] {message}` — pas de champ backend dédié.
- Le `MinibarView` partage l'état `consumed` entre les modes Déclarer et Commander (les quantités sélectionnées sont conservées si on bascule entre modes). C'est intentionnel : un client peut préparer sa sélection puis choisir de déclarer OU commander.
- La barre total collante utilise `sticky bottom-3 z-30` — fonctionne dans le scroll du PWA sans overlay global.
