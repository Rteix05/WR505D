<script setup lang="ts">
import type { RatingDistribution, RatingValue } from '~/types/reviews'
import { RATING_VALUES, toggleRating } from '~/utils/reviews'

const props = defineProps<{
  /** Résultat de `computeRatingDistribution` : nombres et pourcentages déjà arrondis (total 100). */
  distribution: RatingDistribution
  /** Notes cochées dans le filtre de la liste. */
  selected: RatingValue[]
  /**
   * Nom du paramètre d'URL quand l'histogramme est dans un formulaire GET (#79) : chaque barre
   * devient un bouton d'envoi qui porte la sélection basculée (`avis_notes=5,4`). Sans
   * JavaScript, cliquer une barre filtre quand même la liste, par un rechargement de la page.
   */
  submitName?: string
}>()

const emit = defineEmits<{
  /** Clic ou Entrée / Espace sur une barre : la page coche ou décoche la note (`toggleRating`). */
  toggle: [rating: RatingValue]
}>()

// De 5 à 1, comme sur la plupart des boutiques : la meilleure note en haut.
const bars = computed(() =>
  RATING_VALUES.map((rating) => ({
    rating,
    ...props.distribution[rating],
    pressed: props.selected.includes(rating),
    // Sélection après le clic sur cette barre : valeur envoyée par le formulaire sans JavaScript.
    nextValue: toggleRating(props.selected, rating).join(','),
  })),
)

function onClick(event: MouseEvent, rating: RatingValue): void {
  // Avec JavaScript, la page filtre sans recharger : on empêche l'envoi du formulaire.
  if (props.submitName) event.preventDefault()
  emit('toggle', rating)
}

// Identifiant unique : la fiche pourrait afficher deux histogrammes (ex. comparaison).
const titleId = useId()

function stars(rating: RatingValue): string {
  return rating === 1 ? '1 étoile' : `${rating} étoiles`
}
</script>

<template>
  <div class="histogram" role="group" :aria-labelledby="titleId">
    <p :id="titleId" class="histogram__title">Répartition des notes</p>
    <p class="histogram__hint">Choisissez une ou plusieurs notes pour filtrer les avis.</p>

    <!-- Équivalent textuel : chaque bouton porte la note, le nombre et le pourcentage en texte
         (lus par les lecteurs d'écran) ; le SVG n'est qu'une illustration, masquée pour eux. -->
    <ul class="histogram__list">
      <li v-for="bar in bars" :key="bar.rating">
        <button
          :type="submitName ? 'submit' : 'button'"
          :name="submitName"
          :value="submitName ? bar.nextValue : undefined"
          class="histogram__bar"
          :aria-pressed="bar.pressed"
          @click="onClick($event, bar.rating)"
        >
          <span class="histogram__label">
            <!-- Coché : une coche en plus de la couleur (jamais la couleur seule). -->
            <span class="histogram__check" aria-hidden="true">{{ bar.pressed ? '✓' : '' }}</span>
            {{ stars(bar.rating) }}
          </span>
          <!-- viewBox de 100 unités : la largeur de la barre est directement le pourcentage.
               preserveAspectRatio="none" : le SVG s'étire sur toute la largeur disponible. -->
          <svg
            class="histogram__svg"
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <rect class="histogram__track" x="0" y="0" width="100" height="10" rx="2" />
            <rect class="histogram__fill" x="0" y="0" :width="bar.percent" height="10" rx="2" />
          </svg>
          <span class="histogram__value">
            <!-- Séparateur lu par les lecteurs d'écran : sinon « 5 étoiles21 avis ». -->
            <span class="visually-hidden"> : </span>{{ bar.count }} avis ({{ bar.percent }} %)
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.histogram__title {
  margin: 0;
  font-weight: 700;
  color: var(--color-heading);
}
.histogram__hint {
  margin: var(--space-1) 0 var(--space-3);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.histogram__list {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}
.histogram__bar {
  display: grid;
  grid-template-columns: 6.5rem minmax(3rem, 1fr) 8.5rem;
  gap: var(--space-3);
  align-items: center;
  width: 100%;
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-2);
  font: inherit;
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 2px solid transparent;
  border-radius: var(--radius-md);
}
.histogram__bar:hover {
  background: var(--color-surface-muted);
}
.histogram__bar:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
.histogram__bar[aria-pressed='true'] {
  font-weight: 700;
  background: var(--color-success-bg);
  border-color: var(--color-primary);
}
.histogram__label {
  display: inline-flex;
  gap: var(--space-1);
  align-items: center;
  white-space: nowrap;
}
.histogram__check {
  display: inline-block;
  width: 1em;
  color: var(--color-primary);
}
.histogram__svg {
  display: block;
  width: 100%;
  height: 0.875rem;
  overflow: visible;
}
.histogram__track {
  fill: var(--color-surface-muted);
  stroke: var(--color-border-strong);
  stroke-width: 0.5;
  vector-effect: non-scaling-stroke;
}
.histogram__fill {
  fill: var(--color-primary);
}
.histogram__value {
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

/* Petit écran : la barre passe sous le libellé et la valeur, pour garder une barre lisible. */
@media (max-width: 30rem) {
  .histogram__bar {
    grid-template-columns: 1fr auto;
  }
  .histogram__svg {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}

/* Contraste élevé (Windows) : les couleurs du système remplacent celles du socle. */
@media (forced-colors: active) {
  .histogram__track {
    fill: Canvas;
    stroke: CanvasText;
  }
  .histogram__fill {
    fill: Highlight;
  }
  .histogram__bar[aria-pressed='true'] {
    border-color: Highlight;
  }
}
</style>
