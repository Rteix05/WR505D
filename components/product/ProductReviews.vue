<script setup lang="ts">
import type { PublicReview, RatingValue, ReviewFilters, ReviewSort } from '~/types/reviews'
import {
  DEFAULT_REVIEW_SORT,
  REVIEW_RATINGS_PARAM,
  REVIEW_SORT_PARAM,
  averageRating,
  computeRatingDistribution,
  filterReviews,
  formatAverage,
  formatReviewDate,
  parseReviewQuery,
  ratingsLabel,
  sortReviews,
  toggleRating,
  withReviewQuery,
} from '~/utils/reviews'

const props = defineProps<{
  /** Avis du produit, déjà sans adresse e-mail (`withPublicReviews` dans la page). */
  reviews: PublicReview[]
}>()

const route = useRoute()

const SORT_OPTIONS: readonly { value: ReviewSort; label: string }[] = [
  { value: 'date_desc', label: 'Plus récents' },
  { value: 'date_asc', label: 'Plus anciens' },
  { value: 'note_desc', label: 'Meilleures notes' },
  { value: 'note_asc', label: 'Moins bonnes notes' },
]

// L'URL est la seule source de vérité : tri et filtre relus à chaque changement de query.
const filters = computed((): ReviewFilters => parseReviewQuery(route.query))

// Tout est calculé à partir des avis déjà chargés avec le produit : changer le tri ou le
// filtre ne fait aucun appel réseau. L'index d'origine sert de clé stable (DummyJSON n'a pas
// d'identifiant d'avis, et un même auteur peut laisser deux avis à la même date).
const indexed = computed(() => props.reviews.map((review, index) => ({ ...review, index })))
const visible = computed(() =>
  filterReviews(sortReviews(indexed.value, filters.value.sort), filters.value.ratings),
)
const distribution = computed(() => computeRatingDistribution(props.reviews))
const average = computed((): number | null => averageRating(props.reviews))
const isFiltered = computed(
  (): boolean => filters.value.sort !== DEFAULT_REVIEW_SORT || filters.value.ratings.length > 0,
)

const countText = computed((): string => {
  const total = props.reviews.length
  const shown = visible.value.length
  if (filters.value.ratings.length === 0) return `${total} avis`
  return `${shown} avis ${shown > 1 ? 'affichés' : 'affiché'} sur ${total}`
})

// Sans JavaScript : formulaire GET qui revient sur la section (#avis). Avec JavaScript, le
// bouton « Appliquer » disparaît (le tri s'applique dès le choix) et l'envoi est intercepté.
const enhanced = ref(false)
onMounted(() => {
  enhanced.value = true
})
const action = computed((): string => `${route.path}#avis`)
const ratingsParam = computed((): string => filters.value.ratings.join(','))
const resetHref = computed((): string => {
  const others = new URLSearchParams()
  for (const [key, value] of Object.entries(withReviewQuery(route.query, defaultFilters()))) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item === 'string') others.append(key, item)
    }
  }
  const query = others.toString()
  return `${route.path}${query ? `?${query}` : ''}#avis`
})

function defaultFilters(): ReviewFilters {
  return { sort: DEFAULT_REVIEW_SORT, ratings: [] }
}

/**
 * Nouvelle entrée d'historique (le bouton retour revient au filtre précédent), même chemin :
 * la page n'est pas rechargée et ne défile pas (`scrollBehavior` de Nuxt). Le fragment est
 * gardé : le retirer ferait remonter la page en haut.
 */
async function apply(next: ReviewFilters): Promise<void> {
  await navigateTo({ query: withReviewQuery(route.query, next), hash: route.hash })
}

function onSort(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  void apply({ ...filters.value, sort: parseReviewQuery({ [REVIEW_SORT_PARAM]: value }).sort })
}

function onToggle(rating: RatingValue): void {
  void apply({ ...filters.value, ratings: toggleRating(filters.value.ratings, rating) })
}

function onReset(): void {
  void apply(defaultFilters())
}

function stars(rating: number): string {
  const full = Math.max(0, Math.min(5, Math.round(rating)))
  return '★'.repeat(full) + '☆'.repeat(5 - full)
}
</script>

