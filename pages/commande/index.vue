<script setup lang="ts">
import type {
  CheckoutErrors,
  CheckoutField,
  CheckoutStep,
  ErrorSummaryItem,
} from '~/types/checkout'
import type { CartAddResponse, User } from '~/types/dummyjson'
import { SessionExpiredError } from '~/utils/authFetch'

// DummyJSON exige un `userId` pour enregistrer un panier : la commande demande d'être connecté.
// Le middleware renvoie vers /connexion?redirect=/commande (étape 2), puis ici après la connexion.
definePageMeta({ middleware: 'auth' })

const route = useRoute()
const { $authFetch } = useNuxtApp()
const auth = useAuthStore()
const { user } = storeToRefs(auth)
const cart = useCartStore()
const checkout = useCheckoutStore()
const { form, payment } = storeToRefs(checkout)
// Prix et stock relus auprès de l'API, comme sur /panier : un changement doit se voir AVANT de
// payer, pas après (suite à la review de #70).
const { productFor, syncMessages } = await useCartProducts()

// Étapes 3 et 4 sur cette page. `/commande` seul = coordonnées : c'est l'URL du `redirect`
// de la connexion (et celle qu'attend le parcours du sujet). Une étape qui n'est pas encore
// permise (livraison sans coordonnées validées, lien partagé…) affiche la dernière permise.
const step = computed((): CheckoutStep =>
  resolveCheckoutStep(parseCheckoutStep(route.query.etape) ?? 'coordonnees', {
    cartEmpty: cart.isEmpty,
    loggedIn: user.value !== null,
    contactValid: checkout.contactDone,
  }),
)
const title = computed((): string => (step.value === 'panier' ? 'Commande' : stepTitle(step.value)))

// « Étape 3 sur 5 – Coordonnées – ChampaShop » : le séparateur du sujet, pas le « · » du site.
useHead({ titleTemplate: '%s – ChampaShop' })
useSeoMeta({
  title,
  description: 'Vos coordonnées de livraison et le paiement simulé de votre commande ChampaShop.',
  robots: 'noindex, nofollow',
})

const { heading, focusHeading } = useStepHeading()
// Changement d'étape sur la même page (Continuer, Retour, bouton précédent) : focus sur le titre.
watch(step, focusHeading)

// `?etape=livraison` refusé (coordonnées pas encore validées) : l'URL suit l'étape affichée,
// sinon « précédent » ramènerait sur une étape qui n'existe pas.
if (!cart.isEmpty && route.query.etape !== undefined && step.value === 'coordonnees') {
  await navigateTo({ path: '/commande' }, { replace: true })
}

// Pré-remplissage depuis /auth/me (le sujet) : adresse et téléphone, que le store d'auth ne
// garde pas (profil réduit). Une seule fois : revenir à l'étape garde ce qui a été tapé.
if (!checkout.initialized) {
  // Clé par compte : le profil mis en cache d'un compte ne sert jamais au suivant.
  const { data: profile } = await useAsyncData(
    `checkout-profile-${user.value?.id ?? 'invite'}`,
    // Seuls les champs utiles sortent de la fonction : le payload SSR ne contient rien d'autre.
    async () => prefillCheckout(await $authFetch<User>('/auth/me')),
  )
  checkout.init(profile.value ?? prefillCheckout(user.value))
}

const LABELS: Record<CheckoutField, string> = {
  fullName: 'Nom et prénom',
  email: 'Adresse e-mail',
  address: 'Adresse',
  postalCode: 'Code postal',
  city: 'Ville',
  phone: 'Téléphone',
}
// Valeurs `autocomplete` standard : le navigateur propose les coordonnées enregistrées (WCAG 1.3.5).
const AUTOCOMPLETE: Record<CheckoutField, string> = {
  fullName: 'name',
  email: 'email',
  address: 'street-address',
  postalCode: 'postal-code',
  city: 'address-level2',
  phone: 'tel',
}
// `email` et `tel` : clavier adapté sur mobile ; le reste en texte.
const INPUT_TYPES: Partial<Record<CheckoutField, string>> = { email: 'email', phone: 'tel' }

const errors = ref<CheckoutErrors>({})
const paymentError = ref('')
const formError = ref('')
const pending = ref(false)
const summaryBox = ref<{ focus: () => void } | null>(null)

const contactSummary = computed((): ErrorSummaryItem[] =>
  checkoutErrorList(errors.value).map(({ field, message }) => ({
    targetId: `checkout-${field}`,
    message: `${LABELS[field]} : ${message}`,
  })),
)
const paymentSummary = computed((): ErrorSummaryItem[] =>
  paymentError.value
    ? [{ targetId: `payment-${PAYMENT_METHODS[0]}`, message: paymentError.value }]
    : [],
)

