# DASHBOARD-GRID-1 — Refonte Vue d'ensemble (grille de modules)

**Task ID**: `DASHBOARD-GRID-1`
**Agent**: main-agent
**Date**: 2026-12-17
**Commit**: `0a5edae` — `feat: Dashboard refondu — grille de modules + jauges donut + hero bannière`
**Fichiers modifiés**:
- `src/components/feedbackpro/hotel-dashboard.tsx` (OverviewTab + nouveau composant DonutStat ; call site mis à jour pour passer `requests` et `incidents`)
- `Dockerfile` (CACHEBUST `v68-fix-tplId-roommode` → `v69-dashboard-grid-modules`)

## Contexte

Le dashboard hôtelier existant avait un onglet « Vue d'ensemble » (`OverviewTab`) avec un design clair (turquoise/corail, cartes dôme, sparklines, occupation conic-gradient). La demande était de **garder la sidebar verticale intacte** mais de refondre **uniquement** le contenu de l'onglet Overview en s'inspirant d'un dashboard smart-home : hero glassmorphique violet sombre + 4 jauges donut + grille 4×4 de modules glassmorphiques + actions rapides + timeline d'activité récente.

## Decisions d'implémentation

### 1. Props OverviewTab
La signature de `OverviewTab` a été étendue pour accepter `requests: HotelServiceRequest[]` et `incidents: HotelIncident[]` en plus des props existants (`stats`, `orders`, `feedback`, `alerts`, `onAck`, `locations`, `staff`, `onNavigate`). Le call site (lignes 1277–1290) a été mis à jour pour passer ces deux nouvelles props depuis l'état du `HotelDashboard` parent.

### 2. Hero bannière (section 1)
- Carte `bg-[#1A0B2E]/80 backdrop-blur-xl border border-[#A855F7]/15 rounded-2xl p-5 sm:p-6`
- Gauche : médaillon circulaire gradient violet (`from-[#A855F7] to-[#7C3AED]`) avec initiale du nom de l'hôtel (récupéré via `GET /api/hotel/settings`)
- Centre : titre en serif (fallback Georgia/Times New Roman) « Bonjour/Bon après-midi/Bonsoir, [hotelName] »
- Sous-titre : « Bienvenue dans votre espace de supervision. Voici un aperçu de votre activité. »
- Ligne de statut turquoise `#06B6D4` avec point pulsant : « Système actif · Dernière sync : HH:MM » (auto-refresh 30 s)
- Droite : icône `Sparkles` dans un cadre violet + badge « HotelHub »

