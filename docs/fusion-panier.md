# Fusion du panier : choix techniques

Issue #82 (logique pure). Fichiers : `utils/cartMerge.ts`, `tests/unit/cartMerge.spec.ts`. L'appel à la connexion (`GET /carts/user/{id}`, annonce `aria-live`) est l'issue #83.

## 1. Le problème

Un visiteur remplit un panier (cookie `cart`), puis se connecte. Son compte possède déjà un panier côté DummyJSON. Il ne doit perdre ni l'un ni l'autre, et le résultat ne doit jamais dépasser le stock.

## 2. Signature imposée par le sujet

```ts
mergeCarts(guest: CartItem[], account: CartItem[], stockById: Record<number, number>): CartItem[]
mergeMessage(guest: CartItem[], merged: CartItem[]): string | null
```

Fonctions pures dans `utils/`, sans Vue ni Pinia, comme `utils/cart.ts` : elles reçoivent des tableaux, en renvoient un nouveau et ne modifient jamais leurs arguments (testé).

## 3. Les règles et leurs raisons

| Situation                      | Règle                                                       | Pourquoi                                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Produit des deux côtés         | **La plus grande** des deux quantités, plafonnée au stock   | Le panier du compte est souvent une ancienne copie du panier invité : les additionner doublerait les quantités (A×2 + A×3 = A×5 serait faux)    |
| Produit d'un seul côté         | Conservé, plafonné au stock                                 | Aucune perte                                                                                                                                    |
| Stock à 0                      | Ligne **retirée**                                           | Un produit en rupture ne peut pas être commandé (même règle que `addToCart`)                                                                    |
| Stock absent ou invalide       | Plus petit stock porté par les lignes (`CartItem.stock`)    | `stockById` fait foi quand il sait ; sinon on sous-estime plutôt que de laisser dépasser. Négatif, décimal et `NaN` sont traités comme inconnus |
| Doublons dans un même panier   | Quantités additionnées **avant** la comparaison des 2 côtés | Un panier mal formé ne doit pas perdre d'exemplaires ni faire planter la fusion                                                                 |
| Quantité 0, négative, décimale | Ligne ignorée                                               | Même validation que le cookie (`isPositiveInteger`)                                                                                             |
| Plus de 30 lignes              | Gardées dans l'ordre, tronquées à `MAX_CART_LINES`          | Le cookie ne doit pas dépasser 4 Ko. Les lignes du compte en trop sautent sans message (cas rare)                                               |

**Prix et catégorie** viennent de la ligne invité si elle existe, sinon de celle du compte. La resynchronisation (`syncCartWithProducts`) corrigera ensuite les prix avec l'API et prévient l'utilisateur si besoin.

**Ordre stable** : lignes de l'invité dans leur ordre, puis lignes que seul le compte possède, dans leur ordre. L'utilisateur retrouve son panier tel qu'il l'avait laissé, avec les nouveautés à la fin. Le résultat ne dépend de rien d'autre (pas d'horloge, pas de `Map` à l'ordre aléatoire).

## 4. Exemple chiffré (celui du sujet)

Stock 10 pour chaque produit.

| Produit | Invité | Compte | Résultat            |
| ------- | ------ | ------ | ------------------- |
| A       | ×2     | ×3     | **×3** (max, pas 5) |
| B       | ×1     | —      | **×1**              |
| C       | —      | ×1     | **×1**              |

Résultat : `A×3, B×1, C×1`. Avec un stock de A à 2, A serait plafonné à **×2**. Avec un stock de B à 0, B disparaîtrait.

## 5. Le message

`mergeMessage` compte les **exemplaires** que le compte a apportés : pour chaque ligne fusionnée, `max(0, quantité fusionnée − quantité invité)`.

Sur l'exemple : A passe de 2 à 3 (+1), C est ajouté (+1), B ne change pas (0). Total 2 : « 2 articles de votre compte ont été ajoutés à votre panier ». Pour 1 : « 1 article de votre compte a été ajouté à votre panier ».

On renvoie `null` quand rien n'a changé : panier du compte vide, ou panier invité qui contenait déjà tout. Ce que le plafond du stock a retiré n'est pas compté : on n'annonce pas des articles que l'utilisateur n'a pas.

**Suite à la review de #88** : `removedMessage` compte les exemplaires que le stock a retirés au panier **invité** (rupture ou quantité réduite), pour qu'ils ne disparaissent pas sans explication. Exemple : invité A×5, stock 3 → « 2 articles de votre panier ont été retirés faute de stock ». Les deux messages sont annoncés ensemble, chacun terminé par un point.

**En démonstration** : le vrai panier d'`emilys` sur DummyJSON contient des articles chers (dont 3 « Generic Motorcycle » à 3 999,99 €). Chaque connexion les ajoute au panier : c'est le comportement voulu de la fusion, pas un bug.

## À la connexion (#83)

`pages/connexion.vue` appelle `useAuthStore().login()`, puis `useCartStore().mergeAccountCart(userId)`, puis redirige.

1. `GET /carts/user/{id}` par `$authFetch` (`useAccountCartApi`). On prend le **premier** panier ; en additionner plusieurs gonflerait les quantités.
2. Les paniers DummyJSON n'ont ni catégorie ni stock : `getProductsByIds` avec `select=price,category,stock` recharge les produits du compte **et** de l'invité, pour que la remise beauté et le plafond au stock restent justes.
3. `utils/accountCart.ts` (pur) valide la réponse et construit les lignes ; `mergeCarts` fait le reste.
4. Le message est affiché dans le layout, région `aria-live="polite"` toujours présente, **après** la redirection ; il s'efface à la navigation suivante. Il n'est pas persisté.
5. Panier du compte vide, erreur réseau ou produit introuvable : le panier invité est gardé tel quel, sans message d'erreur (la connexion, elle, a réussi).

Relancer la fusion (nouvelle connexion) ne change rien : on garde le maximum, pas la somme. Les E2E qui vérifient des montants simulent un panier de compte vide avec `page.route()`, car `emilys` en possède un.

## 6. Alternatives rejetées

- **Additionner les quantités** : fausserait le cas courant (même panier des deux côtés) et dépasserait souvent le stock.
- **Le compte écrase l'invité** (ou l'inverse) : perd des articles sans prévenir.
- **Lire le stock dans la fonction** : elle dépendrait de l'API ; `stockById` en paramètre la garde pure et testable sans réseau.
- **Message calculé dans le store** : une fonction pure se teste sans Nuxt, et le singulier/pluriel y est vérifié.

## 7. Tests

`tests/unit/cartMerge.spec.ts` : l'exemple du sujet, plus grande quantité, plafond au stock (un et deux côtés), ordre, stock nul, absent ou invalide, paniers vides, doublons, quantités invalides, limite de 30 lignes, non-mutation, message (singulier, pluriel, rien).
