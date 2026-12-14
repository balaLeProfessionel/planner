// Serveur de « Mon Planning » (Cloudflare Worker)
//  - sert l'application (dossier public/)
//  - synchronise les données entre appareils (base D1)
//  - envoie les notifications push chaque minute (cron)

import { sendPush } from './webpush.js';
import { msg } from './messages.js';
import { handleAccount } from './account.js';
import { mailReady } from './mail.js';
import { mergeStates, slotsFor, localParts, toMin, scoreOf } from '../public/shared.js';

const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

function vapidOf(env) {
  return {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT || 'mailto:planning@example.com',
  };
}

async function getState(env, id) {
  const row = await env.DB.prepare('SELECT state FROM users WHERE id = ?').bind(id).first();
  return row ? JSON.parse(row.state) : null;
}

async function putState(env, id, state) {
  await env.DB.prepare(
    'INSERT INTO users (id, state, updated_at) VALUES (?1, ?2, ?3) ' +
    'ON CONFLICT(id) DO UPDATE SET state = ?2, updated_at = ?3'
  ).bind(id, JSON.stringify(state), Date.now()).run();
}

async function pushToUser(env, userId, message) {
  const { results } = await env.DB.prepare('SELECT endpoint, data FROM subs WHERE user_id = ?').bind(userId).all();
  let sent = 0;
  for (const row of results) {
    try {
      const res = await sendPush(JSON.parse(row.data), message, vapidOf(env));
      if (res.status === 404 || res.status === 410) {
        await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(row.endpoint).run();
      } else if (res.ok) sent++;
      else console.log('push refusé', res.status, await res.text());
    } catch (e) {
      console.log('erreur push', e && e.message);
    }
  }
  return sent;
}

// Messages à envoyer à cet utilisateur pour la minute en cours.
export function messagesFor(state, now) {
  const st = state.settings || {};
  const tz = st.timezone || 'Africa/Dakar';
  const t = localParts(now, tz);
  const m = msg(st.lang);
  const out = [];

  if (st.eveningOn !== false && t.hm === (st.eveningTime || '23:00')) {
    const today = scoreOf(slotsFor(state, t.date, t.weekday));
    out.push({
      title: m.eveningTitle,
      body: m.eveningBody(today),
      url: '/#soir',
      tag: 'soir-' + t.date,
    });
  }

  if (st.slotReminders !== false) {
    const lead = Number(st.reminderLead || 0);
    for (const s of slotsFor(state, t.date, t.weekday)) {
      if (toMin(s.start) - lead === t.min) {
        out.push({
          title: `${s.start} · ${s.title}`,
          body: lead > 0 ? m.soon(lead, s.end) : m.now(s.end),
          url: '/#jour',
          tag: 'slot-' + t.date + '-' + s.start,
        });
      }
    }
  }
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (!p.startsWith('/api/')) return env.ASSETS.fetch(request);

    if (p === '/api/health') return json({ ok: true, push: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY), mail: mailReady(env) });
    if (/^\/api\/(auth\/|me$|admin\/|announcement$)/.test(p)) return handleAccount(request, env, ctx, p, pushToUser);
    if (p === '/api/vapid') return json({ publicKey: env.VAPID_PUBLIC_KEY || null });

    const m = p.match(/^\/api\/(state|sub|test)\/([^/]+)$/);
    if (!m || !ID_RE.test(m[2])) return json({ error: 'introuvable' }, 404);
    const [, kind, id] = m;

    if (kind === 'state') {
      if (request.method === 'GET') {
        const state = await getState(env, id);
        return state ? json({ state }) : json({ state: null });
      }
      if (request.method === 'PUT') {
        const body = await request.json();
        if (!body || typeof body.state !== 'object') return json({ error: 'état invalide' }, 400);
        const merged = mergeStates(await getState(env, id), body.state);
        await putState(env, id, merged);
        return json({ state: merged });
      }
    }

    if (kind === 'sub') {
      const body = await request.json().catch(() => null);
      const sub = body && body.subscription;
      if (!sub || !sub.endpoint || !sub.keys) return json({ error: 'abonnement invalide' }, 400);
      if (request.method === 'POST') {
        await env.DB.prepare(
          'INSERT INTO subs (endpoint, user_id, data, created_at) VALUES (?1, ?2, ?3, ?4) ' +
          'ON CONFLICT(endpoint) DO UPDATE SET user_id = ?2, data = ?3'
        ).bind(sub.endpoint, id, JSON.stringify(sub), Date.now()).run();
        return json({ ok: true });
      }
      if (request.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(sub.endpoint).run();
        return json({ ok: true });
      }
    }

    if (kind === 'test' && request.method === 'POST') {
      const m = msg((await getState(env, id))?.settings?.lang);
      const sent = await pushToUser(env, id, {
        title: m.testTitle,
        body: m.testBody,
        url: '/#jour',
        tag: 'test',
      });
      return json({ sent });
    }

    return json({ error: 'méthode non autorisée' }, 405);
  },

  async scheduled(event, env, ctx) {
    if (!env.VAPID_PRIVATE_KEY) return;
    const now = new Date(event.scheduledTime);
    const { results } = await env.DB.prepare(
      'SELECT id, state FROM users WHERE id IN (SELECT DISTINCT user_id FROM subs)'
    ).all();
    const jobs = [];
    for (const row of results) {
      let state;
      try { state = JSON.parse(row.state); } catch { continue; }
      for (const msg of messagesFor(state, now)) jobs.push(pushToUser(env, row.id, msg));
    }
    ctx.waitUntil(Promise.all(jobs));
  },
};
