import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

// Compte de démonstration public de DummyJSON, donné par le sujet.
const DEMO = { username: 'emilys', password: 'emilyspass' }

// Panier du cookie `cart` (format de `serializeCart`) : mascara × 2 (9,99 €) et poudre × 1 (14,99 €).
const CART = {
  items: [
    [1, 2, 999, 'beauty', 99],
    [3, 1, 1499, 'beauty', 89],
  ],
  promoCode: '',
}

const main = (page: Page) => page.getByRole('main')
const cartLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Panier/ })

async function fillCart(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  await context.addCookies([
    { name: 'cart', value: encodeURIComponent(JSON.stringify(CART)), url: baseURL ?? '' },
  ])
}

async function login(page: Page, account = DEMO): Promise<void> {
  // Panier du compte simulé vide : la fusion à la connexion (#83) ajouterait sinon le vrai panier
  // d'emilys (moto, robe…) et les montants vérifiés ici changeraient. La fusion a son propre
  // parcours : e2e/checkout.spec.ts.
  await page.route('**/carts/user/*', (route) => route.fulfill({ json: { carts: [] } }))
  await page.getByLabel("Nom d'utilisateur").fill(account.username)
  await page.getByLabel('Mot de passe').fill(account.password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

/** Attend que Vue ait hydraté la page (avant, le formulaire ne réagit pas encore). */
async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const root = document.querySelector('#__nuxt') as (Element & { __vue_app__?: unknown }) | null
    return root?.__vue_app__ !== undefined
  })
}

/** Redirigé vers la connexion : `redirect` lu décodé (encodé ou non selon la navigation). */
async function expectLoginRedirect(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/connexion\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/commande')
}

