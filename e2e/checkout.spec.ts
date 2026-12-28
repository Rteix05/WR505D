import { expect, test, type Locator, type Page } from '@playwright/test'

// Parcours invité → connexion → fusion du panier → commande (#84). Voir docs/tests-checkout.md.

// Compte de démonstration public de DummyJSON, donné par le sujet.
const DEMO = { username: 'emilys', password: 'emilyspass' }

const A = 'Essence Mascara Lash Princess'
const B = 'Powder Canister'
const C = 'Eyeshadow Palette with Mirror'

// Panier du compte simulé : A × 3 et C × 1 (identifiants DummyJSON 1 et 2).
const ACCOUNT_CART = {
  carts: [
    {
      products: [
        { id: 1, quantity: 3 },
        { id: 2, quantity: 1 },
      ],
    },
  ],
}

const main = (page: Page) => page.getByRole('main')
const cartLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Panier/ })

/** Attend que Vue ait hydraté la page (avant, les boutons ne réagissent pas encore). */
async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const root = document.querySelector('#__nuxt') as (Element & { __vue_app__?: unknown }) | null
    return root?.__vue_app__ !== undefined
  })
}

/** Appuie sur Tab jusqu'à ce que `target` ait le focus : échoue s'il n'est pas atteignable. */
async function tabTo(page: Page, target: Locator, maxPresses = 60): Promise<void> {
  for (let presses = 0; presses < maxPresses; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Élément non atteint en ${maxPresses} tabulations`)
}

async function cartCount(page: Page): Promise<number> {
  const label = await cartLink(page).getAttribute('aria-label')
  return Number(/\d+/.exec(label ?? '')?.[0] ?? 0)
}

async function addFromCatalog(page: Page, name: string, times: number): Promise<void> {
  await page.goto('/produits')
  await waitForHydration(page)
  await main(page).getByRole('link', { name, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await waitForHydration(page)
  const before = await cartCount(page)
  for (let added = 1; added <= times; added++) {
    await page.getByRole('button', { name: 'Ajouter au panier' }).click()
    // Attendre le compteur : sinon le clic suivant peut partir avant l'effet du précédent.
    await expect.poll(() => cartCount(page)).toBe(before + added)
  }
}

async function login(page: Page, password: string): Promise<void> {
  await page.getByLabel("Nom d'utilisateur").fill(DEMO.username)
  await page.getByLabel('Mot de passe').fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

async function expectLoginRedirect(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/connexion\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/commande')
}

test('invité → connexion → fusion du panier → commande confirmée, panier vidé', async ({
  page,
}) => {
  await page.route('**/carts/user/*', (route) => route.fulfill({ json: ACCOUNT_CART }))

  await addFromCatalog(page, A, 2)
  await addFromCatalog(page, B, 1)
  await expect(cartLink(page)).toHaveAccessibleName('Panier, 3 articles')

  await page.goto('/commande')
  await expectLoginRedirect(page)
  await waitForHydration(page)
  await login(page, DEMO.password)

  await expect(page).toHaveURL(/\/commande$/)
  await expect(
    main(page).getByText('2 articles de votre compte ont été ajoutés à votre panier'),
  ).toBeVisible()
  await expect(main(page)).toContainText(`${A} × 3`)
  await expect(main(page)).toContainText(`${B} × 1`)
  await expect(main(page)).toContainText(`${C} × 1`)
  await expect(cartLink(page)).toHaveAccessibleName('Panier, 5 articles')

  // Étape 3, au clavier seul. Les champs sont pré-remplis depuis /auth/me : tout sélectionner
  // avant de taper, sinon la saisie s'ajoute au texte existant.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByLabel('Nom et prénom')).toHaveValue('Emily Johnson')
  for (const [label, value] of [
    ['Adresse', '12 rue de la Cité'],
    ['Code postal', '10000'],
    ['Ville', 'Troyes'],
    ['Téléphone', '06 12 34 56 78'],
  ] as const) {
    await tabTo(page, page.getByLabel(label, { exact: true }))
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type(value)
  }
  await tabTo(page, page.getByRole('button', { name: 'Continuer vers la livraison' }))
  await page.keyboard.press('Enter')

  // Étape 4 : le focus est sur le nouveau titre, puis mode de paiement et validation.
  await expect(page).toHaveURL(/\/commande\?etape=livraison$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await tabTo(page, page.getByRole('radio').first())
  await page.keyboard.press('Space')
  await expect(page.getByRole('radio').first()).toBeChecked()
  await tabTo(page, page.getByRole('button', { name: /^Payer .* \(paiement simulé\)$/ }))
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/commande\/confirmation\?numero=\d+$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Merci pour votre commande')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(main(page)).toContainText(/Commande n° \d+ simulée/)
  await expect(cartLink(page)).toHaveAccessibleName('Panier, 0 article')
})

test('identifiants invalides : message annoncé, on reste sur la connexion, panier gardé', async ({
  page,
}) => {
  await addFromCatalog(page, A, 1)
  await page.goto('/commande')
  await expectLoginRedirect(page)
  await waitForHydration(page)
  await login(page, 'mauvais-mot-de-passe')

  await expect(main(page).getByRole('alert')).toHaveText('Identifiant ou mot de passe incorrect.')
  await expectLoginRedirect(page)
  await expect(cartLink(page)).toHaveAccessibleName('Panier, 1 article')
})
