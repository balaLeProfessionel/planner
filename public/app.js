import { toMin, fromMin, templateFor, scoreOf, mergeStates } from './shared.js';
import { icon } from './icons.js';
import { pagePlus, pageAide, pageTemps, pageApropos } from './pages.js';

/* ------------------------------------------------------------------ *
 *  Données par défaut (reprises des feuilles manuscrites)            *
 * ------------------------------------------------------------------ */
const uid = () => Math.random().toString(36).slice(2, 10);
const sl = (start, end, title, category) => ({ id: uid(), start, end, title, category });

function defaults() {
  return {
    version: 2,
    meta: { templates: 1, categories: 1, settings: 1 },
    categories: [
      { id: 'coran', name: 'Coran' },
      { id: 'priere', name: 'Prière' },
      { id: 'cours1', name: 'Cours I' },
      { id: 'cours2', name: 'Cours II' },
      { id: 'arabe', name: 'Arabe' },
      { id: 'repas', name: 'Repas' },
      { id: 'repos', name: 'Repos' },
      { id: 'autre', name: 'Autre' },
    ],
    templates: [
      {
        id: 'semaine', name: 'Lundi à vendredi', days: [1, 2, 3, 4, 5],
        slots: [
          sl('05:20', '06:20', 'Révision Coran + prière Fajr', 'coran'),
          sl('06:25', '08:00', 'Révision Cours I', 'cours1'),
          sl('08:00', '09:50', 'Cours I', 'cours1'),
          sl('09:50', '10:20', 'Petit déjeuner + Arabe', 'arabe'),
          sl('10:20', '12:00', 'Cours I', 'cours1'),
          sl('12:00', '13:55', 'Déjeuner + Révision Cours II', 'cours2'),
          sl('13:55', '14:30', 'Prière Dhohr', 'priere'),
          sl('14:30', '15:00', 'Révision Coran', 'coran'),
          sl('15:00', '17:25', 'Cours II + Prière', 'cours2'),
          sl('17:25', '19:00', 'Cours II', 'cours2'),
          sl('19:00', '19:25', 'Prière + Dîner', 'priere'),
          sl('19:25', '21:25', 'Révision Coran + Prière', 'coran'),
          sl('21:25', '23:00', 'Apprendre Cours I et II', 'cours1'),
        ],
      },
      {
        id: 'weekend', name: 'Samedi et dimanche', days: [6, 0],
        slots: [
          sl('05:20', '06:20', 'Apprendre Coran + Prière', 'coran'),
          sl('06:25', '08:00', 'Apprendre Coran', 'coran'),
          sl('08:00', '09:50', 'Cours I / Devoirs', 'cours1'),
          sl('09:50', '10:20', 'Petit déjeuner + Arabe', 'arabe'),
          sl('10:20', '12:30', 'Cours I / Certification', 'cours1'),
          sl('12:30', '14:30', 'Cours / Mosquée + Prière', 'priere'),
          sl('14:30', '15:10', 'Sieste / Repos', 'repos'),
        ],
      },
    ],
    settings: {
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Dakar',
      eveningOn: true,
      eveningTime: '23:00',
      slotReminders: true,
      reminderLead: 0,
      goalPct: 100,
    },
    days: {},
  };
}

/* ------------------------------------------------------------------ *
 *  Stockage local + synchronisation                                  *
 * ------------------------------------------------------------------ */
const KEY = 'planning.v1';
let S = (() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } })() || defaults();

let syncId = localStorage.getItem('planning.syncId');
if (!syncId) {
  syncId = Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
  localStorage.setItem('planning.syncId', syncId);
}

let server = { ok: false, push: false, checked: false };
let syncTimer = null;

function persist() { localStorage.setItem(KEY, JSON.stringify(S)); }

// part : 'templates' | 'categories' | 'settings' | une date AAAA-MM-JJ
function touch(part) {
  const now = Date.now();
  if (/^\d{4}-\d{2}-\d{2}$/.test(part)) { if (S.days[part]) S.days[part].updatedAt = now; }
  else S.meta[part] = now;
  persist();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, 1200);
}

const SYNC_TEXT = {
  local: 'Enregistré sur cet appareil',
  offline: 'Hors ligne : tes changements restent sur l’appareil',
  busy: 'Synchronisation…',
  ok: 'Synchronisé',
  error: 'Synchro impossible : nouvel essai à la prochaine modification',
};
function setSync(k) { const el = document.getElementById('sync'); el.textContent = SYNC_TEXT[k]; el.dataset.state = k; }

