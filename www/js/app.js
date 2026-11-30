/**
 * Interface applicative v3.0 — VMS · StockMap (TPE / PME Edition)
 * - Export direct .json vérifié SHA-256 (et gestion complète des points de restauration)
 * - High Standard Scanning System VMS :
 *     • Nouveau code-barres -> allume automatiquement la Fiche Produit pour l'enregistrer
 *     • Code-barres / référence existante -> indique immédiatement où il se trouve (Emplacements + Plan 3D)
 * - Mapping 3D interactif dans Pilotage (environnement rectangulaire, ajout & retrait de cartons)
 * - Zéro mode démo : démarrage vierge prêt pour la production
 */

(function (global) {
  'use strict';

  const Barcode = global.BarcodeEngine;
  const { WMSStore, safeHex, safePhotoDataUrl, colIndexToLabel, format3dCoord } = global.WMSStoreModule;
  const Map3DMod = global.Warehouse3DMapModule;

  const ICONS = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8"/><path d="M11 8v8"/><path d="M15 8v8"/><path d="M17 8v8"/></svg>',
    warehouse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect x="6" y="10" width="12" height="12"/></svg>',
    product: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
    restore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    cube3d: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    torch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    switchCam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/><path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5"/><polyline points="17 17 20 14 17 11"/><polyline points="7 7 4 10 7 13"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
    volumeOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    volumeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
    sunMoon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
  };

  function icon(name, cls) {
    return `<span class="wms-icon ${cls || ''}" aria-hidden="true">${ICONS[name] || ''}</span>`;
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
    return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function fmtMoney(val, currency) {
    return Number(val || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (currency || '€');
  }

  function fmtKB(bytes) {
    return Math.max(1, Math.round((Number(bytes) || 0) / 1024)) + ' Ko';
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
      if (kind === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046, now);
        osc.frequency.setValueAtTime(1396, now + 0.08);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now); osc.stop(now + 0.23);
      } else if (kind === 'located') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(988, now);
        osc.frequency.setValueAtTime(1318, now + 0.07);
        gain.gain.setValueAtTime(0.10, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.start(now); osc.stop(now + 0.20);
      } else if (kind === 'new') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.06);
        osc.frequency.setValueAtTime(1174, now + 0.12);
        gain.gain.setValueAtTime(0.10, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now); osc.stop(now + 0.25);
      } else if (kind === 'step') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now); osc.stop(now + 0.12);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now); osc.stop(now + 0.26);
      }
    } catch (_) {}
  }

  function haptic(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern || 55); } catch (_) {}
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
        tab: 'overview', // 'overview' | 'warehouse' | 'scanner' | 'products' | 'system'
        warehouseSub: 'map', // 'map' | 'cartons' | 'colors'
        systemSub: 'restore', // 'restore' | 'labels' | 'journal'

        soundEnabled: true,
        autoLink: true,
        scanMode: 'smart', // 'smart' (VMS Auto) | 'link' (Liaison 1-à-1) | 'burst' (Rafale)
        selectedCartonId: null,
        selectedLocationId: null,
        scannedProductPromptId: null,
        lastLocatedReport: null,
        scanHistory: [],
        lastScanBanner: null,
        cameraActive: false,
        cameraEngineLabel: '',

        // État Mapping 3D (Pilotage)
        map3d: {
          yaw: -0.68,
          pitch: 0.58,
          zoom: 1.0,
          tool: 'add', // 'add' | 'remove' | 'inspect'
          selectedBoxId: null,
          highlightBoxId: null,
          addColorCodeId: this.store.state.colorCodes[0]?.id || 'cc-std',
          addProductId: '',
          addLabel: '',
          addQuantity: 1,
          gravity: true,
          tall: false
        },

        // Filtres Entrepôt
        mapSearch: '',
        mapColorId: 'all',
        mapAvail: 'all',
        mapViewMode: 'grid',
        ctnSearch: '',
        ctnStatus: 'active',
        ctnColorId: 'all',

        // Filtres Produits
        prodSearch: '',
        prodCategory: 'all',
        prodStockFilter: 'all',

        // Étiquettes & Journal
        labelTarget: 'cartons',
        selectedLabelIds: new Set(),
        movFilter: 'all',

        modal: null
      };

      this._hidBuffer = '';
      this._hidLastKeyAt = 0;
      this._toasts = [];
      this._detectFlashTimer = null;
      this._highlightTimer = null;

      this._mountShell();
      this.store.subscribe(() => this.render());
      this._bindGlobalEvents();
      this.render();

      if (this.options.enableApiSync) {
        this.store.trySyncFromApi();
      }
    }

    // =========================================================================
    // MONTAGE UNIQUE DU SHELL + DOCK CAMÉRA HIGH STANDARD PERSISTANT
    // =========================================================================
    _mountShell() {
      this.root.innerHTML = `
        <div class="wms-shell">
          <header id="wms-header-slot" class="wms-header wms-no-print"></header>

          <main class="wms-main-wrap">
            <!-- Dock Caméra High Standard Persistant : JAMAIS détruit par render() -->
            <section id="wms-cam-dock" class="wms-cam-dock wms-no-print is-hidden">
              <div class="wms-cam-card">
                <div class="wms-cam-controls">
                  <div class="wms-flex-gap wms-wrap">
                    <span class="wms-status-dot"></span>
                    <strong class="wms-sm">High Standard VMS Scanner</strong>
                    <span id="wms-cam-engine" class="wms-xs wms-muted"></span>
                  </div>
                  <div class="wms-flex-gap wms-wrap">
                    <button type="button" id="wms-cam-torch" class="wms-btn wms-btn-secondary wms-btn-sm" hidden>
                      ${icon('torch')} <span>Torche</span>
                    </button>
                    <button type="button" id="wms-cam-rescan" class="wms-btn wms-btn-secondary wms-btn-sm" title="Réarmer et refaire la mise au point">
                      ${icon('scan')} <span>Re-scan</span>
                    </button>
                    <button type="button" id="wms-cam-switch" class="wms-btn wms-btn-secondary wms-btn-sm">
                      ${icon('switchCam')} <span>Inverser</span>
                    </button>
                    <button type="button" id="wms-cam-stop" class="wms-btn wms-btn-danger wms-btn-sm">
                      ${icon('close')} <span>Arrêter</span>
                    </button>
                  </div>
                </div>

                <div id="wms-cam-stage" class="wms-cam-stage" title="Touchez pour refaire la mise au point">
                  <video id="wms-live-video" playsinline muted autoplay></video>
                  <canvas id="wms-cam-bbox" class="wms-cam-bbox"></canvas>
                  <div class="wms-hud-overlay">
                    <div class="wms-hud-reticle">
                      <span class="wms-hud-corner wms-hud-tl"></span>
                      <span class="wms-hud-corner wms-hud-tr"></span>
                      <span class="wms-hud-corner wms-hud-bl"></span>
                      <span class="wms-hud-corner wms-hud-br"></span>
                      <div class="wms-hud-laser"></div>
                    </div>
                  </div>
                  <div id="wms-hud-telemetry" class="wms-hud-telemetry">VMS HD · En attente</div>
                  <div id="wms-hud-pill" class="wms-hud-pill">Placez un code-barres dans le cadre…</div>
                </div>

                <div id="wms-cam-zoom-row" class="wms-flex-gap" hidden>
                  <label class="wms-xs wms-muted wms-nowrap" for="wms-cam-zoom">Zoom</label>
                  <input type="range" id="wms-cam-zoom" class="wms-flex-1" min="1" max="4" step="0.1" value="1" />
                </div>
              </div>
            </section>

            <div id="wms-view-slot"></div>
          </main>

          <nav id="wms-bottom-nav-slot" class="wms-bottom-nav wms-no-print" aria-label="Catégories principales"></nav>
          <div id="wms-modal-slot" class="wms-no-print"></div>
        </div>
      `;

      document.getElementById('wms-cam-stop').addEventListener('click', () => this.stopCamera());
      document.getElementById('wms-cam-rescan').addEventListener('click', () => {
        this.liveScanner.resetCooldown();
        this.liveScanner.resumeDetection();
        this.liveScanner.triggerRefocus();
        const pill = document.getElementById('wms-hud-pill');
        if (pill) pill.textContent = 'Prêt · Visez un code-barres (EAN-13/8, Code 128, ITF-14, QR)…';
      });
      document.getElementById('wms-cam-stage').addEventListener('click', () => {
        this.liveScanner.triggerRefocus();
      });
      document.getElementById('wms-cam-switch').addEventListener('click', async () => {
        try {
          await this.liveScanner.switchCamera();
        } catch (_) {
          this.toast('Changement de caméra impossible.', 'warn');
        }
      });
      document.getElementById('wms-cam-torch').addEventListener('click', async () => {
        const on = await this.liveScanner.toggleTorch();
        const btn = document.getElementById('wms-cam-torch');
        if (btn) btn.classList.toggle('wms-btn-primary', on);
      });
      document.getElementById('wms-cam-zoom').addEventListener('input', (e) => {
        this.liveScanner.setZoom(e.target.value);
      });
    }

    async startCamera() {
      if (this.ui.cameraActive) return;
      const dock = document.getElementById('wms-cam-dock');
      const videoEl = document.getElementById('wms-live-video');
      const pill = document.getElementById('wms-hud-pill');
      const engineEl = document.getElementById('wms-cam-engine');
      const teleEl = document.getElementById('wms-hud-telemetry');
      const torchBtn = document.getElementById('wms-cam-torch');
      const zoomRow = document.getElementById('wms-cam-zoom-row');
      const zoomInp = document.getElementById('wms-cam-zoom');

      if (!dock || !videoEl) return;

      this.ui.tab = 'scanner';
      this.ui.cameraActive = true;
      dock.classList.remove('is-hidden');
      if (pill) pill.textContent = 'Initialisation High Standard VMS (1080p + autofocus)…';
      if (teleEl) teleEl.textContent = 'VMS HD · Démarrage…';
      this.render();

      try {
        await this.liveScanner.start(videoEl, {
          onReady: ({ engineLabel, capabilities }) => {
            this.ui.cameraEngineLabel = engineLabel;
            if (engineEl) engineEl.textContent = `· ${engineLabel}`;
            if (pill) pill.textContent = 'Prêt · Scannez un code-barres (fiche produit ou localisation)';
            if (teleEl) teleEl.textContent = `VMS HD · ${this.liveScanner.telemetry.engine}`;
            if (torchBtn) torchBtn.hidden = !capabilities.torch;
            if (zoomRow && zoomInp && capabilities.zoom) {
              zoomRow.hidden = false;
              zoomInp.min = String(capabilities.zoom.min);
              zoomInp.max = String(capabilities.zoom.max);
              zoomInp.step = String(capabilities.zoom.step || 0.2);
              zoomInp.value = String(capabilities.zoom.current);
            } else if (zoomRow) {
              zoomRow.hidden = true;
            }
          },
          onTelemetry: (t) => {
            if (teleEl && this.ui.cameraActive) {
              const lat = t.latencyMs ? ` · ${t.latencyMs} ms` : '';
              teleEl.textContent = `VMS HD · ${t.fps} fps${lat}`;
            }
          },
          onDetect: (res) => {
            this._flashCameraDetect(res.rawValue, res.format, res.boundingBox);
            this.handleScannedCode(res.rawValue, `Caméra (${res.format})`, res);
          }
        });
      } catch (err) {
        this.stopCamera();
        this.toast('Caméra inaccessible (' + (err.message || err.name || 'refus') + '). Utilisez une douchette ou l\'import image.', 'warn');
      }
    }

    _flashCameraDetect(code, format, boundingBox) {
      const stage = document.getElementById('wms-cam-stage');
      const pill = document.getElementById('wms-hud-pill');
      const bboxCanvas = document.getElementById('wms-cam-bbox');
      if (stage) stage.classList.add('is-detected');
      if (pill) pill.textContent = `✓ Verrouillé : ${code} (${format})`;
      haptic([45, 30, 45]);

      if (bboxCanvas && boundingBox) {
        const rect = bboxCanvas.getBoundingClientRect();
        bboxCanvas.width = Math.max(1, Math.round(rect.width));
        bboxCanvas.height = Math.max(1, Math.round(rect.height));
        const bctx = bboxCanvas.getContext('2d');
        bctx.clearRect(0, 0, bboxCanvas.width, bboxCanvas.height);
        const bx = boundingBox.x * bboxCanvas.width;
        const by = boundingBox.y * bboxCanvas.height;
        const bw = boundingBox.width * bboxCanvas.width;
        const bh = boundingBox.height * bboxCanvas.height;
        bctx.strokeStyle = '#22c55e';
        bctx.lineWidth = 3;
        bctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
        bctx.fillRect(bx, by, bw, bh);
        bctx.strokeRect(bx, by, bw, bh);
      }

      if (this._detectFlashTimer) clearTimeout(this._detectFlashTimer);
      this._detectFlashTimer = setTimeout(() => {
        if (stage) stage.classList.remove('is-detected');
        if (bboxCanvas) {
          const bctx = bboxCanvas.getContext('2d');
          if (bctx) bctx.clearRect(0, 0, bboxCanvas.width, bboxCanvas.height);
        }
        if (pill && this.ui.cameraActive) {
          pill.textContent = this.ui.modal ? 'En pause (fiche ouverte)…' : 'Prêt pour le scan suivant…';
        }
      }, 950);
    }

    stopCamera() {
      this.liveScanner.stop();
      this.ui.cameraActive = false;
      const dock = document.getElementById('wms-cam-dock');
      if (dock) dock.classList.add('is-hidden');
      this.render();
    }

    toggleCamera() {
      if (this.ui.cameraActive) this.stopCamera();
      else this.startCamera();
    }

    toast(message, tone) {
      const id = Date.now() + Math.random();
      this._toasts = [...this._toasts.slice(-1), { id, message, tone: tone || 'info' }];
      this._renderToasts();
      setTimeout(() => {
        this._toasts = this._toasts.filter((t) => t.id !== id);
        this._renderToasts();
      }, 2300);
    }

    _renderToasts() {
      let host = document.getElementById('wms-toast-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'wms-toast-host';
        host.className = 'wms-toast-host wms-no-print';
        document.body.appendChild(host);
      }
      host.innerHTML = this._toasts
        .map((t) => `<div class="wms-toast wms-toast-${esc(t.tone)}">${esc(t.message)}</div>`)
        .join('');
    }

    _bindGlobalEvents() {
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.ui.modal) {
          this.closeModal();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          this.setTab('scanner');
          setTimeout(() => document.getElementById('wms-scan-input')?.focus(), 30);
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
            this.handleScannedCode(scanned, 'Douchette HID');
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
        const dock = document.getElementById('wms-cam-dock');
        if (dock) dock.classList.add('is-hidden');
      }
      if (tab !== 'overview' && this._map3d) {
        this._map3d.destroy();
        this._map3d = null;
      }
      this.ui.tab = tab;
      this.render();
    }

    openModal(type, payload) {
      this.ui.modal = { type, payload: payload || {} };
      if (this.ui.cameraActive) {
        this.liveScanner.pauseDetection();
      }
      this.render();
      if (type === 'editProduct' && payload && payload.fromScan) {
        setTimeout(() => {
          document.getElementById('wms-prod-name-input')?.focus();
        }, 40);
      }
    }

    closeModal() {
      this.ui.modal = null;
      if (this.ui.cameraActive) {
        this.liveScanner.resumeDetection();
      }
      this.render();
    }

    async scanFromImageFile(file) {
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = async () => {
        try {
          const res = await Barcode.decodeSource(img, this._workCanvas, false);
          URL.revokeObjectURL(url);
          if (res && res.rawValue) {
            this.handleScannedCode(res.rawValue, `Image (${res.format})`, res);
          } else {
            playBeep('error', this.ui.soundEnabled);
            this.ui.lastScanBanner = {
              type: 'err',
              title: 'Aucun code-barres détecté sur cette image',
              detail: 'Vérifiez que les barres soient nettes et contrastées (EAN-13, EAN-8, Code 128, ITF-14, Code 39).'
            };
            this.render();
          }
        } catch (err) {
          URL.revokeObjectURL(url);
          this.toast('Erreur lecture image : ' + err.message, 'err');
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        this.toast('Fichier image illisible.', 'err');
      };
      img.src = url;
    }

    // =========================================================================
    // HIGH STANDARD SCANNING SYSTEM VMS
    //  • Nouveau code-barres -> ALLUME automatiquement la Fiche Produit
    //  • Code-barres / référence existante -> INDIQUE immédiatement où il se trouve
    // =========================================================================
    handleScannedCode(rawCode, sourceLabel, meta) {
      const code = String(rawCode || '').trim();
      if (!code) return;

      const report = this.store.lookupCodeLocationReport(code);
      const displayCode = report.normalizedCode || code;

      // Enregistrer dans l'historique rapide (6 derniers scans)
      this.ui.scanHistory = [
        {
          code: displayCode,
          found: report.found,
          entityType: report.entityType || 'new',
          label: report.product ? report.product.name : report.location ? report.location.code : displayCode,
          at: new Date().toISOString()
        },
        ...this.ui.scanHistory.filter((h) => h.code !== displayCode)
      ].slice(0, 6);

      // CAS 1 : CODE INCONNU -> ALLUMER IMMEDIATEMENT LA FICHE PRODUIT POUR L'ENREGISTRER
      if (!report.found) {
        playBeep('new', this.ui.soundEnabled);
        haptic([50, 40, 80]);
        this.ui.lastLocatedReport = null;
        this.ui.scannedProductPromptId = null;
        this.ui.lastScanBanner = {
          type: 'info',
          title: `Nouveau code-barres détecté : ${displayCode}`,
          detail: `Source : ${sourceLabel || 'Scan VMS'} — Fiche produit allumée pour enregistrement immédiat.`
        };
        this.openModal('editProduct', {
          prefillEan: displayCode,
          prefillSku: this.store.generateNextProductSku(displayCode),
          fromScan: true,
          sourceLabel: sourceLabel || 'Scan VMS',
          gs1: report.gs1 || null
        });
        return;
      }

      // CAS 2 : CODE / RÉFÉRENCE EXISTE DÉJÀ
      this.ui.lastLocatedReport = {
        ...report,
        sourceLabel: sourceLabel || 'Scan VMS',
        latencyMs: meta && meta.latencyMs ? meta.latencyMs : null,
        scannedAt: new Date().toISOString()
      };

      // Mode VMS Auto (par défaut) : indique simplement et clairement OÙ il se trouve
      if (this.ui.scanMode === 'smart') {
        playBeep('located', this.ui.soundEnabled);
        haptic(65);
        this.ui.lastScanBanner = this._buildLocationSummaryBanner(report);
        this.render();
        return;
      }

      // Mode Rafale (verrouiller emplacement -> enchaîner les cartons)
      if (this.ui.scanMode === 'burst') {
        if (report.entityType === 'location') {
          this.ui.selectedLocationId = report.location.id;
          this.ui.scannedProductPromptId = null;
          const cc = report.location.colorCode;
          playBeep('step', this.ui.soundEnabled);
          this.ui.lastScanBanner = {
            type: 'info',
            title: `Emplacement verrouillé : ${report.location.code}`,
            detail: `${report.location.denomination} · Enchaînez maintenant vos cartons.`,
            colorHex: cc ? cc.hex : null
          };
          this.render();
          return;
        }
        if (report.entityType === 'carton') {
          if (!this.ui.selectedLocationId) {
            this.ui.selectedCartonId = report.carton.id;
            playBeep('located', this.ui.soundEnabled);
            this.ui.lastScanBanner = this._buildLocationSummaryBanner(report);
            this.render();
            return;
          }
          this._executeLink(report.carton.id, this.ui.selectedLocationId, true);
          return;
        }
        playBeep('located', this.ui.soundEnabled);
        this.ui.lastScanBanner = this._buildLocationSummaryBanner(report);
        this.render();
        return;
      }

      // Mode Liaison 1-à-1
      if (report.entityType === 'carton') {
        this.ui.selectedCartonId = report.carton.id;
        this.ui.scannedProductPromptId = null;
        if (this.ui.selectedLocationId && this.ui.autoLink) {
          this._executeLink(report.carton.id, this.ui.selectedLocationId, false);
        } else {
          playBeep('located', this.ui.soundEnabled);
          this.ui.lastScanBanner = this._buildLocationSummaryBanner(report);
          this.render();
        }
      } else if (report.entityType === 'location') {
        this.ui.selectedLocationId = report.location.id;
        const cc = report.location.colorCode;
        if (this.ui.selectedCartonId && this.ui.autoLink) {
          this._executeLink(this.ui.selectedCartonId, report.location.id, false);
        } else {
          playBeep('step', this.ui.soundEnabled);
          this.ui.lastScanBanner = {
            type: 'info',
            title: `Emplacement prêt : ${report.location.code}`,
            detail: `${report.location.denomination} — Scannez le carton à relier.`,
            colorHex: cc ? cc.hex : null
          };
          this.render();
        }
      } else {
        playBeep('located', this.ui.soundEnabled);
        this.ui.lastScanBanner = this._buildLocationSummaryBanner(report);
        this.render();
      }
    }

    _buildLocationSummaryBanner(report) {
      const spots = [];
      for (const l of (report.locations || [])) {
        spots.push(`${l.code} (${l.denomination})`);
      }
      for (const b of (report.boxes3d || [])) {
        spots.push(`Plan 3D : ${format3dCoord(b)}`);
      }
      const firstLocColor = report.locations && report.locations[0] && report.locations[0].colorCode
        ? report.locations[0].colorCode.hex
        : report.boxes3d && report.boxes3d[0]
          ? (this.store.getColorCode(report.boxes3d[0].colorCodeId)?.hex || null)
          : null;

      const name = report.product
        ? `${report.product.name} (${report.product.sku})`
        : report.location
          ? `${report.location.code} · ${report.location.denomination}`
          : report.primaryBox3d
            ? report.primaryBox3d.label
            : report.normalizedCode;

      if (report.entityType === 'location') {
        return {
          type: 'ok',
          title: `Emplacement trouvé : ${report.location.code}`,
          detail: `${report.location.denomination} · ${report.totalCartons} carton(s) (${report.totalUnits} u)`,
          colorHex: firstLocColor
        };
      }

      if (spots.length > 0) {
        return {
          type: 'ok',
          title: `Déjà enregistré : ${name}`,
          detail: `Se trouve en : ${spots.slice(0, 3).join(' · ')}${spots.length > 3 ? ` (+${spots.length - 3})` : ''}`,
          colorHex: firstLocColor
        };
      }

      if (report.pendingCartons && report.pendingCartons.length > 0) {
        return {
          type: 'warn',
          title: `Déjà enregistré : ${name}`,
          detail: `${report.pendingCartons.length} carton(s) sur le quai réception (non encore rangé sur un emplacement).`
        };
      }

      return {
        type: 'info',
        title: `Fiche existante : ${name}`,
        detail: 'Produit déjà enregistré · Aucun carton actuellement positionné en entrepôt ou en 3D.'
      };
    }

    _executeLink(cartonId, locationId, keepLocationForBurst) {
      try {
        const res = this.store.linkCartonToLocation(cartonId, locationId);
        const cc = this.store.getColorCode(res.location.colorCodeId);
        const prd = this.store.getProduct(res.carton.productId);
        playBeep('success', this.ui.soundEnabled);
        haptic(70);

        let mismatchHint = '';
        if (prd && prd.preferredColorCodeId && prd.preferredColorCodeId !== res.location.colorCodeId) {
          const pref = this.store.getColorCode(prd.preferredColorCodeId);
          if (pref) mismatchHint = ` · Zone conseillée : ${pref.name}.`;
        }

        this.ui.lastScanBanner = {
          type: 'ok',
          title: res.unchanged
            ? `${res.carton.barcode} déjà stocké en ${res.location.code}`
            : `${res.isTransfer ? 'Transfert' : 'Liaison'} validée : ${res.carton.barcode} → ${res.location.code}`,
          detail: `${res.location.denomination} [${cc ? cc.code + ' · ' + cc.name : ''}]${mismatchHint}`,
          colorHex: cc ? cc.hex : null,
          canUndo: !res.unchanged
        };

        this.ui.selectedCartonId = null;
        if (!keepLocationForBurst) this.ui.selectedLocationId = null;
        this.render();
      } catch (err) {
        playBeep('error', this.ui.soundEnabled);
        this.ui.lastScanBanner = { type: 'err', title: 'Liaison impossible', detail: err.message };
        this.render();
      }
    }

    // --------------------- EXPORT INSTANTANÉ .JSON ---------------------
    exportInstantJSON() {
      try {
        const { restorePoint, json, filename } = this.store.exportInstantRestorePoint();
        this._downloadText(json, filename, 'application/json');
        this.toast(`Export JSON généré : ${filename} (SHA-256 ✓)`, 'ok');
        return restorePoint;
      } catch (err) {
        this.toast('Export JSON impossible : ' + err.message, 'err');
        return null;
      }
    }

    // --------------------- LOCALISATION EN 3D ---------------------
    focusBoxIn3D(boxId) {
      const box = this.store.get3dBox(boxId);
      if (!box) return;
      this.ui.map3d.selectedBoxId = box.id;
      this.ui.map3d.highlightBoxId = box.id;
      this.ui.map3d.tool = 'inspect';
      this.setTab('overview');
      if (this._highlightTimer) clearTimeout(this._highlightTimer);
      this._highlightTimer = setTimeout(() => {
        this.ui.map3d.highlightBoxId = null;
        if (this._map3d) this._map3d.updateState({ highlightBoxId: null });
      }, 6500);
      setTimeout(() => {
        document.getElementById('wms-map3d-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }

    // --------------------- HELPERS DE RENDU ---------------------
    renderColorBadge(colorCode, extraText) {
      if (!colorCode) return `<span class="wms-badge wms-badge-muted">Sans couleur</span>`;
      const hex = safeHex(colorCode.hex, '#2563EB');
      return `<span class="wms-color-badge" style="--loc-color:${hex}">
        <span class="wms-color-dot" style="background:${hex}"></span>
        <span class="wms-mono">${esc(colorCode.code)}</span>
        <span>${esc(extraText || colorCode.name)}</span>
      </span>`;
    }

    renderLocationPill(locationId, clickable) {
      if (!locationId) return `<span class="wms-badge wms-badge-warn">Quai réception · Non affecté</span>`;
      const loc = this.store.getLocation(locationId);
      if (!loc) return `<span class="wms-badge wms-badge-muted">Emplacement supprimé</span>`;
      const cc = this.store.getColorCode(loc.colorCodeId);
      const hex = safeHex(cc ? cc.hex : null, '#64748B');
      const attrs = clickable ? `data-action="open-location" data-id="${esc(loc.id)}" role="button" tabindex="0"` : '';
      return `<span class="wms-loc-pill ${clickable ? 'wms-clickable' : ''}" style="--loc-color:${hex}" ${attrs} title="${esc(loc.denomination)}">
        <span class="wms-color-dot" style="background:${hex}"></span>
        <span class="wms-mono wms-bold">${esc(loc.code)}</span>
        <span class="wms-loc-pill-denom">${esc(loc.denomination)}</span>
      </span>`;
    }

    renderProductThumb(product, size) {
      const sz = Math.max(24, Math.min(128, parseInt(size, 10) || 42));
      const pref = product && product.preferredColorCodeId ? this.store.getColorCode(product.preferredColorCodeId) : null;
      const hex = safeHex(pref ? pref.hex : null, '#2563EB');
      const safePhoto = product ? safePhotoDataUrl(product.photoDataUrl) : '';
      if (safePhoto) {
        return `<img src="${safePhoto}" alt="${esc(product.name)}" class="wms-thumb" style="width:${sz}px;height:${sz}px" />`;
      }
      const initials = ((product && product.name) || 'PR')
        .split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
      return `<div class="wms-thumb wms-thumb-fallback" style="width:${sz}px;height:${sz}px;--loc-color:${hex}">${esc(initials)}</div>`;
    }

    // =========================================================================
    // RENDU GRANULAIRE (PRÉSERVE LE DOCK CAMÉRA SANS JAMAIS LE DÉTRUIRE)
    // =========================================================================
    render() {
      const kpis = this.store.getGlobalKPIs();
      const company = this.store.state.company;
      const rpCount = this.store.listRestorePoints().length;

      // 1. Header
      const headerSlot = document.getElementById('wms-header-slot');
      if (headerSlot) {
        const themeBtn = this.options.showThemeToggle
          ? `<button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="toggle-theme" title="Thème clair/sombre">${icon('sunMoon')}</button>`
          : '';
        headerSlot.innerHTML = `
          <div class="wms-header-inner">
            <div class="wms-brand">
              <div class="wms-brand-mark">${icon('box')}</div>
              <div class="wms-minw0">
                <div class="wms-brand-title">${esc(company.name)}</div>
                <div class="wms-brand-sub">${esc(company.site)} · VMS StockMap v3</div>
              </div>
            </div>
            <div class="wms-header-actions">
              <div class="wms-status-pill">
                <span class="wms-status-dot"></span>
                <span><strong>${kpis.boxes3dCount}</strong> en 3D · <strong>${kpis.stockedCount}/${kpis.totalCartons}</strong> rangés</span>
              </div>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="quick-export-json" title="Exporter le point de sauvegarde (.json)">
                ${icon('download')} <span class="wms-hide-xs">Exporter .json</span>
              </button>
              <button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="toggle-sound" title="Bip scanner">
                ${icon(this.ui.soundEnabled ? 'volumeOn' : 'volumeOff')}
              </button>
              ${themeBtn}
            </div>
          </div>
        `;
      }

      // 2. Vue courante
      const viewSlot = document.getElementById('wms-view-slot');
      if (viewSlot) {
        if (this.ui.tab === 'overview') viewSlot.innerHTML = this.renderOverviewTab();
        else if (this.ui.tab === 'scanner') viewSlot.innerHTML = this.renderScannerTab();
        else if (this.ui.tab === 'warehouse') viewSlot.innerHTML = this.renderWarehouseTab();
        else if (this.ui.tab === 'products') viewSlot.innerHTML = this.renderProductsTab();
        else viewSlot.innerHTML = this.renderSystemTab();
      }

      // 3. Barre de catégories FIXE EN BAS
      const navSlot = document.getElementById('wms-bottom-nav-slot');
      if (navSlot) {
        const navItems = [
          { id: 'overview', ic: 'overview', label: 'Pilotage', badge: kpis.lowStockCount > 0 ? kpis.lowStockCount : null, err: true },
          { id: 'warehouse', ic: 'warehouse', label: 'Entrepôt', badge: kpis.totalLocations > 0 ? kpis.totalLocations : null, err: false },
          { id: 'scanner', ic: 'scan', label: 'Scanner', badge: kpis.pendingCount > 0 ? kpis.pendingCount : null, center: true },
          { id: 'products', ic: 'product', label: 'Produits', badge: kpis.totalProducts > 0 ? kpis.totalProducts : null, err: false },
          { id: 'system', ic: 'download', label: 'Export', badge: rpCount > 0 ? rpCount : null, err: false }
        ];
        navSlot.innerHTML = `
          <div class="wms-bottom-nav-inner">
            ${navItems.map((it) => `
              <button
                type="button"
                class="wms-bnav-btn ${this.ui.tab === it.id ? 'is-active' : ''} ${it.center ? 'is-scan-center' : ''}"
                data-tab="${it.id}"
                aria-current="${this.ui.tab === it.id ? 'page' : 'false'}"
              >
                ${icon(it.ic)}
                <span class="wms-bnav-label">${it.label}</span>
                ${it.badge != null ? `<span class="wms-bnav-badge ${it.err ? 'is-err' : ''}">${it.badge}</span>` : ''}
              </button>
            `).join('')}
          </div>
        `;
      }

      // 4. Modale
      const modalSlot = document.getElementById('wms-modal-slot');
      if (modalSlot) {
        modalSlot.innerHTML = this.ui.modal ? this.renderModal() : '';
      }

      this._attachDomHandlers();
      this._sync3dMap();
    }

    // =========================================================================
    // MONTAGE / SYNCHRONISATION DU MAPPING 3D DANS PILOTAGE
    // =========================================================================
    _sync3dMap() {
      if (this.ui.tab !== 'overview' || !Map3DMod) {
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
        addPreviewHex: activeCC ? activeCC.hex : '#2563EB',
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
              label: this.ui.map3d.addLabel || (prd ? prd.sku : ''),
              barcode: prd ? prd.ean : '',
              quantity: this.ui.map3d.addQuantity || (prd ? prd.unitsPerCarton : 1)
            });
            this.ui.map3d.selectedBoxId = created.id;
            playBeep('step', this.ui.soundEnabled);
            haptic(35);
            this.toast(`Carton 3D ajouté : ${created.label} (${format3dCoord(created)})`, 'ok');
          } catch (err) {
            playBeep('error', this.ui.soundEnabled);
            this.toast(err.message, 'warn');
          }
        },
        onRemoveBox: (box) => {
          try {
            const removed = this.store.remove3dBox(box.id, { applyGravity: this.ui.map3d.gravity });
            if (this.ui.map3d.selectedBoxId === box.id) this.ui.map3d.selectedBoxId = null;
            playBeep('step', this.ui.soundEnabled);
            haptic(40);
            this.toast(`Carton retiré : ${removed.label} (${format3dCoord(removed)})`, 'info');
          } catch (err) {
            this.toast(err.message, 'err');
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
            haptic(40);
            this.toast(`Carton retiré : ${removed.label} (${format3dCoord(removed)})`, 'info');
          } catch (err) {
            this.toast(err.message, 'err');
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
    // CATÉGORIE 1 : PILOTAGE « BIGGER VIEW » + MAPPING 3D RECTANGULAIRE
    // =========================================================================
    renderOverviewTab() {
      const ov = this.store.getEnterpriseOverview();
      const w3d = ov.warehouse3dStats;
      const cur = ov.company.currency || '€';
      const isFresh =
        ov.kpis.totalProducts === 0 &&
        ov.kpis.totalLocations === 0 &&
        ov.kpis.totalCartons === 0 &&
        w3d.totalBoxes === 0;
      const alertTotal = ov.reorderAlerts.length + ov.expiryAlerts.length;
      const selectedBox = this.ui.map3d.selectedBoxId ? this.store.get3dBox(this.ui.map3d.selectedBoxId) : null;
      const selectedBoxProduct = selectedBox && selectedBox.productId ? this.store.getProduct(selectedBox.productId) : null;
      const selectedBoxCC = selectedBox ? this.store.getColorCode(selectedBox.colorCodeId) : null;
      const activeProducts = this.store.state.products.filter((p) => p.status !== 'archive');

      return `
        <div class="wms-stack">
          <!-- En-tête Bigger View TPE / PME -->
          <section class="wms-hero-banner">
            <div class="wms-minw0">
              <div class="wms-xs wms-muted wms-bold" style="text-transform:uppercase;letter-spacing:.05em">Pilotage · Vue globale TPE / PME</div>
              <h1 class="wms-hero-title">${esc(ov.company.name)} · ${esc(ov.company.site)}</h1>
              <div class="wms-xs wms-muted wms-mt-xs">
                ${ov.lastRestorePoint
                  ? `Dernier export / point : <strong>${esc(ov.lastRestorePoint.name)}</strong> (${fmtDate(ov.lastRestorePoint.createdAt)})`
                  : 'Base prête · Utilisez « Exporter .json » à tout moment pour sauvegarder votre entrepôt.'}
              </div>
            </div>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="quick-export-json">
                ${icon('download')} Exporter .json
              </button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-company-settings">
                ${icon('edit')} Site
              </button>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="goto-scanner-cam">
                ${icon('scan')} Scanner VMS
              </button>
            </div>
          </section>

          <!-- MAPPING 3D INTERACTIF RECTANGULAIRE -->
          <section id="wms-map3d-section" class="wms-card wms-map3d-card">
            <div class="wms-row-between wms-wrap">
              <div>
                <div class="wms-flex-gap wms-wrap">
                  <h2 class="wms-h2">${icon('cube3d')} Mapping 3D · Environnement Rectangulaire</h2>
                  <span class="wms-badge wms-badge-info wms-mono">${w3d.cols}×${w3d.rows}×${w3d.levels}</span>
                  <span class="wms-badge wms-badge-muted wms-tabular"><strong>${w3d.totalBoxes}</strong> / ${w3d.capacity} cartons (${w3d.fillPct}%)</span>
                </div>
                <div class="wms-xs wms-muted wms-mt-xs">Touchez une case ou une pile pour ajouter / enlever un carton · Glissez pour pivoter en 3D à 360°.</div>
              </div>
              <div class="wms-flex-gap wms-wrap">
                ${this.store.lastUndo3d ? `
                  <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="undo-3d">
                    ${icon('undo')} Annuler
                  </button>
                ` : ''}
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-3d-dims">
                  ${icon('edit')} Dimensions
                </button>
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="toggle-3d-tall">
                  ${this.ui.map3d.tall ? 'Compact' : 'Agrandir'}
                </button>
              </div>
            </div>

            <!-- Barre d'outils Ajouter / Enlever / Inspecter -->
            <div class="wms-map3d-tool-bar">
              <div class="wms-segmented" role="tablist" aria-label="Outil Mapping 3D">
                <button type="button" class="wms-seg-btn wms-tool-add ${this.ui.map3d.tool === 'add' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="add">
                  + Ajouter carton
                </button>
                <button type="button" class="wms-seg-btn wms-tool-remove ${this.ui.map3d.tool === 'remove' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="remove">
                  − Enlever carton
                </button>
                <button type="button" class="wms-seg-btn ${this.ui.map3d.tool === 'inspect' ? 'is-active' : ''}" data-action="set-3d-tool" data-tool="inspect">
                  Inspecter
                </button>
              </div>

              <div class="wms-flex-gap wms-wrap">
                <button type="button" class="wms-btn wms-btn-success wms-btn-sm" data-action="add-3d-next-free">
                  ${icon('plus')} Ajouter (case libre)
                </button>
                <button type="button" class="wms-btn wms-btn-danger-ghost wms-btn-sm" data-action="remove-3d-last" ${w3d.totalBoxes === 0 ? 'disabled' : ''}>
                  ${icon('minus')} Retirer dernier
                </button>
                ${w3d.totalBoxes > 0 ? `
                  <button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="clear-3d-all" title="Vider tous les cartons 3D">
                    ${icon('trash')} Vider
                  </button>
                ` : ''}
              </div>
            </div>

            <!-- Canvas 3D + Contrôles caméra (toujours immédiatement visible sur mobile) -->
            <div class="wms-map3d-stage ${this.ui.map3d.tall ? 'is-tall' : ''}">
              <canvas id="wms-3d-canvas" class="wms-3d-canvas"></canvas>
              <div class="wms-map3d-cam-bar">
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-rot-l" title="Pivoter gauche">↺</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-rot-r" title="Pivoter droite">↻</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-zoom-in" title="Zoom +">+</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-zoom-out" title="Zoom −">−</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-preset" data-preset="iso">3D Iso</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-preset" data-preset="top">Dessus</button>
                <button type="button" class="wms-map3d-cam-btn" data-action="cam3d-preset" data-preset="front">Face</button>
              </div>
            </div>

            <!-- Options rapides du carton à poser (mode Ajouter) ou gravité (mode Enlever) -->
            ${this.ui.map3d.tool === 'add' ? `
              <div class="wms-map3d-add-panel">
                <div class="wms-field" style="grid-column: 1 / -1;">
                  <label>Code couleur du carton à poser</label>
                  <div class="wms-color-pills">
                    ${this.store.state.colorCodes.map((cc) => {
                      const hex = safeHex(cc.hex);
                      return `<button type="button" class="wms-color-pill-btn ${this.ui.map3d.addColorCodeId === cc.id ? 'is-active' : ''}" style="--loc-color:${hex}" data-action="set-3d-color" data-id="${esc(cc.id)}">
                        <span class="wms-color-dot" style="background:${hex}"></span>
                        <span class="wms-mono">${esc(cc.code)}</span>
                        <span>${esc(cc.name)}</span>
                      </button>`;
                    }).join('')}
                  </div>
                </div>
                <div class="wms-field">
                  <label>Produit lié (optionnel)</label>
                  <select class="wms-select" id="wms-3d-product-select">
                    <option value="">Carton libre (rapide)</option>
                    ${activeProducts.map((p) => `<option value="${esc(p.id)}" ${this.ui.map3d.addProductId === p.id ? 'selected' : ''}>${esc(p.sku)} · ${esc(p.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="wms-field">
                  <label>Étiquette / Réf. carton</label>
                  <input type="text" class="wms-input wms-mono" id="wms-3d-label-input" value="${esc(this.ui.map3d.addLabel)}" placeholder="Auto (ex: CTN-A1-N1)" maxlength="40" />
                </div>
                <div class="wms-field">
                  <label>Quantité (u)</label>
                  <input type="number" min="1" class="wms-input" id="wms-3d-qty-input" value="${this.ui.map3d.addQuantity}" />
                </div>
              </div>
            ` : this.ui.map3d.tool === 'remove' ? `
              <div class="wms-row-between wms-wrap wms-kv-card">
                <span class="wms-xs">Touchez n'importe quel carton sur le plan 3D pour le retirer immédiatement.</span>
                <label class="wms-toggle-label">
                  <input type="checkbox" id="wms-3d-gravity-toggle" ${this.ui.map3d.gravity ? 'checked' : ''} />
                  <span>Gravité (descendre les cartons au-dessus)</span>
                </label>
              </div>
            ` : ''}

            <!-- Fiche rapide du carton 3D sélectionné / localisé -->
            ${selectedBox ? `
              <div class="wms-map3d-selected">
                <div class="wms-minw0">
                  <div class="wms-flex-gap wms-wrap">
                    <span class="wms-badge wms-badge-info wms-mono">${esc(format3dCoord(selectedBox))}</span>
                    ${this.renderColorBadge(selectedBoxCC)}
                    <strong class="wms-mono">${esc(selectedBox.label)}</strong>
                    <span class="wms-badge wms-badge-muted">${selectedBox.quantity} u</span>
                  </div>
                  <div class="wms-xs wms-muted wms-mt-xs">
                    ${selectedBoxProduct ? `Produit : <strong>${esc(selectedBoxProduct.name)}</strong> (SKU ${esc(selectedBoxProduct.sku)} · EAN ${esc(selectedBoxProduct.ean)})` : selectedBox.barcode ? `Code-barres : ${esc(selectedBox.barcode)}` : 'Carton 3D libre'}
                  </div>
                </div>
                <div class="wms-flex-gap wms-wrap">
                  ${selectedBoxProduct ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-product" data-id="${esc(selectedBoxProduct.id)}">Fiche produit</button>` : ''}
                  <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="stack-on-3d-box" data-id="${esc(selectedBox.id)}">${icon('plus')} Empiler dessus</button>
                  <button type="button" class="wms-btn wms-btn-danger wms-btn-sm" data-action="remove-3d-box" data-id="${esc(selectedBox.id)}">${icon('trash')} Enlever</button>
                </div>
              </div>
            ` : ''}
          </section>

          ${isFresh ? `
            <!-- Démarrage vierge propre (zéro mode démo) -->
            <section class="wms-card wms-card-accent">
              <div class="wms-h2 wms-mb-xs">Démarrage rapide VMS StockMap v3</div>
              <div class="wms-sm wms-muted wms-mb-sm">Votre base est vierge : ajoutez directement des cartons sur le plan 3D ci-dessus, scannez un code-barres pour allumer sa fiche produit, ou exportez votre fichier .json :</div>
              <div class="wms-quick-actions">
                <button type="button" class="wms-quick-tile" data-action="goto-scanner-cam">
                  <span class="wms-quick-tile-ico">${icon('scan')}</span>
                  <div><div class="wms-bold wms-sm">1. Scanner un code</div><div class="wms-xs wms-muted">Allume la fiche produit</div></div>
                </button>
                <button type="button" class="wms-quick-tile" data-action="open-batch-loc">
                  <span class="wms-quick-tile-ico">${icon('warehouse')}</span>
                  <div><div class="wms-bold wms-sm">2. Créer emplacements</div><div class="wms-xs wms-muted">Générer une allée couleur</div></div>
                </button>
                <button type="button" class="wms-quick-tile" data-action="open-edit-product">
                  <span class="wms-quick-tile-ico">${icon('product')}</span>
                  <div><div class="wms-bold wms-sm">3. Fiche produit</div><div class="wms-xs wms-muted">SKU &amp; EAN-13</div></div>
                </button>
                <button type="button" class="wms-quick-tile" data-action="quick-export-json">
                  <span class="wms-quick-tile-ico">${icon('download')}</span>
                  <div><div class="wms-bold wms-sm">4. Exporter le .json</div><div class="wms-xs wms-muted">Sauvegarde SHA-256</div></div>
                </button>
              </div>
            </section>
          ` : ''}

          <!-- 4 KPIs Grand Format -->
          <section class="wms-big-kpi-grid">
            <div class="wms-big-kpi">
              <span class="wms-xs wms-muted">Valorisation totale du stock</span>
              <div class="wms-big-kpi-val">${fmtMoney(ov.totalValuationEur, cur)}</div>
              <span class="wms-xs wms-muted wms-tabular">${ov.kpis.totalUnits} unités · ${ov.kpis.totalProducts} référence(s)</span>
            </div>
            <div class="wms-big-kpi">
              <span class="wms-xs wms-muted">Occupation (Entrepôt &amp; 3D)</span>
              <div class="wms-big-kpi-val">${ov.kpis.occupancyPct}%</div>
              <div class="wms-meter wms-mt-xs"><div class="wms-meter-fill" style="width:${ov.kpis.occupancyPct}%;background:var(--primary)"></div></div>
              <span class="wms-xs wms-muted wms-tabular">${w3d.totalBoxes} ctn 3D · ${ov.kpis.stockedCount}/${ov.totalCapacityCartons} racks</span>
            </div>
            <div class="wms-big-kpi">
              <span class="wms-xs wms-muted">Cartons sur quai (à ranger)</span>
              <div class="wms-big-kpi-val ${ov.kpis.pendingCount > 0 ? 'wms-text-warn' : ''}">${ov.kpis.pendingCount}</div>
              <span class="wms-xs wms-muted">${ov.kpis.pendingCount > 0 ? 'En attente de liaison emplacement' : 'Quai dégagé'}</span>
            </div>
            <div class="wms-big-kpi">
              <span class="wms-xs wms-muted">Alertes stock &amp; DLC</span>
              <div class="wms-big-kpi-val ${alertTotal > 0 ? 'wms-text-err' : 'wms-text-ok'}">${alertTotal}</div>
              <span class="wms-xs wms-muted">${ov.reorderAlerts.length} réappro · ${ov.expiryAlerts.length} DLC &lt; 30j</span>
            </div>
          </section>

          <!-- Accès rapides terrain -->
          ${!isFresh ? `
            <section class="wms-quick-actions">
              <button type="button" class="wms-quick-tile" data-action="goto-scanner-cam">
                <span class="wms-quick-tile-ico">${icon('camera')}</span>
                <div><div class="wms-bold wms-sm">Scanner VMS</div><div class="wms-xs wms-muted">Fiche auto ou localisation</div></div>
              </button>
              <button type="button" class="wms-quick-tile" data-action="open-new-carton" ${activeProducts.length === 0 ? 'disabled' : ''}>
                <span class="wms-quick-tile-ico">${icon('box')}</span>
                <div><div class="wms-bold wms-sm">Réceptionner colis</div><div class="wms-xs wms-muted">Générer code carton</div></div>
              </button>
              <button type="button" class="wms-quick-tile" data-action="open-edit-product">
                <span class="wms-quick-tile-ico">${icon('plus')}</span>
                <div><div class="wms-bold wms-sm">Fiche produit</div><div class="wms-xs wms-muted">Nouvelle référence</div></div>
              </button>
              <button type="button" class="wms-quick-tile" data-action="quick-export-json">
                <span class="wms-quick-tile-ico">${icon('download')}</span>
                <div><div class="wms-bold wms-sm">Exporter le .json</div><div class="wms-xs wms-muted">${ov.restorePointsCount} point(s) enregistré(s)</div></div>
              </button>
            </section>
          ` : ''}

          <!-- Répartition par Codes Couleur + Alertes Prioritaires -->
          <section class="wms-grid-2">
            <div class="wms-card">
              <div class="wms-row-between wms-mb-sm">
                <h2 class="wms-h2">Capacité &amp; Stock par Code Couleur</h2>
                <button type="button" class="wms-link-btn wms-xs" data-action="goto-warehouse-map">Ouvrir le plan →</button>
              </div>
              <div class="wms-stack-sm">
                ${ov.zoneBreakdown.map((z) => {
                  const hex = safeHex(z.colorCode.hex);
                  return `
                    <div class="wms-kv-card">
                      <div class="wms-row-between wms-wrap wms-mb-xs">
                        ${this.renderColorBadge(z.colorCode)}
                        <span class="wms-xs wms-tabular"><strong>${z.boxes3dCount}</strong> en 3D · <strong>${z.cartonsCount}/${z.capacityCartons}</strong> racks · <strong>${fmtMoney(z.valueEur, cur)}</strong></span>
                      </div>
                      <div class="wms-meter">
                        <div class="wms-meter-fill" style="width:${z.fillPct}%;background:${hex}"></div>
                      </div>
                      <div class="wms-xs wms-muted wms-mt-xs">${z.locationsCount} emplacement(s) · ${esc(z.colorCode.description)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="wms-card">
              <div class="wms-row-between wms-mb-sm">
                <h2 class="wms-h2">Alertes &amp; Actions Prioritaires</h2>
                <span class="wms-badge ${alertTotal > 0 ? 'wms-badge-err' : 'wms-badge-ok'}">${alertTotal > 0 ? alertTotal + ' à traiter' : 'Tout est sain'}</span>
              </div>
              ${alertTotal === 0 ? `<div class="wms-empty-mini">Aucune rupture, aucun seuil bas et aucune DLC proche détectée.</div>` : `
                <div class="wms-list">
                  ${ov.reorderAlerts.slice(0, 5).map((a) => `
                    <div class="wms-list-item">
                      <div class="wms-minw0">
                        <div class="wms-flex-gap wms-wrap">
                          <span class="wms-badge ${a.stats.stockLevel === 'rupture' ? 'wms-badge-err' : 'wms-badge-warn'}">${a.stats.stockLevel === 'rupture' ? 'Rupture' : 'Stock bas'}</span>
                          <strong class="wms-sm wms-truncate">${esc(a.product.name)}</strong>
                        </div>
                        <div class="wms-xs wms-muted">Actuel : ${a.stats.totalUnits} u (min ${a.product.minStock}) · Réappro suggéré : <strong>+${a.suggestedQty} u</strong></div>
                      </div>
                      <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-product" data-id="${esc(a.product.id)}">Fiche</button>
                    </div>
                  `).join('')}
                  ${ov.expiryAlerts.slice(0, 4).map((e) => `
                    <div class="wms-list-item">
                      <div class="wms-minw0">
                        <div class="wms-flex-gap wms-wrap">
                          <span class="wms-badge ${e.daysLeft <= 0 ? 'wms-badge-err' : 'wms-badge-warn'}">${e.daysLeft <= 0 ? 'DLC dépassée' : 'DLC J-' + e.daysLeft}</span>
                          <span class="wms-mono wms-bold wms-xs">${esc(e.carton.barcode)}</span>
                        </div>
                        <div class="wms-xs wms-muted">${esc(e.product ? e.product.name : '')} · ${e.location ? esc(e.location.code) : 'Quai'}</div>
                      </div>
                      <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-carton" data-id="${esc(e.carton.id)}">Voir</button>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </section>
        </div>
      `;
    }

    // =========================================================================
    // CATÉGORIE 2 : HIGH STANDARD SCANNING SYSTEM VMS
    // =========================================================================
    renderLocatedResultCard(rep) {
      if (!rep || !rep.found) return '';

      // Rafraîchir les données live du store si le produit/emplacement a évolué
      const liveRep = this.store.lookupCodeLocationReport(rep.normalizedCode || rep.rawCode);
      if (!liveRep.found) return '';

      const p = liveRep.product;
      const locs = liveRep.locations || [];
      const boxes3d = liveRep.boxes3d || [];
      const pending = liveRep.pendingCartons || [];

      const spotsHtml = [];

      // 1. Emplacements physiques (racks / allées)
      for (const loc of locs) {
        const hex = safeHex(loc.colorCode ? loc.colorCode.hex : null, '#2563EB');
        const matchingCartons = (liveRep.stockedCartons || []).filter((c) => c.locationId === loc.id);
        spotsHtml.push(`
          <div class="wms-locate-spot" style="--loc-color:${hex}">
            <div class="wms-minw0">
              <div class="wms-flex-gap wms-wrap">
                ${this.renderColorBadge(loc.colorCode)}
                <span class="wms-badge wms-badge-muted">${esc(loc.zone)}</span>
              </div>
              <div class="wms-locate-spot-code wms-mt-xs">${esc(loc.code)}</div>
              <div class="wms-sm wms-bold">${esc(loc.denomination)}</div>
              ${matchingCartons.length > 0 ? `
                <div class="wms-xs wms-muted wms-mt-xs">
                  ${matchingCartons.map((c) => `<span class="wms-mono">${esc(c.barcode)}</span> (${c.quantity} u${c.lotNumber ? ' · Lot ' + esc(c.lotNumber) : ''})`).join(' · ')}
                </div>
              ` : ''}
            </div>
            <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-location" data-id="${esc(loc.id)}">
              Voir rack
            </button>
          </div>
        `);
      }

      // 2. Positions dans le Mapping 3D rectangulaire
      for (const b of boxes3d) {
        const cc = this.store.getColorCode(b.colorCodeId);
        const hex = safeHex(cc ? cc.hex : null, '#2563EB');
        spotsHtml.push(`
          <div class="wms-locate-spot" style="--loc-color:${hex}">
            <div class="wms-minw0">
              <div class="wms-flex-gap wms-wrap">
                <span class="wms-badge wms-badge-info">${icon('cube3d')} Plan 3D</span>
                ${this.renderColorBadge(cc)}
              </div>
              <div class="wms-locate-spot-code wms-mt-xs">${esc(format3dCoord(b))}</div>
              <div class="wms-sm wms-bold">${esc(b.label)} · ${b.quantity} u</div>
            </div>
            <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="locate-3d-box" data-id="${esc(b.id)}">
              ${icon('pin')} Voir en 3D
            </button>
          </div>
        `);
      }

      // 3. Cartons sur le quai (non encore rangés)
      if (pending.length > 0) {
        spotsHtml.push(`
          <div class="wms-locate-spot" style="--loc-color:#d97706">
            <div class="wms-minw0">
              <span class="wms-badge wms-badge-warn">Quai réception · Non rangé</span>
              <div class="wms-sm wms-bold wms-mt-xs">${pending.length} carton(s) en attente de rangement</div>
              <div class="wms-xs wms-muted">${pending.map((c) => `${esc(c.barcode)} (${c.quantity} u)`).join(' · ')}</div>
            </div>
            <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-link-carton" data-id="${esc(pending[0].id)}">
              ${icon('link')} Ranger
            </button>
          </div>
        `);
      }

      const emptyLocationNote = spotsHtml.length === 0 ? `
        <div class="wms-kv-card wms-xs wms-muted">
          Cette référence est déjà enregistrée dans votre catalogue, mais <strong>aucun carton n'est encore positionné</strong> dans un emplacement ou sur le plan 3D.
        </div>
      ` : '';

      return `
        <section class="wms-locate-card">
          <div class="wms-row-between wms-wrap">
            <div class="wms-flex-gap wms-minw0">
              ${p ? this.renderProductThumb(p, 52) : `<div class="wms-quick-tile-ico">${icon('pin')}</div>`}
              <div class="wms-minw0">
                <div class="wms-flex-gap wms-wrap">
                  <span class="wms-badge wms-badge-ok">${icon('pin')} Référence existante · Localisation</span>
                  <span class="wms-mono wms-xs wms-muted">${esc(liveRep.normalizedCode)}</span>
                  ${rep.latencyMs ? `<span class="wms-xs wms-muted">· ${rep.latencyMs} ms</span>` : ''}
                </div>
                <div class="wms-lg wms-bold wms-mt-xs">
                  ${p ? esc(p.name) : liveRep.location ? esc(liveRep.location.denomination) : esc(liveRep.primaryBox3d ? liveRep.primaryBox3d.label : liveRep.normalizedCode)}
                </div>
                <div class="wms-xs wms-muted">
                  ${p ? `SKU <span class="wms-mono wms-bold">${esc(p.sku)}</span> · EAN <span class="wms-mono">${esc(p.ean)}</span> · Stock total : <strong>${liveRep.totalUnits} u</strong> (${liveRep.totalCartons} ctn)` : `Total : <strong>${liveRep.totalCartons} carton(s)</strong> (${liveRep.totalUnits} u)`}
                </div>
              </div>
            </div>
            <button type="button" class="wms-icon-btn" data-action="dismiss-located" aria-label="Fermer">${icon('close')}</button>
          </div>

          <div>
            <div class="wms-xs wms-bold wms-muted wms-mb-xs" style="text-transform:uppercase;letter-spacing:.04em">Où il se trouve actuellement</div>
            ${spotsHtml.length > 0 ? `<div class="wms-locate-grid">${spotsHtml.join('')}</div>` : emptyLocationNote}
          </div>

          <div class="wms-flex-gap wms-wrap">
            ${p ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-product" data-id="${esc(p.id)}">${icon('product')} Ouvrir la fiche</button>` : ''}
            ${p ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="place-product-3d" data-id="${esc(p.id)}">${icon('cube3d')} Placer 1 carton en 3D</button>` : ''}
            ${p ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-new-carton" data-product-id="${esc(p.id)}">${icon('plus')} Nouveau carton</button>` : ''}
            <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="ready-next-scan">${icon('scan')} Scan suivant</button>
          </div>
        </section>
      `;
    }

    renderScannerTab() {
      const selCarton = this.ui.selectedCartonId ? this.store.getCarton(this.ui.selectedCartonId) : null;
      const selProduct = selCarton ? this.store.getProduct(selCarton.productId) : null;
      const selLoc = this.ui.selectedLocationId ? this.store.getLocation(this.ui.selectedLocationId) : null;
      const selLocStats = selLoc ? this.store.getLocationStats(selLoc.id) : null;
      const selLocCC = selLoc ? this.store.getColorCode(selLoc.colorCodeId) : null;
      const pendingCartons = this.store.state.cartons.filter((c) => !c.locationId && c.status !== 'expedie');
      const recentMovs = this.store.state.movements.slice(0, 6);

      const bannerHtml = this.ui.lastScanBanner ? `
        <div class="wms-banner wms-banner-${esc(this.ui.lastScanBanner.type)}">
          <div>
            <div class="wms-banner-title">
              ${this.ui.lastScanBanner.colorHex ? `<span class="wms-color-dot" style="background:${safeHex(this.ui.lastScanBanner.colorHex)}"></span>` : ''}
              ${esc(this.ui.lastScanBanner.title)}
            </div>
            <div class="wms-banner-detail">${esc(this.ui.lastScanBanner.detail)}</div>
          </div>
          <div class="wms-flex-gap">
            ${this.ui.lastScanBanner.canUndo && this.store.lastUndoAction
              ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="undo-link">${icon('undo')} Annuler</button>`
              : ''}
            <button type="button" class="wms-icon-btn" data-action="dismiss-banner" aria-label="Fermer">${icon('close')}</button>
          </div>
        </div>
      ` : '';

      const locatedCardHtml = this.ui.lastLocatedReport ? this.renderLocatedResultCard(this.ui.lastLocatedReport) : '';

      let colorWarningHtml = '';
      if (selProduct && selLoc && selProduct.preferredColorCodeId && selProduct.preferredColorCodeId !== selLoc.colorCodeId) {
        const pref = this.store.getColorCode(selProduct.preferredColorCodeId);
        if (pref) {
          colorWarningHtml = `
            <div class="wms-inline-warn">
              ${icon('alert')}
              <span>Zone conseillée par la fiche produit : <strong>${esc(pref.name)} (${esc(pref.code)})</strong>, différente de <strong>${esc(selLocCC ? selLocCC.name : '')}</strong>.</span>
            </div>
          `;
        }
      }

      return `
        <div class="wms-stack">
          <section class="wms-card">
            <div class="wms-row-between wms-wrap wms-mb-sm">
              <div>
                <div class="wms-flex-gap wms-wrap">
                  <div class="wms-segmented" role="tablist" aria-label="Mode de scan">
                    <button type="button" class="wms-seg-btn ${this.ui.scanMode === 'smart' ? 'is-active' : ''}" data-action="set-scan-mode" data-mode="smart">VMS Auto (Fiche / Position)</button>
                    <button type="button" class="wms-seg-btn ${this.ui.scanMode === 'link' ? 'is-active' : ''}" data-action="set-scan-mode" data-mode="link">Liaison 1-à-1</button>
                    <button type="button" class="wms-seg-btn ${this.ui.scanMode === 'burst' ? 'is-active' : ''}" data-action="set-scan-mode" data-mode="burst">Rafale</button>
                  </div>
                </div>
                <div class="wms-xs wms-muted wms-mt-xs">
                  ${this.ui.scanMode === 'smart'
                    ? 'High Standard VMS : code inconnu → allume automatiquement la fiche produit · code existant → indique immédiatement où il se trouve.'
                    : this.ui.scanMode === 'link'
                      ? 'Scannez un carton puis un emplacement pour les relier (un code inconnu allume la fiche produit).'
                      : 'Verrouillez 1 emplacement puis scannez vos cartons en rafale.'}
                </div>
              </div>
              <div class="wms-flex-gap wms-wrap">
                ${this.ui.scanMode === 'link' ? `
                  <label class="wms-toggle-label">
                    <input type="checkbox" id="wms-autolink-toggle" ${this.ui.autoLink ? 'checked' : ''} />
                    <span>Auto-lier</span>
                  </label>
                ` : ''}
                <button type="button" class="wms-btn ${this.ui.cameraActive ? 'wms-btn-danger' : 'wms-btn-primary'} wms-btn-sm" data-action="toggle-camera">
                  ${icon('camera')} <span>${this.ui.cameraActive ? 'Arrêter caméra' : 'Activer caméra'}</span>
                </button>
                <label class="wms-btn wms-btn-secondary wms-btn-sm wms-file-btn">
                  ${icon('upload')} <span>Photo</span>
                  <input type="file" id="wms-scan-image-input" accept="image/*" hidden />
                </label>
              </div>
            </div>

            <form id="wms-scan-form" class="wms-scan-bar">
              <div class="wms-scan-input-wrap">
                ${icon('scan', 'wms-scan-prefix')}
                <input
                  id="wms-scan-input"
                  type="text"
                  class="wms-input wms-scan-input"
                  placeholder="Scannez (caméra, douchette USB/BT) ou saisissez EAN / SKU / Carton · Vide = Caméra"
                  autocomplete="off"
                />
              </div>
              <button type="submit" class="wms-btn wms-btn-primary">${icon('scan')} <span>Scanner</span></button>
            </form>

            ${this.ui.scanHistory.length > 0 ? `
              <div class="wms-scan-history wms-mt-sm">
                <span class="wms-xs wms-muted">Récents :</span>
                ${this.ui.scanHistory.map((h) => `
                  <button type="button" class="wms-scan-chip" data-action="scan-code-direct" data-code="${esc(h.code)}">
                    <span class="wms-color-dot" style="background:${h.found ? 'var(--success)' : 'var(--primary)'}"></span>
                    <span>${esc(h.code)}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </section>

          ${locatedCardHtml}
          ${bannerHtml}

          <!-- Liaison 2 étapes (affichée en mode link/burst ou compacte en dessous) -->
          ${this.ui.scanMode !== 'smart' ? `
            <section class="wms-link-stage">
              <div class="wms-card wms-step-card ${selCarton ? 'is-ready' : ''}">
                <div class="wms-row-between wms-mb-sm">
                  <span class="wms-step-tag">${this.ui.scanMode === 'burst' ? 'Étape 2 · Carton à ranger' : 'Étape 1 · Carton'}</span>
                  ${selCarton ? `<button type="button" class="wms-link-btn wms-xs" data-action="clear-scan-carton">Effacer</button>` : ''}
                </div>
                ${selCarton ? `
                  <div class="wms-stack-sm">
                    <div class="wms-row-between wms-wrap">
                      <div class="wms-flex-gap">
                        ${this.renderProductThumb(selProduct, 44)}
                        <div>
                          <div class="wms-mono wms-lg wms-bold">${esc(selCarton.barcode)}</div>
                          <div class="wms-sm">${esc(selProduct ? selProduct.name : 'Produit')}</div>
                        </div>
                      </div>
                      <button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="open-product" data-id="${esc(selCarton.productId)}">Fiche</button>
                    </div>
                    <div class="wms-kv-grid wms-kv-card">
                      <div><span class="wms-muted">Quantité</span><strong>${selCarton.quantity} / ${selCarton.initialQuantity} u</strong></div>
                      <div><span class="wms-muted">Poids / Lot</span><strong>${this.store.getCartonWeightKg(selCarton)} kg · ${esc(selCarton.lotNumber || '—')}</strong></div>
                      <div style="grid-column:span 2"><span class="wms-muted">Position actuelle</span>${this.renderLocationPill(selCarton.locationId, false)}</div>
                    </div>
                  </div>
                ` : `
                  <div class="wms-empty-slot">
                    <div class="wms-bold wms-sm">Scannez un carton existant</div>
                    <select class="wms-select wms-mt-xs" data-action="pick-scan-carton">
                      <option value="">— Choisir un carton (${this.store.state.cartons.filter((c) => c.status !== 'expedie').length}) —</option>
                      ${this.store.state.cartons.filter((c) => c.status !== 'expedie').map((c) => {
                        const p = this.store.getProduct(c.productId);
                        const l = c.locationId ? this.store.getLocation(c.locationId) : null;
                        return `<option value="${esc(c.barcode)}">${esc(c.barcode)} · ${esc(p ? p.name : '')} (${l ? l.code : 'Quai'})</option>`;
                      }).join('')}
                    </select>
                  </div>
                `}
              </div>

              <div class="wms-link-connector">
                <div class="wms-connector-icon ${selCarton && selLoc ? 'is-ready' : ''}">${icon('arrowRight')}</div>
                <button type="button" class="wms-btn wms-btn-primary" data-action="confirm-link" ${selCarton && selLoc ? '' : 'disabled'}>
                  ${icon('link')} <span>Relier</span>
                </button>
              </div>

              <div class="wms-card wms-step-card ${selLoc ? 'is-ready wms-loc-highlight' : ''}" ${selLocCC ? `style="--loc-color:${safeHex(selLocCC.hex)}"` : ''}>
                <div class="wms-row-between wms-mb-sm">
                  <span class="wms-step-tag">${this.ui.scanMode === 'burst' ? 'Étape 1 · Emplacement verrouillé' : 'Étape 2 · Emplacement précis'}</span>
                  ${selLoc ? `<button type="button" class="wms-link-btn wms-xs" data-action="clear-scan-loc">Effacer</button>` : ''}
                </div>
                ${selLoc && selLocStats ? `
                  <div class="wms-stack-sm">
                    <div class="wms-row-between wms-wrap">
                      ${this.renderColorBadge(selLocCC)}
                      <span class="wms-mono wms-bold wms-lg">${esc(selLoc.code)}</span>
                    </div>
                    <div class="wms-loc-denom-big">${esc(selLoc.denomination)}</div>
                    <div class="wms-meter-wrap">
                      <div class="wms-row-between wms-xs">
                        <span>Occupation : <strong>${selLocStats.totalCartons} / ${selLoc.maxCartons} ctn</strong></span>
                        <span>Charge : <strong>${selLocStats.totalWeightKg} / ${selLoc.maxWeightKg} kg</strong></span>
                      </div>
                      <div class="wms-meter">
                        <div class="wms-meter-fill" style="width:${selLocStats.fillPct}%;background:${safeHex(selLocCC ? selLocCC.hex : null)}"></div>
                      </div>
                    </div>
                  </div>
                ` : `
                  <div class="wms-empty-slot">
                    <div class="wms-bold wms-sm">Scannez un emplacement (rack / étagère)</div>
                    <select class="wms-select wms-mt-xs" data-action="pick-scan-loc">
                      <option value="">— Choisir un emplacement (${this.store.state.locations.length}) —</option>
                      ${this.store.state.locations.map((l) => {
                        const cc = this.store.getColorCode(l.colorCodeId);
                        const st = this.store.getLocationStats(l.id);
                        return `<option value="${esc(l.code)}">[${esc(cc ? cc.code : '')}] ${esc(l.code)} — ${esc(l.denomination)} (${st.totalCartons}/${l.maxCartons})</option>`;
                      }).join('')}
                    </select>
                  </div>
                `}
              </div>
            </section>
            ${colorWarningHtml}
          ` : ''}

          <section class="wms-grid-2">
            <div class="wms-card">
              <div class="wms-row-between wms-mb-sm">
                <h2 class="wms-h2">File quai réception (${pendingCartons.length})</h2>
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-new-carton" ${this.store.state.products.length === 0 ? 'disabled title="Créez d\'abord un produit"' : ''}>
                  ${icon('plus')} Réceptionner
                </button>
              </div>
              ${pendingCartons.length === 0
                ? `<div class="wms-empty-mini">Aucun carton en attente sur le quai.</div>`
                : `<div class="wms-list">
                    ${pendingCartons.map((c) => {
                      const p = this.store.getProduct(c.productId);
                      const pref = p && p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
                      return `
                        <div class="wms-list-item ${this.ui.selectedCartonId === c.id ? 'is-selected' : ''}">
                          <div class="wms-minw0">
                            <div class="wms-flex-gap wms-wrap">
                              <span class="wms-mono wms-bold">${esc(c.barcode)}</span>
                              <span class="wms-badge wms-badge-muted">${c.quantity} u</span>
                              ${pref ? this.renderColorBadge(pref, pref.name) : ''}
                            </div>
                            <div class="wms-xs wms-muted wms-truncate">${esc(p ? p.name : '')}</div>
                          </div>
                          <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-link-carton" data-id="${esc(c.id)}">Ranger</button>
                        </div>
                      `;
                    }).join('')}
                  </div>`
              }
            </div>

            <div class="wms-card">
              <div class="wms-row-between wms-mb-sm">
                <h2 class="wms-h2">Derniers mouvements</h2>
                ${this.store.lastUndoAction ? `<button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="undo-link">${icon('undo')} Annuler</button>` : ''}
              </div>
              ${recentMovs.length === 0
                ? `<div class="wms-empty-mini">Aucun mouvement enregistré pour le moment.</div>`
                : `<div class="wms-list">
                    ${recentMovs.map((m) => {
                      const toLoc = m.toLocationId ? this.store.getLocation(m.toLocationId) : null;
                      const toCC = toLoc ? this.store.getColorCode(toLoc.colorCodeId) : null;
                      return `
                        <div class="wms-list-item">
                          <div class="wms-minw0">
                            <div class="wms-flex-gap wms-wrap">
                              <span class="wms-badge wms-badge-type-${esc(m.type)}">${esc(m.type)}</span>
                              <span class="wms-mono wms-bold">${esc(m.cartonBarcode)}</span>
                              ${toLoc ? `<span class="wms-mono wms-xs wms-bold"><span class="wms-color-dot" style="background:${safeHex(toCC ? toCC.hex : null, '#64748B')}"></span> ${esc(toLoc.code)}</span>` : ''}
                            </div>
                            <div class="wms-xs wms-muted wms-truncate">${esc(m.productName)} · ${esc(m.note)}</div>
                          </div>
                          <div class="wms-xs wms-muted wms-nowrap">${fmtDate(m.timestamp)}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>`
              }
            </div>
          </section>
        </div>
      `;
    }

    // =========================================================================
    // CATÉGORIE 3 : ENTREPÔT (PLAN & EMPLACEMENTS | CARTONS | CODES COULEUR)
    // =========================================================================
    renderWarehouseTab() {
      return `
        <div class="wms-stack">
          <div class="wms-row-between wms-wrap">
            <div class="wms-segmented">
              <button type="button" class="wms-seg-btn ${this.ui.warehouseSub === 'map' ? 'is-active' : ''}" data-action="set-wh-sub" data-sub="map">Plan &amp; Emplacements (${this.store.state.locations.length})</button>
              <button type="button" class="wms-seg-btn ${this.ui.warehouseSub === 'cartons' ? 'is-active' : ''}" data-action="set-wh-sub" data-sub="cartons">Cartons (${this.store.state.cartons.filter((c) => c.status !== 'expedie').length})</button>
              <button type="button" class="wms-seg-btn ${this.ui.warehouseSub === 'colors' ? 'is-active' : ''}" data-action="set-wh-sub" data-sub="colors">Codes Couleur (${this.store.state.colorCodes.length})</button>
            </div>
            <div class="wms-flex-gap wms-wrap">
              ${this.ui.warehouseSub === 'map' ? `
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-batch-loc">Générateur d'allée</button>
                <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-edit-loc">${icon('plus')} Emplacement</button>
              ` : this.ui.warehouseSub === 'cartons' ? `
                <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-new-carton" ${this.store.state.products.length === 0 ? 'disabled' : ''}>${icon('plus')} Réceptionner carton(s)</button>
              ` : ''}
            </div>
          </div>

          ${this.ui.warehouseSub === 'map'
            ? this.renderMapSubView()
            : this.ui.warehouseSub === 'cartons'
              ? this.renderCartonsSubView()
              : this.renderColorsSubView()}
        </div>
      `;
    }

    renderMapSubView() {
      const q = this.ui.mapSearch.trim().toLowerCase();
      const filteredLocs = this.store.state.locations.filter((l) => {
        if (this.ui.mapColorId !== 'all' && l.colorCodeId !== this.ui.mapColorId) return false;
        const st = this.store.getLocationStats(l.id);
        if (this.ui.mapAvail === 'free' && st.isFull) return false;
        if (this.ui.mapAvail === 'full' && !st.isFull) return false;
        if (q) {
          const cc = this.store.getColorCode(l.colorCodeId);
          const inCartons = st.cartons.some((c) => {
            const p = this.store.getProduct(c.productId);
            return c.barcode.toLowerCase().includes(q) || (p && (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)));
          });
          const matchLoc = l.code.toLowerCase().includes(q) || l.denomination.toLowerCase().includes(q) || l.zone.toLowerCase().includes(q) || (cc && cc.name.toLowerCase().includes(q));
          if (!matchLoc && !inCartons) return false;
        }
        return true;
      });
      const pendingCartons = this.store.state.cartons.filter((c) => !c.locationId && c.status !== 'expedie');
      const byZone = new Map();
      for (const loc of filteredLocs) {
        const z = loc.zone || 'Général';
        if (!byZone.has(z)) byZone.set(z, []);
        byZone.get(z).push(loc);
      }

      return `
        <section class="wms-card">
          <div class="wms-flex-gap wms-wrap">
            <button type="button" class="wms-color-filter ${this.ui.mapColorId === 'all' ? 'is-active' : ''}" data-action="filter-map-color" data-id="all">
              <span>Toutes couleurs</span><span class="wms-count">${this.store.state.locations.length}</span>
            </button>
            ${this.store.state.colorCodes.map((cc) => {
              const cnt = this.store.state.locations.filter((l) => l.colorCodeId === cc.id).length;
              const hex = safeHex(cc.hex);
              return `
                <button type="button" class="wms-color-filter ${this.ui.mapColorId === cc.id ? 'is-active' : ''}" style="--loc-color:${hex}" data-action="filter-map-color" data-id="${esc(cc.id)}" title="${esc(cc.description)}">
                  <span class="wms-color-dot" style="background:${hex}"></span>
                  <span class="wms-mono wms-bold">${esc(cc.code)}</span>
                  <span>${esc(cc.name)}</span>
                  <span class="wms-count">${cnt}</span>
                </button>
              `;
            }).join('')}
          </div>
        </section>

        <section class="wms-toolbar">
          <div class="wms-search-wrap">
            ${icon('search', 'wms-search-icon')}
            <input type="search" class="wms-input wms-search-input" id="wms-map-search" value="${esc(this.ui.mapSearch)}" placeholder="Rechercher un emplacement, une dénomination, un carton ou un produit…" />
          </div>
          <div class="wms-flex-gap wms-wrap">
            <select class="wms-select" id="wms-map-avail">
              <option value="all" ${this.ui.mapAvail === 'all' ? 'selected' : ''}>Tous états</option>
              <option value="free" ${this.ui.mapAvail === 'free' ? 'selected' : ''}>Places libres</option>
              <option value="full" ${this.ui.mapAvail === 'full' ? 'selected' : ''}>Pleins</option>
            </select>
            <div class="wms-segmented">
              <button type="button" class="wms-seg-btn ${this.ui.mapViewMode === 'grid' ? 'is-active' : ''}" data-action="set-map-view" data-mode="grid">Plan</button>
              <button type="button" class="wms-seg-btn ${this.ui.mapViewMode === 'table' ? 'is-active' : ''}" data-action="set-map-view" data-mode="table">Tableau</button>
            </div>
          </div>
        </section>

        ${pendingCartons.length > 0 ? `
          <section class="wms-dock-strip">
            <div class="wms-xs wms-bold wms-nowrap">Glisser sur un emplacement (${pendingCartons.length}) :</div>
            <div class="wms-flex-gap wms-wrap">
              ${pendingCartons.map((c) => {
                const p = this.store.getProduct(c.productId);
                const pref = p && p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
                return `<div class="wms-drag-chip" draggable="true" data-drag-carton="${esc(c.id)}">
                  ${pref ? `<span class="wms-color-dot" style="background:${safeHex(pref.hex)}"></span>` : ''}
                  <span class="wms-mono wms-bold">${esc(c.barcode)}</span>
                  <span class="wms-muted">${esc(p ? p.sku : '')} · ${c.quantity} u</span>
                </div>`;
              }).join('')}
            </div>
          </section>
        ` : ''}

        ${this.store.state.locations.length === 0 ? `
          <div class="wms-card wms-empty-state">
            <div class="wms-bold">Aucun emplacement créé dans votre entrepôt</div>
            <div class="wms-xs wms-muted">Créez un premier emplacement précis ou générez directement toute une allée avec son code couleur.</div>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-batch-loc">${icon('plus')} Générateur d'allée</button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-edit-loc">Créer 1 emplacement</button>
            </div>
          </div>
        ` : filteredLocs.length === 0 ? `
          <div class="wms-card wms-empty-state">Aucun emplacement ne correspond à ces filtres.</div>
        ` : this.ui.mapViewMode === 'table' ? this.renderLocationsTable(filteredLocs) : Array.from(byZone.entries()).map(([zoneName, locs]) => `
          <section class="wms-zone-group">
            <div class="wms-zone-header">
              <h3 class="wms-h3">${esc(zoneName)}</h3>
              <span class="wms-xs wms-muted">${locs.length} emplacement(s)</span>
            </div>
            <div class="wms-loc-grid">
              ${locs.map((l) => this.renderLocationCard(l)).join('')}
            </div>
          </section>
        `).join('')}
      `;
    }

    renderLocationCard(loc) {
      const st = this.store.getLocationStats(loc.id);
      const cc = st.colorCode;
      const hex = safeHex(cc ? cc.hex : null, '#64748B');
      return `
        <article class="wms-loc-card" style="--loc-color:${hex}" data-drop-location="${esc(loc.id)}" data-action="open-location" data-id="${esc(loc.id)}">
          <div class="wms-loc-topbar" style="background:${hex}"></div>
          <div class="wms-loc-card-body">
            <div class="wms-row-between">
              <span class="wms-mono wms-bold wms-loc-code">${esc(loc.code)}</span>
              ${this.renderColorBadge(cc, cc ? cc.name : '')}
            </div>
            <div class="wms-loc-denom">${esc(loc.denomination)}</div>
            <div class="wms-meter-wrap">
              <div class="wms-row-between wms-xs">
                <span class="${st.isFull ? 'wms-text-err wms-bold' : 'wms-muted'}">${st.totalCartons} / ${loc.maxCartons} ctn</span>
                <span class="wms-muted">${st.totalWeightKg} / ${loc.maxWeightKg} kg</span>
              </div>
              <div class="wms-meter"><div class="wms-meter-fill" style="width:${st.fillPct}%;background:${hex}"></div></div>
            </div>
            <div class="wms-loc-cartons">
              ${st.cartons.length === 0
                ? `<div class="wms-xs wms-muted wms-italic">Libre · Glissez un carton ici</div>`
                : st.cartons.slice(0, 3).map((c) => {
                    const p = this.store.getProduct(c.productId);
                    return `<div class="wms-mini-carton" draggable="true" data-drag-carton="${esc(c.id)}" data-action="open-carton" data-id="${esc(c.id)}">
                      <span class="wms-mono wms-bold">${esc(c.barcode)}</span>
                      <span class="wms-truncate wms-muted wms-flex-1">${esc(p ? p.name : '')}</span>
                      <span class="wms-nowrap wms-bold">${c.quantity} u</span>
                    </div>`;
                  }).join('') + (st.cartons.length > 3 ? `<div class="wms-xs wms-muted">+ ${st.cartons.length - 3} autre(s)…</div>` : '')
              }
            </div>
          </div>
        </article>
      `;
    }

    renderLocationsTable(locs) {
      return `
        <div class="wms-card wms-table-wrap">
          <table class="wms-table">
            <thead><tr><th>Code</th><th>Code Couleur</th><th>Dénomination précise</th><th>Occupation</th><th>Charge</th><th></th></tr></thead>
            <tbody>
              ${locs.map((l) => {
                const st = this.store.getLocationStats(l.id);
                return `<tr>
                  <td class="wms-mono wms-bold">${esc(l.code)}</td>
                  <td>${this.renderColorBadge(st.colorCode)}</td>
                  <td><div class="wms-bold">${esc(l.denomination)}</div><div class="wms-xs wms-muted">${esc(l.zone)}</div></td>
                  <td class="wms-tabular">${st.totalCartons}/${l.maxCartons} (${st.fillPct}%)</td>
                  <td class="wms-tabular">${st.totalWeightKg}/${l.maxWeightKg} kg</td>
                  <td class="wms-right"><button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-location" data-id="${esc(l.id)}">Détails</button></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    renderCartonsSubView() {
      const q = this.ui.ctnSearch.trim().toLowerCase();
      const filtered = this.store.state.cartons.filter((c) => {
        if (this.ui.ctnStatus === 'active' && c.status === 'expedie') return false;
        if (this.ui.ctnStatus === 'reception' && (c.locationId || c.status === 'expedie')) return false;
        if (this.ui.ctnStatus === 'stocke' && (!c.locationId || c.status !== 'stocke')) return false;
        if (this.ui.ctnStatus === 'expedie' && c.status !== 'expedie') return false;
        const loc = c.locationId ? this.store.getLocation(c.locationId) : null;
        if (this.ui.ctnColorId !== 'all' && (!loc || loc.colorCodeId !== this.ui.ctnColorId)) return false;
        if (q) {
          const p = this.store.getProduct(c.productId);
          if (!(c.barcode.toLowerCase().includes(q) || (c.lotNumber && c.lotNumber.toLowerCase().includes(q)) || (p && (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))) || (loc && (loc.code.toLowerCase().includes(q) || loc.denomination.toLowerCase().includes(q))))) return false;
        }
        return true;
      });

      return `
        <section class="wms-toolbar">
          <div class="wms-search-wrap">
            ${icon('search', 'wms-search-icon')}
            <input type="search" class="wms-input wms-search-input" id="wms-ctn-search" value="${esc(this.ui.ctnSearch)}" placeholder="Rechercher un carton, lot, produit ou emplacement…" />
          </div>
          <div class="wms-flex-gap wms-wrap">
            <select class="wms-select" id="wms-ctn-status">
              <option value="active" ${this.ui.ctnStatus === 'active' ? 'selected' : ''}>Cartons actifs</option>
              <option value="reception" ${this.ui.ctnStatus === 'reception' ? 'selected' : ''}>Sur quai (à ranger)</option>
              <option value="stocke" ${this.ui.ctnStatus === 'stocke' ? 'selected' : ''}>Stockés (reliés)</option>
              <option value="expedie" ${this.ui.ctnStatus === 'expedie' ? 'selected' : ''}>Expédiés</option>
              <option value="all" ${this.ui.ctnStatus === 'all' ? 'selected' : ''}>Tous</option>
            </select>
            <select class="wms-select" id="wms-ctn-color">
              <option value="all">Toutes couleurs</option>
              ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}" ${this.ui.ctnColorId === cc.id ? 'selected' : ''}>${esc(cc.code)} · ${esc(cc.name)}</option>`).join('')}
            </select>
          </div>
        </section>

        <div class="wms-card wms-table-wrap">
          ${filtered.length === 0 ? `
            <div class="wms-empty-state">
              <div>Aucun carton enregistré.</div>
              ${this.store.state.products.length > 0
                ? `<button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-new-carton">${icon('plus')} Réceptionner un carton</button>`
                : `<div class="wms-xs wms-muted">Créez d'abord une fiche produit dans l'onglet Produits ou scannez un code-barres.</div>`}
            </div>
          ` : `
            <table class="wms-table">
              <thead><tr><th>Carton</th><th>Produit</th><th>Qté / Lot</th><th>Emplacement (Couleur &amp; Dénomination)</th><th class="wms-right">Actions</th></tr></thead>
              <tbody>
                ${filtered.map((c) => {
                  const p = this.store.getProduct(c.productId);
                  return `<tr>
                    <td>
                      <button type="button" class="wms-link-btn wms-mono wms-bold" data-action="open-carton" data-id="${esc(c.id)}">${esc(c.barcode)}</button>
                      <div class="wms-xs wms-muted">${this.store.getCartonWeightKg(c)} kg</div>
                    </td>
                    <td>
                      ${p ? `<button type="button" class="wms-link-btn wms-bold" data-action="open-product" data-id="${esc(p.id)}">${esc(p.name)}</button><div class="wms-xs wms-muted wms-mono">${esc(p.sku)}</div>` : '—'}
                    </td>
                    <td>
                      <div class="wms-tabular wms-bold">${c.quantity} / ${c.initialQuantity} u</div>
                      <div class="wms-xs wms-muted">${esc(c.lotNumber || 'Sans lot')}${c.expiryDate ? ' · DLC ' + esc(c.expiryDate) : ''}</div>
                    </td>
                    <td>${c.status === 'expedie' ? '<span class="wms-badge wms-badge-muted">Expédié</span>' : this.renderLocationPill(c.locationId, true)}</td>
                    <td class="wms-right">
                      <div class="wms-flex-gap wms-justify-end">
                        ${c.status !== 'expedie' ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-link-carton" data-id="${esc(c.id)}">${icon('link')} ${c.locationId ? 'Déplacer' : 'Relier'}</button>` : ''}
                        <button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="open-carton" data-id="${esc(c.id)}">Détails</button>
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          `}
        </div>
      `;
    }

    renderColorsSubView() {
      const presets = ['#2563EB', '#16A34A', '#EA580C', '#0891B2', '#9333EA', '#DC2626', '#CA8A04', '#DB2777', '#0D9488', '#4F46E5'];
      return `
        <div class="wms-grid-2">
          <section class="wms-card">
            <h2 class="wms-h2 wms-mb-sm">Codes Couleur configurés (${this.store.state.colorCodes.length})</h2>
            <div class="wms-list">
              ${this.store.state.colorCodes.map((cc) => {
                const count = this.store.state.locations.filter((l) => l.colorCodeId === cc.id).length;
                return `
                  <div class="wms-list-item">
                    <div class="wms-flex-gap wms-minw0">
                      <span class="wms-color-swatch-lg" style="background:${safeHex(cc.hex)}"></span>
                      <div class="wms-minw0">
                        <div class="wms-bold"><span class="wms-mono">${esc(cc.code)}</span> · ${esc(cc.name)}</div>
                        <div class="wms-xs wms-muted">${esc(cc.description || '—')} · ${count} emplacement(s)</div>
                      </div>
                    </div>
                    <button type="button" class="wms-icon-btn" data-action="delete-color" data-id="${esc(cc.id)}" title="Supprimer">${icon('trash')}</button>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <section class="wms-card">
            <h2 class="wms-h2 wms-mb-sm">Ajouter un code couleur personnalisé</h2>
            <form id="wms-color-form" class="wms-stack-sm">
              <div class="wms-form-grid">
                <div class="wms-field">
                  <label>Code court (2-6 car.) *</label>
                  <input class="wms-input wms-mono" name="code" placeholder="ex: VIP, ADR, SAV" maxlength="6" required />
                </div>
                <div class="wms-field">
                  <label>Dénomination couleur *</label>
                  <input class="wms-input" name="name" placeholder="ex: Ambre Retours" required />
                </div>
                <div class="wms-field wms-col-2">
                  <label>Couleur</label>
                  <div class="wms-flex-gap wms-wrap">
                    <input type="color" name="hex" id="wms-color-picker" value="#CA8A04" class="wms-color-input" />
                    ${presets.map((hex) => `<button type="button" class="wms-preset-dot" style="background:${hex}" data-action="pick-preset-hex" data-hex="${hex}" aria-label="${hex}"></button>`).join('')}
                  </div>
                </div>
                <div class="wms-field wms-col-2">
                  <label>Règle / Usage de zone</label>
                  <input class="wms-input" name="description" placeholder="ex: Retours clients & contrôle SAV" />
                </div>
              </div>
              <div class="wms-right">
                <button type="submit" class="wms-btn wms-btn-primary">${icon('plus')} Ajouter ce code couleur</button>
              </div>
            </form>
          </section>
        </div>
      `;
    }

    // =========================================================================
    // CATÉGORIE 4 : FICHES PRODUITS COMPLÈTES
    // =========================================================================
    renderProductsTab() {
      const categories = [...new Set(this.store.state.products.map((p) => p.category).filter(Boolean))].sort();
      const q = this.ui.prodSearch.trim().toLowerCase();
      const cur = this.store.state.company.currency || '€';

      const filtered = this.store.state.products.filter((p) => {
        if (this.ui.prodCategory !== 'all' && p.category !== this.ui.prodCategory) return false;
        const st = this.store.getProductStats(p.id);
        if (this.ui.prodStockFilter === 'low' && st.stockLevel === 'ok') return false;
        if (this.ui.prodStockFilter === 'rupture' && st.stockLevel !== 'rupture') return false;
        if (q) {
          const inLocs = st.locations.some((l) => l.code.toLowerCase().includes(q) || l.denomination.toLowerCase().includes(q));
          if (!(p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.ean && p.ean.toLowerCase().includes(q)) || (p.supplier && p.supplier.toLowerCase().includes(q)) || inLocs)) return false;
        }
        return true;
      });

      const totalValuation = this.store.state.products.reduce((s, p) => s + (this.store.getProductStats(p.id)?.stockValueEur || 0), 0);

      return `
        <div class="wms-stack">
          <section class="wms-toolbar">
            <div class="wms-search-wrap">
              ${icon('search', 'wms-search-icon')}
              <input type="search" class="wms-input wms-search-input" id="wms-prod-search" value="${esc(this.ui.prodSearch)}" placeholder="Rechercher nom, SKU, EAN-13, fournisseur ou emplacement…" />
            </div>
            <div class="wms-flex-gap wms-wrap">
              <select class="wms-select" id="wms-prod-cat">
                <option value="all">Toutes catégories</option>
                ${categories.map((cat) => `<option value="${esc(cat)}" ${this.ui.prodCategory === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}
              </select>
              <select class="wms-select" id="wms-prod-stock">
                <option value="all" ${this.ui.prodStockFilter === 'all' ? 'selected' : ''}>Tous stocks</option>
                <option value="low" ${this.ui.prodStockFilter === 'low' ? 'selected' : ''}>Stock bas / Rupture</option>
                <option value="rupture" ${this.ui.prodStockFilter === 'rupture' ? 'selected' : ''}>Rupture</option>
              </select>
              <span class="wms-badge wms-badge-muted">Stock : <strong>${fmtMoney(totalValuation, cur)}</strong></span>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-edit-product">${icon('plus')} Nouvelle Fiche Produit</button>
            </div>
          </section>

          ${this.store.state.products.length === 0 ? `
            <div class="wms-card wms-empty-state">
              <div class="wms-bold">Aucune fiche produit enregistrée</div>
              <div class="wms-xs wms-muted">Scannez un code-barres (la fiche produit s'allume automatiquement) ou créez-en une manuellement.</div>
              <div class="wms-flex-gap wms-wrap">
                <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="goto-scanner-cam">${icon('scan')} Scanner un code-barres</button>
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-edit-product">${icon('plus')} Créer manuellement</button>
              </div>
            </div>
          ` : filtered.length === 0 ? `
            <div class="wms-card wms-empty-state">Aucun produit ne correspond à votre recherche.</div>
          ` : `
            <div class="wms-prod-grid">
              ${filtered.map((p) => {
                const st = this.store.getProductStats(p.id);
                const stockCls = st.stockLevel === 'rupture' ? 'wms-badge-err' : st.stockLevel === 'bas' ? 'wms-badge-warn' : 'wms-badge-ok';
                const stockLabel = st.stockLevel === 'rupture' ? 'Rupture' : st.stockLevel === 'bas' ? 'Stock bas' : 'OK';
                return `
                  <article class="wms-card wms-prod-card">
                    <div class="wms-prod-head">
                      ${this.renderProductThumb(p, 48)}
                      <div class="wms-minw0 wms-flex-1">
                        <div class="wms-row-between">
                          <span class="wms-mono wms-xs wms-muted">${esc(p.sku)}</span>
                          <span class="wms-badge ${stockCls}">${stockLabel}</span>
                        </div>
                        <h3 class="wms-prod-title">${esc(p.name)}</h3>
                        <div class="wms-xs wms-muted">${esc(p.category)}${p.supplier ? ' · ' + esc(p.supplier) : ''}</div>
                      </div>
                    </div>
                    <div class="wms-prod-metrics">
                      <div><span class="wms-xs wms-muted">Stock</span><strong class="wms-tabular">${st.totalUnits} u (${st.totalCartons} ctn)</strong></div>
                      <div><span class="wms-xs wms-muted">Colisage PCB</span><strong class="wms-tabular">${p.unitsPerCarton} u/ctn</strong></div>
                      <div><span class="wms-xs wms-muted">EAN / Code</span><strong class="wms-mono wms-xs wms-truncate">${esc(p.ean)}</strong></div>
                      <div><span class="wms-xs wms-muted">Valeur</span><strong class="wms-tabular">${fmtMoney(st.stockValueEur, cur)}</strong></div>
                    </div>
                    <div class="wms-flex-gap wms-wrap">
                      ${st.locations.length === 0 && st.pendingCartons.length === 0 && st.boxes3d.length === 0
                        ? `<span class="wms-xs wms-muted">Aucun carton positionné</span>`
                        : st.locations.map((l) => {
                            const hex = safeHex(l.colorCode ? l.colorCode.hex : null, '#64748B');
                            return `<button type="button" class="wms-loc-tag" style="--loc-color:${hex}" data-action="open-location" data-id="${esc(l.id)}" title="${esc(l.denomination)}">
                              <span class="wms-color-dot" style="background:${hex}"></span><span class="wms-mono">${esc(l.code)}</span>
                            </button>`;
                          }).join('') +
                          st.boxes3d.slice(0, 3).map((b) => `<button type="button" class="wms-loc-tag" style="--loc-color:var(--primary)" data-action="locate-3d-box" data-id="${esc(b.id)}">${icon('cube3d')} <span class="wms-mono">${esc(colIndexToLabel(b.x))}${b.y + 1}-N${b.z + 1}</span></button>`).join('') +
                          (st.pendingCartons.length > 0 ? `<span class="wms-badge wms-badge-warn">+${st.pendingCartons.length} quai</span>` : '')}
                    </div>
                    <div class="wms-prod-foot">
                      <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-product" data-id="${esc(p.id)}">Fiche complète</button>
                      <div class="wms-flex-gap">
                        <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-new-carton" data-product-id="${esc(p.id)}">${icon('plus')} Carton</button>
                        <button type="button" class="wms-icon-btn" data-action="open-edit-product" data-id="${esc(p.id)}" title="Modifier">${icon('edit')}</button>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }

    // =========================================================================
    // CATÉGORIE 5 : EXPORT .JSON, ÉTIQUETTES & JOURNAL
    // =========================================================================
    renderSystemTab() {
      return `
        <div class="wms-stack">
          <div class="wms-row-between wms-wrap wms-no-print">
            <div class="wms-segmented">
              <button type="button" class="wms-seg-btn ${this.ui.systemSub === 'restore' ? 'is-active' : ''}" data-action="set-sys-sub" data-sub="restore">Export .json &amp; Points (${this.store.listRestorePoints().length})</button>
              <button type="button" class="wms-seg-btn ${this.ui.systemSub === 'labels' ? 'is-active' : ''}" data-action="set-sys-sub" data-sub="labels">Étiquettes Codes-Barres</button>
              <button type="button" class="wms-seg-btn ${this.ui.systemSub === 'journal' ? 'is-active' : ''}" data-action="set-sys-sub" data-sub="journal">Journal &amp; CSV</button>
            </div>
          </div>

          ${this.ui.systemSub === 'restore'
            ? this.renderRestorePointsSubView()
            : this.ui.systemSub === 'labels'
              ? this.renderLabelsSubView()
              : this.renderJournalSubView()}
        </div>
      `;
    }

    renderRestorePointsSubView() {
      const points = this.store.listRestorePoints();
      const cur = this.store.state.company.currency || '€';

      return `
        <section class="wms-card">
          <div class="wms-row-between wms-wrap wms-mb-sm">
            <div>
              <h2 class="wms-h2">Exporter le Point de Sauvegarde (.json)</h2>
              <div class="wms-xs wms-muted">Exportez en 1 clic l'intégralité de votre entrepôt (fiches produits, cartons, emplacements, mapping 3D et journal) dans un fichier <strong>.json</strong> horodaté et vérifié par empreinte <strong>SHA-256</strong>.</div>
            </div>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="quick-export-json">
                ${icon('download')} Exporter le point (.json)
              </button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-new-restore-point">
                ${icon('plus')} Exporter avec un nom
              </button>
            </div>
          </div>

          ${points.length === 0 ? `
            <div class="wms-empty-state">
              <div>Aucun point exporté pour le moment.</div>
              <div class="wms-xs wms-muted">Cliquez sur « Exporter le point (.json) » pour enregistrer votre base complète sur votre téléphone, PC ou clé USB.</div>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="quick-export-json">${icon('download')} Exporter le point (.json)</button>
            </div>
          ` : `
            <div class="wms-stack-sm">
              ${points.map((rp) => `
                <div class="wms-rp-card">
                  <div class="wms-minw0 wms-flex-1">
                    <div class="wms-flex-gap wms-wrap">
                      <span class="wms-badge ${rp.isAuto ? 'wms-badge-muted' : 'wms-badge-info'}">${rp.isAuto ? 'Auto' : 'Export'}</span>
                      <strong class="wms-sm">${esc(rp.name)}</strong>
                      <span class="wms-badge wms-badge-ok">${icon('shield')} SHA-256</span>
                    </div>
                    <div class="wms-xs wms-muted wms-mt-xs">
                      ${fmtDate(rp.createdAt)} · <strong>${rp.stats.productsCount}</strong> prod · <strong>${rp.stats.cartonsCount}</strong> ctn · <strong>${rp.stats.boxes3dCount || 0}</strong> en 3D · <strong>${rp.stats.locationsCount}</strong> empl · <strong>${fmtMoney(rp.stats.totalValueEur, cur)}</strong> · ${fmtKB(rp.sizeBytes)}
                    </div>
                    ${rp.note ? `<div class="wms-xs wms-muted">${esc(rp.note)}</div>` : ''}
                    <div class="wms-xs wms-mono wms-muted wms-truncate">SHA-256 : ${esc(rp.sha256)}</div>
                  </div>
                  <div class="wms-flex-gap wms-wrap">
                    <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="export-rp" data-id="${esc(rp.id)}">
                      ${icon('download')} Exporter .json
                    </button>
                    <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="apply-rp" data-id="${esc(rp.id)}">
                      ${icon('restore')} Restaurer
                    </button>
                    <button type="button" class="wms-icon-btn" data-action="delete-rp" data-id="${esc(rp.id)}" title="Supprimer">${icon('trash')}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </section>

        <section class="wms-card">
          <div class="wms-row-between wms-wrap">
            <div>
              <h3 class="wms-h3">Recharger une sauvegarde précédente / Réinitialisation</h3>
              <div class="wms-xs wms-muted">Vous pouvez restaurer un fichier <code>.json</code> exporté précédemment ou vider la base active (avec point auto de sécurité).</div>
            </div>
            <div class="wms-flex-gap wms-wrap">
              <label class="wms-btn wms-btn-secondary wms-btn-sm wms-file-btn">
                ${icon('upload')} Restaurer un .json
                <input type="file" id="wms-import-rp-input" accept=".json,application/json" hidden />
              </label>
              <button type="button" class="wms-btn wms-btn-danger-ghost wms-btn-sm" data-action="open-confirm-clear">
                ${icon('trash')} Vider la base active
              </button>
            </div>
          </div>
        </section>
      `;
    }

    renderLabelsSubView() {
      let items = [];
      if (this.ui.labelTarget === 'cartons') items = this.store.state.cartons.filter((c) => c.status !== 'expedie');
      else if (this.ui.labelTarget === 'locations') items = this.store.state.locations;
      else items = this.store.state.products;
      const selectedItems = items.filter((it) => this.ui.selectedLabelIds.has(it.id));

      return `
        <section class="wms-card">
          <div class="wms-row-between wms-wrap wms-mb-sm wms-no-print">
            <div>
              <h2 class="wms-h2">Étiquettes Codes-Barres Thermiques (Code 128B &amp; EAN-13)</h2>
              <div class="wms-xs wms-muted">Bandeau code couleur, dénomination exacte et code-barres SVG scannable.</div>
            </div>
            <div class="wms-flex-gap wms-wrap">
              <div class="wms-segmented">
                <button type="button" class="wms-seg-btn ${this.ui.labelTarget === 'cartons' ? 'is-active' : ''}" data-action="set-label-target" data-target="cartons">Cartons</button>
                <button type="button" class="wms-seg-btn ${this.ui.labelTarget === 'locations' ? 'is-active' : ''}" data-action="set-label-target" data-target="locations">Emplacements</button>
                <button type="button" class="wms-seg-btn ${this.ui.labelTarget === 'products' ? 'is-active' : ''}" data-action="set-label-target" data-target="products">Produits (EAN)</button>
              </div>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="select-all-labels">Tout cocher</button>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="print-labels" ${selectedItems.length === 0 ? 'disabled' : ''}>
                ${icon('print')} Imprimer (${selectedItems.length})
              </button>
            </div>
          </div>

          <div class="wms-label-selector wms-no-print">
            ${items.length === 0
              ? `<div class="wms-xs wms-muted">Aucun élément disponible dans cette catégorie.</div>`
              : items.map((it) => {
                  const checked = this.ui.selectedLabelIds.has(it.id);
                  const lbl = this.ui.labelTarget === 'cartons' ? it.barcode : this.ui.labelTarget === 'locations' ? `${it.code} · ${it.denomination}` : `${it.sku} · ${it.name}`;
                  return `<label class="wms-check-chip ${checked ? 'is-checked' : ''}">
                    <input type="checkbox" data-action="toggle-label-id" data-id="${esc(it.id)}" ${checked ? 'checked' : ''} />
                    <span class="wms-truncate">${esc(lbl)}</span>
                  </label>`;
                }).join('')}
          </div>

          <div class="wms-print-sheet">
            ${selectedItems.length === 0
              ? `<div class="wms-empty-mini wms-no-print">Cochez un ou plusieurs éléments pour générer vos étiquettes.</div>`
              : selectedItems.map((it) => this.renderPrintableLabel(it, this.ui.labelTarget)).join('')}
          </div>
        </section>
      `;
    }

    renderJournalSubView() {
      const filteredMovs = this.store.state.movements.filter((m) => this.ui.movFilter === 'all' || m.type === this.ui.movFilter);
      return `
        <section class="wms-card">
          <div class="wms-row-between wms-wrap wms-mb-sm">
            <div>
              <h2 class="wms-h2">Exports Tableur CSV (Excel UTF-8 sécurisé)</h2>
              <div class="wms-xs wms-muted">Neutralisation automatique des formules tableur (CWE-1236).</div>
            </div>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="export-csv" data-kind="cartons">${icon('download')} CSV Cartons</button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="export-csv" data-kind="products">${icon('download')} CSV Produits</button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="export-csv" data-kind="movements">${icon('download')} CSV Mouvements</button>
            </div>
          </div>
        </section>

        <section class="wms-card">
          <div class="wms-row-between wms-wrap wms-mb-sm">
            <h2 class="wms-h2">Journal complet de traçabilité (${filteredMovs.length})</h2>
            <select class="wms-select" id="wms-mov-filter">
              <option value="all" ${this.ui.movFilter === 'all' ? 'selected' : ''}>Tous mouvements</option>
              <option value="liaison" ${this.ui.movFilter === 'liaison' ? 'selected' : ''}>Liaisons &amp; 3D</option>
              <option value="transfert" ${this.ui.movFilter === 'transfert' ? 'selected' : ''}>Transferts</option>
              <option value="reception" ${this.ui.movFilter === 'reception' ? 'selected' : ''}>Réceptions</option>
              <option value="prelevement" ${this.ui.movFilter === 'prelevement' ? 'selected' : ''}>Prélèvements</option>
              <option value="expedition" ${this.ui.movFilter === 'expedition' ? 'selected' : ''}>Expéditions</option>
            </select>
          </div>
          ${filteredMovs.length === 0 ? `<div class="wms-empty-mini">Aucun mouvement enregistré.</div>` : `
            <div class="wms-table-wrap">
              <table class="wms-table">
                <thead><tr><th>Date</th><th>Opération</th><th>Carton</th><th>Produit</th><th>Destination</th><th>Note</th></tr></thead>
                <tbody>
                  ${filteredMovs.slice(0, 80).map((m) => `
                    <tr>
                      <td class="wms-xs wms-muted wms-nowrap">${fmtDate(m.timestamp)}</td>
                      <td><span class="wms-badge wms-badge-type-${esc(m.type)}">${esc(m.type)}</span></td>
                      <td class="wms-mono wms-bold">${esc(m.cartonBarcode)}</td>
                      <td>${esc(m.productName)}</td>
                      <td>${m.toLocationId ? this.renderLocationPill(m.toLocationId, true) : '—'}</td>
                      <td class="wms-xs wms-muted">${esc(m.note)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </section>
      `;
    }

    renderPrintableLabel(item, target) {
      if (target === 'cartons') {
        const p = this.store.getProduct(item.productId);
        const loc = item.locationId ? this.store.getLocation(item.locationId) : null;
        const cc = loc ? this.store.getColorCode(loc.colorCodeId) : p && p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
        const hex = safeHex(cc ? cc.hex : null, '#334155');
        return `
          <div class="wms-thermal-label">
            <div class="wms-thermal-stripe" style="background:${hex}"></div>
            <div class="wms-thermal-body">
              <div class="wms-row-between">
                <span class="wms-thermal-tag" style="background:${hex}">${esc(cc ? cc.code + ' · ' + cc.name : 'CARTON')}</span>
                <span class="wms-mono wms-bold">${item.quantity} u</span>
              </div>
              <div class="wms-thermal-title">${esc(p ? p.name : 'Produit')}</div>
              <div class="wms-thermal-sub"><span>SKU: <strong>${esc(p ? p.sku : '—')}</strong></span>${item.lotNumber ? `<span>Lot: ${esc(item.lotNumber)}</span>` : ''}</div>
              <div class="wms-thermal-loc">${loc ? `<strong>${esc(loc.code)}</strong> — ${esc(loc.denomination)}` : 'Quai réception · À affecter'}</div>
              <div>${Barcode.renderBarcodeSVG(item.barcode, { height: 48, moduleWidth: 1.8 })}</div>
              <div class="wms-no-print wms-right wms-mt-xs"><button type="button" class="wms-link-btn wms-xs" data-action="download-svg" data-code="${esc(item.barcode)}">Télécharger SVG</button></div>
            </div>
          </div>
        `;
      }
      if (target === 'locations') {
        const cc = this.store.getColorCode(item.colorCodeId);
        const hex = safeHex(cc ? cc.hex : null, '#2563EB');
        return `
          <div class="wms-thermal-label">
            <div class="wms-thermal-stripe" style="background:${hex}"></div>
            <div class="wms-thermal-body">
              <div class="wms-row-between">
                <span class="wms-thermal-tag" style="background:${hex}">${esc(cc ? cc.code + ' · ' + cc.name : 'ZONE')}</span>
                <span class="wms-xs">Max ${item.maxCartons} ctn · ${item.maxWeightKg} kg</span>
              </div>
              <div class="wms-thermal-loc-big">${esc(item.code)}</div>
              <div class="wms-thermal-title">${esc(item.denomination)}</div>
              <div>${Barcode.renderBarcodeSVG(item.code, { height: 52, moduleWidth: 2 })}</div>
              <div class="wms-no-print wms-right wms-mt-xs"><button type="button" class="wms-link-btn wms-xs" data-action="download-svg" data-code="${esc(item.code)}">Télécharger SVG</button></div>
            </div>
          </div>
        `;
      }
      const pref = item.preferredColorCodeId ? this.store.getColorCode(item.preferredColorCodeId) : null;
      const hex = safeHex(pref ? pref.hex : null, '#0F172A');
      return `
        <div class="wms-thermal-label">
          <div class="wms-thermal-stripe" style="background:${hex}"></div>
          <div class="wms-thermal-body">
            <div class="wms-row-between"><span class="wms-mono wms-bold">${esc(item.sku)}</span><span class="wms-xs">${esc(item.category)} · PCB ${item.unitsPerCarton}</span></div>
            <div class="wms-thermal-title">${esc(item.name)}</div>
            <div>${Barcode.renderBarcodeSVG(item.ean, { format: 'EAN13', height: 50, moduleWidth: 1.9 })}</div>
            <div class="wms-no-print wms-right wms-mt-xs"><button type="button" class="wms-link-btn wms-xs" data-action="download-svg" data-code="${esc(item.ean)}">Télécharger SVG</button></div>
          </div>
        </div>
      `;
    }

    // =========================================================================
    // MODALES CRUD, DIMENSIONS 3D & EXPORT JSON
    // =========================================================================
    renderModal() {
      const { type, payload } = this.ui.modal;
      let title = '';
      let body = '';
      let wide = false;

      if (type === 'companySettings') {
        const co = this.store.state.company;
        title = 'Paramètres Entreprise / Entrepôt (TPE / PME)';
        body = `
          <form id="wms-company-form" class="wms-stack">
            <div class="wms-form-grid">
              <div class="wms-field wms-col-2"><label>Nom de l'entreprise / entrepôt *</label><input class="wms-input" name="name" value="${esc(co.name)}" required /></div>
              <div class="wms-field"><label>Nom du site / dépôt</label><input class="wms-input" name="site" value="${esc(co.site)}" /></div>
              <div class="wms-field"><label>Devise</label><input class="wms-input" name="currency" value="${esc(co.currency)}" maxlength="4" /></div>
            </div>
            <div class="wms-modal-foot">
              <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
              <button type="submit" class="wms-btn wms-btn-primary">Enregistrer</button>
            </div>
          </form>
        `;
      } else if (type === 'dims3d') {
        const w3d = this.store.getWarehouse3d();
        title = 'Dimensions de l\'Environnement Rectangulaire 3D';
        body = `
          <form id="wms-dims3d-form" class="wms-stack">
            <div class="wms-xs wms-muted">Définissez la taille de votre rectangle de stockage (colonnes × rangées × hauteur d'empilement).</div>
            <div class="wms-form-grid">
              <div class="wms-field"><label>Colonnes (Longueur X : 3..16)</label><input type="number" min="3" max="16" class="wms-input" name="cols" value="${w3d.cols}" required /></div>
              <div class="wms-field"><label>Rangées (Largeur Y : 3..12)</label><input type="number" min="3" max="12" class="wms-input" name="rows" value="${w3d.rows}" required /></div>
              <div class="wms-field wms-col-2"><label>Hauteur maximale d'empilement (Niveaux Z : 1..6)</label><input type="number" min="1" max="6" class="wms-input" name="levels" value="${w3d.levels}" required /></div>
            </div>
            <div class="wms-modal-foot">
              <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
              <button type="submit" class="wms-btn wms-btn-primary">Appliquer les dimensions</button>
            </div>
          </form>
        `;
      } else if (type === 'newRestorePoint') {
        const k = this.store.getGlobalKPIs();
        const defName = `Export ${new Date().toLocaleDateString('fr-FR')} ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
        title = 'Exporter un Point de Sauvegarde (.json)';
        body = `
          <form id="wms-rp-form" class="wms-stack">
            <div class="wms-kv-card wms-xs">
              Contenu exporté : <strong>${k.totalProducts}</strong> fiche(s) produit · <strong>${k.totalCartons}</strong> carton(s) · <strong>${k.boxes3dCount}</strong> carton(s) 3D · <strong>${k.totalLocations}</strong> emplacement(s) · empreinte <strong>SHA-256</strong>.
            </div>
            <div class="wms-field"><label>Nom du fichier / point *</label><input class="wms-input" name="name" value="${esc(defName)}" required /></div>
            <div class="wms-field"><label>Commentaire (optionnel)</label><input class="wms-input" name="note" placeholder="ex: Inventaire fin de mois, sauvegarde avant réorganisation…" /></div>
            <label class="wms-toggle-label">
              <input type="checkbox" name="exportImmediately" checked />
              <span>Télécharger le fichier .json immédiatement</span>
            </label>
            <div class="wms-modal-foot">
              <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
              <button type="submit" class="wms-btn wms-btn-primary">${icon('download')} Exporter (.json)</button>
            </div>
          </form>
        `;
      } else if (type === 'confirmClear') {
        title = 'Vider la base active ?';
        body = `
          <div class="wms-stack">
            <p class="wms-sm">Cette action supprime tous les produits, cartons, emplacements, cartons 3D et mouvements en cours. Un <strong>point de sauvegarde automatique</strong> sera créé juste avant.</p>
            <div class="wms-modal-foot">
              <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
              <button type="button" class="wms-btn wms-btn-danger" data-action="confirm-clear-all">Confirmer l'effacement</button>
            </div>
          </div>
        `;
      } else if (type === 'productDetail') {
        wide = true;
        const st = this.store.getProductStats(payload.id);
        if (!st) return '';
        title = `Fiche Produit · ${st.product.sku}`;
        body = this.renderProductDetailModal(st);
      } else if (type === 'editProduct') {
        wide = true;
        const existing = payload.id ? this.store.getProduct(payload.id) : null;
        title = existing
          ? `Modifier · ${existing.sku}`
          : payload.fromScan
            ? `Nouveau Code-Barres · Enregistrer Fiche Produit`
            : 'Nouvelle Fiche Produit complète';
        body = this.renderProductFormModal(existing, payload);
      } else if (type === 'locationDetail') {
        wide = true;
        const st = this.store.getLocationStats(payload.id);
        if (!st) return '';
        title = `Emplacement · ${st.location.code}`;
        body = this.renderLocationDetailModal(st);
      } else if (type === 'editLocation') {
        const existing = payload.id ? this.store.getLocation(payload.id) : null;
        title = existing ? `Modifier ${existing.code}` : 'Nouvel emplacement précis';
        body = this.renderLocationFormModal(existing, payload.prefillCode);
      } else if (type === 'batchLocation') {
        title = 'Générateur d\'allée / emplacements en lot';
        body = this.renderBatchLocationModal();
      } else if (type === 'newCarton') {
        title = 'Réceptionner / Créer carton(s)';
        body = this.renderNewCartonModal(payload.productId, payload.locationId, payload.prefillBarcode);
      } else if (type === 'cartonDetail') {
        const c = this.store.getCarton(payload.id);
        if (!c) return '';
        title = `Carton · ${c.barcode}`;
        body = this.renderCartonDetailModal(c);
      } else if (type === 'linkCarton') {
        const c = this.store.getCarton(payload.id);
        if (!c) return '';
        title = `Relier / Déplacer ${c.barcode}`;
        body = this.renderLinkCartonModal(c);
      }

      return `
        <div class="wms-modal-backdrop" data-action="backdrop-close">
          <div class="wms-modal ${wide ? 'wms-modal-wide' : ''}" role="dialog" aria-modal="true">
            <div class="wms-modal-head">
              <h2 class="wms-h2">${esc(title)}</h2>
              <button type="button" class="wms-icon-btn" data-action="close-modal" aria-label="Fermer">${icon('close')}</button>
            </div>
            <div class="wms-modal-body">${body}</div>
          </div>
        </div>
      `;
    }

    renderProductDetailModal(st) {
      const p = st.product;
      const cur = this.store.state.company.currency || '€';
      const pref = p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
      const eanSvg = Barcode.renderBarcodeSVG(p.ean, { format: 'auto', height: 50, moduleWidth: 1.9 });
      return `
        <div class="wms-stack">
          <div class="wms-detail-hero">
            <div class="wms-flex-gap wms-minw0 wms-flex-1">
              ${this.renderProductThumb(p, 64)}
              <div class="wms-minw0">
                <div class="wms-flex-gap wms-wrap">
                  <span class="wms-mono wms-bold">${esc(p.sku)}</span>
                  <span class="wms-badge wms-badge-muted">${esc(p.category)}</span>
                  ${pref ? this.renderColorBadge(pref, 'Zone : ' + pref.name) : ''}
                </div>
                <h3 class="wms-detail-title">${esc(p.name)}</h3>
                <div class="wms-flex-gap wms-wrap wms-mt-xs">${(p.handlingTags || []).map((t) => `<span class="wms-tag">${esc(t)}</span>`).join('')}</div>
              </div>
            </div>
            <div class="wms-barcode-box">${eanSvg}</div>
          </div>
          ${p.description ? `<p class="wms-desc">${esc(p.description)}</p>` : ''}
          <div class="wms-kpi-row">
            <div class="wms-kpi-box"><span class="wms-xs wms-muted">Stock</span><strong>${st.totalUnits} u</strong><span class="wms-xs wms-muted">${st.totalCartons} ctn</span></div>
            <div class="wms-kpi-box"><span class="wms-xs wms-muted">Min / Cible</span><strong>${p.minStock} / ${p.targetStock} u</strong><span class="wms-xs ${st.stockLevel === 'ok' ? 'wms-text-ok' : 'wms-text-err'}">${st.stockLevel === 'ok' ? 'OK' : 'Réappro'}</span></div>
            <div class="wms-kpi-box"><span class="wms-xs wms-muted">Colisage</span><strong>${p.unitsPerCarton} u/ctn</strong><span class="wms-xs wms-muted">${p.cartonWeightKg} kg · ${p.cartonsPerPallet} ctn/pal</span></div>
            <div class="wms-kpi-box"><span class="wms-xs wms-muted">Dimensions / Val.</span><strong>${p.lengthCm}×${p.widthCm}×${p.heightCm} cm</strong><span class="wms-xs wms-muted">${st.volumeM3} m³ · ${fmtMoney(st.stockValueEur, cur)}</span></div>
          </div>
          <div class="wms-kv-grid wms-kv-card">
            <div><span class="wms-muted">Marque</span><strong>${esc(p.brand || '—')}</strong></div>
            <div><span class="wms-muted">Fournisseur</span><strong>${esc(p.supplier || '—')}</strong></div>
            <div><span class="wms-muted">Réf. fournisseur</span><strong class="wms-mono">${esc(p.supplierRef || '—')}</strong></div>
            <div><span class="wms-muted">Prix unitaire HT</span><strong>${fmtMoney(p.unitPriceEur, cur)}</strong></div>
          </div>

          ${st.boxes3d.length > 0 ? `
            <div>
              <h3 class="wms-h3 wms-mb-xs">Positions dans le Mapping 3D (${st.boxes3d.length})</h3>
              <div class="wms-list">
                ${st.boxes3d.map((b) => `
                  <div class="wms-list-item">
                    <div class="wms-flex-gap wms-wrap">
                      <span class="wms-badge wms-badge-info wms-mono">${esc(format3dCoord(b))}</span>
                      <span class="wms-mono wms-bold">${esc(b.label)}</span>
                      <span class="wms-xs wms-muted">${b.quantity} u</span>
                    </div>
                    <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="locate-3d-box" data-id="${esc(b.id)}">${icon('pin')} Voir en 3D</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div>
            <div class="wms-row-between wms-mb-xs">
              <h3 class="wms-h3">Cartons rattachés &amp; Emplacements (${st.activeCartons.length})</h3>
              <div class="wms-flex-gap wms-wrap">
                <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="place-product-3d" data-id="${esc(p.id)}">${icon('cube3d')} Placer en 3D</button>
                <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-new-carton" data-product-id="${esc(p.id)}">${icon('plus')} Créer carton(s)</button>
              </div>
            </div>
            ${st.activeCartons.length === 0 ? `<div class="wms-empty-mini">Aucun carton rack actif.</div>` : `
              <div class="wms-list">
                ${st.activeCartons.map((c) => `
                  <div class="wms-list-item">
                    <div class="wms-flex-gap wms-wrap">
                      <span class="wms-mono wms-bold">${esc(c.barcode)}</span>
                      <span class="wms-tabular">${c.quantity}/${c.initialQuantity} u</span>
                      ${this.renderLocationPill(c.locationId, true)}
                    </div>
                    <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-link-carton" data-id="${esc(c.id)}">${c.locationId ? 'Déplacer' : 'Relier'}</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-danger-ghost wms-btn-sm" data-action="delete-product" data-id="${esc(p.id)}">${icon('trash')} Supprimer</button>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-label-for" data-target="products" data-id="${esc(p.id)}">${icon('print')} Étiquette</button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-edit-product" data-id="${esc(p.id)}">${icon('edit')} Modifier</button>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="close-modal">Fermer</button>
            </div>
          </div>
        </div>
      `;
    }

    renderProductFormModal(p, payload) {
      const opts = payload || {};
      const v = p || {
        sku: opts.prefillSku || '',
        ean: opts.prefillEan || Barcode.generateEAN13('376024'),
        name: '',
        category: 'Général',
        brand: '',
        supplier: '',
        supplierRef: '',
        description: '',
        status: 'actif',
        unitsPerCarton: 12,
        cartonsPerPallet: 32,
        unitWeightKg: 0.5,
        cartonWeightKg: 6.4,
        lengthCm: 40,
        widthCm: 30,
        heightCm: 25,
        minStock: 10,
        targetStock: 40,
        unitPriceEur: 0,
        handlingTags: [],
        preferredColorCodeId: this.store.state.colorCodes[0]?.id || '',
        photoDataUrl: ''
      };
      const presetTags = ['Standard', 'Fragile', 'Haut/Bas', 'Froid', 'Haute valeur', 'FIFO', 'FEFO', 'Rotation rapide', 'Lourd'];
      return `
        <form id="wms-product-form" class="wms-stack">
          <input type="hidden" name="id" value="${esc(v.id || '')}" />
          <input type="hidden" name="photoDataUrl" id="wms-prod-photo-data" value="${esc(v.photoDataUrl || '')}" />
          <input type="hidden" name="fromScan" value="${opts.fromScan ? '1' : ''}" />

          ${opts.fromScan ? `
            <div class="wms-scan-highlight-banner">
              <span class="wms-quick-tile-ico">${icon('scan')}</span>
              <div class="wms-minw0">
                <div class="wms-bold wms-sm">Nouveau code-barres lu : <span class="wms-mono">${esc(v.ean)}</span></div>
                <div class="wms-xs wms-muted">Saisissez le nom du produit et cliquez sur « Enregistrer la fiche » pour l'ajouter à votre base VMS.</div>
              </div>
            </div>
          ` : ''}

          <div class="wms-form-grid">
            <div class="wms-field wms-col-2"><label>Désignation commerciale *</label><input class="wms-input" id="wms-prod-name-input" name="name" value="${esc(v.name)}" placeholder="ex: Cartouche filtre HEPA H13" required /></div>
            <div class="wms-field"><label>Référence / SKU *</label><input class="wms-input wms-mono" name="sku" value="${esc(v.sku)}" placeholder="ex: PRD-001" required /></div>
            <div class="wms-field"><label>Code-barres / EAN-13</label><div class="wms-flex-gap"><input class="wms-input wms-mono" name="ean" id="wms-prod-ean-input" value="${esc(v.ean)}" /><button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="gen-ean">Auto</button></div></div>
            <div class="wms-field"><label>Catégorie</label><input class="wms-input" name="category" value="${esc(v.category)}" /></div>
            <div class="wms-field"><label>Zone code couleur conseillée</label>
              <select class="wms-select" name="preferredColorCodeId">
                <option value="">Aucune</option>
                ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}" ${v.preferredColorCodeId === cc.id ? 'selected' : ''}>${esc(cc.code)} · ${esc(cc.name)}</option>`).join('')}
              </select>
            </div>
            <div class="wms-field"><label>Marque</label><input class="wms-input" name="brand" value="${esc(v.brand)}" /></div>
            <div class="wms-field"><label>Fournisseur</label><input class="wms-input" name="supplier" value="${esc(v.supplier)}" /></div>
            <div class="wms-field"><label>Réf. fournisseur</label><input class="wms-input wms-mono" name="supplierRef" value="${esc(v.supplierRef)}" /></div>
            <div class="wms-field"><label>Prix unitaire HT</label><input type="number" step="0.01" min="0" class="wms-input" name="unitPriceEur" value="${v.unitPriceEur}" /></div>
          </div>

          ${!p ? `
            <div class="wms-section-label">Rangement immédiat (optionnel)</div>
            <div class="wms-form-grid">
              <div class="wms-field">
                <label>Emplacement rack initial</label>
                <select class="wms-select" name="initialLocationId">
                  <option value="">Aucun carton rack créé</option>
                  <option value="__dock__">Créer 1 carton sur le quai réception</option>
                  ${this.store.state.locations.map((l) => {
                    const st = this.store.getLocationStats(l.id);
                    return `<option value="${esc(l.id)}" ${st.isFull ? 'disabled' : ''}>${esc(l.code)} — ${esc(l.denomination)} (${st.totalCartons}/${l.maxCartons})</option>`;
                  }).join('')}
                </select>
              </div>
              <div class="wms-field" style="justify-content:center">
                <label class="wms-toggle-label">
                  <input type="checkbox" name="placeIn3d" ${opts.fromScan ? 'checked' : ''} />
                  <span>Placer aussi 1 carton sur le Mapping 3D (prochaine case libre)</span>
                </label>
              </div>
            </div>
          ` : ''}

          <div class="wms-section-label">Conditionnement, Gabarit &amp; Stock</div>
          <div class="wms-form-grid wms-form-grid-4">
            <div class="wms-field"><label>PCB (u/ctn)</label><input type="number" min="1" class="wms-input" name="unitsPerCarton" value="${v.unitsPerCarton}" /></div>
            <div class="wms-field"><label>Ctn/palette</label><input type="number" min="1" class="wms-input" name="cartonsPerPallet" value="${v.cartonsPerPallet}" /></div>
            <div class="wms-field"><label>Poids u (kg)</label><input type="number" step="0.01" min="0" class="wms-input" name="unitWeightKg" value="${v.unitWeightKg}" /></div>
            <div class="wms-field"><label>Poids ctn (kg)</label><input type="number" step="0.1" min="0" class="wms-input" name="cartonWeightKg" value="${v.cartonWeightKg}" /></div>
            <div class="wms-field"><label>Long. (cm)</label><input type="number" min="0" class="wms-input" name="lengthCm" value="${v.lengthCm}" /></div>
            <div class="wms-field"><label>Larg. (cm)</label><input type="number" min="0" class="wms-input" name="widthCm" value="${v.widthCm}" /></div>
            <div class="wms-field"><label>Haut. (cm)</label><input type="number" min="0" class="wms-input" name="heightCm" value="${v.heightCm}" /></div>
            <div class="wms-field"><label>Min / Cible</label><div class="wms-flex-gap"><input type="number" min="0" class="wms-input" name="minStock" value="${v.minStock}" /><input type="number" min="0" class="wms-input" name="targetStock" value="${v.targetStock}" /></div></div>
          </div>
          <div class="wms-field"><label>Photo produit (optionnel)</label><input type="file" id="wms-prod-photo-file" accept="image/*" class="wms-input" /></div>
          <div class="wms-field"><label>Consignes manutention</label>
            <div class="wms-flex-gap wms-wrap">
              ${presetTags.map((t) => `<label class="wms-check-chip ${(v.handlingTags || []).includes(t) ? 'is-checked' : ''}"><input type="checkbox" name="handlingTag" value="${esc(t)}" ${(v.handlingTags || []).includes(t) ? 'checked' : ''} /><span>${esc(t)}</span></label>`).join('')}
            </div>
          </div>
          <div class="wms-field"><label>Description</label><textarea class="wms-input" name="description" rows="2">${esc(v.description)}</textarea></div>
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
            <button type="submit" class="wms-btn wms-btn-primary">${p ? 'Enregistrer' : 'Enregistrer la fiche'}</button>
          </div>
        </form>
      `;
    }

    renderLocationDetailModal(st) {
      const loc = st.location;
      const hex = safeHex(st.colorCode ? st.colorCode.hex : null, '#2563EB');
      const pending = this.store.state.cartons.filter((c) => !c.locationId && c.status !== 'expedie');
      return `
        <div class="wms-stack">
          <div class="wms-detail-hero wms-loc-detail-hero" style="--loc-color:${hex}">
            <div class="wms-minw0 wms-flex-1">
              <div class="wms-flex-gap wms-wrap">${this.renderColorBadge(st.colorCode)}<span class="wms-badge wms-badge-muted">${esc(loc.zone)}</span></div>
              <h3 class="wms-detail-title">${esc(loc.denomination)}</h3>
              <div class="wms-meter-wrap wms-mt-sm">
                <div class="wms-row-between wms-xs"><span>Capacité : <strong>${st.totalCartons}/${loc.maxCartons} ctn</strong></span><span>Charge : <strong>${st.totalWeightKg}/${loc.maxWeightKg} kg</strong></span></div>
                <div class="wms-meter"><div class="wms-meter-fill" style="width:${st.fillPct}%;background:${hex}"></div></div>
              </div>
              ${loc.notes ? `<div class="wms-xs wms-muted wms-mt-xs">${esc(loc.notes)}</div>` : ''}
            </div>
            <div class="wms-barcode-box">${Barcode.renderBarcodeSVG(loc.code, { height: 50, moduleWidth: 1.9 })}</div>
          </div>
          <div>
            <div class="wms-row-between wms-mb-xs">
              <h3 class="wms-h3">Cartons reliés (${st.cartons.length})</h3>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-new-carton" data-location-id="${esc(loc.id)}" ${this.store.state.products.length === 0 ? 'disabled' : ''}>${icon('plus')} Réceptionner ici</button>
            </div>
            ${st.cartons.length === 0 ? `<div class="wms-empty-mini">Emplacement libre.</div>` : `
              <div class="wms-list">
                ${st.cartons.map((c) => {
                  const p = this.store.getProduct(c.productId);
                  return `<div class="wms-list-item">
                    <div class="wms-minw0"><button type="button" class="wms-link-btn wms-mono wms-bold" data-action="open-carton" data-id="${esc(c.id)}">${esc(c.barcode)}</button> <span class="wms-badge wms-badge-muted">${c.quantity} u</span><div class="wms-xs wms-muted">${esc(p ? p.sku + ' · ' + p.name : '')}</div></div>
                    <div class="wms-flex-gap"><button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-link-carton" data-id="${esc(c.id)}">Déplacer</button><button type="button" class="wms-btn wms-btn-ghost wms-btn-sm" data-action="unlink-carton" data-id="${esc(c.id)}">Retirer</button></div>
                  </div>`;
                }).join('')}
              </div>
            `}
          </div>
          ${pending.length > 0 && !st.isFull ? `
            <form id="wms-quick-assign-form" class="wms-inline-form">
              <input type="hidden" name="locationId" value="${esc(loc.id)}" />
              <select class="wms-select wms-flex-1" name="cartonId" required>
                <option value="">— Relier rapidement un carton du quai ici —</option>
                ${pending.map((c) => `<option value="${esc(c.id)}">${esc(c.barcode)} · ${esc(this.store.getProduct(c.productId)?.name || '')} (${c.quantity} u)</option>`).join('')}
              </select>
              <button type="submit" class="wms-btn wms-btn-primary wms-btn-sm">${icon('link')} Relier</button>
            </form>
          ` : ''}
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-danger-ghost wms-btn-sm" data-action="delete-location" data-id="${esc(loc.id)}">${icon('trash')} Supprimer</button>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-label-for" data-target="locations" data-id="${esc(loc.id)}">${icon('print')} Étiquette rack</button>
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-edit-loc" data-id="${esc(loc.id)}">${icon('edit')} Modifier</button>
              <button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="close-modal">Fermer</button>
            </div>
          </div>
        </div>
      `;
    }

    renderLocationFormModal(loc, prefillCode) {
      const v = loc || {
        code: prefillCode || 'LOC-A01-N1', denomination: '', zone: 'Zone A', aisle: 'A', bay: '01', level: 'N1',
        colorCodeId: this.store.state.colorCodes[0]?.id || '', maxCartons: 6, maxWeightKg: 200, notes: ''
      };
      return `
        <form id="wms-location-form" class="wms-stack">
          <input type="hidden" name="id" value="${esc(v.id || '')}" />
          <div class="wms-form-grid">
            <div class="wms-field"><label>Code emplacement *</label><input class="wms-input wms-mono" name="code" value="${esc(v.code)}" required /></div>
            <div class="wms-field"><label>Code Couleur *</label>
              <select class="wms-select" name="colorCodeId" required>
                ${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}" ${v.colorCodeId === cc.id ? 'selected' : ''}>${esc(cc.code)} · ${esc(cc.name)}</option>`).join('')}
              </select>
            </div>
            <div class="wms-field wms-col-2"><label>Dénomination précise *</label><input class="wms-input" name="denomination" value="${esc(v.denomination)}" placeholder="ex: Zone Standard · Allée A · Rack 01 · Sol" required /></div>
            <div class="wms-field"><label>Zone</label><input class="wms-input" name="zone" value="${esc(v.zone)}" /></div>
            <div class="wms-field"><label>Allée / Travée / Niveau</label><div class="wms-flex-gap"><input class="wms-input" name="aisle" value="${esc(v.aisle)}" /><input class="wms-input" name="bay" value="${esc(v.bay)}" /><input class="wms-input" name="level" value="${esc(v.level)}" /></div></div>
            <div class="wms-field"><label>Capacité max (cartons)</label><input type="number" min="1" class="wms-input" name="maxCartons" value="${v.maxCartons}" /></div>
            <div class="wms-field"><label>Charge max (kg)</label><input type="number" min="10" class="wms-input" name="maxWeightKg" value="${v.maxWeightKg}" /></div>
            <div class="wms-field wms-col-2"><label>Notes</label><input class="wms-input" name="notes" value="${esc(v.notes)}" /></div>
          </div>
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
            <button type="submit" class="wms-btn wms-btn-primary">${loc ? 'Enregistrer' : 'Créer'}</button>
          </div>
        </form>
      `;
    }

    renderBatchLocationModal() {
      return `
        <form id="wms-batch-loc-form" class="wms-stack">
          <div class="wms-xs wms-muted">Générez automatiquement toute une allée d'emplacements avec code-barres, code couleur et dénomination structurée.</div>
          <div class="wms-form-grid">
            <div class="wms-field"><label>Zone</label><input class="wms-input" name="zone" value="Zone A" required /></div>
            <div class="wms-field"><label>Préfixe dénomination</label><input class="wms-input" name="denomPrefix" value="Stockage Standard" required /></div>
            <div class="wms-field"><label>Allée</label><input class="wms-input wms-mono" name="aisle" value="A" maxlength="4" required /></div>
            <div class="wms-field"><label>Code Couleur</label><select class="wms-select" name="colorCodeId">${this.store.state.colorCodes.map((cc) => `<option value="${esc(cc.id)}">${esc(cc.code)} · ${esc(cc.name)}</option>`).join('')}</select></div>
            <div class="wms-field"><label>Travées (de → à)</label><div class="wms-flex-gap"><input type="number" min="1" class="wms-input" name="bayStart" value="1" /><input type="number" min="1" class="wms-input" name="bayEnd" value="4" /></div></div>
            <div class="wms-field"><label>Niveaux (N1..Nx)</label><input type="number" min="1" max="6" class="wms-input" name="levels" value="2" /></div>
            <div class="wms-field"><label>Max cartons</label><input type="number" min="1" class="wms-input" name="maxCartons" value="6" /></div>
            <div class="wms-field"><label>Charge max (kg)</label><input type="number" min="10" class="wms-input" name="maxWeightKg" value="200" /></div>
          </div>
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
            <button type="submit" class="wms-btn wms-btn-primary">Générer les emplacements</button>
          </div>
        </form>
      `;
    }

    renderNewCartonModal(defaultProductId, defaultLocationId, prefillBarcode) {
      const products = this.store.state.products.filter((p) => p.status !== 'archive');
      const firstPrd = products.find((p) => p.id === defaultProductId) || products[0];
      return `
        <form id="wms-new-carton-form" class="wms-stack">
          <div class="wms-form-grid">
            <div class="wms-field wms-col-2"><label>Fiche Produit *</label>
              <select class="wms-select" name="productId" id="wms-new-ctn-prd" required>
                ${products.map((p) => `<option value="${esc(p.id)}" data-pcb="${p.unitsPerCarton}" ${firstPrd && p.id === firstPrd.id ? 'selected' : ''}>${esc(p.sku)} · ${esc(p.name)} (PCB ${p.unitsPerCarton})</option>`).join('')}
              </select>
            </div>
            <div class="wms-field"><label>Nombre de cartons</label><input type="number" min="1" max="50" class="wms-input" name="count" value="1" /></div>
            <div class="wms-field"><label>Unités / carton</label><input type="number" min="1" class="wms-input" name="quantity" id="wms-new-ctn-qty" value="${firstPrd ? firstPrd.unitsPerCarton : 10}" /></div>
            <div class="wms-field"><label>Numéro de lot</label><input class="wms-input wms-mono" name="lotNumber" /></div>
            <div class="wms-field"><label>DLC / DLUO</label><input type="date" class="wms-input" name="expiryDate" /></div>
            <div class="wms-field wms-col-2"><label>Emplacement</label>
              <select class="wms-select" name="locationId">
                <option value="">Quai réception · À scanner ensuite</option>
                ${this.store.state.locations.map((l) => {
                  const cc = this.store.getColorCode(l.colorCodeId);
                  const st = this.store.getLocationStats(l.id);
                  return `<option value="${esc(l.id)}" ${defaultLocationId === l.id ? 'selected' : ''} ${st.isFull ? 'disabled' : ''}>[${esc(cc ? cc.code : '')}] ${esc(l.code)} — ${esc(l.denomination)} (${st.totalCartons}/${l.maxCartons})</option>`;
                }).join('')}
              </select>
            </div>
            <div class="wms-field wms-col-2"><label>Code-barres personnalisé (si 1 carton)</label><input class="wms-input wms-mono" name="customBarcode" value="${esc(prefillBarcode || '')}" placeholder="Vide = génération auto CTN-2026-XXXX" /></div>
            <div class="wms-field wms-col-2"><label>Notes</label><input class="wms-input" name="notes" /></div>
          </div>
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
            <button type="submit" class="wms-btn wms-btn-primary">Créer carton(s)</button>
          </div>
        </form>
      `;
    }

    renderCartonDetailModal(c) {
      const p = this.store.getProduct(c.productId);
      return `
        <div class="wms-stack">
          <div class="wms-detail-hero">
            <div class="wms-minw0 wms-flex-1">
              <div class="wms-mono wms-lg wms-bold">${esc(c.barcode)}</div>
              <div class="wms-bold wms-mt-xs">${esc(p ? p.name : 'Produit')}</div>
              <div class="wms-xs wms-muted">${esc(p ? p.sku : '')} · ${this.store.getCartonWeightKg(c)} kg · Lot ${esc(c.lotNumber || '—')}</div>
              <div class="wms-mt-sm">${this.renderLocationPill(c.locationId, true)}</div>
            </div>
            <div class="wms-barcode-box">${Barcode.renderBarcodeSVG(c.barcode, { height: 50, moduleWidth: 1.9 })}</div>
          </div>
          ${c.status !== 'expedie' ? `
            <form id="wms-adjust-qty-form" class="wms-inline-form">
              <input type="hidden" name="cartonId" value="${esc(c.id)}" />
              <label class="wms-xs wms-nowrap">Ajuster qté :</label>
              <input type="number" min="0" class="wms-input wms-qty-input" name="quantity" value="${c.quantity}" />
              <input type="text" class="wms-input wms-flex-1" name="note" placeholder="Motif prélèvement…" />
              <button type="submit" class="wms-btn wms-btn-secondary wms-btn-sm">Mettre à jour</button>
            </form>
          ` : ''}
          <div class="wms-modal-foot">
            <div class="wms-flex-gap">
              <button type="button" class="wms-btn wms-btn-danger-ghost wms-btn-sm" data-action="delete-carton" data-id="${esc(c.id)}">${icon('trash')} Supprimer</button>
              ${c.status !== 'expedie' ? `<button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="ship-carton" data-id="${esc(c.id)}">Expédier</button>` : ''}
            </div>
            <div class="wms-flex-gap wms-wrap">
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="open-label-for" data-target="cartons" data-id="${esc(c.id)}">${icon('print')} Étiquette</button>
              ${c.status !== 'expedie' ? `<button type="button" class="wms-btn wms-btn-primary wms-btn-sm" data-action="open-link-carton" data-id="${esc(c.id)}">${icon('link')} Relier / Déplacer</button>` : ''}
              <button type="button" class="wms-btn wms-btn-secondary wms-btn-sm" data-action="close-modal">Fermer</button>
            </div>
          </div>
        </div>
      `;
    }

    renderLinkCartonModal(c) {
      const p = this.store.getProduct(c.productId);
      const pref = p && p.preferredColorCodeId ? this.store.getColorCode(p.preferredColorCodeId) : null;
      return `
        <form id="wms-link-carton-form" class="wms-stack">
          <input type="hidden" name="cartonId" value="${esc(c.id)}" />
          <div class="wms-kv-card">
            <div class="wms-mono wms-bold">${esc(c.barcode)} · ${c.quantity} u</div>
            <div class="wms-sm">${esc(p ? p.name : '')}</div>
            ${pref ? `<div class="wms-xs wms-mt-xs">Zone conseillée : ${this.renderColorBadge(pref)}</div>` : ''}
          </div>
          ${this.store.state.locations.length === 0
            ? `<div class="wms-empty-mini">Créez d'abord un emplacement dans l'onglet Entrepôt.</div>`
            : `<div class="wms-loc-picker-list">
                ${this.store.state.locations.map((l) => {
                  const st = this.store.getLocationStats(l.id);
                  const hex = safeHex(st.colorCode ? st.colorCode.hex : null, '#64748B');
                  const isCurrent = c.locationId === l.id;
                  const disabled = st.isFull && !isCurrent;
                  return `<label class="wms-loc-radio ${disabled ? 'is-disabled' : ''} ${isCurrent ? 'is-current' : ''}" style="--loc-color:${hex}">
                    <input type="radio" name="locationId" value="${esc(l.id)}" ${isCurrent ? 'checked' : ''} ${disabled ? 'disabled' : ''} required />
                    <span class="wms-color-dot" style="background:${hex}"></span>
                    <div class="wms-minw0 wms-flex-1">
                      <div class="wms-row-between"><span class="wms-mono wms-bold">${esc(l.code)}</span><span class="wms-xs ${disabled ? 'wms-text-err' : 'wms-muted'}">${st.totalCartons}/${l.maxCartons} ctn${isCurrent ? ' · Actuel' : ''}</span></div>
                      <div class="wms-xs">${esc(l.denomination)}</div>
                    </div>
                  </label>`;
                }).join('')}
              </div>`}
          <div class="wms-modal-foot">
            <button type="button" class="wms-btn wms-btn-secondary" data-action="close-modal">Annuler</button>
            <button type="submit" class="wms-btn wms-btn-primary" ${this.store.state.locations.length === 0 ? 'disabled' : ''}>${icon('link')} Confirmer</button>
          </div>
        </form>
      `;
    }

    // =========================================================================
    // ÉVÉNEMENTS DOM
    // =========================================================================
    _attachDomHandlers() {
      const root = this.root;

      root.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => this.setTab(btn.dataset.tab));
      });

      root.querySelectorAll('[data-action]').forEach((el) => {
        const act = el.dataset.action;

        if (el.tagName === 'SELECT') {
          el.addEventListener('change', () => {
            if ((act === 'pick-scan-carton' || act === 'pick-scan-loc') && el.value) {
              this.handleScannedCode(el.value, 'Sélection');
            }
          });
          return;
        }

        if (el.tagName === 'INPUT' && el.type === 'checkbox') {
          el.addEventListener('change', () => {
            if (act === 'toggle-label-id') {
              if (el.checked) this.ui.selectedLabelIds.add(el.dataset.id);
              else this.ui.selectedLabelIds.delete(el.dataset.id);
              this.render();
            }
          });
          return;
        }

        el.addEventListener('click', (e) => {
          if (act === 'backdrop-close') {
            if (e.target === el) this.closeModal();
            return;
          }
          e.stopPropagation();

          switch (act) {
            case 'toggle-sound': this.ui.soundEnabled = !this.ui.soundEnabled; this.render(); break;
            case 'toggle-theme':
              if (this.options.onToggleTheme) this.options.onToggleTheme();
              if (this._map3d) this._map3d.draw();
              break;
            case 'quick-export-json': this.exportInstantJSON(); break;
            case 'goto-scanner-cam': this.setTab('scanner'); this.startCamera(); break;
            case 'goto-warehouse-map': this.ui.warehouseSub = 'map'; this.setTab('warehouse'); break;
            case 'goto-restore': this.ui.systemSub = 'restore'; this.setTab('system'); break;
            case 'set-wh-sub': this.ui.warehouseSub = el.dataset.sub; this.render(); break;
            case 'set-sys-sub': this.ui.systemSub = el.dataset.sub; this.render(); break;
            case 'set-scan-mode': this.ui.scanMode = el.dataset.mode; this.render(); break;
            case 'toggle-camera': this.toggleCamera(); break;
            case 'scan-code-direct': this.handleScannedCode(el.dataset.code, 'Sélection rapide'); break;
            case 'clear-scan-carton': this.ui.selectedCartonId = null; this.render(); break;
            case 'clear-scan-loc': this.ui.selectedLocationId = null; this.render(); break;
            case 'dismiss-banner': this.ui.lastScanBanner = null; this.render(); break;
            case 'dismiss-located': this.ui.lastLocatedReport = null; this.render(); break;
            case 'ready-next-scan':
              this.ui.lastLocatedReport = null;
              this.ui.lastScanBanner = null;
              this.liveScanner.resetCooldown();
              this.liveScanner.resumeDetection();
              this.render();
              document.getElementById('wms-scan-input')?.focus();
              break;

            // Actions Mapping 3D (Pilotage)
            case 'set-3d-tool':
              this.ui.map3d.tool = el.dataset.tool;
              this.render();
              break;
            case 'set-3d-color':
              this.ui.map3d.addColorCodeId = el.dataset.id;
              this.render();
              break;
            case 'toggle-3d-tall':
              this.ui.map3d.tall = !this.ui.map3d.tall;
              this.render();
              break;
            case 'open-3d-dims':
              this.openModal('dims3d');
              break;
            case 'cam3d-rot-l': if (this._map3d) this._map3d.rotateBy(-0.42); break;
            case 'cam3d-rot-r': if (this._map3d) this._map3d.rotateBy(0.42); break;
            case 'cam3d-zoom-in': if (this._map3d) this._map3d.zoomBy(1.18); break;
            case 'cam3d-zoom-out': if (this._map3d) this._map3d.zoomBy(0.84); break;
            case 'cam3d-preset': if (this._map3d) this._map3d.setPresetView(el.dataset.preset); break;
            case 'add-3d-next-free': {
              const slot = this.store.findFirstFree3dSlot();
              if (!slot) {
                playBeep('error', this.ui.soundEnabled);
                this.toast('Environnement 3D plein ! Augmentez les dimensions ou retirez un carton.', 'warn');
                break;
              }
              try {
                const prd = this.ui.map3d.addProductId ? this.store.getProduct(this.ui.map3d.addProductId) : null;
                const created = this.store.add3dBox({
                  x: slot.x,
                  y: slot.y,
                  z: slot.z,
                  colorCodeId: this.ui.map3d.addColorCodeId,
                  productId: prd ? prd.id : '',
                  label: this.ui.map3d.addLabel || (prd ? prd.sku : ''),
                  barcode: prd ? prd.ean : '',
                  quantity: this.ui.map3d.addQuantity || (prd ? prd.unitsPerCarton : 1)
                });
                this.ui.map3d.selectedBoxId = created.id;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Carton ajouté en ${format3dCoord(created)} !`, 'ok');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            }
            case 'remove-3d-last': {
              const boxes = this.store.getWarehouse3d().boxes;
              if (boxes.length === 0) break;
              const last = boxes[boxes.length - 1];
              try {
                const removed = this.store.remove3dBox(last.id, { applyGravity: this.ui.map3d.gravity });
                if (this.ui.map3d.selectedBoxId === last.id) this.ui.map3d.selectedBoxId = null;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Carton retiré : ${removed.label} (${format3dCoord(removed)})`, 'info');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            }
            case 'remove-3d-box':
              try {
                const removed = this.store.remove3dBox(el.dataset.id, { applyGravity: this.ui.map3d.gravity });
                if (this.ui.map3d.selectedBoxId === el.dataset.id) this.ui.map3d.selectedBoxId = null;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Carton retiré : ${removed.label}`, 'info');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'stack-on-3d-box': {
              const refBox = this.store.get3dBox(el.dataset.id);
              if (!refBox) break;
              try {
                const created = this.store.add3dBox({
                  x: refBox.x,
                  y: refBox.y,
                  colorCodeId: refBox.colorCodeId,
                  productId: refBox.productId,
                  label: refBox.label,
                  barcode: refBox.barcode,
                  quantity: refBox.quantity
                });
                this.ui.map3d.selectedBoxId = created.id;
                playBeep('step', this.ui.soundEnabled);
                this.toast(`Empilé en ${format3dCoord(created)} !`, 'ok');
              } catch (err) { this.toast(err.message, 'warn'); }
              break;
            }
            case 'undo-3d':
              try {
                this.store.undoLast3dAction();
                this.toast('Dernière action 3D annulée.', 'info');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'clear-3d-all':
              this.store.clear3dBoxes();
              this.ui.map3d.selectedBoxId = null;
              this.toast('Plan 3D vidé (Annuler disponible).', 'info');
              break;
            case 'locate-3d-box':
              this.ui.modal = null;
              this.focusBoxIn3D(el.dataset.id);
              break;
            case 'place-product-3d': {
              const prd = this.store.getProduct(el.dataset.id);
              const slot = this.store.findFirstFree3dSlot();
              if (!prd) break;
              if (!slot) {
                this.toast('Plan 3D plein ! Agrandissez ses dimensions dans Pilotage.', 'warn');
                break;
              }
              try {
                const created = this.store.add3dBox({
                  x: slot.x,
                  y: slot.y,
                  z: slot.z,
                  colorCodeId: prd.preferredColorCodeId || this.store.state.colorCodes[0].id,
                  productId: prd.id,
                  label: prd.sku,
                  barcode: prd.ean,
                  quantity: prd.unitsPerCarton
                });
                playBeep('success', this.ui.soundEnabled);
                this.toast(`${prd.sku} placé en 3D (${format3dCoord(created)}) !`, 'ok');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            }

            case 'confirm-link':
              if (this.ui.selectedCartonId && this.ui.selectedLocationId) {
                this._executeLink(this.ui.selectedCartonId, this.ui.selectedLocationId, this.ui.scanMode === 'burst');
              }
              break;
            case 'undo-link':
              try {
                const c = this.store.undoLastLink();
                this.ui.lastScanBanner = { type: 'info', title: `Liaison annulée (${c.barcode})`, detail: 'Position précédente restaurée.' };
                this.toast('Dernière liaison annulée.', 'info');
                this.render();
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'filter-map-color': this.ui.mapColorId = el.dataset.id; this.render(); break;
            case 'set-map-view': this.ui.mapViewMode = el.dataset.mode; this.render(); break;
            case 'open-company-settings': this.openModal('companySettings'); break;
            case 'open-new-restore-point': this.openModal('newRestorePoint'); break;
            case 'open-confirm-clear': this.openModal('confirmClear'); break;
            case 'confirm-clear-all':
              this.store.clearAllData();
              this.ui.map3d.selectedBoxId = null;
              this.closeModal();
              this.toast('Base vidée (point auto de sécurité sauvegardé).', 'info');
              break;
            case 'export-rp':
              try {
                const rp = this.store.listRestorePoints().find((r) => r.id === el.dataset.id);
                const json = this.store.exportRestorePoint(el.dataset.id);
                const safeSlug = (rp ? rp.name : 'backup').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
                this._downloadText(json, `vms_stockmap_${safeSlug}.json`, 'application/json');
                this.toast('Point de sauvegarde (.json) exporté !', 'ok');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'apply-rp':
              try {
                const rp = this.store.applyRestorePoint(el.dataset.id);
                this.toast(`Restauré : "${rp.name}" (point auto sauvegardé avant).`, 'ok');
              } catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'delete-rp':
              this.store.deleteRestorePoint(el.dataset.id);
              this.toast('Point supprimé.', 'info');
              break;
            case 'open-location': this.openModal('locationDetail', { id: el.dataset.id }); break;
            case 'open-edit-loc': this.openModal('editLocation', { id: el.dataset.id || null }); break;
            case 'open-batch-loc': this.openModal('batchLocation'); break;
            case 'pick-preset-hex': { const pk = document.getElementById('wms-color-picker'); if (pk) pk.value = el.dataset.hex; break; }
            case 'delete-color':
              try { this.store.deleteColorCode(el.dataset.id); this.toast('Code couleur supprimé.', 'ok'); }
              catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'delete-location':
              try { this.store.deleteLocation(el.dataset.id); this.closeModal(); this.toast('Emplacement supprimé.', 'ok'); }
              catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'open-product': this.openModal('productDetail', { id: el.dataset.id }); break;
            case 'open-edit-product': this.openModal('editProduct', { id: el.dataset.id || null }); break;
            case 'gen-ean': { const inp = document.getElementById('wms-prod-ean-input'); if (inp) inp.value = Barcode.generateEAN13('376024'); break; }
            case 'delete-product':
              try { this.store.deleteProduct(el.dataset.id); this.closeModal(); this.toast('Fiche produit supprimée.', 'ok'); }
              catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'open-new-carton':
              this.openModal('newCarton', { productId: el.dataset.productId || null, locationId: el.dataset.locationId || null });
              break;
            case 'open-carton': this.openModal('cartonDetail', { id: el.dataset.id }); break;
            case 'open-link-carton': this.openModal('linkCarton', { id: el.dataset.id }); break;
            case 'unlink-carton':
              try { this.store.unlinkCarton(el.dataset.id, 'reception'); this.toast('Carton remis sur le quai.', 'info'); }
              catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'ship-carton':
              try { this.store.unlinkCarton(el.dataset.id, 'expedie'); this.closeModal(); this.toast('Carton expédié.', 'ok'); }
              catch (err) { this.toast(err.message, 'err'); }
              break;
            case 'delete-carton': this.store.deleteCarton(el.dataset.id); this.closeModal(); this.toast('Carton supprimé.', 'info'); break;
            case 'open-label-for':
              this.ui.modal = null;
              this.ui.labelTarget = el.dataset.target || 'cartons';
              this.ui.selectedLabelIds = new Set([el.dataset.id]);
              this.ui.systemSub = 'labels';
              this.setTab('system');
              break;
            case 'set-label-target': {
              this.ui.labelTarget = el.dataset.target;
              const list = this.ui.labelTarget === 'cartons' ? this.store.state.cartons.filter((c) => c.status !== 'expedie') : this.ui.labelTarget === 'locations' ? this.store.state.locations : this.store.state.products;
              this.ui.selectedLabelIds = new Set(list.slice(0, 6).map((x) => x.id));
              this.render();
              break;
            }
            case 'select-all-labels': {
              const all = this.ui.labelTarget === 'cartons' ? this.store.state.cartons.filter((c) => c.status !== 'expedie') : this.ui.labelTarget === 'locations' ? this.store.state.locations : this.store.state.products;
              this.ui.selectedLabelIds = this.ui.selectedLabelIds.size === all.length ? new Set() : new Set(all.map((x) => x.id));
              this.render();
              break;
            }
            case 'print-labels':
              if (window.VMSAndroid && typeof window.VMSAndroid.printLabels === 'function') window.VMSAndroid.printLabels();
              else window.print();
              break;
            case 'download-svg':
              this._downloadText(Barcode.renderBarcodeSVG(el.dataset.code, { height: 60, moduleWidth: 2 }), `${el.dataset.code}.svg`, 'image/svg+xml');
              break;
            case 'export-csv':
              this._downloadText(this.store.exportCSV(el.dataset.kind), `vms_${el.dataset.kind}_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
              this.toast('Export CSV téléchargé.', 'ok');
              break;
            case 'close-modal': this.closeModal(); break;
          }
        });
      });

      // Contrôles Mapping 3D
      const prd3dSel = document.getElementById('wms-3d-product-select');
      if (prd3dSel) {
        prd3dSel.addEventListener('change', () => {
          this.ui.map3d.addProductId = prd3dSel.value;
          const p = prd3dSel.value ? this.store.getProduct(prd3dSel.value) : null;
          if (p) {
            this.ui.map3d.addLabel = p.sku;
            this.ui.map3d.addQuantity = p.unitsPerCarton || 1;
            if (p.preferredColorCodeId) this.ui.map3d.addColorCodeId = p.preferredColorCodeId;
          } else {
            this.ui.map3d.addLabel = '';
            this.ui.map3d.addQuantity = 1;
          }
          this.render();
        });
      }
      const lbl3dInp = document.getElementById('wms-3d-label-input');
      if (lbl3dInp) {
        lbl3dInp.addEventListener('input', () => {
          this.ui.map3d.addLabel = lbl3dInp.value;
        });
      }
      const qty3dInp = document.getElementById('wms-3d-qty-input');
      if (qty3dInp) {
        qty3dInp.addEventListener('input', () => {
          this.ui.map3d.addQuantity = Math.max(1, parseInt(qty3dInp.value, 10) || 1);
        });
      }
      const grav3dToggle = document.getElementById('wms-3d-gravity-toggle');
      if (grav3dToggle) {
        grav3dToggle.addEventListener('change', () => {
          this.ui.map3d.gravity = grav3dToggle.checked;
        });
      }

      // Formulaire Scanner intelligent : texte -> scan | vide -> lance la caméra
      const scanForm = document.getElementById('wms-scan-form');
      if (scanForm) {
        scanForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const inp = document.getElementById('wms-scan-input');
          const val = inp ? inp.value.trim() : '';
          if (val) {
            inp.value = '';
            this.handleScannedCode(val, 'Saisie / Douchette');
          } else {
            this.toggleCamera();
          }
        });
      }

      document.getElementById('wms-autolink-toggle')?.addEventListener('change', (e) => {
        this.ui.autoLink = e.target.checked;
      });
      document.getElementById('wms-scan-image-input')?.addEventListener('change', (e) => {
        if (e.target.files?.[0]) this.scanFromImageFile(e.target.files[0]);
      });

      // Restauration depuis un fichier .json
      document.getElementById('wms-import-rp-input')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const { restorePoint, integrity } = this.store.importRestorePointJSON(reader.result, { restoreNow: true });
            const msg = integrity === 'verified'
              ? `Point "${restorePoint.name}" restauré (SHA-256 vérifié ✓)`
              : `Point "${restorePoint.name}" restauré.`;
            this.toast(msg, 'ok');
          } catch (err) {
            this.toast('Restauration impossible : ' + err.message, 'err');
          }
        };
        reader.readAsText(file);
      });

      document.getElementById('wms-color-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target).entries());
        try {
          const saved = this.store.saveColorCode(data);
          this.toast(`Code couleur ${saved.code} · ${saved.name} ajouté.`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      this._bindSearchInput('wms-map-search', 'mapSearch');
      this._bindSearchInput('wms-prod-search', 'prodSearch');
      this._bindSearchInput('wms-ctn-search', 'ctnSearch');
      this._bindSelect('wms-map-avail', 'mapAvail');
      this._bindSelect('wms-prod-cat', 'prodCategory');
      this._bindSelect('wms-prod-stock', 'prodStockFilter');
      this._bindSelect('wms-ctn-status', 'ctnStatus');
      this._bindSelect('wms-ctn-color', 'ctnColorId');
      this._bindSelect('wms-mov-filter', 'movFilter');

      // Drag & Drop Cartons -> Emplacements
      root.querySelectorAll('[data-drag-carton]').forEach((chip) => {
        chip.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', chip.dataset.dragCarton);
          chip.classList.add('is-dragging');
        });
        chip.addEventListener('dragend', () => chip.classList.remove('is-dragging'));
      });
      root.querySelectorAll('[data-drop-location]').forEach((card) => {
        card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('is-drop-target'); });
        card.addEventListener('dragleave', () => card.classList.remove('is-drop-target'));
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          card.classList.remove('is-drop-target');
          const cid = e.dataTransfer.getData('text/plain');
          const lid = card.dataset.dropLocation;
          if (!cid || !lid) return;
          try {
            const res = this.store.linkCartonToLocation(cid, lid);
            playBeep('success', this.ui.soundEnabled);
            this.toast(`${res.carton.barcode} relié à ${res.location.code} !`, 'ok');
          } catch (err) {
            playBeep('error', this.ui.soundEnabled);
            this.toast(err.message, 'err');
          }
        });
      });

      this._bindModalForms();
    }

    _bindSearchInput(id, uiProp) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        const pos = el.selectionStart;
        this.ui[uiProp] = el.value;
        this.render();
        const fresh = document.getElementById(id);
        if (fresh) {
          fresh.focus();
          try { fresh.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    _bindSelect(id, uiProp) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => { this.ui[uiProp] = el.value; this.render(); });
    }

    _bindModalForms() {
      document.getElementById('wms-company-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        this.store.updateCompany(Object.fromEntries(new FormData(e.target).entries()));
        this.closeModal();
        this.toast('Paramètres entreprise enregistrés.', 'ok');
      });

      document.getElementById('wms-dims3d-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const { warehouse3d, removedCount } = this.store.updateWarehouse3dDimensions(fd);
        this.closeModal();
        const extra = removedCount > 0 ? ` (${removedCount} carton(s) hors limites retiré(s))` : '';
        this.toast(`Environnement 3D réglé sur ${warehouse3d.cols}×${warehouse3d.rows}×${warehouse3d.levels}${extra}.`, 'ok');
      });

      document.getElementById('wms-rp-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const rp = this.store.createRestorePoint(fd.get('name'), fd.get('note'), false);
        const exportNow = fd.get('exportImmediately') === 'on';
        this.closeModal();
        if (exportNow) {
          const json = this.store.exportRestorePoint(rp.id);
          const slug = rp.name.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
          this._downloadText(json, `vms_stockmap_${slug}.json`, 'application/json');
          this.toast(`Point "${rp.name}" exporté en .json !`, 'ok');
        } else {
          this.toast(`Point "${rp.name}" enregistré !`, 'ok');
        }
      });

      const photoFile = document.getElementById('wms-prod-photo-file');
      if (photoFile) {
        photoFile.addEventListener('change', () => {
          const file = photoFile.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = 160; canvas.height = 160;
              const ctx = canvas.getContext('2d');
              const m = Math.min(img.width, img.height);
              ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 160, 160);
              const hidden = document.getElementById('wms-prod-photo-data');
              if (hidden) hidden.value = canvas.toDataURL('image/jpeg', 0.8);
              this.toast('Photo produit prête.', 'ok');
            };
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        });
      }

      document.getElementById('wms-product-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = Object.fromEntries(fd.entries());
        data.handlingTags = fd.getAll('handlingTag');
        const wasNew = !data.id;
        const fromScan = data.fromScan === '1';
        const initialLocationId = data.initialLocationId || '';
        const placeIn3d = fd.get('placeIn3d') === 'on';

        try {
          const saved = this.store.saveProduct(data);
          let extraMsg = '';

          if (wasNew && initialLocationId) {
            try {
              const createdCtns = this.store.createCartons({
                productId: saved.id,
                count: 1,
                quantity: saved.unitsPerCarton,
                locationId: initialLocationId === '__dock__' ? null : initialLocationId
              });
              extraMsg += ` · Carton ${createdCtns[0].barcode} créé`;
            } catch (_) {}
          }

          if (wasNew && placeIn3d) {
            const slot = this.store.findFirstFree3dSlot();
            if (slot) {
              try {
                const box = this.store.add3dBox({
                  x: slot.x,
                  y: slot.y,
                  z: slot.z,
                  colorCodeId: saved.preferredColorCodeId || this.store.state.colorCodes[0].id,
                  productId: saved.id,
                  label: saved.sku,
                  barcode: saved.ean,
                  quantity: saved.unitsPerCarton
                });
                extraMsg += ` · Plan 3D ${format3dCoord(box)}`;
              } catch (_) {}
            }
          }

          playBeep('success', this.ui.soundEnabled);
          if (fromScan) {
            // Afficher immédiatement la localisation fraîchement enregistrée dans le scanner
            this.ui.lastLocatedReport = this.store.lookupCodeLocationReport(saved.ean || saved.sku);
            this.ui.lastScanBanner = {
              type: 'ok',
              title: `Fiche enregistrée : ${saved.name} (${saved.sku})`,
              detail: `Code-barres ${saved.ean} enregistré${extraMsg}.`
            };
            this.closeModal();
          } else {
            this.openModal('productDetail', { id: saved.id });
          }
          this.toast(`Fiche ${saved.sku} enregistrée${extraMsg}.`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      document.getElementById('wms-location-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const saved = this.store.saveLocation(Object.fromEntries(new FormData(e.target).entries()));
          this.closeModal();
          this.toast(`Emplacement ${saved.code} enregistré.`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      document.getElementById('wms-batch-loc-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const created = this.store.generateBatchLocations(Object.fromEntries(new FormData(e.target).entries()));
        this.closeModal();
        this.toast(`${created.length} emplacement(s) généré(s) !`, 'ok');
      });

      const ctnPrdSelect = document.getElementById('wms-new-ctn-prd');
      if (ctnPrdSelect) {
        ctnPrdSelect.addEventListener('change', () => {
          const pcb = ctnPrdSelect.selectedOptions[0]?.dataset.pcb;
          const qtyInp = document.getElementById('wms-new-ctn-qty');
          if (pcb && qtyInp) qtyInp.value = pcb;
        });
      }

      document.getElementById('wms-new-carton-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const created = this.store.createCartons(Object.fromEntries(new FormData(e.target).entries()));
          this.closeModal();
          playBeep('success', this.ui.soundEnabled);
          this.toast(created.length === 1 ? `Carton ${created[0].barcode} créé !` : `${created.length} cartons créés !`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      document.getElementById('wms-link-carton-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target).entries());
        try {
          const res = this.store.linkCartonToLocation(d.cartonId, d.locationId);
          this.closeModal();
          playBeep('success', this.ui.soundEnabled);
          this.toast(`${res.carton.barcode} → ${res.location.code} (${res.location.denomination})`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      document.getElementById('wms-quick-assign-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target).entries());
        try {
          const res = this.store.linkCartonToLocation(d.cartonId, d.locationId);
          playBeep('success', this.ui.soundEnabled);
          this.toast(`${res.carton.barcode} relié à ${res.location.code} !`, 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
      });

      document.getElementById('wms-adjust-qty-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target).entries());
        try {
          this.store.adjustCartonQuantity(d.cartonId, d.quantity, d.note);
          this.toast('Quantité mise à jour.', 'ok');
        } catch (err) { this.toast(err.message, 'err'); }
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
