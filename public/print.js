// Photobooth prints: 1, 4 or 6 shots laid into one of five pixel frames, drawn on a canvas.
// layout() is pure (tested in node); renderPrint() needs a browser canvas, the fonts and the mascot image.
// Every frame carries the event's theme, "Out of Character", as its headline.
const THEME = 'Out of Character';

// Cell width in px, photo aspect (height / width), and which grid cells are theme tiles instead of photos
const LAYOUTS = {
  1: { cols: 1, rows: 1, sw: 1000, ar: 5 / 4, deco: [] },
  3: { cols: 1, rows: 3, sw: 600, ar: 1, deco: [] },              // the classic photobooth strip
  4: { cols: 2, rows: 2, sw: 520, ar: 5 / 4, deco: [] },
  6: { cols: 3, rows: 3, sw: 400, ar: 5 / 4, deco: [1, 5, 6] },   // 6 shots + OUT / OF / CHARACTER, one tile per row and column
};

// Margins in pixel units (U). Wide sides leave room for the pixel icons; the bottom holds the title
const FRAMES = [
  { id: 'strip', name: 'Booth strip', pad: { t: 9, r: 4, b: 14, l: 4, gap: 2 } },     // sheet music staff across the top
  { id: 'film', name: '35mm film', pad: { t: 6, r: 6, b: 10, l: 6, gap: 3 } },        // plain film, nothing added
  { id: 'window', name: 'Y2K window', pad: { t: 10, r: 6, b: 9, l: 13, gap: 2 } },    // desktop icons left, scrollbar right
  { id: 'arcade', name: 'Arcade night', pad: { t: 11, r: 8, b: 11, l: 8, gap: 3 } },  // score line and a scattered starfield
  { id: 'maxplus', name: 'Red label', pad: { t: 6, r: 8, b: 17, l: 8, gap: 3 } },    // audio level meters down both sides
];

// U scales with the photo area, so titles and icons look the same size on every print
function layout(n, frame) {
  const L = LAYOUTS[n], p = frame.pad, U = Math.round(L.cols * L.sw / 65), sh = Math.round(L.sw * L.ar);
  const W = (p.l + p.r) * U + L.cols * L.sw + (L.cols - 1) * p.gap * U;
  const H = (p.t + p.b) * U + L.rows * sh + (L.rows - 1) * p.gap * U;
  const cells = [];
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++)
    cells.push({ x: p.l * U + c * (L.sw + p.gap * U), y: p.t * U + r * (sh + p.gap * U), w: L.sw, h: sh });
  return { W, H, U, cells, slots: cells.filter((_, i) => !L.deco.includes(i)), deco: cells.filter((_, i) => L.deco.includes(i)) };
}

/* ---------- drawing (browser only) ---------- */
const C = { navy: '#142048', silver: '#dfe2ec', hi: '#ffffff', lo: '#9aa1b8', aqua: '#1f8fff', gel: '#d42234', gelHi: '#ff6f7d', gelLo: '#8a0f1b',
  pink: '#ff5fae', night: '#0b1330', lcd: '#8ff0ff', film: '#1a1f33', cream: '#fff4e6', flash: '#ffcf3a', stamp: '#ff8a1f' };

