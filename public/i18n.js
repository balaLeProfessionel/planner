// Internationalisation : un fichier par langue dans i18n/, même clés partout.
// Ajouter une langue = créer i18n/xx.js (copie de fr.js traduite) + une ligne dans LANGS.
import fr from './i18n/fr.js';
import en from './i18n/en.js';
import ar from './i18n/ar.js';
import es from './i18n/es.js';

export const LANGS = [
  { code: 'fr', name: 'Français', dir: 'ltr', locale: 'fr-FR' },
  { code: 'en', name: 'English', dir: 'ltr', locale: 'en-GB' },
  { code: 'ar', name: 'العربية', dir: 'rtl', locale: 'ar-u-nu-latn' }, // chiffres latins, comme les horaires saisis
  { code: 'es', name: 'Español', dir: 'ltr', locale: 'es-ES' },
];
export const DICTS = { fr, en, ar, es };

let cur = LANGS[0];

export function detectLang() {
  for (const l of navigator.languages || [navigator.language || 'fr']) {
    const code = String(l).slice(0, 2).toLowerCase();
    if (DICTS[code]) return code;
  }
  return 'fr';
}

export function setLang(code) {
  cur = LANGS.find((l) => l.code === code) || LANGS[0];
  const root = document.documentElement;
  root.lang = cur.code;
  root.dir = cur.dir;
  try { localStorage.setItem('planning.lang', cur.code); } catch {}
}
export const lang = () => cur;

// t('clé', { n: 3, name: 'x' }) : remplace {name}, choisit le pluriel si la valeur a une forme 'other'.
export function t(key, vars = {}) {
  let v = DICTS[cur.code][key];
  if (v === undefined) v = DICTS.fr[key];
  if (v === undefined) return key;
  if (v && typeof v === 'object' && !Array.isArray(v) && 'other' in v && vars.n !== undefined) {
    v = v[new Intl.PluralRules(cur.locale).select(vars.n)] ?? v.other;
  }
  if (typeof v === 'string') v = v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return cur.code === 'fr' ? frTypo(v) : v;
}

// Espace fine insécable avant ? ! ; : » et après «, pour que la ponctuation ne passe jamais seule à la ligne.
function frTypo(v) {
  if (typeof v === 'string') return v.replace(/ ([?!;:»])/g, '\u202f$1').replace(/« /g, '«\u202f');
  if (Array.isArray(v)) return v.map(frTypo);
  return v;
}

export const fmtDate = (d, opts) => d.toLocaleDateString(cur.locale, opts);
export const fmtPct = (n) => new Intl.NumberFormat(cur.locale, { style: 'percent', maximumFractionDigits: 0 }).format(n / 100);
export const q = (x) => t('quote', { x }); // guillemets propres à la langue
