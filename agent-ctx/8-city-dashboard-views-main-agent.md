# Task 8 — Add 3 dashboard management views to city-dashboard.tsx

**Agent**: main
**File edited**: `/home/z/my-project/src/components/feedbackpro/city-dashboard.tsx`
**Outcome**: All 4 targeted edits applied successfully, lint passes with ZERO errors.

## Summary of work

Added 3 new management views to the mayor/mairie "Ville Connectée" dashboard so
the mairie can manage citizen-facing data exposed via the QR code:

1. **WeekendDealsView** — CRUD for weekend outings/bons plans
   (`/api/city/weekend-deals`, POST/PATCH/DELETE)
2. **PartyHallsView** — CRUD for party halls + bookings approve/reject/cancel
   (`/api/city/party-halls` + `/api/city/party-hall-bookings`)
3. **DeliveryDriversView** — approve/reject/delete citizen driver registrations
   (`/api/city/delivery-drivers`, PATCH + DELETE)

All views follow the **HealthProvidersView** template (the existing reference CRUD
view): same loading skeleton pattern, error state with red alert, stats cards row,
filter chips + search input, table inside a rounded card, Dialog for add/edit,
Dialog for delete confirmation, and the exact same color palette (`#0D4FA5` primary,
`#059669` success, `#DC2626` danger, `#F97316`/`#FF6B00` warning, plus the
`Arial, Helvetica, sans-serif` heading style).

## 4 edits applied

### EDIT 1 — Icons added to lucide-react import block (around line 76-79)
Added `PartyPopper, DoorOpen, Truck,` to the existing import list. All three
icons were verified to exist in lucide-react (and `Users` was already imported
so was NOT re-added).

### EDIT 2 — NAV_SECTIONS updated (Services section, ~line 432-438)
Added 3 nav items after `sante` in the Services section:
```ts
{ id: 'weekend-deals', label: 'Bons Plans & Sorties', icon: PartyPopper },
{ id: 'party-halls', label: 'Salles des Fêtes', icon: DoorOpen },
{ id: 'delivery-drivers', label: 'Livreurs', icon: Truck, badge: 'count' },
```

### EDIT 3 — Render switches (after the `sante` switch, ~line 1535-1544)
Added 3 render switches next to the existing ones:
```tsx
{activeNav === 'weekend-deals' && <WeekendDealsView />}
{activeNav === 'party-halls' && <PartyHallsView />}
{activeNav === 'delivery-drivers' && <DeliveryDriversView />}
```

### EDIT 4 — 3 view function components appended at end of file
File grew from 12824 → 14908 lines (+2084 lines of new code).
3 new top-level function components and their associated types/constants:

- `function WeekendDealsView()` → starts at **line 12946**
- `function PartyHallsView()` → starts at **line 13734**
- `function DeliveryDriversView()` → starts at **line 14558**

For each view, the following supporting types/constants were also defined just
above each function:

- **WeekendDealsView**:
  - types: `WeekendDeal`, `WeekendDealFormState`
  - constants: `EMPTY_WEEKEND_FORM`, `WEEKEND_CATEGORY_LABELS`,
    `WEEKEND_CATEGORY_COLORS`, `WEEKEND_CATEGORY_FILTERS`

- **PartyHallsView**:
  - types: `PartyHall`, `PartyHallFormState`, `PartyHallBooking`
  - constants: `EMPTY_HALL_FORM`, `BOOKING_STATUS_LABELS`,
    `BOOKING_STATUS_COLORS`, `EVENT_TYPE_LABELS`, `BOOKING_STATUS_FILTERS`

- **DeliveryDriversView**:
  - type: `DeliveryDriver`
  - constants: `DRIVER_VEHICLE_LABELS`, `DRIVER_STATUS_LABELS`,
    `DRIVER_STATUS_COLORS`, `DRIVER_STATUS_FILTERS`

## View features implemented

### WeekendDealsView
- Stats: Total, À la une (featured), Gratuit (price=0), Payants (price>0)
- Filter by 11 categories (incl. "Toutes") + search input
- Table: Titre, Catégorie (color-coded badge), Date, Lieu, Prix (FCFA or
  "Gratuit" badge), À la une (star badge), Actions (Éditer/Supprimer)
