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

  /** Après la commande ou au changement de compte : rien ne reste en mémoire. */
  function reset(): void {
    form.value = prefillCheckout(null)
    initialized.value = false
    contactDone.value = false
    payment.value = null
  }

  // Suite à la review de #97 : la saisie appartient au compte connecté. Déconnexion, session
  // expirée ou autre compte dans le même onglet : on vide tout, sinon le compte suivant verrait
  // le nom et l'adresse du précédent. Surveiller l'identifiant couvre tous ces chemins (logout,
  // `onSessionExpired` du plugin API, nouvelle connexion) sans que chacun pense à appeler reset.
  const userStore = useUserStore()
  watch(
    () => userStore.user?.id ?? null,
    (id, previous) => {
      if (id !== previous) reset()
    },
    { flush: 'sync' },
  )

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
