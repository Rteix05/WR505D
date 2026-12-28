import { z } from 'zod'
import type {
  CartAddBody,
  CheckoutErrorItem,
  CheckoutErrors,
  CheckoutField,
  CheckoutForm,
  CheckoutProfile,
  CheckoutProgress,
  CheckoutStep,
  PaymentMethod,
} from '../types/checkout'
import type { CartItem } from '../types/cart'
import { httpStatusOf } from './auth'
import { formatCents } from './price'

/** Ordre d'affichage des champs du formulaire (aussi utilisé pour placer le focus). */
export const CHECKOUT_FIELDS: readonly CheckoutField[] = [
  'fullName',
  'email',
  'address',
  'postalCode',
  'city',
  'phone',
]

/** Limite de saisie de fullName, address et city ; email a sa propre limite (RFC 5321). */
export const CHECKOUT_MAX_LENGTH = 100
export const EMAIL_MAX_LENGTH = 254
/** Au plus 15 chiffres : la longueur maximale d'un numéro international (E.164). */
export const PHONE_MAX_DIGITS = 15
export const PHONE_MIN_DIGITS = 8

/** `nom@domaine.tld` : au moins un `@` et un point après, sans espace. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Code postal français : 5 chiffres, zéro espace (normalisé avant test). */
const POSTAL_CODE_PATTERN = /^\d{5}$/
/** Chiffres et séparateurs usuels : « 06 12 34 56 78 », « +33 6.12.34.56.78 », « +81 965-431-3024 ». */
const PHONE_PATTERN = /^\+?[\d\s.\-()]+$/

const TOO_LONG = (max: number): string => `Ce champ ne doit pas dépasser ${max} caractères.`

/** Texte obligatoire et limité : message « vide », puis « trop long ». */
function requiredText(emptyMessage: string, max = CHECKOUT_MAX_LENGTH) {
  return z
    .string()
    .min(1, { error: emptyMessage })
    .max(max, { error: TOO_LONG(max) })
}

function digitCount(value: string): number {
  return value.replace(/\D/g, '').length
}

/**
 * Coordonnées de l'étape 3 (#80). Zod garde l'ordre des règles de chaque champ (vide, puis
 * longueur, puis format) : on n'affiche que la première erreur d'un champ, la plus utile.
 * Le schéma valide la saisie **normalisée** (voir normalizeCheckoutForm).
 */
export const contactSchema = z.object({
  fullName: requiredText('Saisissez votre nom et prénom.'),
  email: requiredText('Saisissez votre adresse e-mail.', EMAIL_MAX_LENGTH).regex(EMAIL_PATTERN, {
    error: 'Saisissez une adresse e-mail valide, par exemple nom@exemple.fr.',
  }),
  address: requiredText('Saisissez votre adresse.'),
  postalCode: z
    .string()
    .min(1, { error: 'Saisissez votre code postal.' })
    .regex(POSTAL_CODE_PATTERN, {
      error: 'Le code postal doit comporter 5 chiffres, par exemple 10000.',
    }),
  city: requiredText('Saisissez votre ville.'),
  phone: z
    .string()
    .min(1, { error: 'Saisissez votre numéro de téléphone.' })
    .regex(PHONE_PATTERN, {
      error:
        'Le numéro de téléphone ne peut contenir que des chiffres, espaces, points, tirets et un « + » au début.',
    })
    .refine(
      (value) => digitCount(value) >= PHONE_MIN_DIGITS && digitCount(value) <= PHONE_MAX_DIGITS,
      {
        error: `Le numéro de téléphone doit comporter entre ${PHONE_MIN_DIGITS} et ${PHONE_MAX_DIGITS} chiffres, par exemple 06 12 34 56 78.`,
      },
    ),
})

/** Modes de paiement fictifs, dans l'ordre d'affichage. */
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['carte', 'virement']

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  carte: 'Carte',
  virement: 'Virement',
}

