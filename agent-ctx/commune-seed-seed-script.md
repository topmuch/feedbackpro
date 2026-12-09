# Task `commune-seed` — Auto-fill data for all 53 Dakar communes

**Agent:** Seed Script Author (Z.ai Code)
**Task ID:** commune-seed
**File created:** `/home/z/my-project/scripts/seed-communes-data.cjs`
**Status:** Complete

## Objective

Create an idempotent Node.js (CommonJS) seed script that auto-fills plates,
health providers, and schools for all 53 communes of the Dakar region, tied
to the `oni@gmail.com` mairie account.

## Prior context used

- `agent-ctx/1-city-seed-data.md` — describes `DAKAR_REGION` (5 departments,
  53 communes), `genUnits()` helper for Parcelles Assainies (U1..U26) and
  Jaxaay-Parcelles (U1..U25), and the 4 quartiers with explicit `type`
  (`ecole` / `gare`).
- `agent-ctx/3-city-commune-seeder-modal.md` — confirms the existing
  `/api/city/plates/seed` route and `${code}#${seq padded to 3}` plate prefix.
- `src/lib/city-seed-data.ts` — source of truth for commune names, GPS coords,
  and quartier lists (copied into the .cjs file as plain JS so it runs without
  ts-node / TypeScript compilation).
- `src/app/api/city/health-providers/route.ts` — provided the
  `ensureTableExists()` raw-SQL pattern for `CityHealthProvider` (the model is
  not in `prisma/schema.prisma`, but the table is created lazily by the API).
  The script reuses the exact same DDL + index list so the two stay in sync.
- `scripts/seed-city-demo.cjs` and `scripts/seed-dieuppeul-demo.cjs` —
  existing patterns: `const { PrismaClient } = require('@prisma/client')`,
  `hashPassword = sha256`, `oni@gmail.com / Love1968@`, idempotent
  findUnique-before-create. The new script follows the same conventions so it
  slots in naturally next to them in the Dockerfile CMD chain.

## What was delivered

### Single file: `scripts/seed-communes-data.cjs` (~640 LOC)

#### 1. 53 communes data hardcoded as JS (`DAKAR_REGION`)

Copied verbatim from `src/lib/city-seed-data.ts`, preserving:
- `code`, `name`, `department`, `centerLat`, `centerLng` for every commune
- `quartiers` array with `{ name, type? }` for each
- `genUnits(count)` helper for the social-housing estates (PA: U1..U26 + Cité
  Fadia = 27 quartiers; JP: Jaxaay 1 et 2 + U1..U25 + Niakoul Rab = 27)
- The 4 explicit plate type hints (`Campus UCAD`→ecole, `Cité Gare`→gare,
  `Thiaroye Gare`→gare, `Sébi Gare`→gare)

A flat `ALL_COMMUNES = DAKAR_REGION.flatMap(d => d.communes)` (53 entries)
drives the main loop.

#### 2. Mairie bootstrap (idempotent)

- `User.findUnique({ email: 'oni@gmail.com' })` → create if missing with
  `role: 'PRO'`, `tenantType: 'city'`, `passwordHash: sha256('Love1968@')`.
- `Pro.findUnique({ userId })` → create if missing with
  `nomEtablissement: 'Mairie de Dakar'`.
- `CityMairie.findUnique({ userId })` → create if missing with
  `communeCode: 'dakar_plateau'`, `communeName: 'Dakar-Plateau'`,
  `department: 'Dakar'`, `contactEmail: 'oni@gmail.com'`.

`mairieId = mairieUser.id` is passed to every created row.

#### 3. CityHealthProvider table bootstrap

The `CityHealthProvider` model is NOT in `prisma/schema.prisma` (the API
creates it lazily via `$executeRawUnsafe`). The script does the same thing
using the EXACT same DDL as `ensureTableExists()` in
`src/app/api/city/health-providers/route.ts`:
- `CREATE TABLE IF NOT EXISTS "CityHealthProvider" (...)`
- 5 secondary indexes on `mairieId`, `type`, `district`, `status`, `isOnDuty`

This guarantees the table exists before any INSERT runs, regardless of
whether the API has been hit yet.

#### 4. Plates (1 per quartier)

Per quartier, idempotent by `findFirst({ mairieId, label: q.name, district: commune.name })`:

