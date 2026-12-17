# Marqueurs physiques — lot 1B

## Architecture et compatibilité

Le lot 1B raccorde le contrat spatial à web-ifc 0.0.77 et ajoute la persistance.
Il n'ajoute pas les interactions de placement du lot 1C et ne modifie aucun fichier Unity.
Les routes historiques, leurs réponses et le contrat A/B/C restent inchangés.

`@smartsite/shared/ifc` contient l'extracteur commun. Le Web le passe au modèle réellement
chargé, après extraction géométrique et avant fermeture. Le serveur analyse le fichier
original dans un worker Node, avec délai maximal de 120 s. Les métadonnées envoyées par
un client ne sont jamais utilisées pour identifier un support ou définir la coordination.
L'entrée principale de `@smartsite/shared` conserve ses fonctions pures ; le moteur IFC
est uniquement importé via le sous-chemin `/ifc`.

Le chargeur conserve la géométrie A/B/C même si les nouvelles métadonnées physiques ne
peuvent pas être validées. Il expose alors `metadata: null` et `metadataError`. Le parcours
physique refuse cet import. Aucune matrice historique n'est réinterprétée silencieusement.

## Référentiel et métadonnées réelles

Les unités sont lues dans `IfcProject.UnitsInContext`, avec résolution des unités SI
et des facteurs d'unités de conversion. Une unité absente ou non prise en charge provoque
un refus de préparation physique. La normalisation géométrique reste assurée par web-ifc.

Le repère BIM stable est le monde IFC normalisé en mètres, droit, Y vertical,
sans la coordination vers l'origine du visualiseur. `GetCoordinationMatrix` est lu après
streaming et enregistré comme `T_Viewer_BIM`, avec contrôle de rigidité à échelle 1.
Les poses sont converties par composition/inversion, sans arrondi de stockage.
Les transformations temporaires du groupe Three.js et celles de la caméra n'interviennent
jamais dans les données persistées. Les coordonnées cartographiques projetées ne sont pas
substituées au monde IFC ; un futur usage géographique devra avoir un adaptateur explicite.

Pour chaque élément ayant une géométrie chargée, l'extraction conserve :

- expressId, GlobalId, classe IFC et nom ;
- niveau : expressId, GlobalId, nom et élévation déclarée convertie en mètres ;
- absence explicite (`null`) si une information n'existe pas dans le fichier.

Le niveau est recherché via le confinement spatial, puis la décomposition spatiale.
Son élévation déclarée n'est pas assimilée à une surface de sol fini. Un GlobalId ou un
expressId ne garantit pas que le support est resté géométriquement identique entre révisions.

`loadPhysicalIfc` vérifie SHA-256 et métadonnées contre la révision serveur. La comparaison
est sémantique : PostgreSQL JSONB peut réordonner les clés d'objet. `physicalMarkerDisplayMatrix`
applique les transformations uniquement pour l'affichage, sans modifier la pose BIM.

## Migration additive

`000021_ar_physical_markers.sql` ajoute :

- `ar_model_revisions` : fichier importé, SHA-256, métadonnées, filiation, numéro de révision,
  auteur et date ; une révision est liée à un import `ar_preparation_models` immuable ;
- `ar_marker_placements` : identité physique, révision, nom, contrat spatial, support extrait,
  statut d'installation, version d'édition et dates ;
- contraintes composites pour empêcher les relations entre chantiers ;
- index d'unicité des motifs QR et des couples famille/identifiant AprilTag par chantier.

L'identité physique réutilise `ar_anchors` avec `anchor_type = 'physical-marker'`. Sa colonne
historique `position` n'est pas utilisée : la pose par révision est uniquement dans le
contrat spatial du placement. Le motif d'une identité physique est immuable ; changer
de motif demande une nouvelle identité. Nom, dimensions, pose, support et statut sont
modifiables sur un placement courant.

Les anciennes tables, données et migrations ne sont ni remplacées ni réécrites.
L'enregistrement des révisions historiques est explicite et paresseux via l'API dédiée.
La migration est appliquée pendant la validation uniquement à la base isolée
`smartsite_ar_markers_1b_test`, créée sur le PostgreSQL Docker local. Elle reste à appliquer
sur la base de développement ou de déploiement avec le runner habituel.

## API

Toutes les routes ci-dessous sont relatives à :

```text
/api/sites/{siteId}/ar-preparation/models/{modelId}
```

| Méthode | Route                                               | Fonction                                                                       |
| ------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| POST    | `/physical-revision`                                | Préparer la révision depuis le fichier serveur ; appel idempotent              |
| GET     | `/physical-revision`                                | Lire la révision, la coordination et les supports IFC                          |
| POST    | `/physical-markers`                                 | Créer un marqueur/placement, ou rattacher explicitement une identité existante |
| GET     | `/physical-markers`                                 | Lister les placements de cette révision                                        |
| GET     | `/physical-markers/{placementId}`                   | Lire un placement                                                              |
| PUT     | `/physical-markers/{placementId}`                   | Remplacer les propriétés d'un placement avec `expectedVersion`                 |
| DELETE  | `/physical-markers/{placementId}?expectedVersion=N` | Supprimer le placement avec contrôle de version                                |

