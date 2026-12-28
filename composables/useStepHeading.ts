import type { Ref } from 'vue'

/**
 * Titre `<h1 tabindex="-1">` d'une étape du tunnel (#81) : il reçoit le focus quand on arrive
 * sur l'étape par une navigation, pour que le lecteur d'écran annonce la nouvelle étape et
 * que la tabulation reparte du haut. Pas au premier chargement (hydratation) : le navigateur
 * place déjà le focus en haut de page, le déplacer surprendrait.
 */
/** `active` : faux quand la page n'est pas une étape du tunnel (ex. /connexion hors commande). */
export function useStepHeading(active: () => boolean = () => true): {
  heading: Ref<HTMLElement | null>
  focusHeading: () => void
} {
  const heading = ref<HTMLElement | null>(null)
  const nuxtApp = useNuxtApp()

  function focusHeading(): void {
    // nextTick : le nouveau contenu de l'étape doit être rendu avant d'y placer le focus.
    void nextTick(() => heading.value?.focus())
  }

  onMounted(() => {
    if (!nuxtApp.isHydrating && active()) focusHeading()
  })

  return { heading, focusHeading }
}
