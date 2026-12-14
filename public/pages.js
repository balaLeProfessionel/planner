// Pages de contenu : Plus, Aide, Gérer son temps, À propos.
import { icon } from './icons.js';

/* ------------------------------------------------------------------ *
 *  À PROPOS : à remplir par l'auteur.                                *
 *  Tant qu'un champ est vide, il n'est pas affiché.                  *
 * ------------------------------------------------------------------ */
export const AUTEUR = {
  nom: '',            // ex. 'Bala …'
  presentation: '',   // quelques phrases : qui tu es, ce que tu étudies, pourquoi cette app
  contact: '',        // ex. un lien GitHub ou une adresse publique (facultatif)
};
const VERSION = '1.0';

const back = `<p class="crumb"><a href="#plus">${icon('left')}Plus</a></p>`;
const head = (title, sub) => `${back}<div class="pagehead"><div><h1 tabindex="-1">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div>`;

/* ---------- Plus ---------- */
export function pagePlus() {
  const item = (href, ic, title, text) => `<li><a href="${href}">${icon(ic)}<span><strong>${title}</strong><span>${text}</span></span>${icon('right')}</a></li>`;
  return `<div class="pagehead"><div><h1 tabindex="-1">Plus</h1></div></div>
  <ul class="menu">
    ${item('#reglages', 'settings', 'Réglages', 'Rappels, objectif, téléphone et PC, sauvegarde')}
    ${item('#aide', 'help', 'Aide', 'Ce que fait chaque écran, et où aller pour chaque besoin')}
    ${item('#temps', 'clock', 'Gérer son temps', 'Pourquoi c’est important, méthodes simples, rester concentré')}
    ${item('#apropos', 'info', 'À propos', 'L’application et son auteur')}
  </ul>`;
}

