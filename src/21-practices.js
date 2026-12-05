/* =========================================================================
   Pratiques guidées : respirations, méditation, relaxation, yoga doux et yoga nidra.
   Chaque pratique répartit ses étapes sur la durée choisie, avec un repère sonore doux optionnel pour pratiquer yeux fermés.
   ========================================================================= */
const PRACTICE_FAMILIES = ['breath', 'meditation', 'relaxation', 'yoga', 'nidra'];
// Chaque programme : famille, domaine, durées conseillées (minutes), mode par défaut, respiration éventuelle, et étapes [clé, poids, pose].
const GUIDED_PRACTICES = {
  'breath-coherent': { family: 'breath', cat: 'calme', mins: [3, 5, 10, 15], defMin: 5, mode: 'focus', breathPattern: '5-5', breathing: true,
    steps: [['settle', 1, 'meditate'], ['flow', 8, 'meditate'], ['return', 1, 'meditate']] },
  'breath-evening': { family: 'breath', cat: 'calme', mins: [3, 5, 10, 15], defMin: 5, mode: 'focus', breathPattern: '4-6', breathing: true,
    steps: [['settle', 1, 'meditate'], ['soften', 8, 'meditate'], ['return', 1, 'meditate']] },
  'breath-box': { family: 'breath', cat: 'calme', mins: [3, 5, 10], defMin: 5, mode: 'focus', breathPattern: '4-4-4-4', breathing: true,
    steps: [['settle', 1, 'meditate'], ['square', 8, 'meditate'], ['return', 1, 'meditate']] },
  'breath-478': { family: 'breath', cat: 'calme', mins: [3, 5, 10], defMin: 5, mode: 'focus', breathPattern: '4-7-8', breathing: true,
    steps: [['settle', 1, 'meditate'], ['deep', 8, 'meditate'], ['return', 1, 'meditate']] },
  'breath-sigh': { family: 'breath', cat: 'calme', mins: [2, 3, 5], defMin: 3, mode: 'focus', breathPattern: '2-1-6', breathing: true,
    steps: [['settle', 1, 'meditate'], ['sigh', 8, 'meditate'], ['return', 1, 'meditate']] },
  'med-anchor': { family: 'meditation', cat: 'calme', mins: [5, 10, 15, 20, 30], defMin: 10, mode: 'focus',
    steps: [['posture', 1, 'meditate'], ['body', 2, 'meditate'], ['breath', 3, 'meditate'], ['clouds', 3, 'meditate'], ['return', 1, 'meditate']] },
  'med-kindness': { family: 'meditation', cat: 'calme', mins: [5, 10, 15, 20], defMin: 10, mode: 'focus',
    steps: [['posture', 1, 'meditate'], ['moment', 2, 'meditate'], ['someone', 3, 'meditate'], ['self', 3, 'meditate'], ['return', 1, 'meditate']] },
  'relax-scan': { family: 'relaxation', cat: 'calme', mins: [5, 10, 15, 20], defMin: 10, mode: 'focus',
    steps: [['face', 1, 'meditate'], ['shoulders', 1.5, 'meditate'], ['arms', 1.5, 'meditate'], ['chest', 1.5, 'meditate'], ['back', 1.5, 'meditate'], ['legs', 1.5, 'meditate'], ['whole', 1.5, 'sleep']] },
  'relax-jacobson': { family: 'relaxation', cat: 'calme', mins: [5, 10, 15], defMin: 10, mode: 'focus',
    steps: [['hands', 2, 'meditate'], ['shoulders', 2, 'meditate'], ['face', 2, 'meditate'], ['legs', 2, 'meditate'], ['whole', 2, 'sleep']] },
  'yoga-wake': { family: 'yoga', cat: 'corps', mins: [5, 10, 15, 20], defMin: 10, mode: 'free',
    steps: [['mountain', 1.5, 'stretch'], ['reach', 1.5, 'stretch'], ['catcow', 2, 'stretch'], ['fold', 1.5, 'stretch'], ['twist', 2, 'stretch'], ['child', 1.5, 'meditate']] },
  'yoga-evening': { family: 'yoga', cat: 'corps', mins: [10, 15, 20, 30], defMin: 15, mode: 'free',
    steps: [['child', 1.5, 'meditate'], ['catcow', 2, 'stretch'], ['butterfly', 2, 'meditate'], ['supine', 2, 'meditate'], ['wall', 1.5, 'meditate'], ['savasana', 2, 'sleep']] },
  'nidra-deep': { family: 'nidra', cat: 'calme', mins: [10, 15, 20, 30], defMin: 15, mode: 'free',
    steps: [['settle', 1.2, 'sleep'], ['sankalpa', 1.2, 'meditate'], ['rotation', 3.4, 'sleep'], ['breath', 1.8, 'meditate'], ['opposites', 1.4, 'sleep'], ['visual', 1.2, 'sleep'], ['return', 1.2, 'meditate']] },
};

