// Build: npm run build:css  (re-run after changing classes in public/*.html)
module.exports = {
  content: ['./public/**/*.html'],
  theme: { extend: {
    fontFamily: { pixel: ['"Pixelify Sans"', 'sans-serif'], label: ['Silkscreen', 'monospace'] },
    colors: { navy: '#142048', aqua: '#1f8fff', gel: '#e8303f', pink: '#ff5fae', night: '#0b1330', lcd: '#8ff0ff', film: '#1a1f33', cream: '#fff4e6', flash: '#ffcf3a', ink: '#1a0f12', dark: '#0e1226' }
  } },
};
