import { defineStore } from 'pinia'
import type { CheckoutForm, PaymentMethod } from '~/types/checkout'

/**
 * Saisie du tunnel de commande (#81), gardée entre les étapes : « Retour » et le bouton
 * précédent du navigateur retrouvent les champs remplis. **Jamais persistée** (ni cookie, ni
 * stockage) : adresse et téléphone sont des données personnelles, elles disparaissent avec
 * l'onglet. Un rechargement repart du profil `/auth/me`.
 */
export const useCheckoutStore = defineStore('checkout', () => {
  const form = ref<CheckoutForm>(prefillCheckout(null))
  /** Vrai une fois le formulaire pré-rempli : on n'écrase pas ce que l'utilisateur a tapé. */
  const initialized = ref(false)
  /** Vrai quand les coordonnées ont été validées par « Continuer » : la livraison s'ouvre. */
  const contactDone = ref(false)
  const payment = ref<PaymentMethod | null>(null)

  /** Pré-remplit une seule fois ; les visites suivantes gardent la saisie. */
  function init(prefilled: CheckoutForm): void {
    if (initialized.value) return
    form.value = { ...prefilled }
    initialized.value = true
  }

  /** Coordonnées validées : la version normalisée remplace la saisie. */
  function confirmContact(contact: CheckoutForm): void {
    form.value = { ...contact }
    contactDone.value = true
  }

  /** Une modification après validation oblige à revalider avant la livraison. */
  function editContact(): void {
    contactDone.value = false
  }

  function setPayment(method: PaymentMethod): void {
    payment.value = method
  }

  /** Après la commande : rien ne reste en mémoire. */
  function reset(): void {
    form.value = prefillCheckout(null)
    initialized.value = false
    contactDone.value = false
    payment.value = null
  }

  return {
    form,
    initialized,
    contactDone,
    payment,
    init,
    confirmContact,
    editContact,
    setPayment,
    reset,
  }
})
