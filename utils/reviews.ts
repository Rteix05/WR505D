import type { Product, Review } from '../types/dummyjson'
import type {
  PublicProduct,
  PublicReview,
  RatedReview,
  RatingDistribution,
  RatingValue,
  ReviewFilters,
  ReviewQuery,
  ReviewSort,
} from '../types/reviews'

/** De la plus haute à la plus basse : ordre d'affichage de l'histogramme. */
export const RATING_VALUES: readonly RatingValue[] = [5, 4, 3, 2, 1]

export const REVIEW_SORTS: readonly ReviewSort[] = [
  'date_desc',
  'date_asc',
  'note_desc',
  'note_asc',
]

/** Plus récents d'abord : ce qu'on attend en arrivant sur une fiche. */
export const DEFAULT_REVIEW_SORT: ReviewSort = 'date_desc'

export const REVIEW_SORT_PARAM = 'avis_tri'
export const REVIEW_RATINGS_PARAM = 'avis_notes'

export function isRatingValue(value: unknown): value is RatingValue {
  return typeof value === 'number' && (RATING_VALUES as readonly number[]).includes(value)
}

// --- Répartition et moyenne -------------------------------------------------

/**
 * Nombre d'avis par note et pourcentage entier, avec des pourcentages qui totalisent
 * toujours 100 (méthode du plus grand reste) : arrondir chaque valeur séparément peut
 * donner 99 ou 101 (3 avis à 33,33 % → 99 %). Une note hors de 1 à 5 n'est pas comptée.
 * Aucun avis : tous les comptes et pourcentages à 0, pas de division par zéro.
 */
export function computeRatingDistribution<R extends RatedReview = Review>(
  reviews: R[],
): RatingDistribution {
  const counts: Record<RatingValue, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const review of reviews) {
    if (isRatingValue(review.rating)) counts[review.rating]++
  }
  const total = RATING_VALUES.reduce((sum, rating) => sum + counts[rating], 0)

  const percents: Record<RatingValue, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  if (total > 0) {
    // Partie entière d'abord, puis le point manquant à chaque fois au plus grand reste.
    // Calcul en entiers (count × 100 modulo total) : aucun reste faussé par les flottants.
    for (const rating of RATING_VALUES)
      percents[rating] = Math.floor((counts[rating] * 100) / total)
    const missing = 100 - RATING_VALUES.reduce((sum, rating) => sum + percents[rating], 0)
    const byRemainder = [...RATING_VALUES].sort(
      // Restes égaux : la note la plus haute d'abord (RATING_VALUES est de 5 à 1, tri stable).
      (a, b) => ((counts[b] * 100) % total) - ((counts[a] * 100) % total),
    )
    for (const rating of byRemainder.slice(0, missing)) percents[rating]++
  }

  return {
    1: { count: counts[1], percent: percents[1] },
    2: { count: counts[2], percent: percents[2] },
    3: { count: counts[3], percent: percents[3] },
    4: { count: counts[4], percent: percents[4] },
    5: { count: counts[5], percent: percents[5] },
  }
}

/**
 * Moyenne des notes à une décimale (3, 4, 4 → 3.7), ou `null` sans avis : on affiche
 * « Aucun avis » plutôt qu'un 0 qui passerait pour une mauvaise note.
 * Calculée sur les avis, pas sur `product.rating` de DummyJSON qui ne leur correspond
 * pas (produit 1 : avis 3, 4 et 5, `rating` 2.56) : moyenne et histogramme concordent.
 */
export function averageRating<R extends RatedReview = Review>(reviews: R[]): number | null {
  const ratings = reviews.map((review) => review.rating).filter(isRatingValue)
  if (ratings.length === 0) return null
  const sum = ratings.reduce((total, rating) => total + rating, 0)
  // sum × 10 / n en un seul arrondi : évite les erreurs de flottant de (sum / n) × 10.
  return Math.round((sum * 10) / ratings.length) / 10
}

// --- Tri et filtre ------------------------------------------------------------

