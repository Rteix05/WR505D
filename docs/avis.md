# Avis clients : choix techniques

Issue #77 (logique pure et jeu de données). L'histogramme (#78) et la section de la fiche produit (#79) s'appuient dessus.

Fichiers : `utils/reviews.ts`, `types/reviews.ts`, `tests/unit/reviews.spec.ts`, `tests/fixtures/reviews.json`.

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
