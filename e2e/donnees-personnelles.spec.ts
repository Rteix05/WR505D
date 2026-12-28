import { expect, test } from '@playwright/test'

// Non-régression de l'issue #100 (trouvée pendant la review de #92) : les produits complets
// contiennent leurs avis, donc l'adresse e-mail de chaque auteur. Chargés tels quels, ils
// partaient dans le payload `__NUXT_DATA__` : 21 adresses dans le HTML de l'accueil, 30 sur
// le catalogue, 5 sur le comparateur. On lit le HTML envoyé par le serveur, comme un `curl`.
// La fiche produit est couverte par e2e/avis.spec.ts (#92).
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/

const PAGES = [
  { name: 'accueil', path: '/' },
  { name: 'catalogue', path: '/produits' },
  { name: 'catalogue filtré par catégorie', path: '/produits?category=beauty' },
  { name: 'recherche', path: '/produits?q=phone' },
  { name: 'recherche et filtre prix (filtrage local)', path: '/produits?q=a&minPrice=10' },
  { name: 'comparateur', path: '/comparer?ids=1,2,3' },
]

for (const { name, path } of PAGES) {
  test(`aucune adresse e-mail dans le HTML : ${name}`, async ({ request }) => {
    const response = await request.get(path)

    expect(response.status()).toBe(200)
    const html = await response.text()
    // Garde-fou : la page contient bien des produits, sinon le test passerait à vide.
    expect(html).toContain('dummyjson.com/product-images')
    expect(html.match(EMAIL)?.[0]).toBeUndefined()
  })
}
