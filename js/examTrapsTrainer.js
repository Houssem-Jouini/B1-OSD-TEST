/* ==========================================================================
   B1 PRÜFUNGSSIMULATION — EXAM TRAPS & PARAPHRASE TRAINER
   Feature 2: High-yield Goethe / ÖSD B1 Lesen & Hören Trap Drills:
   1. B1 Synonyms & Paraphrases Quiz + Cheat Sheet (40 authentic pairs)
   2. Negation, Time & Quantity Traps (20 Richtig/Falsch micro-drills)
   3. Hören Self-Correction Audio Traps (16 TTS audio drills)
   4. Per-Teil Strategy Playbook + collapsible in-exam tip bar
   ========================================================================== */

(function (window, document) {
  'use strict';

  const TRAPS_PROGRESS_KEY = 'b1_traps_progress_v1';

  function getUiLang() {
    if (window.uiLoc && typeof window.uiLoc.getLang === 'function') return window.uiLoc.getLang();
    return localStorage.getItem('b1_ui_lang_v2') || 'fr';
  }

  function t(fr, de, en) {
    const lang = getUiLang();
    if (lang === 'de') return de;
    if (lang === 'en') return en;
    return fr;
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getProgress() {
    try {
      const raw = localStorage.getItem(TRAPS_PROGRESS_KEY);
      return raw ? JSON.parse(raw) : { synDone: 0, synCorrect: 0, negDone: 0, negCorrect: 0, audioDone: 0, audioCorrect: 0, lastDate: '' };
    } catch (e) {
      return { synDone: 0, synCorrect: 0, negDone: 0, negCorrect: 0, audioDone: 0, audioCorrect: 0, lastDate: '' };
    }
  }

  function recordTrapAttempt(cat, isCorrect) {
    const p = getProgress();
    p[`${cat}Done`] = (p[`${cat}Done`] || 0) + 1;
    if (isCorrect) p[`${cat}Correct`] = (p[`${cat}Correct`] || 0) + 1;
    p.lastDate = new Date().toISOString().slice(0, 10);
    try { localStorage.setItem(TRAPS_PROGRESS_KEY, JSON.stringify(p)); } catch (e) {}
    if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
      window.B1ReadinessPlanner.trackActivity('trap-drill');
    }
    if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.updateBannerPill === 'function') {
      window.B1ReadinessPlanner.updateBannerPill();
    }
  }

  /* ---------------- 1. 40 AUTHENTIC B1 PARAPHRASE PAIRS ---------------- */
  const SYNONYM_PAIRS = [
    { text: 'ermäßigt', match: 'weniger bezahlen / billiger', trap1: 'völlig kostenlos', trap2: 'doppelt so teuer', fr: 'à tarif réduit (≠ gratuit !)', ar: 'بسعر مخفّض (وليس مجاناً!)', tip: 'Piège classique Teil 3 & 5 : ermäßigt = réduction, JAMAIS gratuit !' },
    { text: 'absagen', match: 'nicht kommen können / ein Treffen streichen', trap1: 'einen Termin verschieben', trap2: 'etwas laut vorlesen', fr: 'annuler (un rendez-vous)', ar: 'يلغي موعداً', tip: 'absagen = annuler définitivement ; verschieben = reporter à plus tard.' },
    { text: 'kostenfrei / Eintritt frei', match: 'man muss nichts bezahlen', trap1: 'man bekommt einen Rabatt', trap2: 'man muss vorher reservieren', fr: 'gratuit / entrée libre', ar: 'مجاني / الدخول مجاني', tip: 'kostenfrei = gratis = umsonst = ohne Gebühr.' },
    { text: 'verpflichtend / verbindlich', match: 'man muss es tun (Pflicht)', trap1: 'man darf es freiwillig machen', trap2: 'es ist streng verboten', fr: 'obligatoire', ar: 'إلزامي / إجباري', tip: 'verbindliche Anmeldung = inscription obligatoire (Teil 5 !).' },
    { text: 'kaum Zeit haben', match: 'fast keine Zeit haben', trap1: 'viel Freizeit haben', trap2: 'überhaupt nie Zeit haben', fr: 'avoir à peine le temps', ar: 'بالكاد يملك وقتاً', tip: 'kaum = presque pas (piège fréquent dans Lesen Teil 1 & 4).' },
    { text: 'sich beschweren', match: 'unzufrieden sein und reklamieren', trap1: 'sich herzlich bedanken', trap2: 'sich für etwas entschuldigen', fr: 'se plaindre / réclamer', ar: 'يشتكي / يعترض', tip: 'Souvent paraphrasé par "unzufrieden sein" ou "kritisieren".' },
    { text: 'im Voraus', match: 'vorher / vor dem Beginn', trap1: 'erst nach dem Kurs', trap2: 'während der Pause', fr: 'à l\'avance / au préalable', ar: 'مسبقاً', tip: 'im Voraus bezahlen = payer avant le début (Teil 5).' },
    { text: 'voraussichtlich', match: 'wahrscheinlich / wie geplant', trap1: 'auf keinen Fall', trap2: 'schon seit gestern', fr: 'probablement / vraisemblablement', ar: 'على الأرجح / من المتوقع', tip: 'Mot clé dans les annonces de train/météo (Hören Teil 1).' },
    { text: 'stornieren', match: 'abbestellen / rückgängig machen', trap1: 'verlängern', trap2: 'sofort bezahlen', fr: 'annuler (une réservation/commande)', ar: 'يلغي حجزاً أو طلباً', tip: 'Fréquent dans les règlements d\'hôtel ou de voyage (Teil 5).' },
    { text: 'ausgebucht', match: 'es gibt keine freien Plätze mehr', trap1: 'es gibt noch viele Plätze', trap2: 'der Kurs ist abgesagt', fr: 'complet (plus de places)', ar: 'محجوز بالكامل', tip: 'ausgebucht ≠ abgesagt : l\'événement a bien lieu, mais il est plein !' },
    { text: 'untersagt / nicht gestattet', match: 'verboten', trap1: 'empfohlen', trap2: 'erlaubt', fr: 'interdit', ar: 'ممنوع / غير مسموح', tip: 'Classique de Lesen Teil 5 (Hausordnung / Regeln).' },
    { text: 'ausschließlich', match: 'nur / allein für', trap1: 'für alle Personen', trap2: 'meistens, aber nicht immer', fr: 'exclusivement / uniquement', ar: 'حصرياً / فقط', tip: 'ausschließlich für Mitglieder = nur für Mitglieder.' },
    { text: 'entfallen / fällt aus', match: 'findet nicht statt', trap1: 'beginnt früher als geplant', trap2: 'findet im anderen Raum statt', fr: 'être annulé / ne pas avoir lieu', ar: 'يُلغى / لا ينعقد', tip: 'Hören Teil 1 : "Der Kurs entfällt heute" = pas de cours aujourd\'hui.' },
    { text: 'auf eigene Kosten', match: 'man muss es selbst bezahlen', trap1: 'die Firma übernimmt alle Kosten', trap2: 'es kostet gar nichts', fr: 'à ses propres frais', ar: 'على نفقته الخاصة', tip: 'À ne pas confondre avec "kostenlos" !' },
    { text: 'preiswert / günstig', match: 'nicht teuer', trap1: 'sehr luxuriös und teuer', trap2: 'von schlechter Qualität', fr: 'bon marché / abordable', ar: 'سعره مناسب / غير غالٍ', tip: 'preiswert = qui vaut son prix (pas cher).' },
    { text: 'bereits', match: 'schon', trap1: 'noch nicht', trap2: 'niemals', fr: 'déjà', ar: 'بالفعل / قد', tip: 'bereits geöffnet = schon geöffnet.' },
    { text: 'rechtzeitig', match: 'nicht zu spät / früh genug', trap1: 'genau nach dem Termin', trap2: 'sehr langsam', fr: 'à temps / assez tôt', ar: 'في الوقت المناسب', tip: 'rechtzeitig anmelden = s\'inscrire avant la date limite.' },
    { text: 'sich erkundigen', match: 'nachfragen / Informationen suchen', trap1: 'eine Entscheidung treffen', trap2: 'etwas vergessen', fr: 'se renseigner', ar: 'يستفسر / يسأل عن معلومات', tip: 'Souvent associé à "Informationen einholen".' },
    { text: 'verzichten auf', match: 'etwas nicht nehmen / ohne etwas leben', trap1: 'unbedingt etwas kaufen', trap2: 'etwas doppelt bestellen', fr: 'renoncer à / se passer de', ar: 'يتخلى عن / يستغني عن', tip: 'auf das Auto verzichten = ne pas utiliser de voiture (Teil 4 !).' },
    { text: 'sich eignen für', match: 'gut passen für', trap1: 'gefährlich sein für', trap2: 'zu schwer sein für', fr: 'convenir à / être adapté à', ar: 'يناسب / يلائم', tip: 'Clé de Lesen Teil 3 (Anzeigen) : "eignet sich für Anfänger".' },
    { text: 'geöffnet außer montags', match: 'am Montag geschlossen', trap1: 'nur am Montag geöffnet', trap2: 'jeden Tag geöffnet', fr: 'ouvert sauf le lundi', ar: 'مفتوح باستثناء يوم الإثنين', tip: 'außer = sauf (exclu !).' },
    { text: 'höchstens 10 Personen', match: 'maximal 10 Personen (nicht mehr)', trap1: 'mindestens 10 Personen', trap2: 'genau 10 Personen', fr: 'au maximum 10 personnes', ar: '10 أشخاص كحد أقصى', tip: 'höchstens = maximal ; mindestens = au moins (opposés !).' },
    { text: 'mindestens 18 Jahre', match: 'ab 18 Jahren (nicht jünger)', trap1: 'nur bis 18 Jahre', trap2: 'höchstens 18 Jahre', fr: 'au moins 18 ans', ar: '18 سنة على الأقل', tip: 'Si la personne a 16 ans, elle NE peut PAS participer.' },
    { text: 'zum halben Preis', match: '50 % Rabatt', trap1: 'doppelt so teuer', trap2: 'kostenlos', fr: 'à moitié prix', ar: 'بنصف السعر', tip: '50 % günstiger = zum halben Preis.' },
    { text: 'selbstständig', match: 'allein / ohne direkte Hilfe', trap1: 'nur im Team mit dem Chef', trap2: 'ohne Bezahlung', fr: 'de manière autonome', ar: 'بشكل مستقل', tip: 'Très fréquent dans les textes sur le travail (Teil 1 & 2).' },
    { text: 'abwechslungsreich', match: 'vielfältig / nicht langweilig', trap1: 'immer gleich und eintönig', trap2: 'sehr anstrengend', fr: 'varié / diversifié', ar: 'متنوع / غير ممل', tip: 'Antonyme : langweilig / eintönig.' },
    { text: 'sich lohnen', match: 'sinnvoll sein / eine gute Idee sein', trap1: 'Zeitverschwendung sein', trap2: 'sehr teuer sein', fr: 'valoir la peine', ar: 'يستحق العناء', tip: 'Lesen Teil 4 : "Das lohnt sich!" = opinion positive (Ja).' },
    { text: 'zustimmen', match: 'derselben Meinung sein / dafür sein', trap1: 'dagegen sein', trap2: 'keine Meinung haben', fr: 'être d\'accord / approuver', ar: 'يوافق / يؤيد', tip: 'Clé pour Lesen Teil 4 et Hören Teil 4 !' },
    { text: 'ablehnen', match: 'Nein sagen / nicht akzeptieren', trap1: 'gerne annehmen', trap2: 'später entscheiden', fr: 'refuser / rejeter', ar: 'يرفض', tip: 'Antonyme de zustimmen / annehmen.' },
    { text: 'begeistert sein', match: 'etwas super / sehr gut finden', trap1: 'enttäuscht sein', trap2: 'Angst haben', fr: 'être enthousiaste / ravi', ar: 'متحمس جداً / معجب', tip: 'Signal fort d\'une opinion positive (Ja).' },
    { text: 'skeptisch sein', match: 'Zweifel haben / unsicher sein', trap1: 'total überzeugt sein', trap2: 'sehr glücklich sein', fr: 'être sceptique / avoir des doutes', ar: 'متشكك / غير مقتنع', tip: 'Attention dans Teil 4 : skeptisch = pas convaincu (souvent Nein).' },
    { text: 'enttäuscht sein', match: 'unzufrieden sein, weil es schlechter war als erwartet', trap1: 'positiv überrascht sein', trap2: 'stolz sein', fr: 'être déçu', ar: 'مُصاب بخيبة أمل', tip: 'Mot clé dans les blogs (Teil 1) et avis clients.' },
    { text: 'berücksichtigen', match: 'beachten / mit einplanen', trap1: 'ignorieren / vergessen', trap2: 'verbieten', fr: 'prendre en compte', ar: 'يأخذ بعين الاعتبار', tip: 'Fréquent dans les règlements et articles de presse (Teil 2 & 5).' },
    { text: 'sich verspäten', match: 'zu spät kommen', trap1: 'zu früh ankommen', trap2: 'pünktlich abfahren', fr: 'avoir du retard', ar: 'يتأخر', tip: 'Hören Teil 1 (annonces gare/aéroport).' },
    { text: 'umsonst', match: 'kostenlos (ou : ohne Erfolg)', trap1: 'sehr wichtig', trap2: 'gegen Gebühr', fr: 'gratuit (ou : en vain)', ar: 'مجاناً (أو: بلا فائدة)', tip: 'Regarde le contexte : "Eintritt umsonst" = gratuit ; "alles war umsonst" = inutile.' },
    { text: 'in der Regel', match: 'normalerweise / meistens', trap1: 'nie / niemals', trap2: 'nur als Ausnahme', fr: 'en règle générale / d\'habitude', ar: 'عادةً / في الغالب', tip: 'Piège : "in der Regel" ≠ "immer" (100%).' },
    { text: 'stattdessen', match: 'als Ersatz / anstelle davon', trap1: 'zusätzlich / außerdem', trap2: 'gleichzeitig', fr: 'au lieu de cela / à la place', ar: 'بدلاً من ذلك', tip: 'Signal clé d\'un changement de plan en Hören !' },
    { text: 'trotzdem', match: 'obwohl es ein Problem gab', trap1: 'deshalb / aus diesem Grund', trap2: 'danach', fr: 'malgré tout / quand même', ar: 'رغم ذلك', tip: 'Inverse la logique de la phrase précédente !' },
    { text: 'erst ab', match: 'nicht früher als / beginnt erst dann', trap1: 'schon vor diesem Zeitpunkt', trap2: 'nur bis zu diesem Datum', fr: 'seulement à partir de', ar: 'ابتداءً من ... فقط', tip: '"erst ab 14 Uhr" = fermé le matin !' },
    { text: 'bis auf Weiteres', match: 'für unbestimmte Zeit (noch kein Ende bekannt)', trap1: 'nur bis morgen', trap2: 'für immer beendet', fr: 'jusqu\'à nouvel ordre', ar: 'حتى إشعار آخر', tip: 'Classique des avis de travaux / fermetures (Teil 5 & Hören 1).' }
  ];

  /* ---------------- 2. 20 NEGATION & LIMIT TRAPS (RICHTIG/FALSCH) ---------------- */
  const NEGATION_TRAPS = [
    {
      text: 'Das Schwimmbad ist montags bis samstags von 9 bis 20 Uhr geöffnet, außer an Feiertagen.',
      statement: 'Man kann das Schwimmbad auch am Sonntag besuchen.',
      answer: 'falsch',
      trigger: 'montags bis samstags',
      expFr: 'Faux ! "montags bis samstags" exclut le dimanche (Sonntag). De plus, "außer" exclut aussi les jours fériés.',
      expDe: 'Falsch! „Montags bis samstags“ bedeutet, dass sonntags geschlossen ist.',
      expAr: 'خطأ! من الإثنين إلى السبت يعني أن المسبح مغلق يوم الأحد.'
    },
    {
      text: 'Schüler und Studenten erhalten gegen Vorlage ihres Ausweises eine Ermäßigung von 30 %.',
      statement: 'Für Studenten ist der Eintritt kostenlos.',
      answer: 'falsch',
      trigger: 'Ermäßigung von 30 %',
      expFr: 'Piège classique ! Une réduction (Ermäßigung) de 30 % signifie qu\'ils paient moins cher, PAS gratuit (kostenlos).',
      expDe: 'Falsch! Eine Ermäßigung bedeutet billiger, nicht kostenlos.',
      expAr: 'خطأ! التخفيض بنسبة 30% يعني سعراً أقل وليس مجاناً.'
    },
    {
      text: 'Früher habe ich jeden Tag zwei Stunden trainiert, aber seit meiner Verletzung gehe ich kaum noch ins Fitnessstudio.',
      statement: 'Die Person trainiert heute sehr selten im Fitnessstudio.',
      answer: 'richtig',
      trigger: 'kaum noch',
      expFr: 'Vrai ! "kaum noch" = presque plus / très rarement. Attention à ne pas confondre avec "früher" (avant) !',
      expDe: 'Richtig! „Kaum noch“ bedeutet sehr selten / fast nicht mehr.',
      expAr: 'صحيح! "kaum noch" تعني نادراً جداً / بالكاد.'
    },
    {
      text: 'Die Anmeldung zum Kochkurs ist erst ab dem 15. Mai möglich.',
      statement: 'Man kann sich schon am 10. Mai für den Kurs anmelden.',
      answer: 'falsch',
      trigger: 'erst ab dem 15. Mai',
      expFr: 'Faux ! "erst ab" = SEULEMENT à partir du 15 mai. Donc le 10 mai c\'est trop tôt !',
      expDe: 'Falsch! „Erst ab“ heißt: vorher ist eine Anmeldung noch nicht möglich.',
      expAr: 'خطأ! "erst ab" تعني ابتداءً من 15 مايو فقط، وليس قبله.'
    },
    {
      text: 'In unserer Gruppe dürfen höchstens zwölf Personen mitfahren.',
      statement: 'Es können auch fünfzehn Personen an der Fahrt teilnehmen.',
      answer: 'falsch',
      trigger: 'höchstens zwölf',
      expFr: 'Faux ! "höchstens" = au maximum 12. 15 dépasse la limite !',
      expDe: 'Falsch! „Höchstens 12“ bedeutet maximal 12, nicht mehr.',
      expAr: 'خطأ! "höchstens" تعني بحد أقصى 12 شخصاً.'
    },
    {
      text: 'Um an der Reise teilzunehmen, muss man mindestens 16 Jahre alt sein.',
      statement: 'Ein 19-jähriger Student darf an der Reise teilnehmen.',
      answer: 'richtig',
      trigger: 'mindestens 16 Jahre',
      expFr: 'Vrai ! "mindestens 16" = 16 ans ou plus. À 19 ans, c\'est parfaitement autorisé.',
      expDe: 'Richtig! „Mindestens 16“ bedeutet ab 16 Jahren aufwärts — 19 ist erlaubt.',
      expAr: 'صحيح! "mindestens 16" يعني 16 سنة فما فوق.'
    },
    {
      text: 'Obwohl das Wetter sehr schlecht war, haben fast alle Teilnehmer an der Wanderung teilgenommen.',
      statement: 'Alle Teilnehmer ohne Ausnahme sind mitgewandert.',
      answer: 'falsch',
      trigger: 'fast alle',
      expFr: 'Piège de quantité ! "fast alle" (presque tous) ≠ "alle ohne Ausnahme" (100%).',
      expDe: 'Falsch! „Fast alle“ bedeutet nicht 100 % — einige haben gefehlt.',
      expAr: 'خطأ! "fast alle" تعني تقريباً الكل، وليس الجميع بدون استثناء.'
    },
    {
      text: 'Die Bibliothek verleiht keine Bücher mehr, sondern bietet nur noch digitale Medien an.',
      statement: 'In dieser Bibliothek kann man weiterhin gedruckte Bücher ausleihen.',
      answer: 'falsch',
      trigger: 'keine ... mehr / nur noch',
      expFr: 'Faux ! "keine … mehr" = plus aucun. Désormais uniquement du numérique ("nur noch").',
      expDe: 'Falsch! „Keine Bücher mehr“ und „nur noch digital“ schließen gedruckte Bücher aus.',
      expAr: 'خطأ! "keine ... mehr" تعني لم تعد تعير كتباً ورقية.'
    },
    {
      text: 'Der Vortrag über gesunde Ernährung findet nicht wie geplant am Dienstag, sondern erst am Donnerstag statt.',
      statement: 'Der Vortrag wurde auf Donnerstag verschoben.',
      answer: 'richtig',
      trigger: 'nicht ... sondern am Donnerstag',
      expFr: 'Vrai ! "nicht am Dienstag, sondern am Donnerstag" = reporté (verschoben) au jeudi.',
      expDe: 'Richtig! „Nicht … sondern“ zeigt die Verschiebung auf Donnerstag.',
      expAr: 'صحيح! "nicht ... sondern" تعني أنه تأجل إلى يوم الخميس.'
    },
    {
      text: 'Die Reparatur meines Fahrrads ist leider noch nicht fertig; ich kann es morgen abholen.',
      statement: 'Das Fahrrad ist bereits repariert.',
      answer: 'falsch',
      trigger: 'noch nicht fertig',
      expFr: 'Faux ! "noch nicht" (pas encore) est l\'opposé exact de "bereits" (déjà).',
      expDe: 'Falsch! „Noch nicht“ ist das Gegenteil von „bereits“.',
      expAr: 'خطأ! "noch nicht" (ليس بعد) هي عكس "bereits" (بالفعل).'
    },
    {
      text: 'Im Museum darf man fotografieren, allerdings ohne Blitz.',
      statement: 'Das Fotografieren ist im Museum komplett verboten.',
      answer: 'falsch',
      trigger: 'darf man ..., allerdings ohne Blitz',
      expFr: 'Faux ! On a le droit de prendre des photos, mais sans flash. Ce n\'est donc PAS complètement interdit.',
      expDe: 'Falsch! Fotografieren ist erlaubt — nur der Blitz ist verboten.',
      expAr: 'خطأ! التصوير مسموح، الممنوع فقط هو الفلاش.'
    },
    {
      text: 'Für Vereinsmitglieder ist der Workshop gratis; Gäste zahlen 15 Euro.',
      statement: 'Alle Besucher müssen für den Workshop 15 Euro bezahlen.',
      answer: 'falsch',
      trigger: 'Für Vereinsmitglieder ... gratis',
      expFr: 'Faux ! Seuls les invités (Gäste) paient 15 € ; les membres ne paient rien.',
      expDe: 'Falsch! Vereinsmitglieder zahlen nichts, nur Gäste zahlen 15 Euro.',
      expAr: 'خطأ! الأعضاء مجاناً، والضيوف فقط يدفعون 15 يورو.'
    },
    {
      text: 'Weder mein Bruder noch meine Schwester interessiert sich für Fußball.',
      statement: 'Die Schwester mag Fußball sehr gern.',
      answer: 'falsch',
      trigger: 'Weder ... noch',
      expFr: 'Faux ! "weder … noch" = ni l\'un ni l\'autre (double négation !).',
      expDe: 'Falsch! „Weder … noch“ verneint beide Personen.',
      expAr: 'خطأ! "weder ... noch" تعني لا هذا ولا ذاك.'
    },
    {
      text: 'Der Bus fährt werktags alle 15 Minuten, am Wochenende jedoch nur jede Stunde.',
      statement: 'Am Samstag fährt der Bus seltener als am Mittwoch.',
      answer: 'richtig',
      trigger: 'werktags alle 15 Min / am Wochenende nur jede Stunde',
      expFr: 'Vrai ! Samedi (week-end) = 1 bus/heure ; mercredi (jour ouvrable) = 4 bus/heure → donc moins souvent (seltener).',
      expDe: 'Richtig! Am Samstag (Wochenende) fährt er nur stündlich, also seltener.',
      expAr: 'صحيح! يوم السبت (عطلة نهاية الأسبوع) يأتي الباص أقل من يوم الأربعاء.'
    },
    {
      text: 'Ich wollte eigentlich Medizin studieren, habe mich aber am Ende für Informatik entschieden.',
      statement: 'Die Person studiert jetzt Medizin.',
      answer: 'falsch',
      trigger: 'wollte eigentlich ..., aber ... entschieden',
      expFr: 'Piège du passé ("wollte eigentlich" = je voulais au départ) ! La vraie décision actuelle est Informatik.',
      expDe: 'Falsch! „Wollte eigentlich“ war nur ein früherer Wunsch — sie studiert Informatik.',
      expAr: 'خطأ! "wollte eigentlich" كانت رغبة سابقة، أما قرارها النهائي فهو المعلوماتية.'
    },
    {
      text: 'Das Restaurant bietet neben Fleischgerichten auch eine große Auswahl an vegetarischen Speisen an.',
      statement: 'In diesem Restaurant gibt es nur Essen für Vegetarier.',
      answer: 'falsch',
      trigger: 'neben Fleischgerichten auch',
      expFr: 'Faux ! "neben X auch Y" = en plus de X, aussi Y. Donc il y a de la viande ET des plats végétariens.',
      expDe: 'Falsch! „Neben … auch“ bedeutet beides: Fleisch und vegetarisch.',
      expAr: 'خطأ! "neben ... auch" تعني وجود اللحوم والأطباق النباتية معاً.'
    },
    {
      text: 'Seit zwei Jahren arbeite ich im Homeoffice und spare dadurch viel Zeit auf dem Arbeitsweg.',
      statement: 'Die Person arbeitet nicht mehr von zu Hause aus.',
      answer: 'falsch',
      trigger: 'Seit zwei Jahren arbeite ich',
      expFr: 'Faux ! "Seit + présent" signifie que l\'action continue AUJOURD\'HUI (≠ "vor zwei Jahren" = terminé).',
      expDe: 'Falsch! „Seit zwei Jahren“ + Präsens heißt, sie arbeitet immer noch im Homeoffice.',
      expAr: 'خطأ! "seit" مع المضارع تعني أنها ما زالت تعمل من المنزل حتى الآن.'
    },
    {
      text: 'Ohne vorherige Reservierung können wir Ihnen am Wochenende keinen Tisch garantieren.',
      statement: 'Man sollte am Wochenende besser im Voraus einen Tisch buchen.',
      answer: 'richtig',
      trigger: 'Ohne vorherige Reservierung ... keinen Tisch garantieren',
      expFr: 'Vrai ! Sans réservation préalable, pas de garantie → il vaut donc mieux réserver à l\'avance (im Voraus).',
      expDe: 'Richtig! Ohne Reservierung gibt es keine Garantie — vorher buchen ist sinnvoll.',
      expAr: 'صحيح! بدون حجز مسبق لا يُضمن وجود طاولة، لذا يُفضل الحجز مسبقاً.'
    },
    {
      text: 'Die meisten Befragten finden Homeoffice gut, aber viele vermissen den persönlichen Kontakt zu den Kollegen.',
      statement: 'Alle Befragten sehen im Homeoffice nur Vorteile.',
      answer: 'falsch',
      trigger: 'Die meisten ... aber viele vermissen',
      expFr: 'Faux ! Deux pièges : "die meisten" ≠ "alle", et "viele vermissen…" montre un inconvénient.',
      expDe: 'Falsch! Nicht alle, und viele nennen den fehlenden Kontakt als Nachteil.',
      expAr: 'خطأ! ليس الجميع، وكثيرون يفتقدون التواصل الشخصي مع الزملاء.'
    },
    {
      text: 'Der Sprachkurs richtet sich ausschließlich an Jugendliche zwischen 14 und 18 Jahren.',
      statement: 'Ein 25-jähriger Mann kann diesen Kurs besuchen.',
      answer: 'falsch',
      trigger: 'ausschließlich ... zwischen 14 und 18',
      expFr: 'Faux ! "ausschließlich" = uniquement pour les 14–18 ans.',
      expDe: 'Falsch! „Ausschließlich“ schließt Erwachsene aus.',
      expAr: 'خطأ! "ausschließlich" تعني حصرياً للشباب بين 14 و18 عاماً.'
    }
  ];

  /* ---------------- 3. 16 HÖREN SELF-CORRECTION AUDIO TRAPS ---------------- */
  const AUDIO_TRAPS = [
    {
      script: 'Hallo Anna, hier ist Lukas. Wir wollten uns doch am Dienstag um 18 Uhr vor dem Kino treffen. Ach nein, warte mal — am Dienstag habe ich ja mein Fußballtraining! Lass uns lieber am Donnerstag um 18 Uhr gehen, da habe ich sicher Zeit.',
      question: 'Wann treffen sich Lukas und Anna?',
      options: ['Am Dienstag um 18 Uhr', 'Am Donnerstag um 18 Uhr', 'Nach dem Fußballtraining am Dienstag'],
      answer: 1,
      trapPhrase: 'Ach nein, warte mal ... lieber am Donnerstag',
      expFr: 'Auto-correction classique ! Le mardi (Dienstag) est mentionné en premier comme piège, puis corrigé par "Ach nein, warte mal… lieber am Donnerstag".'
    },
    {
      script: 'Achtung, liebe Fahrgäste! Der ICE nach München fährt heute nicht wie gewohnt von Gleis 4 ab. Wegen Bauarbeiten bitten wir Sie, zu Gleis 9 zu gehen. Ich wiederhole: Gleis 9, nicht Gleis 4!',
      question: 'Von welchem Gleis fährt der Zug heute ab?',
      options: ['Von Gleis 4', 'Von Gleis 9', 'Der Zug fällt heute aus'],
      answer: 1,
      trapPhrase: 'nicht wie gewohnt von Gleis 4 ... zu Gleis 9',
      expFr: 'Écoute toujours jusqu\'au bout de l\'annonce de gare ! Gleis 4 est l\'habituel (piège), Gleis 9 est le changement du jour.'
    },
    {
      script: 'Guten Tag, ich hätte gern das Zimmer mit Balkon für 85 Euro. Moment — ist da das Frühstück schon dabei? Nein? Oh, mit Frühstück kostet es 98 Euro? Gut, dann nehme ich das Zimmer ohne Frühstück, ich esse sowieso lieber beim Bäcker um die Ecke.',
      question: 'Wie viel bezahlt der Gast pro Nacht?',
      options: ['85 Euro', '98 Euro', '13 Euro'],
      answer: 0,
      trapPhrase: 'dann nehme ich das Zimmer ohne Frühstück',
      expFr: 'Les deux prix sont prononcés ! Il hésite sur 98 €, puis décide finalement "ohne Frühstück" → 85 €.'
    },
    {
      script: 'Hey Sara, ich bin im Supermarkt. Soll ich Äpfel und Bananen mitbringen? Ach, ich sehe gerade auf deinem Zettel: Bananen haben wir noch genug zu Hause, aber wir brauchen unbedingt Orangen und Milch. Alles klar, mache ich!',
      question: 'Was kauft der Sprecher NICHT?',
      options: ['Orangen', 'Milch', 'Bananen'],
      answer: 2,
      trapPhrase: 'Bananen haben wir noch genug zu Hause',
      expFr: 'Attention au mot "NICHT" dans la question ! Ils ont déjà assez de bananes.'
    },
    {
      script: 'In unserem Museum war der Eintritt früher jeden Sonntag kostenlos. Seit diesem Jahr gilt das leider nicht mehr für jeden Sonntag, sondern nur noch am ersten Sonntag im Monat. An allen anderen Sonntagen zahlen Erwachsene sechs Euro.',
      question: 'Wann ist der Eintritt jetzt kostenlos?',
      options: ['Jeden Sonntag', 'Nur am ersten Sonntag im Monat', 'Gar nicht mehr'],
      answer: 1,
      trapPhrase: 'früher ... gilt das leider nicht mehr ... nur noch am ersten Sonntag',
      expFr: 'Piège temporel "früher" (avant) vs. "seit diesem Jahr / jetzt" (maintenant) !'
    },
    {
      script: 'Hallo Herr Weber, hier ist die Praxis Dr. Klein. Ihr Termin am Freitag um 10 Uhr muss leider verschoben werden. Passt Ihnen Freitag um 14 Uhr? Ach, entschuldigen Sie, da ist Frau Doktor schon auf einer Konferenz. Wie wäre es mit Montag um 11 Uhr?',
      question: 'Welchen neuen Termin schlägt die Praxis vor?',
      options: ['Freitag um 10 Uhr', 'Freitag um 14 Uhr', 'Montag um 11 Uhr'],
      answer: 2,
      trapPhrase: 'Ach, entschuldigen Sie ... Wie wäre es mit Montag um 11 Uhr?',
      expFr: 'Double piège ! 10h est annulé, 14h est proposé puis aussitôt annulé ("entschuldigen Sie") → le seul vrai créneau est lundi 11h !'
    },
    {
      script: 'Zum Wetter: Heute Vormittag bleibt es im ganzen Land sonnig und warm bei 24 Grad. Wer heute Nachmittag rausgeht, sollte aber unbedingt einen Regenschirm mitnehmen, denn ab 15 Uhr ziehen dunkle Wolken auf und es regnet stark.',
      question: 'Wie wird das Wetter heute Nachmittag?',
      options: ['Sonnig und 24 Grad', 'Es regnet stark', 'Es schneit in den Bergen'],
      answer: 1,
      trapPhrase: 'Heute Vormittag sonnig ... heute Nachmittag ... regnet stark',
      expFr: 'Fais bien la différence entre Vormittag (matin : soleil) et Nachmittag (après-midi : pluie) !'
    },
    {
      script: 'Also, ich dachte zuerst, der neue Spanischkurs wäre viel zu schwer für mich. In der ersten Stunde habe ich fast nichts verstanden. Aber jetzt nach drei Wochen macht er mir richtig Spaß und die Lehrerin erklärt alles super geduldig.',
      question: 'Wie findet die Sprecherin den Kurs JETZT?',
      options: ['Viel zu schwer', 'Er macht ihr Spaß', 'Sie möchte abbrechen'],
      answer: 1,
      trapPhrase: 'dachte zuerst ... Aber jetzt ... macht er mir richtig Spaß',
      expFr: 'Changement d\'opinion dans le temps : "zuerst" (au début) ≠ "jetzt" (maintenant).'
    },
    {
      script: 'Willkommen zur Stadtführung! Zuerst wollten wir im historischen Rathaus starten, aber dort findet heute eine Hochzeit statt. Deshalb beginnen wir unsere Tour direkt auf dem Marktplatz und gehen erst zum Schluss ans Flussufer.',
      question: 'Wo beginnt die Stadtführung?',
      options: ['Im historischen Rathaus', 'Auf dem Marktplatz', 'Am Flussufer'],
      answer: 1,
      trapPhrase: 'Zuerst wollten wir ... Deshalb beginnen wir auf dem Marktplatz',
      expFr: 'Hören Teil 2 (visite guidée) adore changer le point de départ au dernier moment !'
    },
    {
      script: 'Du, Marco, sollen wir für Mamas Geburtstag eine große Torte backen oder lieber zusammen in ihr Lieblingsrestaurant gehen? — Hm, kochen und backen macht ja Spaß, aber Mama möchte an ihrem Geburtstag wirklich mal nicht in der Küche stehen und auch danach nichts aufräumen. Lass uns einen Tisch reservieren!',
      question: 'Was entscheiden sie für den Geburtstag?',
      options: ['Eine Torte backen', 'In ein Restaurant gehen', 'Zu Hause kochen'],
      answer: 1,
      trapPhrase: 'Lass uns einen Tisch reservieren!',
      expFr: 'Ils discutent des deux options, mais la conclusion finale ("einen Tisch reservieren") confirme le restaurant.'
    },
    {
      script: 'Achtung, eine Durchsage für Kunden im Einkaufszentrum: Der Besitzer des blauen Kombis mit dem Kennzeichen B-LM 402 wird gebeten, sofort zum Parkdeck 2 zu kommen. Nicht Parkdeck 3 — ich wiederhole, Parkdeck 2, Ihr Licht brennt noch!',
      question: 'Wo steht das Auto?',
      options: ['Auf Parkdeck 2', 'Auf Parkdeck 3', 'Vor dem Haupteingang'],
      answer: 0,
      trapPhrase: 'Parkdeck 2 ... Nicht Parkdeck 3',
      expFr: 'Le numéro 3 est cité uniquement pour dire "Nicht Parkdeck 3" !'
    },
    {
      script: 'Für den Fotowettbewerb können Sie Ihre Bilder bis zum 30. Juni einsenden. Bitte schicken Sie die Fotos nicht per Post, sondern ausschließlich per E-Mail an unsere Redaktion. Maximal drei Bilder pro Teilnehmer.',
      question: 'Wie soll man die Fotos schicken?',
      options: ['Per Post', 'Per E-Mail', 'Persönlich vorbeibringen'],
      answer: 1,
      trapPhrase: 'nicht per Post, sondern ausschließlich per E-Mail',
      expFr: 'Structure clé : "nicht X, sondern Y". Ne te laisse pas piéger par le mot "Post" entendu en premier !'
    },
    {
      script: 'Hallo Paul, mein Zug hatte zwanzig Minuten Verspätung, aber zum Glück habe ich den Anschlussbus noch erwischt. Ich bin also nicht erst um acht, sondern schon um halb acht bei dir.',
      question: 'Wann kommt die Sprecherin an?',
      options: ['Um 20:00 Uhr', 'Um 19:30 Uhr', 'Um 19:20 Uhr'],
      answer: 1,
      trapPhrase: 'nicht erst um acht, sondern schon um halb acht',
      expFr: 'Piège horaire allemand ! "halb acht" = 7h30 / 19h30 (JAMAIS 8h30 !).'
    },
    {
      script: 'Im Rahmen unserer Umweltwoche sammeln wir alte Handys. Viele denken, man bekommt dafür Geld, aber wir spenden den gesamten Erlös an ein Projekt für den Regenwald. Als kleines Dankeschön erhält jedoch jeder Teilnehmer eine Stofftasche.',
      question: 'Was bekommt man, wenn man ein altes Handy abgibt?',
      options: ['Bargeld', 'Eine Stofftasche', 'Gar nichts'],
      answer: 1,
      trapPhrase: 'Viele denken Geld ... erhält jeder eine Stofftasche',
      expFr: 'Piège "Viele denken X, aber…" : on réfute l\'argent, puis on donne la vraie récompense (Stofftasche).'
    },
    {
      script: 'Entschuldigung, fährt die Straßenbahn Linie 5 direkt zum Hauptbahnhof? — Nein, die 5 fährt nur bis zum Stadtpark. Nehmen Sie lieber die Buslinie 12, die hält genau vor dem Bahnhof. Oder die U-Bahn U2, aber da müssen Sie einmal umsteigen.',
      question: 'Welches Verkehrsmittel fährt DIREKT zum Hauptbahnhof?',
      options: ['Die Straßenbahn Linie 5', 'Die Buslinie 12', 'Die U-Bahn U2'],
      answer: 1,
      trapPhrase: 'Buslinie 12, die hält genau vor dem Bahnhof',
      expFr: '3 lignes mentionnées : la 5 s\'arrête avant, la U2 nécessite une correspondance ("umsteigen"), seul le bus 12 est direct !'
    },
    {
      script: 'Moderator: Frau Berger, Sie sind also gegen das Handyverbot an Schulen? — Frau Berger: Nein, da haben Sie mich falsch verstanden! Im Unterricht sollten Smartphones natürlich in der Tasche bleiben. Ich finde nur, dass Schüler in den Pausen kurz ihre Eltern anrufen dürfen.',
      question: 'Wie ist Frau Bergers Meinung zu Handys im Unterricht?',
      options: ['Sie sollten im Unterricht erlaubt sein', 'Sie sollten im Unterricht weggelegt werden', 'Sie will Handys komplett verbieten, auch in der Pause'],
      answer: 1,
      trapPhrase: 'Nein, da haben Sie mich falsch verstanden! Im Unterricht in der Tasche bleiben.',
      expFr: 'Hören Teil 4 (débat radio) : la question du modérateur est souvent un piège que l\'invité corrige aussitôt !'
    }
  ];

  /* ---------------- 4. PER-TEIL STRATEGY PLAYBOOK ---------------- */
  const STRATEGIES = [
    {
      id: 1, module: 'lesen', badge: 'Lesen · Teil 1', title: t('Blog / Récit (6 Q · Richtig/Falsch · 10 min)', 'Blog / Text (6 Aufg. · Richtig/Falsch · 10 Min.)', 'Blog / Story (6 Q · True/False · 10 min)'),
      steps: [
        t('Les questions 1 à 6 suivent TOUJOURS l\'ordre chronologique du texte.', 'Aufgaben 1–6 folgen IMMER der genauen Reihenfolge im Text.', 'Questions 1–6 ALWAYS follow the exact order of the text.'),
        t('Lis la question 1, cherche la preuve dans le 1er/2e paragraphe, réponds, puis passe à la question 2.', 'Lies Aufgabe 1, suche die Textstelle im ersten Abschnitt, löse sie, dann Aufgabe 2.', 'Read Q1, locate proof in paragraph 1–2, answer, then move to Q2.'),
        t('Méfie-toi des mots absolus (immer, nie, alle, gar nicht) et du passé (früher) vs. présent (jetzt).', 'Vorsicht vor Extremwörtern (immer, nie, alle) und Zeitwechseln (früher vs. heute).', 'Watch out for absolutes (immer, nie, alle) and past vs. present shifts.')
      ]
    },
    {
      id: 2, module: 'lesen', badge: 'Lesen · Teil 2', title: t('Articles de presse (6 Q · a/b/c · 20 min)', 'Presseartikel (6 Aufg. · a/b/c · 20 Min.)', 'Press Articles (6 Q · a/b/c · 20 min)'),
      steps: [
        t('La 1ère question de chaque article (Q7 & Q10) porte toujours sur l\'IDÉE GLOBALE — fais-la en dernier si tu hésites !', 'Die erste Frage jedes Artikels (7 & 10) fragt nach dem Hauptthema — bei Unsicherheit zuletzt lösen!', 'The first question of each article (Q7 & Q10) asks for the MAIN idea — answer it last if unsure!'),
        t('Un mot identique entre le texte et l\'option a/b/c est souvent un PIÈGE. Cherche les synonymes !', 'Gleiche Wörter in Text und Option sind oft Fallen (Distraktoren). Suche nach Synonymen!', 'Exact word matches between text and option are often TRAPS. Look for paraphrases!'),
        t('Élimine d\'abord les 2 options fausses (trop extrêmes ou hors-sujet).', 'Streiche zuerst die zwei eindeutig falschen Optionen weg.', 'Eliminate the 2 clearly wrong options first.')
      ]
    },
    {
      id: 3, module: 'lesen', badge: 'Lesen · Teil 3', title: t('Petites annonces (7 Q · A–J ou 0 · 10 min)', 'Anzeigen (7 Aufg. · A–J oder 0 · 10 Min.)', 'Classified Ads (7 Q · A–J or 0 · 10 min)'),
      steps: [
        t('LIS LES 7 SITUATIONS D\'ABORD (pas les 10 annonces !) et repère les 2 conditions strictes de chaque personne (ex: week-end + gratuit).', 'LIES ZUERST DIE 7 SITUATIONEN (nicht die 10 Anzeigen!) und markiere die 2 strengen Bedingungen.', 'READ THE 7 SITUATIONS FIRST and underline the 2 strict requirements for each person.'),
        t('RÈGLE D\'OR : il y a presque TOUJOURS 1 à 2 réponses "0" (aucune annonce ne convient). Ne force jamais une annonce qui rate une condition !', 'GOLDENE REGEL: Fast IMMER gibt es 1–2× Lösung „0“ (keine Anzeige passt). Niemals erzwingen!', 'GOLDEN RULE: There are almost ALWAYS 1–2 "0" answers. Never force an ad that misses a condition!'),
        t('Chaque annonce ne sert qu\'UNE SEULE FOIS.', 'Jede Anzeige darf nur EINMAL verwendet werden.', 'Each ad can only be used ONCE.')
      ]
    },
    {
      id: 4, module: 'lesen', badge: 'Lesen · Teil 4', title: t('Forum / Opinions (7 Q · Ja/Nein · 15 min)', 'Leserbriefe / Meinungen (7 Aufg. · Ja/Nein · 15 Min.)', 'Forum / Opinions (7 Q · Yes/No · 15 min)'),
      steps: [
        t('Vérifie bien la QUESTION DU FORUM tout en haut (ex: "Für ein Verbot?" — parfois Ja = pour l\'interdiction !).', 'Prüfe genau die TITELFRAGE oben (z. B. „Für ein Verbot?“ — Ja heißt dann FÜR das Verbot!).', 'Double-check the exact FORUM QUESTION at the top (e.g. "For a ban?").'),
        t('Cherche la conclusion de l\'auteur (souvent dans les 2 dernières phrases) après "aber / trotzdem / deshalb".', 'Die echte Meinung steht oft in den letzten 2 Sätzen nach „aber / trotzdem / deshalb“.', 'Look for the author\'s final stance in the last 2 sentences after "aber / trotzdem / deshalb".'),
        t('Attention : quelqu\'un qui mentionne un avantage puis dit "trotzdem bin ich dagegen" = NEIN !', 'Achtung: Wer erst einen Vorteil nennt und dann „trotzdem dagegen“ sagt = NEIN!', 'Beware of "Yes, X is nice, BUT I am still against it" = NEIN!')
      ]
    },
    {
      id: 5, module: 'lesen', badge: 'Lesen · Teil 5', title: t('Règlement / Infos pratiques (4 Q · a/b/c · 10 min)', 'Hinweise / Regeln (4 Aufg. · a/b/c · 10 Min.)', 'Rules / Instructions (4 Q · a/b/c · 10 min)'),
      steps: [
        t('NE LIS PAS tout le règlement du début à la fin ! Lis la question 27, repère le sous-titre correspondant, et lis juste ce paragraphe.', 'Lies NICHT den ganzen Text! Lies Aufgabe 27, finde die passende Überschrift und lies nur diesen Abschnitt.', 'DO NOT read the whole rules document! Read Q27, scan headings, and read only that section.'),
        t('Surveille les mots de règlement : verpflichtet (obligatoire), untersagt (interdit), kostenlos (gratuit), im Voraus (à l\'avance), außer (sauf).', 'Achte auf Signalwörter: verpflichtet, untersagt, kostenlos, im Voraus, außer, erst ab.', 'Watch rule words: verpflichtet, untersagt, kostenlos, im Voraus, außer, erst ab.'),
        t('4 points faciles et rapides — garde toujours 8–10 minutes pour finir Teil 5 sereinement !', '4 sehr gut machbare Punkte — reserviere immer mindestens 8–10 Minuten dafür!', '4 fast, high-probability points — always keep 8–10 minutes for Part 5!')
      ]
    },
    {
      id: 6, module: 'horen', badge: 'Hören · Teile 1–4', title: t('Stratégie globale Hören (40 min)', 'Gesamtstrategie Hören (40 Min.)', 'Full Listening Playbook (40 min)'),
      steps: [
        t('Utilise CHAQUE seconde de pause AVANT l\'audio pour souligner les mots clés des questions (surtout Teil 2 & 3 qui ne passent qu\'1 SEULE FOIS !).', 'Nutze JEDE Sekunde Pause VOR dem Audio, um Schlüsselwörter zu lesen (Teil 2 & 3 laufen nur 1×!).', 'Use EVERY pause BEFORE audio starts to scan keywords (Parts 2 & 3 play ONLY ONCE!).'),
        t('En Hören, le 1er mot entendu est souvent corrigé 2 secondes plus tard ("ach nein…", "doch nicht…", "sondern…"). Attends la fin de la phrase !', 'Das erste genannte Wort wird oft sofort korrigiert („ach nein…“, „nicht …, sondern …“). Warte den ganzen Satz ab!', 'Speakers constantly self-correct ("ach nein…", "sondern…"). Wait until the end of the sentence!'),
        t('Si tu rates une question, LÂCHE-LA immédiatement et passe à la suivante pour ne pas perdre 3 questions d\'un coup !', 'Eine Frage verpasst? Sofort loslassen und zur nächsten schauen, sonst verlierst du 3 Fragen auf einmal!', 'Missed a question? Let it go immediately so you don\'t lose the next 3 in a row!')
      ]
    }
  ];

  /* ---------------- UI STATE ---------------- */
  let subTab = 'synonyms'; // 'synonyms' | 'negation' | 'audio' | 'strategy'
  let synMode = 'quiz'; // 'quiz' | 'list'
  let synIdx = 0;
  let synChoices = null;
  let synPicked = null;
  let negIdx = 0;
  let negPicked = null;
  let audIdx = 0;
  let audPicked = null;
  let audShowTranscript = false;

  function buildSynChoices(item) {
    const arr = [
      { text: item.match, isCorrect: true },
      { text: item.trap1, isCorrect: false },
      { text: item.trap2, isCorrect: false }
    ];
    // Deterministic-ish shuffle per index + rotation
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function speakClip(text, rate = 0.96) {
    if (!text || typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'de-DE';
      utt.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const deVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('de'));
      if (deVoice) utt.voice = deVoice;
      window.speechSynthesis.speak(utt);
    } catch (e) {}
  }

  /* ---------------- RENDER TAB 2 ---------------- */
  function renderTrapsTab(container) {
    const prog = getProgress();

    const subNav = `
      <div class="coach-subtabs" role="tablist">
        <button type="button" class="coach-subtab ${subTab === 'synonyms' ? 'active' : ''}" data-tsub="synonyms">
          🔄 ${t('Synonymes B1', 'B1-Synonyme', 'B1 Paraphrases')}
          <span class="coach-pill-count">${SYNONYM_PAIRS.length}</span>
        </button>
        <button type="button" class="coach-subtab ${subTab === 'negation' ? 'active' : ''}" data-tsub="negation">
          ⚠️ ${t('Pièges Négation', 'Negations-Fallen', 'Negation Traps')}
          <span class="coach-pill-count">${NEGATION_TRAPS.length}</span>
        </button>
        <button type="button" class="coach-subtab ${subTab === 'audio' ? 'active' : ''}" data-tsub="audio">
          🎧 ${t('Auto-Corrections Hören', 'Hören-Fallen', 'Audio Traps')}
          <span class="coach-pill-count">${AUDIO_TRAPS.length}</span>
        </button>
        <button type="button" class="coach-subtab ${subTab === 'strategy' ? 'active' : ''}" data-tsub="strategy">
          🧠 ${t('Stratégies par Teil', 'Teil-Strategien', 'Part Playbook')}
        </button>
      </div>
    `;

    let bodyHtml = '';
    if (subTab === 'synonyms') bodyHtml = renderSynonymsHtml(prog);
    else if (subTab === 'negation') bodyHtml = renderNegationHtml(prog);
    else if (subTab === 'audio') bodyHtml = renderAudioTrapsHtml(prog);
    else bodyHtml = renderStrategiesHtml();

    container.innerHTML = subNav + `<div class="coach-subbody">${bodyHtml}</div>`;
    bindTrapsEvents(container);
  }

  function renderSynonymsHtml(prog) {
    const modeBar = `
      <div class="coach-filter-bar space-between">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="coach-chip ${synMode === 'quiz' ? 'active' : ''}" data-synmode="quiz">🎯 ${t('Mode Quiz', 'Quiz-Modus', 'Quiz Mode')}</button>
          <button type="button" class="coach-chip ${synMode === 'list' ? 'active' : ''}" data-synmode="list">📋 ${t('Fiche complète (40 paires)', 'Alle 40 Paare', 'All 40 Pairs')}</button>
        </div>
        <span class="coach-mini-stat">✓ ${prog.synCorrect || 0} / ${prog.synDone || 0} ${t('réussies', 'richtig', 'correct')}</span>
      </div>
    `;

    if (synMode === 'list') {
      const rows = SYNONYM_PAIRS.map((p, i) => `
        <div class="trap-syn-row">
          <div class="trap-syn-pair">
            <span class="trap-syn-src">${escHtml(p.text)}</span>
            <span class="trap-syn-arrow">↔</span>
            <span class="trap-syn-dst">${escHtml(p.match)}</span>
          </div>
          <div class="trap-syn-trans">
            <span>🇫🇷 ${escHtml(p.fr)}</span>
            <span class="is-rtl">🇸🇦 ${escHtml(p.ar)}</span>
          </div>
          <div class="trap-syn-tip">💡 ${escHtml(p.tip)}</div>
        </div>
      `).join('');
      return modeBar + `<div class="trap-syn-list">${rows}</div>`;
    }

    const item = SYNONYM_PAIRS[synIdx % SYNONYM_PAIRS.length];
    if (!synChoices) synChoices = buildSynChoices(item);

    const optsHtml = synChoices.map((c, idx) => {
      let cls = '';
      if (synPicked !== null) {
        if (c.isCorrect) cls = 'is-correct';
        else if (synPicked === idx) cls = 'is-wrong';
      }
      return `
        <button type="button" class="coach-drill-opt ${cls}" data-synpick="${idx}" ${synPicked !== null ? 'disabled' : ''}>
          <span class="coach-opt-badge">${String.fromCharCode(65 + idx)}</span>
          <span class="coach-opt-text">${escHtml(c.text)}</span>
        </button>
      `;
    }).join('');

    let fbHtml = '';
    if (synPicked !== null) {
      const ok = synChoices[synPicked]?.isCorrect;
      fbHtml = `
        <div class="coach-drill-feedback ${ok ? 'is-ok' : 'is-err'}" role="status" aria-live="polite">
          <div class="coach-fb-title">${ok ? '✅ ' + t('Exact ! Tu as repéré la paraphrase B1.', 'Richtig! B1-Paraphrase erkannt.', 'Correct! Paraphrase spotted.') : '❌ ' + t('Attention au piège !', 'Achtung Falle!', 'Watch the trap!')}</div>
          <p class="coach-fb-exp"><strong>${escHtml(item.text)}</strong> ↔ <strong>${escHtml(item.match)}</strong></p>
          <p class="coach-fb-exp">🇫🇷 ${escHtml(item.fr)} · <span dir="rtl">🇸🇦 ${escHtml(item.ar)}</span></p>
          <p class="coach-fb-exp muted">💡 ${escHtml(item.tip)}</p>
        </div>
      `;
    }

    return modeBar + `
      <div class="coach-drill-card">
        <div class="coach-drill-meta">
          <span class="coach-badge primary">🔄 ${t('Paraphrase B1', 'B1-Paraphrase', 'B1 Paraphrase')} ${(synIdx % SYNONYM_PAIRS.length) + 1} / ${SYNONYM_PAIRS.length}</span>
          <button type="button" class="btn btn-sm btn-outline" id="trapSpeakSynBtn">🔊 ${t('Écouter', 'Anhören', 'Listen')}</button>
        </div>
        <div class="trap-prompt-box">
          <span class="trap-prompt-label">${t('Dans le texte ou l\'audio, tu vois / entends :', 'Im Text oder Audio steht:', 'In the text or audio you see/hear:')}</span>
          <div class="trap-big-phrase">„${escHtml(item.text)}“</div>
          <span class="trap-prompt-sub">${t('Quelle reformulation correspond dans la question d\'examen ?', 'Welche Umformulierung in der Frage bedeutet dasselbe?', 'Which exam-question paraphrase means the same?')}</span>
        </div>
        <div class="coach-drill-options">${optsHtml}</div>
        ${fbHtml}
        <div class="coach-drill-footer">
          <button type="button" class="btn btn-sm btn-outline" id="trapSynPrevBtn">← ${t('Précédent', 'Zurück', 'Prev')}</button>
          <button type="button" class="btn btn-primary" id="trapSynNextBtn">${t('Suivant →', 'Weiter →', 'Next →')}</button>
        </div>
      </div>
    `;
  }

  function renderNegationHtml(prog) {
    const item = NEGATION_TRAPS[negIdx % NEGATION_TRAPS.length];
    const lang = getUiLang();
    const expText = lang === 'de' ? item.expDe : item.expFr;

    const btnState = (val) => {
      if (negPicked === null) return '';
      if (val === item.answer) return 'is-correct';
      if (val === negPicked) return 'is-wrong';
      return '';
    };

    const highlightedText = negPicked !== null
      ? escHtml(item.text).replace(new RegExp(`(${item.trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'), '<mark class="trap-trigger-mark">$1</mark>')
      : escHtml(item.text);

    return `
      <div class="coach-filter-bar space-between">
        <span class="coach-badge primary">⚠️ ${t('Piège Négation & Limite', 'Negations- & Mengen-Falle', 'Negation & Limit Trap')} ${(negIdx % NEGATION_TRAPS.length) + 1} / ${NEGATION_TRAPS.length}</span>
        <span class="coach-mini-stat">✓ ${prog.negCorrect || 0} / ${prog.negDone || 0} ${t('réussies', 'richtig', 'correct')}</span>
      </div>

      <div class="coach-drill-card">
        <div class="trap-passage-box">
          <span class="trap-prompt-label">📄 ${t('Extrait du texte :', 'Textauszug:', 'Text excerpt:')}</span>
          <p class="trap-german-text">${highlightedText}</p>
        </div>

        <div class="trap-statement-box">
          <span class="trap-prompt-label">❓ ${t('Affirmation (Aussage) :', 'Aussage:', 'Statement:')}</span>
          <p class="trap-statement-text">„${escHtml(item.statement)}“</p>
        </div>

        <div class="coach-drill-options is-two-col">
          <button type="button" class="coach-drill-opt ${btnState('richtig')}" data-negpick="richtig" ${negPicked !== null ? 'disabled' : ''}>
            <span class="coach-opt-badge">R</span>
            <span class="coach-opt-text">Richtig</span>
          </button>
          <button type="button" class="coach-drill-opt ${btnState('falsch')}" data-negpick="falsch" ${negPicked !== null ? 'disabled' : ''}>
            <span class="coach-opt-badge">F</span>
            <span class="coach-opt-text">Falsch</span>
          </button>
        </div>

        ${negPicked !== null ? `
          <div class="coach-drill-feedback ${negPicked === item.answer ? 'is-ok' : 'is-err'}" role="status" aria-live="polite">
            <div class="coach-fb-title">
              ${negPicked === item.answer
                ? '✅ ' + t('Bien joué ! Tu n\'es pas tombée dans le piège.', 'Super! Du hast die Falle durchschaut.', 'Well done! You spotted the trap.')
                : '❌ ' + t('Piège ! La bonne réponse est :', 'Falle! Richtig ist:', 'Trap! Correct answer:')} ${negPicked !== item.answer ? `<strong>${item.answer.toUpperCase()}</strong>` : ''}
            </div>
            <p class="coach-fb-exp">🎯 ${t('Mot-piège :', 'Signalwort:', 'Trigger:')} <strong>„${escHtml(item.trigger)}“</strong></p>
            <p class="coach-fb-exp">${escHtml(expText)}</p>
            <p class="coach-fb-exp is-rtl">🇸🇦 ${escHtml(item.expAr)}</p>
          </div>
        ` : ''}

        <div class="coach-drill-footer">
          <button type="button" class="btn btn-sm btn-outline" id="trapNegPrevBtn">← ${t('Précédent', 'Zurück', 'Prev')}</button>
          <button type="button" class="btn btn-primary" id="trapNegNextBtn">${t('Piège suivant →', 'Nächste Falle →', 'Next trap →')}</button>
        </div>
      </div>
    `;
  }

  function renderAudioTrapsHtml(prog) {
    const item = AUDIO_TRAPS[audIdx % AUDIO_TRAPS.length];

    const optsHtml = item.options.map((opt, idx) => {
      let cls = '';
      if (audPicked !== null) {
        if (idx === item.answer) cls = 'is-correct';
        else if (idx === audPicked) cls = 'is-wrong';
      }
      return `
        <button type="button" class="coach-drill-opt ${cls}" data-audpick="${idx}" ${audPicked !== null ? 'disabled' : ''}>
          <span class="coach-opt-badge">${String.fromCharCode(65 + idx)}</span>
          <span class="coach-opt-text">${escHtml(opt)}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="coach-filter-bar space-between">
        <span class="coach-badge primary">🎧 ${t('Piège d\'Écoute (Auto-correction)', 'Hören-Falle (Selbstkorrektur)', 'Listening Trap (Self-correction)')} ${(audIdx % AUDIO_TRAPS.length) + 1} / ${AUDIO_TRAPS.length}</span>
        <span class="coach-mini-stat">✓ ${prog.audioCorrect || 0} / ${prog.audioDone || 0} ${t('réussies', 'richtig', 'correct')}</span>
      </div>

      <div class="coach-drill-card">
        <div class="trap-audio-bar">
          <button type="button" class="btn btn-primary" id="trapPlayNormalBtn">🔊 ${t('Écouter (vitesse examen 1.0×)', 'Anhören (Prüfungstempo 1.0×)', 'Play (Exam speed 1.0×)')}</button>
          <button type="button" class="btn btn-outline" id="trapPlaySlowBtn">🐢 ${t('Lent (0.82×)', 'Langsam (0.82×)', 'Slow (0.82×)')}</button>
          <button type="button" class="btn btn-sm btn-outline" id="trapToggleTranscriptBtn">
            📄 ${audShowTranscript ? t('Cacher le texte', 'Transkript ausblenden', 'Hide transcript') : t('Voir la transcription', 'Transkript zeigen', 'Show transcript')}
          </button>
        </div>

        ${audShowTranscript || audPicked !== null ? `
          <div class="trap-transcript-box">
            <strong>📄 ${t('Transcription :', 'Transkript:', 'Transcript:')}</strong>
            <p>${escHtml(item.script)}</p>
          </div>
        ` : `<p class="trap-listen-hint">👂 ${t('Écoute d\'abord sans lire ! Attends la fin de la phrase : le locuteur va peut-être se corriger…', 'Hör zuerst ohne Text zu! Warte das Satzende ab — der Sprecher korrigiert sich vielleicht…', 'Listen first without reading! Wait for the end — the speaker may self-correct…')}</p>`}

        <div class="trap-statement-box">
          <p class="trap-statement-text">❓ ${escHtml(item.question)}</p>
        </div>

        <div class="coach-drill-options">${optsHtml}</div>

        ${audPicked !== null ? `
          <div class="coach-drill-feedback ${audPicked === item.answer ? 'is-ok' : 'is-err'}" role="status" aria-live="polite">
            <div class="coach-fb-title">
              ${audPicked === item.answer
                ? '✅ ' + t('Bravo ! Tu n\'as pas été piégée par le distracteur !', 'Stark! Den Ablenker souverän ignoriert!', 'Great! You beat the distractor!')
                : '❌ ' + t('Distracteur ! Bonne réponse :', 'Ablenker! Richtige Lösung:', 'Distractor! Correct answer:')} ${audPicked !== item.answer ? `<strong>${escHtml(item.options[item.answer])}</strong>` : ''}
            </div>
            <p class="coach-fb-exp">🎯 ${t('Phrase-clé :', 'Schlüsselsatz:', 'Key phrase:')} <strong>„${escHtml(item.trapPhrase)}“</strong></p>
            <p class="coach-fb-exp">${escHtml(item.expFr)}</p>
          </div>
        ` : ''}

        <div class="coach-drill-footer">
          <button type="button" class="btn btn-sm btn-outline" id="trapAudPrevBtn">← ${t('Précédent', 'Zurück', 'Prev')}</button>
          <button type="button" class="btn btn-primary" id="trapAudNextBtn">${t('Extrait suivant →', 'Nächster Ausschnitt →', 'Next clip →')}</button>
        </div>
      </div>
    `;
  }

  function renderStrategiesHtml() {
    return `
      <div class="trap-strategy-grid">
        ${STRATEGIES.map(s => `
          <article class="trap-strategy-card">
            <div class="trap-strategy-head">
              <span class="coach-badge ${s.module === 'horen' ? 'warn' : 'primary'}">${escHtml(s.badge)}</span>
              <h4>${escHtml(s.title)}</h4>
            </div>
            <ol class="trap-strategy-steps">
              ${s.steps.map(st => `<li>${escHtml(st)}</li>`).join('')}
            </ol>
          </article>
        `).join('')}
      </div>
    `;
  }

  /* ---------------- EVENT BINDINGS ---------------- */
  function bindTrapsEvents(container) {
    container.querySelectorAll('[data-tsub]').forEach(btn => {
      btn.addEventListener('click', () => {
        subTab = btn.dataset.tsub;
        if (typeof window.speechSynthesis !== 'undefined') {
          try { window.speechSynthesis.cancel(); } catch (e) {}
        }
        renderTrapsTab(container);
      });
    });

    container.querySelectorAll('[data-synmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        synMode = btn.dataset.synmode;
        renderTrapsTab(container);
      });
    });

    container.querySelectorAll('[data-synpick]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (synPicked !== null) return;
        synPicked = Number(btn.dataset.synpick);
        const ok = !!synChoices[synPicked]?.isCorrect;
        recordTrapAttempt('syn', ok);
        renderTrapsTab(container);
      });
    });

    const speakSyn = container.querySelector('#trapSpeakSynBtn');
    if (speakSyn) {
      speakSyn.addEventListener('click', () => {
        const item = SYNONYM_PAIRS[synIdx % SYNONYM_PAIRS.length];
        speakClip(item.text, 0.9);
      });
    }

    const synNext = container.querySelector('#trapSynNextBtn');
    if (synNext) {
      synNext.addEventListener('click', () => {
        synIdx = (synIdx + 1) % SYNONYM_PAIRS.length;
        synChoices = null;
        synPicked = null;
        renderTrapsTab(container);
      });
    }

    const synPrev = container.querySelector('#trapSynPrevBtn');
    if (synPrev) {
      synPrev.addEventListener('click', () => {
        synIdx = (synIdx - 1 + SYNONYM_PAIRS.length) % SYNONYM_PAIRS.length;
        synChoices = null;
        synPicked = null;
        renderTrapsTab(container);
      });
    }

    // Negation
    container.querySelectorAll('[data-negpick]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (negPicked !== null) return;
        negPicked = btn.dataset.negpick;
        const item = NEGATION_TRAPS[negIdx % NEGATION_TRAPS.length];
        recordTrapAttempt('neg', negPicked === item.answer);
        renderTrapsTab(container);
      });
    });

    const negNext = container.querySelector('#trapNegNextBtn');
    if (negNext) {
      negNext.addEventListener('click', () => {
        negIdx = (negIdx + 1) % NEGATION_TRAPS.length;
        negPicked = null;
        renderTrapsTab(container);
      });
    }

    const negPrev = container.querySelector('#trapNegPrevBtn');
    if (negPrev) {
      negPrev.addEventListener('click', () => {
        negIdx = (negIdx - 1 + NEGATION_TRAPS.length) % NEGATION_TRAPS.length;
        negPicked = null;
        renderTrapsTab(container);
      });
    }

    // Audio Traps
    const playNorm = container.querySelector('#trapPlayNormalBtn');
    if (playNorm) {
      playNorm.addEventListener('click', () => {
        const item = AUDIO_TRAPS[audIdx % AUDIO_TRAPS.length];
        speakClip(item.script, 0.98);
      });
    }

    const playSlow = container.querySelector('#trapPlaySlowBtn');
    if (playSlow) {
      playSlow.addEventListener('click', () => {
        const item = AUDIO_TRAPS[audIdx % AUDIO_TRAPS.length];
        speakClip(item.script, 0.80);
      });
    }

    const toggleTr = container.querySelector('#trapToggleTranscriptBtn');
    if (toggleTr) {
      toggleTr.addEventListener('click', () => {
        audShowTranscript = !audShowTranscript;
        renderTrapsTab(container);
      });
    }

    container.querySelectorAll('[data-audpick]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (audPicked !== null) return;
        audPicked = Number(btn.dataset.audpick);
        const item = AUDIO_TRAPS[audIdx % AUDIO_TRAPS.length];
        recordTrapAttempt('audio', audPicked === item.answer);
        renderTrapsTab(container);
      });
    });

    const audNext = container.querySelector('#trapAudNextBtn');
    if (audNext) {
      audNext.addEventListener('click', () => {
        audIdx = (audIdx + 1) % AUDIO_TRAPS.length;
        audPicked = null;
        audShowTranscript = false;
        if (typeof window.speechSynthesis !== 'undefined') {
          try { window.speechSynthesis.cancel(); } catch (e) {}
        }
        renderTrapsTab(container);
      });
    }

    const audPrev = container.querySelector('#trapAudPrevBtn');
    if (audPrev) {
      audPrev.addEventListener('click', () => {
        audIdx = (audIdx - 1 + AUDIO_TRAPS.length) % AUDIO_TRAPS.length;
        audPicked = null;
        audShowTranscript = false;
        renderTrapsTab(container);
      });
    }
  }

  /* ---------------- COMPACT COLLAPSIBLE IN-EXAM STRATEGY BAR ---------------- */
  function getStrategyBannerHtml(teilId) {
    const strat = STRATEGIES.find(s => s.id === Number(teilId));
    if (!strat) return '';
    return `
      <details class="exam-strategy-tip">
        <summary>
          <span>💡 <strong>${t('Astuce Examen', 'Prüfungs-Tipp', 'Exam Tip')} (${escHtml(strat.badge)})</strong></span>
          <span class="exam-strategy-open-hint">${t('Voir les 3 règles d\'or', '3 Goldene Regeln zeigen', 'Show 3 golden rules')}</span>
        </summary>
        <ul class="exam-strategy-list">
          ${strat.steps.map(st => `<li>${escHtml(st)}</li>`).join('')}
        </ul>
      </details>
    `;
  }

  window.B1TrapsTrainer = {
    render: renderTrapsTab,
    getStrategyBannerHtml,
    getProgress
  };
})(window, document);