/* ---------- Aide ---------- */
export function pageAide() {
  const besoin = [
    ['Cocher une activité', 'Jour', 'les boutons à droite de chaque ligne&nbsp;: <b>Terminé</b>, <b>Partiel</b>, <b>Pas fait</b>. Touche à nouveau pour décocher.'],
    ['Changer l’heure ou le nom d’une activité, juste pour un jour', 'Jour', 'touche le nom de l’activité. Un panneau s’ouvre.'],
    ['Écrire une note sur une activité', 'Jour', 'touche le nom de l’activité, puis remplis « Note sur cette activité ».'],
    ['Écrire une note sur la journée', 'Jour', 'bouton <b>Note du jour</b>, ou tout en bas de l’écran.'],
    ['Ajouter un créneau', 'Soir, Modifier ou Modèles', '<b>Insérer ici</b>, au-dessus ou en dessous de n’importe quelle ligne.'],
    ['Préparer demain', 'Soir', 'fais le bilan, puis corrige le planning de demain et touche <b>Valider</b>.'],
    ['Préparer un autre jour (par ex. vendredi prochain)', 'Jour', 'choisis le jour dans la bande de la semaine, puis <b>Modifier</b>.'],
    ['Changer l’emploi du temps de tous les lundis', 'Modèles', 'modifie le modèle du lundi. Ou, en planifiant un lundi, coche « Utiliser aussi ce planning pour tous les lundis ».'],
    ['Avoir un planning spécial (examens, Ramadan…)', 'Modèles', '<b>Dupliquer</b> un modèle, adapte-le, puis choisis-le avec « Partir d’un modèle » au moment de planifier.'],
    ['Voir si je tiens mon planning', 'Progrès', 'pourcentage sur 7, 30 ou 90 jours, jours réussis, résultats par catégorie.'],
    ['Recevoir les rappels', 'Plus › Réglages', '<b>Recevoir les rappels sur cet appareil</b>, puis <b>Envoyer un rappel d’essai</b>.'],
    ['Changer l’heure du rappel du soir', 'Plus › Réglages', 'champ « Heure du rappel du soir ».'],
    ['Utiliser l’app sur mon PC aussi', 'Plus › Réglages', 'copie ton code sur le téléphone et colle-le sur le PC, dans « Code d’un autre appareil ».'],
    ['Garder une copie de mes données', 'Plus › Réglages', '<b>Télécharger une copie</b>. Pour la remettre&nbsp;: <b>Restaurer une copie</b>.'],
    ['Annuler une suppression', '—', 'touche <b>Annuler</b> dans le message qui apparaît en bas, juste après.'],
  ];
  return `${head('Aide', 'Ce que fait chaque écran, et où aller quand tu veux faire quelque chose')}

  <section class="block prose" aria-labelledby="a1">
    <h2 id="a1">Le principe en 4 temps</h2>
    <ol>
      <li><b>Chaque jour part d’un modèle</b>&nbsp;: « Lundi à vendredi » ou « Samedi et dimanche », recopiés de tes feuilles.</li>
      <li><b>Pendant la journée</b>, tu coches chaque activité dans <b>Jour</b>.</li>
      <li><b>Le soir</b> (rappel à 23:00), l’écran <b>Soir</b> te fait faire le bilan d’aujourd’hui, puis préparer demain.</li>
      <li><b>Progrès</b> te montre, semaine après semaine, si tu tiens ton planning.</li>
    </ol>
  </section>

  <section class="block prose" aria-labelledby="a2">
    <h2 id="a2">Les écrans</h2>
    <dl class="defs">
      <dt>${icon('day')}Jour</dt>
      <dd>L’emploi du temps d’une journée, en <b>Liste</b> ou en <b>Chronologie</b> (chaque activité a la hauteur de sa durée, la ligne bleue marque l’heure actuelle). La bande en haut permet de changer de jour. C’est ici que tu coches, et que tu écris tes notes.</dd>
      <dt>${icon('evening')}Soir</dt>
      <dd>Le rendez-vous du soir, en deux étapes&nbsp;: <b>1.</b> as-tu fait ce que tu avais prévu&#8239;? <b>2.</b> le planning de demain, pré-rempli avec ton modèle, à corriger puis valider. C’est l’écran qu’ouvre le rappel de 23:00.</dd>
      <dt>${icon('review')}Progrès</dt>
      <dd>Tes résultats dans la durée&nbsp;: pourcentage réalisé, jours où l’objectif est atteint, série de jours réussis d’affilée, et résultats par catégorie.</dd>
      <dt>${icon('templates')}Modèles</dt>
      <dd>Tes semaines types. Chaque modèle s’applique à des jours (Lun, Mar…). Changer un modèle change tous les jours à venir qui ne sont pas encore validés.</dd>
      <dt>${icon('more')}Plus</dt>
      <dd>Réglages, cette aide, les conseils pour gérer son temps, et la page À propos.</dd>
    </dl>
  </section>

  <section class="block prose" aria-labelledby="a3">
    <h2 id="a3">Les mots de l’application</h2>
    <dl class="defs">
      <dt>Créneau</dt><dd>Une ligne de l’emploi du temps&nbsp;: une heure de début, une heure de fin, une activité.</dd>
      <dt>Activité</dt><dd>Ce que tu fais pendant le créneau, par ex. « Révision Coran + prière Fajr ».</dd>
      <dt>Catégorie</dt><dd>Un groupe d’activités (Coran, Cours I, Prière…). Elle sert seulement à regrouper les résultats dans Progrès. Tu peux les renommer en bas de l’écran Modèles.</dd>
      <dt>Terminé, Partiel, Pas fait</dt><dd>Ce que tu as réellement fait. Terminé compte 1, Partiel ½, Pas fait 0. Une activité non cochée compte 0 aussi.</dd>
      <dt>Journée validée</dt><dd>Une journée que tu as préparée et validée. Sans validation, la journée suit simplement son modèle.</dd>
      <dt>Objectif</dt><dd>Le pourcentage à atteindre pour qu’une journée soit réussie (100 % par défaut, réglable).</dd>
    </dl>
  </section>

  <section class="block" aria-labelledby="a4">
    <h2 id="a4">Je veux…</h2>
    <table class="howto">
      <thead><tr><th scope="col">Je veux…</th><th scope="col">Où aller</th></tr></thead>
      <tbody>${besoin.map(([q, where, how]) => `<tr><th scope="row">${q}</th><td><b>${where}</b>&nbsp;: ${how}</td></tr>`).join('')}</tbody>
    </table>
  </section>

  <section class="block prose" aria-labelledby="a5">
    <h2 id="a5">Écrire une heure</h2>
    <p>Écris comme tu veux&nbsp;: <code>5h30</code>, <code>530</code>, <code>05:30</code> ou <code>17</code> (pour 17:00). L’application remet au bon format. Si deux créneaux se chevauchent, la ligne passe en rouge et un message explique quoi corriger.</p>
  </section>`;
}

