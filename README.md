# Mon Planning (PWA)

Planning quotidien entièrement modifiable, avec :

- **Jour** : bande de la semaine, puis l'emploi du temps en **liste** ou en **chronologie** (blocs proportionnels à la durée, ligne de l'heure actuelle). Touche une activité pour la modifier sur place. Chaque créneau se coche Terminé, Partiel ou Pas fait, et peut recevoir une note. Une barre montre le score et le créneau en cours est mis en évidence.
- **Soir** (notification à 23h) : on fait d'abord le **bilan** du jour, puis on **planifie demain**. Le planning de demain part du modèle, et on peut tout changer : heures, activités, ajout ou suppression de créneaux.
- **Progrès** : taux de réalisation sur 7, 30 ou 90 jours, nombre de jours où l'objectif est atteint, série de jours réussis et résultats par activité.
- **Modèles** : « Lundi à vendredi » et « Samedi et dimanche » (repris de tes feuilles), entièrement modifiables. On peut créer d'autres modèles et renommer les catégories.
- **Plus** : Réglages, Aide (chaque écran expliqué, « Je veux… → où aller »), Gérer son temps (méthodes, rester concentré) et À propos.
- **Réglages** : heure du rappel du soir, rappels de créneaux (à l'heure ou 5, 10, 15 min avant), seuil de réussite, synchronisation téléphone ↔ PC par code, export et import.

Les heures s'écrivent en 24h : `5h30`, `530` et `05:30` sont toutes acceptées.

## À propos : à compléter

Remplis l'objet `AUTEUR` en haut de `public/pages.js` (nom, présentation, contact). Les champs vides ne s'affichent pas.

## Design

- `docs/direction-design.md` : la direction choisie, celle du « cahier d'horaires » (encre bleue, papier ligné, colonnes Horaire et Activité).
- `docs/regles-ui-ux.md` : les règles anti « look IA », avec nos ajouts (section 8).
- `public/tokens.css` : les seules valeurs (couleurs, polices, espacements) utilisées par l'interface.
- `tools/gen-icons.py` : regénère l'icône « 5:20 ».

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
