# SERVICE-UX-1 — Refonte UX Ménage / Spa / Blanchisserie + Récap + Succès

**Agent** : Z.ai Code (main agent)
**Date** : 2025-12-15
**Task ID** : SERVICE-UX-1
**Statut** : ✅ Terminé — lint OK (0 erreurs), compilation serveur de dev OK (HTTP 200)

---

## Résumé

Refonte complète du composant `ServiceRequests` de la PWA hôtelière
(`src/components/feedbackpro/hotel-scan-view.tsx`) et ajout d'un onglet
dashboard « Tarifs Services » (`src/components/feedbackpro/hotel-dashboard.tsx`).

L'objectif : remplacer les simples `<textarea>` par des formulaires à
**boutons larges**, **sélecteurs de quantité**, **catalogue de soins**,
et ajouter un **écran de récapitulatif** + un **écran de succès** pour
toutes les demandes de service (ménage, spa, blanchisserie, réveil).

---

## Fichiers modifiés

### 1. `src/components/feedbackpro/hotel-scan-view.tsx`

Composant `ServiceRequests` (lignes ~3850-4716 après refactor) :

**Nouveaux états ajoutés :**
```ts
const [phase, setPhase] = useState<'form' | 'recap' | 'success'>('form')
const [successRef, setSuccessRef] = useState('')
const [hkActions, setHkActions] = useState<Set<string>>(new Set())
const [hkTime, setHkTime] = useState('Maintenant')
const [hkTimeCustom, setHkTimeCustom] = useState('')
const [laundryQty, setLaundryQty] = useState<Record<string, number>>({})
const [laundryPickup, setLaundryPickup] = useState('')
const [laundryDelivery, setLaundryDelivery] = useState('')
const [spaTreatment, setSpaTreatment] = useState<string | null>(null)
const [spaDate, setSpaDate] = useState('')
const [spaTime, setSpaTime] = useState('')
const [spaPersons, setSpaPersons] = useState(1)
```

**État supprimé :**
- `guestName` / `setGuestName` (le nom du client vient désormais de
  `location.guestName` — le champ « Nom » a été retiré de l'UI).

**Nouvelles constantes :**
- `HK_QUICK_ACTIONS` — 5 actions de ménage (🛏️ Refaire le lit, 🧻
  Serviettes, 🧴 Produits, 🧹 Ménage complet, 🚫 Ne pas déranger avec
  badge rouge `danger`).
- `HK_TIMES` — créneaux `['Maintenant', '14h00', '16h00', 'Autre']`
  (le dernier ouvre un `<input>` texte).
- `LAUNDRY_PICKUP_TIMES` — `["Aujourd'hui 14h", "Aujourd'hui 16h", "Demain 10h"]`.
- `LAUNDRY_DELIVERY_TIMES` — `['Demain 18h', 'Après-demain 10h']`.
- `SPA_TREATMENTS` — 5 soins (Massage relaxant/profond, Soin du visage,
  Gommage corps, Enveloppement algues) avec photos Unsplash, durée,
  prix, et mapping `apiTreatment` vers les valeurs valides de
  `/api/hotel/spa-bookings` (`massage | facial | hammam | other`).
- `SPA_TIME_SLOTS` — `['10h00', '11h00', '14h00', '15h00', '16h00', '17h00']`.
- `TODAY_STR` — date du jour `YYYY-MM-DD` (attribut `min` du champ date spa).
- `laundryTotal` — total calculé (somme qty × prix) en `useMemo`-free
  dérivé (recalculé à chaque render).

**Nouvelles fonctions helper :**
- `toggleHkAction(id)` — bascule une action ménage dans le `Set`.
- `fmtSpaDate(iso)` — `YYYY-MM-DD` → `JJ/MM`.
- `buildRequestPayload()` — compile `details`, `preferredTime`,
  `recapSummary`, `successSummary` selon le `selectedType`. Le format
  des `details` suit exactement le cahier des charges :
  - Ménage : `"Ménage: 🛏️ Refaire le lit, 🧻 Serviettes — Heure: 14h00"`
  - Blanchisserie : `"Blanchisserie: 2 Chemise, 1 Pantalon — Total: 4800 FCFA — Ramassage: Aujourd'hui 14h — Livraison: Demain 18h"`
  - Spa : `"Spa: Massage relaxant (60min) — 25 000 FCFA — Date: 15/12 — Heure: 14h00 — 1 personne"`
  - Réveil : JSON structuré (`{kind, time, method, music, coffee, morning, summary}`) — compat dashboard/wallboard conservée.
- `buildRecapItems()` — liste `{label, value}` pour l'écran récap.
- `validateForm()` — renvoie un message d'erreur ou `null` (ex. :
  « Ajoutez au moins un article à laver. »).
- `goToRecap()` — valide puis `setPhase('recap')`.
- `handleConfirm()` — POST `/api/hotel/requests` (+ POST
  `/api/hotel/spa-bookings` en parallèle pour le spa), puis
  `setPhase('success')` + `setSuccessRef(ref)`.
- `selectType(id)` — `setSelectedType` + reset `phase`/`successRef`.

**Ménage (housekeeping) — nouveau rendu :**
- Grille 2 colonnes de boutons `h-14` (emoji + libellé), multi-sélection.
- Le bouton « Ne pas déranger » a un style `danger` (rouge `#DC2626`
  quand actif, bordure rouge sinon).
- Sélecteur de créneau : 4 boutons `h-12`, « Autre » révèle un input texte.

