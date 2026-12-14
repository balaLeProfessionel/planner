# Abonnement : plan prévu (pas encore développé)

## Modèle : gratuit + Premium
- **Gratuit** : un seul appareil, 2 modèles, cocher les activités, rappel du soir, statistiques sur 7 jours.
- **Premium** : synchronisation téléphone + PC, modèles illimités, rappel à chaque activité, statistiques sur 30 et 90 jours, couleur libre, sauvegardes.
- Essai gratuit de 14 jours. Prix à tester : 1 000 à 1 500 FCFA par mois, ou 10 000 FCFA par an.

## Paiement
- Sénégal : mobile money (Wave, Orange Money) via un intermédiaire comme PayDunya ou CinetPay, qui accepte aussi les cartes et prévient le serveur à chaque paiement.
- Pas de prélèvement automatique en mobile money : vendre des pass d'un mois ou d'un an, avec un rappel avant la fin.
- Clients étrangers par carte : Paddle ou Lemon Squeezy (ils gèrent les taxes). Vérifier leurs conditions pour un vendeur basé au Sénégal.
- Si l'app est publiée sur le Google Play Store, le système de paiement de Google est obligatoire pour les abonnements (avec commission).

## À construire
1. Des comptes (email ou numéro de téléphone avec un code de connexion), à la place du simple code de synchronisation.
2. Une table des abonnements sur le serveur (base D1), mise à jour par l'intermédiaire de paiement.
3. Le contrôle des fonctions Premium côté serveur (synchronisation, rappels). Un blocage seulement dans l'app se contourne.
4. Une page « Premium » : prix, paiement, état de l'abonnement.

## Côté administratif
- Entreprise enregistrée (NINEA), généralement demandée par les intermédiaires de paiement.
- Conditions de vente et politique de confidentialité, obligatoires dès qu'on garde des comptes clients.

## Décisions à prendre
- Nom définitif de l'application et nouvelle icône.
- Prix, et répartition exacte entre gratuit et Premium.
- Premier moyen de paiement.
