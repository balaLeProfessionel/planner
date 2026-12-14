import test from 'node:test';
import assert from 'node:assert/strict';
import fr from '../public/i18n/fr.js';
import en from '../public/i18n/en.js';
import ar from '../public/i18n/ar.js';
import es from '../public/i18n/es.js';
import { messagesFor } from '../worker/index.js';
import { paletteFor, contrast } from '../public/theme.js';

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
  const PAPER = { light: '#fbfbfa', dark: '#12151b' };
  for (const accent of ['#1f3d8a', '#1f6b4a', '#ffeb3b', '#00ff00', '#ff69b4', '#000000', '#ffffff', '#777777']) {
    for (const mode of ['light', 'dark']) {
      const p = paletteFor(accent, mode);
      assert.ok(contrast(p.ink, PAPER[mode]) >= 4.5, `${accent} ${mode} accent/fond`);
      assert.ok(contrast(p.onInk, p.ink) >= 4.5, `${accent} ${mode} texte sur accent`);
      assert.ok(contrast(mode === 'light' ? '#1b1f27' : '#e6e8ec', p.surface) >= 7, `${accent} ${mode} texte sur surface`);
    }
  }
});
