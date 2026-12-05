# Validation intégrée de la préparation AR

## Fixture de référence

Le dossier `fixtures/ar/phase-1-reference` contient `reference.ifc`, le manifeste
`reference.json`, les deux fiches individuelles et le PDF multipage. Le chantier,
la révision et les identifiants sont fictifs. L'import dans un chantier réel
attribue d'autres UUID. L'empreinte SHA-256 porte sur les octets du fichier IFC.
La maquette IFC4 contient deux murs décalés de l'origine, dont un avec ouverture.
Le premier porte un QR de 100 mm et le second un AprilTag tag36h11 nº 42 de
120 mm. Les marqueurs ont chacun une rotation autour de leur normale et une
hauteur préparée à partir d'une cote basse enregistrée. Les quatre points de
contrôle sont des angles de murs indépendants des motifs.

Pour régénérer les données et les PDFs depuis la racine du dépôt :

```powershell
npm run build -w @smartsite/shared
node node_modules/tsx/dist/cli.mjs --tsconfig apps/web/tsconfig.json fixtures/ar/build-phase-1-reference.ts
```

Le générateur lit l'IFC via le même importeur que le Web. Les dates de génération
PDF peuvent changer. Le script de vérification utilise Python avec `pymupdf`,
`opencv-contrib-python-headless` et NumPy. Il contrôle l'empreinte IFC, les
dimensions vectorielles, la règle imprimée et les identifiants décodés.

```powershell
python fixtures/ar/verify-phase-1-pdfs.py
```

## Conventions de référence pour une future intégration

- Les vecteurs sont des colonnes. `T_parent_child` transforme des coordonnées
  du repère enfant vers le parent. Les matrices sérialisées sont **column-major**.
  Les positions sont en mètres, les quaternions unitaires et ordonnés **X, Y, Z, W**.
  Les poses ont une échelle unitaire.
- Le BIM canonique est **direct**, Y vertical. Pour un point IFC déjà exprimé
  dans le monde du projet, le passage Z vertical → Y vertical est
  `(x, y, z) → (x, z, -y)`, après conversion des unités IFC. Les placements
  IFC et la mise à l'échelle sont appliqués une seule fois.
- `metadata.bimToViewerMatrix` est `T_viewer_BIM`. Le recentrage d'import
  et les transformations temporaires de la racine affichée appartiennent
  au visualiseur. Le centre du motif imprimé reste l'origine de
  `spatial.bimMarker`, soit `T_BIM_marker`. X pointe vers la droite imprimée,
  Y vers le haut et Z hors de la face imprimée. Les marges blanches sont
  exclues des dimensions du motif et des neuf origines de cotation.
- Pour représenter les deux repères directs en coordonnées Unity gauches Y haut,
  une convention explicite possible est `S = diag(1,1,-1,1)`. Convertir les points
  avec `S p` et toute pose exprimée entre ces deux repères avec `S T S`. Le
  quaternion équivalent est `(-qx,-qy,qz,qw)`, à un signe global près. La
  normale sortante convertie s'obtient en convertissant son vecteur, ce qui
  correspond alors à l'axe local **-Z** de la pose Unity convertie. Éviter
  d'appliquer une seconde réflexion à un fournisseur qui retourne déjà des
  coordonnées Unity. Si le mesh est reflété, corriger la chiralité de ses triangles.
- Adapter d'abord le repère du détecteur à celui du motif. Vérifier l'ordre des
  coins, le sens HAUT du PDF, la direction de la normale, et la conversion
  caméra → monde AR sur des cas connus. Une fois **les deux poses exprimées dans
  des conventions compatibles**, calculer
  `T_AR_BIM = T_AR_marker × inverse(T_BIM_marker)`.
- Transformer les quatre points de contrôle avec le résultat et comparer ces
  positions aux mesures indépendantes dans le réel. Noter l'erreur par point,
  la RMS et le maximum. L'accord sur le marqueur lui-même ne mesure pas
  l'erreur de recalage à distance.

La fiche affiche l'angle de pose en plus de la flèche HAUT. Face au support,
un angle positif tourne dans le sens antihoraire, par rapport au haut de la
vue de face. Sur un mur incliné, ce haut est la verticale BIM projetée dans
le plan du support.

## Parcours interactif et impression

1. Sur une base de développement, appliquer les migrations en suivant le
   guide 1C. Lancer `npm run dev` et se connecter avec un compte habilité.
2. Importer `reference.ifc`. Ouvrir le mode physique, vérifier le niveau et
   les deux supports. Pendant le survol, traverser plusieurs fois les libellés,
   une jonction de triangles et le bord de l'ouverture. Noter tout saut,
   disparition ou accrochage inattendu, avec et sans Maj.
3. Créer un QR et un tag 42 sur les deux murs. Modifier leurs dimensions et
   leur rotation, ajuster la hauteur depuis une cote, verrouiller puis déplacer.
   Vérifier que la marge blanche reste entièrement sur le support. Tester une
   valeur incompatible. Refaire en vue orthogonale, à plusieurs zooms, puis
   vérifier une référence personnalisée et le choix de l'unité.
4. Enregistrer et relever la pose, le support, l'identité, les références et
   les cotes. Recharger la page entière, rouvrir le même IFC et comparer les
   champs. Refaire deux fois, en passant par le mode A/B/C et son export.
5. Exporter le motif seul, les fiches et le lot en A4 et A3. Comparer les
   motifs à l'écran et leurs identifiants avec le PDF. Vérifier le refus
   d'un motif trop grand, et le marquage d'une révision remplacée.
6. Imprimer à 100 % et mesurer le motif et la règle de 100 mm. Scanner les deux
   motifs imprimés. Utiliser uniquement la fiche pour reporter les cotes sur
   un support réel et consigner les écarts mesurés.
7. Refaire les étapes de survol, glissement et rechargement sur
   `support-mm.ifc`, sur un modèle de bâtiment plus complexe et un mur incliné.
   Consigner navigateur, matériel, poids du fichier, temps de chargement et
   comportement du pointeur.

## Limites de validation

Les contrôles exécutés comprennent 252 tests Web, 50 tests des contrats
partagés et 26 tests API AR, dont le parcours A/B/C. Le test intégré charge
l'IFC de référence et conserve exactement les deux poses, tailles, motifs et
références pendant cinq cycles d'enregistrement et de relecture par marqueur.
Un IFC synthétique de 258 supports vérifie le chargement CPU et le contrôle
du chevauchement de l'ouverture. OpenCV a décodé les deux motifs depuis les
PDF individuels et le PDF multipage.

Les migrations 000001 à 000021 sont présentes sur la base de test isolée.
Le runner a vérifié la base et la spécification OpenAPI a été régénérée avec
son client Web.

Les tests unitaires et d'intégration distinguent la pose BIM, le rendu et la
persistance. Une relecture par de nouvelles requêtes HTTP ne remplace pas un
rechargement navigateur complet. Le navigateur pilotable était indisponible
lors de cette exécution. La fluidité GPU, la disparition du saut sur les
maquettes du chantier, les performances sur de gros IFC et l'impression
physique restent à vérifier par le protocole ci-dessus.

Les références verticales IFC ne certifient pas un sol fini. La pièce n'est pas
fournie par le contrat actuel. Les exports sont datés et leur état peut changer
après téléchargement. Une cotation personnalisée est prise en charge à la
fois. Les validations de géométrie côté client dépendent du maillage IFC et
de ses tolérances, en particulier autour des ouvertures et faces complexes.
