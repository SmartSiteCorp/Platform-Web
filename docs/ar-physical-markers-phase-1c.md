# Marqueurs physiques — lot 1C

## Fonctionnement livré

La page de préparation AR possède deux modes : « Repères A/B/C » et « Marqueurs
physiques ». Ils partagent la bibliothèque IFC et le moteur Three.js, avec des états,
contrats et sauvegardes distincts. Le passage entre modes conserve les points A/B/C.
Un brouillon physique non enregistré déclenche une confirmation avant abandon.

Le nouveau parcours permet de créer un QR Code ou un AprilTag tag36h11, survoler une
face et prévisualiser le véritable motif avant de cliquer pour fixer sa position.
La normale est calculée sur la face réellement intersectée, en tenant compte des
transformations IFC. Le côté imprimé est orienté vers la face observée ; son axe
local +Z sort du support. Le motif reste rendu uniquement sur sa face avant.

Les propriétés comprennent nom, identifiant physique après sauvegarde, type, contenu
QR ou famille/identifiant AprilTag, dimensions du motif, XYZ BIM en mètres, rotation
autour de la normale, quaternion XYZW, élément IFC, GlobalId, niveau, révision et
statut d'installation. Le nom, les dimensions, la pose, le support et le statut sont
modifiables immédiatement. Comme prévu par le lot 1B, le motif d'une identité déjà
enregistrée reste fixe : changer de motif demande un nouveau marqueur.

Le déplacement s'effectue par glissement, y compris avant le premier enregistrement,
en conservant le point de prise. « Déplacer sur la face » propose aussi un déplacement
par survol puis clic, verrouillé sur la face courante. « Choisir un support » permet
une nouvelle sélection explicite. Échap annule l'interaction en cours.

La vue de face utilise une véritable caméra orthographique, cadrée autour du marqueur.
La molette permet de zoomer, le clic droit de déplacer la vue. Le retour en perspective
restaure la caméra précédente. Les axes locaux et les neuf points d'attache sont
affichables pour préparer le lot 1D ; aucun moteur de cotation n'est introduit.

## Géométrie, dimensions et persistance

Le centre du motif reste l'origine mathématique. La dimension QR désigne le carré des
modules, hors zone blanche ; celle de l'AprilTag désigne son carré noir. Le rendu ajoute
une marge de quatre modules pour le QR et d'une cellule pour tag36h11. Le panneau
indique la taille totale avec cette marge. Les points d'attache désignent le centre,
les bords et les coins **du motif**, selon le contrat 1A.

Le contrôle de support utilise la couverture de toute l'empreinte, marge comprise,
par l'union des triangles coplanaires du support. Il ne se limite ni à une boîte
englobante ni aux quatre coins : une ouverture intérieure est détectée. Les triangles
dupliqués ne peuvent pas masquer une zone non couverte. La tolérance de coplanarité
est de 0,1 mm ; un marqueur plat doit disposer d'une zone plane suffisante.

Les coordonnées saisies ne sont pas projetées ou corrigées silencieusement. Une
position hors support ou un dépassement reste visible comme erreur et empêche
l'enregistrement. Les contrôles surfaciques sont réalisés dans le Web sur le maillage
IFC chargé ; l'API du lot 1B conserve ses contrôles de contrat, support, accès et version.

La texture utilise un matériau sans éclairage, sans interpolation des modules, à face
avant unique. Le `polygonOffset` du matériau règle la superposition avec le mur.
Il n'ajoute aucune translation à la pose BIM. La matrice d'affichage compose séparément
racine temporaire du visualiseur, coordination d'import et pose BIM.

Le fichier chargé est lié à la révision serveur par SHA-256 et comparaison sémantique
des métadonnées. Les endpoints et versions d'édition du lot 1B sont réutilisés ; aucun
nouvel endpoint, schéma SQL ou changement Unity n'est nécessaire au lot 1C.

## Application de la migration 000021 en développement

