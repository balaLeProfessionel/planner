import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const ece = createRequire(import.meta.url)('http_ece');
import { encryptPayload, vapidToken, b64uEncode, b64uDecode } from '../worker/webpush.js';
import { messagesFor } from '../worker/index.js';
import { mergeStates } from '../public/shared.js';

test('le chiffrement push se déchiffre avec la bibliothèque de référence', async () => {
  // Navigateur simulé : paire ECDH + secret d'authentification
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPub = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const uaJwk = await crypto.subtle.exportKey('jwk', ua.privateKey);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: b64uEncode(uaPub), auth: b64uEncode(auth) } };

  const msg = JSON.stringify({ title: '🌙 Prépare ta journée de demain', body: 'é à ç' });
  const body = await encryptPayload(sub, msg);

  const { createECDH } = await import('node:crypto');
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(b64uDecode(uaJwk.d)));
  const plain = ece.decrypt(Buffer.from(body), {
    version: 'aes128gcm', privateKey: ecdh, authSecret: Buffer.from(auth),
  });
  assert.equal(plain.toString('utf8'), msg);
});

test('le jeton VAPID est un JWT ES256 valide', async () => {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = b64uEncode(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
  const privateKey = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
  const jwt = await vapidToken('https://fcm.googleapis.com/fcm/send/abc', { publicKey, privateKey, subject: 'mailto:a@b.c' });
  const [h, c, s] = jwt.split('.');
  const claims = JSON.parse(new TextDecoder().decode(b64uDecode(c)));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, b64uDecode(s), new TextEncoder().encode(`${h}.${c}`));
  assert.ok(ok);
});

const state = {
  settings: { timezone: 'Africa/Dakar', eveningTime: '23:00', slotReminders: true, reminderLead: 0 },
  templates: [
    { name: 'Semaine', days: [1, 2, 3, 4, 5], slots: [{ start: '08:00', end: '09:50', title: 'Cours I' }] },
    { name: 'WE', days: [6, 0], slots: [{ start: '08:00', end: '09:50', title: 'Devoirs' }] },
  ],
  days: { '2026-12-15': { planned: true, slots: [{ start: '08:00', end: '09:00', title: 'Examen', status: null }] } },
};

test('rappel du soir à 23h (heure de Dakar)', () => {
  const m = messagesFor(state, new Date('2026-12-14T23:00:00Z'));
  assert.equal(m.length, 1);
  assert.match(m[0].title, /demain/);
  assert.equal(m[0].url, '/#soir');
  assert.equal(messagesFor(state, new Date('2026-12-14T22:59:00Z')).length, 0);
});

test('rappel de créneau : modèle ou planning validé', () => {
  assert.equal(messagesFor(state, new Date('2026-12-14T08:00:00Z'))[0].title, '⏰ 08:00 – Cours I'); // lundi, modèle
  assert.equal(messagesFor(state, new Date('2026-12-15T08:00:00Z'))[0].title, '⏰ 08:00 – Examen'); // planning validé
  assert.equal(messagesFor(state, new Date('2026-12-19T08:00:00Z'))[0].title, '⏰ 08:00 – Devoirs'); // samedi
  const early = { ...state, settings: { ...state.settings, reminderLead: 10 } };
  assert.equal(messagesFor(early, new Date('2026-12-14T07:50:00Z')).length, 1);
});

test('fusion multi-appareils : le plus récent gagne', () => {
  const a = { meta: { templates: 5, settings: 1 }, templates: ['A'], settings: { x: 1 }, days: { d1: { updatedAt: 3, v: 'a' }, d2: { updatedAt: 9, v: 'a' } } };
  const b = { meta: { templates: 2, settings: 7 }, templates: ['B'], settings: { x: 2 }, days: { d1: { updatedAt: 4, v: 'b' }, d3: { updatedAt: 1, v: 'b' } } };
  const m = mergeStates(a, b);
  assert.deepEqual(m.templates, ['A']);
  assert.deepEqual(m.settings, { x: 2 });
  assert.equal(m.days.d1.v, 'b'); assert.equal(m.days.d2.v, 'a'); assert.equal(m.days.d3.v, 'b');
});