<template>
  <section id="avis" class="reviews" aria-labelledby="reviews-title">
    <h2 id="reviews-title" class="reviews__title">Avis clients</h2>

    <p v-if="reviews.length === 0 || average === null" class="reviews__empty">
      Aucun avis pour ce produit pour le moment.
    </p>

    <template v-else>
      <p class="reviews__summary">
        <span class="reviews__average">{{ formatAverage(average) }}</span>
        <span class="reviews__out-of"> sur 5</span>
        <span class="reviews__stars" aria-hidden="true">{{ stars(average) }}</span>
        <span class="reviews__total">
          <span class="visually-hidden">, </span>moyenne de {{ reviews.length }} avis
        </span>
      </p>

      <div class="reviews__layout">
        <form method="get" :action="action" class="reviews__controls" @submit.prevent>
          <!-- Tri avant l'histogramme : sans JavaScript, le formulaire envoie avis_tri puis
               avis_notes, dans l'ordre de toReviewQuery (une vue = une URL). -->
          <div class="reviews__sort">
            <label for="reviews-sort" class="reviews__label">Trier les avis</label>
            <select
              id="reviews-sort"
              :name="REVIEW_SORT_PARAM"
              class="reviews__select"
              :value="filters.sort"
              @change="onSort"
            >
              <!-- `selected` en plus de `:value` : le rendu serveur (sans JavaScript) doit
                   afficher le tri en cours. -->
              <option
                v-for="option in SORT_OPTIONS"
                :key="option.value"
                :value="option.value"
                :selected="option.value === filters.sort"
              >
                {{ option.label }}
              </option>
            </select>
            <!-- Sans JavaScript seulement. Il envoie aussi les notes en cours : un bouton
                 d'envoi ne transmet son nom et sa valeur que s'il est celui qui est cliqué. -->
            <button
              v-if="!enhanced"
              type="submit"
              class="reviews__button"
              :name="REVIEW_RATINGS_PARAM"
              :value="ratingsParam"
            >
              Appliquer
            </button>
          </div>

          <ProductReviewHistogram
            :distribution="distribution"
            :selected="filters.ratings"
            :submit-name="REVIEW_RATINGS_PARAM"
            @toggle="onToggle"
          />

          <!-- Un lien : il marche sans JavaScript ; avec, il filtre sans recharger. -->
          <a v-if="isFiltered" :href="resetHref" class="reviews__reset" @click.prevent="onReset">
            Réinitialiser
          </a>
        </form>

        <div class="reviews__results">
          <!-- Annonce le nombre d'avis après un changement de tri ou de filtre. -->
          <p class="reviews__count" aria-live="polite" aria-atomic="true">{{ countText }}</p>

          <ul v-if="visible.length > 0" class="reviews__list">
            <li v-for="review in visible" :key="review.index" class="review">
              <p class="review__header">
                <span class="review__author">{{ review.reviewerName }}</span>
                <time
                  v-if="formatReviewDate(review.date)"
                  :datetime="review.date"
                  class="review__date"
                >
                  {{ formatReviewDate(review.date) }}
                </time>
              </p>
              <p class="review__rating">
                <span aria-hidden="true">{{ stars(review.rating) }}</span>
                <span class="visually-hidden">Note : {{ review.rating }} sur 5</span>
              </p>
              <p class="review__comment">{{ review.comment }}</p>
            </li>
          </ul>

          <div v-else class="reviews__no-result">
            <p>Aucun avis avec {{ ratingsLabel(filters.ratings) }}.</p>
            <a :href="resetHref" class="reviews__reset" @click.prevent="onReset">
              Voir tous les avis
            </a>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.reviews {
  margin-top: var(--space-7);
  scroll-margin-top: 5rem; /* l'en-tête collant ne cache pas le titre (#avis) */
}
.reviews__title {
  margin: 0 0 var(--space-3);
  font-size: var(--text-2xl);
}
.reviews__summary {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: baseline;
  margin: 0 0 var(--space-5);
}
.reviews__average {
  font-size: var(--text-3xl);
  font-weight: 800;
  color: var(--color-heading);
}
.reviews__out-of,
.reviews__total {
  color: var(--color-text-muted);
}
.reviews__stars {
  color: var(--color-warning-text);
  letter-spacing: 0.1em;
}
.reviews__layout {
  display: grid;
  gap: var(--space-6);
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  align-items: start;
}
.reviews__controls {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.reviews__sort {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
}
.reviews__label {
  flex-basis: 100%;
  font-weight: 600;
}
.reviews__select {
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font: inherit;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}
.reviews__button,
.reviews__reset {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font: inherit;
  font-weight: 600;
  border-radius: var(--radius-md);
}
.reviews__button {
  color: var(--color-on-primary);
  cursor: pointer;
  background: var(--color-primary);
  border: none;
}
.reviews__reset {
  align-self: flex-start;
  color: var(--color-primary);
  text-decoration: none;
  border: 2px solid var(--color-primary);
}
.reviews__reset:hover {
  background: var(--color-surface-muted);
}
.reviews__select:focus-visible,
.reviews__button:focus-visible,
.reviews__reset:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
.reviews__count {
  margin: 0 0 var(--space-3);
  font-weight: 600;
}
.reviews__list {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
.review {
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.review p {
  margin: 0;
}
.review__header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  justify-content: space-between;
}
.review__author {
  font-weight: 700;
}
.review__date {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.review__rating {
  margin-top: var(--space-1);
  color: var(--color-warning-text);
  letter-spacing: 0.1em;
}
.review__comment {
  margin-top: var(--space-2);
  overflow-wrap: anywhere; /* commentaires longs ou sans espace : pas de débordement */
}
.reviews__no-result {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
}
.reviews__no-result p {
  margin: 0;
}
</style>