async function syncNow() {
  if (!server.ok) { setSync('local'); return; }
  if (!navigator.onLine) { setSync('offline'); return; }
  try {
    setSync('busy');
    const res = await fetch(`/api/state/${syncId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: S }),
    });
    if (!res.ok) throw new Error(res.status);
    const { state } = await res.json();
    const before = JSON.stringify(S);
    S = mergeStates(S, state);
    persist();
    setSync('ok');
    const editing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (JSON.stringify(S) !== before && !editing) render();
  } catch {
    setSync('error');
  }
}

async function checkServer() {
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    server = r.ok ? { ...(await r.json()), checked: true } : { ok: false, checked: true };
  } catch { server = { ok: false, checked: true }; }
}

/* ------------------------------------------------------------------ *
 *  Outils                                                            *
 * ------------------------------------------------------------------ */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const longDate = (s) => parseYmd(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayName = (s) => parseYmd(s).toLocaleDateString('fr-FR', { weekday: 'long' });
const NB = ' '; // espace fine insécable (avant % et :)
const pct = (n) => `${n}${NB}%`;
const catName = (id) => (S.categories.find((c) => c.id === id) || { name: 'Autre' }).name;
const sortSlots = (slots) => slots.sort((a, b) => toMin(a.start) - toMin(b.start));
const clone = (x) => JSON.parse(JSON.stringify(x));
const DAY_LABELS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];

// Message bref, annoncé aux lecteurs d'écran. `action` = { label, run } pour « Annuler ».
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-action">${esc(action.label)}</button>` : ''}`;
  t.hidden = false;
  if (action) $('.toast-action', t).onclick = () => { t.hidden = true; action.run(); };
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), action ? 6000 : 3000);
}

// Journée (enregistrée, ou issue du modèle sans être enregistrée).
function dayOf(date) {
  if (S.days[date]) return S.days[date];
  const tpl = templateFor(S, parseYmd(date).getDay());
  return { date, planned: false, fromTemplate: tpl.name, note: '', updatedAt: 0,
    slots: (tpl.slots || []).map((s, i) => ({ ...s, id: s.id || 'tpl' + i, status: null })) };
}
function materialize(date) {
  if (!S.days[date]) S.days[date] = dayOf(date);
  return S.days[date];
}
const goalReached = (sc) => sc.total > 0 && sc.pct >= Number(S.settings.goalPct || 100);

function durationText(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}${NB}h${m ? ' ' + pad(m) : ''}` : `${m}${NB}min`;
}

/* ------------------------------------------------------------------ *
 *  Éditeur de créneaux (planning d'un jour et modèles)               *
 * ------------------------------------------------------------------ */
// « 5h30 », « 530 », « 05:30 », « 17 » → « 05:30 » / « 17:00 » ; null si invalide.
function normHM(v) {
  v = String(v).trim().toLowerCase().replace(/\s+/g, '');
  let m = v.match(/^(\d{1,2})(?:[:h.](\d{0,2}))?$/);
  if (!m && /^\d{3,4}$/.test(v)) m = [v, v.slice(0, -2), v.slice(-2)];
  if (!m) return null;
  const h = +m[1], mi = +(m[2] || 0);
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : null;
}

function problems(slots) {
  const sorted = [...slots].sort((a, b) => toMin(a.start) - toMin(b.start));
  const bad = {};
  sorted.forEach((s, i) => {
    if (toMin(s.end) <= toMin(s.start)) bad[s.id] = 'L’heure de fin doit venir après le début.';
    const next = sorted[i + 1];
    if (next && toMin(next.start) < toMin(s.end)) bad[next.id] = `Commence avant la fin de « ${s.title || 'créneau précédent'} » (${s.end}).`;
  });
  return bad;
}

function editorHTML(slots, uidp) {
  const bad = problems(slots);
  const opts = (sel) => S.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  if (!slots.length) {
    return `<p class="empty">Aucun créneau pour l’instant. Ajoute le premier, par exemple « 05:20 – 06:20, Coran ».</p>
      <div class="actions"><button type="button" class="btn" data-act="add" data-at="0">${icon('plus')}Ajouter un créneau</button></div>`;
  }
  const name = (s) => `« ${esc(s.title || 'créneau sans titre')} »`;
  // Point d'insertion à la position p (avant slots[p]) : au-dessus / en dessous de chaque ligne.
  const ins = (p) => {
    const where = p === 0 ? `avant ${name(slots[0])}` : p === slots.length ? `après ${name(slots[p - 1])}` : `entre ${name(slots[p - 1])} et ${name(slots[p])}`;
    return `<li class="ins"><button type="button" class="ins-btn" data-act="add" data-at="${p}" aria-label="Insérer un créneau ${where}">${icon('plus')}<span>Insérer ici</span></button></li>`;
  };
  return `<ol class="edlist">` + ins(0) + slots.map((s, i) => {
    const id = `${uidp}-${i}`;
    return `<li class="ed${bad[s.id] ? ' bad' : ''}" data-i="${i}">
      <div class="ed-cat">
        <label class="field grow"><span>Catégorie</span><select data-f="category">${opts(s.category)}</select></label>
        <button type="button" class="btn-icon" data-act="del" aria-label="Supprimer ${name(s)}">${icon('trash')}</button>
      </div>
      <div class="ed-times">
        <label class="field"><span>Début</span>
          <input class="hm" id="${id}-s" inputmode="numeric" maxlength="5" data-f="start" value="${s.start}" ${bad[s.id] ? `aria-describedby="${id}-e"` : ''}></label>
        <label class="field"><span>Fin</span>
          <input class="hm" id="${id}-f" inputmode="numeric" maxlength="5" data-f="end" value="${s.end}"></label>
        <label class="field grow"><span>Activité</span>
          <input class="title" data-f="title" value="${esc(s.title)}" placeholder="Ex. Révision Coran"></label>
      </div>
      ${bad[s.id] ? `<p class="field-error" id="${id}-e">${esc(bad[s.id])}</p>` : ''}
    </li>` + ins(i + 1);
  }).join('') + `</ol>
    <div class="actions">
      <button type="button" class="btn btn-quiet" data-act="sort">${icon('sort')}Trier par heure</button>
    </div>`;
}

// Horaires proposés pour un créneau inséré entre `prev` et `next` :
// on remplit le trou s'il y en a un, sinon 30 min après `prev` (à ajuster).
function newSlotTimes(prev, next) {
  if (prev && next) {
    const a = toMin(prev.end), b = toMin(next.start);
    return { start: prev.end, end: b > a ? next.start : fromMin(Math.min(a + 30, 1439)) };
  }
  if (next) { const b = toMin(next.start); return { start: fromMin(Math.max(b - 60, 0)), end: next.start }; }
  if (prev) { const a = toMin(prev.end); return { start: prev.end, end: fromMin(Math.min(a + 60, 1439)) }; }
  return { start: '08:00', end: '09:00' };
}

let editorSeq = 0;
// Monte un éditeur dans `box`. onChange() est appelé à chaque modification.
function mountEditor(box, slots, onChange) {
  const uidp = 'ed' + (++editorSeq);
  const draw = () => { box.innerHTML = editorHTML(slots, uidp); };
  draw();
  box.oninput = (e) => {
    const row = e.target.closest('.ed');
    if (!row || e.target.dataset.f !== 'title') return;
    slots[row.dataset.i].title = e.target.value;
    onChange();
  };
  box.onchange = (e) => {
    const row = e.target.closest('.ed'); const f = e.target.dataset.f;
    if (!row || !f || f === 'title') return;
    let val = e.target.value;
    if (f === 'start' || f === 'end') {
      val = normHM(val);
      if (!val) {
        toast('Heure non reconnue. Écris par exemple 5h30, 530 ou 17:25.');
        e.target.value = slots[row.dataset.i][f]; e.target.focus(); return;
      }
    }
    slots[row.dataset.i][f] = val;
    onChange(); draw();
  };
  box.onclick = (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'del') {
      const i = +btn.closest('.ed').dataset.i;
      const [removed] = slots.splice(i, 1);
      onChange(); draw();
      toast(`« ${removed.title || 'Créneau'} » supprimé.`, { label: 'Annuler', run: () => { slots.splice(i, 0, removed); onChange(); draw(); } });
      return;
    }
    let at = -1;
    if (act === 'add') {
      at = Math.min(Number(btn.dataset.at ?? slots.length), slots.length);
      slots.splice(at, 0, { id: uid(), ...newSlotTimes(slots[at - 1], slots[at]), title: '', category: 'autre', status: null });
    } else if (act === 'sort') sortSlots(slots);
    onChange(); draw();
    if (act === 'add') box.querySelectorAll('input.title')[at]?.focus();
  };
}

/* ------------------------------------------------------------------ *
 *  Emploi du temps (tableau Horaire / Activité)                      *
 * ------------------------------------------------------------------ */
const STATUS = [
  ['done', 'check', 'Terminé'],
  ['partial', 'half', 'Partiel'],
  ['missed', 'cross', 'Pas fait'],
];
const STATUS_TEXT = { done: 'terminé', partial: 'partiel', missed: 'pas fait' };

