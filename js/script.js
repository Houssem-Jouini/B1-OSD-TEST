/* ==========================================================================
   B1 LESEN PRÜFUNGSSIMULATION — APPLIKATIONSLOGIK & ENGINE
   Unterstützt mehrere Modellsätze mit nahtloser Umschaltung,
   Zeitsteuerung, Textmarker-Werkzeugen, interaktiver Aufgabenübersicht,
   Punkteauswertung, automatischer Sitzungsspeicherung und
   unabhängiger Mehrsprachigkeit (Deutsch, Arabisch, Französisch).
   ========================================================================== */

/* ---------------- GLOBAL STATE ---------------- */
let currentTestIndex = 0;
let currentTest = modelTests[currentTestIndex];
let testData = currentTest.parts;

let activeTeil = 1;
const userAnswers = {};
const flaggedQuestions = new Set();
let reviewFilter = 'all';
const revealedTeils = new Set();
if (typeof window !== 'undefined') {
  window.userAnswers = userAnswers;
  window.flaggedQuestions = flaggedQuestions;
}

/* ---------------- MULTILINGUAL STATE ---------------- */
let passageLang = localStorage.getItem('b1_passage_lang') || 'de'; // 'de' | 'ar' | 'fr'
let questionsLang = localStorage.getItem('b1_questions_lang') || 'de'; // 'de' | 'ar' | 'fr'

/* ---------------- TIMER STATE ---------------- */
let timeLeft = (currentTest.timeTotal || 65) * 60;
let timerInterval = null;
let timerRunning = false;
const teilTimers = {}; // { [partId]: { total, remaining, running, started, expiredNotified } }

/* ---------------- HIGHLIGHTER STATE ---------------- */
let activeHighlightTool = null; // null (disabled by default) | 'yellow' | 'green' | 'blue' | 'eraser'

/* ---------------- LOCALSTORAGE KEYS ---------------- */
const SESSION_STORAGE_KEY = 'b1_osd_exam_session_v1';
const TESTS_ANSWERS_STORAGE_KEY = 'b1_tests_answers_v2';
const PASSED_EXAMS_STORAGE_KEY = 'b1_passed_exams_v2';
const LAST_ACTIVE_TEST_KEY = 'b1_last_active_test_id';
const THEME_STORAGE_KEY = 'b1_exam_theme_pref';

/* ---------------- PERSISTENT MEMORY & PASSED EXAMS ---------------- */
function getPassedExamsStore() {
  try {
    const raw = localStorage.getItem(PASSED_EXAMS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}
window.getPassedExamsStore = getPassedExamsStore;

function recordExamPassed(testId, moduleType, result) {
  try {
    const store = getPassedExamsStore();
    if (!store[testId]) store[testId] = {};
    store[testId][moduleType] = {
      passed: !!result.passed,
      score: result.score,
      totalQuestions: result.totalQuestions,
      points: result.points,
      pct: result.pct,
      date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      timestamp: Date.now()
    };
    localStorage.setItem(PASSED_EXAMS_STORAGE_KEY, JSON.stringify(store));
    if (typeof initTestSelector === 'function') initTestSelector();
    if (typeof window.renderExamList === 'function') window.renderExamList();
  } catch (e) {
    console.warn('[PassedExams] Failed to record:', e);
  }
}
window.recordExamPassed = recordExamPassed;

function getTestsAnswersStore() {
  try {
    const raw = localStorage.getItem(TESTS_ANSWERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function restoreTestMemory(testId) {
  try {
    const store = getTestsAnswersStore();
    let data = store[testId];
    if (!data) {
      const oldRaw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (oldRaw) {
        try {
          const oldData = JSON.parse(oldRaw);
          if (oldData && oldData.testId === testId) data = oldData;
        } catch (err) {}
      }
    }

    Object.keys(userAnswers).forEach(k => delete userAnswers[k]);
    flaggedQuestions.clear();
    revealedTeils.clear();
    sentTeileSnapshots.clear();
    Object.keys(teilTimers).forEach(k => delete teilTimers[k]);

    if (data && data.userAnswers) {
      Object.assign(userAnswers, data.userAnswers);
      if (Array.isArray(data.flagged)) data.flagged.forEach(f => flaggedQuestions.add(f));
      if (Array.isArray(data.revealed)) data.revealed.forEach(r => revealedTeils.add(r));
      if (typeof data.timeLeft === 'number' && data.timeLeft > 0) {
        timeLeft = data.timeLeft;
      } else {
        timeLeft = (currentTest?.timeTotal || 65) * 60;
      }
      if (data.activeTeil && testData?.some(t => t.id === data.activeTeil)) {
        activeTeil = data.activeTeil;
      } else {
        activeTeil = 1;
      }
      if (data.candidateName) {
        const nameInput = document.getElementById('friendName');
        if (nameInput) nameInput.value = data.candidateName;
      }
    } else {
      activeTeil = 1;
      timeLeft = (currentTest?.timeTotal || 65) * 60;
    }
  } catch (e) {
    console.warn('[Memory] Failed to restore test memory:', e);
  }
}

/* ---------------- REUSABLE UI ICONS ---------------- */
const ICON_PIN_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;
const ICON_STAR_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
const ICON_HEADPHONES_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`;

/* ---------------- EMAILJS INTEGRATION ---------------- */
const EMAILJS_SERVICE_ID = "service_553g6eb";
const EMAILJS_TEMPLATE_ID = "template_b1q3byg";
const EMAILJS_PUBLIC_KEY = "vWILUi2Y4Wx1pKGoB";

const sentTeileSnapshots = new Map();
let emailToastTimer = null;

function initEmailService() {
  if (typeof emailjs !== 'undefined') {
    emailjs.init({
      publicKey: EMAILJS_PUBLIC_KEY,
    });
    console.log('[EmailJS] Initialized with Service:', EMAILJS_SERVICE_ID);
  } else {
    console.warn('[EmailJS] SDK not loaded yet.');
  }
}

function showEmailSentToast(msg, isAlert = false) {
  const toast = document.getElementById('emailToast');
  const toastMsg = document.getElementById('emailToastMsg');
  const icon = toast?.querySelector('.email-toast-icon');
  if (!toast || !toastMsg) return;

  toastMsg.textContent = msg;
  if (icon) {
    icon.textContent = isAlert ? '⏰' : '✓';
    icon.style.background = isAlert ? '#ef4444' : '#10b981';
  }
  if (isAlert) {
    toast.style.borderLeftColor = '#ef4444';
  } else {
    toast.style.borderLeftColor = 'var(--success, #10b981)';
  }

  toast.style.display = 'flex';
  void toast.offsetWidth;
  toast.classList.add('show');

  if (emailToastTimer) clearTimeout(emailToastTimer);
  emailToastTimer = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => {
      if (!toast.classList.contains('show')) {
        toast.style.display = 'none';
      }
    }, 300);
  }, isAlert ? 5000 : 3500);
}

function getEnglishTeilTitle(t) {
  if (!t) return 'Exam Section';
  if (t.isHoren || t.id === 6) return 'Listening – Full Module (Parts 1–4)';
  switch (t.id) {
    case 1: return 'Reading – Part 1 (Blog / Text — True/False)';
    case 2: return 'Reading – Part 2 (Press Articles — Multiple Choice)';
    case 3: return 'Reading – Part 3 (Classified Ads — Matching)';
    case 4: return 'Reading – Part 4 (Reader Comments — Yes/No)';
    case 5: return 'Reading – Part 5 (Rules / Instructions — Multiple Choice)';
    default: return t.title || `Part ${t.id}`;
  }
}

function getEnglishListeningSubpartTitle(partNum) {
  switch (Number(partNum)) {
    case 1: return 'Listening – Part 1 (Short Announcements, Q1–10)';
    case 2: return 'Listening – Part 2 (Guided Tour / Presentation, Q11–15)';
    case 3: return 'Listening – Part 3 (Everyday Conversation, Q16–22)';
    case 4: return 'Listening – Part 4 (Radio Discussion, Q23–30)';
    default: return `Listening – Part ${partNum}`;
  }
}

function getEnglishListeningSubpartHeader(partNum) {
  switch (Number(partNum)) {
    case 1: return '── LISTENING PART 1: Short Announcements (Q1–10) ──';
    case 2: return '── LISTENING PART 2: Guided Tour / Presentation (Q11–15) ──';
    case 3: return '── LISTENING PART 3: Everyday Conversation (Q16–22) ──';
    case 4: return '── LISTENING PART 4: Radio Discussion (Q23–30) ──';
    default: return `── LISTENING PART ${partNum} ──`;
  }
}

function formatAnswerDisplayForEmail(q, val, t) {
  if (val === undefined || val === null || val === '') return '— (No answer)';
  if ((q.type === 'mcq' || q.type === 'speaker') && Array.isArray(q.options)) {
    const idx = parseInt(val, 10);
    const letter = ['A', 'B', 'C'][idx] || String(val).toUpperCase();
    const text = q.options[idx] || '';
    return text ? `${letter}) ${text}` : String(val);
  }
  if (q.type === 'tf') {
    return String(val).toLowerCase() === 'richtig' ? 'Richtig (True)' : 'Falsch (False)';
  }
  if (q.type === 'letter') {
    return String(val).toLowerCase() === 'ja' ? 'Ja (Yes — In favor)' : 'Nein (No — Against)';
  }
  if (q.type === 'match') {
    const v = String(val).trim().toUpperCase();
    if (v === '0' || v === 'X') return '0 / X (No matching ad)';
    if (t && Array.isArray(t.adsFormatted)) {
      const ad = t.adsFormatted.find(a => String(a.code).toUpperCase() === v);
      if (ad && ad.html) {
        const headlineMatch = ad.html.match(/<div class="anzeige-headline">([\s\S]*?)<\/div>/i);
        const headline = headlineMatch ? headlineMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';
        if (headline) return `Ad ${v} ("${headline}")`;
      }
    }
    return `Ad ${v}`;
  }
  return String(val).toUpperCase();
}

function formatQuestionPromptForEmail(q, t) {
  if (!q) return '';
  if (q.type === 'letter' && t && Array.isArray(t.letters)) {
    const letterObj = t.letters.find(l => String(l.id) === String(q.id));
    if (letterObj && letterObj.who) {
      return `Reader Comment by ${letterObj.who}`;
    }
  }
  if (q.text) {
    return q.text.replace(/^Kommentar von\s+/i, 'Reader Comment by ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function getEmailEvidenceNote(qId) {
  if (typeof getExplanation !== 'function' || !currentTest) return '';
  const exp = getExplanation(currentTest.id, qId, 'de');
  if (!exp || !exp.quote) return '';
  return exp.quote.replace(/\s+/g, ' ').trim();
}

function formatTeilAnswersSummary(t, qs, meta = {}) {
  const evaluated = qs.map(q => {
    const userVal = userAnswers[q.id];
    const hasAnswered = userVal !== undefined && userVal !== null && userVal !== '';
    const isCorrect = hasAnswered && isMatchOrTfCorrect(userVal, q.answer);
    const displayNum = q.num || q.id;
    return {
      q,
      displayNum,
      hasAnswered,
      isCorrect,
      userDisplay: formatAnswerDisplayForEmail(q, userVal, t),
      correctDisplay: formatAnswerDisplayForEmail(q, q.answer, t),
      promptText: formatQuestionPromptForEmail(q, t),
      evidence: !isCorrect ? getEmailEvidenceNote(q.id) : ''
    };
  });

  const correctCount = evaluated.filter(e => e.isCorrect).length;
  const unansweredCount = evaluated.filter(e => !e.hasAnswered).length;
  const wrongCount = evaluated.length - correctCount - unansweredCount;
  const pct = evaluated.length > 0 ? Math.round((correctCount / evaluated.length) * 100) : 0;
  const passStatus = pct >= 60 ? 'PASSED ✅ (≥ 60%)' : 'NEEDS REVIEW ⚠️ (< 60%)';

  const lines = [];

  lines.push('========================================================');
  lines.push('📊 EXAM SECTION REPORT');
  lines.push('========================================================');
  if (meta.candidateName) lines.push(`Candidate:       ${meta.candidateName}`);
  if (meta.testTitle)     lines.push(`Exam:            ${meta.testTitle}`);
  if (meta.sectionTitle)  lines.push(`Section:         ${meta.sectionTitle}`);
  lines.push(`Score:           ${correctCount} / ${evaluated.length} (${pct}%) — ${passStatus}`);
  lines.push(`Breakdown:       ${correctCount} Correct  |  ${wrongCount} Wrong  |  ${unansweredCount} Unanswered`);
  if (meta.timeLeftStr)   lines.push(`Time Remaining:  ${meta.timeLeftStr}`);
  if (meta.timestampStr)  lines.push(`Submitted At:    ${meta.timestampStr}`);
  lines.push('========================================================');
  lines.push('');

  const issues = evaluated.filter(e => !e.isCorrect);
  if (issues.length === 0) {
    lines.push(`🎉 PERFECT SCORE! All ${evaluated.length} questions were answered correctly.`);
    lines.push('');
  } else {
    lines.push(`⚠️ MISTAKES & UNANSWERED AT A GLANCE (${issues.length} ${issues.length === 1 ? 'Item' : 'Items'})`);
    lines.push('--------------------------------------------------------');
    issues.forEach(item => {
      const badge = item.hasAnswered ? '❌ WRONG' : '⚪ UNANSWERED';
      lines.push(`• Question ${item.displayNum} [${badge}]`);
      if (item.promptText) {
        lines.push(`    Prompt:           ${item.promptText}`);
      }
      lines.push(`    Candidate Answer: ${item.userDisplay}`);
      lines.push(`    Correct Answer:   ${item.correctDisplay}`);
      if (item.evidence) {
        lines.push(`    Text Evidence:    "${item.evidence}"`);
      }
      lines.push('');
    });
  }

  lines.push('========================================================');
  lines.push('📋 FULL QUESTION-BY-QUESTION BREAKDOWN');
  lines.push('========================================================');

  let currentSubpart = null;
  evaluated.forEach(item => {
    if (!meta.isSingleListeningSubpart && (t.isHoren || t.id === 6) && item.q.teilPart && item.q.teilPart !== currentSubpart) {
      currentSubpart = item.q.teilPart;
      lines.push('');
      lines.push(getEnglishListeningSubpartHeader(currentSubpart));
      lines.push('');
    }

    const statusBadge = !item.hasAnswered
      ? '⚪ UNANSWERED'
      : (item.isCorrect ? '✅ CORRECT' : '❌ WRONG');

    lines.push(`[Question ${item.displayNum}] — ${statusBadge}`);
    if (item.promptText) {
      lines.push(`  • Prompt:           ${item.promptText}`);
    }
    lines.push(`  • Candidate Answer: ${item.userDisplay}`);
    if (!item.isCorrect) {
      lines.push(`  • Correct Answer:   ${item.correctDisplay}`);
      if (item.evidence) {
        lines.push(`  • Text Evidence:    "${item.evidence}"`);
      }
    }
    lines.push('');
  });

  return lines.join('\n');
}

function sendTeilResultsEmail(teilId, horenPartNum = null) {
  if (typeof emailjs === 'undefined') {
    console.warn('[EmailJS] Library not available, skipping email send.');
    return;
  }

  const t = testData.find(x => (teilId === 6 && x.isHoren) ? true : x.id === teilId);
  if (!t) return;

  let qs = allQuestionsOf(t);
  if (horenPartNum !== null) {
    qs = qs.filter(q => Number(q.teilPart) === Number(horenPartNum));
  }
  if (!qs || qs.length === 0) return;

  const answersSnapshot = JSON.stringify(qs.map(q => ({ id: q.id, ans: userAnswers[q.id] ?? null })));
  const cacheKey = horenPartNum !== null
    ? `${currentTest.id || currentTestIndex}_horen_part_${horenPartNum}`
    : `${currentTest.id || currentTestIndex}_teil_${teilId}`;

  if (sentTeileSnapshots.get(cacheKey) === answersSnapshot) {
    return;
  }

  let teilCorrect = 0;
  qs.forEach(q => {
    const userVal = userAnswers[q.id];
    if (userVal !== undefined && isMatchOrTfCorrect(userVal, q.answer)) {
      teilCorrect++;
    }
  });

  const pct = Math.round((teilCorrect / qs.length) * 100);
  const passBadge = pct >= 60 ? 'PASSED' : 'NEEDS REVIEW';
  const rawName = document.getElementById('friendName')?.value?.trim();
  const candidateName = rawName || 'Sirin';

  const minutes = Math.floor(timeLeft / 60);
  const seconds = (timeLeft % 60).toString().padStart(2, '0');
  let timeLeftStr = `${minutes}m ${seconds}s remaining`;
  const partTimer = teilTimers[teilId];
  if (partTimer && partTimer.started) {
    const pMin = Math.floor(Math.abs(partTimer.remaining) / 60);
    const pSec = (Math.abs(partTimer.remaining) % 60).toString().padStart(2, '0');
    timeLeftStr += ` (Section timer: ${pMin}m ${pSec}s left)`;
  }

  const now = new Date();
  const timestampStr = `${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  const englishTeilTitle = horenPartNum !== null
    ? getEnglishListeningSubpartTitle(horenPartNum)
    : getEnglishTeilTitle(t);

  const summary = formatTeilAnswersSummary(t, qs, {
    candidateName,
    testTitle: currentTest.title,
    sectionTitle: englishTeilTitle,
    timeLeftStr,
    timestampStr,
    isSingleListeningSubpart: horenPartNum !== null
  });

  const templateParams = {
    candidate_name: candidateName,
    name: candidateName,
    email: 'houssemjouini3@gmail.com',
    test_title: currentTest.title,
    teil_title: englishTeilTitle,
    teil_score: `${teilCorrect} / ${qs.length} (${pct}% — ${passBadge})`,
    time_left: timeLeftStr,
    timestamp: timestampStr,
    answers_summary: summary
  };

  sentTeileSnapshots.set(cacheKey, answersSnapshot);

  const toastLabel = horenPartNum !== null ? `Hören Teil ${horenPartNum}` : t.title;
  emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams)
    .then((response) => {
      console.log(`[EmailJS] Successfully sent results for ${toastLabel} (${response.status}: ${response.text})`);
      showEmailSentToast(`${toastLabel}: Results sent`);
    })
    .catch((error) => {
      console.error(`[EmailJS] Failed to send email for ${toastLabel}:`, error);
      sentTeileSnapshots.delete(cacheKey);
    });
}

function formatModuleExamEmailSummary(moduleType, moduleParts, meta = {}) {
  const isHoren = moduleType === 'horen';
  const moduleLabel = isHoren
    ? '🎧 LISTENING MODULE (Hören — Parts 1–4)'
    : '📖 READING MODULE (Lesen — Parts 1–5)';

  const sectionGroups = [];
  if (isHoren) {
    const horenPart = moduleParts[0];
    const allHorenQs = horenPart ? allQuestionsOf(horenPart) : [];
    for (let p = 1; p <= 4; p++) {
      const pQs = allHorenQs.filter(q => Number(q.teilPart) === p);
      if (pQs.length > 0) {
        sectionGroups.push({
          shortLabel: `Part ${p}`,
          fullTitle: getEnglishListeningSubpartTitle(p),
          partObj: horenPart,
          questions: pQs
        });
      }
    }
  } else {
    moduleParts.forEach(t => {
      sectionGroups.push({
        shortLabel: `Part ${t.id}`,
        fullTitle: getEnglishTeilTitle(t),
        partObj: t,
        questions: allQuestionsOf(t)
      });
    });
  }

  let totalQuestions = 0;
  let totalCorrect = 0;
  let totalUnanswered = 0;
  const allEvaluated = [];

  const sectionStats = sectionGroups.map(group => {
    let secCorrect = 0;
    let secUnanswered = 0;
    const secItems = group.questions.map(q => {
      const userVal = userAnswers[q.id];
      const hasAnswered = userVal !== undefined && userVal !== null && userVal !== '';
      const isCorrect = hasAnswered && isMatchOrTfCorrect(userVal, q.answer);
      if (isCorrect) secCorrect++;
      if (!hasAnswered) secUnanswered++;
      const item = {
        q,
        sectionShort: group.shortLabel,
        sectionTitle: group.fullTitle,
        displayNum: q.num || q.id,
        hasAnswered,
        isCorrect,
        userDisplay: formatAnswerDisplayForEmail(q, userVal, group.partObj),
        correctDisplay: formatAnswerDisplayForEmail(q, q.answer, group.partObj),
        promptText: formatQuestionPromptForEmail(q, group.partObj),
        evidence: !isCorrect ? getEmailEvidenceNote(q.id) : ''
      };
      allEvaluated.push(item);
      return item;
    });

    totalQuestions += group.questions.length;
    totalCorrect += secCorrect;
    totalUnanswered += secUnanswered;

    const secPct = group.questions.length > 0 ? Math.round((secCorrect / group.questions.length) * 100) : 0;
    return {
      ...group,
      secCorrect,
      secTotal: group.questions.length,
      secPct,
      secItems
    };
  });

  const totalWrong = totalQuestions - totalCorrect - totalUnanswered;
  const points = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const passed = points >= 60;
  const officialResult = passed
    ? '✅ PASSED (Minimum required: 60 / 100 Points)'
    : '❌ NOT PASSED (Minimum required: 60 / 100 Points)';

  const lines = [];
  lines.push('╔════════════════════════════════════════════════════════╗');
  lines.push('║       🏆 FINAL MODULE EXAM SCORE REPORT (100 PTS)      ║');
  lines.push('╚════════════════════════════════════════════════════════╝');
  if (meta.candidateName) lines.push(`Candidate:         ${meta.candidateName}`);
  if (meta.testTitle)     lines.push(`Exam:              ${meta.testTitle}`);
  lines.push(`Module:            ${moduleLabel}`);
  lines.push(`Final Exam Score:  ${points} / 100 Points (${points}%)`);
  lines.push(`Official Result:   ${officialResult}`);
  lines.push(`Raw Accuracy:      ${totalCorrect} / ${totalQuestions} Questions Correct`);
  lines.push(`Answer Breakdown:  ${totalCorrect} Correct  |  ${totalWrong} Wrong  |  ${totalUnanswered} Unanswered`);
  if (meta.timeLeftStr)   lines.push(`Time Remaining:    ${meta.timeLeftStr}`);
  if (meta.timestampStr)  lines.push(`Submitted At:      ${meta.timestampStr}`);
  lines.push('');

  lines.push('========================================================');
  lines.push('📈 SCORE BREAKDOWN BY PART');
  lines.push('========================================================');
  sectionStats.forEach(sec => {
    const icon = sec.secPct >= 60 ? '✅' : '⚠️';
    const paddedTitle = sec.fullTitle.padEnd(48, ' ');
    lines.push(`• ${paddedTitle} ${sec.secCorrect}/${sec.secTotal} (${sec.secPct}%) ${icon}`);
  });
  lines.push('--------------------------------------------------------');
  lines.push(`TOTAL MODULE SCORE:                                ${totalCorrect}/${totalQuestions}  →  ${points} / 100 Points`);
  lines.push('');

  const issues = allEvaluated.filter(e => !e.isCorrect);
  if (issues.length === 0) {
    lines.push(`🎉 FLAWLESS EXAM! All ${totalQuestions} questions in this module were answered 100% correctly!`);
    lines.push('');
  } else {
    lines.push('========================================================');
    lines.push(`⚠️ ALL MODULE MISTAKES & UNANSWERED (${issues.length} ${issues.length === 1 ? 'Item' : 'Items'})`);
    lines.push('========================================================');
    issues.forEach(item => {
      const badge = item.hasAnswered ? '❌ WRONG' : '⚪ UNANSWERED';
      lines.push(`• [${item.sectionShort} · Question ${item.displayNum}] — ${badge}`);
      if (item.promptText) {
        lines.push(`    Prompt:           ${item.promptText}`);
      }
      lines.push(`    Candidate Answer: ${item.userDisplay}`);
      lines.push(`    Correct Answer:   ${item.correctDisplay}`);
      if (item.evidence) {
        lines.push(`    Text Evidence:    "${item.evidence}"`);
      }
      lines.push('');
    });
  }

  lines.push('========================================================');
  lines.push('📋 COMPLETE EXAM TRANSCRIPT (ALL QUESTIONS BY PART)');
  lines.push('========================================================');

  sectionStats.forEach(sec => {
    lines.push('');
    lines.push(`── ${sec.fullTitle.toUpperCase()} [Score: ${sec.secCorrect}/${sec.secTotal} · ${sec.secPct}%] ──`);
    lines.push('');
    sec.secItems.forEach(item => {
      const statusBadge = !item.hasAnswered
        ? '⚪ UNANSWERED'
        : (item.isCorrect ? '✅ CORRECT' : '❌ WRONG');
      lines.push(`[Question ${item.displayNum}] — ${statusBadge}`);
      if (item.promptText) {
        lines.push(`  • Prompt:           ${item.promptText}`);
      }
      lines.push(`  • Candidate Answer: ${item.userDisplay}`);
      if (!item.isCorrect) {
        lines.push(`  • Correct Answer:   ${item.correctDisplay}`);
        if (item.evidence) {
          lines.push(`  • Text Evidence:    "${item.evidence}"`);
        }
      }
      lines.push('');
    });
  });

  return lines.join('\n');
}

function sendModuleResultsEmail(moduleType) {
  if (typeof emailjs === 'undefined') {
    console.warn('[EmailJS] Library not available, skipping module email send.');
    return;
  }

  const isHoren = moduleType === 'horen';
  const moduleParts = testData.filter(t => isHoren ? (t.isHoren || t.id === 6) : (!t.isHoren && t.id !== 6));
  if (!moduleParts || moduleParts.length === 0) return;

  const allQs = [];
  moduleParts.forEach(t => {
    allQs.push(...allQuestionsOf(t));
  });
  if (allQs.length === 0) return;

  const answersSnapshot = JSON.stringify(allQs.map(q => ({ id: q.id, ans: userAnswers[q.id] ?? null })));
  const cacheKey = `${currentTest.id || currentTestIndex}_full_module_${moduleType}`;
  if (sentTeileSnapshots.get(cacheKey) === answersSnapshot) {
    return;
  }

  let totalCorrect = 0;
  allQs.forEach(q => {
    if (isMatchOrTfCorrect(userAnswers[q.id], q.answer)) {
      totalCorrect++;
    }
  });

  const points = Math.round((totalCorrect / allQs.length) * 100);
  const passed = points >= 60;
  const passBadge = passed ? 'PASSED ✅' : 'NOT PASSED ❌';
  const rawName = document.getElementById('friendName')?.value?.trim();
  const candidateName = rawName || 'Sirin';

  const minutes = Math.floor(timeLeft / 60);
  const seconds = (timeLeft % 60).toString().padStart(2, '0');
  const timeLeftStr = `${minutes}m ${seconds}s remaining`;

  const now = new Date();
  const timestampStr = `${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;

  const moduleTitle = isHoren
    ? '🏆 FULL EXAM SCORE: Listening Module (100 Points)'
    : '🏆 FULL EXAM SCORE: Reading Module (100 Points)';

  const summary = formatModuleExamEmailSummary(moduleType, moduleParts, {
    candidateName,
    testTitle: currentTest.title,
    timeLeftStr,
    timestampStr
  });

  const templateParams = {
    candidate_name: candidateName,
    name: candidateName,
    email: 'houssemjouini3@gmail.com',
    test_title: currentTest.title,
    teil_title: moduleTitle,
    teil_score: `${points} / 100 Points (${totalCorrect}/${allQs.length} correct — ${passBadge})`,
    time_left: timeLeftStr,
    timestamp: timestampStr,
    answers_summary: summary
  };

  sentTeileSnapshots.set(cacheKey, answersSnapshot);

  const label = isHoren ? 'Listening Module (100 Pts)' : 'Reading Module (100 Pts)';
  emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams)
    .then((response) => {
      console.log(`[EmailJS] Successfully sent full module score for ${label} (${response.status}: ${response.text})`);
      showEmailSentToast(`${label}: Full Exam Score sent`);
    })
    .catch((error) => {
      console.error(`[EmailJS] Failed to send full module score for ${label}:`, error);
      sentTeileSnapshots.delete(cacheKey);
    });
}

/* ---------------- TRANSLATION HELPERS ---------------- */
function getTrPart(testId, partId, lang) {
  if (lang === 'de' || typeof translationsData === 'undefined') return null;
  return translationsData?.[testId]?.parts?.[String(partId)] || null;
}

function resolveTrBody(trArt, lang, defaultBody) {
  const b = trArt ? (trArt.body || trArt.paragraphs) : null;
  if (!b) return defaultBody;
  if (Array.isArray(b)) {
    return b.map(item => (typeof item === 'object' && item !== null ? (item[lang] || item.text?.[lang] || '') : item));
  }
  return b[lang] || defaultBody;
}

function resolveTrOptions(trQ, lang, defaultOptions) {
  if (!trQ || !trQ.options) return defaultOptions;
  if (Array.isArray(trQ.options)) {
    return trQ.options.map(item => (typeof item === 'object' && item !== null ? (item[lang] || item.text?.[lang] || '') : item));
  }
  return trQ.options[lang] || defaultOptions;
}

function renderLangSwitcherHtml(target, currentLang) {
  return `
    <div class="lang-switch-group" data-target="${target}">
      <button class="lang-btn ${currentLang === 'de' ? 'active' : ''}" data-lang="de" title="Deutsch (LTR)">🇩🇪 DE</button>
      <button class="lang-btn ${currentLang === 'fr' ? 'active' : ''}" data-lang="fr" title="Français (LTR)">🇫🇷 FR</button>
      <button class="lang-btn ${currentLang === 'ar' ? 'active' : ''}" data-lang="ar" title="العربية (RTL)">🇸🇦 AR</button>
    </div>
  `;
}

/* ---------------- SHORT TEST NAME HELPER (FOR MOBILE) ---------------- */
function getShortTestName(t, idx) {
  if (!t) return `Test ${(idx !== undefined ? idx + 1 : 1)}`;
  const title = t.title || '';
  const match = title.match(/(?:Modelltest|Modellsatz|Prüfung|Test|Satz)\s*(\d+)/i)
    || (t.id || '').match(/(\d+)/);
  if (match && match[1]) {
    return `Test ${match[1]}`;
  }
  const letterMatch = title.match(/Set\s*([A-Za-z])/i);
  if (letterMatch && letterMatch[1]) {
    return `Test ${letterMatch[1].toUpperCase()}`;
  }
  return `Test ${(idx !== undefined ? idx + 1 : 1)}`;
}

/* ---------------- INITIALIZE TEST SELECTOR ---------------- */
function initTestSelector() {
  const select = document.getElementById('modelTestSelect');
  if (!select) return;
  
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
  const passedStore = getPassedExamsStore();

  select.innerHTML = '';
  modelTests.forEach((t, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    const testPassed = passedStore[t.id];
    let passBadge = '';
    if (testPassed) {
      if (testPassed.lesen?.passed && testPassed.horen?.passed) {
        passBadge = ' ✓✓';
      } else if (testPassed.lesen?.passed || testPassed.horen?.passed) {
        passBadge = ' ✓';
      }
    }

    if (isMobile) {
      opt.textContent = `${getShortTestName(t, idx)}${passBadge}`;
    } else {
      let detailSuffix = '';
      if (testPassed) {
        const parts = [];
        if (testPassed.lesen) parts.push(`L: ${testPassed.lesen.points}/100 P. ${testPassed.lesen.passed ? '✓' : ''}`);
        if (testPassed.horen) parts.push(`H: ${testPassed.horen.points}/100 P. ${testPassed.horen.passed ? '✓' : ''}`);
        if (parts.length > 0) detailSuffix = ` · [${parts.join(' | ')}]`;
      }
      opt.textContent = `${t.title}${detailSuffix}`;
    }
    opt.title = t.title;
    if (idx === currentTestIndex) opt.selected = true;
    select.appendChild(opt);
  });

  select.onchange = (e) => {
    const newIdx = parseInt(e.target.value, 10);
    if (newIdx !== currentTestIndex) {
      saveSession();
      loadModelTest(newIdx);
    }
  };

  if (typeof window !== 'undefined' && !window._testSelectorResizeBound) {
    window._testSelectorResizeBound = true;
    let wasMobile = isMobile;
    window.addEventListener('resize', () => {
      const nowMobile = window.innerWidth <= 768;
      if (nowMobile !== wasMobile) {
        wasMobile = nowMobile;
        initTestSelector();
      }
    });
  }
}
window.initTestSelector = initTestSelector;

/* ---------------- LOAD / SWITCH MODEL TEST ---------------- */
function loadModelTest(index) {
  if (currentTest && Object.keys(userAnswers).length > 0) {
    saveSession();
  }

  if (typeof index === 'string') {
    const foundIdx = modelTests.findIndex(m => m.id === index);
    if (foundIdx !== -1) {
      index = foundIdx;
    } else {
      const parsed = parseInt(index, 10);
      index = !isNaN(parsed) ? parsed : 0;
    }
  }
  if (typeof index !== 'number' || isNaN(index) || index < 0 || index >= modelTests.length) {
    index = 0;
  }

  currentTestIndex = index;
  currentTest = modelTests[currentTestIndex];
  testData = currentTest.parts;

  // Defensively ensure Hören questions have teilPart and textNum populated
  const hPart = testData?.find(x => x.isHoren || x.id === 6);
  if (hPart && Array.isArray(hPart.questions)) {
    hPart.questions.forEach((q, idx) => {
      const num = (q.num !== undefined && !isNaN(Number(q.num)))
        ? Number(q.num)
        : (parseInt(String(q.num || q.id).replace(/\D/g, ''), 10) || (idx + 1));
      if (!q.teilPart) {
        if (num <= 10) q.teilPart = 1;
        else if (num <= 15) q.teilPart = 2;
        else if (num <= 22) q.teilPart = 3;
        else q.teilPart = 4;
      }
      if (q.teilPart === 1 && !q.textNum) {
        q.textNum = Math.ceil(num / 2);
      }
    });
  }

  restoreTestMemory(currentTest.id);

  const selEl = document.getElementById('modelTestSelect');
  if (selEl && selEl.value !== String(currentTestIndex)) {
    selEl.value = currentTestIndex;
  }

  timerRunning = false;
  const timerIcon = document.getElementById('timerIcon');
  if (timerIcon) {
    timerIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
  }
  updateTimerDisplay();

  const brandBadge = document.getElementById('brandBadge');
  const brandTitle = document.getElementById('brandTitle');
  const brandSub = document.getElementById('brandSub');
  
  if (brandBadge) brandBadge.textContent = 'B1';
  if (brandTitle) brandTitle.textContent = currentTest.examTitle || 'Goethe / ÖSD B1 Prüfungssimulation';
  if (brandSub) brandSub.textContent = currentTest.examSub || `Modul Lesen · 5 Teile · ${currentTest.timeTotal || 65} Minuten`;

  document.getElementById('resultsScreen').style.display = 'none';
  document.getElementById('tabsWrapper').style.display = 'block';
  document.getElementById('testAreaContainer').style.display = 'block';
  document.getElementById('footerBar').style.display = 'block';
  document.getElementById('candidateBanner').style.display = 'flex';

  renderCurrentTeil();
  startTimer();
  saveSession();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------------- TIMER FUNCTIONS ---------------- */
function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (timerRunning && timeLeft > 0) {
      timeLeft--;
      updateTimerDisplay();
      if (timeLeft % 10 === 0) saveSession();
    }
    updateTeilTimersTick();
  }, 1000);
}

function updateTimerDisplay() {
  const m = Math.floor(timeLeft / 60);
  const s = timeLeft % 60;
  const timerDisplay = document.getElementById('timerDisplay');
  const timerBox = document.getElementById('timerBox');
  if (timerDisplay) {
    timerDisplay.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (timerBox) {
    if (timeLeft <= 300) {
      timerBox.classList.add('warning');
    } else {
      timerBox.classList.remove('warning');
    }
  }
}

const timerToggleBtn = document.getElementById('timerToggle');
if (timerToggleBtn) {
  timerToggleBtn.addEventListener('click', () => {
    timerRunning = !timerRunning;
    const icon = document.getElementById('timerIcon');
    if (timerRunning) {
      icon.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
    } else {
      icon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
    }
    updateActiveTeilTimerDom();
  });
}

const timerResetBtn = document.getElementById('timerReset');
if (timerResetBtn) {
  timerResetBtn.addEventListener('click', () => {
    timerRunning = false;
    timeLeft = (currentTest?.timeTotal || 65) * 60;
    const icon = document.getElementById('timerIcon');
    if (icon) {
      icon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
    }
    updateTimerDisplay();
    updateActiveTeilTimerDom();
    saveSession();
  });
}

/* ---------------- TEIL-SPECIFIC COUNTDOWN TIMER ---------------- */
function getTeilTimerState(teilId, defaultMinutes) {
  if (!teilTimers[teilId]) {
    teilTimers[teilId] = {
      total: (defaultMinutes || 10) * 60,
      remaining: (defaultMinutes || 10) * 60,
      running: false,
      started: false,
      expiredNotified: false
    };
  }
  return teilTimers[teilId];
}

function toggleTeilTimer(teilId, defaultMinutes) {
  const timer = getTeilTimerState(teilId, defaultMinutes);
  if (!timer.started) {
    timer.started = true;
    timer.running = true;
  } else if (timer.remaining <= 0) {
    timer.remaining = timer.total;
    timer.running = true;
    timer.expiredNotified = false;
  } else {
    timer.running = !timer.running;
  }

  updateActiveTeilTimerDom();
  saveSession();
}

function resetTeilTimer(teilId, defaultMinutes) {
  const timer = getTeilTimerState(teilId, defaultMinutes);
  timer.started = false;
  timer.running = false;
  timer.remaining = timer.total;
  timer.expiredNotified = false;
  updateActiveTeilTimerDom();
  saveSession();
}

function updateTeilTimersTick() {
  if (!timerRunning) return;

  let anyTicked = false;
  Object.keys(teilTimers).forEach(idStr => {
    const id = parseInt(idStr, 10);
    const tTimer = teilTimers[id];
    if (tTimer && tTimer.running) {
      anyTicked = true;
      if (tTimer.remaining > 0) {
        tTimer.remaining--;
        if (tTimer.remaining === 0 && !tTimer.expiredNotified) {
          tTimer.expiredNotified = true;
          handleTeilTimerExpired(id);
        }
      }
    }
  });

  if (anyTicked || isTeilTimerActiveOnScreen()) {
    updateActiveTeilTimerDom();
  }
}

function isTeilTimerActiveOnScreen() {
  const timer = teilTimers[activeTeil];
  return Boolean(timer && timer.started);
}

function playTimerChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(784, now);
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1046.5, now + 0.2);
    gain2.gain.setValueAtTime(0.28, now + 0.2);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.2);
    osc2.stop(now + 0.7);
  } catch (e) {}
}

function handleTeilTimerExpired(teilId) {
  playTimerChime();
  const t = testData.find(x => x.id === teilId);
  const title = t ? t.title : `Teil ${teilId}`;
  const time = t ? t.time : 10;

  const activeLang = activeTeil === 4 ? questionsLang : passageLang;
  let msg;
  if (activeLang === 'ar') {
    msg = `⏰ انتهى الوقت الموصى به لـ ${title} (${time} دقيقة)!`;
  } else if (activeLang === 'fr') {
    msg = `⏰ Le temps recommandé pour ${title} (${time} min.) est écoulé !`;
  } else {
    msg = `⏰ Die empfohlene Zeit für ${title} (${time} Min.) ist abgelaufen!`;
  }
  showEmailSentToast(msg, true);
}

function renderTeilTimerBadgeHtml(t, lang) {
  const timer = getTeilTimerState(t.id, t.time);
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  let timeUnit = isAr ? 'دقيقة' : (isFr ? 'min.' : 'Min.');
  let timeStr = `${t.time} ${timeUnit} ▶`;
  let btnClass = 'panel-meta-badge teil-timer-btn';
  let titleTooltip = isAr ? 'انقر لبدء مؤقت هذا الجزء' : (isFr ? 'Cliquer pour démarrer le minuteur de cette partie' : 'Klicken, um den Teil-Timer zu starten');
  let iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;

  if (timer.started) {
    const mins = Math.floor(Math.abs(timer.remaining) / 60);
    const secs = Math.abs(timer.remaining) % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    if (timer.remaining <= 0) {
      btnClass += ' expired';
      const expiredText = isAr ? 'انتهى الوقت!' : (isFr ? 'Temps écoulé !' : 'Zeit um!');
      timeStr = `00:00 (${expiredText})`;
      titleTooltip = isAr ? 'انتهى الوقت الموصى به لهذا الجزء' : (isFr ? 'Temps recommandé écoulé' : 'Empfohlene Zeit für diesen Teil ist abgelaufen');
      iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    } else if (timer.running && timerRunning) {
      btnClass += ' running';
      timeStr = formatted;
      titleTooltip = isAr ? 'قيد التشغيل · انقر للإيقاف المؤقت' : (isFr ? 'En cours · Cliquer pour mettre en pause' : 'Timer läuft · Klicken zum Pausieren');
      iconSvg = `<svg class="spin-slow" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    } else {
      btnClass += ' paused';
      const pausedText = isAr ? 'مؤقت' : (isFr ? 'Pause' : 'Pause');
      timeStr = `${formatted} (${pausedText})`;
      titleTooltip = isAr ? 'متوقف مؤقتاً · انقر للمتابعة' : (isFr ? 'En pause · Cliquer pour reprendre' : 'Pausiert · Klicken zum Fortsetzen');
      iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="10" y1="15" x2="10" y2="9"/><line x1="14" y1="15" x2="14" y2="9"/></svg>`;
    }
  }

  const resetBtnHtml = timer.started ? `
    <span class="teil-timer-reset" onclick="event.stopPropagation(); resetTeilTimer(${t.id}, ${t.time});" title="${isAr ? 'إعادة ضبط' : (isFr ? 'Réinitialiser' : 'Zurücksetzen')}">
      ↺
    </span>
  ` : '';

  return `
    <button type="button" class="${btnClass}" id="teilTimerBtn" onclick="toggleTeilTimer(${t.id}, ${t.time})" title="${titleTooltip}">
      ${iconSvg}
      <span class="teil-timer-text">${timeStr}</span>
      ${resetBtnHtml}
    </button>
  `;
}

function updateActiveTeilTimerDom() {
  const btn = document.getElementById('teilTimerBtn');
  if (!btn) return;
  const t = testData.find(x => x.id === activeTeil);
  if (!t) return;
  const lang = activeTeil === 4 ? questionsLang : passageLang;

  const timer = getTeilTimerState(t.id, t.time);
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  let timeUnit = isAr ? 'دقيقة' : (isFr ? 'min.' : 'Min.');
  let timeStr = `${t.time} ${timeUnit} ▶`;
  let titleTooltip = isAr ? 'انقر لبدء مؤقت هذا الجزء' : (isFr ? 'Cliquer pour démarrer le minuteur de cette partie' : 'Klicken, um den Teil-Timer zu starten');
  let iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;

  btn.className = 'panel-meta-badge teil-timer-btn';

  if (timer.started) {
    const mins = Math.floor(Math.abs(timer.remaining) / 60);
    const secs = Math.abs(timer.remaining) % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    if (timer.remaining <= 0) {
      btn.classList.add('expired');
      const expiredText = isAr ? 'انتهى الوقت!' : (isFr ? 'Temps écoulé !' : 'Zeit um!');
      timeStr = `00:00 (${expiredText})`;
      titleTooltip = isAr ? 'انتهى الوقت الموصى به لهذا الجزء' : (isFr ? 'Temps recommandé écoulé' : 'Empfohlene Zeit für diesen Teil ist abgelaufen');
      iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    } else if (timer.running && timerRunning) {
      btn.classList.add('running');
      timeStr = formatted;
      titleTooltip = isAr ? 'قيد التشغيل · انقر للإيقاف المؤقت' : (isFr ? 'En cours · Cliquer pour mettre en pause' : 'Timer läuft · Klicken zum Pausieren');
      iconSvg = `<svg class="spin-slow" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    } else {
      btn.classList.add('paused');
      const pausedText = isAr ? 'مؤقت' : (isFr ? 'Pause' : 'Pause');
      timeStr = `${formatted} (${pausedText})`;
      titleTooltip = isAr ? 'متوقف مؤقتاً · انقر للمتابعة' : (isFr ? 'En pause · Cliquer pour reprendre' : 'Pausiert · Klicken zum Fortsetzen');
      iconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="10" y1="15" x2="10" y2="9"/><line x1="14" y1="15" x2="14" y2="9"/></svg>`;
    }
  }

  const resetBtnHtml = timer.started ? `
    <span class="teil-timer-reset" onclick="event.stopPropagation(); resetTeilTimer(${t.id}, ${t.time});" title="${isAr ? 'إعادة ضبط' : (isFr ? 'Réinitialiser' : 'Zurücksetzen')}">
      ↺
    </span>
  ` : '';

  btn.setAttribute('title', titleTooltip);
  btn.innerHTML = `${iconSvg}<span class="teil-timer-text">${timeStr}</span>${resetBtnHtml}`;
}

/* ---------------- THEME CYCLING (LIGHT -> SEPIA -> DARK) ---------------- */
function initTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme);

  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      let next = 'light';
      if (cur === 'light') next = 'sepia';
      else if (cur === 'sepia') next = 'dark';
      else next = 'light';
      applyTheme(next);
      localStorage.setItem(THEME_STORAGE_KEY, next);
    });
  }
}

function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
  updateThemeIcon(theme);
}

function updateThemeIcon(theme) {
  const icon = document.getElementById('themeIcon');
  const btn = document.getElementById('themeToggle');
  if (!icon) return;

  if (theme === 'sepia') {
    icon.innerHTML = '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>';
    if (btn) btn.title = 'Farbschema: Sepia / Warmes Papier (Klicken für Dunkelmodus)';
  } else if (theme === 'dark') {
    icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    if (btn) btn.title = 'Farbschema: Dunkel (Klicken für Hellmodus)';
  } else {
    icon.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
    if (btn) btn.title = 'Farbschema: Hell (Klicken für Sepia / Warmes Papier)';
  }
}

/* ---------------- FULLSCREEN TOGGLE ---------------- */
function initFullscreen() {
  const fsBtn = document.getElementById('fullscreenToggle');
  if (!fsBtn) return;

  fsBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      fsBtn.classList.add('active');
      fsBtn.title = 'Vollbild beenden';
    } else {
      fsBtn.classList.remove('active');
      fsBtn.title = 'Vollbildmodus an/aus';
    }
  });
}

/* ---------------- FONT SIZE CONTROLS ---------------- */
function initFontSizeControls() {
  document.querySelectorAll('.font-size-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.font-size-btn').forEach(b => b.classList.remove('active'));
      const target = e.currentTarget;
      target.classList.add('active');
      document.documentElement.style.setProperty('--text-size', target.dataset.size);
      localStorage.setItem('b1_exam_font_size', target.dataset.size);
    });
  });

  const savedSize = localStorage.getItem('b1_exam_font_size');
  if (savedSize) {
    document.documentElement.style.setProperty('--text-size', savedSize);
    document.querySelectorAll('.font-size-btn').forEach(b => {
      if (b.dataset.size === savedSize) b.classList.add('active');
      else b.classList.remove('active');
    });
  }
}

/* ---------------- TEXT HIGHLIGHTER ENGINE ---------------- */
function initHighlighter() {
  document.querySelectorAll('.hl-tool-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget;
      const tool = target.dataset.tool;

      if (activeHighlightTool === tool) {
        activeHighlightTool = null;
        target.classList.remove('active');
        return;
      }

      document.querySelectorAll('.hl-tool-btn').forEach(b => b.classList.remove('active'));
      target.classList.add('active');
      activeHighlightTool = tool;
    });
  });

  const clearBtn = document.getElementById('clearTeilHighlights');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const passagePanel = document.getElementById('passagePanel');
      if (!passagePanel) return;
      const marks = passagePanel.querySelectorAll('mark.hl-yellow, mark.hl-green, mark.hl-blue, .hl-yellow, .hl-green, .hl-blue');
      if (marks.length === 0) return;
      if (confirm('Möchten Sie alle Textmarkierungen in diesem Lesetext entfernen?')) {
        marks.forEach(m => {
          const parent = m.parentNode;
          while (m.firstChild) parent.insertBefore(m.firstChild, m);
          parent.removeChild(m);
        });
      }
    });
  }

  document.addEventListener('mouseup', handlePassageSelection);
}

function handlePassageSelection() {
  if (!activeHighlightTool) return;

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

  const passagePanel = document.getElementById('passagePanel');
  if (!passagePanel) return;

  const range = selection.getRangeAt(0);
  if (!passagePanel.contains(range.commonAncestorContainer)) return;

  const selectedText = selection.toString().trim();
  if (!selectedText) return;

  if (activeHighlightTool === 'eraser') {
    const marks = passagePanel.querySelectorAll('mark.hl-yellow, mark.hl-green, mark.hl-blue');
    marks.forEach(m => {
      if (selection.containsNode(m, true)) {
        const parent = m.parentNode;
        while (m.firstChild) parent.insertBefore(m.firstChild, m);
        parent.removeChild(m);
      }
    });
    selection.removeAllRanges();
    return;
  }

  try {
    const mark = document.createElement('mark');
    mark.className = `hl-${activeHighlightTool}`;
    mark.title = 'Klicken zum Ändern oder Radieren';
    mark.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (activeHighlightTool === 'eraser') {
        const parent = mark.parentNode;
        while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
        parent.removeChild(mark);
      } else if (activeHighlightTool) {
        mark.className = `hl-${activeHighlightTool}`;
      }
    });
    range.surroundContents(mark);
    selection.removeAllRanges();
  } catch (err) {}
}

/* ---------------- HELPER QUESTION ACCESSORS ---------------- */
function allQuestionsOf(t) {
  let qs = [];
  if (t.questions) qs = qs.concat(t.questions);
  if (t.questions2) qs = qs.concat(t.questions2);
  if (t.letters) qs = qs.concat(t.letters.map(l => ({ id: l.id, type: 'letter', kind: 'letter', text: l.who ? `Kommentar von ${l.who}` : (l.text || ''), answer: l.answer })));
  return qs;
}

function getTotalQuestionsCount() {
  return testData.reduce((acc, t) => acc + allQuestionsOf(t).length, 0);
}

/* ---------------- TABS RENDERING ---------------- */
function renderTabs() {
  const tabsContainer = document.getElementById('tabs');
  if (!tabsContainer) return;
  tabsContainer.innerHTML = '';

  testData.forEach(t => {
    const qs = allQuestionsOf(t);
    const answeredCount = qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
    const isCompleted = answeredCount === qs.length;

    let tabLabel = t.title || `Teil ${t.id}`;
    if (t.isHoren || t.id === 6) {
      tabLabel = 'Hören';
    } else if (tabLabel.includes(':')) {
      tabLabel = tabLabel.split(':')[0].trim();
    } else if (tabLabel.includes('—')) {
      tabLabel = tabLabel.split('—')[0].trim();
    }

    const btn = document.createElement('button');
    btn.className = `tab-btn ${t.id === activeTeil ? 'active' : ''} ${isCompleted ? 'completed' : ''}`;
    btn.innerHTML = `
      <span>${tabLabel}</span>
      <span class="tab-badge">${answeredCount}/${qs.length}</span>
    `;
    btn.onclick = () => {
      activeTeil = t.id;
      renderCurrentTeil();
      saveSession();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    tabsContainer.appendChild(btn);
  });
}

/* ---------------- RENDER READING PASSAGE (LEFT PANEL) ---------------- */
function renderPassage(t) {
  const passagePanel = document.getElementById('passagePanel');
  if (!passagePanel) return;

  const trPart = getTrPart(currentTest.id, t.id, passageLang);
  const isAr = passageLang === 'ar';

  if (isAr) {
    passagePanel.classList.add('lang-ar');
    passagePanel.setAttribute('dir', 'rtl');
    passagePanel.setAttribute('lang', 'ar');
  } else {
    passagePanel.classList.remove('lang-ar');
    passagePanel.setAttribute('dir', 'ltr');
    passagePanel.setAttribute('lang', passageLang);
  }

  const textLabel = isAr ? 'النص' : (passageLang === 'fr' ? 'Texte' : 'Text');
  const instructionsText = trPart?.instructions?.[passageLang] || t.instructions;

  let html = `
    <div class="panel-header">
      <div class="panel-title-wrap">
        <div class="panel-title">${t.title} — ${textLabel}</div>
        ${renderLangSwitcherHtml('passage', passageLang)}
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <button type="button" class="btn-focus-reader" onclick="openFocusReaderModal()" title="${isAr ? 'فتح نمط القراءة المكبر والمريح' : (passageLang === 'fr' ? 'Agrandir le texte en mode lecture focus' : 'Text vergrößert im Lesemodus anzeigen')}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
          <span>${isAr ? '📖 نمط القراءة' : (passageLang === 'fr' ? '📖 Mode Lecture' : '📖 Lesemodus')}</span>
        </button>
        ${renderTeilTimerBadgeHtml(t, passageLang)}
      </div>
    </div>
    <div class="instruction-box">${instructionsText}</div>
    ${(window.B1TrapsTrainer && typeof window.B1TrapsTrainer.getStrategyBannerHtml === 'function') ? window.B1TrapsTrainer.getStrategyBannerHtml(t.id) : ''}
  `;

  const articlesList = t.articles || (t.article ? [t.article] : null);
  if (articlesList) {
    articlesList.forEach((a, aIdx) => {
      const trArt = (trPart?.articles?.[aIdx]) || (aIdx === 0 ? trPart?.article : null);
      const heading = trArt?.heading?.[passageLang] || trArt?.title?.[passageLang] || a.heading || a.title;
      const sub = trArt?.sub?.[passageLang] || trArt?.subtitle?.[passageLang] || a.sub || a.subtitle;
      const meta = trArt?.meta?.[passageLang] || a.meta;
      const bodyParas = resolveTrBody(trArt, passageLang, a.body || a.paragraphs);
      const signature = trArt?.signature?.[passageLang] || a.signature;
      const source = trArt?.source?.[passageLang] || a.source;

      html += `<div class="reading-text">`;
      if (meta) html += `<div class="article-meta-date">${meta}</div>`;
      if (heading) html += `<h3>${heading}</h3>`;
      if (sub) html += `<div class="article-sub">${sub}</div>`;

      if (Array.isArray(bodyParas)) {
        bodyParas.forEach(p => html += `<p>${p}</p>`);
      }

      if (Array.isArray(a.sections)) {
        a.sections.forEach((sec, sIdx) => {
          const trSec = trArt?.sections?.[sIdx];
          const secTitle = trSec?.title?.[passageLang] || trSec?.heading?.[passageLang] || sec.title || sec.heading;
          const secItems = trSec?.items?.[passageLang] || sec.items;
          const secText = trSec?.text?.[passageLang] || sec.text;
          const secParas = trSec?.paragraphs?.[passageLang] || trSec?.body?.[passageLang] || sec.paragraphs || sec.body;

          html += `<div style="margin-top:16px; margin-bottom:12px; padding:12px 16px; background:var(--bg-card-subtle); border:1px solid var(--border); border-radius:var(--radius-md);">`;
          if (secTitle) html += `<h4 style="font-family:var(--font-sans); font-size:15px; font-weight:800; color:var(--text-main); margin-bottom:8px;">${secTitle}</h4>`;
          if (secText) html += `<p style="line-height:1.65; font-size:14.5px; color:var(--text-main); margin-bottom:6px;">${secText}</p>`;
          if (Array.isArray(secParas)) {
            secParas.forEach(p => html += `<p style="line-height:1.65; font-size:14.5px; color:var(--text-main); margin-bottom:6px;">${p}</p>`);
          }
          if (secItems) {
            html += `<ul style="line-height:1.65; font-size:14.5px; color:var(--text-main); padding-left:18px;">`;
            secItems.forEach(it => html += `<li style="margin-bottom:5px;">${it}</li>`);
            html += `</ul>`;
          }
          html += `</div>`;
        });
      }

      if (signature) html += `<p style="font-weight:700; margin-top:14px; color:var(--text-main);">${signature}</p>`;
      if (a.footerNote) html += `<div style="font-size:12px; color:var(--text-muted); margin-top:8px;">${a.footerNote}</div>`;
      if (source) html += `<div class="article-source">${source}</div>`;
      html += `</div>`;
    });
  }

  if (t.adsFormatted) {
    const assignedMap = getTeil3Assignments(t);
    const assignedLabel = isAr ? 'في رقم' : (passageLang === 'fr' ? 'Dans n°' : 'In Nr.');

    html += `<div class="anzeigen-board">`;
    t.adsFormatted.forEach((ad, adIdx) => {
      const code = ad.code || ad.id || String.fromCharCode(65 + adIdx);
      const assignedQid = assignedMap[code];
      const isAssigned = !!assignedQid;
      const trAd = trPart?.ads?.[code];
      let trAdText = '';
      if (trAd) {
        if (typeof trAd === 'string') {
          trAdText = trAd;
        } else if (trAd[passageLang]) {
          trAdText = trAd[passageLang];
        } else if (trAd.text && trAd.text[passageLang]) {
          const tHead = trAd.title && trAd.title[passageLang] ? `<strong>${trAd.title[passageLang]}</strong><br>` : '';
          trAdText = tHead + trAd.text[passageLang];
        }
      }

      let adContent = ad.html;
      if (!adContent) {
        const titleHtml = ad.title ? `<div class="anzeige-headline">${ad.title}</div>` : '';
        const textHtml = ad.text ? `<div style="font-size:13.5px; line-height:1.5; margin-top:8px;">${String(ad.text).replace(/\n/g, '<br>')}</div>` : '';
        adContent = titleHtml + textHtml;
      }
      if (trAdText) {
        adContent = `<div class="anzeige-headline" style="font-size:14.5px; font-weight:800; margin-bottom:6px;">${isAr ? `إعلان ${code}` : `Annonce ${code}`}</div><div style="font-size:13.5px; line-height:1.55;">${trAdText}</div>`;
      }

      const tagPos = ad.tagPos || (adIdx % 2 === 0 ? 'left' : 'right');
      const hasPin = ad.hasPin !== undefined ? ad.hasPin : true;
      const cardClass = ad.cardClass || `anzeige-style-${code.toLowerCase()}`;

      html += `
        <div class="anzeige-wrapper ${tagPos === 'left' ? 'tag-left' : 'tag-right'} ${isAssigned ? 'anzeige-assigned' : ''}" id="anzeige-card-${code}">
          <div class="anzeige-letter-tag">${code}</div>
          ${hasPin ? '<div class="pushpin"></div>' : ''}
          ${isAssigned ? `<div class="anzeige-assigned-badge"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg> ${assignedLabel} ${assignedQid}</div>` : ''}
          <div class="anzeige-item ${cardClass}">
            ${adContent}
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  if (t.articles2) {
    const instr2 = trPart?.instructions2?.[passageLang] || t.instructions2;
    if (instr2) {
      html += `<div class="instruction-box" style="margin-top:28px;">${instr2}</div>`;
    }
    t.articles2.forEach((a, aIdx) => {
      const trArt2 = trPart?.articles2?.[aIdx];
      const heading = trArt2?.heading?.[passageLang] || trArt2?.title?.[passageLang] || a.heading || a.title;
      const sub = trArt2?.sub?.[passageLang] || trArt2?.subtitle?.[passageLang] || a.sub || a.subtitle;
      const bodyParas = resolveTrBody(trArt2, passageLang, a.body);
      const source = trArt2?.source?.[passageLang] || a.source;

      html += `<div class="reading-text">`;
      if (heading) html += `<h3>${heading}</h3>`;
      if (sub) html += `<div class="article-sub">${sub}</div>`;
      if (Array.isArray(bodyParas)) {
        bodyParas.forEach(p => html += `<p>${p}</p>`);
      }
      if (source) html += `<div class="article-source">${source}</div>`;
      html += `</div>`;
    });
  }

  passagePanel.innerHTML = html;

  passagePanel.querySelectorAll('.lang-switch-group button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      passageLang = btn.dataset.lang;
      localStorage.setItem('b1_passage_lang', passageLang);
      const prevScroll = passagePanel.scrollTop;
      const prevWin = window.scrollY;
      renderPassage(t);
      passagePanel.scrollTop = prevScroll;
      window.scrollTo(0, prevWin);
    });
  });
}

