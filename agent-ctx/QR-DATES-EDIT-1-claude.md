# QR-DATES-EDIT-1 — Dates séjour (check-in/expire) + modification chambre

**Agent**: Claude (Z.ai Code)
**Date**: 2026-12-15
**Task ID**: QR-DATES-EDIT-1
**Status**: ✅ Terminé, poussé sur `main` (commit `c4f6c88`)

## Objectif
Onglet **QR Codes** du dashboard hôtel : ajouter l'affichage des dates
de séjour (check-in / check-out) sur les cartes chambres, plus la
possibilité de **modifier** un emplacement existant (jusqu'ici création
+ suppression uniquement).

## Fichiers modifiés

### 1. `src/components/feedbackpro/hotel-dashboard.tsx`
- **Type `HotelLocation`** (l. ~159) : ajout des champs `guestPhone`,
  `checkIn`, `checkOut` (tous `string | null`, ISO string côté client).
- **Imports lucide-react** (l. 25) : ajout de `CalendarCheck`.
- **`QRCodesTab`** (l. ~3629) :
  - `form` state étendu avec `checkIn` + `checkOut` (date inputs
    `YYYY-MM-DD`).
  - Nouveau state `editingId: string | null` (null = création,
    string = édition).
  - Helper `formatDate(iso)` → `"JJ/MM/AAAA"` via
    `toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit',
    year: 'numeric' })`.
  - Helper `expiryClassFor(checkOut)` :
    - `text-[#F87171]` (rouge) si `checkOut < today` → Expiré
    - `text-[#FCD34D]` (orange) si `checkOut === today` → Départ aujourd'hui
    - `text-white/70` sinon
  - Helper `expiryLabelFor(checkOut)` :
    - `"Expiré le JJ/MM"` si passé
    - `"Départ aujourd'hui (JJ/MM/AAAA)"` si aujourd'hui
    - `formatDate(checkOut)` sinon
  - `openAdd` réinitialise `editingId=null` + formulaire vide.
  - `openEdit(loc)` peuple le formulaire avec les valeurs existantes
    (dates ISO tronquées à `YYYY-MM-DD` pour l'`<input type="date">`).
  - `handleCreate` bifurque selon `editingId` :
    - édition → `PATCH /api/hotel/locations/${editingId}`
    - création → `POST /api/hotel/locations` (comportement inchangé)
    - payload inclut `checkIn`/`checkOut` (ISO string ou `null`)
    - reset `editingId=null` après succès.
  - **Carte chambre** : ajout d'un **bouton Modifier** (icône
    `Pencil`) en haut-gauche du hero (le bouton Supprimer reste en
    haut-droite).
  - **Section "Séjour"** (entre guest name et PIN), uniquement pour
    `loc.loc === 'room'` :
    - Si aucune date : `"Dates non définies"` (italique, faint)
    - Sinon : icône `CalendarCheck` (violet `#A855F7`) + date check-in,
      flèche `→`, icône `Clock` (orange `#F59E0B`) + libellé expiry
      coloré selon l'état.
  - **Dialog** : titre dynamique `"Modifier"/"Créer" {libellé lower}`,
    description dynamique, bouton `"Enregistrer"/"Créer + générer QR"`.
    Ajout de 2 inputs `type="date"` Arrivée/Départ dans le bloc
    `locFilter === 'room'`.

### 2. `src/app/api/hotel/locations/route.ts` (POST)
- Body accepte désormais `checkIn` / `checkOut`.
- Helper `parseDate(v)` : `null` si vide, sinon `new Date(v)` (invalid
  → `null`).
- Champs `checkIn` / `checkOut` injectés dans `db.hotelLocation.create`.
- (`guestPhone` déjà pris en compte.)
- `serializeLocation` exposait déjà `checkIn`/`checkOut` en ISO — inchangé.

### 3. `src/app/api/hotel/locations/[id]/route.ts` (PATCH)
- Ajout gestion `checkIn` / `checkOut` :
  - `null` ou `''` → efface la date (set `null`)
  - sinon → `new Date(v)` si valide
- `guestPhone` était déjà géré.

### 4. `Dockerfile`
- `CACHEBUST` : `v53-staff-dashboard-6-modules` → `v54-qr-dates-edit`.

## Vérifications
- `bun run lint` → **0 erreurs** (3 warnings préexistants dans
  `city-scan-view.tsx`, non liés).
- Dev server compile `/` en 200 OK (cf. `dev.log`).
- Schéma Prisma `HotelLocation` possédait déjà `checkIn`/`checkOut` en
  `DateTime?` — pas de migration nécessaire.

## Notes pour les agents suivants
- Le bouton "Modifier" apparaît sur **toutes** les cartes (rooms,
  restaurant, pool). Seules les chambres affichent les dates de séjour.
- Pour les tables/transats, `openEdit` peuple `checkIn`/`checkOut` à
  `''` (les inputs date ne sont pas affichés hors room, mais les
  valeurs existantes sont conservées via PATCH).
- Le bouton "Modifier" utilise la couleur violet `#7C3AED` au hover,
  cohérent avec le QR code focus ring.