function timetableHTML(date, day) {
  if (!day.slots.length) {
    return `<p class="empty">Rien de prévu ce jour-là. <a href="#plan?d=${date}">Ajoute des créneaux</a> ou choisis un modèle.</p>`;
  }
  const isToday = date === today(); const nm = nowMin();
  return `<div class="tt-head" aria-hidden="true"><span>Horaire</span><span>Activité</span></div>
  <ol class="timetable">` + day.slots.map((s) => {
    const now = isToday && toMin(s.start) <= nm && nm < toMin(s.end);
    const left = toMin(s.end) - nm;
    return `<li class="tt-row${now ? ' is-now' : ''}${s.status ? ' is-' + s.status : ''}">
      <div class="tt-time"><span>${s.start}</span><span>${s.end}</span></div>
      <button type="button" class="tt-what" data-open="${s.id}" aria-label="Modifier « ${esc(s.title || 'Sans titre')} »">
        <span class="tt-title">${esc(s.title) || '<em>Sans titre</em>'}</span>
        <span class="tt-meta">${esc(catName(s.category))}${now ? ` · <strong>en cours, encore ${durationText(left)}</strong>` : ''}${s.status ? ` · ${STATUS_TEXT[s.status]}` : ''}</span>
        ${s.note ? `<span class="tt-note">${icon('note')}<span>${esc(s.note)}</span></span>` : ''}
      </button>
      <div class="tt-status" role="group" aria-label="${esc(s.title)} : as-tu fait cette activité&#8239;?">
        ${STATUS.map(([v, ic, label]) => `<button type="button" class="st st-${v}" data-st="${v}" data-id="${s.id}" aria-pressed="${s.status === v}" aria-label="${label}" title="${label}">${icon(ic)}</button>`).join('')}
      </div>
    </li>`;
  }).join('') + '</ol>';
}

function scoreHTML(day) {
  const sc = scoreOf(day.slots);
  const checked = sc.total - sc.unset;
  const ok = goalReached(sc);
  let line;
  if (!sc.total) line = 'Aucune activité prévue.';
  else if (ok) line = `Objectif atteint : ${pct(sc.pct)} de ce qui était prévu.`;
  else if (!checked) line = `${sc.total} activités prévues, aucune vérifiée pour l’instant.`;
  else line = `${pct(sc.pct)} réalisé · ${checked} sur ${sc.total} vérifiées`;
  return `<p class="score-line${ok ? ' is-ok' : ''}">${line}</p>
    <div class="meter" role="meter" aria-label="Réalisation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${sc.pct}"><span style="width:${sc.pct}%"></span></div>`;
}

function bindStatus(box, date, after) {
  box.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]');
    if (o) { openSlotSheet(date, o.dataset.open, after, o); return; }
    const b = e.target.closest('[data-st]'); if (!b) return;
    const day = materialize(date);
    const s = day.slots.find((x) => x.id === b.dataset.id);
    s.status = s.status === b.dataset.st ? null : b.dataset.st;
    touch(date);
    after();
    // garder le focus sur le même bouton après redessin (clavier)
    box.querySelector(`[data-id="${s.id}"][data-st="${b.dataset.st}"]`)?.focus();
    announce(`${s.title} : ${s.status ? STATUS_TEXT[s.status] : 'non vérifié'}`);
  });
}

/* ---------- Bande de la semaine ---------- */
function weekStripHTML(date) {
  const monday = addDays(date, -((parseYmd(date).getDay() + 6) % 7));
  return `<nav class="week" aria-label="Jours de la semaine">` + [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const dd = addDays(monday, i); const p = parseYmd(dd);
    const short = p.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
    const sc = S.days[dd] && dd <= today() ? scoreOf(S.days[dd].slots) : null;
    const show = sc && sc.total - sc.unset > 0;
    return `<a href="#jour?d=${dd}" class="wd${dd === today() ? ' is-today' : ''}" ${dd === date ? 'aria-current="page"' : ''}
      aria-label="${longDate(dd)}${dd === today() ? ', aujourd’hui' : ''}${show ? `, ${sc.pct} % réalisé` : ''}">
      <span class="wd-name">${short}</span><span class="wd-num">${p.getDate()}</span><span class="wd-score">${show ? pct(sc.pct) : '&nbsp;'}</span></a>`;
  }).join('') + '</nav>';
}

/* ---------- Chronologie : blocs proportionnels à la durée ---------- */
const PX = 1.15; // pixels par minute
function timelineHTML(date, day) {
  if (!day.slots.length) return timetableHTML(date, day);
  const from = Math.floor(Math.min(...day.slots.map((s) => toMin(s.start))) / 60) * 60;
  const to = Math.ceil(Math.max(...day.slots.map((s) => toMin(s.end))) / 60) * 60;
  const y = (m) => Math.round((m - from) * PX);
  let hours = '';
  for (let h = from; h <= to; h += 60) hours += `<div class="tl-hour" style="top:${y(h)}px"><span>${fromMin(h)}</span></div>`;
  const nm = nowMin();
  const isToday = date === today();
  const blocks = day.slots.map((s) => {
    const a = toMin(s.start), b = toMin(s.end), h = Math.max(y(b) - y(a) - 2, 22);
    const now = isToday && a <= nm && nm < b;
    const st = s.status ? `<span class="tl-st">${icon(STATUS.find((x) => x[0] === s.status)[1])}<span class="sr-only">${STATUS_TEXT[s.status]}</span></span>` : '';
    return `<button type="button" class="tl-block${h < 44 ? ' is-short' : ''}${now ? ' is-now' : ''}${s.status ? ' is-' + s.status : ''}" data-open="${s.id}"
      style="top:${y(a) + 1}px;height:${h}px" aria-label="${esc(s.title || 'Sans titre')}, ${s.start} à ${s.end}${s.status ? ', ' + STATUS_TEXT[s.status] : ''}. Modifier">
      ${st}<span class="tl-title">${esc(s.title) || 'Sans titre'}</span><span class="tl-time">${s.start} – ${s.end}</span></button>`;
  }).join('');
  const nowLine = isToday && nm >= from && nm <= to
    ? `<div class="tl-now" style="top:${y(nm)}px" aria-hidden="true"><span>${fromMin(nm)}</span></div>` : '';
  return `<div class="timeline" style="height:${y(to) + 12}px">${hours}<div class="tl-lane">${blocks}</div>${nowLine}</div>`;
}

