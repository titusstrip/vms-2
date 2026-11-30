#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_HOME
export ANDROID_SDK_ROOT="$ANDROID_HOME"

BUILD_TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
VERSION_NAME="${VERSION_NAME:-4.0.0}"
APK_NAME="vms-stockmap-v${VERSION_NAME}.apk"

DIST_DIR="$ROOT_DIR/dist"
KEYSTORE_PATH="${VMS_KEYSTORE_PATH:-$ANDROID_DIR/build/vms-release.jks}"
KEY_ALIAS="${VMS_KEY_ALIAS:-vms-release}"
KEY_PASS="${VMS_KEY_PASS:-vmsstockmap2026}"

mkdir -p "$DIST_DIR" "$(dirname "$KEYSTORE_PATH")"

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "[1/4] Generating release keystore at $KEYSTORE_PATH..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=VMS StockMap, OU=WMS, O=VMS StockMap, L=Paris, ST=IDF, C=FR" >/dev/null 2>&1
else
  echo "[1/4] Using existing release keystore at $KEYSTORE_PATH"
fi

echo "sdk.dir=$ANDROID_HOME" > "$ANDROID_DIR/local.properties"

GRADLE_BIN="${GRADLE_BIN:-$(command -v gradle || echo /usr/share/gradle/bin/gradle)}"
if [ ! -x "$GRADLE_BIN" ]; then
  echo "ERROR: gradle not found. Install Gradle 8.8+ or set GRADLE_BIN." >&2
  exit 1
fi

echo "[2/4] Building native Android APK (CameraX + Google ML Kit) via Gradle..."
export VMS_KEYSTORE_PATH="$KEYSTORE_PATH"
export VMS_KEY_ALIAS="$KEY_ALIAS"
export VMS_KEY_PASS="$KEY_PASS"

"$GRADLE_BIN" -p "$ANDROID_DIR" :app:assembleRelease --no-daemon

BUILT_APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
if [ ! -f "$BUILT_APK" ]; then
  echo "ERROR: Expected signed APK not found at $BUILT_APK" >&2
  exit 1
fi

echo "[3/4] Copying signed APK to $DIST_DIR/$APK_NAME..."
cp -f "$BUILT_APK" "$DIST_DIR/$APK_NAME"

echo "[4/4] Verifying APK signature and packaged contents..."
"$BUILD_TOOLS/apksigner" verify --verbose "$DIST_DIR/$APK_NAME"

APK_ENTRIES="$(unzip -Z1 "$DIST_DIR/$APK_NAME")"
for required in \
  "assets/www/index.html" \
  "assets/www/css/theme.css" \
  "assets/www/css/components.css" \
  "assets/www/js/app.js" \
  "assets/www/js/barcode.js" \
  "assets/www/js/store.js" \
  "assets/www/js/map3d.js" \
  "assets/www/js/init.js" \
  "lib/arm64-v8a/libbarhopper_v3.so"
do
  if ! grep -qx "$required" <<< "$APK_ENTRIES"; then
    echo "ERROR: Required APK entry missing: $required" >&2
    exit 1
  fi
done
echo "Verified all web assets and native ML Kit Barhopper v3 libraries inside APK."

ls -lh "$DIST_DIR/$APK_NAME"
echo "APK ready: $DIST_DIR/$APK_NAME"
