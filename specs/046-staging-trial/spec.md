# 046 · Ce que l'essai sur le site de test a montré

Le parcours complet rejoué sur le site de test le 22/12/2026 a trouvé deux défauts que les tests locaux
laissaient passer.

## Critères

- **C1** Une personne voit les assistants qu'elle a connectés (Réglages, accueil, carte), et jamais ceux d'une
  autre ; elle peut les mettre en pause et les déconnecter.
- **C2** Les tests de la base s'exécutent avec un rôle soumis aux règles d'accès, comme en production ; seules les
  migrations d'une base déjà remplie tournent avec son propriétaire.
- **C3** Les barres d'un graphique et d'un tableau de bord se voient, l'arbre garde son aspect.
