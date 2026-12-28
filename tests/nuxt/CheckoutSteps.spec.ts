import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CheckoutSteps from '~/components/checkout/CheckoutSteps.vue'
import CheckoutErrorSummary from '~/components/checkout/CheckoutErrorSummary.vue'
import type { CheckoutStep } from '~/types/checkout'

describe('CheckoutSteps', () => {
  it('nav nommée, liste ordonnée de 5 étapes', async () => {
    const wrapper = await mountSuspended(CheckoutSteps, { props: { current: 'coordonnees' } })
    const nav = wrapper.find('nav')
    expect(nav.attributes('aria-label')).toBe('Étapes de la commande')
    expect(nav.findAll('ol > li')).toHaveLength(5)
  })

  it.each(['panier', 'connexion', 'coordonnees', 'livraison', 'confirmation'] as CheckoutStep[])(
    'aria-current="step" sur « %s » seulement',
    async (current) => {
      const wrapper = await mountSuspended(CheckoutSteps, { props: { current } })
      const marked = wrapper.findAll('[aria-current="step"]')
      expect(marked).toHaveLength(1)
      expect(marked[0]?.text()).toContain(CHECKOUT_STEP_LABELS[current])
    },
  )

  it('étapes terminées : écrit en texte (pas seulement par la couleur)', async () => {
    const wrapper = await mountSuspended(CheckoutSteps, { props: { current: 'livraison' } })
    expect(wrapper.findAll('li').map((item) => item.text().includes('(terminée)'))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
  })

  it('liens vers le panier et les coordonnées une fois passés, jamais vers la connexion', async () => {
    const wrapper = await mountSuspended(CheckoutSteps, { props: { current: 'livraison' } })
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/panier',
      '/commande',
    ])
  })

  it('confirmation : aucun lien (la commande est passée)', async () => {
    const wrapper = await mountSuspended(CheckoutSteps, { props: { current: 'confirmation' } })
    expect(wrapper.findAll('a')).toHaveLength(0)
  })
})

describe('CheckoutErrorSummary', () => {
  const items = [
    { targetId: 'checkout-email', message: 'Adresse e-mail : invalide' },
    { targetId: 'checkout-city', message: 'Ville : vide' },
  ]

  it('aucune erreur : rien n’est affiché', async () => {
    const wrapper = await mountSuspended(CheckoutErrorSummary, { props: { items: [] } })
    expect(wrapper.find('.error-summary').exists()).toBe(false)
  })

  it('titre au singulier et au pluriel', async () => {
    const one = await mountSuspended(CheckoutErrorSummary, { props: { items: items.slice(0, 1) } })
    expect(one.find('h2').text()).toBe('Le formulaire contient 1 erreur :')
    const two = await mountSuspended(CheckoutErrorSummary, { props: { items } })
    expect(two.find('h2').text()).toBe('Le formulaire contient 2 erreurs :')
  })

  it('chaque erreur est un lien vers son champ', async () => {
    const wrapper = await mountSuspended(CheckoutErrorSummary, { props: { items } })
    expect(wrapper.findAll('a').map((link) => [link.attributes('href'), link.text()])).toEqual([
      ['#checkout-email', 'Adresse e-mail : invalide'],
      ['#checkout-city', 'Ville : vide'],
    ])
  })

  it('le lien donne le focus au champ ; focus() le donne au récapitulatif', async () => {
    const input = document.createElement('input')
    input.id = 'checkout-city'
    document.body.append(input)
    const wrapper = await mountSuspended(CheckoutErrorSummary, {
      props: { items },
      attachTo: document.body,
    })

    await wrapper.findAll('a')[1]?.trigger('click')
    expect(document.activeElement).toBe(input)

    ;(wrapper.vm as unknown as { focus: () => void }).focus()
    expect(document.activeElement).toBe(wrapper.find('.error-summary').element)

    wrapper.unmount()
    input.remove()
  })
})