La migration est déjà testée dans la base isolée `smartsite_ar_markers_1b_test`.
Elle n'a pas été appliquée automatiquement à votre base de développement. Aucun code
de démarrage de l'application ne lance de migration, en développement ou en production.

Avant les essais manuels, utiliser la configuration de développement de l'API et
vérifier que `DATABASE_URL` désigne la base locale attendue. Ne pas afficher ni copier
le mot de passe dans des journaux. Depuis PowerShell, à la racine du dépôt :

```powershell
cd C:\Projets\Platform-Web
$env:NODE_ENV = 'development'
node --import tsx --input-type=module -e 'import {loadEnvironmentVariables,getDatabaseUrl} from "./apps/api/src/shared/config/environment.ts"; loadEnvironmentVariables(); const u=new URL(getDatabaseUrl()); if(!["localhost","127.0.0.1","[::1]"].includes(u.hostname)) throw new Error("Refus : cette procédure est réservée à une base locale de développement"); console.log({hote:u.hostname,port:u.port,base:u.pathname.slice(1)});'
if ($LASTEXITCODE -ne 0) { throw 'Vérifiez la configuration de développement avant toute migration.' }
```

Vérifier le nom de base affiché, puis lancer explicitement :

```powershell
npm run db:up
npm run db:migrate
```

Le runner applique les migrations manquantes dans l'ordre et vérifie les checksums des
migrations précédentes. Ne pas modifier une migration déjà appliquée. Avec le Compose
fourni et le nom de base par défaut, le contrôle en lecture seule est :

```powershell
docker exec smartsite-postgres psql -U smartsite -d smartsite -c "SELECT version FROM schema_migrations WHERE version='000021';"
```

Le résultat doit contenir `000021`. Pour une autre base de développement, adapter son
nom au résultat du contrôle précédent. Une base distante ou de production doit suivre
sa procédure de déploiement habituelle ; ne pas lui appliquer ces commandes par défaut.

## Guide de test manuel

1. Installer les dépendances avec `npm install`, appliquer la migration en développement
   comme ci-dessus, puis lancer `npm run dev`. Les fichiers WASM IFC sont préparés par
   les scripts existants. Utiliser `http://localhost:3000` ou un accès HTTPS.
2. Se connecter avec un utilisateur administrateur, chef de chantier ou architecte,
   membre effectif du chantier. Ouvrir la fiche chantier puis sa préparation AR.
3. Importer `fixtures/ar/installation-wall-m.ifc`. Il contient un mur IFC de 4 m × 3 m,
   épaisseur 20 cm, avec une ouverture de 1 m × 1 m et une origine IFC décalée. Les
   valeurs XYZ BIM ne sont donc pas les petites coordonnées recentrées du visualiseur.
4. Choisir « Marqueurs physiques ». Attendre la préparation de la révision. Si la
   migration vient d'être appliquée après une erreur initiale, cliquer sur « Recharger
   les marqueurs » pour réessayer la préparation.
5. Cliquer sur « Nouveau QR Code ». Garder le contenu généré ou saisir un identifiant
   de test distinct avant le premier enregistrement. Survoler une partie pleine du
   mur, à gauche ou à droite de l'ouverture. Vérifier le motif sous le curseur et les
   coordonnées de l'aperçu ; cliquer pour fixer le brouillon.
6. Cliquer sur « Vue de face orthogonale ». Vérifier le sens du motif. Activer au besoin
   « Axes locaux et points d'attache ». L'axe local Y indique le haut imprimé ; désactiver
   ces repères pour vérifier la lisibilité du QR. La molette zoome et le clic droit déplace.
7. Modifier le nom, le côté du motif (par exemple `0.2` m puis `0.25` m), la rotation
   (par exemple 27°), puis les coordonnées numériques. Les modifications doivent être
   immédiatement visibles. Une composante normale incorrecte doit produire une erreur,
   sans modifier silencieusement la valeur saisie.
