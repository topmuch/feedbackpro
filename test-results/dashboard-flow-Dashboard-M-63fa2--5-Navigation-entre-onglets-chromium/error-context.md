# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dashboard-flow.spec.ts >> Dashboard Mairie Ville Connectée >> 5. Navigation entre onglets
- Location: tests/e2e/dashboard-flow.spec.ts:66:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/login?sector=city
Call log:
  - navigating to "http://localhost:3000/login?sector=city", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test'
  2  | 
  3  | // ============================================================
  4  | // Tests E2E — Dashboard Mairie Ville Connectée
  5  | // ------------------------------------------------------------
  6  | // Couvre les parcours critiques du dashboard mairie :
  7  | //   1. Login mairie → dashboard s'affiche
  8  | //   2. Onglet SLA & Performance → contenu
  9  | //   3. Onglet Chefs de Quartier → liste communes
  10 | //   4. Onglet Paramètres → carte Coordonnées mairie
  11 | //   5. Navigation entre onglets
  12 | // ============================================================
  13 | 
  14 | test.describe('Dashboard Mairie Ville Connectée', () => {
  15 |   test.beforeEach(async ({ page }) => {
  16 |     // Login via la page sectorisée Ville Connectée
> 17 |     await page.goto('/login?sector=city')
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/login?sector=city
  18 |     await page.getByRole('textbox', { name: /Email/i }).fill('oni@gmail.com')
  19 |     await page.getByRole('textbox', { name: /Mot de passe/i }).fill('Love1968@')
  20 |     await page.getByRole('button', { name: /Se connecter/i }).click()
  21 |     // Attendre que le dashboard se charge
  22 |     await expect(page.locator('h1')).toContainText(/Ville Connectée/i, { timeout: 15_000 })
  23 |   })
  24 | 
  25 |   // Helper : clique un bouton de la sidebar en scrollant si nécessaire
  26 |   async function clickNavButton(page: import('@playwright/test').Page, name: string) {
  27 |     const btn = page.locator('button', { hasText: name }).first()
  28 |     await btn.scrollIntoViewIfNeeded()
  29 |     await btn.click()
  30 |   }
  31 | 
  32 |   test('1. Login → dashboard s\'affiche avec les onglets', async ({ page }) => {
  33 |     // Les onglets principaux doivent être visibles dans la sidebar nav
  34 |     await expect(page.locator('nav button', { hasText: "Vue d'ensemble" })).toBeVisible({ timeout: 10_000 })
  35 |     await expect(page.locator('nav button', { hasText: 'SLA' })).toBeVisible()
  36 |     await expect(page.locator('nav button', { hasText: 'Chefs de Quartier' })).toBeVisible()
  37 |     await expect(page.locator('nav button', { hasText: 'Paramètres' })).toBeVisible()
  38 |   })
  39 | 
  40 |   test('2. Onglet SLA & Performance', async ({ page }) => {
  41 |     await clickNavButton(page, 'SLA')
  42 |     await expect(page.getByRole('heading', { name: /SLA & Performance/i })).toBeVisible({ timeout: 10_000 })
  43 |     // Les tables doivent être présentes
  44 |     await expect(page.getByRole('heading', { name: /Par service/i })).toBeVisible()
  45 |     await expect(page.getByRole('heading', { name: /Par catégorie/i })).toBeVisible()
  46 |   })
  47 | 
  48 |   test('3. Onglet Chefs de Quartier', async ({ page }) => {
  49 |     await clickNavButton(page, 'Chefs de Quartier')
  50 |     await expect(page.getByRole('heading', { name: /Chefs de Quartier/i })).toBeVisible({ timeout: 10_000 })
  51 |     // La barre de recherche doit être présente
  52 |     await expect(page.getByRole('textbox', { name: /Rechercher une commune/i })).toBeVisible()
  53 |     // Les départements doivent s'afficher
  54 |     await expect(page.getByRole('heading', { name: /Dakar/i }).first()).toBeVisible()
  55 |   })
  56 | 
  57 |   test('4. Onglet Paramètres → Coordonnées mairie', async ({ page }) => {
  58 |     await clickNavButton(page, 'Paramètres')
  59 |     await expect(page.getByRole('heading', { name: /Paramètres/i }).first()).toBeVisible({ timeout: 10_000 })
  60 |     // La carte "Coordonnées mairie" peut nécessiter du scroll + temps de chargement API
  61 |     const coordHeading = page.getByText(/COORDONNÉES MAIRIE/i)
  62 |     await coordHeading.scrollIntoViewIfNeeded().catch(() => {})
  63 |     await expect(coordHeading.first()).toBeVisible({ timeout: 20_000 })
  64 |   })
  65 | 
  66 |   test('5. Navigation entre onglets', async ({ page }) => {
  67 |     // Vue d'ensemble → SLA → Chefs → Paramètres → retour Vue d'ensemble
  68 |     await clickNavButton(page, 'SLA')
  69 |     await expect(page.getByRole('heading', { name: /SLA & Performance/i })).toBeVisible({ timeout: 10_000 })
  70 | 
  71 |     await clickNavButton(page, 'Chefs de Quartier')
  72 |     await expect(page.getByRole('heading', { name: /Chefs de Quartier/i })).toBeVisible({ timeout: 10_000 })
  73 | 
  74 |     await clickNavButton(page, 'Vue d')
  75 |     await expect(page.locator('h2', { hasText: 'Vue d' }).first()).toBeVisible({ timeout: 10_000 })
  76 |   })
  77 | })
  78 | 
```