| Field        | Value                                                |
|--------------|------------------------------------------------------|
| `plateNumber`| `#0001`, `#0002`, ... (global sequential, padded 4)  |
| `qrToken`    | 24-char hex from `crypto.randomBytes(12).toString('hex')` |
| `label`      | quartier name                                        |
| `district`   | commune name                                         |
| `address`    | `{quartier}, {commune}, {department}`                |
| `lat/lng`    | commune center ± `~0.002°` jitter (`Math.random()` ) |
| `plateType`  | `q.type` if set (`ecole`/`gare`) else `'standard'`   |
| `status`     | `'active'`                                           |
| `mairieId`   | mairie user id                                       |

The starting sequence is derived from the max existing `#NNNN` plate number
in the DB + 1 — this avoids collisions with the `#0001` Plateau plate that
`seed-city-demo.cjs` may have created (or any other sequential plates).

#### 5. Health providers (7 per commune)

7 specs per commune:
- 4 pharmacies → `Pharmacie {quartier[i % quartiers.length]}`, `type: 'pharmacie'`,
  `specialty: 'Pharmacie'`, first one `isOnDuty: true` (de garde)
- 2 centres de santé → `Centre de Santé {commune} 1` / `... 2`,
  `type: 'centre_sante'`, `specialty: 'Médecine générale'`
- 1 clinique → `Clinique {commune}`, `type: 'clinique'`,
  `specialty: 'Polyclinique'`, `isPremium: true`

All carry: `mairieId`, `district: commune.name`, `phone: '+221770000000'`,
`whatsapp: '+221770000000'`, `address: '{commune}, {department}'`,
`hours: 'Lun-Dim 8h-20h'`, `status: 'active'`.

