import { describe, expect, it } from 'vitest'
import fixture from '../fixtures/reviews.json'
import type { Product, Review } from '../../types/dummyjson'
import type { RatingValue, ReviewSort } from '../../types/reviews'
import {
  DEFAULT_REVIEW_SORT,
  RATING_VALUES,
  averageRating,
  computeRatingDistribution,
  filterReviews,
  formatAverage,
  formatReviewDate,
  isCanonicalReviewQuery,
  parseReviewQuery,
  ratingsLabel,
  toPublicReview,
  withPublicReviews,
  sortReviews,
  toReviewQuery,
  toggleRating,
  withReviewQuery,
} from '../../utils/reviews'

const reviews: Review[] = fixture

/** Avis minimal : seuls la note et la date comptent pour ces fonctions. */
function review(rating: number, date = '2025-04-30T09:41:02.053Z', name = ''): Review {
  return { rating, date, comment: '', reviewerName: name, reviewerEmail: `${name}@x.dummyjson.com` }
}

/** Avis avec `count[i]` fois la note RATING_VALUES[i] (5 → 1). */
function withCounts(counts: number[]): Review[] {
  return RATING_VALUES.flatMap((rating, i) =>
    Array.from({ length: counts[i] ?? 0 }, () => review(rating)),
  )
}

function percents(list: Review[]): number[] {
  const distribution = computeRatingDistribution(list)
  return RATING_VALUES.map((rating) => distribution[rating].percent)
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)

describe('jeu de données tests/fixtures/reviews.json', () => {
  it('au moins 50 avis, toutes les notes, dates égales et commentaires longs', () => {
    expect(reviews.length).toBeGreaterThanOrEqual(50)
    expect(new Set(reviews.map((r) => r.rating))).toEqual(new Set([1, 2, 3, 4, 5]))
    expect(new Set(reviews.map((r) => r.date)).size).toBeLessThan(reviews.length)
    expect(reviews.some((r) => r.comment.length > 300)).toBe(true)
  })
})

describe('computeRatingDistribution', () => {
  it('compte chaque note du jeu de données (60 avis) et totalise 100 %', () => {
    const distribution = computeRatingDistribution(reviews)
    expect(distribution).toEqual({
      5: { count: 21, percent: 35 },
      4: { count: 17, percent: 28 }, // 28,33
      3: { count: 9, percent: 15 },
      2: { count: 7, percent: 12 }, // 11,67 : plus grand reste
      1: { count: 6, percent: 10 },
    })
  })

  it('3 avis à 33,33 % (vrai produit DummyJSON) : 34 + 33 + 33, pas 99 %', () => {
    expect(percents([review(3), review(4), review(5)])).toEqual([34, 33, 33, 0, 0])
  })

  it('arrondi simple à 101 % : le plus grand reste ramène à 100, note haute d’abord à reste égal', () => {
    // 1, 1, 1, 1, 2 avis → 16,67 × 4 et 33,33 : Math.round donnerait 17 × 4 + 33 = 101.
    const list = withCounts([1, 1, 1, 1, 2])
    expect(
      sum(
        RATING_VALUES.map((r) => Math.round((computeRatingDistribution(list)[r].count * 100) / 6)),
      ),
    ).toBe(101)
    expect(percents(list)).toEqual([17, 17, 17, 16, 33])
  })

  it('totalise toujours 100 % et reste à moins d’un point de la valeur exacte (16 807 répartitions)', () => {
    for (let a = 0; a <= 6; a++)
      for (let b = 0; b <= 6; b++)
        for (let c = 0; c <= 6; c++)
          for (let d = 0; d <= 6; d++)
            for (let e = 0; e <= 6; e++) {
              const counts = [a, b, c, d, e]
              const total = sum(counts)
              if (total === 0) continue
              const result = percents(withCounts(counts))
              expect(sum(result)).toBe(100)
              result.forEach((percent, i) => {
                expect(Math.abs(percent - ((counts[i] ?? 0) * 100) / total)).toBeLessThan(1)
              })
            }
  })

  it('une seule note : 100 % pour elle, 0 % ailleurs', () => {
    expect(percents([review(2), review(2)])).toEqual([0, 0, 0, 100, 0])
  })

  it('aucun avis : tout à 0, pas de division par zéro (pas de NaN)', () => {
    const distribution = computeRatingDistribution([])
    for (const rating of RATING_VALUES)
      expect(distribution[rating]).toEqual({ count: 0, percent: 0 })
  })

  it('ignore une note hors de 1 à 5 ou non entière', () => {
    const distribution = computeRatingDistribution([
      review(5),
      review(0),
      review(6),
      review(4.5),
      review(Number.NaN),
    ])
    expect(distribution[5]).toEqual({ count: 1, percent: 100 })
  })

  it('accepte des avis sans adresse e-mail (retirée avant l’affichage)', () => {
    const anonymous = [{ rating: 4, date: '2025-01-01T00:00:00.000Z' }]
    expect(computeRatingDistribution(anonymous)[4].count).toBe(1)
  })
})

