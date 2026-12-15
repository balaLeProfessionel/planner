// Thème : mode (automatique, clair, sombre) + couleur d'accent personnalisable.
// Les couleurs dérivées sont recalculées pour garder un contraste lisible (WCAG AA ou mieux).

export const ACCENTS = [
  { id: 'nuit', hex: '#02153e' },      // bleu nuit du logo (par défaut)
  { id: 'menthe', hex: '#3de8b0' },    // menthe du logo (assombrie automatiquement en clair)
  { id: 'petrole', hex: '#0e5e6f' },
  { id: 'bordeaux', hex: '#8c2343' },
  { id: 'prune', hex: '#5d2c6e' },
  { id: 'graphite', hex: '#33393f' },
];
export const DEFAULT_THEME = { mode: 'system', accent: '#02153e' };
export const OLD_DEFAULT = '#1f3d8a'; // ancien bleu par défaut, remplacé à l'ouverture

export const PAPER = { light: '#fafbfc', dark: '#0b1120' };

const hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const rgb2hex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((x, i) => x + (B[i] - x) * t)); };
const hsl = (h) => { const [r, g, b] = hex2rgb(h).map((x) => x / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hh * 60 + 360) % 360, s, l]; };
const fromHsl = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgb2hex([r, g, b].map((v) => (v + m) * 255)); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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
// Couleurs de l'interface pour un accent et un mode résolu ('light' | 'dark').
// Surface (30 %) et fond de la ligne en cours gardent la teinte de l'accent, très atténuée.
export function paletteFor(accent, mode) {
  accent = isValidHex(accent) ? accent : DEFAULT_THEME.accent;
  const [h, s] = hsl(accent);
  if (mode === 'dark') {
    const paper = PAPER.dark;
    const ink = ensure(fromHsl(h, s < 0.15 ? s : clamp(s, 0.45, 0.8), 0.76), paper, 7, '#ffffff');
    return { ink, strong: mix(ink, '#ffffff', 0.3), wash: fromHsl(h, Math.min(s, 0.45), 0.19), onInk: paper,
      surface: fromHsl(h, Math.min(s, 0.4), 0.14), adjusted: false };
  }
  const paper = PAPER.light;
  const ink = ensure(accent, paper, 5.5, '#000000');
  const onInk = contrast('#ffffff', ink) >= 4.5 ? '#ffffff' : '#111111';
  return { ink, strong: mix(ink, '#000000', 0.25), wash: fromHsl(h, Math.min(s, 0.55), 0.925), onInk,
    surface: fromHsl(h, Math.min(s, 0.28), 0.935), adjusted: ink.toLowerCase() !== accent.toLowerCase() };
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

// Couleurs des catégories : tons doux, peu saturés, visibles (≥ 3:1) sur fond clair comme sombre.
export const CAT_COLORS = [
  { id: 'ardoise', hex: '#6a7f9c' },
  { id: 'sarcelle', hex: '#4f8a8b' },
  { id: 'sauge', hex: '#6a8a71' },
  { id: 'terracotta', hex: '#b4735a' },
  { id: 'ocre', hex: '#9a7f45' },
  { id: 'lavande', hex: '#8b78a6' },
  { id: 'rose', hex: '#b06f80' },
  { id: 'olive', hex: '#7f8650' },
  { id: 'brique', hex: '#9c5f5f' },
  { id: 'gris', hex: '#7b8089' },
];
// Couleur proposée pour les catégories de départ ; les autres prennent la suivante de la palette.
export const CAT_DEFAULTS = { travail: '#6a7f9c', etudes: '#4f8a8b', priere: '#6a8a71', sport: '#b4735a', repas: '#9a7f45', repos: '#8b78a6', perso: '#b06f80', autre: '#7b8089' };
export const catColorOf = (cat, index = 0) =>
  (cat && isValidHex(cat.color) ? cat.color : CAT_DEFAULTS[cat?.id] || CAT_COLORS[index % CAT_COLORS.length].hex);
