// Tunnel de commande (#65, #80) : étapes, champs, erreurs et corps de l'API panier.
import type { z } from 'zod'
import type { contactSchema, paymentSchema } from '../utils/checkout'

/**
 * Coordonnées saisies à l'étape 3, déduites du schéma Zod : le type et la validation ne
 * peuvent pas diverger (un champ ajouté au schéma apparaît ici tout seul).
 */
export type CheckoutForm = z.infer<typeof contactSchema>

export type CheckoutField = keyof CheckoutForm

/** Seuls les champs en erreur sont présents (Partial). */
export type CheckoutErrors = Partial<Record<CheckoutField, string>>

/** Une ligne du récapitulatif d'erreurs : un lien vers le champ et son message. */
export interface CheckoutErrorItem {
  field: CheckoutField
  message: string
}

/** Une ligne affichée du récapitulatif : `targetId` est l'id de l'élément qui reçoit le focus. */
export interface ErrorSummaryItem {
  targetId: string
  message: string
}

/** Choix de l'étape 4, déduit du schéma Zod. */
export type PaymentChoice = z.infer<typeof paymentSchema>

/** Paiement fictif : aucun numéro n'est jamais saisi. */
export type PaymentMethod = PaymentChoice['payment']

/** Les 5 étapes du sujet, dans l'ordre. Slugs en français : ils apparaissent dans l'URL (`?etape=`). */
export type CheckoutStep = 'panier' | 'connexion' | 'coordonnees' | 'livraison' | 'confirmation'

/** Ce qui décide des étapes accessibles : on ne saute pas aux coordonnées avec un panier vide. */
export interface CheckoutProgress {
  cartEmpty: boolean
  loggedIn: boolean
  contactValid: boolean
}

/** Profil servant au pré-remplissage : le minimum du store, plus ce que `/auth/me` peut donner. */
export interface CheckoutProfile {
  firstName: string
  lastName: string
  email: string
  phone?: string
  address?: { address?: string; city?: string; postalCode?: string }
}

/** Corps de POST /carts/add (DummyJSON). */
export interface CartAddBody {
  userId: number
  products: { id: number; quantity: number }[]
}
