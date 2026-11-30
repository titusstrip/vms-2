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
    path.join(ROOT, 'android', 'src', 'com', 'stockmap', 'vms', 'MainActivity.java'),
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
});

test('AndroidManifest declares versionName 3.0.0 and versionCode 3', () => {
  const manifest = fs.readFileSync(path.join(ROOT, 'android', 'AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:versionCode="3"/);
  assert.match(manifest, /android:versionName="3\.0\.0"/);
  assert.match(manifest, /package="com\.stockmap\.vms"/);
});