// photo cropped like object-fit: cover
function cover(ctx, img, s) {
  const k = Math.max(s.w / img.naturalWidth, s.h / img.naturalHeight), w = s.w / k, h = s.h / k;
  ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, s.x, s.y, s.w, s.h);
}
// a pixel outline with the corners knocked out, like the UI's notched bezels
function notch(ctx, x, y, w, h, t, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y - t, w, t); ctx.fillRect(x, y + h, w, t); ctx.fillRect(x - t, y, t, h); ctx.fillRect(x + w, y, t, h);
}
function bevel(ctx, x, y, w, h, t, light, dark) {   // raised edge: light top/left, dark bottom/right
  ctx.fillStyle = light; ctx.fillRect(x, y, w, t); ctx.fillRect(x, y, t, h);
  ctx.fillStyle = dark; ctx.fillRect(x, y + h - t, w, t); ctx.fillRect(x + w - t, y, t, h);
}
function sparkle(ctx, x, y, u, color) {             // the 7x7 pixel star used across the UI
  ctx.fillStyle = color;
  [[3, 0, 1, 2], [3, 5, 1, 2], [0, 3, 2, 1], [5, 3, 2, 1], [2, 2, 3, 3]].forEach(([a, b, w, h]) => ctx.fillRect(x + a * u, y + b * u, w * u, h * u));
}
function text(ctx, str, x, y, size, color, { font = 'Pixelify Sans', weight = 700, align = 'left', base = 'alphabetic' } = {}) {
  ctx.font = `${weight} ${size}px "${font}"`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(str, x, y);
}
function chromeText(ctx, str, x, y, size, U, align = 'center') {   // banded chrome lettering with a hard navy shadow
  text(ctx, str, x + U / 2, y + U / 2, size, C.navy, { align });
  const g = ctx.createLinearGradient(0, y - size * 0.8, 0, y);
  [[0, '#ffffff'], [0.45, '#ffffff'], [0.45, '#bfe9ff'], [0.6, '#bfe9ff'], [0.6, '#7fc6ff'], [1, '#1f8fff']].forEach(([o, c]) => g.addColorStop(o, c));
  text(ctx, str, x, y, size, g, { align });
}
function sprite(ctx, img, x, y, h) {
  if (!img?.naturalWidth) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, h * img.naturalWidth / img.naturalHeight, h);
  ctx.imageSmoothingEnabled = true;
}
// Pixel icons: theme tiles (mask, ?! bubble), music (notes, cassette, headphones), IT (floppy, cursor, CRT), and charms.
// One character per pixel; T takes the tint passed in.
const PAL = { K: '#0b1330', W: '#ffffff', C: '#8ff0ff', N: '#f4a27c', M: '#5a3a22', R: '#ff3b5c', Y: '#ffcf3a', P: '#ff5fae' };
const ICONS = {
  mask: ['..KKKKKK..', '.KWWWWWWK.', 'KWWWWWWWWK', 'KWKKWWKKWK', 'KWKKWWKKWK', 'KWWWWWWWWK', 'KWKWWWWKWK', 'KWWKKKKWWK', '.KWWWWWWK.', '..KKKKKK..'],
  disguise: ['KKKKKKKKKKKK', 'KCCCKKKKCCCK', 'KCCCK..KCCCK', '.KKK.NN.KKK.', '.....NN.....', '....NNNN....', '..MMMMMMMM..', '.MMM.MM.MMM.'],
  bubble: ['.KKKKKKKKKK.', 'KWWWWWWWWWWK', 'KWWPWWWPPWWK', 'KWWPWWWWPWWK', 'KWWPWWWPWWWK', 'KWWWWWWWWWWK', 'KWWPWWWPWWWK', '.KKKKKKKKKK.', '..KK........', '..K.........'],
  heart: ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'],
  bolt: ['...YYY', '..YYY.', '.YYY..', 'YYYYYY', '..YYY.', '.YYY..', '.YY...', 'YY....', 'Y.....'],
  ghost: ['..KKKK..', '.KWWWWK.', 'KWWWWWWK', 'KWKWWKWK', 'KWWWWWWK', 'KWWWWWWK', 'KWWWWWWK', 'KWKWWKWK', '.K.KK.K.'],
  star: ['...T...', '...T...', '..TTT..', 'TTTTTTT', '..TTT..', '...T...', '...T...'],
  note: ['..TTTTTT', '..TTTTTT', '..T....T', '..T....T', '..T....T', 'TTT..TTT', 'TTT..TTT'],
  cassette: ['KKKKKKKKKKKK', 'KTTTTTTTTTTK', 'KTKKKKKKKKTK', 'KTKWKTTKWKTK', 'KTKKKKKKKKTK', 'KTTTTTTTTTTK', 'KTTKKKKKKTTK', 'KKKKKKKKKKKK'],
  headphones: ['..KKKKKK..', '.KTTTTTTK.', 'KTK....KTK', 'KTK....KTK', 'KTK....KTK', 'KKKK..KKKK', 'KTTK..KTTK', 'KTTK..KTTK', 'KKKK..KKKK'],
  floppy: ['KKKKKKKKK', 'KTKWWWKTK', 'KTKWWKKTK', 'KTKWWWKTK', 'KTTTTTTTK', 'KTWWWWWTK', 'KTWKKKWTK', 'KTWWWWWTK', 'KKKKKKKKK'],
  cursor: ['K......', 'KK.....', 'KWK....', 'KWWK...', 'KWWWK..', 'KWWWWK.', 'KWWWWWK', 'KWWKKKK', 'KWK....', 'KK.....'],
  monitor: ['KKKKKKKKKK', 'KWWWWWWWWK', 'KWTTTTTTWK', 'KWTKTTTTWK', 'KWTTTTTTWK', 'KWWWWWWWWK', 'KKKKKKKKKK', '...KKKK...', '.KKKKKKKK.'],
};
function icon(ctx, name, x, y, px, tint) {
  ICONS[name].forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    ctx.fillStyle = ch === 'T' ? tint : PAL[ch];
    ctx.fillRect(Math.round(x + i * px), Math.round(y + j * px), Math.ceil(px), Math.ceil(px));
  }));
}
const iconSize = (name, px) => ({ w: ICONS[name][0].length * px, h: ICONS[name].length * px });

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // same scatter on every print

