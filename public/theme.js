// Thème : mode (automatique, clair, sombre) + couleur d'accent personnalisable.
// Les couleurs dérivées sont recalculées pour garder un contraste lisible (WCAG AA ou mieux).

export const ACCENTS = [
  { id: 'encre', hex: '#1f3d8a' },     // encre bleue du stylo (par défaut)
  { id: 'vert', hex: '#1f6b4a' },
  { id: 'petrole', hex: '#0e5e6f' },
  { id: 'bordeaux', hex: '#8c2343' },
  { id: 'prune', hex: '#5d2c6e' },
  { id: 'graphite', hex: '#33393f' },
];
export const DEFAULT_THEME = { mode: 'system', accent: '#1f3d8a' };

const PAPER = { light: '#fbfbfa', dark: '#12151b' };

const hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const rgb2hex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((x, i) => x + (B[i] - x) * t)); };
const lum = (h) => { const c = hex2rgb(h).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// Rapproche `color` de `toward` (noir ou blanc) jusqu'à atteindre `ratio` contre `bg`.
function ensure(color, bg, ratio, toward) {
  let c = color;
  for (let t = 0; t <= 1 && contrast(c, bg) < ratio; t += 0.04) c = mix(color, toward, t);
  return c;
}

export function isValidHex(h) { return /^#[0-9a-f]{6}$/i.test(h || ''); }

// Couleurs de l'interface pour un accent et un mode résolu ('light' | 'dark').
export function paletteFor(accent, mode) {
  accent = isValidHex(accent) ? accent : DEFAULT_THEME.accent;
  if (mode === 'dark') {
    const paper = PAPER.dark;
    const ink = ensure(mix(accent, '#ffffff', 0.45), paper, 7, '#ffffff');
    return { ink, strong: mix(ink, '#ffffff', 0.3), wash: mix(accent, paper, 0.78), onInk: paper, surface: mix(accent, paper, 0.86), adjusted: false };
  }
  const paper = PAPER.light;
  const ink = ensure(accent, paper, 5.5, '#000000');
  const onInk = contrast('#ffffff', ink) >= 4.5 ? '#ffffff' : '#111111';
  return { ink, strong: mix(ink, '#000000', 0.25), wash: mix(ink, paper, 0.9), onInk, surface: mix(ink, paper, 0.92),
    adjusted: ink.toLowerCase() !== accent.toLowerCase() };
}

export const resolveMode = (mode) => (mode === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode);

export function applyTheme(theme = DEFAULT_THEME) {
  const mode = resolveMode(theme.mode || 'system');
  const p = paletteFor(theme.accent, mode);
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.setProperty('--ink', p.ink);
  root.style.setProperty('--ink-strong', p.strong);
  root.style.setProperty('--ink-wash', p.wash);
  root.style.setProperty('--on-ink', p.onInk);
  root.style.setProperty('--surface', p.surface);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', PAPER[mode]));
  // Copie résolue lue par le petit script de index.html, pour peindre les bonnes couleurs dès l'ouverture.
  try { localStorage.setItem('planning.theme', JSON.stringify(theme)); localStorage.setItem('planning.palette', JSON.stringify({ mode, ...p })); } catch {}
  return p;
}