/** Date illisible : considérée comme la plus ancienne, jamais d'erreur. */
function timestamp(review: RatedReview): number {
  const time = Date.parse(review.date)
  return Number.isNaN(time) ? -Infinity : time
}

/** Écart de dates, plus récent d'abord. `-Infinity - -Infinity` donnerait NaN. */
function newestFirst(a: RatedReview, b: RatedReview): number {
  const ta = timestamp(a)
  const tb = timestamp(b)
  return ta === tb ? 0 : tb > ta ? 1 : -1
}

/**
 * Nouveau tableau trié, sans modifier celui reçu (il vient de la réponse de l'API,
 * partagée avec le reste de la page). À note égale, le plus récent d'abord ; à égalité
 * complète, l'ordre de l'API est gardé (tri stable) : chez DummyJSON, les 3 avis d'un
 * produit ont exactement la même date.
 */
export function sortReviews<R extends RatedReview = Review>(reviews: R[], sort: ReviewSort): R[] {
  const sorted = [...reviews]
  switch (sort) {
    case 'date_desc':
      return sorted.sort(newestFirst)
    case 'date_asc':
      return sorted.sort((a, b) => newestFirst(b, a))
    case 'note_desc':
      return sorted.sort((a, b) => b.rating - a.rating || newestFirst(a, b))
    case 'note_asc':
      return sorted.sort((a, b) => a.rating - b.rating || newestFirst(a, b))
  }
}

/** Avis dont la note fait partie de `ratings`. Liste vide : tous les avis (aucun filtre). */
export function filterReviews<R extends RatedReview = Review>(
  reviews: R[],
  ratings: number[],
): R[] {
  if (ratings.length === 0) return [...reviews]
  const selected = new Set(ratings)
  return reviews.filter((review) => selected.has(review.rating))
}

/** Coche ou décoche une note (bouton de l'histogramme). Résultat dans l'ordre canonique. */
export function toggleRating(ratings: RatingValue[], rating: RatingValue): RatingValue[] {
  const next = ratings.includes(rating)
    ? ratings.filter((value) => value !== rating)
    : [...ratings, rating]
  return canonicalRatings(next)
}

/** Sans doublon, de 5 à 1 : une même sélection a une seule écriture dans l'URL. */
function canonicalRatings(ratings: RatingValue[]): RatingValue[] {
  return RATING_VALUES.filter((rating) => ratings.includes(rating))
}

// --- URL ----------------------------------------------------------------------
// Les query params viennent de l'utilisateur : chaque valeur est `unknown`, une valeur
// invalide est ignorée (valeur par défaut), jamais d'erreur.

/** Toutes les valeurs texte d'un paramètre : vue-router donne un tableau s'il est répété. */
function stringValues(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value]
  return values.filter((item): item is string => typeof item === 'string')
}

function parseSort(value: unknown): ReviewSort {
  const first = stringValues(value)[0]
  return (REVIEW_SORTS as readonly string[]).includes(first ?? '')
    ? (first as ReviewSort)
    : DEFAULT_REVIEW_SORT
}

/**
 * `4,5` (lien partagé) comme `avis_notes=4&avis_notes=5` (cases à cocher d'un
 * formulaire sans JavaScript). Chaque valeur invalide est ignorée seule : `4,abc,9` → [4].
 */
function parseRatings(value: unknown): RatingValue[] {
  const ratings = stringValues(value)
    .flatMap((item) => item.split(','))
    .map((item) => item.trim())
    .filter((item) => /^[1-5]$/.test(item))
    .map(Number)
    .filter(isRatingValue)
  return canonicalRatings(ratings)
}

/** Lit le tri et le filtre depuis `route.query`. Toujours un résultat valide. */
export function parseReviewQuery(query: Record<string, unknown>): ReviewFilters {
  return {
    sort: parseSort(query[REVIEW_SORT_PARAM]),
    ratings: parseRatings(query[REVIEW_RATINGS_PARAM]),
  }
}