const DRAW = {
  strip(ctx, { W, H, U, slots }, a) {
    ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
    slots.forEach(s => notch(ctx, s.x, s.y, s.w, s.h, U / 2, C.navy));
    const fy = H - 14 * U;
    text(ctx, THEME, W / 2 + U / 2, fy + 6 * U + U / 2, Math.round(4 * U), C.pink, { align: 'center' });
    text(ctx, THEME, W / 2, fy + 6 * U, Math.round(4 * U), C.navy, { align: 'center' });
    text(ctx, 'DISPOSABLE CAMERA', W / 2, fy + 9.2 * U, Math.round(1.6 * U), C.navy, { font: 'Silkscreen', weight: 400, align: 'center' });
    text(ctx, a.stamp, W / 2, fy + 11.8 * U, Math.round(1.8 * U), C.stamp, { font: 'Silkscreen', weight: 400, align: 'center' });
    sprite(ctx, a.mascot, W - 16 * U, fy + 2.5 * U, 9 * U);
  },
  film(ctx, { W, H, U, slots }, a) {
    ctx.fillStyle = C.film; ctx.fillRect(0, 0, W, H);
    for (let y = U; y < H - U; y += 3 * U) {          // sprocket holes down both edges
      ctx.fillStyle = 'rgb(255 244 230 / .85)';
      ctx.fillRect(1.5 * U, y, 2 * U, 1.5 * U); ctx.fillRect(W - 3.5 * U, y, 2 * U, 1.5 * U);
    }
    slots.forEach((s, i) => text(ctx, `${12 + i}A`, s.x, s.y - U, Math.round(1.4 * U), C.stamp, { font: 'Silkscreen', weight: 400 }));
    text(ctx, 'DISPOSABLE 400', W - 6 * U, 4.6 * U, Math.round(1.4 * U), C.stamp, { font: 'Silkscreen', weight: 400, align: 'right' });
    const fy = H - 10 * U;
    text(ctx, THEME.toUpperCase(), 6 * U, fy + 5 * U, Math.round(2.4 * U), C.cream, { font: 'Silkscreen', weight: 400 });
    text(ctx, a.stamp, W - 6 * U, fy + 5 * U, Math.round(2 * U), C.stamp, { font: 'Silkscreen', weight: 400, align: 'right' });
    sprite(ctx, a.mascot, W / 2 - 3.5 * U, fy + 1.5 * U, 7 * U);
  },
  window(ctx, { W, H, U, slots }, a) {
    ctx.fillStyle = C.silver; ctx.fillRect(0, 0, W, H);
    bevel(ctx, 0, 0, W, H, U / 2, C.hi, C.lo);
    ctx.fillStyle = C.navy; ctx.fillRect(U, U, W - 2 * U, 6 * U);              // title bar
    ctx.fillStyle = '#2a46b8'; ctx.fillRect(U, U, W - 2 * U, U);
    text(ctx, 'out_of_character.exe', 2.5 * U, 5.3 * U, Math.round(3 * U), C.cream);
    sprite(ctx, a.mascot, W - 23 * U, 1.5 * U, 5 * U);   // the mascot rides in the title bar
    ['×', '□', '_'].forEach((g, i) => {                                         // close / max / min keys
      const x = W - (3 + i * 4.5) * U - 3 * U, y = 2 * U;
      ctx.fillStyle = C.silver; ctx.fillRect(x, y, 3.5 * U, 4 * U); bevel(ctx, x, y, 3.5 * U, 4 * U, U / 2, C.hi, C.lo);
      text(ctx, g, x + 1.75 * U, y + 3.1 * U, Math.round(2.6 * U), C.navy, { align: 'center' });
    });
    slots.forEach(s => bevel(ctx, s.x - U / 2, s.y - U / 2, s.w + U, s.h + U, U / 2, C.lo, C.hi));   // sunken panes
    const fy = H - 8 * U;
    ctx.fillStyle = '#c4c9d8'; ctx.fillRect(U, fy + 2 * U, W - 2 * U, 5 * U);    // status bar
    bevel(ctx, U, fy + 2 * U, W - 2 * U, 5 * U, U / 2, C.lo, C.hi);
    text(ctx, `${a.shots} ${a.shots > 1 ? 'shots' : 'shot'} · ${a.stamp}`, 2.5 * U, fy + 5.6 * U, Math.round(1.8 * U), C.navy, { font: 'Silkscreen', weight: 400 });
    text(ctx, 'Disposable Camera', W - 2.5 * U, fy + 5.6 * U, Math.round(2.2 * U), C.navy, { align: 'right' });
  },
  arcade(ctx, { W, H, U, slots }, a) {
    ctx.fillStyle = C.night; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgb(255 255 255 / .04)';                                     // checker dither
    for (let y = 0; y < H; y += U) for (let x = (y / U) % 2 ? U : 0; x < W; x += 2 * U) ctx.fillRect(x, y, U, U);
    slots.forEach(s => notch(ctx, s.x, s.y, s.w, s.h, U / 2, C.lcd));
    chromeText(ctx, THEME, W / 2, 7.5 * U, Math.round(4.6 * U), U);
    const fy = H - 11 * U;
    text(ctx, '1UP · DISPOSABLE CAMERA', 4 * U, fy + 6 * U, Math.round(1.8 * U), C.flash, { font: 'Silkscreen', weight: 400 });
    text(ctx, a.stamp, 4 * U, fy + 9 * U, Math.round(1.8 * U), C.lcd, { font: 'Silkscreen', weight: 400 });
    sprite(ctx, a.mascot, W - 12 * U, fy + 2 * U, 8 * U);
  },
  maxplus(ctx, { W, H, U, slots }, a) {
    ctx.fillStyle = C.gel; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.gelHi; ctx.fillRect(0, 0, W, U);
    ctx.fillStyle = C.gelLo; ctx.fillRect(0, H - U, W, U);
    slots.forEach(s => notch(ctx, s.x, s.y, s.w, s.h, U, '#ffffff'));
    const fy = H - 17 * U;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(4 * U, fy + 3 * U, W - 8 * U, 11 * U);   // white label plate
    notch(ctx, 4 * U, fy + 3 * U, W - 8 * U, 11 * U, U / 2, C.navy);
    text(ctx, THEME, 6 * U, fy + 8.4 * U, Math.round(3.8 * U), C.gel);
    text(ctx, 'DISPOSABLE CAMERA', 6 * U, fy + 11 * U, Math.round(1.5 * U), C.navy, { font: 'Silkscreen', weight: 400 });
    text(ctx, a.stamp, 6 * U, fy + 13 * U, Math.round(1.5 * U), C.stamp, { font: 'Silkscreen', weight: 400 });
    sprite(ctx, a.mascot, W - 14 * U, fy + 1.5 * U, 11 * U);
  },
};

