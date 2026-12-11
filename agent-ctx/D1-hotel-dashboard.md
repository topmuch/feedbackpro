# D1 — hotel-dashboard.tsx : dietTags, Flash du jour, modération avis vocaux, reviewsCount

**Agent :** D1 (hotel-dashboard)
**Fichier modifié :** `src/components/feedbackpro/hotel-dashboard.tsx` (seul fichier touché, 3015 → ~3199 lignes)

## Contexte
Le backend expose déjà : `dietTags` (CSV) sur les items menu, `flashMessage` sur les settings hôtel, `moderation` sur les capsules vocales (PATCH `/api/hotel/capsule`), `reviewsCount` sur les lieux touristiques. Ce task ajoute la prise en charge côté dashboard hotelier.

## Modifications (par ordre d'apparition dans le fichier)

### Types (~lignes 129–206)
- `HotelMenuItem` : ajout `dietTags: string | null` (CSV).
- `HotelTouristPlace` : ajout `reviewsCount: number`.
- `HotelVoiceReview` : ajout `moderation?: string` ('pending' | 'approved' | 'rejected').
- `HotelSettings` : ajout `flashMessage: string | null`.

### Constantes (~lignes 261–319)
- `MENU_DIET_TAGS` (vegetarian / gluten-free / halal + labels FR) et `MENU_DIET_LABELS` (dérivé).
- `VOICE_MOD_INFO` (badges modération : pending→"En attente" ambre, approved→"Publié" vert, rejected→"Rejeté" rouge) et `VOICE_MOD_FILTERS` (Tous / En attente / Approuvés / Rejetés).

### Task 1 — MenuTab (~1560–1770, ~1850–1872)
- Form state : `dietTags: [] as string[]` ; `toggleDiet()` miroir de `toggleVisible()`.
- `openAdd` reset `dietTags: []` ; `openEdit` init via `(item.dietTags ?? '').split(',').map(s => s.trim()).filter(Boolean)`.
- Payload POST/PATCH (handleSave) : `dietTags: [...form.dietTags]` (toujours envoyé, tableau vide = suppression des tags en PATCH).
- UI dialog : section "Régimes alimentaires" avec 3 checkboxes stylées exactement comme les checkboxes de visibilité room/restaurant/pool (`accent-[#06B6D4]`, bordure turquoise si cochée).
- Liste menu : chips verts `bg-[#059669]/10 text-[#059669]` sous le nom du plat, dérivés du CSV.

### Task 2 — SettingsTab (~2954–3140)
- Form state + init : `flashMessage: h.flashMessage ?? ''`.
- PATCH payload : `flashMessage: form.flashMessage.trim() || null` (chaîne vide → null = effacement).
- UI : nouvelle section "Flash du jour" (carte border `#EAE5DC`, même style que le bloc Logo/SEO) entre Logo et SEO — Textarea maxLength 200, compteur `(n/200)`, placeholder "Ex: Happy Hour au bar : -20% sur les cocktails jusqu'à 20h".

### Task 3 — VoiceReviewsTab (~1481–1641)
- État local `items` (sync via `useEffect` sur le prop `capsules`, rechargé toutes les 30 s par le parent).
- Filtres chips : Tous / En attente / Approuvés / Rejetés (useState, défaut "Tous", style identique aux onglets QRCodesTab).
- Badge modération sur chaque capsule (`VOICE_MOD_INFO`) — modération absente traitée comme 'pending'.
- Boutons contextuels : "Approuver" (vert `#059669`) visible si mod ≠ approved ; "Rejeter" (outline rouge `#DC2626`) visible si mod ≠ rejected. `PATCH /api/hotel/capsule` body `{ capsuleId, moderation }`, boutons disabled + Loader2 pendant l'appel, toast succès/erreur via `useToast` (déjà importé), mise à jour locale par map.
- Stats : grille résumé passée de 3 à 4 cartes (`grid-cols-2 sm:grid-cols-4`) avec "En attente" (ambre) + bandeau `{n} avis en attente de validation…` si n > 0.

### Task 4 — TourismTab (~2324–2522)
- Form state : `reviewsCount: ''` ; `openAdd` reset `''` ; `openEdit` init `String(p.reviewsCount ?? 0)`.
- Payload POST/PATCH : `reviewsCount: Math.max(0, Number(form.reviewsCount) || 0)`.
- UI dialog : Input number (min 0, step 1, placeholder "Ex: 23") label "Nombre de clients y étant allés", placé après Distance/Temps à pied.
- Bonus carte lieu : chip vert "Vu par N client(s)" avec icône Users si `reviewsCount > 0`.

## Contrats API (payloads envoyés)
| API | Méthode | Clés payload |
|---|---|---|
| `/api/hotel/menu` | POST | name, description, category, price, photoUrl, availableAt, **dietTags: string[]**, prepTime, isFeatured |
| `/api/hotel/menu/[id]` | PATCH | idem POST (dont **dietTags: string[]**, `[]` possible pour vider) |
| `/api/hotel/settings` | PATCH | name, phone, whatsapp, emergencyPhone, conciergePhone, googleReviewUrl, logoUrl, **flashMessage: string \| null**, seoTitle, seoDescription, seoKeywords |
| `/api/hotel/capsule` | PATCH | **{ capsuleId: string, moderation: 'approved' \| 'rejected' }** |
| `/api/hotel/tourism` | POST | name, category, description, distance, walkingTime, photoUrl, **reviewsCount: number**, isFeatured |
| `/api/hotel/tourism/[id]` | PATCH | idem POST (dont **reviewsCount: number**) |

## Vérifications
- `bun run lint` : **0 erreur**, 3 warnings pré-existants uniquement (city-scan-view.tsx, non touché). Aucun nouveau problème.
- `bunx tsc --noEmit` : la seule erreur du fichier hotel-dashboard.tsx est pré-existante (ligne ~679, `ImgSmart sources={HOTELHUB_LOGO}` — string vs string[], code sidebar non touché). Toutes mes modifications sont type-clean.
- Dev server non lancé, pas de git, aucun autre fichier modifié.
