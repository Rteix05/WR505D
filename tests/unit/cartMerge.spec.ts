import { describe, expect, it } from 'vitest'
import { MAX_CART_LINES } from '../../utils/cart'
import { mergeCarts, mergeMessage, removedMessage } from '../../utils/cartMerge'
import type { CartItem } from '../../types/cart'

function item(productId: number, quantity: number, overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId,
    quantity,
    unitPriceCents: 1000 + productId,
    category: 'beauty',
    stock: 10,
    ...overrides,
  }
}

const A = 1
const B = 2
const C = 3
const STOCK = { [A]: 10, [B]: 10, [C]: 10 }

function summary(items: CartItem[]): Array<[number, number]> {
  return items.map((line) => [line.productId, line.quantity])
}

describe('mergeCarts : exemple du sujet', () => {
  it('A×2 + B×1 (invité) et A×3 + C×1 (compte) donnent A×3, B×1, C×1', () => {
    const merged = mergeCarts([item(A, 2), item(B, 1)], [item(A, 3), item(C, 1)], STOCK)
    expect(summary(merged)).toEqual([
      [A, 3],
      [B, 1],
      [C, 1],
    ])
  })
})

describe('mergeCarts : produit des deux côtés', () => {
  it('garde la plus grande des deux quantités, sans les additionner', () => {
    expect(summary(mergeCarts([item(A, 4)], [item(A, 2)], STOCK))).toEqual([[A, 4]])
    expect(summary(mergeCarts([item(A, 2)], [item(A, 4)], STOCK))).toEqual([[A, 4]])
  })

  it('plafonne la quantité retenue au stock', () => {
    expect(summary(mergeCarts([item(A, 2)], [item(A, 9)], { [A]: 5 }))).toEqual([[A, 5]])
  })

  it('reprend le prix et la catégorie de la ligne invité et le stock de stockById', () => {
    const guest = item(A, 1, { unitPriceCents: 500, category: 'beauty', stock: 3 })
    const account = item(A, 2, { unitPriceCents: 700, category: 'fragrances', stock: 8 })
    expect(mergeCarts([guest], [account], { [A]: 6 })).toEqual([
      { productId: A, quantity: 2, unitPriceCents: 500, category: 'beauty', stock: 6 },
    ])
  })
})

describe('mergeCarts : produit d’un seul côté', () => {
  it('garde une ligne de l’invité absente du compte', () => {
    expect(summary(mergeCarts([item(B, 2)], [], STOCK))).toEqual([[B, 2]])
  })

  it('garde une ligne du compte absente de l’invité', () => {
    expect(summary(mergeCarts([], [item(C, 2)], STOCK))).toEqual([[C, 2]])
  })

  it('plafonne au stock les lignes d’un seul côté', () => {
    const merged = mergeCarts([item(B, 8)], [item(C, 9)], { [B]: 3, [C]: 4 })
    expect(summary(merged)).toEqual([
      [B, 3],
      [C, 4],
    ])
  })
})

describe('mergeCarts : ordre', () => {
  it('place les lignes de l’invité d’abord, puis celles que seul le compte possède', () => {
    const merged = mergeCarts([item(B, 1), item(A, 1)], [item(C, 1), item(A, 2), item(4, 1)], {
      ...STOCK,
      4: 10,
    })
    expect(merged.map((line) => line.productId)).toEqual([B, A, C, 4])
  })

  it('donne le même résultat à chaque appel', () => {
    const guest = [item(B, 1), item(A, 1)]
    const account = [item(C, 1), item(A, 2)]
    expect(mergeCarts(guest, account, STOCK)).toEqual(mergeCarts(guest, account, STOCK))
  })
})

describe('mergeCarts : stock inconnu ou nul', () => {
  it('retire un produit dont le stock vaut 0 (rupture)', () => {
    expect(summary(mergeCarts([item(A, 2), item(B, 1)], [], { [A]: 0, [B]: 10 }))).toEqual([[B, 1]])
  })

  it('retire un produit en rupture même s’il vient du compte', () => {
    expect(mergeCarts([], [item(C, 2)], { [C]: 0 })).toEqual([])
  })

  it('stock absent de stockById : utilise le stock porté par la ligne', () => {
    expect(summary(mergeCarts([item(A, 8, { stock: 5 })], [], {}))).toEqual([[A, 5]])
  })

  it('stock absent de stockById des deux côtés : retient le plus petit stock des lignes', () => {
    const merged = mergeCarts([item(A, 9, { stock: 7 })], [item(A, 9, { stock: 4 })], {})
    expect(summary(merged)).toEqual([[A, 4]])
  })

  it('stock invalide dans stockById (négatif, décimal, NaN) : traité comme inconnu', () => {
    const line = item(A, 8, { stock: 5 })
    expect(summary(mergeCarts([line], [], { [A]: -2 }))).toEqual([[A, 5]])
    expect(summary(mergeCarts([line], [], { [A]: 2.5 }))).toEqual([[A, 5]])
    expect(summary(mergeCarts([line], [], { [A]: Number.NaN }))).toEqual([[A, 5]])
  })
})

