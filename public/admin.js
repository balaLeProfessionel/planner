// Administration (Plus › Administration), visible seulement pour les emails listés dans ADMIN_EMAILS.
// Outil réservé à l'éditeur de l'application : textes en français uniquement.
import { icon } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ago = (ms) => {
  if (!ms) return 'jamais';
  const d = Math.floor((Date.now() - ms) / 86_400_000);
  return d <= 0 ? 'aujourd’hui' : d === 1 ? 'hier' : `il y a ${d} jours`;
};

// ctx : { api, toast, crumb }
export async function viewAdmin(view, ctx) {
  const { api, toast, crumb } = ctx;
  view.innerHTML = `${crumb()}
    <div class="pagehead"><div><h1 tabindex="-1">Administration</h1><p class="sub">Réservé à l’éditeur de l’application</p></div></div>
    <section class="block" aria-labelledby="ad1"><h2 id="ad1">En chiffres</h2><div id="adStats"><p class="hint">Chargement…</p></div></section>
    <section class="block" aria-labelledby="ad2"><h2 id="ad2">Utilisateurs avec un compte</h2>
      <form id="adSearch" class="tools" role="search">
        <label class="field grow"><span>Chercher par email</span><input type="search" id="adQ" autocomplete="off" spellcheck="false" dir="ltr"></label>
        <button type="submit" class="btn">Chercher</button>
      </form>
      <div id="adUsers"></div>
    </section>
    <section class="block" aria-labelledby="ad3"><h2 id="ad3">Annonce</h2>
      <p class="hint">Affichée en haut de l’écran Jour, chez tous les utilisateurs, jusqu’à ce qu’ils la masquent. Une seule annonce active à la fois.</p>
      <form id="adAnn" class="form">
        <label class="field"><span>Texte de l’annonce</span><textarea id="adText" rows="3" maxlength="500"></textarea></label>
        <label class="check"><input type="checkbox" id="adPush"> Envoyer aussi une notification aux appareils qui ont activé les rappels</label>
        <div class="actions"><button type="submit" class="btn btn-primary">Publier l’annonce</button></div>
      </form>
      <div id="adAnnList"></div>
    </section>
    <section class="block" aria-labelledby="ad4"><h2 id="ad4">Paiements</h2>
      <p class="hint">Le paiement n’est pas encore branché (voir docs/abonnement.md). En attendant, tu peux offrir ou prolonger Premium à la main dans la liste des utilisateurs.</p>
    </section>`;

  const fail = (e) => toast(e?.message === 'forbidden' ? 'Accès refusé.' : 'Le serveur n’a pas répondu. Réessaie.');

  async function loadStats() {
    try {
      const s = await api('/api/admin/stats');
      const row = (label, value, hint = '') => `<tr><th scope="row">${label}${hint ? `<span class="hint">${hint}</span>` : ''}</th><td class="num">${value}</td></tr>`;
      document.getElementById('adStats').innerHTML = `<table class="bytype admin-stats"><tbody>
        ${row('Appareils ou personnes', s.users, 'avec ou sans compte')}
        ${row('Actifs sur 7 jours', s.active7)}
        ${row('Actifs sur 30 jours', s.active30)}
        ${row('Comptes avec email', s.accounts, `${s.accountsNew7} nouveaux cette semaine`)}
        ${row('Rappels activés', s.pushUsers, 'utilisateurs avec au moins un appareil')}
        ${row('Premium en cours', s.premium)}
      </tbody></table>
      ${s.mail ? '' : '<p class="notice">L’envoi d’emails n’est pas configuré : personne ne peut encore se connecter. Voir README, « Connexion par email ».</p>'}`;
    } catch (e) { fail(e); }
  }

  async function loadUsers(q = '') {
    const box = document.getElementById('adUsers');
    try {
      const { users } = await api('/api/admin/users?q=' + encodeURIComponent(q));
      if (!users.length) { box.innerHTML = `<p class="empty">${q ? 'Aucun compte ne correspond.' : 'Aucun compte pour l’instant.'}</p>`; return; }
      box.innerHTML = `<ul class="admin-users">${users.map((u) => {
        const premium = u.until && u.until > Date.now();
        return `<li data-u="${esc(u.user_id)}">
          <p class="au-mail" dir="ltr">${esc(u.email)}</p>
          <p class="hint">Inscrit le ${date(u.created_at)} · actif ${ago(u.active_at)} · ${u.devices} appareil${u.devices > 1 ? 's' : ''} avec rappels</p>
          <p>${premium ? `<strong>Premium jusqu’au ${date(u.until)}</strong>${u.note ? ` · ${esc(u.note)}` : ''}` : 'Gratuit'}</p>
          <div class="actions">
            <button type="button" class="btn" data-ext="30">${icon('plus')}1 mois</button>
            <button type="button" class="btn" data-ext="365">${icon('plus')}1 an</button>
            ${premium ? '<button type="button" class="btn btn-quiet" data-rm>Retirer Premium</button>' : ''}
          </div>
        </li>`;
      }).join('')}</ul>`;
    } catch (e) { fail(e); }
  }

  async function loadAnn() {
    try {
      const { announcements } = await api('/api/admin/announcements');
      document.getElementById('adAnnList').innerHTML = announcements.length ? `<h3 class="h3">Dernières annonces</h3><ul class="admin-ann">${announcements.map((a) => `
        <li><p>${esc(a.text)}</p><p class="hint">${date(a.created_at)}${a.pushed ? ' · notification envoyée' : ''} · ${a.active ? '<strong>affichée</strong>' : 'retirée'}</p>
          ${a.active ? `<button type="button" class="btn btn-quiet" data-stop="${a.id}">Retirer l’annonce</button>` : ''}</li>`).join('')}</ul>` : '';
    } catch (e) { fail(e); }
  }

  document.getElementById('adSearch').onsubmit = (e) => { e.preventDefault(); loadUsers(document.getElementById('adQ').value); };
  document.getElementById('adUsers').onclick = async (e) => {
    const li = e.target.closest('[data-u]'); const b = e.target.closest('button'); if (!li || !b) return;
    const userId = li.dataset.u;
    const mail = li.querySelector('.au-mail').textContent;
    try {
      if (b.dataset.ext) {
        const note = b.dataset.ext === '365' ? 'offert 1 an' : 'offert 1 mois';
        await api('/api/admin/sub', { method: 'POST', body: { userId, action: 'extend', days: Number(b.dataset.ext), note } });
        toast(`Premium prolongé pour ${mail}.`);
      } else if (b.hasAttribute('data-rm')) {
        if (!confirm(`Retirer Premium à ${mail} ?`)) return;
        await api('/api/admin/sub', { method: 'POST', body: { userId, action: 'remove' } });
        toast(`Premium retiré pour ${mail}.`);
      }
      loadUsers(document.getElementById('adQ').value); loadStats();
    } catch (err) { fail(err); }
  };
  document.getElementById('adAnn').onsubmit = async (e) => {
    e.preventDefault();
    const text = document.getElementById('adText').value.trim();
    if (!text) { toast('Écris le texte de l’annonce.'); document.getElementById('adText').focus(); return; }
    const push = document.getElementById('adPush').checked;
    if (push && !confirm('Envoyer cette annonce en notification à tous les appareils abonnés ?')) return;
    try {
      const r = await api('/api/admin/announcements', { method: 'POST', body: { text, push } });
      document.getElementById('adText').value = ''; document.getElementById('adPush').checked = false;
      toast(push ? `Annonce publiée et envoyée à ${r.pushed} utilisateur${r.pushed > 1 ? 's' : ''}.` : 'Annonce publiée.');
      loadAnn();
    } catch (err) { fail(err); }
  };
  document.getElementById('adAnnList').onclick = async (e) => {
    const b = e.target.closest('[data-stop]'); if (!b) return;
    try { await api(`/api/admin/announcements/${b.dataset.stop}/stop`, { method: 'POST' }); toast('Annonce retirée.'); loadAnn(); } catch (err) { fail(err); }
  };

  await Promise.all([loadStats(), loadUsers(), loadAnn()]);
}