// Étape en cours pour une pratique guidée à l'instant `elapsedMs` sur `totalMs`.
function practiceStepAt(practiceId, elapsedMs, totalMs) {
  const def = GUIDED_PRACTICES[practiceId];
  if (!def || !def.steps.length) return null;
  const totalW = def.steps.reduce((s, [, w]) => s + w, 0) || 1;
  const ratio = clamp(totalMs > 0 ? elapsedMs / totalMs : 0, 0, .999999);
  let acc = 0;
  for (let i = 0; i < def.steps.length; i++) {
    const [key, w, pose] = def.steps[i], span = w / totalW;
    if (ratio < acc + span || i === def.steps.length - 1) {
      return { index: i, total: def.steps.length, key, pose, progress: clamp((ratio - acc) / span, 0, 1), def };
    }
    acc += span;
  }
  return null;
}

// Carte « Pratiques guidées » dans l'onglet Activités (juste avant les routines).
function renderGuidedPracticesCard() {
  const parent = $('#view-activites');
  if (!parent) return;
  let card = $('#guidedCard');
  if (!card) {
    card = h('section', { id: 'guidedCard', class: 'card feature-card', 'aria-labelledby': 'guidedTitle' });
    const routines = $('#routinesCard');
    if (routines) routines.before(card); else parent.append(card);
  }
  const grid = h('div', { class: 'guided-families' }, ...PRACTICE_FAMILIES.map(fam => h('button', {
    class: 'guided-tile', type: 'button', 'data-focus-key': 'guided:' + fam,
    vars: { '--c': catVar(fam === 'yoga' ? 'corps' : 'calme') },
    onclick: () => openPracticeFamilySheet(fam),
  }, h('strong', {}, t('practice.fam.' + fam)), h('span', { class: 'note' }, t('practice.famSub.' + fam)))));
  card.replaceChildren(
    h('h3', { id: 'guidedTitle' }, t('practice.title')),
    h('p', { class: 'sub' }, t('practice.sub')),
    grid);
}

