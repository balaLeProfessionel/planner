// Textes des notifications envoyées par le serveur, dans la langue choisie par l'utilisateur.
const M = {
  fr: {
    loginSubject: (c) => `${c} est ton code de connexion`,
    loginText: (c) => `Ton code de connexion : ${c}\n\nIl est valable 10 minutes. Si tu n’as rien demandé, ignore ce message.`,
    announceTitle: 'Annonce',
    eveningTitle: 'Prépare ta journée de demain',
    eveningBody: (d) => `Aujourd’hui : ${d.done} sur ${d.total} terminées (${d.pct} %). Coche ce qui reste, puis valide demain.`,
    now: (end) => `Maintenant, jusqu’à ${end}`,
    soon: (lead, end) => `Dans ${lead} min, jusqu’à ${end}`,
    testTitle: 'Rappel d’essai', testBody: 'Les rappels arrivent bien sur cet appareil.',
  },
  en: {
    loginSubject: (c) => `${c} is your sign-in code`,
    loginText: (c) => `Your sign-in code: ${c}\n\nIt is valid for 10 minutes. If you did not ask for it, ignore this message.`,
    announceTitle: 'Announcement',
    eveningTitle: 'Plan your day for tomorrow',
    eveningBody: (d) => `Today: ${d.done} of ${d.total} done (${d.pct}%). Check off what is left, then confirm tomorrow.`,
    now: (end) => `Now, until ${end}`,
    soon: (lead, end) => `In ${lead} min, until ${end}`,
    testTitle: 'Test reminder', testBody: 'Reminders are reaching this device.',
  },
  es: {
    loginSubject: (c) => `${c} es tu código de acceso`,
    loginText: (c) => `Tu código de acceso: ${c}\n\nEs válido durante 10 minutos. Si no lo has pedido, ignora este mensaje.`,
    announceTitle: 'Aviso',
    eveningTitle: 'Prepara tu día de mañana',
    eveningBody: (d) => `Hoy: ${d.done} de ${d.total} hechas (${d.pct} %). Marca lo que falta y confirma mañana.`,
    now: (end) => `Ahora, hasta las ${end}`,
    soon: (lead, end) => `En ${lead} min, hasta las ${end}`,
    testTitle: 'Recordatorio de prueba', testBody: 'Los recordatorios llegan a este dispositivo.',
  },
  ar: {
    loginSubject: (c) => `${c} هو رمز الدخول الخاص بك`,
    loginText: (c) => `رمز الدخول: ${c}\n\nصالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة.`,
    announceTitle: 'إعلان',
    eveningTitle: 'حضّر يوم الغد',
    eveningBody: (d) => `اليوم: أُنجز ${d.done} من ${d.total} (${d.pct}%). حدّد ما تبقّى، ثم اعتمد خطة الغد.`,
    now: (end) => `الآن، حتى ${end}`,
    soon: (lead, end) => `بعد ${lead} د، حتى ${end}`,
    testTitle: 'تذكير تجريبي', testBody: 'التذكيرات تصل إلى هذا الجهاز.',
  },
};
export const msg = (lang) => M[lang] || M.fr;
