# Commande et paiement simulé (#65)

Bug signalé : « Une fois le panier validé je ne peux pas payer ». Comportement attendu : une page de coordonnées ou de paiement simulé. Le sujet ne détaille pas cette page (il s'arrête au récapitulatif de `/panier`), les choix ci-dessous sont donc les nôtres.

## 1. Le parcours

`/panier` → « Valider ma commande » → (connexion si besoin) → `/commande` : coordonnées + paiement simulé → `/commande/confirmation?numero=209`, panier vidé.

## 2. Choix et raisons

| Choix                                                      | Pourquoi                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commande enregistrée avec `POST /carts/add` (DummyJSON)    | Le sujet cite DummyJSON « produits, authentification, **paniers** ». La route renvoie un `id` qui sert de numéro de commande. DummyJSON n'enregistre rien : **le numéro est toujours 209**, pour tout le monde (vérifié avec trois `curl` de suite). La confirmation dit donc « Commande n° 209 simulée », jamais « enregistrée ». |
| `/commande` réservée aux connectés (middleware `auth`)     | `/carts/add` exige un `userId` (sans lui : 400 « User id is required »). Le middleware existant renvoie vers `/connexion?redirect=/commande` puis ramène ici : rien à réécrire. Le panier, en cookie, survit à la connexion.                                                                                                       |
| `$authFetch` et pas `useApi()`                             | Règle de l'équipe : les paniers DummyJSON passent par le client authentifié (`utils/dummyjsonApi.ts`). La page est protégée, il y a toujours un jeton ; s'il a expiré, retour à la connexion.                                                                                                                                      |
| **Aucun champ de carte bancaire**                          | Le paiement est simulé : demander un numéro de carte, même factice, habituerait à en saisir un vrai sur un site d'exercice, et le ferait transiter vers une API publique. Un texte l'annonce : « aucune donnée bancaire n'est demandée et rien n'est débité ».                                                                     |
| Total affiché = notre `computeCart`                        | DummyJSON calcule son propre `discountedTotal` avec ses remises à lui, qui n'ont rien à voir avec nos promotions. Le bouton dit « Payer 36,37 € », le montant du récapitulatif.                                                                                                                                                    |
| Coordonnées pré-remplies (nom, e-mail du profil)           | L'utilisateur connecté n'a plus que l'adresse à saisir. `autocomplete` standard (`name`, `street-address`, `postal-code`…) pour le remplissage du navigateur (WCAG 1.3.5).                                                                                                                                                         |
| Validation dans `utils/checkout.ts` (fonctions pures)      | Testée sans navigateur. Le code postal accepte « 10 000 » (espaces retirés) mais exige 5 chiffres ; l'e-mail une forme `x@y.z`, pas plus : une regex « complète » refuse des adresses valides.                                                                                                                                     |
| Confirmation sur une URL (`?numero=`)                      | Rechargeable et rendue par le serveur. Numéro invalide (`abc`, `0`, `01`…) : vraie 404, comme une fiche produit inexistante. Pas besoin de la protéger : elle n'affiche que le numéro, rien de personnel.                                                                                                                          |
| Panier vidé **après** la navigation, gardé en cas d'erreur | Vidé avant, la page afficherait « panier vide » le temps de partir. En cas d'échec de l'API, le panier et les champs restent : on réessaie sans rien ressaisir.                                                                                                                                                                    |

## 3. Accessibilité

- Champs regroupés dans des `fieldset`/`legend`, un `label` par champ, « Tous les champs sont obligatoires » écrit en clair.
- Erreurs : `aria-invalid` et `aria-describedby` sur le champ, focus sur le premier champ en erreur ; erreur de l'API dans un `role="alert"` présent dès le chargement (sinon il n'est pas annoncé), comme sur `/connexion`.
- « Valider ma commande » est un lien (il mène à une page, fonctionne sans JavaScript), « Payer » un bouton relié à la mention du paiement simulé (`aria-describedby`).
- axe-core sans violation sur `/commande` et la confirmation (`e2e/commande.spec.ts`).

