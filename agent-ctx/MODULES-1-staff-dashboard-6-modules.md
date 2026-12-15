# MODULES-1 — Dashboard complet PWA staff (6 modules)

**Task ID**: MODULES-1
**Agent**: main-agent
**Date**: 2026-12-15
**Scope**: Transformer la PWA employés hôtel (`/src/components/feedbackpro/hotel-staff-view.tsx`) d'un système 2-onglets (Tâches / Historique) en un système 6-modules adaptatif au rôle du staff.

## Résumé des changements

### Frontend — `src/components/feedbackpro/hotel-staff-view.tsx` (1424 → 2692 lignes)

#### Types ajoutés
- `ModuleTab = 'dashboard' | 'housekeeping' | 'maintenance' | 'roomservice' | 'reception' | 'security' | 'history'`
- `ModuleDef { id, label, icon }`
- `Order`, `OrderItem`, `LocationInfo`, `ConciergeMessage`, `LostFoundItem`, `MinibarItem`, `AlertItem`
- `StaffTask` étendu avec `incidentType: string | null` et `photoUrl: string | null`
- `ROLE_MODULES` : map rôle → modules visibles (hotelier/receptionist voient tout ; housekeeping voit dashboard+housekeeping+history ; etc.)

#### State ajouté
- `activeTab` typé `ModuleTab` (défaut `'dashboard'`)
- `orders`, `locations`, `conciergeMessages`, `lostFound`, `minibar`, `recentAlerts`, `modulesError`
- `sosConfirm`, `sosBusy` (état du bouton SOS)
- `pendingOrderId` (busy state par commande)
- `selectedLocationId` (Fiche Client Light du module Réception)

#### Hooks / effets
- `fetchModules()` (useCallback) : GET `/api/hotel/staff-modules?staffId=` agrège orders + locations + concierge + lost-found + minibar + recentAlerts
- Polling 5s étendu : `fetchTasks` + `fetchModules` en parallèle
- `visibleModules` (useMemo, déclaré AVANT les early returns pour respecter les rules-of-hooks) : génère la liste des tabs visibles selon `session.role`
- useEffect de garde : si `activeTab` n'est pas dans `visibleModules`, retombe sur `'dashboard'`

#### Handlers ajoutés
- `handleSOS()` : POST `/api/hotel/alerts` avec `staffId + type='emergency'` (1re pression → bouton "Confirmer" h-12 ; 2e pression → envoi)
- `handleOrderAction(order, status)` : POST `/api/hotel/staff-order-action` (preparing / ready / served)
- `handleNeedPart(task)` : POST `/api/hotel/staff-request-create` crée une demande `type='other'` avec `details="Besoin de pièce pour: [ref] ([title])"`
- `handleLogout` étendu pour reset orders/locations/concierge/lostFound/minibar/recentAlerts/selectedLocationId/sosConfirm/sosBusy + `setActiveTab('dashboard')`

#### UI — barre de navigation horizontale scrollable
Remplace l'ancien système 2-boutons (Tâches/Historique). Badge numérique par module (count selon le type de données).

#### Module 1 — Dashboard (visible par tous)
- KPIs étendus : 4 cartes (À faire / En cours / À prendre / En retard)
- "Mon Planning" : heure courante + "Shift en cours · {role}"
- Bouton **SOS** : `h-16`, rouge `#DC2626`, icône `PhoneCall`, modal de confirmation
- "Centre de Notifications" : 6 dernières alertes (recentAlerts) avec dot couleur par type
- Liste des tâches existante (TaskCard inchangé)

#### Module 2 — Gouvernante (HousekeepingModule)
- Filtre : `tasks.filter(t.type === 'request' && title ∈ [Ménage, Ne pas déranger, Fin ne pas déranger, Réassort minibar])`
- Tri priorité : 🔴 Départs (locRef ∈ checkoutRefs du jour) → 🟣 VIP (details contient "VIP") → 🟠 Stay-over
- Chambre en `text-2xl font-black` (très visible)
- Boutons statut `h-12` : Prendre en charge / Démarrer → Propre / Inspecté (maps to: pending → in_progress → resolved)

