import { describe, expect, it } from 'vitest'
import {
  FURNITURE_SHIPPING_NOTE,
  discountReason,
  freeShippingRemainingCents,
  lineBeautyDiscountCents,
  quantityAnnouncement,
  shippingNote,
} from '../../utils/cartDetails'
import { toCartLines } from '../../utils/cart'
import { computeCart } from '../../utils/promotions'
import { formatCents } from '../../utils/price'
import type { CartItem } from '../../types/cart'

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId: 1,
    quantity: 1,
    unitPriceCents: 999,
    category: 'beauty',
    stock: 50,
    ...overrides,
  }
}

function summaryOf(items: CartItem[], code?: string) {
  return computeCart(toCartLines(items), code)
}

describe('discountReason', () => {
  it('remise beauté : rappelle la règle', () => {
    const [beauty] = summaryOf([item({ quantity: 3 })]).discounts
    expect(beauty && discountReason(beauty)).toBe(
      '-10 % sur chaque article beauté, dès 3 articles beauté dans le panier.',
    )
  })

  it('code plein : rappelle le seuil', () => {
    const summary = summaryOf([item({ category: 'groceries', unitPriceCents: 6000 })], 'TROYES10')
    const code = summary.discounts.find((discount) => discount.id === 'TROYES10')
    expect(code && discountReason(code)).toMatch(
      /^10,00\s€ de réduction pour un sous-total supérieur à 50,00\s€/,
    )
  })

  it('code plafonné (scénario 2 du sujet) : explique la réduction', () => {
    const summary = summaryOf([item({ quantity: 3, unitPriceCents: 1999 })], 'TROYES10')
    const code = summary.discounts.find((discount) => discount.id === 'TROYES10')
    expect(code?.amountCents).toBe(899)
    expect(code && discountReason(code)).toMatch(
      /^Code réduit à 8,99\s€ : .*25 % du montant brut\.$/,
    )
  })
})

describe('lineBeautyDiscountCents', () => {
  it('la somme des parts par ligne égale la remise beauté de computeCart', () => {
    const items = [
      item({ productId: 1, quantity: 1, unitPriceCents: 5 }),
      item({ productId: 2, quantity: 1, unitPriceCents: 5 }),
      item({ productId: 3, quantity: 1, unitPriceCents: 5 }),
      item({ productId: 4, quantity: 2, unitPriceCents: 665 }),
    ]
    const summary = summaryOf(items)
    const perLine = items.reduce((sum, line) => sum + lineBeautyDiscountCents(line, summary), 0)
    expect(perLine).toBe(summary.discounts[0]?.amountCents)
  })

  it('0 pour une ligne non beauté', () => {
    const groceries = item({ productId: 2, category: 'groceries' })
    const items = [item({ quantity: 3 }), groceries]
    expect(lineBeautyDiscountCents(groceries, summaryOf(items))).toBe(0)
  })

  it('0 si la remise beauté ne s’applique pas (moins de 3 articles)', () => {
    const beauty = item({ quantity: 2 })
    expect(lineBeautyDiscountCents(beauty, summaryOf([beauty]))).toBe(0)
  })
})

describe('freeShippingRemainingCents', () => {
  it('indique le montant manquant après remises', () => {
    const items = [item({ category: 'groceries', unitPriceCents: 6000 })]
    // 60,00 - 10,00 de code = 50,00 : il manque 30,00
    expect(freeShippingRemainingCents(items, summaryOf(items, 'TROYES10'))).toBe(3000)
  })

  it('null si la livraison est déjà offerte', () => {
    const items = [item({ category: 'groceries', unitPriceCents: 8000 })]
    expect(freeShippingRemainingCents(items, summaryOf(items))).toBeNull()
  })

  it('null avec un produit furniture (jamais offerte)', () => {
    const items = [item({ category: 'furniture', unitPriceCents: 1000 })]
    expect(freeShippingRemainingCents(items, summaryOf(items))).toBeNull()
  })

  it('null pour un panier vide', () => {
    expect(freeShippingRemainingCents([], summaryOf([]))).toBeNull()
  })
})

describe('shippingNote', () => {
  // Non-régression #90 : avec un meuble, « 4,90 € » s'affichait sans aucune explication.
  it('#90 : lit Annibale Colombo (1 899,99 €) → livraison payante expliquée', () => {
    const items = [item({ productId: 11, category: 'furniture', unitPriceCents: 189999 })]
    const summary = summaryOf(items)
    expect(summary.shippingCents).toBe(490)
    expect(shippingNote(items, summary)).toBe(
      'Livraison payante : votre panier contient un meuble (mobilier exclu de la livraison offerte).',
    )
  })

  it('meuble parmi d’autres articles : même explication', () => {
    const items = [
      item({ category: 'groceries', unitPriceCents: 9000 }),
      item({ productId: 13, category: 'furniture', unitPriceCents: 29999 }),
    ]
    expect(shippingNote(items, summaryOf(items))).toBe(FURNITURE_SHIPPING_NOTE)
  })

  it('page de commande (sans incitation) : l’explication du meuble reste', () => {
    const items = [item({ category: 'furniture', unitPriceCents: 1000 })]
    expect(shippingNote(items, summaryOf(items), { freeShippingHint: false })).toBe(
      FURNITURE_SHIPPING_NOTE,
    )
  })

  it('sans meuble, sous 80 € : « Plus que X € » sur le panier, rien sur la commande', () => {
    const items = [item({ category: 'groceries', unitPriceCents: 6000 })]
    expect(shippingNote(items, summaryOf(items))).toBe(
      `Plus que ${formatCents(2000)} pour la livraison offerte.`,
    )
    expect(shippingNote(items, summaryOf(items), { freeShippingHint: false })).toBeNull()
  })

  it('livraison offerte : rien à expliquer', () => {
    const items = [item({ category: 'groceries', unitPriceCents: 8000 })]
    expect(shippingNote(items, summaryOf(items))).toBeNull()
  })

  it('panier vide : rien', () => {
    expect(shippingNote([], summaryOf([]))).toBeNull()
  })
})

// Trouvé au test NVDA (#85) : un changement de quantité réussi n'était pas annoncé.
// formatCents met une espace insécable avant « € » (\u00a0).
describe('quantityAnnouncement', () => {
  it('annonce la quantité et le total, au pluriel', () => {
    expect(quantityAnnouncement('Mascara', 3, 3637)).toBe(
      '« Mascara » : 3 exemplaires. Total du panier : 36,37\u00a0€.',
    )
  })

  it('au singulier pour un exemplaire', () => {
    expect(quantityAnnouncement('Mascara', 1, 999)).toBe(
      '« Mascara » : 1 exemplaire. Total du panier : 9,99\u00a0€.',
    )
  })
})
