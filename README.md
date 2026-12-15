# Mon Planning (PWA)

Planning quotidien entièrement modifiable, avec :

- **Jour** : bande de la semaine, puis l'emploi du temps en **liste** ou en **chronologie** (blocs proportionnels à la durée, ligne de l'heure actuelle). Touche une activité pour la modifier sur place. Chaque créneau se coche Terminé, Partiel ou Pas fait, et peut recevoir une note. Une barre montre le score et le créneau en cours est mis en évidence.
- **Demain** (notification à 23h) : on fait d'abord le **bilan** du jour, puis on **planifie demain**. Le planning de demain part du modèle, et on peut tout changer : heures, activités, ajout ou suppression de créneaux.
- **Progrès** : taux de réalisation sur 7, 30 ou 90 jours, nombre de jours où l'objectif est atteint, série de jours réussis et résultats par activité.
- **Couleurs des catégories** : chaque catégorie a sa couleur (10 tons doux proposés, ou une couleur libre), à choisir dans Modèles › Catégories. Elle apparaît en point dans la liste, en teinte des blocs de la chronologie et sur les barres de Progrès.
- **Modèles** : au premier lancement, une semaine d'exemple neutre (« Lundi à vendredi », « Samedi et dimanche ») dans la langue de l'appareil, à remplacer par ses propres horaires. On peut créer d'autres modèles et renommer les catégories.
- **Plus** : Réglages, Langue et apparence, Aide (chaque écran expliqué, « Je veux… → où aller »), Gérer son temps (méthodes, rester concentré) et À propos.
- **Réglages** : heure du rappel du soir, rappels de créneaux (à l'heure ou 5, 10, 15 min avant), seuil de réussite, synchronisation téléphone ↔ PC par code, export et import.

Les heures s'écrivent en 24h : `5h30`, `530` et `05:30` sont toutes acceptées.

## Langues et thèmes

- Langues : français, anglais, arabe (de droite à gauche) et espagnol. Un fichier par langue dans `public/i18n/`, avec exactement les mêmes clés (vérifié par `npm test`). Ajouter une langue = copier `fr.js`, le traduire, l'ajouter à `LANGS` dans `public/i18n.js` et à `worker/messages.js` (textes des notifications).
- Les traductions arabe et espagnole sont à faire relire par une personne dont c'est la langue avant publication.
- Thème : automatique, clair ou sombre, et couleur d'accent au choix (6 proposées ou couleur libre). `public/theme.js` ajuste la couleur si besoin pour garder un texte lisible.
- Couleurs selon la règle 60-30-10 : 60 % fond (`--paper`), 30 % surface teintée par l'accent (`--surface` : bande d'en-tête, onglets, en-têtes de tableaux, panneau), 10 % au plus d'accent (`--ink` : actions principales, onglet actif, heure actuelle).

## Compte facultatif (connexion par email)

Personne n'est obligé de créer un compte : sans compte, l'app marche comme avant (données sur l'appareil, synchro par code).
Avec un compte, on reçoit un code à 6 chiffres par email (pas de mot de passe) et on retrouve ses plannings sur n'importe quel appareil.

Mise en route :
1. Créer un compte sur [Resend](https://resend.com), y vérifier son nom de domaine, puis créer une clé API.
2. `npx wrangler secret put RESEND_API_KEY` (coller la clé).
3. Dans `wrangler.toml`, remplir `MAIL_FROM` (ex. `Mon Planning <connexion@ton-domaine.com>`).
4. Mettre à jour la base : `npm run db:init` (ajoute les nouvelles tables sans toucher aux données).

En local, `DEV_MAIL=1` dans `.dev.vars` affiche le code dans le terminal de `npm run dev` au lieu de l'envoyer.

Sécurité : codes valables 10 minutes, 5 essais par code, 3 codes par quart d'heure et par adresse ; le serveur ne garde que l'empreinte des codes et des jetons de session.

## Administration

Plus › Administration n'apparaît que pour les emails listés dans `ADMIN_EMAILS` (`wrangler.toml`, séparés par des virgules), une fois connecté avec l'un d'eux. On y trouve :
- les chiffres : utilisateurs, actifs sur 7 et 30 jours, comptes, rappels activés, Premium en cours ;
- la recherche d'un compte par email, avec offre ou prolongation de Premium (1 mois, 1 an) et retrait ;
- les annonces : un texte affiché en haut de l'écran Jour chez tout le monde, avec envoi en notification si on le souhaite ;
- les paiements : prévus pour plus tard (voir `docs/abonnement.md`).

## À propos : à compléter

Remplis l'objet `AUTEUR` en haut de `public/pages.js` (nom de l'éditeur, présentation, contact). Les champs vides ne s'affichent pas.

## Design

- `docs/direction-design.md` : la direction choisie, celle du « cahier d'horaires » (encre bleue, papier ligné, colonnes Horaire et Activité).
- `docs/regles-ui-ux.md` : les règles anti « look IA », avec nos ajouts (section 8).
- `public/tokens.css` : les seules valeurs (couleurs, polices, espacements) utilisées par l'interface.
- `tools/gen-icons-logo.py` : génère toutes les icônes (favicon, Android, iPhone, maskable, badge de notification) à partir du logo `tools/logo/source.webp`.
- Polices auto-hébergées (`public/fonts/`) : Literata, Atkinson Hyperlegible, Noto Naskh Arabic, toutes sous licence SIL Open Font License.

## Architecture

| Partie | Rôle |
|---|---|
| `public/` | L'application (HTML/CSS/JS, sans framework), fonctionne hors ligne |
| `worker/index.js` | Serveur Cloudflare Worker : synchro (base D1) + cron chaque minute pour les notifications |
| `worker/webpush.js` | Envoi Web Push chiffré (VAPID), sans dépendance |

Tout tient dans le **plan gratuit** de Cloudflare.

## Mise en ligne (une seule fois, ~10 min, sur ton ordinateur)

Prérequis : [Node.js](https://nodejs.org) et un compte gratuit [Cloudflare](https://dash.cloudflare.com/sign-up).

```bash
npm install
npx wrangler login
npx wrangler d1 create mon-planning      # copie le database_id affiché dans wrangler.toml
npm run db:init
npm run vapid                            # affiche 2 clés
```

1. Dans `wrangler.toml`, colle `VAPID_PUBLIC_KEY` et mets ton e-mail dans `VAPID_SUBJECT`.
2. Ajoute la clé privée comme secret :

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
```

3. Publie :

```bash
npm run deploy
```

L'adresse affichée (`https://mon-planning.<toi>.workers.dev`) est ton application.

## Installer sur les appareils

- **Android (Chrome)** : ouvre l'adresse, puis menu ⋮ → « Installer l'application ».
- **iPhone (Safari, iOS 16.4 ou plus)** : Partager → « Sur l'écran d'accueil ». Ouvre ensuite l'app **depuis l'icône**, sinon les notifications ne marchent pas sur iPhone.
- **PC** : ouvre l'adresse dans Chrome ou Edge, puis clique sur l'icône d'installation dans la barre d'adresse.

Ensuite, sur chaque appareil : **Réglages → Activer sur cet appareil**, puis **Tester**.
Pour relier le PC au téléphone : copie le code de synchro du téléphone et colle-le dans les Réglages du PC.

## Développement

```bash
npm run dev      # http://localhost:8787 ; cron testable via /__scheduled
npm test
```
