import { toMin, fromMin, templateFor, scoreOf, mergeStates } from './shared.js';
import { icon } from './icons.js';
import { pagePlus, pageAide, pageTemps, pageApropos } from './pages.js';
import { viewAdmin } from './admin.js';
import { t, q, fmtDate, fmtPct, setLang, detectLang, lang, LANGS } from './i18n.js';
import { applyTheme, ACCENTS, DEFAULT_THEME, OLD_DEFAULT, CAT_COLORS, catColorOf, paletteFor, isValidHex, resolveMode } from './theme.js';

/* ------------------------------------------------------------------ *
 *  Données par défaut (reprises des feuilles manuscrites)            *
 * ------------------------------------------------------------------ */
const uid = () => Math.random().toString(36).slice(2, 10);
const sl = (start, end, title, category) => ({ id: uid(), start, end, title, category });

// Premier lancement : une semaine d'exemple, dans la langue de l'appareil, à remplacer par ses propres horaires.
function defaults() {
  const c = (id) => ({ id, name: t('def.cat.' + id), color: catColorOf({ id }) });
  const x = (start, end, k, category) => sl(start, end, t('def.s.' + k), category);
  return {
    version: 2,
    meta: { templates: 1, categories: 1, settings: 1 },
    categories: ['travail', 'etudes', 'priere', 'sport', 'repas', 'repos', 'perso', 'autre'].map(c),
    templates: [
      {
        id: 'semaine', name: t('def.tpl.week'), days: [1, 2, 3, 4, 5],
        slots: [
          x('07:00', '07:45', 'wake', 'repas'),
          x('08:00', '12:00', 'work', 'travail'),
          x('12:00', '13:00', 'lunch', 'repas'),
          x('13:00', '17:00', 'work', 'travail'),
          x('17:30', '18:30', 'sport', 'sport'),
          x('19:30', '20:15', 'dinner', 'repas'),
          x('20:30', '21:30', 'study', 'etudes'),
          x('21:30', '22:30', 'free', 'repos'),
        ],
      },
      {
        id: 'weekend', name: t('def.tpl.weekend'), days: [6, 0],
        slots: [
          x('08:30', '09:15', 'breakfast', 'repas'),
          x('09:30', '11:30', 'project', 'perso'),
          x('11:30', '13:00', 'home', 'perso'),
          x('13:00', '14:00', 'lunch', 'repas'),
          x('15:00', '17:00', 'free', 'repos'),
          x('19:30', '20:15', 'dinner', 'repas'),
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
      lang: '',
      theme: { ...DEFAULT_THEME },
    },
    days: {},
  };
}

/* ------------------------------------------------------------------ *
 *  Stockage local + synchronisation                                  *
 * ------------------------------------------------------------------ */
const KEY = 'planning.v1';
setLang(localStorage.getItem('planning.lang') || detectLang()); // avant defaults(), qui est traduit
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

function setSync(k) { const el = document.getElementById('sync'); el.textContent = t('sync.' + k); el.dataset.state = k; }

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

/* ---------- Compte facultatif (connexion par code reçu par email) ---------- */
let session = (() => { try { return JSON.parse(localStorage.getItem('planning.session')); } catch { return null; } })();
let me = null; // { email, userId, isAdmin, premiumUntil } une fois vérifié par le serveur
const saveSession = (x) => { session = x; if (x) localStorage.setItem('planning.session', JSON.stringify(x)); else localStorage.removeItem('planning.session'); };

async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && session) { saveSession(null); me = null; }
  if (!r.ok) throw new Error(data.error || String(r.status));
  return data;
}
async function refreshMe() {
  if (!session?.token || !server.ok) return;
  try { me = await api('/api/me'); } catch { me = null; }
}

// Cet appareil rejoint les données d'un identifiant (compte ou code d'un autre appareil) en gardant ses changements.
async function adoptUserId(id) {
  if (id === syncId) return;
  const r = await fetch(`/api/state/${id}`); const { state } = await r.json();
  syncId = id; localStorage.setItem('planning.syncId', id);
  if (state) S = mergeStates(S, state);
  persist();
  if ('Notification' in window && Notification.permission === 'granted' && server.push) await subscribePush().catch(() => {});
}

/* ---------- Annonce de l'éditeur ---------- */
let announcement = null;
async function loadAnnouncement() {
  try { const r = await fetch('/api/announcement', { cache: 'no-store' }); announcement = (await r.json()).announcement; } catch { announcement = null; }
}
function announcementHTML() {
  const a = announcement;
  if (!a || localStorage.getItem('planning.annSeen') === String(a.id)) return '';
  return `<aside class="notice ann" aria-label="${t('ann.title')}"><p>${esc(a.text)}</p>
    <button type="button" class="btn btn-quiet" id="annClose">${t('ann.close')}</button></aside>`;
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
const longDate = (s) => fmtDate(parseYmd(s), { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayName = (s) => fmtDate(parseYmd(s), { weekday: 'long' });
const pct = fmtPct;
const catName = (id) => (S.categories.find((c) => c.id === id) || { name: t('cat.other') }).name;
const catColor = (id) => { const i = S.categories.findIndex((c) => c.id === id); return i < 0 ? catColorOf({ id: 'autre' }) : catColorOf(S.categories[i], i); };
const dot = (id) => `<span class="cat-dot" style="--cat:${catColor(id)}" aria-hidden="true"></span>`;
const sortSlots = (slots) => slots.sort((a, b) => toMin(a.start) - toMin(b.start));
const clone = (x) => JSON.parse(JSON.stringify(x));
// Jours courts dans la langue choisie, lundi d'abord (7 janvier 2024 = dimanche).
const dayShort = (d) => fmtDate(new Date(2024, 0, 7 + d), { weekday: 'short' }).replace('.', '');
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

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
  return h ? (m ? t('dur.hm', { h, m: pad(m) }) : t('dur.h', { h })) : t('dur.m', { m });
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
    if (toMin(s.end) <= toMin(s.start)) bad[s.id] = t('err.endBeforeStart');
    const next = sorted[i + 1];
    if (next && toMin(next.start) < toMin(s.end)) bad[next.id] = t('err.overlap', { name: q(s.title || t('err.prevSlot')), end: s.end });
  });
  return bad;
}