describe('averageRating', () => {
  it('moyenne du jeu de données à une décimale : 220 / 60 = 3,67 → 3.7', () => {
    expect(averageRating(reviews)).toBe(3.7)
  })

  it.each([
    [[3, 4, 5], 4],
    [[3, 4, 4], 3.7],
    [[1, 2], 1.5],
    [[5], 5],
    [[1, 1, 2], 1.3],
  ])('notes %j → %d', (ratings, expected) => {
    expect(averageRating(ratings.map((rating) => review(rating)))).toBe(expected)
  })

  it('aucun avis : null, pas de division par zéro', () => {
    expect(averageRating([])).toBeNull()
  })

  it('notes invalides ignorées ; uniquement invalides : null', () => {
    expect(averageRating([review(5), review(9)])).toBe(5)
    expect(averageRating([review(0)])).toBeNull()
  })
})

describe('sortReviews', () => {
  const old = review(5, '2025-01-01T10:00:00.000Z', 'ancien')
  const recent = review(2, '2025-03-01T10:00:00.000Z', 'recent')
  const middle = review(5, '2025-02-01T10:00:00.000Z', 'milieu')
  const list = [old, recent, middle]
  const names = (sorted: Review[]): string[] => sorted.map((r) => r.reviewerName)

  it('par défaut : les plus récents d’abord', () => {
    expect(DEFAULT_REVIEW_SORT).toBe('date_desc')
    expect(names(sortReviews(list, 'date_desc'))).toEqual(['recent', 'milieu', 'ancien'])
  })

  it('date_asc : les plus anciens d’abord', () => {
    expect(names(sortReviews(list, 'date_asc'))).toEqual(['ancien', 'milieu', 'recent'])
  })

  it('note_desc : à note égale, le plus récent d’abord', () => {
    expect(names(sortReviews(list, 'note_desc'))).toEqual(['milieu', 'ancien', 'recent'])
  })

  it('note_asc : à note égale, le plus récent d’abord aussi', () => {
    expect(names(sortReviews(list, 'note_asc'))).toEqual(['recent', 'milieu', 'ancien'])
  })

  it('dates à 1 ms d’écart : départagées', () => {
    const a = review(4, '2025-04-30T09:41:02.052Z', 'a')
    const b = review(4, '2025-04-30T09:41:02.053Z', 'b')
    expect(names(sortReviews([a, b], 'date_desc'))).toEqual(['b', 'a'])
  })

  it('égalité complète (même note, même date comme chez DummyJSON) : ordre de l’API gardé', () => {
    const same = ['x', 'y', 'z'].map((name) => review(4, '2025-04-30T09:41:02.053Z', name))
    for (const sort of ['date_desc', 'date_asc', 'note_desc', 'note_asc'] as const) {
      expect(names(sortReviews(same, sort))).toEqual(['x', 'y', 'z'])
    }
  })

  it('date illisible : en dernier pour date_desc, sans erreur', () => {
    const broken = review(3, 'pas une date', 'cassé')
    expect(names(sortReviews([broken, old, recent], 'date_desc'))).toEqual([
      'recent',
      'ancien',
      'cassé',
    ])
    expect(names(sortReviews([old, broken], 'date_asc'))).toEqual(['cassé', 'ancien'])
  })

  it.each<ReviewSort>(['date_desc', 'date_asc', 'note_desc', 'note_asc'])(
    '%s : ne modifie pas le tableau d’origine et renvoie une copie',
    (sort) => {
      const original = structuredClone(reviews)
      const input = [...reviews]
      const sorted = sortReviews(input, sort)
      expect(input).toEqual(original)
      expect(sorted).not.toBe(input)
      expect(sorted).toHaveLength(input.length)
    },
  )

  it('jeu de données, note_desc : notes décroissantes, dates décroissantes à note égale', () => {
    const sorted = sortReviews(reviews, 'note_desc')
    for (let i = 1; i < sorted.length; i++) {
      const [prev, cur] = [sorted[i - 1]!, sorted[i]!]
      expect(prev.rating).toBeGreaterThanOrEqual(cur.rating)
      if (prev.rating === cur.rating)
        expect(Date.parse(prev.date)).toBeGreaterThanOrEqual(Date.parse(cur.date))
    }
  })
})