#### Module 3 — Maintenance (MaintenanceModule)
- Filtre : `tasks.filter(t.type === 'incident')`
- Tri : safety d'abord (urgent), puis par ancienneté
- Carte avec ring rouge pulsé si `incidentType === 'safety'`
- Photo du ticket affichée si `t.photoUrl` (max-h-40)
- Boutons `h-12` : Je prends le ticket / Résolu / Besoin de pièce (outline)

#### Module 4 — Room Service (RoomServiceModule)
- Filtrage par rôle : barman → `o.loc === 'bar'`, server → `o.loc !== 'bar'`, autres voient tout
- Code couleur : 🟢 Nouveau (pending <10min) / 🟡 En préparation / 🔴 En retard (pending >20min) / 🟢 Prête / Servie
- Alert low-stock minibar si produits `isAvailable === false`
- Items affichés avec quantités
- Notes client affichées en rouge (`bg-[#F87171]/10 text-[#FCA5A5]`)
- Boutons `h-12` : Préparer → Prête → Livrée

#### Module 5 — Réception (ReceptionModule)
- Arrivées/Départs du jour : `locations.filter(loc === 'room' && checkIn/checkOut.slice(0,10) === todayStr)`
- Badge VIP si `guestName` contient "VIP"
- "Fiche Client Light" : apparaît quand on tape une chambre (selectedLocationId), affiche chambre/client/arrivée/départ/téléphone
- "Chatbot escaladé" : conciergeMessages non lus (`!read && sender === 'guest'`)

#### Module 6 — Sécurité (SecurityModule)
- "Alertes Honeypot" : placeholder empty state
- "Registre Objets Trouvés" : liste `lostFound` avec badge Perdu/Trouvé coloré
- "Journal des accès QR sécurité" : placeholder empty state

### Backend — Nouveaux endpoints

