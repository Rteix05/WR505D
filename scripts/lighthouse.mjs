// Audit Lighthouse « accessibilité » (mobile) des pages exigées par le sujet de la semaine 3 :
// accueil, catalogue, fiche produit, comparateur et chaque étape du tunnel de commande (#85).
//
//   npm run build && npm run lighthouse            → rapports HTML dans docs/lighthouse/
//   npm run lighthouse -- --out lighthouse-report  → rapports ailleurs (CI : artefact)
//
// Code de retour 1 si une page est sous le seuil : c'est le seuil bloquant de la CI.
// Le serveur de production (.output/server/index.mjs) est lancé par le script.

import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'
import lighthouse, { snapshot } from 'lighthouse'
import puppeteer from 'puppeteer-core'

const PORT = Number(process.env.LIGHTHOUSE_PORT ?? 3300)
const BASE = `http://localhost:${PORT}`
const THRESHOLD = 95
const outIndex = process.argv.indexOf('--out')
const OUT_DIR = outIndex === -1 ? 'docs/lighthouse' : process.argv[outIndex + 1]
const writeReports = OUT_DIR !== undefined

// Compte de démonstration public de DummyJSON, donné par le sujet.
const DEMO = { username: 'emilys', password: 'emilyspass' }
// Panier rempli (format de `serializeCart`), comme e2e/commande.spec.ts : pages dans leur état
// le plus chargé. Sélection du comparateur remplie pour que sa barre soit auditée aussi.
const CART = {
  items: [
    [1, 2, 999, 'beauty', 99],
    [3, 1, 1499, 'beauty', 89],
  ],
  promoCode: '',
}

/** Pages auditées en mode navigation. `auth` : connecté (les étapes 3 et 4 l'exigent). */
const PAGES = [
  { name: 'accueil', label: 'Accueil', path: '/', auth: true },
  { name: 'catalogue', label: 'Catalogue', path: '/produits', auth: true },
  { name: 'fiche', label: 'Fiche produit', path: '/produits/1', auth: true },
  { name: 'comparer', label: 'Comparateur', path: '/comparer?ids=1,2,3', auth: true },
  { name: 'compte', label: 'Mon compte', path: '/compte', auth: true },
  { name: 'panier', label: 'Tunnel 1/5 : panier', path: '/panier', auth: true },
  // Connecté, /connexion redirige : l'étape 2 est auditée déconnectée, comme un invité la voit.
  {
    name: 'tunnel-2-connexion',
    label: 'Tunnel 2/5 : connexion',
    path: '/connexion?redirect=/commande',
    auth: false,
  },
  {
    name: 'tunnel-3-coordonnees',
    label: 'Tunnel 3/5 : coordonnées',
    path: '/commande',
    auth: true,
  },
  {
    name: 'tunnel-5-confirmation',
    label: 'Tunnel 5/5 : confirmation',
    path: '/commande/confirmation?numero=209',
    auth: true,
  },
]

// disableStorageReset : sinon Lighthouse efface les cookies de l'origine avant de charger la page
// (session, panier, comparateur) et n'audite que des pages vides ou déconnectées.
const FLAGS = {
  onlyCategories: ['accessibility'],
  output: 'html',
  logLevel: 'error',
  disableStorageReset: true,
}

async function startServer() {
  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), NITRO_PORT: String(PORT) },
    stdio: 'ignore',
  })
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch(BASE)).ok) return server
    } catch {
      // Pas encore prêt.
    }
    await delay(500)
  }
  server.kill()
  throw new Error(`Le serveur ne répond pas sur ${BASE} : lancer « npm run build » d'abord.`)
}

async function login() {
  const response = await fetch('https://dummyjson.com/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...DEMO, expiresInMins: 30 }),
  })
  if (!response.ok) throw new Error(`Connexion DummyJSON refusée (${response.status}).`)
  return response.json()
}

function cookiesFor(tokens) {
  const cookie = (name, value) => ({ name, value: encodeURIComponent(value), url: BASE })
  const cookies = [cookie('cart', JSON.stringify(CART)), cookie('compare', '1,2,3')]
  if (tokens) {
    cookies.push(
      cookie('accessToken', tokens.accessToken),
      cookie('refreshToken', tokens.refreshToken),
    )
  }
  return cookies
}

function scoreOf(result) {
  return Math.round((result?.lhr.categories.accessibility.score ?? 0) * 100)
}

async function save(name, result) {
  if (!writeReports) return
  const report = Array.isArray(result.report) ? result.report[0] : result.report
  await writeFile(`${OUT_DIR}/${name}.report.html`, report)
}

async function main() {
  const server = await startServer()
  const browser = await puppeteer.launch({
    executablePath: chromium.executablePath(),
    headless: true,
    // Suite à la review de #98 : sur les machines Ubuntu de GitHub Actions, Chromium refuse de
    // démarrer avec son bac à sable (« No usable sandbox! »). Désactivé seulement en CI, où la
    // machine est jetable et le navigateur n'ouvre que notre propre site ; Playwright fait de
    // même par défaut (`chromiumSandbox: false`). En local, le bac à sable reste actif.
    args: process.env.CI ? ['--no-sandbox'] : [],
  })
  const rows = []
  try {
    if (writeReports) await mkdir(OUT_DIR, { recursive: true })
    const tokens = await login()

    for (const { name, label, path, auth } of PAGES) {
      // Un contexte neuf par page : aucun état (store, cookie) ne passe d'un audit à l'autre.
      const context = await browser.createBrowserContext()
      await context.setCookie(...cookiesFor(auth ? tokens : null))
      const page = await context.newPage()
      const result = await lighthouse(`${BASE}${path}`, FLAGS, undefined, page)
      await save(name, result)
      rows.push({ label, path, mode: 'navigation', score: scoreOf(result) })
      await context.close()
    }

    // Étape 4 : la saisie n'est pas persistée (voulu, docs/commande.md), donc
    // /commande?etape=livraison chargé directement revient à l'étape 3. On y arrive comme un
    // utilisateur (« Continuer » depuis les coordonnées pré-remplies), puis on audite la page
    // affichée en mode instantané (snapshot) : mêmes audits d'accessibilité que la navigation.
    const context = await browser.createBrowserContext()
    await context.setCookie(...cookiesFor(tokens))
    const page = await context.newPage()
    await page.setViewport({ width: 412, height: 823, deviceScaleFactor: 1.75, isMobile: true })
    await page.goto(`${BASE}/commande`, { waitUntil: 'networkidle0' })
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__ !== undefined)
    await page.locator('button[type="submit"]').click()
    await page.waitForFunction(() => location.search === '?etape=livraison')
    const result = await snapshot(page, { flags: FLAGS })
    await save('tunnel-4-livraison', result)
    rows.push({
      label: 'Tunnel 4/5 : livraison et paiement',
      path: '/commande?etape=livraison',
      mode: 'snapshot',
      score: scoreOf(result),
    })
    await context.close()
  } finally {
    await browser.close()
    server.kill()
  }

  console.table(rows)
  const failing = rows.filter((row) => row.score < THRESHOLD)
  if (failing.length > 0) {
    console.error(`Sous le seuil de ${THRESHOLD} : ${failing.map((row) => row.label).join(', ')}`)
    process.exitCode = 1
  }
}

await main()