/** Étape 4 : un mode choisi parmi les deux, rien d'autre (la valeur vient d'un formulaire). */
export const paymentSchema = z.object({
  payment: z.enum(['carte', 'virement'], { error: 'Choisissez un mode de paiement.' }),
})

function emptyForm(): CheckoutForm {
  return { fullName: '', email: '', address: '', postalCode: '', city: '', phone: '' }
}

/** Champs textuels : trim + espaces multiples réduits à un seul. */
function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

/**
 * Nettoie la saisie avant validation et envoi : le trim évite les erreurs
 * « vide » dues à un espace collé, le code postal perd ses espaces (`10 000`
 * → `10000`) car l'API attend 5 chiffres.
 */
export function normalizeCheckoutForm(form: CheckoutForm): CheckoutForm {
  return {
    fullName: collapseSpaces(form.fullName),
    email: collapseSpaces(form.email),
    address: collapseSpaces(form.address),
    postalCode: form.postalCode.replace(/\s+/g, ''),
    city: collapseSpaces(form.city),
    phone: collapseSpaces(form.phone),
  }
}

/** Première erreur de chaque champ, dans l'ordre des issues Zod (donc des règles). */
function firstIssueByField<K extends string>(
  issues: readonly z.core.$ZodIssue[],
): Partial<Record<K, string>> {
  const errors: Partial<Record<K, string>> = {}
  for (const issue of issues) {
    const field = issue.path[0]
    if (typeof field !== 'string') continue
    const key = field as K
    if (errors[key] === undefined) errors[key] = issue.message
  }
  return errors
}

/**
 * Valide la version normalisée du formulaire avec `contactSchema`. Seuls les champs en
 * erreur sont renvoyés (formulaire valide → `{}`). Ordre par champ : vide, puis longueur,
 * puis format.
 */
export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const result = contactSchema.safeParse(normalizeCheckoutForm(form))
  if (result.success) return {}
  return firstIssueByField<CheckoutField>(result.error.issues)
}

/** Premier champ en erreur dans l'ordre d'affichage, pour y placer le focus ; `null` si tout est valide. */
export function firstInvalidField(errors: CheckoutErrors): CheckoutField | null {
  return CHECKOUT_FIELDS.find((field) => errors[field] !== undefined) ?? null
}

/**
 * Récapitulatif d'erreurs affiché en haut du formulaire : dans l'ordre d'affichage des
 * champs (pas celui des clés), pour que la liste suive l'ordre de tabulation.
 */
export function checkoutErrorList(errors: CheckoutErrors): CheckoutErrorItem[] {
  return CHECKOUT_FIELDS.flatMap((field) => {
    const message = errors[field]
    return message === undefined ? [] : [{ field, message }]
  })
}

/**
 * Lit le choix de paiement envoyé par le formulaire. `unknown` : la valeur vient du
 * navigateur. Choix invalide ou absent → message d'erreur, jamais d'exception.
 */
export function validatePayment(value: unknown): { payment: PaymentMethod } | { error: string } {
  const result = paymentSchema.safeParse({ payment: value })
  if (result.success) return { payment: result.data.payment }
  return { error: result.error.issues[0]?.message ?? 'Choisissez un mode de paiement.' }
}

/** Ligne de livraison de l'étape 4 : le tarif vient de `computeCart`, jamais d'un autre calcul. */
export function deliveryLabel(shippingCents: number): string {
  return shippingCents === 0
    ? 'Livraison standard : offerte'
    : `Livraison standard : ${formatCents(shippingCents)}`
}

/**
 * Préremplit le formulaire depuis le profil connecté ; déconnecté → formulaire vide.
 * Adresse et téléphone sont facultatifs : le store n'en garde pas (profil réduit), seul
 * `/auth/me` les donne.
 */
export function prefillCheckout(user: CheckoutProfile | null): CheckoutForm {
  if (user === null) return emptyForm()
  return {
    fullName: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    address: user.address?.address ?? '',
    postalCode: user.address?.postalCode ?? '',
    city: user.address?.city ?? '',
    phone: user.phone ?? '',
  }
}

