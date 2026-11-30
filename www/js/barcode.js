/**
 * High Standard Scanning System VMS v3.0 — 100% autonome (zéro dépendance externe)
 * - Génération SVG haute précision Code 128B & EAN-13 (clé de contrôle vérifiée)
 * - Pipeline hybride haute performance :
 *   1) BarcodeDetector natif matériel (EAN-13/8, UPC-A/E, Code 128/39/93, ITF, Codabar, QR, DataMatrix, Aztec, PDF417)
 *      avec coordonnées de verrouillage temps réel (boundingBox / cornerPoints)
 *   2) Décodeur optique 1D pur JS haute sensibilité en secours & renfort parallèle :
 *      Code 128 A/B/C (ISO/IEC 15417), EAN-13 / UPC-A, EAN-8, Code 39, ITF / ITF-14 (cartons logistiques)
 *      avec débruitage vertical 3 lignes, binarisation adaptative multi-seuils et scanlines inclinées (±5°)
 * - Analyse GS1-128 (extraction GTIN / Lot / DLC si présent) & normalisation codes douchette HID
 * - Contrôleur LiveBarcodeScanner pro : pause/reprise sans couper le flux, 1080p auto, autofocus/exposition continus,
 *   torche LED, zoom, switch caméra, télémétrie FPS/latence, vote de stabilité pondéré & anti-rebond intelligent
 */

