import { expect, test, type Page } from '@playwright/test'

// Produit 2 de DummyJSON (données fixes) : 3 avis à la même date (30 avril 2025),
// 5 étoiles (Savannah Gomez), 4 étoiles (Christian Perez), 1 étoile (Nicholas Bailey).
const PRODUCT = '/produits/2'

const section = (page: Page) => page.getByRole('region', { name: 'Avis clients' })
const authors = (page: Page) => section(page).getByRole('listitem').locator('.review__author')
const sortSelect = (page: Page) => page.getByLabel('Trier les avis')
const bar = (page: Page, name: RegExp) => section(page).getByRole('button', { name })

/** Le HTML est affiché avant que les boutons réagissent (voir e2e/comparer.spec.ts). */
async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const root = document.querySelector('#__nuxt') as (Element & { __vue_app__?: unknown }) | null
    return root?.__vue_app__ !== undefined
  })
}

test.describe('Avis clients sur la fiche produit', () => {
  test('moyenne à une décimale, nombre d’avis, histogramme et liste datée en français', async ({
    page,
  }) => {
    await page.goto(PRODUCT)
    await expect(section(page).getByRole('heading', { name: 'Avis clients' })).toBeVisible()
    // (5 + 4 + 1) / 3 = 3,33 → 3,3
    await expect(section(page).getByText('3,3', { exact: true })).toBeVisible()
    await expect(section(page).getByText(/moyenne de 3 avis/)).toBeVisible()
    await expect(bar(page, /^5 étoiles : 1 avis \(34 %\)/)).toBeVisible()
    await expect(bar(page, /^3 étoiles : 0 avis \(0 %\)/)).toBeVisible()
    await expect(authors(page)).toHaveText(['Savannah Gomez', 'Christian Perez', 'Nicholas Bailey'])
    await expect(section(page).locator('time').first()).toHaveText('30 avril 2025')
    await expect(section(page).locator('time').first()).toHaveAttribute(
      'datetime',
      '2025-04-30T09:41:02.053Z',
    )
  })

  test('tri : URL mise à jour, aucun appel réseau, la page ne remonte pas', async ({ page }) => {
    await page.goto(PRODUCT)
    await waitForHydration(page)
    await section(page).scrollIntoViewIfNeeded()
    const scrollBefore = await page.evaluate(() => window.scrollY)
    expect(scrollBefore).toBeGreaterThan(0)

    const requests: string[] = []
    page.on('request', (request) => {
      if (/dummyjson\.com\/products|_payload/.test(request.url())) requests.push(request.url())
    })

    await sortSelect(page).selectOption('note_asc')
    await expect(page).toHaveURL(/\/produits\/2\?avis_tri=note_asc$/)
    await expect(authors(page)).toHaveText(['Nicholas Bailey', 'Christian Perez', 'Savannah Gomez'])

    await sortSelect(page).selectOption('note_desc')
    await expect(authors(page)).toHaveText(['Savannah Gomez', 'Christian Perez', 'Nicholas Bailey'])

    expect(requests).toEqual([])
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThan(5)
  })

  test('filtre au clavier par l’histogramme : plusieurs notes, aria-pressed, URL', async ({
    page,
  }) => {
    await page.goto(PRODUCT)
    await waitForHydration(page)

    await bar(page, /^5 étoiles/).focus()
    await page.keyboard.press('Enter')
    await expect(bar(page, /^5 étoiles/)).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/\?avis_notes=5$/)
    await expect(authors(page)).toHaveText(['Savannah Gomez'])
    await expect(section(page).getByText('1 avis affiché sur 3')).toBeVisible()

    await bar(page, /^1 étoile/).focus()
    await page.keyboard.press('Space')
    await expect(page).toHaveURL(/\?avis_notes=5,1$/)
    await expect(authors(page)).toHaveText(['Savannah Gomez', 'Nicholas Bailey'])

    // Réappuyer décoche.
    await bar(page, /^5 étoiles/).focus()
    await page.keyboard.press('Enter')
    await expect(bar(page, /^5 étoiles/)).toHaveAttribute('aria-pressed', 'false')
    await expect(authors(page)).toHaveText(['Nicholas Bailey'])
  })

  test('filtre sans résultat : message explicite, puis « Voir tous les avis »', async ({
    page,
  }) => {
    await page.goto(PRODUCT)
    await waitForHydration(page)
    await bar(page, /^3 étoiles/).click()
    await expect(section(page).getByText('Aucun avis avec 3 étoiles.')).toBeVisible()
    await section(page).getByRole('link', { name: 'Voir tous les avis' }).click()
    await expect(page).toHaveURL(/\/produits\/2$/)
    await expect(authors(page)).toHaveCount(3)
  })

  test('« Réinitialiser » : tri et filtre remis par défaut, autres paramètres gardés', async ({
    page,
  }) => {
    await page.goto(`${PRODUCT}?avis_tri=note_asc&avis_notes=5,4&ref=mail`)
    await waitForHydration(page)
    await expect(authors(page)).toHaveText(['Christian Perez', 'Savannah Gomez'])
    await section(page).getByRole('link', { name: 'Réinitialiser' }).click()
    await expect(page).toHaveURL(/\/produits\/2\?ref=mail$/)
    await expect(authors(page)).toHaveCount(3)
    await expect(sortSelect(page)).toHaveValue('date_desc')
  })

  test('bouton retour : revient au filtre précédent', async ({ page }) => {
    await page.goto(PRODUCT)
    await waitForHydration(page)
    await bar(page, /^4 étoiles/).click()
    await expect(page).toHaveURL(/\?avis_notes=4$/)
    await sortSelect(page).selectOption('note_asc')
    await expect(page).toHaveURL(/\?avis_tri=note_asc&avis_notes=4$/)

    await page.goBack()
    await expect(page).toHaveURL(/\?avis_notes=4$/)
    await expect(sortSelect(page)).toHaveValue('date_desc')
    await expect(authors(page)).toHaveText(['Christian Perez'])

    await page.goBack()
    await expect(page).toHaveURL(/\/produits\/2$/)
    await expect(authors(page)).toHaveCount(3)
  })

  test('lien partagé : tri et filtre lus dans l’URL dès le rendu serveur', async ({ page }) => {
    await page.goto(`${PRODUCT}?avis_tri=note_asc&avis_notes=5,4`)
    await expect(sortSelect(page)).toHaveValue('note_asc')
    await expect(bar(page, /^4 étoiles/)).toHaveAttribute('aria-pressed', 'true')
    await expect(authors(page)).toHaveText(['Christian Perez', 'Savannah Gomez'])
  })

  test('URL invalide : valeurs ignorées, redirection vers l’URL propre, jamais d’erreur', async ({
    page,
  }) => {
    const response = await page.goto(`${PRODUCT}?avis_tri=prix&avis_notes=9,abc,4`)
    expect(response?.status()).toBe(200)
    await expect(page).toHaveURL(/\/produits\/2\?avis_notes=4$/)
    await expect(authors(page)).toHaveText(['Christian Perez'])
  })

  test('aucune adresse e-mail des auteurs dans le HTML rendu par le serveur', async ({
    request,
  }) => {
    const html = await (await request.get(PRODUCT)).text()
    expect(html).toContain('Savannah Gomez') // les avis sont bien dans le HTML…
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/) // … mais aucune adresse
    expect(html).not.toContain('reviewerEmail')
  })
})

