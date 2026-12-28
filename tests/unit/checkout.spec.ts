import { describe, expect, it } from 'vitest'
import {
  CHECKOUT_FIELDS,
  CHECKOUT_MAX_LENGTH,
  CHECKOUT_STEPS,
  EMAIL_MAX_LENGTH,
  checkoutErrorList,
  contactSchema,
  deliveryLabel,
  firstInvalidField,
  parseCheckoutStep,
  resolveCheckoutStep,
  stepNumber,
  stepTitle,
  validatePayment,
  normalizeCheckoutForm,
  orderErrorMessage,
  parseOrderNumber,
  prefillCheckout,
  toCartAddBody,
  validateCheckout,
} from '../../utils/checkout'
import type { CheckoutForm, CheckoutProgress, CheckoutStep } from '../../types/checkout'
import type { CartItem } from '../../types/cart'

function form(overrides: Partial<CheckoutForm> = {}): CheckoutForm {
  return {
    fullName: 'Jean Dupont',
    email: 'jean.dupont@exemple.fr',
    address: '1 rue de Troyes',
    postalCode: '10000',
    city: 'Troyes',
    phone: '06 12 34 56 78',
    ...overrides,
  }
}

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId: 1,
    quantity: 1,
    unitPriceCents: 999,
    category: 'beauty',
    stock: 5,
    ...overrides,
  }
}

describe('normalizeCheckoutForm', () => {
  it('retire les espaces autour et réduit les espaces multiples', () => {
    expect(
      normalizeCheckoutForm(
        form({
          fullName: '  Jean   Dupont  ',
          email: '  jean.dupont@exemple.fr  ',
          address: '1  rue\t de Troyes',
          city: ' Sainte   Savine ',
          phone: ' 06  12 34   56 78 ',
        }),
      ),
    ).toEqual({
      fullName: 'Jean Dupont',
      email: 'jean.dupont@exemple.fr',
      address: '1 rue de Troyes',
      postalCode: '10000',
      city: 'Sainte Savine',
      phone: '06 12 34 56 78',
    })
  })

  it('code postal : tous les espaces supprimés (« 10 000 » → « 10000 »)', () => {
    expect(normalizeCheckoutForm(form({ postalCode: '10 000' })).postalCode).toBe('10000')
    expect(normalizeCheckoutForm(form({ postalCode: ' 75 001 ' })).postalCode).toBe('75001')
  })

  it('champs déjà propres : inchangés', () => {
    expect(normalizeCheckoutForm(form())).toEqual(form())
  })
})

