<script setup lang="ts">
import type { ErrorSummaryItem } from '~/types/checkout'

const props = defineProps<{ items: ErrorSummaryItem[] }>()

const box = ref<HTMLElement | null>(null)

const heading = computed((): string =>
  props.items.length === 1
    ? 'Le formulaire contient 1 erreur :'
    : `Le formulaire contient ${props.items.length} erreurs :`,
)

/** Le lien mène au champ et lui donne le focus (une ancre seule ne déplace pas le focus partout). */
function goTo(event: MouseEvent, targetId: string): void {
  const target = document.getElementById(targetId)
  if (!target) return
  event.preventDefault()
  target.focus()
}

/** Appelé par la page après une soumission invalide : le lecteur d'écran lit tout le récapitulatif. */
function focus(): void {
  box.value?.focus()
}

defineExpose({ focus })
</script>

<template>
  <div
    v-if="items.length"
    ref="box"
    class="error-summary"
    tabindex="-1"
    aria-labelledby="error-summary-title"
  >
    <h2 id="error-summary-title" class="error-summary__title">{{ heading }}</h2>
    <ul class="error-summary__list">
      <li v-for="item in items" :key="item.targetId">
        <a :href="`#${item.targetId}`" @click="goTo($event, item.targetId)">{{ item.message }}</a>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.error-summary {
  margin: 0 0 var(--space-4);
  padding: var(--space-4);
  border: 2px solid var(--color-danger);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}
.error-summary:focus-visible {
  outline: 3px solid var(--color-focus, var(--color-danger));
  outline-offset: 2px;
}
.error-summary__title {
  margin: 0 0 var(--space-2);
  font-size: 1rem;
  color: var(--color-danger);
}
.error-summary__list {
  margin: 0;
  padding-left: var(--space-5);
}
.error-summary__list a {
  color: var(--color-danger);
}
</style>
