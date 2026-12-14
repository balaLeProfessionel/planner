// Envoi des emails (code de connexion).
//  - Production : service Resend (https://resend.com), clé dans le secret RESEND_API_KEY,
//    expéditeur dans la variable MAIL_FROM (adresse d'un domaine vérifié chez Resend).
//  - Développement : DEV_MAIL = "1" dans .dev.vars → le code s'affiche dans le terminal de wrangler.
import { msg } from './messages.js';

export const mailReady = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM) || env.DEV_MAIL === '1';

export async function sendLoginCode(env, email, code, lang) {
  const m = msg(lang);
  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [email],
        subject: m.loginSubject(code),
        text: m.loginText(code),
      }),
    });
    if (!res.ok) { console.log('email refusé', res.status, await res.text()); return false; }
    return true;
  }
  if (env.DEV_MAIL === '1') { console.log(`[dev] code de connexion pour ${email} : ${code}`); return true; }
  return false;
}
