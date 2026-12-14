import { toMin, fromMin, templateFor, scoreOf, mergeStates } from './shared.js';

/* ------------------------------------------------------------------ *
 *  Données par défaut (tirées des feuilles manuscrites)              *
 * ------------------------------------------------------------------ */
const uid = () => Math.random().toString(36).slice(2, 10);
const sl = (start, end, title, category) => ({ id: uid(), start, end, title, category });

function defaults() {
  return {
    version: 1,
    meta: { templates: 1, categories: 1, settings: 1 },
    categories: [
      { id: 'coran', name: 'Coran', color: '#16a34a' },
      { id: 'priere', name: 'Prière', color: '#0284c7' },
      { id: 'cours1', name: 'Cours I', color: '#4f46e5' },
      { id: 'cours2', name: 'Cours II', color: '#9333ea' },
      { id: 'arabe', name: 'Arabe', color: '#d97706' },
      { id: 'repas', name: 'Repas', color: '#ea580c' },
      { id: 'repos', name: 'Repos', color: '#64748b' },
      { id: 'autre', name: 'Autre', color: '#94a3b8' },
    ],
    templates: [
      {
        id: 'semaine', name: 'Lundi → Vendredi', days: [1, 2, 3, 4, 5],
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
        id: 'weekend', name: 'Samedi & Dimanche', days: [6, 0],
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

let server = { ok: false, push: false };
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

function setSync(text) { document.getElementById('sync').textContent = text; }

async function syncNow() {
  if (!server.ok || !navigator.onLine) { setSync(server.ok ? 'hors ligne' : 'local'); return; }
  try {
    setSync('synchro…');
    const res = await fetch(`/api/state/${syncId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: S }),
    });
    if (!res.ok) throw new Error(res.status);
    const { state } = await res.json();
    const before = JSON.stringify(S);
    S = mergeStates(S, state);
    persist();
    setSync('✓ synchronisé');
    const editing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (JSON.stringify(S) !== before && !editing) render();
  } catch {
    setSync('⚠ synchro');
  }
}

async function checkServer() {
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    server = r.ok ? await r.json() : { ok: false };
  } catch { server = { ok: false }; }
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
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const cat = (id) => S.categories.find((c) => c.id === id) || { name: 'Autre', color: '#94a3b8' };
const sortSlots = (slots) => slots.sort((a, b) => toMin(a.start) - toMin(b.start));
const clone = (x) => JSON.parse(JSON.stringify(x));
const DAY_LETTERS = [[1, 'L'], [2, 'Ma'], [3, 'Me'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}

// Journée (enregistrée ou issue du modèle, sans l'enregistrer).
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

/* ------------------------------------------------------------------ *
 *  Éditeur de créneaux (réutilisé : planning du jour et modèles)     *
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
    if (toMin(s.end) <= toMin(s.start)) bad[s.id] = 'La fin doit être après le début';
    const next = sorted[i + 1];
    if (next && toMin(next.start) < toMin(s.end)) bad[next.id] = `Chevauche « ${s.title} »`;
  });
  return bad;
}

function editorHTML(slots) {
  const bad = problems(slots);
  const opts = (sel) => S.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  return slots.map((s, i) => `
    <div class="ed ${bad[s.id] ? 'bad' : ''}" style="--c:${cat(s.category).color}" data-i="${i}">
      <div class="row">
        <input class="hm" inputmode="numeric" maxlength="5" data-f="start" value="${s.start}" aria-label="Début" placeholder="hh:mm">
        <span class="muted">→</span>
        <input class="hm" inputmode="numeric" maxlength="5" data-f="end" value="${s.end}" aria-label="Fin" placeholder="hh:mm">
        <select data-f="category" aria-label="Catégorie">${opts(s.category)}</select>
        <button class="icon danger" data-act="del" title="Supprimer">✕</button>
      </div>
      <div class="row"><input class="title" data-f="title" value="${esc(s.title)}" placeholder="Activité"></div>
      ${bad[s.id] ? `<div class="warn">${esc(bad[s.id])}</div>` : ''}
    </div>`).join('') + `
    <div class="row"><button data-act="add">＋ Ajouter un créneau</button>
    <button data-act="sort">↕ Trier par heure</button></div>`;
}

// Monte un éditeur dans `box`. onChange(rerender) est appelé à chaque modification.
function mountEditor(box, slots, onChange) {
  const draw = () => { box.innerHTML = editorHTML(slots); };
  draw();
  box.oninput = (e) => {
    const row = e.target.closest('.ed'); const f = e.target.dataset.f;
    if (!row || f !== 'title') return;
    slots[row.dataset.i].title = e.target.value;
    onChange(false);
  };
  box.onchange = (e) => {
    const row = e.target.closest('.ed'); const f = e.target.dataset.f;
    if (!row || !f || f === 'title') return;
    let val = e.target.value;
    if (f === 'start' || f === 'end') {
      val = normHM(val);
      if (!val) { toast('Heure invalide : écris par ex. 5h30 ou 17:25'); draw(); return; }
    }
    slots[row.dataset.i][f] = val;
    onChange(true); draw();
  };
  box.onclick = (e) => {
    const act = e.target.dataset.act; if (!act) return;
    if (act === 'del') {
      const i = +e.target.closest('.ed').dataset.i;
      if (!confirm(`Supprimer « ${slots[i].title || 'ce créneau'} » ?`)) return;
      slots.splice(i, 1);
    } else if (act === 'add') {
      const last = sortSlots(slots)[slots.length - 1];
      const start = last ? last.end : '08:00';
      const end = fromMin(Math.min(toMin(start) + 60, 1439));
      slots.push({ id: uid(), start, end, title: '', category: 'autre', status: null });
    } else if (act === 'sort') sortSlots(slots);
    onChange(true); draw();
    if (act === 'add') { const inputs = box.querySelectorAll('input.title'); inputs[inputs.length - 1]?.focus(); }
  };
}

/* ------------------------------------------------------------------ *
 *  Vue : Jour (cocher les tâches)                                    *
 * ------------------------------------------------------------------ */
function statusButtons(s) {
  const b = (v, label, title) => `<button class="${v} ${s.status === v ? 'on' : ''}" data-st="${v}" data-id="${s.id}" title="${title}">${label}</button>`;
  return `<div class="status">${b('done', '✓', 'Fait')}${b('partial', '½', 'Partiel')}${b('missed', '✗', 'Pas fait')}</div>`;
}

function slotListHTML(date, day) {
  const isToday = date === today(); const nm = nowMin();
  return day.slots.map((s) => {
    const now = isToday && toMin(s.start) <= nm && nm < toMin(s.end);
    const past = date < today() || (isToday && toMin(s.end) <= nm);
    const c = cat(s.category);
    return `<div class="slot ${now ? 'now' : ''} ${past ? 'past' : ''} ${s.status ? 'has' : ''}" style="--c:${c.color}">
      <div class="time">${s.start}<br>${s.end}</div>
      <div class="what"><b>${esc(s.title) || '<i class="muted">Sans titre</i>'}</b>
        <span class="tag">${esc(c.name)}</span>${now ? '<span class="nowtag">en cours</span>' : ''}</div>
      ${statusButtons(s)}
    </div>`;
  }).join('') || '<p class="muted">Aucun créneau. Ajoute-en avec « Modifier ».</p>';
}

function scoreHTML(day) {
  const sc = scoreOf(day.slots);
  const ok = goalReached(sc);
  return `<div class="progress"><div style="width:${sc.pct}%"></div></div>
    <div class="row spread small" style="margin-top:6px">
      <span>✓ ${sc.done} · ½ ${sc.partial} · ✗ ${sc.missed} · ? ${sc.unset}</span><b>${sc.pct} %</b></div>
    <div class="goal ${ok ? 'ok' : ''}">${ok ? '🎯 Objectif atteint !' : sc.unset ? `${sc.unset} tâche(s) à vérifier` : 'Objectif non atteint'}</div>`;
}

function bindStatus(box, date, after) {
  box.addEventListener('click', (e) => {
    const st = e.target.dataset.st; if (!st) return;
    const day = materialize(date);
    const s = day.slots.find((x) => x.id === e.target.dataset.id);
    s.status = s.status === st ? null : st;
    touch(date); after();
  });
}

function viewJour(params) {
  const date = params.get('d') || today();
  const day = dayOf(date);
  const tomorrow = addDays(today(), 1);
  const lateBanner = date === today() && nowMin() >= toMin(S.settings.eveningTime) - 60 && !S.days[tomorrow]?.planned;
  const v = $('#view');
  v.innerHTML = `
    <div class="card">
      <div class="dayhead">
        <a class="btn" href="#jour?d=${addDays(date, -1)}" aria-label="Jour précédent">‹</a>
        <div class="grow"><strong>${cap(longDate(date))}</strong>
          <span class="small muted">${date === today() ? "Aujourd'hui" : date === tomorrow ? 'Demain' : ''}</span></div>
        <a class="btn" href="#jour?d=${addDays(date, 1)}" aria-label="Jour suivant">›</a>
      </div>
      <div id="score">${scoreHTML(day)}</div>
      ${!day.planned ? `<div class="banner">Journée pas encore validée : modèle « ${esc(day.fromTemplate || templateFor(S, parseYmd(date).getDay()).name)} » utilisé.</div>` : ''}
      ${lateBanner ? `<div class="banner">🌙 C'est l'heure du bilan. <a href="#soir">Fais le bilan et planifie demain →</a></div>` : ''}
    </div>
    <div id="slots">${slotListHTML(date, day)}</div>
    <div class="row" style="margin-top:6px">
      <a class="btn" href="#plan?d=${date}">✏️ Modifier cette journée</a>
      ${date !== today() ? `<a class="btn" href="#jour">Revenir à aujourd'hui</a>` : ''}
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Note du jour</h2>
      <textarea id="note" placeholder="Ce qui s'est bien passé, ce qui a bloqué…">${esc(day.note)}</textarea>
    </div>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = slotListHTML(date, d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  $('#note').oninput = (e) => { materialize(date).note = e.target.value; touch(date); };
}

/* ------------------------------------------------------------------ *
 *  Planificateur (pour une date)                                     *
 * ------------------------------------------------------------------ */
const drafts = {};

function plannerHTML(date) {
  const tplOpts = S.templates.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  return `
    <div class="row small" style="margin-bottom:10px">
      <select id="tplPick"><option value="">Repartir d'un modèle…</option>${tplOpts}</select>
      <button id="copyPrev">Copier la veille</button>
    </div>
    <div id="editor"></div>
    <div class="row" style="margin-top:10px">
      <button class="primary grow" id="validate">✅ Valider le planning du ${longDate(date)}</button>
    </div>
    <label class="check small" style="margin-top:8px"><input type="checkbox" id="saveTpl"> Enregistrer aussi comme modèle par défaut pour les ${parseYmd(date).toLocaleDateString('fr-FR', { weekday: 'long' })}s</label>`;
}

function mountPlanner(box, date, onSaved) {
  if (!drafts[date]) drafts[date] = clone(dayOf(date).slots);
  box.innerHTML = plannerHTML(date);
  const ed = $('#editor', box);
  const draw = () => mountEditor(ed, drafts[date], () => {});
  draw();
  $('#tplPick', box).onchange = (e) => {
    const t = S.templates.find((x) => x.id === e.target.value); if (!t) return;
    drafts[date] = t.slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    e.target.value = ''; toast(`Modèle « ${t.name} » chargé`);
  };
  $('#copyPrev', box).onclick = () => {
    drafts[date] = dayOf(addDays(date, -1)).slots.map((s) => ({ ...s, id: uid(), status: null })); draw();
    toast('Planning de la veille copié');
  };
  $('#validate', box).onclick = () => {
    const slots = sortSlots(drafts[date]);
    const bad = problems(slots);
    if (Object.keys(bad).length && !confirm('Certains créneaux se chevauchent ou sont incorrects. Valider quand même ?')) return;
    const prev = S.days[date] || {};
    S.days[date] = { date, planned: true, note: prev.note || '', slots: clone(slots), updatedAt: Date.now() };
    if ($('#saveTpl', box).checked) {
      const wd = parseYmd(date).getDay();
      const t = templateFor(S, wd);
      t.slots = slots.map((s) => ({ id: uid(), start: s.start, end: s.end, title: s.title, category: s.category }));
      touch('templates');
    }
    delete drafts[date];
    touch(date);
    toast('Planning validé ✅');
    onSaved();
  };
}

function viewPlan(params) {
  const date = params.get('d') || addDays(today(), 1);
  $('#view').innerHTML = `
    <div class="card">
      <div class="row spread"><h2 style="margin:0">✏️ Planifier</h2>
        <input type="date" id="pickDate" value="${date}"></div>
      <p class="small muted">${cap(longDate(date))}${S.days[date]?.planned ? ' · déjà validée (tu peux la modifier)' : ''}</p>
      <div id="planner"></div>
    </div>`;
  $('#pickDate').onchange = (e) => { location.hash = `#plan?d=${e.target.value}`; };
  mountPlanner($('#planner'), date, () => { location.hash = `#jour?d=${date}`; });
}

/* ------------------------------------------------------------------ *
 *  Vue : Soir (bilan + planifier demain)                             *
 * ------------------------------------------------------------------ */
function viewSoir() {
  const date = today(); const tomorrow = addDays(date, 1);
  const day = dayOf(date);
  $('#view').innerHTML = `
    <div class="card">
      <h2>1. Bilan d'aujourd'hui</h2>
      <p class="small muted">${cap(longDate(date))}. As-tu fait tout ce que tu avais prévu ?</p>
      <div id="score">${scoreHTML(day)}</div>
      <div class="row" style="margin:10px 0"><button id="allDone">Tout marquer « fait »</button>
        <button id="restMissed">Le reste « pas fait »</button></div>
      <div id="slots">${slotListHTML(date, day)}</div>
      <textarea id="note" placeholder="Note : pourquoi ça a marché / pas marché ?">${esc(day.note)}</textarea>
    </div>
    <div class="card">
      <h2>2. Planifier demain</h2>
      <p class="small muted">${cap(longDate(tomorrow))}${S.days[tomorrow]?.planned ? ' · déjà validée' : ''}</p>
      <div id="planner"></div>
    </div>`;
  const refresh = () => { const d = dayOf(date); $('#slots').innerHTML = slotListHTML(date, d); $('#score').innerHTML = scoreHTML(d); };
  bindStatus($('#slots'), date, refresh);
  const bulk = (fn) => { const d = materialize(date); d.slots.forEach(fn); touch(date); refresh(); };
  $('#allDone').onclick = () => bulk((s) => { s.status = 'done'; });
  $('#restMissed').onclick = () => bulk((s) => { if (!s.status) s.status = 'missed'; });
  $('#note').oninput = (e) => { materialize(date).note = e.target.value; touch(date); };
  mountPlanner($('#planner'), tomorrow, () => { location.hash = `#jour?d=${tomorrow}`; });
}

/* ------------------------------------------------------------------ *
 *  Vue : Bilan / statistiques                                        *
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
  // Série : jours consécutifs avec objectif atteint (aujourd'hui compte s'il est déjà atteint).
  let streak = 0; let d = end;
  if (!goalReached(scoreOf(dayOf(d).slots))) d = addDays(d, -1);
  while (S.days[d] && goalReached(scoreOf(S.days[d].slots))) { streak++; d = addDays(d, -1); }

  const avg = tracked.length ? Math.round(sumPct / tracked.length) : 0;
  const dots = dates.slice(-14).map((dd) => {
    const has = S.days[dd] || dd === end; const sc = scoreOf(dayOf(dd).slots);
    const col = !has ? 'var(--line)' : goalReached(sc) ? 'var(--done)' : sc.pct >= 50 ? 'var(--partial)' : 'var(--missed)';
    return `<a class="dot" href="#jour?d=${dd}" style="background:${col}" title="${longDate(dd)} : ${has ? sc.pct + ' %' : 'non suivi'}">${parseYmd(dd).getDate()}</a>`;
  }).join('');
  const bars = Object.entries(perCat).sort((a, b) => b[1].total - a[1].total).map(([id, v]) => {
    const p = Math.round((v.pts / v.total) * 100); const c = cat(id);
    return `<div class="bar"><span>${esc(c.name)}</span><div class="track"><div style="width:${p}%;background:${c.color}"></div></div><span class="v">${p} %</span></div>`;
  }).join('');
  const seg = (k, l) => `<button class="${n === k ? 'on' : ''}" onclick="location.hash='#stats?n=${k}'">${l}</button>`;

  $('#view').innerHTML = `
    <div class="card">
      <div class="row spread"><h2 style="margin:0">📊 Bilan</h2><div class="seg">${seg(7, '7 j')}${seg(30, '30 j')}${seg(90, '90 j')}</div></div>
      <div class="kpis" style="margin-top:12px">
        <div class="kpi"><b>${avg} %</b><span>réalisation moyenne</span></div>
        <div class="kpi"><b>${met}/${tracked.length}</b><span>jours objectif atteint</span></div>
        <div class="kpi"><b>🔥 ${streak}</b><span>jours d'affilée</span></div>
      </div>
      <h3>14 derniers jours</h3>
      <div class="days7">${dots}</div>
      <p class="small muted">Vert : objectif atteint (≥ ${S.settings.goalPct} %) · orange : ≥ 50 % · rouge : &lt; 50 % · gris : non suivi. Touche un jour pour l'ouvrir.</p>
      <h3>Par activité</h3>
      ${bars || '<p class="muted">Pas encore de données.</p>'}
    </div>`;
}

/* ------------------------------------------------------------------ *
 *  Vue : Modèles et catégories                                       *
 * ------------------------------------------------------------------ */
function viewModeles() {
  const v = $('#view');
  v.innerHTML = `
    <p class="small muted">Les modèles servent de base à chaque journée. Tout est modifiable : horaires, activités, jours.</p>
    ${S.templates.map((t, ti) => `
      <div class="card" data-t="${ti}">
        <div class="row"><input class="grow tname" value="${esc(t.name)}" aria-label="Nom du modèle">
          <button class="icon tdup" title="Dupliquer">⧉</button>
          <button class="icon danger tdel" title="Supprimer">🗑</button></div>
        <div class="row small" style="margin:8px 0">${DAY_LETTERS.map(([d, l]) =>
          `<label class="check"><input type="checkbox" class="tday" value="${d}" ${t.days.includes(d) ? 'checked' : ''}>${l}</label>`).join('')}</div>
        <div class="teditor"></div>
      </div>`).join('')}
    <button id="addTpl">＋ Nouveau modèle</button>
    <div class="card" style="margin-top:12px">
      <h2>Catégories</h2>
      <div id="cats"></div>
      <button id="addCat">＋ Catégorie</button>
    </div>`;

  S.templates.forEach((t, ti) => {
    const card = v.querySelector(`[data-t="${ti}"]`);
    mountEditor($('.teditor', card), t.slots, () => touch('templates'));
    $('.tname', card).oninput = (e) => { t.name = e.target.value; touch('templates'); };
    card.querySelectorAll('.tday').forEach((cb) => cb.onchange = () => {
      const d = +cb.value;
      if (cb.checked) {
        S.templates.forEach((o) => { o.days = o.days.filter((x) => x !== d); });
        t.days.push(d);
      } else t.days = t.days.filter((x) => x !== d);
      touch('templates'); viewModeles();
    });
    $('.tdup', card).onclick = () => {
      S.templates.push({ ...clone(t), id: uid(), name: t.name + ' (copie)', days: [] });
      touch('templates'); viewModeles();
    };
    $('.tdel', card).onclick = () => {
      if (S.templates.length < 2) return toast('Il faut garder au moins un modèle');
      if (!confirm(`Supprimer le modèle « ${t.name} » ?`)) return;
      S.templates.splice(ti, 1); touch('templates'); viewModeles();
    };
  });
  $('#addTpl').onclick = () => { S.templates.push({ id: uid(), name: 'Nouveau modèle', days: [], slots: [] }); touch('templates'); viewModeles(); };

  const drawCats = () => {
    $('#cats').innerHTML = S.categories.map((c, i) => `
      <div class="row" data-c="${i}" style="margin-bottom:6px">
        <input type="color" value="${c.color}" class="ccol"><input class="grow cname" value="${esc(c.name)}">
        <button class="icon danger cdel">✕</button></div>`).join('');
  };
  drawCats();
  $('#cats').oninput = (e) => {
    const i = e.target.closest('[data-c]')?.dataset.c; if (i == null) return;
    if (e.target.classList.contains('cname')) S.categories[i].name = e.target.value;
    if (e.target.classList.contains('ccol')) S.categories[i].color = e.target.value;
    touch('categories');
  };
  $('#cats').onclick = (e) => {
    if (!e.target.classList.contains('cdel')) return;
    const i = +e.target.closest('[data-c]').dataset.c;
    if (!confirm(`Supprimer la catégorie « ${S.categories[i].name} » ?`)) return;
    S.categories.splice(i, 1); touch('categories'); drawCats();
  };
  $('#addCat').onclick = () => { S.categories.push({ id: uid(), name: 'Nouvelle', color: '#0ea5e9' }); touch('categories'); drawCats(); };
}

/* ------------------------------------------------------------------ *
 *  Vue : Réglages (notifications, synchro, sauvegarde)               *
 * ------------------------------------------------------------------ */
const pushOn = () => localStorage.getItem('planning.push') === syncId;

function viewReglages() {
  const st = S.settings;
  const perm = 'Notification' in window ? Notification.permission : 'non supporté';
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#view').innerHTML = `
    <div class="card">
      <h2>🔔 Notifications</h2>
      <p class="small">État : <b>${pushOn() ? 'actives (même app fermée)' : perm === 'granted' ? 'autorisées (seulement app ouverte)' : 'désactivées'}</b>
        ${server.push ? '' : '<br><span class="muted">Serveur push non configuré : rappels seulement quand l\'app est ouverte.</span>'}</p>
      ${isIOS && !standalone ? '<p class="banner small">Sur iPhone : touche Partager → « Sur l\'écran d\'accueil », puis ouvre l\'app depuis l\'icône pour activer les notifications.</p>' : ''}
      <div class="row"><button class="primary" id="enable">Activer sur cet appareil</button><button id="test">Tester</button></div>
      <h3>Rappel du soir</h3>
      <div class="row"><label class="check"><input type="checkbox" id="eveningOn" ${st.eveningOn !== false ? 'checked' : ''}> « Planifie ta journée de demain » à</label>
        <input class="hm" inputmode="numeric" maxlength="5" id="eveningTime" value="${st.eveningTime}"></div>
      <h3>Rappels des créneaux</h3>
      <div class="row"><label class="check"><input type="checkbox" id="slotReminders" ${st.slotReminders !== false ? 'checked' : ''}> Au début de chaque activité</label>
        <select id="reminderLead">${[0, 5, 10, 15].map((m) => `<option value="${m}" ${+st.reminderLead === m ? 'selected' : ''}>${m ? m + ' min avant' : 'à l\'heure'}</option>`).join('')}</select></div>
      <h3>Objectif</h3>
      <div class="row"><span>Journée réussie à partir de</span>
        <select id="goalPct">${[100, 90, 80, 70].map((p) => `<option ${+st.goalPct === p ? 'selected' : ''}>${p}</option>`).join('')}</select><span>%</span></div>
      <h3>Fuseau horaire</h3>
      <input id="timezone" value="${esc(st.timezone)}" style="width:100%">
    </div>
    <div class="card">
      <h2>🔄 Synchronisation (téléphone ↔ PC)</h2>
      <p class="small">${server.ok ? 'Serveur connecté.' : '<span class="muted">Aucun serveur : les données restent sur cet appareil.</span>'}</p>
      <p class="small">Ton code : <code id="code" style="user-select:all">${syncId}</code> <button class="icon" id="copy">Copier</button></p>
      <p class="small muted">Sur ton autre appareil, colle ce code ci-dessous pour retrouver les mêmes données. Garde-le secret.</p>
      <div class="row"><input class="grow" id="newCode" placeholder="Coller le code d'un autre appareil"><button id="useCode">Utiliser</button></div>
    </div>
    <div class="card">
      <h2>💾 Sauvegarde</h2>
      <div class="row"><button id="export">Exporter (fichier)</button>
        <label class="btn">Importer<input type="file" id="import" accept="application/json" hidden></label>
        <button class="danger" id="reset">Réinitialiser</button></div>
    </div>`;

  const setS = (k, val) => { S.settings[k] = val; touch('settings'); };
  $('#eveningOn').onchange = (e) => setS('eveningOn', e.target.checked);
  $('#eveningTime').onchange = (e) => { const v = normHM(e.target.value); if (!v) { toast('Heure invalide'); e.target.value = S.settings.eveningTime; return; } e.target.value = v; setS('eveningTime', v); };
  $('#slotReminders').onchange = (e) => setS('slotReminders', e.target.checked);
  $('#reminderLead').onchange = (e) => setS('reminderLead', +e.target.value);
  $('#goalPct').onchange = (e) => setS('goalPct', +e.target.value);
  $('#timezone').onchange = (e) => {
    try { new Intl.DateTimeFormat('fr', { timeZone: e.target.value }); setS('timezone', e.target.value); toast('Fuseau enregistré'); }
    catch { toast('Fuseau inconnu (ex. Africa/Dakar)'); e.target.value = S.settings.timezone; }
  };
  $('#enable').onclick = enableNotifications;
  $('#test').onclick = testNotification;
  $('#copy').onclick = () => navigator.clipboard?.writeText(syncId).then(() => toast('Code copié'));
  $('#useCode').onclick = async () => {
    const code = $('#newCode').value.trim();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return toast('Code invalide');
    if (!server.ok) return toast('Serveur indisponible');
    const r = await fetch(`/api/state/${code}`); const { state } = await r.json();
    if (!state) return toast('Aucune donnée pour ce code');
    syncId = code; localStorage.setItem('planning.syncId', code);
    S = mergeStates(S, state); persist();
    if (Notification?.permission === 'granted' && server.push) await subscribePush();
    await syncNow(); toast('Appareil relié ✅'); render();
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
      S = data; S.meta = { templates: Date.now(), categories: Date.now(), settings: Date.now() };
      persist(); syncNow(); toast('Import réussi'); render();
    } catch { toast('Fichier invalide'); }
  };
  $('#reset').onclick = () => {
    if (!confirm('Revenir au planning de départ ? Les modèles et réglages seront remplacés (l\'historique des jours est gardé).')) return;
    const d = defaults(); const now = Date.now();
    S = { ...d, days: S.days, meta: { templates: now, categories: now, settings: now } };
    persist(); syncNow(); render();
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
  if (!r.ok) throw new Error('abonnement refusé');
  localStorage.setItem('planning.push', syncId);
}

async function enableNotifications() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return toast('Notifications non supportées sur ce navigateur');
  const p = await Notification.requestPermission();
  if (p !== 'granted') return toast('Permission refusée : autorise les notifications dans les réglages du navigateur');
  S.settings.timezone ||= Intl.DateTimeFormat().resolvedOptions().timeZone; touch('settings');
  if (server.push) {
    try { await subscribePush(); await syncNow(); toast('Notifications activées ✅'); }
    catch (e) { toast('Erreur push : ' + e.message); }
  } else toast('Activées (quand l\'app est ouverte)');
  viewReglages();
}

async function localNotify(title, body, url = '/#jour', tag) {
  const reg = await navigator.serviceWorker?.ready;
  if (reg && Notification.permission === 'granted') reg.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/badge.png', data: { url } });
}

async function testNotification() {
  if (pushOn() && server.push) {
    const r = await fetch(`/api/test/${syncId}`, { method: 'POST' }); const { sent } = await r.json();
    toast(sent ? 'Notification envoyée' : 'Aucun appareil abonné');
  } else if (Notification.permission === 'granted') localNotify('✅ Test', 'Les notifications fonctionnent.', '/#jour', 'test');
  else toast('Active d\'abord les notifications');
}

// Rappels locaux quand l'app est ouverte et que le push serveur n'est pas actif.
const fired = new Set();
function localTick() {
  if (pushOn() || !('Notification' in window) || Notification.permission !== 'granted') return;
  const st = S.settings; const d = today(); const m = nowMin();
  const fire = (key, ...args) => { if (!fired.has(key)) { fired.add(key); localNotify(...args); } };
  if (st.eveningOn !== false && m === toMin(st.eveningTime)) fire('soir' + d, '🌙 Prépare ta journée de demain', 'Fais le bilan d\'aujourd\'hui puis planifie demain.', '/#soir', 'soir');
  if (st.slotReminders !== false) for (const s of dayOf(d).slots) {
    if (toMin(s.start) - Number(st.reminderLead || 0) === m) fire(d + s.start, `⏰ ${s.start} – ${s.title}`, `Jusqu'à ${s.end}`, '/#jour', 'slot');
  }
}

/* ------------------------------------------------------------------ *
 *  Routeur                                                           *
 * ------------------------------------------------------------------ */
const routes = { jour: viewJour, plan: viewPlan, soir: viewSoir, stats: viewStats, modeles: viewModeles, reglages: viewReglages };

function render() {
  const [name, query] = (location.hash.slice(1) || 'jour').split('?');
  const view = routes[name] ? name : 'jour';
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (view === 'plan' ? 'jour' : view)));
  routes[view](new URLSearchParams(query || ''));
}

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncNow(); if (location.hash.startsWith('#jour') || !location.hash) render(); } });
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.url) location.hash = new URL(e.data.url, location.origin).hash; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
render();
setInterval(localTick, 20000);
setInterval(() => { if (!document.hidden && (location.hash.startsWith('#jour') || !location.hash) && !document.activeElement?.matches('textarea')) render(); }, 60000);
checkServer().then(syncNow);