/** Du panier à l'étape 3 (coordonnées), connexion comprise (redirection du middleware). */
async function openCheckout(page: Page): Promise<void> {
  await page.goto('/panier')
  await page.getByRole('link', { name: 'Valider ma commande' }).click()
  await expectLoginRedirect(page)
  // Panier du compte simulé vide : la fusion à la connexion (#83) ne change pas les montants.
  await page.route('**/carts/user/*', (route) => route.fulfill({ json: { carts: [] } }))
  await login(page)
  await expect(page).toHaveURL(/\/commande$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Étape 3 sur 5 – Coordonnées')
  await waitForHydration(page)
}

/** Coordonnées complètes (les champs pré-remplis depuis /auth/me sont remplacés). */
async function fillContact(page: Page): Promise<void> {
  await page.getByLabel('Adresse', { exact: true }).fill('12 rue de la Cité')
  await page.getByLabel('Code postal').fill('10 000')
  await page.getByLabel('Ville').fill('Troyes')
  await page.getByLabel('Téléphone').fill('06 12 34 56 78')
}

/** De l'étape 3 à l'étape 4 (livraison et paiement). */
async function continueToDelivery(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Continuer vers la livraison' }).click()
  await expect(page).toHaveURL(/\/commande\?etape=livraison$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Étape 4 sur 5 – Livraison et paiement',
  )
}

const step = (page: Page) =>
  page.getByRole('navigation', { name: 'Étapes de la commande' }).locator('[aria-current="step"]')

test.describe('Tunnel de commande (#65, #81)', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await fillCart(context, baseURL)
  })

  test('panier → connexion → coordonnées → livraison et paiement → confirmation, panier vidé', async ({
    page,
  }) => {
    await page.goto('/panier')
    await expect(page).toHaveTitle('Étape 1 sur 5 – Panier – ChampaShop')
    await expect(step(page)).toContainText('Panier')
    await page.getByRole('link', { name: 'Valider ma commande' }).click()

    await expectLoginRedirect(page)
    await expect(page).toHaveTitle('Étape 2 sur 5 – Connexion – ChampaShop')
    await expect(step(page)).toContainText('Connexion')
    await login(page)

    // Étape 3 : profil de /auth/me repris (nom, e-mail, adresse, téléphone).
    await expect(page).toHaveURL(/\/commande$/)
    await expect(page).toHaveTitle('Étape 3 sur 5 – Coordonnées – ChampaShop')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(page.getByLabel('Nom et prénom')).toHaveValue('Emily Johnson')
    await expect(page.getByLabel('Adresse e-mail')).toHaveValue('emily.johnson@x.dummyjson.com')
    await expect(page.getByLabel('Téléphone')).toHaveValue('+81 965-431-3024')
    await expect(main(page)).toContainText('Essence Mascara Lash Princess × 2')
    await waitForHydration(page)
    await fillContact(page)
    await continueToDelivery(page)

    // Étape 4 : livraison du moteur de promotions, paiement fictif.
    await expect(page).toHaveTitle('Étape 4 sur 5 – Livraison et paiement – ChampaShop')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(main(page)).toContainText('Livraison standard : 4,90 €')
    await expect(main(page)).toContainText('À Emily Johnson, 12 rue de la Cité, 10000 Troyes.')
    await page.getByLabel('Carte').check()
    // Total du moteur de promotions, pas celui de DummyJSON : 34,97 € - 3,50 € (beauté -10 %
    // dès 3 articles) + 4,90 € de livraison.
    await page.getByRole('button', { name: 'Payer 36,37 € (paiement simulé)' }).click()

    // Étape 5.
    await expect(page).toHaveURL(/\/commande\/confirmation\?numero=\d+$/)
    await expect(page).toHaveTitle('Étape 5 sur 5 – Confirmation – ChampaShop')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Merci pour votre commande')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(cartLink(page)).toHaveAccessibleName('Panier, 0 article')

    // Retour arrière : la commande n'est pas repassée, le panier est vide.
    await page.goBack()
    await expect(page).toHaveURL(/\/commande\?etape=livraison$/)
    await expect(main(page)).toContainText("Votre panier est vide : il n'y a rien à commander.")
  })

  test('indicateur d’étapes : une liste ordonnée, aria-current sur l’étape courante', async ({
    page,
  }) => {
    await openCheckout(page)
    const nav = page.getByRole('navigation', { name: 'Étapes de la commande' })
    await expect(nav.getByRole('listitem')).toHaveCount(5)
    await expect(nav.locator('ol')).toHaveCount(1)
    await expect(step(page)).toHaveCount(1)
    await expect(step(page)).toContainText('Coordonnées')
    await expect(nav.getByRole('link', { name: 'Panier' })).toHaveAttribute('href', '/panier')
  })

  // Suite à l'audit Lighthouse de #85 : fixée en bas de l'écran, la barre recouvrait les champs.
  test('barre du comparateur masquée dans le tunnel, visible ailleurs', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'compare', value: '1,2', url: baseURL ?? '' }])
    const bar = page.getByRole('complementary', { name: 'Comparateur de produits' })
    await page.goto('/panier')
    await expect(bar).toBeVisible()
    await page.getByRole('link', { name: 'Valider ma commande' }).click()
    await login(page)
    await expect(page).toHaveURL(/\/commande$/)
    await expect(bar).toHaveCount(0)
  })

  test('« Retour » et le bouton précédent gardent la saisie', async ({ page }) => {
    await openCheckout(page)
    await fillContact(page)
    await continueToDelivery(page)
    await page.getByLabel('Virement').check()

    // Bouton précédent du navigateur : étape 3, champs intacts, focus sur le titre.
    await page.goBack()
    await expect(page).toHaveURL(/\/commande$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue('12 rue de la Cité')
    await expect(page.getByLabel('Code postal')).toHaveValue('10000')

    // Suivant, puis « Retour aux coordonnées » : le choix de paiement est gardé aussi.
    await page.goForward()
    await expect(page.getByLabel('Virement')).toBeChecked()
    await page.getByRole('link', { name: 'Retour aux coordonnées' }).click()
    await expect(page.getByLabel('Ville')).toHaveValue('Troyes')

    // Jusqu'au panier et retour : toujours là.
    await page.getByRole('link', { name: 'Retour au panier' }).click()
    await expect(page).toHaveURL(/\/panier$/)
    await page.goBack()
    await expect(page.getByLabel('Téléphone')).toHaveValue('06 12 34 56 78')
  })

  test('coordonnées invalides : récapitulatif focalisé, liens vers les champs, rien n’est envoyé', async ({
    page,
  }) => {
    const orders: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/carts/add')) orders.push(request.url())
    })
    await openCheckout(page)

    await page.getByLabel('Adresse e-mail').fill('emily@')
    await page.getByLabel('Adresse', { exact: true }).fill('')
    await page.getByLabel('Code postal').fill('1000')
    await page.getByRole('button', { name: 'Continuer vers la livraison' }).click()

    const summary = main(page).getByRole('heading', { name: 'Le formulaire contient 3 erreurs :' })
    await expect(summary).toBeVisible()
    await expect(page.locator('.error-summary')).toBeFocused()
    await expect(page).toHaveURL(/\/commande$/)

    const email = page.getByLabel('Adresse e-mail')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription(
      'Saisissez une adresse e-mail valide, par exemple nom@exemple.fr.',
    )
    await expect(page.getByLabel('Code postal')).toHaveAccessibleDescription(
      'Le code postal doit comporter 5 chiffres, par exemple 10000.',
    )
    await expect(page.getByLabel('Adresse', { exact: true })).toHaveAccessibleDescription(
      'Saisissez votre adresse.',
    )

    // Chaque erreur est un lien qui mène au champ, dans l'ordre du formulaire.
    const links = main(page).getByRole('link', { name: /^(Adresse e-mail|Adresse|Code postal) :/ })
    await expect(links).toHaveText([
      'Adresse e-mail : Saisissez une adresse e-mail valide, par exemple nom@exemple.fr.',
      'Adresse : Saisissez votre adresse.',
      'Code postal : Le code postal doit comporter 5 chiffres, par exemple 10000.',
    ])
    await links.nth(2).click()
    await expect(page.getByLabel('Code postal')).toBeFocused()

    expect(orders).toEqual([])
    await expect(cartLink(page)).toHaveAccessibleName('Panier, 3 articles')
  })

  test('livraison sans mode de paiement : erreur dans le récapitulatif, rien n’est envoyé', async ({
    page,
  }) => {
    const orders: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/carts/add')) orders.push(request.url())
    })
    await openCheckout(page)
    await fillContact(page)
    await continueToDelivery(page)
    await page.getByRole('button', { name: /^Payer/ }).click()

    await expect(page.locator('.error-summary')).toBeFocused()
    // Chaque bouton radio est marqué invalide, comme les autres champs (review de #97).
    await expect(page.getByLabel('Carte')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Virement')).toHaveAttribute('aria-invalid', 'true')
    await main(page).getByRole('link', { name: 'Choisissez un mode de paiement.' }).click()
    await expect(page.getByLabel('Carte')).toBeFocused()
    expect(orders).toEqual([])
  })

  // Suite à la review de #97 : la saisie d'un compte restait en mémoire pour le compte
  // suivant dans le même onglet. Navigation par liens (pas de rechargement), sinon la mémoire
  // de l'onglet repartirait de zéro et le test passerait sans rien prouver.
  test('déconnexion puis autre compte dans le même onglet : rien de la saisie précédente', async ({
    page,
  }) => {
    await openCheckout(page)
    await page.getByLabel('Adresse', { exact: true }).fill('12 rue de la Cité')
    await expect(page.getByLabel('Nom et prénom')).toHaveValue('Emily Johnson')

    await page.getByRole('banner').getByRole('link', { name: 'Mon compte' }).click()
    await page.getByRole('button', { name: 'Se déconnecter' }).click()
    await expect(page.getByRole('banner').getByRole('link', { name: 'Connexion' })).toBeVisible()

    await cartLink(page).click()
    await page.getByRole('link', { name: 'Valider ma commande' }).click()
    await expectLoginRedirect(page)
    await login(page, { username: 'michaelw', password: 'michaelwpass' })
    await expect(page).toHaveURL(/\/commande$/)

    await expect(page.getByLabel('Nom et prénom')).toHaveValue('Michael Williams')
    await expect(page.getByLabel('Adresse', { exact: true })).not.toHaveValue('12 rue de la Cité')
  })

  test('étape sautée par l’URL : ?etape=livraison sans coordonnées validées → coordonnées', async ({
    page,
  }) => {
    await openCheckout(page)
    await page.goto('/commande?etape=livraison')
    await expect(page).toHaveURL(/\/commande$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Étape 3 sur 5 – Coordonnées')
  })

  test('au clavier seul : coordonnées, paiement et confirmation, focus sur chaque titre', async ({
    page,
  }) => {
    await openCheckout(page)

    await page.getByLabel('Adresse', { exact: true }).focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('12 rue de la Cité')
    for (const [label, value] of [
      ['Code postal', '10000'],
      ['Ville', 'Troyes'],
      ['Téléphone', '06 12 34 56 78'],
    ] as const) {
      await page.keyboard.press('Tab')
      await expect(page.getByLabel(label)).toBeFocused()
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.type(value)
    }
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Retour au panier' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Continuer vers la livraison' })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/commande\?etape=livraison$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    // Depuis le titre, Tab entre dans le groupe de boutons radio ; Espace coche « Carte ».
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Carte')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.getByLabel('Carte')).toBeChecked()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Retour aux coordonnées' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: /^Payer/ })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/commande\/confirmation\?numero=\d+$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('erreur de l’API : message annoncé, panier et saisie gardés pour réessayer', async ({
    page,
  }) => {
    await page.route('**/carts/add', (route) =>
      route.fulfill({ status: 503, json: { message: 'Service unavailable' } }),
    )
    await openCheckout(page)
    await fillContact(page)
    await continueToDelivery(page)
    await page.getByLabel('Carte').check()
    await page.getByRole('button', { name: /^Payer/ }).click()

    await expect(main(page).getByRole('alert')).toHaveText(
      'Le paiement est indisponible pour le moment. Votre panier est conservé, réessayez dans quelques instants.',
    )
    await expect(page).toHaveURL(/\/commande\?etape=livraison$/)
    await expect(page.getByLabel('Carte')).toBeChecked()
    await expect(cartLink(page)).toHaveAccessibleName('Panier, 3 articles')
  })

  // Suite à la review de #70 : un prix changé depuis l'ajout se voit AVANT de payer.
  test('prix changé depuis l’ajout au panier : annoncé sur la page de commande', async ({
    page,
    context,
    baseURL,
  }) => {
    await openCheckout(page)
    // Le prix change après le passage par /panier (qui resynchronise déjà) : mascara gardé à
    // 5,00 € dans le cookie, alors que l'API le vend 9,99 €. Seule /commande peut le signaler.
    const stale = { items: [[1, 1, 500, 'beauty', 99]], promoCode: '' }
    await context.addCookies([
      { name: 'cart', value: encodeURIComponent(JSON.stringify(stale)), url: baseURL ?? '' },
    ])
    await page.reload()

    await expect(
      main(page).getByRole('list', { name: 'Changements dans votre panier' }),
    ).toContainText('Le prix de « Essence Mascara Lash Princess » a changé : 5,00 € → 9,99 €.')
    // Après un rechargement, les coordonnées repartent du profil /auth/me (complet et valide).
    await waitForHydration(page)
    await continueToDelivery(page)
    await expect(page.getByRole('button', { name: /^Payer 14,89 €/ })).toBeVisible()
  })

  test('aucune violation d’accessibilité à chaque étape, erreurs affichées comprises', async ({
    page,
  }) => {
    const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
    async function expectNoViolation(): Promise<void> {
      const results = await new AxeBuilder({ page }).withTags(tags).analyze()
      expect(results.violations.map((violation) => violation.id)).toEqual([])
    }

    await page.goto('/panier')
    await expectNoViolation()
    await page.getByRole('link', { name: 'Valider ma commande' }).click()
    await expectLoginRedirect(page)
    await expectNoViolation()
    await login(page)
    await expect(page).toHaveURL(/\/commande$/)
    await waitForHydration(page)
    await expectNoViolation()

    await page.getByLabel('Ville').fill('')
    await page.getByRole('button', { name: 'Continuer vers la livraison' }).click()
    await expect(page.locator('.error-summary')).toBeFocused()
    await expectNoViolation()

    await page.getByLabel('Ville').fill('Troyes')
    await continueToDelivery(page)
    await expectNoViolation()

    await page.goto('/commande/confirmation?numero=42')
    await expectNoViolation()
  })
})

test.describe('Confirmation de commande', () => {
  for (const numero of ['abc', '0', '-3', '']) {
    test(`numéro invalide « ${numero} » : vraie 404`, async ({ page }) => {
      const response = await page.goto(`/commande/confirmation?numero=${numero}`)
      expect(response?.status()).toBe(404)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Commande introuvable')
    })
  }

  test.describe('sans JavaScript', () => {
    test.use({ javaScriptEnabled: false })

    test('la confirmation est rendue par le serveur', async ({ page }) => {
      await page.goto('/commande/confirmation?numero=42')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Merci pour votre commande')
      await expect(page.getByRole('main')).toContainText('Commande n° 42 simulée.')
    })

    test('le lien « Valider ma commande » mène à la connexion', async ({
      page,
      context,
      baseURL,
    }) => {
      await fillCart(context, baseURL)
      await page.goto('/panier')
      await page.getByRole('link', { name: 'Valider ma commande' }).click()
      await expectLoginRedirect(page)
    })
  })
})