### 3. Donut stats (section 2) — 4 colonnes
Nouveau composant `DonutStat` (inline SVG, cercle r=28, stroke-dasharray). Couleurs imposées :
- **Commandes du jour** — turquoise `#06B6D4` (filtre `createdAt` >= minuit aujourd'hui)
- **Demandes actives** — amber `#F59E0B` (`status !== 'resolved'`)
- **Avis non lus** — rose `#EC4899` (proxy : avis des dernières 24 h, `HotelFeedback` n'exposant pas d'`isRead`)
- **Incidents ouverts** — rouge `#EF4444` (`status !== 'resolved'`)

Chaque carte donut utilise le même fond glassmorphique violet (`bg-[#1E1235]/80`) que les modules, et le label est en `text-[#A855F7]` uppercase tracking-wider comme spécifié.

### 4. Grille de modules (section 3) — 16 cartes
`MODULES` array conforme au brief (16 entrées, icônes `lucide-react`, couleurs dédiées). Cartes :
- `bg-[#1E1235]/80 backdrop-blur-xl border border-[#A855F7]/10 rounded-2xl p-4`
- Hover : `hover:-translate-y-0.5 hover:border-[#A855F7]/30 hover:shadow-lg hover:shadow-[#A855F7]/10`
- Icône circulaire `size-12` avec fond coloré translucide `${color}22` et ombre colorée
- Halo coloré en arrière-plan (apparaît au survol)
- Flèche `ChevronRight` en haut à droite qui se décale au survol
- Layout responsive : `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`

`handleModuleClick` :
- `wallboard-admin` → `window.open('/hotel-wallboard-admin', '_blank', 'noopener,noreferrer')`
- `wallboard-kitchen` → `window.open('/hotel-wallboard-kitchen', '_blank', 'noopener,noreferrer')` (sécurité future)
- Autres → `onNavigate(id as NavId)`

### 5. Quick actions (section 4) — 2×2 → 4 colonnes
4 boutons : « 📲 Scanner QR Code » (filled turquoise), « ➕ Nouvelle commande » (outline), « 🔔 Alerte Flash » (outline), « ⚙️ Paramètres » (outline). Layout `grid-cols-2 sm:grid-cols-4`. Le bouton filled utilise `bg-[#06B6D4] text-white shadow-md shadow-[#06B6D4]/30`.

### 6. Activité récente (section 5) — timeline
Carte blanche classique (`bg-white border border-[#E3E8F4]`) avec timeline verticale. Fusionne les 12 dernières entrées de `orders`, `requests`, `incidents` (+ 6 `feedback`), trie par `createdAt` DESC, garde les 5 premières. Chaque entrée :
- Icône `size-9` colorée selon le type (UtensilsCrossed/Bell/AlertTriangle/Star)
- Connecteur vertical entre entrées (`w-px bg-[#E3E8F4]`)
- Titre + description + time ago via `timeAgo()` helper existant
- Scroll `max-h-96 overflow-y-auto` avec scrollbar stylisée

## Comportements conservés
- **Sidebar verticale** : aucune modification (NAV_SECTIONS, WALLBOARD_LINKS, rail repliable, recherche, etc.)
- **Header / fil d'Ariane / mini-stats** : aucun changement
- **Tous les autres onglets** (OrdersTab, RequestsTab, IncidentsTab, FeedbackTab, etc.) : inchangés
- **Polling 30 s** du `HotelDashboard` parent : inchangé — l'OverviewTab reçoit les nouvelles données en continu
- **Notifications sonores / vocales** : inchangées (gérées au niveau du parent)

## Code style / qualité
- TypeScript strict : types `HotelOrder`, `HotelServiceRequest`, `HotelIncident`, `HotelFeedback` réutilisés
- Icônes `lucide-react` : `LayoutDashboard, UtensilsCrossed, Bell, AlertTriangle, Star, AudioLines, Monitor, ShoppingBag, Wine, CalendarHeart, Image as ImageIcon, QrCode, MapPinned, PackageOpen, Users, Settings, Sparkles, ChevronRight, Clock` — toutes déjà importées dans le fichier
- `useMemo` pour tous les calculs dérivés (todayOrders, activeRequests, unreadFeedback, unresolvedIncidents, recentActivity)
- `useEffect` pour le fetch du nom de l'hôtel (avec flag `active` pour éviter les setState post-unmount) et pour l'horloge 30 s
- Cleanup des timers dans les `useEffect`
- Français pour tous les libellés
- Aucun emoji ajouté dans le code source en dehors des quick actions (imposé par le brief)

## Vérifications
- `bun run lint` → **0 erreurs, 4 warnings** (tous dans `city-scan-view.tsx` et `hotel-scan-view.tsx`, NON liés à ce changement)
- Compilation Next.js : `✓ Compiled in 1930ms` puis `GET / 200 in 271ms`
- Push GitHub : `30a5136..0a5edae main -> main`

## Notes pour les agents suivants
- Les helpers `DomeStatCard` et `KpiCard` (ancien design OverviewTab) sont toujours définis dans le fichier mais ne sont plus utilisés par OverviewTab. Ils n'ont pas été supprimés : ils peuvent servir à d'autres vues ou être retirés lors d'un prochain nettoyage. ESLint ne les signale pas car ce sont des déclarations de fonction (pas de `no-unused-vars` sur les function declarations avec la config Next.js par défaut).
- `HotelFeedback` n'a pas de champ `isRead`. Le « Avis non lus » du donut est un proxy (avis des dernières 24 h). Si un futur agent ajoute un vrai `isRead` à `HotelFeedback`, il faudra mettre à jour le filtre `unreadFeedback`.
- Le nom de l'hôtel est fetché via `GET /api/hotel/settings` au montage de `OverviewTab`. Si l'API échoue, fallback sur la chaîne `'Hôtel'` (initiale `H`).
