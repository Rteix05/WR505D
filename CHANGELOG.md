# Changelog

Toutes les évolutions notables de ChampaShop. Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions selon [SemVer](https://semver.org/lang/fr/).

## [0.2.0] - 2026-12-09

Comparateur de produits, produits vus récemment, page de commande avec paiement simulé, nouveau design et audit d'accessibilité du tunnel d'achat.

### Ajouté

**F6. Comparateur `/comparer`**

- Logique pure : `parseCompareIds` et `toggleCompare`, 3 produits au plus, identifiants invalides et doublons ignorés (#44, PR #54).
- Client API : plusieurs produits par identifiants en un appel, `getProductsByIds`, partagé par le comparateur et les vus récemment (#45, PR #63).
- Page `/comparer` : l'URL est la source de vérité (`?ids=`), rendue côté serveur, partageable et fonctionnelle sans JavaScript (#47, PR #57).
- Sélection : bouton bascule sur les cartes et la fiche, barre « Comparer (n/3) », cookie `compare` (identifiants uniquement), changements annoncés aux lecteurs d'écran (#46, PR #62).
- Tableau comparatif accessible et lisible sur mobile, meilleure valeur signalée par ligne (#48, PR #64).

**F7. Produits vus récemment**

- Logique pure : `pushRecentlyViewed` et `parseRecentlyViewedCookie`, 10 produits au plus, le plus récent en tête, cookie validé à la lecture (#49, PR #59).
- Cookie `recently_viewed` (identifiants uniquement), bloc sur l'accueil et sur la fiche produit, produits disparus retirés (#50, PR #66).

**Tunnel d'achat**

- Page `/commande` : coordonnées et paiement simulé (aucune donnée bancaire demandée), commande envoyée à DummyJSON (`POST /carts/add`), confirmation sur `/commande/confirmation?numero=`, panier vidé après la commande (#65, PR #70).
- Parcours clavier complet du tunnel d'achat testé en E2E, audit Lighthouse des pages principales (rapports dans `docs/lighthouse/`) (#58, PR #69).

**Design**

- Socle visuel commun (`assets/css/main.css`) avec contrastes vérifiés, nouvelle page d'accueil avec produits, catalogue, fiche, panier, connexion et compte harmonisés (#68, PR #71).
- Design de la page `/comparer` et du tableau comparatif sur ce socle (#72, PR #73).

**Organisation**

- Répartition de la semaine 2 et dépendances entre issues dans le README et `CLAUDE.md` (#52, PR #53).
- Merges et résolution des conflits confiés à un seul membre (#55, PR #56).

### Corrigé

- Suites des reviews des vus récemment : taille du cookie mesurée une fois encodé, documentation de `pushRecentlyViewed` (PR #60).
- Suites des reviews de #62 et #60 : la barre du comparateur utilise `getProductsByIds` au lieu d'un `$fetch` direct (PR #67).

### Notes

- Pas de hotfix v0.1.1 : aucune issue `bug-prod` n'a été ouverte pendant la semaine 2.

## [0.1.0] - 2026-10-01

Première version : catalogue, fiche produit, panier avec moteur de promotions et authentification DummyJSON.

### Ajouté

**F1. Catalogue `/produits`**

- Liste paginée de 12 produits avec image, titre, prix, note et badge « −X % » ; pagination par liens, fonctionnelle sans JavaScript (#2, PR #24).
- Recherche plein texte avec debounce de 300 ms ; la requête précédente est annulée, une réponse ancienne n'écrase jamais une plus récente ; fonctionne sans JavaScript (#3, PR #37).
- Filtre par catégorie et tri par prix, note ou titre, formulaire accessible utilisable sans JavaScript (#4, PR #22).
- Filtre prix min / max : un seul appel avec les champs utiles, filtrage et pagination locale avec un total exact, stratégie justifiée dans le README (#5, PR #38).
- L'URL est la source de vérité : page, recherche, catégorie, tri et prix dans les query params ; rechargement, bouton retour et lien partagé donnent la même vue, rendue côté serveur (#4, PR #22).
- États chargement (squelettes), aucun résultat et erreur réseau avec « Réessayer » (#2, PR #24).

**F2. Fiche produit `/produits/[id]`**

- Galerie accessible, description, marque, note, stock, garantie et livraison ; « Plus que X en stock » et rupture ; ajout au panier ; vraie 404 pour un identifiant invalide ou inexistant ; `useSeoMeta` avec image et canonical (#6, PR #36).
- Page d'erreur globale en français (`error.vue`), utilisable sans JavaScript (#6, PR #36).

**F3. Panier**

- Store Pinia persisté en cookie compact (< 4 Ko), stock jamais dépassé (#8, PR #29).
- Page `/panier` : quantités au clavier, code promo, détail et raison de chaque remise, resynchronisation des prix et du stock avec l'API (#9, PR #30).

**F4. Moteur de promotions**

- `computeCart` : remise beauté, code TROYES10, plafond de 25 %, livraison ; les 8 scénarios du sujet testés, couverture 100 % (#7, PR #15).

**F5. Authentification**

- Page `/connexion` accessible, jetons en cookies, utilisateur chargé côté serveur sans flash, redirection sûre (#10, PR #16).
- Rafraîchissement du jeton en single-flight (#12, PR #17).
- Middleware `auth`, page `/compte` et déconnexion (#11, PR #31).
- Store Pinia `auth` (séance 7) et nom d'utilisateur mémorisé avec `pinia-plugin-persistedstate` (#32, PR #33).

**Base technique**

- Types DummyJSON écrits depuis les réponses réelles et client API des routes publiques (#1, PR #23).
- Tests de bout en bout Playwright et contrôle d'accessibilité axe (WCAG 2.1 AA) en CI (#27, PR #28).
- Consignes communes pour l'équipe et l'IA, guide GitFlow, procédure de release et de hotfix (`CLAUDE.md`, `AGENTS.md`) (#18, #20, #39, PR #19, #21, #40).

### Modifié

- Une seule déconnexion, celle du store `auth` (#34, PR #35).

### Corrigé

- Suites des reviews : message du plafond de remise, `safeRedirect` (toutes les formes de `/connexion`), type de `role` (#25, PR #26).

[0.2.0]: https://github.com/Rteix05/WR505D/releases/tag/v0.2.0
[0.1.0]: https://github.com/Rteix05/WR505D/releases/tag/v0.1.0