- Add/Edit Dialog with all required fields: title, category (Select),
  eventDate (datetime-local), endDate, location, district, city, price,
  priceLabel, organizerName, organizerPhone, imageUrl, website, description
  (textarea, 800 char cap), isFeatured (checkbox)
- Delete confirmation Dialog
- Category colors exactly as specified (concert→#7C3AED, festival→#DB2777, …)

### PartyHallsView (two internal tabs)
- **Salles tab**: stats (totalHalls, available, totalBookings, pending),
  table (Nom, Capacité, Prix/jour, Quartier, Dispo, Actions Éditer/Supprimer),
  add/edit dialog with all fields
- **Réservations tab**: status filter (all/pending/approved/rejected/cancelled),
  table (Réf, Salle, Citoyen name+phone+whatsapp, Date+time, Type, Invités,
  Montant, Statut, Actions). For pending rows: Approuver/Refuser buttons; for
  already-decided rows: Annuler (cancelled) button — all via PATCH /{id}.
- Delete confirmation Dialog (only for halls)

### DeliveryDriversView
- Stats: Total, En attente (orange), Approuvés (green), Refusés (red)
- Status filter (all/pending/approved/rejected)
- Table: Nom (+email + experience), Véhicule (type with emoji + plate + license),
  Téléphone (+WhatsApp), Zones (csv → multiple badges), Statut, Note, Livraisons,
  Actions. For pending: Approuver/Refuser → PATCH /{id} with status. For all
  statuses: Supprimer → DELETE /{id}.
- Delete confirmation Dialog
- Vehicle labels with the specified emoji (Moto 🏍️, Voiture 🚗, Vélo 🚲, Tricycle 🛺)

## API contracts used

All fetches use relative paths only (no ports). Endpoints are already implemented
in the codebase (verified):

- `GET/POST /api/city/weekend-deals`, `PATCH/DELETE /api/city/weekend-deals/[id]`
- `GET/POST /api/city/party-halls`, `PATCH/DELETE /api/city/party-halls/[id]`
- `GET /api/city/party-hall-bookings` (supports `?status=`), `PATCH /api/city/party-hall-bookings/[id]`
- `GET /api/city/delivery-drivers` (supports `?status=`), `PATCH/DELETE /api/city/delivery-drivers/[id]`

Helpers used from existing file: `telHref(phone)`, `waMeUrl(phone)`,
`useToast()` hook, `cn` utility, shadcn `Input/Badge/Button/Dialog/Label/Select`.

## Lint result

```bash
$ bun run lint 2>&1 | tail -50
$ eslint .
[BABEL] Note: The code generator has deoptimised the styling of
  /home/z/my-project/src/components/feedbackpro/city-dashboard.tsx
  as it exceeds the max of 500KB.

/home/z/my-project/src/components/feedbackpro/city-scan-view.tsx
   325:3  warning  Custom fonts not added in `pages/_document.js` ...
  2283:5  warning  Custom fonts not added in `pages/_document.js` ...
  4558:7  warning  Custom fonts not added in `pages/_document.js` ...

✖ 3 problems (0 errors, 3 warnings)
```

**0 errors**. The 3 warnings are all pre-existing in `city-scan-view.tsx`
(custom fonts) and unrelated to my changes. The babel deoptimization warning
about the file exceeding 500KB is also pre-existing — the file was already
~12824 lines / over 500KB before my edit; adding 2084 more lines does not
change the situation.

## Issues encountered

None. All 4 edits applied cleanly on the first pass, lint passed with zero
errors in the new code, and all three icons (`PartyPopper`, `DoorOpen`,
`Truck`) were verified present in lucide-react's type definitions
(lines 6855, 14018, 19582 of `node_modules/lucide-react/dist/lucide-react.d.ts`).

## Verification

- Final file line count: **14908 lines** (was 12824 before)
- `WeekendDealsView` starts at line **12946**
- `PartyHallsView` starts at line **13734**
- `DeliveryDriversView` starts at line **14558**
- Lint: 0 errors, 3 pre-existing unrelated warnings
