const test = require('node:test');
const assert = require('node:assert');
const QR = require('../public/qr.js');

// Decoding was checked in Chrome's BarcodeDetector; here we guard the structure a scanner relies on.
test('a URL gives a square code with three finder patterns', () => {
  const M = QR.matrix('https://dispomaxp.vercel.app'), n = M.length;
  assert.strictEqual(n, 29);   // version 3
  const finder = (x0, y0) => { for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const d = Math.max(Math.abs(x - 3), Math.abs(y - 3));
    assert.strictEqual(M[y0 + y][x0 + x], d !== 2, `finder at ${x0},${y0}`);
  } };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
});

test('both copies of the format information agree', () => {
  const M = QR.matrix('https://192.168.1.23:3443/'), n = M.length;
  // bit i of copy 1 (around the top-left finder) and copy 2 (split by the other two finders), per the spec layout
  const one = i => i <= 5 ? M[i][8] : i === 6 ? M[7][8] : i === 7 ? M[8][8] : i === 8 ? M[8][7] : M[8][14 - i];
  const two = i => i < 8 ? M[8][n - 1 - i] : M[n - 15 + i][8];
  for (let i = 0; i < 15; i++) assert.strictEqual(one(i), two(i), `format bit ${i}`);
  assert.strictEqual(M[n - 8][8], true);   // the always-dark module
});

test('svg output fits the matrix plus quiet zone', () => {
  const s = QR.svg('hello', { quiet: 4 });
  assert.match(s, /viewBox="0 0 29 29"/);   // version 1 = 21 modules + 2 x 4
});