#### `src/app/api/hotel/staff-modules/route.ts` (nouveau)
GET `?staffId=<id>` — agrégat parallèle :
- orders (30 dernières)
- locations (200 emplacements)
- conciergeMessages (50 derniers, non lus d'abord)
- lostFound (50 derniers)
- minibar (100 produits)
- recentAlerts (12 dernières)
- Auth via staffId → HotelStaff → hotelId (pas de cookie NextAuth)

#### `src/app/api/hotel/staff-order-action/route.ts` (nouveau)
POST `{ staffId, orderId, status }` — met à jour le statut d'une commande
- Status: preparing / ready / served / cancelled
- Rate limit 30/min/IP
- Valide staff actif + commande appartient au même hôtel

#### `src/app/api/hotel/staff-request-create/route.ts` (nouveau)
POST `{ staffId, type, details, loc?, locRef?, guestName? }` — crée une demande service depuis la PWA staff
- Utilisé par le bouton "Besoin de pièce" du module Maintenance
- Rate limit 20/min/IP
- Valide staff actif ; hotelId dérivé du staff

### Backend — Endpoints modifiés

#### `src/app/api/hotel/staff-tasks/route.ts`
- Type `StaffTask` étendu : ajout `incidentType: string | null` et `photoUrl: string | null`
- Sérialisation des incidents inclut désormais `incidentType: i.type` et `photoUrl: i.photoUrl`
- Sérialisation des requests inclut `incidentType: null` et `photoUrl: null` (pour compat homogène)

#### `src/app/api/hotel/alerts/route.ts`
- Ajout d'un chemin "Staff SOS" avant le chemin Flash Alert et le chemin Client Alert public
- Détection : `typeof b.staffId === 'string' && b.staffId.trim().length > 0`
- Auth via `db.hotelStaff.findUnique({ id: staffId })` → dérive hotelId (PAS de cookie NextAuth)
- Crée une `HotelAlert` avec `type='emergency'`, `qrToken=null`, `locationId=null`, `guestName=staff.name`, `message="SOS déclenché par {name} ({roleLabel})"` (ou message custom fourni)
- Statut initial `'new'` (apparaît dans le wallboard)

### Dockerfile
- `CACHEBUST` mis à jour : `force-2026-12-14-v52-staff-voice-routing-history-escalation` → `force-2026-12-14-v53-staff-dashboard-6-modules`

## Vérifications

- ✅ `bun run lint` : 0 errors, 3 warnings (toutes dans `city-scan-view.tsx` — non liées à ce task)
- ✅ Endpoints testés via curl :
  - `GET /api/hotel/staff-modules` (no staffId) → 400 "staffId requis"
  - `GET /api/hotel/staff-modules?staffId=invalid` → 404 "Employé introuvable"
  - `POST /api/hotel/staff-order-action` (body vide) → 400 "staffId requis"
  - `POST /api/hotel/staff-request-create` (body vide) → 400 "staffId requis"
  - `POST /api/hotel/alerts` (staffId invalid) → 404 "Employé introuvable"
- ✅ Page `/` rend en 200 avec `?hotelStaff=1&hotelId=test`
- ✅ Règles React Hooks respectées (useMemo + useEffect déplacés AVANT les early returns booting/login)

## Règles respectées

- ✅ **Gros boutons** : tous les boutons d'action sont `h-12` minimum (bouton SOS `h-16`)
- ✅ **Code couleur universel** : 🔴 Rouge=Urgent (`#F87171`/`#FCA5A5`), 🟠 Orange=Attention/VIP (`#F59E0B`/`#FCD34D`), 🟢 Vert=Fait (`#10B981`/`#34D399`), 🔵 Bleu=Info (`#A855F7`/`#C084FC`)
- ✅ **Zéro saisie clavier** : aucun nouvel input texte (sauf PIN login existant)
- ✅ **Texte en français** partout
- ✅ **Thème violet premium dark** conservé (mêmes constantes `CARD`, `TEXT_MAIN`, etc.)
- ✅ **Logique existante intacte** : login, polling 5s, voix SpeechSynthesis fr-FR, mode nuit 22h-6h, escalade 10min, badges
- ✅ **state `tasks` réutilisé** : filtrage par type pour housekeeping/maintenance
- ✅ **Zéro saisie absolue** : pas d'inputs cachés, pas de modals avec textarea

## Architecture

- **Auth PWA staff** : par `staffId` (query param), pas par cookie NextAuth. Le `staffId` est résolu via `HotelStaff.findUnique({ id })` → dérive `hotelId`. Pattern cohérent avec `/api/hotel/staff-tasks`, `/api/hotel/staff-history`, `/api/hotel/staff-action`.
- **Endpoint unifié `/staff-modules`** : 1 appel par poll pour récupérer toutes les données agrégées (orders + locations + concierge + lost-found + minibar + alerts), au lieu de 4 endpoints séparés. Réduit la charge réseau et simplifie le frontend.
- **Endpoints d'action dédiés** : `/staff-order-action` et `/staff-request-create` miroirent les endpoints NextAuth-guarded existants mais avec auth staffId pour permettre à la PWA d'agir.

## Fichiers modifiés/créés

```
M  src/components/feedbackpro/hotel-staff-view.tsx        (1424 → 2692 lignes)
M  src/app/api/hotel/staff-tasks/route.ts                 (+incidentType, +photoUrl)
M  src/app/api/hotel/alerts/route.ts                      (+chemin Staff SOS)
A  src/app/api/hotel/staff-modules/route.ts               (nouvel endpoint agrégat)
A  src/app/api/hotel/staff-order-action/route.ts          (nouvel endpoint)
A  src/app/api/hotel/staff-request-create/route.ts        (nouvel endpoint)
M  Dockerfile                                             (CACHEBUST v52 → v53)
A  agent-ctx/MODULES-1-staff-dashboard-6-modules.md       (ce fichier)
```

## Commandes exécutées

```bash
bun run lint          # 0 errors, 3 warnings (city-scan-view.tsx — non liées)
git add -A
git commit -m "feat: Dashboard complet PWA staff — 6 modules (Gouvernante, Maintenance, Room Service, Réception, Sécurité, Dashboard global)"
git push origin main
```
