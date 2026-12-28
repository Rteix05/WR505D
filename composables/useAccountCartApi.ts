/**
 * Paniers du compte connecté : route authentifiée, donc `$authFetch` (refresh automatique).
 * La réponse reste `unknown` : `accountCartLines` la valide.
 */
export function useAccountCartApi(): { fetchUserCarts: (userId: number) => Promise<unknown> } {
  const { $authFetch } = useNuxtApp()
  return {
    fetchUserCarts: (userId) => $authFetch<unknown>(`/carts/user/${userId}`),
  }
}