/* ---------------- TEIL 3 ASSIGNMENTS HELPER ---------------- */
function getTeil3Assignments(t) {
  const map = {};
  if (t.questions) {
    t.questions.forEach(q => {
      const val = userAnswers[q.id];
      if (val && val !== 'X' && val !== '0') {
        map[val] = q.id;
        map[String(val).toUpperCase()] = q.id;
        map[String(val).toLowerCase()] = q.id;
      }
    });
  }
  return map;
}

/* ---------------- TEIL SOLUTIONS & EXPLANATIONS ENGINE ---------------- */
function isReadingModuleCompleteForEmail() {
  const readingParts = testData.filter(t => !t.isHoren && t.id !== 6);
  if (readingParts.length === 0) return false;
  const allRevealed = readingParts.every(t => revealedTeils.has(t.id));
  const lastReadingPart = readingParts[readingParts.length - 1];
  const allAnswered = readingParts.every(t =>
    allQuestionsOf(t).every(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== null && userAnswers[q.id] !== '')
  );
  return allRevealed || (revealedTeils.has(lastReadingPart.id) && allAnswered);
}

function isListeningModuleCompleteForEmail() {
  const horenPart = testData.find(t => t.isHoren || t.id === 6);
  if (!horenPart) return false;
  const allRevealed = [1, 2, 3, 4].every(p => revealedTeils.has(`horen-${p}`));
  const allAnswered = allQuestionsOf(horenPart).every(q =>
    userAnswers[q.id] !== undefined && userAnswers[q.id] !== null && userAnswers[q.id] !== ''
  );
  return allRevealed || (revealedTeils.has('horen-4') && allAnswered);
}

