import type { CartItem } from '../types/cart'
import { MAX_CART_LINES } from './cart'

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function isKnownStock(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/**
 * Regroupe les lignes d'un même panier par produit (quantités additionnées),
 * dans l'ordre de première apparition. Les lignes à quantité invalide sont ignorées.
 */
function groupByProduct(items: CartItem[]): Map<number, CartItem> {
  const grouped = new Map<number, CartItem>()
  for (const line of items) {
    if (!isPositiveInteger(line.quantity)) continue
    const existing = grouped.get(line.productId)
    grouped.set(
      line.productId,
      existing ? { ...existing, quantity: existing.quantity + line.quantity } : { ...line },
    )
  }
  return grouped
}

/**
 * Stock retenu : `stockById` (données de l'API) fait foi. S'il ne dit rien de ce produit
 * (ou une valeur inutilisable), on prend le plus petit stock porté par les lignes : mieux
 * vaut sous-estimer que laisser commander un produit qui n'existe plus en quantité suffisante.
 */
function resolveStock(
  productId: number,
  stockById: Record<number, number>,
  lines: CartItem[],
): number {
  const fromApi = stockById[productId]
  if (isKnownStock(fromApi)) return fromApi
  const carried = lines.map((line) => line.stock).filter(isKnownStock)
  return carried.length > 0 ? Math.min(...carried) : 0
}

/**
 * Fusionne le panier invité avec celui du compte, sans rien modifier des tableaux reçus.
 *
 * - produit des deux côtés : la plus grande des deux quantités (pas leur somme : le panier
 *   du compte est souvent une ancienne copie du même panier), plafonnée au stock ;
 * - produit d'un seul côté : conservé, plafonné au stock ;
 * - stock à 0 : la ligne est retirée (rupture) ;
 * - ordre : lignes de l'invité (dans leur ordre), puis celles que seul le compte possède ;
 * - doublons dans un même panier : quantités additionnées avant la comparaison ;
 * - prix et catégorie : ceux de l'invité s'il a la ligne, sinon ceux du compte ;
 * - au plus `MAX_CART_LINES` lignes (limite du cookie), l'invité étant gardé en premier.
 */
export function mergeCarts(
  guest: CartItem[],
  account: CartItem[],
  stockById: Record<number, number>,
): CartItem[] {
  const guestLines = groupByProduct(guest)
  const accountLines = groupByProduct(account)
  const productIds = [...new Set([...guestLines.keys(), ...accountLines.keys()])]

  const merged: CartItem[] = []
  for (const productId of productIds) {
    const fromGuest = guestLines.get(productId)
    const fromAccount = accountLines.get(productId)
    const base = fromGuest ?? fromAccount
    // Toujours vrai (l'identifiant vient d'une des deux cartes) : sert au typage seulement.
    if (!base) continue

    const stock = resolveStock(
      productId,
      stockById,
      [fromGuest, fromAccount].filter((line): line is CartItem => line !== undefined),
    )
    const quantity = Math.min(Math.max(fromGuest?.quantity ?? 0, fromAccount?.quantity ?? 0), stock)
    if (quantity <= 0) continue

    merged.push({ ...base, quantity, stock })
  }

  return merged.slice(0, MAX_CART_LINES)
}

/**
 * Message annoncé après la fusion : nombre d'articles (exemplaires) que le compte a ajoutés
 * au panier invité. `null` quand rien n'a changé.
 */
export function mergeMessage(guest: CartItem[], merged: CartItem[]): string | null {
  const guestQuantities = new Map<number, number>()
  for (const [productId, line] of groupByProduct(guest)) {
    guestQuantities.set(productId, line.quantity)
  }

  const added = merged.reduce(
    (sum, line) => sum + Math.max(0, line.quantity - (guestQuantities.get(line.productId) ?? 0)),
    0,
  )
  if (added === 0) return null

  return added === 1
    ? '1 article de votre compte a été ajouté à votre panier'
    : `${added} articles de votre compte ont été ajoutés à votre panier`
}

/**
 * Message annoncé quand le stock a retiré des exemplaires du panier invité (rupture ou quantité
 * réduite) : sans lui, ils disparaîtraient sans explication. `null` si rien n'a été perdu.
 */
export function removedMessage(guest: CartItem[], merged: CartItem[]): string | null {
  const kept = new Map(merged.map((line) => [line.productId, line.quantity]))
  let removed = 0
  for (const [productId, line] of groupByProduct(guest)) {
    removed += Math.max(0, line.quantity - (kept.get(productId) ?? 0))
  }
  if (removed === 0) return null

  return removed === 1
    ? '1 article de votre panier a été retiré faute de stock'
    : `${removed} articles de votre panier ont été retirés faute de stock`
}