describe('validateCheckout', () => {
  it('formulaire valide : aucune erreur', () => {
    expect(validateCheckout(form())).toEqual({})
  })

  it('fullName vide : message exact', () => {
    expect(validateCheckout(form({ fullName: '' }))).toEqual({
      fullName: 'Saisissez votre nom et prénom.',
    })
  })

  it('email vide : message exact', () => {
    expect(validateCheckout(form({ email: '' }))).toEqual({
      email: 'Saisissez votre adresse e-mail.',
    })
  })

  it('address vide : message exact', () => {
    expect(validateCheckout(form({ address: '' }))).toEqual({
      address: 'Saisissez votre adresse.',
    })
  })

  it('postalCode vide : message exact', () => {
    expect(validateCheckout(form({ postalCode: '' }))).toEqual({
      postalCode: 'Saisissez votre code postal.',
    })
  })

  it('city vide : message exact', () => {
    expect(validateCheckout(form({ city: '' }))).toEqual({
      city: 'Saisissez votre ville.',
    })
  })

  it('champ composé uniquement d’espaces : traité comme vide', () => {
    expect(validateCheckout(form({ city: '   ' }))).toEqual({
      city: 'Saisissez votre ville.',
    })
  })

  it('email sans @ ni domaine : message exact', () => {
    expect(validateCheckout(form({ email: 'jean.dupont' }))).toEqual({
      email: 'Saisissez une adresse e-mail valide, par exemple nom@exemple.fr.',
    })
  })

  it.each(['1234', '123456', 'ABCDE', '123a5'])(
    'code postal « %s » : 5 chiffres exigés',
    (postalCode) => {
      expect(validateCheckout(form({ postalCode }))).toEqual({
        postalCode: 'Le code postal doit comporter 5 chiffres, par exemple 10000.',
      })
    },
  )

  it('code postal avec espaces : validé après normalisation', () => {
    expect(validateCheckout(form({ postalCode: '12 345' }))).toEqual({})
  })

  it('fullName à la limite exacte (100) : valide', () => {
    expect(validateCheckout(form({ fullName: 'a'.repeat(CHECKOUT_MAX_LENGTH) }))).toEqual({})
  })

  it('fullName à 101 : message de longueur', () => {
    expect(validateCheckout(form({ fullName: 'a'.repeat(CHECKOUT_MAX_LENGTH + 1) }))).toEqual({
      fullName: 'Ce champ ne doit pas dépasser 100 caractères.',
    })
  })

  it('address à 101 : message de longueur', () => {
    expect(validateCheckout(form({ address: 'a'.repeat(CHECKOUT_MAX_LENGTH + 1) }))).toEqual({
      address: 'Ce champ ne doit pas dépasser 100 caractères.',
    })
  })

  it('city à 101 : message de longueur', () => {
    expect(validateCheckout(form({ city: 'a'.repeat(CHECKOUT_MAX_LENGTH + 1) }))).toEqual({
      city: 'Ce champ ne doit pas dépasser 100 caractères.',
    })
  })

  it('email valide à la limite exacte (254) : valide', () => {
    const email = `a@${'b'.repeat(249)}.fr`
    expect(email).toHaveLength(EMAIL_MAX_LENGTH)
    expect(validateCheckout(form({ email }))).toEqual({})
  })

  it('email à 255 : message de longueur, avant le test de format', () => {
    const email = `a@${'b'.repeat(250)}.fr`
    expect(email).toHaveLength(EMAIL_MAX_LENGTH + 1)
    expect(validateCheckout(form({ email }))).toEqual({
      email: 'Ce champ ne doit pas dépasser 254 caractères.',
    })
  })

  it('email de 254 caractères sans @ : message de format (longueur OK)', () => {
    expect(validateCheckout(form({ email: 'x'.repeat(EMAIL_MAX_LENGTH) }))).toEqual({
      email: 'Saisissez une adresse e-mail valide, par exemple nom@exemple.fr.',
    })
  })

  it('seuls les champs en erreur sont présents', () => {
    expect(validateCheckout(form({ address: '', city: '' }))).toEqual({
      address: 'Saisissez votre adresse.',
      city: 'Saisissez votre ville.',
    })
  })
})

describe('firstInvalidField', () => {
  it('aucune erreur : null', () => {
    expect(firstInvalidField({})).toBeNull()
  })

  it('tous les champs en erreur : le premier de CHECKOUT_FIELDS', () => {
    const errors = validateCheckout(form({ fullName: '', email: '', postalCode: '' }))
    expect(firstInvalidField(errors)).toBe('fullName')
  })

  it('respecte l’ordre d’affichage, pas l’ordre des clés', () => {
    expect(firstInvalidField({ city: 'x', email: 'x' })).toBe('email')
    expect(firstInvalidField({ address: 'x', city: 'x' })).toBe('address')
  })

  it('un seul champ en erreur : ce champ-là', () => {
    const errors = validateCheckout(form({ postalCode: 'abc', city: '' }))
    expect(firstInvalidField(errors)).toBe('postalCode')
  })
})

describe('prefillCheckout', () => {
  it('utilisateur absent : formulaire vide', () => {
    expect(prefillCheckout(null)).toEqual({
      fullName: '',
      email: '',
      address: '',
      postalCode: '',
      city: '',
      phone: '',
    })
  })

  it('préremplit nom et e-mail, laisse l’adresse vide', () => {
    expect(
      prefillCheckout({ firstName: 'Jean', lastName: 'Dupont', email: 'jean@exemple.fr' }),
    ).toEqual({
      fullName: 'Jean Dupont',
      email: 'jean@exemple.fr',
      address: '',
      postalCode: '',
      city: '',
      phone: '',
    })
  })

  it('prénom vide : pas d’espace en trop', () => {
    expect(prefillCheckout({ firstName: '', lastName: 'Dupont', email: 'x@exemple.fr' })).toEqual({
      fullName: 'Dupont',
      email: 'x@exemple.fr',
      address: '',
      postalCode: '',
      city: '',
      phone: '',
    })
  })

  it('nom de famille vide : pas d’espace en trop', () => {
    expect(
      prefillCheckout({ firstName: 'Jean', lastName: '', email: 'x@exemple.fr' }).fullName,
    ).toBe('Jean')
  })
})