function editorHTML(slots, uidp) {
  const bad = problems(slots);
  const opts = (sel) => S.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  if (!slots.length) {
    return `<p class="empty">${esc(t('ed.empty'))}</p>
      <div class="actions"><button type="button" class="btn" data-act="add" data-at="0">${icon('plus')}${t('ed.add')}</button></div>`;
  }
  const name = (s) => esc(q(s.title || t('untitledSlot')));
  // Point d'insertion à la position p (avant slots[p]) : au-dessus / en dessous de chaque ligne.
  const ins = (p) => {
    const label = p === 0 ? t('ed.insertBefore', { a: name(slots[0]) }) : p === slots.length ? t('ed.insertAfter', { a: name(slots[p - 1]) })
      : t('ed.insertBetween', { a: name(slots[p - 1]), b: name(slots[p]) });
    return `<li class="ins"><button type="button" class="ins-btn" data-act="add" data-at="${p}" aria-label="${label}">${icon('plus')}<span>${t('ed.insert')}</span></button></li>`;
  };
  return `<ol class="edlist">` + ins(0) + slots.map((s, i) => {
    const id = `${uidp}-${i}`;
    return `<li class="ed${bad[s.id] ? ' bad' : ''}" data-i="${i}">
      <div class="ed-cat">
        <label class="field grow"><span>${dot(s.category)}${t('ed.category')}</span><select data-f="category">${opts(s.category)}</select></label>
        <button type="button" class="btn-icon" data-act="del" aria-label="${t('ed.delete', { name: name(s) })}">${icon('trash')}</button>
      </div>
      <div class="ed-times">
        <label class="field"><span>${t('ed.start')}</span>
          <input class="hm" dir="ltr" id="${id}-s" inputmode="numeric" maxlength="5" data-f="start" value="${s.start}" ${bad[s.id] ? `aria-describedby="${id}-e"` : ''}></label>
        <label class="field"><span>${t('ed.end')}</span>
          <input class="hm" dir="ltr" id="${id}-f" inputmode="numeric" maxlength="5" data-f="end" value="${s.end}"></label>
        <label class="field grow"><span>${t('ed.activity')}</span>
          <input class="title" data-f="title" value="${esc(s.title)}" placeholder="${esc(t('ed.placeholder'))}"></label>
      </div>
      ${bad[s.id] ? `<p class="field-error" id="${id}-e">${esc(bad[s.id])}</p>` : ''}
    </li>` + ins(i + 1);
  }).join('') + `</ol>
    <div class="actions">
      <button type="button" class="btn btn-quiet" data-act="sort">${icon('sort')}${t('ed.sort')}</button>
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
        toast(t('err.badHour'));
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
      toast(t('ed.deleted', { name: q(removed.title || t('slot')) }), { label: t('cancel'), run: () => { slots.splice(i, 0, removed); onChange(); draw(); } });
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
const STATUS = [['done', 'check'], ['partial', 'half'], ['missed', 'cross']];
const stLabel = (v) => t(`status.${v}.label`);
const stText = (v) => t(v ? `status.${v}` : 'status.unset');

function timetableHTML(date, day) {
  if (!day.slots.length) {
    return `<p class="empty">${t('tt.empty', { href: `#plan?d=${date}` })}</p>`;
  }
  const isToday = date === today(); const nm = nowMin();
  return `<div class="tt-head" aria-hidden="true"><span>${t('tt.time')}</span><span>${t('tt.activity')}</span></div>
  <ol class="timetable">` + day.slots.map((s) => {
    const now = isToday && toMin(s.start) <= nm && nm < toMin(s.end);
    const left = toMin(s.end) - nm;
    return `<li class="tt-row${now ? ' is-now' : ''}${s.status ? ' is-' + s.status : ''}">
      <div class="tt-time" dir="ltr"><span>${s.start}</span><span>${s.end}</span></div>
      <button type="button" class="tt-what" data-open="${s.id}" aria-label="${esc(t('tt.edit', { name: q(s.title || t('untitled')) }))}">
        <span class="tt-title">${esc(s.title) || `<em>${t('untitled')}</em>`}</span>
        <span class="tt-meta">${dot(s.category)}${esc(catName(s.category))}${now ? ` · <strong>${t('tt.nowLeft', { d: durationText(left) })}</strong>` : ''}${s.status ? ` · ${stText(s.status)}` : ''}</span>
        ${s.note ? `<span class="tt-note">${icon('note')}<span>${esc(s.note)}</span></span>` : ''}
      </button>
      <div class="tt-status" role="group" aria-label="${esc(t('tt.ask', { title: s.title || t('untitled') }))}">
        ${STATUS.map(([v, ic]) => `<button type="button" class="st st-${v}" data-st="${v}" data-id="${s.id}" aria-pressed="${s.status === v}" aria-label="${stLabel(v)}" title="${stLabel(v)}">${icon(ic)}</button>`).join('')}
      </div>
    </li>`;
  }).join('') + '</ol>';
}

function scoreHTML(day) {
  const sc = scoreOf(day.slots);
  const checked = sc.total - sc.unset;
  const ok = goalReached(sc);
  let line;
  if (!sc.total) line = t('score.none');
  else if (ok) line = t('score.ok', { p: pct(sc.pct) });
  else if (!checked) line = t('score.unchecked', { n: sc.total });
  else line = t('score.progress', { p: pct(sc.pct), c: checked, n: sc.total });
  return `<p class="score-line${ok ? ' is-ok' : ''}">${line}</p>
    <div class="meter" role="meter" aria-label="${t('score.meter')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${sc.pct}"><span style="width:${sc.pct}%"></span></div>`;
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
    announce(`${s.title} : ${stText(s.status)}`);
  });
}

/* ---------- Bande de la semaine ---------- */
function weekStripHTML(date) {
  const monday = addDays(date, -((parseYmd(date).getDay() + 6) % 7));
  return `<nav class="week" aria-label="${t('week.label')}">` + [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const dd = addDays(monday, i); const p = parseYmd(dd);
    const short = dayShort(p.getDay());
    const sc = S.days[dd] && dd <= today() ? scoreOf(S.days[dd].slots) : null;
    const show = sc && sc.total - sc.unset > 0;
    return `<a href="#jour?d=${dd}" class="wd${dd === today() ? ' is-today' : ''}" ${dd === date ? 'aria-current="page"' : ''}
      aria-label="${longDate(dd)}${dd === today() ? t('week.today') : ''}${show ? t('week.done', { p: pct(sc.pct) }) : ''}">
      <span class="wd-name">${short}</span><span class="wd-num">${fmtDate(p, { day: 'numeric' })}</span><span class="wd-score">${show ? pct(sc.pct) : '&nbsp;'}</span></a>`;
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
    const st = s.status ? `<span class="tl-st">${icon(STATUS.find((x) => x[0] === s.status)[1])}<span class="sr-only">${stText(s.status)}</span></span>` : '';
    return `<button type="button" class="tl-block${h < 44 ? ' is-short' : ''}${now ? ' is-now' : ''}${s.status ? ' is-' + s.status : ''}" data-open="${s.id}"
      style="top:${y(a) + 1}px;height:${h}px;--cat:${catColor(s.category)}" aria-label="${esc(t('tl.aria', { title: s.title || t('untitled'), start: s.start, end: s.end, status: s.status ? ', ' + stText(s.status) : '' }))}">
      ${st}<span class="tl-title">${esc(s.title) || t('untitled')}</span><span class="tl-time" dir="ltr">${s.start} – ${s.end}</span></button>`;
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
    <div class="sheet-head"><h2 id="sheet-t">${t('sheet.title')}</h2>
      <button type="button" class="btn-icon" data-close aria-label="${t('close')}">${icon('cross')}</button></div>
    <p class="hint">${t('sheet.hint', { date: longDate(date) })}</p>
    <label class="field"><span>${dot(s.category)}${t('ed.category')}</span><select name="category">${opts}</select></label>
    <div class="ed-times">
      <label class="field"><span>${t('ed.start')}</span><input class="hm" dir="ltr" name="start" inputmode="numeric" maxlength="5" value="${s.start}"></label>
      <label class="field"><span>${t('ed.end')}</span><input class="hm" dir="ltr" name="end" inputmode="numeric" maxlength="5" value="${s.end}"></label>
      <label class="field grow"><span>${t('ed.activity')}</span><input name="title" value="${esc(s.title)}" required></label>
    </div>
    <fieldset class="sheet-status"><legend>${t('sheet.ask')}</legend>
      ${STATUS.map(([v, ic]) => `<button type="button" class="btn st-choice st-${v}" data-v="${v}" aria-pressed="${status === v}">${icon(ic)}${stLabel(v)}</button>`).join('')}
    </fieldset>
    <label class="field"><span>${t('sheet.note')}</span>
      <textarea name="note" rows="3" placeholder="${esc(t('sheet.notePh'))}">${esc(s.note || '')}</textarea></label>
    <p class="field-error" id="sheet-err" hidden></p>
    <div class="actions sheet-actions">
      <button type="submit" class="btn btn-primary" value="save">${t('sheet.save')}</button>
      <button type="button" class="btn btn-quiet btn-del" data-del>${icon('trash')}${t('sheet.delete')}</button>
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
    toast(t('sheet.removed', { name: q(removed.title || t('slot')) }), { label: t('cancel'), run: () => { d.slots.splice(i, 0, removed); touch(date); after(); } });
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const start = normHM(f.start.value), end = normHM(f.end.value);
    const err = $('#sheet-err', dlg);
    const fail = (m, el) => { err.textContent = m; err.hidden = false; el.focus(); };
    if (!f.title.value.trim()) return fail(t('sheet.errName'), f.title);
    if (!start) return fail(t('sheet.errStart'), f.start);
    if (!end) return fail(t('sheet.errEnd'), f.end);
    if (toMin(end) <= toMin(start)) return fail(t('err.endBeforeStart'), f.end);
    const d = materialize(date); const slot = d.slots.find((x) => x.id === id);
    Object.assign(slot, { title: f.title.value.trim(), start, end, category: f.category.value, status, note: f.note.value.trim() });
    sortSlots(d.slots); touch(date); dlg.close(); after();
    toast(t('sheet.saved'));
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
    <h2 id="ob-t">${t('ob.title')}</h2>
    <ol>
      <li>${t('ob.s1')}</li>
      <li>${t('ob.s2', { time: S.settings.eveningTime })}</li>
      <li>${t('ob.s3')}</li>
    </ol>
    <p class="hint">${t('ob.lost')}</p>
    <button type="button" class="btn btn-quiet" id="obDone">${t('ob.hide')}</button>
  </section>`;
}