// Theme tiles in the 3x3 print: a big pixel icon over one word of the theme
const TILE = { strip: ['#ffffff', C.navy], film: ['#262b44', C.stamp], window: ['#c4c9d8', C.navy], arcade: ['#14204f', C.lcd], maxplus: ['#ffffff', C.gel] };
const WORDS = [['mask', 'OUT'], ['mascot', 'OF'], ['bubble', 'CHARACTER']];   // our mascot is the character in the middle
function decoTile(ctx, s, id, i, mascot) {
  const [bg, ink] = TILE[id], [name, word] = WORDS[i % 3];
  ctx.fillStyle = bg; ctx.fillRect(s.x, s.y, s.w, s.h);
  if (name === 'mascot') sprite(ctx, mascot, s.x + s.w * 0.2, s.y + s.h * 0.42 - s.w * 0.3, s.w * 0.6);
  else {
    const px = Math.floor(s.w * 0.5 / ICONS[name][0].length), { w, h } = iconSize(name, px);
    icon(ctx, name, s.x + (s.w - w) / 2, s.y + s.h * 0.42 - h / 2, px);
  }
  text(ctx, word, s.x + s.w / 2, s.y + s.h * 0.84, Math.round(s.w * 0.09), ink, { font: 'Silkscreen', weight: 400, align: 'center' });
}

