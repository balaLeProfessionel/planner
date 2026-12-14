# Règles UI/UX pour l'agent de code : éviter le look « généré par IA »

Les modèles produisent l'interface la plus probable statistiquement. Résultat : des interfaces génériques que tout le monde reconnaît. Ne prends jamais les valeurs par défaut. Chaque choix visuel doit être justifié par le produit et ses utilisateurs.

## 0. Méthode obligatoire
- Avant de coder l'UI, définis un mini design system dans un fichier (`design-tokens`) : 1 couleur de marque, neutres, 1-2 polices, échelle d'espacement, échelle typographique, rayons, ombres.
- Utilise uniquement ces tokens. Aucune valeur arbitraire dans les composants.
- Demande ou déduis : public cible, ton de la marque, 2-3 références visuelles. Sans ça, pose la question.
- Interdire une tendance ne suffit pas (l'IA tombe alors sur le défaut suivant : crème + terracotta, noir + vert acide). Choisis volontairement une direction.

## 1. Couleurs
- INTERDIT : dégradé violet/indigo vers bleu ou rose en hero, boutons, titres ou fonds.
- INTERDIT : halos et ombres colorées lumineuses (« glow »), blobs 3D, glassmorphism décoratif.
- Une seule couleur de marque, appliquée à plat. Dégradé uniquement s'il a un sens précis.
- Palette de gris limitée et cohérente (pas un nouveau gris par élément).
- Contraste conforme WCAG AA. Pas de texte gris clair peu lisible.

## 2. Typographie
- Pas d'Inter/Roboto en poids 700 par défaut sur tout. Choisis une police en lien avec la marque.
- Hiérarchie nette : écarts de taille marqués entre titre, sous-titre et texte (pas de tailles quasi identiques).
- Pas de texte en dégradé, pas de petites capitales espacées partout, pas d'« eyebrow labels » systématiques.

## 3. Mise en page
- INTERDIT : le schéma hero centré + une seule CTA + 3 cartes identiques + tableau de prix + témoignages à 5 étoiles.
- Ne centre pas tout. Varie l'alignement, la densité et le rythme.
- Pas de « cartes dans des cartes », ni de grilles de cartes de poids égal : établis une hiérarchie claire (un élément principal).
- Espacement strictement sur l'échelle définie.
- Arrondis cohérents : pas de rayons géants ni de tout en pilule.

## 4. Éléments décoratifs à bannir
- Emojis utilisés comme icônes. Utilise un seul jeu d'icônes cohérent, et seulement si elles aident.
- Icônes de coches dans des cercles teintés, pastilles « Most popular » en dégradé, badges « Live », points de statut, barres colorées sur un bord de carte, loaders qui pulsent sans raison.
- Avatars de substitution génériques et faux témoignages. Pas de contenu fictif en production.
- Mots creux dans les textes : « seamless », « unlock », « révolutionnez », « libérez votre potentiel ».

## 5. UX : l'usage avant l'esthétique
- Une interface jolie mais peu intuitive est un signe typique de l'IA : conçois d'abord les parcours, puis le style.
- Chaque écran a un but et une action principale claire.
- Après l'inscription : onboarding guidé, jamais un tableau de bord vide sans prochaine étape.
- Tableaux de bord : montre ce qui compte, pas un mur de cartes, de filtres et de statistiques de même poids.
- Prévois tous les états : chargement, vide, erreur, succès, hors ligne, données longues.
- Libellés des boutons précis, dans les mots des utilisateurs (« Envoyer la facture », pas « Soumettre »).
- Messages d'erreur utiles qui disent quoi faire.
- Cohérence du flux d'un écran à l'autre : navigation, retour arrière, confirmations avant les actions destructrices.
- Formulaires : validation en ligne, labels visibles, bon type de champ.

## 6. Accessibilité et responsive
- Navigation au clavier, focus visible, attributs ARIA, `alt` sur les images, HTML sémantique.
- Mobile d'abord, vérifié à plusieurs largeurs. Cibles tactiles suffisantes.
- Respecte `prefers-reduced-motion` ; animations discrètes et utiles.

## 7. Identité et confiance
- Le produit doit avoir une personnalité reconnaissable : logo, ton, illustrations ou photos réelles, micro-interactions soignées.
- Aucun élément qui donne l'impression de « template » ou de concurrent : si on masque le logo, on doit reconnaître le produit.
- Contenu réaliste, jamais de lorem ipsum ni de chiffres inventés.

## Checklist avant livraison
- [ ] Tokens de design définis et utilisés partout
- [ ] Aucun dégradé violet/bleu, glow, glassmorphism, emoji-icône
- [ ] Mise en page non centrée par défaut, hiérarchie claire
- [ ] Police et couleur choisies pour la marque
- [ ] États vide/chargement/erreur traités
- [ ] Contraste AA, clavier, mobile vérifiés
- [ ] Textes concrets, sans jargon marketing creux
- [ ] Parcours principal testé de bout en bout

## 8. Ajouts
Points qui manquaient dans la liste ci-dessus.

### Texte et formats
- Formats locaux partout : heures en 24 h, dates en français (« mardi 15 décembre »), espace insécable avant `%`, `:` et `?`.
- Chiffres tabulaires (`font-variant-numeric: tabular-nums`) pour les heures, scores et tableaux : les colonnes restent alignées.
- Reprendre les mots de l'utilisateur. S'il écrit « Horaire / Activité » sur son cahier, l'interface dit « Horaire / Activité ».
- Un seul registre : tutoiement ou vouvoiement, jamais les deux. Pas de point d'exclamation à chaque phrase.
- Pas d'emojis dans les notifications, les titres ou les messages de confirmation.
- Longueur de ligne lisible : 45 à 75 caractères pour les paragraphes.

### Interaction
- Pour une suppression simple, préférer « Annuler » (undo) à une boîte `confirm()` qui interrompt. Garder une confirmation explicite seulement pour ce qui est irréversible et lourd (réinitialiser).
- Ne jamais transmettre une information par la couleur seule : toujours un texte, une forme ou une icône en plus.
- États des boutons exposés à l'accessibilité (`aria-pressed`, `aria-current`) et annonces discrètes (`aria-live`) après une action.
- Pas de confettis, de compteurs animés ni de célébrations : le retour est sobre et informatif.
- Les champs gardent ce que l'utilisateur tape et le corrigent poliment (« 5h30 » devient « 05:30 ») au lieu de le refuser.

### Technique
- Polices auto-hébergées, 2 familles maximum, uniquement les graisses utilisées. Pas de CDN bloquant : l'app doit marcher hors ligne.
- Thème sombre conçu avec les mêmes tokens, pas une simple inversion.
- Un seul jeu d'icônes, dessiné sur la même grille (même épaisseur de trait, mêmes terminaisons).
- Icône d'application propre au produit, pas un calendrier avec une coche générique.

### Checklist (ajouts)
- [ ] Formats français (24 h, dates, espaces insécables) vérifiés
- [ ] Aucune info transmise par la couleur seule
- [ ] Suppression annulable, confirmation seulement pour l'irréversible
- [ ] Fonctionne hors ligne avec ses polices

## Sources
Articles sur les « AI UI tells » : Codex Design, Strict Themes, design.how, Maxiality, Towards AI, UX Magic, Fast Redesign, Digitraly, Business Insider.