window.revealTeilSolutions = function(teilId) {
  revealedTeils.add(teilId);
  if (typeof syncMistakesForTeil === 'function') {
    syncMistakesForTeil(teilId);
  }
  if (isReadingModuleCompleteForEmail()) {
    sendModuleResultsEmail('lesen');
  }
  renderCurrentTeil();
  saveSession();
  const qp = document.getElementById('questionsPanel');
  if (qp) {
    qp.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

window.hideTeilSolutions = function(teilId) {
  revealedTeils.delete(teilId);
  renderCurrentTeil();
  saveSession();
};

window.revealHorenTeilSolutions = function(partNum) {
  revealedTeils.add(`horen-${partNum}`);
  if (typeof syncMistakesForHorenTeil === 'function') {
    syncMistakesForHorenTeil(partNum);
  }
  if (isListeningModuleCompleteForEmail()) {
    sendModuleResultsEmail('horen');
  }
  renderCurrentTeil();
  saveSession();

  const section = document.getElementById(`horen-teil-${partNum}`);
  if (section) {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

window.hideHorenTeilSolutions = function(partNum) {
  revealedTeils.delete(`horen-${partNum}`);
  renderCurrentTeil();
  saveSession();

  const section = document.getElementById(`horen-teil-${partNum}`);
  if (section) {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

window.scrollToHorenTeil = function(partNum) {
  const el = document.getElementById(`horen-teil-${partNum}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

function syncMistakesForHorenTeil(partNum) {
  const t = testData.find(x => x.isHoren);
  if (!t || !t.questions) return;
  const qs = t.questions.filter(q => q.teilPart === partNum);
  qs.forEach(q => {
    const userVal = userAnswers[q.id];
    const isCorrect = userVal !== undefined && isMatchOrTfCorrect(userVal, q.answer);
    if (userVal !== undefined) {
      recordMistake(currentTest.id, 6, q, userVal, isCorrect);
    }
  });
}

function isHorenTeilComplete(partNum) {
  const t = testData.find(x => x.isHoren);
  if (!t || !t.questions) return false;
  const qs = t.questions.filter(q => q.teilPart === partNum);
  if (qs.length === 0) return false;
  return qs.every(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '');
}

window.toggleReviewExplanation = function(qid) {
  const el = document.getElementById(`review-exp-${qid}`);
  if (!el) return;
  if (el.tagName && el.tagName.toLowerCase() === 'details') {
    el.open = !el.open;
    return;
  }
  const isHidden = el.style.display === 'none';
  el.style.display = isHidden ? 'block' : 'none';
  const btn = el.previousElementSibling;
  if (btn && btn.classList.contains('btn-toggle-explanation')) {
    const span = btn.querySelector('span');
    if (span) {
      span.textContent = isHidden
        ? (questionsLang === 'ar' ? 'إخفاء الشرح' : (questionsLang === 'fr' ? 'Masquer l\'explication' : 'Erklärung ausblenden'))
        : (questionsLang === 'ar' ? 'إظهار الشرح' : (questionsLang === 'fr' ? 'Afficher l\'explication' : 'Erklärung anzeigen'));
    }
  }
};

function renderExplanationBoxHtml(q, userVal, isCorrect) {
  const qid = q.id;
  const exp = typeof getExplanation === 'function' ? getExplanation(currentTest.id, qid, questionsLang) : null;
  if (!exp) return '';

  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';

  const title = isAr ? 'الشرح والتعليل اللغوي' : (isFr ? 'Explication pédagogique' : 'Erklärung & Textbeleg');
  const correctHeading = isAr ? 'لماذا هذه الإجابة صحيحة؟' : (isFr ? 'Pourquoi cette réponse est correcte ?' : 'Warum ist diese Lösung richtig?');
  const wrongHeading = isAr ? 'تحليل الإجابات والخيارات الخاطئة:' : (isFr ? 'Pourquoi les autres options sont fausses :' : 'Warum sind die anderen Optionen / falsche Antworten nicht korrekt?');
  const pinBtnLabel = isAr ? 'تحديد وإظهار الشاهد في النص' : (isFr ? 'Surligner dans le texte' : 'Im Text markieren & anzeigen');

  let quoteHtml = '';
  if (exp.quote) {
    quoteHtml = `
      <div class="explanation-quote-wrap">
        <div class="explanation-quote" onclick="highlightEvidence('${qid}')" title="${pinBtnLabel}">
          „${exp.quote}“
        </div>
        <button type="button" class="btn-pin-evidence" onclick="highlightEvidence('${qid}')">
          ${ICON_PIN_SVG}
          <span>${pinBtnLabel}</span>
        </button>
      </div>
    `;
  }

  return `
    <div class="question-explanation-box">
      <div class="explanation-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>
        <span>${title}</span>
      </div>
      ${quoteHtml}
      <div class="explanation-section">
        <div class="explanation-correct-row">
          <strong>✓ ${correctHeading}</strong><br>
          ${exp.whyCorrect}
        </div>
        <div class="explanation-distractor-row">
          <strong>✗ ${wrongHeading}</strong><br>
          ${exp.whyIncorrect}
        </div>
      </div>
      <div class="ai-tutor-ask-row">
        <button type="button" class="btn-ask-ai-tutor" onclick="openAiTutorModal('${qid}')" title="Frage den interaktiven KI-Tutor zu dieser Aufgabe">
          <span class="ai-sparkle-icon">✨</span>
          <span>${isAr ? 'اسأل المعلم الذكي عن هذه المسألة' : (isFr ? 'Interroger le Tuteur IA sur cette question' : 'KI-Tutor zu dieser Aufgabe befragen')}</span>
        </button>
      </div>
    </div>
  `;
}

/* ---------------- INTERACTIVE TEXT EVIDENCE PINNING ---------------- */
window.highlightEvidence = function(qid) {
  const resultsEl = document.getElementById('resultsScreen');
  if (resultsEl && resultsEl.style.display !== 'none' && typeof exitResultsToExam === 'function') {
    const ownerPart = testData.find(part => allQuestionsOf(part).some(q => String(q.id) === String(qid)));
    if (ownerPart) {
      exitResultsToExam(ownerPart.id, qid, true);
      return;
    }
  }

  clearEvidenceHighlights();

  const t = testData.find(x => x.id === activeTeil);
  if (!t) return;

  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';
  const testId = (currentTest && currentTest.id) || (modelTests[currentTestIndex] && modelTests[currentTestIndex].id) || 'modellsatz-1';
  const exp = typeof getExplanation === 'function' ? getExplanation(testId, qid, questionsLang) : null;
  const quote = exp?.quote || '';

  if (t.isHoren || t.id === 6) {
    const card = document.getElementById('question-card-' + qid);
    const q = t.questions?.find(x => String(x.id) === String(qid));
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('evidence-card-pulse');
      window._evidenceClearTimer = setTimeout(() => card.classList.remove('evidence-card-pulse'), 7000);
    }
    if (q && q.audioStart !== undefined) {
      if (typeof seekHorenAudio === 'function') {
        seekHorenAudio(q.audioStart);
      }
      const toastMsg = isAr
        ? `📍 تم تشغيل المقطع الصوتي لسؤال ${q.num || qid} عند ${formatAudioTime(q.audioStart)}`
        : (isFr
          ? `📍 Audio calé sur la question ${q.num || qid} (${formatAudioTime(q.audioStart)})`
          : `📍 Hörtext zu Aufgabe ${q.num || qid} bei ${formatAudioTime(q.audioStart)} angespielt`);
      showEvidenceToast(toastMsg);
    } else {
      const toastMsg = isAr
        ? `📍 الشاهد الصوتي لسؤال ${q?.num || qid} محدد في صندوق الشرح`
        : (isFr
          ? `📍 Preuve audio de la question ${q?.num || qid} indiquée dans l'explication`
          : `📍 Textbeleg im Hörtext zu Aufgabe ${q?.num || qid}`);
      showEvidenceToast(toastMsg);
    }
    return;
  }

  if (t.id === 3 && t.adsFormatted) {
    const q = t.questions?.find(x => String(x.id) === String(qid));
    if (!q) return;

    const ansStr = String(q.answer).trim().toUpperCase();
    if (ansStr === 'X' || ansStr === '0') {
      const msg = isAr ? `📍 لهذه الحالة: لا يوجد إعلان مناسب بين الإعلانات (الحل: ${q.answer}).` : (isFr ? `📍 Pour cette situation : aucune annonce ne convient (Solution : ${q.answer}).` : `📍 Zu dieser Situation passt keine der Anzeigen A bis J (Lösung: ${q.answer}).`);
      showEvidenceToast(msg);
      const instr = document.querySelector('#passagePanel .instruction-box');
      if (instr) instr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const targetAd = document.getElementById('anzeige-card-' + q.answer)
      || document.getElementById('anzeige-card-' + ansStr)
      || document.getElementById('anzeige-card-' + ansStr.toLowerCase());
    if (targetAd) {
      targetAd.classList.add('evidence-card-pulse');
      targetAd.scrollIntoView({ behavior: 'smooth', block: 'center' });

      const badge = document.createElement('div');
      badge.className = 'evidence-badge-floating';
      badge.innerHTML = `📍 ${isAr ? `الإعلان المطابق للسؤال ${qid}` : (isFr ? `Annonce correspondante (Question ${qid})` : `Passende Anzeige für Aufgabe ${qid}`)}`;
      targetAd.prepend(badge);

      window._evidenceClearTimer = setTimeout(() => {
        targetAd.classList.remove('evidence-card-pulse');
        badge.remove();
      }, 7000);
      return;
    }
  }

  if (t.id === 4 || t.letters) {
    const card = document.getElementById('question-card-' + qid);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const bodyEl = card.querySelector('.letter-body');
      if (bodyEl) {
        bodyEl.classList.add('evidence-glow-pulse');
        window._evidenceClearTimer = setTimeout(() => bodyEl.classList.remove('evidence-glow-pulse'), 7000);
      }
      const toastMsg = isAr ? `📍 تم تحديد تعليق المتحدث في السؤال ${qid}` : (isFr ? `📍 Preuve dans le commentaire de la question ${qid}` : `📍 Textstelle im Leserkommentar zu Aufgabe ${qid} markiert`);
      showEvidenceToast(toastMsg);
      return;
    }
  }

  const passagePanel = document.getElementById('passagePanel');
  if (!passagePanel) return;

  const allElements = Array.from(passagePanel.querySelectorAll('.reading-text p, .reading-text li, .reading-text div.article-body, .reading-text h3, .reading-text h4'));
  let candidates = allElements.filter(el => {
    const txt = el.textContent.trim();
    if (txt.length < 20) return false;
    if (el.classList.contains('article-source') || el.classList.contains('article-sub')) return false;
    return true;
  });
  if (candidates.length === 0) candidates = allElements;

  const qNum = parseInt(qid, 10);
  if (t.id === 2 && !isNaN(qNum)) {
    const readingBoxes = passagePanel.querySelectorAll('.reading-text');
    if (readingBoxes.length >= 2) {
      const targetBox = (qNum <= 9) ? readingBoxes[0] : readingBoxes[1];
      const boxParas = Array.from(targetBox.querySelectorAll('p, li')).filter(p => p.textContent.trim().length >= 15);
      if (boxParas.length > 0) candidates = boxParas;
    }
  }

  let matchedEl = null;
  let matchedText = '';

  if (quote) {
    const cleanQuote = quote.replace(/[\'\"„“»«]/g, '').trim();
    const subphrases = cleanQuote.split(/\s*[\.\,\;\:\!\?…]{1,}\s*|\s*\.{3,}\s*/)
      .map(s => s.trim())
      .filter(s => s.length >= 8);
    if (subphrases.length === 0 && cleanQuote.length >= 6) subphrases.push(cleanQuote);

    for (const phrase of subphrases) {
      const phraseLower = phrase.toLowerCase();
      const testChunk = phraseLower.length > 35 ? phraseLower.slice(0, 35) : phraseLower;
      for (const el of candidates) {
        if (el.textContent.toLowerCase().includes(testChunk)) {
          matchedEl = el;
          matchedText = phrase;
          break;
        }
      }
      if (matchedEl) break;

      const words = phrase.split(/\s+/).filter(w => w.length >= 3);
      if (words.length >= 3) {
        for (let i = 0; i <= words.length - 3; i++) {
          const tri = (words[i] + ' ' + words[i+1] + ' ' + words[i+2]).toLowerCase();
          for (const el of candidates) {
            if (el.textContent.toLowerCase().includes(tri)) {
              matchedEl = el;
              matchedText = tri;
              break;
            }
          }
          if (matchedEl) break;
        }
      }
      if (matchedEl) break;
    }
  }

  if (!matchedEl) {
    const qObj = (t.questions || []).concat(t.questions2 || []).find(x => String(x.id) === String(qid));
    const searchText = ((qObj?.text || '') + ' ' + (exp?.whyCorrect || '')).toLowerCase();
    const keywords = searchText.replace(/[^\wäöüß]/gi, ' ').split(/\s+/).filter(w => {
      if (w.length < 5) return false;
      return !['nicht', 'dass', 'dieser', 'diese', 'dieses', 'haben', 'wurde', 'werden', 'immer', 'kann', 'können', 'sollen', 'sollte', 'wäre', 'weil', 'wenn', 'oder', 'aber', 'auch', 'nach', 'über', 'unter', 'durch', 'richtig', 'falsch', 'option', 'aussage'].includes(w);
    });

    if (keywords.length > 0) {
      let bestScore = 0;
      for (const el of candidates) {
        const elText = el.textContent.toLowerCase();
        let score = 0;
        for (const kw of keywords) {
          if (elText.includes(kw)) score++;
        }
        if (score > bestScore) {
          bestScore = score;
          matchedEl = el;
        }
      }
    }
  }

  if (!matchedEl && candidates.length > 0) {
    if (t.id === 1 && !isNaN(qNum) && qNum >= 1 && qNum <= 6) {
      const idx = Math.min(qNum - 1, candidates.length - 1);
      matchedEl = candidates[idx];
    } else if (t.id === 2 && !isNaN(qNum)) {
      if (qNum <= 9) {
        const idx = Math.min((qNum - 7) * 2, candidates.length - 1);
        matchedEl = candidates[idx] || candidates[0];
      } else {
        const idx = Math.min((qNum - 10) * 2, candidates.length - 1);
        matchedEl = candidates[idx] || candidates[0];
      }
    } else if (t.id === 5 && !isNaN(qNum) && qNum >= 27) {
      const idx = Math.min(qNum - 27, candidates.length - 1);
      matchedEl = candidates[idx];
    } else {
      matchedEl = candidates[0];
    }
  }

  if (matchedEl) {
    const badge = document.createElement('div');
    badge.className = 'evidence-badge-floating';
    badge.innerHTML = `📍 ${isAr ? `الشاهد اللغوي للسؤال ${qid}` : (isFr ? `Preuve textuelle (Question ${qid})` : `Textbeleg für Aufgabe ${qid}`)}`;
    matchedEl.parentNode.insertBefore(badge, matchedEl);

    matchedEl.classList.add('evidence-glow-pulse');

    let inlineMark = null;
    if (matchedText && matchedText.length >= 8) {
      const elText = matchedEl.textContent;
      const cleanChunk = matchedText.slice(0, 35);
      const startIdx = elText.toLowerCase().indexOf(cleanChunk.toLowerCase());
      if (startIdx !== -1) {
        const actualChunk = elText.substr(startIdx, Math.min(cleanChunk.length, 50));
        const escaped = actualChunk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reg = new RegExp(`(${escaped})`, 'i');
        if (reg.test(matchedEl.innerHTML)) {
          matchedEl.innerHTML = matchedEl.innerHTML.replace(reg, '<mark class="evidence-glow-pulse" id="activeEvidenceMark">$1</mark>');
          inlineMark = document.getElementById('activeEvidenceMark');
        }
      }
    }

    const scrollTarget = inlineMark || badge || matchedEl;
    scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const toastMsg = isAr ? `📍 تم تحديد الشاهد اللغوي للسؤال ${qid}` : (isFr ? `📍 Preuve textuelle pour la question ${qid} surlignée` : `📍 Textbeleg für Aufgabe ${qid} im Text hervorgehoben`);
    showEvidenceToast(toastMsg);

    clearTimeout(window._evidenceClearTimer);
    window._evidenceClearTimer = setTimeout(() => {
      clearEvidenceHighlights();
    }, 7000);
  } else {
    passagePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showEvidenceToast(`📍 ${isAr ? 'تم تحديد موضع السؤال في النص' : (isFr ? 'Emplacement textuel identifié' : 'Passender Textabschnitt identifiziert')}`);
  }
};

function clearEvidenceHighlights() {
  clearTimeout(window._evidenceClearTimer);
  document.querySelectorAll('.evidence-glow-pulse').forEach(el => {
    if (el.tagName === 'MARK') {
      const parent = el.parentNode;
      if (parent) {
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
      }
    } else {
      el.classList.remove('evidence-glow-pulse');
    }
  });
  document.querySelectorAll('.evidence-card-pulse').forEach(el => el.classList.remove('evidence-card-pulse'));
  document.querySelectorAll('.evidence-badge-floating').forEach(el => el.remove());
}

function showEvidenceToast(msg) {
  const toast = document.getElementById('emailToast');
  const toastMsg = document.getElementById('emailToastMsg');
  if (toast && toastMsg) {
    toastMsg.textContent = msg;
    toast.style.display = 'flex';
    clearTimeout(window._evidenceToastTimer);
    window._evidenceToastTimer = setTimeout(() => {
      toast.style.display = 'none';
    }, 4000);
  }
}

function renderTeilScoreBannerHtml(t, qs) {
  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';

  let correctCount = 0;
  qs.forEach(q => {
    const userVal = userAnswers[q.id];
    if (userVal !== undefined && String(userVal).toLowerCase() === String(q.answer).toLowerCase()) {
      correctCount++;
    }
  });

  const pct = qs.length > 0 ? Math.round((correctCount / qs.length) * 100) : 0;
  const isPass = pct >= 60;

  const title = isAr
    ? `نتيجة ${t.title}: ${correctCount} من ${qs.length} صحيحة (${pct}%)`
    : (isFr ? `Résultat ${t.title} : ${correctCount} sur ${qs.length} correctes (${pct}%)` : `Ergebnis für ${t.title}: ${correctCount} von ${qs.length} richtig (${pct}%)`);

  const pillText = isPass
    ? (isAr ? 'ناجح (≥ 60%)' : (isFr ? 'RÉUSSI (≥ 60%)' : 'BESTANDEN (≥ 60%)'))
    : (isAr ? 'بحاجة للتدريب (< 60%)' : (isFr ? 'À RÉVISER (< 60%)' : 'ÜBUNGSBEDARF (< 60%)'));

  const hideBtnText = isAr ? 'إخفاء الإجابات / إعادة المحاولة' : (isFr ? 'Masquer / Réessayer' : 'Lösungen ausblenden / Wiederholen');
  const nextBtnText = isAr ? 'الانتقال إلى الجزء التالي ←' : (isFr ? 'Partie suivante →' : 'Weiter zum nächsten Teil →');
  const finishReadingBtnText = isAr ? 'عرض النتيجة النهائية (100 نقطة)' : (isFr ? 'Voir le résultat final (100 P.)' : 'Zum Gesamtergebnis (100 P.)');

  const readingParts = testData.filter(x => !x.isHoren && x.id !== 6);
  const isLastReadingTeil = readingParts.length > 0 && readingParts[readingParts.length - 1].id === t.id;
  const hasNext = activeTeil < testData.length;

  return `
    <div class="teil-score-banner">
      <div class="teil-score-left">
        <span class="teil-score-pill ${isPass ? 'pass' : 'fail'}">${pillText}</span>
        <span class="teil-score-title">${title}</span>
      </div>
      <div class="teil-score-actions">
        <button type="button" class="btn btn-sm btn-outline" onclick="hideTeilSolutions(${t.id})">${hideBtnText}</button>
        ${isLastReadingTeil
          ? `<button type="button" class="btn btn-sm btn-success" onclick="showResults('lesen')">${finishReadingBtnText}</button>`
          : (hasNext ? `<button type="button" class="btn btn-sm btn-primary" onclick="document.getElementById('nextTeilBtn').click()">${nextBtnText}</button>` : '')
        }
      </div>
    </div>
  `;
}

function renderTeilCompletionBannerHtml(t) {
  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';

  const promptTitle = isAr ? 'أحسنتِ! تم إكمال جميع أسئلة هذا الجزء' : (isFr ? 'Bravo ! Toutes les questions de cette partie sont remplies' : 'Alle Aufgaben in diesem Teil ausgefüllt!');
  const promptSub = isAr
    ? 'هل ترغبين في التحقق من إجاباتكِ الآن وقراءة الشرح المفصل لكل سؤال لمعرفة سبب الإجابة الصحيحة والخاطئة؟'
    : (isFr
      ? 'Souhaitez-vous vérifier vos réponses maintenant et lire les explications détaillées pour chaque question ?'
      : 'Möchten Sie Ihre Antworten jetzt überprüfen und die didaktischen Erklärungen zu jeder Aufgabe ansehen?');
  const btnText = isAr ? '💡 إظهار الحلول والشرح المفصل' : (isFr ? '💡 Afficher les réponses et explications' : '💡 Lösungen & Erklärungen anzeigen');

  return `
    <div class="teil-completion-banner">
      <div class="teil-completion-icon">🎯</div>
      <div class="teil-completion-info">
        <strong>${promptTitle}</strong>
        <p>${promptSub}</p>
      </div>
      <button type="button" class="btn btn-primary btn-reveal-solutions" onclick="revealTeilSolutions(${t.id})">
        ${btnText}
      </button>
    </div>
  `;
}

function renderHorenTeilCompletionBannerHtml(teilPart) {
  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';
  const rawName = document.getElementById('friendName')?.value?.trim();
  const name = rawName || 'Sirin';

  const teilNamesDe = { 1: 'Teil 1 (Aufgaben 1–10)', 2: 'Teil 2 (Aufgaben 11–15)', 3: 'Teil 3 (Aufgaben 16–22)', 4: 'Teil 4 (Aufgaben 23–30)' };
  const teilNamesAr = { 1: 'الجزء 1 (الأسئلة 1–10)', 2: 'الجزء 2 (الأسئلة 11–15)', 3: 'الجزء 3 (الأسئلة 16–22)', 4: 'الجزء 4 (الأسئلة 23–30)' };
  const teilNamesFr = { 1: 'Partie 1 (Questions 1–10)', 2: 'Partie 2 (Questions 11–15)', 3: 'Partie 3 (Questions 16–22)', 4: 'Partie 4 (Questions 23–30)' };

  const teilName = isAr ? teilNamesAr[teilPart] : (isFr ? teilNamesFr[teilPart] : teilNamesDe[teilPart]);

  const promptTitle = isAr
    ? `أحسنتِ يا ${name}! تم إكمال جميع أسئلة ${teilName}`
    : (isFr
      ? `Bravo ${name} ! Toutes les questions de la ${teilName} sont remplies`
      : `Super gemacht, ${name}! Alle Aufgaben in ${teilName} ausgefüllt!`);

  const promptSub = isAr
    ? 'هل ترغبين في التحقق من إجاباتكِ الآن وقراءة الشرح المفصل مع الشواهد الصوتية وسؤال المعلم الذكي؟'
    : (isFr
      ? 'Souhaitez-vous vérifier vos réponses maintenant, lire les explications détaillées avec citations audio et interroger le Tuteur IA ?'
      : 'Möchten Sie Ihre Antworten jetzt überprüfen, die didaktischen Erklärungen mit Hörtext-Zitaten ansehen und den KI-Tutor befragen?');

  const btnText = isAr ? '💡 إظهار الحلول والشرح المفصل' : (isFr ? '💡 Afficher les réponses et explications' : '💡 Lösungen & Erklärungen anzeigen');

  return `
    <div class="teil-completion-banner horen-completion-banner" id="horen-completion-${teilPart}">
      <div class="teil-completion-icon">🎯</div>
      <div class="teil-completion-info">
        <strong>${promptTitle}</strong>
        <p>${promptSub}</p>
      </div>
      <button type="button" class="btn btn-primary btn-reveal-solutions" onclick="revealHorenTeilSolutions(${teilPart})">
        ${btnText}
      </button>
    </div>
  `;
}

function renderHorenTeilScoreBannerHtml(teilPart) {
  const t = testData.find(x => x.isHoren);
  if (!t || !t.questions) return '';
  const qs = t.questions.filter(q => q.teilPart === teilPart);
  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';

  let correctCount = 0;
  qs.forEach(q => {
    const userVal = userAnswers[q.id];
    if (userVal !== undefined && isMatchOrTfCorrect(userVal, q.answer)) {
      correctCount++;
    }
  });

  const pct = qs.length > 0 ? Math.round((correctCount / qs.length) * 100) : 0;
  const isPass = pct >= 60;
  const teilLabel = isAr ? `الجزء ${teilPart}` : (isFr ? `Partie ${teilPart}` : `Teil ${teilPart}`);

  const title = isAr
    ? `نتيجة الاستماع (${teilLabel}): ${correctCount} من ${qs.length} صحيحة (${pct}%)`
    : (isFr ? `Résultat Compréhension orale (${teilLabel}) : ${correctCount} sur ${qs.length} correctes (${pct}%)` : `Ergebnis für Hören ${teilLabel}: ${correctCount} von ${qs.length} richtig (${pct}%)`);

  const pillText = isPass
    ? (isAr ? 'ناجح (≥ 60%)' : (isFr ? 'RÉUSSI (≥ 60%)' : 'BESTANDEN (≥ 60%)'))
    : (isAr ? 'بحاجة للتدريب (< 60%)' : (isFr ? 'À RÉVISER (< 60%)' : 'ÜBUNGSBEDARF (< 60%)'));

  const hideBtnText = isAr ? 'إخفاء الإجابات / إعادة المحاولة' : (isFr ? 'Masquer / Réessayer' : 'Lösungen ausblenden / Wiederholen');
  const nextBtnText = teilPart < 4
    ? (isAr ? `الانتقال إلى الجزء ${teilPart + 1} ↓` : (isFr ? `Aller à la Partie ${teilPart + 1} ↓` : `Weiter zu Teil ${teilPart + 1} ↓`))
    : (isAr ? 'عرض النتيجة النهائية والتقرير' : (isFr ? 'Voir le résultat final' : 'Zum Gesamtergebnis'));

  return `
    <div class="teil-score-banner horen-score-banner" id="horen-score-banner-${teilPart}">
      <div class="teil-score-left">
        <span class="teil-score-pill ${isPass ? 'pass' : 'fail'}">${pillText}</span>
        <span class="teil-score-title">${title}</span>
      </div>
      <div class="teil-score-actions">
        <button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(${teilPart})">${hideBtnText}</button>
        ${teilPart < 4
          ? `<button type="button" class="btn btn-sm btn-primary" onclick="scrollToHorenTeil(${teilPart + 1})">${nextBtnText}</button>`
          : `<button type="button" class="btn btn-sm btn-success" onclick="document.getElementById('finishTestBtn')?.click() || showResults()">${nextBtnText}</button>`
        }
      </div>
    </div>
  `;
}

function renderHorenTeilFooterActionsHtml(teilPart) {
  const isAr = questionsLang === 'ar';
  const isFr = questionsLang === 'fr';

  const hideBtnText = isAr ? '🙈 إخفاء الإجابات / إعادة المحاولة' : (isFr ? '🙈 Masquer / Réessayer' : '🙈 Lösungen ausblenden / Wiederholen');
  const nextBtnText = teilPart < 4
    ? (isAr ? `الانتقال إلى الجزء ${teilPart + 1} ↓` : (isFr ? `Aller à la Partie ${teilPart + 1} ↓` : `Weiter zu Teil ${teilPart + 1} ↓`))
    : (isAr ? 'عرض النتيجة النهائية والتقرير' : (isFr ? 'Voir le résultat final' : 'Zum Gesamtergebnis'));

  return `
    <div class="horen-teil-footer-actions">
      <button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(${teilPart})">${hideBtnText}</button>
      ${teilPart < 4
        ? `<button type="button" class="btn btn-sm btn-primary" onclick="scrollToHorenTeil(${teilPart + 1})">${nextBtnText}</button>`
        : `<button type="button" class="btn btn-sm btn-success" onclick="document.getElementById('finishTestBtn')?.click() || showResults()">${nextBtnText}</button>`
      }
    </div>
  `;
}

/* ---------------- RENDER QUESTIONS (RIGHT PANEL) ---------------- */
function renderQuestions(t) {
  const questionsPanel = document.getElementById('questionsPanel');
  if (!questionsPanel) return;

  const trPart = getTrPart(currentTest.id, t.id, questionsLang);
  const isAr = questionsLang === 'ar';

  if (isAr) {
    questionsPanel.classList.add('lang-ar');
    questionsPanel.setAttribute('dir', 'rtl');
    questionsPanel.setAttribute('lang', 'ar');
  } else {
    questionsPanel.classList.remove('lang-ar');
    questionsPanel.setAttribute('dir', 'ltr');
    questionsPanel.setAttribute('lang', questionsLang);
  }

  const qs = allQuestionsOf(t);
  const answeredCount = qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  const isTeilComplete = answeredCount === qs.length && qs.length > 0;
  const isRevealed = revealedTeils.has(t.id);

  const aufgabenTitle = isAr ? 'الأسئلة' : (questionsLang === 'fr' ? 'Questions' : 'Aufgaben');
  const answeredText = isAr ? `${answeredCount} من ${qs.length} مجاب عليها` : (questionsLang === 'fr' ? `${answeredCount} sur ${qs.length} répondues` : `${answeredCount} von ${qs.length} beantwortet`);
  const exampleLabel = isAr ? 'مثال' : (questionsLang === 'fr' ? 'Exemple' : 'Beispiel');

  let html = `
    <div class="panel-header">
      <div class="panel-title-wrap">
        <div class="panel-title">${aufgabenTitle}</div>
        ${renderLangSwitcherHtml('questions', questionsLang)}
      </div>
      <div class="progress-text">${answeredText}</div>
    </div>
  `;

  if (isRevealed) {
    html += renderTeilScoreBannerHtml(t, qs);
  }

  if (t.example) {
    const trEx = trPart?.example;
    const exText = trEx?.[questionsLang]?.text || trEx?.text?.[questionsLang] || t.example.text;
    if (t.example.options) {
      const exOpts = trEx?.[questionsLang]?.options || t.example.options;
      const exLetter = ['a', 'b', 'c'][t.example.answer];
      html += `<div class="example-pill"><strong>${exampleLabel}:</strong> ${exText} → <strong>${exLetter}) ${exOpts[t.example.answer]}</strong></div>`;
    } else if (t.example.who) {
      const whoLabel = trEx?.who || t.example.who;
      html += `<div class="example-pill"><strong>${exampleLabel} (${whoLabel}):</strong> „${exText}“ → <strong>${String(t.example.answer).toUpperCase()}</strong></div>`;
    } else if (t.id === 3) {
      html += `<div class="example-pill"><strong>${exampleLabel}:</strong> ${exText} → ${isAr ? 'الإعلان' : (questionsLang === 'fr' ? 'Annonce' : 'Anzeige')}: <strong>${t.example.answer}</strong></div>`;
    } else {
      const ansLabel = isAr ? (t.example.answer === 'richtig' ? 'صحيح' : 'خطأ') : (questionsLang === 'fr' ? (t.example.answer === 'richtig' ? 'VRAI' : 'FAUX') : String(t.example.answer).toUpperCase());
      html += `<div class="example-pill"><strong>${exampleLabel}:</strong> ${exText} → <strong>${ansLabel}</strong></div>`;
    }
  }

  html += `<div class="question-list">`;

  if (t.questions && t.id !== 3) {
    t.questions.forEach(q => {
      html += renderSingleQuestionCard(q, trPart, false, isRevealed);
    });
  }

  if (t.questions2) {
    t.questions2.forEach(q => {
      html += renderSingleQuestionCard(q, trPart, true, isRevealed);
    });
  }

  if (t.id === 3 && t.adsFormatted) {
    const codes = t.adsFormatted.map((a, i) => a.code || a.id || String.fromCharCode(65 + i));
    const assignedMap = getTeil3Assignments(t);
    const selectPrompt = isAr ? '– اختر الإعلان –' : (questionsLang === 'fr' ? '– Choisir une annonce –' : '– Anzeige wählen –');
    const adWord = isAr ? 'إعلان' : (questionsLang === 'fr' ? 'Annonce' : 'Anzeige');
    const noAdFits = isAr ? 'X (لا يوجد إعلان مناسب)' : (questionsLang === 'fr' ? 'X (Aucune annonce ne convient)' : 'X (Keine Anzeige passt)');
    const alreadyIn = isAr ? 'مستخدم في رقم' : (questionsLang === 'fr' ? 'déjà dans n°' : 'bereits in Nr.');
    const matchLabel = isAr ? 'الإعلان المناسب:' : (questionsLang === 'fr' ? 'Annonce correspondante :' : 'Passende Anzeige:');

    t.questions.forEach(q => {
      const val = userAnswers[q.id] || '';
      const isAnswered = val !== '';
      const isFlagged = flaggedQuestions.has(q.id);
      const qTr = trPart?.questions?.[String(q.id)];
      const qText = qTr?.[questionsLang] || qTr?.text?.[questionsLang] || q.text;

      const isCorrect = isRevealed && isAnswered && isMatchOrTfCorrect(val, q.answer);

      let selectOpts = `<option value="">${selectPrompt}</option>`;
      codes.forEach(c => {
        const assignedTo = assignedMap[c];
        let label = `${adWord} ${c}`;
        if (assignedTo && assignedTo !== q.id) {
          label += ` (${alreadyIn} ${assignedTo})`;
        }
        selectOpts += `<option value="${c}" ${val === c ? 'selected' : ''}>${label}</option>`;
      });
      selectOpts += `<option value="X" ${val === 'X' ? 'selected' : ''}>${noAdFits}</option>`;

      let evalBadgeHtml = '';
      let matchIndicatorHtml = '';
      let evaluatedClass = '';

      if (isRevealed) {
        evaluatedClass = isCorrect ? 'evaluated-correct' : 'evaluated-wrong';
        evalBadgeHtml = `<span class="eval-badge ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? (isAr ? '✓ صحيح (+1)' : (questionsLang === 'fr' ? '✓ Correct (+1)' : '✓ Richtig (+1)')) : (isAr ? '✗ خطأ (0)' : (questionsLang === 'fr' ? '✗ Faux (0)' : '✗ Falsch (0)'))}</span>`;
        const correctLabel = q.answer === 'X' ? noAdFits : `${adWord} ${q.answer}`;
        if (isCorrect) {
          matchIndicatorHtml = `<div class="match-eval-indicator correct">✓ ${isAr ? 'إجابة صحيحة' : (questionsLang === 'fr' ? 'Bonne réponse' : 'Richtige Lösung')}</div>`;
        } else {
          matchIndicatorHtml = `<div class="match-eval-indicator wrong">✗ ${isAr ? `خطأ · الإعلان الصحيح هو: ${correctLabel}` : (questionsLang === 'fr' ? `Incorrect · Bonne annonce : ${correctLabel}` : `Falsch · Richtige Lösung: ${correctLabel}`)}</div>`;
        }
      }

      html += `
        <div class="question-card ${isAnswered ? 'answered' : ''} ${evaluatedClass}" id="question-card-${q.id}" data-qid="${q.id}">
          <div class="question-header">
            <span class="q-number">${q.id}</span>
            <div class="q-title">${qText} ${evalBadgeHtml}</div>
            <div style="display:flex; align-items:center; gap:4px;">
              <button type="button" class="flag-btn pin-evidence-header-btn" onclick="highlightEvidence('${q.id}')" title="${isAr ? 'تحديد وإظهار الإعلان المطابق' : (questionsLang === 'fr' ? 'Afficher l\'annonce preuve' : 'Passende Anzeige im Text anzeigen')}">${ICON_PIN_SVG}</button>
              <button type="button" class="flag-btn ${isFlagged ? 'flagged' : ''}" onclick="toggleFlag(${q.id})" title="Frage vormerken">${ICON_STAR_SVG}</button>
            </div>
          </div>
          <div class="match-select-wrap">
            <label style="font-size:13.5px; font-weight:700; color:var(--text-muted);">${matchLabel}</label>
            <select class="match-select ${isAnswered ? 'filled' : ''}" data-qid="${q.id}" ${isRevealed ? 'disabled' : ''}>
              ${selectOpts}
            </select>
            ${matchIndicatorHtml}
          </div>
          ${isRevealed ? renderExplanationBoxHtml(q, val, isCorrect) : ''}
        </div>
      `;
    });
  }

  html += `</div>`;

  if (!isRevealed && isTeilComplete) {
    html += renderTeilCompletionBannerHtml(t);
  }

  questionsPanel.innerHTML = html;

  questionsPanel.querySelectorAll('.lang-switch-group button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      questionsLang = btn.dataset.lang;
      localStorage.setItem('b1_questions_lang', questionsLang);
      const prevScroll = questionsPanel.scrollTop;
      const prevWin = window.scrollY;
      renderQuestions(t);
      questionsPanel.scrollTop = prevScroll;
      window.scrollTo(0, prevWin);
    });
  });

  if (!isRevealed) {
    questionsPanel.querySelectorAll('input[type=radio]').forEach(inp => {
      inp.addEventListener('change', (e) => {
        const qid = parseInt(e.target.name.replace('q', ''), 10);
        let v = e.target.value;
        userAnswers[qid] = (v === 'richtig' || v === 'falsch' || v === 'ja' || v === 'nein') ? v : parseInt(v, 10);
        const prevScroll = questionsPanel.scrollTop;
        const prevWin = window.scrollY;
        renderTabs();
        renderQuestions(t);
        questionsPanel.scrollTop = prevScroll;
        window.scrollTo(0, prevWin);
        updateProgress();
        saveSession();
        if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
          window.B1ReadinessPlanner.trackActivity('lesen-answer', { testId: currentTest && currentTest.id, qid });
        }
      });
    });

    questionsPanel.querySelectorAll('select.match-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const qid = parseInt(e.target.dataset.qid, 10);
        userAnswers[qid] = e.target.value;
        const passagePanel = document.getElementById('passagePanel');
        const prevPassageScroll = passagePanel ? passagePanel.scrollTop : 0;
        const prevQuestionsScroll = questionsPanel.scrollTop;
        const prevWin = window.scrollY;
        renderTabs();
        renderPassage(t);
        renderQuestions(t);
        if (passagePanel) passagePanel.scrollTop = prevPassageScroll;
        questionsPanel.scrollTop = prevQuestionsScroll;
        window.scrollTo(0, prevWin);
        updateProgress();
        saveSession();
        if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
          window.B1ReadinessPlanner.trackActivity('lesen-answer', { testId: currentTest && currentTest.id, qid });
        }
      });
    });
  }
}