function viewJour(params) {
  const date = params.get('d') || today();
  const day = dayOf(date);
  const tomorrow = addDays(today(), 1);
  const rel = date === today() ? t('today') : date === tomorrow ? t('tomorrow') : date === addDays(today(), -1) ? t('yesterday') : '';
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
      <nav class="daynav" aria-label="${t('jour.weekNav')}">
        ${date !== today() ? `<a class="btn btn-quiet" href="#jour">${t('today')}</a>` : ''}
        <a class="btn-icon" href="#jour?d=${addDays(date, -7)}" aria-label="${t('jour.prevWeek')}">${icon('left', 'i-flip')}</a>
        <a class="btn-icon" href="#jour?d=${addDays(date, 7)}" aria-label="${t('jour.nextWeek')}">${icon('right', 'i-flip')}</a>
      </nav>
    </div>
    ${weekStripHTML(date)}
    ${date === today() ? announcementHTML() : ''}
    <div id="score">${scoreHTML(day)}</div>
    ${lateHint ? `<p class="notice">${t('jour.late')}</p>` : ''}
    ${!day.planned && day.slots.length ? `<p class="hint">${esc(t('jour.fromTpl', { name: q(tplName) }))}</p>` : ''}
    ${date === today() ? onboardingHTML() : ''}
    <div class="viewbar">
      <div class="seg" role="group" aria-label="${t('jour.display')}">
        <button type="button" data-mode="list" aria-pressed="${mode === 'list'}">${t('jour.list')}</button>
        <button type="button" data-mode="timeline" aria-pressed="${mode === 'timeline'}">${t('jour.timeline')}</button>
      </div>
      <span class="viewbar-links">
        <button type="button" class="btn btn-quiet" id="toNote">${icon('note')}${t('jour.noteBtn')}</button>
        <a class="btn btn-quiet" href="#plan?d=${date}">${icon('edit')}${t('jour.edit')}</a>
      </span>
    </div>
    <div id="slots">${draw(day)}</div>
    <section class="block">
      <label class="field"><span class="h2">${t('jour.noteTitle')}</span>
        <span class="hint">${t('jour.noteHint')}</span>
        <textarea id="note" placeholder="${esc(t('jour.notePh'))}">${esc(day.note)}</textarea></label>
    </section>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = draw(d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { localStorage.setItem('planning.mode', b.dataset.mode); viewJour(params); });
  if (mode === 'timeline' && date === today() && !viewJour.scrolled) { viewJour.scrolled = true; $('.tl-now')?.scrollIntoView({ block: 'center' }); }
  $('#note').oninput = (e) => { materialize(date).note = e.target.value; touch(date); };
  $('#toNote').onclick = () => { $('#note').scrollIntoView({ block: 'center' }); $('#note').focus({ preventScroll: true }); };
  $('#annClose')?.addEventListener('click', () => { localStorage.setItem('planning.annSeen', String(announcement.id)); $('.ann').remove(); });
  $('#obDone')?.addEventListener('click', () => { localStorage.setItem('planning.onboarded', '1'); $('.onboarding').remove(); });
}

/* ------------------------------------------------------------------ *
 *  Planificateur (pour une date)                                     *
 * ------------------------------------------------------------------ */
const drafts = {};