// Each frame has its own decoration, so no two prints look alike
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const DECOR = {
  // a five-line music staff across the top with notes sitting on it
  strip(ctx, { W, U }) {
    const t = Math.max(2, Math.round(U / 5));
    ctx.fillStyle = C.navy;
    for (let i = 0; i < 5; i++) ctx.fillRect(2 * U, 2 * U + i * 1.2 * U, W - 4 * U, t);
    const px = 0.45 * U, step = 0.6 * U;   // step: line to space; staff position k = 0 top line ... 8 bottom line
    for (let x = 4 * U, i = 0; x < W - 6 * U; x += 7 * U, i++) {
      const star = i % 4 === 3, k = star ? 4 : [7, 4, 8, 5, 6, 3][i % 6];
      const mid = 2 * U + k * step + t / 2;            // centre of that line or space
      // a note's heads are its bottom two pixel rows (centre 6px down); a star centres on its middle row
      icon(ctx, star ? 'star' : 'note', x, mid - (star ? 3.5 : 6) * px, px, i % 2 ? C.pink : C.navy);
    }
  },
  film() {},
  // desktop shortcuts down the left margin, a pixel scrollbar on the right
  window(ctx, { H, U, W }, frame) {
    const p = frame.pad, items = [['monitor', 'My PC'], ['floppy', 'A:'], ['note', 'mix.mp3'], ['cassette', 'tape'], ['headphones', 'audio'], ['cursor', 'click']];
    for (let i = 0, y = p.t * U; y + 8.5 * U < H - p.b * U; i++, y += 11 * U) {
      const [name, label] = items[i % items.length], px = 0.55 * U, { w } = iconSize(name, px);
      icon(ctx, name, p.l * U / 2 - w / 2, y, px, C.aqua);
      ctx.font = `400 ${2 * U}px "Silkscreen"`;
      const size = Math.round(2 * U * Math.min(1, (p.l - 1.5) * U / ctx.measureText(label).width));   // as big as the margin allows
      text(ctx, label, p.l * U / 2, y + 6.4 * U + size, size, C.navy, { font: 'Silkscreen', weight: 400, align: 'center' });
    }
    const x = W - 4.5 * U, y0 = p.t * U, y1 = H - p.b * U;
    ctx.fillStyle = '#c4c9d8'; ctx.fillRect(x, y0, 3 * U, y1 - y0);
    bevel(ctx, x, y0, 3 * U, y1 - y0, U / 3, C.lo, C.hi);
    [y0, y1 - 3 * U].forEach((y, i) => {                                   // arrow keys
      ctx.fillStyle = C.silver; ctx.fillRect(x, y, 3 * U, 3 * U); bevel(ctx, x, y, 3 * U, 3 * U, U / 3, C.hi, C.lo);
      text(ctx, i ? '▼' : '▲', x + 1.5 * U, y + 2.3 * U, Math.round(1.6 * U), C.navy, { align: 'center' });
    });
    const thumb = (y1 - y0 - 6 * U) * 0.3;
    ctx.fillStyle = C.silver; ctx.fillRect(x, y0 + 3 * U, 3 * U, thumb); bevel(ctx, x, y0 + 3 * U, 3 * U, thumb, U / 3, C.hi, C.lo);
  },
  // a score line up top, then stars, ghosts and bolts scattered anywhere there's room
  arcade(ctx, L) {
    const { W, H, U } = L;
    text(ctx, 'SCORE 004200', 2 * U, 2.6 * U, Math.round(1.4 * U), C.flash, { font: 'Silkscreen', weight: 400 });
    text(ctx, 'HI 999999', W - 2 * U, 2.6 * U, Math.round(1.4 * U), C.lcd, { font: 'Silkscreen', weight: 400, align: 'right' });
    ctx.font = `700 ${Math.round(4.6 * U)}px "Pixelify Sans"`;
    const tw = ctx.measureText(THEME).width;
    const keep = [...L.cells.map(c => ({ x: c.x - U, y: c.y - U, w: c.w + 2 * U, h: c.h + 2 * U })), { x: 0, y: 0, w: W, h: 3.5 * U },
      { x: (W - tw) / 2 - U, y: 3 * U, w: tw + 2 * U, h: 6 * U }, { x: 3 * U, y: H - 8 * U, w: W - 17 * U, h: 7 * U }, { x: W - 13 * U, y: H - 10 * U, w: 10 * U, h: 10 * U }];
    const set = ['star', 'ghost', 'star', 'bolt', 'star', 'heart'], tints = [C.pink, C.aqua, C.flash, C.lcd];
    seed = 20261216;
    for (let i = 0, n = 0; i < 2000 && n < 26; i++) {
      const name = set[n % set.length], px = U * [0.4, 0.55, 0.3][n % 3], { w, h } = iconSize(name, px);
      const b = { x: U + rnd() * (W - 2 * U - w), y: U + rnd() * (H - 2 * U - h), w, h }, pad = { x: b.x - U / 2, y: b.y - U / 2, w: w + U, h: h + U };
      if (keep.some(k => hit(pad, k))) continue;
      keep.push(pad);
      icon(ctx, name, b.x, b.y, px, tints[n++ % tints.length]);
    }
  },
  // audio level meters: stacked pixel bars growing out from the photos, cream to yellow to pink like a Y2K visualiser
  maxplus(ctx, { W, H, U }, frame) {
    const p = frame.pad, colors = [C.cream, C.cream, C.flash, C.flash, C.pink];
    seed = 4242;
    for (let y = p.t * U; y < H - p.b * U - U; y += 1.6 * U) {
      [[p.l * U - 1.5 * U, -1], [W - p.r * U + 1.5 * U, 1]].forEach(([x0, dir]) => {
        const n = 1 + Math.floor(rnd() * 5);
        for (let k = 0; k < n; k++) {
          ctx.fillStyle = colors[k];
          ctx.fillRect(dir < 0 ? x0 - (k + 1) * 1.2 * U : x0 + k * 1.2 * U, y, U, U);
        }
      });
    }
  },
};

// Draws the print onto `canvas`. images: loaded <img> per photo slot (missing ones leave a dark slot)
function renderPrint(canvas, n, frame, images, assets) {
  const L = layout(n, frame), ctx = canvas.getContext('2d');
  canvas.width = L.W; canvas.height = L.H;
  ctx.fillStyle = C.night; ctx.fillRect(0, 0, L.W, L.H);
  DRAW[frame.id](ctx, { ...L, slots: L.cells }, { ...assets, shots: L.slots.length });   // frame borders go round every cell
  L.deco.forEach((d, i) => decoTile(ctx, d, frame.id, i, assets.mascot));
  DECOR[frame.id](ctx, L, frame);
  L.slots.forEach((s, i) => { ctx.fillStyle = '#1a0f12'; ctx.fillRect(s.x, s.y, s.w, s.h); if (images[i]?.naturalWidth) cover(ctx, images[i], s); });
  return canvas;
}

if (typeof module !== 'undefined') module.exports = { LAYOUTS, FRAMES, layout };
