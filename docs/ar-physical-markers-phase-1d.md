# Cotations des marqueurs physiques · lot 1D

Les cotations apparaissent dès le survol d'une face IFC compatible et suivent le
marqueur pendant le glissement. La valeur est la projection signée entre le point
de référence IFC et l'origine choisie. Le trait pointillé relie l'extrémité de la
cote au point physique lorsque ces deux points diffèrent. Les unités d'affichage
sont indépendantes des mètres du référentiel BIM.

Le mode automatique privilégie le bord gauche et le bord inférieur du motif.
Il cherche les limites du support, un jambage proche sur la face et les surfaces
de dalle, couverture ou toiture rencontrées à l'aplomb du marqueur. Si une telle
surface est absente, le visualiseur nomme la limite du support. Une dalle IFC peut
représenter le gros œuvre. Vérifier la référence de sol fini dans la maquette ou
sélectionner un point de finition en mode personnalisé.

Le mode personnalisé permet de choisir une des neuf origines et un point sur un
élément IFC. Une nouvelle sélection remplace la cote personnalisée précédente.
Le mode « Masquer les cotations » masque le dessin et conserve les verrouillages.
Cliquer sur un cadenas pour conserver la cote pendant le déplacement. Une valeur
saisie mobilise uniquement les degrés de liberté dans le plan du support.
Une combinaison incompatible ou une empreinte hors de la surface est signalée.

Maintenir **Maj** pendant le placement ou le déplacement active l'accrochage aux
références proches. Une marge minimale de 1 mm est conservée au-delà de
l'empreinte imprimée pour un accrochage de bord. À défaut, l'accrochage peut viser
le centimètre proche d'une référence. Les contraintes verrouillées et le
contrôle de couverture du lot 1C ont priorité.

Le champ optionnel `installationDimensions` du placement contient le type de
cote, l'expressId de l'élément dans la révision BIM, un point métrique et l'axe
de mesure dans le référentiel canonique, l'origine du symbole ainsi que la
distance de verrouillage éventuelle. La valeur d'une cote libre se recalcule à
partir de cette géométrie et de la pose enregistrée. Le champ utilise le JSONB du lot
1B et les enregistrements historiques restent lisibles. La migration 000021
suivant le guide 1C suffit en développement.

## Parcours de validation manuelle

1. Lancer l'environnement de développement selon le guide 1C. Importer
   `fixtures/ar/installation-wall-m.ifc` et ouvrir « Marqueurs physiques ».
2. Créer un QR Code et le survoler à gauche de l'ouverture. Vérifier que les
   cotations suivent l'aperçu avant le premier clic. Approcher un bord avec Maj
   et observer l'accrochage. Confirmer le placement.
3. Passer en vue de face, zoomer et déplacer la caméra. Passer de cm à mm, puis
   à m. Vérifier les valeurs et les points témoins.
4. Cliquer sur la cote du bord gauche, saisir une distance et valider avec
   Entrée. Mesurer la variation attendue. Saisir une valeur qui ferait entrer
   la marge blanche dans l'ouverture et vérifier le refus.
5. Verrouiller la hauteur. Glisser le marqueur en diagonale et vérifier que
   seule la position autorisée change. Verrouiller une seconde cote puis
   essayer une modification incompatible. Déverrouiller ensuite les deux cotes.
6. Activer « Cotation personnalisée », choisir un coin et cliquer sur un point
   physique distinct du marqueur. Vérifier le pointillé, la valeur et l'édition.
   Masquer les cotations, puis réafficher ce mode.
7. Enregistrer et recharger. Vérifier la pose, le point de référence et le
   verrouillage. Répéter avec un AprilTag et un marqueur pivoté.
8. Refaire le test sur une maquette comportant une dalle et un plafond distincts,
   puis sur un mur incliné. Vérifier enfin la réouverture et l'édition A/B/C.

## Vérifications automatisées

Les 246 tests Web, les 50 tests des contrats partagés et les 25 tests
d'intégration API AR sur PostgreSQL isolé passent. Les cas couvrent la saisie
et le verrouillage depuis le libellé de la scène, le mur incliné, le
marqueur pivoté, les contraintes contradictoires, le jambage du fichier IFC
avec ouverture et la conservation des références après relecture pour les
imports en mètres et millimètres.

Le parcours visuel interactif reste à vérifier avec le protocole ci-dessus.
