// Comptes facultatifs (connexion par code envoyé par email), annonces et administration.
//
//  POST /api/auth/start    { email, lang }                  → envoie un code à 6 chiffres
//  POST /api/auth/verify   { email, code, syncId }          → { token, email, userId, isAdmin }
//  POST /api/auth/logout   (Authorization: Bearer <jeton>)
//  GET  /api/me            (Bearer)                         → { email, userId, isAdmin, premiumUntil }
//  GET  /api/announcement                                   → dernière annonce active
//  /api/admin/...          (Bearer d'un email listé dans ADMIN_EMAILS)

import { sendLoginCode, mailReady } from './mail.js';
import { msg } from './messages.js';

const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const MIN = 60_000, DAY = 86_400_000;
const CODE_TTL = 10 * MIN, SESSION_TTL = 180 * DAY;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const err = (code, status) => json({ error: code }, status);

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function sixDigits() {
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= 4_294_000_000); // pas de biais
  return String(a[0] % 1_000_000).padStart(6, '0');
}
const newId = () => b64u(crypto.getRandomValues(new Uint8Array(18)));
const normEmail = (e) => String(e || '').trim().toLowerCase();
export const isAdminEmail = (env, email) =>
  String(env.ADMIN_EMAILS || '').split(',').map(normEmail).filter(Boolean).includes(normEmail(email));

async function sessionOf(request, env) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{20,})$/);
  if (!m) return null;
  const row = await env.DB.prepare('SELECT s.email, a.user_id FROM sessions s JOIN accounts a ON a.email = s.email WHERE s.token_hash = ? AND s.expires > ?')
    .bind(await sha256(m[1]), Date.now()).first();
  return row ? { email: row.email, userId: row.user_id, isAdmin: isAdminEmail(env, row.email), tokenHash: await sha256(m[1]) } : null;
}

async function premiumUntil(env, userId) {
  const r = await env.DB.prepare('SELECT until FROM subscriptions WHERE user_id = ?').bind(userId).first();
  return r && r.until > Date.now() ? r.until : null;
}

