const test = require('node:test');
const assert = require('node:assert');
const { LAYOUTS, FRAMES, layout } = require('../public/print.js');

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const n of [1, 3, 4, 6]) for (const f of FRAMES) {
  test(`${n}-shot ${f.id}: slots fit the canvas, leave the margins and never overlap`, () => {
    const L = layout(n, f);
    assert.strictEqual(L.slots.length, n);
    assert.strictEqual(L.cells.length, n === 6 ? 9 : n);
    L.slots.forEach(s => {
      assert.ok(s.x >= f.pad.l * L.U && s.y >= f.pad.t * L.U);
      assert.ok(s.x + s.w <= L.W - f.pad.r * L.U && s.y + s.h <= L.H - f.pad.b * L.U);
      assert.strictEqual(s.h, Math.round(LAYOUTS[n].sw * LAYOUTS[n].ar));
    });
    L.cells.forEach((a, i) => L.cells.slice(i + 1).forEach(b => assert.ok(!overlap(a, b))));
  });
}

test('3 shots are a tall strip', () => { const L = layout(3, FRAMES[0]); assert.ok(L.H > 2 * L.W && new Set(L.slots.map(s => s.x)).size === 1); });
test('4 shots are a 2x2 grid', () => { const [a, b, c] = layout(4, FRAMES[0]).slots; assert.ok(a.y === b.y && a.x === c.x && b.x > a.x && c.y > a.y); });
test('6 shots sit in a 3x3 grid with one theme tile per row and column', () => {
  const L = layout(6, FRAMES[0]), xs = new Set(L.deco.map(d => d.x)), ys = new Set(L.deco.map(d => d.y));
  assert.strictEqual(L.deco.length, 3); assert.strictEqual(xs.size, 3); assert.strictEqual(ys.size, 3);
});