8. Glisser le marqueur sur la même face, en le prenant près d'un bord : son centre ne
   doit pas sauter au point de prise. Tester aussi « Déplacer sur la face », puis Échap.
9. Approcher l'ouverture ou les limites du mur avec le motif ou sa marge blanche :
   l'aperçu doit signaler la zone invalide et l'enregistrement doit être désactivé.
   Revenir sur une zone pleine avant de poursuivre.
10. Cliquer sur « Enregistrer le marqueur ». Noter identifiant physique, XYZ, quaternion,
    côté et statut. Cliquer sur « Recharger les marqueurs », sélectionner le marqueur
    dans la liste et comparer ces valeurs. Recharger aussi la page, rouvrir le même
    fichier de la bibliothèque, puis le mode physique : la pose doit être identique.
11. Répéter avec « Nouvel AprilTag », famille tag36h11, par exemple identifiant 42 s'il
    est libre sur le chantier. Choisir un identifiant distinct des marqueurs déjà
    installés. Vérifier le carré noir et sa marge blanche dans la scène.
12. Sélectionner un marqueur via sa liste ou directement dans la scène. Modifier son
    nom, sa pose, sa taille et son statut, puis sauvegarder et recharger. Tester la
    suppression d'un placement de test via la confirmation prévue dans l'interface.
13. Revenir au mode « Repères A/B/C ». Vérifier la sélection des trois repères, leur
    sauvegarde/réouverture et l'export AprilTag historique. Ces données restent séparées.

En cas de conflit de version, recharger les données plutôt que forcer un écrasement.
Les placements d'une révision remplacée restent consultables et signalés à vérifier ;
ils ne sont pas transférés automatiquement vers un autre import.

## Vérification et limites de l'essai

Vérifications exécutées pour le lot 1C :

- Suite Web : **239 tests réussis dans 47 fichiers**, dont 34 nouveaux tests du lot.
- Contrats partagés : **50 tests réussis dans 4 fichiers**.
- Intégration API AR : **25 tests réussis dans 4 fichiers**, sur la base isolée,
  comprenant le parcours A/B/C et les allers-retours IFC mètres/millimètres.
- Après la dernière retouche de mise à jour des matrices, les **18 tests ciblés**
  de surface, IFC réel, couche graphique, pointeur et panneau passent également.
- `npm run build` : réussi pour API, Web et contrats partagés.
- `npm run lint`, `npm run typecheck` et `git diff --check` : réussis.

La première exécution API en parallèle de la compilation a dépassé le délai de cinq
secondes sur un test. La suite a ensuite été relancée seule, sans parallélisme entre
fichiers et avec `--testTimeout 30000` : les 25 tests passent sans échec d'assertion.

Les tests automatisés couvrent le décodage QR par `jsQR`, le rendu des modules et des
marges, la transformation des poses, les ouvertures sur le véritable IFC d'essai,
les interactions du pointeur, les propriétés réactives, les conflits et la relecture.
Les tests du rendu utilisent les vraies classes Three.js avec une surface Canvas de
test pour rasteriser les rectangles ; ils ne constituent pas une capture GPU navigateur.

L'essai de pilotage navigateur a été arrêté par l'outil : l'hôte de pilotage était
indisponible, puis le contrôle des URL a été refusé pour le navigateur Windows disponible.
Aucun essai interactif navigateur abouti ni validation terrain n'est revendiqué.
Les serveurs et données fictives de cet essai ont utilisé une base PostgreSQL isolée.

Le lot 1D reste à réaliser : snapping avancé, références et cotations dynamiques.
La fiche PDF d'installation relève du lot 1E. Unity reste inchangé.

L'audit npm réalisé après l'ajout QR ne signale pas `qrcode`. Il signale toutefois des
vulnérabilités sur des dépendances déjà présentes, dont Next.js. Leurs versions n'ont
pas été mises à jour dans ce lot ; aucun `npm audit fix` automatique n'a été exécuté.