export async function handleAccount(request, env, ctx, path, pushToUser) {
  const now = Date.now();
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};

  /* ---------- Connexion ---------- */
  if (path === '/api/auth/start' && request.method === 'POST') {
    const email = normEmail(body.email);
    if (!EMAIL_RE.test(email)) return err('email', 400);
    if (!mailReady(env)) return err('mail_off', 503);
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const perEmail = await env.DB.prepare('SELECT COUNT(*) n FROM login_codes WHERE email = ? AND created_at > ?').bind(email, now - 15 * MIN).first();
    const perIp = ip ? await env.DB.prepare('SELECT COUNT(*) n FROM login_codes WHERE ip = ? AND created_at > ?').bind(ip, now - 60 * MIN).first() : { n: 0 };
    if (perEmail.n >= 3 || perIp.n >= 10) return err('too_many', 429);
    const code = sixDigits();
    await env.DB.prepare('INSERT INTO login_codes (email, code_hash, ip, attempts, created_at, expires) VALUES (?, ?, ?, 0, ?, ?)')
      .bind(email, await sha256(email + ':' + code), ip, now, now + CODE_TTL).run();
    const ok = await sendLoginCode(env, email, code, body.lang);
    return ok ? json({ ok: true }) : err('mail_failed', 502);
  }

  if (path === '/api/auth/verify' && request.method === 'POST') {
    const email = normEmail(body.email);
    const code = String(body.code || '').replace(/\D/g, '');
    const row = await env.DB.prepare('SELECT rowid, code_hash, attempts FROM login_codes WHERE email = ? AND expires > ? ORDER BY created_at DESC LIMIT 1')
      .bind(email, now).first();
    if (!row) return err('expired', 400);
    if (row.attempts >= 5) return err('too_many', 429);
    if (code.length !== 6 || (await sha256(email + ':' + code)) !== row.code_hash) {
      await env.DB.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE rowid = ?').bind(row.rowid).run();
      return err('wrong_code', 400);
    }
    await env.DB.prepare('DELETE FROM login_codes WHERE email = ? OR expires < ?').bind(email, now).run();

    // Compte existant : on rejoint ses données. Sinon : le code de synchro de l'appareil devient celui du compte.
    let acc = await env.DB.prepare('SELECT user_id FROM accounts WHERE email = ?').bind(email).first();
    if (!acc) {
      let userId = ID_RE.test(body.syncId || '') ? body.syncId : newId();
      const taken = await env.DB.prepare('SELECT 1 FROM accounts WHERE user_id = ?').bind(userId).first();
      if (taken) userId = newId(); // cet appareil était relié à un autre compte
      await env.DB.prepare('INSERT INTO accounts (email, user_id, created_at, last_login) VALUES (?, ?, ?, ?)').bind(email, userId, now, now).run();
      acc = { user_id: userId };
    } else {
      await env.DB.prepare('UPDATE accounts SET last_login = ? WHERE email = ?').bind(now, email).run();
    }
    const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare('INSERT INTO sessions (token_hash, email, created_at, expires) VALUES (?, ?, ?, ?)')
      .bind(await sha256(token), email, now, now + SESSION_TTL).run();
    await env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now).run();
    return json({ token, email, userId: acc.user_id, isAdmin: isAdminEmail(env, email) });
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const s = await sessionOf(request, env);
    if (s) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(s.tokenHash).run();
    return json({ ok: true });
  }

  if (path === '/api/me') {
    const s = await sessionOf(request, env);
    if (!s) return err('session', 401);
    return json({ email: s.email, userId: s.userId, isAdmin: s.isAdmin, premiumUntil: await premiumUntil(env, s.userId) });
  }

  /* ---------- Annonce (publique) ---------- */
  if (path === '/api/announcement') {
    const a = await env.DB.prepare('SELECT id, text, created_at FROM announcements WHERE active = 1 ORDER BY id DESC LIMIT 1').first();
    return json({ announcement: a || null });
  }

  /* ---------- Administration ---------- */
  if (path.startsWith('/api/admin/')) {
    const s = await sessionOf(request, env);
    if (!s) return err('session', 401);
    if (!s.isAdmin) return err('forbidden', 403);
    const route = path.slice('/api/admin/'.length);

    if (route === 'stats') {
      const one = (sql, ...b) => env.DB.prepare(sql).bind(...b).first().then((r) => r.n);
      return json({
        users: await one('SELECT COUNT(*) n FROM users'),
        active7: await one('SELECT COUNT(*) n FROM users WHERE updated_at > ?', now - 7 * DAY),
        active30: await one('SELECT COUNT(*) n FROM users WHERE updated_at > ?', now - 30 * DAY),
        accounts: await one('SELECT COUNT(*) n FROM accounts'),
        accountsNew7: await one('SELECT COUNT(*) n FROM accounts WHERE created_at > ?', now - 7 * DAY),
        pushUsers: await one('SELECT COUNT(DISTINCT user_id) n FROM subs'),
        premium: await one('SELECT COUNT(*) n FROM subscriptions WHERE until > ?', now),
        mail: mailReady(env),
      });
    }

    if (route === 'users') {
      const q = new URL(request.url).searchParams.get('q') || '';
      const { results } = await env.DB.prepare(
        `SELECT a.email, a.user_id, a.created_at, a.last_login, u.updated_at AS active_at, sub.until, sub.note,
           (SELECT COUNT(*) FROM subs WHERE subs.user_id = a.user_id) AS devices
         FROM accounts a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN subscriptions sub ON sub.user_id = a.user_id
         WHERE a.email LIKE ? ORDER BY COALESCE(u.updated_at, a.created_at) DESC LIMIT 50`
      ).bind('%' + normEmail(q).replace(/[%_]/g, '') + '%').all();
      return json({ users: results });
    }

    if (route === 'sub' && request.method === 'POST') {
      const { userId, action } = body;
      const acc = await env.DB.prepare('SELECT email FROM accounts WHERE user_id = ?').bind(userId || '').first();
      if (!acc) return err('unknown_user', 404);
      if (action === 'remove') {
        await env.DB.prepare('DELETE FROM subscriptions WHERE user_id = ?').bind(userId).run();
        return json({ ok: true, until: null });
      }
      const cur = await env.DB.prepare('SELECT until FROM subscriptions WHERE user_id = ?').bind(userId).first();
      let until;
      if (action === 'extend') {
        const days = Number(body.days);
        if (!(days > 0 && days <= 3660)) return err('days', 400);
        until = Math.max(cur?.until || 0, now) + days * DAY;
      } else if (action === 'set') {
        until = Date.parse(body.until + 'T23:59:59Z');
        if (!until || until < now) return err('date', 400);
      } else return err('action', 400);
      await env.DB.prepare(
        'INSERT INTO subscriptions (user_id, plan, until, note, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ' +
        'ON CONFLICT(user_id) DO UPDATE SET plan = ?2, until = ?3, note = ?4, updated_at = ?5, updated_by = ?6'
      ).bind(userId, 'premium', until, String(body.note || '').slice(0, 200), now, s.email).run();
      return json({ ok: true, until });
    }

    if (route === 'announcements') {
      if (request.method === 'POST') {
        const text = String(body.text || '').trim().slice(0, 500);
        if (!text) return err('text', 400);
        await env.DB.prepare('UPDATE announcements SET active = 0').run();
        const r = await env.DB.prepare('INSERT INTO announcements (text, created_at, active, pushed) VALUES (?, ?, 1, ?)')
          .bind(text, now, body.push ? 1 : 0).run();
        let pushed = 0;
        if (body.push && env.VAPID_PRIVATE_KEY) {
          const { results } = await env.DB.prepare('SELECT DISTINCT s.user_id, u.state FROM subs s LEFT JOIN users u ON u.id = s.user_id').all();
          pushed = results.length;
          ctx.waitUntil(Promise.all(results.map((row) => {
            let lang; try { lang = JSON.parse(row.state).settings.lang; } catch {}
            return pushToUser(env, row.user_id, { title: msg(lang).announceTitle, body: text, url: '/#jour', tag: 'annonce' });
          })));
        }
        return json({ ok: true, id: r.meta?.last_row_id, pushed });
      }
      const { results } = await env.DB.prepare('SELECT id, text, created_at, active, pushed FROM announcements ORDER BY id DESC LIMIT 20').all();
      return json({ announcements: results });
    }

    const stop = route.match(/^announcements\/(\d+)\/stop$/);
    if (stop && request.method === 'POST') {
      await env.DB.prepare('UPDATE announcements SET active = 0 WHERE id = ?').bind(Number(stop[1])).run();
      return json({ ok: true });
    }
    return err('not_found', 404);
  }

  return err('not_found', 404);
}
