#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
ANDROID_JAR="${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"

VERSION_NAME="${VERSION_NAME:-3.0.0}"
APK_NAME="vms-stockmap-v${VERSION_NAME}.apk"

BUILD_DIR="$ROOT_DIR/build/apk"
DIST_DIR="$ROOT_DIR/dist"
KEYSTORE_PATH="${VMS_KEYSTORE_PATH:-$ROOT_DIR/build/vms-release.jks}"
KEY_ALIAS="${VMS_KEY_ALIAS:-vms-release}"
KEY_PASS="${VMS_KEY_PASS:-vmsstockmap2026}"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_flat" "$BUILD_DIR/gen" "$BUILD_DIR/obj" "$BUILD_DIR/dex" "$BUILD_DIR/assets" "$DIST_DIR"

echo "[1/6] Preparing web assets..."
cp -R "$ROOT_DIR/www" "$BUILD_DIR/assets/www"

echo "[2/6] Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$ROOT_DIR/android/res" -o "$BUILD_DIR/res_flat/resources.zip"

"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/app-unaligned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT_DIR/android/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  -A "$BUILD_DIR/assets" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --auto-add-overlay \
  "$BUILD_DIR/res_flat/resources.zip"

echo "[3/6] Compiling Java sources..."
javac -source 11 -target 11 \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD_DIR/obj" \
  "$BUILD_DIR/gen/com/stockmap/vms/R.java" \
  "$ROOT_DIR/android/src/com/stockmap/vms/MainActivity.java"

echo "[4/6] Converting bytecode to DEX with d8..."
"$BUILD_TOOLS/d8" \
  --min-api 24 \
  --lib "$ANDROID_JAR" \
  --output "$BUILD_DIR/dex" \
  "$BUILD_DIR"/obj/com/stockmap/vms/*.class

echo "[5/6] Packaging classes.dex and aligning APK..."
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/app-unaligned.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/app-unaligned.apk" "$BUILD_DIR/app-aligned.apk"

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "Generating release keystore at $KEYSTORE_PATH..."
  mkdir -p "$(dirname "$KEYSTORE_PATH")"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=VMS StockMap, OU=WMS, O=VMS StockMap, L=Paris, ST=IDF, C=FR" >/dev/null 2>&1
fi

echo "[6/6] Signing and verifying $APK_NAME..."
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE_PATH" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$DIST_DIR/$APK_NAME" \
  "$BUILD_DIR/app-aligned.apk"

"$BUILD_TOOLS/apksigner" verify --verbose "$DIST_DIR/$APK_NAME"
ls -lh "$DIST_DIR/$APK_NAME"
echo "APK ready: $DIST_DIR/$APK_NAME"