describe('toCartAddBody', () => {
  it('panier vide : aucun produit', () => {
    expect(toCartAddBody(42, [])).toEqual({ userId: 42, products: [] })
  })

  it('2 lignes : productId devient id', () => {
    expect(toCartAddBody(7, [item({ productId: 3, quantity: 2 }), item({ productId: 9 })])).toEqual(
      {
        userId: 7,
        products: [
          { id: 3, quantity: 2 },
          { id: 9, quantity: 1 },
        ],
      },
    )
  })
})

describe('parseOrderNumber', () => {
  it.each([
    ['1', 1],
    ['42', 42],
    ['9999999999', 9999999999],
  ])('numéro « %s » → %i', (value, expected) => {
    expect(parseOrderNumber(value)).toBe(expected)
  })

  it('paramètre répété : garde la première valeur (?numero=1&numero=2)', () => {
    expect(parseOrderNumber(['42', '7'])).toBe(42)
    expect(parseOrderNumber(['42'])).toBe(42)
  })

  // Aucun de ces cas ne doit lever d'erreur : toujours null.
  it.each([
    ['« 0 »', '0'],
    ['« -1 »', '-1'],
    ['« 1.5 »', '1.5'],
    ['« abc »', 'abc'],
    ['« 01 »', '01'],
    ['chaîne vide', ''],
    ['« 42 » avec espaces', ' 42 '],
    ['16 chiffres', '9007199254740993'],
    ['undefined', undefined],
    ['null', null],
    ['booléen', true],
    ['nombre', 42],
    ['nombre décimal', 1.5],
    ['objet', { numero: '1' }],
    ['tableau vide', []],
    ['premier élément invalide', ['0']],
    ['premier élément non chaîne', [42]],
  ])('%s : null, sans erreur', (_label, value) => {
    expect(parseOrderNumber(value)).toBeNull()
  })
})

describe('orderErrorMessage', () => {
  it.each([400, 500, 503])(
    'erreur HTTP %i : paiement indisponible, panier conservé',
    (statusCode) => {
      expect(orderErrorMessage({ statusCode })).toBe(
        'Le paiement est indisponible pour le moment. Votre panier est conservé, réessayez dans quelques instants.',
      )
    },
  )

  it('sans statut (réseau coupé) : vérifier la connexion', () => {
    expect(orderErrorMessage(new TypeError('fetch failed'))).toBe(
      'Impossible de joindre le serveur. Vérifiez votre connexion : votre panier est conservé.',
    )
  })
})

// --- #80 : Zod, téléphone, paiement, étapes -------------------------------------

describe('contactSchema (Zod)', () => {
  it('accepte un formulaire normalisé valide et renvoie les mêmes valeurs', () => {
    const result = contactSchema.safeParse(form())
    expect(result.success).toBe(true)
    expect(result.data).toEqual(form())
  })

  it('refuse un champ manquant ou d’un autre type (la valeur vient du navigateur)', () => {
    expect(contactSchema.safeParse({ ...form(), city: undefined }).success).toBe(false)
    expect(contactSchema.safeParse({ ...form(), postalCode: 10000 }).success).toBe(false)
  })

  it('CHECKOUT_FIELDS suit exactement les champs du schéma', () => {
    expect([...CHECKOUT_FIELDS].sort()).toEqual(Object.keys(contactSchema.shape).sort())
  })
})