/** Tri et filtre → query params, valeurs par défaut omises (une vue = une URL). */
export function toReviewQuery(filters: ReviewFilters): ReviewQuery {
  const query: ReviewQuery = {}
  if (filters.sort !== DEFAULT_REVIEW_SORT) query.avis_tri = filters.sort
  const ratings = canonicalRatings(filters.ratings)
  if (ratings.length > 0) query.avis_notes = ratings.join(',')
  return query
}

/**
 * Query complète de la fiche avec le nouveau tri et filtre : les autres paramètres
 * sont gardés, les anciens `avis_*` retirés (sinon un filtre décoché resterait dans l'URL).
 */
export function withReviewQuery<Q extends Record<string, unknown>>(
  query: Q,
  filters: ReviewFilters,
): Omit<Q, typeof REVIEW_SORT_PARAM | typeof REVIEW_RATINGS_PARAM> & ReviewQuery {
  const { [REVIEW_SORT_PARAM]: _sort, [REVIEW_RATINGS_PARAM]: _ratings, ...others } = query
  return { ...others, ...toReviewQuery(filters) }
}

/**
 * Les `avis_*` de l'URL sont-ils déjà écrits comme `toReviewQuery` les écrirait ? Sinon
 * (formulaire envoyé sans JavaScript : `avis_tri=date_desc&avis_notes=`, valeur invalide,
 * notes dans le désordre), la fiche redirige vers l'URL canonique : une vue = une URL.
 */
export function isCanonicalReviewQuery(query: Record<string, unknown>): boolean {
  const canonical = toReviewQuery(parseReviewQuery(query))
  // Même ordre que toReviewQuery : `avis_notes=5&avis_tri=…` est une autre URL pour la même vue.
  const keys = Object.keys(query).filter(
    (key) => key === REVIEW_SORT_PARAM || key === REVIEW_RATINGS_PARAM,
  )
  return (
    query[REVIEW_SORT_PARAM] === canonical.avis_tri &&
    query[REVIEW_RATINGS_PARAM] === canonical.avis_notes &&
    keys.join() === Object.keys(canonical).join()
  )
}

// --- Affichage --------------------------------------------------------------------

/** Avis sans l'adresse e-mail de l'auteur : on ne garde que ce qui est affiché (RGPD). */
export function toPublicReview(review: Review): PublicReview {
  const { rating, comment, date, reviewerName } = review
  return { rating, comment, date, reviewerName }
}

/**
 * Produit dont les avis n'ont plus d'adresse e-mail. Appliqué dans le `transform` de
 * `useAsyncData` : c'est ce résultat qui est envoyé au navigateur dans le payload, donc
 * les adresses ne sont jamais écrites dans le HTML.
 */
export function withPublicReviews(product: Product): PublicProduct {
  return { ...product, reviews: product.reviews.map(toPublicReview) }
}

// Fuseau fixe : le serveur (UTC sur Vercel) et le navigateur doivent écrire la même date,
// sinon un avis posté à 23 h 30 changerait de jour à l'hydratation.
const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Paris',
})

/** Date ISO → « 30 avril 2025 ». Date illisible : chaîne vide, jamais d'erreur. */
export function formatReviewDate(iso: string): string {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? '' : dateFormatter.format(time)
}

const averageFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** Moyenne toujours à une décimale, format français : 4 → « 4,0 », 3.7 → « 3,7 ». */
export function formatAverage(average: number): string {
  return averageFormatter.format(average)
}

/** « 1 étoile », « 4 ou 5 étoiles », « 1, 2 ou 3 étoiles » : message d'un filtre sans résultat. */
export function ratingsLabel(ratings: RatingValue[]): string {
  const ascending = [...canonicalRatings(ratings)].reverse()
  if (ascending.length === 0) return ''
  const unit = ascending.length === 1 && ascending[0] === 1 ? 'étoile' : 'étoiles'
  const last = ascending.at(-1)
  const list =
    ascending.length === 1 ? `${last}` : `${ascending.slice(0, -1).join(', ')} ou ${last}`
  return `${list} ${unit}`
}
