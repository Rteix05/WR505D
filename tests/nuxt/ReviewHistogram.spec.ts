import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ReviewHistogram from '~/components/product/ReviewHistogram.vue'
import fixture from '../fixtures/reviews.json'
import { computeRatingDistribution } from '~/utils/reviews'
import type { Review } from '~/types/dummyjson'
import type { RatingValue } from '~/types/reviews'

// Jeu de 60 avis (#77) : 21 × 5, 17 × 4, 9 × 3, 7 × 2, 6 × 1 → 35 / 28 / 15 / 12 / 10 %.
const distribution = computeRatingDistribution(fixture as Review[])

function mount(selected: RatingValue[] = []) {
  return mountSuspended(ReviewHistogram, { props: { distribution, selected } })
}

describe('<ReviewHistogram>', () => {
  it('5 boutons de 5 à 1 étoile, nom accessible avec note, nombre et pourcentage', async () => {
    const wrapper = await mount()
    const texts = wrapper
      .findAll('button')
      .map((button) => button.element.textContent!.replace(/\s+/g, ' ').trim())
    expect(texts).toEqual([
      '5 étoiles : 21 avis (35 %)',
      '4 étoiles : 17 avis (28 %)',
      '3 étoiles : 9 avis (15 %)',
      '2 étoiles : 7 avis (12 %)',
      '1 étoile : 6 avis (10 %)',
    ])
  })

  it('longueur de chaque barre = son pourcentage (viewBox de 100 unités)', async () => {
    const wrapper = await mount()
    const widths = wrapper.findAll('.histogram__fill').map((rect) => rect.attributes('width'))
    expect(widths).toEqual(['35', '28', '15', '12', '10'])
  })

  it('SVG responsive : viewBox, aucune largeur fixe, masqué des lecteurs d’écran', async () => {
    const wrapper = await mount()
    for (const svg of wrapper.findAll('svg')) {
      expect(svg.attributes('viewBox')).toBe('0 0 100 10')
      expect(svg.attributes('width')).toBeUndefined()
      expect(svg.attributes('height')).toBeUndefined()
      expect(svg.attributes('aria-hidden')).toBe('true')
    }
  })

  it('de vrais boutons : type button, aucune barre <rect> cliquable', async () => {
    const wrapper = await mount()
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(5)
    for (const button of buttons) expect(button.attributes('type')).toBe('button')
    // Le SVG est à l'intérieur du bouton : c'est le bouton qui reçoit le clic et le focus.
    for (const rect of wrapper.findAll('rect')) {
      expect(rect.element.closest('button')).not.toBeNull()
      expect(rect.attributes('tabindex')).toBeUndefined()
    }
  })

  it('aria-pressed reflète les notes cochées, avec une coche en plus de la couleur', async () => {
    const wrapper = await mount([5, 2])
    const buttons = wrapper.findAll('button')
    expect(buttons.map((button) => button.attributes('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'true',
      'false',
    ])
    expect(buttons[0]!.find('.histogram__check').text()).toBe('✓')
    expect(buttons[1]!.find('.histogram__check').text()).toBe('')
  })

  it('aucune note cochée : tous les boutons à aria-pressed="false"', async () => {
    const wrapper = await mount()
    for (const button of wrapper.findAll('button')) {
      expect(button.attributes('aria-pressed')).toBe('false')
    }
  })

  it('clic sur une barre : émet toggle avec sa note', async () => {
    const wrapper = await mount()
    await wrapper.findAll('button')[1]!.trigger('click')
    await wrapper.findAll('button')[4]!.trigger('click')
    expect(wrapper.emitted('toggle')).toEqual([[4], [1]])
  })

  it('suit les props : la barre cochée change sans remonter le composant', async () => {
    const wrapper = await mount([])
    await wrapper.setProps({ selected: [3] })
    expect(wrapper.findAll('button')[2]!.attributes('aria-pressed')).toBe('true')
  })

  it('groupe nommé par son titre visible', async () => {
    const wrapper = await mount()
    const group = wrapper.find('[role="group"]')
    const titleId = group.attributes('aria-labelledby')
    expect(titleId).toBeTruthy()
    expect(wrapper.find(`[id="${titleId}"]`).text()).toBe('Répartition des notes')
  })

  it('aucun avis : 5 barres vides à 0 %, pas de NaN', async () => {
    const wrapper = await mountSuspended(ReviewHistogram, {
      props: { distribution: computeRatingDistribution([]), selected: [] },
    })
    expect(wrapper.text()).not.toContain('NaN')
    expect(wrapper.findAll('.histogram__fill').map((rect) => rect.attributes('width'))).toEqual([
      '0',
      '0',
      '0',
      '0',
      '0',
    ])
  })

  describe('dans un formulaire GET (submitName, fonctionne sans JavaScript)', () => {
    async function mountForm(selected: RatingValue[]) {
      return mountSuspended(ReviewHistogram, {
        props: { distribution, selected, submitName: 'avis_notes' },
      })
    }

    it('boutons d’envoi qui portent la sélection basculée', async () => {
      const wrapper = await mountForm([4])
      const buttons = wrapper.findAll('button')
      expect(buttons.map((button) => button.attributes('type'))).toEqual(Array(5).fill('submit'))
      expect(buttons.map((button) => button.attributes('name'))).toEqual(
        Array(5).fill('avis_notes'),
      )
      // 5 ajoute 5 à [4], 4 retire 4 (sélection vide), les autres s'ajoutent dans l'ordre 5 → 1.
      expect(buttons.map((button) => button.attributes('value'))).toEqual([
        '5,4',
        '',
        '4,3',
        '4,2',
        '4,1',
      ])
    })

    it('avec JavaScript : le clic émet toggle et empêche l’envoi du formulaire', async () => {
      const wrapper = await mountForm([])
      const event = new MouseEvent('click', { bubbles: true, cancelable: true })
      wrapper.findAll('button')[0]!.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
      expect(wrapper.emitted('toggle')).toEqual([[5]])
    })

    it('sans submitName : bouton simple, le clic n’est pas annulé', async () => {
      const wrapper = await mount()
      const event = new MouseEvent('click', { bubbles: true, cancelable: true })
      wrapper.findAll('button')[0]!.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      expect(wrapper.findAll('button')[0]!.attributes('value')).toBeUndefined()
    })
  })
})
