/**
 * StockMap v4.0 — Fondamentaux Design Apple (Clarity · Deference · Depth)
 * - Scanner natif Android CameraX + Google ML Kit (3 trames concordantes, clé GS1)
 *   • Code inconnu -> allume automatiquement la Fiche Produit (feuille iOS épurée)
 *   • Code / référence existante -> indique immédiatement où il se trouve
 * - Pilotage centré sur le Mapping 3D rectangulaire (ajouter / enlever en 1 tap)
 * - Export direct .json vérifié SHA-256 en 1 clic
 */

(function (global) {
  'use strict';

  const Barcode = global.BarcodeEngine;
  const { WMSStore, safeHex, safePhotoDataUrl, colIndexToLabel, format3dCoord } = global.WMSStoreModule;
  const Map3DMod = global.Warehouse3DMapModule;

  // Icônes fines style SF Symbols (stroke 1.8)
  const ICONS = {
    pilotage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3L3 7.5 12 12l9-4.5L12 3z"/><path d="M3 16.5L12 21l9-4.5"/><path d="M3 12l9 4.5 9-4.5"/></svg>',
    scanner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2"/><path d="M17 4h2a1 1 0 0 1 1 1v2"/><path d="M20 17v2a1 1 0 0 1-1 1h-2"/><path d="M7 20H5a1 1 0 0 1-1-1v-2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="11" y1="8" x2="11" y2="16"/><line x1="15" y1="8" x2="15" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>',
    stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>',
    export: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><polyline points="7 8 12 3 17 8"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.8"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>'
  };

  function icon(name, cls) {
    return `<span class="icon-svg ${cls || ''}" aria-hidden="true">${ICONS[name] || ''}</span>`;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return esc(iso);
    return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function fmtMoney(val, currency) {
    return Number(val || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (currency || '€');
  }

  let audioCtx = null;
  function playBeep(kind, enabled) {
    if (!enabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      if (kind === 'new') {
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.setValueAtTime(1108, now + 0.07);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now); osc.stop(now + 0.19);
      } else if (kind === 'located' || kind === 'success') {
        osc.frequency.setValueAtTime(988, now);
        osc.frequency.setValueAtTime(1318, now + 0.06);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now); osc.stop(now + 0.17);
      } else if (kind === 'step') {
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now); osc.stop(now + 0.09);
      } else {
        osc.frequency.setValueAtTime(240, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now); osc.stop(now + 0.19);
      }
    } catch (_) {}
  }

  function haptic(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms || 35); } catch (_) {}
  }

  class WMSApp {
    constructor(rootEl, options) {
      this.root = rootEl;
      this.options = options || {};
      this.store = new WMSStore();
      this.liveScanner = new Barcode.LiveBarcodeScanner();
      this._workCanvas = document.createElement('canvas');
      this._map3d = null;

      this.ui = {
        tab: 'pilotage', // 'pilotage' | 'scanner' | 'stock' | 'export'
        stockSub: 'products', // 'products' | 'locations'
        stockSearch: '',

        soundEnabled: true,
        cameraActive: false,
        lastLocatedReport: null,
        scanHistory: [],

        map3d: {
          yaw: -0.68,
          pitch: 0.58,
          zoom: 1.0,
          tool: 'add', // 'add' | 'remove' | 'inspect'
          selectedBoxId: null,
          highlightBoxId: null,
          addColorCodeId: this.store.state.colorCodes[0]?.id || 'cc-std',
          addProductId: '',
          gravity: true
        },

        modal: null
      };

      this._hidBuffer = '';
      this._hidLastKeyAt = 0;
      this._toastTimer = null;
      this._toastMsg = null;
      this._highlightTimer = null;

      this._mountShell();
      this.store.subscribe(() => this.render());
      this._bindGlobalEvents();
      this.render();
    }

    hasNativeAndroidScanner() {
      return Boolean(
        window.VMSAndroid &&
        typeof window.VMSAndroid.hasNativeScanner === 'function' &&
        window.VMSAndroid.hasNativeScanner() &&
        typeof window.VMSAndroid.openNativeScanner === 'function'
      );
    }

    _mountShell() {
      this.root.innerHTML = `
        <div class="app-shell">
          <main class="app-main">
            <section id="web-cam-dock" class="web-cam-dock is-hidden no-print" style="margin-bottom:16px">
              <div class="ios-card ios-card-pad ios-stack-sm">
                <div class="flex-between">
                  <span class="bold">Caméra</span>
                  <button type="button" id="web-cam-stop" class="ios-link ios-link-danger">Fermer</button>
                </div>
                <div id="web-cam-stage" class="web-cam-stage">
                  <video id="web-live-video" playsinline muted autoplay></video>
                  <div class="web-cam-frame"></div>
                </div>
                <div id="web-cam-status" class="xs muted" style="text-align:center">Placez un code-barres au centre…</div>
              </div>
            </section>
            <div id="app-view"></div>
          </main>

          <nav id="app-tabbar" class="ios-tabbar no-print" aria-label="Navigation"></nav>
          <div id="app-modal" class="no-print"></div>
        </div>
      `;

      document.getElementById('web-cam-stop').addEventListener('click', () => this.stopWebCamera());
    }

    // Appelé par MainActivity quand CameraX + ML Kit verrouille 3 trames concordantes
    onNativeScanResult(code, format) {
      this.ui.tab = 'scanner';
      this.handleScannedCode(code, `ML Kit · ${format || 'BARCODE'}`);
    }

    launchScanner() {
      if (this.hasNativeAndroidScanner()) {
        window.VMSAndroid.openNativeScanner();
        return;
      }
      if (this.ui.cameraActive) this.stopWebCamera();
      else this.startWebCamera();
    }

    async startWebCamera() {
      if (this.ui.cameraActive) return;
      const dock = document.getElementById('web-cam-dock');
      const videoEl = document.getElementById('web-live-video');
      const statusEl = document.getElementById('web-cam-status');
      if (!dock || !videoEl) return;

      this.ui.tab = 'scanner';
      this.ui.cameraActive = true;
      dock.classList.remove('is-hidden');
      if (statusEl) statusEl.textContent = 'Initialisation de la caméra…';
      this.render();

      try {
        await this.liveScanner.start(videoEl, {
          onReady: () => {
            if (statusEl) statusEl.textContent = 'Stabilisation 3 trames active · Visez le code-barres';
          },
          onDetect: (res) => {
            const stage = document.getElementById('web-cam-stage');
            if (stage) {
              stage.classList.add('is-detected');
              setTimeout(() => stage.classList.remove('is-detected'), 650);
            }
            this.handleScannedCode(res.rawValue, res.format);
          }
        });
      } catch (err) {
        this.stopWebCamera();
        this.toast('Caméra inaccessible (' + (err.message || 'refus') + ')');
      }
    }

    stopWebCamera() {
      this.liveScanner.stop();
      this.ui.cameraActive = false;
      const dock = document.getElementById('web-cam-dock');
      if (dock) dock.classList.add('is-hidden');
      this.render();
    }

    toast(message) {
      this._toastMsg = message;
      let host = document.getElementById('ios-toast-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'ios-toast-host';
        host.className = 'ios-toast-host no-print';
        document.body.appendChild(host);
      }
      host.innerHTML = `<div class="ios-toast">${esc(message)}</div>`;
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        if (host) host.innerHTML = '';
        this._toastMsg = null;
      }, 2200);
    }

    _bindGlobalEvents() {
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.ui.modal) {
          this.closeModal();
          return;
        }
        const tag = (e.target && e.target.tagName) || '';
        const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
        if (isEditable || this.ui.modal) return;

        const now = Date.now();
        if (now - this._hidLastKeyAt > 75) this._hidBuffer = '';
        this._hidLastKeyAt = now;

        if (e.key === 'Enter') {
          if (this._hidBuffer.length >= 3) {
            e.preventDefault();
            const scanned = this._hidBuffer;
            this._hidBuffer = '';
            this.ui.tab = 'scanner';
            this.handleScannedCode(scanned, 'Douchette');
          }
          this._hidBuffer = '';
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          this._hidBuffer += e.key;
        }
      });
    }

    setTab(tab) {
      if (tab !== 'scanner' && this.ui.cameraActive) {
        this.liveScanner.stop();
        this.ui.cameraActive = false;
        const dock = document.getElementById('web-cam-dock');
        if (dock) dock.classList.add('is-hidden');
      }
      if (tab !== 'pilotage' && this._map3d) {
        this._map3d.destroy();
        this._map3d = null;
      }
      this.ui.tab = tab;
      this.render();
    }

    openModal(type, payload) {
      this.ui.modal = { type, payload: payload || {} };
      if (this.ui.cameraActive) this.liveScanner.pauseDetection();
      this.render();
      if (type === 'editProduct' && payload && payload.fromScan) {
        setTimeout(() => document.getElementById('prd-name-input')?.focus(), 50);
      }
    }

    closeModal() {
      this.ui.modal = null;
      if (this.ui.cameraActive) this.liveScanner.resumeDetection();
      this.render();
    }

    // =========================================================================
    // TRAITEMENT SCAN : INCONNU -> FICHE PRODUIT | EXISTANT -> OÙ IL SE TROUVE
    // =========================================================================
    handleScannedCode(rawCode, sourceLabel) {
      const code = String(rawCode || '').trim();
      if (!code) return;

      const report = this.store.lookupCodeLocationReport(code);
      const displayCode = report.normalizedCode || code;

      this.ui.scanHistory = [
        {
          code: displayCode,
          found: report.found,
          label: report.product ? report.product.name : report.location ? report.location.code : displayCode
        },
        ...this.ui.scanHistory.filter((h) => h.code !== displayCode)
      ].slice(0, 5);

      if (!report.found) {
        playBeep('new', this.ui.soundEnabled);
        haptic(45);
        this.ui.lastLocatedReport = null;
        this.openModal('editProduct', {
          prefillEan: displayCode,
          prefillSku: this.store.generateNextProductSku(displayCode),
          fromScan: true,
          sourceLabel: sourceLabel || 'Scan'
        });
        return;
      }

      playBeep('located', this.ui.soundEnabled);
      haptic(40);
      this.ui.lastLocatedReport = {
        ...report,
        sourceLabel: sourceLabel || 'Scan'
      };
      this.render();
    }

    exportInstantJSON() {
      try {
        const { json, filename } = this.store.exportInstantRestorePoint();
        this._downloadText(json, filename, 'application/json');
        this.toast('Export .json prêt');
      } catch (err) {
        this.toast(err.message);
      }
    }

    focusBoxIn3D(boxId) {
      const box = this.store.get3dBox(boxId);
      if (!box) return;
      this.ui.map3d.selectedBoxId = box.id;
      this.ui.map3d.highlightBoxId = box.id;
      this.ui.map3d.tool = 'inspect';
      this.setTab('pilotage');
      if (this._highlightTimer) clearTimeout(this._highlightTimer);
      this._highlightTimer = setTimeout(() => {
        this.ui.map3d.highlightBoxId = null;
        if (this._map3d) this._map3d.updateState({ highlightBoxId: null });
      }, 6000);
    }

    renderAvatar(product) {
      const pref = product && product.preferredColorCodeId ? this.store.getColorCode(product.preferredColorCodeId) : null;
      const hex = safeHex(pref ? pref.hex : null, '#007AFF');
      const photo = product ? safePhotoDataUrl(product.photoDataUrl) : '';
      if (photo) {
        return `<img src="${photo}" alt="${esc(product.name)}" class="ios-avatar" />`;
      }
      const initials = ((product && product.name) || 'PR')
        .split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
      return `<div class="ios-avatar" style="background:${hex}20;color:${hex}">${esc(initials)}</div>`;
    }

    // =========================================================================
    // RENDU PRINCIPAL
    // =========================================================================
    render() {
      const view = document.getElementById('app-view');
      if (view) {
        if (this.ui.tab === 'pilotage') view.innerHTML = this.renderPilotageTab();
        else if (this.ui.tab === 'scanner') view.innerHTML = this.renderScannerTab();
        else if (this.ui.tab === 'stock') view.innerHTML = this.renderStockTab();
        else view.innerHTML = this.renderExportTab();
      }

      const tabbar = document.getElementById('app-tabbar');
      if (tabbar) {
        const tabs = [
          { id: 'pilotage', ic: 'pilotage', label: 'Pilotage' },
          { id: 'scanner', ic: 'scanner', label: 'Scanner' },
          { id: 'stock', ic: 'stock', label: 'Stock' },
          { id: 'export', ic: 'export', label: 'Export' }
        ];
        tabbar.innerHTML = `
          <div class="ios-tabbar-inner">
            ${tabs.map((t) => `
              <button type="button" class="ios-tab-btn ${this.ui.tab === t.id ? 'is-active' : ''}" data-tab="${t.id}" aria-current="${this.ui.tab === t.id ? 'page' : 'false'}">
                ${icon(t.ic)}
                <span>${t.label}</span>
              </button>
            `).join('')}
          </div>
        `;
      }

      const modal = document.getElementById('app-modal');
      if (modal) {
        modal.innerHTML = this.ui.modal ? this.renderModal() : '';
      }

      this._attachHandlers();
      this._sync3dMap();
    }

    _sync3dMap() {
      if (this.ui.tab !== 'pilotage' || !Map3DMod) {
        if (this._map3d) {
          this._map3d.destroy();
          this._map3d = null;
        }
        return;
      }

      const canvas = document.getElementById('wms-3d-canvas');
      if (!canvas) return;
      if (this._map3d) {
        this._map3d.destroy();
        this._map3d = null;
      }

      const colorMap = new Map(this.store.state.colorCodes.map((c) => [c.id, c]));
      const activeCC = colorMap.get(this.ui.map3d.addColorCodeId) || this.store.state.colorCodes[0];

      this._map3d = new Map3DMod.Warehouse3DMap(canvas, {
        warehouse: this.store.getWarehouse3d(),
        colorMap,
        tool: this.ui.map3d.tool,
        selectedBoxId: this.ui.map3d.selectedBoxId,
        highlightBoxId: this.ui.map3d.highlightBoxId,
        addPreviewHex: activeCC ? activeCC.hex : '#007AFF',
        yaw: this.ui.map3d.yaw,
        pitch: this.ui.map3d.pitch,
        zoom: this.ui.map3d.zoom,
        onCameraChange: (cam) => {
          this.ui.map3d.yaw = cam.yaw;
          this.ui.map3d.pitch = cam.pitch;
          this.ui.map3d.zoom = cam.zoom;
        },
        onAddAt: (x, y) => {
          try {
            const prd = this.ui.map3d.addProductId ? this.store.getProduct(this.ui.map3d.addProductId) : null;
            const created = this.store.add3dBox({
              x,
              y,
              colorCodeId: this.ui.map3d.addColorCodeId,
              productId: prd ? prd.id : '',
              label: prd ? prd.sku : '',
              barcode: prd ? prd.ean : '',
              quantity: prd ? prd.unitsPerCarton : 1
            });
            this.ui.map3d.selectedBoxId = created.id;
            playBeep('step', this.ui.soundEnabled);
            haptic(25);
            this.toast(`Ajouté · ${format3dCoord(created)}`);
          } catch (err) {
            playBeep('error', this.ui.soundEnabled);
            this.toast(err.message);
          }
        },
        onRemoveBox: (box) => {
          try {
            const removed = this.store.remove3dBox(box.id, { applyGravity: this.ui.map3d.gravity });
            if (this.ui.map3d.selectedBoxId === box.id) this.ui.map3d.selectedBoxId = null;
            playBeep('step', this.ui.soundEnabled);
            haptic(30);
            this.toast(`Retiré · ${format3dCoord(removed)}`);
          } catch (err) {
            this.toast(err.message);
          }
        },
        onRemoveTopAt: (x, y) => {
          const stack = this.store.get3dStackAt(x, y);
          if (stack.length === 0) return;
          const top = stack[stack.length - 1];
          try {
            const removed = this.store.remove3dBox(top.id, { applyGravity: this.ui.map3d.gravity });
            if (this.ui.map3d.selectedBoxId === top.id) this.ui.map3d.selectedBoxId = null;
            playBeep('step', this.ui.soundEnabled);
            haptic(30);
            this.toast(`Retiré · ${format3dCoord(removed)}`);
          } catch (err) {
            this.toast(err.message);
          }
        },
        onSelectBox: (box) => {
          this.ui.map3d.selectedBoxId = box.id;
          this.render();
        },
        onClearSelection: () => {
          if (this.ui.map3d.selectedBoxId) {
            this.ui.map3d.selectedBoxId = null;
            this.render();
          }
        }
      });
    }

    // =========================================================================
    // ONGLET 1 : PILOTAGE (APPLE CLEAN + MAPPING 3D RECTANGULAIRE)
    // =========================================================================
    renderPilotageTab() {
      const kpis = this.store.getGlobalKPIs();
      const w3d = this.store.getWarehouse3dStats();
      const company = this.store.state.company;
      const activeProducts = this.store.state.products.filter((p) => p.status !== 'archive');
      const selBox = this.ui.map3d.selectedBoxId ? this.store.get3dBox(this.ui.map3d.selectedBoxId) : null;
      const selPrd = selBox && selBox.productId ? this.store.getProduct(selBox.productId) : null;
      const selCC = selBox ? this.store.getColorCode(selBox.colorCodeId) : null;

      return `
        <div class="ios-stack">
          <header class="ios-header">
            <div>
              <h1 class="ios-large-title">Pilotage</h1>
              <p class="ios-subtitle">${esc(company.name)} · ${esc(company.site)}</p>
            </div>
            <button type="button" class="ios-link" data-action="quick-export-json" title="Exporter en JSON">
              ${icon('export', 'icon-sm')} <span>Exporter</span>
            </button>
          </header>

          <!-- 3 chiffres essentiels -->
          <section class="ios-metrics" aria-label="Indicateurs">
            <div class="ios-metric">
              <div class="ios-metric-val">${kpis.totalProducts}</div>
              <div class="ios-metric-lbl">Produits</div>
            </div>
            <div class="ios-metric">
              <div class="ios-metric-val">${w3d.totalBoxes}</div>
              <div class="ios-metric-lbl">Cartons 3D</div>
            </div>
            <div class="ios-metric">
              <div class="ios-metric-val">${kpis.totalUnits}</div>
              <div class="ios-metric-lbl">Unités</div>
            </div>
          </section>

          <!-- Mapping 3D rectangulaire -->
          <section>
            <div class="ios-section-head">
              <span class="ios-section-label">Plan 3D · ${w3d.cols}×${w3d.rows}×${w3d.levels}</span>
              <div class="flex-row" style="gap:14px">
                ${this.store.lastUndo3d ? `<button type="button" class="ios-link sm" data-action="undo-3d">Annuler</button>` : ''}
                <button type="button" class="ios-link sm" data-action="open-3d-dims">Dimensions</button>
              </div>
            </div>

            <div class="ios-card ios-card-pad ios-stack-sm">
              <div class="ios-segmented" role="tablist" aria-label="Mode du plan 3D">
                <button type="button" class="ios-seg-btn is-ok ${this.ui.map3d.tool === 'add' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="add">Ajouter</button>
                <button type="button" class="ios-seg-btn is-danger ${this.ui.map3d.tool === 'remove' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="remove">Enlever</button>
                <button type="button" class="ios-seg-btn ${this.ui.map3d.tool === 'inspect' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="inspect">Inspecter</button>
              </div>

              <div class="map3d-stage">
                <canvas id="wms-3d-canvas" class="map3d-canvas"></canvas>
                <div class="map3d-cam-pill">
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-rot-l" aria-label="Tourner gauche">↺</button>
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-rot-r" aria-label="Tourner droite">↻</button>
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-zoom-in" aria-label="Zoom avant">+</button>
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-zoom-out" aria-label="Zoom arrière">−</button>
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-preset" data-preset="iso">3D</button>
                  <button type="button" class="map3d-cam-btn" data-action="cam3d-preset" data-preset="top">Plan</button>
                </div>
              </div>

              ${this.ui.map3d.tool === 'add' ? `
                <div class="flex-between flex-wrap" style="padding-top:2px">
                  <div class="color-dots-row" role="radiogroup" aria-label="Couleur du carton">
                    ${this.store.state.colorCodes.map((cc) => {
                      const hex = safeHex(cc.hex);
                      return `<button type="button" class="color-dot-btn ${this.ui.map3d.addColorCodeId === cc.id ? 'is-active' : ''}" style="background:${hex};--dot-hex:${hex}" data-action="set-3d-color" data-id="${esc(cc.id)}" title="${esc(cc.name)}" aria-label="${esc(cc.name)}"></button>`;
                    }).join('')}
                  </div>
                  <button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-action="add-3d-next-free">
                    ${icon('plus', 'icon-sm')} Case libre
                  </button>
                </div>
                ${activeProducts.length > 0 ? `
                  <select class="ios-select" id="map3d-product-select" aria-label="Produit à poser">
                    <option value="">Carton libre</option>
                    ${activeProducts.map((p) => `<option value="${esc(p.id)}" ${this.ui.map3d.addProductId === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.sku)}</option>`).join('')}
                  </select>
                ` : ''}
              ` : this.ui.map3d.tool === 'remove' ? `
                <div class="flex-between">
                  <span class="sm muted">Touchez un carton sur le plan pour le retirer.</span>
                  ${w3d.totalBoxes > 0 ? `<button type="button" class="ios-link ios-link-danger sm" data-action="clear-3d-all">Tout vider</button>` : ''}
                </div>
              ` : `
                <div class="sm muted">Glissez pour tourner · Touchez un carton pour voir sa position.</div>
              `}
            </div>

            ${selBox ? `
              <div class="ios-list" style="margin-top:10px">
                <div class="ios-row ios-row-static">
                  <div class="flex-row flex-1">
                    <span class="dot-mini" style="background:${safeHex(selCC ? selCC.hex : null, '#007AFF')}"></span>
                    <div class="ios-row-main">
                      <div class="ios-row-title">${esc(format3dCoord(selBox))}</div>
                      <div class="ios-row-sub">${selPrd ? esc(selPrd.name) + ' · ' : ''}${esc(selBox.label)} · ${selBox.quantity} u</div>
                    </div>
                  </div>
                  <div class="flex-row" style="gap:6px">
                    <button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-action="stack-on-3d-box" data-id="${esc(selBox.id)}">+1</button>
                    <button type="button" class="ios-btn ios-btn-danger ios-btn-sm" data-action="remove-3d-box" data-id="${esc(selBox.id)}">Enlever</button>
                  </div>
                </div>
              </div>
            ` : ''}
          </section>
        </div>
      `;
    }

    // =========================================================================
    // ONGLET 2 : SCANNER (ML KIT NATIF -> FICHE PRODUIT OU LOCALISATION)
    // =========================================================================
    renderScannerTab() {
      const isNative = this.hasNativeAndroidScanner();
      const rep = this.ui.lastLocatedReport
        ? this.store.lookupCodeLocationReport(this.ui.lastLocatedReport.normalizedCode || this.ui.lastLocatedReport.rawCode)
        : null;

      return `
        <div class="ios-stack">
          <header class="ios-header">
            <div>
              <h1 class="ios-large-title">Scanner</h1>
              <p class="ios-subtitle">${isNative ? 'Capteur natif ML Kit · Vérification 3 trames' : 'Nouveau code → Fiche · Existant → Position'}</p>
            </div>
          </header>

          <section class="ios-stack-sm">
            <button type="button" class="ios-btn ios-btn-primary ios-btn-lg ios-btn-full" data-action="launch-scanner">
              ${icon('camera')} <span>${this.ui.cameraActive ? 'Arrêter la caméra' : 'Scanner un code-barres'}</span>
            </button>

            <form id="scan-form" class="flex-row">
              <div class="ios-search-wrap flex-1">
                ${icon('scanner', 'ios-search-icon icon-sm')}
                <input
                  id="scan-input"
                  type="text"
                  class="ios-input ios-search-input mono"
                  placeholder="Code-barres ou référence…"
                  autocomplete="off"
                />
              </div>
              <button type="submit" class="ios-btn ios-btn-tinted ios-btn-sm" style="min-height:40px;padding:0 16px">OK</button>
            </form>
          </section>

          ${rep && rep.found ? this.renderLocatedCard(rep) : ''}

          ${this.ui.scanHistory.length > 0 ? `
            <section>
              <div class="ios-section-head">
                <span class="ios-section-label">Récents</span>
              </div>
              <div class="ios-list">
                ${this.ui.scanHistory.map((h) => `
                  <button type="button" class="ios-row" data-action="scan-direct" data-code="${esc(h.code)}">
                    <div class="ios-row-main">
                      <div class="ios-row-title truncate">${esc(h.label)}</div>
                      <div class="ios-row-sub mono">${esc(h.code)}</div>
                    </div>
                    <div class="ios-row-right">
                      <span class="ios-chevron">${ICONS.chevron}</span>
                    </div>
                  </button>
                `).join('')}
              </div>
            </section>
          ` : ''}
        </div>
      `;
    }

    renderLocatedCard(rep) {
      const p = rep.product;
      const locs = rep.locations || [];
      const boxes3d = rep.boxes3d || [];
      const pending = rep.pendingCartons || [];

      const spots = [];
      for (const b of boxes3d) {
        const cc = this.store.getColorCode(b.colorCodeId);
        spots.push(`
          <div class="scan-spot">
            <div class="flex-row flex-1">
              <span class="dot-mini" style="background:${safeHex(cc ? cc.hex : null, '#007AFF')}"></span>
              <div class="ios-row-main">
                <div class="xs muted">Plan 3D</div>
                <div class="scan-spot-coord">${esc(format3dCoord(b))}</div>
              </div>
            </div>
            <button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-action="locate-3d-box" data-id="${esc(b.id)}">Voir en 3D</button>
          </div>
        `);
      }

      for (const l of locs) {
        const hex = safeHex(l.colorCode ? l.colorCode.hex : null, '#007AFF');
        spots.push(`
          <div class="scan-spot">
            <div class="flex-row flex-1">
              <span class="dot-mini" style="background:${hex}"></span>
              <div class="ios-row-main">
                <div class="xs muted">${esc(l.zone)}</div>
                <div class="scan-spot-coord mono">${esc(l.code)}</div>
                <div class="sm muted">${esc(l.denomination)}</div>
              </div>
            </div>
            <button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-action="open-location" data-id="${esc(l.id)}">Voir</button>
          </div>
        `);
      }

      if (pending.length > 0) {
        spots.push(`
          <div class="scan-spot">
            <div class="ios-row-main">
              <div class="xs muted">En attente</div>
              <div class="bold">${pending.length} carton(s) sur le quai</div>
            </div>
            <button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-action="open-link-carton" data-id="${esc(pending[0].id)}">Ranger</button>
          </div>
        `);
      }

      return `
        <section class="scan-result-hero">
          <div class="flex-between">
            <span class="ios-pill ios-pill-green">${icon('pin', 'icon-sm')} Déjà enregistré</span>
            <span class="xs mono muted">${esc(rep.normalizedCode)}</span>
          </div>

          <div class="flex-row">
            ${p ? this.renderAvatar(p) : ''}
            <div class="ios-row-main">
              <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;line-height:1.2">
                ${p ? esc(p.name) : rep.location ? esc(rep.location.code) : esc(rep.primaryBox3d ? rep.primaryBox3d.label : rep.normalizedCode)}
              </div>
              <div class="sm muted" style="margin-top:2px">
                ${p ? `${esc(p.sku)} · ${rep.totalUnits} unité(s)` : `${rep.totalCartons} carton(s) · ${rep.totalUnits} unité(s)`}
              </div>
            </div>
          </div>

          ${spots.length > 0
            ? `<div class="ios-stack-sm">${spots.join('')}</div>`
            : `<div class="scan-spot"><span class="sm muted">Aucun emplacement encore attribué à ce produit.</span></div>`}

          <div class="flex-row flex-wrap">
            ${p ? `<button type="button" class="ios-btn ios-btn-gray ios-btn-sm flex-1" data-action="open-product" data-id="${esc(p.id)}">Fiche produit</button>` : ''}
            ${p ? `<button type="button" class="ios-btn ios-btn-tinted ios-btn-sm flex-1" data-action="place-product-3d" data-id="${esc(p.id)}">Placer en 3D</button>` : ''}
          </div>
        </section>
      `;
    }

    // =========================================================================
    // ONGLET 3 : STOCK (PRODUITS & EMPLACEMENTS — INSET GROUPED LISTS)
    // =========================================================================
    renderStockTab() {
      const q = this.ui.stockSearch.trim().toLowerCase();
      const products = this.store.state.products.filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.ean && p.ean.toLowerCase().includes(q))
        );
      });
      const locations = this.store.state.locations.filter((l) => {
        if (!q) return true;
        return (
          l.code.toLowerCase().includes(q) ||
          l.denomination.toLowerCase().includes(q) ||
          l.zone.toLowerCase().includes(q)
        );
      });

      return `
        <div class="ios-stack">
          <header class="ios-header">
            <h1 class="ios-large-title">Stock</h1>
            <button type="button" class="ios-link" data-action="${this.ui.stockSub === 'products' ? 'open-edit-product' : 'open-edit-loc'}">
              ${icon('plus', 'icon-sm')} <span>Ajouter</span>
            </button>
          </header>

          <div class="ios-stack-sm">
            <div class="ios-segmented" role="tablist">
              <button type="button" class="ios-seg-btn ${this.ui.stockSub === 'products' ? 'is-active' : ''}" data-action="set-stock-sub" data-sub="products">Produits (${this.store.state.products.length})</button>
              <button type="button" class="ios-seg-btn ${this.ui.stockSub === 'locations' ? 'is-active' : ''}" data-action="set-stock-sub" data-sub="locations">Emplacements (${this.store.state.locations.length})</button>
            </div>

            <div class="ios-search-wrap">
              ${icon('search', 'ios-search-icon icon-sm')}
              <input type="search" id="stock-search" class="ios-input ios-search-input" value="${esc(this.ui.stockSearch)}" placeholder="Rechercher" />
            </div>
          </div>

          ${this.ui.stockSub === 'products' ? `
            ${products.length === 0 ? `
              <div class="ios-card empty-block">
                <div>Aucun produit</div>
                <div style="margin-top:12px">
                  <button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-action="goto-scanner">Scanner un premier produit</button>
                </div>
              </div>
            ` : `
              <div class="ios-list">
                ${products.map((p) => {
                  const st = this.store.getProductStats(p.id);
                  const spot = st.boxes3d[0]
                    ? format3dCoord(st.boxes3d[0])
                    : st.locations[0]
                      ? st.locations[0].code
                      : 'Non placé';
                  return `
                    <button type="button" class="ios-row" data-action="open-product" data-id="${esc(p.id)}">
                      <div class="flex-row flex-1">
                        ${this.renderAvatar(p)}
                        <div class="ios-row-main">
                          <div class="ios-row-title truncate">${esc(p.name)}</div>
                          <div class="ios-row-sub truncate">${esc(p.sku)} · ${esc(spot)}</div>
                        </div>
                      </div>
                      <div class="ios-row-right">
                        <span>${st.totalUnits} u</span>
                        <span class="ios-chevron">${ICONS.chevron}</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            `}
          ` : `
            ${locations.length === 0 ? `
              <div class="ios-card empty-block">
                <div>Aucun emplacement créé</div>
                <div class="flex-row flex-wrap" style="justify-content:center;margin-top:14px">
                  <button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-action="open-batch-loc">Générer une allée</button>
                  <button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-action="open-edit-loc">Créer un emplacement</button>
                </div>
              </div>
            ` : `
              <div class="ios-list">
                ${locations.map((l) => {
                  const st = this.store.getLocationStats(l.id);
                  const hex = safeHex(st.colorCode ? st.colorCode.hex : null, '#007AFF');
                  return `
                    <button type="button" class="ios-row" data-action="open-location" data-id="${esc(l.id)}">
                      <div class="flex-row flex-1">
                        <span class="dot-mini" style="background:${hex}"></span>
                        <div class="ios-row-main">
                          <div class="ios-row-title mono">${esc(l.code)}</div>
                          <div class="ios-row-sub truncate">${esc(l.denomination)}</div>
                        </div>
                      </div>
                      <div class="ios-row-right">
                        <span>${st.totalCartons}/${l.maxCartons}</span>
                        <span class="ios-chevron">${ICONS.chevron}</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
              <div style="text-align:center">
                <button type="button" class="ios-link sm" data-action="open-batch-loc">Générer une allée complète</button>
              </div>
            `}
          `}
        </div>
      `;
    }

    // =========================================================================
    // ONGLET 4 : EXPORT & RÉGLAGES (STYLE RÉGLAGES APPLE iOS)
    // =========================================================================
    renderExportTab() {
      const points = this.store.listRestorePoints();
      const company = this.store.state.company;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

      return `
        <div class="ios-stack">
          <header class="ios-header">
            <h1 class="ios-large-title">Export</h1>
          </header>

          <section>
            <div class="ios-section-head">
              <span class="ios-section-label">Sauvegarde JSON</span>
            </div>
            <div class="ios-card ios-card-pad ios-stack-sm">
              <div class="sm muted">Exporte vos fiches produits, emplacements et votre plan 3D dans un fichier <span class="mono">.json</span> vérifié SHA-256.</div>
              <button type="button" class="ios-btn ios-btn-primary ios-btn-lg ios-btn-full" data-action="quick-export-json">
                ${icon('export')} <span>Exporter le point (.json)</span>
              </button>
              <button type="button" class="ios-btn ios-btn-gray ios-btn-full" data-action="open-new-restore-point">
                Exporter avec un nom personnalisé
              </button>
            </div>
          </section>

          ${points.length > 0 ? `
            <section>
              <div class="ios-section-head">
                <span class="ios-section-label">Points enregistrés (${points.length})</span>
              </div>
              <div class="ios-list">
                ${points.slice(0, 8).map((rp) => `
                  <div class="ios-row ios-row-static">
                    <div class="ios-row-main">
                      <div class="ios-row-title truncate">${esc(rp.name)}</div>
                      <div class="ios-row-sub">${fmtDate(rp.createdAt)} · ${rp.stats.productsCount} prod · ${rp.stats.boxes3dCount || 0} en 3D</div>
                    </div>
                    <div class="flex-row" style="gap:6px">
                      <button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-action="export-rp" data-id="${esc(rp.id)}">.json</button>
                      <button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-action="apply-rp" data-id="${esc(rp.id)}">Restaurer</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </section>
          ` : ''}

          <section>
            <div class="ios-section-head">
              <span class="ios-section-label">Options</span>
            </div>
            <div class="ios-list">
              <label class="ios-row">
                <div class="ios-row-main"><div class="ios-row-title">Restaurer un fichier .json</div></div>
                <div class="ios-row-right"><span class="ios-chevron">${ICONS.chevron}</span></div>
                <input type="file" id="import-rp-input" accept=".json,application/json" hidden />
              </label>
              <button type="button" class="ios-row" data-action="export-csv" data-kind="products">
                <div class="ios-row-main"><div class="ios-row-title">Exporter le catalogue CSV</div></div>
                <div class="ios-row-right"><span class="ios-chevron">${ICONS.chevron}</span></div>
              </button>
              <button type="button" class="ios-row" data-action="open-labels">
                <div class="ios-row-main"><div class="ios-row-title">Imprimer des étiquettes</div></div>
                <div class="ios-row-right"><span class="ios-chevron">${ICONS.chevron}</span></div>
              </button>
              <button type="button" class="ios-row" data-action="open-company-settings">
                <div class="ios-row-main">
                  <div class="ios-row-title">Entreprise &amp; site</div>
                  <div class="ios-row-sub">${esc(company.name)} · ${esc(company.site)}</div>
                </div>
                <div class="ios-row-right"><span class="ios-chevron">${ICONS.chevron}</span></div>
              </button>
              <div class="ios-row ios-row-static">
                <div class="ios-row-main"><div class="ios-row-title">Mode sombre</div></div>
                <label class="ios-switch">
                  <input type="checkbox" id="toggle-theme-switch" ${isDark ? 'checked' : ''} />
                  <span class="ios-switch-track"></span>
                </label>
              </div>
              <div class="ios-row ios-row-static">
                <div class="ios-row-main"><div class="ios-row-title">Sons du scanner</div></div>
                <label class="ios-switch">
                  <input type="checkbox" id="toggle-sound-switch" ${this.ui.soundEnabled ? 'checked' : ''} />
                  <span class="ios-switch-track"></span>
                </label>
              </div>
            </div>
          </section>

          <section>
            <div class="ios-list">
              <button type="button" class="ios-row" data-action="open-confirm-clear">
                <div class="ios-row-main"><div class="ios-row-title" style="color:var(--red)">Réinitialiser la base</div></div>
              </button>
            </div>
          </section>
        </div>
      `;
    }

    // =========================================================================
    // FEUILLES MODALES iOS (SHEETS ÉPURÉES)
    // =========================================================================
    renderModal() {
      const { type, payload } = this.ui.modal;
      let title = '';
      let body = '';

      if (type === 'editProduct') {
        const existing = payload.id ? this.store.getProduct(payload.id) : null;
        title = existing ? 'Modifier le produit' : payload.fromScan ? 'Nouveau produit scanné' : 'Nouveau produit';
        body = this.renderProductFormSheet(existing, payload);
      } else if (type === 'productDetail') {
        const st = this.store.getProductStats(payload.id);
        if (!st) return '';
        title = st.product.sku;
        body = this.renderProductDetailSheet(st);
      } else if (type === 'editLocation') {
        const existing = payload.id ? this.store.getLocation(payload.id) : null;
        title = existing ? existing.code : 'Nouvel emplacement';
        body = this.renderLocationFormSheet(existing);
      } else if (type === 'locationDetail') {
        const st = this.store.getLocationStats(payload.id);
        if (!st) return '';
        title = st.location.code;
        body = this.renderLocationDetailSheet(st);
      } else if (type === 'batchLocation') {
        title = 'Générer une allée';
        body = this.renderBatchLocationSheet();
      } else if (type === 'dims3d') {
        const w3d = this.store.getWarehouse3d();
        title = 'Dimensions du plan 3D';
        body = `
          <form id="dims3d-form" class="ios-stack-sm">
            <div class="ios-grid-2">
              <div class="ios-field"><label>Colonnes (3–16)</label><input type="number" min="3" max="16" class="ios-input" name="cols" value="${w3d.cols}" required /></div>
              <div class="ios-field"><label>Rangées (3–12)</label><input type="number" min="3" max="12" class="ios-input" name="rows" value="${w3d.rows}" required /></div>
            </div>
            <div class="ios-field"><label>Étages max (1–6)</label><input type="number" min="1" max="6" class="ios-input" name="levels" value="${w3d.levels}" required /></div>
            <button type="submit" class="ios-btn ios-btn-primary ios-btn-full">Appliquer</button>
          </form>
        `;
      } else if (type === 'newRestorePoint') {
        const defName = `Sauvegarde ${new Date().toLocaleDateString('fr-FR')}`;
        title = 'Exporter le point (.json)';
        body = `
          <form id="rp-form" class="ios-stack-sm">
            <div class="ios-field"><label>Nom du fichier</label><input class="ios-input" name="name" value="${esc(defName)}" required /></div>
            <div class="ios-field"><label>Note (optionnel)</label><input class="ios-input" name="note" placeholder="Inventaire mensuel…" /></div>
            <button type="submit" class="ios-btn ios-btn-primary ios-btn-full">Exporter en .json</button>
          </form>
        `;
      } else if (type === 'companySettings') {
        const co = this.store.state.company;
        title = 'Entreprise & site';
        body = `
          <form id="company-form" class="ios-stack-sm">
            <div class="ios-field"><label>Nom</label><input class="ios-input" name="name" value="${esc(co.name)}" required /></div>
            <div class="ios-field"><label>Site</label><input class="ios-input" name="site" value="${esc(co.site)}" /></div>
            <div class="ios-field"><label>Devise</label><input class="ios-input" name="currency" value="${esc(co.currency)}" maxlength="4" /></div>
            <button type="submit" class="ios-btn ios-btn-primary ios-btn-full">Enregistrer</button>
          </form>
        `;
      } else if (type === 'linkCarton') {
        const c = this.store.getCarton(payload.id);
        if (!c) return '';
        title = `Ranger ${c.barcode}`;
        body = `
          <form id="link-carton-form" class="ios-stack-sm">
            <input type="hidden" name="cartonId" value="${esc(c.id)}" />
            <div class="ios-field">
              <label>Emplacement</label>
              <select class="ios-select" name="locationId" required>
                <option value="">Choisir un emplacement…</option>
                ${this.store.state.locations.map((l) => `<option value="${esc(l.id)}" ${c.locationId === l.id ? 'selected' : ''}>${esc(l.code)} — ${esc(l.denomination)}</option>`).join('')}
              </select>
            </div>
            <button type="submit" class="ios-btn ios-btn-primary ios-btn-full" ${this.store.state.locations.length === 0 ? 'disabled' : ''}>Confirmer</button>
          </form>
        `;
      } else if (type === 'labels') {
        const products = this.store.state.products;
        title = 'Étiquettes codes-barres';
        body = `
          <div class="ios-stack-sm">
            ${products.length === 0 ? `<div class="empty-block">Aucun produit à imprimer.</div>` : `
              <button type="button" class="ios-btn ios-btn-primary ios-btn-full" data-action="print-labels">Imprimer (${products.length})</button>
              <div class="print-grid">
                ${products.map((p) => {
                  const pref = p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
                  return `<div class="print-label" style="--lbl-color:${safeHex(pref ? pref.hex : null, '#007AFF')}">
                    <div class="bold">${esc(p.name)}</div>
                    <div class="xs muted mono">${esc(p.sku)}</div>
                    <div style="margin-top:6px">${Barcode.renderBarcodeSVG(p.ean, { format: 'auto', height: 44, moduleWidth: 1.7 })}</div>
                  </div>`;
                }).join('')}
              </div>
            `}
          </div>
        `;
      } else if (type === 'confirmClear') {
        title = 'Réinitialiser la base';
        body = `
          <div class="ios-stack-sm">
            <div class="sm muted">Supprime tous les produits, emplacements et cartons 3D actifs. Une sauvegarde automatique est conservée dans l'historique.</div>
            <button type="button" class="ios-btn ios-btn-danger-solid ios-btn-full" data-action="confirm-clear-all">Confirmer la réinitialisation</button>
            <button type="button" class="ios-btn ios-btn-gray ios-btn-full" data-action="close-modal">Annuler</button>
          </div>
        `;
      }

      return `
        <div class="ios-sheet-backdrop" data-action="backdrop-close">
          <div class="ios-sheet" role="dialog" aria-modal="true">
            <div class="ios-sheet-grabber"></div>
            <div class="ios-sheet-bar">
              <button type="button" class="ios-link" data-action="close-modal">Fermer</button>
              <h2 class="ios-sheet-title">${esc(title)}</h2>
              <span style="width:52px"></span>
            </div>
            <div class="ios-sheet-body">${body}</div>
          </div>
        </div>
      `;
    }

    renderProductFormSheet(p, payload) {
      const opts = payload || {};
      const v = p || {
        sku: opts.prefillSku || this.store.generateNextProductSku(''),
        ean: opts.prefillEan || Barcode.generateEAN13('376024'),
        name: '',
        category: 'Général',
        supplier: '',
        unitsPerCarton: 1,
        unitPriceEur: 0,
        minStock: 0,
        preferredColorCodeId: this.store.state.colorCodes[0]?.id || '',
        description: ''
      };

      return `
        <form id="product-form" class="ios-stack-sm">
          <input type="hidden" name="id" value="${esc(v.id || '')}" />
          <input type="hidden" name="fromScan" value="${opts.fromScan ? '1' : ''}" />

          ${opts.fromScan ? `
            <div class="flex-between" style="background:var(--tint-soft);color:var(--tint);padding:10px 14px;border-radius:12px">
              <span class="sm bold">Code-barres détecté</span>
              <span class="mono bold">${esc(v.ean)}</span>
            </div>
          ` : ''}

          <div class="ios-field">
            <label>Nom du produit</label>
            <input id="prd-name-input" class="ios-input" name="name" value="${esc(v.name)}" placeholder="Ex. Filtre HEPA H13" required />
          </div>

          <div class="ios-grid-2">
            <div class="ios-field">
              <label>Référence (SKU)</label>
              <input class="ios-input mono" name="sku" value="${esc(v.sku)}" required />
            </div>
            <div class="ios-field">
              <label>Quantité / carton</label>
              <input type="number" min="1" class="ios-input" name="unitsPerCarton" value="${v.unitsPerCarton}" />
            </div>
          </div>

          <div class="ios-field">
            <label>Code-barres</label>
            <input id="prd-ean-input" class="ios-input mono" name="ean" value="${esc(v.ean)}" />
          </div>

          <div class="ios-field">
            <label>Couleur</label>
            <select class="ios-select" name="preferredColorCodeId">
              ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}" ${v.preferredColorCodeId === cc.id ? 'selected' : ''}>${esc(cc.name)} (${esc(cc.code)})</option>`).join('')}
            </select>
          </div>

          ${!p ? `
            <div class="ios-list">
              <div class="ios-row ios-row-static">
                <div class="ios-row-main">
                  <div class="ios-row-title">Placer sur le Plan 3D</div>
                  <div class="ios-row-sub">Ajoute automatiquement un carton sur la prochaine case libre</div>
                </div>
                <label class="ios-switch">
                  <input type="checkbox" name="placeIn3d" checked />
                  <span class="ios-switch-track"></span>
                </label>
              </div>
              ${this.store.state.locations.length > 0 ? `
                <div class="ios-row ios-row-static">
                  <div class="ios-field flex-1">
                    <label>Ou relier à un emplacement</label>
                    <select class="ios-select" name="initialLocationId">
                      <option value="">Aucun</option>
                      ${this.store.state.locations.map((l) => `<option value="${esc(l.id)}">${esc(l.code)} — ${esc(l.denomination)}</option>`).join('')}
                    </select>
                  </div>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <details class="ios-details">
            <summary>
              <span>Plus de détails</span>
              <span class="xs muted">Prix, fournisseur, notes</span>
            </summary>
            <div class="ios-details-body">
              <div class="ios-grid-2">
                <div class="ios-field"><label>Catégorie</label><input class="ios-input" name="category" value="${esc(v.category)}" /></div>
                <div class="ios-field"><label>Prix HT (€)</label><input type="number" step="0.01" min="0" class="ios-input" name="unitPriceEur" value="${v.unitPriceEur}" /></div>
              </div>
              <div class="ios-grid-2">
                <div class="ios-field"><label>Fournisseur</label><input class="ios-input" name="supplier" value="${esc(v.supplier || '')}" /></div>
                <div class="ios-field"><label>Seuil alerte stock</label><input type="number" min="0" class="ios-input" name="minStock" value="${v.minStock}" /></div>
              </div>
              <div class="ios-field"><label>Notes</label><textarea class="ios-textarea" name="description" rows="2">${esc(v.description || '')}</textarea></div>
            </div>
          </details>

          <button type="submit" class="ios-btn ios-btn-primary ios-btn-lg ios-btn-full">Enregistrer</button>
        </form>
      `;
    }

    renderProductDetailSheet(st) {
      const p = st.product;
      const cur = this.store.state.company.currency || '€';
      return `
        <div class="ios-stack-sm">
          <div class="ios-card ios-card-pad ios-stack-sm">
            <div class="flex-row">
              ${this.renderAvatar(p)}
              <div class="ios-row-main">
                <div style="font-size:19px;font-weight:700;letter-spacing:-0.02em">${esc(p.name)}</div>
                <div class="sm muted">${esc(p.sku)} · ${esc(p.category)}</div>
              </div>
            </div>
            <div class="barcode-box">${Barcode.renderBarcodeSVG(p.ean, { format: 'auto', height: 48, moduleWidth: 1.8 })}</div>
          </div>

          <div class="ios-metrics">
            <div class="ios-metric"><div class="ios-metric-val">${st.totalUnits}</div><div class="ios-metric-lbl">Unités</div></div>
            <div class="ios-metric"><div class="ios-metric-val">${st.totalCartons}</div><div class="ios-metric-lbl">Cartons</div></div>
            <div class="ios-metric"><div class="ios-metric-val">${fmtMoney(st.stockValueEur, cur)}</div><div class="ios-metric-lbl">Valeur</div></div>
          </div>

          ${st.boxes3d.length > 0 || st.locations.length > 0 ? `
            <div class="ios-list">
              ${st.boxes3d.map((b) => `
                <button type="button" class="ios-row" data-action="locate-3d-box" data-id="${esc(b.id)}">
                  <div class="ios-row-main">
                    <div class="ios-row-title">${esc(format3dCoord(b))}</div>
                    <div class="ios-row-sub">Plan 3D · ${b.quantity} u</div>
                  </div>
                  <div class="ios-row-right"><span>Voir en 3D</span><span class="ios-chevron">${ICONS.chevron}</span></div>
                </button>
              `).join('')}
              ${st.locations.map((l) => `
                <button type="button" class="ios-row" data-action="open-location" data-id="${esc(l.id)}">
                  <div class="ios-row-main">
                    <div class="ios-row-title mono">${esc(l.code)}</div>
                    <div class="ios-row-sub">${esc(l.denomination)}</div>
                  </div>
                  <div class="ios-row-right"><span class="ios-chevron">${ICONS.chevron}</span></div>
                </button>
              `).join('')}
            </div>
          ` : ''}

          <div class="flex-row">
            <button type="button" class="ios-btn ios-btn-tinted flex-1" data-action="place-product-3d" data-id="${esc(p.id)}">Placer en 3D</button>
            <button type="button" class="ios-btn ios-btn-gray flex-1" data-action="open-edit-product" data-id="${esc(p.id)}">Modifier</button>
          </div>
          <button type="button" class="ios-btn ios-btn-danger ios-btn-full" data-action="delete-product" data-id="${esc(p.id)}">Supprimer la fiche</button>
        </div>
      `;
    }

    renderLocationFormSheet(loc) {
      const v = loc || { code: 'LOC-A01-N1', denomination: '', zone: 'Zone A', colorCodeId: this.store.state.colorCodes[0]?.id || '', maxCartons: 6 };
      return `
        <form id="location-form" class="ios-stack-sm">
          <input type="hidden" name="id" value="${esc(v.id || '')}" />
          <div class="ios-field"><label>Code</label><input class="ios-input mono" name="code" value="${esc(v.code)}" required /></div>
          <div class="ios-field"><label>Dénomination</label><input class="ios-input" name="denomination" value="${esc(v.denomination)}" placeholder="Allée A · Rack 01" required /></div>
          <div class="ios-grid-2">
            <div class="ios-field"><label>Zone</label><input class="ios-input" name="zone" value="${esc(v.zone)}" /></div>
            <div class="ios-field"><label>Capacité (cartons)</label><input type="number" min="1" class="ios-input" name="maxCartons" value="${v.maxCartons}" /></div>
          </div>
          <div class="ios-field">
            <label>Couleur</label>
            <select class="ios-select" name="colorCodeId">
              ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}" ${v.colorCodeId === cc.id ? 'selected' : ''}>${esc(cc.name)} (${esc(cc.code)})</option>`).join('')}
            </select>
          </div>
          <button type="submit" class="ios-btn ios-btn-primary ios-btn-lg ios-btn-full">Enregistrer</button>
        </form>
      `;
    }

    renderLocationDetailSheet(st) {
      const loc = st.location;
      return `
        <div class="ios-stack-sm">
          <div class="ios-card ios-card-pad ios-stack-sm">
            <div style="font-size:20px;font-weight:700" class="mono">${esc(loc.code)}</div>
            <div class="sm muted">${esc(loc.denomination)} · ${st.totalCartons}/${loc.maxCartons} carton(s)</div>
            <div class="barcode-box">${Barcode.renderBarcodeSVG(loc.code, { height: 48, moduleWidth: 1.9 })}</div>
          </div>
          ${st.cartons.length > 0 ? `
            <div class="ios-list">
              ${st.cartons.map((c) => {
                const p = this.store.getProduct(c.productId);
                return `<div class="ios-row ios-row-static">
                  <div class="ios-row-main">
                    <div class="ios-row-title">${esc(p ? p.name : c.barcode)}</div>
                    <div class="ios-row-sub mono">${esc(c.barcode)} · ${c.quantity} u</div>
                  </div>
                </div>`;
              }).join('')}
            </div>
          ` : `<div class="ios-card empty-block">Emplacement libre</div>`}
          <div class="flex-row">
            <button type="button" class="ios-btn ios-btn-gray flex-1" data-action="open-edit-loc" data-id="${esc(loc.id)}">Modifier</button>
            <button type="button" class="ios-btn ios-btn-danger flex-1" data-action="delete-location" data-id="${esc(loc.id)}">Supprimer</button>
          </div>
        </div>
      `;
    }

    renderBatchLocationSheet() {
      return `
        <form id="batch-loc-form" class="ios-stack-sm">
          <div class="ios-grid-2">
            <div class="ios-field"><label>Zone</label><input class="ios-input" name="zone" value="Zone A" required /></div>
            <div class="ios-field"><label>Allée</label><input class="ios-input mono" name="aisle" value="A" maxlength="4" required /></div>
          </div>
          <div class="ios-grid-2">
            <div class="ios-field"><label>Travée début</label><input type="number" min="1" class="ios-input" name="bayStart" value="1" /></div>
            <div class="ios-field"><label>Travée fin</label><input type="number" min="1" class="ios-input" name="bayEnd" value="4" /></div>
          </div>
          <div class="ios-grid-2">
            <div class="ios-field"><label>Niveaux</label><input type="number" min="1" max="6" class="ios-input" name="levels" value="2" /></div>
            <div class="ios-field"><label>Couleur</label>
              <select class="ios-select" name="colorCodeId">
                ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}">${esc(cc.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <button type="submit" class="ios-btn ios-btn-primary ios-btn-lg ios-btn-full">Générer</button>
        </form>
      `;
    }

    // =========================================================================
    // ÉVÉNEMENTS DOM
    // =========================================================================
    _attachHandlers() {
      const root = this.root;

      root.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => this.setTab(btn.dataset.tab));
      });

      root.querySelectorAll('[data-action]').forEach((el) => {
        const act = el.dataset.action;
        el.addEventListener('click', (e) => {
          if (act === 'backdrop-close') {
            if (e.target === el) this.closeModal();
            return;
          }
          e.stopPropagation();

          switch (act) {
            case 'quick-export-json': this.exportInstantJSON(); break;
            case 'launch-scanner': this.launchScanner(); break;
            case 'goto-scanner': this.setTab('scanner'); break;
            case 'scan-direct': this.handleScannedCode(el.dataset.code, 'Historique'); break;
            case 'set-stock-sub': this.ui.stockSub = el.dataset.sub; this.render(); break;

            // Mapping 3D
            case 'set-3d-tool': this.ui.map3d.tool = el.dataset.tool; this.render(); break;
            case 'set-3d-color': this.ui.map3d.addColorCodeId = el.dataset.id; this.render(); break;
            case 'open-3d-dims': this.openModal('dims3d'); break;
            case 'cam3d-rot-l': if (this._map3d) this._map3d.rotateBy(-0.42); break;
            case 'cam3d-rot-r': if (this._map3d) this._map3d.rotateBy(0.42); break;
            case 'cam3d-zoom-in': if (this._map3d) this._map3d.zoomBy(1.18); break;
            case 'cam3d-zoom-out': if (this._map3d) this._map3d.zoomBy(0.84); break;
            case 'cam3d-preset': if (this._map3d) this._map3d.setPresetView(el.dataset.preset); break;
            case 'add-3d-next-free': {
              const slot = this.store.findFirstFree3dSlot();
              if (!slot) { this.toast('Plan 3D plein'); break; }
              try {
                const prd = this.ui.map3d.addProductId ? this.store.getProduct(this.ui.map3d.addProductId) : null;
                const created = this.store.add3dBox({
                  x: slot.x, y: slot.y, z: slot.z,
                  colorCodeId: this.ui.map3d.addColorCodeId,
                  productId: prd ? prd.id : '',
                  label: prd ? prd.sku : '',
                  barcode: prd ? prd.ean : '',
                  quantity: prd ? prd.unitsPerCarton : 1
                });
                this.ui.map3d.selectedBoxId = created.id;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Ajouté · ${format3dCoord(created)}`);
              } catch (err) { this.toast(err.message); }
              break;
            }
            case 'stack-on-3d-box': {
              const b = this.store.get3dBox(el.dataset.id);
              if (!b) break;
              try {
                const created = this.store.add3dBox({
                  x: b.x, y: b.y, colorCodeId: b.colorCodeId,
                  productId: b.productId, label: b.label, barcode: b.barcode, quantity: b.quantity
                });
                this.ui.map3d.selectedBoxId = created.id;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Empilé · ${format3dCoord(created)}`);
              } catch (err) { this.toast(err.message); }
              break;
            }
            case 'remove-3d-box':
              try {
                const removed = this.store.remove3dBox(el.dataset.id, { applyGravity: true });
                if (this.ui.map3d.selectedBoxId === el.dataset.id) this.ui.map3d.selectedBoxId = null;
                this.toast(`Retiré · ${format3dCoord(removed)}`);
              } catch (err) { this.toast(err.message); }
              break;
            case 'undo-3d':
              try { this.store.undoLast3dAction(); this.toast('Annulé'); }
              catch (err) { this.toast(err.message); }
              break;
            case 'clear-3d-all':
              this.store.clear3dBoxes();
              this.ui.map3d.selectedBoxId = null;
              this.toast('Plan 3D vidé');
              break;
            case 'locate-3d-box':
              this.ui.modal = null;
              this.focusBoxIn3D(el.dataset.id);
              break;
            case 'place-product-3d': {
              const prd = this.store.getProduct(el.dataset.id);
              const slot = this.store.findFirstFree3dSlot();
              if (!prd || !slot) { this.toast('Plan 3D plein'); break; }
              try {
                const created = this.store.add3dBox({
                  x: slot.x, y: slot.y, z: slot.z,
                  colorCodeId: prd.preferredColorCodeId || this.store.state.colorCodes[0].id,
                  productId: prd.id, label: prd.sku, barcode: prd.ean, quantity: prd.unitsPerCarton
                });
                playBeep('success', this.ui.soundEnabled);
                this.toast(`Placé · ${format3dCoord(created)}`);
              } catch (err) { this.toast(err.message); }
              break;
            }

            // Stock & Modales
            case 'open-product': this.openModal('productDetail', { id: el.dataset.id }); break;
            case 'open-edit-product': this.openModal('editProduct', { id: el.dataset.id || null }); break;
            case 'delete-product':
              try { this.store.deleteProduct(el.dataset.id); this.closeModal(); this.toast('Fiche supprimée'); }
              catch (err) { this.toast(err.message); }
              break;
            case 'open-location': this.openModal('locationDetail', { id: el.dataset.id }); break;
            case 'open-edit-loc': this.openModal('editLocation', { id: el.dataset.id || null }); break;
            case 'open-batch-loc': this.openModal('batchLocation'); break;
            case 'delete-location':
              try { this.store.deleteLocation(el.dataset.id); this.closeModal(); this.toast('Emplacement supprimé'); }
              catch (err) { this.toast(err.message); }
              break;
            case 'open-link-carton': this.openModal('linkCarton', { id: el.dataset.id }); break;
            case 'open-new-restore-point': this.openModal('newRestorePoint'); break;
            case 'open-company-settings': this.openModal('companySettings'); break;
            case 'open-labels': this.openModal('labels'); break;
            case 'open-confirm-clear': this.openModal('confirmClear'); break;
            case 'confirm-clear-all':
              this.store.clearAllData();
              this.ui.map3d.selectedBoxId = null;
              this.ui.lastLocatedReport = null;
              this.closeModal();
              this.toast('Base réinitialisée');
              break;
            case 'export-rp':
              try {
                const rp = this.store.listRestorePoints().find((r) => r.id === el.dataset.id);
                const json = this.store.exportRestorePoint(el.dataset.id);
                const slug = (rp ? rp.name : 'backup').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 36);
                this._downloadText(json, `vms_stockmap_${slug}.json`, 'application/json');
                this.toast('Export .json prêt');
              } catch (err) { this.toast(err.message); }
              break;
            case 'apply-rp':
              try {
                this.store.applyRestorePoint(el.dataset.id);
                this.toast('Sauvegarde restaurée');
              } catch (err) { this.toast(err.message); }
              break;
            case 'export-csv':
              this._downloadText(this.store.exportCSV(el.dataset.kind), `stockmap_${el.dataset.kind}.csv`, 'text/csv;charset=utf-8');
              this.toast('CSV exporté');
              break;
            case 'print-labels':
              if (window.VMSAndroid && typeof window.VMSAndroid.printLabels === 'function') window.VMSAndroid.printLabels();
              else window.print();
              break;
            case 'close-modal': this.closeModal(); break;
          }
        });
      });

      // Sélecteur produit du Plan 3D
      document.getElementById('map3d-product-select')?.addEventListener('change', (e) => {
        this.ui.map3d.addProductId = e.target.value;
        const p = e.target.value ? this.store.getProduct(e.target.value) : null;
        if (p && p.preferredColorCodeId) this.ui.map3d.addColorCodeId = p.preferredColorCodeId;
        this.render();
      });

      // Formulaire Scanner manuel / douchette
      document.getElementById('scan-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = document.getElementById('scan-input');
        const val = inp ? inp.value.trim() : '';
        if (val) {
          inp.value = '';
          this.handleScannedCode(val, 'Saisie');
        } else {
          this.launchScanner();
        }
      });

      // Recherche Stock (préserve focus & curseur)
      const stockSearch = document.getElementById('stock-search');
      if (stockSearch) {
        stockSearch.addEventListener('input', () => {
          const pos = stockSearch.selectionStart;
          this.ui.stockSearch = stockSearch.value;
          this.render();
          const fresh = document.getElementById('stock-search');
          if (fresh) {
            fresh.focus();
            try { fresh.setSelectionRange(pos, pos); } catch (_) {}
          }
        });
      }

      // Switches Réglages iOS
      document.getElementById('toggle-theme-switch')?.addEventListener('change', () => {
        if (this.options.onToggleTheme) this.options.onToggleTheme();
        this.render();
      });
      document.getElementById('toggle-sound-switch')?.addEventListener('change', (e) => {
        this.ui.soundEnabled = e.target.checked;
      });

      // Restauration fichier .json
      document.getElementById('import-rp-input')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const { restorePoint } = this.store.importRestorePointJSON(reader.result, { restoreNow: true });
            this.toast(`Restauré : ${restorePoint.name}`);
          } catch (err) { this.toast(err.message); }
        };
        reader.readAsText(file);
      });

      // Formulaires des feuilles modales
      document.getElementById('product-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = Object.fromEntries(fd.entries());
        const wasNew = !data.id;
        const fromScan = data.fromScan === '1';
        const placeIn3d = fd.get('placeIn3d') === 'on';
        const initialLocId = data.initialLocationId || '';

        try {
          const saved = this.store.saveProduct(data);
          if (wasNew && initialLocId) {
            try {
              this.store.createCartons({ productId: saved.id, count: 1, quantity: saved.unitsPerCarton, locationId: initialLocId });
            } catch (_) {}
          }
          if (wasNew && placeIn3d) {
            const slot = this.store.findFirstFree3dSlot();
            if (slot) {
              try {
                this.store.add3dBox({
                  x: slot.x, y: slot.y, z: slot.z,
                  colorCodeId: saved.preferredColorCodeId || this.store.state.colorCodes[0].id,
                  productId: saved.id, label: saved.sku, barcode: saved.ean, quantity: saved.unitsPerCarton
                });
              } catch (_) {}
            }
          }
          playBeep('success', this.ui.soundEnabled);
          if (fromScan) {
            this.ui.lastLocatedReport = this.store.lookupCodeLocationReport(saved.ean || saved.sku);
            this.closeModal();
          } else {
            this.closeModal();
          }
          this.toast(`${saved.name} enregistré`);
        } catch (err) { this.toast(err.message); }
      });

      document.getElementById('location-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const saved = this.store.saveLocation(Object.fromEntries(new FormData(e.target).entries()));
          this.closeModal();
          this.toast(`${saved.code} enregistré`);
        } catch (err) { this.toast(err.message); }
      });

      document.getElementById('batch-loc-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const created = this.store.generateBatchLocations(Object.fromEntries(new FormData(e.target).entries()));
        this.closeModal();
        this.toast(`${created.length} emplacement(s) créé(s)`);
      });

      document.getElementById('dims3d-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const { warehouse3d } = this.store.updateWarehouse3dDimensions(Object.fromEntries(new FormData(e.target).entries()));
        this.closeModal();
        this.toast(`Plan ${warehouse3d.cols}×${warehouse3d.rows}×${warehouse3d.levels}`);
      });

      document.getElementById('rp-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const { json, filename } = this.store.exportInstantRestorePoint(fd.name, fd.note);
        this.closeModal();
        this._downloadText(json, filename, 'application/json');
        this.toast('Export .json prêt');
      });

      document.getElementById('company-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        this.store.updateCompany(Object.fromEntries(new FormData(e.target).entries()));
        this.closeModal();
        this.toast('Enregistré');
      });

      document.getElementById('link-carton-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target).entries());
        try {
          const res = this.store.linkCartonToLocation(d.cartonId, d.locationId);
          this.closeModal();
          this.toast(`Rangé en ${res.location.code}`);
        } catch (err) { this.toast(err.message); }
      });
    }

    _downloadText(content, filename, mime) {
      if (window.VMSAndroid && typeof window.VMSAndroid.saveFile === 'function') {
        window.VMSAndroid.saveFile(String(filename), String(mime), String(content));
        return;
      }
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 500);
    }
  }

  global.WMSApp = WMSApp;
})(typeof window !== 'undefined' ? window : globalThis);