// Feuille d'une famille de pratiques : choix du programme, de la durée et du repère sonore doux, puis lancement.
function openPracticeFamilySheet(family) {
  const list = Object.entries(GUIDED_PRACTICES).filter(([, p]) => p.family === family);
  if (!list.length) return;
  let chosenId = list[0][0], chosenMin = list[0][1].defMin, chosenMode = list[0][1].mode;
  openSheet(t('practice.fam.' + family), body => {
    const progGroup = h('div', { class: 'breath-patterns', role: 'radiogroup', 'aria-label': t('practice.choose') });
    const durChips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': t('act.duration') });
    const stepsPreview = h('ol', { class: 'practice-preview' });
    const toneSw = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(S.settings.breathTone === true), 'aria-label': t('practice.tone'), onclick: () => {
      S.settings.breathTone = S.settings.breathTone !== true;
      toneSw.setAttribute('aria-checked', String(S.settings.breathTone));
      commit({ silent: true });
      if (S.settings.breathTone && typeof Chime !== 'undefined' && Chime.cue) Chime.cue('step', true);
    } });
    const startBtn = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => {
      const def = GUIDED_PRACTICES[chosenId];
      if (!def) return;
      closeSheet();
      beginSession({
        name: t('practice.prog.' + chosenId),
        cat: def.cat, min: chosenMin, mode: chosenMode,
        source: 'direct', practice: chosenId,
        ...(def.breathPattern ? { breathPattern: def.breathPattern } : {}),
        ...(def.breathing ? { breathing: true } : {}),
      });
    } }, icon('play'), h('span', {}, ''));

    function syncDurs() {
      const def = GUIDED_PRACTICES[chosenId];
      if (!def.mins.includes(chosenMin)) chosenMin = def.defMin;
      chosenMode = def.mode;
      durChips.replaceChildren(...def.mins.map(d => h('button', { class: 'chip', type: 'button', role: 'radio',
        'aria-checked': String(d === chosenMin), tabindex: d === chosenMin ? '0' : '-1',
        onclick: () => { chosenMin = d; syncDurs(); } }, d + NB + 'min')));
      stepsPreview.replaceChildren(...def.steps.map(([k]) => h('li', {}, t('practice.step.' + chosenId + '.' + k + '.title'))));
      startBtn.lastChild.textContent = frTypo(t('act.startButton', { min: chosenMin }));
    }
    for (const [id] of list) {
      progGroup.append(h('button', { class: 'breath-pattern-opt', type: 'button', role: 'radio',
        'aria-checked': String(id === chosenId), onclick: () => {
          chosenId = id;
          $$('button', progGroup).forEach((b, i) => b.setAttribute('aria-checked', String(list[i][0] === id)));
          syncDurs();
        } }, h('strong', {}, t('practice.prog.' + id)), h('span', { class: 'note' }, t('practice.progDesc.' + id))));
    }
    body.append(
      h('p', { class: 'note' }, t('practice.famIntro.' + family)),
      progGroup,
      h('div', { class: 'field' }, h('span', { class: 'sub' }, t('act.duration')), durChips),
      h('div', { class: 'setting-row' }, h('span', { class: 'setting-label' }, t('practice.tone')), toneSw),
      h('p', { class: 'note' }, t('practice.toneNote')),
      h('details', { class: 'practice-details' }, h('summary', {}, t('practice.stepsHeading')), stepsPreview),
      startBtn);
    syncDurs();
  });
}

// Bandeau de guidage affiché pendant la séance (uniquement si a.practice est défini).
let lastPracticeKey = '';
function resetPracticeGuide() {
  lastPracticeKey = '';
  const el = $('#practiceGuide');
  if (el) { el.hidden = true; el.replaceChildren(); }
}
function updatePracticeGuide(a, elapsedMs, totalMs) {
  const el = $('#practiceGuide');
  if (!el) return;
  if (!a || !a.practice || !GUIDED_PRACTICES[a.practice]) { resetPracticeGuide(); return; }
  const st = practiceStepAt(a.practice, elapsedMs, totalMs);
  if (!st) { resetPracticeGuide(); return; }
  const sig = a.practice + ':' + st.index;
  if (sig !== lastPracticeKey) {
    const changed = lastPracticeKey !== '';
    lastPracticeKey = sig;
    el.hidden = false;
    const prefix = 'practice.step.' + a.practice + '.' + st.key;
    el.replaceChildren(
      h('div', { class: 'pg-head' },
        h('span', { class: 'pg-step' }, t('practice.stepCount', { n: st.index + 1, total: st.total })),
        h('strong', { class: 'pg-title' }, t(prefix + '.title'))),
      h('p', { class: 'pg-text' }, t(prefix + '.text')),
      h('div', { class: 'meter pg-meter', vars: { '--c': catVar(a.cat) }, 'aria-hidden': 'true' }, h('span', { id: 'pgFill', style: 'width:' + Math.round(st.progress * 100) + '%' })));
    // Changement d'étape : adapte la posture du compagnon et joue un repère sonore doux si choisi.
    if (typeof setSessionCompanionPose === 'function') setSessionCompanionPose(st.pose);
    if (changed && S.settings.breathTone && typeof Chime !== 'undefined' && Chime.cue) Chime.cue('step');
  } else {
    const fill = $('#pgFill');
    if (fill) fill.style.width = Math.round(st.progress * 100) + '%';
  }
}
