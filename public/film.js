// Analog disposable-camera looks. Each layer is baked into the saved photo exactly as the live preview shows it:
// css    colour chain on <video>; matrix() bakes it (canvas ctx.filter is missing on older iOS)
// lift   faded film blacks: a colour screened over the image (preview: a div with mix-blend-mode: screen)
// leak   light leak: a warm glow screened in from an edge, at x/y (0..1) of the frame
// grain, vignette: film grain strength and corner darkening
const FILMS = [
  { id: 'daylight', name: 'Daylight 400', css: 'sepia(0.18) saturate(1.3) contrast(0.95) brightness(1.05)', lift: [26, 16, 0],
    leak: { x: 1, y: 0, rgb: '255 110 30', a: 0.35 }, grain: 24, vignette: 0.45 },
  { id: 'flash', name: 'Night flash', css: 'brightness(1.15) contrast(1.25) saturate(1.1) hue-rotate(-4deg)', lift: [6, 8, 18],
    leak: null, grain: 20, vignette: 0.7 },
  { id: 'expired', name: 'Expired', css: 'sepia(0.3) saturate(0.9) hue-rotate(-12deg) contrast(0.85) brightness(1.08)', lift: [38, 18, 30],
    leak: { x: 0, y: 1, rgb: '255 50 60', a: 0.45 }, grain: 32, vignette: 0.5 },
  { id: 'cool', name: 'Cool 400', css: 'saturate(1.1) hue-rotate(-8deg) contrast(1.02) brightness(1.02)', lift: [0, 22, 18],
    leak: { x: 0, y: 0, rgb: '255 170 60', a: 0.25 }, grain: 24, vignette: 0.45 },
  { id: 'bw', name: 'B&W 400', css: 'grayscale(1) contrast(1.2) brightness(1.04)', lift: [20, 20, 20],
    leak: null, grain: 34, vignette: 0.5 },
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

// Bake colour, lift and grain into RGBA pixels in place (Uint8ClampedArray clamps for us)
function develop(data, film, rand = Math.random) {
  const M = matrix(film.css), g = film.grain, L = film.lift || [0, 0, 0];
  const screen = (v, l) => { v = Math.min(255, Math.max(0, v)); return v + l * (1 - v / 255); };   // CSS mix-blend-mode: screen
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], gr = data[i + 1], b = data[i + 2], n = g ? (rand() - 0.5) * g : 0;
    data[i] = screen(M[0][0] * r + M[0][1] * gr + M[0][2] * b + M[0][3] * 255, L[0]) + n;
    data[i + 1] = screen(M[1][0] * r + M[1][1] * gr + M[1][2] * b + M[1][3] * 255, L[1]) + n;
    data[i + 2] = screen(M[2][0] * r + M[2][1] * gr + M[2][2] * b + M[2][3] * 255, L[2]) + n;
  }
}

// Light leak as a CSS gradient (preview) and its radius in px (bake): a circle reaching the farthest corner, fading by 60%
const leakCss = k => k ? `radial-gradient(circle farthest-corner at ${k.x * 100}% ${k.y * 100}%, rgb(${k.rgb} / ${k.a}), transparent 60%)` : '';
const leakRadius = (k, W, H) => Math.hypot(Math.max(k.x, 1 - k.x) * W, Math.max(k.y, 1 - k.y) * H);

// Orange date stamp, the way disposable cameras print it: '26 12 16
const stampText = (d = new Date()) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`;

if (typeof module !== 'undefined') module.exports = { FILMS, matrix, develop, stampText, leakCss, leakRadius };
