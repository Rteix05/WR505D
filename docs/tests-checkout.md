# Parcours de bout en bout : invité → connexion → fusion → commande

Issue #84. Fichier : `e2e/checkout.spec.ts`. Le sujet écrit `tests/e2e/` : dans ce dépôt, les parcours Playwright sont dans `e2e/` (`testDir` de `playwright.config.ts`, job CI).

## Ce que le parcours vérifie

1. En invité, ajout depuis le catalogue : A (mascara) × 2 et B (poudre) × 1.
2. `/commande` renvoie vers `/connexion?redirect=/commande`.
3. Connexion `emilys`, panier du compte simulé par `page.route()` : A × 3 et C × 1.
4. Panier fusionné A × 3, B × 1, C × 1 (5 articles), annonce « 2 articles de votre compte ont été ajoutés à votre panier ».
5. Coordonnées, « Continuer vers la livraison », « Carte » et « Payer » au clavier seul (`tabTo` échoue si un champ n'est pas atteignable). Les champs pré-remplis sont sélectionnés (`ControlOrMeta+a`) avant la saisie.
6. Confirmation avec numéro, compteur du panier à 0.

Le focus est vérifié sur le titre de chaque nouvelle étape (après la connexion, à la livraison, à la confirmation), suite à la review de #94.

Test d'erreur : mot de passe faux, message `role="alert"`, on reste sur la connexion, panier gardé.

## Choix

- **Seul le panier du compte est simulé** : celui d'`emilys` sur DummyJSON n'est pas maîtrisé, le résultat de la fusion serait imprévisible. Les produits et la connexion passent par la vraie API.
- **Aucun montant en dur** : les prix viennent de l'API ; les montants sont vérifiés par `e2e/commande.spec.ts`.
- **Rôles et labels uniquement**.
