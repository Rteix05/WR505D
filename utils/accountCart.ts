import type { CartItem, CartProduct } from '../types/cart'
import { toCents } from './price'

/** Une ligne du panier du compte : DummyJSON n'en donne ni la catégorie ni le stock. */
export interface AccountCartLine {
  productId: number
  quantity: number
}

export interface AccountCart {
  items: CartItem[]
  stockById: Record<number, number>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

/**
 * Lignes du premier panier de `GET /carts/user/{id}`. La réponse vient du réseau :
 * tout ce qui n'a pas la forme attendue est ignoré.
 */
export function accountCartLines(response: unknown): AccountCartLine[] {
  if (!isRecord(response) || !Array.isArray(response.carts)) return []
  const cart: unknown = response.carts[0]
  if (!isRecord(cart) || !Array.isArray(cart.products)) return []

  return cart.products.flatMap((product: unknown) =>
    isRecord(product) && isPositiveInteger(product.id) && isPositiveInteger(product.quantity)
      ? [{ productId: product.id, quantity: product.quantity }]
      : [],
  )
}

/**
 * Complète les lignes du compte avec les produits rechargés (prix, catégorie, stock), pour que
 * la remise beauté et le plafond au stock restent justes. Une ligne sans produit (supprimé,
 * réseau coupé) est ignorée. `stockById` couvre tous les produits chargés, invité compris.
 */
export function buildAccountCart(lines: AccountCartLine[], products: CartProduct[]): AccountCart {
  const byId = new Map(products.map((product) => [product.id, product]))
  const items = lines.flatMap(({ productId, quantity }) => {
    const product = byId.get(productId)
    if (!product) return []
    return [
      {
        productId,
        quantity,
        unitPriceCents: toCents(product.price),
        category: product.category,
        stock: product.stock,
      },
    ]
  })
  const stockById = Object.fromEntries(products.map((product) => [product.id, product.stock]))
  return { items, stockById }
}
