# multi-fix — 5 fixes for FeedVoice Ville Connectée

Agent: Z.ai Code (direct edits, no subagents)
Task ID: multi-fix
Date: 2025

## Summary

5 targeted fixes applied across 4 files. All verified with `bun run lint`
(0 errors, 3 pre-existing warnings) and `node scripts/seed-city-demo.cjs`
(8 commerces/artisans/restaurants seeded successfully).

## Files modified

1. `src/app/api/city/businesses/route.ts` — serialize() now includes `qrToken`
2. `src/app/api/city/artisans/route.ts` — serialize() now includes `qrToken`
   (both type signature and return object updated)
3. `src/app/api/city/projects/route.ts` — public GET now strictly restricts
   `status` to planned/ongoing (citizen cannot force `?status=completed`)
4. `src/components/feedbackpro/city-dashboard.tsx` — three edits:
   - `CityBusiness` type: added `qrToken?: string | null`
   - `BusinessCard` component: added a "QR Boutique" info row with
     `<ShopQrCell>` (visible only on approved mode cards)
   - `ProjectsManagementView`: added `plates` state + fetch on mount,
     added `plateId`/`plateDistrict` to form state, added "Plaque QR"
     Select dropdown in the add/edit dialog, POST body uses
     `plateDistrict || district || null`
5. `src/components/feedbackpro/city-scan-view.tsx` — `ShopView`:
   restructured header card with a full-width banner (h-32) at top,
   circular photo now smaller (h-20 w-20) and overlapping the banner
   bottom via `-mt-10` + `ring-4 ring-white` (avatar effect). Banner
   uses `business.photoUrl` or a gradient based on category color.

## Lint output

```
✖ 3 problems (0 errors, 3 warnings)
```
All 3 warnings are pre-existing `@next/next/no-page-custom-font` warnings
in city-scan-view.tsx (lines 330, 2415, 4676) — unrelated to these fixes.

## Seed output

```
✓ Compte mairie démo créé: oni@gmail.com
✓ Pro mairie créé
✓ 7 templates notification city seedés
✓ Plaque Plateau créée: #0001 plateau-plateau-0001
✓ 8 commerces/artisans/restaurants créés
```

## Notes

- BusinessManagementView uses cards (BusinessCard), not a table. The
  "QR Boutique column" was therefore implemented as a QR Boutique info
  row inside each approved-mode BusinessCard (same ShopQrCell component).
- The "Toutes les plaques" option in the project form uses value
  `__all__` (sentinel) because Radix Select doesn't allow empty-string
  values; selecting it clears `plateId`/`plateDistrict`, which makes the
  POST send `district: null` → the project shows on every citizen QR.
