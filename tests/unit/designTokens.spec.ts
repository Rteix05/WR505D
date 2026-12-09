import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Garde-fou du socle visuel (docs/design.md) : les couleurs vivent dans assets/css/main.css,
// les composants n'y touchent que par des variables. Deux régressions silencieuses sont
// attrapées ici : une couleur écrite en dur (l'apparence ne suit plus le socle), et une variable
// mal orthographiée (`var(--color-primry)` : le style disparaît, sans aucune erreur).

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SOURCES = ['components', 'pages', 'layouts', 'error.vue', 'app.vue']

function vueFiles(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.vue') ? [path] : []
  return readdirSync(path).flatMap((entry) => vueFiles(join(path, entry)))
}

const files = SOURCES.flatMap((source) => {
  try {
    return vueFiles(join(ROOT, source))
  } catch {
    return [] // app.vue peut ne pas exister
  }
})
const stylesheet = readFileSync(join(ROOT, 'assets/css/main.css'), 'utf8')
const defined = new Set([...stylesheet.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]))

const name = (file: string): string => relative(ROOT, file)

describe('socle visuel', () => {
  it('le test voit bien des fichiers (sinon il ne prouverait rien)', () => {
    expect(files.length).toBeGreaterThan(20)
    expect(defined.size).toBeGreaterThan(30)
  })

  it('aucune couleur écrite en dur dans les composants, pages et layouts', () => {
    const offenders = files.flatMap((file) => {
      const found = readFileSync(file, 'utf8').match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
      return found.map((color) => `${name(file)} : ${color}`)
    })
    expect(offenders).toEqual([])
  })

  it('chaque variable CSS utilisée est définie dans le socle', () => {
    const unknown = files.flatMap((file) => {
      const text = readFileSync(file, 'utf8')
      // Variables définies localement (ex. `--x: …` dans le composant) acceptées.
      const local = new Set([...text.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]))
      const used = [...text.matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1] ?? '')
      return used
        .filter((variable) => !defined.has(variable) && !local.has(variable))
        .map((variable) => `${name(file)} : ${variable}`)
    })
    expect(unknown).toEqual([])
  })

  it('les variables essentielles existent', () => {
    for (const variable of ['--color-primary', '--color-text', '--color-focus', '--space-4']) {
      expect(defined.has(variable)).toBe(true)
    }
  })
})