/* ---------------- RENDER TEIL 4 (FULL-WIDTH COMFORTABLE VIEW) ---------------- */
function renderTeil4(t) {
  const questionsPanel = document.getElementById('questionsPanel');
  if (!questionsPanel) return;

  const trPart = getTrPart(currentTest.id, t.id, questionsLang);
  const isAr = questionsLang === 'ar';

  if (isAr) {
    questionsPanel.classList.add('lang-ar');
    questionsPanel.setAttribute('dir', 'rtl');
    questionsPanel.setAttribute('lang', 'ar');
  } else {
    questionsPanel.classList.remove('lang-ar');
    questionsPanel.setAttribute('dir', 'ltr');
    questionsPanel.setAttribute('lang', questionsLang);
  }

  const qs = allQuestionsOf(t);
  const answeredCount = qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  const isTeilComplete = answeredCount === qs.length && qs.length > 0;
  const isRevealed = revealedTeils.has(t.id);

  const partTitle = isAr ? 'الجزء 4 — معرفة الآراء والمواقف' : (questionsLang === 'fr' ? 'Partie 4 — Identifier les opinions' : `${t.title} — Meinungen erkennen`);
  const answeredText = isAr ? `${answeredCount} من ${qs.length} مجاب عليها` : (questionsLang === 'fr' ? `${answeredCount} sur ${qs.length} répondues` : `${answeredCount} von ${qs.length} beantwortet`);

  const promptBadge = isAr ? 'السؤال الرئيسي للجزء 4' : (questionsLang === 'fr' ? 'Question directrice' : 'Leitfrage für Teil 4');
  const promptText = trPart?.instructions?.[questionsLang] || t.instructions;
  const promptSub = isAr
    ? 'اختر لكل شخص: <strong>نعم</strong> = يؤيد الفكرة المطروحة · <strong>لا</strong> = يرفضها أو يمتلك رأيًا مغايرًا.'
    : (questionsLang === 'fr'
      ? 'Choisissez pour chaque personne : <strong>Oui</strong> = est d\'accord · <strong>Non</strong> = refuse / a un avis différent.'
      : 'Wählen Sie für jeden Kommentar: <strong>Ja</strong> = stimmt der Fragestellung zu · <strong>Nein</strong> = lehnt sie ab / hat eine andere Meinung.');

  const agreePrompt = isAr ? 'هل يؤيد هذا الشخص السؤال المطروح؟' : (questionsLang === 'fr' ? 'Cette personne est-elle d\'accord ?' : 'Stimmt diese Person der Leitfrage zu?');
  const yesLabel = isAr ? 'نعم' : (questionsLang === 'fr' ? 'Oui' : 'Ja');
  const noLabel = isAr ? 'لا' : (questionsLang === 'fr' ? 'Non' : 'Nein');
  const exampleLabel = isAr ? 'مثال' : (questionsLang === 'fr' ? 'Exemple' : 'Beispiel');
  const correctTargetLabel = isAr ? 'الإجابة الصحيحة' : (questionsLang === 'fr' ? 'Bonne réponse' : 'Richtige Lösung');

  let html = `
    <div class="panel-header">
      <div class="panel-title-wrap">
        <div class="panel-title">${partTitle}</div>
        ${renderLangSwitcherHtml('questions', questionsLang)}
      </div>
      <div style="display:flex; align-items:center; gap:12px;">
        ${renderTeilTimerBadgeHtml(t, questionsLang)}
        <div class="progress-text">${answeredText}</div>
      </div>
    </div>
  `;

  if (isRevealed) {
    html += renderTeilScoreBannerHtml(t, qs);
  }

  html += `
    <div class="teil4-sticky-prompt">
      <div class="teil4-prompt-badge">${promptBadge}</div>
      <div class="teil4-prompt-text">${promptText}</div>
      <div class="teil4-prompt-sub">${promptSub}</div>
    </div>
  `;

  if (t.example) {
    const trEx = trPart?.example;
    const exWho = trEx?.who || t.example.who;
    const exText = trEx?.text?.[questionsLang] || t.example.text;
    const ansText = isAr ? (t.example.answer === 'ja' ? 'نعم' : 'لا') : (questionsLang === 'fr' ? (t.example.answer === 'ja' ? 'OUI' : 'NON') : String(t.example.answer).toUpperCase());
    html += `
      <div class="example-pill">
        <strong>${exampleLabel} (${exWho}):</strong> „${exText}“ → <strong>${ansText}</strong>
      </div>
    `;
  }

  html += `<div class="letters-list">`;

  if (t.letters) {
    t.letters.forEach(l => {
      const val = userAnswers[l.id];
      const isAnswered = val !== undefined;
      const isFlagged = flaggedQuestions.has(l.id);

      const trLetter = trPart?.letters?.[String(l.id)];
      const authorName = trLetter?.who || l.who;
      const letterText = trLetter?.text?.[questionsLang] || l.text;
      const initial = authorName ? authorName.trim().charAt(0).toUpperCase() : 'L';

      const isCorrect = isRevealed && isAnswered && String(val).toLowerCase() === String(l.answer).toLowerCase();

      let evalBadgeHtml = '';
      let evaluatedClass = '';
      let jaClass = '';
      let neinClass = '';
      let jaTag = '';
      let neinTag = '';

      if (isRevealed) {
        evaluatedClass = isCorrect ? 'evaluated-correct' : 'evaluated-wrong';
        evalBadgeHtml = `<span class="eval-badge ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? (isAr ? '✓ صحيح (+1)' : (questionsLang === 'fr' ? '✓ Correct (+1)' : '✓ Richtig (+1)')) : (isAr ? '✗ خطأ (0)' : (questionsLang === 'fr' ? '✗ Faux (0)' : '✗ Falsch (0)'))}</span>`;

        if (val === 'ja') {
          jaClass = isCorrect ? 'selected is-selected-correct' : 'selected is-selected-wrong';
        }
        if (val === 'nein') {
          neinClass = isCorrect ? 'selected is-selected-correct' : 'selected is-selected-wrong';
        }

        if (l.answer === 'ja') {
          if (val !== 'ja') {
            jaClass += ' is-target-correct';
            jaTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
          }
        } else if (l.answer === 'nein') {
          if (val !== 'nein') {
            neinClass += ' is-target-correct';
            neinTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
          }
        }
      } else {
        jaClass = val === 'ja' ? 'selected' : '';
        neinClass = val === 'nein' ? 'selected' : '';
      }

      html += `
        <div class="letter-card ${isAnswered ? 'answered' : ''} ${evaluatedClass}" id="question-card-${l.id}" data-qid="${l.id}">
          <div class="letter-card-header">
            <div class="author-info-wrap">
              <div class="q-number">${l.id}</div>
              <div class="author-avatar">${initial}</div>
              <div class="author-name">${authorName} ${evalBadgeHtml}</div>
            </div>
            <div style="display:flex; align-items:center; gap:4px;">
              <button type="button" class="flag-btn pin-evidence-header-btn" onclick="highlightEvidence('${l.id}')" title="${isAr ? 'تحديد الشاهد في التعليق' : (questionsLang === 'fr' ? 'Surligner la preuve' : 'Textstelle im Kommentar markieren')}">${ICON_PIN_SVG}</button>
              <button type="button" class="flag-btn ${isFlagged ? 'flagged' : ''}" onclick="toggleFlag(${l.id})" title="Aufgabe vormerken">${ICON_STAR_SVG}</button>
            </div>
          </div>
          <div class="letter-body">„${letterText}“</div>
          <div class="letter-action-row">
            <div class="letter-prompt">${agreePrompt}</div>
            <div class="options-group inline" style="margin-top:0;">
              <label class="option-label ${jaClass}">
                <input type="radio" name="q${l.id}" value="ja" ${val === 'ja' ? 'checked' : ''} ${isRevealed ? 'disabled' : ''}>
                <span class="custom-radio"></span> ${yesLabel} ${jaTag}
              </label>
              <label class="option-label ${neinClass}">
                <input type="radio" name="q${l.id}" value="nein" ${val === 'nein' ? 'checked' : ''} ${isRevealed ? 'disabled' : ''}>
                <span class="custom-radio"></span> ${noLabel} ${neinTag}
              </label>
            </div>
          </div>
          ${isRevealed ? renderExplanationBoxHtml(l, val, isCorrect) : ''}
        </div>
      `;
    });
  }

  html += `</div>`;

  if (!isRevealed && isTeilComplete) {
    html += renderTeilCompletionBannerHtml(t);
  }

  questionsPanel.innerHTML = html;

  questionsPanel.querySelectorAll('.lang-switch-group button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      questionsLang = btn.dataset.lang;
      localStorage.setItem('b1_questions_lang', questionsLang);
      const prevScroll = questionsPanel.scrollTop;
      const prevWin = window.scrollY;
      renderTeil4(t);
      questionsPanel.scrollTop = prevScroll;
      window.scrollTo(0, prevWin);
    });
  });

  if (!isRevealed) {
    questionsPanel.querySelectorAll('input[type=radio]').forEach(inp => {
      inp.addEventListener('change', (e) => {
        const qid = parseInt(e.target.name.replace('q', ''), 10);
        userAnswers[qid] = e.target.value;
        const prevScroll = questionsPanel.scrollTop;
        const prevWin = window.scrollY;
        renderTabs();
        renderTeil4(t);
        questionsPanel.scrollTop = prevScroll;
        window.scrollTo(0, prevWin);
        updateProgress();
        saveSession();
        if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
          window.B1ReadinessPlanner.trackActivity('lesen-answer', { testId: currentTest && currentTest.id, qid });
        }
      });
    });
  }
}

function renderSingleQuestionCard(q, trPart, isBatch2 = false, isRevealed = false) {
  const val = userAnswers[q.id];
  const isAnswered = val !== undefined;
  const isFlagged = flaggedQuestions.has(q.id);
  const isAr = questionsLang === 'ar';

  const trQ = isBatch2 ? trPart?.questions2?.[String(q.id)] : trPart?.questions?.[String(q.id)];
  const qText = trQ?.text?.[questionsLang] || trQ?.[questionsLang] || q.text;
  const optionsArr = resolveTrOptions(trQ, questionsLang, q.options);

  const trueLabel = isAr ? 'صحيح' : (questionsLang === 'fr' ? 'Vrai' : 'Richtig');
  const falseLabel = isAr ? 'خطأ' : (questionsLang === 'fr' ? 'Faux' : 'Falsch');
  const correctTargetLabel = isAr ? 'الإجابة الصحيحة' : (questionsLang === 'fr' ? 'Bonne réponse' : 'Richtige Lösung');

  const isCorrect = isRevealed && isAnswered && String(val).toLowerCase() === String(q.answer).toLowerCase();

  let evalBadgeHtml = '';
  let evaluatedClass = '';
  if (isRevealed) {
    evaluatedClass = isCorrect ? 'evaluated-correct' : 'evaluated-wrong';
    evalBadgeHtml = `<span class="eval-badge ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? (isAr ? '✓ صحيح (+1)' : (questionsLang === 'fr' ? '✓ Correct (+1)' : '✓ Richtig (+1)')) : (isAr ? '✗ خطأ (0)' : (questionsLang === 'fr' ? '✗ Faux (0)' : '✗ Falsch (0)'))}</span>`;
  }

  let optsHtml = '';
  if (q.type === 'tf') {
    let richtigClass = '';
    let falschClass = '';
    let richtigTag = '';
    let falschTag = '';

    if (isRevealed) {
      if (val === 'richtig') {
        richtigClass = isCorrect ? 'selected is-selected-correct' : 'selected is-selected-wrong';
      }
      if (val === 'falsch') {
        falschClass = isCorrect ? 'selected is-selected-correct' : 'selected is-selected-wrong';
      }

      if (q.answer === 'richtig' && val !== 'richtig') {
        richtigClass += ' is-target-correct';
        richtigTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
      } else if (q.answer === 'falsch' && val !== 'falsch') {
        falschClass += ' is-target-correct';
        falschTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
      }
    } else {
      richtigClass = val === 'richtig' ? 'selected' : '';
      falschClass = val === 'falsch' ? 'selected' : '';
    }

    optsHtml = `
      <div class="options-group inline">
        <label class="option-label ${richtigClass}">
          <input type="radio" name="q${q.id}" value="richtig" ${val === 'richtig' ? 'checked' : ''} ${isRevealed ? 'disabled' : ''}>
          <span class="custom-radio"></span> ${trueLabel} ${richtigTag}
        </label>
        <label class="option-label ${falschClass}">
          <input type="radio" name="q${q.id}" value="falsch" ${val === 'falsch' ? 'checked' : ''} ${isRevealed ? 'disabled' : ''}>
          <span class="custom-radio"></span> ${falseLabel} ${falschTag}
        </label>
      </div>
    `;
  } else if (q.type === 'mcq') {
    const letters = ['a', 'b', 'c'];
    optsHtml = `<div class="options-group">`;
    optionsArr.forEach((opt, idx) => {
      const isSel = val === idx;
      let optClass = '';
      let targetTag = '';

      if (isRevealed) {
        const isTarget = q.answer === idx;
        if (isSel) {
          optClass = isCorrect ? 'selected is-selected-correct' : 'selected is-selected-wrong';
        } else if (isTarget) {
          optClass = 'is-target-correct';
          targetTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
        }
      } else {
        optClass = isSel ? 'selected' : '';
      }

      optsHtml += `
        <label class="option-label ${optClass}">
          <input type="radio" name="q${q.id}" value="${idx}" ${isSel ? 'checked' : ''} ${isRevealed ? 'disabled' : ''}>
          <span class="custom-radio"></span>
          <span><strong>${letters[idx]})</strong> ${opt}</span>
          ${targetTag}
        </label>
      `;
    });
    optsHtml += `</div>`;
  }

  return `
    <div class="question-card ${isAnswered ? 'answered' : ''} ${evaluatedClass}" id="question-card-${q.id}" data-qid="${q.id}">
      <div class="question-header">
        <span class="q-number">${q.id}</span>
        <div class="q-title">${qText} ${evalBadgeHtml}</div>
        <div style="display:flex; align-items:center; gap:4px;">
          <button type="button" class="flag-btn pin-evidence-header-btn" onclick="highlightEvidence('${q.id}')" title="${isAr ? 'تحديد وإظهار الشاهد في النص' : (questionsLang === 'fr' ? 'Surligner la preuve' : 'Textbeleg im Text anzeigen')}">${ICON_PIN_SVG}</button>
          <button type="button" class="flag-btn ${isFlagged ? 'flagged' : ''}" onclick="toggleFlag(${q.id})" title="Frage vormerken">${ICON_STAR_SVG}</button>
        </div>
      </div>
      ${optsHtml}
      ${isRevealed ? renderExplanationBoxHtml(q, val, isCorrect) : ''}
    </div>
  `;
}

window.toggleFlag = function(qid) {
  if (flaggedQuestions.has(qid)) flaggedQuestions.delete(qid);
  else flaggedQuestions.add(qid);
  const t = testData.find(x => x.id === activeTeil);
  if (t && t.isHoren) {
    const card = document.getElementById(`question-card-${qid}`);
    if (card) {
      const btns = card.querySelectorAll('.flag-btn:not(.pin-evidence-header-btn)');
      btns.forEach(btn => btn.classList.toggle('flagged', flaggedQuestions.has(qid)));
    }
  } else {
    renderCurrentTeil();
  }
  saveSession();
};

/* ---------------- HÖREN (LISTENING) ENGINE & SINGLE-PAGE RENDERER ---------------- */
function formatAudioTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

window.seekHorenAudio = function(seconds) {
  const audio = document.getElementById('horenAudioElement');
  if (audio) {
    audio.currentTime = seconds;
    audio.play().catch(() => {});
    updateChapterActiveState(seconds);
  }
};

function isMatchOrTfCorrect(userVal, correctVal) {
  if (userVal === undefined || userVal === null || userVal === '') return false;
  const u = String(userVal).trim().toLowerCase();
  const c = String(correctVal).trim().toLowerCase();
  if (u === c) return true;
  if ((u === '0' || u === 'x') && (c === '0' || c === 'x')) return true;
  const letterMap = { a: '0', b: '1', c: '2', d: '3' };
  if (letterMap[c] !== undefined && letterMap[c] === u) return true;
  if (letterMap[u] !== undefined && letterMap[u] === c) return true;
  return false;
}

function updateChapterActiveState(currentTime) {
  const t = testData.find(x => x.isHoren);
  const chapterTimes = (t && t.audioChapters && t.audioChapters.length)
    ? [...t.audioChapters].reverse().map((ch, revIdx) => ({ time: ch.time, idx: t.audioChapters.length - 1 - revIdx }))
    : [
        { time: 1230, idx: 5 },
        { time: 917, idx: 4 },
        { time: 652, idx: 3 },
        { time: 122, idx: 2 },
        { time: 40, idx: 1 },
        { time: 0, idx: 0 }
      ];
  const matched = chapterTimes.find(ch => currentTime >= ch.time);
  const activeIdx = matched ? matched.idx : 0;

  document.querySelectorAll('.horen-ch-btn').forEach((btn, idx) => {
    if (idx === activeIdx) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function initHorenAudioDeck() {
  const audio = document.getElementById('horenAudioElement');
  if (!audio) return;

  const playBtn = document.getElementById('horenPlayPauseBtn');
  const iconPlay = playBtn ? playBtn.querySelector('.icon-play') : null;
  const iconPause = playBtn ? playBtn.querySelector('.icon-pause') : null;
  const back10Btn = document.getElementById('horenBack10');
  const fwd10Btn = document.getElementById('horenFwd10');
  const scrubber = document.getElementById('horenScrubber');
  const currentTimeEl = document.getElementById('horenCurrentTime');
  const durationEl = document.getElementById('horenDuration');
  const muteBtn = document.getElementById('horenMuteBtn');
  const volSlider = document.getElementById('horenVolumeSlider');
  const fileInput = document.getElementById('horenAudioFile');
  const statusDot = document.getElementById('horenStatusDot');
  const statusText = document.getElementById('horenStatusText');
  const speedBtns = document.querySelectorAll('.horen-speed-btn');

  let isSeeking = false;

  function updatePlayButtonUI() {
    if (!playBtn || !iconPlay || !iconPause) return;
    if (audio.paused) {
      iconPlay.style.display = 'block';
      iconPause.style.display = 'none';
      playBtn.setAttribute('title', 'Wiedergabe starten');
      if (statusDot && statusDot.classList.contains('playing')) {
        statusDot.classList.remove('playing');
        statusDot.classList.add('ready');
      }
    } else {
      iconPlay.style.display = 'none';
      iconPause.style.display = 'block';
      playBtn.setAttribute('title', 'Pause');
      if (statusDot) {
        statusDot.classList.remove('ready');
        statusDot.classList.add('playing');
      }
    }
  }

  if (playBtn) {
    playBtn.onclick = () => {
      if (audio.paused) {
        audio.play().catch(err => {
          console.warn('Playback notice:', err);
          if (statusText) statusText.textContent = 'MP3 nicht gefunden. Bitte MP3-Datei wählen oder in audio/ ablegen.';
        });
      } else {
        audio.pause();
      }
      updatePlayButtonUI();
    };
  }

  if (back10Btn) {
    back10Btn.onclick = () => {
      audio.currentTime = Math.max(0, audio.currentTime - 10);
    };
  }
  if (fwd10Btn) {
    fwd10Btn.onclick = () => {
      const maxTime = audio.duration || 99999;
      audio.currentTime = Math.min(maxTime, audio.currentTime + 10);
    };
  }

  if (scrubber) {
    scrubber.addEventListener('input', () => {
      isSeeking = true;
      if (audio.duration) {
        const previewTime = (parseFloat(scrubber.value) / 100) * audio.duration;
        if (currentTimeEl) currentTimeEl.textContent = formatAudioTime(previewTime);
      }
    });

    scrubber.addEventListener('change', () => {
      if (audio.duration) {
        audio.currentTime = (parseFloat(scrubber.value) / 100) * audio.duration;
      }
      isSeeking = false;
    });
  }

  audio.ontimeupdate = () => {
    if (!isSeeking) {
      if (currentTimeEl) currentTimeEl.textContent = formatAudioTime(audio.currentTime);
      if (scrubber && audio.duration) {
        scrubber.value = (audio.currentTime / audio.duration) * 100;
      }
      updateChapterActiveState(audio.currentTime);
    }
  };

  audio.onloadedmetadata = () => {
    if (durationEl && audio.duration) {
      durationEl.textContent = formatAudioTime(audio.duration);
    }
    if (statusDot) {
      statusDot.className = 'horen-status-dot ready';
    }
    if (statusText && !audio.src.startsWith('blob:')) {
      const srcName = (audio.currentSrc || audio.src || '').split('/').pop() || 'hoeren.mp3';
      statusText.textContent = `Bereit: audio/${srcName}`;
    }
  };

  audio.oncanplay = () => {
    if (statusDot && !statusDot.classList.contains('playing')) {
      statusDot.className = 'horen-status-dot ready';
    }
  };

  audio.onplay = () => updatePlayButtonUI();
  audio.onpause = () => updatePlayButtonUI();
  audio.onended = () => {
    updatePlayButtonUI();
    if (currentTimeEl) currentTimeEl.textContent = '00:00';
    if (scrubber) scrubber.value = 0;
  };

  if (volSlider) {
    volSlider.value = audio.volume;
    volSlider.oninput = () => {
      audio.volume = parseFloat(volSlider.value);
      audio.muted = false;
      if (muteBtn) muteBtn.style.opacity = '1';
    };
  }

  if (muteBtn) {
    muteBtn.onclick = () => {
      audio.muted = !audio.muted;
      muteBtn.style.opacity = audio.muted ? '0.4' : '1';
    };
  }

  speedBtns.forEach(btn => {
    btn.onclick = () => {
      speedBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      audio.playbackRate = parseFloat(btn.dataset.speed || '1.0');
    };
  });

  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        const objUrl = URL.createObjectURL(file);
        audio.src = objUrl;
        audio.load();
        if (statusText) statusText.textContent = `Eigene Datei geladen: ${file.name}`;
        if (statusDot) statusDot.className = 'horen-status-dot ready';
        audio.play().catch(() => {});
      }
    };
  }

  audio.onerror = () => {
    if (statusText && !audio.src.startsWith('blob:')) {
      statusText.textContent = 'Hinweis: MP3 im Ordner audio/ ablegen oder oben auswählen.';
    }
    if (statusDot && !audio.src.startsWith('blob:')) {
      statusDot.className = 'horen-status-dot';
    }
  };

  setupHorenMiniPlayer(audio);
}

/* ---------------- FLOATING MINI AUDIO PLAYER (Hören) ---------------- */
let horenMiniObserver = null;

function getHorenMiniPlayerEl() {
  let el = document.getElementById('horenMiniPlayer');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'horenMiniPlayer';
  el.className = 'horen-mini-player';
  el.setAttribute('dir', 'ltr');
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Audio-Steuerung');
  el.innerHTML = `
    <div class="hmp-info">
      <span class="hmp-dot" id="hmpDot"></span>
      <span class="hmp-title" id="hmpTitle">Hören</span>
      <span class="hmp-time" id="hmpTime">00:00</span>
    </div>
    <div class="hmp-controls">
      <button type="button" class="hmp-btn" id="hmpBack" title="10 Sekunden zurück" aria-label="10 Sekunden zurück">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
      </button>
      <button type="button" class="hmp-btn hmp-play" id="hmpPlay" title="Wiedergabe / Pause" aria-label="Wiedergabe / Pause">
        <svg class="hmp-icon-play" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
        <svg class="hmp-icon-pause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display:none;"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
      </button>
      <button type="button" class="hmp-btn" id="hmpFwd" title="10 Sekunden vor" aria-label="10 Sekunden vor">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
      </button>
    </div>
  `;
  document.body.appendChild(el);

  const curAudio = () => document.getElementById('horenAudioElement');
  el.querySelector('#hmpPlay').addEventListener('click', () => {
    const a = curAudio();
    if (!a) return;
    if (a.paused) a.play().catch(() => {}); else a.pause();
  });
  el.querySelector('#hmpBack').addEventListener('click', () => {
    const a = curAudio();
    if (a) a.currentTime = Math.max(0, a.currentTime - 10);
  });
  el.querySelector('#hmpFwd').addEventListener('click', () => {
    const a = curAudio();
    if (a) a.currentTime = Math.min(a.duration || 99999, a.currentTime + 10);
  });
  return el;
}

function getCurrentHorenChapterLabel(time) {
  const t = testData.find(x => x.isHoren);
  const chapters = (t && t.audioChapters) || [];
  let label = '';
  chapters.forEach(ch => {
    const start = ch.time !== undefined ? ch.time : ch.start;
    if (start !== undefined && time >= start) {
      label = ch.title || ch.label || label;
    }
  });
  return label || 'Hören';
}

function updateHorenMiniPlayer(audio) {
  const el = document.getElementById('horenMiniPlayer');
  if (!el || !audio) return;
  const playIcon = el.querySelector('.hmp-icon-play');
  const pauseIcon = el.querySelector('.hmp-icon-pause');
  const dot = el.querySelector('#hmpDot');
  const isPlaying = !audio.paused;
  if (playIcon) playIcon.style.display = isPlaying ? 'none' : 'block';
  if (pauseIcon) pauseIcon.style.display = isPlaying ? 'block' : 'none';
  if (dot) dot.classList.toggle('playing', isPlaying);
  const timeEl = el.querySelector('#hmpTime');
  if (timeEl) timeEl.textContent = formatAudioTime(audio.currentTime || 0);
  const titleEl = el.querySelector('#hmpTitle');
  if (titleEl) {
    const label = getCurrentHorenChapterLabel(audio.currentTime || 0);
    if (titleEl.textContent !== label) {
      titleEl.textContent = label;
      titleEl.title = label;
    }
  }
}

function setHorenMiniVisible(visible) {
  const el = document.getElementById('horenMiniPlayer');
  if (el) el.classList.toggle('visible', !!visible);
}
window.setHorenMiniVisible = setHorenMiniVisible;

function setupHorenMiniPlayer(audio) {
  getHorenMiniPlayerEl();
  ['play', 'pause', 'timeupdate', 'ended', 'loadedmetadata'].forEach(evt => {
    audio.addEventListener(evt, () => updateHorenMiniPlayer(audio));
  });
  updateHorenMiniPlayer(audio);

  const deck = document.getElementById('horenAudioDeck');
  if (horenMiniObserver) {
    horenMiniObserver.disconnect();
    horenMiniObserver = null;
  }
  if (deck && typeof IntersectionObserver !== 'undefined') {
    horenMiniObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const horenActive = !!document.getElementById('horenAudioElement');
        setHorenMiniVisible(horenActive && !entry.isIntersecting);
      });
    }, { threshold: 0 });
    horenMiniObserver.observe(deck);
  }
}