// --- Étapes du tunnel ---------------------------------------------------------

/** Les 5 étapes dans l'ordre du sujet. */
export const CHECKOUT_STEPS: readonly CheckoutStep[] = [
  'panier',
  'connexion',
  'coordonnees',
  'livraison',
  'confirmation',
]

export const CHECKOUT_STEP_LABELS: Record<CheckoutStep, string> = {
  panier: 'Panier',
  connexion: 'Connexion',
  coordonnees: 'Coordonnées',
  livraison: 'Livraison et paiement',
  confirmation: 'Confirmation',
}

/** Numéro de l'étape, de 1 à 5. */
export function stepNumber(step: CheckoutStep): number {
  return CHECKOUT_STEPS.indexOf(step) + 1
}

/** « Étape 3 sur 5 – Coordonnées » : titre de la page (`<title>`) et du `<h1>` de l'étape. */
export function stepTitle(step: CheckoutStep): string {
  return `Étape ${stepNumber(step)} sur ${CHECKOUT_STEPS.length} – ${CHECKOUT_STEP_LABELS[step]}`
}

/**
 * Lit le `?etape=` de l'URL. `unknown` : la query vient du navigateur (tableau si le
 * paramètre est répété). Valeur inconnue → `null`, jamais une erreur.
 */
export function parseCheckoutStep(value: unknown): CheckoutStep | null {
  const first = Array.isArray(value) ? value[0] : value
  return CHECKOUT_STEPS.find((step) => step === first) ?? null
}

/**
 * Étape à afficher pour une étape demandée (URL, bouton retour, lien partagé) : jamais
 * plus loin que ce que l'état permet. Panier vide → panier ; invité → connexion ;
 * coordonnées invalides → coordonnées. Connecté, l'étape « connexion » est sautée. La
 * confirmation n'est pas atteignable par l'URL : seule une commande réussie y mène.
 */
export function resolveCheckoutStep(
  requested: CheckoutStep | null,
  progress: CheckoutProgress,
): CheckoutStep {
  const furthest: CheckoutStep = progress.cartEmpty
    ? 'panier'
    : !progress.loggedIn
      ? 'connexion'
      : !progress.contactValid
        ? 'coordonnees'
        : 'livraison'
  const wanted = requested === null || requested === 'confirmation' ? furthest : requested
  const step = stepNumber(wanted) <= stepNumber(furthest) ? wanted : furthest
  return step === 'connexion' && progress.loggedIn ? 'coordonnees' : step
}

/** Lignes du panier → corps JSON de POST /carts/add (DummyJSON attend `id`, pas `productId`). */
export function toCartAddBody(userId: number, items: readonly CartItem[]): CartAddBody {
  return {
    userId,
    products: items.map((item) => ({ id: item.productId, quantity: item.quantity })),
  }
}

/**
 * Lit le `?numero=` de l'URL de confirmation de commande. `unknown` : la query
 * vient du navigateur (tableau si le paramètre est répété, tout le reste rejeté).
 * Une valeur invalide donne `null`, jamais une erreur. 10 chiffres au plus : le
 * nombre reste toujours un entier exact (bien sous `Number.MAX_SAFE_INTEGER`).
 */
export function parseOrderNumber(value: unknown): number | null {
  const first = Array.isArray(value) ? value[0] : value
  if (typeof first !== 'string' || !/^[1-9]\d{0,9}$/.test(first)) return null
  return Number(first)
}

/**
 * Message de l'échec de POST /carts/add. La session expirée est traitée avant (retour à
 * la connexion) ; ici, toujours rappeler que le panier est gardé : rien n'est perdu.
 */
export function orderErrorMessage(error: unknown): string {
  if (httpStatusOf(error) === undefined) {
    return 'Impossible de joindre le serveur. Vérifiez votre connexion : votre panier est conservé.'
  }
  return 'Le paiement est indisponible pour le moment. Votre panier est conservé, réessayez dans quelques instants.'
}
