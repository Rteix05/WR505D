import { expect, test, type BrowserContext, type Page } from '@playwright/test'

// Non-régression #90 : avec un meuble, la ligne « Livraison » affichait 4,90 € sans explication.
// Paniers posés dans le cookie `cart` (format de `serializeCart` : id, quantité, prix en
// centimes, catégorie, stock). 11 : Annibale Colombo Bed (furniture, 1 899,99 €).
const BED = [11, 1, 189999, 'furniture', 88]
const MASCARA = [1, 2, 999, 'beauty', 99]

const summary = (page: Page) => page.getByRole('region', { name: 'Récapitulatif' })

async function fillCart(
  context: BrowserContext,
  baseURL: string | undefined,
  items: unknown[],
): Promise<void> {
  await context.addCookies([
    {
      name: 'cart',
      value: encodeURIComponent(JSON.stringify({ items, promoCode: '' })),
      url: baseURL ?? '',
    },
  ])
}

test.describe('Ligne « Livraison » du récapitulatif (#90)', () => {
  test('un meuble : livraison payante expliquée, même au-dessus de 80 €', async ({
    page,
    context,
    baseURL,
  }) => {
    await fillCart(context, baseURL, [BED])
    await page.goto('/panier')
    await expect(summary(page)).toContainText('4,90 €')
    await expect(summary(page)).toContainText(
      'Livraison payante : votre panier contient un meuble (mobilier exclu de la livraison offerte).',
    )
    await expect(summary(page)).not.toContainText('Plus que')
  })

  test('sans meuble, sous 80 € : le montant manquant reste affiché', async ({
    page,
    context,
    baseURL,
  }) => {
    await fillCart(context, baseURL, [MASCARA])
    await page.goto('/panier')
    await expect(summary(page)).toContainText(/Plus que 60,02\s€ pour la livraison offerte\./)
    await expect(summary(page)).not.toContainText('meuble')
  })

  test.describe('sans JavaScript (rendu serveur)', () => {
    test.use({ javaScriptEnabled: false })

    test('l’explication est déjà dans le HTML', async ({ page, context, baseURL }) => {
      await fillCart(context, baseURL, [BED, MASCARA])
      await page.goto('/panier')
      await expect(summary(page)).toContainText('votre panier contient un meuble')
    })
  })
})