describe('validateCheckout : téléphone', () => {
  it.each([
    '06 12 34 56 78',
    '0612345678',
    '+33 6 12 34 56 78',
    '+33 6.12.34.56.78',
    '+81 965-431-3024',
    '(01) 23 45 67 89',
  ])('« %s » : valide', (phone) => {
    expect(validateCheckout(form({ phone }))).toEqual({})
  })

  it('vide : message exact', () => {
    expect(validateCheckout(form({ phone: '  ' }))).toEqual({
      phone: 'Saisissez votre numéro de téléphone.',
    })
  })

  it('lettres : message sur les caractères permis', () => {
    expect(validateCheckout(form({ phone: '06 12 AB 56 78' })).phone).toBe(
      'Le numéro de téléphone ne peut contenir que des chiffres, espaces, points, tirets et un « + » au début.',
    )
  })

  it('« + » ailleurs qu’au début : refusé', () => {
    expect(validateCheckout(form({ phone: '06+12345678' })).phone).toMatch(/« \+ » au début/)
  })

  it('7 chiffres : trop court ; 8 : valide (limite basse)', () => {
    expect(validateCheckout(form({ phone: '1234567' })).phone).toBe(
      'Le numéro de téléphone doit comporter entre 8 et 15 chiffres, par exemple 06 12 34 56 78.',
    )
    expect(validateCheckout(form({ phone: '12345678' }))).toEqual({})
  })

  it('15 chiffres : valide ; 16 : trop long (limite E.164)', () => {
    expect(validateCheckout(form({ phone: '+123456789012345' }))).toEqual({})
    expect(validateCheckout(form({ phone: '+1234567890123456' })).phone).toMatch(/entre 8 et 15/)
  })

  it('séparateurs seuls : compté comme 0 chiffre, pas comme valide', () => {
    expect(validateCheckout(form({ phone: '-- ..' })).phone).toMatch(/entre 8 et 15/)
  })

  it('une seule erreur par champ, même si plusieurs règles échouent', () => {
    // Vide ET hors format : seul le message « vide » est renvoyé (le plus utile).
    expect(validateCheckout(form({ postalCode: '' }))).toEqual({
      postalCode: 'Saisissez votre code postal.',
    })
  })
})

describe('checkoutErrorList', () => {
  it('aucune erreur : liste vide', () => {
    expect(checkoutErrorList({})).toEqual([])
  })

  it('ordre d’affichage des champs, pas ordre des clés', () => {
    expect(checkoutErrorList({ phone: 'P', fullName: 'N', city: 'V' })).toEqual([
      { field: 'fullName', message: 'N' },
      { field: 'city', message: 'V' },
      { field: 'phone', message: 'P' },
    ])
  })

  it('formulaire vide : une ligne par champ, chacune avec le message de validateCheckout', () => {
    const errors = validateCheckout(prefillCheckout(null))
    const list = checkoutErrorList(errors)
    expect(list.map((entry) => entry.field)).toEqual([...CHECKOUT_FIELDS])
    expect(list[0]).toEqual({ field: 'fullName', message: 'Saisissez votre nom et prénom.' })
  })
})

describe('validatePayment', () => {
  it.each(['carte', 'virement'] as const)('« %s » : accepté', (payment) => {
    expect(validatePayment(payment)).toEqual({ payment })
  })

  it.each([undefined, null, '', 'Carte', 'cheque', 42, ['carte']])(
    '%j : message, jamais d’exception',
    (value) => {
      expect(validatePayment(value)).toEqual({ error: 'Choisissez un mode de paiement.' })
    },
  )
})

describe('deliveryLabel', () => {
  it('livraison offerte', () => {
    expect(deliveryLabel(0)).toBe('Livraison standard : offerte')
  })

  it('tarif en euros, au format français', () => {
    expect(deliveryLabel(499)).toBe('Livraison standard : 4,99\u00a0€')
  })
})

