// Logique partagée entre l'application (navigateur) et le serveur (Worker).

export const toMin = (hm) => {
  const [h, m] = String(hm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const fromMin = (min) => {
  min = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
};

// Modèle utilisé pour un jour de la semaine (0 = dimanche … 6 = samedi).
export function templateFor(state, weekday) {
  const list = state.templates || [];
  return list.find((t) => (t.days || []).includes(weekday)) || list[0] || { slots: [] };
}

// Les créneaux prévus pour une date (planning validé, sinon modèle).
export function slotsFor(state, date, weekday) {
  const day = state.days && state.days[date];
  if (day) return day.slots || [];
  return templateFor(state, weekday).slots || [];
}

// Score d'une journée : fait = 1, partiel = 0,5.
export function scoreOf(slots) {
  const total = slots.length;
  let pts = 0, done = 0, partial = 0, missed = 0, unset = 0;
  for (const s of slots) {
    if (s.status === 'done') { pts += 1; done++; }
    else if (s.status === 'partial') { pts += 0.5; partial++; }
    else if (s.status === 'missed') missed++;
    else unset++;
  }
  return { total, done, partial, missed, unset, pct: total ? Math.round((pts / total) * 100) : 0 };
}

// Fusion de deux états (synchronisation multi-appareils) :
// pour chaque partie, la version la plus récente gagne.
export function mergeStates(a, b) {
  if (!a) return b;
  if (!b) return a;
  const out = { ...a, meta: { ...(a.meta || {}) }, days: { ...(a.days || {}) } };
  for (const k of ['templates', 'categories', 'settings']) {
    const ta = (a.meta && a.meta[k]) || 0;
    const tb = (b.meta && b.meta[k]) || 0;
    if (tb > ta) { out[k] = b[k]; out.meta[k] = tb; }
  }
  for (const [d, day] of Object.entries(b.days || {})) {
    const cur = out.days[d];
    if (!cur || (day.updatedAt || 0) > (cur.updatedAt || 0)) out.days[d] = day;
  }
  return out;
}

// Date et heure locales dans un fuseau donné.
export function localParts(date, timeZone) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
    }).formatToParts(date);
  } catch {
    return localParts(date, 'UTC');
  }
  const get = (t) => parts.find((p) => p.type === t).value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const hm = `${get('hour')}:${get('minute')}`;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hm, min: toMin(hm), weekday: wd };
}