const payLabel = computed(
  (): string => `Payer ${formatCents(cart.summary.totalCents)} (paiement simulé)`,
)

function titleOf(productId: number): string {
  return productFor(productId)?.title ?? `Produit n° ${productId}`
}

/** Après une soumission invalide : le récapitulatif reçoit le focus et se lit en entier. */
function focusSummary(): void {
  void nextTick(() => summaryBox.value?.focus())
}

// Une coordonnée modifiée après « Continuer » doit être revalidée avant de repasser à la livraison.
watch(form, () => checkout.editContact(), { deep: true, flush: 'sync' })

async function onContinue(): Promise<void> {
  const normalized = normalizeCheckoutForm(form.value)
  errors.value = validateCheckout(normalized)
  if (firstInvalidField(errors.value)) {
    focusSummary()
    return
  }
  // Après le watch ci-dessus (flush sync) : la version normalisée remplace la saisie, puis
  // l'étape est marquée validée.
  checkout.confirmContact(normalized)
  await navigateTo({ path: '/commande', query: { etape: 'livraison' } })
}

async function onPay(): Promise<void> {
  formError.value = ''
  if (pending.value || !user.value) return

  const choice = validatePayment(payment.value)
  if ('error' in choice) {
    paymentError.value = choice.error
    focusSummary()
    return
  }
  paymentError.value = ''

  pending.value = true
  try {
    const order = await $authFetch<CartAddResponse>('/carts/add', {
      method: 'POST',
      body: { ...toCartAddBody(user.value.id, cart.items) },
    })
    await navigateTo({ path: '/commande/confirmation', query: { numero: String(order.id) } })
    // Vidés après la navigation : sinon la page afficherait « panier vide » le temps de partir.
    cart.clear()
    checkout.reset()
  } catch (error) {
    if (error instanceof SessionExpiredError) {
      await navigateTo(loginRedirectLocation('/commande'))
      return
    }
    // Panier et saisie gardés : l'utilisateur peut réessayer sans rien ressaisir.
    formError.value = orderErrorMessage(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <section class="checkout" aria-labelledby="checkout-title">
    <CheckoutSteps :current="step" />
    <h1 id="checkout-title" ref="heading" tabindex="-1">{{ title }}</h1>

    <div v-if="cart.isEmpty" class="checkout__empty">
      <p>Votre panier est vide : il n'y a rien à commander.</p>
      <NuxtLink to="/produits">Voir les produits</NuxtLink>
    </div>

    <div v-else class="checkout__layout">
      <div>
        <ul
          v-if="syncMessages.length"
          class="checkout__notices"
          aria-label="Changements dans votre panier"
        >
          <li v-for="message in syncMessages" :key="message">{{ message }}</li>
        </ul>
        <!-- Toujours présente (même vide) : un lecteur d'écran n'annonce une zone role="alert" que si elle existait déjà. -->
        <p class="checkout__alert" :class="{ 'checkout__alert--visible': formError }" role="alert">
          {{ formError }}
        </p>

        <!-- Étape 3 : coordonnées -->
        <form
          v-if="step === 'coordonnees'"
          class="checkout__form"
          novalidate
          @submit.prevent="onContinue"
        >
          <CheckoutErrorSummary ref="summaryBox" :items="contactSummary" />

          <fieldset class="checkout__fieldset">
            <legend>Coordonnées de livraison</legend>
            <p class="checkout__hint">Tous les champs sont obligatoires.</p>

            <div v-for="field in CHECKOUT_FIELDS" :key="field" class="checkout__field">
              <label :for="`checkout-${field}`">{{ LABELS[field] }}</label>
              <input
                :id="`checkout-${field}`"
                v-model="form[field]"
                :name="field"
                :type="INPUT_TYPES[field] ?? 'text'"
                :inputmode="field === 'postalCode' ? 'numeric' : undefined"
                :autocomplete="AUTOCOMPLETE[field]"
                required
                :aria-invalid="errors[field] ? 'true' : undefined"
                :aria-describedby="errors[field] ? `checkout-${field}-error` : undefined"
              />
              <p v-if="errors[field]" :id="`checkout-${field}-error`" class="checkout__error">
                {{ errors[field] }}
              </p>
            </div>
          </fieldset>

          <div class="checkout__actions">
            <NuxtLink to="/panier" class="checkout__back">Retour au panier</NuxtLink>
            <button type="submit" class="btn">Continuer vers la livraison</button>
          </div>
        </form>

        <!-- Étape 4 : livraison et paiement -->
        <form v-else class="checkout__form" novalidate @submit.prevent="onPay">
          <CheckoutErrorSummary ref="summaryBox" :items="paymentSummary" />

          <section class="checkout__fieldset" aria-labelledby="delivery-title">
            <h2 id="delivery-title" class="checkout__subtitle">Livraison</h2>
            <p>{{ deliveryLabel(cart.summary.shippingCents) }}</p>
            <p class="checkout__hint">
              À {{ form.fullName }}, {{ form.address }}, {{ form.postalCode }} {{ form.city }}.
            </p>
          </section>

          <!-- Le groupe porte la description (lue en y entrant), chaque bouton radio porte
               aria-invalid comme les autres champs (suite à la review de #97). -->
          <fieldset
            class="checkout__fieldset"
            :aria-describedby="paymentError ? 'payment-error payment-notice' : 'payment-notice'"
          >
            <legend>Mode de paiement (obligatoire)</legend>
            <p id="payment-notice" class="checkout__notice">
              Paiement simulé : aucun numéro n'est demandé et rien n'est débité.
            </p>
            <div v-for="method in PAYMENT_METHODS" :key="method" class="checkout__radio">
              <input
                :id="`payment-${method}`"
                v-model="payment"
                type="radio"
                name="payment"
                :value="method"
                :aria-invalid="paymentError ? 'true' : undefined"
              />
              <label :for="`payment-${method}`">{{ PAYMENT_LABELS[method] }}</label>
            </div>
            <p v-if="paymentError" id="payment-error" class="checkout__error">
              {{ paymentError }}
            </p>
          </fieldset>

          <div class="checkout__actions">
            <NuxtLink to="/commande" class="checkout__back">Retour aux coordonnées</NuxtLink>
            <button
              type="submit"
              class="btn checkout__submit"
              :disabled="pending"
              :aria-busy="pending"
              aria-describedby="payment-notice"
            >
              {{ pending ? 'Paiement en cours…' : payLabel }}
            </button>
          </div>
        </form>
      </div>

      <div class="checkout__side">
        <section class="checkout__items" aria-labelledby="items-title">
          <h2 id="items-title">Votre commande</h2>
          <ul>
            <li v-for="item in cart.items" :key="item.productId">
              {{ titleOf(item.productId) }} × {{ item.quantity }}
            </li>
          </ul>
          <NuxtLink to="/panier">Modifier le panier</NuxtLink>
        </section>
        <!-- Pas d'incitation « Plus que X € » ici, mais l'explication du meuble reste (#90). -->
        <CartSummaryPanel
          :summary="cart.summary"
          :shipping-note="shippingNote(cart.items, cart.summary, { freeShippingHint: false })"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.checkout__layout {
  display: grid;
  gap: var(--space-6);
}
@media (min-width: 768px) {
  .checkout__layout {
    grid-template-columns: 1fr 20rem;
    align-items: start;
  }
}
.checkout__alert {
  margin: 0;
}
.checkout__alert--visible {
  margin: 0 0 var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
  color: var(--color-danger);
}
.checkout__notices {
  margin: 0 0 var(--space-4);
  padding: var(--space-3) var(--space-4) var(--space-3) var(--space-6);
  color: var(--color-warning-text);
  background: var(--color-warning-bg);
  border: 1px solid var(--color-warning-border);
  border-radius: var(--radius-md);
}
.checkout__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}
.checkout__fieldset {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.checkout__fieldset legend {
  padding: 0 var(--space-1);
  font-weight: 600;
  color: var(--color-heading);
}
.checkout__hint,
.checkout__notice {
  margin: 0;
  color: var(--color-text-muted);
}
.checkout__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.checkout__field input {
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font: inherit;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}
.checkout__field input[aria-invalid='true'] {
  border-color: var(--color-danger);
}
.checkout__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
}
.checkout__submit:disabled {
  opacity: 0.7;
  cursor: wait;
}
.checkout__side {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}
.checkout__items {
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.checkout__items h2 {
  margin: 0 0 var(--space-2);
  font-size: 1.125rem;
}
.checkout__items ul {
  margin: 0 0 var(--space-2);
  padding-left: var(--space-5);
}
.checkout__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.checkout__subtitle {
  margin: 0;
  font-size: 1.125rem;
}
.checkout__radio {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
}
.checkout__radio input {
  width: 1.25rem;
  height: 1.25rem;
}
.checkout__fieldset p {
  margin: 0;
}
</style>