window.selectHorenAnswer = function(qid, val) {
  const t = testData.find(x => x.isHoren);
  const q = t?.questions?.find(x => x.id === qid);

  if (q && revealedTeils.has(`horen-${q.teilPart}`)) {
    return;
  }

  userAnswers[qid] = val;
  const card = document.getElementById(`question-card-${qid}`);
  if (card) {
    card.classList.add('answered');
    card.querySelectorAll('.tf-btn, .option-pill, .speaker-btn').forEach(btn => {
      if (btn.dataset.val === String(val)) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }
  renderTabs();
  updateProgress();
  saveSession();
  if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
    window.B1ReadinessPlanner.trackActivity('horen-answer', { testId: currentTest && currentTest.id, qid });
  }

  if (q && q.teilPart && t) {
    const partNum = q.teilPart;
    const isRevealed = revealedTeils.has(`horen-${partNum}`);
    if (!isRevealed) {
      const partQs = t.questions.filter(item => item.teilPart === partNum);
      const isComplete = partQs.every(item => userAnswers[item.id] !== undefined && userAnswers[item.id] !== '');
      const footerEl = document.getElementById(`horen-teil-footer-${partNum}`);
      if (footerEl) {
        if (isComplete) {
          footerEl.innerHTML = renderHorenTeilCompletionBannerHtml(partNum);
          footerEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          const isAr = questionsLang === 'ar';
          const isFr = questionsLang === 'fr';
          const msg = isAr
            ? `🎯 أحسنتِ! تم إكمال الجزء ${partNum}. اضغطي على «إظهار الحلول والشرح» لرؤية التصحيح.`
            : (isFr
              ? `🎯 Bravo ! Partie ${partNum} terminée. Cliquez sur « Afficher les réponses » pour voir la correction.`
              : `🎯 Prima! Teil ${partNum} ausgefüllt. Klicken Sie auf „Lösungen & Erklärungen anzeigen“, um die Auswertung zu sehen.`);
          showEvidenceToast(msg);
        } else {
          const ansCount = partQs.filter(item => userAnswers[item.id] !== undefined && userAnswers[item.id] !== '').length;
          footerEl.innerHTML = `<div class="horen-teil-progress-hint">${ansCount} ${questionsLang === 'ar' ? `من ${partQs.length} مجاب عليها` : (questionsLang === 'fr' ? `sur ${partQs.length} répondues` : `von ${partQs.length} Aufgaben beantwortet`)}</div>`;
        }
      }
    }
  }
};

function renderHorenQuestionCard(q) {
  const val = userAnswers[q.id];
  const isAnswered = val !== undefined && val !== '';
  const isFlagged = flaggedQuestions.has(q.id);
  const isAr = questionsLang === 'ar';
  const trPart = getTrPart(currentTest.id, 6, questionsLang);
  const trQ = trPart?.questions?.[q.id];

  const qText = trQ?.text?.[questionsLang] || trQ?.[questionsLang] || q.text;
  const rawOpts = resolveTrOptions(trQ, questionsLang, q.options);

  const isRevealed = revealedTeils.has(`horen-${q.teilPart}`);
  const isCorrect = isRevealed && isAnswered && isMatchOrTfCorrect(val, q.answer);
  const correctTargetLabel = isAr ? 'الحل الصحيح' : (questionsLang === 'fr' ? 'Bonne réponse' : 'Richtige Lösung');

  let evalBadgeHtml = '';
  let evaluatedClass = '';

  if (isRevealed) {
    evaluatedClass = isCorrect ? 'evaluated-correct' : 'evaluated-wrong';
    evalBadgeHtml = `<span class="eval-badge ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? (isAr ? '✓ صحيح (+1)' : (questionsLang === 'fr' ? '✓ Correct (+1)' : '✓ Richtig (+1)')) : (isAr ? '✗ خطأ (0)' : (questionsLang === 'fr' ? '✗ Faux (0)' : '✗ Falsch (0)'))}</span>`;
  }

  let optionsHtml = '';

  if (q.type === 'tf') {
    const isRichtig = String(val).toLowerCase() === 'richtig';
    const isFalsch = String(val).toLowerCase() === 'falsch';
    const trueLabel = isAr ? 'صحيح' : (questionsLang === 'fr' ? 'Vrai' : 'Richtig');
    const falseLabel = isAr ? 'خطأ' : (questionsLang === 'fr' ? 'Faux' : 'Falsch');

    let richtigClass = '';
    let falschClass = '';
    let richtigTag = '';
    let falschTag = '';

    if (isRevealed) {
      if (isRichtig) {
        richtigClass = isCorrect ? 'active is-selected-correct' : 'active is-selected-wrong';
      }
      if (isFalsch) {
        falschClass = isCorrect ? 'active is-selected-correct' : 'active is-selected-wrong';
      }
      if (String(q.answer).toLowerCase() === 'richtig' && !isRichtig) {
        richtigClass += ' is-target-correct';
        richtigTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
      } else if (String(q.answer).toLowerCase() === 'falsch' && !isFalsch) {
        falschClass += ' is-target-correct';
        falschTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
      }
    } else {
      richtigClass = isRichtig ? 'active' : '';
      falschClass = isFalsch ? 'active' : '';
    }

    optionsHtml = `
      <div class="tf-options-group">
        <button type="button" class="tf-btn ${richtigClass}" data-val="richtig" onclick="${isRevealed ? '' : `selectHorenAnswer('${q.id}', 'richtig')`}" ${isRevealed ? 'disabled' : ''}>
          <span class="radio-dot"></span> ${trueLabel} ${richtigTag}
        </button>
        <button type="button" class="tf-btn ${falschClass}" data-val="falsch" onclick="${isRevealed ? '' : `selectHorenAnswer('${q.id}', 'falsch')`}" ${isRevealed ? 'disabled' : ''}>
          <span class="radio-dot"></span> ${falseLabel} ${falschTag}
        </button>
      </div>
    `;
  } else if (q.type === 'mcq') {
    const letters = ['a', 'b', 'c'];
    const ansMap = { a: 0, b: 1, c: 2 };
    const idxVal = typeof val === 'number' ? val : (val !== undefined && val !== '' ? (ansMap[String(val).toLowerCase()] ?? parseInt(val, 10)) : null);
    const correctIdx = typeof q.answer === 'number' ? q.answer : (ansMap[String(q.answer).toLowerCase()] ?? parseInt(q.answer, 10));

    optionsHtml = `
      <div class="mcq-options-group">
        ${rawOpts.map((opt, i) => {
          const isSelected = idxVal === i;
          let pillClass = '';
          let targetTag = '';

          if (isRevealed) {
            const isTarget = correctIdx === i;
            if (isSelected) {
              pillClass = isCorrect ? 'active is-selected-correct' : 'active is-selected-wrong';
            } else if (isTarget) {
              pillClass = 'is-target-correct';
              targetTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
            }
          } else {
            pillClass = isSelected ? 'active' : '';
          }

          return `
            <button type="button" class="option-pill ${pillClass}" data-val="${i}" onclick="${isRevealed ? '' : `selectHorenAnswer('${q.id}', ${i})`}" ${isRevealed ? 'disabled' : ''}>
              <span class="option-letter">${letters[i]}</span>
              <span class="option-text">${opt}</span>
              ${targetTag}
            </button>
          `;
        }).join('')}
      </div>
    `;
  } else if (q.type === 'speaker') {
    const letters = ['a', 'b', 'c'];
    const idxVal = typeof val === 'number' ? val : (val !== undefined && val !== '' ? parseInt(val, 10) : null);
    const ansMap = { a: 0, b: 1, c: 2 };
    const correctIdx = typeof q.answer === 'number' ? q.answer : (ansMap[String(q.answer).toLowerCase()] ?? parseInt(q.answer, 10));

    const horenPart = testData.find(x => x.isHoren);
    const sec4Speakers = horenPart?.horenSections?.[3]?.speakers?.map(s => s.name);
    let speakerNames = resolveTrOptions(trQ, questionsLang, q.options) || sec4Speakers || ['a', 'b', 'c'];
    if (currentTest.id === 'modellsatz-1') {
      if (isAr) {
        speakerNames = ['منسق الحوار (Moderator)', 'دانا شنايدر (Dana Schneider)', 'فلوريان بادر (Florian Bader)'];
      } else if (questionsLang === 'fr') {
        speakerNames = ['Le modérateur', 'Dana Schneider', 'Florian Bader'];
      }
    } else if (currentTest.id === 'modellsatz-2') {
      if (isAr) {
        speakerNames = ['المذيعة (Moderatorin)', 'البروفيسور فريدنتال (Friedenthal)', 'السيدة نيلسن (Nielsen)'];
      } else if (questionsLang === 'fr') {
        speakerNames = ['La présentatrice (Moderatorin)', 'Prof. Friedenthal', 'Mme Nielsen'];
      }
    }

    optionsHtml = `
      <div class="speaker-options-group">
        ${speakerNames.map((spk, i) => {
          const isSelected = idxVal === i;
          let btnClass = '';
          let targetTag = '';

          if (isRevealed) {
            const isTarget = correctIdx === i;
            if (isSelected) {
              btnClass = isCorrect ? 'active is-selected-correct' : 'active is-selected-wrong';
            } else if (isTarget) {
              btnClass = 'is-target-correct';
              targetTag = `<span class="correct-target-tag">✓ ${correctTargetLabel}</span>`;
            }
          } else {
            btnClass = isSelected ? 'active' : '';
          }

          return `
            <button type="button" class="speaker-btn ${btnClass}" data-val="${i}" onclick="${isRevealed ? '' : `selectHorenAnswer('${q.id}', ${i})`}" ${isRevealed ? 'disabled' : ''}>
              <span class="speaker-code-badge">${letters[i]}</span>
              <span class="speaker-name">${spk}</span>
              ${targetTag}
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  const pinAudioBtnHtml = (isRevealed && q.audioStart !== undefined)
    ? `<button type="button" class="flag-btn pin-evidence-header-btn" onclick="highlightEvidence('${q.id}')" title="${isAr ? 'تشغيل المقطع الصوتي المطابق' : (questionsLang === 'fr' ? 'Écouter l\'extrait audio' : 'Audio-Stelle abspielen')}">${ICON_HEADPHONES_SVG}</button>`
    : '';

  return `
    <div class="question-card horen-q-card ${isAnswered ? 'answered' : ''} ${evaluatedClass}" id="question-card-${q.id}" data-qid="${q.id}">
      <div class="question-header">
        <span class="q-number">${q.num}</span>
        <div class="q-title">${qText} ${evalBadgeHtml}</div>
        <div style="display:flex; align-items:center; gap:4px;">
          ${pinAudioBtnHtml}
          <button type="button" class="flag-btn ${isFlagged ? 'flagged' : ''}" onclick="toggleFlag('${q.id}')" title="Aufgabe vormerken">${ICON_STAR_SVG}</button>
        </div>
      </div>
      <div class="q-card-body">
        ${optionsHtml}
      </div>
      ${isRevealed ? renderExplanationBoxHtml(q, val, isCorrect) : ''}
    </div>
  `;
}

function buildHorenTeilsHtml(t) {
  const isAr = questionsLang === 'ar';
  const trPart = getTrPart(currentTest.id, t.id, questionsLang);

  const sec1 = t.horenSections?.[0] || {};
  const sec2 = t.horenSections?.[1] || {};
  const sec3 = t.horenSections?.[2] || {};
  const sec4 = t.horenSections?.[3] || {};

  const t1Title = trPart?.teile?.['1']?.title?.[questionsLang] || sec1.title || 'Fünf kurze Texte · Aufgaben 1 bis 10';
  const t1Desc = trPart?.teile?.['1']?.desc?.[questionsLang] || sec1.intro || 'Sie hören nun fünf kurze Texte. Sie hören jeden Text zweimal. Zu jedem Text lösen Sie zwei Aufgaben. Wählen Sie bei jeder Aufgabe die richtige Lösung. Lesen Sie zuerst das Beispiel. Dazu haben Sie 10 Sekunden Zeit.';

  const t2Title = trPart?.teile?.['2']?.title?.[questionsLang] || (sec2.context ? `${sec2.context} · ${sec2.badge || 'Aufgaben 11 bis 15'}` : (sec2.title || 'Aufgaben 11 bis 15'));
  const t2Desc = trPart?.teile?.['2']?.desc?.[questionsLang] || sec2.intro || 'Sie hören nun einen Text. Sie hören den Text einmal. Dazu lösen Sie fünf Aufgaben. Wählen Sie bei jeder Aufgabe die richtige Lösung a, b oder c. Lesen Sie jetzt die Aufgaben 11 bis 15. Dazu haben Sie 60 Sekunden Zeit.';
  const t2Sit = trPart?.teile?.['2']?.context?.[questionsLang] || sec2.context || (isAr ? 'أنت تشارك في جولة إرشادية داخل متحف مدينة ميونخ.' : (questionsLang === 'fr' ? 'Vous participez à une visite guidée du musée de la ville de Munich.' : 'Sie nehmen an einer Führung durch das Münchner Stadtmuseum teil.'));

  const t3Title = trPart?.teile?.['3']?.title?.[questionsLang] || (sec3.context ? `${sec3.context} · ${sec3.badge || 'Aufgaben 16 bis 22'}` : (sec3.title || 'Aufgaben 16 bis 22'));
  const t3Desc = trPart?.teile?.['3']?.desc?.[questionsLang] || sec3.intro || 'Sie hören nun ein Gespräch. Sie hören das Gespräch einmal. Dazu lösen Sie sieben Aufgaben. Wählen Sie: Sind die Aussagen Richtig oder Falsch? Lesen Sie jetzt die Aufgaben 16 bis 22. Dazu haben Sie 60 Sekunden Zeit.';
  const t3Sit = trPart?.teile?.['3']?.context?.[questionsLang] || sec3.context || (isAr ? 'أنت في موقف للحافلات وتستمع إلى رجل وامرأة يتحدثان عن حفل.' : (questionsLang === 'fr' ? 'Vous êtes à un arrêt de bus et entendez un homme et une femme parler d\'une fête.' : 'Sie sind an einer Bushaltestelle und hören, wie sich ein Mann und eine Frau über ein Fest unterhalten.'));

  const t4Title = trPart?.teile?.['4']?.title?.[questionsLang] || (sec4.context ? `${sec4.context} · ${sec4.badge || 'Aufgaben 23 bis 30'}` : (sec4.title || 'Aufgaben 23 bis 30'));
  const t4Desc = trPart?.teile?.['4']?.desc?.[questionsLang] || sec4.intro || 'Sie hören nun eine Diskussion. Sie hören die Diskussion zweimal. Dazu lösen Sie acht Aufgaben. Ordnen Sie die Aussagen zu: Wer sagt was? Lesen Sie jetzt die Aussagen 23 bis 30. Dazu haben Sie 60 Sekunden Zeit.';
  const t4Sit = trPart?.teile?.['4']?.context?.[questionsLang] || sec4.context || (isAr
    ? 'برنامج «نقاش المساء»: يناقش منسق الحوار مع الوالدين دانا شنايدر وفلوريان بادر حول موضوع: هل ينبغي للأطفال الصغار الذهاب إلى دار الحضانة؟'
    : (questionsLang === 'fr'
      ? 'Émission « Discussion du soir » : Le modérateur débat avec les parents Dana Schneider et Florian Bader sur le thème : Les jeunes enfants devraient-ils aller en crèche ?'
      : 'Der Moderator diskutiert mit den Eltern Dana Schneider und Florian Bader zum Thema: Sollen kleine Kinder in die Kinderkrippe gehen?'));

  const exampleBadge = isAr ? 'مثال' : (questionsLang === 'fr' ? 'Exemple' : 'Beispiel');
  const richtigLabel = isAr ? 'صحيح' : (questionsLang === 'fr' ? 'Vrai' : 'Richtig');
  const falschLabel = isAr ? 'خطأ' : (questionsLang === 'fr' ? 'Faux' : 'Falsch');

  const ex01 = sec1.example?.ex01 || {
    num: "01",
    text: isAr ? 'يقترح فرانك على يان السفر إلى صقلية بالطائرة.' : (questionsLang === 'fr' ? 'Frank propose à Jan de prendre l\'avion pour la Sicile.' : 'Frank schlägt Jan vor, nach Sizilien zu fliegen.'),
    type: "tf",
    answer: "falsch"
  };
  const ex02 = sec1.example?.ex02 || {
    num: "02",
    text: isAr ? 'أين يفضل يان قضاء المبيت؟' : (questionsLang === 'fr' ? 'Où Jan préfère-t-il passer la nuit ?' : 'Wo möchte Frank am liebsten übernachten?'),
    type: "mcq",
    options: isAr ? ['عند الأقارب', 'في الفندق', 'في الخيمة'] : (questionsLang === 'fr' ? ['chez des proches', 'à l\'hôtel', 'sous la tente'] : ['bei Verwandten', 'im Hotel', 'im Zelt']),
    answer: 2
  };

  const rawSpeakers = sec4.speakers || [
    { code: "a", name: isAr ? 'منسق الحوار' : (questionsLang === 'fr' ? 'Le modérateur' : 'Moderator') },
    { code: "b", name: isAr ? 'دانا شنايدر' : (questionsLang === 'fr' ? 'Dana Schneider' : 'Dana Schneider') },
    { code: "c", name: isAr ? 'فلوريان بادر' : (questionsLang === 'fr' ? 'Florian Bader' : 'Florian Bader') }
  ];
  const speakers = rawSpeakers.map((spk, idx) => {
    if (typeof spk === 'string') {
      return { code: String.fromCharCode(97 + idx), name: spk };
    }
    return spk;
  });

  const ex0 = sec4.example || {
    num: "0",
    text: isAr ? 'بالنسبة للأطفال الصغار، فإن السنوات الثلاث الأولى مهمة جداً.' : (questionsLang === 'fr' ? 'Pour les jeunes enfants, les trois premières années sind sehr wichtig.' : 'Für kleine Kinder sind die ersten drei Jahre sehr wichtig.'),
    answerCode: "b",
    answerSpeaker: "Dana Schneider"
  };
  const ex0Num = (ex0 && ex0.num !== undefined) ? ex0.num : "0";

  if (t && Array.isArray(t.questions)) {
    t.questions.forEach((q, idx) => {
      const num = (q.num !== undefined && !isNaN(Number(q.num)))
        ? Number(q.num)
        : (parseInt(String(q.num || q.id).replace(/\D/g, ''), 10) || (idx + 1));
      if (q.num === undefined || isNaN(Number(q.num))) {
        q.num = num;
      }
      if (!q.teilPart) {
        if (num <= 10) q.teilPart = 1;
        else if (num <= 15) q.teilPart = 2;
        else if (num <= 22) q.teilPart = 3;
        else q.teilPart = 4;
      }
      if (q.teilPart === 1 && !q.textNum) {
        q.textNum = Math.ceil(num / 2);
      }
    });
  }

  const q1 = t.questions.filter(q => q.teilPart === 1);
  const q2 = t.questions.filter(q => q.teilPart === 2);
  const q3 = t.questions.filter(q => q.teilPart === 3);
  const q4 = t.questions.filter(q => q.teilPart === 4);

  const a1 = q1.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  const a2 = q2.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  const a3 = q3.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  const a4 = q4.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;

  const isComplete1 = a1 === q1.length && q1.length > 0;
  const isComplete2 = a2 === q2.length && q2.length > 0;
  const isComplete3 = a3 === q3.length && q3.length > 0;
  const isComplete4 = a4 === q4.length && q4.length > 0;

  const isRev1 = revealedTeils.has('horen-1');
  const isRev2 = revealedTeils.has('horen-2');
  const isRev3 = revealedTeils.has('horen-3');
  const isRev4 = revealedTeils.has('horen-4');

  const revealBtnLabel = isAr ? '💡 إظهار الحلول والشرح' : (questionsLang === 'fr' ? '💡 Afficher les réponses' : '💡 Lösungen anzeigen');
  const hideBtnLabel = isAr ? '🙈 إخفاء الحلول' : (questionsLang === 'fr' ? '🙈 Masquer' : '🙈 Ausblenden');

  return `
      <!-- Teil 1 -->
      <section class="horen-teil-section" id="horen-teil-1">
        <div class="horen-teil-header">
          <div class="horen-teil-pill">${isAr ? 'الجزء 1' : (questionsLang === 'fr' ? 'Partie 1' : 'Teil 1')}</div>
          <div class="horen-teil-header-text">
            <h3 class="horen-teil-title">${t1Title}</h3>
            <p class="horen-teil-desc">${t1Desc}</p>
          </div>
          <div class="horen-teil-header-actions">
            ${isRev1
              ? `<button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(1)">${hideBtnLabel}</button>`
              : `<button type="button" class="btn btn-sm ${isComplete1 ? 'btn-primary' : 'btn-outline'}" onclick="revealHorenTeilSolutions(1)">${revealBtnLabel}</button>`
            }
          </div>
        </div>

        ${isRev1 ? renderHorenTeilScoreBannerHtml(1) : ''}

        ${sec1.hasExample === false ? '' : `
        <div class="example-box horen-example">
          <div class="example-badge">${exampleBadge} (${ex01.num} & ${ex02.num})</div>
          <div class="horen-ex-item">
            <div class="horen-ex-q"><strong>${ex01.num}</strong> ${ex01.text}</div>
            <div class="horen-ex-options">
              <span class="ex-option-pill ${ex01.answer === 'richtig' ? 'selected' : ''}">${richtigLabel}${ex01.answer === 'richtig' ? ' ✓' : ''}</span>
              <span class="ex-option-pill ${ex01.answer === 'falsch' ? 'selected' : ''}">${falschLabel}${ex01.answer === 'falsch' ? ' ✓' : ''}</span>
            </div>
          </div>
          <div class="horen-ex-item" style="margin-top:10px;">
            <div class="horen-ex-q"><strong>${ex02.num}</strong> ${ex02.text}</div>
            <div class="horen-ex-options">
              ${(ex02.options || []).map((opt, i) => `
                <span class="ex-option-pill ${ex02.answer === i ? 'selected' : ''}">${['a', 'b', 'c'][i]}) ${opt}${ex02.answer === i ? ' ✓' : ''}</span>
              `).join('')}
            </div>
          </div>
        </div>`}

        ${[1, 2, 3, 4, 5].map(textNum => {
          const qsForText = t.questions.filter(q => q.teilPart === 1 && q.textNum === textNum);
          const labelText = isAr ? `النص ${textNum}` : (questionsLang === 'fr' ? `Texte ${textNum}` : `Text ${textNum}`);
          return `
            <div class="horen-text-group">
              <div class="horen-text-label">${labelText}</div>
              <div class="horen-text-cards">
                ${qsForText.map(q => renderHorenQuestionCard(q)).join('')}
              </div>
            </div>
          `;
        }).join('')}

        <div class="horen-teil-footer" id="horen-teil-footer-1">
          ${isRev1
            ? renderHorenTeilFooterActionsHtml(1)
            : (isComplete1
              ? renderHorenTeilCompletionBannerHtml(1)
              : `<div class="horen-teil-progress-hint">${a1} ${isAr ? `من ${q1.length} مجاب عليها` : (questionsLang === 'fr' ? `sur ${q1.length} répondues` : `von ${q1.length} Aufgaben beantwortet`)}</div>`
            )
          }
        </div>
      </section>

      <!-- Teil 2 -->
      <section class="horen-teil-section" id="horen-teil-2">
        <div class="horen-teil-header">
          <div class="horen-teil-pill">${isAr ? 'الجزء 2' : (questionsLang === 'fr' ? 'Partie 2' : 'Teil 2')}</div>
          <div class="horen-teil-header-text">
            <h3 class="horen-teil-title">${t2Title}</h3>
            <p class="horen-teil-desc">${t2Desc}</p>
          </div>
          <div class="horen-teil-header-actions">
            ${isRev2
              ? `<button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(2)">${hideBtnLabel}</button>`
              : `<button type="button" class="btn btn-sm ${isComplete2 ? 'btn-primary' : 'btn-outline'}" onclick="revealHorenTeilSolutions(2)">${revealBtnLabel}</button>`
            }
          </div>
        </div>

        ${isRev2 ? renderHorenTeilScoreBannerHtml(2) : ''}

        <div class="horen-context-card">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span><strong>${isAr ? 'الموقف والسياق:' : (questionsLang === 'fr' ? 'Situation :' : 'Situation:')}</strong> ${t2Sit}</span>
        </div>

        <div class="horen-questions-list">
          ${q2.map(q => renderHorenQuestionCard(q)).join('')}
        </div>

        <div class="horen-teil-footer" id="horen-teil-footer-2">
          ${isRev2
            ? renderHorenTeilFooterActionsHtml(2)
            : (isComplete2
              ? renderHorenTeilCompletionBannerHtml(2)
              : `<div class="horen-teil-progress-hint">${a2} ${isAr ? `من ${q2.length} مجاب عليها` : (questionsLang === 'fr' ? `sur ${q2.length} répondues` : `von ${q2.length} Aufgaben beantwortet`)}</div>`
            )
          }
        </div>
      </section>

      <!-- Teil 3 -->
      <section class="horen-teil-section" id="horen-teil-3">
        <div class="horen-teil-header">
          <div class="horen-teil-pill">${isAr ? 'الجزء 3' : (questionsLang === 'fr' ? 'Partie 3' : 'Teil 3')}</div>
          <div class="horen-teil-header-text">
            <h3 class="horen-teil-title">${t3Title}</h3>
            <p class="horen-teil-desc">${t3Desc}</p>
          </div>
          <div class="horen-teil-header-actions">
            ${isRev3
              ? `<button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(3)">${hideBtnLabel}</button>`
              : `<button type="button" class="btn btn-sm ${isComplete3 ? 'btn-primary' : 'btn-outline'}" onclick="revealHorenTeilSolutions(3)">${revealBtnLabel}</button>`
            }
          </div>
        </div>

        ${isRev3 ? renderHorenTeilScoreBannerHtml(3) : ''}

        <div class="horen-context-card">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span><strong>${isAr ? 'الموقف والسياق:' : (questionsLang === 'fr' ? 'Situation :' : 'Situation:')}</strong> ${t3Sit}</span>
        </div>

        ${sec3.example ? `
        <div class="example-box horen-example" style="margin-top:14px;">
          <div class="example-badge">${exampleBadge} (${sec3.example.num})</div>
          <div class="horen-ex-item">
            <div class="horen-ex-q"><strong>${sec3.example.num}</strong> ${sec3.example.text}</div>
            <div class="horen-ex-options">
              <span class="ex-option-pill ${sec3.example.answer === 'richtig' ? 'selected' : ''}">${richtigLabel}${sec3.example.answer === 'richtig' ? ' ✓' : ''}</span>
              <span class="ex-option-pill ${sec3.example.answer === 'falsch' ? 'selected' : ''}">${falschLabel}${sec3.example.answer === 'falsch' ? ' ✓' : ''}</span>
            </div>
          </div>
        </div>
        ` : ''}

        <div class="horen-questions-list" style="${sec3.example ? 'margin-top:18px;' : ''}">
          ${q3.map(q => renderHorenQuestionCard(q)).join('')}
        </div>

        <div class="horen-teil-footer" id="horen-teil-footer-3">
          ${isRev3
            ? renderHorenTeilFooterActionsHtml(3)
            : (isComplete3
              ? renderHorenTeilCompletionBannerHtml(3)
              : `<div class="horen-teil-progress-hint">${a3} ${isAr ? `من ${q3.length} مجاب عليها` : (questionsLang === 'fr' ? `sur ${q3.length} répondues` : `von ${q3.length} Aufgaben beantwortet`)}</div>`
            )
          }
        </div>
      </section>

      <!-- Teil 4 -->
      <section class="horen-teil-section" id="horen-teil-4">
        <div class="horen-teil-header">
          <div class="horen-teil-pill">${isAr ? 'الجزء 4' : (questionsLang === 'fr' ? 'Partie 4' : 'Teil 4')}</div>
          <div class="horen-teil-header-text">
            <h3 class="horen-teil-title">${t4Title}</h3>
            <p class="horen-teil-desc">${t4Desc}</p>
          </div>
          <div class="horen-teil-header-actions">
            ${isRev4
              ? `<button type="button" class="btn btn-sm btn-outline" onclick="hideHorenTeilSolutions(4)">${hideBtnLabel}</button>`
              : `<button type="button" class="btn btn-sm ${isComplete4 ? 'btn-primary' : 'btn-outline'}" onclick="revealHorenTeilSolutions(4)">${revealBtnLabel}</button>`
            }
          </div>
        </div>

        ${isRev4 ? renderHorenTeilScoreBannerHtml(4) : ''}

        <div class="horen-context-card">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/></svg>
          <span><strong>${isAr ? 'برنامج إذاعي:' : (questionsLang === 'fr' ? 'Émission radiophonique :' : 'Radiosendung:')}</strong> ${t4Sit}</span>
        </div>

        <div class="horen-speakers-legend">
          ${speakers.map(spk => `
            <div class="speaker-legend-pill"><span class="speaker-code">${spk.code}</span> ${spk.name}</div>
          `).join('')}
        </div>

        <div class="example-box horen-example" style="margin-top:14px;">
          <div class="example-badge">${exampleBadge} (${ex0Num})</div>
          <div class="horen-ex-item">
            <div class="horen-ex-q"><strong>${ex0Num}</strong> ${ex0.text}</div>
            <div class="horen-ex-options">
              ${speakers.map((spk, i) => {
                const isSelected = ex0.answerCode === spk.code || ex0.answer === i || ex0.answer === spk.code || ex0.answerSpeaker === spk.name;
                return `
                  <span class="ex-option-pill ${isSelected ? 'selected' : ''}">${spk.code}) ${spk.name}${isSelected ? ' ✓' : ''}</span>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="horen-questions-list" style="margin-top:18px;">
          ${q4.map(q => renderHorenQuestionCard(q)).join('')}
        </div>

        <div class="horen-teil-footer" id="horen-teil-footer-4">
          ${isRev4
            ? renderHorenTeilFooterActionsHtml(4)
            : (isComplete4
              ? renderHorenTeilCompletionBannerHtml(4)
              : `<div class="horen-teil-progress-hint">${a4} ${isAr ? `من ${q4.length} مجاب عليها` : (questionsLang === 'fr' ? `sur ${q4.length} répondues` : `von ${q4.length} Aufgaben beantwortet`)}</div>`
            )
          }
        </div>
      </section>
  `;
}

function renderHoren(t) {
  const panel = document.getElementById('questionsPanel');
  if (!panel) return;

  const isAr = questionsLang === 'ar';
  const trPart = getTrPart(currentTest.id, t.id, questionsLang);
  const instructionsText = trPart?.instructions?.[questionsLang] || t.instructions;

  if (isAr) {
    panel.classList.add('lang-ar');
    panel.setAttribute('dir', 'rtl');
    panel.setAttribute('lang', 'ar');
  } else {
    panel.classList.remove('lang-ar');
    panel.setAttribute('dir', 'ltr');
    panel.setAttribute('lang', questionsLang);
  }

  const badgeText = isAr ? '🎧 قسم الاستماع · 40 دقيقة' : (questionsLang === 'fr' ? '🎧 MODULE COMPRÉHENSION ORALE · 40 MINUTES' : '🎧 MODUL HÖREN · 40 MINUTEN');
  const mainTitleText = isAr ? 'شهادة جوته / ÖSD B1 — فهم المسموع' : (questionsLang === 'fr' ? 'Goethe / ÖSD Certificat B1 — Compréhension orale' : 'Goethe / ÖSD Zertifikat B1 — Hörverstehen');

  const existingSticky = panel.querySelector('.horen-sticky-header');
  const existingContainer = panel.querySelector('.horen-teils-container');

  if (existingSticky && existingContainer) {
    const badgeEl = existingSticky.querySelector('.horen-badge');
    if (badgeEl) badgeEl.textContent = badgeText;
    const titleEl = existingSticky.querySelector('.horen-main-title');
    if (titleEl) titleEl.textContent = mainTitleText;
    const instrEl = existingSticky.querySelector('.horen-instructions');
    if (instrEl) instrEl.textContent = instructionsText;
    existingSticky.querySelectorAll('.lang-switch-group button').forEach(b => {
      b.classList.toggle('active', b.dataset.lang === questionsLang);
    });
    existingContainer.innerHTML = buildHorenTeilsHtml(t);
    return;
  }

  let html = `
    <div class="horen-sticky-header">
      <div class="horen-header-top">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <div class="horen-badge">${badgeText}</div>
            <h2 class="horen-main-title">${mainTitleText}</h2>
            <p class="horen-instructions">${instructionsText}</p>
            ${(window.B1TrapsTrainer && typeof window.B1TrapsTrainer.getStrategyBannerHtml === 'function') ? window.B1TrapsTrainer.getStrategyBannerHtml(6) : ''}
          </div>
          ${renderLangSwitcherHtml('questions', questionsLang)}
        </div>
      </div>

      <div class="horen-audio-deck" id="horenAudioDeck" dir="ltr">
        <div class="horen-deck-top">
          <div class="horen-deck-status">
            <span class="horen-status-dot" id="horenStatusDot"></span>
            <span class="horen-status-text" id="horenStatusText">Audioquelle: ${t.audioSrc || 'audio/hoeren.mp3'}</span>
          </div>
          <div class="horen-file-select-wrap">
            <label for="horenAudioFile" class="horen-file-btn" title="MP3-Datei von Ihrem Computer auswählen">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              <span>MP3 vom PC wählen</span>
            </label>
            <input type="file" id="horenAudioFile" accept="audio/*" style="display:none;">
          </div>
        </div>

        <div class="horen-deck-controls">
          <button type="button" class="horen-skip-btn" id="horenBack10" title="10 Sekunden zurück">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
            <span>-10s</span>
          </button>
          <button type="button" class="horen-play-btn" id="horenPlayPauseBtn" title="Wiedergabe starten">
            <svg class="icon-play" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
            <svg class="icon-pause" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="display:none;"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          </button>
          <button type="button" class="horen-skip-btn" id="horenFwd10" title="10 Sekunden vor">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            <span>+10s</span>
          </button>

          <div class="horen-scrubber-wrap">
            <div class="horen-time-badge" id="horenCurrentTime">00:00</div>
            <input type="range" class="horen-scrubber" id="horenScrubber" min="0" max="100" value="0" step="0.1" title="Fortschritt">
            <div class="horen-time-badge horen-time-duration" id="horenDuration">--:--</div>
          </div>

          <div class="horen-deck-extra">
            <button type="button" class="horen-icon-tool" id="horenMuteBtn" title="Ton an / aus">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
            </button>
            <input type="range" class="horen-vol-slider" id="horenVolumeSlider" min="0" max="1" step="0.05" value="1" title="Lautstärke">

            <div class="horen-speed-group">
              <button type="button" class="horen-speed-btn" data-speed="0.8">0.8x</button>
              <button type="button" class="horen-speed-btn active" data-speed="1.0">1.0x</button>
              <button type="button" class="horen-speed-btn" data-speed="1.2">1.2x</button>
            </div>
          </div>
        </div>

        <div class="horen-jump-strip">
          <span class="horen-jump-label">${isAr ? 'الفصول:' : 'Kapitel:'}</span>
          ${(t.audioChapters && t.audioChapters.length ? t.audioChapters : [
            { time: 0, label: "00:00 Einleitung" },
            { time: 40, label: "00:40 Beispiel" },
            { time: 122, label: "02:02 Teil 1 (Texte 1–5)" },
            { time: 652, label: "10:52 Teil 2" },
            { time: 917, label: "15:17 Teil 3" },
            { time: 1230, label: "20:30 Teil 4" }
          ]).map((ch, idx) => `
            <button type="button" class="horen-ch-btn ${idx === 0 ? 'active' : ''}" onclick="seekHorenAudio(${ch.time})">${ch.label}</button>
          `).join('')}
        </div>

        <div class="horen-deck-tip">
          💡 <strong>Lokale MP3:</strong> Sie können Ihre Audiodatei als <code>${t.audioSrc || 'audio/hoeren.mp3'}</code> im Projektordner ablegen (wird automatisch geladen) oder oben auf <em>„MP3 vom PC wählen“</em> klicken.
        </div>

        <audio id="horenAudioElement" preload="metadata">
          ${t.audioSrc ? `<source src="${t.audioSrc}" type="audio/mpeg">` : ''}
          ${(t.audioFallbacks || []).map(f => `<source src="${f}">`).join('')}
          <source src="audio/hoeren.mp3" type="audio/mpeg">
        </audio>
      </div>
    </div>

    <div class="horen-teils-container">
      ${buildHorenTeilsHtml(t)}
    </div>
  `;

  panel.innerHTML = html;
  initHorenAudioDeck();

  panel.querySelectorAll('.lang-switch-group button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      questionsLang = btn.dataset.lang;
      localStorage.setItem('b1_questions_lang', questionsLang);
      const prevScroll = panel.scrollTop;
      const prevWin = window.scrollY;
      renderCurrentTeil();
      panel.scrollTop = prevScroll;
      window.scrollTo(0, prevWin);
    });
  });
}

/* ==========================================================================
   VOCABULARY & RETENTION TOOLS (Wortschatz-Helfer & Mein Fehlerheft)
   ========================================================================== */

let vocabHighlightEnabled = localStorage.getItem('b1_vocab_highlight_enabled') !== 'false';
let currentFlashcardIndex = 0;
let currentFlashcardsList = [];
let currentDrillIndex = 0;
let currentDrillList = [];
let activeMistakesFilter = 'drill';
let activeVocabTab = 'current';

/* ---------------- 1. IN-TEXT VOCABULARY HIGHLIGHTING ---------------- */

function initVocabHighlighting() {
  const toggleBtn = document.getElementById('vocabToggleBtn');
  if (toggleBtn) {
    updateVocabToggleBtnState();
    toggleBtn.addEventListener('click', () => {
      vocabHighlightEnabled = !vocabHighlightEnabled;
      localStorage.setItem('b1_vocab_highlight_enabled', String(vocabHighlightEnabled));
      updateVocabToggleBtnState();
      renderCurrentTeil();
    });
  }

  document.addEventListener('click', (e) => {
    const tooltip = document.getElementById('vocabFloatingTooltip');
    if (!tooltip || tooltip.style.display === 'none') return;
    if (!tooltip.contains(e.target) && !e.target.closest('.b1-vocab-term')) {
      hideVocabTooltip();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideVocabTooltip();
  });
}

function updateVocabToggleBtnState() {
  const toggleBtn = document.getElementById('vocabToggleBtn');
  const label = document.getElementById('vocabToggleLabel');
  if (!toggleBtn || !label) return;

  if (vocabHighlightEnabled) {
    toggleBtn.classList.add('active');
    if (window.uiLoc && typeof window.uiLoc.getVocabToggleText === 'function') {
      label.textContent = window.uiLoc.getVocabToggleText(true);
    } else {
      label.textContent = questionsLang === 'ar' ? 'المفردات: مفعل' : (questionsLang === 'fr' ? 'Vocabulaire : ON' : 'Wortschatz: AN');
    }
  } else {
    toggleBtn.classList.remove('active');
    if (window.uiLoc && typeof window.uiLoc.getVocabToggleText === 'function') {
      label.textContent = window.uiLoc.getVocabToggleText(false);
    } else {
      label.textContent = questionsLang === 'ar' ? 'المفردات: معطل' : (questionsLang === 'fr' ? 'Vocabulaire : OFF' : 'Wortschatz: AUS');
    }
  }
}
window.updateVocabToggleBtnState = updateVocabToggleBtnState;

function applyVocabHighlightsToCurrentTeil() {
  if (!vocabHighlightEnabled) return;
  const t = testData.find(x => x.id === activeTeil);
  if (!t) return;

  const passagePanel = document.getElementById('passagePanel');
  const questionsPanel = document.getElementById('questionsPanel');

  if (t.id === 4 || t.letters) {
    if (questionsPanel) enrichContainerWithVocab(questionsPanel, 4);
  } else {
    if (passagePanel && passagePanel.style.display !== 'none') {
      enrichContainerWithVocab(passagePanel, t.id);
    }
  }
}

function enrichContainerWithVocab(container, teilId) {
  if (typeof b1VocabData === 'undefined' || !Array.isArray(b1VocabData)) return;

  const vocabList = typeof getVocabForTeil === 'function' ? getVocabForTeil(teilId) : b1VocabData;
  if (!vocabList || vocabList.length === 0) return;

  const map = [];
  vocabList.forEach(v => {
    const forms = v.forms && v.forms.length > 0 ? v.forms : [v.term];
    forms.forEach(f => {
      map.push({ phrase: f.trim(), vocabId: v.id, len: f.trim().length });
    });
  });

  map.sort((a, b) => b.len - a.len);
  if (map.length === 0) return;

  const escapeRegExp = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp('\\b(' + map.map(m => escapeRegExp(m.phrase)).join('|') + ')\\b', 'i');

  const targets = container.querySelectorAll('.reading-text p, .reading-text li, .focus-reader-article-wrap p, .focus-reader-article-wrap li, .anzeige-wrapper p, .anzeige-wrapper div:not(.anzeige-letter-tag):not(.anzeige-assigned-badge), .letter-body');

  targets.forEach(target => {
    if (target.dataset.vocabEnriched === 'true') return;
    target.dataset.vocabEnriched = 'true';

    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) {
      const parent = n.parentNode;
      if (parent && (parent.classList?.contains('b1-vocab-term') || parent.tagName === 'MARK' || parent.tagName === 'BUTTON')) {
        continue;
      }
      if (n.nodeValue.trim().length > 0 && pattern.test(n.nodeValue)) {
        textNodes.push(n);
      }
    }

    textNodes.forEach(node => {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      const globalPattern = new RegExp('\\b(' + map.map(m => escapeRegExp(m.phrase)).join('|') + ')\\b', 'gi');
      let m;

      while ((m = globalPattern.exec(text)) !== null) {
        if (m.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.substring(lastIdx, m.index)));
        }
        const matchedText = m[0];
        const matchObj = map.find(item => item.phrase.toLowerCase() === matchedText.toLowerCase()) || map[0];

        const span = document.createElement('span');
        span.className = 'b1-vocab-term';
        span.setAttribute('data-vocab-id', matchObj.vocabId);
        span.setAttribute('tabindex', '0');
        span.textContent = matchedText;

        span.addEventListener('click', (e) => {
          e.stopPropagation();
          showVocabTooltip(matchObj.vocabId, span);
        });
        span.addEventListener('mouseenter', () => {
          showVocabTooltip(matchObj.vocabId, span);
        });

        frag.appendChild(span);
        lastIdx = globalPattern.lastIndex;
      }

      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.substring(lastIdx)));
      }

      if (node.parentNode) {
        node.parentNode.replaceChild(frag, node);
      }
    });
  });
}

function showVocabTooltip(vocabId, triggerEl) {
  const v = typeof getVocabById === 'function' ? getVocabById(vocabId) : null;
  if (!v) return;

  const tooltip = document.getElementById('vocabFloatingTooltip');
  if (!tooltip) return;

  document.querySelectorAll('.b1-vocab-term.active-term').forEach(el => el.classList.remove('active-term'));
  triggerEl.classList.add('active-term');

  const isSaved = typeof isVocabSaved === 'function' ? isVocabSaved(v.id) : false;

  tooltip.innerHTML = `
    <div class="vpop-header">
      <div class="vpop-term-group">
        <span class="vpop-term">${v.term}</span>
        <span class="vpop-pos">${v.pos || 'B1'}</span>
        <button type="button" class="vpop-audio-btn" onclick="speakGermanWord('${v.term.replace(/'/g, "\\'")}')" title="Aussprache anhören">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
        </button>
      </div>
      <button type="button" class="vpop-close-btn" onclick="hideVocabTooltip()" title="Schließen">✕</button>
    </div>
    <div class="vpop-def-de">${v.defDe}</div>
    <div class="vpop-trans-row">
      <div class="vpop-trans-item">
        <span class="vpop-trans-lang">AR:</span>
        <span class="vpop-trans-val" dir="rtl">${v.defAr}</span>
      </div>
      <div class="vpop-trans-item">
        <span class="vpop-trans-lang">FR:</span>
        <span class="vpop-trans-val">${v.defFr}</span>
      </div>
    </div>
    ${v.example ? `<div class="vpop-example">„${v.example}“</div>` : ''}
    <div class="vpop-footer">
      <button type="button" class="vpop-star-btn ${isSaved ? 'starred' : ''}" onclick="toggleVocabStarFromTooltip('${v.id}')">
        <span>${isSaved ? '★ Gemerkt' : '☆ Merken'}</span>
      </button>
      <button type="button" class="btn btn-sm btn-outline" style="font-size:11px; padding:3px 8px;" onclick="openVocabModalWithTerm('${v.id}')">
        Im Glossar ↗
      </button>
    </div>
  `;

  tooltip.style.display = 'block';

  const rect = triggerEl.getBoundingClientRect();
  const tipWidth = 300;
  let left = rect.left + window.scrollX;
  if (left + tipWidth > window.innerWidth - 20) {
    left = window.innerWidth - tipWidth - 25;
  }
  if (left < 10) left = 10;

  let top = rect.bottom + window.scrollY + 6;
  if (rect.bottom + 230 > window.innerHeight && rect.top > 240) {
    top = rect.top + window.scrollY - 220;
  }

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideVocabTooltip() {
  const tooltip = document.getElementById('vocabFloatingTooltip');
  if (tooltip) tooltip.style.display = 'none';
  document.querySelectorAll('.b1-vocab-term.active-term').forEach(el => el.classList.remove('active-term'));
}

window.toggleVocabStarFromTooltip = function(vocabId) {
  if (typeof toggleSaveVocab === 'function') {
    toggleSaveVocab(vocabId);
    const triggerEl = document.querySelector(`.b1-vocab-term[data-vocab-id="${vocabId}"]`);
    if (triggerEl) showVocabTooltip(vocabId, triggerEl);
    updateSavedVocabCountBadge();
  }
};

window.openVocabModalWithTerm = function(vocabId) {
  hideVocabTooltip();
  openVocabModal('all');
  setTimeout(() => {
    const card = document.getElementById('vcard-' + vocabId);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.style.borderColor = '#0284c7';
      card.style.boxShadow = '0 0 0 3px rgba(2, 132, 199, 0.3)';
      setTimeout(() => {
        card.style.borderColor = '';
        card.style.boxShadow = '';
      }, 2500);
    }
  }, 100);
};

