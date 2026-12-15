import test from 'node:test';
import assert from 'node:assert/strict';
import fr from '../public/i18n/fr.js';
import en from '../public/i18n/en.js';
import ar from '../public/i18n/ar.js';
import es from '../public/i18n/es.js';
import { messagesFor } from '../worker/index.js';
import { paletteFor, contrast, PAPER, DEFAULT_THEME } from '../public/theme.js';

const shape = (v) => (Array.isArray(v) ? `array:${v.length}` : typeof v === 'object' ? 'plural' : typeof v);
const vars = (v) => [...JSON.stringify(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

for (const [code, d] of Object.entries({ en, ar, es })) {
  test(`${code} : mêmes clés, même forme et mêmes variables que fr`, () => {
    assert.deepEqual(Object.keys(d).sort(), Object.keys(fr).sort());
    for (const k of Object.keys(fr)) {
      assert.equal(shape(d[k]), shape(fr[k]), k);
      if (shape(fr[k]) !== 'plural') assert.equal(vars(d[k]), vars(fr[k]), k);
      else assert.ok('other' in d[k], k);
    }
  });
}

test('notifications serveur dans la langue de l’utilisateur', () => {
  const base = { templates: [{ days: [1], slots: [{ start: '08:00', end: '09:00', title: 'X' }] }], days: {} };
  const at = (lang, iso) => messagesFor({ ...base, settings: { timezone: 'Africa/Dakar', eveningTime: '23:00', lang } }, new Date(iso));
  assert.equal(at('en', '2026-12-14T23:00:00Z')[0].title, 'Plan your day for tomorrow');
  assert.equal(at('es', '2026-12-14T08:00:00Z')[0].body, 'Ahora, hasta las 09:00');
  assert.match(at('ar', '2026-12-14T23:00:00Z')[0].title, /الغد/);
  assert.match(at(undefined, '2026-12-14T23:00:00Z')[0].title, /demain/);
});

test('thème : contraste lisible quelle que soit la couleur choisie', () => {
  const TEXT = { light: '#141c2e', dark: '#e7eaf1' }, SOFT = { light: '#4c566a', dark: '#a7b0c2' };
  for (const accent of ['#1f3d8a', '#1f6b4a', '#ffeb3b', '#00ff00', '#ff69b4', '#000000', '#ffffff', '#777777']) {
    for (const mode of ['light', 'dark']) {
      const p = paletteFor(accent, mode);
      assert.ok(contrast(p.ink, PAPER[mode]) >= 4.5, `${accent} ${mode} accent/fond`);
      assert.ok(contrast(p.onInk, p.ink) >= 4.5, `${accent} ${mode} texte sur accent`);
      assert.ok(contrast(TEXT[mode], p.surface) >= 7, `${accent} ${mode} texte sur surface`);
      assert.ok(contrast(SOFT[mode], p.surface) >= 4.5, `${accent} ${mode} texte secondaire sur surface`);
      assert.ok(contrast(TEXT[mode], p.wash) >= 7, `${accent} ${mode} texte sur ligne en cours`);
    }
  }
});

test('palette par défaut (tokens.css) = bleu nuit du logo, cohérente avec theme.js', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../public/tokens.css', import.meta.url), 'utf8');
  const [light, dark] = css.split(':root[data-theme="dark"]');
  const v = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))[1];
  for (const [mode, block] of [['light', light], ['dark', dark]]) {
    const p = paletteFor(DEFAULT_THEME.accent, mode);
    assert.equal(v(block, 'paper'), PAPER[mode], `${mode} paper`);
    for (const [k, name] of [['ink', 'ink'], ['surface', 'surface'], ['wash', 'ink-wash'], ['onInk', 'on-ink']]) assert.equal(v(block, name), p[k], `${mode} ${name}`);
    const paper = v(block, 'paper'), surface = v(block, 'surface'), sheet = v(block, 'sheet');
    for (const name of ['text', 'text-soft', 'done', 'partial', 'missed']) {
      for (const bg of [paper, surface, sheet]) assert.ok(contrast(v(block, name), bg) >= 4.5, `${mode} ${name} sur ${bg}`);
    }
  }
});

test('couleurs des catégories : douces mais visibles sur fond clair et sombre', async () => {
  const { CAT_COLORS, CAT_DEFAULTS, catColorOf } = await import('../public/theme.js');
  for (const { id, hex } of CAT_COLORS) {
    for (const bg of ['#fafbfc', '#ffffff', '#0b1120', '#141c2e']) assert.ok(contrast(hex, bg) >= 3, `${id} sur ${bg}`);
  }
  assert.ok(Object.values(CAT_DEFAULTS).every((h) => CAT_COLORS.some((c) => c.hex === h)));
  assert.equal(catColorOf({ id: 'sport' }), CAT_DEFAULTS.sport);
  assert.equal(catColorOf({ id: 'x', color: '#123456' }), '#123456');
  assert.equal(catColorOf({ id: 'coran' }, 1), CAT_COLORS[1].hex); // anciennes catégories : couleur selon leur rang
});
