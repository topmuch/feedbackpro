import { test, expect } from '@playwright/test'

// ============================================================
// Tests E2E — Dashboard Mairie Ville Connectée
// ------------------------------------------------------------
// Couvre les parcours critiques du dashboard mairie :
//   1. Login mairie → dashboard s'affiche
//   2. Onglet SLA & Performance → contenu
//   3. Onglet Chefs de Quartier → liste communes
//   4. Onglet Paramètres → carte Coordonnées mairie
//   5. Navigation entre onglets
// ============================================================

test.describe('Dashboard Mairie Ville Connectée', () => {
  test.beforeEach(async ({ page }) => {
    // Login via la page sectorisée Ville Connectée
    await page.goto('/login?sector=city')
    await page.getByRole('textbox', { name: /Email/i }).fill('oni@gmail.com')
    await page.getByRole('textbox', { name: /Mot de passe/i }).fill('Love1968@')
    await page.getByRole('button', { name: /Se connecter/i }).click()
    // Attendre que le dashboard se charge
    await expect(page.locator('h1')).toContainText(/Ville Connectée/i, { timeout: 15_000 })
  })

  // Helper : clique un bouton de la sidebar en scrollant si nécessaire
  async function clickNavButton(page: import('@playwright/test').Page, name: string) {
    const btn = page.locator('button', { hasText: name }).first()
    await btn.scrollIntoViewIfNeeded()
    await btn.click()
  }

  test('1. Login → dashboard s\'affiche avec les onglets', async ({ page }) => {
    // Les onglets principaux doivent être visibles dans la sidebar nav
    await expect(page.locator('nav button', { hasText: "Vue d'ensemble" })).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('nav button', { hasText: 'SLA' })).toBeVisible()
    await expect(page.locator('nav button', { hasText: 'Chefs de Quartier' })).toBeVisible()
    await expect(page.locator('nav button', { hasText: 'Paramètres' })).toBeVisible()
  })

  test('2. Onglet SLA & Performance', async ({ page }) => {
    await clickNavButton(page, 'SLA')
    await expect(page.getByRole('heading', { name: /SLA & Performance/i })).toBeVisible({ timeout: 10_000 })
    // Les tables doivent être présentes
    await expect(page.getByRole('heading', { name: /Par service/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Par catégorie/i })).toBeVisible()
  })

  test('3. Onglet Chefs de Quartier', async ({ page }) => {
    await clickNavButton(page, 'Chefs de Quartier')
    await expect(page.getByRole('heading', { name: /Chefs de Quartier/i })).toBeVisible({ timeout: 10_000 })
    // La barre de recherche doit être présente
    await expect(page.getByRole('textbox', { name: /Rechercher une commune/i })).toBeVisible()
    // Les départements doivent s'afficher
    await expect(page.getByRole('heading', { name: /Dakar/i }).first()).toBeVisible()
  })

  test('4. Onglet Paramètres → Coordonnées mairie', async ({ page }) => {
    await clickNavButton(page, 'Paramètres')
    // Attendre que l'onglet se charge (le titre Paramètres peut apparaître plusieurs fois)
    await page.waitForTimeout(2000)
    // Scroller vers le bas pour trouver la carte Coordonnées mairie
    await page.mouse.wheel(0, 800)
    await page.waitForTimeout(1000)
    // La carte "Coordonnées mairie" doit finir par apparaître (après chargement API)
    const coordHeading = page.getByText(/COORDONNÉES MAIRIE/i)
    await expect(coordHeading.first()).toBeVisible({ timeout: 20_000 })
  })

  test('5. Navigation entre onglets', async ({ page }) => {
    // Vue d'ensemble → SLA → Chefs → Paramètres → retour Vue d'ensemble
    await clickNavButton(page, 'SLA')
    await expect(page.getByRole('heading', { name: /SLA & Performance/i })).toBeVisible({ timeout: 10_000 })

    await clickNavButton(page, 'Chefs de Quartier')
    await expect(page.getByRole('heading', { name: /Chefs de Quartier/i })).toBeVisible({ timeout: 10_000 })

    await clickNavButton(page, 'Vue d')
    await expect(page.locator('h2', { hasText: 'Vue d' }).first()).toBeVisible({ timeout: 10_000 })
  })
})