/* ---------------- 2. VOCABULARY & GLOSSARY MODAL ---------------- */

function initVocabModal() {
  const modalBtn = document.getElementById('vocabModalBtn');
  const closeBtn = document.getElementById('vocabModalCloseBtn');
  const confirmBtn = document.getElementById('vocabConfirmClose');
  const modal = document.getElementById('vocabModal');
  const searchInput = document.getElementById('vocabSearchInput');
  const clearSearch = document.getElementById('vocabSearchClear');

  if (modalBtn) modalBtn.addEventListener('click', () => openVocabModal('current'));
  if (closeBtn) closeBtn.addEventListener('click', closeVocabModal);
  if (confirmBtn) confirmBtn.addEventListener('click', closeVocabModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeVocabModal();
    });
  }

  const tabBtns = document.querySelectorAll('#vocabTabButtons .filter-btn[data-vtab]');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeVocabTab = btn.dataset.vtab;
      renderVocabModalContent();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (clearSearch) clearSearch.style.display = searchInput.value ? 'block' : 'none';
      renderVocabModalContent();
    });
  }

  if (clearSearch) {
    clearSearch.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      clearSearch.style.display = 'none';
      renderVocabModalContent();
    });
  }

  updateSavedVocabCountBadge();
}

function updateSavedVocabCountBadge() {
  const count = typeof getSavedVocabIds === 'function' ? getSavedVocabIds().length : 0;
  const badge = document.getElementById('savedVocabCountBadge');
  if (badge) {
    badge.textContent = count;
  }
  const fcBadge = document.getElementById('b1FcHandleBadge');
  if (fcBadge) {
    if (count > 0) {
      fcBadge.textContent = count;
      fcBadge.style.display = 'flex';
    } else {
      fcBadge.style.display = 'none';
    }
  }
}

function openVocabModal(tab = 'current') {
  const modal = document.getElementById('vocabModal');
  if (!modal) return;

  activeVocabTab = tab;
  const tabBtns = document.querySelectorAll('#vocabTabButtons .filter-btn');
  tabBtns.forEach(b => {
    if (b.dataset.vtab === tab) b.classList.add('active');
    else b.classList.remove('active');
  });

  updateSavedVocabCountBadge();
  renderVocabModalContent();
  modal.style.display = 'flex';
}
window.openVocabModal = openVocabModal;
window.renderVocabModalContent = renderVocabModalContent;
window.updateSavedVocabCountBadge = updateSavedVocabCountBadge;

function closeVocabModal() {
  const modal = document.getElementById('vocabModal');
  if (modal) modal.style.display = 'none';
}

function renderVocabModalContent() {
  const searchInput = document.getElementById('vocabSearchInput');
  const query = searchInput ? searchInput.value : '';
  const cardsGrid = document.getElementById('vocabCardsGrid');
  const fcContainer = document.getElementById('vocabFlashcardContainer');
  const trainerContainer = document.getElementById('vocabTrainerContainer');
  const statsText = document.getElementById('vocabStatsText');

  if (!cardsGrid || !fcContainer) return;

  if (activeVocabTab === 'trainer') {
    cardsGrid.style.display = 'none';
    fcContainer.style.display = 'none';
    if (trainerContainer) {
      trainerContainer.style.display = 'block';
      if (typeof window.renderFrequentWordsTrainer === 'function') {
        window.renderFrequentWordsTrainer(query);
      }
    }
    return;
  }

  if (trainerContainer) {
    trainerContainer.style.display = 'none';
  }

  if (activeVocabTab === 'flashcards') {
    cardsGrid.style.display = 'none';
    fcContainer.style.display = 'flex';
    initFlashcardsView(query);
    return;
  }

  cardsGrid.style.display = 'grid';
  fcContainer.style.display = 'none';

  let list = [];
  if (typeof searchVocabList === 'function') {
    const filterMode = activeVocabTab === 'saved' ? 'saved' : (activeVocabTab === 'current' ? 'teil' : 'all');
    list = searchVocabList(query, filterMode, activeTeil);
  } else if (typeof b1VocabData !== 'undefined') {
    list = b1VocabData;
  }

  if (statsText) {
    statsText.textContent = `${list.length} Wort/Wörter geladen`;
  }

  if (list.length === 0) {
    if (activeVocabTab === 'saved') {
      cardsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding: 48px 16px; color:var(--text-muted); background:var(--bg-card-subtle); border:1px dashed var(--border); border-radius:var(--radius-lg);">
          <div style="font-size:36px; margin-bottom:10px;">★</div>
          <strong style="font-size:15.5px; font-weight:800; color:var(--text-main);">Noch keine gemerkten Vokabeln</strong>
          <p style="font-size:13px; margin-top:6px;">Klicke auf den Stern bei einem Wort, um es für deine persönliche Wiederholungsliste zu speichern.</p>
        </div>
      `;
    } else {
      cardsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding: 48px 16px; color:var(--text-muted); background:var(--bg-card-subtle); border:1px dashed var(--border); border-radius:var(--radius-lg);">
          <div style="font-size:36px; margin-bottom:10px;">🔍</div>
          <strong style="font-size:15.5px; font-weight:800; color:var(--text-main);">Keine Vokabeln gefunden</strong>
          <p style="font-size:13px; margin-top:6px;">Versuche einen anderen Suchbegriff oder wechsle zu „Alle Wörter“.</p>
        </div>
      `;
    }
    return;
  }

  cardsGrid.innerHTML = list.map(v => {
    const isSaved = typeof isVocabSaved === 'function' ? isVocabSaved(v.id) : false;
    const teilBadge = v.teil ? `Teil ${v.teil}` : 'Allgemein';
    const customBadge = v.isCustom ? `<span class="b1-custom-badge" style="background:linear-gradient(135deg, #6366f1, #8b5cf6); color:#fff; font-size:10px; font-weight:700; padding:2px 7px; border-radius:999px; margin-left:6px; display:inline-block; vertical-align:middle;">Eigenes Wort</span>` : '';
    const deleteBtn = v.isCustom ? `
      <button type="button" class="btn btn-outline btn-xs" onclick="deleteCustomWordFromModal('${v.id}')" title="Dieses eigene Wort löschen" style="font-size:11px; padding:3px 8px; color:var(--danger, #ef4444); border-color:rgba(239, 68, 68, 0.35); background:transparent; display:inline-flex; align-items:center; gap:4px; margin-left:6px; cursor:pointer;">
        <span>🗑️</span><span>Löschen</span>
      </button>` : '';

    return `
      <div class="vocab-card" id="vcard-${v.id}">
        <div>
          <div class="vocab-card-header">
            <div>
              <div class="vocab-card-term">${v.term} ${customBadge}</div>
              <div class="vocab-card-meta">
                <span class="vocab-card-level">B1</span>
                <span class="vocab-card-pos">${v.pos || ''} · ${teilBadge}</span>
              </div>
            </div>
            <button type="button" class="vpop-audio-btn" onclick="speakGermanWord('${v.term.replace(/'/g, "\\'")}')" title="Aussprache anhören">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
            </button>
          </div>
          <div class="vocab-card-body" style="margin-top:8px;">
            ${v.defDe}
          </div>
        </div>

        <div>
          <div class="vocab-card-trans">
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
              <span style="font-size:10px; font-weight:800; color:var(--text-muted);">AR</span>
              <span style="font-weight:600; text-align:right;" dir="rtl">${v.defAr}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
              <span style="font-size:10px; font-weight:800; color:var(--text-muted);">FR</span>
              <span style="font-weight:600;">${v.defFr}</span>
            </div>
          </div>
          ${v.example ? `<div style="font-size:11.5px; font-style:italic; color:var(--text-muted); margin-top:6px; line-height:1.35;">„${v.example}“</div>` : ''}
          <div class="vocab-card-actions">
            <div style="display:flex; align-items:center;">
              <button type="button" class="vpop-star-btn ${isSaved ? 'starred' : ''}" onclick="toggleCardVocabStar('${v.id}')">
                <span>${isSaved ? '★ Gemerkt' : '☆ Merken'}</span>
              </button>
              ${deleteBtn}
            </div>
            <span style="font-size:11px; color:var(--text-muted);">${v.tip || 'B1 Prüfungsrelevanz'}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.toggleCardVocabStar = function(vocabId) {
  if (typeof toggleSaveVocab === 'function') {
    toggleSaveVocab(vocabId);
    updateSavedVocabCountBadge();
    renderVocabModalContent();
  }
};

window.deleteCustomWordFromModal = function(vocabId) {
  if (confirm('Möchtest du dieses Wort wirklich aus deinem Wortschatz und deinen Lernkarten löschen?')) {
    if (typeof removeCustomVocab === 'function') {
      removeCustomVocab(vocabId);
    }
    updateSavedVocabCountBadge();
    renderVocabModalContent();
  }
};

/* ---------------- FLASHCARD FLIP MODE ---------------- */

function initFlashcardsView(query) {
  if (typeof b1VocabData === 'undefined') return;
  const filterMode = activeVocabTab === 'saved' ? 'saved' : (activeVocabTab === 'current' ? 'teil' : 'all');
  currentFlashcardsList = typeof searchVocabList === 'function' ? searchVocabList(query, filterMode, activeTeil) : b1VocabData;

  if (currentFlashcardIndex >= currentFlashcardsList.length) {
    currentFlashcardIndex = 0;
  }

  renderSingleFlashcard();
}

function renderSingleFlashcard() {
  const container = document.getElementById('vocabFlashcardContainer');
  if (!container) return;

  if (currentFlashcardsList.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding: 48px 16px; color:var(--text-muted); background:var(--bg-card-subtle); border:1px dashed var(--border); border-radius:var(--radius-lg); width:100%;">
        <div style="font-size:36px; margin-bottom:10px;">🗂️</div>
        <strong style="font-size:15.5px; font-weight:800; color:var(--text-main);">Keine Lernkarten in dieser Auswahl</strong>
        <p style="font-size:13px; margin-top:6px;">Wähle oben „Alle Wörter“ oder markiere Wörter mit Stern (★).</p>
      </div>
    `;
    return;
  }

  const v = currentFlashcardsList[currentFlashcardIndex];
  const isSaved = typeof isVocabSaved === 'function' ? isVocabSaved(v.id) : false;

  container.innerHTML = `
    <div class="flashcard-progress">
      Lernkarte ${currentFlashcardIndex + 1} von${currentFlashcardsList.length}
    </div>

    <div class="flashcard-scene" onclick="this.querySelector('.flashcard-3d').classList.toggle('flipped')">
      <div class="flashcard-3d" id="activeFlashcard3d">
        <div class="flashcard-face flashcard-front">
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="vocab-card-level">B1</span>
              ${v.isCustom ? '<span style="background:linear-gradient(135deg, #6366f1, #8b5cf6); color:#fff; font-size:10px; font-weight:700; padding:2px 7px; border-radius:999px;">Eigenes Wort</span>' : ''}
            </div>
            <span class="vocab-card-pos">${v.pos || ''}</span>
          </div>
          <div>
            <div class="fc-term-big">${v.term}</div>
            <button type="button" class="vpop-audio-btn" style="margin-top:6px;" onclick="event.stopPropagation(); speakGermanWord('${v.term.replace(/'/g, "\\'")}')" title="Aussprache anhören">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
            </button>
          </div>
          <div class="fc-flip-hint">↻ Klicken zum Umdrehen</div>
        </div>

        <div class="flashcard-face flashcard-back">
          <div style="font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:6px;">
            ${v.defDe}
          </div>
          <div class="vocab-card-trans" style="width:100%;">
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
              <span style="font-size:10px; font-weight:800; color:var(--text-muted);">AR</span>
              <span style="font-weight:600; text-align:right;" dir="rtl">${v.defAr}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
              <span style="font-size:10px; font-weight:800; color:var(--text-muted);">FR</span>
              <span style="font-weight:600;">${v.defFr}</span>
            </div>
          </div>
          ${v.example ? `<div style="font-size:12px; font-style:italic; color:var(--text-muted); margin-top:6px;">„${v.example}“</div>` : ''}
          <div class="fc-flip-hint">↻ Klicken zum Zurückdrehen</div>
        </div>
      </div>
    </div>

    <div class="flashcard-nav-row">
      <button type="button" class="btn btn-outline btn-sm" onclick="prevFlashcard()">← Zurück</button>
      <button type="button" class="btn btn-sm ${isSaved ? 'btn-success' : 'btn-outline'}" onclick="markFlashcardMastered('${v.id}')">
        ${isSaved ? '✓ Gemerkt' : '☆ Merken'}
      </button>
      <button type="button" class="btn btn-primary btn-sm" onclick="nextFlashcard()">Weiter →</button>
    </div>
  `;
}

window.nextFlashcard = function() {
  if (currentFlashcardsList.length === 0) return;
  currentFlashcardIndex = (currentFlashcardIndex + 1) % currentFlashcardsList.length;
  renderSingleFlashcard();
};

window.prevFlashcard = function() {
  if (currentFlashcardsList.length === 0) return;
  currentFlashcardIndex = (currentFlashcardIndex - 1 + currentFlashcardsList.length) % currentFlashcardsList.length;
  renderSingleFlashcard();
};

window.markFlashcardMastered = function(vocabId) {
  if (typeof toggleSaveVocab === 'function') {
    toggleSaveVocab(vocabId);
    updateSavedVocabCountBadge();
    renderSingleFlashcard();
  }
};

/* Listen for vocabulary additions/deletions from Quick-Lookup or other modules */
if (typeof window !== 'undefined') {
  window.addEventListener('b1-vocab-updated', () => {
    updateSavedVocabCountBadge();
    const modal = document.getElementById('vocabModal');
    if (modal && modal.style.display !== 'none') {
      renderVocabModalContent();
    }
    if (typeof applyVocabHighlightsToCurrentTeil === 'function') {
      document.querySelectorAll('[data-vocab-enriched="true"]').forEach(el => {
        delete el.dataset.vocabEnriched;
      });
      applyVocabHighlightsToCurrentTeil();
    }
  });
}

/* ---------------- 3. PERSONALIZED MISTAKE NOTEBOOK (FEHLERHEFT) ---------------- */

const MISTAKES_STORAGE_KEY = 'b1_mistakes_v1';

function getRecordedMistakes() {
  try {
    const raw = localStorage.getItem(MISTAKES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveMistakesToStorage(mistakesMap) {
  try {
    localStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify(mistakesMap));
  } catch (e) {}
}

function recordMistake(testId, teilId, q, userAnswer, isCorrect) {
  const mistakes = getRecordedMistakes();
  const key = `${testId}_q${q.id}`;

  if (isCorrect) {
    if (mistakes[key]) {
      mistakes[key].mastered = true;
      mistakes[key].lastCorrectDate = new Date().toISOString();
      saveMistakesToStorage(mistakes);
      updateMistakesNavBadge();
    }
    return;
  }

  let opts = [];
  if (Array.isArray(q.options)) {
    opts = q.options.map(o => typeof o === 'string' ? o : (o.text || String(o)));
  } else if (q.type === 'tf') {
    opts = ['richtig', 'falsch'];
  } else if (q.type === 'match') {
    opts = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'X'];
  }

  mistakes[key] = {
    key,
    testId,
    teilId,
    qid: q.id,
    questionText: q.text || `Aufgabe ${q.id}`,
    userAnswer: String(userAnswer || ''),
    correctAnswer: String(q.answer),
    options: opts,
    date: new Date().toISOString(),
    mastered: false
  };

  saveMistakesToStorage(mistakes);
  updateMistakesNavBadge();
}

function syncMistakesForTeil(teilId) {
  const t = testData.find(x => x.id === teilId);
  if (!t) return;
  const qs = allQuestionsOf(t);
  qs.forEach(q => {
    const userVal = userAnswers[q.id];
    const isCorrect = userVal !== undefined && isMatchOrTfCorrect(userVal, q.answer);
    if (userVal !== undefined) {
      recordMistake(currentTest.id, t.id, q, userVal, isCorrect);
    }
  });
}

function syncAllMistakes() {
  testData.forEach(t => {
    syncMistakesForTeil(t.id);
  });
}

function updateMistakesNavBadge() {
  if (window.B1CoachHub && typeof window.B1CoachHub.updateCoachBadges === 'function') {
    window.B1CoachHub.updateCoachBadges();
  }
  const badge = document.getElementById('mistakesBadge');
  if (!badge) return;

  const mistakes = getRecordedMistakes();
  const openCount = Object.values(mistakes).filter(m => !m.mastered).length;

  if (openCount > 0) {
    badge.style.display = 'inline-flex';
    badge.textContent = openCount;
  } else {
    badge.style.display = 'none';
  }
}

function initMistakesModal() {
  const modalBtn = document.getElementById('mistakesModalBtn');
  const closeBtn = document.getElementById('mistakesModalCloseBtn');
  const confirmBtn = document.getElementById('mistakesConfirmClose');
  const modal = document.getElementById('mistakesModal');
  const clearBtn = document.getElementById('clearAllMistakesBtn');

  if (modalBtn) modalBtn.addEventListener('click', () => openMistakesModal('drill'));
  if (closeBtn) closeBtn.addEventListener('click', closeMistakesModal);
  if (confirmBtn) confirmBtn.addEventListener('click', closeMistakesModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeMistakesModal();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (confirm('Möchtest du dein persönliches Fehlerheft wirklich vollständig zurücksetzen?')) {
        saveMistakesToStorage({});
        updateMistakesNavBadge();
        renderMistakesModalContent();
      }
    });
  }

  const tabBtns = document.querySelectorAll('#mistakesTabButtons .filter-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeMistakesFilter = btn.dataset.mtab;
      renderMistakesModalContent();
    });
  });

  updateMistakesNavBadge();
}

window.openMistakesModal = function(tab = 'drill') {
  const modal = document.getElementById('mistakesModal');
  if (!modal) return;

  activeMistakesFilter = tab;
  const tabBtns = document.querySelectorAll('#mistakesTabButtons .filter-btn');
  tabBtns.forEach(b => {
    if (b.dataset.mtab === tab) b.classList.add('active');
    else b.classList.remove('active');
  });

  currentDrillIndex = 0;
  renderMistakesModalContent();
  modal.style.display = 'flex';
};

function closeMistakesModal() {
  const modal = document.getElementById('mistakesModal');
  if (modal) modal.style.display = 'none';
}

function renderMistakesModalContent() {
  const body = document.getElementById('mistakesModalBody');
  const openBadge = document.getElementById('openMistakesBadge');
  const masteredBadge = document.getElementById('masteredMistakesBadge');
  if (!body) return;

  const mistakesMap = getRecordedMistakes();
  const allMistakes = Object.values(mistakesMap);
  const openMistakes = allMistakes.filter(m => !m.mastered);
  const masteredMistakes = allMistakes.filter(m => m.mastered);

  if (openBadge) openBadge.textContent = `${openMistakes.length} zu wiederholen`;
  if (masteredBadge) masteredBadge.textContent = `${masteredMistakes.length} gemeistert`;

  if (activeMistakesFilter === 'drill') {
    renderMistakesDrillView(openMistakes);
  } else {
    renderMistakesListView(allMistakes);
  }
}

/* ---------------- DRILL QUIZ MODE ---------------- */

function renderMistakesDrillView(openMistakes) {
  const body = document.getElementById('mistakesModalBody');
  currentDrillList = openMistakes;

  if (openMistakes.length === 0) {
    body.innerHTML = `
      <div style="text-align:center; padding: 48px 16px; color:var(--text-muted); background:var(--bg-card-subtle); border:1px dashed var(--border); border-radius:var(--radius-lg);">
        <div style="font-size:42px; margin-bottom:12px;">🎉</div>
        <h4 style="font-size:18px; font-weight:800; color:var(--text-main); margin-bottom:8px;">Alle Fehler gemeistert!</h4>
        <p style="font-size:14px; max-width:440px; margin:0 auto 18px; line-height:1.5;">
          Du hast aktuell keine offenen Fehler mehr im Fehlerheft. Großartige Leistung!
        </p>
        <button class="btn btn-primary" onclick="closeMistakesModal()">Weiter üben</button>
      </div>
    `;
    return;
  }

  if (currentDrillIndex >= currentDrillList.length) {
    currentDrillIndex = 0;
  }

  const m = currentDrillList[currentDrillIndex];
  const qid = m.qid;
  const q = findQuestionById(qid) || { id: qid, text: m.questionText, answer: m.correctAnswer, options: m.options };

  let optionsHtml = '';
  if (m.options && m.options.length > 0) {
    optionsHtml = m.options.map((opt, oIdx) => {
      const optVal = q.type === 'mcq' ? oIdx : opt;
      const optLabel = typeof opt === 'string' ? opt : opt.text;
      return `
        <button type="button" class="drill-opt-btn" data-drill-opt="${optVal}" onclick="selectDrillOption(this, '${optVal}')">
          <span style="font-weight:700; min-width:20px;">${String.fromCharCode(97 + oIdx)})</span>
          <span>${optLabel}</span>
        </button>
      `;
    }).join('');
  }

  body.innerHTML = `
    <div class="mistake-drill-wrap">
      <div class="drill-progress-info">
        <span>Fehler ${currentDrillIndex + 1} von ${currentDrillList.length}</span>
        <span class="mistake-teil-badge">Teil ${m.teilId || 1} · Aufgabe ${qid}</span>
      </div>

      <div class="drill-question-box">
        <h4 style="font-size:16px; font-weight:800; color:var(--text-main); margin-bottom:8px;">
          ${m.questionText}
        </h4>
        <div style="font-size:12.5px; color:var(--danger-text); margin-bottom:12px;">
          Frühere falsche Eingabe: <strong>${m.userAnswer}</strong>
        </div>
      </div>

      <div class="drill-options-list" id="drillOptionsList">
        ${optionsHtml}
      </div>

      <div id="drillFeedbackArea" style="display:none;"></div>

      <div class="drill-action-row">
        <button type="button" class="btn btn-outline btn-sm" onclick="prevDrillQuestion()">← Vorheriger</button>
        <button type="button" class="btn btn-primary" id="btnCheckDrillAnswer" onclick="checkDrillAnswer('${qid}', '${m.correctAnswer}')">
          Antwort überprüfen
        </button>
        <button type="button" class="btn btn-outline btn-sm" onclick="nextDrillQuestion()">Nächster →</button>
      </div>
    </div>
  `;
}

window.selectDrillOption = function(btnEl, optVal) {
  document.querySelectorAll('.drill-opt-btn').forEach(b => b.classList.remove('selected'));
  btnEl.classList.add('selected');
  btnEl.dataset.selectedVal = optVal;
};

window.checkDrillAnswer = function(qid, correctAns) {
  const selectedBtn = document.querySelector('.drill-opt-btn.selected');
  if (!selectedBtn) {
    alert('Bitte wähle eine Option aus.');
    return;
  }

  const chosenVal = selectedBtn.dataset.drillOpt;
  const isCorrect = String(chosenVal).toLowerCase() === String(correctAns).toLowerCase();
  const feedbackArea = document.getElementById('drillFeedbackArea');
  const checkBtn = document.getElementById('btnCheckDrillAnswer');

  const exp = typeof getExplanation === 'function' ? getExplanation(currentTest.id, qid, questionsLang) : null;
  const expHtml = exp ? `
    <div style="margin-top:10px; font-size:13px; line-height:1.45; border-top:1px dashed var(--border); padding-top:8px;">
      <strong>Didaktische Erklärung:</strong><br>
      ${exp.whyCorrect}
    </div>
  ` : '';

  if (isCorrect) {
    selectedBtn.classList.add('is-correct');
    feedbackArea.className = 'drill-feedback-box correct';
    feedbackArea.innerHTML = `
      <div style="font-size:14px; font-weight:800; display:flex; align-items:center; gap:6px;">
        <span>🎉 Richtig gelöst!</span>
      </div>
      <p style="font-size:13px; margin:4px 0 8px;">Hervorragend! Du hast den Fehler erfolgreich korrigiert.</p>
      ${expHtml}
      <div style="margin-top:10px;">
        <button type="button" class="btn btn-success btn-sm" onclick="markCurrentDrillMastered('${qid}')">
          ✓ Als gemeistert abhaken
        </button>
      </div>
    `;
    feedbackArea.style.display = 'block';
    if (checkBtn) checkBtn.style.display = 'none';
  } else {
    selectedBtn.classList.add('is-wrong');
    feedbackArea.className = 'drill-feedback-box wrong';
    feedbackArea.innerHTML = `
      <div style="font-size:14px; font-weight:800; display:flex; align-items:center; gap:6px;">
        <span>✗ Leider noch nicht richtig</span>
      </div>
      <p style="font-size:13px; margin:4px 0 8px;">Schau dir die didaktische Erklärung an, um den Fehler zu verstehen:</p>
      ${expHtml}
    `;
    feedbackArea.style.display = 'block';
  }
};

window.markCurrentDrillMastered = function(qid) {
  const mistakes = getRecordedMistakes();
  const key = `${currentTest.id}_q${qid}`;
  if (mistakes[key]) {
    mistakes[key].mastered = true;
    saveMistakesToStorage(mistakes);
    updateMistakesNavBadge();
    nextDrillQuestion();
  }
};

window.nextDrillQuestion = function() {
  if (currentDrillList.length === 0) return;
  currentDrillIndex = (currentDrillIndex + 1) % currentDrillList.length;
  renderMistakesModalContent();
};

window.prevDrillQuestion = function() {
  if (currentDrillList.length === 0) return;
  currentDrillIndex = (currentDrillIndex - 1 + currentDrillList.length) % currentDrillList.length;
  renderMistakesModalContent();
};

/* ---------------- MISTAKES LIST VIEW ---------------- */

function renderMistakesListView(allMistakes) {
  const body = document.getElementById('mistakesModalBody');

  if (allMistakes.length === 0) {
    body.innerHTML = `
      <div style="text-align:center; padding: 48px 16px; color:var(--text-muted); background:var(--bg-card-subtle); border:1px dashed var(--border); border-radius:var(--radius-lg);">
        <div style="font-size:42px; margin-bottom:12px;">📓</div>
        <h4 style="font-size:18px; font-weight:800; color:var(--text-main); margin-bottom:8px;">Fehlerheft ist noch leer</h4>
        <p style="font-size:14px; max-width:440px; margin:0 auto 18px; line-height:1.5;">
          Sobald du im Test Aufgaben überprüfst oder abgibst, werden falsch beantwortete Aufgaben automatisch hier gesammelt.
        </p>
      </div>
    `;
    return;
  }

  body.innerHTML = allMistakes.map(m => {
    const qid = m.qid;
    const isMastered = !!m.mastered;
    return `
      <div class="mistake-card ${isMastered ? 'mastered-item' : ''}" id="mcard-${m.key}">
        <div class="mistake-card-header">
          <span class="mistake-teil-badge">Teil ${m.teilId || 1} · Aufgabe ${qid}</span>
          <span class="mistake-stat-pill ${isMastered ? 'mastered' : 'open'}">
            ${isMastered ? '✓ Gemeistert' : 'Offen'}
          </span>
        </div>

        <div class="mistake-q-title">${m.questionText}</div>

        <div class="mistake-answers-diff">
          <div class="mistake-diff-row wrong">
            <span>✗ Deine Eingabe:</span>
            <strong>${m.userAnswer || 'keine'}</strong>
          </div>
          <div class="mistake-diff-row correct">
            <span>✓ Richtige Lösung:</span>
            <strong>${m.correctAnswer}</strong>
          </div>
        </div>

        <div id="mexp-${m.key}" style="display:none; margin-bottom:10px;">
          ${renderExplanationBoxHtml({ id: qid }, m.userAnswer, false)}
        </div>

        <div class="mistake-card-actions">
          <button type="button" class="btn btn-sm btn-outline" onclick="toggleMistakeExplanation('${m.key}')">
            💡 Erklärung ansehen
          </button>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-sm ${isMastered ? 'btn-outline' : 'btn-success'}" onclick="toggleMistakeMasteredState('${m.key}')">
              ${isMastered ? 'Wieder öffnen' : '✓ Als gemeistert'}
            </button>
            <button type="button" class="btn btn-sm btn-outline text-danger" onclick="deleteSingleMistake('${m.key}')" title="Aus Fehlerheft löschen">
              🗑️
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.toggleMistakeExplanation = function(key) {
  const el = document.getElementById(`mexp-${key}`);
  if (el) {
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
  }
};

window.toggleMistakeMasteredState = function(key) {
  const mistakes = getRecordedMistakes();
  if (mistakes[key]) {
    mistakes[key].mastered = !mistakes[key].mastered;
    saveMistakesToStorage(mistakes);
    updateMistakesNavBadge();
    renderMistakesModalContent();
  }
};

window.deleteSingleMistake = function(key) {
  const mistakes = getRecordedMistakes();
  delete mistakes[key];
  saveMistakesToStorage(mistakes);
  updateMistakesNavBadge();
  renderMistakesModalContent();
};

function findQuestionById(qid) {
  for (const t of testData) {
    const qs = allQuestionsOf(t);
    const found = qs.find(q => String(q.id) === String(qid));
    if (found) return found;
  }
  return null;
}

/* ---------------- FOCUS READER & FULL-BLUR READING MODAL ---------------- */
let focusReaderLang = 'de';
let focusReaderSize = 'md';
let focusReaderFont = 'serif';

function initFocusReaderModal() {
  const modal = document.getElementById('focusReaderModal');
  const closeBtn = document.getElementById('focusReaderCloseBtn');
  const doneBtn = document.getElementById('focusReaderDoneBtn');
  const serifBtn = document.getElementById('readerFontSerifBtn');
  const sansBtn = document.getElementById('readerFontSansBtn');
  const bodyEl = document.getElementById('focusReaderBody');

  if (closeBtn) closeBtn.addEventListener('click', closeFocusReaderModal);
  if (doneBtn) doneBtn.addEventListener('click', closeFocusReaderModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeFocusReaderModal();
    });
  }

  document.querySelectorAll('.reader-btn-size').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.reader-btn-size').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      focusReaderSize = btn.dataset.rsize || 'md';
      if (bodyEl) {
        bodyEl.classList.remove('font-size-sm', 'font-size-md', 'font-size-lg', 'font-size-xl');
        bodyEl.classList.add(`font-size-${focusReaderSize}`);
      }
    });
  });

  if (serifBtn) {
    serifBtn.addEventListener('click', () => {
      serifBtn.classList.add('active');
      if (sansBtn) sansBtn.classList.remove('active');
      focusReaderFont = 'serif';
      if (bodyEl) {
        bodyEl.classList.remove('font-sans');
        bodyEl.classList.add('font-serif');
      }
    });
  }
  if (sansBtn) {
    sansBtn.addEventListener('click', () => {
      sansBtn.classList.add('active');
      if (serifBtn) serifBtn.classList.remove('active');
      focusReaderFont = 'sans';
      if (bodyEl) {
        bodyEl.classList.remove('font-serif');
        bodyEl.classList.add('font-sans');
      }
    });
  }

  const langSwitch = document.getElementById('readerLangSwitch');
  if (langSwitch) {
    langSwitch.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        langSwitch.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        focusReaderLang = btn.dataset.rlang || 'de';
        renderFocusReaderContent();
      });
    });
  }
}

function openFocusReaderModal() {
  const modal = document.getElementById('focusReaderModal');
  if (!modal) return;

  focusReaderLang = (typeof passageLang !== 'undefined' && passageLang) ? passageLang : 'de';
  const langSwitch = document.getElementById('readerLangSwitch');
  if (langSwitch) {
    langSwitch.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.rlang === focusReaderLang);
    });
  }

  renderFocusReaderContent();

  modal.style.display = 'flex';
  document.body.classList.add('focus-reader-active');
}
window.openFocusReaderModal = openFocusReaderModal;

function closeFocusReaderModal() {
  const modal = document.getElementById('focusReaderModal');
  if (modal) modal.style.display = 'none';
  document.body.classList.remove('focus-reader-active');
}
window.closeFocusReaderModal = closeFocusReaderModal;

function renderFocusReaderContent() {
  const inner = document.getElementById('focusReaderInner');
  const bodyEl = document.getElementById('focusReaderBody');
  const teilBadge = document.getElementById('focusReaderTeilBadge');
  const testBadge = document.getElementById('focusReaderTestBadge');
  const headingEl = document.getElementById('focusReaderHeading');
  if (!inner) return;

  const t = testData.find(x => x.id === activeTeil);
  if (!t) return;

  const isAr = focusReaderLang === 'ar';
  const isFr = focusReaderLang === 'fr';

  if (bodyEl) {
    if (isAr) {
      bodyEl.classList.add('lang-ar');
      bodyEl.setAttribute('dir', 'rtl');
    } else {
      bodyEl.classList.remove('lang-ar');
      bodyEl.setAttribute('dir', 'ltr');
    }
  }

  if (teilBadge) teilBadge.textContent = t.title || `Teil ${activeTeil}`;
  if (testBadge) testBadge.textContent = currentTest?.badge || currentTest?.title || 'B1 Modellsatz';
  if (headingEl) {
    headingEl.textContent = isAr ? `نمط القراءة والتركيز — ${t.title}` : (isFr ? `Mode Lecture Focus — ${t.title}` : `Lesemodus & Fokusansicht — ${t.title}`);
  }

  const trPart = typeof getTrPart === 'function' ? getTrPart(currentTest.id, t.id, focusReaderLang) : null;
  let html = '';

  const articlesList = (t.articles && Array.isArray(t.articles)) ? t.articles : (t.article ? [t.article] : null);
  if (articlesList) {
    articlesList.forEach((a, aIdx) => {
      const trArt = (trPart?.articles?.[aIdx]) || (aIdx === 0 ? trPart?.article : null);
      const heading = trArt?.heading?.[focusReaderLang] || trArt?.title?.[focusReaderLang] || a.heading || a.title;
      const sub = trArt?.sub?.[focusReaderLang] || trArt?.subtitle?.[focusReaderLang] || a.sub || a.subtitle;
      const meta = trArt?.meta?.[focusReaderLang] || a.meta;
      const bodyParas = resolveTrBody(trArt, focusReaderLang, a.body || a.paragraphs);
      const signature = trArt?.signature?.[focusReaderLang] || a.signature;
      const source = trArt?.source?.[focusReaderLang] || a.source;

      if (aIdx > 0) html += `<hr class="article-divider">`;

      if (meta) html += `<div class="article-meta">${meta}</div>`;
      if (heading) html += `<h2>${heading}</h2>`;
      if (sub) html += `<div class="article-sub">${sub}</div>`;

      if (Array.isArray(bodyParas)) {
        bodyParas.forEach(p => {
          html += `<p>${p}</p>`;
        });
      }

      if (Array.isArray(a.sections)) {
        a.sections.forEach((sec, sIdx) => {
          const trSec = trArt?.sections?.[sIdx];
          const secTitle = trSec?.title?.[focusReaderLang] || trSec?.heading?.[focusReaderLang] || sec.title || sec.heading;
          const secItems = trSec?.items?.[focusReaderLang] || sec.items;
          const secText = trSec?.text?.[focusReaderLang] || sec.text;
          const secParas = trSec?.paragraphs?.[focusReaderLang] || trSec?.body?.[focusReaderLang] || sec.paragraphs || sec.body;

          html += `<div style="margin: 22px 0 16px;">`;
          if (secTitle) html += `<h3 style="font-size: 1.15em; font-weight:800; margin-bottom:8px; color:var(--text-main);">${secTitle}</h3>`;
          if (secText) html += `<p style="line-height:1.75; font-size:0.95em; margin-bottom:8px;">${secText}</p>`;
          if (Array.isArray(secParas)) {
            secParas.forEach(p => html += `<p style="line-height:1.75; font-size:0.95em; margin-bottom:8px;">${p}</p>`);
          }
          if (secItems) {
            html += `<ul style="line-height:1.75; font-size:0.95em; padding-left: 20px;">`;
            secItems.forEach(it => html += `<li style="margin-bottom:6px;">${it}</li>`);
            html += `</ul>`;
          }
          html += `</div>`;
        });
      }

      if (signature) html += `<div class="article-signature">${signature}</div>`;
      if (source) html += `<div class="article-source">${source}</div>`;
    });
  }

  if (t.articles2 && Array.isArray(t.articles2)) {
    html += `<hr class="article-divider">`;
    t.articles2.forEach((a, aIdx) => {
      const trArt2 = trPart?.articles2?.[aIdx];
      const heading = trArt2?.heading?.[focusReaderLang] || trArt2?.title?.[focusReaderLang] || a.heading || a.title;
      const sub = trArt2?.sub?.[focusReaderLang] || trArt2?.subtitle?.[focusReaderLang] || a.sub || a.subtitle;
      const bodyParas = resolveTrBody(trArt2, focusReaderLang, a.body);
      const source = trArt2?.source?.[focusReaderLang] || a.source;

      if (heading) html += `<h2>${heading}</h2>`;
      if (sub) html += `<div class="article-sub">${sub}</div>`;
      if (Array.isArray(bodyParas)) {
        bodyParas.forEach(p => html += `<p>${p}</p>`);
      }
      if (source) html += `<div class="article-source">${source}</div>`;
    });
  }

  if (t.adsFormatted) {
    html += `
      <div style="margin-bottom: 24px;">
        <h2>${isAr ? 'لوحة الإعلانات A إلى J' : (isFr ? 'Tableau des annonces A à J' : 'Anzeigentafel A bis J')}</h2>
        <p style="color:var(--text-muted); font-size:0.9em;">${t.instructions}</p>
      </div>
      <div class="anzeigen-board" style="grid-template-columns: 1fr;">
    `;
    t.adsFormatted.forEach((ad, adIdx) => {
      const code = ad.code || ad.id || String.fromCharCode(65 + adIdx);
      const trAd = trPart?.ads?.[code];
      let trAdText = '';
      if (trAd) {
        if (typeof trAd === 'string') {
          trAdText = trAd;
        } else if (trAd[focusReaderLang]) {
          trAdText = trAd[focusReaderLang];
        } else if (trAd.text && trAd.text[focusReaderLang]) {
          const tHead = trAd.title && trAd.title[focusReaderLang] ? `<strong>${trAd.title[focusReaderLang]}</strong><br>` : '';
          trAdText = tHead + trAd.text[focusReaderLang];
        }
      }

      let adContent = ad.html;
      if (!adContent) {
        const titleHtml = ad.title ? `<div class="anzeige-headline" style="font-size:16px; font-weight:800; margin-bottom:8px;">${ad.title}</div>` : '';
        const textHtml = ad.text ? `<div style="font-size:15px; line-height:1.6;">${String(ad.text).replace(/\n/g, '<br>')}</div>` : '';
        adContent = titleHtml + textHtml;
      }
      if (trAdText) {
        adContent = `<div class="anzeige-headline" style="font-size:16px; font-weight:800; margin-bottom:8px;">${isAr ? `إعلان ${code}` : `Annonce ${code}`}</div><div style="font-size:15px; line-height:1.6;">${trAdText}</div>`;
      }
      html += `
        <div class="anzeige-wrapper tag-left" style="margin-bottom:18px;">
          <div class="anzeige-letter-tag">${code}</div>
          <div class="anzeige-item" style="padding:22px 24px; background:var(--bg-card-subtle); border:1px solid var(--border); border-radius:12px;">
            ${adContent}
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  if (t.id === 4 || t.letters) {
    const promptText = trPart?.instructions?.[focusReaderLang] || t.instructions;
    html += `
      <div class="teil4-sticky-prompt" style="margin-bottom:24px;">
        <div class="teil4-prompt-badge">${isAr ? 'السؤال الرئيسي' : (isFr ? 'Question directrice' : 'Leitfrage')}</div>
        <div class="teil4-prompt-text">${promptText}</div>
      </div>
    `;
    if (Array.isArray(t.letters)) {
      t.letters.forEach(l => {
        const trLetter = trPart?.letters?.[String(l.id)];
        const authorName = trLetter?.who || l.who;
        const letterText = trLetter?.text?.[focusReaderLang] || l.text;
        html += `
          <div style="margin-bottom:22px; padding:18px 22px; background:var(--bg-card-subtle); border-left:4px solid var(--primary); border-radius:0 12px 12px 0;">
            <div style="font-weight:800; font-size:0.9em; color:var(--primary); margin-bottom:6px;">${l.id}. ${authorName}</div>
            <p style="margin:0;">„${letterText}“</p>
          </div>
        `;
      });
    }
  }

  if (t.isHoren) {
    html += `
      <div style="text-align:center; padding:40px 20px; color:var(--text-muted);">
        <div style="font-size:40px; margin-bottom:12px;">🎧</div>
        <h2>${t.title}</h2>
        <p style="text-align:center;">${t.instructions}</p>
      </div>
    `;
  }

  inner.innerHTML = html;

  if (vocabHighlightEnabled && focusReaderLang === 'de') {
    enrichContainerWithVocab(inner, t.id);
  }
}

/* ---------------- GERMAN TTS PRONUNCIATION HELPER ---------------- */
window.speakGermanWord = function(text) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'de-DE';
    utter.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utter.voice = deVoice;
    window.speechSynthesis.speak(utter);
  } catch (e) {}
};

