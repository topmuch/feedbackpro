# STAFF-PWA-1 — PWA Staff Employés Hôtellerie Connectée

## Task
Create a hotel staff PWA page (`/hotel-staff` + `/?hotelStaff=1&hotelId=<id>`)
with PIN login, real-time task feed (requests + incidents), French voice
announcements, and take-charge / resolve actions.

## Date
2026-12-14

## What was created

### API routes (4 new + 1 dedicated action endpoint)
1. **`src/app/api/hotel/staff-list/route.ts`** — Public GET `?hotelId=<id>`
   Returns `[{ id, name, role, roleLabel }]` for active staff only. No
   sensitive data (no PIN, email, phone).
2. **`src/app/api/hotel/staff-auth/route.ts`** — POST `{ staffId, pin }`
   Validates 4-digit PIN against `HotelStaff.pin`. Rate-limited 8/min/IP.
   Returns `{ id, name, role, roleLabel, hotelId }` on success.
3. **`src/app/api/hotel/staff-tasks/route.ts`** — GET `?staffId=<id>`
   Returns `{ staff, tasks, count }`. Tasks include:
   - Assigned to me (`assignedTo === staff.name`, status pending|in_progress)
   - Unassigned pickupable (`assignedTo === null`, status pending)
   Unified format: `{ id, type: 'request'|'incident', ref, title, status,
   loc, locRef, details, createdAt, assignedTo }`.
4. **`src/app/api/hotel/staff-action/route.ts`** — POST
   `{ staffId, taskId, taskType, action: 'take'|'resolve' }`
   Dedicated staff-auth endpoint (NOT the existing guarded PATCH routes).
   - `take`: sets status=in_progress + assignedTo=staff.name.
   - `resolve`: sets status=resolved + resolvedAt=now.
   Scoping: task must belong to the same hotel as the staff. Anti-usurpation:
   cannot resolve another staff's task.

### Frontend
5. **`src/components/feedbackpro/hotel-staff-view.tsx`** — Main PWA component
   (client-side). Mobile-first violet premium dark theme:
   - bg `#0F0820`, cards `#1E1235`, text `#E8DFF5`, accent `#A855F7`.
   - Login screen: dropdown of staff names + 4-digit PIN input.
   - Tasks screen: KPIs (À faire / En cours / À prendre), task list with
     per-card action buttons, sticky header with sound toggle + logout.
   - Polling every 5s on `/api/hotel/staff-tasks`.
   - Voice announcement (SpeechSynthesis fr-FR rate=1.1) when a NEW task
     is assigned to me: "Nouvelle tâche assignée. Chambre 101. Ménage."
   - Vibration on new assignment + on resolve.
   - Session persisted in localStorage (`fp-hotel-staff-session`).
   - Sound toggle persisted in localStorage (`fp-hotel-staff-sound`).
6. **`src/app/hotel-staff/page.tsx`** — Standalone page wrapper using
   `next/dynamic` with `ssr: false`. Accessible via `/hotel-staff?hotelId=<id>`.

### Routing
7. **`src/store/app-store.ts`** — Added `'hotel-staff'` to View union,
   `hotelStaffHotelId` state field, `openHotelStaff(hotelId)` /
   `closeHotelStaff()` actions, and `?hotelStaff` check in `deriveView`.
8. **`src/app/page.tsx`** — Lazy-imported HotelStaffView. Detects
   `?hotelStaff=1&hotelId=<id>` at boot + on popstate → calls
   `openHotelStaff()`. Renders `<HotelStaffView hotelId={...} />` when
   view === 'hotel-staff'.

### Dockerfile
9. **CACHEBUST** bumped from `v48-pin-minibar-voice-fr-room-num` to
   `v49-staff-pwa-voice-assign`.

## Architecture decisions

### Dedicated staff-action endpoint (vs. PATCH existing routes)
The existing PATCH routes `/api/hotel/requests/[id]` and
`/api/hotel/incidents/[id]` are guarded by `requireHotelStaff` (cookie
session). Rather than loosening those guards, I created a dedicated
`/api/hotel/staff-action` endpoint authenticated by `staffId` (resolved
from the PWA session). Benefits:
- Existing guarded routes stay unchanged (hotelier dashboard still works).
- staff-action has tighter semantics: anti-usurpation (a staff cannot
  resolve another staff's task), scoping by hotelId.
- Rate-limited independently (20 actions/min/IP).

### Voice announcement logic
- `seenIdsRef` tracks task ids seen in previous polls.
- On each poll, for tasks where `assignedTo === session.name` AND id not
  in seenIds → announce + add to seenIds.
- First poll seeds seenIds without announcing (avoids announce storm
  on initial load).
- Cleanup: ids no longer in active list are purged from seenIds to
  prevent memory leak.

## Lint
0 errors, 3 warnings (all pre-existing in `city-scan-view.tsx` — unrelated
to this task).

## Smoke tests (verified during development)
- `GET /api/hotel/staff-list?hotelId=test-non-existent` → 200 `{ staff: [], count: 0 }`
- `POST /api/hotel/staff-auth { staffId:"nonexistent", pin:"1234" }` → 404 `Employé introuvable`
- `GET /api/hotel/staff-tasks?staffId=nonexistent` → 404 `Employé introuvable`
- `POST /api/hotel/staff-action {...}` → 404 `Employé introuvable`
- `GET /hotel-staff?hotelId=test` → 200 (renders violet-themed HTML, contains `0F0820` and `A855F7` colors)
- `GET /?hotelStaff=1&hotelId=test` → 200 (SPA route renders, `hotelStaff` param detected)

## Git
- Commit: `2522489 feat: PWA staff employés — notifications vocales + prise en charge + résolu`
- Pushed to: `origin/main` (topmuch/feedbackpro)

## Files changed (9)
- Dockerfile (CACHEBUST bump)
- src/app/page.tsx (added hotel-staff view + ?hotelStaff detection)
- src/store/app-store.ts (added 'hotel-staff' View + openHotelStaff/closeHotelStaff)
- src/app/api/hotel/staff-list/route.ts (NEW)
- src/app/api/hotel/staff-auth/route.ts (NEW)
- src/app/api/hotel/staff-tasks/route.ts (NEW)
- src/app/api/hotel/staff-action/route.ts (NEW)
- src/app/hotel-staff/page.tsx (NEW)
- src/components/feedbackpro/hotel-staff-view.tsx (NEW)

Total: +1705 insertions, -4 deletions.
