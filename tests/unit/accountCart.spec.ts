import { describe, expect, it } from 'vitest'
import { accountCartLines, buildAccountCart } from '../../utils/accountCart'

describe('accountCartLines', () => {
  it('lit les lignes du premier panier', () => {
    const response = {
      carts: [{ products: [{ id: 3, quantity: 2 }] }, { products: [{ id: 9, quantity: 1 }] }],
    }
    expect(accountCartLines(response)).toEqual([{ productId: 3, quantity: 2 }])
  })

  it.each([null, 'x', {}, { carts: [] }, { carts: [null] }, { carts: [{ products: 'x' }] }])(
    'renvoie une liste vide pour %j',
    (response) => {
      expect(accountCartLines(response)).toEqual([])
    },
  )

  it('ignore les lignes mal formées', () => {
    const products = [
      null,
      { id: 'a', quantity: 1 },
      { id: 2, quantity: 0 },
      { id: 4, quantity: 1 },
    ]
    expect(accountCartLines({ carts: [{ products }] })).toEqual([{ productId: 4, quantity: 1 }])
  })
})

describe('buildAccountCart', () => {
  const products = [
    { id: 1, price: 9.99, category: 'beauty', stock: 5 },
    { id: 2, price: 20, category: 'tops', stock: 0 },
  ]

  it('complète les lignes avec prix, catégorie et stock', () => {
    const { items, stockById } = buildAccountCart([{ productId: 1, quantity: 3 }], products)
    expect(items).toEqual([
      { productId: 1, quantity: 3, unitPriceCents: 999, category: 'beauty', stock: 5 },
    ])
    expect(stockById).toEqual({ 1: 5, 2: 0 })
  })

  it('ignore une ligne dont le produit n’a pas été chargé', () => {
    expect(buildAccountCart([{ productId: 7, quantity: 1 }], products).items).toEqual([])
  })
})