/* ---------- Panneau de modification rapide d'un créneau ---------- */
function openSlotSheet(date, id, after, opener) {
  const day = dayOf(date);
  const s = day.slots.find((x) => x.id === id); if (!s) return;
  let status = s.status;
  const dlg = $('#sheet');
  const opts = S.categories.map((c) => `<option value="${c.id}" ${c.id === s.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  dlg.innerHTML = `<form method="dialog" class="sheet-body">
    <div class="sheet-head"><h2 id="sheet-t">Modifier l’activité</h2>
      <button type="button" class="btn-icon" data-close aria-label="Fermer">${icon('cross')}</button></div>
    <p class="hint">${longDate(date)} · ce changement ne touche que ce jour.</p>
    <label class="field"><span>Catégorie</span><select name="category">${opts}</select></label>
    <div class="ed-times">
      <label class="field"><span>Début</span><input class="hm" name="start" inputmode="numeric" maxlength="5" value="${s.start}"></label>
      <label class="field"><span>Fin</span><input class="hm" name="end" inputmode="numeric" maxlength="5" value="${s.end}"></label>
      <label class="field grow"><span>Activité</span><input name="title" value="${esc(s.title)}" required></label>
    </div>
    <fieldset class="sheet-status"><legend>As-tu fait cette activité&#8239;?</legend>
      ${STATUS.map(([v, ic, label]) => `<button type="button" class="btn st-choice st-${v}" data-v="${v}" aria-pressed="${status === v}">${icon(ic)}${label}</button>`).join('')}
    </fieldset>
    <label class="field"><span>Note sur cette activité</span>
      <textarea name="note" rows="3" placeholder="Ex. sourate révisée, page du cours, ce qui a bloqué…">${esc(s.note || '')}</textarea></label>
    <p class="field-error" id="sheet-err" hidden></p>
    <div class="actions sheet-actions">
      <button type="submit" class="btn btn-primary" value="save">Enregistrer</button>
      <button type="button" class="btn btn-quiet btn-del" data-del>${icon('trash')}Supprimer de ce jour</button>
    </div>
  </form>`;
  const f = $('form', dlg);
  const close = () => { dlg.close(); opener?.isConnected && opener.focus(); };
  dlg.querySelector('[data-close]').onclick = close;
  dlg.querySelectorAll('.st-choice').forEach((b) => b.onclick = () => {
    status = status === b.dataset.v ? null : b.dataset.v;
    dlg.querySelectorAll('.st-choice').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === status)));
  });
  dlg.querySelector('[data-del]').onclick = () => {
    const d = materialize(date); const i = d.slots.findIndex((x) => x.id === id);
    const [removed] = d.slots.splice(i, 1); touch(date); dlg.close(); after();
    toast(`« ${removed.title || 'Créneau'} » retiré de ce jour.`, { label: 'Annuler', run: () => { d.slots.splice(i, 0, removed); touch(date); after(); } });
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const start = normHM(f.start.value), end = normHM(f.end.value);
    const err = $('#sheet-err', dlg);
    const fail = (m, el) => { err.textContent = m; err.hidden = false; el.focus(); };
    if (!f.title.value.trim()) return fail('Donne un nom à l’activité.', f.title);
    if (!start) return fail('Heure de début non reconnue. Exemple : 5h30.', f.start);
    if (!end) return fail('Heure de fin non reconnue. Exemple : 6h20.', f.end);
    if (toMin(end) <= toMin(start)) return fail('L’heure de fin doit venir après le début.', f.end);
    const d = materialize(date); const t = d.slots.find((x) => x.id === id);
    Object.assign(t, { title: f.title.value.trim(), start, end, category: f.category.value, status, note: f.note.value.trim() });
    sortSlots(d.slots); touch(date); dlg.close(); after();
    toast('Activité modifiée pour ce jour.');
  };
  dlg.showModal();
  f.title.focus(); f.title.select();
}

function announce(msg) { const a = $('#announce'); a.textContent = ''; setTimeout(() => (a.textContent = msg), 50); }

/* ------------------------------------------------------------------ *
 *  Vue : Jour                                                        *
 * ------------------------------------------------------------------ */
function onboardingHTML() {
  if (localStorage.getItem('planning.onboarded')) return '';
  return `<section class="onboarding" aria-labelledby="ob-t">
    <h2 id="ob-t">Pour bien commencer</h2>
    <ol>
      <li><a href="#modeles">Vérifie tes horaires</a> : tes deux feuilles sont déjà recopiées, corrige ce qui ne va pas.</li>
      <li><a href="#reglages">Active les rappels</a> pour recevoir la notification de ${S.settings.eveningTime} et celles de chaque créneau.</li>
      <li>Si tu utilises aussi un PC, <a href="#reglages">relie-le avec ton code</a>.</li>
    </ol>
    <p class="hint">Perdu&#8239;? Tout est expliqué dans <a href="#aide">Plus › Aide</a>.</p>
    <button type="button" class="btn btn-quiet" id="obDone">Compris, masquer</button>
  </section>`;
}

function viewJour(params) {
  const date = params.get('d') || today();
  const day = dayOf(date);
  const tomorrow = addDays(today(), 1);
  const rel = date === today() ? 'Aujourd’hui' : date === tomorrow ? 'Demain' : date === addDays(today(), -1) ? 'Hier' : '';
  const lateHint = date === today() && nowMin() >= toMin(S.settings.eveningTime) - 60 && !S.days[tomorrow]?.planned;
  const tplName = day.fromTemplate || templateFor(S, parseYmd(date).getDay()).name;
  const mode = localStorage.getItem('planning.mode') || 'list';
  const draw = (d) => (mode === 'timeline' ? timelineHTML(date, d) : timetableHTML(date, d));

  $('#view').innerHTML = `
    <div class="pagehead">
      <div>
        <h1 tabindex="-1">${longDate(date)}</h1>
        ${rel ? `<p class="sub">${rel}</p>` : ''}
      </div>
      <nav class="daynav" aria-label="Changer de semaine">
        ${date !== today() ? `<a class="btn btn-quiet" href="#jour">Aujourd’hui</a>` : ''}
        <a class="btn-icon" href="#jour?d=${addDays(date, -7)}" aria-label="Semaine précédente">${icon('left')}</a>
        <a class="btn-icon" href="#jour?d=${addDays(date, 7)}" aria-label="Semaine suivante">${icon('right')}</a>
      </nav>
    </div>
    ${weekStripHTML(date)}
    <div id="score">${scoreHTML(day)}</div>
    ${lateHint ? `<p class="notice">Il est l’heure du bilan. <a href="#soir">Fais le point et prépare demain</a>.</p>` : ''}
    ${!day.planned && day.slots.length ? `<p class="hint">Journée reprise du modèle « ${esc(tplName)} ».</p>` : ''}
    ${date === today() ? onboardingHTML() : ''}
    <div class="viewbar">
      <div class="seg" role="group" aria-label="Affichage">
        <button type="button" data-mode="list" aria-pressed="${mode === 'list'}">Liste</button>
        <button type="button" data-mode="timeline" aria-pressed="${mode === 'timeline'}">Chronologie</button>
      </div>
      <span class="viewbar-links">
        <button type="button" class="btn btn-quiet" id="toNote">${icon('note')}Note du jour</button>
        <a class="btn btn-quiet" href="#plan?d=${date}">${icon('edit')}Modifier</a>
      </span>
    </div>
    <div id="slots">${draw(day)}</div>
    <section class="block">
      <label class="field"><span class="h2">Note du jour</span>
        <span class="hint">Pour une note sur une seule activité, touche son nom dans la liste.</span>
        <textarea id="note" placeholder="Ce qui a aidé, ce qui a bloqué, ce que tu veux retenir…">${esc(day.note)}</textarea></label>
    </section>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = draw(d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { localStorage.setItem('planning.mode', b.dataset.mode); viewJour(params); });
  if (mode === 'timeline' && date === today() && !viewJour.scrolled) { viewJour.scrolled = true; $('.tl-now')?.scrollIntoView({ block: 'center' }); }
  $('#note').oninput = (e) => { materialize(date).note = e.target.value; touch(date); };
  $('#toNote').onclick = () => { $('#note').scrollIntoView({ block: 'center' }); $('#note').focus({ preventScroll: true }); };
  $('#obDone')?.addEventListener('click', () => { localStorage.setItem('planning.onboarded', '1'); $('.onboarding').remove(); });
}

/* ------------------------------------------------------------------ *
 *  Planificateur (pour une date)                                     *
 * ------------------------------------------------------------------ */
const drafts = {};

function mountPlanner(box, date, onSaved) {
  if (!drafts[date]) drafts[date] = clone(dayOf(date).slots);
  const tplOpts = S.templates.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  box.innerHTML = `
    <div class="tools">
      <label class="field"><span>Partir d’un modèle</span>
        <select id="tplPick"><option value="">Choisir…</option>${tplOpts}</select></label>
      <button type="button" class="btn btn-quiet" id="copyPrev">${icon('copy')}Reprendre la veille</button>
    </div>
    <div id="editor"></div>
    <div class="commit">
      <button type="button" class="btn btn-primary" id="validate">Valider le planning du ${longDate(date)}</button>
      <label class="check"><input type="checkbox" id="saveTpl"> Utiliser aussi ce planning pour tous les ${weekdayName(date)}s</label>
    </div>`;
  const ed = $('#editor', box);
  const draw = () => mountEditor(ed, drafts[date], () => {});
  draw();
  $('#tplPick', box).onchange = (e) => {
    const t = S.templates.find((x) => x.id === e.target.value); if (!t) return;
    const prev = drafts[date];
    drafts[date] = t.slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    e.target.value = '';
    toast(`Modèle « ${t.name} » chargé.`, { label: 'Annuler', run: () => { drafts[date] = prev; draw(); } });
  };
  $('#copyPrev', box).onclick = () => {
    const prev = drafts[date];
    drafts[date] = dayOf(addDays(date, -1)).slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    toast('Planning de la veille repris.', { label: 'Annuler', run: () => { drafts[date] = prev; draw(); } });
  };
  $('#validate', box).onclick = () => {
    const slots = sortSlots(drafts[date]);
    const bad = problems(slots);
    if (Object.keys(bad).length) {
      draw();
      $('.ed.bad input', ed)?.focus();
      toast('Corrige les horaires signalés en rouge avant de valider.');
      return;
    }
    const prev = S.days[date] || {};
    S.days[date] = { date, planned: true, note: prev.note || '', slots: clone(slots), updatedAt: Date.now() };
    if ($('#saveTpl', box).checked) {
      const t = templateFor(S, parseYmd(date).getDay());
      t.slots = slots.map((s) => ({ id: uid(), start: s.start, end: s.end, title: s.title, category: s.category }));
      touch('templates');
    }
    delete drafts[date];
    touch(date);
    toast(`Planning du ${longDate(date)} validé.`);
    onSaved();
  };
}

function viewPlan(params) {
  const date = params.get('d') || addDays(today(), 1);
  $('#view').innerHTML = `
    <div class="pagehead">
      <div><h1 tabindex="-1">Planifier le ${longDate(date)}</h1></div>
      <label class="field"><span>Autre date</span><input type="date" id="pickDate" value="${date}"></label>
    </div>
    ${S.days[date]?.planned ? '<p class="hint">Cette journée est déjà validée. Tes changements la remplaceront.</p>' : ''}
    <div id="planner"></div>
    <div class="actions"><a class="btn btn-quiet" href="#jour?d=${date}">${icon('left')}Retour sans enregistrer</a></div>`;
  $('#pickDate').onchange = (e) => { if (e.target.value) location.hash = `#plan?d=${e.target.value}`; };
  mountPlanner($('#planner'), date, () => { location.hash = `#jour?d=${date}`; });
}

/* ------------------------------------------------------------------ *
 *  Vue : Soir (bilan + demain)                                       *
 * ------------------------------------------------------------------ */
function viewSoir() {
  const date = today(); const tomorrow = addDays(date, 1);
  const day = dayOf(date);
  $('#view').innerHTML = `
    <div class="pagehead"><div><h1 tabindex="-1">Bilan et demain</h1></div></div>
    <section class="block" aria-labelledby="b1">
      <h2 id="b1"><span class="step">1</span>As-tu fait ce que tu avais prévu&#8239;?</h2>
      <p class="hint">${longDate(date)}</p>
      <div id="score">${scoreHTML(day)}</div>
      <div id="slots">${timetableHTML(date, day)}</div>
      <div class="actions">
        <button type="button" class="btn btn-quiet" id="allDone">Tout marquer « terminé »</button>
        <button type="button" class="btn btn-quiet" id="restMissed">Le reste : « pas fait »</button>
      </div>
      <label class="field"><span>Note : qu’est-ce qui a aidé ou bloqué&#8239;?</span>
        <textarea id="note">${esc(day.note)}</textarea></label>
    </section>
    <section class="block" aria-labelledby="b2">
      <h2 id="b2"><span class="step">2</span>Demain, ${longDate(tomorrow)}</h2>
      ${S.days[tomorrow]?.planned ? '<p class="hint">Déjà validé. Tu peux encore le modifier.</p>' : '<p class="hint">Pré-rempli avec ton modèle habituel. Change ce qui doit l’être.</p>'}
      <div id="planner"></div>
    </section>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = timetableHTML(date, d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  const bulk = (fn, msg) => {
    const d = materialize(date); const before = clone(d.slots);
    d.slots.forEach(fn); touch(date); refresh();
    toast(msg, { label: 'Annuler', run: () => { d.slots = before; touch(date); refresh(); } });
  };
  $('#allDone').onclick = () => bulk((s) => { s.status = 'done'; }, 'Tout est marqué « terminé ».');
  $('#restMissed').onclick = () => bulk((s) => { if (!s.status) s.status = 'missed'; }, 'Le reste est marqué « pas fait ».');
  $('#note').oninput = (e) => { materialize(date).note = e.target.value; touch(date); };
  mountPlanner($('#planner'), tomorrow, () => { location.hash = `#jour?d=${tomorrow}`; });
}

/* ------------------------------------------------------------------ *
 *  Vue : Bilan                                                       *
 * ------------------------------------------------------------------ */
function viewStats(params) {
  const n = Number(params.get('n') || 7);
  const end = today();
  const dates = []; for (let i = n - 1; i >= 0; i--) dates.push(addDays(end, -i));
  const tracked = dates.filter((d) => S.days[d] || d === end);
  let met = 0, sumPct = 0; const perCat = {};
  for (const d of tracked) {
    const day = dayOf(d); const sc = scoreOf(day.slots);
    sumPct += sc.pct; if (goalReached(sc)) met++;
    for (const s of day.slots) {
      const c = (perCat[s.category] ||= { pts: 0, total: 0 });
      c.total++; c.pts += s.status === 'done' ? 1 : s.status === 'partial' ? 0.5 : 0;
    }
  }
  let streak = 0; let d = end;
  if (!goalReached(scoreOf(dayOf(d).slots))) d = addDays(d, -1);
  while (S.days[d] && goalReached(scoreOf(S.days[d].slots))) { streak++; d = addDays(d, -1); }
  const avg = tracked.length ? Math.round(sumPct / tracked.length) : 0;
  const goal = Number(S.settings.goalPct);

  const last = dates.slice(-14);
  const chart = `<figure class="chart">
    <figcaption>Réalisation jour par jour (la ligne marque ton objectif de ${pct(goal)})</figcaption>
    <div class="cols" style="--goal:${goal}%">
      ${last.map((dd) => {
        const has = S.days[dd] || dd === end; const sc = scoreOf(dayOf(dd).slots);
        const label = `${longDate(dd)} : ${has ? pct(sc.pct) + (goalReached(sc) ? ', objectif atteint' : '') : 'non suivi'}`;
        return `<a class="col${has ? '' : ' is-empty'}${has && goalReached(sc) ? ' is-ok' : ''}" href="#jour?d=${dd}" aria-label="${label}" title="${label}">
          <span class="bar" style="height:${has ? Math.max(sc.pct, 2) : 0}%"></span>
          <span class="lbl">${parseYmd(dd).getDate()}</span></a>`;
      }).join('')}
    </div></figure>`;
  const rows = Object.entries(perCat).sort((a, b) => b[1].total - a[1].total).map(([id, v]) => {
    const p = Math.round((v.pts / v.total) * 100);
    return `<tr><th scope="row">${esc(catName(id))}</th><td class="hbar"><span style="width:${p}%"></span></td><td class="num">${pct(p)}</td></tr>`;
  }).join('');
  const seg = (k, l) => `<a href="#stats?n=${k}" ${n === k ? 'aria-current="page"' : ''}>${l}</a>`;

  $('#view').innerHTML = `
    <div class="pagehead"><div><h1 tabindex="-1">Est-ce que je tiens mon planning&#8239;?</h1></div></div>
    <nav class="seg" aria-label="Période">${seg(7, '7 jours')}${seg(30, '30 jours')}${seg(90, '90 jours')}</nav>
    ${tracked.length && tracked.some((dd) => scoreOf(dayOf(dd).slots).total - scoreOf(dayOf(dd).slots).unset > 0) ? `
    <p class="lead"><span class="big">${pct(avg)}</span> de ce que tu avais prévu a été terminé sur les ${n} derniers jours.</p>
    <p>Objectif atteint <strong>${met} jour${met > 1 ? 's' : ''} sur ${tracked.length}</strong> suivis.
      ${streak ? `Tu enchaînes <strong>${streak} jour${streak > 1 ? 's' : ''}</strong> réussis d’affilée.` : 'Pas de série en cours : la prochaine journée réussie en lance une.'}</p>
    ${chart}
    <h2>Par activité</h2>
    <table class="bytype"><tbody>${rows}</tbody></table>`
    : `<p class="empty">Pas encore de bilan à afficher. Coche tes activités sur l’écran <a href="#jour">Jour</a> : les résultats apparaîtront ici dès le premier soir.</p>`}`;
}

/* ------------------------------------------------------------------ *
 *  Vue : Modèles                                                     *
 * ------------------------------------------------------------------ */
function viewModeles() {
  const v = $('#view');
  v.innerHTML = `
    <div class="pagehead"><div><h1 tabindex="-1">Mes semaines types</h1></div></div>
    <p class="hint">Chaque jour part de son modèle. Ce que tu changes ici vaut pour les prochains jours non validés.</p>
    ${S.templates.map((t, ti) => `
      <section class="block tpl" data-t="${ti}" aria-label="Modèle ${esc(t.name)}">
        <div class="tpl-head">
          <label class="field grow"><span>Nom du modèle</span><input class="tname h2-input" value="${esc(t.name)}"></label>
          <button type="button" class="btn-icon tdup" aria-label="Dupliquer « ${esc(t.name)} »" title="Dupliquer">${icon('copy')}</button>
          <button type="button" class="btn-icon tdel" aria-label="Supprimer « ${esc(t.name)} »" title="Supprimer">${icon('trash')}</button>
        </div>
        <fieldset class="days"><legend>Jours concernés</legend>
          ${DAY_LABELS.map(([d, l]) => `<label class="day"><input type="checkbox" class="tday" value="${d}" ${t.days.includes(d) ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </fieldset>
        <div class="teditor"></div>
      </section>`).join('')}
    <div class="actions"><button type="button" class="btn" id="addTpl">${icon('plus')}Nouveau modèle</button></div>
    <section class="block" aria-labelledby="cat-t">
      <h2 id="cat-t">Catégories</h2>
      <p class="hint">Elles servent à regrouper les activités dans le bilan.</p>
      <ul id="cats" class="catlist"></ul>
      <div class="actions"><button type="button" class="btn" id="addCat">${icon('plus')}Ajouter une catégorie</button></div>
    </section>`;

  S.templates.forEach((t, ti) => {
    const card = v.querySelector(`[data-t="${ti}"]`);
    mountEditor($('.teditor', card), t.slots, () => touch('templates'));
    $('.tname', card).oninput = (e) => { t.name = e.target.value; touch('templates'); };
    card.querySelectorAll('.tday').forEach((cb) => cb.onchange = () => {
      const d = +cb.value;
      if (cb.checked) {
        const other = S.templates.find((o) => o !== t && o.days.includes(d));
        S.templates.forEach((o) => { o.days = o.days.filter((x) => x !== d); });
        t.days.push(d);
        if (other) toast(`Ce jour quitte « ${other.name} » pour « ${t.name} ».`);
      } else t.days = t.days.filter((x) => x !== d);
      touch('templates'); viewModeles();
    });
    $('.tdup', card).onclick = () => {
      S.templates.push({ ...clone(t), id: uid(), name: t.name + ' (copie)', days: [] });
      touch('templates'); viewModeles();
    };
    $('.tdel', card).onclick = () => {
      if (S.templates.length < 2) return toast('Garde au moins un modèle : chaque jour en a besoin.');
      const [removed] = S.templates.splice(ti, 1); touch('templates'); viewModeles();
      toast(`Modèle « ${removed.name} » supprimé.`, { label: 'Annuler', run: () => { S.templates.splice(ti, 0, removed); touch('templates'); viewModeles(); } });
    };
  });
  $('#addTpl').onclick = () => { S.templates.push({ id: uid(), name: 'Nouveau modèle', days: [], slots: [] }); touch('templates'); viewModeles(); };

  const drawCats = () => {
    $('#cats').innerHTML = S.categories.map((c, i) => `
      <li data-c="${i}"><label class="field grow"><span class="sr-only">Nom de la catégorie</span><input class="cname" value="${esc(c.name)}"></label>
        <button type="button" class="btn-icon cdel" aria-label="Supprimer la catégorie « ${esc(c.name)} »">${icon('trash')}</button></li>`).join('');
  };
  drawCats();
  $('#cats').oninput = (e) => {
    const i = e.target.closest('[data-c]')?.dataset.c; if (i == null) return;
    S.categories[i].name = e.target.value; touch('categories');
  };
  $('#cats').onclick = (e) => {
    const b = e.target.closest('.cdel'); if (!b) return;
    const i = +b.closest('[data-c]').dataset.c;
    const [removed] = S.categories.splice(i, 1); touch('categories'); drawCats();
    toast(`Catégorie « ${removed.name} » supprimée.`, { label: 'Annuler', run: () => { S.categories.splice(i, 0, removed); touch('categories'); drawCats(); } });
  };
  $('#addCat').onclick = () => {
    S.categories.push({ id: uid(), name: '' }); touch('categories'); drawCats();
    const inputs = $('#cats').querySelectorAll('input'); inputs[inputs.length - 1].focus();
  };
}

/* ------------------------------------------------------------------ *
 *  Vue : Réglages                                                    *
 * ------------------------------------------------------------------ */
const pushOn = () => localStorage.getItem('planning.push') === syncId;

function notifState() {
  if (!('Notification' in window)) return 'Ce navigateur ne gère pas les notifications.';
  if (pushOn()) return 'Rappels actifs sur cet appareil, même quand l’app est fermée.';
  if (Notification.permission === 'denied') return 'Notifications bloquées. Autorise-les dans les réglages du navigateur pour ce site, puis réessaie.';
  if (Notification.permission === 'granted') return 'Rappels actifs seulement quand l’app est ouverte.';
  return 'Rappels pas encore activés sur cet appareil.';
}

function viewReglages() {
  const st = S.settings;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#view').innerHTML = `
    <p class="crumb"><a href="#plus">${icon('left')}Plus</a></p>
    <div class="pagehead"><div><h1 tabindex="-1">Réglages</h1><p class="sub">Rappels, objectif, téléphone et PC, sauvegarde</p></div></div>

    <section class="block" aria-labelledby="r1">
      <h2 id="r1">Rappels</h2>
      <p>${notifState()}</p>
      ${server.checked && !server.push ? '<p class="hint">Le serveur de rappels n’est pas configuré : les notifications ne partiront que si l’app est ouverte.</p>' : ''}
      ${isIOS && !standalone ? '<p class="notice">Sur iPhone : touche Partager puis « Sur l’écran d’accueil », et ouvre l’app depuis cette icône. Sinon iOS n’envoie pas de rappels.</p>' : ''}
      <div class="actions">
        ${pushOn() ? '' : '<button type="button" class="btn btn-primary" id="enable">Recevoir les rappels sur cet appareil</button>'}
        <button type="button" class="btn btn-quiet" id="test">Envoyer un rappel d’essai</button>
      </div>
      <div class="form">
        <label class="check"><input type="checkbox" id="eveningOn" ${st.eveningOn !== false ? 'checked' : ''}> Rappel du soir pour faire le bilan et préparer demain</label>
        <label class="field inline"><span>Heure du rappel du soir</span>
          <input class="hm" inputmode="numeric" maxlength="5" id="eveningTime" value="${st.eveningTime}"></label>
        <label class="check"><input type="checkbox" id="slotReminders" ${st.slotReminders !== false ? 'checked' : ''}> Rappel au début de chaque activité</label>
        <label class="field inline"><span>Moment du rappel</span>
          <select id="reminderLead">${[0, 5, 10, 15].map((m) => `<option value="${m}" ${+st.reminderLead === m ? 'selected' : ''}>${m ? m + ' min avant' : 'à l’heure pile'}</option>`).join('')}</select></label>
      </div>
    </section>

    <section class="block" aria-labelledby="r2">
      <h2 id="r2">Objectif</h2>
      <label class="field inline"><span>Une journée est réussie à partir de</span>
        <select id="goalPct">${[100, 90, 80, 70].map((p) => `<option value="${p}" ${+st.goalPct === p ? 'selected' : ''}>${pct(p)}</option>`).join('')}</select></label>
      <p class="hint">Terminé compte pour 1, partiel pour ½, pas fait pour 0.</p>
    </section>

    <section class="block" aria-labelledby="r3">
      <h2 id="r3">Téléphone et PC</h2>
      ${server.ok ? '' : '<p class="hint">Pas de serveur joignable : tes données restent sur cet appareil pour le moment.</p>'}
      <p>Ton code de synchronisation :</p>
      <p class="code-row"><code id="code">${syncId}</code>
        <button type="button" class="btn btn-quiet" id="copy">${icon('copy')}Copier</button></p>
      <p class="hint">Sur l’autre appareil, colle ce code ci-dessous pour retrouver les mêmes plannings. Ne le partage pas.</p>
      <label class="field"><span>Code d’un autre appareil</span>
        <input id="newCode" autocomplete="off" spellcheck="false"></label>
      <div class="actions"><button type="button" class="btn" id="useCode">Relier cet appareil</button></div>
    </section>

    <section class="block" aria-labelledby="r4">
      <h2 id="r4">Fuseau horaire</h2>
      <label class="field"><span>Utilisé pour l’heure des rappels</span><input id="timezone" value="${esc(st.timezone)}"></label>
    </section>

    <section class="block" aria-labelledby="r5">
      <h2 id="r5">Sauvegarde</h2>
      <div class="actions">
        <button type="button" class="btn" id="export">Télécharger une copie</button>
        <label class="btn">Restaurer une copie<input type="file" id="import" accept="application/json" class="sr-only"></label>
      </div>
      <details class="danger-zone"><summary>Repartir de zéro</summary>
        <p>Les modèles et réglages reviennent à ceux de tes feuilles. L’historique des jours est gardé.</p>
        <button type="button" class="btn btn-danger" id="reset">Remettre les modèles d’origine</button>
      </details>
    </section>`;

  const setS = (k, val, msg) => { S.settings[k] = val; touch('settings'); if (msg) toast(msg); };
  $('#eveningOn').onchange = (e) => setS('eveningOn', e.target.checked);
  $('#eveningTime').onchange = (e) => {
    const v = normHM(e.target.value);
    if (!v) { toast('Heure non reconnue. Écris par exemple 23:00 ou 22h30.'); e.target.value = S.settings.eveningTime; return; }
    e.target.value = v; setS('eveningTime', v, `Rappel du soir à ${v}.`);
  };
  $('#slotReminders').onchange = (e) => setS('slotReminders', e.target.checked);
  $('#reminderLead').onchange = (e) => setS('reminderLead', +e.target.value);
  $('#goalPct').onchange = (e) => setS('goalPct', +e.target.value);
  $('#timezone').onchange = (e) => {
    try { new Intl.DateTimeFormat('fr', { timeZone: e.target.value }); setS('timezone', e.target.value, 'Fuseau horaire enregistré.'); }
    catch { toast('Fuseau inconnu. Exemple valide : Africa/Dakar.'); e.target.value = S.settings.timezone; }
  };
  $('#enable')?.addEventListener('click', enableNotifications);
  $('#test').onclick = testNotification;
  $('#copy').onclick = () => navigator.clipboard?.writeText(syncId).then(() => toast('Code copié.'), () => toast('Copie impossible : sélectionne le code à la main.'));
  $('#useCode').onclick = async () => {
    const code = $('#newCode').value.trim();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return toast('Ce code n’a pas le bon format. Copie-le à nouveau depuis l’autre appareil.');
    if (!server.ok) return toast('Serveur injoignable. Vérifie ta connexion puis réessaie.');
    try {
      const r = await fetch(`/api/state/${code}`); const { state } = await r.json();
      if (!state) return toast('Aucun planning trouvé pour ce code. Vérifie qu’il est complet.');
      syncId = code; localStorage.setItem('planning.syncId', code);
      S = mergeStates(S, state); persist();
      if ('Notification' in window && Notification.permission === 'granted' && server.push) await subscribePush();
      await syncNow(); toast('Appareil relié. Les plannings sont maintenant partagés.'); render();
    } catch { toast('La liaison a échoué. Vérifie ta connexion puis réessaie.'); }
  };
  $('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
    a.download = `planning-${today()}.json`; a.click();
  };
  $('#import').onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!data.templates || !data.days) throw 0;
      S = data; const now = Date.now(); S.meta = { templates: now, categories: now, settings: now };
      persist(); syncNow(); toast('Copie restaurée.'); render();
    } catch { toast('Ce fichier n’est pas une copie de Mon Planning.'); }
  };
  $('#reset').onclick = () => {
    if (!confirm('Remettre les modèles et réglages d’origine\u202f? Cette action ne peut pas être annulée.')) return;
    const d = defaults(); const now = Date.now();
    S = { ...d, days: S.days, meta: { templates: now, categories: now, settings: now } };
    persist(); syncNow(); toast('Modèles d’origine remis.'); render();
  };
}

/* ------------------------------------------------------------------ *
 *  Notifications                                                     *
 * ------------------------------------------------------------------ */
function b64uToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function subscribePush() {
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await (await fetch('/api/vapid')).json();
  let sub = await reg.pushManager.getSubscription();
  if (sub && sub.options?.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey);
    if (cur.join() !== b64uToBytes(publicKey).join()) { await sub.unsubscribe(); sub = null; }
  }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
  const r = await fetch(`/api/sub/${syncId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
  if (!r.ok) throw new Error('le serveur a refusé l’abonnement');
  localStorage.setItem('planning.push', syncId);
}

async function enableNotifications() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return toast('Ce navigateur ne gère pas les notifications. Essaie Chrome, ou Safari depuis l’écran d’accueil.');
  const p = await Notification.requestPermission();
  if (p !== 'granted') return toast('Notifications refusées. Autorise-les dans les réglages du navigateur pour ce site.');
  S.settings.timezone ||= Intl.DateTimeFormat().resolvedOptions().timeZone; touch('settings');
  if (server.push) {
    try { await subscribePush(); await syncNow(); toast('Rappels activés sur cet appareil.'); }
    catch (e) { toast(`Activation impossible (${e.message}). Vérifie ta connexion puis réessaie.`); }
  } else toast('Rappels activés quand l’app est ouverte.');
  viewReglages();
}

async function localNotify(title, body, url = '/#jour', tag) {
  const reg = await navigator.serviceWorker?.ready;
  if (reg && Notification.permission === 'granted') reg.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/badge.png', data: { url } });
}

async function testNotification() {
  try {
    if (pushOn() && server.push) {
      const r = await fetch(`/api/test/${syncId}`, { method: 'POST' }); const { sent } = await r.json();
      toast(sent ? 'Rappel d’essai envoyé. Il arrive dans quelques secondes.' : 'Aucun appareil abonné. Active d’abord les rappels.');
    } else if ('Notification' in window && Notification.permission === 'granted') localNotify('Rappel d’essai', 'Les rappels fonctionnent sur cet appareil.', '/#jour', 'test');
    else toast('Active d’abord les rappels avec le bouton au-dessus.');
  } catch { toast('Envoi impossible. Vérifie ta connexion.'); }
}

// Rappels locaux quand l'app est ouverte et que le push serveur n'est pas actif.
const fired = new Set();
function localTick() {
  if (pushOn() || !('Notification' in window) || Notification.permission !== 'granted') return;
  const st = S.settings; const d = today(); const m = nowMin();
  const fire = (key, ...args) => { if (!fired.has(key)) { fired.add(key); localNotify(...args); } };
  if (st.eveningOn !== false && m === toMin(st.eveningTime)) fire('soir' + d, 'Prépare ta journée de demain', 'Fais le bilan d’aujourd’hui, puis valide le planning de demain.', '/#soir', 'soir');
  if (st.slotReminders !== false) for (const s of dayOf(d).slots) {
    if (toMin(s.start) - Number(st.reminderLead || 0) === m) fire(d + s.start, `${s.start} · ${s.title}`, `Jusqu’à ${s.end}`, '/#jour', 'slot');
  }
}

/* ------------------------------------------------------------------ *
 *  Routeur                                                           *
 * ------------------------------------------------------------------ */
const routes = { jour: viewJour, plan: viewPlan, soir: viewSoir, stats: viewStats, modeles: viewModeles, reglages: viewReglages,
  plus: () => viewPage(pagePlus()), aide: () => viewPage(pageAide()), temps: () => viewPage(pageTemps()), apropos: () => viewPage(pageApropos()) };
const TITLES = { jour: 'Jour', plan: 'Planifier', soir: 'Bilan et demain', stats: 'Progrès', modeles: 'Modèles', reglages: 'Réglages', plus: 'Plus', aide: 'Aide', temps: 'Gérer son temps', apropos: 'À propos' };
const UNDER_PLUS = ['plus', 'reglages', 'aide', 'temps', 'apropos'];
function viewPage(html) { $('#view').innerHTML = html; }

function render() {
  const [name, query] = (location.hash.slice(1) || 'jour').split('?');
  const view = routes[name] ? name : 'jour';
  const tab = view === 'plan' ? 'jour' : UNDER_PLUS.includes(view) ? 'plus' : view;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = `${TITLES[view]} · Mon Planning`;
  routes[view](new URLSearchParams(query || ''));
}

// Icônes de la barre d'onglets
document.querySelectorAll('.tabs a').forEach((a) => a.insertAdjacentHTML('afterbegin', icon(a.dataset.icon)));

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); $('#view h1')?.focus({ preventScroll: true }); });
window.addEventListener('online', syncNow);
window.addEventListener('offline', () => setSync('offline'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncNow(); if (location.hash.startsWith('#jour') || !location.hash) render(); } });
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.url) location.hash = new URL(e.data.url, location.origin).hash; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
setSync('local');
render();
setInterval(localTick, 20000);
setInterval(() => {
  if (!document.hidden && (location.hash.startsWith('#jour') || !location.hash) && !document.activeElement?.matches('input, textarea, select, button')) render();
}, 60000);
checkServer().then(() => { syncNow(); if (location.hash.startsWith('#reglages')) render(); });
