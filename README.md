# VMS · StockMap v3.0.0

Application Android & Web hors-ligne de gestion d'entrepôt (WMS/VMS) pour TPE/PME : **High Standard Scanning System VMS**, **Mapping 3D rectangulaire interactif** dans Pilotage, **fiches produits & emplacements par code couleur**, et **export direct `.json` vérifié SHA-256**.

## Nouveautés v3.0.0

- **Export direct du point `.json` (SHA-256)** :
  - Bouton **« Exporter le point (.json) »** en 1 clic depuis l'en-tête, l'onglet **Pilotage** et l'onglet **Export** (enregistrement natif sur Android via le sélecteur système, sans aucune permission stockage intrusive).
  - Sauvegarde complète : fiches produits, cartons, emplacements, codes couleur, **plan 3D rectangulaire** et journal de traçabilité.
  - Possibilité secondaire de restaurer un fichier `.json` exporté précédemment.
- **High Standard Scanning System VMS** :
  - Moteur hybride **Hardware `BarcodeDetector` (1D/2D + cadre de verrouillage temps réel)** + **décodeur optique HD pur JS** (Code 128 A/B/C, EAN-13, UPC-A, EAN-8, ITF-14 logistique, Code 39) avec débruitage vertical, scanlines inclinées (±5°), normalisation GS1-128, autofocus continu, torche LED, zoom et télémétrie FPS/latence.
  - **Code-barres inconnu** → allume automatiquement la **Fiche Produit** pré-remplie (EAN + SKU auto + option de placement immédiat en rack ou en 3D) pour l'enregistrer en un geste.
  - **Code-barres ou référence déjà existante** → indique immédiatement et clairement **où il se trouve** (emplacements avec code couleur & dénomination, positions sur le **Plan 3D** avec bouton *« Voir en 3D »*, ou file du quai réception).
- **Mapping 3D rectangulaire dans Pilotage** :
  - Environnement rectangulaire configurable (`Colonnes × Rangées × Hauteur d'empilement`, par défaut `8 × 5 × 4`).
  - Rotation orbitale 360° au doigt/souris, zoom pincement/molette, vues préréglées (`3D Iso`, `Dessus`, `Face`).
  - Ajout (`+ Ajouter carton`) et retrait (`− Enlever carton`, avec gravité optionnelle et annulation `Undo`) en 1 tap, lié à vos fiches produits et codes couleur.

## Installer sur téléphone Android

1. Ouvrez la page **Releases** du dépôt : `https://github.com/titusstrip/vms-2/releases/latest`
2. Téléchargez **`vms-stockmap-v3.0.0.apk`** directement sur votre Android.
3. Ouvrez le fichier téléchargé pour installer l'application *(si `vms-stockmap-v2.0.0` est déjà installé avec une autre signature, désinstallez v2.0.0 avant d'installer v3.0.0)*.

## Développement & Compilation locale

```bash
# Lancer la suite de tests unitaires
npm test

# Tester l'interface web localement
npm run serve

# Compiler et signer l'APK Android (dist/vms-stockmap-v3.0.0.apk)
npm run build:apk
```

## Structure du projet

- `www/` — Application web/WebView autonome (HTML, CSS, JS zéro dépendance)
  - `www/js/barcode.js` — High Standard Scanning System VMS (encodeurs SVG + décodeurs natif & optique HD)
  - `www/js/store.js` — Store localStorage, export `.json` SHA-256, état 3D et résolution de localisation
  - `www/js/map3d.js` — Moteur Canvas 3D rectangulaire interactif
  - `www/js/app.js` — Interface applicative complète
- `android/` — Conteneur Android WebView durci (`com.stockmap.vms`, API 24–35)
- `scripts/build-apk.sh` — Script de build & signature APK (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`)
- `tests/` — Tests automatisés Node.js (`node --test`)