describe('filterReviews', () => {
  it('une note', () => {
    expect(filterReviews(reviews, [1])).toHaveLength(6)
  })

  it('plusieurs notes : 4 et 5', () => {
    const filtered = filterReviews(reviews, [4, 5])
    expect(filtered).toHaveLength(38)
    expect(filtered.every((r) => r.rating >= 4)).toBe(true)
  })

  it('garde l’ordre reçu (le tri est fait avant ou après, au choix)', () => {
    const sorted = sortReviews(reviews, 'date_asc')
    expect(filterReviews(sorted, [3])).toEqual(sorted.filter((r) => r.rating === 3))
  })

  it('liste vide : tous les avis, dans une copie', () => {
    const all = filterReviews(reviews, [])
    expect(all).toEqual(reviews)
    expect(all).not.toBe(reviews)
  })

  it('aucun avis pour ces notes : liste vide (la page affiche un message)', () => {
    expect(filterReviews([review(5)], [1, 2])).toEqual([])
  })
})

describe('toggleRating', () => {
  it('ajoute une note absente, dans l’ordre 5 → 1', () => {
    expect(toggleRating([4], 5)).toEqual([5, 4])
    expect(toggleRating([], 2)).toEqual([2])
  })

  it('retire une note présente', () => {
    expect(toggleRating([5, 4], 5)).toEqual([4])
  })

  it('ne modifie pas le tableau reçu', () => {
    const ratings: RatingValue[] = [3]
    toggleRating(ratings, 1)
    expect(ratings).toEqual([3])
  })
})

describe('parseReviewQuery', () => {
  it('sans paramètre : plus récents d’abord, aucun filtre', () => {
    expect(parseReviewQuery({})).toEqual({ sort: 'date_desc', ratings: [] })
  })

  it('exemple du sujet : ?avis_tri=note_desc&avis_notes=4,5', () => {
    expect(parseReviewQuery({ avis_tri: 'note_desc', avis_notes: '4,5' })).toEqual({
      sort: 'note_desc',
      ratings: [5, 4],
    })
  })

  it.each([['date_asc'], ['note_asc'], ['date_desc']])('tri valide %s', (sort) => {
    expect(parseReviewQuery({ avis_tri: sort }).sort).toBe(sort)
  })

  it.each([['prix'], [''], ['NOTE_DESC'], [42], [null], [{}]])(
    'tri invalide %j : ignoré',
    (sort) => {
      expect(parseReviewQuery({ avis_tri: sort }).sort).toBe('date_desc')
    },
  )

  it('tri répété : la première valeur', () => {
    expect(parseReviewQuery({ avis_tri: ['note_asc', 'date_asc'] }).sort).toBe('note_asc')
  })

  it('notes répétées (cases à cocher sans JavaScript) : ?avis_notes=4&avis_notes=5', () => {
    expect(parseReviewQuery({ avis_notes: ['4', '5'] }).ratings).toEqual([5, 4])
  })

  it.each([
    ['4,abc,9', [4]],
    ['0,6,-1,4.5,1e0', []],
    [' 3 , 1 ', [3, 1]],
    ['2,2,2', [2]],
    ['1,3,5,2,4', [5, 4, 3, 2, 1]],
    [',,', []],
    ['', []],
  ])('notes %j → %j (invalides ignorées une par une, sans doublon, de 5 à 1)', (raw, expected) => {
    expect(parseReviewQuery({ avis_notes: raw }).ratings).toEqual(expected)
  })

  it('types inattendus : jamais d’erreur', () => {
    expect(parseReviewQuery({ avis_notes: 45, avis_tri: undefined })).toEqual({
      sort: 'date_desc',
      ratings: [],
    })
    expect(parseReviewQuery({ avis_notes: [null, '5'] }).ratings).toEqual([5])
  })
})

describe('toReviewQuery', () => {
  it('valeurs par défaut omises : aucune query', () => {
    expect(toReviewQuery({ sort: 'date_desc', ratings: [] })).toEqual({})
  })

  it('tri et notes, notes dans l’ordre canonique', () => {
    expect(toReviewQuery({ sort: 'note_desc', ratings: [4, 5] })).toEqual({
      avis_tri: 'note_desc',
      avis_notes: '5,4',
    })
  })

  it('aller-retour : parse(to(x)) = x', () => {
    const filters = { sort: 'note_asc' as const, ratings: [5, 2, 1] as RatingValue[] }
    expect(parseReviewQuery({ ...toReviewQuery(filters) })).toEqual(filters)
  })
})

