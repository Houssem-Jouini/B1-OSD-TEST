/* ==========================================================================
   B1 PRÜFUNGSSIMULATION — COACH HUB: WEAKNESS DASHBOARD & MISTAKES REPLAY
   Feature 1: Cross-test per-Teil Weakness Analytics, Smart 2x-Mastery
   Mistakes Replay (Fehler-Trainer), and Auto-Saved Personal Vocab SRS.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const MISTAKES_KEY = 'b1_mistakes_v1';
  const TESTS_ANSWERS_KEY = 'b1_tests_answers_v2';
  const QUICKWORD_CACHE_KEY = 'b1_quickword_cache_v1';
  const SAVED_VOCAB_KEY = 'b1_saved_vocab_v1';
  const PERSONAL_SRS_KEY = 'b1_personal_vocab_srs_v1';

  /* ---------------- LOCALIZATION HELPER ---------------- */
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

  /* ---------------- DATA & STORAGE HELPERS ---------------- */
  function safeJsonParse(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeJsonSave(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function getAllModels() {
    if (typeof window.modelTests !== 'undefined' && Array.isArray(window.modelTests)) {
      return window.modelTests;
    }
    if (typeof modelTests !== 'undefined' && Array.isArray(modelTests)) {
      return modelTests;
    }
    return [];
  }

  function getQuestionsOfPart(part) {
    if (!part) return [];
    const out = [];
    if (Array.isArray(part.questions)) out.push(...part.questions);
    if (Array.isArray(part.questions2)) out.push(...part.questions2);
    if (Array.isArray(part.letters)) out.push(...part.letters);
    return out;
  }

  function getHorenSubPart(q, idx) {
    if (q && q.teilPart) return Number(q.teilPart);
    const num = (q && q.num !== undefined && !isNaN(Number(q.num)))
      ? Number(q.num)
      : (parseInt(String((q && (q.num || q.id)) || '').replace(/\D/g, ''), 10) || (idx + 1));
    if (num <= 10) return 1;
    if (num <= 15) return 2;
    if (num <= 22) return 3;
    return 4;
  }

  function isAnswerCorrect(userVal, correctVal) {
    if (userVal === undefined || userVal === null || userVal === '') return false;
    if (typeof window.isMatchOrTfCorrect === 'function') {
      return window.isMatchOrTfCorrect(userVal, correctVal);
    }
    const u = String(userVal).trim().toLowerCase();
    const c = String(correctVal).trim().toLowerCase();
    if (u === c) return true;
    if ((u === '0' || u === 'x') && (c === '0' || c === 'x')) return true;
    return false;
  }

  function getCombinedSavedAnswers() {
    const store = safeJsonParse(TESTS_ANSWERS_KEY, {});
    // Also merge live active session answers if present
    try {
      if (typeof currentTest !== 'undefined' && currentTest && currentTest.id && typeof userAnswers !== 'undefined') {
        const curEntry = store[currentTest.id] ? { ...store[currentTest.id] } : { answers: {} };
        curEntry.answers = { ...(curEntry.answers || {}), ...userAnswers };
        store[currentTest.id] = curEntry;
      }
    } catch (e) {}
    return store;
  }

  function getSectionMetaList() {
    return [
      { key: 'lesen-1', module: 'lesen', teilId: 1, horenPart: null, label: t('Lesen · Teil 1 (Blog)', 'Lesen · Teil 1 (Blog)', 'Reading · Part 1 (Blog)'), short: 'L1', icon: '📝' },
      { key: 'lesen-2', module: 'lesen', teilId: 2, horenPart: null, label: t('Lesen · Teil 2 (Presse)', 'Lesen · Teil 2 (Presse)', 'Reading · Part 2 (Press)'), short: 'L2', icon: '📰' },
      { key: 'lesen-3', module: 'lesen', teilId: 3, horenPart: null, label: t('Lesen · Teil 3 (Annonces)', 'Lesen · Teil 3 (Anzeigen)', 'Reading · Part 3 (Ads)'), short: 'L3', icon: '📌' },
      { key: 'lesen-4', module: 'lesen', teilId: 4, horenPart: null, label: t('Lesen · Teil 4 (Opinions)', 'Lesen · Teil 4 (Meinungen)', 'Reading · Part 4 (Opinions)'), short: 'L4', icon: '💬' },
      { key: 'lesen-5', module: 'lesen', teilId: 5, horenPart: null, label: t('Lesen · Teil 5 (Règles)', 'Lesen · Teil 5 (Hinweise)', 'Reading · Part 5 (Rules)'), short: 'L5', icon: '📋' },
      { key: 'horen-1', module: 'horen', teilId: 6, horenPart: 1, label: t('Hören · Teil 1 (Textes courts)', 'Hören · Teil 1 (Kurze Texte)', 'Listening · Part 1 (Short)'), short: 'H1', icon: '🎧' },
      { key: 'horen-2', module: 'horen', teilId: 6, horenPart: 2, label: t('Hören · Teil 2 (Monologue 1×)', 'Hören · Teil 2 (Monolog 1×)', 'Listening · Part 2 (Talk 1×)'), short: 'H2', icon: '🎙️' },
      { key: 'horen-3', module: 'horen', teilId: 6, horenPart: 3, label: t('Hören · Teil 3 (Dialogue 1×)', 'Hören · Teil 3 (Gespräch 1×)', 'Listening · Part 3 (Dialog 1×)'), short: 'H3', icon: '🗣️' },
      { key: 'horen-4', module: 'horen', teilId: 6, horenPart: 4, label: t('Hören · Teil 4 (Débat radio)', 'Hören · Teil 4 (Diskussion)', 'Listening · Part 4 (Debate)'), short: 'H4', icon: '📻' }
    ];
  }

  /* ---------------- SYNC ALL MISTAKES ACROSS ALL 27 TESTS ---------------- */
  function syncMistakesFromAllSavedTests() {
    const models = getAllModels();
    const answersStore = getCombinedSavedAnswers();
    const mistakes = safeJsonParse(MISTAKES_KEY, {});
    let changed = false;

    models.forEach((test) => {
      const saved = answersStore[test.id];
      if (!saved || !saved.answers) return;
      const ansMap = saved.answers;

      (test.parts || []).forEach((part) => {
        const isHoren = !!(part.isHoren || part.id === 6);
        const qs = getQuestionsOfPart(part);
        qs.forEach((q, idx) => {
          const userVal = ansMap[q.id];
          if (userVal === undefined || userVal === '') return;

          const key = `${test.id}_q${q.id}`;
          const correct = isAnswerCorrect(userVal, q.answer);
          const horenPart = isHoren ? getHorenSubPart(q, idx) : null;
          const secKey = isHoren ? `horen-${horenPart}` : `lesen-${part.id}`;

          if (!correct) {
            if (!mistakes[key]) {
              let opts = [];
              if (Array.isArray(q.options)) {
                opts = q.options.map(o => typeof o === 'string' ? o : (o.text || String(o)));
              } else if (q.type === 'tf' || part.id === 1) {
                opts = ['richtig', 'falsch'];
              } else if (q.type === 'ja_nein' || part.id === 4) {
                opts = ['ja', 'nein'];
              } else if (q.type === 'match' || part.id === 3) {
                opts = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', '0'];
              } else if (q.type === 'speaker') {
                opts = ['a', 'b', 'c'];
              }

              mistakes[key] = {
                key,
                testId: test.id,
                testBadge: test.badge || test.title || test.id,
                teilId: part.id,
                horenPart,
                sectionKey: secKey,
                qid: q.id,
                qType: q.type || (part.id === 4 ? 'ja_nein' : (part.id === 3 ? 'match' : (part.id === 1 ? 'tf' : 'mcq'))),
                questionText: q.text || (q.who ? `${q.who}: ${(q.body || '').slice(0, 90)}…` : `Aufgabe ${q.id}`),
                userAnswer: String(userVal),
                correctAnswer: String(q.answer),
                options: opts,
                date: new Date().toISOString(),
                correctStreak: 0,
                mastered: false
              };
              changed = true;
            } else {
              // Backfill missing metadata on legacy mistake entries
              if (!mistakes[key].sectionKey) {
                mistakes[key].sectionKey = secKey;
                mistakes[key].horenPart = horenPart;
                mistakes[key].testBadge = test.badge || test.title || test.id;
                if (mistakes[key].correctStreak === undefined) {
                  mistakes[key].correctStreak = mistakes[key].mastered ? 2 : 0;
                }
                changed = true;
              }
            }
          }
        });
      });
    });

    if (changed) {
      safeJsonSave(MISTAKES_KEY, mistakes);
    }
    return mistakes;
  }

  /* ---------------- WEAKNESS ANALYTICS ENGINE ---------------- */
  function computeWeaknessAnalytics() {
    const models = getAllModels();
    const answersStore = getCombinedSavedAnswers();
    const mistakes = syncMistakesFromAllSavedTests();
    const metas = getSectionMetaList();

    const buckets = {};
    metas.forEach((m) => {
      buckets[m.key] = {
        ...m,
        answered: 0,
        correct: 0,
        wrong: 0,
        pct: null,
        openMistakes: 0,
        testsTouched: new Set()
      };
    });

    let lesenAnswered = 0, lesenCorrect = 0;
    let horenAnswered = 0, horenCorrect = 0;
    const testsWithAnyData = new Set();

    models.forEach((test) => {
      const saved = answersStore[test.id];
      if (!saved || !saved.answers) return;
      const ansMap = saved.answers;

      (test.parts || []).forEach((part) => {
        const isHoren = !!(part.isHoren || part.id === 6);
        const qs = getQuestionsOfPart(part);
        qs.forEach((q, idx) => {
          const val = ansMap[q.id];
          if (val === undefined || val === '') return;

          testsWithAnyData.add(test.id);
          const secKey = isHoren ? `horen-${getHorenSubPart(q, idx)}` : `lesen-${part.id}`;
          const b = buckets[secKey];
          if (!b) return;

          b.answered++;
          b.testsTouched.add(test.id);
          const ok = isAnswerCorrect(val, q.answer);
          if (ok) b.correct++;
          else b.wrong++;

          if (isHoren) {
            horenAnswered++;
            if (ok) horenCorrect++;
          } else {
            lesenAnswered++;
            if (ok) lesenCorrect++;
          }
        });
      });
    });

    // Count open mistakes per section
    Object.values(mistakes).forEach((m) => {
      if (m.mastered) return;
      const sk = m.sectionKey || (m.teilId === 6 ? `horen-${m.horenPart || 1}` : `lesen-${m.teilId || 1}`);
      if (buckets[sk]) buckets[sk].openMistakes++;
    });

    const sections = metas.map((m) => {
      const b = buckets[m.key];
      const pct = b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : null;
      return {
        ...b,
        pct,
        testsCount: b.testsTouched.size
      };
    });

    const lesenSections = sections.filter(s => s.module === 'lesen');
    const horenSections = sections.filter(s => s.module === 'horen');

    const pickWeakest = (list) => {
      const attempted = list.filter(s => s.answered > 0);
      if (attempted.length === 0) return null;
      return [...attempted].sort((a, b) => {
        if (a.pct !== b.pct) return a.pct - b.pct;
        return b.wrong - a.wrong;
      })[0];
    };

    const weakestLesen = pickWeakest(lesenSections);
    const weakestHoren = pickWeakest(horenSections);
    const allOpenMistakes = Object.values(mistakes).filter(m => !m.mastered);
    const allMasteredMistakes = Object.values(mistakes).filter(m => !!m.mastered);

    return {
      sections,
      lesenSections,
      horenSections,
      lesenAvg: lesenAnswered > 0 ? Math.round((lesenCorrect / lesenAnswered) * 100) : null,
      horenAvg: horenAnswered > 0 ? Math.round((horenCorrect / horenAnswered) * 100) : null,
      lesenAnswered,
      horenAnswered,
      testsTouchedCount: testsWithAnyData.size,
      totalTestsCount: models.length,
      weakestLesen,
      weakestHoren,
      openMistakes: allOpenMistakes,
      masteredMistakes: allMasteredMistakes
    };
  }

  /* ---------------- FIND QUESTION & CONTEXT IN ANY OF THE 27 TESTS ---------------- */
  function resolveQuestionContext(testId, teilId, qid) {
    const models = getAllModels();
    const test = models.find(x => x.id === testId);
    if (!test) return null;

    let part = (test.parts || []).find(p => Number(p.id) === Number(teilId));
    let q = null;
    if (part) {
      q = getQuestionsOfPart(part).find(item => String(item.id) === String(qid));
    }
    if (!q) {
      for (const p of (test.parts || [])) {
        const found = getQuestionsOfPart(p).find(item => String(item.id) === String(qid));
        if (found) {
          part = p;
          q = found;
          break;
        }
      }
    }
    if (!q || !part) return null;

    // Extract concise reading context snippet
    let snippetTitle = '';
    let snippetHtml = '';
    const isHoren = !!(part.isHoren || part.id === 6);

    if (isHoren) {
      const hPart = getHorenSubPart(q, 0);
      const trTeil = test.translations?.parts?.['6']?.teile?.[String(hPart)];
      const ctx = trTeil?.context?.fr || trTeil?.desc?.fr || q.context || part.instructions || '';
      snippetTitle = `🎧 Hören Teil ${hPart}`;
      snippetHtml = `<p>${escHtml(ctx)}</p><p class="coach-ctx-note">${t('Astuce : clique sur "Ouvrir dans le test" pour réécouter l\'extrait audio.', 'Tipp: Klicke auf „Im Test öffnen“, um den Audio-Ausschnitt nochmals anzuhören.', 'Tip: Click "Open in test" to replay the audio track.')}</p>`;
    } else if (part.id === 4) {
      // Reader letter
      snippetTitle = q.who ? `💬 ${q.who}` : '💬 Leserbrief';
      snippetHtml = `<p>${escHtml(q.body || q.text || '')}</p>`;
    } else if (part.id === 3) {
      // Ads board: show correct ad + user's wrongly chosen ad if any
      const ads = part.adsFormatted || [];
      snippetTitle = t('📌 Annonces pertinentes (Teil 3)', '📌 Relevante Anzeigen (Teil 3)', '📌 Relevant Ads (Part 3)');
      const adCards = ads.slice(0, 10).map(a => `
        <div class="coach-mini-ad">
          <strong>[${escHtml(a.code)}] ${escHtml(a.title || '')}</strong>
          <span>${escHtml((a.text || '').slice(0, 170))}${(a.text || '').length > 170 ? '…' : ''}</span>
        </div>
      `).join('');
      snippetHtml = `<div class="coach-mini-ads-grid">${adCards}</div>`;
    } else {
      const articles = part.articles || (part.article ? [part.article] : []);
      const artList = part.articles2 ? [...articles, ...part.articles2] : articles;
      const art = (part.id === 2 && Number(q.num || q.id) >= 10 && artList[1]) ? artList[1] : artList[0];
      if (art) {
        snippetTitle = art.title || art.heading || part.title;
        const paras = Array.isArray(art.body) ? art.body : (Array.isArray(art.paragraphs) ? art.paragraphs : []);
        if (paras.length > 0) {
          snippetHtml = paras.map(p => `<p>${escHtml(p)}</p>`).join('');
        } else if (Array.isArray(art.sections)) {
          snippetHtml = art.sections.map(s => `<p><strong>${escHtml(s.title || '')}</strong> ${escHtml(s.text || (Array.isArray(s.items) ? s.items.join(' · ') : ''))}</p>`).join('');
        }
      }
    }

    // Extract explanation (DE / FR / AR)
    const expMap = test.explanations || {};
    const expEntry = expMap[String(qid)] || expMap[qid] || null;

    // Extract FR/AR translation of question if available
    const trPart = test.translations?.parts?.[String(part.id)];
    const trQ = trPart?.questions?.[String(qid)] || trPart?.letters?.[String(qid)] || null;

    return { test, part, q, isHoren, snippetTitle, snippetHtml, expEntry, trQ };
  }

  /* ---------------- JUMP TO WEAK TEIL IN REAL EXAM ---------------- */
  function jumpToRecommendedTeil(moduleType, teilId, horenPart) {
    const models = getAllModels();
    const answersStore = getCombinedSavedAnswers();
    const passedStore = typeof window.getPassedExamsStore === 'function' ? window.getPassedExamsStore() : {};

    // Prefer a test where this module hasn't been passed yet, or has fewest answers for this teil
    let bestIndex = 0;
    let bestScore = Infinity;

    models.forEach((test, idx) => {
      const saved = answersStore[test.id]?.answers || {};
      const part = (test.parts || []).find(p => Number(p.id) === Number(teilId));
      if (!part) return;
      const qs = getQuestionsOfPart(part).filter((q, i) => {
        if (moduleType === 'horen' && horenPart) return getHorenSubPart(q, i) === Number(horenPart);
        return true;
      });
      if (qs.length === 0) return;

      let answered = 0;
      qs.forEach(q => { if (saved[q.id] !== undefined && saved[q.id] !== '') answered++; });
      const modPassed = passedStore[test.id]?.[moduleType]?.passed ? 1 : 0;
      const priority = (answered === 0 ? 0 : (answered < qs.length ? 1 : 2)) + modPassed * 3;
      if (priority < bestScore) {
        bestScore = priority;
        bestIndex = idx;
      }
    });

    jumpToExactQuestion(models[bestIndex]?.id, teilId, null);
  }

  function jumpToExactQuestion(testId, teilId, qid) {
    closeCoachHub();
    const models = getAllModels();
    const idx = models.findIndex(x => x.id === testId);
    if (idx !== -1 && typeof window.selectModelTest === 'function') {
      window.selectModelTest(idx);
    } else if (idx !== -1) {
      const sel = document.getElementById('modelTestSelect');
      if (sel) {
        sel.value = String(idx);
        sel.dispatchEvent(new Event('change'));
      }
    }

    setTimeout(() => {
      // Hide results screen if open
      const resultsScreen = document.getElementById('resultsScreen');
      const testArea = document.getElementById('testAreaContainer');
      const tabsWrapper = document.getElementById('tabsWrapper');
      const footerBar = document.getElementById('footerBar');
      if (resultsScreen) resultsScreen.style.display = 'none';
      if (testArea) testArea.style.display = 'block';
      if (tabsWrapper) tabsWrapper.style.display = 'block';
      if (footerBar) footerBar.style.display = 'block';

      if (typeof window.switchTeil === 'function') {
        window.switchTeil(Number(teilId));
      } else if (typeof switchTeil === 'function') {
        switchTeil(Number(teilId));
      }

      if (qid) {
        setTimeout(() => {
          const card = document.getElementById(`qcard-${qid}`) || document.querySelector(`[data-qid="${qid}"]`);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('evidence-card-pulse');
            setTimeout(() => card.classList.remove('evidence-card-pulse'), 3000);
          }
        }, 250);
      }
    }, 120);
  }

  /* ---------------- PERSONAL LOOKED-UP VOCAB SRS ---------------- */
  function getPersonalVocabList() {
    const cache = safeJsonParse(QUICKWORD_CACHE_KEY, {});
    const savedTerms = safeJsonParse(SAVED_VOCAB_KEY, []);
    const srs = safeJsonParse(PERSONAL_SRS_KEY, {});
    const map = new Map();

    // 1. From QuickWord lookups
    Object.values(cache).forEach((item) => {
      if (!item || !item.term) return;
      const k = item.term.toLowerCase().trim();
      map.set(k, {
        key: k,
        term: item.term,
        display: item.display || item.term,
        pos: item.pos || '',
        defDe: item.defDe || '',
        defFr: item.defFr || '',
        defAr: item.defAr || '',
        example: item.example || '',
        source: 'lookup',
        srs: srs[k] || { level: 0, nextDue: 0 }
      });
    });

    // 2. From starred B1 glossary words
    const vocabArr = (typeof window.b1VocabData !== 'undefined' && Array.isArray(window.b1VocabData)) ? window.b1VocabData : [];
    if (Array.isArray(savedTerms)) {
      savedTerms.forEach((termStr) => {
        const k = String(termStr).toLowerCase().trim();
        if (map.has(k)) return;
        const found = vocabArr.find(v => (v.term || '').toLowerCase() === k);
        if (found) {
          map.set(k, {
            key: k,
            term: found.term,
            display: found.display || found.term,
            pos: found.pos || '',
            defDe: found.defDe || '',
            defFr: found.defFr || '',
            defAr: found.defAr || '',
            example: found.example || '',
            source: 'starred',
            srs: srs[k] || { level: 0, nextDue: 0 }
          });
        }
      });
    }

    const now = Date.now();
    return Array.from(map.values()).sort((a, b) => {
      const aDue = (a.srs.nextDue || 0) <= now ? 0 : 1;
      const bDue = (b.srs.nextDue || 0) <= now ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return (a.srs.level || 0) - (b.srs.level || 0);
    });
  }

  function updatePersonalVocabSrs(wordKey, knewIt) {
    const srs = safeJsonParse(PERSONAL_SRS_KEY, {});
    const cur = srs[wordKey] || { level: 0, nextDue: 0 };
    const dayMs = 24 * 60 * 60 * 1000;
    if (knewIt) {
      cur.level = Math.min(4, (cur.level || 0) + 1);
      const intervals = [1, 1, 3, 7, 14];
      cur.nextDue = Date.now() + intervals[cur.level] * dayMs;
    } else {
      cur.level = 0;
      cur.nextDue = Date.now();
    }
    srs[wordKey] = cur;
    safeJsonSave(PERSONAL_SRS_KEY, srs);
  }

  function speakGerman(text) {
    if (!text || typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'de-DE';
      utt.rate = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const deVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('de'));
      if (deVoice) utt.voice = deVoice;
      window.speechSynthesis.speak(utt);
    } catch (e) {}
  }

  /* ---------------- UI STATE FOR TAB 1 ---------------- */
  let activeSubTab = 'overview'; // 'overview' | 'drill' | 'vocab'
  let drillFilter = 'all'; // 'all' | 'lesen' | 'horen' | 'lesen-1' ...
  let drillIndex = 0;
  let drillSelectedVal = null;
  let drillChecked = false;
  let drillLang = 'de'; // 'de' | 'fr' | 'ar'
  let vocabIdx = 0;
  let vocabFlipped = false;

  /* ---------------- RENDER TAB 1: WEAKNESS & MISTAKES ---------------- */
  function renderWeaknessTab(container) {
    const stats = computeWeaknessAnalytics();
    const vocabList = getPersonalVocabList();
    const dueVocabCount = vocabList.filter(v => (v.srs.nextDue || 0) <= Date.now()).length;

    const subNavHtml = `
      <div class="coach-subtabs" role="tablist">
        <button type="button" class="coach-subtab ${activeSubTab === 'overview' ? 'active' : ''}" data-wsub="overview">
          📊 ${t('Points Faibles par Teil', 'Schwächen pro Teil', 'Weakness by Part')}
        </button>
        <button type="button" class="coach-subtab ${activeSubTab === 'drill' ? 'active' : ''}" data-wsub="drill">
          🔁 ${t('Rejouer mes Erreurs', 'Fehler-Trainer', 'Mistakes Replay')}
          <span class="coach-pill-count ${stats.openMistakes.length > 0 ? 'warn' : 'ok'}">${stats.openMistakes.length}</span>
        </button>
        <button type="button" class="coach-subtab ${activeSubTab === 'vocab' ? 'active' : ''}" data-wsub="vocab">
          📚 ${t('Mes Mots Cherchés', 'Gespeicherte Wörter', 'My Looked-up Words')}
          <span class="coach-pill-count">${dueVocabCount > 0 ? dueVocabCount : vocabList.length}</span>
        </button>
      </div>
    `;

    let bodyHtml = '';
    if (activeSubTab === 'overview') {
      bodyHtml = renderWeaknessOverviewHtml(stats);
    } else if (activeSubTab === 'drill') {
      bodyHtml = renderMistakesDrillHtml(stats);
    } else {
      bodyHtml = renderPersonalVocabHtml(vocabList);
    }

    container.innerHTML = subNavHtml + `<div class="coach-subbody">${bodyHtml}</div>`;
    bindWeaknessEvents(container, stats, vocabList);
  }

  function renderWeaknessOverviewHtml(stats) {
    const lesenPctStr = stats.lesenAvg !== null ? `${stats.lesenAvg}%` : '—';
    const horenPctStr = stats.horenAvg !== null ? `${stats.horenAvg}%` : '—';
    const lesenTone = stats.lesenAvg === null ? 'neutral' : (stats.lesenAvg >= 70 ? 'good' : (stats.lesenAvg >= 60 ? 'mid' : 'weak'));
    const horenTone = stats.horenAvg === null ? 'neutral' : (stats.horenAvg >= 70 ? 'good' : (stats.horenAvg >= 60 ? 'mid' : 'weak'));

    // Priority focus callout
    let priorityHtml = '';
    if (stats.weakestLesen || stats.weakestHoren) {
      const cards = [];
      if (stats.weakestLesen) {
        const w = stats.weakestLesen;
        cards.push(`
          <div class="coach-priority-card ${w.pct < 60 ? 'is-urgent' : ''}">
            <div class="coach-priority-tag">🎯 ${t('Priorité Lesen', 'Lesen-Fokus', 'Reading Focus')}</div>
            <div class="coach-priority-title">${w.icon} ${escHtml(w.label)}</div>
            <div class="coach-priority-stat"><strong>${w.pct}%</strong> (${w.correct}/${w.answered}) · ${w.openMistakes} ${t('erreurs ouvertes', 'offene Fehler', 'open mistakes')}</div>
            <div class="coach-priority-actions">
              <button type="button" class="btn btn-sm btn-primary" data-jump-mod="lesen" data-jump-teil="${w.teilId}">
                ${t('S\'entraîner sur ce Teil →', 'Diesen Teil üben →', 'Practice this part →')}
              </button>
              ${w.openMistakes > 0 ? `<button type="button" class="btn btn-sm btn-outline" data-drill-sec="${w.key}">${t('Rejouer les erreurs', 'Fehler wiederholen', 'Drill mistakes')}</button>` : ''}
            </div>
          </div>
        `);
      }
      if (stats.weakestHoren) {
        const w = stats.weakestHoren;
        cards.push(`
          <div class="coach-priority-card ${w.pct < 60 ? 'is-urgent' : ''}">
            <div class="coach-priority-tag">🎧 ${t('Priorité Hören', 'Hören-Fokus', 'Listening Focus')}</div>
            <div class="coach-priority-title">${w.icon} ${escHtml(w.label)}</div>
            <div class="coach-priority-stat"><strong>${w.pct}%</strong> (${w.correct}/${w.answered}) · ${w.openMistakes} ${t('erreurs ouvertes', 'offene Fehler', 'open mistakes')}</div>
            <div class="coach-priority-actions">
              <button type="button" class="btn btn-sm btn-primary" data-jump-mod="horen" data-jump-teil="6" data-jump-hpart="${w.horenPart}">
                ${t('S\'entraîner sur ce Teil →', 'Diesen Teil üben →', 'Practice this part →')}
              </button>
              ${w.openMistakes > 0 ? `<button type="button" class="btn btn-sm btn-outline" data-drill-sec="${w.key}">${t('Rejouer les erreurs', 'Fehler wiederholen', 'Drill mistakes')}</button>` : ''}
            </div>
          </div>
        `);
      }
      priorityHtml = `<div class="coach-priority-grid">${cards.join('')}</div>`;
    } else {
      priorityHtml = `
        <div class="coach-empty-banner">
          <div class="coach-empty-icon">🚀</div>
          <div>
            <strong>${t('Prête à analyser tes forces et faiblesses !', 'Bereit für deine Stärken- & Schwächenanalyse!', 'Ready to analyze your strengths & weaknesses!')}</strong>
            <p>${t('Fais un premier Teil de Lesen ou Hören dans un Modelltest : ce tableau repérera automatiquement où tu peux gagner +15 à +20 points le plus vite.', 'Absolviere einen ersten Teil in Lesen oder Hören: Dieses Dashboard zeigt dir sofort, wo du am schnellsten +15 bis +20 Punkte holst.', 'Complete your first Reading or Listening part in any model exam: this dashboard will instantly pinpoint where you can gain +15–20 points fastest.')}</p>
          </div>
        </div>
      `;
    }

    const renderSectionRows = (list) => list.map((s) => {
      const hasData = s.answered > 0;
      const pct = hasData ? s.pct : 0;
      const tone = !hasData ? 'empty' : (pct >= 70 ? 'good' : (pct >= 60 ? 'mid' : 'weak'));
      const statusTxt = !hasData
        ? t('Pas encore testé', 'Noch offen', 'Not tested yet')
        : `${pct}% (${s.correct}/${s.answered})`;
      return `
        <div class="coach-teil-row tone-${tone}">
          <div class="coach-teil-row-top">
            <span class="coach-teil-name">${s.icon} ${escHtml(s.label)}</span>
            <span class="coach-teil-score-pill tone-${tone}">${statusTxt}</span>
          </div>
          <div class="coach-teil-bar-wrap">
            <progress class="coach-progress tone-${tone}" value="${pct}" max="100" aria-label="${escHtml(s.label)}: ${statusTxt}"></progress>
            <div class="coach-teil-row-actions">
              ${s.openMistakes > 0 ? `<button type="button" class="coach-mini-btn warn" data-drill-sec="${s.key}">🔁 ${s.openMistakes}</button>` : ''}
              <button type="button" class="coach-mini-btn" data-jump-mod="${s.module}" data-jump-teil="${s.teilId}" ${s.horenPart ? `data-jump-hpart="${s.horenPart}"` : ''}>
                ${t('Pratiquer →', 'Üben →', 'Practice →')}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="coach-kpi-row">
        <div class="coach-kpi-card tone-${lesenTone}">
          <span class="coach-kpi-label">📖 ${t('Moyenne Lesen', 'Lesen Schnitt', 'Reading Avg')}</span>
          <strong class="coach-kpi-val">${lesenPctStr}</strong>
          <span class="coach-kpi-sub">${stats.lesenAnswered} ${t('questions répondues', 'Fragen beantwortet', 'questions answered')}</span>
        </div>
        <div class="coach-kpi-card tone-${horenTone}">
          <span class="coach-kpi-label">🎧 ${t('Moyenne Hören', 'Hören Schnitt', 'Listening Avg')}</span>
          <strong class="coach-kpi-val">${horenPctStr}</strong>
          <span class="coach-kpi-sub">${stats.horenAnswered} ${t('questions répondues', 'Fragen beantwortet', 'questions answered')}</span>
        </div>
        <div class="coach-kpi-card">
          <span class="coach-kpi-label">🔁 ${t('Erreurs à corriger', 'Offene Fehler', 'Open Mistakes')}</span>
          <strong class="coach-kpi-val">${stats.openMistakes.length}</strong>
          <span class="coach-kpi-sub">✓ ${stats.masteredMistakes.length} ${t('maîtrisées (2×)', 'gemeistert (2×)', 'mastered (2×)')}</span>
        </div>
        <div class="coach-kpi-card">
          <span class="coach-kpi-label">📚 ${t('Tests explorés', 'Getestete Prüfungen', 'Tests Practiced')}</span>
          <strong class="coach-kpi-val">${stats.testsTouchedCount} / ${stats.totalTestsCount}</strong>
          <span class="coach-kpi-sub">${t('Seuil examen : 60% · Cible : 70%+', 'Bestehen: 60% · Ziel: 70%+', 'Pass: 60% · Target: 70%+')}</span>
        </div>
      </div>

      ${priorityHtml}

      <div class="coach-two-col">
        <section class="coach-panel-box">
          <h3 class="coach-panel-heading">📖 ${t('Modul Lesen — Détail par Teil (1 à 5)', 'Modul Lesen — Genauigkeit (Teil 1–5)', 'Reading Module — Breakdown (Parts 1–5)')}</h3>
          <div class="coach-teil-list">${renderSectionRows(stats.lesenSections)}</div>
        </section>

        <section class="coach-panel-box">
          <h3 class="coach-panel-heading">🎧 ${t('Modul Hören — Détail par Teil (1 à 4)', 'Modul Hören — Genauigkeit (Teil 1–4)', 'Listening Module — Breakdown (Parts 1–4)')}</h3>
          <div class="coach-teil-list">${renderSectionRows(stats.horenSections)}</div>
        </section>
      </div>
    `;
  }

  /* ---------------- RENDER MISTAKES REPLAY DRILL ---------------- */
  function getFilteredOpenMistakes(stats) {
    const open = stats.openMistakes || [];
    if (drillFilter === 'all') return open;
    if (drillFilter === 'lesen') return open.filter(m => (m.sectionKey || '').startsWith('lesen') || m.teilId !== 6);
    if (drillFilter === 'horen') return open.filter(m => (m.sectionKey || '').startsWith('horen') || m.teilId === 6);
    return open.filter(m => m.sectionKey === drillFilter);
  }

  function renderMistakesDrillHtml(stats) {
    const allOpen = stats.openMistakes;
    const filtered = getFilteredOpenMistakes(stats);
    const lesenCount = allOpen.filter(m => (m.sectionKey || '').startsWith('lesen') || m.teilId !== 6).length;
    const horenCount = allOpen.filter(m => (m.sectionKey || '').startsWith('horen') || m.teilId === 6).length;

    const filterChips = `
      <div class="coach-filter-bar">
        <button type="button" class="coach-chip ${drillFilter === 'all' ? 'active' : ''}" data-dfilter="all">${t('Toutes', 'Alle', 'All')} (${allOpen.length})</button>
        <button type="button" class="coach-chip ${drillFilter === 'lesen' ? 'active' : ''}" data-dfilter="lesen">📖 Lesen (${lesenCount})</button>
        <button type="button" class="coach-chip ${drillFilter === 'horen' ? 'active' : ''}" data-dfilter="horen">🎧 Hören (${horenCount})</button>
        ${drillFilter !== 'all' && drillFilter !== 'lesen' && drillFilter !== 'horen'
          ? `<button type="button" class="coach-chip active" data-dfilter="all">✕ ${escHtml(drillFilter.toUpperCase())}</button>`
          : ''}
      </div>
    `;

    if (filtered.length === 0) {
      return filterChips + `
        <div class="coach-empty-state">
          <div class="coach-empty-big">🎉</div>
          <h3>${allOpen.length === 0
            ? t('Aucune erreur ouverte !', 'Keine offenen Fehler!', 'No open mistakes!')
            : t('Aucune erreur dans ce filtre !', 'Keine Fehler in diesem Filter!', 'No mistakes in this filter!')}</h3>
          <p>${t(
            'Dès que tu réponds faux à une question dans un Modelltest, elle apparaît ici automatiquement. Il faut la réussir 2 fois de suite pour la maîtriser définitivement.',
            'Sobald eine Frage in einem Modelltest falsch beantwortet wird, erscheint sie automatisch hier. Nach 2 richtigen Wiederholungen gilt sie als gemeistert.',
            'Any wrong answer from your 27 model tests automatically lands here. Answer each question correctly twice to master it permanently.'
          )}</p>
        </div>
      `;
    }

    if (drillIndex >= filtered.length) drillIndex = 0;
    const m = filtered[drillIndex];
    const ctx = resolveQuestionContext(m.testId, m.teilId, m.qid);
    const streak = Number(m.correctStreak || 0);

    // Localized question text
    let displayQText = m.questionText;
    if (ctx && ctx.trQ && drillLang !== 'de') {
      displayQText = ctx.trQ[drillLang] || ctx.trQ.text?.[drillLang] || m.questionText;
    }

    // Build options dynamically with localization
    let opts = [];
    const q = ctx?.q;
    const isMcq = (q && Array.isArray(q.options)) || (m.qType === 'mcq' && Array.isArray(m.options) && m.options.length === 3 && !['a', 'b', 'c'].includes(m.options[0]));

    if (isMcq) {
      const rawOpts = (q && Array.isArray(q.options)) ? q.options : m.options;
      const trOpts = (drillLang !== 'de' && ctx?.trQ?.options?.[drillLang]) ? ctx.trQ.options[drillLang] : null;
      opts = rawOpts.map((o, i) => ({
        val: String(i),
        badge: String.fromCharCode(65 + i),
        label: (trOpts && trOpts[i]) ? trOpts[i] : (typeof o === 'string' ? o : (o.text || String(o)))
      }));
    } else if (m.qType === 'ja_nein' || Number(m.teilId) === 4) {
      opts = [
        { val: 'ja', badge: '✓', label: 'Ja' },
        { val: 'nein', badge: '✗', label: 'Nein' }
      ];
    } else if (m.qType === 'match' || Number(m.teilId) === 3) {
      opts = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', '0'].map(code => ({
        val: code,
        badge: code,
        label: code === '0' ? t('Aucune annonce (0)', 'Keine Anzeige (0)', 'No ad matches (0)') : `${t('Annonce', 'Anzeige', 'Ad')} ${code}`
      }));
    } else if (m.qType === 'speaker') {
      const spOpts = (q && Array.isArray(q.options)) ? q.options : ['a', 'b', 'c'];
      opts = spOpts.map((o, i) => ({
        val: String.fromCharCode(97 + i),
        badge: String.fromCharCode(65 + i),
        label: typeof o === 'string' ? o : String(o)
      }));
    } else {
      opts = [
        { val: 'richtig', badge: 'R', label: 'Richtig' },
        { val: 'falsch', badge: 'F', label: 'Falsch' }
      ];
    }

    const isMatchGrid = (m.qType === 'match' || Number(m.teilId) === 3);
    const optionsHtml = opts.map((o) => {
      const isSelected = drillSelectedVal !== null && String(drillSelectedVal).toLowerCase() === String(o.val).toLowerCase();
      let stateClass = isSelected ? 'is-selected' : '';
      if (drillChecked) {
        if (isAnswerCorrect(o.val, m.correctAnswer)) stateClass += ' is-correct';
        else if (isSelected) stateClass += ' is-wrong';
      }
      return `
        <button type="button" class="coach-drill-opt ${stateClass}" data-dopt="${escHtml(o.val)}" ${drillChecked ? 'disabled' : ''}>
          <span class="coach-opt-badge">${escHtml(o.badge)}</span>
          <span class="coach-opt-text">${escHtml(o.label)}</span>
        </button>
      `;
    }).join('');

    // Feedback box if checked
    let feedbackHtml = '';
    if (drillChecked) {
      const wasRight = isAnswerCorrect(drillSelectedVal, m.correctAnswer);
      const exp = ctx?.expEntry;
      const expLangObj = exp ? (exp[drillLang] || exp.fr || exp.de || exp) : null;
      const quote = expLangObj?.quote || exp?.quote || '';
      const whyCorrect = expLangObj?.whyCorrect || exp?.whyCorrect || '';
      const whyIncorrect = expLangObj?.whyIncorrect || exp?.whyIncorrect || '';
      const newStreak = wasRight ? streak + 1 : 0;

      feedbackHtml = `
        <div class="coach-drill-feedback ${wasRight ? 'is-ok' : 'is-err'}" role="status" aria-live="polite">
          <div class="coach-fb-title">
            ${wasRight
              ? (newStreak >= 2
                ? `🏆 ${t('Maîtrisée (2/2) ! Cette erreur est maintenant validée.', 'Gemeistert (2/2)! Dieser Fehler ist erledigt.', 'Mastered (2/2)! This mistake is now cleared.')}`
                : `✅ ${t('Bravo (1/2) ! Réussis-la encore 1 fois plus tard pour la valider définitivement.', 'Richtig (1/2)! Noch 1× richtig lösen, um sie zu meistern.', 'Correct (1/2)! Get it right 1 more time to master it.')}`)
              : `❌ ${t('Pas encore ! Bonne réponse :', 'Noch nicht richtig! Richtige Lösung:', 'Not quite! Correct answer:')} <strong>${escHtml(formatFriendlyAnswer(m.correctAnswer, opts))}</strong>`}
          </div>
          ${quote ? `<blockquote class="coach-fb-quote">📍 „${escHtml(quote)}“</blockquote>` : ''}
          ${whyCorrect ? `<p class="coach-fb-exp"><strong>${t('Pourquoi :', 'Erklärung:', 'Why:')}</strong> ${escHtml(whyCorrect)}</p>` : ''}
          ${!wasRight && whyIncorrect ? `<p class="coach-fb-exp muted">${escHtml(whyIncorrect)}</p>` : ''}
        </div>
      `;
    }

    return filterChips + `
      <div class="coach-drill-card">
        <div class="coach-drill-meta">
          <div class="coach-drill-badges">
            <span class="coach-badge primary">${escHtml(m.testBadge || m.testId)}</span>
            <span class="coach-badge">${m.teilId === 6 ? `🎧 Hören Teil ${m.horenPart || 1}` : `📖 Lesen Teil ${m.teilId}`} · Q${escHtml(m.qid)}</span>
            <span class="coach-badge streak">${t('Maîtrise', 'Serie', 'Mastery')}: ${streak}/2</span>
          </div>
          <div class="coach-drill-right-meta">
            <div class="coach-lang-mini">
              <button type="button" class="${drillLang === 'de' ? 'active' : ''}" data-dlang="de">DE</button>
              <button type="button" class="${drillLang === 'fr' ? 'active' : ''}" data-dlang="fr">FR</button>
              <button type="button" class="${drillLang === 'ar' ? 'active' : ''}" data-dlang="ar">AR</button>
            </div>
            <span class="coach-drill-counter">${drillIndex + 1} / ${filtered.length}</span>
          </div>
        </div>

        <progress class="coach-progress tone-mid" value="${drillIndex + 1}" max="${filtered.length}" aria-label="Drill progress"></progress>

        <div class="coach-drill-question ${drillLang === 'ar' ? 'is-rtl' : ''}">
          <p class="coach-q-text">${escHtml(displayQText)}</p>
          <span class="coach-prev-wrong">${t('Ta réponse précédente :', 'Frühere falsche Antwort:', 'Previous wrong answer:')} <strong>${escHtml(m.userAnswer || '—')}</strong></span>
        </div>

        ${ctx && ctx.snippetHtml ? `
          <details class="coach-context-details">
            <summary>📄 ${t('Voir le texte / contexte', 'Text / Kontext anzeigen', 'Show passage / context')} — ${escHtml(ctx.snippetTitle)}</summary>
            <div class="coach-context-body">${ctx.snippetHtml}</div>
          </details>
        ` : ''}

        <div class="coach-drill-options ${isMatchGrid ? 'is-match-grid' : ''}">
          ${optionsHtml}
        </div>

        ${feedbackHtml}

        <div class="coach-drill-footer">
          <div class="coach-drill-nav-left">
            <button type="button" class="btn btn-sm btn-outline" id="coachDrillPrevBtn">← ${t('Précédent', 'Zurück', 'Prev')}</button>
            <button type="button" class="btn btn-sm btn-outline" data-jump-exact-test="${escHtml(m.testId)}" data-jump-exact-teil="${escHtml(m.teilId)}" data-jump-exact-qid="${escHtml(m.qid)}">
              ↗ ${t('Ouvrir dans le test', 'Im Test öffnen', 'Open in test')}
            </button>
          </div>
          <div class="coach-drill-nav-right">
            ${!drillChecked
              ? `<button type="button" class="btn btn-primary" id="coachDrillCheckBtn" ${drillSelectedVal === null ? 'disabled' : ''}>${t('Vérifier', 'Prüfen', 'Check')}</button>`
              : `<button type="button" class="btn btn-primary" id="coachDrillNextBtn">${t('Erreur suivante →', 'Nächster Fehler →', 'Next mistake →')}</button>`}
          </div>
        </div>
      </div>
    `;
  }

  function formatFriendlyAnswer(ans, opts) {
    const found = opts.find(o => isAnswerCorrect(o.val, ans));
    if (found) return `${found.badge}) ${found.label}`;
    return String(ans);
  }

  /* ---------------- RENDER PERSONAL VOCAB FLASHCARDS (SRS) ---------------- */
  function renderPersonalVocabHtml(vocabList) {
    if (vocabList.length === 0) {
      return `
        <div class="coach-empty-state">
          <div class="coach-empty-big">📚</div>
          <h3>${t('Ton carnet de mots personnel est vide', 'Dein persönliches Wortheft ist noch leer', 'Your personal word deck is empty')}</h3>
          <p>${t(
            'Chaque fois que tu cherches un mot inconnu dans le widget "Wort?" à gauche ou que tu mets une étoile (★) dans Wortschatz, il arrive automatiquement ici en cartes de révision !',
            'Jedes Wort, das du links im „Wort?“-Widget nachschlägst oder im Wortschatz mit ★ markierst, erscheint automatisch hier als Lernkarte!',
            'Every word you look up in the left "Wort?" widget or star (★) in Vocabulary automatically appears here as spaced-repetition flashcards!'
          )}</p>
        </div>
      `;
    }

    if (vocabIdx >= vocabList.length) vocabIdx = 0;
    const w = vocabList[vocabIdx];
    const lvl = w.srs?.level || 0;
    const dueNow = (w.srs?.nextDue || 0) <= Date.now();

    return `
      <div class="coach-vocab-wrap">
        <div class="coach-drill-meta">
          <span class="coach-badge primary">${t('Carte', 'Karte', 'Card')} ${vocabIdx + 1} / ${vocabList.length}</span>
          <span class="coach-badge ${dueNow ? 'warn' : 'ok'}">${dueNow ? t('À réviser maintenant', 'Jetzt fällig', 'Due now') : `${t('Niveau SRS', 'SRS-Stufe', 'SRS Level')} ${lvl}/4 ✓`}</span>
        </div>

        <div class="coach-flashcard ${vocabFlipped ? 'is-flipped' : ''}" id="coachVocabCard">
          <div class="coach-fc-front">
            <span class="coach-fc-pos">${escHtml(w.pos || 'B1')}</span>
            <h3 class="coach-fc-word">${escHtml(w.display)}</h3>
            <div class="coach-fc-front-actions">
              <button type="button" class="btn btn-sm btn-outline" id="coachSpeakWordBtn">🔊 ${t('Écouter', 'Anhören', 'Listen')}</button>
              <button type="button" class="btn btn-sm btn-primary" id="coachFlipWordBtn">${vocabFlipped ? t('Cacher', 'Verbergen', 'Hide') : t('Voir la traduction', 'Übersetzung zeigen', 'Show translation')}</button>
            </div>
          </div>

          ${vocabFlipped ? `
            <div class="coach-fc-back">
              ${w.defFr ? `<div class="coach-fc-row"><span>🇫🇷</span> <strong>${escHtml(w.defFr)}</strong></div>` : ''}
              ${w.defAr ? `<div class="coach-fc-row is-rtl"><span>🇸🇦</span> <strong>${escHtml(w.defAr)}</strong></div>` : ''}
              ${w.defDe ? `<div class="coach-fc-row"><span>🇩🇪</span> <span>${escHtml(w.defDe)}</span></div>` : ''}
              ${w.example ? `<div class="coach-fc-example">„${escHtml(w.example)}“</div>` : ''}
            </div>
          ` : ''}
        </div>

        <div class="coach-fc-srs-actions">
          <button type="button" class="btn btn-outline coach-srs-again" id="coachVocabAgainBtn">🔁 ${t('À revoir bientôt', 'Nochmals üben', 'Review again')}</button>
          <button type="button" class="btn btn-success coach-srs-know" id="coachVocabKnowBtn">✓ ${t('Je connais ce mot !', 'Kann ich sicher!', 'I know this word!')}</button>
        </div>
      </div>
    `;
  }

  /* ---------------- EVENT BINDINGS FOR TAB 1 ---------------- */
  function bindWeaknessEvents(container, stats, vocabList) {
    container.querySelectorAll('[data-wsub]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.dataset.wsub;
        drillSelectedVal = null;
        drillChecked = false;
        vocabFlipped = false;
        renderWeaknessTab(container);
      });
    });

    container.querySelectorAll('[data-jump-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        jumpToRecommendedTeil(btn.dataset.jumpMod, Number(btn.dataset.jumpTeil), btn.dataset.jumpHpart ? Number(btn.dataset.jumpHpart) : null);
      });
    });

    container.querySelectorAll('[data-drill-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        drillFilter = btn.dataset.drillSec;
        drillIndex = 0;
        drillSelectedVal = null;
        drillChecked = false;
        activeSubTab = 'drill';
        renderWeaknessTab(container);
      });
    });

    container.querySelectorAll('[data-dfilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        drillFilter = btn.dataset.dfilter;
        drillIndex = 0;
        drillSelectedVal = null;
        drillChecked = false;
        renderWeaknessTab(container);
      });
    });

    container.querySelectorAll('[data-dlang]').forEach(btn => {
      btn.addEventListener('click', () => {
        drillLang = btn.dataset.dlang;
        renderWeaknessTab(container);
      });
    });

    container.querySelectorAll('[data-dopt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (drillChecked) return;
        drillSelectedVal = btn.dataset.dopt;
        renderWeaknessTab(container);
      });
    });

    const checkBtn = container.querySelector('#coachDrillCheckBtn');
    if (checkBtn) {
      checkBtn.addEventListener('click', () => {
        if (drillSelectedVal === null) return;
        const filtered = getFilteredOpenMistakes(stats);
        const m = filtered[drillIndex];
        if (!m) return;

        const wasRight = isAnswerCorrect(drillSelectedVal, m.correctAnswer);
        const mistakes = safeJsonParse(MISTAKES_KEY, {});
        if (mistakes[m.key]) {
          if (wasRight) {
            const nextStreak = Number(mistakes[m.key].correctStreak || 0) + 1;
            mistakes[m.key].correctStreak = nextStreak;
            if (nextStreak >= 2) {
              mistakes[m.key].mastered = true;
              mistakes[m.key].lastCorrectDate = new Date().toISOString();
            }
          } else {
            mistakes[m.key].correctStreak = 0;
            mistakes[m.key].mastered = false;
          }
          safeJsonSave(MISTAKES_KEY, mistakes);
          updateCoachBadges();
          if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
            const remOpen = Object.values(mistakes).filter(x => !x.mastered).length;
            window.B1ReadinessPlanner.trackActivity('mistake-drill', { remainingOpen: remOpen });
          }
        }
        drillChecked = true;
        renderWeaknessTab(container);
      });
    }

    const nextBtn = container.querySelector('#coachDrillNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const freshStats = computeWeaknessAnalytics();
        const filtered = getFilteredOpenMistakes(freshStats);
        if (filtered.length > 0) {
          drillIndex = (drillIndex + 1) % filtered.length;
        } else {
          drillIndex = 0;
        }
        drillSelectedVal = null;
        drillChecked = false;
        renderWeaknessTab(container);
      });
    }

    const prevBtn = container.querySelector('#coachDrillPrevBtn');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        const filtered = getFilteredOpenMistakes(stats);
        if (filtered.length > 0) {
          drillIndex = (drillIndex - 1 + filtered.length) % filtered.length;
        }
        drillSelectedVal = null;
        drillChecked = false;
        renderWeaknessTab(container);
      });
    }

    container.querySelectorAll('[data-jump-exact-test]').forEach(btn => {
      btn.addEventListener('click', () => {
        jumpToExactQuestion(btn.dataset.jumpExactTest, Number(btn.dataset.jumpExactTeil), btn.dataset.jumpExactQid);
      });
    });

    // Personal vocab events
    const flipBtn = container.querySelector('#coachFlipWordBtn');
    if (flipBtn) {
      flipBtn.addEventListener('click', () => {
        vocabFlipped = !vocabFlipped;
        renderWeaknessTab(container);
      });
    }

    const speakBtn = container.querySelector('#coachSpeakWordBtn');
    if (speakBtn && vocabList[vocabIdx]) {
      speakBtn.addEventListener('click', () => speakGerman(vocabList[vocabIdx].term));
    }

    const knowBtn = container.querySelector('#coachVocabKnowBtn');
    if (knowBtn && vocabList[vocabIdx]) {
      knowBtn.addEventListener('click', () => {
        updatePersonalVocabSrs(vocabList[vocabIdx].key, true);
        if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
          window.B1ReadinessPlanner.trackActivity('vocab-review');
        }
        vocabIdx = (vocabIdx + 1) % Math.max(1, vocabList.length);
        vocabFlipped = false;
        renderWeaknessTab(container);
      });
    }

    const againBtn = container.querySelector('#coachVocabAgainBtn');
    if (againBtn && vocabList[vocabIdx]) {
      againBtn.addEventListener('click', () => {
        updatePersonalVocabSrs(vocabList[vocabIdx].key, false);
        if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.trackActivity === 'function') {
          window.B1ReadinessPlanner.trackActivity('vocab-review');
        }
        vocabIdx = (vocabIdx + 1) % Math.max(1, vocabList.length);
        vocabFlipped = false;
        renderWeaknessTab(container);
      });
    }
  }

  /* ---------------- UNIFIED COACH HUB DIALOG CONTROLLER ---------------- */
  let activeCoachTab = 'weakness'; // 'weakness' | 'traps' | 'readiness'

  function openCoachHub(tab = 'weakness', subTab = null) {
    const dialog = document.getElementById('coachHubDialog');
    if (!dialog) return;

    activeCoachTab = tab;
    if (tab === 'weakness' && subTab) activeSubTab = subTab;
    renderCoachHub();

    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
  }

  function closeCoachHub() {
    const dialog = document.getElementById('coachHubDialog');
    if (dialog && dialog.open) {
      dialog.close();
    }
  }

  function renderCoachHub() {
    const titleEl = document.getElementById('coachHubTitle');
    const subEl = document.getElementById('coachHubSub');
    const bodyEl = document.getElementById('coachHubBody');
    if (!bodyEl) return;

    if (titleEl) titleEl.textContent = t('🎯 Coach B1 — Lesen & Hören', '🎯 B1-Coach — Lesen & Hören', '🎯 B1 Coach — Reading & Listening');
    if (subEl) subEl.textContent = t(
      'Analyse tes faiblesses, élimine tes erreurs et prépare le jour J.',
      'Analysiere Schwächen, meistere Fehler und plane deinen Prüfungserfolg.',
      'Pinpoint weak parts, master mistakes, and track exam readiness.'
    );

    // Update top tab buttons
    document.querySelectorAll('#coachHubTabs .coach-main-tab').forEach(btn => {
      const tabId = btn.dataset.ctab;
      const isAct = tabId === activeCoachTab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    if (activeCoachTab === 'weakness') {
      renderWeaknessTab(bodyEl);
    } else if (activeCoachTab === 'traps') {
      if (window.B1TrapsTrainer && typeof window.B1TrapsTrainer.render === 'function') {
        window.B1TrapsTrainer.render(bodyEl);
      }
    } else if (activeCoachTab === 'readiness') {
      if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.render === 'function') {
        window.B1ReadinessPlanner.render(bodyEl);
      }
    }
  }

  function updateCoachBadges() {
    const mistakes = syncMistakesFromAllSavedTests();
    const openCount = Object.values(mistakes).filter(m => !m.mastered).length;
    const badge = document.getElementById('coachNavBadge');
    if (badge) {
      if (openCount > 0) {
        badge.style.display = 'inline-flex';
        badge.textContent = openCount > 99 ? '99+' : String(openCount);
      } else {
        badge.style.display = 'none';
      }
    }
    if (window.B1ReadinessPlanner && typeof window.B1ReadinessPlanner.updateBannerPill === 'function') {
      window.B1ReadinessPlanner.updateBannerPill();
    }
  }

  function initCoachHub() {
    const dialog = document.getElementById('coachHubDialog');
    const openBtn = document.getElementById('coachHubNavBtn');
    const closeBtn = document.getElementById('coachHubCloseBtn');

    if (openBtn) {
      openBtn.addEventListener('click', () => openCoachHub('weakness', 'overview'));
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', closeCoachHub);
    }

    document.querySelectorAll('#coachHubTabs .coach-main-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCoachTab = btn.dataset.ctab;
        renderCoachHub();
      });
    });

    // Safari / fallback light-dismiss when closedby="any" is unsupported (per Modern Web Guidance)
    if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
      dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) dialog.close(); });
    }

    if (dialog) {
      dialog.addEventListener('close', () => {
        dialog.returnValue = '';
      });
    }

    // Re-localize Coach Hub labels when UI language changes
    window.addEventListener('b1:ui-lang-changed', () => {
      updateCoachNavTexts();
      if (dialog && dialog.open) renderCoachHub();
    });

    updateCoachNavTexts();
    updateCoachBadges();
  }

  function updateCoachNavTexts() {
    const navLabel = document.getElementById('coachNavLabel');
    if (navLabel) navLabel.textContent = t('Coach B1', 'B1-Coach', 'B1 Coach');
    const tabW = document.querySelector('#coachHubTabs [data-ctab="weakness"] .coach-tab-label');
    const tabT = document.querySelector('#coachHubTabs [data-ctab="traps"] .coach-tab-label');
    const tabR = document.querySelector('#coachHubTabs [data-ctab="readiness"] .coach-tab-label');
    if (tabW) tabW.textContent = t('Points Faibles & Erreurs', 'Schwächen & Fehler', 'Weaknesses & Mistakes');
    if (tabT) tabT.textContent = t('Pièges & Synonymes B1', 'Fallen & Synonyme', 'Traps & Paraphrases');
    if (tabR) tabR.textContent = t('Préparation & Plan', 'Prüfungsplan', 'Readiness & Plan');
  }

  // Expose public API
  window.B1CoachHub = {
    open: openCoachHub,
    close: closeCoachHub,
    render: renderCoachHub,
    computeWeaknessAnalytics,
    syncMistakesFromAllSavedTests,
    updateCoachBadges,
    jumpToRecommendedTeil,
    jumpToExactQuestion,
    getPersonalVocabList,
    speakGerman
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCoachHub);
  } else {
    initCoachHub();
  }
})(window, document);