function mountPlanner(box, date, onSaved) {
  if (!drafts[date]) drafts[date] = clone(dayOf(date).slots);
  const tplOpts = S.templates.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  box.innerHTML = `
    <div class="tools">
      <label class="field"><span>${t('plan.fromTpl')}</span>
        <select id="tplPick"><option value="">${t('plan.choose')}</option>${tplOpts}</select></label>
      <button type="button" class="btn btn-quiet" id="copyPrev">${icon('copy')}${t('plan.copyPrev')}</button>
    </div>
    <div id="editor"></div>
    <div class="commit">
      <button type="button" class="btn btn-primary" id="validate">${t('plan.validate', { date: longDate(date) })}</button>
      <label class="check"><input type="checkbox" id="saveTpl"> ${t('plan.saveTpl', { day: weekdayName(date) })}</label>
    </div>`;
  const ed = $('#editor', box);
  const draw = () => mountEditor(ed, drafts[date], () => {});
  draw();
  $('#tplPick', box).onchange = (e) => {
    const tp = S.templates.find((x) => x.id === e.target.value); if (!tp) return;
    const prev = drafts[date];
    drafts[date] = tp.slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    e.target.value = '';
    toast(t('plan.tplLoaded', { name: q(tp.name) }), { label: t('cancel'), run: () => { drafts[date] = prev; draw(); } });
  };
  $('#copyPrev', box).onclick = () => {
    const prev = drafts[date];
    drafts[date] = dayOf(addDays(date, -1)).slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    toast(t('plan.prevCopied'), { label: t('cancel'), run: () => { drafts[date] = prev; draw(); } });
  };
  $('#validate', box).onclick = () => {
    const slots = sortSlots(drafts[date]);
    const bad = problems(slots);
    if (Object.keys(bad).length) {
      draw();
      $('.ed.bad input', ed)?.focus();
      toast(t('plan.fixFirst'));
      return;
    }
    const prev = S.days[date] || {};
    S.days[date] = { date, planned: true, note: prev.note || '', slots: clone(slots), updatedAt: Date.now() };
    if ($('#saveTpl', box).checked) {
      const tp = templateFor(S, parseYmd(date).getDay());
      tp.slots = slots.map((s) => ({ id: uid(), start: s.start, end: s.end, title: s.title, category: s.category }));
      touch('templates');
    }
    delete drafts[date];
    touch(date);
    toast(t('plan.validated', { date: longDate(date) }));
    onSaved();
  };
}

