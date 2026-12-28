# Accessibilité : tunnel d'achat au clavier et audit Lighthouse (#58)

Barème : « Lighthouse accessibilité ≥ 95 sur les pages listées ; parcours clavier du tunnel sans blocage ». Chaque page avait déjà ses tests (axe-core, clavier page par page). Il manquait deux choses : le tunnel **en entier** au clavier seul, et l'audit Lighthouse lui-même.

## 1. Le parcours clavier (`e2e/tunnel-clavier.spec.ts`)

Accueil → « Produits » → tri « Prix décroissant » → « Appliquer » → premier produit → « Ajouter au panier » → « Voir le panier » → « + » (quantité 1 → 2) → code promo `troyes10` + Entrée → récapitulatif (-10,00 €, livraison offerte).

- **Aucun clic, même simulé** : seulement Tab, Entrée, les flèches et la saisie. `locator.click()` ou `focus()` atteindraient un élément que la tabulation ne peut pas atteindre, et le test ne prouverait plus rien.
- **`tabTo(page, cible)`** appuie sur Tab jusqu'à ce que la cible ait le focus, 60 fois au plus. Au-delà, le test échoue et affiche l'élément qui a le focus. Les deux défauts possibles sont ainsi détectés : un élément inatteignable (`tabindex="-1"`, `div` cliquable) et un ordre de tabulation aberrant (60 touches pour un bouton, c'est un blocage pour un utilisateur).
- **Tri aux flèches** : sur un `<select>` fermé, ArrowDown change la valeur sans ouvrir la liste. Le test vérifie que l'URL ne change **pas** avant « Appliquer » : sinon chaque flèche rechargerait le catalogue (WCAG 3.2.2, choix expliqué dans `docs/catalogue-url.md`).
- **Annonces vérifiées** : la confirmation « a été ajouté au panier » est lue dans un `role="status"`, ce qu'entend un lecteur d'écran.
- **Hydratation attendue** avant chaque touche, comme dans `comparer.spec.ts` : le HTML du serveur s'affiche avant que les boutons réagissent.
- **Étape 10** : axe-core (WCAG 2.1 AA) sur le panier **rempli**, avec la remise affichée. C'est le seul endroit où cet état est contrôlé ; le tableau `PAGES` de `accessibilite.spec.ts` contrôle désormais aussi `/panier` vide.

Résultat : le parcours passe sans aucun blocage (aucune correction de l'application nécessaire).

## 2. Audit Lighthouse

Lighthouse 13.5.0, catégorie accessibilité, sur le build de production (`node .output/server/index.mjs`), le 16/10/2026, **refait après le merge du design (#71)** : mêmes scores. Panier rempli (2 produits, code `TROYES10`), sélection du comparateur remplie et utilisateur `emilys` connecté, pour auditer les pages dans leur état le plus chargé. `/connexion` est auditée déconnectée (connecté, elle redirige vers l'accueil).

| Page          | URL                   | Score |
| ------------- | --------------------- | ----- |
| Accueil       | `/`                   | 100   |
| Catalogue     | `/produits`           | 100   |
| Fiche produit | `/produits/1`         | 100   |
| Panier        | `/panier`             | 100   |
| Connexion     | `/connexion`          | 100   |
| Mon compte    | `/compte`             | 100   |
| Comparateur   | `/comparer?ids=1,2,3` | 100   |

Les rapports HTML sont dans [`docs/lighthouse/`](lighthouse/) (un fichier par page, à ouvrir dans un navigateur), comme l'issue le demande. Ils datent de ce build : à refaire avant une release si l'affichage change (même commande, onglet Lighthouse des DevTools). Suite à la review de #69 (Marwan), ils sont commités plutôt que seulement joints à la PR.

**Pourquoi 100 sans correction** : Lighthouse utilise axe-core, déjà lancé en CI sur chaque page depuis la semaine 1 (`accessibilite.spec.ts`). Les défauts qu'il détecte (contraste, labels, noms accessibles, titres) étaient donc bloqués dès leur apparition.

## 3. Défauts trouvés et corrigés

1. **Tests lancés contre une autre application** : `playwright.config.ts` réutilise un serveur déjà présent sur le port 3100 (`reuseExistingServer`). Sur un poste où une autre application occupe ce port, tous les tests échouaient sur sa page « Accès réservé », sans rapport avec ChampaShop. Le port se change maintenant avec `E2E_PORT` (`E2E_PORT=3200 npm run test:e2e`), 3100 par défaut, la CI ne change pas.
2. **Panier jamais contrôlé par axe-core**, ni vide ni rempli, alors que c'est la fin du tunnel : ajouté (voir § 1).

## 4. Alternatives écartées

- **Lighthouse CI dans le pipeline** (`@lhci/cli`) : même moteur qu'axe-core, déjà en CI, pour plus d'une minute de plus par PR. Le score dépend aussi des réponses de DummyJSON au moment de l'audit. axe-core, qui échoue à la première violation, est un garde-fou plus strict qu'un seuil à 95.
- **Parcours clavier avec `focus()` sur chaque élément** : plus court et plus stable, mais il ne prouve pas que l'élément est atteignable par tabulation, qui est justement le critère.

## 5. Limites

- Lighthouse et axe ne détectent qu'une partie des problèmes : ni la pertinence d'une annonce, ni la clarté d'un libellé. D'où le parcours clavier et les annonces vérifiées dans les tests.
- Testé avec Chromium seulement. Sur Safari macOS, Tab n'atteint pas les liens par défaut : c'est un réglage du navigateur (Option + Tab), pas un défaut du site.
- Pas de test avec un vrai lecteur d'écran (NVDA, VoiceOver) en semaine 2 : fait en semaine 3 (§ 7).

## 6. Semaine 3 : Lighthouse sur chaque étape du tunnel, en CI (#85)

Exigence du sujet : rapports Lighthouse (mode navigation, mobile), score ≥ 95 pour l'accueil, le catalogue, la fiche produit, le comparateur et chaque étape du tunnel ; bonus : Lighthouse en CI avec un seuil bloquant.

### Résultats

Lighthouse 13.9, catégorie accessibilité, mobile, sur le build de production, le 28/12/2026. Panier rempli (2 produits), comparateur rempli (3 produits), `emilys` connecté sauf pour l'étape 2.

| Page                               | URL                                 | Mode       | Score | Rapport                                                               |
| ---------------------------------- | ----------------------------------- | ---------- | ----- | --------------------------------------------------------------------- |
| Accueil                            | `/`                                 | navigation | 100   | [accueil](lighthouse/accueil.report.html)                             |
| Catalogue                          | `/produits`                         | navigation | 100   | [catalogue](lighthouse/catalogue.report.html)                         |
| Fiche produit                      | `/produits/1`                       | navigation | 100   | [fiche](lighthouse/fiche.report.html)                                 |
| Comparateur                        | `/comparer?ids=1,2,3`               | navigation | 100   | [comparer](lighthouse/comparer.report.html)                           |
| Mon compte                         | `/compte`                           | navigation | 100   | [compte](lighthouse/compte.report.html)                               |
| Tunnel 1/5 : panier                | `/panier`                           | navigation | 100   | [panier](lighthouse/panier.report.html)                               |
| Tunnel 2/5 : connexion             | `/connexion?redirect=/commande`     | navigation | 100   | [tunnel-2-connexion](lighthouse/tunnel-2-connexion.report.html)       |
| Tunnel 3/5 : coordonnées           | `/commande`                         | navigation | 100   | [tunnel-3-coordonnees](lighthouse/tunnel-3-coordonnees.report.html)   |
| Tunnel 4/5 : livraison et paiement | `/commande?etape=livraison`         | snapshot   | 100   | [tunnel-4-livraison](lighthouse/tunnel-4-livraison.report.html)       |
| Tunnel 5/5 : confirmation          | `/commande/confirmation?numero=209` | navigation | 100   | [tunnel-5-confirmation](lighthouse/tunnel-5-confirmation.report.html) |

La fiche produit est à refaire quand la section « Avis clients » (#79) sera mergée : la commande ci-dessous la régénère avec les autres.

### Comment les refaire

```bash
npm run build
npm run lighthouse        # lance le serveur de production, écrit docs/lighthouse/*.report.html
```

`scripts/lighthouse.mjs` se connecte au compte de démonstration (`POST /auth/login` de DummyJSON), pose les cookies (jetons, panier, comparateur) dans un contexte de navigateur neuf par page, puis lance Lighthouse avec le Chromium de Playwright, déjà installé pour les tests. Code de retour 1 si une page est sous 95.

| Choix                                        | Pourquoi                                                                                                                                                                                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `disableStorageReset`                        | Par défaut, Lighthouse efface les cookies de l'origine avant de charger la page : il auditait alors une session déconnectée et un panier vide. Vérifié dans les rapports : l'URL finale de `/compte` et de `/commande` est bien la leur, pas `/connexion`.                                        |
| Étape 4 en mode **snapshot**, pas navigation | La saisie du tunnel n'est volontairement pas persistée (`docs/commande.md`) : `/commande?etape=livraison` chargé directement revient à l'étape 3. Le script y arrive comme un utilisateur (« Continuer »), puis audite la page affichée. Le mode snapshot lance les mêmes audits d'accessibilité. |
| Un script plutôt que `@lhci/cli`             | Se connecter avant l'audit demande un script Puppeteer de toute façon, et l'envoi par défaut de LHCI publie les rapports sur un stockage public. Le script sert aux deux : rapports en local, seuil en CI.                                                                                        |
| Étape 2 auditée déconnectée                  | Connecté, `/connexion` redirige : un invité est le seul à voir cette étape.                                                                                                                                                                                                                       |

### En CI (bonus)

Job « Lighthouse accessibilité » de `.github/workflows/ci.yml` : build, puis `npm run lighthouse -- --out lighthouse-report`. Sous 95 sur une page, le job échoue et la PR ne peut pas être mergée. Les rapports sont joints au job (artefact `lighthouse-report`, 7 jours).

Suite à la review de #98 (Radouan) : le premier passage en CI a échoué avant tout audit, Chromium refusant de démarrer sur Ubuntu (« No usable sandbox! »). Le script lance Chromium avec `--no-sandbox` **seulement en CI** (`process.env.CI`) : la machine est jetable et le navigateur n'ouvre que notre site, et Playwright fait de même par défaut. En local, le bac à sable reste actif. `puppeteer-core`, importé par le script, est maintenant déclaré dans `package.json` (avant, il n'était installé que comme dépendance de `lighthouse`).

Pourquoi l'étape 4 est auditée en mode instantané (`snapshot`) et pas en navigation : la saisie du tunnel n'est jamais persistée (§ 9 de `docs/commande.md`). Charger `/commande?etape=livraison` directement ramène donc à l'étape 3, et un audit en navigation auditerait la mauvaise page. Le script remplit les coordonnées, clique « Continuer », puis audite la page affichée. Les audits d'accessibilité sont les mêmes dans les deux modes.

En semaine 2 (§ 4), on avait écarté Lighthouse CI : même moteur qu'axe-core, déjà en CI. La semaine 3 a montré que ce n'était pas tout à fait vrai : le défaut ci-dessous vient de l'audit `target-size`, qui ne fait pas partie des règles WCAG 2.1 AA lancées par `accessibilite.spec.ts`.

### Défaut trouvé et corrigé

**La barre du comparateur recouvrait les champs de la commande sur mobile** (étape 3 à 97). Fixée en bas de l'écran, elle masquait en partie le champ « Code postal » (zone cliquable de 9 px de haut au lieu de 24, audit `target-size`, WCAG 2.5.8 et 2.4.11). Elle est maintenant masquée sur `/commande` (`layouts/default.vue`) : comparer des produits n'a pas de sens pendant le paiement. Test : `e2e/commande.spec.ts`, « barre du comparateur masquée dans le tunnel, visible ailleurs ». Étape 3 : 100.

## 7. Test au lecteur d'écran (NVDA)

Protocole : NVDA 2026.3.3 (copie portable) avec Chrome sous Windows 11, sur le build de production lancé en local, compte `emilys`. Navigation au clavier seul (Tab, flèches, Entrée, Espace) et par titres (H). Test fait par Rafael le 28/12/2026.

| Étape                 | À vérifier                                                                           | Résultat                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Panier                | Titre annoncé à l'arrivée, quantités et code promo annoncés (`role="status"`)        | **Défaut** : un « + » réussi n'était pas annoncé. Corrigé (voir dessous), puis revérifié avec NVDA : OK |
| Connexion             | Indicateur d'étapes lu (« étape actuelle »), erreur d'identifiants annoncée          | OK                                                                                                      |
| Coordonnées           | Focus et lecture du titre « Étape 3 sur 5 – Coordonnées », champs et `autocomplete`  | OK                                                                                                      |
| Coordonnées, erreurs  | Récapitulatif lu en entier à la soumission, lien → champ, message lu avec le champ   | OK                                                                                                      |
| Livraison et paiement | Groupe « Mode de paiement » annoncé, radios aux flèches, erreur si rien n'est choisi | OK                                                                                                      |
| Confirmation          | Titre « Merci pour votre commande » lu à l'arrivée                                   | OK                                                                                                      |

### Problèmes trouvés et corrigés

- **Changement de quantité muet (panier).** La zone `role="status"` du panier n'était remplie que pour un refus (stock maximum, quantité invalide). Un « + » ou un « − » réussi ne disait rien : la personne voyante voit la quantité et le total changer, la personne aveugle n'avait aucun retour. Correction : `quantityAnnouncement` (`utils/cartDetails.ts`, fonction pure testée) annonce « « Mascara » : 2 exemplaires. Total du panier : 36,37 € ». La zone est vidée puis remplie au tick suivant, sinon un texte identique au précédent (deux refus de suite) ne serait pas relu. Non-régression : `tests/unit/cartDetails.spec.ts` et l'étape 7 de `e2e/tunnel-clavier.spec.ts`. Ce défaut échappait à axe-core et à Lighthouse : la zone existe et est bien formée, c'est son contenu qui manquait.

### Observation sans correction

- **`Entrée` sur un bouton radio envoie le formulaire** au lieu de le cocher : c'est le comportement natif des navigateurs. Sans mode de paiement choisi, l'erreur « choisissez un mode de paiement » est alors annoncée, ce qui est le comportement attendu. On coche avec `Espace` ou les flèches. On garde le comportement natif : le modifier surprendrait les habitués du clavier.
