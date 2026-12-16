// Disposable-camera film looks. `css` styles the live preview on <video>;
// matrix() bakes the exact same CSS filter chain into the saved photo (canvas ctx.filter is missing on older iOS).
const FILMS = [
  { id: 'sunny', name: 'Sunny 200', css: 'sepia(0.25) saturate(1.35) contrast(1.08) brightness(1.04)', grain: 14, vignette: 0.4 },
  { id: 'green', name: 'Green 400', css: 'saturate(1.15) hue-rotate(-10deg) contrast(1.12) brightness(1.02)', grain: 16, vignette: 0.4 },
  { id: 'flash', name: 'Flash', css: 'brightness(1.18) contrast(1.3) saturate(1.15)', grain: 12, vignette: 0.55 },
  { id: 'mono', name: 'Mono 400', css: 'grayscale(1) contrast(1.35) brightness(1.05)', grain: 20, vignette: 0.45 },
  { id: 'plain', name: 'Plain', css: 'none', grain: 0, vignette: 0 },
];

const I = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];

// 3x4 affine colour matrices from the Filter Effects spec, in 0..1 colour space
function op(name, a) {
  const k = 1 - Math.min(a, 1);
  switch (name) {
    case 'grayscale': return [
      [0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0],
      [0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0],
      [0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k, 0]];
    case 'sepia': return [
      [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0],
      [0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0],
      [0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0]];
    case 'saturate': return [
      [0.213 + 0.787 * a, 0.715 - 0.715 * a, 0.072 - 0.072 * a, 0],
      [0.213 - 0.213 * a, 0.715 + 0.285 * a, 0.072 - 0.072 * a, 0],
      [0.213 - 0.213 * a, 0.715 - 0.715 * a, 0.072 + 0.928 * a, 0]];
    case 'hue-rotate': {
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
      return [
        [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0],
        [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0],
        [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0]];
    }
    case 'brightness': return [[a, 0, 0, 0], [0, a, 0, 0], [0, 0, a, 0]];
    case 'contrast': return [[a, 0, 0, 0.5 - 0.5 * a], [0, a, 0, 0.5 - 0.5 * a], [0, 0, a, 0.5 - 0.5 * a]];
    default: return I;
  }
}

// A after B, both affine
const mul = (A, B) => A.map(r => [0, 1, 2, 3].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j] + (j === 3 ? r[3] : 0)));

function matrix(css) {
  return [...css.matchAll(/([a-z-]+)\(([-\d.]+)(?:deg)?\)/g)].reduce((M, m) => mul(op(m[1], +m[2]), M), I);
}

// Bake a film into RGBA pixels in place (Uint8ClampedArray clamps for us)
function develop(data, film, rand = Math.random) {
  const M = matrix(film.css), g = film.grain;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], gr = data[i + 1], b = data[i + 2], n = g ? (rand() - 0.5) * g : 0;
    data[i] = M[0][0] * r + M[0][1] * gr + M[0][2] * b + M[0][3] * 255 + n;
    data[i + 1] = M[1][0] * r + M[1][1] * gr + M[1][2] * b + M[1][3] * 255 + n;
    data[i + 2] = M[2][0] * r + M[2][1] * gr + M[2][2] * b + M[2][3] * 255 + n;
  }
}

// Orange date stamp, the way disposable cameras print it: '26 12 16
const stampText = (d = new Date()) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`;

if (typeof module !== 'undefined') module.exports = { FILMS, matrix, develop, stampText };