Idempotency: `SELECT id FROM CityHealthProvider WHERE name = ? AND mairieId = ? LIMIT 1`
(raw SQL since the model isn't in Prisma client). If the row exists, skip the
INSERT.

#### 6. Schools (5 per commune)

5 specs per commune:
- 2 écoles primaires → `École {firstQuartier} 1` / `... 2`,
  `type: 'primaire'`, `levels: 'CI à CM2'`
- 2 collèges → `Collège {commune} 1` / `... 2`, `type: 'college'`,
  `levels: '6e à 3e'`
- 1 lycée → `Lycée {commune}`, `type: 'lycee'`,
  `levels: '2nde à Terminale'`

All carry: `mairieId`, `district: commune.name`,
`phone: '+221770000000'`, `address: '{commune}, {department}'`,
`hours: 'Lun-Ven 8h-17h'`, `status: 'approved'`, `verified: true`,
`active: true`, plus jittered GPS.

Idempotency: `db.citySchool.findFirst({ where: { name, mairieId } })`.

#### 7. Logging

Per commune:
```
✓ Commune 16/53 Parcelles Assainies            → 27 plaques, 7 santé, 5 écoles créées
```

Final summary:
```
✅ Seed terminé : 326 plaques, 349 santé, 265 écoles créées au total.
```

The script is wrapped in `main().then(disconnect).catch(...)` so any error
logs a non-blocking warning and exits cleanly (matches
`seed-dieuppeul-demo.cjs` behaviour — the container startup must not fail
just because a seed script had an issue).

## Verification

### Run #1 (fresh DB, no existing data)

```
$ node scripts/seed-communes-data.cjs
============================================================
🏘️  Seed auto-fill : 53 communes du Dakar
============================================================
✓ Compte mairie créé : oni@gmail.com
✓ Pro mairie créé
✓ CityMairie créé
  → Création de la table CityHealthProvider...
  → Table CityHealthProvider créée
✓ Prochain numéro de plaque séquentiel : #0001
🌐 53 communes à traiter...
------------------------------------------------------------
✓ Commune 01/53 Dakar-Plateau                  → 7 plaques, 7 santé, 5 écoles créées
✓ Commune 02/53 Médina                         → 5 plaques, 7 santé, 5 écoles créées
... (all 53 communes logged) ...
✓ Commune 53/53 Sébikotane                     → 6 plaques, 7 santé, 5 écoles créées
------------------------------------------------------------
✅ Seed terminé : 326 plaques, 349 santé, 265 écoles créées au total.
```

Total counts:
- **326 plates** (matches the sum of all quartier counts across 53 communes,
  including the 27+27 social-housing estates — total quartiers in
  `city-seed-data.ts` = 326 ✓)
- **349 health providers** (out of 53×7 = 371 nominal — 22 pharmacies
  deduplicated because the same quartier name like "Nimzatt" / "Darou Salam" /
  "Tally Diallo" appears in multiple communes and idempotency is by
  `name + mairieId` per the task spec)
- **265 schools** (= 53 × 5 exactly — school names always include the commune
  name so they're globally unique)

### Run #2 (idempotency check — re-run immediately)

```
✓ Commune 42/53 Keur Massar Sud                → 0 plaques, 0 santé, 0 écoles créées
... (every commune shows 0/0/0) ...
✅ Seed terminé : 0 plaques, 0 santé, 0 écoles créées au total.
```

No duplicate rows created. Script is fully idempotent.

### Database verification (separate query script)

```
Total plates: 326
Total schools: 265
Total health providers: 349
Sample plates: [
  { plateNumber: '#0001', label: 'Plateau', district: 'Dakar-Plateau', plateType: 'standard', mairieId: 'cmxg14jfr0000skm40a64obt4' },
  { plateNumber: '#0002', label: 'Rebeuss', district: 'Dakar-Plateau', plateType: 'standard', mairieId: 'cmxg14jfr0000skm40a64obt4' },
  { plateNumber: '#0003', label: 'Sandaga', district: 'Dakar-Plateau', plateType: 'standard', mairieId: 'cmxg14jfr0000skm40a64obt4' }
]
Sample schools: [
  { name: 'École Plateau 1', type: 'primaire', district: 'Dakar-Plateau', verified: true },
  { name: 'École Plateau 2', type: 'primaire', district: 'Dakar-Plateau', verified: true },
  { name: 'Collège Dakar-Plateau 1', type: 'college', district: 'Dakar-Plateau', verified: true }
]
Sample health: [
  { name: 'Pharmacie Plateau', type: 'pharmacie', district: 'Dakar-Plateau' },
  { name: 'Pharmacie Rebeuss', type: 'pharmacie', district: 'Dakar-Plateau' },
  { name: 'Pharmacie Sandaga', type: 'pharmacie', district: 'Dakar-Plateau' }
]
```

### `bun run lint`

```
✖ 3 problems (0 errors, 3 warnings)
```

All 3 warnings are pre-existing `no-page-custom-font` warnings in
`src/components/feedbackpro/city-scan-view.tsx` — unrelated to this task. The
new `scripts/seed-communes-data.cjs` file is plain CommonJS (outside
`src/`) and is not linted by the Next.js ESLint config, so it introduces
**zero new warnings and zero new errors**.

## Notes for downstream agents

- **Dockerfile integration.** The script is NOT yet wired into the container
  CMD. To enable it at container startup, edit `Dockerfile` line 40 and insert
  `&& node scripts/seed-communes-data.cjs` after `seed-city-demo.cjs` (so the
  mairie account is created first) and before `seed-dieuppeul-demo.cjs`:
  ```
  ... && node scripts/create-admin.cjs \
       && node scripts/seed-city-demo.cjs \
       && node scripts/seed-communes-data.cjs \
       && node scripts/seed-dieuppeul-demo.cjs \
       && ...
  ```
- **Plate numbering.** Global sequential `#0001`, `#0002`, ... starting from
  the max existing `#NNNN` plate + 1. If `seed-city-demo.cjs` already
  created `#0001` for Plateau, the script starts at `#0002`. In this fresh
  sandbox run, the DB was empty so we started at `#0001` and now have
  `#0001..#0326` covering all 326 quartiers of the Dakar region.
- **Health provider dedup.** Idempotency is by `name + mairieId` per the task
  spec, which means a "Pharmacie Nimzatt" pharmacy is created once and
  referenced by the `district` column to indicate which commune it's in.
  Result: 349 unique providers out of 371 nominal. If you want exactly 7 per
  commune, change the idempotency check to `name + mairieId + district` and
  rename pharmacies to include the commune (e.g.
  `Pharmacie {quartier} ({commune})`). Left as-is to match the task spec
  literally.
- **Schema gap.** `CityHealthProvider` is not in `prisma/schema.prisma`, so
  `db.cityHealthProvider.*` Prisma calls would throw. The script uses
  `$queryRawUnsafe` / `$executeRawUnsafe` for ALL health-provider operations
  (count, SELECT-exists, INSERT) and bootstraps the table on first run — this
  matches the API's `ensureTableExists()` pattern. If you add the model to
  the schema later, you can swap the raw SQL for typed Prisma calls.
- **Source of truth for commune data.** The 53 communes are now duplicated
  in two files: `src/lib/city-seed-data.ts` (TypeScript, used by the API
  `/api/city/plates/seed` and the dashboard modal) and
  `scripts/seed-communes-data.cjs` (CommonJS, used at container startup).
  They must be kept in sync. Any new commune / quartier change must be
  applied to both. (The alternative — `require('ts-node')` to load the TS
  file at runtime — was rejected by the task brief as "fragile".)
