import { defineStore } from 'pinia'
import type { CartItem, CartProduct, CartProductDetails } from '~/types/cart'
import type { CartSummary } from '~/types/promotions'

export const useCartStore = defineStore('cart', () => {
  // Le cookie est lu pendant le rendu serveur : le panier est déjà là dans le HTML.
  // `unknown` car il vient du navigateur : parseCart le valide avant de s'en servir.
  const cookie = useCookie<unknown>(CART_COOKIE, {
    path: '/',
    sameSite: 'lax',
    secure: !import.meta.dev,
    maxAge: CART_COOKIE_MAX_AGE_SECONDS,
  })
  const initial = parseCart(cookie.value)

  const items = ref<CartItem[]>(initial.items)
  const promoCode = ref<string>(initial.promoCode)

  const itemCount = computed((): number => cartItemCount(items.value))
  const isEmpty = computed((): boolean => items.value.length === 0)
  // Toujours recalculé à partir des lignes : jamais de total stocké qui pourrait être faux.
  const summary = computed((): CartSummary =>
    computeCart(toCartLines(items.value), promoCode.value),
  )

  function persist(): void {
    cookie.value = serializeCart({ items: items.value, promoCode: promoCode.value })
  }

  /** Ajoute un produit ; renvoie le message à afficher (stock atteint…) ou `null`. */
  function add(product: CartProduct, quantity = 1): string | null {
    const result = addToCart(items.value, product, quantity)
    items.value = result.items
    persist()
    return result.message
  }

  function setQuantity(productId: number, quantity: number): string | null {
    const result = updateCartQuantity(items.value, productId, quantity)
    items.value = result.items
    persist()
    return result.message
  }

  function remove(productId: number): void {
    items.value = removeFromCart(items.value, productId)
    persist()
  }

  /** Resynchronise prix et stock avec l'API ; renvoie une explication par ligne modifiée. */
  function sync(products: CartProductDetails[]): string[] {
    const result = syncCartWithProducts(items.value, products)
    items.value = result.items
    persist()
    return result.messages
  }

  function setPromoCode(code: string): void {
    promoCode.value = normalizePromoCode(code)
    persist()
  }

  function clear(): void {
    items.value = []
    promoCode.value = ''
    persist()
  }

  const { fetchUserCarts } = useAccountCartApi()
  const { getProductsByIds } = useApi()
  /** Annonce de la dernière fusion, affichée par le layout. Jamais persistée. */
  const mergeNotice = ref('')

  /**
   * Fusionne le panier du compte avec le panier invité (#83). Renvoie le message à annoncer,
   * ou `null`. La connexion ne doit jamais échouer à cause du panier : en cas d'erreur, le
   * panier invité reste tel quel.
   */
  async function mergeAccountCart(userId: number): Promise<string | null> {
    try {
      const lines = accountCartLines(await fetchUserCarts(userId))
      if (lines.length === 0) return null

      const ids = [...lines, ...items.value].map((line) => line.productId)
      const { products } = await getProductsByIds(ids, {
        select: ['price', 'category', 'stock'],
      })
      const account = buildAccountCart(lines, products)
      // Lu après les requêtes : un ajout fait pendant ce temps n'est pas perdu.
      const guest = items.value
      items.value = mergeCarts(guest, account.items, account.stockById)
      persist()
      const messages = [mergeMessage(guest, items.value), removedMessage(guest, items.value)]
      const sentences = messages.flatMap((message) => (message ? [`${message}.`] : []))
      return sentences.join(' ') || null
    } catch {
      return null
    }
  }

  return {
    items,
    mergeNotice,
    mergeAccountCart,
    promoCode,
    itemCount,
    isEmpty,
    summary,
    add,
    setQuantity,
    remove,
    sync,
    setPromoCode,
    clear,
  }
})
