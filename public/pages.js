// Pages de contenu : Plus, Aide, Gérer son temps, À propos. Les textes sont dans i18n/<langue>.js.
import { icon } from './icons.js';
import { t, lang } from './i18n.js';

/* ------------------------------------------------------------------ *
 *  À PROPOS : informations de l'éditeur de l'application.            *
 *  Tant qu'un champ est vide, il n'est pas affiché.                  *
 * ------------------------------------------------------------------ */
export const AUTEUR = {
  nom: '',            // nom de l'éditeur ou de la marque
  presentation: '',   // quelques phrases de présentation
  contact: '',        // lien ou adresse publique de contact (facultatif)
};
export const VERSION = '1.1';

const back = () => `<p class="crumb"><a href="#plus">${icon('left', 'i-flip')}${t('tab.plus')}</a></p>`;
const head = (title, sub) => `${back()}<div class="pagehead"><div><h1 tabindex="-1">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div>`;
const defs = (list) => `<dl class="defs">${list.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

/* ---------- Plus ---------- */
export function pagePlus({ admin = false } = {}) {
  const item = (id, ic) => `<li><a href="#${id}">${icon(ic)}<span><strong>${t('title.' + id)}</strong><span>${t('plus.' + id)}</span></span>${icon('right', 'i-flip')}</a></li>`;
  return `<div class="pagehead"><div><h1 tabindex="-1">${t('title.plus')}</h1></div></div>
  <ul class="menu">
    ${item('reglages', 'settings')}
    ${item('compte', 'user')}
    ${item('look', 'palette')}
    ${item('aide', 'help')}
    ${item('temps', 'clock')}
    ${item('apropos', 'info')}
    ${admin ? item('admin', 'shield') : ''}
  </ul>`;
}

/* ---------- Aide ---------- */
export function pageAide() {
  return `${head(t('title.aide'), t('aide.sub'))}
  <section class="block prose" aria-labelledby="a1">
    <h2 id="a1">${t('aide.principle')}</h2>
    <ol>${t('aide.steps').map((s) => `<li>${s}</li>`).join('')}</ol>
  </section>

  <section class="block prose" aria-labelledby="a2">
    <h2 id="a2">${t('aide.screens')}</h2>
    <dl class="defs">${t('aide.screenList').map(([ic, name, text]) => `<dt>${icon(ic)}${name}</dt><dd>${text}</dd>`).join('')}</dl>
  </section>

  <section class="block prose" aria-labelledby="a3">
    <h2 id="a3">${t('aide.words')}</h2>
    ${defs(t('aide.wordList'))}
  </section>

  <section class="block" aria-labelledby="a4">
    <h2 id="a4">${t('aide.want')}</h2>
    <table class="howto">
      <thead><tr><th scope="col">${t('aide.wantCol')}</th><th scope="col">${t('aide.whereCol')}</th></tr></thead>
      <tbody>${t('aide.wantList').map(([want, where, how]) => `<tr><th scope="row">${want}</th><td><b>${where}</b>${lang().code === 'fr' ? '\u202f' : ''}: ${how}</td></tr>`).join('')}</tbody>
    </table>
  </section>

  <section class="block prose" aria-labelledby="a5">
    <h2 id="a5">${t('aide.hours')}</h2>
    <p>${t('aide.hoursText')}</p>
  </section>`;
}

/* ---------- Gérer son temps ---------- */
export function pageTemps() {
  return `${head(t('title.temps'), t('temps.sub'))}
  <section class="block prose" aria-labelledby="t1">
    <h2 id="t1">${t('temps.why')}</h2>
    <blockquote><p>${t('temps.quran')}</p><footer>${t('temps.quranSrc')}</footer></blockquote>
    <p>${t('temps.why1')}</p>
    <blockquote><p>${t('temps.hadith')}</p><footer>${t('temps.hadithSrc')}</footer></blockquote>
    <p>${t('temps.why2')}</p>
  </section>

  <section class="block prose" aria-labelledby="t2">
    <h2 id="t2">${t('temps.methods')}</h2>
    ${defs(t('temps.methodList'))}
  </section>

  <section class="block prose" aria-labelledby="t3">
    <h2 id="t3">${t('temps.focus')}</h2>
    <ul>${t('temps.focusList').map((s) => `<li>${s}</li>`).join('')}</ul>
  </section>`;
}

/* ---------- À propos ---------- */
export function pageApropos() {
  const a = AUTEUR;
  const auteur = a.nom || a.presentation || a.contact
    ? `<section class="block prose" aria-labelledby="p2">
        <h2 id="p2">${t('apropos.author')}</h2>
        ${a.nom ? `<p><b>${a.nom}</b></p>` : ''}
        ${a.presentation ? `<p>${a.presentation}</p>` : ''}
        ${a.contact ? `<p>${t('apropos.contact', { c: a.contact })}</p>` : ''}
      </section>`
    : '';
  return `${head(t('title.apropos'))}
  <section class="block prose" aria-labelledby="p1">
    <h2 id="p1">${t('apropos.app')}</h2>
    ${t('apropos.appText').map((p) => `<p>${p}</p>`).join('')}
  </section>
  ${auteur}
  <section class="block prose" aria-labelledby="p3">
    <h2 id="p3">${t('apropos.data')}</h2>
    <p>${t('apropos.dataText')}</p>
  </section>
  <p class="hint">${t('apropos.version', { v: VERSION })}</p>`;
}
