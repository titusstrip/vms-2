/**
 * Moteur de Mapping 3D Entrepôt Rectangulaire — VMS · StockMap v3.0
 * - 100% autonome sur HTML5 Canvas 2D (zéro dépendance externe, compatible CSP strict & WebView Android)
 * - Environnement rectangulaire configurable (Colonnes X × Rangées Y × Hauteur Z)
 * - Rotation orbitale 360° tactile & souris, zoom pincement/molette, vues préréglées (3D Iso, Face, Dessus)
 * - Ajout & retrait de cartons en 1 tap avec empilement automatique, aperçu fantôme & pulsation de localisation
 */

(function (global) {
  'use strict';

  function colLabel(x) {
    return String.fromCharCode(65 + Math.max(0, Math.min(25, x | 0)));
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#2563EB').replace('#', '');
    if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return { r: 37, g: 99, b: 235 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function shadeRgb(rgb, factor) {
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    return `rgb(${clamp(rgb.r * factor)}, ${clamp(rgb.g * factor)}, ${clamp(rgb.b * factor)})`;
  }

  function blendRgb(a, b, t) {
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    return {
      r: clamp(a.r + (b.r - a.r) * t),
      g: clamp(a.g + (b.g - a.g) * t),
      b: clamp(a.b + (b.b - a.b) * t)
    };
  }

  function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  class Warehouse3DMap {
    constructor(canvasEl, options) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.opts = options || {};

      this.camera = {
        yaw: typeof this.opts.yaw === 'number' ? this.opts.yaw : -0.68,
        pitch: typeof this.opts.pitch === 'number' ? this.opts.pitch : 0.58,
        zoom: typeof this.opts.zoom === 'number' ? this.opts.zoom : 1.0
      };

      this.tool = this.opts.tool || 'add'; // 'add' | 'remove' | 'inspect'
      this.selectedBoxId = this.opts.selectedBoxId || null;
      this.highlightBoxId = this.opts.highlightBoxId || null;
      this.addPreviewHex = this.opts.addPreviewHex || '#2563EB';
      this.warehouse = this.opts.warehouse || { cols: 8, rows: 5, levels: 4, boxes: [] };
      this.colorMap = this.opts.colorMap || new Map();

      this._width = 640;
      this._height = 380;
      this._dpr = 1;
      this._scale = 38;
      this._cx = 320;
      this._cy = 210;

      // État interaction pointeur / tactile
      this._pointers = new Map();
      this._dragStart = null;
      this._dragMoved = false;
      this._pinchDist0 = 0;
      this._pinchZoom0 = 1;
      this._hoverCell = null;
      this._hoverBoxId = null;

      // Cache géométrique pour hit-testing exact (ordre front-to-back)
      this._renderedBoxes = [];
      this._animId = null;
      this._destroyed = false;

      this._bindEvents();
      this.resize();
      this.draw();
      if (this.highlightBoxId) this._startPulseLoop();
    }

    updateState(next) {
      if (next.warehouse) this.warehouse = next.warehouse;
      if (next.colorMap) this.colorMap = next.colorMap;
      if (next.tool) this.tool = next.tool;
      if (next.selectedBoxId !== undefined) this.selectedBoxId = next.selectedBoxId;
      if (next.highlightBoxId !== undefined) this.highlightBoxId = next.highlightBoxId;
      if (next.addPreviewHex) this.addPreviewHex = next.addPreviewHex;
      if (next.camera) {
        if (typeof next.camera.yaw === 'number') this.camera.yaw = next.camera.yaw;
        if (typeof next.camera.pitch === 'number') this.camera.pitch = next.camera.pitch;
        if (typeof next.camera.zoom === 'number') this.camera.zoom = next.camera.zoom;
      }
      this.draw();
      if (this.highlightBoxId && !this._animId) this._startPulseLoop();
    }

    setPresetView(preset) {
      if (preset === 'iso') {
        this.camera.yaw = -0.68;
        this.camera.pitch = 0.58;
        this.camera.zoom = 1.0;
      } else if (preset === 'top') {
        this.camera.yaw = 0.001;
        this.camera.pitch = 1.48;
        this.camera.zoom = 1.05;
      } else if (preset === 'front') {
        this.camera.yaw = 0.001;
        this.camera.pitch = 0.34;
        this.camera.zoom = 1.05;
      } else if (preset === 'side') {
        this.camera.yaw = -1.55;
        this.camera.pitch = 0.42;
        this.camera.zoom = 1.05;
      }
      this._notifyCamera();
      this.draw();
    }

    rotateBy(deltaYaw) {
      this.camera.yaw += deltaYaw;
      this._notifyCamera();
      this.draw();
    }

    zoomBy(factor) {
      this.camera.zoom = Math.max(0.55, Math.min(2.2, this.camera.zoom * factor));
      this._notifyCamera();
      this.draw();
    }

    _notifyCamera() {
      if (this.opts.onCameraChange) {
        this.opts.onCameraChange({ ...this.camera });
      }
    }

    _startPulseLoop() {
      if (this._animId || this._destroyed) return;
      const tick = () => {
        if (this._destroyed || !this.highlightBoxId) {
          this._animId = null;
          return;
        }
        this.draw();
        this._animId = requestAnimationFrame(tick);
      };
      this._animId = requestAnimationFrame(tick);
    }

    resize() {
      if (!this.canvas || this._destroyed) return;
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width || 640));
      const h = Math.max(260, Math.floor(rect.height || 380));
      this._dpr = Math.min(2, window.devicePixelRatio || 1);
      this._width = w;
      this._height = h;
      this.canvas.width = Math.round(w * this._dpr);
      this.canvas.height = Math.round(h * this._dpr);
    }

    // Projection 3D (monde centré sur l'entrepôt rectangulaire -> écran 2D + profondeur)
    _project(wx, wy, wz) {
      const cols = this.warehouse.cols || 8;
      const rows = this.warehouse.rows || 5;
      const x = wx - cols / 2;
      const y = wy - rows / 2;
      const z = wz;

      const cy = Math.cos(this.camera.yaw);
      const sy = Math.sin(this.camera.yaw);
      const cp = Math.cos(this.camera.pitch);
      const sp = Math.sin(this.camera.pitch);

      // Rotation horizontale (yaw autour de Z)
      const rx = x * cy - y * sy;
      const ry = x * sy + y * cy;

      // Projection isométrique / perspective légère inclinée (pitch)
      const sx = this._cx + rx * this._scale;
      const syScreen = this._cy + (ry * sp - z * cp) * this._scale;
      // Profondeur caméra : plus grand = plus proche du spectateur
      const depth = ry * cp + z * sp;
      return { x: sx, y: syScreen, depth };
    }

    // Projection inverse du point écran (sx, sy) sur le plan du sol (z = 0)
    _screenToFloor(sx, sy) {
      const sp = Math.sin(this.camera.pitch);
      if (Math.abs(sp) < 0.08) return null;
      const rx = (sx - this._cx) / this._scale;
      const ry = (sy - this._cy) / (this._scale * sp);

      const cy = Math.cos(this.camera.yaw);
      const syaw = Math.sin(this.camera.yaw);
      const xCentered = rx * cy + ry * syaw;
      const yCentered = -rx * syaw + ry * cy;

      const wx = xCentered + (this.warehouse.cols || 8) / 2;
      const wy = yCentered + (this.warehouse.rows || 5) / 2;
      const col = Math.floor(wx);
      const row = Math.floor(wy);
      if (col >= 0 && col < this.warehouse.cols && row >= 0 && row < this.warehouse.rows) {
        return { x: col, y: row };
      }
      return null;
    }

    _pickAt(sx, sy) {
      // Tester d'abord les cartons du plus proche au plus éloigné
      for (let i = this._renderedBoxes.length - 1; i >= 0; i--) {
        const entry = this._renderedBoxes[i];
        for (const poly of entry.polys) {
          if (pointInPolygon(sx, sy, poly)) {
            return { kind: 'box', box: entry.box };
          }
        }
      }
      const cell = this._screenToFloor(sx, sy);
      if (cell) return { kind: 'cell', x: cell.x, y: cell.y };
      return null;
    }

    draw() {
      if (!this.ctx || this._destroyed) return;
      const ctx = this.ctx;
      const w = this._width;
      const h = this._height;
      const cols = this.warehouse.cols || 8;
      const rows = this.warehouse.rows || 5;
      const levels = this.warehouse.levels || 4;

      const span = Math.hypot(cols, rows) + levels * 0.55;
      this._scale = (Math.min(w, h * 1.08) / Math.max(6.4, span * 1.04)) * this.camera.zoom;
      this._cx = w * 0.5;
      this._cy = h * 0.52 + (levels * 0.14 * this._scale * Math.cos(this.camera.pitch));

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

      ctx.save();
      ctx.scale(this._dpr, this._dpr);

      // 1. Fond dégradé atelier/entrepôt haute lisibilité
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (isDark) {
        bgGrad.addColorStop(0, '#0b1322');
        bgGrad.addColorStop(1, '#121f35');
      } else {
        bgGrad.addColorStop(0, '#e8eff8');
        bgGrad.addColorStop(1, '#f6f9fd');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Dalle rectangulaire de l'entrepôt (socle 3D avec épaisseur)
      this._drawFloorSlab(ctx, cols, rows, isDark);

      // 3. Murs arrière translucides + repères de hauteur (seulement les 2 murs derrière la caméra)
      this._drawBackWalls(ctx, cols, rows, levels, isDark);

      // 4. Grille du sol + labels colonnes (A..H) / rangées (1..5) + repère Quai
      this._drawFloorGridAndLabels(ctx, cols, rows, isDark);

      // 5. Aperçu case survolée
      if (this._hoverCell && this.tool === 'add') {
        this._drawCellHighlight(ctx, this._hoverCell.x, this._hoverCell.y, this.addPreviewHex, 0.25);
      }

      // 6. Cartons 3D triés par profondeur (Painter's algorithm)
      const boxes = (this.warehouse.boxes || []).slice();
      const sorted = boxes
        .map((box) => {
          const center = this._project(box.x + 0.5, box.y + 0.5, box.z + 0.5);
          // Tie-breaker déterministe sur z pour empilements propres
          const cy = Math.cos(this.camera.yaw);
          const sy = Math.sin(this.camera.yaw);
          const rx = (box.x + 0.5 - cols / 2);
          const ry = (box.y + 0.5 - rows / 2);
          const camForward = rx * sy + ry * cy;
          return { box, sortKey: camForward * 100 + box.z * 1.15 + center.depth * 0.01 };
        })
        .sort((a, b) => a.sortKey - b.sortKey);

      this._renderedBoxes = [];
      const pulse = this.highlightBoxId ? 0.5 + 0.5 * Math.sin(Date.now() / 180) : 0;

      for (const item of sorted) {
        const entry = this._drawCarton(ctx, item.box, isDark, pulse);
        this._renderedBoxes.push(entry);
      }

      // 7. Aperçu fantôme du carton à ajouter sur la cellule/pile survolée
      if (this.tool === 'add' && this._hoverCell) {
        const { x, y } = this._hoverCell;
        const stack = boxes.filter((b) => b.x === x && b.y === y);
        let nextZ = 0;
        while (nextZ < levels && stack.some((b) => b.z === nextZ)) nextZ++;
        if (nextZ < levels) {
          this._drawGhostCarton(ctx, x, y, nextZ, this.addPreviewHex);
        }
      }

      // 8. Boussole / mini légende mode en coin haut gauche
      this._drawCornerBadge(ctx, cols, rows, levels, boxes.length, isDark);

      ctx.restore();
    }

    _drawPoly(ctx, pts, fill, stroke, lineWidth) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth || 1;
        ctx.stroke();
      }
    }

    _drawFloorSlab(ctx, cols, rows, isDark) {
      const thickness = 0.22;
      const t0 = this._project(0, 0, 0);
      const t1 = this._project(cols, 0, 0);
      const t2 = this._project(cols, rows, 0);
      const t3 = this._project(0, rows, 0);
      const b0 = this._project(0, 0, -thickness);
      const b1 = this._project(cols, 0, -thickness);
      const b2 = this._project(cols, rows, -thickness);
      const b3 = this._project(0, rows, -thickness);

      // Ombre portée sous la dalle
      ctx.save();
      ctx.filter = 'blur(8px)';
      this._drawPoly(
        ctx,
        [
          { x: b0.x, y: b0.y + 8 },
          { x: b1.x, y: b1.y + 8 },
          { x: b2.x, y: b2.y + 8 },
          { x: b3.x, y: b3.y + 8 }
        ],
        isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.14)'
      );
      ctx.restore();

      // Tranches latérales visibles du socle
      const sy = Math.sin(this.camera.yaw);
      const cy = Math.cos(this.camera.yaw);
      const sideA = isDark ? '#1a2840' : '#cbd5e1';
      const sideB = isDark ? '#142033' : '#94a3b8';

      if (cy >= 0) this._drawPoly(ctx, [t3, t2, b2, b3], sideA, null);
      else this._drawPoly(ctx, [t0, t1, b1, b0], sideA, null);

      if (sy >= 0) this._drawPoly(ctx, [t1, t2, b2, b1], sideB, null);
      else this._drawPoly(ctx, [t0, t3, b3, b0], sideB, null);

      // Surface du sol rectangulaire
      this._drawPoly(
        ctx,
        [t0, t1, t2, t3],
        isDark ? '#162338' : '#ffffff',
        isDark ? '#334866' : '#94a3b8',
        1.6
      );
    }

    _drawBackWalls(ctx, cols, rows, levels, isDark) {
      const sy = Math.sin(this.camera.yaw);
      const cy = Math.cos(this.camera.yaw);
      const wallH = levels * 0.92;
      const wallFillA = isDark ? 'rgba(30, 50, 82, 0.34)' : 'rgba(203, 213, 225, 0.34)';
      const wallFillB = isDark ? 'rgba(23, 39, 66, 0.30)' : 'rgba(226, 232, 240, 0.34)';
      const wallEdge = isDark ? 'rgba(100, 130, 175, 0.36)' : 'rgba(100, 116, 139, 0.35)';
      const levelLine = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.18)';

      // Mur arrière Y = 0 ou Y = rows selon yaw
      const backY = cy >= 0 ? 0 : rows;
      this._drawPoly(
        ctx,
        [
          this._project(0, backY, 0),
          this._project(cols, backY, 0),
          this._project(cols, backY, wallH),
          this._project(0, backY, wallH)
        ],
        wallFillA,
        wallEdge,
        1
      );

      // Mur arrière X = 0 ou X = cols selon yaw
      const backX = sy >= 0 ? 0 : cols;
      this._drawPoly(
        ctx,
        [
          this._project(backX, 0, 0),
          this._project(backX, rows, 0),
          this._project(backX, rows, wallH),
          this._project(backX, 0, wallH)
        ],
        wallFillB,
        wallEdge,
        1
      );

      // Repères horizontaux de niveaux (N1..Nz) sur les murs arrière
      ctx.strokeStyle = levelLine;
      ctx.lineWidth = 1;
      for (let z = 1; z <= levels; z++) {
        const zh = z * 0.92;
        const p1 = this._project(0, backY, zh);
        const p2 = this._project(cols, backY, zh);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        const q1 = this._project(backX, 0, zh);
        const q2 = this._project(backX, rows, zh);
        ctx.beginPath();
        ctx.moveTo(q1.x, q1.y);
        ctx.lineTo(q2.x, q2.y);
        ctx.stroke();
      }
    }

    _drawFloorGridAndLabels(ctx, cols, rows, isDark) {
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.24)';
      ctx.lineWidth = 1;

      for (let x = 1; x < cols; x++) {
        const a = this._project(x, 0, 0);
        const b = this._project(x, rows, 0);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let y = 1; y < rows; y++) {
        const a = this._project(0, y, 0);
        const b = this._project(cols, y, 0);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Bande jaune/bleue de quai à l'avant (Y = rows)
      const d0 = this._project(cols * 0.32, rows + 0.03, 0);
      const d1 = this._project(cols * 0.68, rows + 0.03, 0);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(d0.x, d0.y);
      ctx.lineTo(d1.x, d1.y);
      ctx.stroke();

      // Étiquettes axes (Colonnes A.. & Rangées 1..)
      const fontSize = Math.max(9, Math.min(12, Math.round(this._scale * 0.28)));
      ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cy = Math.cos(this.camera.yaw);
      const sy = Math.sin(this.camera.yaw);
      const colLabelY = cy >= 0 ? rows + 0.42 : -0.42;
      const rowLabelX = sy >= 0 ? cols + 0.42 : -0.42;

      for (let x = 0; x < cols; x++) {
        const pt = this._project(x + 0.5, colLabelY, 0);
        ctx.fillText(colLabel(x), pt.x, pt.y);
      }
      for (let y = 0; y < rows; y++) {
        const pt = this._project(rowLabelX, y + 0.5, 0);
        ctx.fillText(String(y + 1), pt.x, pt.y);
      }
    }

    _drawCellHighlight(ctx, x, y, hex, alpha) {
      const rgb = hexToRgb(hex);
      const p0 = this._project(x + 0.04, y + 0.04, 0.01);
      const p1 = this._project(x + 0.96, y + 0.04, 0.01);
      const p2 = this._project(x + 0.96, y + 0.96, 0.01);
      const p3 = this._project(x + 0.04, y + 0.96, 0.01);
      this._drawPoly(
        ctx,
        [p0, p1, p2, p3],
        `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`,
        `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.85)`,
        1.8
      );
    }

    _drawCarton(ctx, box, isDark, pulse) {
      const pad = 0.09;
      const boxH = 0.86;
      const z0 = box.z * 0.90;
      const z1 = z0 + boxH;
      const x0 = box.x + pad;
      const x1 = box.x + 1 - pad;
      const y0 = box.y + pad;
      const y1 = box.y + 1 - pad;

      // 8 sommets projetés
      const b00 = this._project(x0, y0, z0);
      const b10 = this._project(x1, y0, z0);
      const b11 = this._project(x1, y1, z0);
      const b01 = this._project(x0, y1, z0);
      const t00 = this._project(x0, y0, z1);
      const t10 = this._project(x1, y0, z1);
      const t11 = this._project(x1, y1, z1);
      const t01 = this._project(x0, y1, z1);

      const cc = this.colorMap.get(box.colorCodeId);
      const baseHex = cc ? cc.hex : '#2563EB';
      const colorRgb = hexToRgb(baseHex);
      // Teinte carton élégante : couleur zone franche légèrement adoucie pour la lisibilité
      const kraftRgb = { r: 224, g: 185, b: 136 };
      const faceRgb = blendRgb(colorRgb, kraftRgb, 0.16);

      const isSelected = this.selectedBoxId === box.id;
      const isHighlighted = this.highlightBoxId === box.id;
      const isHovered = this._hoverBoxId === box.id;
      const isRemoveHover = isHovered && this.tool === 'remove';

      const topColor = isRemoveHover ? '#ef4444' : shadeRgb(faceRgb, 1.15);
      const sideXColor = isRemoveHover ? '#dc2626' : shadeRgb(faceRgb, 0.86);
      const sideYColor = isRemoveHover ? '#b91c1c' : shadeRgb(faceRgb, 0.70);
      const strokeColor = isHighlighted
        ? `rgba(250, 204, 21, ${0.75 + 0.25 * pulse})`
        : isSelected
          ? '#ffffff'
          : isRemoveHover
            ? '#fee2e2'
            : isDark
              ? 'rgba(15, 23, 42, 0.65)'
              : 'rgba(15, 23, 42, 0.28)';
      const strokeW = isHighlighted ? 2.8 : isSelected ? 2.2 : 1.05;

      // Ombre au sol si z == 0
      if (box.z === 0) {
        this._drawPoly(ctx, [b00, b10, b11, b01], 'rgba(0,0,0,0.16)', null);
      }

      const sy = Math.sin(this.camera.yaw);
      const cy = Math.cos(this.camera.yaw);
      const visiblePolys = [];

      // Face Y visible (devant selon cos(yaw))
      const faceY = cy >= 0 ? [b01, b11, t11, t01] : [b00, b10, t10, t00];
      this._drawPoly(ctx, faceY, sideYColor, strokeColor, strokeW);
      visiblePolys.push(faceY);

      // Face X visible (droite/gauche selon sin(yaw))
      const faceX = sy >= 0 ? [b10, b11, t11, t10] : [b00, b01, t01, t00];
      this._drawPoly(ctx, faceX, sideXColor, strokeColor, strokeW);
      visiblePolys.push(faceX);

      // Face dessus (toujours visible tant que pitch > 0)
      const faceTop = [t00, t10, t11, t01];
      this._drawPoly(ctx, faceTop, topColor, strokeColor, strokeW);
      visiblePolys.push(faceTop);

      // Bande adhésive kraft centrale sur le dessus du carton
      const tape0 = this._project(x0 + 0.02, (y0 + y1) / 2 - 0.08, z1 + 0.005);
      const tape1 = this._project(x1 - 0.02, (y0 + y1) / 2 - 0.08, z1 + 0.005);
      const tape2 = this._project(x1 - 0.02, (y0 + y1) / 2 + 0.08, z1 + 0.005);
      const tape3 = this._project(x0 + 0.02, (y0 + y1) / 2 + 0.08, z1 + 0.005);
      this._drawPoly(ctx, [tape0, tape1, tape2, tape3], 'rgba(255, 255, 255, 0.28)', null);

      // Étiquette compacte sur le dessus si le zoom est suffisant
      if (this._scale >= 24) {
        const tc = this._project((x0 + x1) / 2, (y0 + y1) / 2, z1 + 0.01);
        const tagText = String(box.label || '').slice(0, 7);
        const fs = Math.max(8, Math.min(11, Math.round(this._scale * 0.22)));
        ctx.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillText(tagText, tc.x + 0.6, tc.y + 0.6);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tagText, tc.x, tc.y);
      }

      // Halo lumineux pulsant lors d'une localisation depuis le Scanner
      if (isHighlighted) {
        const tc = this._project((x0 + x1) / 2, (y0 + y1) / 2, z1 + 0.25);
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, (10 + pulse * 8), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.9 - pulse * 0.45})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      return { box, polys: visiblePolys };
    }

    _drawGhostCarton(ctx, x, y, z, hex) {
      const pad = 0.09;
      const z0 = z * 0.90;
      const z1 = z0 + 0.86;
      const x0 = x + pad, x1 = x + 1 - pad;
      const y0 = y + pad, y1 = y + 1 - pad;
      const rgb = hexToRgb(hex);

      const t00 = this._project(x0, y0, z1);
      const t10 = this._project(x1, y0, z1);
      const t11 = this._project(x1, y1, z1);
      const t01 = this._project(x0, y1, z1);
      const b00 = this._project(x0, y0, z0);
      const b10 = this._project(x1, y0, z0);
      const b11 = this._project(x1, y1, z0);
      const b01 = this._project(x0, y1, z0);

      ctx.save();
      ctx.setLineDash([4, 3]);
      this._drawPoly(
        ctx,
        [t00, t10, t11, t01],
        `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.24)`,
        `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.9)`,
        1.5
      );
      const cy = Math.cos(this.camera.yaw);
      const sy = Math.sin(this.camera.yaw);
      const faceY = cy >= 0 ? [b01, b11, t11, t01] : [b00, b10, t10, t00];
      const faceX = sy >= 0 ? [b10, b11, t11, t10] : [b00, b01, t01, t00];
      this._drawPoly(ctx, faceY, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.6)`, 1);
      this._drawPoly(ctx, faceX, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.6)`, 1);
      ctx.restore();
    }

    _drawCornerBadge(ctx, cols, rows, levels, count, isDark) {
      const modeLabel =
        this.tool === 'add'
          ? 'Mode + Ajouter (touchez une case ou une pile)'
          : this.tool === 'remove'
            ? 'Mode − Enlever (touchez un carton)'
            : 'Mode Inspecter (touchez un carton · glissez pour tourner)';
      const text = `${cols}×${rows}×${levels} · ${count} carton(s) · ${modeLabel}`;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const tw = Math.min(this._width - 20, ctx.measureText(text).width + 20);
      ctx.fillStyle = isDark ? 'rgba(10, 16, 27, 0.78)' : 'rgba(255, 255, 255, 0.88)';
      ctx.strokeStyle = isDark ? 'rgba(51, 72, 102, 0.7)' : 'rgba(203, 213, 225, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(10, 10, tw, 26, 8);
      else ctx.rect(10, 10, tw, 26);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isDark ? '#e2e8f0' : '#1e293b';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 20, 23, tw - 16);
    }

    // =========================================================================
    // ÉVÉNEMENTS TACTILES & SOURIS (ROTATION ORBITALE, PINCEMENT, TAP)
    // =========================================================================
    _getLocalPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    _bindEvents() {
      this._onPointerDown = (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        this.canvas.setPointerCapture?.(e.pointerId);
        const pt = this._getLocalPoint(e);
        this._pointers.set(e.pointerId, pt);

        if (this._pointers.size === 1) {
          this._dragStart = {
            x: pt.x,
            y: pt.y,
            yaw: this.camera.yaw,
            pitch: this.camera.pitch
          };
          this._dragMoved = false;
        } else if (this._pointers.size === 2) {
          const arr = Array.from(this._pointers.values());
          this._pinchDist0 = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y) || 1;
          this._pinchZoom0 = this.camera.zoom;
          this._dragMoved = true;
        }
      };

      this._onPointerMove = (e) => {
        const pt = this._getLocalPoint(e);
        if (this._pointers.has(e.pointerId)) {
          this._pointers.set(e.pointerId, pt);
          if (this._pointers.size === 2) {
            const arr = Array.from(this._pointers.values());
            const dist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
            this.camera.zoom = Math.max(0.55, Math.min(2.2, this._pinchZoom0 * (dist / this._pinchDist0)));
            this._notifyCamera();
            this.draw();
            return;
          }
          if (this._pointers.size === 1 && this._dragStart) {
            const dx = pt.x - this._dragStart.x;
            const dy = pt.y - this._dragStart.y;
            if (Math.hypot(dx, dy) > 7) {
              this._dragMoved = true;
            }
            if (this._dragMoved) {
              this.camera.yaw = this._dragStart.yaw - dx * 0.0085;
              this.camera.pitch = Math.max(0.22, Math.min(1.48, this._dragStart.pitch + dy * 0.0065));
              this._notifyCamera();
              this.draw();
            }
            return;
          }
        }

        // Survol souris (aperçu fantôme en ajout ou cible rouge en retrait)
        if (e.pointerType === 'mouse') {
          const hit = this._pickAt(pt.x, pt.y);
          const nextCell = hit ? (hit.kind === 'box' ? { x: hit.box.x, y: hit.box.y } : { x: hit.x, y: hit.y }) : null;
          const nextBoxId = hit && hit.kind === 'box' ? hit.box.id : null;
          const changed =
            nextBoxId !== this._hoverBoxId ||
            (nextCell && !this._hoverCell) ||
            (!nextCell && this._hoverCell) ||
            (nextCell && this._hoverCell && (nextCell.x !== this._hoverCell.x || nextCell.y !== this._hoverCell.y));
          if (changed) {
            this._hoverCell = nextCell;
            this._hoverBoxId = nextBoxId;
            this.draw();
          }
        }
      };

      this._onPointerUp = (e) => {
        const pt = this._getLocalPoint(e);
        const wasTap = !this._dragMoved && this._pointers.size === 1;
        this._pointers.delete(e.pointerId);
        if (this._pointers.size === 0) this._dragStart = null;

        if (wasTap) {
          const hit = this._pickAt(pt.x, pt.y);
          this._handleTap(hit);
        }
      };

      this._onPointerCancel = (e) => {
        this._pointers.delete(e.pointerId);
        if (this._pointers.size === 0) this._dragStart = null;
      };

      this._onPointerLeave = () => {
        if (this._hoverCell || this._hoverBoxId) {
          this._hoverCell = null;
          this._hoverBoxId = null;
          this.draw();
        }
      };

      this._onWheel = (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.09 : 0.92;
        this.zoomBy(factor);
      };

      this._onResize = () => {
        this.resize();
        this.draw();
      };

      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('pointercancel', this._onPointerCancel);
      this.canvas.addEventListener('pointerleave', this._onPointerLeave);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      window.addEventListener('resize', this._onResize);
    }

    _handleTap(hit) {
      if (!hit) {
        if (this.opts.onClearSelection) this.opts.onClearSelection();
        return;
      }

      if (this.tool === 'add') {
        const x = hit.kind === 'box' ? hit.box.x : hit.x;
        const y = hit.kind === 'box' ? hit.box.y : hit.y;
        if (this.opts.onAddAt) this.opts.onAddAt(x, y);
      } else if (this.tool === 'remove') {
        if (hit.kind === 'box' && this.opts.onRemoveBox) {
          this.opts.onRemoveBox(hit.box);
        } else if (hit.kind === 'cell' && this.opts.onRemoveTopAt) {
          this.opts.onRemoveTopAt(hit.x, hit.y);
        }
      } else {
        if (hit.kind === 'box' && this.opts.onSelectBox) {
          this.opts.onSelectBox(hit.box);
        } else if (this.opts.onClearSelection) {
          this.opts.onClearSelection();
        }
      }
    }

    destroy() {
      this._destroyed = true;
      if (this._animId) {
        cancelAnimationFrame(this._animId);
        this._animId = null;
      }
      if (this.canvas) {
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        this.canvas.removeEventListener('pointermove', this._onPointerMove);
        this.canvas.removeEventListener('pointerup', this._onPointerUp);
        this.canvas.removeEventListener('pointercancel', this._onPointerCancel);
        this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        this.canvas.removeEventListener('wheel', this._onWheel);
      }
      window.removeEventListener('resize', this._onResize);
    }
  }

  const exportsObj = { Warehouse3DMap };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  global.Warehouse3DMapModule = exportsObj;
})(typeof window !== 'undefined' ? window : globalThis);