/* ---------------- RENDER CURRENT TEIL & LAYOUT CONTROLLER ---------------- */
function renderCurrentTeil() {
  const t = testData.find(x => x.id === activeTeil) || testData[0];
  if (!t) return;

  const testGrid = document.getElementById('testGrid');
  const passagePanel = document.getElementById('passagePanel');
  const questionsPanel = document.getElementById('questionsPanel');

  renderTabs();

  if (!(t.isHoren || t.id === 6)) {
    setHorenMiniVisible(false);
    if (horenMiniObserver) {
      horenMiniObserver.disconnect();
      horenMiniObserver = null;
    }
  }

  if (t.isHoren || t.id === 6) {
    if (testGrid) testGrid.classList.add('single-column-grid');
    if (passagePanel) passagePanel.style.display = 'none';
    if (questionsPanel) questionsPanel.style.display = 'block';
    renderHoren(t);
  } else if (t.id === 4 || (t.letters && !t.articles)) {
    if (testGrid) testGrid.classList.add('single-column-grid');
    if (passagePanel) passagePanel.style.display = 'none';
    if (questionsPanel) questionsPanel.style.display = 'block';
    renderTeil4(t);
  } else {
    if (testGrid) testGrid.classList.remove('single-column-grid');
    if (passagePanel) passagePanel.style.display = 'block';
    if (questionsPanel) questionsPanel.style.display = 'block';
    renderPassage(t);
    renderQuestions(t);
  }

  applyVocabHighlightsToCurrentTeil();
  updateProgress();
  updateFooterButtons();
}

/* ---------------- MODULE HELPERS & FOOTER CONTROLS ---------------- */
function isCurrentTeilHoren(teilId = activeTeil) {
  const t = testData.find(x => x.id === teilId);
  return !!(t && (t.isHoren || t.id === 6));
}

function getActiveModuleParts(teilId = activeTeil) {
  const isHoren = isCurrentTeilHoren(teilId);
  return testData.filter(t => isHoren ? (t.isHoren || t.id === 6) : (!t.isHoren && t.id !== 6));
}

function shouldShowSubmitButton(teilId = activeTeil) {
  const currentTeilObj = testData.find(x => x.id === teilId);
  if (!currentTeilObj) return false;

  // 1. Hören module (listening): show submit button
  if (currentTeilObj.isHoren || currentTeilObj.id === 6) {
    return true;
  }

  // 2. Reading module: show ONLY on Teil 5 (or last reading teil if test has fewer parts)
  if (currentTeilObj.id === 5) {
    return true;
  }
  const readingParts = testData.filter(x => !x.isHoren && x.id !== 6);
  if (readingParts.length > 0 && readingParts[readingParts.length - 1].id === teilId) {
    return true;
  }
  return false;
}

function getSubmitButtonLabel(teilId = activeTeil) {
  const currentTeilObj = testData.find(x => x.id === teilId);
  const isHoren = !!(currentTeilObj && (currentTeilObj.isHoren || currentTeilObj.id === 6));
  const lang = (window.uiLoc && typeof window.uiLoc.getLang === 'function') ? window.uiLoc.getLang() : 'fr';

  if (isHoren) {
    if (lang === 'de') return 'Modul Hören abgeben (100 P.)';
    if (lang === 'en') return 'Submit Listening (100 P.)';
    return "Soumettre l'Écoute (100 P.)";
  } else {
    if (lang === 'de') return 'Modul Lesen abgeben (100 P.)';
    if (lang === 'en') return 'Submit Reading (100 P.)';
    return 'Soumettre la Lecture (100 P.)';
  }
}
window.getSubmitButtonLabel = getSubmitButtonLabel;
window.shouldShowSubmitButton = shouldShowSubmitButton;
window.isCurrentTeilHoren = isCurrentTeilHoren;
window.getActiveModuleParts = getActiveModuleParts;

/* ---------------- FOOTER PROGRESS & NAVIGATION BUTTONS ---------------- */
function updateProgress() {
  const isHoren = isCurrentTeilHoren(activeTeil);
  const moduleParts = getActiveModuleParts(activeTeil);

  let total = 0;
  let answered = 0;

  moduleParts.forEach(t => {
    const qs = allQuestionsOf(t);
    total += qs.length;
    answered += qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
  });

  const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
  const fillEl = document.getElementById('progressFill');
  const txtEl = document.getElementById('progressTxt');

  if (fillEl) fillEl.style.width = `${pct}%`;
  if (txtEl) {
    const modLabel = isHoren ? 'Écoute' : 'Lecture';
    if (window.uiLoc && typeof window.uiLoc.getProgressText === 'function') {
      txtEl.textContent = `${window.uiLoc.getProgressText(answered, total)} (${modLabel})`;
    } else {
      txtEl.textContent = `${answered} sur ${total} résolues (${modLabel} · ${pct}%)`;
    }
  }
}

function updateFooterButtons() {
  const prevBtn = document.getElementById('prevTeilBtn');
  const nextBtn = document.getElementById('nextTeilBtn');
  const submitBtn = document.getElementById('submitBtn');

  const currentIdx = testData.findIndex(x => x.id === activeTeil);
  const isFirst = currentIdx <= 0;
  const isLast = currentIdx >= testData.length - 1;

  if (prevBtn) {
    prevBtn.disabled = isFirst;
    prevBtn.style.opacity = isFirst ? '0.45' : '1';
    prevBtn.style.pointerEvents = isFirst ? 'none' : 'auto';
  }

  if (nextBtn) {
    nextBtn.style.display = isLast ? 'none' : 'inline-flex';
  }

  if (submitBtn) {
    if (shouldShowSubmitButton(activeTeil)) {
      submitBtn.style.display = 'inline-flex';
      submitBtn.textContent = getSubmitButtonLabel(activeTeil);
    } else {
      submitBtn.style.display = 'none';
    }
  }
}
window.updateFooterButtons = updateFooterButtons;

function initFooterNavigation() {
  const prevBtn = document.getElementById('prevTeilBtn');
  const nextBtn = document.getElementById('nextTeilBtn');
  const submitBtn = document.getElementById('submitBtn');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const idx = testData.findIndex(x => x.id === activeTeil);
      if (idx > 0) {
        activeTeil = testData[idx - 1].id;
        renderCurrentTeil();
        saveSession();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const idx = testData.findIndex(x => x.id === activeTeil);
      if (idx !== -1 && idx < testData.length - 1) {
        activeTeil = testData[idx + 1].id;
        renderCurrentTeil();
        saveSession();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      const isHoren = isCurrentTeilHoren(activeTeil);
      const targetModule = isHoren ? 'horen' : 'lesen';
      const moduleParts = getActiveModuleParts(activeTeil);

      let total = 0;
      let answered = 0;
      moduleParts.forEach(t => {
        const qs = allQuestionsOf(t);
        total += qs.length;
        answered += qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
      });

      const unanswered = total - answered;
      if (unanswered > 0) {
        const modName = isHoren ? 'Écoute (Hören)' : 'Lecture (Lesen)';
        const msg = questionsLang === 'fr'
          ? `Il reste encore ${unanswered} question(s) sans réponse dans le module ${modName}. Voulez-vous vraiment soumettre l'examen (100 P.) ?`
          : `Es sind noch ${unanswered} Aufgabe(n) im Modul ${isHoren ? 'Hören' : 'Lesen'} unbeantwortet. Möchten Sie das Modul jetzt abgeben (100 Punkte)?`;
        if (!confirm(msg)) return;
      }

      showResults(targetModule);
    });
  }
}

/* ---------------- QUESTION MATRIX MODAL ---------------- */
function initMatrixModal() {
  const matrixBtn = document.getElementById('matrixBtn');
  const closeBtn = document.getElementById('matrixCloseBtn');
  const confirmBtn = document.getElementById('matrixConfirmClose');
  const modal = document.getElementById('matrixModal');

  if (matrixBtn) matrixBtn.addEventListener('click', openMatrixModal);
  if (closeBtn) closeBtn.addEventListener('click', closeMatrixModal);
  if (confirmBtn) confirmBtn.addEventListener('click', closeMatrixModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeMatrixModal();
    });
  }
}

function openMatrixModal() {
  const modal = document.getElementById('matrixModal');
  if (!modal) return;
  renderMatrixGrid();
  modal.style.display = 'flex';
}

function closeMatrixModal() {
  const modal = document.getElementById('matrixModal');
  if (modal) modal.style.display = 'none';
}

function renderMatrixGrid() {
  const grid = document.getElementById('matrixGrid');
  const stats = document.getElementById('matrixStatsText');
  if (!grid) return;

  let total = 0;
  let answered = 0;

  grid.innerHTML = testData.map(t => {
    const qs = allQuestionsOf(t);
    total += qs.length;
    const partAns = qs.filter(q => userAnswers[q.id] !== undefined && userAnswers[q.id] !== '').length;
    answered += partAns;

    const btnsHtml = qs.map(q => {
      const isAns = userAnswers[q.id] !== undefined && userAnswers[q.id] !== '';
      const isFlag = flaggedQuestions.has(q.id);
      const isCurrentTeil = t.id === activeTeil;
      const displayNum = q.num || q.id;

      return `
        <button type="button" class="matrix-q-btn ${isAns ? 'answered' : ''} ${isFlag ? 'flagged' : ''} ${isCurrentTeil ? 'active-current' : ''}" onclick="jumpToQuestion(${t.id}, '${q.id}')">
          ${displayNum}
        </button>
      `;
    }).join('');

    return `
      <div class="matrix-part-section">
        <div class="matrix-part-header">
          <span class="matrix-part-title">${t.title}</span>
          <span class="matrix-part-count">${partAns} / ${qs.length}</span>
        </div>
        <div class="matrix-items-grid">
          ${btnsHtml}
        </div>
      </div>
    `;
  }).join('');

  if (stats) {
    stats.textContent = `${answered} von ${total} gelöst`;
  }
}

function jumpToQuestion(teilId, qid) {
  closeMatrixModal();
  if (activeTeil !== teilId) {
    activeTeil = teilId;
    renderCurrentTeil();
    saveSession();
  }
  setTimeout(() => {
    const card = document.getElementById(`question-card-${qid}`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.remove('highlight-jump');
      void card.offsetWidth;
      card.classList.add('highlight-jump');
    }
  }, 80);
}
window.jumpToQuestion = jumpToQuestion;

/* ---------------- RESULTS & EVALUATION SCREEN ---------------- */
let lastEvaluatedModule = 'lesen';
let reviewTeilFilter = null;

function escapeResultHtml(str) {
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getUiLangCode() {
  if (typeof window !== 'undefined' && window.uiLoc && typeof window.uiLoc.getLang === 'function') {
    return window.uiLoc.getLang() || 'de';
  }
  return 'de';
}

function uiResText(key, fallback) {
  if (typeof window !== 'undefined' && window.uiLoc && typeof window.uiLoc.t === 'function') {
    const translated = window.uiLoc.t(key);
    if (translated && translated !== key) return translated;
  }
  return fallback;
}

function exitResultsToExam(targetTeilId = activeTeil, scrollToQid = null, runHighlight = false) {
  const resultsEl = document.getElementById('resultsScreen');
  const tabsEl = document.getElementById('tabsWrapper');
  const areaEl = document.getElementById('testAreaContainer');
  const footerEl = document.getElementById('footerBar');
  const bannerEl = document.getElementById('candidateBanner');

  if (resultsEl) resultsEl.style.display = 'none';
  if (tabsEl) tabsEl.style.display = 'block';
  if (areaEl) areaEl.style.display = 'block';
  if (footerEl) footerEl.style.display = 'block';
  if (bannerEl) bannerEl.style.display = 'flex';

  const hasTarget = testData.some(p => p.id === targetTeilId);
  if (hasTarget && typeof switchTeil === 'function' && activeTeil !== targetTeilId) {
    switchTeil(targetTeilId);
  } else {
    if (hasTarget) activeTeil = targetTeilId;
    renderCurrentTeil();
  }

  if (scrollToQid) {
    setTimeout(() => {
      if (runHighlight && typeof window.highlightEvidence === 'function') {
        window.highlightEvidence(scrollToQid);
      } else {
        const card = document.getElementById(`question-card-${scrollToQid}`);
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.remove('highlight-jump');
          void card.offsetWidth;
          card.classList.add('highlight-jump');
        }
      }
    }, 90);
  } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
window.exitResultsToExam = exitResultsToExam;

function getSpeakerOptionsForReview(ownerPart, q, qTr, lang) {
  const sec4Speakers = ownerPart?.horenSections?.[3]?.speakers?.map(s => (typeof s === 'string' ? s : s.name));
  let speakerNames = resolveTrOptions(qTr, lang, q.options) || sec4Speakers || null;
  if (currentTest && currentTest.id === 'modellsatz-1') {
    if (lang === 'ar') {
      speakerNames = ['منسق الحوار (Moderator)', 'دانا شنايدر (Dana Schneider)', 'فلوريان بادر (Florian Bader)'];
    } else if (lang === 'fr') {
      speakerNames = ['Le modérateur', 'Dana Schneider', 'Florian Bader'];
    }
  } else if (currentTest && currentTest.id === 'modellsatz-2') {
    if (lang === 'ar') {
      speakerNames = ['المذيعة (Moderatorin)', 'البروفيسور فريدنتال (Friedenthal)', 'السيدة نيلسن (Nielsen)'];
    } else if (lang === 'fr') {
      speakerNames = ['La présentatrice (Moderatorin)', 'Prof. Friedenthal', 'Mme Nielsen'];
    }
  }
  return speakerNames;
}

function getLocalizedReviewQuestion(ownerPart, q, lang = 'de') {
  const trPart = currentTest ? getTrPart(currentTest.id, ownerPart.id, lang) : null;
  const qTr = trPart?.questions?.[String(q.id)];

  if (q.type === 'letter') {
    const origLetter = ownerPart?.letters?.find(l => String(l.id) === String(q.id));
    const trLetter = trPart?.letters?.[String(q.id)];
    const who = trLetter?.who || origLetter?.who || '';
    const snippet = trLetter?.text?.[lang] || origLetter?.text || '';
    const promptPrefix = lang === 'ar' ? 'تعليق' : (lang === 'fr' ? 'Commentaire de' : 'Kommentar von');
    return {
      text: who ? `${promptPrefix} ${who}` : (q.text || ''),
      snippet,
      options: null
    };
  }

  const promptText = qTr?.[lang] || qTr?.text?.[lang] || q.text || '';
  const options = q.type === 'speaker'
    ? getSpeakerOptionsForReview(ownerPart, q, qTr, lang)
    : resolveTrOptions(qTr, lang, q.options);

  return {
    text: promptText,
    snippet: '',
    options
  };
}

function formatAnswerDisplay(q, val, lang = 'de', ownerPart = null, localizedOptions = null) {
  if (val === undefined || val === null || val === '') {
    return lang === 'ar' ? 'لم تتم الإجابة' : (lang === 'fr' ? 'Aucune réponse' : 'Keine Antwort');
  }
  const opts = localizedOptions || q.options;
  const letterMap = { a: 0, b: 1, c: 2 };

  if (q.type === 'mcq' || q.type === 'speaker') {
    const lowerVal = String(val).trim().toLowerCase();
    const idx = Object.prototype.hasOwnProperty.call(letterMap, lowerVal)
      ? letterMap[lowerVal]
      : parseInt(val, 10);
    const letter = ['a', 'b', 'c'][idx] || lowerVal;
    const text = Array.isArray(opts) ? (opts[idx] || '') : '';
    return text ? `${letter}) ${text}` : String(val);
  }
  if (q.type === 'tf') {
    const isRichtig = String(val).toLowerCase() === 'richtig';
    if (lang === 'ar') return isRichtig ? 'صحيح' : 'خطأ';
    if (lang === 'fr') return isRichtig ? 'Vrai' : 'Faux';
    return isRichtig ? 'Richtig' : 'Falsch';
  }
  if (q.type === 'letter') {
    const isJa = String(val).toLowerCase() === 'ja';
    if (lang === 'ar') return isJa ? 'نعم' : 'لا';
    if (lang === 'fr') return isJa ? 'Oui' : 'Non';
    return isJa ? 'Ja' : 'Nein';
  }

  const code = String(val).trim().toUpperCase();
  if (ownerPart && ownerPart.id === 3 && ownerPart.adsFormatted) {
    if (code === 'X' || code === '0') {
      return lang === 'ar'
        ? 'X (لا يوجد إعلان)'
        : (lang === 'fr' ? 'X (Aucune annonce)' : 'X (Keine Anzeige)');
    }
    const adObj = ownerPart.adsFormatted.find((a, i) => (a.code || a.id || String.fromCharCode(65 + i)).toUpperCase() === code);
    if (adObj && adObj.title) {
      return `${code} · ${adObj.title}`;
    }
  }
  return code;
}

function getModuleEvaluationData(moduleType) {
  const isHoren = moduleType === 'horen';
  const moduleParts = testData.filter(t => (isHoren ? (t.isHoren || t.id === 6) : (!t.isHoren && t.id !== 6)));
  const sections = [];
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalUnanswered = 0;
  let totalQuestions = 0;

  if (isHoren && moduleParts.length > 0) {
    const horenPart = moduleParts[0];
    const allHorenQs = allQuestionsOf(horenPart);
    const partBuckets = { 1: [], 2: [], 3: [], 4: [] };

    allHorenQs.forEach((q, idx) => {
      const num = (q.num !== undefined && !isNaN(Number(q.num)))
        ? Number(q.num)
        : (parseInt(String(q.num || q.id).replace(/\D/g, ''), 10) || (idx + 1));
      const pNum = q.teilPart || (num <= 10 ? 1 : (num <= 15 ? 2 : (num <= 22 ? 3 : 4)));
      if (partBuckets[pNum]) partBuckets[pNum].push(q);
    });

    const uiLang = getUiLangCode();
    const horenSubMeta = {
      1: {
        title: uiLang === 'fr' ? 'Compréhension orale · Partie 1' : (uiLang === 'en' ? 'Listening · Part 1' : 'Hören Teil 1'),
        subtitle: uiLang === 'fr' ? 'Textes courts (Q 1–10)' : (uiLang === 'en' ? 'Short texts (Q 1–10)' : 'Kurze Texte (1–10)')
      },
      2: {
        title: uiLang === 'fr' ? 'Compréhension orale · Partie 2' : (uiLang === 'en' ? 'Listening · Part 2' : 'Hören Teil 2'),
        subtitle: uiLang === 'fr' ? 'Exposé / Annonce (Q 11–15)' : (uiLang === 'en' ? 'Talk / Tour (Q 11–15)' : 'Monolog (11–15)')
      },
      3: {
        title: uiLang === 'fr' ? 'Compréhension orale · Partie 3' : (uiLang === 'en' ? 'Listening · Part 3' : 'Hören Teil 3'),
        subtitle: uiLang === 'fr' ? 'Dialogue (Q 16–22)' : (uiLang === 'en' ? 'Conversation (Q 16–22)' : 'Gespräch (16–22)')
      },
      4: {
        title: uiLang === 'fr' ? 'Compréhension orale · Partie 4' : (uiLang === 'en' ? 'Listening · Part 4' : 'Hören Teil 4'),
        subtitle: uiLang === 'fr' ? 'Débat radio (Q 23–30)' : (uiLang === 'en' ? 'Discussion (Q 23–30)' : 'Diskussion (23–30)')
      }
    };

    [1, 2, 3, 4].forEach(pNum => {
      const qs = partBuckets[pNum];
      if (!qs || qs.length === 0) return;
      let c = 0, w = 0, u = 0;
      qs.forEach(q => {
        const val = userAnswers[q.id];
        if (val === undefined || val === '') u++;
        else if (isMatchOrTfCorrect(val, q.answer)) c++;
        else w++;
      });
      totalCorrect += c;
      totalIncorrect += w;
      totalUnanswered += u;
      totalQuestions += qs.length;
      sections.push({
        filterKey: `horen-${pNum}`,
        partId: horenPart.id,
        teilPart: pNum,
        ownerPart: horenPart,
        title: horenSubMeta[pNum].title,
        subtitle: horenSubMeta[pNum].subtitle,
        questions: qs,
        correct: c,
        incorrect: w,
        unanswered: u,
        pct: Math.round((c / qs.length) * 100)
      });
    });
  } else {
    const uiLang = getUiLangCode();
    const lesenSubtitles = {
      1: uiLang === 'fr' ? 'Blog / Récit (Q 1–6)' : (uiLang === 'en' ? 'Blog / Article (Q 1–6)' : 'Blog / Text (1–6)'),
      2: uiLang === 'fr' ? 'Presse (Q 7–12)' : (uiLang === 'en' ? 'News articles (Q 7–12)' : 'Zeitungstexte (7–12)'),
      3: uiLang === 'fr' ? 'Petites annonces (Q 13–19)' : (uiLang === 'en' ? 'Classifieds (Q 13–19)' : 'Anzeigen (13–19)'),
      4: uiLang === 'fr' ? 'Opinions / Forum (Q 20–26)' : (uiLang === 'en' ? 'Opinions (Q 20–26)' : 'Leserbriefe (20–26)'),
      5: uiLang === 'fr' ? 'Règlement (Q 27–30)' : (uiLang === 'en' ? 'Rules / Info (Q 27–30)' : 'Hinweise (27–30)')
    };

    moduleParts.forEach(t => {
      const qs = allQuestionsOf(t);
      let c = 0, w = 0, u = 0;
      qs.forEach(q => {
        const val = userAnswers[q.id];
        if (val === undefined || val === '') u++;
        else if (isMatchOrTfCorrect(val, q.answer)) c++;
        else w++;
      });
      totalCorrect += c;
      totalIncorrect += w;
      totalUnanswered += u;
      totalQuestions += qs.length;
      const shortTitle = (t.title || `Teil ${t.id}`).split(':')[0].trim();
      sections.push({
        filterKey: String(t.id),
        partId: t.id,
        teilPart: null,
        ownerPart: t,
        title: shortTitle,
        subtitle: lesenSubtitles[t.id] || '',
        questions: qs,
        correct: c,
        incorrect: w,
        unanswered: u,
        pct: qs.length > 0 ? Math.round((c / qs.length) * 100) : 0
      });
    });
  }

  // Official Goethe / ÖSD Standard: Lesen and Hören are each scored out of 100 Points independently
  const points = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const pct = points;
  const passed = points >= 60;
  const margin = points - 60;

  return {
    moduleType,
    isHoren,
    moduleParts,
    sections,
    totalCorrect,
    totalIncorrect,
    totalUnanswered,
    answeredCount: totalQuestions - totalUnanswered,
    totalQuestions,
    points,
    pct,
    passed,
    margin
  };
}

function getDualModuleLiveSummary(moduleType) {
  const isHoren = moduleType === 'horen';
  const parts = testData.filter(t => (isHoren ? (t.isHoren || t.id === 6) : (!t.isHoren && t.id !== 6)));
  if (parts.length === 0) return null;

  let correct = 0;
  let answered = 0;
  let total = 0;
  parts.forEach(t => {
    const qs = allQuestionsOf(t);
    qs.forEach(q => {
      total++;
      const val = userAnswers[q.id];
      if (val !== undefined && val !== '') {
        answered++;
        if (isMatchOrTfCorrect(val, q.answer)) correct++;
      }
    });
  });

  const stored = currentTest ? getPassedExamsStore()[currentTest.id]?.[moduleType] : null;
  if (answered === 0 && stored) {
    return {
      exists: true,
      hasData: true,
      points: stored.points,
      passed: !!stored.passed,
      answered: stored.totalQuestions || total,
      total: stored.totalQuestions || total,
      firstPartId: parts[0].id
    };
  }

  const points = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    exists: true,
    hasData: answered > 0,
    points,
    passed: answered > 0 ? points >= 60 : false,
    answered,
    total,
    firstPartId: parts[0].id
  };
}

function renderDualModuleStrip(activeModuleType) {
  const stripEl = document.getElementById('dualModuleStrip');
  if (!stripEl) return;

  const hasHoren = testData.some(t => t.isHoren || t.id === 6);
  const lesenSum = getDualModuleLiveSummary('lesen');
  const horenSum = hasHoren ? getDualModuleLiveSummary('horen') : null;
  const uiLang = getUiLangCode();

  const modules = [
    { type: 'lesen', icon: '📖', label: 'Modul Lesen', sum: lesenSum },
    ...(horenSum ? [{ type: 'horen', icon: '🎧', label: 'Modul Hören', sum: horenSum }] : [])
  ];

  stripEl.innerHTML = modules.map(m => {
    const isActive = m.type === activeModuleType;
    const sum = m.sum;
    let statusBadge = '';
    let actionHtml = '';

    if (sum && sum.hasData) {
      const passLabel = sum.passed
        ? (uiLang === 'fr' ? 'Réussi' : (uiLang === 'en' ? 'Passed' : 'Bestanden'))
        : (uiLang === 'fr' ? 'À revoir' : (uiLang === 'en' ? 'Needs review' : 'Unter 60 P.'));
      statusBadge = `
        <span class="dual-mod-score ${sum.passed ? 'pass' : 'fail'}">
          <strong>${sum.points}/100 P.</strong> · ${passLabel}
        </span>
      `;
      if (!isActive) {
        const inspectLabel = uiLang === 'fr' ? 'Voir les résultats' : (uiLang === 'en' ? 'View results' : 'Auswertung');
        actionHtml = `<button type="button" class="dual-mod-btn" data-res-view="${m.type}">${inspectLabel} →</button>`;
      } else {
        const curLabel = uiLang === 'fr' ? 'Affiché' : (uiLang === 'en' ? 'Active' : 'Aktiv');
        actionHtml = `<span class="dual-mod-active-tag">${curLabel}</span>`;
      }
    } else {
      const pendingLabel = uiLang === 'fr' ? 'Non commencé' : (uiLang === 'en' ? 'Not attempted' : 'Noch offen');
      const startLabel = uiLang === 'fr' ? 'Commencer' : (uiLang === 'en' ? 'Start' : 'Starten');
      statusBadge = `<span class="dual-mod-score pending">${pendingLabel}</span>`;
      actionHtml = sum
        ? `<button type="button" class="dual-mod-btn" data-res-open-part="${sum.firstPartId}">${startLabel} →</button>`
        : '';
    }

    return `
      <div class="dual-mod-card ${isActive ? 'is-active' : ''}">
        <div class="dual-mod-info">
          <span class="dual-mod-title">${m.icon} ${m.label}</span>
          ${statusBadge}
        </div>
        ${actionHtml}
      </div>
    `;
  }).join('');
}

