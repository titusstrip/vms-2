'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { WMSStore, createEmptyState, format3dCoord, sha256Hex } = require('../www/js/store.js');
const Barcode = require('../www/js/barcode.js');

test('Instant JSON export creates SHA-256 verified snapshot including warehouse3d', () => {
  const store = new WMSStore(createEmptyState());
  const ean = Barcode.generateEAN13('376024');
  const prd = store.saveProduct({ sku: 'SKU-100', ean, name: 'Filtre HEPA', unitsPerCarton: 10, unitPriceEur: 25 });
  const loc = store.saveLocation({ code: 'LOC-A01-N1', denomination: 'Allée A · Sol', zone: 'Zone A', colorCodeId: 'cc-std' });
  store.createCartons({ productId: prd.id, count: 1, locationId: loc.id });
  store.add3dBox({ x: 2, y: 1, colorCodeId: 'cc-exp', productId: prd.id, label: prd.sku, barcode: prd.ean, quantity: 10 });

  const exported = store.exportInstantRestorePoint('Inventaire Test', 'Backup complet');
  assert.ok(exported.filename.endsWith('.json'));
  assert.equal(exported.restorePoint.format, 'VMS_STOCKMAP_RESTORE_POINT');
  assert.equal(exported.restorePoint.stats.boxes3dCount, 1);

  const parsed = JSON.parse(exported.json);
  assert.equal(parsed.sha256, sha256Hex(JSON.stringify(parsed.state)));
  assert.equal(parsed.state.warehouse3d.boxes.length, 1);

  // Roundtrip import into a fresh store
  const store2 = new WMSStore(createEmptyState());
  const imported = store2.importRestorePointJSON(exported.json, { restoreNow: true });
  assert.equal(imported.integrity, 'verified');
  assert.equal(store2.state.products.length, 1);
  assert.equal(store2.state.warehouse3d.boxes.length, 1);
  assert.equal(store2.state.warehouse3d.boxes[0].x, 2);
  assert.equal(store2.state.warehouse3d.boxes[0].y, 1);
});

test('3D rectangular warehouse add, stack, gravity removal, undo and resize', () => {
  const store = new WMSStore(createEmptyState());
  const b0 = store.add3dBox({ x: 0, y: 0, label: 'BOX-1', colorCodeId: 'cc-std', quantity: 5 });
  const b1 = store.add3dBox({ x: 0, y: 0, label: 'BOX-2', colorCodeId: 'cc-exp', quantity: 5 });
  const b2 = store.add3dBox({ x: 0, y: 0, label: 'BOX-3', colorCodeId: 'cc-frg', quantity: 5 });
  assert.equal(b0.z, 0);
  assert.equal(b1.z, 1);
  assert.equal(b2.z, 2);
  assert.equal(format3dCoord(b1), 'Col A · Rang 1 · Niv 2');

  // Remove bottom box with gravity: b1 drops to z=0, b2 drops to z=1
  store.remove3dBox(b0.id, { applyGravity: true });
  const stack = store.get3dStackAt(0, 0);
  assert.equal(stack.length, 2);
  assert.equal(stack[0].id, b1.id);
  assert.equal(stack[0].z, 0);
  assert.equal(stack[1].id, b2.id);
  assert.equal(stack[1].z, 1);

  // Undo restores all 3 boxes at original levels
  store.undoLast3dAction();
  assert.equal(store.get3dStackAt(0, 0).length, 3);

  // Resize trims out-of-bounds boxes cleanly
  store.add3dBox({ x: 7, y: 4, label: 'CORNER' });
  const res = store.updateWarehouse3dDimensions({ cols: 6, rows: 4, levels: 3 });
  assert.equal(res.removedCount, 1);
  assert.equal(store.getWarehouse3d().cols, 6);
  assert.equal(store.getWarehouse3d().rows, 4);
});

test('High Standard VMS lookup reports unknown vs existing product across rack and 3D', () => {
  const store = new WMSStore(createEmptyState());
  const unknownEan = Barcode.generateEAN13('376024');

  // 1. Unknown barcode -> found: false (triggers auto product sheet in UI)
  const missing = store.lookupCodeLocationReport(unknownEan);
  assert.equal(missing.found, false);
  assert.equal(missing.normalizedCode, unknownEan);

  // 2. Register product + rack location + 3D position
  const prd = store.saveProduct({ sku: 'REF-VIS', ean: unknownEan, name: 'Boîte Vis Inox', unitsPerCarton: 20 });
  const loc = store.saveLocation({ code: 'LOC-B02-N1', denomination: 'Allée B · Travée 02', zone: 'Zone B', colorCodeId: 'cc-exp' });
  store.createCartons({ productId: prd.id, count: 1, locationId: loc.id });
  const b3d = store.add3dBox({ x: 3, y: 2, productId: prd.id, label: prd.sku, barcode: prd.ean, quantity: 20 });

  // 3. Re-scan EAN -> found: true with BOTH rack location and 3D position!
  const foundByEan = store.lookupCodeLocationReport(unknownEan);
  assert.equal(foundByEan.found, true);
  assert.equal(foundByEan.entityType, 'product');
  assert.equal(foundByEan.locations.length, 1);
  assert.equal(foundByEan.locations[0].code, 'LOC-B02-N1');
  assert.equal(foundByEan.boxes3d.length, 1);
  assert.equal(foundByEan.boxes3d[0].id, b3d.id);

  // 4. Re-scan SKU -> same localization!
  const foundBySku = store.lookupCodeLocationReport('ref-vis');
  assert.equal(foundBySku.found, true);
  assert.equal(foundBySku.product.id, prd.id);
  assert.equal(foundBySku.locations[0].code, 'LOC-B02-N1');

  // 5. Re-scan GS1-128 containing the EAN -> still finds it!
  const foundByGs1 = store.lookupCodeLocationReport(`(01)0${unknownEan}(10)L2026`);
  assert.equal(foundByGs1.found, true);
  assert.equal(foundByGs1.product.id, prd.id);
});
