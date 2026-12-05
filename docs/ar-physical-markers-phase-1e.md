# Fiches d'installation des marqueurs physiques · lot 1E

Dans « Marqueurs physiques », choisir A4 ou A3. « Motif PDF » télécharge le
motif du marqueur sélectionné. « Fiche PDF » télécharge la vue d'installation
suivie d'une page de motif. « Tous les marqueurs en PDF » réunit ces paires
de pages dans le même document. Enregistrer les modifications avant
d'exporter individuellement. L'export collectif utilise les placements
enregistrés.

Le navigateur relit les placements et l'état de la révision via les endpoints
authentifiés du lot 1B. La révision fournit le nom du chantier. L'export
compare chantier et révision et lit les données sans modifier la pose.
Le lot réutilise la bibliothèque PDF du parcours A/B/C et les grilles de
motif du visualiseur. Chaque module imprimé est vectoriel. La conversion
est de 72 points pour 25,4 mm. Le choix du papier conserve le motif et la marge
à taille réelle. Si une empreinte dépasse, l'export signale le marqueur et
le format concernés avant de télécharger le document.

La vue de face projette les contours coplanaires du support IFC, y compris
les ouvertures modélisées dans son maillage. Elle utilise les points, axes et
origines enregistrés au lot 1D. Les traits pointillés relient les cotes à
leurs points témoins. Le niveau vient des métadonnées IFC. La pièce n'est pas
fournie par le contrat de support actuel. Le PDF ne déduit pas le sol fini
d'une dalle ou d'une surface IFC. Un manque de références indépendantes, une
géométrie indisponible ou une révision obsolète déclenche un avertissement.
Une fiche déjà téléchargée reste un instantané daté de la révision exportée.

## Validation manuelle et impression

1. Préparer un QR Code et un AprilTag tag36h11 sur le mur IFC d'essai avec
   ouverture. Enregistrer des cotes vers le bas du support et une référence
   latérale, puis faire pivoter un des marqueurs et sauvegarder.
2. Exporter le motif seul, la fiche et le lot complet. Vérifier les formats
   et l'ordre des pages, la révision, le GlobalId, les bords, le jambage, le
   sens HAUT ainsi que les origines et valeurs des cotes.
3. Tester un AprilTag de côté 200 mm. Il doit être refusé sur A4 et produit
   sur A3, avec une empreinte de 250 mm.
4. Imprimer **à 100 % / taille réelle**, sans ajustement, sur le format choisi.
   Mesurer les deux côtés du motif et les 100 mm entre les traits extrêmes
   de la règle. Vérifier l'empreinte complète, la propreté de la marge blanche,
   puis scanner le QR et vérifier l'identifiant de l'AprilTag avec un lecteur.
   Refaire l'impression si l'échelle réelle ou la marge est incorrecte.
5. Présenter la fiche à une personne qui ne connaît pas le visualiseur. Lui
   demander de repérer le support, d'identifier les références sur le terrain,
   de reporter les cotes au mètre et de vérifier le sens avec un niveau.
6. Vérifier la signalétique sur une révision remplacée et un marqueur sans
   références suffisantes. Refaire ensuite l'export AprilTag A/B/C.

## Vérification des PDF

Deux documents de quatre pages ont été générés, en A4 et en A3. Le rendu
PyMuPDF a confirmé des motifs vectoriels de 100 mm, une empreinte QR de 132 mm,
une empreinte AprilTag de 125 mm et une règle de 100 mm dans les deux formats.
Le QR a été décodé depuis le rendu des deux PDF. Le protocole d'impression
reste à exécuter sur l'imprimante qui servira au chantier.