describe('mergeCarts : paniers vides', () => {
  it('deux paniers vides donnent un panier vide', () => {
    expect(mergeCarts([], [], STOCK)).toEqual([])
  })

  it('panier du compte vide : le panier invité est gardé', () => {
    expect(summary(mergeCarts([item(A, 2), item(B, 1)], [], STOCK))).toEqual([
      [A, 2],
      [B, 1],
    ])
  })

  it('panier invité vide : le panier du compte est repris', () => {
    expect(summary(mergeCarts([], [item(A, 2), item(C, 1)], STOCK))).toEqual([
      [A, 2],
      [C, 1],
    ])
  })
})

describe('mergeCarts : doublons et lignes invalides', () => {
  it('additionne les doublons d’un même panier avant de comparer les deux côtés', () => {
    const merged = mergeCarts([item(A, 1), item(A, 2)], [item(A, 2)], STOCK)
    expect(summary(merged)).toEqual([[A, 3]])
  })

  it('plafonne la somme des doublons au stock', () => {
    expect(summary(mergeCarts([item(A, 4), item(A, 4)], [], { [A]: 5 }))).toEqual([[A, 5]])
  })

  it('ignore une ligne dont la quantité n’est pas un entier positif', () => {
    const merged = mergeCarts([item(A, 0), item(B, -1), item(C, 1.5)], [item(A, 2)], STOCK)
    expect(summary(merged)).toEqual([[A, 2]])
  })

  it('limite le résultat à MAX_CART_LINES lignes, en gardant d’abord l’invité', () => {
    const guest = Array.from({ length: MAX_CART_LINES - 1 }, (_, index) => item(index + 1, 1))
    const account = [item(100, 1), item(101, 1)]
    const stock = Object.fromEntries([...guest, ...account].map((line) => [line.productId, 10]))
    const merged = mergeCarts(guest, account, stock)
    expect(merged).toHaveLength(MAX_CART_LINES)
    expect(merged[MAX_CART_LINES - 1]?.productId).toBe(100)
  })

  it('ne modifie pas les tableaux reçus', () => {
    const guest = [item(A, 2)]
    const account = [item(A, 3), item(C, 1)]
    const guestCopy = structuredClone(guest)
    const accountCopy = structuredClone(account)
    mergeCarts(guest, account, STOCK)
    expect(guest).toEqual(guestCopy)
    expect(account).toEqual(accountCopy)
  })
})

describe('mergeMessage', () => {
  it('annonce 2 articles : A passe de 2 à 3 (+1) et C est ajouté (+1)', () => {
    const guest = [item(A, 2), item(B, 1)]
    const merged = mergeCarts(guest, [item(A, 3), item(C, 1)], STOCK)
    expect(mergeMessage(guest, merged)).toBe(
      '2 articles de votre compte ont été ajoutés à votre panier',
    )
  })

  it('utilise le singulier pour 1 article', () => {
    const guest = [item(A, 1)]
    const merged = mergeCarts(guest, [item(C, 1)], STOCK)
    expect(mergeMessage(guest, merged)).toBe(
      '1 article de votre compte a été ajouté à votre panier',
    )
  })

  it('compte les exemplaires ajoutés, pas les lignes', () => {
    const guest: CartItem[] = []
    const merged = mergeCarts(guest, [item(C, 3)], STOCK)
    expect(mergeMessage(guest, merged)).toBe(
      '3 articles de votre compte ont été ajoutés à votre panier',
    )
  })

  it('ne dit rien quand le panier du compte est vide', () => {
    const guest = [item(A, 2)]
    expect(mergeMessage(guest, mergeCarts(guest, [], STOCK))).toBeNull()
  })

  it('ne dit rien quand le panier invité contenait déjà tout', () => {
    const guest = [item(A, 3), item(B, 1)]
    expect(mergeMessage(guest, mergeCarts(guest, [item(A, 2), item(B, 1)], STOCK))).toBeNull()
  })

  it('ne compte pas ce que le plafond du stock a retiré', () => {
    const guest = [item(A, 5)]
    const merged = mergeCarts(guest, [item(A, 9)], { [A]: 5 })
    expect(mergeMessage(guest, merged)).toBeNull()
  })

  it('ne dit rien si les deux paniers sont vides', () => {
    expect(mergeMessage([], [])).toBeNull()
  })
})

describe('removedMessage (suite à la review de #88)', () => {
  it('signale un article invité en rupture', () => {
    const guest = [item(A, 2)]
    expect(removedMessage(guest, mergeCarts(guest, [], { [A]: 0 }))).toBe(
      '2 articles de votre panier ont été retirés faute de stock',
    )
  })

  it('signale une quantité réduite par le stock, au singulier', () => {
    const guest = [item(A, 4)]
    expect(removedMessage(guest, mergeCarts(guest, [], { [A]: 3 }))).toBe(
      '1 article de votre panier a été retiré faute de stock',
    )
  })

  it('ne dit rien quand l’invité garde tout', () => {
    const guest = [item(A, 2)]
    expect(removedMessage(guest, mergeCarts(guest, [item(C, 1)], STOCK))).toBeNull()
  })

  it('retire la ligne quand aucun stock n’est utilisable', () => {
    const guest = [item(A, 1, { stock: -1 })]
    expect(mergeCarts(guest, [], { [A]: -1 })).toEqual([])
  })
})
