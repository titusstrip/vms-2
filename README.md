# VMS · StockMap v4.0.0

Application Android & Web hors-ligne de gestion d'entrepôt (WMS/VMS) conçue selon les **fondamentaux du design Apple (Human Interface Guidelines)** : **scanner natif CameraX + Google ML Kit**, **Mapping 3D rectangulaire interactif** dans Pilotage, **fiches produits & emplacements par pastilles couleur**, et **export direct `.json` vérifié SHA-256**.

## Nouveautés v4.0.0

- **Scanner natif Android CameraX + Google ML Kit (100 % hors-ligne, standard industriel)** :
  - Décodeur natif haute précision embarqué dans l'APK : EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF-14, Codabar, QR, DataMatrix, PDF417, Aztec.
  - **Zéro faux chiffre** : vérification stricte de la clé de contrôle **GS1 Mod-10**, filtre de zone centrale du viseur et **consensus obligatoire sur 3 trames concordantes** avant validation.
  - Autofocus matériel continu, tap-to-focus tactile, torche LED et zoom optique `1× / 1.8×`.
  - **Code-barres inconnu** → ouvre automatiquement la **Fiche Produit** pré-remplie pour l'enregistrer immédiatement.
  - **Code-barres ou référence existante** → indique directement **où il se trouve** (emplacements avec pastille couleur + coordonnées sur le **Plan 3D** avec bouton *« Voir en 3D »*).
- **Design fondamentaux Apple (Human Interface Guidelines)** :
  - **Clarté, sobriété, profondeur** : 4 onglets essentiels (`Pilotage`, `Scanner`, `Stock`, `Export`), grands titres SF Pro, listes groupées à séparateurs fins, contrôles segmentés, interrupteurs iOS et feuilles modales épurées (modes Clair & Sombre automatiques).
- **Mapping 3D rectangulaire dans Pilotage** :
  - Environnement rectangulaire configurable (`Colonnes × Rangées × Hauteur`, par défaut `8 × 5 × 4`).
  - Rotation orbitale 360° au doigt/souris, vues `Iso / Dessus / Face`, ajout (`+ Ajouter`) et retrait (`− Enlever` avec gravité et annulation) en 1 geste.
- **Export direct du point `.json` (SHA-256)** :
  - Export en 1 tap depuis Pilotage ou Export (sauvegarde complète : fiches produits, cartons, emplacements, codes couleur, Plan 3D et journal) avec restauration secondaire.

## Installer sur téléphone Android

1. Ouvrez la page **Releases** du dépôt : `https://github.com/titusstrip/vms-2/releases/latest`
2. Téléchargez **`vms-stockmap-v4.0.0.apk`** directement sur votre téléphone Android.
3. Ouvrez le fichier téléchargé pour installer l'application *(si une version précédente est installée avec une autre signature, désinstallez-la avant d'installer v4.0.0)*.

## Développement & Compilation locale

```bash
# Lancer la suite de tests automatisés
npm test

# Tester l'interface web localement
npm run serve

# Compiler et signer l'APK Android (dist/vms-stockmap-v4.0.0.apk)
npm run build:apk
```

## Structure du projet

- `www/` — Interface Apple HIG autonome (HTML, CSS, JS zéro dépendance)
  - `www/js/barcode.js` — Encodeurs SVG & décodeur web de secours durci (consensus multi-trames + GS1)
  - `www/js/store.js` — Store localStorage (`vms_wms_state_v2`), export `.json` SHA-256, état 3D et localisation
  - `www/js/map3d.js` — Moteur Canvas 3D rectangulaire interactif
  - `www/js/app.js` — Application Apple HIG (4 onglets, fiches produits en feuille iOS, pont scanner natif)
- `android/` — Projet Gradle Android (`com.stockmap.vms`, API 24–35)
  - `MainActivity.java` — Conteneur WebView sécurisé + pont `VMSAndroid` (`openNativeScanner`, `saveJsonFile`, thème barres système)
  - `BarcodeScannerActivity.java` — Scanner natif CameraX 1.4.0 + Google ML Kit 17.3.0 (GS1 + ROI + consensus 3 trames)
  - `ScannerOverlayView.java` — Viseur minimaliste Apple avec bague de mise au point tactile
- `scripts/build-apk.sh` — Script Gradle de build, signature et vérification APK
- `tests/` — Tests automatisés Node.js (`node --test`)