Préparer un nouvel import comme successeur utilise `{ "previousRevisionId": "UUID" }`.
Sans ce champ, il s'agit d'une nouvelle lignée ; aucune relation n'est déduite d'un nom
de fichier. Un import déjà préparé ne peut pas être reparenté. Un fichier remplacé sous
son ancien identifiant est refusé à la préparation par comparaison SHA-256.

La création transmet `name`, `spatial`, `supportExpressId`, `installationStatus`, et
éventuellement `existingMarkerId`. `spatial.modelRevisionId` doit être l'UUID renvoyé par
la préparation de la maquette ciblée. Le serveur fournit les métadonnées complètes du
support depuis son propre index. Les champs non autorisés sont rejetés, les poses doivent
être finies avec un quaternion unitaire et les motifs carrés.

Les statuts d'installation sont `planned`, `installed`, `removed`. Le contenu QR est
limité à 512 caractères ; il sert à l'identification, et son contenu exact est conservé.
Les AprilTags utilisent `tag36h11`, identifiants 0–586. Une duplication de motif dans un
chantier produit HTTP 409. La même identité peut avoir un placement par révision.

Chaque réponse distingue `id` (placement) et `markerId` (identité physique). Le client
Web dédié est `createPhysicalMarkersClient`, indépendant du client A/B/C.

## Révisions, conflits et accès

Le remplacement lie la nouvelle révision à l'ancienne en transaction. Les anciens
placements deviennent `reviewStatus: needs-review`, avec motif `model-revision-superseded`,
sans altérer leur pose ni leur support historique. Ils restent consultables et supprimables.
Leur création/modification est bloquée avec HTTP 409. Aucun placement n'est copié
automatiquement : une personne doit sélectionner le support et confirmer une nouvelle
pose sur la nouvelle révision, puis réutiliser explicitement `existingMarkerId`.

`reviewStatus: current` signifie uniquement « rattaché à une révision non remplacée » ;
il ne certifie ni l'installation physique, ni la précision AR, ni l'absence de dépassement
du support (ce contrôle relève du lot 1C).

Les mises à jour et suppressions sont conditionnées par une version d'édition. Les
transactions verrouillent les révisions pour sérialiser remplacement et modification.
Les identités sont protégées contre les créations concurrentes par verrou et index unique.
Les permissions de préparation AR existantes sont réutilisées : organisation, rôle et
appartenance effective au chantier. Les lectures/écritures d'un autre chantier sont
masquées par HTTP 404 ; un membre de l'organisation sans accès chantier reçoit HTTP 403.

## Validation et limites

Les intégrations utilisent NestJS, les routes HTTP réelles, PostgreSQL, le worker web-ifc
et le véritable chargeur Three.js Web. Les fixtures IFC4 en mètres et millimètres contiennent
un mur avec GlobalId et niveau. Les tests contrôlent la pose complète issue d'un sommet
chargé, son enregistrement exact, sa relecture exacte, puis sa conversion vers le visualiseur
à une tolérance de 1e-10. Les positions et quaternions persistés sont comparés sans arrondi.
Les origines nulles, décalées et de grande amplitude sont également contrôlées.

Les tests couvrent aussi CRUD, paramètres AprilTag, doublons, supports invalides, conflits
d'édition, invalidation après remplacement, réassociation explicite et isolation HTTP/SQL.
Ils ne constituent pas une validation terrain et ne démarrent pas le lot 1C.

Les textes US-AR-11300 et US-AR-11400 restent nécessaires à leur vérification formelle.

## Bilan exécuté — 4 décembre 2026

- Migration 000021 appliquée avec succès sur une base PostgreSQL isolée, après les
  migrations 000001 à 000020. La base de développement n'a pas été migrée.
- 25 tests d'intégration API AR réussis, répartis sur quatre fichiers, dont le parcours
  A/B/C historique ; six tests ciblent le véritable chargeur IFC et la conservation des poses.
- 205 tests Web réussis sur 38 fichiers ; 50 tests partagés réussis sur quatre fichiers.
- Compilation complète du monorepo, contrôle TypeScript et ESLint réussis.
- OpenAPI et client Web régénérés ; les sept opérations physiques et leurs corps
  de requête sont présents dans le document exporté.
- Les IFC en mètres et millimètres conservent leurs dimensions et leurs coordonnées
  canoniques avec une origine nulle, décalée et allant jusqu'à plusieurs millions de mètres.
- Le test de pose utilise un sommet effectivement chargé et la rotation mondiale du
  maillage IFC combinée à une orientation locale du marqueur. PostgreSQL conserve
  exactement la position et le quaternion sérialisés ; le retour au visualiseur respecte
  la tolérance numérique déclarée.
- Aucun blocage technique identifié pour le lot 1B. Aucun travail du lot 1C engagé.
