<script setup lang="ts">
import type { CheckoutStep } from '~/types/checkout'

const props = defineProps<{ current: CheckoutStep }>()

// Étapes passées qu'on peut rouvrir par un lien : la connexion n'en fait pas partie (on ne
// « revient » pas à une connexion), la confirmation non plus (elle suit une commande).
const LINKS: Partial<Record<CheckoutStep, string>> = {
  panier: '/panier',
  coordonnees: '/commande',
}

function isDone(step: CheckoutStep): boolean {
  return stepNumber(step) < stepNumber(props.current)
}

function linkFor(step: CheckoutStep): string | undefined {
  return isDone(step) && props.current !== 'confirmation' ? LINKS[step] : undefined
}
</script>

<template>
  <nav class="steps" aria-label="Étapes de la commande">
    <ol class="steps__list">
      <li
        v-for="step in CHECKOUT_STEPS"
        :key="step"
        class="steps__item"
        :class="{ 'steps__item--done': isDone(step), 'steps__item--current': step === current }"
        :aria-current="step === current ? 'step' : undefined"
      >
        <span class="steps__number" aria-hidden="true">{{ stepNumber(step) }}</span>
        <NuxtLink v-if="linkFor(step)" :to="linkFor(step)" class="steps__label">
          {{ CHECKOUT_STEP_LABELS[step] }}
        </NuxtLink>
        <span v-else class="steps__label">{{ CHECKOUT_STEP_LABELS[step] }}</span>
        <!-- L'état n'est pas porté que par la couleur : il est écrit pour les lecteurs d'écran. -->
        <span v-if="isDone(step)" class="visually-hidden">(terminée)</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.steps {
  margin: 0 0 var(--space-5);
}
.steps__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}
.steps__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text-muted);
}
.steps__number {
  display: inline-grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border: 2px solid currentColor;
  border-radius: 50%;
  font-size: 0.875rem;
  font-weight: 600;
}
.steps__item--done {
  color: var(--color-text);
}
.steps__item--current {
  color: var(--color-heading);
  font-weight: 700;
}
.steps__item--current .steps__number {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}
</style>
