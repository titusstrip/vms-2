'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

test('All www JS files parse cleanly with zero syntax errors', () => {
  const jsFiles = ['barcode.js', 'store.js', 'map3d.js', 'app.js', 'init.js'];
  for (const file of jsFiles) {
    const code = fs.readFileSync(path.join(ROOT, 'www', 'js', file), 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: file }), `Syntax check failed for ${file}`);
  }
});

test('MainActivity ALLOWED_ASSETS matches every local stylesheet and script in index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'www', 'index.html'), 'utf8');
  const java = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'stockmap', 'vms', 'MainActivity.java'),
    'utf8'
  );

  const refs = [];
  for (const m of html.matchAll(/(?:src|href)="(css\/[^"]+|js\/[^"]+)"/g)) {
    refs.push('/' + m[1]);
  }
  assert.ok(refs.length >= 6, 'Expected CSS and JS assets in index.html');
  for (const assetPath of refs) {
    assert.ok(
      java.includes(`"${assetPath}"`),
      `MainActivity.java ALLOWED_ASSETS is missing "${assetPath}"`
    );
    assert.ok(
      fs.existsSync(path.join(ROOT, 'www', assetPath.slice(1))),
      `Missing file www${assetPath}`
    );
  }
  assert.ok(java.includes('openNativeScanner'), 'MainActivity must expose openNativeScanner bridge');
  assert.ok(java.includes('hasNativeScanner'), 'MainActivity must expose hasNativeScanner bridge');
});

test('Gradle Android project declares v4.0.0, CameraX, ML Kit and BarcodeScannerActivity', () => {
  const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /versionCode\s+4/);
  assert.match(gradle, /versionName\s+"4\.0\.0"/);
  assert.match(gradle, /applicationId\s+"com\.stockmap\.vms"/);
  assert.match(gradle, /com\.google\.mlkit:barcode-scanning:17\.3\.0/);
  assert.match(gradle, /androidx\.camera:camera-camera2:1\.4\.0/);

  const manifest = fs.readFileSync(path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:name="\.MainActivity"/);
  assert.match(manifest, /android:name="\.BarcodeScannerActivity"/);
  assert.match(manifest, /android\.permission\.CAMERA/);

  const scannerJava = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'stockmap', 'vms', 'BarcodeScannerActivity.java'),
    'utf8'
  );
  assert.ok(scannerJava.includes('REQUIRED_CONSENSUS_HITS = 3'), 'Native scanner must enforce 3-frame consensus');
  assert.ok(scannerJava.includes('isValidGs1CheckDigit'), 'Native scanner must verify GS1 check digits');
  assert.ok(
    fs.existsSync(path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'stockmap', 'vms', 'ScannerOverlayView.java')),
    'ScannerOverlayView.java must exist'
  );
});
