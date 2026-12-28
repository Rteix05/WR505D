import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'

const { fetchUserCarts, getProductsByIds } = vi.hoisted(() => ({
  fetchUserCarts: vi.fn(),
  getProductsByIds: vi.fn(),
}))

mockNuxtImport('useAccountCartApi', () => () => ({ fetchUserCarts }))
mockNuxtImport('useApi', () => () => ({ getProductsByIds }))

const PRODUCTS = [
  { id: 1, price: 9.99, category: 'beauty', stock: 5 },
  { id: 3, price: 14.99, category: 'beauty', stock: 89 },
]

function accountCart(...products: Array<{ id: number; quantity: number }>): unknown {
  return { carts: [{ products }] }
}

describe('useCartStore.mergeAccountCart', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useCartStore().clear()
    fetchUserCarts.mockReset()
    getProductsByIds.mockReset()
    getProductsByIds.mockResolvedValue({ products: PRODUCTS, missingIds: [], failedIds: [] })
  })

  it('fusionne le panier du compte et renvoie le message', async () => {
    const cart = useCartStore()
    cart.add({ id: 1, price: 9.99, category: 'beauty', stock: 5 }, 2)
    fetchUserCarts.mockResolvedValue(accountCart({ id: 1, quantity: 3 }, { id: 3, quantity: 1 }))

    const message = await cart.mergeAccountCart(1)

    expect(fetchUserCarts).toHaveBeenCalledWith(1)
    expect(cart.items.map((line) => [line.productId, line.quantity])).toEqual([
      [1, 3],
      [3, 1],
    ])
    expect(message).toBe('2 articles de votre compte ont été ajoutés à votre panier.')
  })

  it('annonce aussi ce que le stock a retiré au panier invité', async () => {
    const cart = useCartStore()
    cart.add({ id: 1, price: 9.99, category: 'beauty', stock: 99 }, 7)
    fetchUserCarts.mockResolvedValue(accountCart({ id: 3, quantity: 1 }))

    expect(await cart.mergeAccountCart(1)).toBe(
      '1 article de votre compte a été ajouté à votre panier. 2 articles de votre panier ont été retirés faute de stock.',
    )
  })

  it('panier du compte vide : panier invité intact, aucun produit demandé', async () => {
    const cart = useCartStore()
    cart.add({ id: 1, price: 9.99, category: 'beauty', stock: 5 })
    fetchUserCarts.mockResolvedValue({ carts: [] })

    expect(await cart.mergeAccountCart(1)).toBeNull()
    expect(cart.itemCount).toBe(1)
    expect(getProductsByIds).not.toHaveBeenCalled()
  })

  it('erreur réseau : panier invité intact, sans exception', async () => {
    const cart = useCartStore()
    cart.add({ id: 1, price: 9.99, category: 'beauty', stock: 5 })
    fetchUserCarts.mockRejectedValue(new Error('réseau'))

    await expect(cart.mergeAccountCart(1)).resolves.toBeNull()
    expect(cart.itemCount).toBe(1)
  })
})