describe('withReviewQuery', () => {
  it('garde les autres paramètres de la fiche', () => {
    expect(
      withReviewQuery({ ref: 'mail', avis_tri: 'date_asc' }, { sort: 'note_desc', ratings: [5] }),
    ).toEqual({
      ref: 'mail',
      avis_tri: 'note_desc',
      avis_notes: '5',
    })
  })

  it('retour aux valeurs par défaut : les avis_* disparaissent de l’URL', () => {
    expect(
      withReviewQuery(
        { avis_tri: 'note_asc', avis_notes: '1,2' },
        { sort: 'date_desc', ratings: [] },
      ),
    ).toEqual({})
  })

  it('ne modifie pas la query reçue', () => {
    const query = { avis_notes: '4' }
    withReviewQuery(query, { sort: 'date_desc', ratings: [] })
    expect(query).toEqual({ avis_notes: '4' })
  })
})

describe('isCanonicalReviewQuery', () => {
  it.each([
    [{}, true],
    [{ avis_tri: 'note_desc', avis_notes: '5,4' }, true],
    [{ ref: 'mail' }, true],
    [{ avis_tri: 'date_desc' }, false], // valeur par défaut écrite
    [{ avis_notes: '' }, false], // formulaire sans JavaScript, aucune note
    [{ avis_notes: '4,5' }, false], // désordre
    [{ avis_notes: ['5', '4'] }, false], // paramètre répété
    [{ avis_tri: 'prix' }, false], // invalide
    [{ avis_notes: '5', avis_tri: 'note_asc' }, false], // ordre des clés inversé
    [{ avis_notes: '4,abc' }, false],
  ])('%j → %s', (query, expected) => {
    expect(isCanonicalReviewQuery(query)).toBe(expected)
  })

  it('après redirection, l’URL est canonique (pas de boucle)', () => {
    const query = { avis_tri: 'date_desc', avis_notes: ['4', 'x', '5'], ref: 'mail' }
    expect(isCanonicalReviewQuery(withReviewQuery(query, parseReviewQuery(query)))).toBe(true)
  })
})

describe('toPublicReview et withPublicReviews (RGPD)', () => {
  it('retire l’adresse e-mail, garde le reste', () => {
    const publicReview = toPublicReview(review(4, '2025-01-01T00:00:00.000Z', 'Lucas'))
    expect(publicReview).toEqual({
      rating: 4,
      comment: '',
      date: '2025-01-01T00:00:00.000Z',
      reviewerName: 'Lucas',
    })
    expect('reviewerEmail' in publicReview).toBe(false)
  })

  it('aucune adresse dans le produit sérialisé (ce qui part dans le payload)', () => {
    const product = { id: 1, title: 'Mascara', reviews } as unknown as Product
    const json = JSON.stringify(withPublicReviews(product))
    expect(json).not.toMatch(/@/)
    expect(json).toContain('Mascara')
    expect(withPublicReviews(product).reviews).toHaveLength(reviews.length)
  })

  it('ne modifie pas le produit reçu', () => {
    const product = { id: 1, reviews: [review(5, undefined, 'a')] } as unknown as Product
    withPublicReviews(product)
    expect(product.reviews[0]!.reviewerEmail).toBe('a@x.dummyjson.com')
  })
})

describe('formatReviewDate', () => {
  it('date DummyJSON en français : « 30 avril 2025 »', () => {
    expect(formatReviewDate('2025-04-30T09:41:02.053Z')).toBe('30 avril 2025')
  })

  it('fuseau de Paris, quel que soit celui du serveur : 23 h 30 UTC le 31 décembre = 1er janvier', () => {
    expect(formatReviewDate('2024-12-31T23:30:00.000Z')).toBe('1 janvier 2025')
  })

  it('date illisible : chaîne vide, jamais d’erreur', () => {
    expect(formatReviewDate('pas une date')).toBe('')
  })
})

describe('formatAverage', () => {
  it.each([
    [4, '4,0'],
    [3.7, '3,7'],
    [5, '5,0'],
  ])('%d → %s', (average, expected) => {
    expect(formatAverage(average)).toBe(expected)
  })
})

describe('ratingsLabel', () => {
  it.each<[RatingValue[], string]>([
    [[1], '1 étoile'],
    [[3], '3 étoiles'],
    [[5, 4], '4 ou 5 étoiles'],
    [[3, 1, 2], '1, 2 ou 3 étoiles'],
    [[], ''],
  ])('%j → « %s »', (ratings, expected) => {
    expect(ratingsLabel(ratings)).toBe(expected)
  })
})