function viewPlan(params) {
  const date = params.get('d') || addDays(today(), 1);
  $('#view').innerHTML = `
    <div class="pagehead">
      <div><h1 tabindex="-1">${t('plan.title', { date: longDate(date) })}</h1></div>
      <label class="field"><span>${t('plan.otherDate')}</span><input type="date" id="pickDate" value="${date}"></label>
    </div>
    ${S.days[date]?.planned ? `<p class="hint">${t('plan.already')}</p>` : ''}
    <div id="planner"></div>
    <div class="actions"><a class="btn btn-quiet" href="#jour?d=${date}">${icon('left', 'i-flip')}${t('plan.back')}</a></div>`;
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
    <div class="pagehead"><div><h1 tabindex="-1">${t('soir.title')}</h1></div></div>
    <section class="block" aria-labelledby="b1">
      <h2 id="b1"><span class="step">1</span>${t('soir.q1')}</h2>
      <p class="hint">${t('soir.q1hint', { date: longDate(date) })}</p>
      <div id="score">${scoreHTML(day)}</div>
      <div id="slots">${timetableHTML(date, day)}</div>
      <div class="actions">
        <button type="button" class="btn btn-quiet" id="allDone">${t('soir.allDone')}</button>
        <button type="button" class="btn btn-quiet" id="restMissed">${t('soir.restMissed')}</button>
      </div>
      <label class="field"><span>${t('soir.note')}</span>
        <textarea id="note">${esc(day.note)}</textarea></label>
    </section>
    <section class="block" aria-labelledby="b2">
      <h2 id="b2"><span class="step">2</span>${t('soir.q2')}</h2>
      <p class="hint">${t('soir.q2hint', { date: longDate(tomorrow) })} · ${S.days[tomorrow]?.planned ? t('soir.already') : t('soir.prefilled')}</p>
      <div id="planner"></div>
    </section>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = timetableHTML(date, d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  const bulk = (fn, msg) => {
    const d = materialize(date); const before = clone(d.slots);
    d.slots.forEach(fn); touch(date); refresh();
    toast(msg, { label: t('cancel'), run: () => { d.slots = before; touch(date); refresh(); } });
  };
  $('#allDone').onclick = () => bulk((s) => { s.status = 'done'; }, t('soir.allDoneMsg'));
  $('#restMissed').onclick = () => bulk((s) => { if (!s.status) s.status = 'missed'; }, t('soir.restMsg'));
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
    <figcaption>${t('stats.caption', { p: pct(goal) })}</figcaption>
    <div class="cols" style="--goal:${goal}%">
      ${last.map((dd) => {
        const has = S.days[dd] || dd === end; const sc = scoreOf(dayOf(dd).slots);
        const label = `${longDate(dd)} : ${has ? pct(sc.pct) + (goalReached(sc) ? t('stats.goalOk') : '') : t('stats.notTracked')}`;
        return `<a class="col${has ? '' : ' is-empty'}${has && goalReached(sc) ? ' is-ok' : ''}" href="#jour?d=${dd}" aria-label="${label}" title="${label}">
          <span class="bar" style="height:${has ? Math.max(sc.pct, 2) : 0}%"></span>
          <span class="lbl">${fmtDate(parseYmd(dd), { day: 'numeric' })}</span></a>`;
      }).join('')}
    </div></figure>`;
  const rows = Object.entries(perCat).sort((a, b) => b[1].total - a[1].total).map(([id, v]) => {
    const p = Math.round((v.pts / v.total) * 100);
    return `<tr><th scope="row">${dot(id)}${esc(catName(id))}</th><td class="hbar"><span style="width:${p}%;--cat:${catColor(id)}"></span></td><td class="num">${pct(p)}</td></tr>`;
  }).join('');
  const seg = (k, l) => `<a href="#stats?n=${k}" ${n === k ? 'aria-current="page"' : ''}>${l}</a>`;

  $('#view').innerHTML = `
    <div class="pagehead"><div><h1 tabindex="-1">${t('stats.title')}</h1></div></div>
    <nav class="seg" aria-label="${t('stats.period')}">${[7, 30, 90].map((k) => seg(k, t('stats.days', { n: k }))).join('')}</nav>
    ${tracked.length && tracked.some((dd) => scoreOf(dayOf(dd).slots).total - scoreOf(dayOf(dd).slots).unset > 0) ? `
    <p class="lead"><span class="big">${pct(avg)}</span> ${t('stats.lead', { n })}</p>
    <p>${t('stats.met', { n: tracked.length, m: met })}
      ${streak ? t('stats.streak', { n: streak }) : t('stats.noStreak')}</p>
    ${chart}
    <h2>${t('stats.byCat')}</h2>
    <table class="bytype"><tbody>${rows}</tbody></table>`
    : `<p class="empty">${t('stats.empty')}</p>`}`;
}

/* ------------------------------------------------------------------ *
 *  Vue : Modèles                                                     *
 * ------------------------------------------------------------------ */
function viewModeles() {
  const v = $('#view');
  v.innerHTML = `
    <div class="pagehead"><div><h1 tabindex="-1">${t('mod.title')}</h1></div></div>
    <p class="hint">${t('mod.hint')}</p>
    ${S.templates.map((tp, ti) => `
      <section class="block tpl" data-t="${ti}" aria-label="${esc(t('mod.aria', { name: tp.name }))}">
        <div class="tpl-head">
          <label class="field grow"><span>${t('mod.name')}</span><input class="tname h2-input" value="${esc(tp.name)}"></label>
          <button type="button" class="btn-icon tdup" aria-label="${esc(t('mod.dupAria', { name: q(tp.name) }))}" title="${t('mod.dup')}">${icon('copy')}</button>
          <button type="button" class="btn-icon tdel" aria-label="${esc(t('mod.delAria', { name: q(tp.name) }))}" title="${t('mod.del')}">${icon('trash')}</button>
        </div>
        <fieldset class="days"><legend>${t('mod.days')}</legend>
          ${DAY_ORDER.map((d) => `<label class="day"><input type="checkbox" class="tday" value="${d}" ${tp.days.includes(d) ? 'checked' : ''}><span>${dayShort(d)}</span></label>`).join('')}
        </fieldset>
        <div class="teditor"></div>
      </section>`).join('')}
    <div class="actions"><button type="button" class="btn" id="addTpl">${icon('plus')}${t('mod.new')}</button></div>
    <section class="block" aria-labelledby="cat-t">
      <h2 id="cat-t">${t('mod.cats')}</h2>
      <p class="hint">${t('mod.catsHint')} ${t('mod.catColorHint')}</p>
      <ul id="cats" class="catlist"></ul>
      <div class="actions"><button type="button" class="btn" id="addCat">${icon('plus')}${t('mod.addCat')}</button></div>
    </section>`;

  S.templates.forEach((tp, ti) => {
    const card = v.querySelector(`[data-t="${ti}"]`);
    mountEditor($('.teditor', card), tp.slots, () => touch('templates'));
    $('.tname', card).oninput = (e) => { tp.name = e.target.value; touch('templates'); };
    card.querySelectorAll('.tday').forEach((cb) => cb.onchange = () => {
      const d = +cb.value;
      if (cb.checked) {
        const other = S.templates.find((o) => o !== tp && o.days.includes(d));
        S.templates.forEach((o) => { o.days = o.days.filter((x) => x !== d); });
        tp.days.push(d);
        if (other) toast(t('mod.moved', { a: q(other.name), b: q(tp.name) }));
      } else tp.days = tp.days.filter((x) => x !== d);
      touch('templates'); viewModeles();
    });
    $('.tdup', card).onclick = () => {
      S.templates.push({ ...clone(tp), id: uid(), name: tp.name + t('mod.copySuffix'), days: [] });
      touch('templates'); viewModeles();
    };
    $('.tdel', card).onclick = () => {
      if (S.templates.length < 2) return toast(t('mod.keepOne'));
      const [removed] = S.templates.splice(ti, 1); touch('templates'); viewModeles();
      toast(t('mod.deleted', { name: q(removed.name) }), { label: t('cancel'), run: () => { S.templates.splice(ti, 0, removed); touch('templates'); viewModeles(); } });
    };
  });
  $('#addTpl').onclick = () => { S.templates.push({ id: uid(), name: t('mod.new'), days: [], slots: [] }); touch('templates'); viewModeles(); };

  let openColor = -1; // catégorie dont la palette est ouverte
  const drawCats = () => {
    $('#cats').innerHTML = S.categories.map((c, i) => {
      const col = catColorOf(c, i);
      const label = esc(t('mod.catColor', { name: q(c.name || t('untitled')) }));
      return `<li data-c="${i}">
        <button type="button" class="btn-icon cswatch" aria-expanded="${openColor === i}" aria-controls="cpal-${i}" aria-label="${label}" title="${label}">
          <span class="cat-dot big" style="--cat:${col}"></span></button>
        <label class="field grow"><span class="sr-only">${t('mod.catName')}</span><input class="cname" value="${esc(c.name)}"></label>
        <button type="button" class="btn-icon cdel" aria-label="${esc(t('mod.catDel', { name: q(c.name) }))}">${icon('trash')}</button>
        <fieldset class="cpal" id="cpal-${i}" ${openColor === i ? '' : 'hidden'}><legend class="sr-only">${label}</legend>
          ${CAT_COLORS.map((x) => `<label class="cs" title="${t('look.c.' + x.id)}"><input type="radio" name="cc-${i}" value="${x.hex}" ${x.hex === col ? 'checked' : ''}>
            <span class="cs-dot" style="--cat:${x.hex}"></span><span class="sr-only">${t('look.c.' + x.id)}</span></label>`).join('')}
          <label class="cs cs-custom" title="${t('look.custom')}"><input type="color" value="${col}"><span class="cs-dot cs-wheel"></span><span class="sr-only">${t('look.custom')}</span></label>
        </fieldset></li>`;
    }).join('');
  };
  drawCats();
  $('#cats').oninput = (e) => {
    if (!e.target.classList.contains('cname')) return; // les choix de couleur passent par onchange
    const i = e.target.closest('[data-c]')?.dataset.c; if (i == null) return;
    S.categories[i].name = e.target.value; touch('categories');
  };
  const setColor = (i, hex) => {
    S.categories[i].color = hex; touch('categories'); drawCats();
    $(`#cats [data-c="${i}"] input[value="${hex}"]`)?.focus();
  };
  $('#cats').onchange = (e) => {
    const li = e.target.closest('[data-c]'); if (!li) return;
    if (e.target.type === 'radio' || e.target.type === 'color') setColor(+li.dataset.c, e.target.value);
  };
  $('#cats').onclick = (e) => {
    const sw = e.target.closest('.cswatch');
    if (sw) { const i = +sw.closest('[data-c]').dataset.c; openColor = openColor === i ? -1 : i; drawCats(); $(`#cats [data-c="${i}"] .cswatch`).focus(); return; }
    const b = e.target.closest('.cdel'); if (!b) return;
    const i = +b.closest('[data-c]').dataset.c;
    const [removed] = S.categories.splice(i, 1); touch('categories'); drawCats();
    toast(t('mod.catDeleted', { name: q(removed.name) }), { label: t('cancel'), run: () => { S.categories.splice(i, 0, removed); touch('categories'); drawCats(); } });
  };
  $('#addCat').onclick = () => {
    S.categories.push({ id: uid(), name: '', color: CAT_COLORS[S.categories.length % CAT_COLORS.length].hex }); touch('categories'); drawCats();
    const inputs = $('#cats').querySelectorAll('input'); inputs[inputs.length - 1].focus();
  };
}

/* ------------------------------------------------------------------ *
 *  Vue : Réglages                                                    *
 * ------------------------------------------------------------------ */
const pushOn = () => localStorage.getItem('planning.push') === syncId;