function renderResultsView(moduleType, options = {}) {
  const { scrollTop = false } = options;
  if (!moduleType) {
    moduleType = isCurrentTeilHoren(activeTeil) ? 'horen' : 'lesen';
  }
  lastEvaluatedModule = moduleType;

  const tabsEl = document.getElementById('tabsWrapper');
  const areaEl = document.getElementById('testAreaContainer');
  const footerEl = document.getElementById('footerBar');
  const bannerEl = document.getElementById('candidateBanner');
  const resScreen = document.getElementById('resultsScreen');

  if (tabsEl) tabsEl.style.display = 'none';
  if (areaEl) areaEl.style.display = 'none';
  if (footerEl) footerEl.style.display = 'none';
  if (bannerEl) bannerEl.style.display = 'none';
  if (resScreen) resScreen.style.display = 'block';

  const evalData = getModuleEvaluationData(moduleType);
  const {
    isHoren,
    sections,
    totalCorrect,
    totalIncorrect,
    totalUnanswered,
    totalQuestions,
    points,
    pct,
    passed,
    margin
  } = evalData;

  if (reviewTeilFilter && !sections.some(s => s.filterKey === reviewTeilFilter)) {
    reviewTeilFilter = null;
  }

  const uiLang = getUiLangCode();
  const hasHoren = testData.some(t => t.isHoren || t.id === 6);

  const scoreCircle = document.getElementById('scoreCircle');
  const scoreRing = document.getElementById('scoreProgressRing');
  const thresholdFill = document.getElementById('thresholdFill');
  const resTotalPts = document.getElementById('resTotalPts');
  const resTotalPct = document.getElementById('resTotalPct');
  const statusTag = document.getElementById('statusTag');
  const marginPill = document.getElementById('resultsMarginPill');
  const congratsEl = document.getElementById('candidateCongrats');
  const teilGrid = document.getElementById('teilScoresGrid');
  const moduleBadge = document.getElementById('resModuleBadge');
  const examTitleBadge = document.getElementById('resExamTitleBadge');
  const dateBadge = document.getElementById('resDateBadge');
  const heroTitle = document.getElementById('resultsHeroTitle');

  if (moduleBadge) {
    moduleBadge.textContent = isHoren
      ? (uiLang === 'fr' ? '🎧 MODULE COMPRÉHENSION ORALE · 100 PTS' : (uiLang === 'en' ? '🎧 LISTENING MODULE · 100 PTS' : '🎧 MODUL HÖREN · 100 PUNKTE'))
      : (uiLang === 'fr' ? '📖 MODULE LECTURE · 100 PTS' : (uiLang === 'en' ? '📖 READING MODULE · 100 PTS' : '📖 MODUL LESEN · 100 PUNKTE'));
    moduleBadge.style.display = 'inline-flex';
  }
  if (examTitleBadge && currentTest) {
    examTitleBadge.textContent = currentTest.title || 'Zertifikat B1';
  }
  if (dateBadge) {
    const locale = uiLang === 'fr' ? 'fr-FR' : (uiLang === 'en' ? 'en-GB' : 'de-DE');
    dateBadge.textContent = new Date().toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  }
  if (heroTitle) {
    heroTitle.textContent = uiResText('results.heroTitle', 'Prüfungsauswertung');
  }

  document.querySelectorAll('#resModuleSwitchPills .res-mod-pill').forEach(btn => {
    const mod = btn.dataset.resModule;
    if (mod === 'horen') {
      btn.style.display = hasHoren ? 'inline-flex' : 'none';
    }
    btn.classList.toggle('active', mod === moduleType);
    btn.setAttribute('aria-pressed', mod === moduleType ? 'true' : 'false');
  });

  if (scoreCircle) {
    scoreCircle.style.setProperty('--score-color', passed ? 'var(--success)' : 'var(--danger)');
    scoreCircle.style.setProperty('--score-pct', String(pct));
    scoreCircle.classList.toggle('is-pass', passed);
    scoreCircle.classList.toggle('is-fail', !passed);
  }
  if (scoreRing) {
    scoreRing.value = points;
    scoreRing.max = 100;
    scoreRing.setAttribute('aria-label', `${isHoren ? 'Modul Hören' : 'Modul Lesen'}`);
    scoreRing.setAttribute('aria-valuetext', `${points} / 100 (${pct}%)`);
  }
  if (thresholdFill) {
    thresholdFill.style.width = `${pct}%`;
    thresholdFill.className = `threshold-fill ${passed ? 'pass' : 'fail'}`;
  }

  if (resTotalPts) resTotalPts.textContent = `${points} / 100 P.`;
  if (resTotalPct) {
    const solvedWord = uiLang === 'fr' ? 'correctes' : (uiLang === 'en' ? 'correct' : 'richtig');
    resTotalPct.textContent = `${totalCorrect}/${totalQuestions} ${solvedWord} (${pct}%)`;
  }

  if (statusTag) {
    statusTag.className = `status-tag ${passed ? 'pass' : 'fail'}`;
    statusTag.textContent = passed ? '✓ BESTANDEN (≥ 60 P.)' : '✗ NICHT BESTANDEN (< 60 P.)';
  }
  if (marginPill) {
    if (passed) {
      marginPill.className = 'results-margin-pill pass';
      marginPill.textContent = margin === 0
        ? (uiLang === 'fr' ? 'Seuil exact (60 P.)' : (uiLang === 'en' ? 'Exact pass mark (60)' : 'Punktlandung (60 P.)'))
        : (uiLang === 'fr' ? `+${margin} pts au-dessus du seuil` : (uiLang === 'en' ? `+${margin} pts above threshold` : `+${margin} P. über Grenze`));
    } else {
      const needed = Math.abs(margin);
      marginPill.className = 'results-margin-pill fail';
      marginPill.textContent = uiLang === 'fr'
        ? `${needed} pts manquants pour réussir`
        : (uiLang === 'en' ? `${needed} pts short of 60` : `Noch ${needed} P. bis 60 P.`);
    }
  }

  const candidateName = document.getElementById('friendName')?.value?.trim() || 'Sirin';
  const modTitle = isHoren ? 'Modul Hören' : 'Modul Lesen';
  if (congratsEl) {
    if (uiLang === 'fr') {
      congratsEl.textContent = passed
        ? `Félicitations, ${candidateName} ! Vous avez réussi le ${modTitle} (${currentTest.title}) avec ${points}/100 points.`
        : `Courage, ${candidateName} ! Vous avez obtenu ${points}/100 points au ${modTitle} (minimum requis : 60). Consultez les explications ci-dessous.`;
    } else if (uiLang === 'en') {
      congratsEl.textContent = passed
        ? `Congratulations, ${candidateName}! You passed ${modTitle} (${currentTest.title}) with ${points}/100 points.`
        : `Keep going, ${candidateName}! You scored ${points}/100 points in ${modTitle} (60 required to pass). Review the explanations below.`;
    } else {
      congratsEl.textContent = passed
        ? `Herzlichen Glückwunsch, ${candidateName}! Du hast das ${modTitle} (${currentTest.title}) mit ${points}/100 Punkten erfolgreich bestanden!`
        : `Kopf hoch, ${candidateName}! Im ${modTitle} hast du ${points}/100 Punkte erreicht (mindestens 60 erforderlich). Schau dir die Lösungen in der Überprüfung an.`;
    }
  }

  const kpiCorrect = document.getElementById('kpiCorrectVal');
  const kpiIncorrect = document.getElementById('kpiIncorrectVal');
  const kpiUnanswered = document.getElementById('kpiUnansweredVal');
  const kpiTime = document.getElementById('kpiTimeVal');
  if (kpiCorrect) kpiCorrect.textContent = String(totalCorrect);
  if (kpiIncorrect) kpiIncorrect.textContent = String(totalIncorrect);
  if (kpiUnanswered) kpiUnanswered.textContent = String(totalUnanswered);
  if (kpiTime) {
    if (isHoren) {
      kpiTime.textContent = `${totalQuestions - totalUnanswered}/${totalQuestions}`;
    } else {
      kpiTime.textContent = typeof formatTime === 'function' ? formatTime(timeLeft) : '—';
    }
  }

  renderDualModuleStrip(moduleType);

  if (teilGrid) {
    const canUseJsSiblingDelay = typeof CSS === 'undefined' || typeof CSS.supports !== 'function'
      || !CSS.supports('animation-delay: calc(sibling-index() * 0.1s)');

    const teilBreakdownHtml = sections.map((sec, idx) => {
      const qCount = sec.questions.length;
      const isSelected = reviewTeilFilter === sec.filterKey;
      const toneClass = sec.pct >= 60 ? 'is-strong' : 'is-weak';
      const inlineStyle = canUseJsSiblingDelay ? ` style="--sibling-index:${idx};"` : '';

      return `
        <article class="teil-score-card ${toneClass} ${isSelected ? 'is-active-filter' : ''}"${inlineStyle}>
          <button type="button" class="teil-score-btn" data-teil-filter="${sec.filterKey}" aria-pressed="${isSelected ? 'true' : 'false'}">
            <div class="teil-card-top">
              <span class="title">${escapeResultHtml(sec.title)}</span>
              <span class="teil-pct-badge ${toneClass}">${sec.pct}%</span>
            </div>
            <div class="val">${sec.correct} <span class="val-total">/ ${qCount}</span></div>
            <progress class="teil-progress ${toneClass}" value="${sec.correct}" max="${Math.max(1, qCount)}" aria-label="${escapeResultHtml(sec.title)}: ${sec.correct} / ${qCount}"></progress>
            <div class="teil-card-meta">
              <span class="meta-ok">✓ ${sec.correct}</span>
              <span class="meta-err">✗ ${sec.incorrect}</span>
              ${sec.unanswered > 0 ? `<span class="meta-open">○ ${sec.unanswered}</span>` : `<span class="meta-sub">${escapeResultHtml(sec.subtitle)}</span>`}
            </div>
          </button>
        </article>
      `;
    }).join('');
    teilGrid.innerHTML = teilBreakdownHtml;
  }

  // Update dynamic action buttons
  const backBtn = document.getElementById('btnBackToExam');
  if (backBtn) {
    backBtn.textContent = uiResText('results.backToExam', '← Zurück zur Prüfung');
  }

  const switchBtn = document.getElementById('btnSwitchModule');
  if (switchBtn) {
    if (!isHoren && hasHoren) {
      switchBtn.style.display = 'inline-flex';
      switchBtn.textContent = uiResText('results.switchToHoren', 'Weiter zum Modul Hören →');
    } else if (isHoren) {
      switchBtn.style.display = 'inline-flex';
      switchBtn.textContent = uiResText('results.switchToLesen', '← Zurück zum Modul Lesen');
    } else {
      switchBtn.style.display = 'none';
    }
  }

  const restartBtn = document.getElementById('restartBtn');
  if (restartBtn) {
    restartBtn.textContent = isHoren
      ? uiResText('results.restartHoren', 'Modul Hören neu starten')
      : uiResText('results.restartLesen', 'Modul Lesen neu starten');
  }

  renderReviewList(moduleType, evalData);

  if (scrollTop && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function showResults(moduleType) {
  if (!moduleType) {
    moduleType = isCurrentTeilHoren(activeTeil) ? 'horen' : 'lesen';
  }
  reviewTeilFilter = null;
  timerRunning = false;
  syncAllMistakes();
  sendModuleResultsEmail(moduleType);

  const evalData = getModuleEvaluationData(moduleType);

  // Record in persistent storage
  recordExamPassed(currentTest.id, moduleType, {
    passed: evalData.passed,
    score: evalData.totalCorrect,
    totalQuestions: evalData.totalQuestions,
    points: evalData.points,
    pct: evalData.pct
  });

  if (typeof window.recordCoachAttempt === 'function') {
    window.recordCoachAttempt(
      currentTest.id,
      currentTest.badge || currentTest.title,
      moduleType,
      evalData.points,
      evalData.passed
    );
  }
  if (window.B1CoachHub && typeof window.B1CoachHub.updateCoachBadges === 'function') {
    window.B1CoachHub.updateCoachBadges();
  }

  renderResultsView(moduleType, { scrollTop: true });
}

function syncExpandAllButtonState() {
  const toggleBtn = document.getElementById('toggleAllExpBtn');
  const labelEl = document.getElementById('toggleAllExpLabel');
  const listEl = document.getElementById('reviewItemsList');
  if (!toggleBtn || !labelEl || !listEl) return;

  const detailsEls = listEl.querySelectorAll('details.review-exp-details');
  if (detailsEls.length === 0) {
    toggleBtn.style.display = 'none';
    return;
  }
  toggleBtn.style.display = 'inline-flex';
  const allOpen = Array.from(detailsEls).every(d => d.open);
  toggleBtn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
  labelEl.textContent = allOpen
    ? uiResText('results.collapseAll', 'Alle Erklärungen schließen')
    : uiResText('results.expandAll', 'Alle Erklärungen öffnen');
}

function renderReviewList(moduleType = lastEvaluatedModule, precomputedEval = null) {
  const listEl = document.getElementById('reviewItemsList');
  if (!listEl) return;

  const evalData = precomputedEval || getModuleEvaluationData(moduleType);
  const { sections } = evalData;
  const activeSection = reviewTeilFilter
    ? sections.find(s => s.filterKey === reviewTeilFilter)
    : null;

  const scopedItems = [];
  sections.forEach(sec => {
    if (activeSection && sec.filterKey !== activeSection.filterKey) return;
    sec.questions.forEach(q => {
      const userVal = userAnswers[q.id];
      const isUnanswered = userVal === undefined || userVal === '';
      const isCorrect = !isUnanswered && isMatchOrTfCorrect(userVal, q.answer);
      const status = isUnanswered ? 'unanswered' : (isCorrect ? 'correct' : 'incorrect');
      scopedItems.push({ sec, q, userVal, isUnanswered, isCorrect, status });
    });
  });

  const counts = {
    all: scopedItems.length,
    incorrect: scopedItems.filter(i => i.status === 'incorrect').length,
    correct: scopedItems.filter(i => i.status === 'correct').length,
    unanswered: scopedItems.filter(i => i.status === 'unanswered').length
  };

  [
    { filter: 'all', key: 'results.filterAll', fallback: 'Alle' },
    { filter: 'incorrect', key: 'results.filterIncorrect', fallback: 'Falsch' },
    { filter: 'correct', key: 'results.filterCorrect', fallback: 'Richtig' },
    { filter: 'unanswered', key: 'results.filterUnanswered', fallback: 'Offen' }
  ].forEach(({ filter, key, fallback }) => {
    const btn = document.querySelector(`#resultsScreen .filter-btn[data-filter="${filter}"]`);
    if (btn) {
      btn.textContent = `${uiResText(key, fallback)} (${counts[filter]})`;
      btn.classList.toggle('active', reviewFilter === filter);
    }
  });

  const chipEl = document.getElementById('activeTeilFilterChip');
  if (chipEl) {
    if (activeSection) {
      chipEl.style.display = 'inline-flex';
      chipEl.textContent = `${activeSection.title} ✕`;
      chipEl.setAttribute('aria-label', `${activeSection.title} Filter entfernen`);
    } else {
      chipEl.style.display = 'none';
    }
  }

  document.querySelectorAll('#resultsLangSwitch .lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === questionsLang);
  });

  const isAr = questionsLang === 'ar';
  if (isAr) {
    listEl.classList.add('lang-ar');
    listEl.setAttribute('dir', 'rtl');
    listEl.setAttribute('lang', 'ar');
  } else {
    listEl.classList.remove('lang-ar');
    listEl.setAttribute('dir', 'ltr');
    listEl.setAttribute('lang', questionsLang);
  }

  const visibleItems = scopedItems.filter(item => {
    if (reviewFilter === 'correct') return item.status === 'correct';
    if (reviewFilter === 'incorrect') return item.status === 'incorrect';
    if (reviewFilter === 'unanswered') return item.status === 'unanswered';
    return true;
  });

  const uiLang = getUiLangCode();
  const metaEl = document.getElementById('reviewShowingMeta');
  if (metaEl) {
    const scopeTitle = activeSection ? activeSection.title : (evalData.isHoren ? 'Modul Hören' : 'Modul Lesen');
    metaEl.textContent = uiLang === 'fr'
      ? `${visibleItems.length} sur ${scopedItems.length} · ${scopeTitle}`
      : (uiLang === 'en'
        ? `${visibleItems.length} of ${scopedItems.length} · ${scopeTitle}`
        : `${visibleItems.length} von ${scopedItems.length} · ${scopeTitle}`);
  }

  const labels = {
    aufgabe: isAr ? 'سؤال' : (questionsLang === 'fr' ? 'Question' : 'Aufgabe'),
    yours: isAr ? 'إجابتك:' : (questionsLang === 'fr' ? 'Votre réponse :' : 'Deine Antwort:'),
    correct: isAr ? 'الحل الصحيح:' : (questionsLang === 'fr' ? 'Bonne réponse :' : 'Richtige Lösung:'),
    statusCorrect: isAr ? 'صحيح' : (questionsLang === 'fr' ? 'Correct' : 'Richtig'),
    statusIncorrect: isAr ? 'خطأ' : (questionsLang === 'fr' ? 'Faux' : 'Falsch'),
    statusUnanswered: isAr ? 'غير مجاب' : (questionsLang === 'fr' ? 'Sans réponse' : 'Offen'),
    showExp: isAr ? 'عرض الشرح والدليل' : (questionsLang === 'fr' ? 'Afficher l\'explication' : 'Erklärung & Textbeleg anzeigen'),
    jumpLabel: evalData.isHoren
      ? (isAr ? 'الانتقال إلى السؤال' : (questionsLang === 'fr' ? 'Aller à l\'audio' : 'Zur Höraufgabe'))
      : (isAr ? 'الانتقال للنص' : (questionsLang === 'fr' ? 'Voir dans l\'examen' : 'Zum Text'))
  };

  const canUseJsSiblingDelay = typeof CSS === 'undefined' || typeof CSS.supports !== 'function'
    || !CSS.supports('animation-delay: calc(sibling-index() * 0.1s)');

  const itemsHtml = visibleItems.map((item, idx) => {
    const { sec, q, userVal, isUnanswered, isCorrect, status } = item;
    const localized = getLocalizedReviewQuestion(sec.ownerPart, q, questionsLang);
    const userStr = formatAnswerDisplay(q, userVal, questionsLang, sec.ownerPart, localized.options);
    const corrStr = formatAnswerDisplay(q, q.answer, questionsLang, sec.ownerPart, localized.options);
    const expHtml = renderExplanationBoxHtml(q, userVal, isCorrect);
    const displayNum = q.num || q.id;
    const badgeGlyph = isCorrect ? '✓' : (isUnanswered ? '○' : '✗');
    const statusLabel = isCorrect ? labels.statusCorrect : (isUnanswered ? labels.statusUnanswered : labels.statusIncorrect);
    const inlineStyle = canUseJsSiblingDelay ? ` style="--sibling-index:${idx};"` : '';

    return `
      <article class="review-item is-${status}"${inlineStyle}>
        <div class="review-badge" aria-hidden="true">${badgeGlyph}</div>
        <div class="review-content">
          <div class="review-top-row">
            <span class="review-teil-tag">${escapeResultHtml(sec.title)} · ${labels.aufgabe} ${escapeResultHtml(displayNum)}</span>
            <span class="review-status-pill is-${status}">${badgeGlyph} ${statusLabel}</span>
            <button type="button" class="review-jump-btn" onclick="exitResultsToExam(${sec.partId}, '${escapeResultHtml(q.id)}', false)">
              ↗ ${labels.jumpLabel}
            </button>
          </div>
          <div class="review-qtitle">${escapeResultHtml(localized.text)}</div>
          ${localized.snippet ? `<div class="review-letter-snippet">„${escapeResultHtml(localized.snippet)}“</div>` : ''}
          <div class="review-answers">
            <span class="review-ans-chip ${isCorrect ? 'is-ok' : (isUnanswered ? 'is-open' : 'is-err')}">
              <span class="ans-chip-k">${labels.yours}</span>
              <strong>${escapeResultHtml(userStr)}</strong>
            </span>
            ${!isCorrect ? `
              <span class="review-ans-chip is-solution">
                <span class="ans-chip-k">${labels.correct}</span>
                <strong>${escapeResultHtml(corrStr)}</strong>
              </span>
            ` : ''}
          </div>
          ${expHtml ? `
            <details class="review-exp-details" id="review-exp-${escapeResultHtml(q.id)}">
              <summary class="review-exp-summary">
                <span class="review-exp-summary-icon" aria-hidden="true">💡</span>
                <span class="review-exp-summary-label">${labels.showExp}</span>
              </summary>
              <div class="review-exp-body">
                ${expHtml}
              </div>
            </details>
          ` : ''}
        </div>
      </article>
    `;
  }).join('');

  const emptyMsg = uiLang === 'fr'
    ? 'Aucune question dans ce filtre.'
    : (uiLang === 'en' ? 'No questions match this filter.' : 'Keine Aufgaben in diesem Filter.');
  listEl.innerHTML = itemsHtml || `<div class="review-empty-state">${emptyMsg}</div>`;
  syncExpandAllButtonState();
}

function copyTextWithFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
  }
  return Promise.resolve(legacyCopy(text));
}

function legacyCopy(text) {
  if (typeof document === 'undefined' || !document.body) return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function initResultsActions() {
  document.querySelectorAll('#resultsScreen .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#resultsScreen .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      reviewFilter = btn.dataset.filter || 'all';
      renderReviewList(lastEvaluatedModule);
    });
  });

  const teilGrid = document.getElementById('teilScoresGrid');
  if (teilGrid) {
    teilGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-teil-filter]');
      if (!btn) return;
      const selected = btn.dataset.teilFilter;
      reviewTeilFilter = (reviewTeilFilter === selected) ? null : selected;
      renderResultsView(lastEvaluatedModule, { scrollTop: false });
    });
  }

  const chipEl = document.getElementById('activeTeilFilterChip');
  if (chipEl) {
    chipEl.addEventListener('click', () => {
      reviewTeilFilter = null;
      renderResultsView(lastEvaluatedModule, { scrollTop: false });
    });
  }

  const modPills = document.getElementById('resModuleSwitchPills');
  if (modPills) {
    modPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-res-module]');
      if (!btn || btn.dataset.resModule === lastEvaluatedModule) return;
      reviewTeilFilter = null;
      renderResultsView(btn.dataset.resModule, { scrollTop: false });
    });
  }

  const dualStrip = document.getElementById('dualModuleStrip');
  if (dualStrip) {
    dualStrip.addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-res-view]');
      if (viewBtn) {
        reviewTeilFilter = null;
        renderResultsView(viewBtn.dataset.resView, { scrollTop: false });
        return;
      }
      const openBtn = e.target.closest('[data-res-open-part]');
      if (openBtn) {
        exitResultsToExam(Number(openBtn.dataset.resOpenPart));
      }
    });
  }

  const resLangSwitch = document.getElementById('resultsLangSwitch');
  if (resLangSwitch) {
    resLangSwitch.addEventListener('click', (e) => {
      const btn = e.target.closest('.lang-btn[data-lang]');
      if (!btn) return;
      const newLang = btn.dataset.lang;
      if (newLang && newLang !== questionsLang) {
        questionsLang = newLang;
        try {
          localStorage.setItem('b1_questions_lang', questionsLang);
        } catch (err) {}
        renderReviewList(lastEvaluatedModule);
      }
    });
  }

  const toggleAllBtn = document.getElementById('toggleAllExpBtn');
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      const listEl = document.getElementById('reviewItemsList');
      if (!listEl) return;
      const detailsEls = listEl.querySelectorAll('details.review-exp-details');
      if (detailsEls.length === 0) return;
      const shouldOpen = !Array.from(detailsEls).every(d => d.open);
      detailsEls.forEach(d => {
        d.open = shouldOpen;
      });
      syncExpandAllButtonState();
    });
  }

  const reviewListEl = document.getElementById('reviewItemsList');
  if (reviewListEl) {
    reviewListEl.addEventListener('toggle', () => {
      syncExpandAllButtonState();
    }, true);
  }

  const copyBtn = document.getElementById('copyBtn');
  if (copyBtn) {
    let copyTimer = null;
    let copyClicks = 0;
    copyBtn.addEventListener('click', () => {
      const evalData = getModuleEvaluationData(lastEvaluatedModule);
      const name = document.getElementById('friendName')?.value?.trim() || 'Sirin';
      const modName = lastEvaluatedModule === 'horen' ? 'Modul Hören' : 'Modul Lesen';
      const verdict = evalData.passed ? 'BESTANDEN' : 'NICHT BESTANDEN';
      const partsSummary = evalData.sections
        .map(s => `${s.title}: ${s.correct}/${s.questions.length} (${s.pct}%)`)
        .join(' | ');
      const summary = `B1 Prüfungssimulation (${currentTest.title} · ${modName}) — ${name} — ${evalData.points}/100 P. (${evalData.totalCorrect}/${evalData.totalQuestions}) [${verdict}] — ${partsSummary}`;

      copyTextWithFallback(summary).then((ok) => {
        clearTimeout(copyTimer);
        copyClicks++;
        const suffix = copyClicks % 2 === 0 ? '\u00A0' : '';
        const statusEl = document.getElementById('copyStatusMsg');
        const uiLang = getUiLangCode();
        if (ok) {
          delete copyBtn.dataset.failed;
          copyBtn.dataset.copied = 'true';
          const okMsg = (uiLang === 'fr' ? 'Copié !' : (uiLang === 'en' ? 'Copied!' : 'Kopiert!')) + suffix;
          if (statusEl) {
            statusEl.textContent = okMsg;
            statusEl.className = 'copy-status-pill is-visible is-ok';
          }
          showEmailSentToast('Ergebnis in die Zwischenablage kopiert!');
        } else {
          delete copyBtn.dataset.copied;
          copyBtn.dataset.failed = 'true';
          const failMsg = (uiLang === 'fr' ? 'Échec' : (uiLang === 'en' ? 'Copy failed' : 'Fehlgeschlagen')) + suffix;
          if (statusEl) {
            statusEl.textContent = failMsg;
            statusEl.className = 'copy-status-pill is-visible is-fail';
          }
        }
        copyTimer = setTimeout(() => {
          delete copyBtn.dataset.copied;
          delete copyBtn.dataset.failed;
          if (statusEl) {
            statusEl.textContent = '';
            statusEl.className = 'copy-status-pill';
          }
        }, 2500);
      });
    });
  }

  const backBtn = document.getElementById('btnBackToExam');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      exitResultsToExam(activeTeil);
    });
  }

  const switchBtn = document.getElementById('btnSwitchModule');
  if (switchBtn) {
    switchBtn.addEventListener('click', () => {
      const targetTeil = (lastEvaluatedModule === 'lesen') ? 6 : 1;
      exitResultsToExam(targetTeil);
    });
  }

  const restartBtn = document.getElementById('restartBtn');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      const isHoren = lastEvaluatedModule === 'horen';
      const modParts = testData.filter(t => isHoren ? (t.isHoren || t.id === 6) : (!t.isHoren && t.id !== 6));
      const msg = isHoren
        ? 'Möchten Sie Ihre Antworten für das Modul Hören wirklich zurücksetzen und neu beginnen?'
        : 'Möchten Sie Ihre Antworten für das Modul Lesen wirklich zurücksetzen und neu beginnen?';
      if (!confirm(msg)) return;

      modParts.forEach(t => {
        const qs = allQuestionsOf(t);
        qs.forEach(q => {
          delete userAnswers[q.id];
          flaggedQuestions.delete(q.id);
        });
        revealedTeils.delete(t.id);
        if (t.isHoren) {
          [1, 2, 3, 4].forEach(p => revealedTeils.delete(`horen-${p}`));
        }
      });

      saveSession();
      exitResultsToExam(isHoren ? 6 : 1);
    });
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('b1:ui-lang-changed', () => {
      const resScreen = document.getElementById('resultsScreen');
      if (resScreen && resScreen.style.display !== 'none') {
        renderResultsView(lastEvaluatedModule, { scrollTop: false });
      }
    });
  }
}

/* ---------------- AUTO-SAVE & SESSION RECOVERY ---------------- */
function saveSession() {
  if (!currentTest) return;
  try {
    const store = getTestsAnswersStore();
    store[currentTest.id] = {
      testId: currentTest.id,
      testIndex: currentTestIndex,
      activeTeil,
      timeLeft,
      userAnswers: { ...userAnswers },
      flagged: Array.from(flaggedQuestions),
      revealed: Array.from(revealedTeils),
      candidateName: document.getElementById('friendName')?.value || 'Sirin',
      updatedAt: Date.now()
    };
    localStorage.setItem(TESTS_ANSWERS_STORAGE_KEY, JSON.stringify(store));
    localStorage.setItem(LAST_ACTIVE_TEST_KEY, currentTest.id);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(store[currentTest.id]));
  } catch (e) {
    console.warn('[Memory] Failed to save session:', e);
  }
}

function checkSavedSession() {
  const banner = document.getElementById('sessionResumeBanner');
  if (banner) banner.style.display = 'none';
}

/* ---------------- KEYBOARD SHORTCUTS ---------------- */
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      closeMatrixModal();
      if (typeof closeVocabModal === 'function') closeVocabModal();
      if (typeof closeMistakesModal === 'function') closeMistakesModal();
      if (typeof closeFocusReaderModal === 'function') closeFocusReaderModal();
    }
    if ((e.key === 'l' || e.key === 'L') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const focusModal = document.getElementById('focusReaderModal');
      if (focusModal && focusModal.style.display === 'flex') {
        closeFocusReaderModal();
      } else {
        openFocusReaderModal();
      }
    }
    if (e.altKey && (e.key === 'n' || e.key === 'N')) {
      e.preventDefault();
      document.getElementById('nextTeilBtn')?.click();
    }
    if (e.altKey && (e.key === 'p' || e.key === 'P')) {
      e.preventDefault();
      document.getElementById('prevTeilBtn')?.click();
    }
  });

  // Candidate name initialization and persistence (defaults to Sirin)
  const nameInp = document.getElementById('friendName');
  if (nameInp) {
    const savedName = localStorage.getItem('b1_candidate_name');
    nameInp.value = (savedName && savedName.trim()) ? savedName : 'Sirin';
    nameInp.addEventListener('input', () => {
      localStorage.setItem('b1_candidate_name', nameInp.value);
      saveSession();
    });
  }
}

/* ---------------- PWA & MOBILE INSTALLATION ---------------- */
function initPwaServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        console.log('B1 Prüfung PWA ServiceWorker active:', reg.scope);
      }).catch((err) => {
        console.warn('ServiceWorker registration error:', err);
      });
    });
  }
}

function initIosInstallPrompt() {
  const nav = typeof window !== 'undefined' ? window.navigator : (typeof navigator !== 'undefined' ? navigator : null);
  const ua = (nav?.userAgent || '').toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isStandalone = (nav?.standalone === true) || Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  const isDismissed = localStorage.getItem('b1_ios_prompt_dismissed') === '1';

  if (isIos && !isStandalone && !isDismissed) {
    const promptEl = document.getElementById('iosInstallPrompt');
    const closeBtn = document.getElementById('closeIosPromptBtn');
    if (promptEl) {
      setTimeout(() => {
        promptEl.style.display = 'flex';
      }, 2500);

      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          promptEl.style.display = 'none';
          localStorage.setItem('b1_ios_prompt_dismissed', '1');
        });
      }
    }
  }
}

let deferredAndroidInstallPrompt = null;
function initAndroidInstallPrompt() {
  const isStandalone = Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  const isDismissed = localStorage.getItem('b1_android_prompt_dismissed') === '1';

  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredAndroidInstallPrompt = e;

    if (!isStandalone && !isDismissed) {
      const promptEl = document.getElementById('androidInstallPrompt');
      const installBtn = document.getElementById('androidInstallBtn');
      const closeBtn = document.getElementById('closeAndroidPromptBtn');

      if (promptEl) {
        setTimeout(() => {
          promptEl.style.display = 'flex';
        }, 2200);

        if (installBtn) {
          installBtn.addEventListener('click', async () => {
            if (deferredAndroidInstallPrompt) {
              promptEl.style.display = 'none';
              deferredAndroidInstallPrompt.prompt();
              await deferredAndroidInstallPrompt.userChoice;
              deferredAndroidInstallPrompt = null;
            }
          });
        }

        if (closeBtn) {
          closeBtn.addEventListener('click', () => {
            promptEl.style.display = 'none';
            localStorage.setItem('b1_android_prompt_dismissed', '1');
          });
        }
      }
    }
  });

  window.addEventListener('appinstalled', () => {
    const promptEl = document.getElementById('androidInstallPrompt');
    if (promptEl) promptEl.style.display = 'none';
    deferredAndroidInstallPrompt = null;
  });
}

/* ---------------- UI DESIGN & INTERACTION UPGRADE ENGINE ---------------- */
function initUiDesignUpgrades() {
  if (document.getElementById('b1-js-design-upgrades')) return;

  const styleEl = document.createElement('style');
  styleEl.id = 'b1-js-design-upgrades';
  styleEl.textContent = `
    @keyframes b1CardEntrance {
      from {
        opacity: 0;
        transform: translateY(12px) scale(0.99);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    .b1-animate-in {
      animation: b1CardEntrance 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .panel-header.is-scrolled {
      box-shadow: 0 8px 20px -6px rgba(15, 23, 42, 0.12) !important;
      border-bottom-color: var(--border-hover) !important;
    }

    [data-theme="dark"] .panel-header.is-scrolled {
      box-shadow: 0 10px 25px -6px rgba(0, 0, 0, 0.55) !important;
    }

    .option-label:active,
    .option-pill:active,
    .tf-btn:active,
    .speaker-btn:active {
      transform: scale(0.985) !important;
    }

    .theme-btn-spin svg {
      transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
      transform: rotate(180deg) scale(1.1);
    }
  `;
  document.head.appendChild(styleEl);

  function animatePanelChildren(container) {
    if (!container) return;
    const selector = [
      '.question-card',
      '.letter-card',
      '.anzeige-wrapper',
      '.horen-teil-section',
      '.horen-q-card'
    ].join(', ');

    const cards = container.querySelectorAll(selector);
    cards.forEach((card, index) => {
      card.classList.remove('b1-animate-in');
      const delay = Math.min(index * 35, 350);
      card.style.animationDelay = `${delay}ms`;
      void card.offsetWidth;
      card.classList.add('b1-animate-in');
    });
  }

  const panelIds = ['passagePanel', 'questionsPanel'];
  panelIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;

    let rafId = null;
    const observer = new MutationObserver((mutations) => {
      const hasAddedNodes = mutations.some((m) => m.addedNodes.length > 0);
      if (!hasAddedNodes) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        animatePanelChildren(el);
        attachPanelScrollListeners();
      });
    });

    observer.observe(el, { childList: true });
  });

  function attachPanelScrollListeners() {
    const stickyPanels = document.querySelectorAll('.sticky-panel');
    stickyPanels.forEach((panel) => {
      if (panel.dataset.scrollBound === 'true') return;
      panel.dataset.scrollBound = 'true';

      panel.addEventListener('scroll', () => {
        const header = panel.querySelector('.panel-header');
        if (!header) return;
        if (panel.scrollTop > 8) {
          header.classList.add('is-scrolled');
        } else {
          header.classList.remove('is-scrolled');
        }
      }, { passive: true });
    });
  }

  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      themeToggle.classList.add('theme-btn-spin');
      setTimeout(() => themeToggle.classList.remove('theme-btn-spin'), 420);
    });
  }

  const tabsNav = document.getElementById('tabs');
  if (tabsNav) {
    tabsNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (btn && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
  }
}

/* ---------------- GLOBAL WINDOW EXPORTS ---------------- */
function switchTeil(id) {
  activeTeil = id;
  renderCurrentTeil();
  saveSession();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.loadModelTest = loadModelTest;
window.switchTeil = switchTeil;

/* ---------------- APPLICATION INITIALIZATION ---------------- */
function initApplication() {
  initTheme();
  initFullscreen();
  initFontSizeControls();
  initHighlighter();
  initTestSelector();
  initEmailService();
  initVocabHighlighting();
  initVocabModal();
  initMistakesModal();
  initFocusReaderModal();
  initMatrixModal();
  initKeyboardShortcuts();
  initFooterNavigation();
  initResultsActions();
  initPwaServiceWorker();
  initIosInstallPrompt();
  initAndroidInstallPrompt();

  const lastActiveTestId = localStorage.getItem(LAST_ACTIVE_TEST_KEY);
  let initialIdx = 0;
  if (lastActiveTestId) {
    const found = modelTests.findIndex(m => m.id === lastActiveTestId);
    if (found !== -1) initialIdx = found;
  }
  loadModelTest(initialIdx);
  checkSavedSession();
  initUiDesignUpgrades();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApplication);
} else {
  initApplication();
}