(function (global) {
  'use strict';

  // Table officielle ISO/IEC 15417 Code 128 (indices 0..106)
  const CODE128_PATTERNS = [
    '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
    '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
    '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
    '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
    '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
  ];

  const CODE128_PATTERN_MAP = new Map();
  for (let i = 0; i < 106; i++) {
    CODE128_PATTERN_MAP.set(CODE128_PATTERNS[i], i);
  }

  // Table Code 39 (9 segments: 3 larges 'W', 6 étroits 'N')
  const CODE39_MAP = new Map([
    ['NNNWWNWNN', '0'], ['WNNWNNNNW', '1'], ['NNWWNNNNW', '2'], ['WNWWNNNNN', '3'],
    ['NNNWWNNNW', '4'], ['WNNWWNNNN', '5'], ['NNWWWNNNN', '6'], ['NNNWNNWNW', '7'],
    ['WNNWNNWNN', '8'], ['NNWWNNWNN', '9'], ['WNNNNWNNW', 'A'], ['NNWNNWNNW', 'B'],
    ['WNWNNWNNN', 'C'], ['NNNNWWNNW', 'D'], ['WNNNWWNNN', 'E'], ['NNWNWWNNN', 'F'],
    ['NNNNNWWNW', 'G'], ['WNNNNWWNN', 'H'], ['NNWNNWWNN', 'I'], ['NNNNWWWNN', 'J'],
    ['WNNNNNNWW', 'K'], ['NNWNNNNWW', 'L'], ['WNWNNNNWN', 'M'], ['NNNNWNNWW', 'N'],
    ['WNNNWNNWN', 'O'], ['NNWNWNNWN', 'P'], ['NNNNNNWWW', 'Q'], ['WNNNNNWWN', 'R'],
    ['NNWNNNWWN', 'S'], ['NNNNWNWWN', 'T'], ['WWNNNNNNW', 'U'], ['NWWNNNNNW', 'V'],
    ['WWWNNNNNN', 'W'], ['NWNNWNNNW', 'X'], ['WWNNWNNNN', 'Y'], ['NWWNWNNNN', 'Z'],
    ['NWNNNNWNW', '-'], ['WWNNNNWNN', '.'], ['NWWNNNWNN', ' '], ['NWNWNWNNN', '$'],
    ['NWNWNNNWN', '/'], ['NWNNNWNWN', '+'], ['NNNWNWNWN', '%'], ['NWNNWNWNN', '*']
  ]);

  // Table ITF (Interleaved 2 of 5) : 5 éléments (2 larges 'W', 3 étroits 'N')
  const ITF_PATTERNS = [
    'NNWWN', 'WNNNW', 'NWNNW', 'WWNNN', 'NNWNW',
    'WNWNN', 'NWWNN', 'NNNWW', 'WNNWN', 'NWNWN'
  ];
  const ITF_MAP = new Map(ITF_PATTERNS.map((p, d) => [p, String(d)]));

  // Tables officielles EAN-13 & EAN-8
  const EAN_L = [
    '0001101', '0011001', '0010011', '0111101', '0100011',
    '0110001', '0101111', '0111011', '0110111', '0001011'
  ];
  const EAN_G = [
    '0100111', '0110011', '0011011', '0100001', '0011101',
    '0111001', '0000101', '0010001', '0001001', '0010111'
  ];
  const EAN_R = [
    '1110010', '1100110', '1101100', '1000010', '1011100',
    '1001110', '1010000', '1000100', '1001000', '1110100'
  ];
  const EAN_PARITY = [
    'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
    'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'
  ];

  function binaryToRuns4(bin) {
    const runs = [];
    let count = 1;
    for (let i = 1; i < bin.length; i++) {
      if (bin[i] === bin[i - 1]) count++;
      else {
        runs.push(count);
        count = 1;
      }
    }
    runs.push(count);
    return runs.join('');
  }

  const EAN_L_RUNS = new Map();
  const EAN_G_RUNS = new Map();
  const EAN_R_RUNS = new Map();
  for (let d = 0; d < 10; d++) {
    EAN_L_RUNS.set(binaryToRuns4(EAN_L[d]), d);
    EAN_G_RUNS.set(binaryToRuns4(EAN_G[d]), d);
    EAN_R_RUNS.set(binaryToRuns4(EAN_R[d]), d);
  }

  // =========================================================================
  // CLÉS DE CONTRÔLE GS1 (EAN-13, EAN-8, UPC-A, ITF-14) & NORMALISATION VMS
  // =========================================================================

  function computeGS1CheckDigit(digits) {
    const clean = String(digits || '').replace(/\D/g, '');
    if (!clean.length) return null;
    let sum = 0;
    // Pondération GS1 de droite à gauche : 3, 1, 3, 1...
    for (let i = clean.length - 1, pos = 0; i >= 0; i--, pos++) {
      const n = parseInt(clean[i], 10);
      sum += pos % 2 === 0 ? n * 3 : n;
    }
    return (10 - (sum % 10)) % 10;
  }

  function computeEAN13CheckDigit(digits12) {
    const clean = String(digits12 || '').replace(/\D/g, '').slice(0, 12);
    if (clean.length !== 12) return null;
    return computeGS1CheckDigit(clean);
  }

  function isValidEAN13(code) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length !== 13) return false;
    return computeEAN13CheckDigit(clean.slice(0, 12)) === parseInt(clean[12], 10);
  }

  function computeEAN8CheckDigit(digits7) {
    const clean = String(digits7 || '').replace(/\D/g, '').slice(0, 7);
    if (clean.length !== 7) return null;
    return computeGS1CheckDigit(clean);
  }

  function isValidEAN8(code) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length !== 8) return false;
    return computeEAN8CheckDigit(clean.slice(0, 7)) === parseInt(clean[7], 10);
  }

  function isValidITF14(code) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length !== 14) return false;
    return computeGS1CheckDigit(clean.slice(0, 13)) === parseInt(clean[13], 10);
  }

  function isValidUPCA(code) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length !== 12) return false;
    return computeGS1CheckDigit(clean.slice(0, 11)) === parseInt(clean[11], 10);
  }

  function generateEAN13(prefix) {
    let digits = String(prefix || '376').replace(/\D/g, '');
    while (digits.length < 12) {
      digits += String(Math.floor(Math.random() * 10));
    }
    digits = digits.slice(0, 12);
    return digits + String(computeEAN13CheckDigit(digits));
  }

  /**
   * Normalise tout code scanné (caméra, douchette USB/BT, GS1-128)
   * Extrait le GTIN/EAN, le lot (AI 10) et la DLC (AI 17) sur les étiquettes logistiques GS1-128.
   */
  function normalizeScannedCode(rawInput) {
    const cleaned = String(rawInput || '')
      .replace(/[\x00-\x1F\x7F]/g, '')
      .trim();
    if (!cleaned) {
      return { raw: '', normalized: '', candidates: [], gs1: null };
    }

    const candidates = [cleaned];
    let gs1 = null;

    // GS1-128 parenthésé ex: (01)03760241234567(17)270630(10)LOT42
    const gs1Paren = cleaned.match(/^\(01\)(\d{14})(.*)$/);
    const gs1Plain = !gs1Paren && /^01\d{14}/.test(cleaned) && cleaned.length >= 16
      ? cleaned.match(/^01(\d{14})(.*)$/)
      : null;
    const gs1Match = gs1Paren || gs1Plain;
    if (gs1Match && isValidITF14(gs1Match[1])) {
      const gtin14 = gs1Match[1];
      const ean13 = gtin14.startsWith('0') ? gtin14.slice(1) : gtin14;
      const rest = gs1Match[2] || '';
      const expMatch = rest.match(/(?:\(17\)|17)(\d{6})/);
      const lotMatch = rest.match(/(?:\(10\)|10)([A-Za-z0-9._-]{1,20})/);
      let expiryISO = '';
      if (expMatch) {
        const yy = expMatch[1].slice(0, 2);
        const mm = expMatch[1].slice(2, 4);
        const dd = expMatch[1].slice(4, 6);
        if (Number(mm) >= 1 && Number(mm) <= 12) {
          expiryISO = `20${yy}-${mm}-${dd === '00' ? '28' : dd}`;
        }
      }
      gs1 = {
        gtin14,
        ean13,
        expiryDate: expiryISO,
        lotNumber: lotMatch ? lotMatch[1] : ''
      };
      if (!candidates.includes(ean13)) candidates.unshift(ean13);
      if (!candidates.includes(gtin14)) candidates.push(gtin14);
    }

    // Équivalence UPC-A (12 chiffres) <-> EAN-13 (0 + 12 chiffres)
    if (/^\d{12}$/.test(cleaned) && isValidUPCA(cleaned)) {
      const ean = '0' + cleaned;
      if (!candidates.includes(ean)) candidates.push(ean);
    } else if (/^0\d{12}$/.test(cleaned) && isValidEAN13(cleaned)) {
      const upc = cleaned.slice(1);
      if (!candidates.includes(upc)) candidates.push(upc);
    } else if (/^\d{14}$/.test(cleaned) && isValidITF14(cleaned) && cleaned.startsWith('0')) {
      const ean = cleaned.slice(1);
      if (!candidates.includes(ean)) candidates.push(ean);
    }

    return {
      raw: cleaned,
      normalized: gs1 ? gs1.ean13 : cleaned,
      candidates,
      gs1
    };
  }

  // =========================================================================
  // ENCODEURS SVG (CODE 128B & EAN-13)
  // =========================================================================

  function encodeCode128B(text) {
    const sanitized = String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, '-');
    if (!sanitized) return null;

    const values = [104]; // Start B
    let checksum = 104;
    for (let i = 0; i < sanitized.length; i++) {
      const code = sanitized.charCodeAt(i) - 32;
      values.push(code);
      checksum += code * (i + 1);
    }
    values.push(checksum % 103, 106);

    const runs = [];
    for (const val of values) {
      const pattern = CODE128_PATTERNS[val];
      for (let j = 0; j < pattern.length; j++) {
        runs.push(parseInt(pattern[j], 10));
      }
    }
    return { text: sanitized, runs, values };
  }

  function encodeEAN13(code) {
    const clean = String(code || '').replace(/\D/g, '');
    let ean = clean.length === 12 ? clean + String(computeEAN13CheckDigit(clean)) : clean;
    if (!isValidEAN13(ean)) return null;

    const parity = EAN_PARITY[parseInt(ean[0], 10)];
    let bits = '101';
    for (let i = 0; i < 6; i++) {
      const d = parseInt(ean[i + 1], 10);
      bits += parity[i] === 'L' ? EAN_L[d] : EAN_G[d];
    }
    bits += '01010';
    for (let i = 0; i < 6; i++) {
      bits += EAN_R[parseInt(ean[i + 7], 10)];
    }
    bits += '101';
    return { code: ean, bits };
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeSvgColor(color, fallback) {
    return /^#[0-9A-Fa-f]{6}$/.test(String(color || '').trim()) ? String(color).trim() : fallback;
  }

  function renderBarcodeSVG(value, options) {
    const opts = Object.assign(
      {
        format: 'auto',
        height: 54,
        moduleWidth: 2,
        showText: true,
        bgColor: '#ffffff',
        barColor: '#0f172a',
        quietZone: 10
      },
      options || {}
    );
    opts.bgColor = safeSvgColor(opts.bgColor, '#ffffff');
    opts.barColor = safeSvgColor(opts.barColor, '#0f172a');
    opts.height = Math.max(20, Math.min(200, Number(opts.height) || 54));
    opts.moduleWidth = Math.max(1, Math.min(6, Number(opts.moduleWidth) || 2));

    const raw = String(value || '').trim();
    if (!raw) return '';

    const useEAN =
      opts.format === 'EAN13' ||
      (opts.format === 'auto' && /^\d{13}$/.test(raw) && isValidEAN13(raw));

    if (useEAN) {
      const encoded = encodeEAN13(raw);
      if (encoded) return buildEAN13SVG(encoded, opts);
    }

    const encoded128 = encodeCode128B(raw);
    return encoded128 ? buildCode128SVG(encoded128, opts) : '';
  }

  function buildCode128SVG(encoded, opts) {
    const mw = opts.moduleWidth;
    const qz = opts.quietZone * mw;
    const totalModules = encoded.runs.reduce((a, b) => a + b, 0);
    const totalWidth = totalModules * mw + qz * 2;
    const textHeight = opts.showText ? 18 : 4;
    const totalHeight = opts.height + textHeight + 8;

    let x = qz;
    const rects = [];
    for (let i = 0; i < encoded.runs.length; i++) {
      const w = encoded.runs[i] * mw;
      if (i % 2 === 0) {
        rects.push(`<rect x="${x}" y="4" width="${w}" height="${opts.height}" fill="${opts.barColor}" />`);
      }
      x += w;
    }

    const textEl = opts.showText
      ? `<text x="${totalWidth / 2}" y="${opts.height + 19}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="600" fill="${opts.barColor}" letter-spacing="1.2">${escapeXml(encoded.text)}</text>`
      : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="100%" style="max-width:${totalWidth}px;height:auto;display:block;" role="img" aria-label="Code-barres ${escapeXml(encoded.text)}">
      <rect width="${totalWidth}" height="${totalHeight}" rx="4" fill="${opts.bgColor}" />
      ${rects.join('')}
      ${textEl}
    </svg>`;
  }

  function buildEAN13SVG(encoded, opts) {
    const mw = opts.moduleWidth;
    const qzLeft = 11 * mw;
    const qzRight = 9 * mw;
    const totalWidth = 95 * mw + qzLeft + qzRight;
    const barHeight = opts.height;
    const guardHeight = opts.showText ? barHeight + 6 : barHeight;
    const textHeight = opts.showText ? 18 : 4;
    const totalHeight = barHeight + textHeight + 8;

    const rects = [];
    const bits = encoded.bits;
    let i = 0;
    while (i < bits.length) {
      if (bits[i] === '1') {
        const start = i;
        const isGuard = start < 3 || (start >= 45 && start < 50) || start >= 92;
        while (i < bits.length && bits[i] === '1') {
          const nextIsGuard = i < 3 || (i >= 45 && i < 50) || i >= 92;
          if (nextIsGuard !== isGuard) break;
          i++;
        }
        rects.push(
          `<rect x="${qzLeft + start * mw}" y="4" width="${(i - start) * mw}" height="${isGuard ? guardHeight : barHeight}" fill="${opts.barColor}" />`
        );
      } else {
        i++;
      }
    }

    let textEl = '';
    if (opts.showText) {
      const c = encoded.code;
      const y = barHeight + 19;
      textEl = `
        <text x="${qzLeft - 4 * mw}" y="${y}" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700" fill="${opts.barColor}">${c[0]}</text>
        <text x="${qzLeft + 24 * mw}" y="${y}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="600" fill="${opts.barColor}" letter-spacing="1.5">${c.slice(1, 7)}</text>
        <text x="${qzLeft + 71 * mw}" y="${y}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="600" fill="${opts.barColor}" letter-spacing="1.5">${c.slice(7, 13)}</text>
      `;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="100%" style="max-width:${totalWidth}px;height:auto;display:block;" role="img" aria-label="Code-barres EAN-13 ${encoded.code}">
      <rect width="${totalWidth}" height="${totalHeight}" rx="4" fill="${opts.bgColor}" />
      ${rects.join('')}
      ${textEl}
    </svg>`;
  }

  // =========================================================================
  // DÉCODEUR OPTIQUE 1D HIGH STANDARD (Code 128 A/B/C, EAN-13, EAN-8, Code 39, ITF-14)
  // =========================================================================

  function extractRunsFromScanline(lumaRow, bias) {
    const n = lumaRow.length;
    if (n < 40) return [];

    const win = Math.max(15, Math.floor(n / 15));
    const prefix = new Float64Array(n + 1);
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < n; i++) {
      prefix[i + 1] = prefix[i] + lumaRow[i];
      if (lumaRow[i] < minL) minL = lumaRow[i];
      if (lumaRow[i] > maxL) maxL = lumaRow[i];
    }
    if (maxL - minL < 20) return [];

    const binary = new Uint8Array(n);
    const halfWin = Math.floor(win / 2);
    const globalMid = (minL + maxL) * 0.5;
    const localWeight = bias === 'sharp' ? 0.85 : 0.72;
    const offset = bias === 'dark' ? -6 : bias === 'bright' ? 6 : 0;

    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - halfWin);
      const b = Math.min(n, i + halfWin + 1);
      const localAvg = (prefix[b] - prefix[a]) / (b - a);
      const threshold = localAvg * localWeight + globalMid * (1 - localWeight) + offset;
      binary[i] = lumaRow[i] < threshold ? 1 : 0;
    }

    const runs = [];
    let current = binary[0];
    let len = 1;
    for (let i = 1; i < n; i++) {
      if (binary[i] === current) len++;
      else {
        runs.push({ isBar: current === 1, len });
        current = binary[i];
        len = 1;
      }
    }
    runs.push({ isBar: current === 1, len });
    return runs;
  }

  function matchCode128Symbol(runs, offset) {
    if (offset + 6 > runs.length) return -1;
    let total = 0;
    for (let i = 0; i < 6; i++) total += runs[offset + i].len;
    if (total <= 0) return -1;

    const unit = total / 11;
    const rounded = [];
    let sum = 0;
    for (let i = 0; i < 6; i++) {
      const r = Math.max(1, Math.min(4, Math.round(runs[offset + i].len / unit)));
      rounded.push(r);
      sum += r;
    }
    if (sum === 11) {
      const key = rounded.join('');
      if (CODE128_PATTERN_MAP.has(key)) return CODE128_PATTERN_MAP.get(key);
    }

    let bestVal = -1;
    let bestErr = 0.72;
    for (let v = 0; v < 106; v++) {
      const pat = CODE128_PATTERNS[v];
      let err = 0;
      for (let i = 0; i < 6; i++) {
        const diff = runs[offset + i].len / unit - (pat.charCodeAt(i) - 48);
        err += diff * diff;
        if (err >= bestErr) break;
      }
      if (err < bestErr) {
        bestErr = err;
        bestVal = v;
      }
    }
    return bestVal;
  }

  function isCode128Stop(runs, offset) {
    if (offset + 7 > runs.length) return false;
    let total = 0;
    for (let i = 0; i < 7; i++) total += runs[offset + i].len;
    const unit = total / 13;
    const expected = [2, 3, 3, 1, 1, 1, 2];
    let err = 0;
    for (let i = 0; i < 7; i++) {
      const diff = runs[offset + i].len / unit - expected[i];
      err += diff * diff;
    }
    return err < 0.82;
  }

  function decodeCode128FromRuns(runs) {
    for (let start = 0; start < runs.length - 18; start++) {
      if (!runs[start].isBar) continue;
      const startCode = matchCode128Symbol(runs, start);
      if (startCode !== 103 && startCode !== 104 && startCode !== 105) continue;

      const values = [startCode];
      let pos = start + 6;
      let foundStop = false;

      while (pos + 7 <= runs.length) {
        if (isCode128Stop(runs, pos)) {
          foundStop = true;
          break;
        }
        const sym = matchCode128Symbol(runs, pos);
        if (sym < 0 || sym >= 103) break;
        values.push(sym);
        pos += 6;
        if (values.length > 80) break;
      }

      if (!foundStop || values.length < 3) continue;

      const checkVal = values[values.length - 1];
      const dataVals = values.slice(1, -1);
      let sum = startCode;
      for (let i = 0; i < dataVals.length; i++) sum += dataVals[i] * (i + 1);
      if (sum % 103 !== checkVal) continue;

      let mode = startCode === 103 ? 'A' : startCode === 104 ? 'B' : 'C';
      let text = '';
      let valid = true;
      for (const v of dataVals) {
        if (mode === 'C') {
          if (v <= 99) text += String(v).padStart(2, '0');
          else if (v === 100) mode = 'B';
          else if (v === 101) mode = 'A';
          else if (v !== 102) { valid = false; break; }
        } else if (mode === 'B') {
          if (v <= 94) text += String.fromCharCode(v + 32);
          else if (v === 99) mode = 'C';
          else if (v === 101) mode = 'A';
          else if (v !== 102) { valid = false; break; }
        } else {
          if (v <= 63) text += String.fromCharCode(v + 32);
          else if (v === 99) mode = 'C';
          else if (v === 100) mode = 'B';
          else if (v !== 102) { valid = false; break; }
        }
      }
      if (valid && text.length >= 2) {
        return { format: 'CODE_128', rawValue: text, verified: true };
      }
    }
    return null;
  }

  function matchEANDigit(runs, offset, tableMap) {
    let total = 0;
    for (let i = 0; i < 4; i++) total += runs[offset + i].len;
    if (total <= 0) return -1;
    const unit = total / 7;
    const key = [0, 1, 2, 3]
      .map((i) => Math.max(1, Math.min(4, Math.round(runs[offset + i].len / unit))))
      .join('');
    return tableMap.has(key) ? tableMap.get(key) : -1;
  }

  function decodeEAN13FromRuns(runs) {
    for (let start = 1; start <= runs.length - 60; start++) {
      if (!runs[start].isBar) continue;
      const g0 = runs[start].len;
      const g1 = runs[start + 1].len;
      const g2 = runs[start + 2].len;
      const unit = (g0 + g1 + g2) / 3;
      if (unit < 1.2) continue;
      // Quiet zone gauche & droite obligatoires (évite toute fausse lecture sur bruit d'image)
      if (runs[start - 1].isBar || runs[start - 1].len < unit * 3.5) continue;
      if (runs[start + 59].isBar || runs[start + 59].len < unit * 3.5) continue;
      if (Math.abs(g0 / unit - 1) > 0.42 || Math.abs(g1 / unit - 1) > 0.42 || Math.abs(g2 / unit - 1) > 0.42) {
        continue;
      }
      // Garde droite (3 barres/espaces 1-1-1)
      let rightGuardOk = true;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(runs[start + 56 + k].len / unit - 1) > 0.48) {
          rightGuardOk = false;
          break;
        }
      }
      if (!rightGuardOk) continue;

      let centerOk = true;
      for (let k = 0; k < 5; k++) {
        if (Math.abs(runs[start + 27 + k].len / unit - 1) > 0.55) {
          centerOk = false;
          break;
        }
      }
      if (!centerOk) continue;

      const leftDigits = [];
      let parityPattern = '';
      let ok = true;
      for (let i = 0; i < 6; i++) {
        const off = start + 3 + i * 4;
        const dL = matchEANDigit(runs, off, EAN_L_RUNS);
        if (dL >= 0) {
          leftDigits.push(dL);
          parityPattern += 'L';
        } else {
          const dG = matchEANDigit(runs, off, EAN_G_RUNS);
          if (dG >= 0) {
            leftDigits.push(dG);
            parityPattern += 'G';
          } else {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;

      const firstDigit = EAN_PARITY.indexOf(parityPattern);
      if (firstDigit < 0) continue;

      const rightDigits = [];
      for (let i = 0; i < 6; i++) {
        const dR = matchEANDigit(runs, start + 32 + i * 4, EAN_R_RUNS);
        if (dR < 0) {
          ok = false;
          break;
        }
        rightDigits.push(dR);
      }
      if (!ok) continue;

      const code = String(firstDigit) + leftDigits.join('') + rightDigits.join('');
      if (isValidEAN13(code)) {
        return { format: 'EAN_13', rawValue: code, verified: true };
      }
    }
    return null;
  }

  function decodeEAN8FromRuns(runs) {
    // 3 (left guard) + 16 (4 digits) + 5 (center guard) + 16 (4 digits) + 3 (right guard) = 43 runs
    for (let start = 0; start <= runs.length - 43; start++) {
      if (!runs[start].isBar) continue;
      const g0 = runs[start].len;
      const g1 = runs[start + 1].len;
      const g2 = runs[start + 2].len;
      const unit = (g0 + g1 + g2) / 3;
      if (Math.abs(g0 / unit - 1) > 0.5 || Math.abs(g1 / unit - 1) > 0.5 || Math.abs(g2 / unit - 1) > 0.5) {
        continue;
      }
      let centerOk = true;
      for (let k = 0; k < 5; k++) {
        if (Math.abs(runs[start + 19 + k].len / unit - 1) > 0.65) {
          centerOk = false;
          break;
        }
      }
      if (!centerOk) continue;

      const digits = [];
      let ok = true;
      for (let i = 0; i < 4; i++) {
        const dL = matchEANDigit(runs, start + 3 + i * 4, EAN_L_RUNS);
        if (dL < 0) { ok = false; break; }
        digits.push(dL);
      }
      if (!ok) continue;
      for (let i = 0; i < 4; i++) {
        const dR = matchEANDigit(runs, start + 24 + i * 4, EAN_R_RUNS);
        if (dR < 0) { ok = false; break; }
        digits.push(dR);
      }
      if (!ok) continue;

      const code = digits.join('');
      if (isValidEAN8(code)) {
        return { format: 'EAN_8', rawValue: code, verified: true };
      }
    }
    return null;
  }

  function decodeCode39Char(runs, offset) {
    if (offset + 9 > runs.length) return null;
    const lens = [];
    for (let i = 0; i < 9; i++) lens.push(runs[offset + i].len);
    const sorted = lens.slice().sort((a, b) => a - b);
    const threshold = (sorted[5] + sorted[6]) / 2;
    if (sorted[6] < sorted[5] * 1.45) return null;
    let sig = '';
    for (let i = 0; i < 9; i++) sig += lens[i] > threshold ? 'W' : 'N';
    return CODE39_MAP.get(sig) || null;
  }

  function decodeCode39FromRuns(runs) {
    for (let start = 0; start < runs.length - 28; start++) {
      if (!runs[start].isBar) continue;
      if (decodeCode39Char(runs, start) !== '*') continue;
      let pos = start + 10;
      let out = '';
      while (pos + 9 <= runs.length) {
        const ch = decodeCode39Char(runs, pos);
        if (!ch) break;
        if (ch === '*') {
          if (out.length >= 3) return { format: 'CODE_39', rawValue: out, verified: false };
          break;
        }
        out += ch;
        pos += 10;
        if (out.length > 48) break;
      }
    }
    return null;
  }

  function decodeITFDigitPair(runs, offset) {
    if (offset + 10 > runs.length) return null;
    const bars = [runs[offset].len, runs[offset + 2].len, runs[offset + 4].len, runs[offset + 6].len, runs[offset + 8].len];
    const spaces = [runs[offset + 1].len, runs[offset + 3].len, runs[offset + 5].len, runs[offset + 7].len, runs[offset + 9].len];

    const classify5 = (arr) => {
      const s = arr.slice().sort((a, b) => a - b);
      // 3 étroits (0..2), 2 larges (3..4)
      if (s[3] < s[2] * 1.42) return null;
      const th = (s[2] + s[3]) / 2;
      let pat = '';
      for (let i = 0; i < 5; i++) pat += arr[i] > th ? 'W' : 'N';
      return ITF_MAP.get(pat) || null;
    };

    const d1 = classify5(bars);
    const d2 = classify5(spaces);
    return d1 != null && d2 != null ? d1 + d2 : null;
  }

  function decodeITFFromRuns(runs) {
    // ITF-14 = 4 (start NNNN) + 7*10 (14 digits) + 3 (stop WNN) = 77 runs
    for (let start = 0; start <= runs.length - 37; start++) {
      if (!runs[start].isBar) continue;
      const s0 = runs[start].len;
      const s1 = runs[start + 1].len;
      const s2 = runs[start + 2].len;
      const s3 = runs[start + 3].len;
      const narrow = (s0 + s1 + s2 + s3) / 4;
      if (
        Math.abs(s0 / narrow - 1) > 0.45 ||
        Math.abs(s1 / narrow - 1) > 0.45 ||
        Math.abs(s2 / narrow - 1) > 0.45 ||
        Math.abs(s3 / narrow - 1) > 0.45
      ) {
        continue;
      }

      let pos = start + 4;
      let digits = '';
      while (pos + 3 <= runs.length) {
        // Vérifier stop pattern W-N-N (large bar, narrow space, narrow bar)
        if (
          runs[pos].len > narrow * 1.65 &&
          runs[pos + 1].len < narrow * 1.45 &&
          runs[pos + 2].len < narrow * 1.45 &&
          digits.length >= 6
        ) {
          if (digits.length === 14 && isValidITF14(digits)) {
            return { format: 'ITF_14', rawValue: digits, verified: true };
          }
          if (digits.length >= 8 && digits.length % 2 === 0 && digits.length <= 20) {
            return { format: 'ITF', rawValue: digits, verified: false };
          }
          break;
        }
        const pair = decodeITFDigitPair(runs, pos);
        if (!pair) break;
        digits += pair;
        pos += 10;
        if (digits.length > 20) break;
      }
    }
    return null;
  }

  function decodeRunsAllFormats(runs) {
    if (runs.length < 18) return null;
    const res128 = decodeCode128FromRuns(runs);
    if (res128) return res128;
    const resEAN13 = decodeEAN13FromRuns(runs);
    if (resEAN13) return resEAN13;
    const resEAN8 = decodeEAN8FromRuns(runs);
    if (resEAN8) return resEAN8;
    const resITF = decodeITFFromRuns(runs);
    if (resITF) return resITF;
    const res39 = decodeCode39FromRuns(runs);
    if (res39) return res39;
    return null;
  }

  function sampleDenoisedRow(data, width, height, yCenter, tiltPx, outFwd, outRev) {
    const yMax = height - 1;
    for (let x = 0; x < width; x++) {
      const yShift = tiltPx ? Math.round(((x / width) - 0.5) * tiltPx) : 0;
      const yc = Math.max(1, Math.min(yMax - 1, yCenter + yShift));
      const idx0 = ((yc - 1) * width + x) * 4;
      const idx1 = (yc * width + x) * 4;
      const idx2 = ((yc + 1) * width + x) * 4;
      // Moyenne verticale 3 lignes pondérée [1, 2, 1] / 4 pour éliminer le bruit capteur
      const l0 = 0.299 * data[idx0] + 0.587 * data[idx0 + 1] + 0.114 * data[idx0 + 2];
      const l1 = 0.299 * data[idx1] + 0.587 * data[idx1 + 1] + 0.114 * data[idx1 + 2];
      const l2 = 0.299 * data[idx2] + 0.587 * data[idx2 + 1] + 0.114 * data[idx2 + 2];
      const v = (l0 + l1 * 2 + l2) * 0.25;
      outFwd[x] = v;
      outRev[width - 1 - x] = v;
    }
  }

  function decodeFromImageData(imageData) {
    const { width, height, data } = imageData;
    if (width < 40 || height < 5) return null;

    // 15 scanlines horizontales denses + 4 scanlines légèrement inclinées (±5°)
    const scanSpecs = [
      { frac: 0.50, tilt: 0 },
      { frac: 0.45, tilt: 0 },
      { frac: 0.55, tilt: 0 },
      { frac: 0.40, tilt: 0 },
      { frac: 0.60, tilt: 0 },
      { frac: 0.34, tilt: 0 },
      { frac: 0.66, tilt: 0 },
      { frac: 0.50, tilt: Math.round(height * 0.14) },
      { frac: 0.50, tilt: -Math.round(height * 0.14) },
      { frac: 0.26, tilt: 0 },
      { frac: 0.74, tilt: 0 },
      { frac: 0.18, tilt: 0 },
      { frac: 0.82, tilt: 0 },
      { frac: 0.46, tilt: Math.round(height * 0.22) },
      { frac: 0.54, tilt: -Math.round(height * 0.22) }
    ];

    const luma = new Float32Array(width);
    const lumaRev = new Float32Array(width);
    const biases = ['normal', 'sharp'];

    for (const spec of scanSpecs) {
      const y = Math.floor(height * spec.frac);
      sampleDenoisedRow(data, width, height, y, spec.tilt, luma, lumaRev);

      for (const bias of biases) {
        for (const row of [luma, lumaRev]) {
          const runs = extractRunsFromScanline(row, bias);
          const found = decodeRunsAllFormats(runs);
          if (found) return found;
        }
      }
    }
    return null;
  }

  async function getNativeDetector() {
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
    if (getNativeDetector._cached !== undefined) return getNativeDetector._cached;
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      const wanted = [
        'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93',
        'itf', 'codabar', 'qr_code', 'data_matrix', 'aztec', 'pdf417'
      ].filter((f) => supported.includes(f));
      getNativeDetector._cached = wanted.length > 0 ? new window.BarcodeDetector({ formats: wanted }) : null;
    } catch (_) {
      getNativeDetector._cached = null;
    }
    return getNativeDetector._cached;
  }

  async function decodeSource(source, workCanvas, cropCenterBand) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const w = source.videoWidth || source.naturalWidth || source.width || 0;
    const h = source.videoHeight || source.naturalHeight || source.height || 0;

    // 1. Détecteur natif matériel (GPU / MLKit intégré Android WebView / Chrome)
    const nativeDetector = await getNativeDetector();
    if (nativeDetector) {
      try {
        const found = await nativeDetector.detect(source);
        if (found && found.length > 0) {
          // Privilégier le code le plus proche du centre du viseur si plusieurs codes sont visibles
          let best = found[0];
          if (found.length > 1 && w && h) {
            const cx = w / 2;
            const cy = h / 2;
            let bestDist = Infinity;
            for (const item of found) {
              if (!item.rawValue) continue;
              const bb = item.boundingBox;
              const dist = bb
                ? Math.hypot((bb.x + bb.width / 2) - cx, (bb.y + bb.height / 2) - cy)
                : 0;
              if (dist < bestDist) {
                bestDist = dist;
                best = item;
              }
            }
          }
          if (best && best.rawValue) {
            const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
            return {
              format: String(best.format || 'BARCODE').toUpperCase(),
              rawValue: best.rawValue.trim(),
              engine: 'native',
              verified: true,
              latencyMs: Math.max(1, Math.round(t1 - t0)),
              boundingBox: best.boundingBox
                ? {
                    x: best.boundingBox.x / (w || 1),
                    y: best.boundingBox.y / (h || 1),
                    width: best.boundingBox.width / (w || 1),
                    height: best.boundingBox.height / (h || 1)
                  }
                : null
            };
          }
        }
      } catch (_) {}
    }

    // 2. Décodeur optique 1D Haute Précision (secours + renfort sur ROI central)
    const canvas = workCanvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (!canvas || !w || !h) return null;

    const sy = cropCenterBand ? Math.floor(h * 0.20) : 0;
    const sh = cropCenterBand ? Math.floor(h * 0.60) : h;
    const targetW = Math.min(1080, w);
    const targetH = Math.max(48, Math.round((sh * targetW) / w));

    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, sy, w, sh, 0, 0, targetW, targetH);
    const res = decodeFromImageData(ctx.getImageData(0, 0, targetW, targetH));
    if (!res) return null;

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      ...res,
      engine: 'optical-hd',
      latencyMs: Math.max(1, Math.round(t1 - t0)),
      boundingBox: null
    };
  }

  // =========================================================================
  // CONTRÔLEUR CAMÉRA HIGH STANDARD VMS (LiveBarcodeScanner)
  // =========================================================================
  class LiveBarcodeScanner {
    constructor() {
      this.stream = null;
      this.videoEl = null;
      this.running = false;
      this.paused = false;
      this.isDecoding = false;
      this.rafId = null;
      this.lastTick = 0;
      this.torchOn = false;
      this.facingMode = 'environment';
      this.deviceId = null;
      this.devices = [];
      this.capabilities = { torch: false, zoom: null, focus: false };
      this.workCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

      // Vote de stabilité & anti-rebond VMS
      this._candidateCode = '';
      this._candidateCount = 0;
      this._candidateAt = 0;
      this._lastEmitCode = '';
      this._lastEmitAt = 0;

      // Télémétrie temps réel
      this._frameCount = 0;
      this._fpsSince = 0;
      this.telemetry = { fps: 0, latencyMs: 0, engine: '—' };
    }

    async start(videoEl, callbacks) {
      this.callbacks = callbacks || {};
      this.videoEl = videoEl;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Caméra non supportée sur ce navigateur.');
      }

      this._stopTracksOnly();

      const baseConstraints = this.deviceId
        ? { deviceId: { exact: this.deviceId } }
        : { facingMode: { ideal: this.facingMode } };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...baseConstraints, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
          audio: false
        });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...baseConstraints, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      }

      this.stream = stream;
      this.torchOn = false;
      this.running = true;
      this.paused = false;
      this.isDecoding = false;
      this._frameCount = 0;
      this._fpsSince = Date.now();

      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        this.videoEl.setAttribute('playsinline', 'true');
        this.videoEl.muted = true;
        await this.videoEl.play();
      }

      const track = stream.getVideoTracks()[0];
      this.capabilities = { torch: false, zoom: null, focus: false };
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities();
          this.capabilities.torch = Boolean(caps.torch);
          if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
            this.capabilities.zoom = {
              min: caps.zoom.min,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.2,
              current: caps.zoom.min
            };
          }
          const adv = [];
          if (caps.focusMode && caps.focusMode.includes('continuous')) {
            this.capabilities.focus = true;
            adv.push({ focusMode: 'continuous' });
          }
          if (caps.exposureMode && caps.exposureMode.includes('continuous')) {
            adv.push({ exposureMode: 'continuous' });
          }
          if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes('continuous')) {
            adv.push({ whiteBalanceMode: 'continuous' });
          }
          if (adv.length > 0) {
            track.applyConstraints({ advanced: adv }).catch(() => {});
          }
        } catch (_) {}
      }

      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        this.devices = all.filter((d) => d.kind === 'videoinput');
      } catch (_) {
        this.devices = [];
      }

      const nativeDet = await getNativeDetector();
      const engineLabel = nativeDet
        ? 'High Standard VMS · Hardware 1D/2D + Optique HD'
        : 'High Standard VMS · Moteur Optique HD (EAN-13/8, C128, ITF-14, C39)';

      this.telemetry.engine = nativeDet ? 'Hardware + Optical HD' : 'Optical HD';

      if (this.callbacks.onReady) {
        this.callbacks.onReady({ engineLabel, capabilities: this.capabilities, devices: this.devices });
      }

      this._scheduleLoop();
    }

    pauseDetection() {
      this.paused = true;
    }

    resumeDetection() {
      this.paused = false;
      this._candidateCode = '';
      this._candidateCount = 0;
    }

    resetCooldown() {
      this._lastEmitCode = '';
      this._lastEmitAt = 0;
      this._candidateCode = '';
      this._candidateCount = 0;
    }

    async triggerRefocus() {
      if (!this.stream) return false;
      const track = this.stream.getVideoTracks()[0];
      if (!track || typeof track.getCapabilities !== 'function') return false;
      try {
        const caps = track.getCapabilities();
        if (caps.focusMode && caps.focusMode.includes('single-shot')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
          setTimeout(() => {
            if (caps.focusMode.includes('continuous')) {
              track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
            }
          }, 450);
          return true;
        }
      } catch (_) {}
      return false;
    }

    _scheduleLoop() {
      if (!this.running) return;
      this.rafId = requestAnimationFrame((ts) => {
        if (!this.running) return;
        if (!this.paused && !this.isDecoding && ts - this.lastTick >= 85) {
          this.lastTick = ts;
          this._tickDecode();
        }
        this._scheduleLoop();
      });
    }

    async _tickDecode() {
      if (!this.running || this.paused || !this.videoEl || this.videoEl.readyState < 2) return;
      this.isDecoding = true;
      try {
        const res = await decodeSource(this.videoEl, this.workCanvas, true);
        this._frameCount++;
        const now = Date.now();
        if (now - this._fpsSince >= 1000) {
          this.telemetry.fps = Math.round((this._frameCount * 1000) / Math.max(1, now - this._fpsSince));
          this._frameCount = 0;
          this._fpsSince = now;
          if (this.callbacks.onTelemetry) {
            this.callbacks.onTelemetry({ ...this.telemetry });
          }
        }

        if (res && res.rawValue && this.running && !this.paused) {
          if (res.engine !== 'native' && !res.verified) return;
          this.telemetry.latencyMs = res.latencyMs || 0;
          // Consensus anti-erreur : 2 trames identiques en natif, 3 trames identiques en optique JS
          const requiredVotes = res.engine === 'native' ? 2 : 3;
          if (res.rawValue === this._candidateCode && now - this._candidateAt < 850) {
            this._candidateCount++;
          } else {
            this._candidateCode = res.rawValue;
            this._candidateCount = 1;
          }
          this._candidateAt = now;

          if (this._candidateCount >= requiredVotes) {
            const isSameRecent = res.rawValue === this._lastEmitCode && now - this._lastEmitAt < 2200;
            if (!isSameRecent) {
              this._lastEmitCode = res.rawValue;
              this._lastEmitAt = now;
              this._candidateCount = 0;
              if (this.callbacks.onDetect) {
                this.callbacks.onDetect(res);
              }
            }
          }
        }
      } catch (_) {
        // Ignorer une trame isolée invalide sans interrompre le flux caméra
      } finally {
        this.isDecoding = false;
      }
    }

    async toggleTorch() {
      if (!this.stream || !this.capabilities.torch) return false;
      const track = this.stream.getVideoTracks()[0];
      if (!track) return false;
      this.torchOn = !this.torchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: this.torchOn }] });
      } catch (_) {
        this.torchOn = false;
      }
      return this.torchOn;
    }

    async setZoom(level) {
      if (!this.stream || !this.capabilities.zoom) return;
      const track = this.stream.getVideoTracks()[0];
      if (!track) return;
      const clamped = Math.max(this.capabilities.zoom.min, Math.min(this.capabilities.zoom.max, Number(level)));
      try {
        await track.applyConstraints({ advanced: [{ zoom: clamped }] });
        this.capabilities.zoom.current = clamped;
      } catch (_) {}
    }

    async switchCamera() {
      if (this.devices.length >= 2) {
        const currentTrack = this.stream && this.stream.getVideoTracks()[0];
        const curId = currentTrack && currentTrack.getSettings ? currentTrack.getSettings().deviceId : this.deviceId;
        const idx = this.devices.findIndex((d) => d.deviceId === curId);
        const next = this.devices[(idx + 1) % this.devices.length];
        this.deviceId = next.deviceId;
      } else {
        this.deviceId = null;
        this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
      }
      if (this.running && this.videoEl) {
        await this.start(this.videoEl, this.callbacks);
      }
    }

    _stopTracksOnly() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
      }
    }

    stop() {
      this.running = false;
      this.paused = false;
      this.isDecoding = false;
      this.torchOn = false;
      this._stopTracksOnly();
      if (this.videoEl) {
        this.videoEl.srcObject = null;
      }
    }
  }

  const BarcodeEngine = {
    CODE128_PATTERNS,
    computeGS1CheckDigit,
    computeEAN13CheckDigit,
    isValidEAN13,
    computeEAN8CheckDigit,
    isValidEAN8,
    isValidUPCA,
    isValidITF14,
    generateEAN13,
    normalizeScannedCode,
    encodeCode128B,
    encodeEAN13,
    renderBarcodeSVG,
    extractRunsFromScanline,
    decodeCode128FromRuns,
    decodeEAN13FromRuns,
    decodeEAN8FromRuns,
    decodeCode39FromRuns,
    decodeITFFromRuns,
    decodeFromImageData,
    decodeSource,
    LiveBarcodeScanner
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BarcodeEngine;
  }
  global.BarcodeEngine = BarcodeEngine;
})(typeof window !== 'undefined' ? window : globalThis);