function notifState() {
  if (!('Notification' in window)) return t('notif.unsupported');
  if (pushOn()) return t('notif.push');
  if (Notification.permission === 'denied') return t('notif.denied');
  if (Notification.permission === 'granted') return t('notif.granted');
  return t('notif.off');
}

function viewReglages() {
  const st = S.settings;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#view').innerHTML = `
    ${crumb()}
    <div class="pagehead"><div><h1 tabindex="-1">${t('title.reglages')}</h1><p class="sub">${t('set.sub')}</p></div></div>

    <section class="block" aria-labelledby="r1">
      <h2 id="r1">${t('set.reminders')}</h2>
      <p>${notifState()}</p>
      ${server.checked && !server.push ? `<p class="hint">${t('set.noPushServer')}</p>` : ''}
      ${isIOS && !standalone ? `<p class="notice">${t('set.ios')}</p>` : ''}
      <div class="actions">
        ${pushOn() ? '' : `<button type="button" class="btn btn-primary" id="enable">${t('set.enable')}</button>`}
        <button type="button" class="btn btn-quiet" id="test">${t('set.test')}</button>
      </div>
      <div class="form">
        <label class="check"><input type="checkbox" id="eveningOn" ${st.eveningOn !== false ? 'checked' : ''}> ${t('set.eveningOn')}</label>
        <label class="field inline"><span>${t('set.eveningTime')}</span>
          <input class="hm" dir="ltr" inputmode="numeric" maxlength="5" id="eveningTime" value="${st.eveningTime}"></label>
        <label class="check"><input type="checkbox" id="slotReminders" ${st.slotReminders !== false ? 'checked' : ''}> ${t('set.slotReminders')}</label>
        <label class="field inline"><span>${t('set.lead')}</span>
          <select id="reminderLead">${[0, 5, 10, 15].map((m) => `<option value="${m}" ${+st.reminderLead === m ? 'selected' : ''}>${m ? t('set.leadMin', { m }) : t('set.leadOn')}</option>`).join('')}</select></label>
      </div>
    </section>

    <section class="block" aria-labelledby="r2">
      <h2 id="r2">${t('set.goal')}</h2>
      <label class="field inline"><span>${t('set.goalLabel')}</span>
        <select id="goalPct">${[100, 90, 80, 70].map((p) => `<option value="${p}" ${+st.goalPct === p ? 'selected' : ''}>${pct(p)}</option>`).join('')}</select></label>
      <p class="hint">${t('set.goalHint')}</p>
    </section>

    <section class="block" aria-labelledby="r3">
      <h2 id="r3">${t('set.devices')}</h2>
      ${server.ok ? '' : `<p class="hint">${t('set.noServer')}</p>`}
      <p>${t('set.yourCode')}</p>
      <p class="code-row"><code id="code" dir="ltr">${syncId}</code>
        <button type="button" class="btn btn-quiet" id="copy">${icon('copy')}${t('set.copy')}</button></p>
      <p class="hint">${t('set.codeHint')}</p>
      <label class="field"><span>${t('set.otherCode')}</span>
        <input id="newCode" dir="ltr" autocomplete="off" spellcheck="false"></label>
      <div class="actions"><button type="button" class="btn" id="useCode">${t('set.link')}</button></div>
    </section>

    <section class="block" aria-labelledby="r4">
      <h2 id="r4">${t('set.tz')}</h2>
      <label class="field"><span>${t('set.tzHint')}</span><input id="timezone" dir="ltr" value="${esc(st.timezone)}"></label>
    </section>

    <section class="block" aria-labelledby="r5">
      <h2 id="r5">${t('set.backup')}</h2>
      <div class="actions">
        <button type="button" class="btn" id="export">${t('set.export')}</button>
        <label class="btn">${t('set.import')}<input type="file" id="import" accept="application/json" class="sr-only"></label>
      </div>
      <details class="danger-zone"><summary>${t('set.reset')}</summary>
        <p>${t('set.resetText')}</p>
        <button type="button" class="btn btn-danger" id="reset">${t('set.resetBtn')}</button>
      </details>
    </section>`;

  const setS = (k, val, msg) => { S.settings[k] = val; touch('settings'); if (msg) toast(msg); };
  $('#eveningOn').onchange = (e) => setS('eveningOn', e.target.checked);
  $('#eveningTime').onchange = (e) => {
    const v = normHM(e.target.value);
    if (!v) { toast(t('set.badEvening')); e.target.value = S.settings.eveningTime; return; }
    e.target.value = v; setS('eveningTime', v, t('set.eveningSaved', { t: v }));
  };
  $('#slotReminders').onchange = (e) => setS('slotReminders', e.target.checked);
  $('#reminderLead').onchange = (e) => setS('reminderLead', +e.target.value);
  $('#goalPct').onchange = (e) => setS('goalPct', +e.target.value);
  $('#timezone').onchange = (e) => {
    try { new Intl.DateTimeFormat('fr', { timeZone: e.target.value }); setS('timezone', e.target.value, t('set.tzSaved')); }
    catch { toast(t('set.tzBad')); e.target.value = S.settings.timezone; }
  };
  $('#enable')?.addEventListener('click', enableNotifications);
  $('#test').onclick = testNotification;
  $('#copy').onclick = () => navigator.clipboard?.writeText(syncId).then(() => toast(t('set.copied')), () => toast(t('set.copyFail')));
  $('#useCode').onclick = async () => {
    const code = $('#newCode').value.trim();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return toast(t('set.codeBad'));
    if (!server.ok) return toast(t('set.serverDown'));
    try {
      const r = await fetch(`/api/state/${code}`); const { state } = await r.json();
      if (!state) return toast(t('set.codeNone'));
      await adoptUserId(code);
      await syncNow(); applyPrefs(); toast(t('set.linked')); render();
    } catch { toast(t('set.linkFail')); }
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
      persist(); syncNow(); applyPrefs(); toast(t('set.restored')); render();
    } catch { toast(t('set.badFile')); }
  };
  $('#reset').onclick = () => {
    if (!confirm(t('set.resetConfirm'))) return;
    const d = defaults(); const now = Date.now();
    d.settings.lang = S.settings.lang; d.settings.theme = S.settings.theme; // la langue et l'apparence restent
    S = { ...d, days: S.days, meta: { templates: now, categories: now, settings: now } };
    persist(); syncNow(); toast(t('set.resetDone')); render();
  };
}

const crumb = () => `<p class="crumb"><a href="#plus">${icon('left', 'i-flip')}${t('tab.plus')}</a></p>`;

/* ------------------------------------------------------------------ *
 *  Vue : Compte (facultatif)                                         *
 * ------------------------------------------------------------------ */
const pendingLogin = { email: '' };
function viewCompte() {
  const head = `${crumb()}<div class="pagehead"><div><h1 tabindex="-1">${t('title.compte')}</h1></div></div>`;
  const v = $('#view');
  if (session?.token) {
    const until = me?.premiumUntil;
    v.innerHTML = `${head}
      <section class="block">
        <p><strong>${esc(t('acc.on', { email: session.email }))}</strong></p>
        <p class="hint">${t('acc.onHint')}</p>
        ${until ? `<p>${t('acc.premium', { date: longDate(ymd(new Date(until))) })}</p>` : ''}
      </section>
      <section class="block">
        <p class="hint">${t('acc.logoutHint')}</p>
        <div class="actions"><button type="button" class="btn" id="logout">${t('acc.logout')}</button></div>
      </section>`;
    $('#logout').onclick = async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
      saveSession(null); me = null;
      // Nouveau code de synchro : l'appareil garde ses plannings mais ne partage plus ceux du compte.
      syncId = Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
      localStorage.setItem('planning.syncId', syncId);
      if (pushOn() || ('Notification' in window && Notification.permission === 'granted' && server.push)) await subscribePush().catch(() => {});
      S.meta = { templates: Date.now(), categories: Date.now(), settings: Date.now() }; persist(); syncNow();
      toast(t('acc.loggedOut')); render();
    };
    return;
  }
  const step = pendingLogin.email ? 'code' : 'email';
  v.innerHTML = `${head}
    <p>${t('acc.why')}</p>
    ${!server.ok ? `<p class="notice">${t('acc.offline')}</p>` : !server.mail ? `<p class="notice">${t('acc.err.mail_off')}</p>` : ''}
    <form class="block form" id="accForm" novalidate>
      ${step === 'email' ? `
        <label class="field"><span>${t('acc.email')}</span>
          <input type="email" id="accEmail" dir="ltr" autocomplete="email" inputmode="email" required></label>
        <p class="field-error" id="accErr" hidden></p>
        <div class="actions"><button type="submit" class="btn btn-primary">${t('acc.send')}</button></div>`
      : `
        <p>${esc(t('acc.sent', { email: pendingLogin.email }))}</p>
        <label class="field"><span>${t('acc.code')}</span>
          <input id="accCode" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]*" required></label>
        <p class="field-error" id="accErr" hidden></p>
        <div class="actions">
          <button type="submit" class="btn btn-primary">${t('acc.verify')}</button>
          <button type="button" class="btn btn-quiet" id="accResend">${t('acc.resend')}</button>
          <button type="button" class="btn btn-quiet" id="accOther">${t('acc.other')}</button>
        </div>`}
    </form>`;
  const errBox = $('#accErr');
  const showErr = (code, el) => { errBox.textContent = t('acc.err.' + code) === 'acc.err.' + code ? t('acc.err.net') : t('acc.err.' + code); errBox.hidden = false; el?.focus(); };
  const send = async (email) => {
    await api('/api/auth/start', { method: 'POST', body: { email, lang: lang().code } });
    pendingLogin.email = email; viewCompte(); $('#accCode')?.focus();
  };
  if (step === 'email') {
    $('#accEmail').focus();
    $('#accForm').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#accEmail').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showErr('email', $('#accEmail'));
      try { await send(email); } catch (err) { showErr(err.message, $('#accEmail')); }
    };
  } else {
    $('#accOther').onclick = () => { pendingLogin.email = ''; viewCompte(); };
    $('#accResend').onclick = async () => { try { await send(pendingLogin.email); } catch (err) { showErr(err.message); } };
    $('#accForm').onsubmit = async (e) => {
      e.preventDefault();
      const code = $('#accCode').value.replace(/\D/g, '');
      if (code.length !== 6) return showErr('wrong_code', $('#accCode'));
      try {
        const r = await api('/api/auth/verify', { method: 'POST', body: { email: pendingLogin.email, code, syncId } });
        saveSession({ token: r.token, email: r.email });
        pendingLogin.email = '';
        await adoptUserId(r.userId);
        await syncNow(); await refreshMe(); applyPrefs();
        toast(t('acc.welcome', { email: r.email })); render();
      } catch (err) { showErr(err.message, $('#accCode')); }
    };
  }
}

/* ------------------------------------------------------------------ *
 *  Vue : Langue et apparence                                         *
 * ------------------------------------------------------------------ */
function viewLook() {
  const th = { ...DEFAULT_THEME, ...(S.settings.theme || {}) };
  const custom = !ACCENTS.some((a) => a.hex.toLowerCase() === th.accent.toLowerCase());
  const pal = paletteFor(th.accent, resolveMode(th.mode));
  const cur = lang().code;
  $('#view').innerHTML = `
    ${crumb()}
    <div class="pagehead"><div><h1 tabindex="-1">${t('title.look')}</h1><p class="sub">${t('look.sub')}</p></div></div>

    <section class="block" aria-labelledby="l1">
      <fieldset class="choices"><legend class="h2" id="l1">${t('look.lang')}</legend>
        ${LANGS.map((l) => `<label class="choice"><input type="radio" name="lang" value="${l.code}" ${l.code === cur ? 'checked' : ''}>
          <span lang="${l.code}" dir="${l.dir}">${l.name}</span></label>`).join('')}
      </fieldset>
      <p class="hint">${t('look.langHint')}</p>
    </section>

    <section class="block" aria-labelledby="l2">
      <fieldset class="choices"><legend class="h2" id="l2">${t('look.theme')}</legend>
        ${['system', 'light', 'dark'].map((m) => `<label class="choice"><input type="radio" name="mode" value="${m}" ${th.mode === m ? 'checked' : ''}>
          <span>${t('look.mode.' + m)}${m === 'system' ? ` <span class="hint">· ${t('look.mode.systemHint')}</span>` : ''}</span></label>`).join('')}
      </fieldset>
    </section>

    <section class="block" aria-labelledby="l3">
      <fieldset><legend class="h2" id="l3">${t('look.accent')}</legend>
        <div class="swatches">
          ${ACCENTS.map((a) => `<label class="swatch" title="${t('look.a.' + a.id)}">
            <input type="radio" name="accent" value="${a.hex}" ${!custom && a.hex.toLowerCase() === th.accent.toLowerCase() ? 'checked' : ''}>
            <span class="sw" style="--c:${a.hex}"></span><span class="sw-name">${t('look.a.' + a.id)}</span></label>`).join('')}
          <label class="swatch">
            <input type="radio" name="accent" value="custom" ${custom ? 'checked' : ''}>
            <span class="sw sw-custom" style="--c:${custom ? th.accent : '#888888'}"></span><span class="sw-name">${t('look.custom')}</span></label>
        </div>
        <label class="field inline" ${custom ? '' : 'hidden'} id="customRow"><span>${t('look.custom')}</span>
          <input type="color" id="customColor" value="${th.accent}"></label>
      </fieldset>
      ${pal.adjusted ? `<p class="hint">${t('look.adjusted')}</p>` : ''}
      <div class="preview" aria-label="${t('look.preview')}">
        <p class="hint">${t('look.preview')}</p>
        <div class="tt-row is-done"><div class="tt-time" dir="ltr"><span>08:00</span><span>10:00</span></div>
          <div class="tt-what"><span class="tt-title">${esc(t('look.previewText'))}</span><span class="tt-meta">${dot('etudes')}${esc(t('def.cat.etudes'))} · ${stText('done')}</span></div>
          <div class="tt-status"><span class="st st-done" aria-pressed="true">${icon('check')}</span></div></div>
        <button type="button" class="btn btn-primary" tabindex="-1">${t('sheet.save')}</button>
      </div>
    </section>`;

  const saveTheme = (patch) => {
    S.settings.theme = { ...th, ...patch }; touch('settings');
    applyTheme(S.settings.theme); viewLook(); announce(t('look.saved'));
  };
  document.querySelectorAll('input[name=lang]').forEach((r) => r.onchange = () => {
    S.settings.lang = r.value; touch('settings'); applyPrefs(); render(); announce(t('look.saved'));
    $('input[name=lang]:checked')?.focus();
  });
  document.querySelectorAll('input[name=mode]').forEach((r) => r.onchange = () => { saveTheme({ mode: r.value }); $('input[name=mode]:checked')?.focus(); });
  document.querySelectorAll('input[name=accent]').forEach((r) => r.onchange = () => {
    if (r.value === 'custom') { $('#customRow').hidden = false; $('#customColor').click(); return; }
    saveTheme({ accent: r.value }); $('input[name=accent]:checked')?.focus();
  });
  $('#customColor').onchange = (e) => { if (isValidHex(e.target.value)) saveTheme({ accent: e.target.value }); };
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
  if (!r.ok) throw new Error(t('push.refused'));
  localStorage.setItem('planning.push', syncId);
}

async function enableNotifications() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return toast(t('push.unsupported'));
  const p = await Notification.requestPermission();
  if (p !== 'granted') return toast(t('push.denied'));
  S.settings.timezone ||= Intl.DateTimeFormat().resolvedOptions().timeZone; touch('settings');
  if (server.push) {
    try { await subscribePush(); await syncNow(); toast(t('push.on')); }
    catch (e) { toast(t('push.fail', { e: e.message })); }
  } else toast(t('push.onLocal'));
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
      toast(sent ? t('push.testSent') : t('push.noSub'));
    } else if ('Notification' in window && Notification.permission === 'granted') localNotify(t('notif.testTitle'), t('notif.testBody'), '/#jour', 'test');
    else toast(t('push.enableFirst'));
  } catch { toast(t('push.sendFail')); }
}

// Rappels locaux quand l'app est ouverte et que le push serveur n'est pas actif.
const fired = new Set();
function localTick() {
  if (pushOn() || !('Notification' in window) || Notification.permission !== 'granted') return;
  const st = S.settings; const d = today(); const m = nowMin();
  const fire = (key, ...args) => { if (!fired.has(key)) { fired.add(key); localNotify(...args); } };
  if (st.eveningOn !== false && m === toMin(st.eveningTime)) fire('soir' + d, t('notif.eveningTitle'), t('notif.eveningBody'), '/#soir', 'soir');
  if (st.slotReminders !== false) for (const s of dayOf(d).slots) {
    if (toMin(s.start) - Number(st.reminderLead || 0) === m) fire(d + s.start, `${s.start} · ${s.title}`, t('notif.until', { t: s.end }), '/#jour', 'slot');
  }
}

/* ------------------------------------------------------------------ *
 *  Routeur                                                           *
 * ------------------------------------------------------------------ */
const routes = { jour: viewJour, plan: viewPlan, soir: viewSoir, stats: viewStats, modeles: viewModeles, reglages: viewReglages,
  look: viewLook, compte: viewCompte,
  admin: () => (me?.isAdmin ? viewAdmin($('#view'), { api, toast, crumb }) : (location.hash = '#plus')),
  plus: () => viewPage(pagePlus({ admin: !!me?.isAdmin })), aide: () => viewPage(pageAide()), temps: () => viewPage(pageTemps()), apropos: () => viewPage(pageApropos()) };
const UNDER_PLUS = ['plus', 'reglages', 'look', 'compte', 'admin', 'aide', 'temps', 'apropos'];
function viewPage(html) { $('#view').innerHTML = html; }

function render() {
  const [name, query] = (location.hash.slice(1) || 'jour').split('?');
  const view = routes[name] ? name : 'jour';
  const tab = view === 'plan' ? 'jour' : UNDER_PLUS.includes(view) ? 'plus' : view;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = `${t('title.' + view)} · ${t('app.name')}`;
  routes[view](new URLSearchParams(query || ''));
  placeBand();
}

// Bande de surface (30 %) derrière l'en-tête : jusqu'au bas de la semaine, ou du titre de la page.
function placeBand() {
  const el = $('#view .week') || $('#view .pagehead');
  const y = el ? el.getBoundingClientRect().bottom + scrollY + 12 : 0;
  document.body.style.setProperty('--band', `${Math.round(y)}px`);
}
window.addEventListener('resize', placeBand);

// Textes fixes de la page (onglets, lien d'évitement…) dans la langue choisie.
function chrome() {
  document.querySelectorAll('.tabs a').forEach((a) => { a.innerHTML = icon(a.dataset.icon) + `<span>${t('tab.' + a.dataset.tab)}</span>`; });
  $('.tabs').setAttribute('aria-label', t('nav.main'));
  $('.skip').textContent = t('skip');
  $('.brand').textContent = t('app.name');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('aide.sub'));
}

// Langue et apparence : réglages synchronisés, copiés dans localStorage pour l'affichage avant chargement.
function applyPrefs() {
  if (S.settings.theme?.accent === OLD_DEFAULT) S.settings.theme.accent = DEFAULT_THEME.accent; // ancien bleu → bleu nuit du logo
  const code = S.settings.lang || localStorage.getItem('planning.lang') || detectLang();
  if (code !== lang().code || document.documentElement.lang !== code) setLang(code);
  applyTheme(S.settings.theme || DEFAULT_THEME);
  chrome();
  setSync($('#sync').dataset.state || 'local');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if ((S.settings.theme || DEFAULT_THEME).mode === 'system') applyTheme(S.settings.theme || DEFAULT_THEME);
});

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); $('#view h1')?.focus({ preventScroll: true }); });
window.addEventListener('online', syncNow);
window.addEventListener('offline', () => setSync('offline'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncNow(); if (location.hash.startsWith('#jour') || !location.hash) render(); } });
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.url) location.hash = new URL(e.data.url, location.origin).hash; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
applyPrefs();
setSync('local');
render();
setInterval(localTick, 20000);
setInterval(() => {
  if (!document.hidden && (location.hash.startsWith('#jour') || !location.hash) && !document.activeElement?.matches('input, textarea, select, button')) render();
}, 60000);
checkServer().then(async () => {
  syncNow();
  if (server.ok) await Promise.all([refreshMe(), loadAnnouncement()]);
  if (!document.activeElement?.matches('input, textarea, select')) render();
});
