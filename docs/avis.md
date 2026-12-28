# Avis clients : choix techniques

Issue #77 (logique pure et jeu de données, sections 1 à 8), #78 (histogramme, section 9) et #79 (section « Avis clients » de la fiche produit, section 10).

Fichiers : `utils/reviews.ts`, `types/reviews.ts`, `tests/unit/reviews.spec.ts`, `tests/fixtures/reviews.json`, `components/product/ReviewHistogram.vue`, `tests/nuxt/ReviewHistogram.spec.ts`, `components/product/ProductReviews.vue`, `pages/produits/[id].vue`, `e2e/avis.spec.ts`.

## 1. Les fonctions

Signatures imposées par le sujet :

```ts
type ReviewSort = 'date_desc' | 'date_asc' | 'note_desc' | 'note_asc'
computeRatingDistribution(reviews: Review[]): Record<1 | 2 | 3 | 4 | 5, { count: number; percent: number }>
sortReviews(reviews: Review[], sort: ReviewSort): Review[]
filterReviews(reviews: Review[], ratings: number[]): Review[]
```

En plus :

| Fonction                          | Rôle                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `averageRating(reviews)`          | Moyenne à une décimale, `null` sans avis                                        |
| `parseReviewQuery(query)`         | `route.query` → `{ sort, ratings }`, toujours valide                            |
| `toReviewQuery(filters)`          | L'inverse, valeurs par défaut omises                                            |
| `withReviewQuery(query, filters)` | Query complète de la fiche : autres paramètres gardés, anciens `avis_*` retirés |
| `toggleRating(ratings, rating)`   | Coche ou décoche une note (bouton de l'histogramme, #78)                        |

Fonctions pures (sans Vue ni Pinia), testées en environnement Node. Même découpage que `utils/catalogQuery.ts` : la page n'aura qu'à lire l'URL, appeler ces fonctions et afficher le résultat.

**Génériques sur `{ rating, date }`.** Les fonctions acceptent tout objet qui a une note et une date (`RatedReview`), et renvoient le même type. Appelées avec des `Review[]`, elles ont exactement la signature du sujet (`Review` est le type par défaut). Mais #79 doit retirer l'adresse e-mail des auteurs **avant** qu'elle arrive au composant (RGPD) : avec une signature figée sur `Review`, il faudrait garder `reviewerEmail` jusqu'au tri. Rejeté : un type sans e-mail que l'on dupliquerait pour chaque fonction.

## 2. Pourcentages qui totalisent 100 % : méthode du plus grand reste

Arrondir chaque pourcentage séparément donne souvent 99 % ou 101 %, ce qui se voit dans un histogramme qui affiche les valeurs.

**Exemple chiffré** (testé) : 6 avis, une fois chaque note de 5 à 2 et deux fois la note 1.

| Note | Avis | Exact   | `Math.round` | Partie entière | Reste | Plus grand reste |
| ---- | ---- | ------- | ------------ | -------------- | ----- | ---------------- |
| 5    | 1    | 16,67 % | 17           | 16             | 0,67  | **17** (+1)      |
| 4    | 1    | 16,67 % | 17           | 16             | 0,67  | **17** (+1)      |
| 3    | 1    | 16,67 % | 17           | 16             | 0,67  | **17** (+1)      |
| 2    | 1    | 16,67 % | 17           | 16             | 0,67  | 16               |
| 1    | 2    | 33,33 % | 33           | 33             | 0,33  | 33               |
|      | 6    |         | **101**      | 97             |       | **100**          |

1. On prend la partie entière de chaque pourcentage : 97.
2. Il manque 100 − 97 = 3 points : on les donne un par un aux plus grands restes.
3. Restes égaux (ici quatre fois 0,67) : la note la plus haute d'abord. Choix arbitraire mais déterministe : le même jeu d'avis donne toujours le même histogramme.

Autre cas réel : chez DummyJSON, chaque produit a 3 avis. Trois notes différentes donnent 33,33 % chacune : `Math.round` affiche 99 %, la méthode donne 34 + 33 + 33.

**Calcul en entiers.** Le reste est `count × 100 mod total` plutôt que la partie décimale d'un flottant : `0.1 + 0.2` ne vient jamais fausser la comparaison de deux restes.

**Garantie testée** : pour les 16 807 répartitions de 0 à 6 avis par note, la somme vaut 100 et chaque pourcentage reste à moins d'un point de sa valeur exacte.

Alternatives rejetées :

- `Math.round` partout : 99 ou 101 % (exemple ci-dessus).
- Corriger l'écart sur la plus grande barre : peut la décaler de plusieurs points, alors que le plus grand reste ne s'écarte jamais de plus d'un point de la valeur exacte.
- Afficher des décimales (16,7 %) : la somme peut encore faire 100,1 %, et c'est moins lisible.

**Aucun avis** : comptes et pourcentages à 0 (somme 0, pas 100). Aucune division n'a lieu, donc jamais de `NaN`. Une note hors de 1 à 5, ou non entière, n'est pas comptée (DummyJSON n'en renvoie pas, mais le type dit seulement `number`).

## 3. Moyenne

`averageRating` renvoie la moyenne à une décimale : notes 3, 4 et 4 → 11 / 3 = 3,67 → **3.7**. L'affichage en français (« 3,7 ») est fait par `formatRating` (`utils/product.ts`), déjà utilisé sur les cartes.

- **Aucun avis : `null`**, pas 0. La page affiche « Aucun avis » : un 0 sur 5 passerait pour une très mauvaise note.
- **Un seul arrondi** : `Math.round(somme × 10 / n) / 10`. Calculer d'abord la moyenne puis multiplier par 10 introduit des erreurs de flottant sur certaines valeurs.
- **Calculée sur les avis, pas lue dans `product.rating`.** DummyJSON renvoie une note globale qui ne correspond pas à ses avis : produit 1, avis 3, 4 et 5 (moyenne 4), `rating` 2.56. Avec la note de l'API, la moyenne affichée contredirait l'histogramme juste à côté.

## 4. Tri

- Par défaut, **les plus récents d'abord** (`date_desc`) : c'est ce qu'on attend en ouvrant une fiche.
- **À note égale, le plus récent d'abord**, pour `note_desc` comme pour `note_asc` : parmi les avis 5 étoiles, le plus récent est le plus utile.
- **Égalité complète (même note, même date) : l'ordre de l'API est gardé.** `Array.prototype.sort` est stable depuis ES2019. Ce cas n'est pas théorique : chez DummyJSON, les 3 avis d'un produit ont exactement la même date (`2025-04-30T09:41:02.053Z`, vérifié sur les 194 produits avec `curl`). Sans tri stable, l'ordre pourrait changer entre le rendu serveur et le navigateur.
- **Le tableau reçu n'est jamais modifié** : `sort` trie sur place, on trie donc une copie (`[...reviews]`). Le tableau vient de la réponse de l'API, partagée avec le reste de la page ; le trier sur place changerait aussi l'ordre ailleurs. Testé pour les 4 tris.
- **Date illisible** : considérée comme la plus ancienne, jamais d'erreur.

## 5. Filtre

- Plusieurs notes à la fois : `[4, 5]` garde les avis 4 et 5 étoiles.
- **Liste vide → tous les avis** : aucune note cochée veut dire « pas de filtre », pas « rien ». Le résultat est toujours un nouveau tableau.
- L'ordre reçu est gardé : on peut filtrer avant ou après le tri.
- Aucun avis pour ces notes : liste vide, la page affichera un message explicite (#79).

## 6. URL : `avis_tri` et `avis_notes`

Exemple du sujet : `/produits/1?avis_tri=note_desc&avis_notes=4,5`.

| URL                         | Résultat                  | Pourquoi                                             |
| --------------------------- | ------------------------- | ---------------------------------------------------- |
| (rien)                      | `date_desc`, aucun filtre | Valeurs par défaut                                   |
| `avis_tri=prix`             | `date_desc`               | Tri inconnu : ignoré                                 |
| `avis_notes=4,abc,9`        | `[4]`                     | Chaque valeur invalide est ignorée seule             |
| `avis_notes=4&avis_notes=5` | `[5, 4]`                  | Cases à cocher d'un formulaire sans JavaScript (#79) |
| `avis_notes=2,2,1`          | `[2, 1]`                  | Sans doublon                                         |
| `avis_notes=4.5,1e0,0`      | `[]`                      | Seuls les chiffres 1 à 5 sont acceptés               |

- **Jamais d'erreur** : l'URL vient de l'utilisateur, chaque valeur est `unknown` et validée, comme dans `utils/catalogQuery.ts`.
- **Une vue = une URL** : `toReviewQuery` omet les valeurs par défaut et écrit les notes de 5 à 1. `4,5` et `5,4` donnent la même URL `5,4` : un lien partagé est stable et la fiche n'a pas de doublons pour les moteurs de recherche.
- **`withReviewQuery`** garde les autres paramètres de la fiche et retire les anciens `avis_*` : sans ça, décocher la dernière note laisserait `avis_notes` dans l'URL.
- Noms en français avec le préfixe `avis_` : ils ne peuvent pas entrer en conflit avec un autre paramètre de la fiche.

## 7. Jeu de données : `tests/fixtures/reviews.json`

60 avis au format DummyJSON, générés une fois par un script déterministe puis relus :

| Ce qui est couvert | Dans le fichier                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------- |
| Toutes les notes   | 21 × 5, 17 × 4, 9 × 3, 7 × 2, 6 × 1 : répartition inégale, pourcentages non entiers (28,33 %) |
| Dates égales       | 12 avis à la même milliseconde, comme chez DummyJSON                                          |
| Dates proches      | 8 avis à 1 ms d'écart                                                                         |
| Dates éloignées    | Les autres, à plusieurs jours et heures d'écart                                               |
| Commentaires longs | 5 commentaires de plus de 600 caractères (affichage, retour à la ligne)                       |
| Accents            | Noms et commentaires en français (`Chloé`, `Aïcha`)                                           |

Les adresses e-mail sont en `@x.dummyjson.com`, comme celles de l'API : #79 pourra vérifier qu'aucune n'apparaît dans le HTML.

Résultats attendus sur ce jeu : répartition 35 / 28 / 15 / 12 / 10 %, moyenne 220 / 60 = 3,67 → 3.7, 38 avis pour le filtre `[4, 5]`.

## 8. Stratégie de tests

`tests/unit/reviews.spec.ts`, 64 tests, couverture de 100 % des lignes et des branches de `utils/reviews.ts` :

- le jeu de données lui-même (50 avis minimum, toutes les notes, dates égales, commentaires longs) ;
- répartition : jeu de données, 3 avis de DummyJSON (34 / 33 / 33), le cas à 101 % de la section 2, les 16 807 répartitions, une seule note, aucun avis, notes invalides, avis sans e-mail ;
- moyenne : jeu de données, cas arrondis, aucun avis, notes invalides ;
- tri : les 4 options, départage à note égale, dates à 1 ms, égalité complète (ordre gardé), date illisible, tableau d'origine non modifié ;
- filtre : une note, plusieurs notes, liste vide, aucun résultat, ordre gardé ;
- URL : exemple du sujet, valeurs invalides une par une, paramètre répété, types inattendus, aller-retour `parse(to(x)) = x`, autres paramètres gardés.

## 9. Histogramme : `<ProductReviewHistogram>` (#78)

`components/product/ReviewHistogram.vue`, nommé `<ProductReviewHistogram>` par Nuxt (préfixe du dossier, comme `<ProductRecentlyViewed>`).

```vue
<ProductReviewHistogram
  :distribution="computeRatingDistribution(reviews)"
  :selected="filters.ratings"
  @toggle="(rating) => apply({ ...filters, ratings: toggleRating(filters.ratings, rating) })"
/>
```

**Composant à props, sans état.** Il reçoit la répartition déjà calculée et les notes cochées, et il émet `toggle` avec la note. C'est la page (#79) qui décide : elle applique `toggleRating` et écrit l'URL. Une seule source de vérité, l'URL ; le composant se teste sans routeur ni API.

### SVG fait main

- **Aucune librairie de graphique** : 5 barres horizontales, c'est deux `<rect>` par barre (le fond et la partie remplie). Une librairie ajouterait des dizaines de Ko de JavaScript pour ça.
- **`viewBox="0 0 100 10"`** : la largeur de la barre en unités SVG est directement le pourcentage (35 % → `width="35"`), sans calcul. Pas d'attribut `width` ou `height` en pixels : la largeur vient du CSS (`width: 100%`), la hauteur de `0.875rem`. `preserveAspectRatio="none"` étire le dessin sur toute la largeur disponible ; `vector-effect: non-scaling-stroke` garde un contour fin malgré l'étirement.
- **Un SVG par barre plutôt qu'un seul pour les 5** : chaque barre est dans son bouton, la grille CSS aligne libellé, barre et valeur, et passe la barre sous le texte sous 30rem (480 px). Avec un seul SVG, il faudrait des `<foreignObject>` ou des boutons superposés en position absolue, fragiles au zoom.
- Les pourcentages viennent de `computeRatingDistribution` : ils totalisent 100, les barres et les textes concordent (section 2).

### Accessibilité

- **De vrais `<button type="button">`** avec `aria-pressed` : clavier (Tab, Entrée, Espace), focus et annonce « bouton bascule, enfoncé » fournis par le navigateur. Rejeté : un `@click` sur un `<rect>`, inaccessible au clavier et aux lecteurs d'écran.
- **Équivalent textuel : la liste elle-même.** Le nombre et le pourcentage sont écrits dans chaque bouton ; le SVG est décoratif (`aria-hidden="true"`, `focusable="false"`). Un lecteur d'écran entend « 5 étoiles : 21 avis (35 %), bouton bascule, non enfoncé ». Rejeté : `role="img"` avec `<desc>`, qui doublerait l'information et ne serait pas cliquable.
- **Séparateur masqué** : le test de composant a montré que le nom accessible était « 5 étoiles21 avis » (deux `<span>` collés). Un `:` masqué visuellement (`visually-hidden`) le corrige.
- **Groupe nommé** : `role="group"` relié au titre visible « Répartition des notes » par `aria-labelledby`, avec un identifiant `useId()` (pas de doublon d'`id` si deux histogrammes sont sur la même page).
- **Coché sans dépendre de la couleur** : coche ✓, texte en gras et bordure, en plus du fond vert.
- **Focus visible** : contour bleu de 3 px (`--color-focus`), comme le reste du site. Hauteur minimale de 44 px (`--touch-target`).
- **Barre à 0 avis : bouton gardé actif.** Le désactiver le retirerait de la tabulation, et une note cochée par l'URL (`?avis_notes=1`) ne pourrait plus être décochée. La page affiche « Aucun avis » (#79).

### Thème clair et sombre

Le site n'a pas de thème sombre (`docs/design.md` : non demandé par #68). L'histogramme n'utilise que des variables du socle (`--color-primary`, `--color-surface-muted`, `--color-text`…), jamais une couleur en dur (vérifié par `designTokens.spec.ts`) : un thème sombre qui redéfinit ces variables s'applique sans toucher au composant. Vérifié sur une page de test avec une palette sombre (fond `#0f1a14`, barres `#4ade80`) : lisible, et zéro violation axe-core (contrastes WCAG AA) en clair comme en sombre, à 1024 et 375 px.

En contraste élevé Windows (`forced-colors: active`), les couleurs du système (`Canvas`, `CanvasText`, `Highlight`) remplacent celles du socle : sans ça, le navigateur peut rendre le fond et la barre de la même couleur.

### Tests

`tests/nuxt/ReviewHistogram.spec.ts` (10 tests, environnement Nuxt, avec le jeu de 60 avis) : 5 boutons de 5 à 1 et nom accessible complet, largeur de chaque barre égale au pourcentage, SVG sans dimension en pixels et masqué, aucun `<rect>` hors d'un bouton, `aria-pressed` et coche selon `selected`, `toggle` émis avec la bonne note, mise à jour quand les props changent, groupe nommé par son titre, aucun avis (barres à 0, pas de `NaN`).

Vérification à la main sur une page temporaire (non commitée) : clavier (Entrée et Espace), pas de débordement à 375 px, axe-core en clair et en sombre. Le parcours Playwright et le contrôle axe de la vraie fiche produit arrivent avec #79, quand l'histogramme y est branché.

## 10. Section « Avis clients » sur la fiche (#79)

`<ProductReviews>` en bas de `/produits/[id]`, après les informations du produit : note moyenne, nombre d'avis, tri, histogramme qui filtre, liste.

### Adresses e-mail : retirées avant d'arriver au composant (RGPD)

DummyJSON renvoie `reviewerEmail` pour chaque avis. On ne l'affiche pas, mais **ne pas l'afficher ne suffit pas** : le produit chargé par `useAsyncData` est copié tel quel dans le payload envoyé au navigateur (`<script id="__NUXT_DATA__">`), donc dans le HTML.

- `useAsyncData(…, { transform: withPublicReviews })` : le `transform` s'exécute sur le serveur, avant la mise en payload. Les adresses ne sont ni dans le HTML, ni dans le payload, ni dans les props du composant.
- Le type le garantit : le produit de la page est un `PublicProduct` (avis `PublicReview`, sans `reviewerEmail`). Écrire `review.reviewerEmail` dans le composant serait une erreur de compilation.
- `toPublicReview` recopie les champs **gardés** (note, commentaire, date, nom) plutôt que de supprimer `reviewerEmail` : si l'API ajoute un jour un champ personnel, il ne passera pas.
- Vérifié dans le HTML rendu par le serveur : `e2e/avis.spec.ts` récupère la page sans navigateur et vérifie qu'aucune adresse (`x@y.z`) n'y figure, alors que les noms des auteurs y sont.

Constaté en vérifiant, hors de cette issue : l'accueil, `/produits` et `/comparer` chargent des produits complets, donc leurs avis, et ces adresses sont dans leur HTML (21, 30 et 5 adresses mesurées). À corriger dans une issue dédiée (même `transform`, ou `select` sans `reviews`).

### Tri et filtre sans appel réseau, sans remonter la page

- Les avis arrivent avec le produit (`GET /products/{id}`) : tri, filtre, répartition et moyenne sont calculés dans le navigateur par les fonctions de #77, sur ce tableau. Aucun appel.
- **La clé de page était `route.fullPath`** (pour repartir de zéro en passant d'un produit à l'autre). Avec elle, changer `?avis_tri=` créait une nouvelle instance de page : produit rechargé, page reconstruite. La clé est maintenant `route.path` : `/produits/1` → `/produits/2` recrée toujours la page, mais `/produits/2?avis_tri=…` garde la même.
- Même chemin, query différente : le `scrollBehavior` de Nuxt ne fait pas défiler. Le fragment éventuel (`#avis`) est gardé dans la navigation : le retirer ferait remonter la page en haut (Nuxt revient en haut quand un fragment disparaît).
- Vérifié par Playwright : aucune requête vers l'API ni de `_payload` pendant le tri, et la position de défilement ne bouge pas de plus de 5 px.

### L'URL, seule source de vérité

- Tri et filtre sont lus dans `route.query` (`parseReviewQuery`) à chaque rendu, jamais copiés dans un `ref` : lien partagé, rechargement et bouton retour donnent toujours la même vue.
- Chaque changement ajoute une entrée d'historique (`navigateTo` sans `replace`) : le bouton retour revient au filtre précédent (testé sur deux retours).
- Les autres paramètres de la fiche sont gardés (`withReviewQuery`), y compris par « Réinitialiser ».
- URL invalide ou non canonique (`avis_tri=prix`, `avis_notes=4,5`, `avis_notes=`, clés inversées) : redirection (302) vers l'URL canonique, avant même de charger le produit, comme le catalogue. `isCanonicalReviewQuery` compare aussi l'ordre des clés. Un test vérifie qu'une URL redirigée est canonique (pas de boucle).

### Sans JavaScript

Toute la section est un `<form method="get">` dont l'action revient sur la section (`/produits/2#avis`) :

| Élément                 | Sans JavaScript                                                                                  | Avec JavaScript                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Menu de tri             | Choisir, puis « Appliquer »                                                                      | Appliqué dès le choix, bouton « Appliquer » retiré |
| Barres de l'histogramme | Boutons d'envoi `name="avis_notes"` qui portent la sélection basculée (`5,4`), calculée au rendu | `toggle` émis, envoi annulé                        |
| « Réinitialiser »       | Lien vers la fiche sans `avis_*`                                                                 | Même lien, navigation sans rechargement            |

- Un bouton d'envoi ne transmet son nom et sa valeur que s'il est celui qui est cliqué. « Appliquer » porte donc les notes en cours (`avis_notes=5,4`) et chaque barre porte la sélection qu'elle produit : jamais deux `avis_notes` dans la même requête.
- Le menu de tri est placé **avant** l'histogramme : le navigateur envoie les champs dans l'ordre du document, donc `avis_tri` puis `avis_notes`, l'ordre de `toReviewQuery`. Placé après (première version), chaque clic sur une barre donnait une deuxième URL pour la même vue ; le test Playwright sans JavaScript l'a montré.
- Le formulaire encode la virgule (`avis_notes=5%2C4`) : même valeur une fois décodée, aucune redirection nécessaire.
- Rejetées : des cases à cocher en plus de l'histogramme (deux contrôles pour le même filtre), et un `<noscript>` (le bouton « Appliquer » est retiré par `onMounted`, le HTML serveur et la première hydratation restent identiques).

**Tri appliqué dès le choix, alors que le catalogue attend « Appliquer ».** Dans le catalogue, changer le tri charge une autre page de résultats depuis l'API ; le faire à chaque flèche du clavier serait lent et déroutant (WCAG 3.2.2). Ici, rien n'est chargé et le focus reste sur le menu : seul l'ordre de la liste change, ce qui n'est pas un changement de contexte au sens de WCAG.

### Affichage

- **Moyenne à une décimale** : « 3,3 sur 5 » (`formatAverage`, toujours une décimale : 4 → « 4,0 »), suivie de « moyenne de 3 avis ». Calculée sur les avis (section 3) : elle peut différer de la note affichée en haut de la fiche, qui est `product.rating` de DummyJSON (même valeur que sur les cartes du catalogue et que pour le tri par note). Les deux libellés le disent : « Note » en haut, « moyenne de 3 avis » ici.
- **Dates** : `Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })` → « 30 avril 2025 », dans un `<time datetime="2025-04-30T09:41:02.053Z">`. Fuseau fixe : sans lui, le serveur (UTC) et le navigateur pourraient écrire deux jours différents pour un avis posté vers minuit, et l'hydratation échouerait. Testé avec 23 h 30 UTC le 31 décembre → « 1 janvier 2025 ».
- **Étoiles** décoratives (`aria-hidden`), note écrite pour les lecteurs d'écran (« Note : 4 sur 5 »).
- **Nombre d'avis annoncé** (`aria-live="polite"`) : « 2 avis affichés sur 3 » après un filtre. `aria-live` seul, sans `role="status"` : la fiche a déjà sa zone `role="status"` (ajout au panier).
- **Filtre sans résultat** : « Aucun avis avec 3 étoiles. » (`ratingsLabel` : « 1 étoile », « 4 ou 5 étoiles », « 1, 2 ou 3 étoiles ») et un lien « Voir tous les avis ».
- **Produit sans avis** : « Aucun avis pour ce produit pour le moment. », sans histogramme ni tri.
- Clé de liste : index de l'avis dans la réponse de l'API (DummyJSON n'a pas d'identifiant d'avis, et le produit 1 a deux avis du même auteur à la même date). Les fonctions de tri et de filtre étant génériques (section 1), elles gardent ce champ `index`.
- Commentaires longs : `overflow-wrap: anywhere`, aucun débordement à 375 px (vérifié).

### Tests

- `tests/unit/reviews.spec.ts` : `isCanonicalReviewQuery` (10 cas et l'absence de boucle), `toPublicReview` et `withPublicReviews` (aucun `@` dans le JSON, produit reçu non modifié), dates (fuseau de Paris, date illisible), moyenne, `ratingsLabel`.
- `tests/nuxt/ReviewHistogram.spec.ts` : mode formulaire (boutons d'envoi, valeur basculée, envoi annulé avec JavaScript).
- `e2e/avis.spec.ts` (12 parcours, produit 2 : avis 5, 4 et 1 étoiles) : moyenne, histogramme et dates ; tri sans appel réseau ni défilement ; filtre au clavier par l'histogramme (Entrée, Espace, décocher) ; filtre sans résultat ; « Réinitialiser » qui garde les autres paramètres ; bouton retour ; lien partagé ; URL invalide ; aucune adresse dans le HTML ; sans JavaScript (tri, filtre par les barres, réinitialisation).
- `e2e/accessibilite.spec.ts` : fiche avec tri et filtre actifs, et avec un filtre sans résultat (axe-core, WCAG 2.1 AA).
