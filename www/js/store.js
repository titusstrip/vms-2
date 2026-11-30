/**
 * Couche métier, Export JSON SHA-256, Mapping 3D & Analytique TPE/PME — VMS · StockMap v3.0
 * - Zéro mode démo : démarrage vierge prêt pour la production
 * - Export instantané de points de restauration JSON vérifiés par empreinte SHA-256
 * - Environnement Mapping 3D rectangulaire persistant (ajout / retrait / empilement de cartons)
 * - Résolution code-barres High Standard VMS (EAN-13/8, UPC-A, Code 128, ITF-14, GS1-128, 3D + Emplacements)
 * - Sécurité durcie : validation de schéma, anti-prototype-pollution, neutralisation CSV (CWE-1236)
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'vms_wms_state_v2';
  const RESTORE_POINTS_KEY = 'vms_wms_restore_points_v2';
  const MAX_RESTORE_POINTS = 25;

  const BarcodeRef =
    typeof module !== 'undefined' && module.exports
      ? require('./barcode.js')
      : global.BarcodeEngine;

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function colIndexToLabel(x) {
    const idx = Math.max(0, Math.min(25, parseInt(x, 10) || 0));
    return String.fromCharCode(65 + idx);
  }

  function format3dCoord(box) {
    if (!box) return '';
    return `Col ${colIndexToLabel(box.x)} · Rang ${Number(box.y) + 1} · Niv ${Number(box.z) + 1}`;
  }

  // SHA-256 pur JS (RFC 6234 / FIPS 180-4) pour empreintes d'intégrité synchrone hors-ligne
  const SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str));
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));

    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  // =========================================================================
  // ÉTAT VIERGE DE PRODUCTION (ZÉRO DONNÉE DÉMO)
  // =========================================================================
  function createEmptyWarehouse3d() {
    return {
      cols: 8,
      rows: 5,
      levels: 4,
      boxes: []
    };
  }

  function createEmptyState() {
    return {
      version: 3,
      company: {
        name: 'Mon Entrepôt',
        site: 'Site Principal',
        currency: '€'
      },
      nextCartonSeq: 1,
      colorCodes: [
        { id: 'cc-std', code: 'STD', name: 'Bleu Standard', hex: '#2563EB', description: 'Stockage courant · Allées principales' },
        { id: 'cc-exp', code: 'EXP', name: 'Vert Express', hex: '#16A34A', description: 'Forte rotation · Zone picking rapide' },
        { id: 'cc-frg', code: 'FRG', name: 'Orange Fragile', hex: '#EA580C', description: 'Manutention délicate' },
        { id: 'cc-frd', code: 'FRD', name: 'Cyan Froid', hex: '#0891B2', description: 'Température dirigée' },
        { id: 'cc-qua', code: 'QUA', name: 'Rouge Quarantaine', hex: '#DC2626', description: 'Contrôle qualité · Blocage / litige' }
      ],
      locations: [],
      products: [],
      cartons: [],
      movements: [],
      warehouse3d: createEmptyWarehouse3d()
    };
  }

  // =========================================================================
  // VALIDATEURS & SANITIZERS SÉCURITÉ (CWE-79, CWE-20, CWE-1321)
  // =========================================================================
  const VALID_PRODUCT_STATUS = new Set(['actif', 'reappro', 'bloque', 'archive']);
  const VALID_CARTON_STATUS = new Set(['stocke', 'reception', 'preparation', 'expedie']);
  const VALID_MOV_TYPES = new Set(['reception', 'liaison', 'transfert', 'prelevement', 'expedition', 'modification']);
  const MAX_ITEMS = 5000;

  function safeHex(val, fallback) {
    const s = String(val || '').trim();
    return /^#[0-9A-Fa-f]{6}$/.test(s) ? s.toUpperCase() : (fallback || '#2563EB');
  }

  function safePhotoDataUrl(val) {
    const s = String(val || '').trim();
    if (!s || s.length > 250000) return '';
    return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';
  }

  function safeStr(val, maxLen) {
    return String(val == null ? '' : val).trim().slice(0, maxLen || 200);
  }

  function safeParseJSON(text) {
    if (typeof text !== 'string') return text;
    return JSON.parse(text, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    });
  }

  function sanitizeWarehouse3d(raw3d, validColorIds, fallbackColorId) {
    const src = raw3d && typeof raw3d === 'object' ? raw3d : {};
    const cols = Math.max(3, Math.min(16, parseInt(src.cols, 10) || 8));
    const rows = Math.max(3, Math.min(12, parseInt(src.rows, 10) || 5));
    const levels = Math.max(1, Math.min(6, parseInt(src.levels, 10) || 4));
    const seenCoords = new Set();
    const boxes = [];

    if (Array.isArray(src.boxes)) {
      for (let i = 0; i < Math.min(src.boxes.length, 1500); i++) {
        const b = src.boxes[i];
        if (!b || typeof b !== 'object') continue;
        const x = parseInt(b.x, 10);
        const y = parseInt(b.y, 10);
        const z = parseInt(b.z, 10);
        if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) continue;
        if (x < 0 || x >= cols || y < 0 || y >= rows || z < 0 || z >= levels) continue;
        const key = `${x},${y},${z}`;
        if (seenCoords.has(key)) continue;
        seenCoords.add(key);
        boxes.push({
          id: safeStr(b.id, 64) || `box3d-${i}`,
          x,
          y,
          z,
          colorCodeId: validColorIds.has(b.colorCodeId) ? b.colorCodeId : fallbackColorId,
          label: safeStr(b.label, 80) || `CTN-${colIndexToLabel(x)}${y + 1}-${z + 1}`,
          barcode: safeStr(b.barcode, 64).toUpperCase(),
          productId: safeStr(b.productId, 64),
          cartonId: safeStr(b.cartonId, 64),
          quantity: Math.max(1, Math.min(1000000, parseInt(b.quantity, 10) || 1)),
          notes: safeStr(b.notes, 200),
          createdAt: safeStr(b.createdAt, 40) || new Date().toISOString()
        });
      }
    }

    return { cols, rows, levels, boxes };
  }

  function sanitizeState(parsed) {
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.colorCodes) ||
      !Array.isArray(parsed.locations) ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.cartons)
    ) {
      throw new Error('Structure JSON VMS invalide (colorCodes, locations, products ou cartons manquants).');
    }

    const colorCodes = parsed.colorCodes.slice(0, 100).map((c, idx) => ({
      id: safeStr(c && c.id, 64) || `cc-${idx}`,
      code: safeStr(c && c.code, 6).toUpperCase() || `C${idx}`,
      name: safeStr(c && c.name, 80) || 'Zone',
      hex: safeHex(c && c.hex, '#2563EB'),
      description: safeStr(c && c.description, 200)
    }));
    if (colorCodes.length === 0) {
      colorCodes.push({ id: 'cc-std', code: 'STD', name: 'Bleu Standard', hex: '#2563EB', description: 'Stockage courant' });
    }

    const validColorIds = new Set(colorCodes.map((c) => c.id));
    const fallbackColorId = colorCodes[0].id;

    const locations = parsed.locations.slice(0, MAX_ITEMS).map((l, idx) => ({
      id: safeStr(l && l.id, 64) || `loc-${idx}`,
      code: safeStr(l && l.code, 40).toUpperCase() || `LOC-${idx}`,
      denomination: safeStr(l && l.denomination, 160) || 'Emplacement',
      zone: safeStr(l && l.zone, 60) || 'Zone A',
      aisle: safeStr(l && l.aisle, 12).toUpperCase(),
      bay: safeStr(l && l.bay, 12),
      level: safeStr(l && l.level, 12).toUpperCase(),
      colorCodeId: validColorIds.has(l && l.colorCodeId) ? l.colorCodeId : fallbackColorId,
      maxCartons: Math.max(1, Math.min(1000, parseInt(l && l.maxCartons, 10) || 4)),
      maxWeightKg: Math.max(10, Math.min(50000, parseFloat(l && l.maxWeightKg) || 150)),
      notes: safeStr(l && l.notes, 240)
    }));
    const validLocIds = new Set(locations.map((l) => l.id));

    const products = parsed.products.slice(0, MAX_ITEMS).map((p, idx) => ({
      id: safeStr(p && p.id, 64) || `prd-${idx}`,
      sku: safeStr(p && p.sku, 48).toUpperCase() || `SKU-${idx}`,
      ean: safeStr(p && p.ean, 32),
      name: safeStr(p && p.name, 160) || 'Produit',
      category: safeStr(p && p.category, 80) || 'Général',
      brand: safeStr(p && p.brand, 80),
      supplier: safeStr(p && p.supplier, 100),
      supplierRef: safeStr(p && p.supplierRef, 64),
      description: safeStr(p && p.description, 1000),
      status: VALID_PRODUCT_STATUS.has(p && p.status) ? p.status : 'actif',
      unitsPerCarton: Math.max(1, Math.min(100000, parseInt(p && p.unitsPerCarton, 10) || 1)),
      cartonsPerPallet: Math.max(1, Math.min(10000, parseInt(p && p.cartonsPerPallet, 10) || 24)),
      unitWeightKg: Math.max(0, Math.min(10000, parseFloat(p && p.unitWeightKg) || 0)),
      cartonWeightKg: Math.max(0, Math.min(50000, parseFloat(p && p.cartonWeightKg) || 0)),
      lengthCm: Math.max(0, Math.min(1000, parseFloat(p && p.lengthCm) || 0)),
      widthCm: Math.max(0, Math.min(1000, parseFloat(p && p.widthCm) || 0)),
      heightCm: Math.max(0, Math.min(1000, parseFloat(p && p.heightCm) || 0)),
      minStock: Math.max(0, Math.min(10000000, parseInt(p && p.minStock, 10) || 0)),
      targetStock: Math.max(0, Math.min(10000000, parseInt(p && p.targetStock, 10) || 0)),
      unitPriceEur: Math.max(0, Math.min(10000000, parseFloat(p && p.unitPriceEur) || 0)),
      handlingTags: Array.isArray(p && p.handlingTags)
        ? p.handlingTags.slice(0, 16).map((t) => safeStr(t, 40)).filter(Boolean)
        : [],
      preferredColorCodeId: validColorIds.has(p && p.preferredColorCodeId) ? p.preferredColorCodeId : '',
      photoDataUrl: safePhotoDataUrl(p && p.photoDataUrl),
      createdAt: safeStr(p && p.createdAt, 40) || new Date().toISOString(),
      updatedAt: safeStr(p && p.updatedAt, 40) || new Date().toISOString()
    }));

    const cartons = parsed.cartons.slice(0, MAX_ITEMS).map((c, idx) => ({
      id: safeStr(c && c.id, 64) || `ctn-${idx}`,
      barcode: safeStr(c && c.barcode, 64).toUpperCase() || `CTN-${idx}`,
      productId: safeStr(c && c.productId, 64),
      quantity: Math.max(0, Math.min(1000000, parseInt(c && c.quantity, 10) || 0)),
      initialQuantity: Math.max(1, Math.min(1000000, parseInt(c && c.initialQuantity, 10) || 1)),
      lotNumber: safeStr(c && c.lotNumber, 64),
      expiryDate: safeStr(c && c.expiryDate, 20),
      status: VALID_CARTON_STATUS.has(c && c.status) ? c.status : 'reception',
      locationId: c && c.locationId && validLocIds.has(c.locationId) ? c.locationId : null,
      notes: safeStr(c && c.notes, 240),
      createdAt: safeStr(c && c.createdAt, 40) || new Date().toISOString(),
      updatedAt: safeStr(c && c.updatedAt, 40) || new Date().toISOString()
    }));

    const movements = Array.isArray(parsed.movements)
      ? parsed.movements.slice(0, 500).map((m, idx) => ({
          id: safeStr(m && m.id, 64) || `mov-${idx}`,
          timestamp: safeStr(m && m.timestamp, 40) || new Date().toISOString(),
          type: VALID_MOV_TYPES.has(m && m.type) ? m.type : 'modification',
          cartonBarcode: safeStr(m && m.cartonBarcode, 64),
          productId: safeStr(m && m.productId, 64),
          productName: safeStr(m && m.productName, 160),
          fromLocationId: m && m.fromLocationId && validLocIds.has(m.fromLocationId) ? m.fromLocationId : null,
          toLocationId: m && m.toLocationId && validLocIds.has(m.toLocationId) ? m.toLocationId : null,
          quantityDelta: parseInt(m && m.quantityDelta, 10) || 0,
          note: safeStr(m && m.note, 240)
        }))
      : [];

    const company = parsed.company && typeof parsed.company === 'object'
      ? {
          name: safeStr(parsed.company.name, 80) || 'Mon Entrepôt',
          site: safeStr(parsed.company.site, 80) || 'Site Principal',
          currency: safeStr(parsed.company.currency, 6) || '€'
        }
      : { name: 'Mon Entrepôt', site: 'Site Principal', currency: '€' };

    const warehouse3d = sanitizeWarehouse3d(parsed.warehouse3d, validColorIds, fallbackColorId);

    return {
      version: 3,
      company,
      nextCartonSeq: Math.max(1, parseInt(parsed.nextCartonSeq, 10) || cartons.length + 1),
      colorCodes,
      locations,
      products,
      cartons,
      movements,
      warehouse3d
    };
  }

  class WMSStore {
    constructor(initialState) {
      this.state = initialState ? sanitizeState(safeParseJSON(JSON.stringify(initialState))) : this._loadLocal();
      this.restorePoints = this._loadRestorePoints();
      this.listeners = new Set();
      this.lastUndoAction = null;
      this.lastUndo3d = null;
      this.apiEnabled = false;
    }

    _loadLocal() {
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) return sanitizeState(safeParseJSON(raw));
        }
      } catch (_) {}
      return createEmptyState();
    }

    _loadRestorePoints() {
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(RESTORE_POINTS_KEY);
          if (raw) {
            const arr = safeParseJSON(raw);
            if (Array.isArray(arr)) return arr.slice(0, MAX_RESTORE_POINTS);
          }
        }
      } catch (_) {}
      return [];
    }

    _saveRestorePoints() {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(RESTORE_POINTS_KEY, JSON.stringify(this.restorePoints.slice(0, MAX_RESTORE_POINTS)));
        }
      } catch (_) {}
    }

    async trySyncFromApi() {
      if (typeof fetch === 'undefined') return false;
      try {
        const res = await fetch('/api/state', { headers: { Accept: 'application/json' } });
        if (!res.ok) return false;
        const text = await res.text();
        const data = safeParseJSON(text);
        this.apiEnabled = true;
        if (data && Array.isArray(data.colorCodes) && (data.products?.length || data.locations?.length)) {
          this.state = sanitizeState(data);
          this._saveLocalOnly();
          this._emit();
        }
        return true;
      } catch (_) {
        this.apiEnabled = false;
        return false;
      }
    }

    _saveLocalOnly() {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        }
      } catch (_) {}
    }

    _pushApi() {
      if (!this.apiEnabled || typeof fetch === 'undefined') return;
      fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.state)
      }).catch(() => {});
    }

    _persist() {
      this._saveLocalOnly();
      this._pushApi();
      this._emit();
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit() {
      for (const fn of this.listeners) {
        try { fn(this.state); } catch (err) { console.error('WMSStore listener error:', err); }
      }
    }

    updateCompany({ name, site, currency }) {
      this.state.company = {
        name: safeStr(name, 80) || 'Mon Entrepôt',
        site: safeStr(site, 80) || 'Site Principal',
        currency: safeStr(currency, 6) || '€'
      };
      this._persist();
      return this.state.company;
    }

    clearAllData() {
      const hasData =
        this.state.products.length ||
        this.state.locations.length ||
        this.state.cartons.length ||
        (this.state.warehouse3d && this.state.warehouse3d.boxes.length);
      if (hasData) {
        this.createRestorePoint('Auto · Avant réinitialisation', 'Sauvegarde automatique de sécurité', true);
      }
      const company = { ...this.state.company };
      this.state = createEmptyState();
      this.state.company = company;
      this.lastUndoAction = null;
      this.lastUndo3d = null;
      this._persist();
    }

    // --------------------- POINTS DE RESTAURATION EXPORTABLES (.JSON) ---------------------

    listRestorePoints() {
      return this.restorePoints;
    }

    _computeSnapshotStats(st) {
      const activeCartons = st.cartons.filter((c) => c.status !== 'expedie');
      const totalUnits = activeCartons.reduce((s, c) => s + (Number(c.quantity) || 0), 0);
      const prdPrice = new Map(st.products.map((p) => [p.id, Number(p.unitPriceEur) || 0]));
      const totalValueEur = Number(
        activeCartons.reduce((s, c) => s + (Number(c.quantity) || 0) * (prdPrice.get(c.productId) || 0), 0).toFixed(2)
      );
      const boxes3dCount = st.warehouse3d && Array.isArray(st.warehouse3d.boxes) ? st.warehouse3d.boxes.length : 0;
      return {
        productsCount: st.products.length,
        locationsCount: st.locations.length,
        cartonsCount: activeCartons.length,
        boxes3dCount,
        totalUnits,
        totalValueEur
      };
    }

    createRestorePoint(name, note, isAuto) {
      const cleanState = sanitizeState(safeParseJSON(JSON.stringify(this.state)));
      const serializedState = JSON.stringify(cleanState);
      const sha256 = sha256Hex(serializedState);
      const stats = this._computeSnapshotStats(cleanState);
      const rp = {
        id: uid('rp'),
        format: 'VMS_STOCKMAP_RESTORE_POINT',
        version: 3,
        name: safeStr(name, 100) || `Export ${new Date().toLocaleDateString('fr-FR')}`,
        note: safeStr(note, 240),
        isAuto: Boolean(isAuto),
        createdAt: new Date().toISOString(),
        companyName: cleanState.company.name,
        sha256,
        sizeBytes: serializedState.length,
        stats,
        state: cleanState
      };
      this.restorePoints.unshift(rp);
      if (this.restorePoints.length > MAX_RESTORE_POINTS) {
        this.restorePoints.length = MAX_RESTORE_POINTS;
      }
      this._saveRestorePoints();
      this._emit();
      return rp;
    }

    /**
     * Crée un point de restauration horodaté + renvoie immédiatement son contenu .json prêt à exporter.
     */
    exportInstantRestorePoint(name, note) {
      const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
      const label = safeStr(name, 100) || `Point VMS ${new Date().toLocaleDateString('fr-FR')} ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
      const rp = this.createRestorePoint(label, note || 'Export JSON direct vérifié SHA-256', false);
      const json = JSON.stringify(rp, null, 2);
      const slug = label.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || stamp;
      const filename = `vms_stockmap_${slug}_${stamp}.json`;
      return { restorePoint: rp, json, filename };
    }

    exportRestorePoint(id) {
      const rp = this.restorePoints.find((r) => r.id === id);
      if (!rp) throw new Error('Point de restauration introuvable.');
      return JSON.stringify(rp, null, 2);
    }

    applyRestorePoint(id) {
      const rp = this.restorePoints.find((r) => r.id === id);
      if (!rp) throw new Error('Point de restauration introuvable.');
      if (this.state.products.length || this.state.locations.length || this.state.cartons.length || this.state.warehouse3d.boxes.length) {
        this.createRestorePoint(`Auto · Avant restauration (${rp.name})`, 'Point de sécurité automatique', true);
      }
      this.state = sanitizeState(safeParseJSON(JSON.stringify(rp.state)));
      this.lastUndoAction = null;
      this.lastUndo3d = null;
      this._persist();
      return rp;
    }

    deleteRestorePoint(id) {
      this.restorePoints = this.restorePoints.filter((r) => r.id !== id);
      this._saveRestorePoints();
      this._emit();
    }

    importRestorePointJSON(jsonText, options) {
      const opts = options || {};
      const parsed = typeof jsonText === 'string' ? safeParseJSON(jsonText) : jsonText;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Fichier de restauration illisible.');
      }

      let rawState;
      let integrity = 'legacy';
      let name = 'Point importé';
      let note = '';

      if (parsed.format === 'VMS_STOCKMAP_RESTORE_POINT' && parsed.state) {
        rawState = parsed.state;
        name = safeStr(parsed.name, 100) || 'Point importé';
        note = safeStr(parsed.note, 240);
        const cleanCheck = sanitizeState(rawState);
        // Vérifier le hash tel quel OU sur l'état v2/v3 source
        const expectedHash = sha256Hex(JSON.stringify(cleanCheck));
        const rawSourceHash = sha256Hex(JSON.stringify(rawState));
        integrity = parsed.sha256 && (parsed.sha256 === expectedHash || parsed.sha256 === rawSourceHash) ? 'verified' : 'modified';
        rawState = cleanCheck;
      } else {
        rawState = sanitizeState(parsed);
        name = `Import du ${new Date().toLocaleDateString('fr-FR')}`;
      }

      const serialized = JSON.stringify(rawState);
      const rp = {
        id: uid('rp'),
        format: 'VMS_STOCKMAP_RESTORE_POINT',
        version: 3,
        name,
        note: note || (integrity === 'verified' ? 'Empreinte SHA-256 vérifiée' : 'Importé depuis fichier JSON'),
        isAuto: false,
        createdAt: safeStr(parsed.createdAt, 40) || new Date().toISOString(),
        companyName: rawState.company.name,
        sha256: sha256Hex(serialized),
        sizeBytes: serialized.length,
        stats: this._computeSnapshotStats(rawState),
        state: rawState
      };

      this.restorePoints.unshift(rp);
      if (this.restorePoints.length > MAX_RESTORE_POINTS) {
        this.restorePoints.length = MAX_RESTORE_POINTS;
      }
      this._saveRestorePoints();

      if (opts.restoreNow) {
        if (this.state.products.length || this.state.locations.length || this.state.cartons.length || this.state.warehouse3d.boxes.length) {
          this.createRestorePoint('Auto · Avant import', 'Point de sécurité avant import externe', true);
        }
        this.state = sanitizeState(safeParseJSON(serialized));
        this.lastUndoAction = null;
        this.lastUndo3d = null;
        this._persist();
      } else {
        this._emit();
      }

      return { restorePoint: rp, integrity };
    }

    importStateJSON(jsonText) {
      const res = this.importRestorePointJSON(jsonText, { restoreNow: true });
      return res.restorePoint;
    }

    exportStateJSON() {
      return JSON.stringify(this.state, null, 2);
    }

    // --------------------- MAPPING 3D RECTANGULAIRE (PILOTAGE) ---------------------

    getWarehouse3d() {
      if (!this.state.warehouse3d) {
        this.state.warehouse3d = createEmptyWarehouse3d();
      }
      return this.state.warehouse3d;
    }

    getWarehouse3dStats() {
      const w3d = this.getWarehouse3d();
      const capacity = w3d.cols * w3d.rows * w3d.levels;
      const totalBoxes = w3d.boxes.length;
      const occupiedCellsSet = new Set(w3d.boxes.map((b) => `${b.x},${b.y}`));
      const totalCells = w3d.cols * w3d.rows;
      return {
        cols: w3d.cols,
        rows: w3d.rows,
        levels: w3d.levels,
        totalBoxes,
        capacity,
        fillPct: capacity > 0 ? Math.min(100, Math.round((totalBoxes / capacity) * 100)) : 0,
        occupiedCells: occupiedCellsSet.size,
        totalCells
      };
    }

    updateWarehouse3dDimensions({ cols, rows, levels }) {
      const w3d = this.getWarehouse3d();
      const newCols = Math.max(3, Math.min(16, parseInt(cols, 10) || w3d.cols));
      const newRows = Math.max(3, Math.min(12, parseInt(rows, 10) || w3d.rows));
      const newLevels = Math.max(1, Math.min(6, parseInt(levels, 10) || w3d.levels));

      const removedCount = w3d.boxes.filter(
        (b) => b.x >= newCols || b.y >= newRows || b.z >= newLevels
      ).length;

      w3d.cols = newCols;
      w3d.rows = newRows;
      w3d.levels = newLevels;
      if (removedCount > 0) {
        w3d.boxes = w3d.boxes.filter((b) => b.x < newCols && b.y < newRows && b.z < newLevels);
      }
      this._persist();
      return { warehouse3d: w3d, removedCount };
    }

    get3dStackAt(x, y) {
      const w3d = this.getWarehouse3d();
      return w3d.boxes
        .filter((b) => b.x === x && b.y === y)
        .sort((a, b) => a.z - b.z);
    }

    get3dBox(id) {
      return this.getWarehouse3d().boxes.find((b) => b.id === id) || null;
    }

    find3dBoxesForProduct(productId) {
      if (!productId) return [];
      return this.getWarehouse3d().boxes.filter((b) => b.productId === productId);
    }

    find3dBoxesByCode(rawCode) {
      const q = String(rawCode || '').trim().toUpperCase();
      if (!q) return [];
      return this.getWarehouse3d().boxes.filter(
        (b) => (b.barcode && b.barcode.toUpperCase() === q) || (b.label && b.label.toUpperCase() === q)
      );
    }

    findFirstFree3dSlot() {
      const w3d = this.getWarehouse3d();
      for (let z = 0; z < w3d.levels; z++) {
        for (let y = 0; y < w3d.rows; y++) {
          for (let x = 0; x < w3d.cols; x++) {
            const occupied = w3d.boxes.some((b) => b.x === x && b.y === y && b.z === z);
            if (!occupied) return { x, y, z };
          }
        }
      }
      return null;
    }

    add3dBox(data) {
      const w3d = this.getWarehouse3d();
      const x = parseInt(data.x, 10);
      const y = parseInt(data.y, 10);
      if (Number.isNaN(x) || Number.isNaN(y) || x < 0 || x >= w3d.cols || y < 0 || y >= w3d.rows) {
        throw new Error('Coordonnée 3D hors de l\'environnement rectangulaire.');
      }

      const stack = this.get3dStackAt(x, y);
      let z;
      if (data.z !== undefined && data.z !== null && data.z !== '') {
        z = parseInt(data.z, 10);
        if (Number.isNaN(z) || z < 0 || z >= w3d.levels) {
          throw new Error(`Niveau 3D invalide (1..${w3d.levels}).`);
        }
        if (stack.some((b) => b.z === z)) {
          throw new Error(`La case ${colIndexToLabel(x)}${y + 1} niveau ${z + 1} est déjà occupée.`);
        }
      } else {
        // Trouver le premier étage libre sur cette colonne (empilement naturel)
        z = 0;
        while (z < w3d.levels && stack.some((b) => b.z === z)) z++;
        if (z >= w3d.levels) {
          throw new Error(`Pile pleine en ${colIndexToLabel(x)}${y + 1} (hauteur max ${w3d.levels} niveaux).`);
        }
      }

      const product = data.productId ? this.getProduct(data.productId) : null;
      const fallbackColorId = (product && product.preferredColorCodeId) || this.state.colorCodes[0].id;
      const validColor = this.getColorCode(data.colorCodeId) ? data.colorCodeId : fallbackColorId;

      const label =
        safeStr(data.label, 80) ||
        (product ? product.sku : `CTN-${colIndexToLabel(x)}${y + 1}-N${z + 1}`);
      const barcode = safeStr(data.barcode || (product ? product.ean : ''), 64).toUpperCase();
      const quantity = Math.max(1, parseInt(data.quantity, 10) || (product ? product.unitsPerCarton : 1));

      const box = {
        id: uid('b3d'),
        x,
        y,
        z,
        colorCodeId: validColor,
        label,
        barcode,
        productId: product ? product.id : '',
        cartonId: safeStr(data.cartonId, 64),
        quantity,
        notes: safeStr(data.notes, 200),
        createdAt: new Date().toISOString()
      };

      w3d.boxes.push(box);
      this.lastUndo3d = { type: 'add', boxId: box.id };

      this._logMovement({
        type: 'liaison',
        cartonBarcode: box.barcode || box.label,
        productId: box.productId,
        productName: product ? product.name : box.label,
        fromLocationId: null,
        toLocationId: null,
        quantityDelta: quantity,
        note: `Mapping 3D · Ajout en ${format3dCoord(box)}`
      });

      this._persist();
      return box;
    }

    remove3dBox(id, options) {
      const opts = options || {};
      const applyGravity = opts.applyGravity !== false;
      const w3d = this.getWarehouse3d();
      const idx = w3d.boxes.findIndex((b) => b.id === id);
      if (idx === -1) throw new Error('Carton 3D introuvable.');

      const removed = w3d.boxes[idx];
      const snapshotBefore = w3d.boxes.map((b) => ({ ...b }));
      w3d.boxes.splice(idx, 1);

      if (applyGravity) {
        for (const b of w3d.boxes) {
          if (b.x === removed.x && b.y === removed.y && b.z > removed.z) {
            b.z -= 1;
          }
        }
      }

      this.lastUndo3d = { type: 'remove', prevBoxes: snapshotBefore, removedBox: removed };

      const product = removed.productId ? this.getProduct(removed.productId) : null;
      this._logMovement({
        type: 'prelevement',
        cartonBarcode: removed.barcode || removed.label,
        productId: removed.productId,
        productName: product ? product.name : removed.label,
        fromLocationId: null,
        toLocationId: null,
        quantityDelta: -removed.quantity,
        note: `Mapping 3D · Retrait depuis ${format3dCoord(removed)}`
      });

      this._persist();
      return removed;
    }

    undoLast3dAction() {
      if (!this.lastUndo3d) throw new Error('Aucune action 3D récente à annuler.');
      const act = this.lastUndo3d;
      const w3d = this.getWarehouse3d();
      if (act.type === 'add') {
        w3d.boxes = w3d.boxes.filter((b) => b.id !== act.boxId);
      } else if (act.type === 'remove' && Array.isArray(act.prevBoxes)) {
        w3d.boxes = act.prevBoxes.map((b) => ({ ...b }));
      }
      this.lastUndo3d = null;
      this._persist();
      return act;
    }

    clear3dBoxes() {
      const w3d = this.getWarehouse3d();
      if (w3d.boxes.length === 0) return;
      this.lastUndo3d = { type: 'remove', prevBoxes: w3d.boxes.map((b) => ({ ...b })) };
      w3d.boxes = [];
      this._persist();
    }

    // --------------------- REQUÊTES & ANALYTIQUE TPE/PME ---------------------

    getColorCode(id) {
      return this.state.colorCodes.find((c) => c.id === id) || null;
    }

    getLocation(id) {
      return this.state.locations.find((l) => l.id === id) || null;
    }

    getProduct(id) {
      return this.state.products.find((p) => p.id === id) || null;
    }

    getCarton(id) {
      return this.state.cartons.find((c) => c.id === id) || null;
    }

    getCartonsInLocation(locationId) {
      return this.state.cartons.filter((c) => c.locationId === locationId && c.status !== 'expedie');
    }

    getCartonsForProduct(productId, includeShipped) {
      return this.state.cartons.filter(
        (c) => c.productId === productId && (includeShipped || c.status !== 'expedie')
      );
    }

    getCartonWeightKg(carton) {
      const p = this.getProduct(carton.productId);
      if (!p) return 0;
      const ratio = p.unitsPerCarton > 0 ? carton.quantity / p.unitsPerCarton : 1;
      const base = p.cartonWeightKg || p.unitWeightKg * p.unitsPerCarton || 0;
      return Number((base * Math.max(0.15, Math.min(1.5, ratio))).toFixed(2));
    }

    getLocationStats(locationId) {
      const loc = this.getLocation(locationId);
      if (!loc) return null;
      const cartons = this.getCartonsInLocation(locationId);
      const totalCartons = cartons.length;
      const totalUnits = cartons.reduce((s, c) => s + (Number(c.quantity) || 0), 0);
      const totalWeightKg = Number(
        cartons.reduce((s, c) => s + this.getCartonWeightKg(c), 0).toFixed(1)
      );
      const fillRatio = loc.maxCartons > 0 ? Math.min(1, totalCartons / loc.maxCartons) : 0;
      const weightRatio = loc.maxWeightKg > 0 ? Math.min(1, totalWeightKg / loc.maxWeightKg) : 0;
      return {
        location: loc,
        colorCode: this.getColorCode(loc.colorCodeId),
        cartons,
        totalCartons,
        totalUnits,
        totalWeightKg,
        fillPct: Math.round(fillRatio * 100),
        weightPct: Math.round(weightRatio * 100),
        isFull: loc.maxCartons > 0 && totalCartons >= loc.maxCartons
      };
    }

    getProductStats(productId) {
      const product = this.getProduct(productId);
      if (!product) return null;
      const activeCartons = this.getCartonsForProduct(productId, false);
      const boxes3d = this.find3dBoxesForProduct(productId);
      const cartonUnits = activeCartons.reduce((s, c) => s + (Number(c.quantity) || 0), 0);
      // Compter les cartons 3D non déjà rattachés à un cartonId pour éviter le double comptage
      const standalone3dBoxes = boxes3d.filter((b) => !b.cartonId);
      const standalone3dUnits = standalone3dBoxes.reduce((s, b) => s + (Number(b.quantity) || 0), 0);
      const totalUnits = cartonUnits + standalone3dUnits;
      const stockedCartons = activeCartons.filter((c) => c.locationId && c.status === 'stocke');
      const pendingCartons = activeCartons.filter((c) => !c.locationId || c.status === 'reception');
      const locationIds = [...new Set(stockedCartons.map((c) => c.locationId))];
      const locations = locationIds
        .map((lid) => {
          const loc = this.getLocation(lid);
          return loc ? { ...loc, colorCode: this.getColorCode(loc.colorCodeId) } : null;
        })
        .filter(Boolean);
      const stockValueEur = Number((totalUnits * (Number(product.unitPriceEur) || 0)).toFixed(2));
      const volumeM3 = Number(
        (
          ((Number(product.lengthCm) || 0) * (Number(product.widthCm) || 0) * (Number(product.heightCm) || 0)) /
          1000000
        ).toFixed(4)
      );
      let stockLevel = 'ok';
      if (totalUnits === 0 && (Number(product.minStock) || 0) > 0) stockLevel = 'rupture';
      else if (totalUnits < (Number(product.minStock) || 0)) stockLevel = 'bas';

      return {
        product,
        activeCartons,
        stockedCartons,
        pendingCartons,
        boxes3d,
        totalCartons: activeCartons.length + standalone3dBoxes.length,
        totalUnits,
        locations,
        stockValueEur,
        volumeM3,
        stockLevel
      };
    }

    getGlobalKPIs() {
      const activeCartons = this.state.cartons.filter((c) => c.status !== 'expedie');
      const stockedCartons = activeCartons.filter((c) => c.locationId && c.status === 'stocke');
      const pendingCartons = activeCartons.filter((c) => !c.locationId || c.status === 'reception');
      const totalCapacity = this.state.locations.reduce((s, l) => s + (Number(l.maxCartons) || 0), 0);
      const occupancyPct = totalCapacity > 0 ? Math.round((stockedCartons.length / totalCapacity) * 100) : 0;
      const w3dStats = this.getWarehouse3dStats();
      const standalone3dUnits = this.getWarehouse3d().boxes
        .filter((b) => !b.cartonId)
        .reduce((s, b) => s + (Number(b.quantity) || 0), 0);
      const totalUnits = activeCartons.reduce((s, c) => s + (Number(c.quantity) || 0), 0) + standalone3dUnits;
      const lowStockProducts = this.state.products.filter((p) => {
        if (p.status === 'archive') return false;
        const st = this.getProductStats(p.id);
        return st && (st.stockLevel === 'bas' || st.stockLevel === 'rupture');
      });
      return {
        totalProducts: this.state.products.filter((p) => p.status !== 'archive').length,
        totalLocations: this.state.locations.length,
        totalCartons: activeCartons.length,
        stockedCount: stockedCartons.length,
        pendingCount: pendingCartons.length,
        boxes3dCount: w3dStats.totalBoxes,
        totalUnits,
        occupancyPct: totalCapacity > 0 ? occupancyPct : w3dStats.fillPct,
        lowStockCount: lowStockProducts.length
      };
    }

    getEnterpriseOverview() {
      const kpis = this.getGlobalKPIs();
      const w3dStats = this.getWarehouse3dStats();
      const activeCartons = this.state.cartons.filter((c) => c.status !== 'expedie');
      const totalWeightKg = Number(activeCartons.reduce((s, c) => s + this.getCartonWeightKg(c), 0).toFixed(1));
      const maxWeightKg = this.state.locations.reduce((s, l) => s + (Number(l.maxWeightKg) || 0), 0);
      const totalCapacityCartons = this.state.locations.reduce((s, l) => s + (Number(l.maxCartons) || 0), 0);

      let totalValuationEur = 0;
      const reorderAlerts = [];
      for (const p of this.state.products) {
        if (p.status === 'archive') continue;
        const st = this.getProductStats(p.id);
        totalValuationEur += st.stockValueEur;
        if (st.stockLevel === 'bas' || st.stockLevel === 'rupture') {
          const suggestedQty = Math.max(
            p.unitsPerCarton,
            (Number(p.targetStock) || Number(p.minStock) || p.unitsPerCarton) - st.totalUnits
          );
          reorderAlerts.push({ product: p, stats: st, suggestedQty });
        }
      }
      totalValuationEur = Number(totalValuationEur.toFixed(2));

      const nowMs = Date.now();
      const soonMs = nowMs + 30 * 86400 * 1000;
      const expiryAlerts = activeCartons
        .filter((c) => {
          if (!c.expiryDate) return false;
          const t = Date.parse(c.expiryDate);
          return !Number.isNaN(t) && t <= soonMs;
        })
        .map((c) => {
          const t = Date.parse(c.expiryDate);
          const daysLeft = Math.ceil((t - nowMs) / 86400000);
          return {
            carton: c,
            product: this.getProduct(c.productId),
            location: c.locationId ? this.getLocation(c.locationId) : null,
            daysLeft
          };
        })
        .sort((a, b) => a.daysLeft - b.daysLeft);

      const boxes3d = this.getWarehouse3d().boxes;
      const zoneBreakdown = this.state.colorCodes.map((cc) => {
        const locs = this.state.locations.filter((l) => l.colorCodeId === cc.id);
        const locIds = new Set(locs.map((l) => l.id));
        const cartons = activeCartons.filter((c) => c.locationId && locIds.has(c.locationId));
        const boxesInColor = boxes3d.filter((b) => b.colorCodeId === cc.id);
        const cap = locs.reduce((s, l) => s + (Number(l.maxCartons) || 0), 0);
        const valueEur = Number(
          cartons.reduce((s, c) => {
            const p = this.getProduct(c.productId);
            return s + (Number(c.quantity) || 0) * (p ? Number(p.unitPriceEur) || 0 : 0);
          }, 0).toFixed(2)
        );
        return {
          colorCode: cc,
          locationsCount: locs.length,
          cartonsCount: cartons.length,
          boxes3dCount: boxesInColor.length,
          capacityCartons: cap,
          fillPct: cap > 0 ? Math.min(100, Math.round((cartons.length / cap) * 100)) : 0,
          valueEur
        };
      });

      return {
        company: this.state.company,
        kpis,
        warehouse3dStats: w3dStats,
        totalValuationEur,
        totalWeightKg,
        maxWeightKg,
        totalCapacityCartons,
        reorderAlerts,
        expiryAlerts,
        zoneBreakdown,
        restorePointsCount: this.restorePoints.length,
        lastRestorePoint: this.restorePoints[0] || null
      };
    }

    /**
     * Résolution High Standard VMS :
     * Normalise GS1-128 / UPC-A / EAN-13 et recherche cartons, produits (EAN/SKU/Réf fourn.), emplacements et cartons 3D.
     */
    resolveBarcode(rawInput) {
      const norm = BarcodeRef && typeof BarcodeRef.normalizeScannedCode === 'function'
        ? BarcodeRef.normalizeScannedCode(rawInput)
        : { raw: String(rawInput || '').trim(), normalized: String(rawInput || '').trim(), candidates: [String(rawInput || '').trim()].filter(Boolean), gs1: null };

      if (!norm.candidates.length) return null;

      for (const candidate of norm.candidates) {
        const upper = candidate.toUpperCase();

        const carton = this.state.cartons.find((c) => c.barcode.toUpperCase() === upper);
        if (carton) return { entityType: 'carton', item: carton, normalized: norm };

        const product = this.state.products.find(
          (p) =>
            (p.ean && p.ean.toUpperCase() === upper) ||
            (p.sku && p.sku.toUpperCase() === upper) ||
            (p.supplierRef && p.supplierRef.toUpperCase() === upper)
        );
        if (product) return { entityType: 'product', item: product, normalized: norm };

        const loc = this.state.locations.find((l) => l.code.toUpperCase() === upper);
        if (loc) return { entityType: 'location', item: loc, normalized: norm };

        const box3d = this.getWarehouse3d().boxes.find(
          (b) => (b.barcode && b.barcode.toUpperCase() === upper) || (b.label && b.label.toUpperCase() === upper)
        );
        if (box3d) return { entityType: 'box3d', item: box3d, normalized: norm };
      }

      return null;
    }

    /**
     * Rapport complet de localisation ("Où il se trouve") pour tout code-barres / référence existante.
     */
    lookupCodeLocationReport(rawInput) {
      const norm = BarcodeRef && typeof BarcodeRef.normalizeScannedCode === 'function'
        ? BarcodeRef.normalizeScannedCode(rawInput)
        : { raw: String(rawInput || '').trim(), normalized: String(rawInput || '').trim(), candidates: [String(rawInput || '').trim()].filter(Boolean), gs1: null };

      const resolved = this.resolveBarcode(rawInput);
      if (!resolved) {
        return {
          found: false,
          rawCode: norm.raw,
          normalizedCode: norm.normalized,
          gs1: norm.gs1
        };
      }

      if (resolved.entityType === 'product') {
        const p = resolved.item;
        const st = this.getProductStats(p.id);
        return {
          found: true,
          entityType: 'product',
          rawCode: norm.raw,
          normalizedCode: norm.normalized,
          gs1: norm.gs1,
          product: p,
          carton: null,
          location: null,
          cartons: st.activeCartons,
          stockedCartons: st.stockedCartons,
          pendingCartons: st.pendingCartons,
          locations: st.locations,
          boxes3d: st.boxes3d,
          totalUnits: st.totalUnits,
          totalCartons: st.totalCartons
        };
      }

      if (resolved.entityType === 'carton') {
        const c = resolved.item;
        const p = this.getProduct(c.productId);
        const loc = c.locationId ? this.getLocation(c.locationId) : null;
        const locWithColor = loc ? { ...loc, colorCode: this.getColorCode(loc.colorCodeId) } : null;
        const boxes3d = this.getWarehouse3d().boxes.filter(
          (b) => b.cartonId === c.id || (b.barcode && b.barcode.toUpperCase() === c.barcode.toUpperCase())
        );
        return {
          found: true,
          entityType: 'carton',
          rawCode: norm.raw,
          normalizedCode: norm.normalized,
          gs1: norm.gs1,
          product: p,
          carton: c,
          location: locWithColor,
          cartons: [c],
          stockedCartons: loc ? [c] : [],
          pendingCartons: !loc && c.status !== 'expedie' ? [c] : [],
          locations: locWithColor ? [locWithColor] : [],
          boxes3d,
          totalUnits: c.quantity,
          totalCartons: 1
        };
      }

      if (resolved.entityType === 'box3d') {
        const b = resolved.item;
        const p = b.productId ? this.getProduct(b.productId) : null;
        const allBoxes = p ? this.find3dBoxesForProduct(p.id) : [b];
        const st = p ? this.getProductStats(p.id) : null;
        return {
          found: true,
          entityType: 'box3d',
          rawCode: norm.raw,
          normalizedCode: norm.normalized,
          gs1: norm.gs1,
          product: p,
          carton: b.cartonId ? this.getCarton(b.cartonId) : null,
          location: null,
          cartons: st ? st.activeCartons : [],
          stockedCartons: st ? st.stockedCartons : [],
          pendingCartons: st ? st.pendingCartons : [],
          locations: st ? st.locations : [],
          boxes3d: allBoxes,
          primaryBox3d: b,
          totalUnits: st ? st.totalUnits : b.quantity,
          totalCartons: st ? st.totalCartons : allBoxes.length
        };
      }

      // Emplacement
      const loc = resolved.item;
      const lst = this.getLocationStats(loc.id);
      return {
        found: true,
        entityType: 'location',
        rawCode: norm.raw,
        normalizedCode: norm.normalized,
        gs1: norm.gs1,
        product: null,
        carton: null,
        location: { ...loc, colorCode: lst.colorCode },
        cartons: lst.cartons,
        stockedCartons: lst.cartons,
        pendingCartons: [],
        locations: [{ ...loc, colorCode: lst.colorCode }],
        boxes3d: [],
        totalUnits: lst.totalUnits,
        totalCartons: lst.totalCartons
      };
    }

    generateNextCartonBarcode() {
      const year = new Date().getFullYear();
      let seq = this.state.nextCartonSeq || this.state.cartons.length + 1;
      let candidate = '';
      do {
        candidate = `CTN-${year}-${String(seq).padStart(4, '0')}`;
        seq++;
      } while (this.state.cartons.some((c) => c.barcode.toUpperCase() === candidate));
      this.state.nextCartonSeq = seq;
      return candidate;
    }

    generateNextProductSku(seedCode) {
      const cleanSeed = String(seedCode || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (cleanSeed.length >= 4) {
        const suffix = cleanSeed.slice(-6);
        const candidate = `PRD-${suffix}`;
        if (!this.state.products.some((p) => p.sku.toUpperCase() === candidate)) {
          return candidate;
        }
      }
      let idx = this.state.products.length + 1;
      let sku = '';
      do {
        sku = `PRD-${String(idx).padStart(4, '0')}`;
        idx++;
      } while (this.state.products.some((p) => p.sku.toUpperCase() === sku));
      return sku;
    }

    _logMovement(entry) {
      this.state.movements.unshift({
        id: uid('mov'),
        timestamp: new Date().toISOString(),
        ...entry
      });
      if (this.state.movements.length > 500) this.state.movements.length = 500;
    }

    // --------------------- CODES COULEUR ---------------------

    saveColorCode(data) {
      const code = safeStr(data.code, 6).toUpperCase();
      const name = safeStr(data.name, 80);
      const hex = safeHex(data.hex, '#2563EB');
      if (!code || !name) throw new Error('Le code court et le nom du code couleur sont obligatoires.');

      if (data.id) {
        const idx = this.state.colorCodes.findIndex((c) => c.id === data.id);
        if (idx === -1) throw new Error('Code couleur introuvable.');
        this.state.colorCodes[idx] = { ...this.state.colorCodes[idx], code, name, hex, description: safeStr(data.description, 200) };
        this._persist();
        return this.state.colorCodes[idx];
      }

      if (this.state.colorCodes.some((c) => c.code.toUpperCase() === code)) {
        throw new Error(`Le code couleur "${code}" existe déjà.`);
      }
      const created = { id: uid('cc'), code, name, hex, description: safeStr(data.description, 200) };
      this.state.colorCodes.push(created);
      this._persist();
      return created;
    }

    deleteColorCode(id) {
      const usedCount = this.state.locations.filter((l) => l.colorCodeId === id).length;
      if (usedCount > 0) {
        throw new Error(`Impossible de supprimer : ce code couleur est utilisé par ${usedCount} emplacement(s).`);
      }
      if (this.state.colorCodes.length <= 1) throw new Error('Au moins un code couleur doit être conservé.');
      this.state.colorCodes = this.state.colorCodes.filter((c) => c.id !== id);
      this._persist();
    }

    // --------------------- EMPLACEMENTS ---------------------

    saveLocation(data) {
      const code = safeStr(data.code, 40).toUpperCase();
      const denomination = safeStr(data.denomination, 160);
      if (!code || !denomination) throw new Error('Le code emplacement et sa dénomination sont obligatoires.');
      const dup = this.state.locations.find((l) => l.code.toUpperCase() === code && l.id !== data.id);
      if (dup) throw new Error(`L'emplacement "${code}" existe déjà.`);

      const payload = {
        code,
        denomination,
        zone: safeStr(data.zone, 60) || 'Zone A',
        aisle: safeStr(data.aisle, 12).toUpperCase(),
        bay: safeStr(data.bay, 12),
        level: safeStr(data.level, 12).toUpperCase(),
        colorCodeId: data.colorCodeId || this.state.colorCodes[0].id,
        maxCartons: Math.max(1, parseInt(data.maxCartons, 10) || 4),
        maxWeightKg: Math.max(10, parseFloat(data.maxWeightKg) || 150),
        notes: safeStr(data.notes, 240)
      };

      if (data.id) {
        const idx = this.state.locations.findIndex((l) => l.id === data.id);
        if (idx === -1) throw new Error('Emplacement introuvable.');
        this.state.locations[idx] = { ...this.state.locations[idx], ...payload };
        this._persist();
        return this.state.locations[idx];
      }

      const created = { id: uid('loc'), ...payload };
      this.state.locations.push(created);
      this._persist();
      return created;
    }

    generateBatchLocations({ zone, aisle, bayStart, bayEnd, levels, colorCodeId, denomPrefix, maxCartons, maxWeightKg }) {
      const a = safeStr(aisle || 'A', 6).toUpperCase();
      const start = Math.max(1, parseInt(bayStart, 10) || 1);
      const end = Math.max(start, Math.min(start + 19, parseInt(bayEnd, 10) || start));
      const lvlCount = Math.max(1, Math.min(6, parseInt(levels, 10) || 2));
      const created = [];

      for (let b = start; b <= end; b++) {
        const bayStr = String(b).padStart(2, '0');
        for (let lv = 1; lv <= lvlCount; lv++) {
          const levelStr = `N${lv}`;
          const code = `LOC-${a}${bayStr}-${levelStr}`;
          if (this.state.locations.some((l) => l.code.toUpperCase() === code)) continue;
          const prefix = safeStr(denomPrefix || zone || `Zone ${a}`, 80);
          const loc = {
            id: uid('loc'),
            code,
            denomination: `${prefix} · Allée ${a} · Travée ${bayStr} · Niveau ${lv}`,
            zone: safeStr(zone || `Zone ${a}`, 60),
            aisle: a,
            bay: bayStr,
            level: levelStr,
            colorCodeId: colorCodeId || this.state.colorCodes[0].id,
            maxCartons: Math.max(1, parseInt(maxCartons, 10) || 4),
            maxWeightKg: Math.max(10, parseFloat(maxWeightKg) || 150),
            notes: ''
          };
          this.state.locations.push(loc);
          created.push(loc);
        }
      }
      if (created.length > 0) this._persist();
      return created;
    }

    deleteLocation(id) {
      const cartons = this.getCartonsInLocation(id);
      if (cartons.length > 0) {
        throw new Error(`Emplacement non vide (${cartons.length} carton(s)). Déplacez ou retirez les cartons avant suppression.`);
      }
      this.state.locations = this.state.locations.filter((l) => l.id !== id);
      this._persist();
    }

    // --------------------- FICHES PRODUITS ---------------------

    saveProduct(data) {
      const sku = safeStr(data.sku, 48).toUpperCase();
      const name = safeStr(data.name, 160);
      if (!sku || !name) throw new Error('La référence (SKU) et la désignation du produit sont obligatoires.');

      const dupSku = this.state.products.find((p) => p.sku.toUpperCase() === sku && p.id !== data.id);
      if (dupSku) throw new Error(`Le SKU "${sku}" est déjà attribué à "${dupSku.name}".`);

      let ean = safeStr(data.ean, 32);
      if (!ean) ean = BarcodeRef.generateEAN13('376024');
      else if (/^\d{12}$/.test(ean)) ean = ean + String(BarcodeRef.computeEAN13CheckDigit(ean));

      const dupEan = this.state.products.find((p) => p.ean && p.ean.toUpperCase() === ean.toUpperCase() && p.id !== data.id);
      if (dupEan) throw new Error(`Le code-barres "${ean}" est déjà utilisé par "${dupEan.name}".`);

      const unitsPerCarton = Math.max(1, parseInt(data.unitsPerCarton, 10) || 1);
      const unitWeightKg = Math.max(0, parseFloat(data.unitWeightKg) || 0);
      const cartonWeightKg = parseFloat(data.cartonWeightKg) > 0
        ? parseFloat(data.cartonWeightKg)
        : Number((unitWeightKg * unitsPerCarton + 0.4).toFixed(2));

      const tags = Array.isArray(data.handlingTags)
        ? data.handlingTags
        : String(data.handlingTags || '').split(',').map((t) => t.trim()).filter(Boolean);

      const now = new Date().toISOString();
      const payload = {
        sku,
        ean,
        name,
        category: safeStr(data.category, 80) || 'Général',
        brand: safeStr(data.brand, 80),
        supplier: safeStr(data.supplier, 100),
        supplierRef: safeStr(data.supplierRef, 64),
        description: safeStr(data.description, 1000),
        status: VALID_PRODUCT_STATUS.has(data.status) ? data.status : 'actif',
        unitsPerCarton,
        cartonsPerPallet: Math.max(1, parseInt(data.cartonsPerPallet, 10) || 24),
        unitWeightKg,
        cartonWeightKg,
        lengthCm: Math.max(0, parseFloat(data.lengthCm) || 0),
        widthCm: Math.max(0, parseFloat(data.widthCm) || 0),
        heightCm: Math.max(0, parseFloat(data.heightCm) || 0),
        minStock: Math.max(0, parseInt(data.minStock, 10) || 0),
        targetStock: Math.max(0, parseInt(data.targetStock, 10) || 0),
        unitPriceEur: Math.max(0, parseFloat(data.unitPriceEur) || 0),
        handlingTags: tags,
        preferredColorCodeId: data.preferredColorCodeId || '',
        photoDataUrl: data.photoDataUrl !== undefined ? safePhotoDataUrl(data.photoDataUrl) : '',
        updatedAt: now
      };

      if (data.id) {
        const idx = this.state.products.findIndex((p) => p.id === data.id);
        if (idx === -1) throw new Error('Fiche produit introuvable.');
        this.state.products[idx] = { ...this.state.products[idx], ...payload };
        this._persist();
        return this.state.products[idx];
      }

      const created = { id: uid('prd'), createdAt: now, ...payload };
      this.state.products.unshift(created);
      this._persist();
      return created;
    }

    deleteProduct(id) {
      const activeCartons = this.getCartonsForProduct(id, false);
      if (activeCartons.length > 0) {
        throw new Error(`Impossible de supprimer ce produit : ${activeCartons.length} carton(s) actif(s) y sont rattachés.`);
      }
      this.state.products = this.state.products.filter((p) => p.id !== id);
      this._persist();
    }

    // --------------------- CARTONS & LIAISONS ---------------------

    createCartons({ productId, count, quantity, lotNumber, expiryDate, locationId, notes, customBarcode }) {
      const product = this.getProduct(productId);
      if (!product) throw new Error('Produit sélectionné introuvable.');

      const n = Math.max(1, Math.min(50, parseInt(count, 10) || 1));
      const qty = Math.max(1, parseInt(quantity, 10) || product.unitsPerCarton || 1);

      let targetLoc = null;
      if (locationId) {
        targetLoc = this.getLocation(locationId);
        if (!targetLoc) throw new Error('Emplacement cible introuvable.');
        const stats = this.getLocationStats(locationId);
        if (stats.totalCartons + n > targetLoc.maxCartons) {
          throw new Error(`Capacité dépassée sur ${targetLoc.code} (${stats.totalCartons}/${targetLoc.maxCartons} cartons occupés).`);
        }
      }

      const now = new Date().toISOString();
      const created = [];
      for (let i = 0; i < n; i++) {
        const barcode =
          n === 1 && customBarcode && String(customBarcode).trim()
            ? safeStr(customBarcode, 64).toUpperCase()
            : this.generateNextCartonBarcode();

        if (this.state.cartons.some((c) => c.barcode.toUpperCase() === barcode)) {
          throw new Error(`Le code-barres carton "${barcode}" existe déjà.`);
        }

        const carton = {
          id: uid('ctn'),
          barcode,
          productId: product.id,
          quantity: qty,
          initialQuantity: qty,
          lotNumber: safeStr(lotNumber, 64),
          expiryDate: safeStr(expiryDate, 20),
          status: targetLoc ? 'stocke' : 'reception',
          locationId: targetLoc ? targetLoc.id : null,
          notes: safeStr(notes, 240),
          createdAt: now,
          updatedAt: now
        };
        this.state.cartons.unshift(carton);
        created.push(carton);

        this._logMovement({
          type: targetLoc ? 'liaison' : 'reception',
          cartonBarcode: carton.barcode,
          productId: product.id,
          productName: product.name,
          fromLocationId: null,
          toLocationId: targetLoc ? targetLoc.id : null,
          quantityDelta: qty,
          note: targetLoc ? `Réception et liaison directe vers ${targetLoc.code}` : 'Réception en attente de rangement'
        });
      }

      this._persist();
      return created;
    }

    linkCartonToLocation(cartonId, locationId, options) {
      const opts = options || {};
      const carton = this.getCarton(cartonId);
      if (!carton) throw new Error('Carton introuvable.');
      if (carton.status === 'expedie') throw new Error('Un carton déjà expédié ne peut pas être replacé.');

      const location = this.getLocation(locationId);
      if (!location) throw new Error('Emplacement introuvable.');
      if (carton.locationId === location.id && carton.status === 'stocke') {
        return { carton, location, unchanged: true };
      }

      const stats = this.getLocationStats(location.id);
      if (!opts.force && stats.isFull) {
        throw new Error(`Emplacement ${location.code} plein (${stats.totalCartons}/${location.maxCartons} cartons).`);
      }

      const prevLocationId = carton.locationId;
      const prevStatus = carton.status;

      this.lastUndoAction = {
        cartonId: carton.id,
        cartonBarcode: carton.barcode,
        prevLocationId,
        prevStatus,
        newLocationId: location.id
      };

      carton.locationId = location.id;
      carton.status = 'stocke';
      carton.updatedAt = new Date().toISOString();

      const product = this.getProduct(carton.productId);
      const isTransfer = Boolean(prevLocationId);
      this._logMovement({
        type: isTransfer ? 'transfert' : 'liaison',
        cartonBarcode: carton.barcode,
        productId: carton.productId,
        productName: product ? product.name : 'Produit inconnu',
        fromLocationId: prevLocationId,
        toLocationId: location.id,
        quantityDelta: 0,
        note: opts.note || `${isTransfer ? 'Transfert' : 'Liaison'} vers ${location.code} (${location.denomination})`
      });

      this._persist();
      return { carton, location, isTransfer, unchanged: false };
    }

    undoLastLink() {
      if (!this.lastUndoAction) throw new Error('Aucune liaison récente à annuler.');
      const act = this.lastUndoAction;
      const carton = this.getCarton(act.cartonId);
      if (!carton) {
        this.lastUndoAction = null;
        throw new Error('Carton introuvable.');
      }
      carton.locationId = act.prevLocationId;
      carton.status = act.prevStatus;
      carton.updatedAt = new Date().toISOString();

      const product = this.getProduct(carton.productId);
      this._logMovement({
        type: 'transfert',
        cartonBarcode: carton.barcode,
        productId: carton.productId,
        productName: product ? product.name : 'Produit inconnu',
        fromLocationId: act.newLocationId,
        toLocationId: act.prevLocationId,
        quantityDelta: 0,
        note: 'Annulation (Undo) de la dernière liaison'
      });

      this.lastUndoAction = null;
      this._persist();
      return carton;
    }

    unlinkCarton(cartonId, newStatus) {
      const carton = this.getCarton(cartonId);
      if (!carton) throw new Error('Carton introuvable.');
      const prevLocationId = carton.locationId;
      const targetStatus = newStatus || 'reception';

      carton.locationId = null;
      carton.status = targetStatus;
      carton.updatedAt = new Date().toISOString();

      const product = this.getProduct(carton.productId);
      this._logMovement({
        type: targetStatus === 'expedie' ? 'expedition' : 'transfert',
        cartonBarcode: carton.barcode,
        productId: carton.productId,
        productName: product ? product.name : 'Produit inconnu',
        fromLocationId: prevLocationId,
        toLocationId: null,
        quantityDelta: targetStatus === 'expedie' ? -carton.quantity : 0,
        note: targetStatus === 'expedie' ? 'Sortie / Expédition du carton' : 'Retrait de l\'emplacement (remis en attente)'
      });
      this._persist();
      return carton;
    }

    adjustCartonQuantity(cartonId, newQty, note) {
      const carton = this.getCarton(cartonId);
      if (!carton) throw new Error('Carton introuvable.');
      const q = Math.max(0, parseInt(newQty, 10));
      if (Number.isNaN(q)) throw new Error('Quantité invalide.');
      const delta = q - carton.quantity;
      carton.quantity = q;
      if (q === 0) {
        carton.status = 'expedie';
        carton.locationId = null;
      }
      carton.updatedAt = new Date().toISOString();

      const product = this.getProduct(carton.productId);
      this._logMovement({
        type: delta < 0 ? 'prelevement' : 'modification',
        cartonBarcode: carton.barcode,
        productId: carton.productId,
        productName: product ? product.name : 'Produit inconnu',
        fromLocationId: carton.locationId,
        toLocationId: carton.locationId,
        quantityDelta: delta,
        note: note || (q === 0 ? 'Carton vidé et clôturé' : `Ajustement quantité (${delta >= 0 ? '+' : ''}${delta} u)`)
      });
      this._persist();
      return carton;
    }

    deleteCarton(cartonId) {
      this.state.cartons = this.state.cartons.filter((c) => c.id !== cartonId);
      this._persist();
    }

    // --------------------- EXPORT CSV SÉCURISÉ (CWE-1236) ---------------------

    exportCSV(kind) {
      const esc = (v) => {
        let s = String(v == null ? '' : v);
        if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
        return `"${s.replace(/"/g, '""')}"`;
      };
      let headers = [];
      let rows = [];

      if (kind === 'products') {
        headers = ['SKU', 'EAN-13', 'Désignation', 'Catégorie', 'Fournisseur', 'Statut', 'Stock Total (u)', 'Nb Cartons', 'PCB', 'Stock Min', 'Prix HT', 'Valeur Stock', 'Emplacements', 'Positions 3D'];
        rows = this.state.products.map((p) => {
          const st = this.getProductStats(p.id);
          return [
            p.sku, p.ean, p.name, p.category, p.supplier, p.status,
            st.totalUnits, st.totalCartons, p.unitsPerCarton, p.minStock,
            p.unitPriceEur, st.stockValueEur,
            st.locations.map((l) => `${l.code} [${l.colorCode ? l.colorCode.name : ''}]`).join(' | '),
            st.boxes3d.map((b) => format3dCoord(b)).join(' | ')
          ];
        });
      } else if (kind === 'cartons') {
        headers = ['Code-Barres Carton', 'Statut', 'SKU Produit', 'Produit', 'Quantité', 'Lot', 'DLC', 'Code Emplacement', 'Dénomination Emplacement', 'Code Couleur', 'Couleur Hex'];
        rows = this.state.cartons.map((c) => {
          const p = this.getProduct(c.productId);
          const l = c.locationId ? this.getLocation(c.locationId) : null;
          const cc = l ? this.getColorCode(l.colorCodeId) : null;
          return [
            c.barcode, c.status, p ? p.sku : '', p ? p.name : '', c.quantity,
            c.lotNumber, c.expiryDate, l ? l.code : 'NON AFFECTÉ',
            l ? l.denomination : '', cc ? `${cc.code} - ${cc.name}` : '', cc ? cc.hex : ''
          ];
        });
      } else {
        headers = ['Date', 'Type', 'Carton', 'Produit', 'De', 'Vers', 'Delta Qté', 'Commentaire'];
        rows = this.state.movements.map((m) => {
          const from = m.fromLocationId ? this.getLocation(m.fromLocationId) : null;
          const to = m.toLocationId ? this.getLocation(m.toLocationId) : null;
          return [
            m.timestamp, m.type, m.cartonBarcode, m.productName,
            from ? `${from.code} (${from.denomination})` : '',
            to ? `${to.code} (${to.denomination})` : '',
            m.quantityDelta, m.note
          ];
        });
      }

      return '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\n');
    }
  }

  const exportsObj = {
    WMSStore,
    createEmptyState,
    createEmptyWarehouse3d,
    colIndexToLabel,
    format3dCoord,
    STORAGE_KEY,
    RESTORE_POINTS_KEY,
    sha256Hex,
    safeHex,
    safePhotoDataUrl,
    safeParseJSON,
    sanitizeState
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  global.WMSStoreModule = exportsObj;
})(typeof window !== 'undefined' ? window : globalThis);
