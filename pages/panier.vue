<script setup lang="ts">
const cart = useCartStore()

// Panier rempli = étape 1 du tunnel de commande (#81) : titre « Étape 1 sur 5 – Panier ».
useHead({ titleTemplate: (): string => (cart.isEmpty ? '%s · ChampaShop' : '%s – ChampaShop') })
useSeoMeta({
  title: (): string => (cart.isEmpty ? 'Panier' : stepTitle('panier')),
  description: 'Votre panier ChampaShop : articles, code promo, remises et total.',
  robots: 'noindex, nofollow',
})

const { productFor, syncMessages } = await useCartProducts()

const statusMessage = ref('')
// Focus sur le titre en arrivant d'une autre étape (« Retour au panier ») ou d'une autre page.
const { heading: titleRef } = useStepHeading()

const promoAccepted = computed((): boolean =>
  cart.summary.discounts.some((discount) => discount.id === 'TROYES10'),
)
const shippingRemaining = computed((): number | null =>
  freeShippingRemainingCents(cart.items, cart.summary),
)

function titleOf(productId: number): string {
  return productFor(productId)?.title ?? `Produit n° ${productId}`
}

/**
 * Texte de la zone `role="status"`. Vidée puis remplie au tick suivant : un lecteur d'écran
 * n'annonce pas un texte identique au précédent (deux refus « stock maximum » de suite).
 */
function announce(message: string): void {
  statusMessage.value = ''
  void nextTick(() => {
    statusMessage.value = message
  })
}

function onQuantity(productId: number, quantity: number): void {
  const refusal = cart.setQuantity(productId, quantity)
  if (refusal) return announce(refusal)
  const line = cart.items.find((item) => item.productId === productId)
  if (line)
    announce(quantityAnnouncement(titleOf(productId), line.quantity, cart.summary.totalCents))
}

function onRemove(productId: number): void {
  const title = titleOf(productId)
  cart.remove(productId)
  announce(`« ${title} » a été retiré du panier.`)
  // Le bouton cliqué vient de disparaître : on replace le focus sur le titre
  // pour que la navigation au clavier reparte d'un endroit connu.
  titleRef.value?.focus()
}
</script>

<template>
  <section class="cart" aria-labelledby="cart-title">
    <CheckoutSteps v-if="!cart.isEmpty" current="panier" />
    <h1 id="cart-title" ref="titleRef" tabindex="-1">Mon panier</h1>

    <p role="status" class="cart__status">{{ statusMessage }}</p>

    <ul v-if="syncMessages.length" class="cart__notices">
      <li v-for="message in syncMessages" :key="message">{{ message }}</li>
    </ul>

    <div v-if="cart.isEmpty" class="cart__empty">
      <p>Votre panier est vide.</p>
      <NuxtLink to="/">Continuer mes achats</NuxtLink>
    </div>

    <div v-else class="cart__layout">
      <ul class="cart__lines" aria-label="Articles du panier">
        <CartItemRow
          v-for="item in cart.items"
          :key="item.productId"
          :item="item"
          :title="titleOf(item.productId)"
          :thumbnail="productFor(item.productId)?.thumbnail"
          :discount-cents="lineBeautyDiscountCents(item, cart.summary)"
          @update-quantity="onQuantity(item.productId, $event)"
          @remove="onRemove(item.productId)"
        />
      </ul>

      <div class="cart__side">
        <CartPromoForm
          :code="cart.promoCode"
          :accepted="promoAccepted"
          :messages="cart.summary.messages"
          @apply="cart.setPromoCode"
          @clear="cart.setPromoCode('')"
        />
        <CartSummaryPanel
          :summary="cart.summary"
          :free-shipping-remaining-cents="shippingRemaining"
        />
        <!-- Un lien et pas un bouton : il mène à une page, et fonctionne sans JavaScript (#65). -->
        <NuxtLink to="/commande" class="btn cart__checkout">Valider ma commande</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cart h1:focus {
  outline: none;
}
.cart h1:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
.cart__status:empty {
  margin: 0;
}
.cart__notices {
  padding: 0.75rem 1rem 0.75rem 2rem;
  background: var(--color-warning-bg);
  border: 1px solid var(--color-warning-border);
  border-radius: var(--radius-md);
}
.cart__layout {
  display: grid;
  gap: var(--space-5);
}
@media (min-width: 768px) {
  .cart__layout {
    grid-template-columns: 1fr 20rem;
    align-items: start;
  }
}
.cart__lines {
  margin: 0;
  padding: 0 var(--space-4);
  list-style: none;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}
.cart__lines > :last-child {
  border-bottom: none;
}
.cart__side {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}
.cart__checkout {
  width: 100%;
}
</style>
