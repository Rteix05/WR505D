import type { Product, Review } from './dummyjson'

/** Tri des avis, valeurs imposées par le sujet (aussi celles de `?avis_tri=`). */
export type ReviewSort = 'date_desc' | 'date_asc' | 'note_desc' | 'note_asc'

/** Note entière d'un avis DummyJSON. */
export type RatingValue = 1 | 2 | 3 | 4 | 5

/** Nombre d'avis et pourcentage arrondi (entier) pour chaque note. */
export type RatingDistribution = Record<RatingValue, { count: number; percent: number }>

/**
 * Ce dont les fonctions de tri et de calcul ont besoin. `Review` convient, mais aussi
 * un avis sans `reviewerEmail` (l'adresse est retirée avant l'affichage, #79).
 */
export type RatedReview = Pick<Review, 'rating' | 'date'>

/** Tri et filtre de la section « Avis clients », lus dans l'URL. */
export interface ReviewFilters {
  sort: ReviewSort
  /** Notes cochées, sans doublon, de la plus haute à la plus basse. Vide = tous les avis. */
  ratings: RatingValue[]
}

/**
 * Query params de la section : absents quand ils valent leur valeur par défaut.
 * Un `type` et pas une `interface` : il doit rester compatible avec `Record<string, unknown>`
 * (query de la route), ce qu'une interface n'est pas (pas de signature d'index implicite).
 */
export type ReviewQuery = {
  avis_tri?: ReviewSort
  avis_notes?: string
}

/**
 * Avis tel qu'il est affiché : sans l'adresse e-mail de l'auteur (RGPD). Retirée dès la
 * réception de la réponse de l'API, elle n'arrive ni au composant ni dans le HTML (#79).
 */
export type PublicReview = Omit<Review, 'reviewerEmail'>

/** Produit de la fiche, avis sans adresse e-mail. */
export type PublicProduct = Omit<Product, 'reviews'> & { reviews: PublicReview[] }
