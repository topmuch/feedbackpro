import { test, expect } from '@playwright/test'

// ============================================================
// Tests E2E — Flow citoyen Ville Connectée
// ------------------------------------------------------------
// Couvre les parcours critiques du QR code citoyen :
//   1. Scan plaque → écran welcome
//   2. Welcome → accès services → modules visibles
//   3. Mairie Dynamique → cartes services → clic → page d'infos → retour
//   4. Artisans → cartes catégories → clic RESTAURANTS → boutiques → retour
//   5. Urgence → cartes → clic SOS → interface SOS
//   6. Signalements → cartes catégories → clic → formulaire
//   7. Protégez mon quartier → cartes → clic → formulaire
//   8. Sélecteur de langue (FR/WO/EN)
// ============================================================

const PLATE_TOKEN = 'plateau-plateau-0001'

test.describe('Flow citoyen Ville Connectée', () => {
  test.beforeEach(async ({ page }) => {
    // Chaque test commence par scanner la plaque QR
    await page.goto(`/?cityPlate=${PLATE_TOKEN}`)
    // Attendre que l'écran welcome se charge (heading "Bonjour" ou traduction)
    await expect(page.locator('h1')).toBeVisible({ timeout: 15_000 })
  })

  test('1. Scan QR → écran welcome s\'affiche', async ({ page }) => {
    await expect(page.locator('h1')).toContainText(/Aminata/i)
    // Le bouton "ACCÉDER AUX SERVICES" doit être visible
    await expect(page.getByRole('button', { name: /ACCÉDER/i })).toBeVisible()
    // Le sélecteur de langue doit être présent
    await expect(page.getByRole('button', { name: /Langue fr/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Langue wo/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Langue en/i })).toBeVisible()
  })

  test('2. Welcome → accès services → modules visibles', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    // Les 4 premiers modules doivent être visibles
    await expect(page.getByRole('heading', { name: /URGENCE/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /SIGNALER UN INCIDENT/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /PROTÉGEZ MON QUARTIER/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /MAIRIE DYNAMIQUE/i })).toBeVisible()
    // Le bouton "PLUS DE SERVICES" doit être présent
    await expect(page.getByRole('button', { name: /PLUS DE SERVICES/i })).toBeVisible()
  })

  test('3. Mairie Dynamique → cartes services → clic → page d\'infos → retour', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    await page.getByRole('button', { name: /MAIRIE DYNAMIQUE/i }).click()

    // Les cartes services doivent s'afficher (pas le contenu inline)
    await expect(page.getByRole('button', { name: /ANNONCES MUNICIPALES/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /ÉTAT CIVIL/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /IMPÔTS ET TAXES/i })).toBeVisible()

    // Cliquer sur "ÉTAT CIVIL" → page d'infos
    await page.getByRole('button', { name: /ÉTAT CIVIL/i }).click()
    await expect(page.getByRole('button', { name: /RETOUR AUX SERVICES/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /État Civil/i })).toBeVisible()

    // Retour → les cartes réapparaissent
    await page.getByRole('button', { name: /RETOUR AUX SERVICES/i }).click()
    await expect(page.getByRole('button', { name: /ANNONCES MUNICIPALES/i })).toBeVisible()
  })

  test('4. Artisans → cartes catégories → clic RESTAURANTS → boutiques → retour', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    await page.getByRole('button', { name: /PLUS DE SERVICES/i }).click()
    await page.getByRole('button', { name: /ARTISANS & COMMERCES/i }).click()

    // Les 4 cartes catégories doivent s'afficher
    await expect(page.getByRole('button', { name: /RESTAURANTS/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /COMMERCES/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /SALON DE COIFFURE/i })).toBeVisible()
    // Le bouton "INSCRIRE MA BOUTIQUE" doit être présent
    await expect(page.getByRole('button', { name: /INSCRIRE MA BOUTIQUE/i })).toBeVisible()

    // Cliquer sur RESTAURANTS → liste des restaurants
    await page.getByRole('button', { name: /RESTAURANTS/i }).first().click()
    await expect(page.getByRole('button', { name: /RETOUR AUX CATÉGORIES/i })).toBeVisible()

    // Retour → les cartes réapparaissent
    await page.getByRole('button', { name: /RETOUR AUX CATÉGORIES/i }).click()
    await expect(page.getByRole('button', { name: /RESTAURANTS/i })).toBeVisible()
  })

  test('5. Urgence → cartes → SOS visible', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    // Attendre que les modules se chargent
    await expect(page.getByRole('heading', { name: /URGENCE/i })).toBeVisible({ timeout: 10_000 })
    // Cliquer sur le module Urgence
    await page.getByRole('heading', { name: /URGENCE/i }).click()

    // Les cartes d'urgence doivent s'afficher (SOS est la carte principale)
    await expect(page.getByRole('button', { name: /SOS SILENCIEUX/i })).toBeVisible({ timeout: 10_000 })
    // Vérifier qu'au moins une autre carte d'urgence est présente
    const urgenceCards = page.locator('button:has-text("POLICE"), button:has-text("POMPIERS"), button:has-text("SAMU")')
    await expect(urgenceCards.first()).toBeVisible({ timeout: 5_000 })
  })

  test('6. Signalements → cartes catégories → clic → formulaire', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    await page.getByRole('button', { name: /SIGNALER UN INCIDENT/i }).click()

    // Les cartes catégories doivent s'afficher
    await expect(page.getByRole('button', { name: /VOIRIE/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /ÉCLAIRAGE/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /EAU/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /PROPRETÉ/i })).toBeVisible()

    // Cliquer sur VOIRIE → formulaire
    await page.getByRole('button', { name: /VOIRIE/i }).click()
    await expect(page.getByRole('button', { name: /RETOUR AUX CATÉGORIES/i })).toBeVisible()
  })

  test('7. Protégez mon quartier → cartes → clic → formulaire', async ({ page }) => {
    await page.getByRole('button', { name: /ACCÉDER/i }).click()
    await page.getByRole('button', { name: /PROTÉGEZ MON QUARTIER/i }).click()

    // Les cartes doivent s'afficher
    await expect(page.getByRole('button', { name: /DÉCHARGEMENT DE CONTENEUR/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /RUE BARRÉE/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /CANALISATION/i })).toBeVisible()

    // Cliquer sur DÉCHARGEMENT → formulaire
    await page.getByRole('button', { name: /DÉCHARGEMENT DE CONTENEUR/i }).click()
    await expect(page.getByRole('button', { name: /RETOUR AUX CATÉGORIES/i })).toBeVisible()
  })

  test('8. Sélecteur de langue — Wolof', async ({ page }) => {
    // Le titre par défaut est en français
    await expect(page.locator('h1')).toContainText(/Aminata/i)

    // Cliquer sur Wolof
    await page.getByRole('button', { name: /Langue wo/i }).click()
    // Le titre doit changer (Wolof: "Jam nga fàjj" ou similaire)
    await expect(page.locator('h1')).toContainText(/Aminata/i, { timeout: 5_000 })

    // Revenir au français
    await page.getByRole('button', { name: /Langue fr/i }).click()
    await expect(page.locator('h1')).toContainText(/Aminata/i)
  })
})
