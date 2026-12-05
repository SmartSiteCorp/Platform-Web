# Marqueurs physiques — lot 1A

## Périmètre et compatibilité

Le lot 1A ajoute des contrats et fonctions pures dans `@smartsite/shared`, sans dépendance
à Three.js, React, NestJS ou Unity. Il ne branche aucune nouvelle interface, route API,
table SQL ni acquisition mobile. Le contrat `ArConfiguration` historique reste inchangé :
version 1, trois points A/B/C déjà exprimés dans le repère du visualiseur. Sa matrice
`modelToViewer` ne doit pas être appliquée une seconde fois à ces points.

Le nouveau contrat porte le discriminateur `smartsite.physical-marker-placement` et sa
propre version 1. Il ne doit pas être envoyé aux routes historiques de configurations.
Le lot 1B ajoutera identité, chantier, rattachement au fichier/révision, références IFC,
statut d'installation, historique et validation HTTP. Les assertions du lot 1A opèrent
sur des objets TypeScript déjà structurés ; elles ne remplacent pas un parseur JSON/DTO
de frontière pour des données arbitraires.

## Référentiels

- `ifc-world-y-up-v1` : coordonnées monde IFC résolues, normalisées en mètres ; repère
  droit Y vertical, sans recentrage dépendant du visualiseur. La conversion depuis le
  monde IFC droit Z vertical est `(x,y,z) -> (x,z,-y)`, après conversion des unités.
- Les placements IFC imbriqués doivent être résolus avant cette conversion. Elle
  n'interprète ni les nombres STEP locaux ni la géoréférence cartographique. Le lot 1B
  doit enregistrer le lien d'import réel, la révision du fichier et la normalisation.
- `T_A_B` transforme les coordonnées de B vers A ; vecteurs colonnes, multiplication
  à droite appliquée en premier. Les matrices sont stockées en ordre colonne ; la
  translation occupe les indices 12, 13 et 14.
- Les positions et calculs utilisent des nombres JavaScript doubles, sans arrondi de
  stockage. L'affichage pourra arrondir en mètres, centimètres ou millimètres.
- Une pose contient uniquement position et quaternion XYZW unitaire. Aucun facteur
  d'échelle n'est ajustable. Les matrices avec échelle, cisaillement, réflexion ou
  perspective sont rejetées (tolérance numérique 1e-6).

La transformation d'import `C = T_Viewer_BIM` est distincte de la caméra et des contrôles
de navigation. `T_Viewer_Marker = C * T_BIM_Marker` ; son inverse permet de persister
une pose BIM stable. Le `GetCoordinationMatrix` de web-ifc intervient après normalisation
des unités et axes : il ne constitue pas à lui seul une conversion des nombres STEP.
La pose stable du nouveau parcours ne doit jamais être confondue avec un point A/B/C.

## Marqueur et dimensions physiques

L'origine mathématique reste le **centre du motif**. Les axes locaux, vus de face, sont
X vers la droite, Y vers le haut imprimé et Z sortant de l'impression ; X croix Y = Z.
Le quaternion représente ces axes locaux dans le référentiel BIM. Le motif reste carré.
Pour AprilTag, sa taille est celle du carré noir ; pour QR, celle du carré des modules,
hors zone blanche. Les marges d'impression seront définies par le générateur du lot 1E.

Neuf origines de cotation sont disponibles : centre, milieux des quatre bords et quatre
coins. Les valeurs par défaut sont **bord gauche** pour une cote horizontale et **bord
inférieur** pour une cote verticale. Les termes gauche/droite/haut/bas désignent le
motif vu de face, même lorsque celui-ci est tourné dans la maquette.

Le lot 1D enregistrera l'origine choisie dans chaque cotation, la référence physique,
la direction et les points mesurés. Une cote depuis un bord ne devient jamais
implicitement une cote depuis le centre. La direction horizontale/verticale est une
contrainte d'installation, pas une conséquence automatique de la rotation du motif.
Les opérateurs doivent pouvoir reproduire les cotes avec un mètre et un niveau.

## Préparation de la compatibilité AR

`alignArBimFromMarker` exprime uniquement le calcul pur
`T_AR_BIM = T_AR_Marker * inverse(T_BIM_Marker)`. Les deux poses doivent partager les
mêmes unités, conventions d'axes et repère local de marqueur. L'adaptation du détecteur
vers ce repère n'est pas implémentée dans le lot 1A.

Le changement de base droit vers gauche reflétant Z est `H*T*H`, avec
`H = diag(1,1,-1,1)`. La position devient `(x,y,-z)` et le quaternion
`(-qx,-qy,qz,qw)`. Cette fonction change **les deux bases**, parent et enfant. Elle
ne doit pas être utilisée aveuglément comme une conversion d'une pose caméra native.
Les conventions des coins, les intrinsics, la synchronisation caméra et l'orientation
complète du détecteur seront traités en phase 2. Aucun fichier Unity n'est modifié.

## Vérification

Les tests couvrent les conversions d'unités et d'axes, la composition et l'inversion,
les rotations à 90 et 180 degrés, les matrices invalides, les origines de visualisation
différentes, la réflexion des positions et orientations et les neuf origines de cote.
Le placement depuis une pose connue est vérifié sur plusieurs points indépendants du
marqueur et sur une distance conservée à échelle 1.

La fixture `fixtures/ar/physical-marker-spatial-v1.json` sert d'exemple interopérable
pour les futurs consommateurs ; son identifiant de révision est illustratif, sans
enregistrement backend. Elle ne prétend pas reproduire une installation réelle.

Commandes de validation depuis la racine :

```text
npm run build -w @smartsite/shared
npm run typecheck
npm run lint -w @smartsite/shared
npm run test -w @smartsite/shared
```

Les essais chantier, l'import complet IFC vers le nouveau référentiel et l'interopérabilité
Unity en exécution restent à valider dans les lots/phases correspondants. Les textes
US-AR-11300 et US-AR-11400 ne sont pas présents dans les sources examinées : conformité
formelle à vérifier lorsque leurs critères d'acceptation sont disponibles.

## Bilan du lot 1A — 4 décembre 2026

- Compilation du paquet partagé et vérification TypeScript API/Web/shared réussies.
- ESLint du paquet partagé réussi.
- 50 tests partagés réussis, dont les tests historiques de calibration et de rôles.
- 10 tests Web AR existants réussis : snapping, éditeur de calibration et export AprilTag.
- La découverte Vitest est limitée à `src/**/*.spec.ts` pour éviter l'exécution en double
  des copies compilées dans `dist`, dont les chemins de fixtures diffèrent.
- Aucun changement de contrat A/B/C, de route API, de migration ou de fichier Unity.
- Aucun blocage pour le lot 1B. La validation de l'import réel, de la persistance et
  des critères US-AR reste à réaliser à l'étape correspondante.