/* ---------- Gérer son temps ---------- */
export function pageTemps() {
  return `${head('Gérer son temps', 'Pourquoi c’est important, et des méthodes simples pour s’y tenir')}

  <section class="block prose" aria-labelledby="t1">
    <h2 id="t1">Pourquoi c’est important</h2>
    <blockquote>
      <p>« Par le Temps&#8239;! L’homme est certes en perdition, sauf ceux qui croient et accomplissent les bonnes œuvres, s’enjoignent mutuellement la vérité et s’enjoignent mutuellement l’endurance. »</p>
      <footer>Sourate Al-‘Asr (103), traduction de Muhammad Hamidullah</footer>
    </blockquote>
    <p>Le temps est la seule ressource qu’on ne récupère pas. Une heure perdue ne revient pas, alors qu’une heure bien placée chaque jour finit par faire une grande différence&nbsp;: quelques pages de Coran mémorisées par jour deviennent des sourates entières au bout de quelques mois.</p>
    <blockquote>
      <p>« Profite de cinq choses avant cinq autres&nbsp;: ta jeunesse avant ta vieillesse, ta santé avant ta maladie, ta richesse avant ta pauvreté, ton temps libre avant tes occupations, et ta vie avant ta mort. »</p>
      <footer>Hadith rapporté par al-Hâkim</footer>
    </blockquote>
    <p>Gérer son temps, ce n’est pas remplir chaque minute. C’est décider à l’avance de ce qui compte, pour ne pas laisser l’urgence ou le téléphone décider à ta place.</p>
  </section>

  <section class="block prose" aria-labelledby="t2">
    <h2 id="t2">Des méthodes simples</h2>
    <dl class="defs">
      <dt>Planifier la veille</dt>
      <dd>C’est le rôle de l’écran <b>Soir</b>. En préparant demain avant de dormir, tu sais en te levant quoi faire, sans perdre de temps à hésiter.</dd>
      <dt>Les blocs de temps</dt>
      <dd>Donner à chaque tâche un créneau précis, comme tes feuilles le font déjà. Une tâche sans heure a tendance à glisser au lendemain.</dd>
      <dt>Les prières comme repères</dt>
      <dd>Fajr, Dhohr, Asr, Maghrib et Isha découpent naturellement la journée. Accroche tes blocs de travail à ces repères&nbsp;: « après Fajr, Coran », « après Dhohr, Cours II ».</dd>
      <dt>Le plus important d’abord</dt>
      <dd>Fais la tâche la plus difficile ou la plus importante au moment où tu as le plus d’énergie, souvent tôt le matin. Le reste de la journée paraît ensuite plus léger.</dd>
      <dt>Urgent ou important&#8239;?</dt>
      <dd>Avant d’ajouter une tâche, demande-toi si elle est importante, urgente, les deux, ou aucun des deux. L’important non urgent (réviser, mémoriser, apprendre) est ce qu’on repousse le plus ; c’est lui qu’il faut protéger dans le planning.</dd>
      <dt>La règle des 2 minutes</dt>
      <dd>Si une petite chose prend moins de 2 minutes (répondre à un message, ranger un cahier), fais-la tout de suite au lieu de la noter.</dd>
      <dt>Travailler par sessions</dt>
      <dd>Par exemple 25 minutes de travail concentré, puis 5 minutes de pause ; après 4 sessions, une pause plus longue. Pendant la session, une seule tâche.</dd>
      <dt>Le bilan honnête</dt>
      <dd>Coche <b>Pas fait</b> quand ce n’est pas fait. Un bilan exact t’aide à voir ce qui bloque vraiment, et à ajuster ton modèle plutôt que de culpabiliser.</dd>
    </dl>
  </section>

  <section class="block prose" aria-labelledby="t3">
    <h2 id="t3">Rester concentré</h2>
    <ul>
      <li><b>Le téléphone hors de vue</b> pendant les créneaux de cours et de révision, en mode silencieux ou dans une autre pièce. Ne garde que les rappels de cette application.</li>
      <li><b>Une seule chose à la fois.</b> Passer d’une tâche à l’autre fatigue et fait perdre le fil.</li>
      <li><b>Prépare ton espace avant de commencer</b>&nbsp;: livres, cahier, eau. Chaque interruption pour aller chercher quelque chose coûte du temps de reprise.</li>
      <li><b>Note les distractions</b> au lieu de les suivre&nbsp;: une idée ou une chose à faire qui te traverse l’esprit va dans la note du jour, et tu t’en occupes après le créneau.</li>
      <li><b>Respecte les pauses et le sommeil.</b> Ton planning commence à 5:20&nbsp;: se coucher à une heure régulière est ce qui rend ce réveil tenable.</li>
      <li><b>Commence petit.</b> Si une journée entière à 100 % est trop dure, règle l’objectif à 80 % dans Réglages, puis remonte quand ça devient une habitude.</li>
    </ul>
  </section>`;
}

/* ---------- À propos ---------- */
export function pageApropos() {
  const a = AUTEUR;
  const auteur = a.nom || a.presentation || a.contact
    ? `<section class="block prose" aria-labelledby="p2">
        <h2 id="p2">L’auteur</h2>
        ${a.nom ? `<p><b>${a.nom}</b></p>` : ''}
        ${a.presentation ? `<p>${a.presentation}</p>` : ''}
        ${a.contact ? `<p>Contact&nbsp;: ${a.contact}</p>` : ''}
      </section>`
    : '';
  return `${head('À propos')}
  <section class="block prose" aria-labelledby="p1">
    <h2 id="p1">Mon Planning</h2>
    <p>Une application pour tenir un emploi du temps quotidien&nbsp;: préparer sa journée la veille, cocher ce qui est fait, et voir ses progrès dans la durée.</p>
    <p>Elle est née de deux feuilles écrites à la main, avec deux colonnes « Horaire » et « Activité ». Son allure en garde la trace&nbsp;: papier ligné, encre bleue, et l’icône « 5:20 », l’heure où la journée commence.</p>
  </section>
  ${auteur}
  <section class="block prose" aria-labelledby="p3">
    <h2 id="p3">Tes données</h2>
    <p>Tes plannings restent sur ton appareil. S’ils sont synchronisés, ils sont rangés sur le serveur de l’application sous ton code de synchronisation, sans nom ni adresse e-mail. Garde ce code pour toi.</p>
  </section>
  <p class="hint">Version ${VERSION}</p>`;
}
