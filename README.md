# ChampaShop

Vitrine en ligne de la boutique fictive **ChampaShop** : projet fil rouge Nuxt 3 / Vue 3 / TypeScript, réalisé en trois semaines par une équipe de trois.

| Lien                         | Adresse                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Site en production           | https://wr-505-d.vercel.app (Vercel, déployé automatiquement depuis `main`)                   |
| Dépôt                        | https://github.com/Rteix05/WR505D                                                             |
| Versions                     | [GitHub Releases](https://github.com/Rteix05/WR505D/releases) et [CHANGELOG.md](CHANGELOG.md) |
| Rapports Lighthouse          | [docs/lighthouse/](docs/lighthouse/) (mobile, accessibilité, 100 sur chaque page)             |
| Compte rendu d'accessibilité | [docs/accessibilite.md](docs/accessibilite.md)                                                |
| API                          | [DummyJSON](https://dummyjson.com) (produits, authentification, paniers)                      |

Compte de démonstration (public, donné par le sujet) : `emilys` / `emilyspass`.

## Fonctionnalités

| #   | Fonctionnalité                       | Où                                   | Choix détaillés                                                                                                                                           |
| --- | ------------------------------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Catalogue, recherche, filtres        | `/produits`                          | [catalogue](docs/catalogue.md), [recherche](docs/recherche.md), [URL](docs/catalogue-url.md), [prix](docs/filtre-prix.md)                                 |
| F2  | Fiche produit                        | `/produits/[id]`                     | [fiche-produit](docs/fiche-produit.md)                                                                                                                    |
| F3  | Panier (store Pinia, cookie)         | `/panier`                            | [panier](docs/panier.md)                                                                                                                                  |
| F4  | Moteur de promotions                 | `utils/promotions.ts`                | [promotions](docs/promotions.md)                                                                                                                          |
| F5  | Authentification DummyJSON           | `/connexion`, `/compte`              | [authentification](docs/authentification.md), [refresh-token](docs/refresh-token.md), [pages privées](docs/pages-privees.md), [store](docs/store-auth.md) |
| F6  | Comparateur                          | `/comparer?ids=1,2,3`                | [comparateur](docs/comparateur.md), [sélection](docs/comparateur-selection.md)                                                                            |
| F7  | Produits vus récemment               | accueil, fiche                       | [vus-recemment](docs/vus-recemment.md)                                                                                                                    |
| F8  | Avis produits                        | fiche, section « Avis clients »      | [avis](docs/avis.md)                                                                                                                                      |
| F9  | Tunnel de commande, fusion du panier | `/panier` → `/commande/confirmation` | [commande](docs/commande.md), [fusion-panier](docs/fusion-panier.md)                                                                                      |

Transverses : [design](docs/design.md), [accessibilité](docs/accessibilite.md), [client API](docs/client-api.md), [tests de bout en bout](docs/tests-e2e.md) et [parcours invité → commande](docs/tests-checkout.md).

## Stack

| Outil                                    | Rôle                                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Nuxt 3, Vue 3 `<script setup>`           | Rendu serveur (SSR) : contenu dans le HTML initial, pages utilisables sans JavaScript          |
| TypeScript strict                        | Zéro `any` (règle ESLint en erreur), réponses DummyJSON typées d'après les vraies réponses     |
| Pinia, `pinia-plugin-persistedstate`     | Stores en setup syntax ; persistance en cookie, lue dès le rendu serveur                       |
| Zod                                      | Validation des coordonnées du tunnel de commande, types déduits du schéma                      |
| Vitest, `@nuxt/test-utils`               | Tests des fonctions pures (`tests/unit/`) et des stores et composants (`tests/nuxt/`)          |
| Playwright, axe-core                     | Parcours de bout en bout sur le build de production, WCAG 2.1 AA sur chaque page               |
| Lighthouse                               | Audit d'accessibilité mobile de chaque page et de chaque étape du tunnel, seuil bloquant en CI |
| ESLint, Prettier, GitHub Actions, Vercel | Qualité, CI sur chaque PR, déploiement de prévisualisation et de production                    |

## Installation

Prérequis : Node.js 20 ou plus récent (la CI utilise Node 22), npm.

```bash
git clone https://github.com/Rteix05/WR505D.git
cd WR505D
npm install
npm run dev
```

Le site est alors disponible sur http://localhost:3000. Aucune variable d'environnement n'est nécessaire : l'URL de l'API a une valeur par défaut dans `nuxt.config.ts`, celle du site est déduite de Vercel en production.

Tests de bout en bout et audit Lighthouse, la première fois : `npx playwright install chromium`.

## Scripts

| Script                  | Rôle                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Serveur de développement                                                                                        |
| `npm run build`         | Build de production                                                                                             |
| `npm run preview`       | Prévisualise le build de production                                                                             |
| `npm run lint`          | ESLint (règle `no-explicit-any` en erreur)                                                                      |
| `npm run lint:fix`      | ESLint avec correction automatique                                                                              |
| `npm run format`        | Formate le code avec Prettier                                                                                   |
| `npm run format:check`  | Vérifie le formatage (utilisé par la CI)                                                                        |
| `npm run typecheck`     | Vérification TypeScript (`nuxt typecheck`)                                                                      |
| `npm run test`          | Tests Vitest                                                                                                    |
| `npm run test:coverage` | Tests + couverture (seuil 90 % sur `utils/promotions.ts`)                                                       |
| `npm run test:e2e`      | Parcours Playwright sur le build de production (port déjà pris : `E2E_PORT=3200 npm run test:e2e`)              |
| `npm run lighthouse`    | Audit Lighthouse accessibilité (mobile) après `npm run build`, rapports dans `docs/lighthouse/`, échoue sous 95 |

Pour tester l'expiration du jeton d'authentification : `NUXT_PUBLIC_AUTH_EXPIRES_IN_MINS=1 npm run dev`.

## Intégration continue et déploiement

La CI (`.github/workflows/ci.yml`) tourne sur chaque PR et à chaque push sur `develop` et `main`, en trois jobs :

1. **Lint, typecheck, test, build** : install, lint, format, typecheck, tests avec couverture, build ;
2. **E2E Playwright** : tous les parcours de `e2e/` sur le build de production (rapport HTML en artefact) ;
3. **Lighthouse accessibilité** : chaque page et chaque étape du tunnel, échec sous 95.

`develop` et `main` sont protégées : PR obligatoire, CI verte et une approbation d'un coéquipier, même pour les administrateurs.

Hébergement Vercel : chaque merge dans `main` déclenche un déploiement de production, chaque PR obtient un déploiement de prévisualisation (pratique pour les reviews). L'URL publique (`runtimeConfig.public.siteUrl`, pour l'Open Graph) est déduite de la variable système `VERCEL_PROJECT_PRODUCTION_URL`.

## Architecture

```
pages/            routes : accueil, catalogue, fiche, comparateur, panier, connexion, compte, commande
layouts/          gabarit (en-tête, pied de page, barre du comparateur, annonces aria-live)
components/       affichage seulement, props et emits typés (catalogue, produit, panier, comparateur, commande)
composables/      logique liée à Vue : client API public, cookies d'authentification, focus des étapes
stores/           Pinia : auth, user, cart (cookie), checkout (non persisté), comparateur, vus récemment
utils/            fonctions pures sans Vue ni Pinia : promotions, prix, filtres, URL, avis, fusion, tunnel
types/            types partagés, dont les réponses DummyJSON (types/dummyjson.ts)
middleware/       middleware de route `auth`
plugins/          client authentifié `$authFetch` (refresh sur 401), chargement de l'utilisateur côté serveur
tests/unit/       tests Vitest des fonctions pures
tests/nuxt/       tests Vitest des stores et composants (environnement Nuxt)
tests/fixtures/   jeux de données (60 avis)
e2e/              parcours Playwright, un fichier par fonctionnalité
scripts/          audit Lighthouse (`npm run lighthouse`)
docs/             justification de chaque fonctionnalité, rapports Lighthouse, journaux d'usage de l'IA
```

Circulation des données, de l'API à l'écran :

```
DummyJSON ──▶ utils/dummyjsonApi.ts ──▶ useApi() (public) / $authFetch (connecté, refresh sur 401)
                 │  select : seulement les champs affichés
                 ▼
            useAsyncData (rendu serveur, payload) ──▶ pages ──▶ components (props)
                                                       ▲
     URL (query params) ── utils/*Query.ts ────────────┤   source de vérité : catalogue, comparateur, avis
     cookies ── stores Pinia (valeurs validées) ───────┘   panier, comparateur, vus récemment, nom mémorisé
```

### Principes SOLID appliqués

- **Responsabilité unique** : la logique métier (promotions, filtres, prix, avis, fusion, tunnel) vit dans `utils/` en fonctions pures ; les composants ne font que de l'affichage ; les stores orchestrent l'état.
- **Ouvert / fermé** : les règles de promotion sont des fonctions indépendantes appliquées dans l'ordre ; ajouter une règle ne modifie pas les autres.
- **Substitution de Liskov** : les fonctions d'avis sont génériques sur `{ rating, date }` : un avis complet ou un avis sans e-mail s'y passent indifféremment.
- **Ségrégation des interfaces** : des types ciblés (`CartLine`, `ProductSummary`, `CompareTableProduct`…) plutôt qu'un produit complet transmis partout ; les cookies ne stockent que des identifiants.
- **Inversion des dépendances** : le client API reçoit son transport en paramètre (`createDummyJsonApi(request)`) : `useApi()` branche `$fetch`, les tests branchent un faux.

## Choix techniques principaux

| Choix                                                   | Pourquoi                                                                                                   | Alternative rejetée                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Montants en **centimes entiers**                        | `0,1 + 0,2 ≠ 0,3` en flottant : un total faux d'un centime est un vrai bug                                 | Calculer en euros et arrondir à l'affichage                 |
| **URL source de vérité** (catalogue, comparateur, avis) | Lien partageable, bouton retour, rendu serveur et sans JavaScript identiques                               | État dans un store : perdu au rechargement, non partageable |
| **Rendu serveur** de tout le contenu public             | Référencement, affichage sans attendre le JavaScript, formulaires GET qui marchent sans lui                | Rendu côté client seulement                                 |
| **Cookies** compacts et validés à la lecture            | Lus au rendu serveur (pas de flash d'un panier vide), moins de 4 Ko, jamais d'erreur sur un cookie modifié | `localStorage` : invisible du serveur                       |
| Jetons hors des stores persistés                        | Jamais de jeton, mot de passe ou profil complet dans un store persisté ; refresh single-flight             | Tout persister dans le store d'authentification             |
| `select` sur toutes les listes                          | Moins de données (catalogue : 2,6 Ko au lieu de 18,8 Ko) et aucun e-mail d'auteur d'avis dans le HTML      | Charger les produits complets puis filtrer                  |
| **Zod** pour le tunnel                                  | Une seule définition pour la validation et le type `CheckoutForm`, messages en français                    | Validation écrite à la main, type maintenu à part           |
| Tunnel : store **non persisté**                         | Adresse et téléphone ne sont jamais écrits dans un cookie ; « Retour » garde la saisie                     | Persister le formulaire                                     |
| Fusion du panier : **plus grande quantité**             | Le panier du compte est souvent une ancienne copie du même panier : additionner doublerait les articles    | Somme des quantités                                         |
| Histogramme **SVG fait main**                           | Cinq barres : vrais boutons `aria-pressed`, texte lisible, aucune librairie à charger                      | Librairie de graphiques                                     |

Le détail de chaque choix, les cas limites et les exemples chiffrés sont dans les fichiers `docs/` listés plus haut.

## Détail des fonctionnalités

### Référencement

- `lang="fr"`, titre et description par défaut dans `nuxt.config.ts`, `titleTemplate`.
- `useSeoMeta` sur chaque page (titre, description, Open Graph), URL canonique sur la fiche.
- Rendu serveur (SSR) : le contenu est présent dans le HTML initial.
- `public/robots.txt` exclut les pages privées (`/compte`, `/panier`, `/connexion`, `/commande`).

### Types et client API

Réponses DummyJSON typées dans `types/dummyjson.ts` à partir des réponses réelles. Routes publiques via `useApi()`, routes authentifiées via `$authFetch`, URL de base dans `runtimeConfig.public.apiBase`. Plusieurs produits par identifiants : `getProductsByIds`, en parallèle, un produit supprimé n'empêche pas d'afficher les autres. Les listes ne demandent que les champs affichés (`select`). Choix détaillés dans [docs/client-api.md](docs/client-api.md).

### Catalogue

`/produits` : 12 produits par page, page courante dans l'URL (`?page=`), rendu serveur (fonctionne sans JavaScript), squelettes, erreur avec « Réessayer ». Page, recherche, catégorie, tri et prix sont dans les query params, lus et écrits par les fonctions pures de `utils/catalogQuery.ts`. Détails dans [docs/catalogue.md](docs/catalogue.md) et [docs/catalogue-url.md](docs/catalogue-url.md).

### Recherche

Champ de recherche sur `/produits` (`/products/search`) : debounce de 300 ms, requête précédente annulée (une réponse ancienne n'écrase jamais la plus récente), `?q=` dans l'URL avec retour à la page 1, fonctionne sans JavaScript. Recherche + catégorie filtrée localement (l'API ne sait pas les combiner). Détails dans [docs/recherche.md](docs/recherche.md).

### Filtre prix min / max

DummyJSON n'a aucun paramètre de prix, et filtrer la page de 12 produits reçue donnerait des pages vides et un total faux. Stratégie retenue :

- **Nombre d'appels** : un seul par affichage. Tous les produits concernés (catalogue, catégorie ou recherche) sont demandés en une fois (`limit=0`), réduits aux 7 champs d'une carte (`select`).
- **Performance** : 6,8 Ko compressés pour les 194 produits, soit moins de deux fois une page normale (3,9 Ko). Sans `select`, ce serait 47,5 Ko. Le tri reste fait par l'API.
- **Pagination** : filtrage puis découpage en pages de 12 dans l'application (`filterLocally`, `localPage`). Le total est exact (« 31 produits, page 1 sur 3 »), les liens de pagination ne changent pas.
- **Seulement si besoin** : sans prix, le catalogue reste paginé par l'API. Le même chemin sert à la recherche + catégorie, que l'API ne sait pas combiner.
- Prix comparés en centimes, bornes incluses, sur le prix affiché.

Alternatives écartées (enchaîner les pages de l'API, route serveur avec cache) et mesures dans [docs/filtre-prix.md](docs/filtre-prix.md).

### Fiche produit

`/produits/[id]` : galerie, marque, note, prix, stock (« Plus que X en stock » sous 5, bouton désactivé en rupture), garantie et livraison, ajout au panier. Vraie 404 (statut HTTP compris) pour un identifiant inexistant ou invalide, page d'erreur en français (`error.vue`). Choix détaillés dans [docs/fiche-produit.md](docs/fiche-produit.md).

### Avis clients

Logique pure dans `utils/reviews.ts` : `computeRatingDistribution` (pourcentages qui totalisent toujours 100 %, méthode du plus grand reste), `sortReviews` (plus récents d'abord par défaut, à note égale le plus récent d'abord, tableau d'origine non modifié), `filterReviews` (plusieurs notes, liste vide = tous), moyenne à une décimale sans division par zéro, tri et filtre dans l'URL (`?avis_tri=note_desc&avis_notes=4,5`, valeurs invalides ignorées). Jeu de 60 avis dans `tests/fixtures/reviews.json`.

Histogramme `<ProductReviewHistogram>` en SVG fait main : une barre par note, vrais boutons `aria-pressed` qui filtrent la liste, nombre et pourcentage écrits en texte. Sur la fiche, section « Avis clients » : moyenne, tri et filtre dans l'URL sans appel réseau ni défilement, dates en français, fonctionne sans JavaScript.

**Aucune adresse e-mail d'auteur dans le HTML** : retirée dès la réception sur la fiche, jamais demandée à l'API sur les listes et le comparateur (vérifié par `e2e/donnees-personnelles.spec.ts`). Choix, exemple chiffré et cas limites dans [docs/avis.md](docs/avis.md).

### Comparateur

`/comparer?ids=1,2,3` : jusqu'à 3 produits, URL source de vérité, lien partageable, identifiants invalides ou inexistants retirés par redirection (jamais d'erreur 500). Tableau accessible (`<table>`, en-têtes de lignes et de colonnes) : meilleure valeur signalée par un texte (« Meilleur prix »), option « Afficher uniquement les différences », défilement horizontal avec première colonne figée sur mobile. Détails dans [docs/comparateur.md](docs/comparateur.md).

Sélection : bouton « Comparer » (bascule `aria-pressed`) sur chaque carte et sur la fiche, 3 produits maximum, barre « Comparer (2/3) » visible pendant la navigation (masquée dans le tunnel de commande), cookie `compare` (identifiants uniquement, validé à la lecture). Détails dans [docs/comparateur-selection.md](docs/comparateur-selection.md).

### Produits vus récemment

Logique pure dans `utils/recentlyViewed.ts` : `pushRecentlyViewed` (produit visité en tête, sans doublon, 10 maximum) et `parseRecentlyViewedCookie` (cookie validé, ne lève jamais d'erreur). Affichage sur l'accueil et en bas de la fiche (sans le produit courant), bouton « Effacer l'historique », cookie `recently_viewed` (identifiants uniquement, 30 jours, lu dès le rendu serveur), produits chargés avec `getProductsByIds` et `select`. Détails dans [docs/vus-recemment.md](docs/vus-recemment.md).

### Moteur de promotions

Fonction pure `computeCart` dans `utils/promotions.ts`, montants en centimes entiers, couverture imposée à 90 %. Choix techniques détaillés (arrondi, ordre des règles, plafond, cas limites) dans [docs/promotions.md](docs/promotions.md).

### Panier

Store Pinia `cart` persisté dans un cookie (présent dès le rendu serveur, moins de 4 Ko), limite de stock expliquée à l'utilisateur, récapitulatif calculé par `computeCart`. Avec un meuble dans le panier, la livraison payante est expliquée (mobilier exclu de la livraison offerte). Détails dans [docs/panier.md](docs/panier.md).

### Authentification

Connexion DummyJSON, jetons en cookies, utilisateur chargé côté serveur (pas de flash de l'état déconnecté). Point d'entrée unique pour les composants : `useAuthStore()` (setup store), dont le nom de la dernière connexion est persisté et pré-remplit `/connexion`. Choix dans [docs/authentification.md](docs/authentification.md) et [docs/store-auth.md](docs/store-auth.md).

Les appels authentifiés passent par `$authFetch` : sur une 401, le jeton est rafraîchi une seule fois (single-flight) même si plusieurs requêtes échouent en même temps, puis elles sont rejouées. Détails dans [docs/refresh-token.md](docs/refresh-token.md).

`/compte` et `/commande` sont protégées par le middleware `auth` : un visiteur déconnecté est redirigé vers `/connexion?redirect=…`, puis ramené sur la page demandée. « Se déconnecter » supprime les cookies et l'utilisateur du store, puis renvoie à l'accueil. Détails dans [docs/pages-privees.md](docs/pages-privees.md).

### Fusion du panier à la connexion

`mergeCarts` (`utils/cartMerge.ts`) fusionne le panier invité et celui du compte (`GET /carts/user/{id}`) : plus grande des deux quantités (jamais leur somme), plafonnée au stock, produit en rupture retiré, ordre stable (invité d'abord), 30 lignes au plus. Le résultat est annoncé (`aria-live`) après la redirection : « 2 articles de votre compte ont été ajoutés à votre panier ». En cas d'erreur réseau, le panier invité est gardé tel quel et la connexion réussit. Exemple chiffré et alternatives rejetées dans [docs/fusion-panier.md](docs/fusion-panier.md).

### Tunnel de commande

Tunnel en 5 étapes, chacune avec son titre (« Étape 3 sur 5 – Coordonnées – ChampaShop »), un indicateur `<nav>` / `<ol>` avec `aria-current="step"` et le focus sur le `<h1>` à chaque changement d'étape :

1. **Panier** (`/panier`) : récapitulatif du moteur de promotions, quantités ;
2. **Connexion** (`/connexion?redirect=/commande`), si invité : DummyJSON exige un `userId` ;
3. **Coordonnées** (`/commande`) : pré-remplies depuis `/auth/me`, validées avec **Zod**, récapitulatif d'erreurs focalisé dont chaque erreur est un lien vers son champ ;
4. **Livraison et paiement** (`/commande?etape=livraison`) : livraison au tarif du moteur, paiement fictif « Carte » ou « Virement » **sans aucun numéro** ;
5. **Confirmation** (`/commande/confirmation?numero=…`) : commande envoyée par `POST /carts/add`, panier vidé.

Une étape pas encore permise par l'URL renvoie à la plus avancée autorisée. « Retour » et le bouton précédent gardent la saisie (store non persisté). Le montant payé est celui de notre moteur de promotions, pas celui de DummyJSON. Choix et cas limites dans [docs/commande.md](docs/commande.md).

### Design

Socle visuel dans `assets/css/main.css` : couleurs, typographie, espacements et arrondis en variables CSS ; un test interdit les couleurs écrites en dur dans les composants. Contrastes vérifiés (AA), mobile 375 px sans débordement, mouvement réduit respecté. Choix et contrastes calculés dans [docs/design.md](docs/design.md).

### Accessibilité

- Tunnel d'achat complet testé **au clavier seul** (`e2e/tunnel-clavier.spec.ts`), de l'accueil jusqu'au paiement et à la confirmation : le test échoue si un élément n'est pas atteignable par tabulation.
- Lighthouse accessibilité (mobile) à **100** sur l'accueil, le catalogue, la fiche avec ses avis, le comparateur, le compte et **chaque étape du tunnel** ([rapports](docs/lighthouse/)), vérifié en CI avec un seuil bloquant à 95.
- axe-core (WCAG 2.1 AA, zéro violation) sur chaque page en CI.
- Test au lecteur d'écran NVDA : protocole et résultats dans [docs/accessibilite.md](docs/accessibilite.md).

### Tests

| Niveau                   | Où                       | Quoi                                                                                            |
| ------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------- |
| Fonctions pures          | `tests/unit/`            | Promotions, prix, URL, avis, fusion, tunnel (Zod, étapes), client API avec un faux transport    |
| Stores et composants     | `tests/nuxt/`            | Panier, authentification, tunnel, fusion, histogramme, indicateur d'étapes                      |
| Parcours de bout en bout | `e2e/`                   | Chaque fonctionnalité : souris, clavier, bouton retour, URL invalide, sans JavaScript, axe-core |
| Accessibilité mobile     | `scripts/lighthouse.mjs` | Lighthouse sur chaque page et chaque étape du tunnel                                            |

Parcours du sujet invité → connexion → fusion → commande : `e2e/checkout.spec.ts`, expliqué dans [docs/tests-checkout.md](docs/tests-checkout.md) (le sujet écrit `tests/e2e/`, le dossier du projet est `e2e/`). Conventions dans [docs/tests-e2e.md](docs/tests-e2e.md).

## Conventions Git (GitFlow)

| Branche               | Créée depuis | Mergée dans        | Règle                                                          |
| --------------------- | ------------ | ------------------ | -------------------------------------------------------------- |
| `main`                | —            | —                  | Production. Merge uniquement depuis `release/*` ou `hotfix/*`  |
| `develop`             | `main`       | —                  | Intégration. Merge uniquement par PR approuvée                 |
| `feature/<n°>-<desc>` | `develop`    | `develop`          | Une issue = une branche = une PR. Ex. `feature/14-filtres-url` |
| `release/vX.Y.Z`      | `develop`    | `main` + `develop` | Gel des fonctionnalités, version, CHANGELOG, tag annoté        |
| `hotfix/<desc>`       | `main`       | `main` + `develop` | Correction urgente, incrémente le patch                        |

Règles :

1. Chaque fonctionnalité a une issue GitHub assignée à **un seul** membre, avec des critères d'acceptation.
2. Commits au format [Conventional Commits](https://www.conventionalcommits.org/fr/) : `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
3. La PR vers `develop` référence l'issue (`Closes #14`), remplit le template et passe la CI.
4. Au moins une review approuvée d'un coéquipier, avec des commentaires argumentés.
5. Merge avec « Create a merge commit » (équivalent `--no-ff`) par un seul membre (Rafael), qui choisit l'ordre des merges ; branche supprimée après merge.
6. `main` et `develop` sont protégées : PR obligatoire, 1 approbation, CI verte, pas de force-push.

Versions publiées : v0.1.0 (semaine 1), v0.2.0 (semaine 2), v1.0.0 (semaine 3). Le guide pas à pas (commandes de chaque étape, release, hotfix) est dans [CLAUDE.md](CLAUDE.md).

## Répartition des rôles

| Membre                   | Rôle sur le projet                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Rafael (`Rteix05`)       | Mise en place, logique métier, authentification, comparateur, tunnel de commande, accessibilité, merges    |
| Radouan (`rdn244`)       | Client API, catalogue, recherche, filtre prix, tableau comparatif, fusion du panier, tests de bout en bout |
| Marwan (`Marwan550-mmi`) | Fiche produit, panier, pages privées, sélection du comparateur, vus récemment, avis produits               |

### Semaine 1 : socle, catalogue, panier, authentification (v0.1.0)

| Membre  | Issues                                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rafael  | #13 finalisation du setup, #4 filtres et URL source de vérité, #7 moteur de promotions, #10 connexion et utilisateur SSR, #12 refresh token single-flight |
| Radouan | #1 types DummyJSON et client API, #2 catalogue paginé, #3 recherche avec debounce, #5 filtre prix min / max                                               |
| Marwan  | #6 fiche produit, #8 store panier et cookie, #9 page panier et code promo, #11 middleware auth, compte et déconnexion                                     |

### Semaine 2 : comparateur, produits vus récemment (v0.2.0)

| Membre  | Issues                                                                                                                |
| ------- | --------------------------------------------------------------------------------------------------------------------- |
| Rafael  | #44 logique pure du comparateur, #47 page `/comparer` (URL source de vérité), #52 organisation de la semaine          |
| Radouan | #45 client API (plusieurs produits par identifiants), #48 tableau comparatif accessible et mobile, #51 release v0.2.0 |
| Marwan  | #46 sélection du comparateur (cookie, bouton, barre), #49 logique pure des vus récemment, #50 produits vus récemment  |

### Semaine 3 : avis produits, tunnel de commande, fusion du panier (v1.0.0)

| Membre  | Issues                                                                                                                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rafael  | #76 organisation de la semaine, #80 logique du tunnel (Zod), #81 tunnel en 5 étapes, #85 rapports Lighthouse et compte rendu NVDA, #100 e-mails des avis hors du HTML, #86 release v1.0.0 |
| Radouan | #82 logique pure de la fusion (`mergeCarts`), #83 fusion à la connexion, #84 parcours Playwright invité → connexion → fusion → commande                                                   |
| Marwan  | #77 logique pure des avis et jeu de test, #78 histogramme SVG des notes, #79 section « Avis clients » de la fiche produit, #90 livraison payante expliquée avec un meuble                 |

## Usage de l'IA

Chaque membre tient un journal : ce qui a été demandé à l'IA, et ce qui a été gardé, modifié ou rejeté, avec la raison.

- [Rafael](docs/ai-usage/rafael.md)
- [Radouan](docs/ai-usage/radouan.md)
- [Marwan](docs/ai-usage/marwan.md)

Modèle : [docs/ai-usage/\_modele.md](docs/ai-usage/_modele.md). Les consignes données aux outils d'IA (règles de code, GitFlow, tests) sont dans [CLAUDE.md](CLAUDE.md), le même document que pour l'équipe.
