// Textes des notifications envoyées par le serveur, dans la langue choisie par l'utilisateur.
const M = {
  fr: {
    eveningTitle: 'Prépare ta journée de demain',
    eveningBody: (d) => `Aujourd’hui : ${d.done} sur ${d.total} terminées (${d.pct} %). Coche ce qui reste, puis valide demain.`,
    now: (end) => `Maintenant, jusqu’à ${end}`,
    soon: (lead, end) => `Dans ${lead} min, jusqu’à ${end}`,
    testTitle: 'Rappel d’essai', testBody: 'Les rappels arrivent bien sur cet appareil.',
  },
  en: {
    eveningTitle: 'Plan your day for tomorrow',
    eveningBody: (d) => `Today: ${d.done} of ${d.total} done (${d.pct}%). Check off what is left, then confirm tomorrow.`,
    now: (end) => `Now, until ${end}`,
    soon: (lead, end) => `In ${lead} min, until ${end}`,
    testTitle: 'Test reminder', testBody: 'Reminders are reaching this device.',
  },
  es: {
    eveningTitle: 'Prepara tu día de mañana',
    eveningBody: (d) => `Hoy: ${d.done} de ${d.total} hechas (${d.pct} %). Marca lo que falta y confirma mañana.`,
    now: (end) => `Ahora, hasta las ${end}`,
    soon: (lead, end) => `En ${lead} min, hasta las ${end}`,
    testTitle: 'Recordatorio de prueba', testBody: 'Los recordatorios llegan a este dispositivo.',
  },
  ar: {
    eveningTitle: 'حضّر يوم الغد',
    eveningBody: (d) => `اليوم: أُنجز ${d.done} من ${d.total} (${d.pct}%). حدّد ما تبقّى، ثم اعتمد خطة الغد.`,
    now: (end) => `الآن، حتى ${end}`,
    soon: (lead, end) => `بعد ${lead} د، حتى ${end}`,
    testTitle: 'تذكير تجريبي', testBody: 'التذكيرات تصل إلى هذا الجهاز.',
  },
};
export const msg = (lang) => M[lang] || M.fr;