**Blanchisserie (laundry) — nouveau rendu :**
- Liste d'articles avec boutons `[−] [qty] [+]` (size-10), prix et délai
  affichés inline. L'ancien bloc « Estimation tarifs & délais » a été
  supprimé (intégré au sélecteur).
- Total estimé en bandeau violet (`p.chipOn`) quand `laundryTotal > 0`.
- 3 boutons de ramassage + 2 boutons de livraison.

**Spa — nouveau rendu :**
- Catalogue de 5 cartes (photo 64×64, libellé, durée · prix, bouton
  toggle `Plus`/`Check`).
- `<input type="date" min={TODAY_STR}>`.
- 6 créneaux horaires en grille 3 colonnes.
- Sélecteur de personnes `[−] [N] [+]` (1 à 8).

**Réveil (wakeup) — refactor :**
- Conservé à l'identique fonctionnellement, mais les checkboxes ont
  été remplacées par des **boutons toggle** (café + options matinales)
  pour respecter le « zéro clavier ».

**Écran RÉCAP (tous types) :**
- Titre « 📋 Récapitulatif de votre demande » + image du service.
- Liste `label: value` (actions, articles + total, soin + date, etc.).
- Résumé texte (le `successSummary`).
- 2 boutons `h-14` : « ✏️ Modifier » (`setPhase('form')`) et
  « ✅ Confirmer » (`handleConfirm`).

**Écran SUCCÈS :**
- Grand cercle vert `bg-[#10B981]/15` avec `CheckCircle2`.
- « Demande envoyée ! » + `successSummary` + `N° de suivi : {ref}`.
- Bouton « 🏠 Retour à l'accueil » → `onBack()`.

**Bouton d'action principal du formulaire :**
- Changé de « Envoyer la demande » → « Voir le récapitulatif »
  (icône `ArrowRight`), appelle `goToRecap()`.

**`toggleDnd`** : `guestName.trim() || undefined` → `location.guestName ?? undefined`.

### 2. `src/components/feedbackpro/hotel-dashboard.tsx`

**NavId** : ajout de `'serviceprices'` au type union.

**NAV_SECTIONS** : nouvel item dans la section « Services » :
```ts
{ id: 'serviceprices' as NavId, label: 'Tarifs Services', short: 'Tarifs', icon: BadgePercent },
```

**Rendu principal** : nouvelle branche
`{activeNav === 'serviceprices' && <ServicePricesTab />}`.

**Nouveau composant `ServicePricesTab`** (ajouté en fin de fichier) :
- 3 sections éditables : **Blanchisserie** (table article/prix/délai),
  **Spa** (table soin/durée/prix), **Ménage** (liste emoji+libellé).
- Boutons « + Article / + Soin / + Action » et icône poubelle par ligne.
- Persistance **localStorage** (clé `hotel_service_prices`) — l'API
  n'a pas été modifiée, la PWA utilise les défauts (décision MVP du
  cahier des charges).
- Boutons : « Imprimer » (`window.print()`), « Réinitialiser » (défauts),
  « Enregistrer » (localStorage + toast).
- Bandeau d'info orange `bg-[#FFF7ED]` expliquant le scope MVP.
- Types exportés : `LaundryPriceRow`, `SpaTreatmentRow`,
  `HousekeepingActionRow`, `ServicePricesData`.
- `DEFAULT_SERVICE_PRICES` reflète exactement les constantes côté PWA.

### 3. `Dockerfile`

`CACHEBUST` : `v55-fix-pin-requests-no-pin-on-service` →
`v56-service-ux-recap-success`.

---

## APIs utilisées (aucune modification)

- `POST /api/hotel/requests` — création de la demande (types valides :
  `housekeeping | spa | wakeup | laundry | dnd | dnd_off | …`). Le
  `guestName` est désormais `location.guestName`.
- `POST /api/hotel/spa-bookings` — création d'une réservation spa
  dédiée (en parallèle de la demande générique pour le spa). Le champ
  `treatment` est mappé depuis `SPA_TREATMENTS[].apiTreatment`
  (`massage | facial | hammam | other`).

---

## Conformité au cahier des charges

| Exigence | Statut |
|---|---|
| Ménage : 5 quick actions + time selector + « Autre » input | ✅ |
| Blanchisserie : qty +/− + total + pickup + delivery | ✅ |
| Spa : catalogue 5 soins + date + 6 créneaux + nb personnes | ✅ |
| Récap pour TOUS les types | ✅ |
| Succès avec checkmark + ref + bouton retour | ✅ |
| Suppression du champ « Nom » | ✅ |
| Dashboard : onglet « Tarifs Services » | ✅ |
| Tout en français | ✅ |
| Thème violet premium (`p.card`, `p.textMain`, etc.) | ✅ |
| Boutons larges (h-12 à h-14) | ✅ |
| Rouge = urgence/DND, Vert = succès | ✅ |
| Zéro clavier sauf date / time / « Autre » | ✅ |
| `bun run lint` → 0 erreurs | ✅ |
| Dockerfile CACHEBUST → `v56-service-ux-recap-success` | ✅ |

---

## Vérifications

- `bun run lint` : **0 erreurs**, 3 warnings pré-existants dans
  `city-scan-view.tsx` (non liés).
- Serveur de dev : `GET /?hotel=demo` → **HTTP 200**, compile en 37 ms.
- Les warnings `sonde-ai.ts` (Edge Runtime / `fs`+`path`) sont
  pré-existants et non liés à cette tâche.

---

## Commit

```
feat: Refonte UX Ménage/Spa/Blanchisserie + récap + succès pour toutes les demandes
```

Branche : `main` (push après commit).