describe('prefillCheckout : profil de /auth/me', () => {
  it('reprend adresse, code postal, ville et téléphone quand ils sont donnés', () => {
    expect(
      prefillCheckout({
        firstName: 'Emily',
        lastName: 'Johnson',
        email: 'emily.johnson@x.dummyjson.com',
        phone: '+81 965-431-3024',
        address: { address: '626 Main Street', city: 'Phoenix', postalCode: '29112' },
      }),
    ).toEqual({
      fullName: 'Emily Johnson',
      email: 'emily.johnson@x.dummyjson.com',
      address: '626 Main Street',
      postalCode: '29112',
      city: 'Phoenix',
      phone: '+81 965-431-3024',
    })
  })

  it('adresse partielle : les champs absents restent vides', () => {
    const prefilled = prefillCheckout({
      firstName: 'Jean',
      lastName: 'Dupont',
      email: 'j@exemple.fr',
      address: { city: 'Troyes' },
    })
    expect(prefilled.city).toBe('Troyes')
    expect(prefilled.address).toBe('')
    expect(prefilled.postalCode).toBe('')
  })

  it('profil complet de DummyJSON : il passe la validation sans retouche', () => {
    const prefilled = prefillCheckout({
      firstName: 'Emily',
      lastName: 'Johnson',
      email: 'emily.johnson@x.dummyjson.com',
      phone: '+81 965-431-3024',
      address: { address: '626 Main Street', city: 'Phoenix', postalCode: '29112' },
    })
    expect(validateCheckout(prefilled)).toEqual({})
  })
})

describe('étapes du tunnel', () => {
  it('5 étapes dans l’ordre du sujet', () => {
    expect(CHECKOUT_STEPS).toEqual([
      'panier',
      'connexion',
      'coordonnees',
      'livraison',
      'confirmation',
    ])
    expect(CHECKOUT_STEPS.map(stepNumber)).toEqual([1, 2, 3, 4, 5])
  })

  it('stepTitle : « Étape 3 sur 5 – Coordonnées »', () => {
    expect(stepTitle('coordonnees')).toBe('Étape 3 sur 5 – Coordonnées')
    expect(stepTitle('livraison')).toBe('Étape 4 sur 5 – Livraison et paiement')
    expect(stepTitle('panier')).toBe('Étape 1 sur 5 – Panier')
  })
})

describe('parseCheckoutStep', () => {
  it.each(CHECKOUT_STEPS)('« %s » : reconnu', (step) => {
    expect(parseCheckoutStep(step)).toBe(step)
  })

  it('paramètre répété : la première valeur', () => {
    expect(parseCheckoutStep(['livraison', 'panier'])).toBe('livraison')
  })

  it.each([undefined, null, '', 'Coordonnees', 'coordonnées', 'paiement', 3, ['inconnue']])(
    '%j : null, jamais d’exception',
    (value) => {
      expect(parseCheckoutStep(value)).toBeNull()
    },
  )
})

describe('resolveCheckoutStep', () => {
  const ready: CheckoutProgress = { cartEmpty: false, loggedIn: true, contactValid: true }

  it('rien de demandé : l’étape la plus avancée permise', () => {
    expect(resolveCheckoutStep(null, ready)).toBe('livraison')
    expect(resolveCheckoutStep(null, { ...ready, contactValid: false })).toBe('coordonnees')
  })

  it('panier vide : toujours le panier, quelle que soit l’étape demandée', () => {
    for (const step of CHECKOUT_STEPS) {
      expect(resolveCheckoutStep(step, { ...ready, cartEmpty: true })).toBe('panier')
    }
  })

  it('invité : on s’arrête à la connexion, le panier reste visible', () => {
    const guest = { ...ready, loggedIn: false, contactValid: false }
    expect(resolveCheckoutStep('livraison', guest)).toBe('connexion')
    expect(resolveCheckoutStep('coordonnees', guest)).toBe('connexion')
    expect(resolveCheckoutStep('panier', guest)).toBe('panier')
  })

  it('connecté : l’étape « connexion » est sautée', () => {
    expect(resolveCheckoutStep('connexion', ready)).toBe('coordonnees')
  })

  it('coordonnées invalides : pas de saut à la livraison (lien partagé, URL tapée)', () => {
    expect(resolveCheckoutStep('livraison', { ...ready, contactValid: false })).toBe('coordonnees')
  })

  it('retour en arrière permis : une étape déjà passée reste accessible', () => {
    const cases: [CheckoutStep, CheckoutStep][] = [
      ['panier', 'panier'],
      ['coordonnees', 'coordonnees'],
      ['livraison', 'livraison'],
    ]
    for (const [requested, expected] of cases) {
      expect(resolveCheckoutStep(requested, ready)).toBe(expected)
    }
  })

  it('confirmation : jamais par l’URL, seule une commande réussie y mène', () => {
    expect(resolveCheckoutStep('confirmation', ready)).toBe('livraison')
  })
})
