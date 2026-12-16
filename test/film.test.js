const test = require('node:test');
const assert = require('node:assert');
const { FILMS, matrix, develop, stampText, leakRadius } = require('../public/film.js');

const px = (rgb, css, grain = 0) => { const d = new Uint8ClampedArray([...rgb, 255]); develop(d, { css, grain }); return [...d.slice(0, 3)]; };

test('plain film leaves pixels alone', () => assert.deepStrictEqual(px([12, 200, 99], 'none'), [12, 200, 99]));
test('grayscale(1) makes channels equal with Rec.709 weights', () => assert.deepStrictEqual(px([255, 0, 0], 'grayscale(1)'), [54, 54, 54]));
test('brightness and contrast follow the CSS spec', () => {
  assert.deepStrictEqual(px([100, 100, 100], 'brightness(1.5)'), [150, 150, 150]);
  assert.deepStrictEqual(px([255, 0, 128], 'contrast(2)'), [255, 0, 128]);   // 128 stays near mid grey, ends clamp
});
test('filters chain left to right like CSS', () => {
  // brightness then contrast differs from contrast then brightness
  assert.notDeepStrictEqual(matrix('brightness(1.2) contrast(1.5)'), matrix('contrast(1.5) brightness(1.2)'));
});
test('hue-rotate(0deg) is identity', () => assert.deepStrictEqual(px([30, 60, 90], 'hue-rotate(0deg)'), [30, 60, 90]));
test('every film has a working chain', () => FILMS.forEach(f => assert.strictEqual(px([128, 128, 128], f.css).length, 3)));
test('date stamp format', () => assert.strictEqual(stampText(new Date(2026, 11, 6)), "'26 12 06"));
test('lift screens a colour over the image like mix-blend-mode: screen', () => {
  const d = new Uint8ClampedArray([0, 255, 128, 255]); develop(d, { css: 'none', grain: 0, lift: [40, 40, 40] });
  assert.deepStrictEqual([...d.slice(0, 3)], [40, 255, 148]);   // black lifts to the colour, white stays white
});
test('leak radius reaches the farthest corner', () => assert.strictEqual(leakRadius({ x: 1, y: 0 }, 300, 400), 500));