## 4. Cas limites

| Cas                                    | Comportement                                                            |
| -------------------------------------- | ----------------------------------------------------------------------- |
| Panier vide sur `/commande`            | « Votre panier est vide : il n'y a rien à commander. » + lien catalogue |
| Double clic sur « Payer »              | Bouton désactivé pendant l'envoi, une seule commande                    |
| API indisponible (5xx) ou réseau coupé | Message annoncé, panier et coordonnées gardés                           |
| Jeton expiré pendant la commande       | Retour à `/connexion?redirect=/commande`, panier gardé                  |
| Retour arrière après la confirmation   | `/commande` avec un panier vide : la commande n'est pas repassée        |
| `?numero=abc`, `0`, `-3`, vide         | 404 « Commande introuvable »                                            |

## 5. Tests

- `tests/unit/checkout.spec.ts` : chaque message d'erreur, normalisation, limites de longueur, numéro de commande, corps de la requête, message d'erreur de l'API.
- `e2e/commande.spec.ts` : parcours complet (connexion par la redirection, pré-remplissage, paiement, confirmation, panier vidé, retour arrière), erreurs de saisie (rien n'est envoyé), clavier seul, API en panne (réponse simulée par `page.route`), 404, sans JavaScript, axe-core.

## 6. Limites

- Le formulaire de commande demande JavaScript (l'envoi passe par `$authFetch`). Sans JavaScript, le panier et la confirmation s'affichent et le lien mène à la connexion, mais on ne peut pas payer. Une route serveur Nitro le permettrait ; écartée pour une simulation.
- DummyJSON ne garde pas les paniers créés : la commande n'apparaît pas dans `/compte`, et le numéro (209) est le même pour toutes les commandes. Une vraie boutique le générerait côté serveur.

## 7. Suites de la review de #70 (Marwan)

- **« enregistrée » → « simulée »** : le numéro est toujours 209 et rien n'est gardé, la page le dit maintenant (« Rien n'a été débité ni enregistré : DummyJSON simule la commande et renvoie toujours le même numéro »). Test e2e adapté.
- **Changements de prix et de stock affichés sur `/commande`** : `useCartProducts()` relisait déjà les produits, mais seul `/panier` affichait ses messages. Un prix changé ou un produit retiré se voit maintenant au-dessus du formulaire, **avant** de payer, et le bouton « Payer » affiche le nouveau total. Test e2e : mascara mis au panier à 5,00 €, l'API le vend 9,99 € → « Le prix de « Essence Mascara Lash Princess » a changé : 5,00 € → 9,99 € » et « Payer 14,89 € ».
- **Couleurs sur le socle du design (#71)** : plus aucune couleur en dur dans `/commande` ni dans le lien « Valider ma commande » (classe `.btn` et variables `--color-*`). Champs à `--touch-target` (44 px).

## 8. Validation avec Zod et étapes du tunnel (#80)

Le sujet de la semaine 3 impose une « validation de formulaire typée (Zod ou VeeValidate + Zod), messages en français » et un tunnel en 5 étapes. #80 en pose la logique pure, dans `utils/checkout.ts` ; la page en étapes vient avec #81.

| Choix                                                                     | Pourquoi                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Zod seul, sans VeeValidate                                                | La validation est une fonction pure testée sans navigateur ; VeeValidate ajouterait une couche de composants pour ce que la page fait déjà (focus, `aria-describedby`). Zod 4, maintenu (`npm view zod deprecated` vide).                                    |
| `validateCheckout` garde sa signature, réécrite avec `contactSchema`      | Sur les 59 tests de #65, 55 sont passés **sans modification** sur la version Zod, dont tous ceux des messages : le comportement n'a pas changé. Les 4 autres comparaient l'objet complet et ont seulement reçu le nouveau champ `phone`.                     |
| Types déduits du schéma (`z.infer`, dans `types/checkout.ts`)             | Un champ ajouté au schéma apparaît dans `CheckoutForm` tout seul : le type et la validation ne peuvent pas diverger. Un test vérifie aussi que `CHECKOUT_FIELDS` (l'ordre d'affichage) a exactement les champs du schéma.                                    |
| Une seule erreur par champ, la première                                   | Zod continue après une règle en échec : un code postal vide donne « vide » **et** « pas 5 chiffres ». On garde la première, dans l'ordre des règles (vide, longueur, format) : la plus utile à lire.                                                         |
| Normalisation avant Zod, pas dans le schéma (`.transform`)                | La page réécrit la saisie normalisée dans les champs (« 10 000 » devient « 10000 » sous les yeux de l'utilisateur) : elle a besoin des valeurs nettoyées séparément de la validation.                                                                        |
| Téléphone : chiffres et séparateurs usuels, 8 à 15 chiffres               | Le profil DummyJSON est international (`+81 965-431-3024`) : une règle « 10 chiffres français » refuserait le pré-remplissage. 15 chiffres est le maximum E.164 ; on compte les chiffres, pas les caractères (`-- ..` n'est pas un numéro).                  |
| Paiement `carte` ou `virement` (`z.enum`), aucun numéro                   | Le sujet : « paiement fictif, sans aucune saisie de numéro ». La valeur vient d'un formulaire : tout le reste (`Carte`, `cheque`, un tableau) donne « Choisissez un mode de paiement. », jamais une exception.                                               |
| `resolveCheckoutStep` : jamais plus loin que l'état ne le permet          | `?etape=livraison` tapé ou partagé avec un panier vide renvoie au panier ; un invité s'arrête à la connexion ; des coordonnées invalides bloquent la livraison. Revenir en arrière reste toujours permis. La confirmation ne s'atteint que par une commande. |
| Slugs d'étape en français, sans accent (`coordonnees`)                    | Ils apparaissent dans l'URL ; un accent y serait encodé (`coordonn%C3%A9es`).                                                                                                                                                                                |
| Pré-remplissage : adresse et téléphone facultatifs dans `CheckoutProfile` | Le store ne garde qu'un profil réduit (pas de téléphone ni d'adresse dans le payload SSR, voir `docs/authentification.md`). Seul `/auth/me` les donne : #81 décide de les lire au moment de la commande, sans les stocker.                                   |

Tests (`tests/unit/checkout.spec.ts`) : téléphone (formats valides, lettres, « + » mal placé, 7/8 et 15/16 chiffres, séparateurs seuls), une erreur par champ, récapitulatif dans l'ordre d'affichage, paiement (valeurs valides et 7 invalides), libellé de livraison, pré-remplissage complet et partiel (le profil réel de DummyJSON passe la validation), lecture de `?etape=`, et `resolveCheckoutStep` pour chaque cas (panier vide, invité, connecté, retour arrière, confirmation).

## 9. Le tunnel en 5 étapes (#81)

### Où vit chaque étape

| Étape                    | URL                               | Pourquoi là                                                                                                                                                            |
| ------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Panier                | `/panier`                         | La page existe déjà avec tout ce que demande l'étape (récapitulatif `computeCart`, quantités, code promo) : la dupliquer dans `/commande` ferait deux paniers à tenir. |
| 2. Connexion             | `/connexion?redirect=/commande`   | Le middleware `auth` existant y envoie l'invité et le ramène ensuite. C'est aussi ce qu'attend le parcours Playwright du sujet (`redirect=/commande`).                 |
| 3. Coordonnées           | `/commande`                       | L'URL du `redirect` : après la connexion, on arrive directement sur l'étape à remplir.                                                                                 |
| 4. Livraison et paiement | `/commande?etape=livraison`       | Même page, autre étape : le bouton précédent la fait revenir aux coordonnées sans recharger.                                                                           |
| 5. Confirmation          | `/commande/confirmation?numero=…` | Inchangée (#65) : rechargeable, rendue par le serveur, vraie 404 pour un numéro invalide.                                                                              |

L'indicateur d'étapes (`components/checkout/CheckoutSteps.vue`) apparaît sur les cinq : `/panier` l'affiche quand il n'est pas vide, `/connexion` seulement quand on vient du tunnel (`redirect` vers `/commande`).

### Choix et raisons

| Choix                                                                        | Pourquoi                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saisie dans un store Pinia **non persisté** (`stores/checkout.ts`)           | « Retour » et le bouton précédent doivent garder les champs (le sujet). Le store survit aux navigations, pas à un rechargement. Le persister (cookie, `localStorage`) garderait une adresse et un téléphone sur le poste : refusé, comme la règle de l'équipe sur les profils. Après un rechargement, on repart du profil `/auth/me`.          |
| Pré-remplissage depuis `/auth/me`, une seule fois                            | Le sujet le demande, et le store d'auth ne garde pas l'adresse ni le téléphone (profil réduit). `useAsyncData` ne renvoie que les 6 champs du formulaire : le reste de la réponse (mot de passe, carte, SSN…) ne sort jamais du serveur. `init()` ne fait rien la deuxième fois : revenir à l'étape n'écrase pas ce qui a été tapé.            |
| Coordonnées « validées » (`contactDone`) seulement par « Continuer »         | Un profil pré-rempli est souvent valide : sans ce drapeau, `?etape=livraison` (tapé, partagé, ou par un `/commande` sans étape) sauterait l'étape sans que l'utilisateur ait vu son adresse. Modifier un champ après coup referme la livraison (`editContact`).                                                                                |
| Étape refusée : l'URL est corrigée (`replace`)                               | `?etape=livraison` sans coordonnées affiche les coordonnées **et** remplace l'URL par `/commande` : sinon le bouton précédent ramènerait sur une étape qui n'existe pas encore.                                                                                                                                                                |
| Focus sur le `<h1 tabindex="-1">`, pas au premier chargement                 | À chaque changement d'étape (navigation ou `?etape=` sur la même page), le lecteur d'écran annonce la nouvelle étape et la tabulation repart du haut (`useStepHeading`). Au premier chargement, le navigateur place déjà le focus en haut de page : le déplacer surprendrait.                                                                  |
| `<title>` « Étape 3 sur 5 – Coordonnées – ChampaShop »                       | Format exact du sujet : la page change le séparateur du site (`·`) pour `–`, seulement sur les pages du tunnel (et `/panier` rempli).                                                                                                                                                                                                          |
| Récapitulatif d'erreurs focalisé, liens vers les champs                      | Le sujet. Le récapitulatif reçoit le focus (`tabindex="-1"`) : le lecteur d'écran lit le titre (« Le formulaire contient 3 erreurs : ») puis la liste. Un clic sur un lien donne le focus au champ : une ancre seule fait défiler sans déplacer le focus dans tous les navigateurs. Le champ garde `aria-invalid` et `aria-describedby` (#65). |
| Libellé « (obligatoire) » écarté au profit d'une phrase au-dessus des champs | Tous les champs sont obligatoires : une phrase les couvre tous. L'ajouter à chaque libellé allongeait le nom accessible lu à chaque champ (« Adresse (obligatoire), zone de texte »).                                                                                                                                                          |
| Paiement en boutons radio dans un `fieldset` / `legend`                      | Le groupe est annoncé (« Mode de paiement (obligatoire) ») ; les flèches changent de choix, Tab sort du groupe. L'erreur « Choisissez un mode de paiement. » est reliée au groupe (`aria-describedby`) et figure dans le récapitulatif.                                                                                                        |
| Erreurs de l'API dans le `role="alert"` présent dès le chargement            | Inchangé depuis #65 : une zone ajoutée au moment de l'erreur n'est pas toujours annoncée.                                                                                                                                                                                                                                                      |

### Cas limites

| Cas                                          | Comportement                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `?etape=livraison` sans coordonnées validées | Étape 3 affichée, URL remplacée par `/commande`                                                                                  |
| `?etape=confirmation`, `?etape=inconnue`     | La dernière étape permise (3, ou 4 si les coordonnées sont validées) : la confirmation ne s'atteint que par une commande réussie |
| Coordonnée modifiée après « Continuer »      | Il faut revalider avant la livraison                                                                                             |
| Rechargement en cours de tunnel              | Saisie perdue (non persistée, voulu), coordonnées reprises de `/auth/me`                                                         |
| `/auth/me` en échec                          | Pré-remplissage avec le nom et l'e-mail du store, le reste à saisir                                                              |
| Paiement en échec (5xx, réseau)              | Message annoncé, panier, coordonnées et choix de paiement gardés                                                                 |
| Précédent après la confirmation              | `/commande?etape=livraison` avec un panier vide : rien n'est recommandé                                                          |

### Tests

- `tests/nuxt/checkoutStore.spec.ts` : pré-remplissage unique, copie du profil, validation et réouverture des coordonnées, paiement, remise à zéro, aucun cookie écrit.
- `tests/nuxt/CheckoutSteps.spec.ts` : `nav` nommée et `ol` de 5 étapes, `aria-current` sur l'étape courante pour chacune des 5, « (terminée) » écrit, liens des étapes passées ; récapitulatif d'erreurs (singulier et pluriel, liens, focus).
- `e2e/commande.spec.ts` : parcours complet avec le titre et le focus de chaque étape, indicateur d'étapes, retour et précédent qui gardent la saisie, récapitulatif d'erreurs et ses liens, paiement non choisi, étape sautée par l'URL, clavier seul jusqu'à la confirmation, erreur de l'API, axe-core à chaque étape (erreurs affichées comprises).
- `e2e/tunnel-clavier.spec.ts` : le parcours clavier de #58 continue jusqu'au paiement (suite à la review de #69).

### Limite

Les étapes 3 et 4 demandent JavaScript (l'envoi passe par `$authFetch`, comme en #65). Sans JavaScript, le panier, la connexion et la confirmation fonctionnent ; une route serveur Nitro permettrait de payer, écartée pour une simulation.

## 10. Suites de la review de #97 (Radouan)

**Bloquant : la saisie d'un compte restait affichée au compte suivant.** Reproduit par Radouan : emilys tape une adresse sur `/commande`, se déconnecte, michaelw se connecte dans le même onglet et voit « Emily Johnson » et l'adresse d'Emily. Cause : le store `checkout` n'était vidé qu'après le paiement, et `initialized` empêchait de recharger le profil.

Correction : le store surveille l'identifiant du compte connecté (`useUserStore().user?.id`) et se vide dès qu'il change. Un seul endroit couvre tous les chemins : « Se déconnecter », session expirée (`onSessionExpired` du plugin API), connexion à un autre compte. Rejeté : appeler `reset()` dans `logout()`. Il faudrait penser à le faire aussi à l'expiration de session et à chaque nouveau chemin de connexion, et un oubli referait apparaître le bug. La clé du profil mis en cache (`useAsyncData`) inclut aussi l'identifiant du compte. Un même compte dont le profil est rechargé garde sa saisie.

**Non bloquant : `aria-invalid` sur chaque bouton radio.** L'erreur « Choisissez un mode de paiement » marquait le `<fieldset>`. Elle marque maintenant chaque bouton radio, comme les autres champs. Le groupe garde sa description (`aria-describedby`), lue en y entrant.

**Tests** (les deux échouent sur l'ancien code) : `tests/nuxt/checkoutStore.spec.ts` (déconnexion, autre compte, même compte rechargé) et deux parcours de `e2e/commande.spec.ts`, l'un sur le changement de compte, par liens et sans rechargement, sinon la mémoire de l'onglet repartirait de zéro, l'autre sur `aria-invalid`.