test.describe('Avis clients sans JavaScript (rendu serveur)', () => {
  test.use({ javaScriptEnabled: false })

  test('tri par le formulaire : « Appliquer », URL canonique, retour sur la section', async ({
    page,
  }) => {
    await page.goto(PRODUCT)
    await sortSelect(page).selectOption('note_asc')
    await section(page).getByRole('button', { name: 'Appliquer' }).click()
    await expect(page).toHaveURL(/\/produits\/2\?avis_tri=note_asc#avis$/)
    await expect(authors(page)).toHaveText(['Nicholas Bailey', 'Christian Perez', 'Savannah Gomez'])
  })

  test('filtre par une barre de l’histogramme, tri en cours gardé', async ({ page }) => {
    await page.goto(`${PRODUCT}?avis_tri=note_asc`)
    await bar(page, /^5 étoiles/).click()
    await expect(page).toHaveURL(/\/produits\/2\?avis_tri=note_asc&avis_notes=5#avis$/)
    await bar(page, /^4 étoiles/).click()
    // Le formulaire encode la virgule (%2C) : même valeur une fois décodée.
    await expect(page).toHaveURL(/avis_notes=5(,|%2C)4#avis$/)
    await expect(authors(page)).toHaveText(['Christian Perez', 'Savannah Gomez'])
    await bar(page, /^5 étoiles/).click() // décoche
    await expect(page).toHaveURL(/avis_notes=4#avis$/)
  })

  test('« Réinitialiser » est un lien qui marche sans JavaScript', async ({ page }) => {
    await page.goto(`${PRODUCT}?avis_notes=1`)
    await section(page).getByRole('link', { name: 'Réinitialiser' }).click()
    await expect(page).toHaveURL(/\/produits\/2#avis$/)
    await expect(authors(page)).toHaveCount(3)
  })
})
