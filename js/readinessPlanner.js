/* ==========================================================================
   B1 PRÜFUNGSSIMULATION — EXAM READINESS TRACKER & DAILY COUNTDOWN PLAN
   Feature 3: Exam date countdown, Lesen & Hören readiness meter (3x >= 70%),
   chronological score trend chart, automatic 1x/day briefing trigger,
   and fully auto-completing adaptive daily study missions.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const HISTORY_KEY = 'b1_attempt_history_v1';
  const PLAN_KEY = 'b1_exam_plan_v1';
  const DAILY_KEY = 'b1_daily_missions_v1';
  const PASSED_EXAMS_KEY = 'b1_passed_exams_v2';
  const AUTO_SHOWN_KEY = 'b1_daily_auto_shown_date';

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

  function safeParse(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeSave(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function daysBetweenIso(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    const [fy, fm, fd] = fromIso.split('-').map(Number);
    const [ty, tm, td] = toIso.split('-').map(Number);
    if (!fy || !ty) return null;
    const utcFrom = Date.UTC(fy, fm - 1, fd);
    const utcTo = Date.UTC(ty, tm - 1, td);
    return Math.round((utcTo - utcFrom) / (24 * 60 * 60 * 1000));
  }

  function notifyToast(msg) {
    if (typeof window.showEvidenceToast === 'function') {
      window.showEvidenceToast(msg);
      return;
    }
    const toast = document.getElementById('emailToast');
    const toastMsg = document.getElementById('emailToastMsg');
    if (toast && toastMsg) {
      toastMsg.textContent = msg;
      toast.style.display = 'flex';
      clearTimeout(window._coachMissionToastTimer);
      window._coachMissionToastTimer = setTimeout(() => { toast.style.display = 'none'; }, 4200);
    }
  }

  /* ---------------- ATTEMPT HISTORY & BACKFILL ---------------- */
  function getAttemptHistory() {
    let hist = safeParse(HISTORY_KEY, null);
    if (!Array.isArray(hist)) {
      hist = [];
      const passedStore = safeParse(PASSED_EXAMS_KEY, {});
      Object.entries(passedStore).forEach(([testId, mods]) => {
        ['lesen', 'horen'].forEach((mod) => {
          const entry = mods && mods[mod];
          if (entry && typeof entry.points === 'number') {
            hist.push({
              testId,
              testBadge: testId,
              module: mod,
              points: entry.points,
              passed: !!entry.passed,
              timestamp: entry.timestamp || Date.now()
            });
          }
        });
      });
      hist.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      if (hist.length > 0) safeSave(HISTORY_KEY, hist);
    }
    return hist;
  }

  function recordAttempt(testId, testBadge, moduleType, points, passed) {
    const hist = getAttemptHistory();
    const now = Date.now();
    const last = hist[hist.length - 1];
    if (last && last.testId === testId && last.module === moduleType && last.points === points && (now - last.timestamp) < 15000) {
      return;
    }
    hist.push({
      testId,
      testBadge: testBadge || testId,
      module: moduleType,
      points: Math.round(Number(points) || 0),
      passed: !!passed,
      timestamp: now
    });
    safeSave(HISTORY_KEY, hist.slice(-80));

    // Automatically mark today's Lesen or Hören mission completed on submission
    trackActivity(moduleType === 'horen' ? 'horen-submit' : 'lesen-submit', { testId });
    updateBannerPill();
  }

  /* ---------------- READINESS METRICS ---------------- */
  function computeModuleReadiness(moduleType) {
    const hist = getAttemptHistory().filter(h => h.module === moduleType);
    const count = hist.length;
    const recent5 = hist.slice(-5);
    const recentAvg = recent5.length > 0
      ? Math.round(recent5.reduce((s, x) => s + x.points, 0) / recent5.length)
      : null;

    let streak70 = 0;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (hist[i].points >= 70) streak70++;
      else break;
    }

    let streak60 = 0;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (hist[i].points >= 60) streak60++;
      else break;
    }

    let status = 'building';
    let badgeText = t('En construction', 'Im Aufbau', 'Building up');
    let advice = t(
      'Fais au moins 2 tests complets pour mesurer ton niveau réel.',
      'Absolviere mindestens 2 komplette Tests für eine zuverlässige Prognose.',
      'Complete at least 2 full module tests to unlock your readiness score.'
    );

    if (streak70 >= 3) {
      status = 'ready';
      badgeText = t('Prête pour l\'examen ! 🏆', 'Prüfungsbereit! 🏆', 'Exam Ready! 🏆');
      advice = t(
        '3 tests d\'affilée à 70%+ ! Tu as une marge de sécurité de +10 pts au-dessus des 60%.',
        '3× hintereinander ≥ 70 %! Du hast ein sicheres Polster über der 60-%-Grenze.',
        '3 consecutive tests ≥ 70%! You have a solid +10 pt safety cushion above 60%.'
      );
    } else if (streak70 >= 2 || (count >= 2 && recentAvg >= 68)) {
      status = 'almost';
      badgeText = t('Presque prête ! 🟢', 'Fast bereit! 🟢', 'Almost Ready! 🟢');
      advice = t(
        `Encore ${Math.max(1, 3 - streak70)} test(s) à 70%+ pour confirmer la zone sûre !`,
        `Noch ${Math.max(1, 3 - streak70)} Test(s) mit ≥ 70 % für volle Sicherheit!`,
        `${Math.max(1, 3 - streak70)} more test(s) at 70%+ to lock in exam readiness!`
      );
    } else if (count >= 1 && recentAvg >= 55) {
      status = 'borderline';
      badgeText = t('Zone limite (55–67%) 🟡', 'Grenzbereich (55–67 %) 🟡', 'Borderline (55–67%) 🟡');
      advice = t(
        'Très proche ! Travaille ton Teil le plus faible + les pièges B1 pour gagner +10 points.',
        'Ganz nah dran! Trainiere deinen schwächsten Teil + B1-Fallen für +10 Punkte.',
        'Very close! Drill your weakest part + B1 traps to gain +10 points fast.'
      );
    } else if (count >= 1) {
      status = 'building';
      badgeText = t('Renforcement nécessaire 🔵', 'Gezielt stärken 🔵', 'Needs Focus 🔵');
      advice = t(
        'Concentre-toi sur Rejouer mes Erreurs + les Synonymes B1 avant le prochain test.',
        'Fokussiere dich auf Fehler-Trainer + B1-Synonyme vor dem nächsten Test.',
        'Focus on Mistakes Replay + B1 Paraphrases before the next full test.'
      );
    }

    return { module: moduleType, history: hist, count, recentAvg, streak70, streak60, status, badgeText, advice };
  }

  /* ---------------- PLAN & DAILY MISSIONS + AUTO-ACTIVITY TRACKING ---------------- */
  function getPlan() {
    const raw = safeParse(PLAN_KEY, {});
    return {
      examDate: raw.examDate || '',
      minutesPerDay: Number(raw.minutesPerDay) || 60,
      autoOpenDaily: raw.autoOpenDaily !== false // true by default
    };
  }

  function savePlan(plan) {
    safeSave(PLAN_KEY, plan);
    updateBannerPill();
  }

  function ensureTodayEntry(state, today) {
    if (!state.days || typeof state.days !== 'object') state.days = {};
    if (!state.days[today]) {
      state.days[today] = {
        doneIds: [],
        activity: {
          lesenQIds: [],
          horenQIds: [],
          lesenSubmitted: false,
          horenSubmitted: false,
          mistakesDone: 0,
          trapsDone: 0,
          vocabDone: 0,
          ficheVisited: false
        }
      };
    }
    if (!state.days[today].activity) {
      state.days[today].activity = {
        lesenQIds: [],
        horenQIds: [],
        lesenSubmitted: false,
        horenSubmitted: false,
        mistakesDone: 0,
        trapsDone: 0,
        vocabDone: 0,
        ficheVisited: false
      };
    }
    if (!Array.isArray(state.days[today].doneIds)) state.days[today].doneIds = [];
    return state.days[today];
  }

  function getDailyState() {
    const today = getTodayIso();
    const state = safeParse(DAILY_KEY, { days: {}, streak: 0 });
    ensureTodayEntry(state, today);
    return { state, today };
  }

  function computeDailyStreak(daysMap) {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 60; i++) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${day}`;
      const entry = daysMap && daysMap[iso];
      if (entry && Array.isArray(entry.doneIds) && entry.doneIds.length >= 2) {
        streak++;
      } else if (i === 0) {
        // Today still in progress
      } else {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  function markMissionDoneSilent(entry, missionId) {
    if (!entry.doneIds.includes(missionId)) {
      entry.doneIds.push(missionId);
      return true;
    }
    return false;
  }

  /**
   * Automatically tracks user activity across the entire app and auto-completes
   * the corresponding daily mission with a motivational celebration toast.
   */
  function trackActivity(type, meta = {}) {
    const { state, today } = getDailyState();
    const entry = ensureTodayEntry(state, today);
    const act = entry.activity;
    let newlyCompleted = null;

    if (type === 'lesen-answer') {
      const key = `${meta.testId || 't'}:${meta.qid || Math.random()}`;
      if (!act.lesenQIds.includes(key)) act.lesenQIds.push(key);
      if (act.lesenQIds.length >= 4 && markMissionDoneSilent(entry, 'weak-lesen')) {
        newlyCompleted = t('Mission Lesen validée ! 📖', 'Lesen-Mission erledigt! 📖', 'Reading mission complete! 📖');
      }
    } else if (type === 'lesen-submit') {
      act.lesenSubmitted = true;
      if (markMissionDoneSilent(entry, 'weak-lesen')) {
        newlyCompleted = t('Mission Lesen validée ! 📖', 'Lesen-Mission erledigt! 📖', 'Reading mission complete! 📖');
      }
    } else if (type === 'horen-answer') {
      const key = `${meta.testId || 't'}:${meta.qid || Math.random()}`;
      if (!act.horenQIds.includes(key)) act.horenQIds.push(key);
      if (act.horenQIds.length >= 5 && markMissionDoneSilent(entry, 'weak-horen')) {
        newlyCompleted = t('Mission Hören validée ! 🎧', 'Hören-Mission erledigt! 🎧', 'Listening mission complete! 🎧');
      }
    } else if (type === 'horen-submit') {
      act.horenSubmitted = true;
      if (markMissionDoneSilent(entry, 'weak-horen')) {
        newlyCompleted = t('Mission Hören validée ! 🎧', 'Hören-Mission erledigt! 🎧', 'Listening mission complete! 🎧');
      }
    } else if (type === 'mistake-drill') {
      act.mistakesDone = (act.mistakesDone || 0) + 1;
      const openLeft = typeof meta.remainingOpen === 'number' ? meta.remainingOpen : 3;
      if ((act.mistakesDone >= 3 || openLeft === 0) && markMissionDoneSilent(entry, 'clear-mistakes')) {
        newlyCompleted = t('Mission Erreurs validée ! 🔁', 'Fehler-Mission erledigt! 🔁', 'Mistakes mission complete! 🔁');
      }
    } else if (type === 'trap-drill') {
      act.trapsDone = (act.trapsDone || 0) + 1;
      if (act.trapsDone >= 3 && markMissionDoneSilent(entry, 'traps-drill')) {
        newlyCompleted = t('Mission Pièges B1 validée ! 🕵️', 'B1-Fallen-Mission erledigt! 🕵️', 'B1 Traps mission complete! 🕵️');
      }
    } else if (type === 'vocab-review') {
      act.vocabDone = (act.vocabDone || 0) + 1;
      if (act.vocabDone >= 5 && markMissionDoneSilent(entry, 'vocab-refresh')) {
        newlyCompleted = t('Mission Vocabulaire validée ! 📚', 'Wortschatz-Mission erledigt! 📚', 'Vocab mission complete! 📚');
      }
    } else if (type === 'fiche-visit') {
      act.ficheVisited = true;
      if (markMissionDoneSilent(entry, 'vocab-refresh')) {
        newlyCompleted = t('Mission Vocabulaire (Fiche B1) validée ! 🔥', 'Wortschatz-Mission (Fiche B1) erledigt! 🔥', 'Vocab mission (Fiche B1) complete! 🔥');
      }
    }

    state.streak = computeDailyStreak(state.days);
    safeSave(DAILY_KEY, state);
    updateBannerPill();

    if (newlyCompleted) {
      const doneTotal = entry.doneIds.length;
      if (doneTotal >= 5) {
        notifyToast(t('🏆 Incroyable ! Toutes les 5 missions du jour sont terminées !', '🏆 Großartig! Alle 5 Tagesmissionen geschafft!', '🏆 Amazing! All 5 daily missions completed!'));
      } else {
        notifyToast(`🎉 ${newlyCompleted} (${doneTotal}/5)`);
      }
    }
  }

  function toggleMission(missionId) {
    const { state, today } = getDailyState();
    const entry = ensureTodayEntry(state, today);
    const idx = entry.doneIds.indexOf(missionId);
    if (idx === -1) entry.doneIds.push(missionId);
    else entry.doneIds.splice(idx, 1);
    state.streak = computeDailyStreak(state.days);
    safeSave(DAILY_KEY, state);
    updateBannerPill();
  }

  function buildTodayMissions(analytics, plan, act) {
    const wLesen = analytics?.weakestLesen;
    const wHoren = analytics?.weakestHoren;
    const openMistakes = analytics?.openMistakes?.length || 0;
    const mins = Number(plan.minutesPerDay || 60);

    const lesenProg = act.lesenSubmitted ? '✓' : `${Math.min(4, (act.lesenQIds || []).length)}/4 Q`;
    const horenProg = act.horenSubmitted ? '✓' : `${Math.min(5, (act.horenQIds || []).length)}/5 Q`;
    const mistakesTarget = openMistakes > 0 ? Math.min(3, openMistakes) : 3;
    const mistakesProg = `${Math.min(mistakesTarget, act.mistakesDone || 0)}/${mistakesTarget}`;
    const trapsProg = `${Math.min(3, act.trapsDone || 0)}/3`;
    const vocabProg = act.ficheVisited ? '✓' : `${Math.min(5, act.vocabDone || 0)}/5`;

    return [
      {
        id: 'weak-lesen',
        icon: '📖',
        title: wLesen
          ? t(`Travailler ${wLesen.label} (${wLesen.pct}%)`, `${wLesen.label} üben (${wLesen.pct}%)`, `Practice ${wLesen.label} (${wLesen.pct}%)`)
          : t('Faire 1 Teil de Lesen dans un Modelltest', '1 Lesen-Teil in einem Modelltest lösen', 'Complete 1 Reading part in a model test'),
        duration: mins >= 60 ? '15 min' : '10 min',
        progressText: lesenProg,
        actionLabel: t('Y aller →', 'Starten →', 'Go →'),
        actionType: 'jump-lesen',
        teilId: wLesen ? wLesen.teilId : 1
      },
      {
        id: 'weak-horen',
        icon: '🎧',
        title: wHoren
          ? t(`Travailler ${wHoren.label} (${wHoren.pct}%)`, `${wHoren.label} üben (${wHoren.pct}%)`, `Practice ${wHoren.label} (${wHoren.pct}%)`)
          : t('Faire 1 Teil de Hören avec écoute attentive', '1 Hören-Teil aufmerksam üben', 'Complete 1 Listening part attentively'),
        duration: mins >= 60 ? '15 min' : '10 min',
        progressText: horenProg,
        actionLabel: t('Y aller →', 'Starten →', 'Go →'),
        actionType: 'jump-horen',
        teilId: 6,
        horenPart: wHoren ? wHoren.horenPart : 1
      },
      {
        id: 'clear-mistakes',
        icon: '🔁',
        title: openMistakes > 0
          ? t(`Corriger ${mistakesTarget} erreur(s) dans Rejouer mes Erreurs`, `${mistakesTarget} Fehler im Fehler-Trainer lösen`, `Clear ${mistakesTarget} mistake(s) in Mistakes Replay`)
          : t('Revoir tes erreurs ou explications d\'un test', 'Fehler oder Erklärungen eines Tests prüfen', 'Review mistakes or explanations'),
        duration: '10 min',
        progressText: mistakesProg,
        actionLabel: t('Ouvrir →', 'Öffnen →', 'Open →'),
        actionType: 'open-drill'
      },
      {
        id: 'traps-drill',
        icon: '🕵️',
        title: t('Réussir 3 exercices de Pièges & Synonymes B1', '3 Übungen in B1-Fallen & Synonyme machen', 'Complete 3 B1 Traps & Paraphrases drills'),
        duration: '5 min',
        progressText: trapsProg,
        actionLabel: t('S\'entraîner →', 'Trainieren →', 'Train →'),
        actionType: 'open-traps'
      },
      {
        id: 'vocab-refresh',
        icon: '🔥',
        title: t('Réviser 5 mots (Mes Mots Cherchés ou Fiche B1)', '5 Wörter lernen (Gespeicherte Wörter / Fiche B1)', 'Review 5 words (My Words or Fiche B1)'),
        duration: mins >= 90 ? '15 min' : '10 min',
        progressText: vocabProg,
        actionLabel: t('Réviser →', 'Lernen →', 'Review →'),
        actionType: 'open-vocab'
      }
    ];
  }

  /* ---------------- INLINE SVG TREND CHART ---------------- */
  function renderTrendSvg(history, label) {
    const pts = history.slice(-8);
    if (pts.length === 0) {
      return `<div class="ready-chart-empty">${t('Soumets un test pour voir ta courbe de progression ici.', 'Gib einen Test ab, um deinen Verlauf hier zu sehen.', 'Submit a module test to see your trend curve here.')}</div>`;
    }

    const w = 320, h = 112, padL = 26, padR = 12, padT = 14, padB = 20;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const yOf = (val) => padT + innerH - (Math.max(0, Math.min(100, val)) / 100) * innerH;
    const xOf = (i) => pts.length === 1 ? padL + innerW / 2 : padL + (i / (pts.length - 1)) * innerW;

    const y60 = yOf(60).toFixed(1);
    const y70 = yOf(70).toFixed(1);

    const polyPoints = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.points).toFixed(1)}`).join(' ');
    const dots = pts.map((p, i) => {
      const cx = xOf(i).toFixed(1);
      const cy = yOf(p.points).toFixed(1);
      const fill = p.points >= 70 ? 'var(--success)' : (p.points >= 60 ? 'var(--warning)' : 'var(--danger)');
      return `
        <g>
          <circle cx="${cx}" cy="${cy}" r="4.5" fill="${fill}" stroke="var(--bg-card)" stroke-width="1.8"></circle>
          <text x="${cx}" y="${(Number(cy) - 8).toFixed(1)}" text-anchor="middle" class="ready-chart-val">${p.points}</text>
          <text x="${cx}" y="${h - 4}" text-anchor="middle" class="ready-chart-lbl">#${i + 1}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="ready-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escHtml(label)}">
        <line x1="${padL}" y1="${y70}" x2="${w - padR}" y2="${y70}" stroke="var(--success)" stroke-dasharray="3 3" stroke-width="1" opacity="0.7" />
        <text x="2" y="${Number(y70) + 3}" class="ready-chart-ref good">70</text>
        <line x1="${padL}" y1="${y60}" x2="${w - padR}" y2="${y60}" stroke="var(--warning)" stroke-dasharray="3 3" stroke-width="1" opacity="0.85" />
        <text x="2" y="${Number(y60) + 3}" class="ready-chart-ref pass">60</text>
        ${pts.length > 1 ? `<polyline fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />` : ''}
        ${dots}
      </svg>
    `;
  }

  /* ---------------- RENDER TAB 3: READINESS & COUNTDOWN ---------------- */
  function renderReadinessTab(container) {
    const plan = getPlan();
    const today = getTodayIso();
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const lesenR = computeModuleReadiness('lesen');
    const horenR = computeModuleReadiness('horen');
    const analytics = window.B1CoachHub ? window.B1CoachHub.computeWeaknessAnalytics() : null;
    const { state } = getDailyState();
    const todayEntry = ensureTodayEntry(state, today);
    const doneIds = new Set(todayEntry.doneIds || []);
    const streak = computeDailyStreak(state.days);
    const missions = buildTodayMissions(analytics, plan, todayEntry.activity);
    const doneCount = missions.filter(m => doneIds.has(m.id)).length;
    const nextPendingMission = missions.find(m => !doneIds.has(m.id)) || missions[0];

    let countdownBadge = t('Choisis la date de l\'examen', 'Prüfungsdatum wählen', 'Set your exam date');
    let phaseAdvice = t(
      'Renseigne la date de l\'examen ÖSD B1 pour activer le compte à rebours et adapter le plan quotidien.',
      'Trage das Prüfungsdatum ein, um den Countdown und den Tagesplan anzupassen.',
      'Enter the exam date to activate the countdown and tailored daily plan.'
    );
    let urgencyClass = 'neutral';

    if (daysLeft !== null) {
      if (daysLeft > 14) {
        countdownBadge = `J-${daysLeft} (${daysLeft} ${t('jours restants', 'Tage übrig', 'days left')})`;
        phaseAdvice = t('Phase Fondation : attaque tes 2 Teile faibles + 40 synonymes B1 pour bâtir une base solide.', 'Aufbauphase: Schwächste Teile gezielt stärken + B1-Synonyme festigen.', 'Foundation phase: strengthen your 2 weakest parts + B1 paraphrases.');
        urgencyClass = 'calm';
      } else if (daysLeft >= 4) {
        countdownBadge = `J-${daysLeft} (${daysLeft} ${t('jours restants', 'Tage übrig', 'days left')})`;
        phaseAdvice = t('Phase Accélération : vise 3 tests d\'affilée ≥ 70% en Lesen et en Hören !', 'Endspurt: Ziel sind 3 Tests in Folge ≥ 70 % in Lesen und Hören!', 'Sprint phase: aim for 3 consecutive tests ≥ 70% in Reading & Listening!');
        urgencyClass = 'soon';
      } else if (daysLeft >= 1) {
        countdownBadge = daysLeft === 1
          ? t('Demain c\'est le grand jour ! 🌟', 'Morgen ist Prüfungstag! 🌟', 'Tomorrow is exam day! 🌟')
          : `J-${daysLeft} · ${t('Dernière ligne droite !', 'Letzte Tage!', 'Final stretch!')}`;
        phaseAdvice = t('Phase Confiance : révision légère (erreurs ouvertes + stratégies par Teil), zéro panique et bonne nuit de sommeil !', 'Vertrauensphase: Leichte Wiederholung (Fehler + Tipps), gut schlafen!', 'Confidence phase: light review of open mistakes & tips, rest well!');
        urgencyClass = 'urgent';
      } else if (daysLeft === 0) {
        countdownBadge = t('🎯 Jour J — Tu vas réussir !', '🎯 Prüfungstag — Du schaffst das!', '🎯 Exam Day — You got this!');
        phaseAdvice = t('Respire profondément, lis bien les questions avant l\'audio et fais confiance à ton entraînement !', 'Tief durchatmen, Fragen vor dem Audio lesen und auf dein Training vertrauen!', 'Breathe calmly, preview questions before audio, and trust your prep!');
        urgencyClass = 'urgent';
      } else {
        countdownBadge = t('Date passée — mets à jour si besoin', 'Datum vorbei — bei Bedarf ändern', 'Past date — update if needed');
      }
    }

    const renderModuleCard = (r, icon, title) => {
      const pills = [0, 1, 2].map(i => `<span class="ready-step-dot ${i < r.streak70 ? 'filled' : ''}" title=">= 70%">${i < r.streak70 ? '✓' : (i + 1)}</span>`).join('');
      return `
        <article class="ready-mod-card status-${r.status}">
          <div class="ready-mod-head">
            <div>
              <h4>${icon} ${title}</h4>
              <span class="ready-status-pill status-${r.status}">${escHtml(r.badgeText)}</span>
            </div>
            <div class="ready-avg-box">
              <span class="ready-avg-val">${r.recentAvg !== null ? `${r.recentAvg}%` : '—'}</span>
              <span class="ready-avg-sub">${t('Moy. 5 derniers', 'Ø letzte 5', 'Last 5 avg')}</span>
            </div>
          </div>

          <div class="ready-streak-row">
            <span>${t('Objectif Zone Sûre (3× ≥ 70%) :', 'Sicherheitsziel (3× ≥ 70%):', 'Safe Target (3× ≥ 70%):')}</span>
            <div class="ready-step-dots">${pills}</div>
          </div>

          ${renderTrendSvg(r.history, title)}

          <p class="ready-mod-advice">${escHtml(r.advice)}</p>
        </article>
      `;
    };

    container.innerHTML = `
      <div class="ready-hero-card tone-${urgencyClass}">
        <div class="ready-hero-left">
          <span class="ready-hero-kicker">📅 ${t('Compte à Rebours ÖSD B1 (Lesen & Hören)', 'ÖSD B1 Countdown (Lesen & Hören)', 'ÖSD B1 Countdown (Reading & Listening)')}</span>
          <h3 class="ready-hero-title">${escHtml(countdownBadge)}</h3>
          <p class="ready-hero-advice">${escHtml(phaseAdvice)}</p>
          <div class="ready-hero-cta-row">
            <button type="button" class="btn btn-sm btn-primary" id="readyStartFirstBtn" data-maction="${escHtml(nextPendingMission.actionType)}" data-mteil="${escHtml(nextPendingMission.teilId || '')}" data-mhpart="${escHtml(nextPendingMission.horenPart || '')}">
              🚀 ${doneCount === missions.length
                ? t('Tout est fait aujourd\'hui ! Continuer →', 'Alles erledigt heute! Weiter üben →', 'All done today! Keep practicing →')
                : t('Commencer maintenant →', 'Jetzt starten →', 'Start now →')}
            </button>
            <button type="button" class="btn btn-sm btn-outline" id="readyLaterBtn">
              ${t('Plus tard', 'Später', 'Later')}
            </button>
          </div>
        </div>
        <div class="ready-hero-controls">
          <label class="ready-field">
            <span>${t('Date de l\'examen :', 'Prüfungsdatum:', 'Exam date:')}</span>
            <input type="date" id="readyExamDateInput" value="${escHtml(plan.examDate || '')}">
          </label>
          <label class="ready-field">
            <span>${t('Rythme quotidien :', 'Tagesziel:', 'Daily study:')}</span>
            <select id="readyMinutesSelect">
              <option value="30" ${Number(plan.minutesPerDay) === 30 ? 'selected' : ''}>30 min / ${t('jour', 'Tag', 'day')}</option>
              <option value="60" ${Number(plan.minutesPerDay) === 60 ? 'selected' : ''}>60 min / ${t('jour', 'Tag', 'day')}</option>
              <option value="90" ${Number(plan.minutesPerDay) === 90 ? 'selected' : ''}>90 min / ${t('jour', 'Tag', 'day')}</option>
            </select>
          </label>
          <label class="ready-auto-toggle">
            <input type="checkbox" id="readyAutoOpenCheck" ${plan.autoOpenDaily ? 'checked' : ''}>
            <span>${t('Ouvrir 1×/jour automatiquement', '1× täglich automatisch öffnen', 'Auto-open 1×/day')}</span>
          </label>
        </div>
      </div>

      <div class="ready-modules-grid">
        ${renderModuleCard(lesenR, '📖', 'Modul Lesen')}
        ${renderModuleCard(horenR, '🎧', 'Modul Hören')}
      </div>

      <section class="ready-daily-box">
        <div class="ready-daily-head">
          <div>
            <h3>🔥 ${t('Mission du Jour (Validation Automatique)', 'Heutige Mission (Automatischer Fortschritt)', 'Today\'s Mission (Auto-Tracking)')}</h3>
            <p>${t('Chaque mission se coche toute seule dès que tu la réalises !', 'Jede Mission hakt sich automatisch ab, sobald du sie erledigst!', 'Each mission checks off automatically as you practice!')}</p>
          </div>
          <div class="ready-daily-badges">
            <span class="coach-badge primary">${doneCount} / ${missions.length} ${t('faites', 'erledigt', 'done')}</span>
            <span class="coach-badge warn">🔥 ${streak} ${t('jour(s) de suite', 'Tag(e) Serie', 'day streak')}</span>
          </div>
        </div>

        <progress class="coach-progress ${doneCount === missions.length ? 'tone-good' : 'tone-mid'}" value="${doneCount}" max="${missions.length}" aria-label="Daily mission progress"></progress>

        <div class="ready-missions-list">
          ${missions.map(m => {
            const checked = doneIds.has(m.id);
            return `
              <div class="ready-mission-item ${checked ? 'is-done' : ''}">
                <label class="ready-mission-check">
                  <input type="checkbox" data-mission-id="${escHtml(m.id)}" ${checked ? 'checked' : ''}>
                  <span class="ready-mission-icon">${m.icon}</span>
                  <span class="ready-mission-text">
                    <strong>${escHtml(m.title)}</strong>
                    <small>⏱️ ${escHtml(m.duration)} · <span class="ready-mission-prog">${escHtml(checked ? '✓ ' + t('Validée', 'Erledigt', 'Done') : m.progressText)}</span></small>
                  </span>
                </label>
                <button type="button" class="btn btn-sm btn-outline ready-mission-go" data-maction="${escHtml(m.actionType)}" data-mteil="${escHtml(m.teilId || '')}" data-mhpart="${escHtml(m.horenPart || '')}">
                  ${escHtml(m.actionLabel)}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    bindReadinessEvents(container);
  }

  function handleMissionAction(btn) {
    const act = btn.dataset.maction;
    if (act === 'jump-lesen' && window.B1CoachHub) {
      window.B1CoachHub.jumpToRecommendedTeil('lesen', Number(btn.dataset.mteil) || 1, null);
    } else if (act === 'jump-horen' && window.B1CoachHub) {
      window.B1CoachHub.jumpToRecommendedTeil('horen', 6, Number(btn.dataset.mhpart) || 1);
    } else if (act === 'open-drill' && window.B1CoachHub) {
      window.B1CoachHub.open('weakness', 'drill');
    } else if (act === 'open-traps' && window.B1CoachHub) {
      window.B1CoachHub.open('traps');
    } else if (act === 'open-vocab' && window.B1CoachHub) {
      window.B1CoachHub.open('weakness', 'vocab');
    }
  }

  function bindReadinessEvents(container) {
    const dateInput = container.querySelector('#readyExamDateInput');
    const minsSelect = container.querySelector('#readyMinutesSelect');
    const autoCheck = container.querySelector('#readyAutoOpenCheck');
    const saveHandler = () => {
      savePlan({
        examDate: dateInput ? dateInput.value : '',
        minutesPerDay: minsSelect ? Number(minsSelect.value) : 60,
        autoOpenDaily: autoCheck ? !!autoCheck.checked : true
      });
      renderReadinessTab(container);
    };
    if (dateInput) dateInput.addEventListener('change', saveHandler);
    if (minsSelect) minsSelect.addEventListener('change', saveHandler);
    if (autoCheck) autoCheck.addEventListener('change', saveHandler);

    const laterBtn = container.querySelector('#readyLaterBtn');
    if (laterBtn) {
      laterBtn.addEventListener('click', () => {
        if (window.B1CoachHub) window.B1CoachHub.close();
      });
    }

    container.querySelectorAll('[data-mission-id]').forEach(cb => {
      cb.addEventListener('change', () => {
        toggleMission(cb.dataset.missionId);
        renderReadinessTab(container);
      });
    });

    container.querySelectorAll('[data-maction]').forEach(btn => {
      btn.addEventListener('click', () => handleMissionAction(btn));
    });
  }

  /* ---------------- MINI BANNER PILL IN CANDIDATE BAR ---------------- */
  function updateBannerPill() {
    const pill = document.getElementById('coachBannerPill');
    if (!pill) return;

    const plan = getPlan();
    const today = getTodayIso();
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const lesenR = computeModuleReadiness('lesen');
    const horenR = computeModuleReadiness('horen');
    const { state } = getDailyState();
    const doneCount = (state.days[today]?.doneIds || []).length;

    let dayPart = t('📅 Plan examen', '📅 Prüfungsplan', '📅 Exam plan');
    if (daysLeft !== null && daysLeft >= 0) {
      dayPart = daysLeft === 0 ? '🎯 Jour J' : `📅 J-${daysLeft}`;
    }

    const mStr = ` · ✅ ${Math.min(5, doneCount)}/5`;
    const lStr = lesenR.recentAvg !== null ? ` · 📖 ${lesenR.recentAvg}%` : '';
    const hStr = horenR.recentAvg !== null ? ` · 🎧 ${horenR.recentAvg}%` : '';
    pill.textContent = `${dayPart}${mStr}${lStr}${hStr}`;
  }

  /* ---------------- AUTOMATIC 1x/DAY BRIEFING TRIGGER ---------------- */
  function maybeAutoOpenDailyBriefing() {
    const plan = getPlan();
    if (!plan.autoOpenDaily) return;

    const today = getTodayIso();
    let lastShown = '';
    try { lastShown = localStorage.getItem(AUTO_SHOWN_KEY) || ''; } catch (e) {}
    if (lastShown === today) return;

    setTimeout(() => {
      const dialog = document.getElementById('coachHubDialog');
      if (!dialog || dialog.open) return;

      // Avoid interrupting if another modal is visibly open
      const openOverlay = Array.from(document.querySelectorAll('.modal-overlay, .ai-tutor-overlay')).some(
        el => el.style && el.style.display && el.style.display !== 'none'
      );
      if (openOverlay) return;

      try { localStorage.setItem(AUTO_SHOWN_KEY, today); } catch (e) {}
      if (window.B1CoachHub && typeof window.B1CoachHub.open === 'function') {
        window.B1CoachHub.open('readiness');
      }
    }, 750);
  }

  function initReadinessPlanner() {
    const pill = document.getElementById('coachBannerPill');
    if (pill) {
      pill.addEventListener('click', () => {
        if (window.B1CoachHub) window.B1CoachHub.open('readiness');
      });
    }

    // Track Fiche B1 clicks toward today's vocab mission
    const ficheBtn = document.getElementById('frequentWordsNavBtn');
    if (ficheBtn) {
      ficheBtn.addEventListener('click', () => trackActivity('fiche-visit'));
    }

    window.addEventListener('b1:ui-lang-changed', updateBannerPill);
    updateBannerPill();
    maybeAutoOpenDailyBriefing();
  }

  window.recordCoachAttempt = recordAttempt;
  window.B1ReadinessPlanner = {
    render: renderReadinessTab,
    recordAttempt,
    trackActivity,
    computeModuleReadiness,
    updateBannerPill,
    maybeAutoOpenDailyBriefing
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initReadinessPlanner);
  } else {
    initReadinessPlanner();
  }
})(window, document);
