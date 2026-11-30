'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Barcode = require('../www/js/barcode.js');

function bitsToImageData(bits, modulePx, height) {
  const quiet = 12 * modulePx;
  const width = quiet * 2 + bits.length * modulePx;
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const x0 = quiet + i * modulePx;
      for (let y = 0; y < height; y++) {
        for (let dx = 0; dx < modulePx; dx++) {
          const idx = (y * width + x0 + dx) * 4;
          data[idx] = 15;
          data[idx + 1] = 23;
          data[idx + 2] = 42;
          data[idx + 3] = 255;
        }
      }
    }
  }
  return { width, height, data };
}

function runsToImageData(runs, modulePx, height) {
  let bits = '';
  for (let i = 0; i < runs.length; i++) {
    bits += (i % 2 === 0 ? '1' : '0').repeat(runs[i]);
  }
  return bitsToImageData(bits, modulePx, height);
}

test('EAN-13 generation, validation, encoding, and optical decoding', () => {
  const ean = Barcode.generateEAN13('376024');
  assert.equal(ean.length, 13);
  assert.equal(Barcode.isValidEAN13(ean), true);
  assert.equal(Barcode.isValidEAN13(ean.slice(0, 12) + ((Number(ean[12]) + 1) % 10)), false);

  const enc = Barcode.encodeEAN13(ean);
  assert.ok(enc);
  const img = bitsToImageData(enc.bits, 4, 40);
  const decoded = Barcode.decodeFromImageData(img);
  assert.ok(decoded, 'EAN-13 should decode optically');
  assert.equal(decoded.format, 'EAN_13');
  assert.equal(decoded.rawValue, ean);
  assert.equal(decoded.verified, true);
});

test('Code 128B encoding and optical decoding', () => {
  const enc = Barcode.encodeCode128B('CTN-2026-0042');
  assert.ok(enc);
  const img = runsToImageData(enc.runs, 3, 36);
  const decoded = Barcode.decodeFromImageData(img);
  assert.ok(decoded, 'Code 128B should decode optically');
  assert.equal(decoded.format, 'CODE_128');
  assert.equal(decoded.rawValue, 'CTN-2026-0042');
  assert.equal(decoded.verified, true);
});

test('EAN-8 check digit validation and optical decoding', () => {
  const check = Barcode.computeEAN8CheckDigit('9638507');
  assert.equal(check, 4);
  assert.equal(Barcode.isValidEAN8('96385074'), true);
  assert.equal(Barcode.isValidEAN8('96385075'), false);

  // Build synthetic EAN-8 bitstring for 96385074
  const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
  const code = '96385074';
  const bits = '101' + L[9] + L[6] + L[3] + L[8] + '01010' + R[5] + R[0] + R[7] + R[4] + '101';
  const img = bitsToImageData(bits, 4, 36);
  const decoded = Barcode.decodeFromImageData(img);
  assert.ok(decoded, 'EAN-8 should decode optically');
  assert.equal(decoded.format, 'EAN_8');
  assert.equal(decoded.rawValue, code);
});

test('ITF-14 validation and optical decoding', () => {
  const digits13 = '1376024123456';
  const check = Barcode.computeGS1CheckDigit(digits13);
  const itf14 = digits13 + String(check);
  assert.equal(Barcode.isValidITF14(itf14), true);

  const ITF = ['NNWWN','WNNNW','NWNNW','WWNNN','NNWNW','WNWNN','NWWNN','NNNWW','WNNWN','NWNWN'];
  const runs = [1, 1, 1, 1]; // start NNNN
  for (let i = 0; i < itf14.length; i += 2) {
    const p1 = ITF[Number(itf14[i])];
    const p2 = ITF[Number(itf14[i + 1])];
    for (let k = 0; k < 5; k++) {
      runs.push(p1[k] === 'W' ? 3 : 1);
      runs.push(p2[k] === 'W' ? 3 : 1);
    }
  }
  runs.push(3, 1, 1); // stop WNN
  const img = runsToImageData(runs, 3, 36);
  const decoded = Barcode.decodeFromImageData(img);
  assert.ok(decoded, 'ITF-14 should decode optically');
  assert.equal(decoded.format, 'ITF_14');
  assert.equal(decoded.rawValue, itf14);
  assert.equal(decoded.verified, true);
});

test('GS1-128 & UPC-A normalization extracts GTIN, EAN-13, lot and expiry', () => {
  const ean = Barcode.generateEAN13('376024');
  const gtin14 = '0' + ean;
  const norm = Barcode.normalizeScannedCode(`(01)${gtin14}(17)270815(10)LOT99\r\n`);
  assert.equal(norm.normalized, ean);
  assert.ok(norm.gs1);
  assert.equal(norm.gs1.lotNumber, 'LOT99');
  assert.equal(norm.gs1.expiryDate, '2027-08-15');
  assert.ok(norm.candidates.includes(ean));

  // UPC-A 12 digits <-> EAN-13 with leading 0
  const upc11 = '03600029145';
  const upc12 = upc11 + String(Barcode.computeGS1CheckDigit(upc11));
  const normUpc = Barcode.normalizeScannedCode(upc12);
  assert.ok(normUpc.candidates.includes('0' + upc12));
});
