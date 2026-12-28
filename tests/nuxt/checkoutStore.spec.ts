import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { CheckoutForm } from '~/types/checkout'
import type { AuthUser } from '~/types/dummyjson'

const prefilled: CheckoutForm = {
  fullName: 'Emily Johnson',
  email: 'emily.johnson@x.dummyjson.com',
  address: '626 Main Street',
  postalCode: '29112',
  city: 'Phoenix',
  phone: '+81 965-431-3024',
}

describe('useCheckoutStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('part d’un formulaire vide, sans paiement ni coordonnées validées', () => {
    const store = useCheckoutStore()
    expect(store.form).toEqual(prefillCheckout(null))
    expect(store.initialized).toBe(false)
    expect(store.contactDone).toBe(false)
    expect(store.payment).toBeNull()
  })

  it('init : pré-remplit une seule fois, la saisie suivante n’est jamais écrasée', () => {
    const store = useCheckoutStore()
    store.init(prefilled)
    store.form.address = '12 rue de la Cité'
    // Retour sur l'étape : la page rappelle init avec le profil, la saisie reste.
    store.init(prefilled)
    expect(store.form.address).toBe('12 rue de la Cité')
    expect(store.initialized).toBe(true)
  })

  it('init copie le profil : le modifier ensuite ne touche pas le formulaire', () => {
    const store = useCheckoutStore()
    const profile = { ...prefilled }
    store.init(profile)
    profile.city = 'Troyes'
    expect(store.form.city).toBe('Phoenix')
  })

  it('confirmContact : la version normalisée remplace la saisie et ouvre la livraison', () => {
    const store = useCheckoutStore()
    store.init(prefilled)
    store.confirmContact({ ...prefilled, postalCode: '10000' })
    expect(store.form.postalCode).toBe('10000')
    expect(store.contactDone).toBe(true)
  })

  it('editContact : une modification après validation referme la livraison', () => {
    const store = useCheckoutStore()
    store.confirmContact(prefilled)
    store.editContact()
    expect(store.contactDone).toBe(false)
  })

  it('setPayment garde le choix entre les étapes', () => {
    const store = useCheckoutStore()
    store.setPayment('virement')
    expect(store.payment).toBe('virement')
  })

  it('reset : après la commande, plus rien en mémoire', () => {
    const store = useCheckoutStore()
    store.init(prefilled)
    store.confirmContact(prefilled)
    store.setPayment('carte')
    store.reset()
    expect(store.form).toEqual(prefillCheckout(null))
    expect(store.initialized).toBe(false)
    expect(store.contactDone).toBe(false)
    expect(store.payment).toBeNull()
  })

  // Suite à la review de #97 : la saisie d'un compte ne doit jamais apparaître au suivant.
  describe('changement de compte', () => {
    const account = (id: number, firstName: string, lastName: string): AuthUser => ({
      id,
      username: firstName.toLowerCase(),
      email: `${firstName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      image: '',
    })
    const emily = account(1, 'Emily', 'Johnson')
    const michael = account(2, 'Michael', 'Williams')

    function filledStore(): ReturnType<typeof useCheckoutStore> {
      useUserStore().setUser(emily)
      const store = useCheckoutStore()
      store.init(prefilled)
      store.confirmContact(prefilled)
      store.setPayment('carte')
      return store
    }

    it('déconnexion (logout ou session expirée) : tout est vidé', () => {
      const store = filledStore()
      useUserStore().setUser(null)
      expect(store.form).toEqual(prefillCheckout(null))
      expect(store.initialized).toBe(false)
      expect(store.contactDone).toBe(false)
      expect(store.payment).toBeNull()
    })

    it('autre compte sans déconnexion : tout est vidé', () => {
      const store = filledStore()
      useUserStore().setUser(michael)
      expect(store.form).toEqual(prefillCheckout(null))
      expect(store.initialized).toBe(false)
    })

    it('même compte rechargé (profil rafraîchi) : la saisie reste', () => {
      const store = filledStore()
      useUserStore().setUser({ ...emily })
      expect(store.form).toEqual(prefilled)
      expect(store.payment).toBe('carte')
    })
  })

  it('n’est jamais persisté : aucun cookie écrit', () => {
    const store = useCheckoutStore()
    store.init(prefilled)
    store.setPayment('carte')
    expect(document.cookie).not.toMatch(/checkout|626 Main|965-431/)
  })
})
