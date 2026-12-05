/* =========================================================================
   Compagnon (séance) : il fait l'activité avec toi dans l'anneau, guide la respiration en Calme, puis se réjouit sur l'écran de fin.
   ========================================================================= */
let sessCompanion = { timer: 0, shown: false, pose: '', animated: false };
function renderSessionCompanion(a) {
  stopSessionCompanion();
  const cv = $('#sessCompanion'), c = S.companion, shown = !!c && S.settings.companionShown !== false;
  if (!cv) return;
  cv.hidden = !shown;
  sessCompanion = { timer: 0, shown, pose: shown ? companionPose(a.cat) : '', animated: false };
  if (!shown) return;
  const paint = () => {
    const cur = S.companion;
    if (cur) paintCompanion(cv, { species: cur.species, wear: cur.wear, pose: sessCompanion.pose }, 112, { t: performance.now() / 1000 });
  };
  paint();
  if (S.settings.ambient === false || reducedMotion()) return;
  sessCompanion.animated = true;
  sessCompanion.timer = setInterval(() => { if (document.visibilityState === 'visible' && !breath.active) paint(); }, 400);
}
function stopSessionCompanion() { clearInterval(sessCompanion.timer); sessCompanion.timer = 0; }
function sessionCompanionState() { return { shown: sessCompanion.shown, pose: sessCompanion.pose, animated: sessCompanion.animated }; }
function setSessionCompanionPose(pose) {
  if (!sessCompanion.shown || !pose || pose === sessCompanion.pose) return;
  sessCompanion.pose = pose;
  const cv = $('#sessCompanion'), c = S.companion;
  if (cv && !cv.hidden && c && !breath.active) {
    paintCompanion(cv, { species: c.species, wear: c.wear, pose }, 112, { t: performance.now() / 1000 });
  }
}

// Écran de fin d'une séance réussie : le compagnon qui se réjouit, le temps passé ensemble, le mot du jour à la première séance du
// jour, et un niveau gagné avec son accessoire et « Lui mettre ». Rien sans compagnon affiché.
function companionResult(gain, firstToday) {
  const c = S.companion;
  if (!c || !gain || S.settings.companionShown === false) return null;
  const cv = h('canvas', { class: 'res-companion', 'aria-hidden': 'true' }), cheer = wear => paintCompanion(cv, { species: c.species, wear, pose: 'cheer' }, 96, { t: .3 });
  cheer(c.wear);
  const lines = [h('p', { class: 'res-companion-time' }, t('companion.together', { min: Math.round(gain.gained) }))];
  if (firstToday) lines.push(h('p', { class: 'companion-word' }, t('companion.quote', { word: companionWord() })));
  if (gain.after > gain.before) {
    const wear = COMPANION_WEAR[gain.after - 2];
    const put = h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => {
      if (!wearCompanion(wear)) return;
      commit({ silent: true });
      cheer(wear);
      put.textContent = frTypo(t('companion.wornDone'));
      put.disabled = true;
    } }, t('companion.wearIt'));
    lines.push(h('p', { class: 'res-companion-level' }, t('companion.levelUp', { level: gain.after, name: companionName(), thing: t('companion.wearThing.' + wear) })), put);
  }
  return h('div', { class: 'res-companion-block' }, cv, h('div', { class: 'res-companion-text' }, ...lines));
}
function companionFail() {
  const c = S.companion;
  if (!c || S.settings.companionShown === false) return null;
  const cv = h('canvas', { class: 'res-companion', 'aria-hidden': 'true' });
  paintCompanion(cv, { species: c.species, wear: c.wear, pose: 'idle' }, 96);
  return cv;
}

// Respiration guidée, seulement dans les séances Calme : quatre cadences (5-5 par défaut, 4-6, 4-4-4-4, 4-7-8).
// Avec compagnon visible, il guide la respiration pas à pas (halo, poitrine, pattes qui s'élèvent et redescendent, léger souffle).
let breath = { timer: 0, raf: 0, active: false, phase: '', start: 0, durMs: BREATH_MS, lastPaint: 0 };
const hasOwnBreathing = a => !!a && typeof a.breathing === 'boolean';
const breathingOn = a => (hasOwnBreathing(a) ? a.breathing : S.settings.breathing === true);
function breathPatternId(a = S.active) {
  if (a && typeof a.breathPattern === 'string' && own(BREATH_PATTERNS, a.breathPattern)) return a.breathPattern;
  return own(BREATH_PATTERNS, S.settings.breathPattern) ? S.settings.breathPattern : '5-5';
}
function breathHelpText(id = breathPatternId()) { return id === '5-5' ? t('breath.help') : t('breath.help.' + id); }
function updateBreathPatternButton(show) {
  const btn = $('#breathPatternBtn');
  if (!btn) return;
  btn.hidden = !show;
  if (show) btn.lastChild.textContent = frTypo(t('breath.patternButton', { name: t('breath.pattern.' + breathPatternId()) }));
}
function renderBreathing(a) {
  stopBreathing();
  const btn = $('#breathBtn'), help = $('#breathHelp'), pbtn = $('#breathPatternBtn');
  if (!btn) return;
  btn.hidden = a.cat !== 'calme';
  if (btn.hidden) { updateBreathPatternButton(false); return; }
  const pet = !!S.companion && S.settings.companionShown !== false;
  btn.lastChild.textContent = frTypo(pet ? t('breath.with', { name: companionName() }) : t('breath.guided'));
  if (help) help.textContent = frTypo(breathHelpText());
  const on = breathingOn(a);
  btn.setAttribute('aria-pressed', String(on));
  btn.onclick = () => {
    const cur = S.active;
    if (hasOwnBreathing(cur)) setSessionBreathing(!cur.breathing);
    else setBreathing(!breathingOn(cur));
  };
  if (pbtn) pbtn.onclick = () => openBreathPatternSheet();
  $('#breathDisc').hidden = pet;
  updateBreathPatternButton(on);
  if (on) startBreathing();
}
function setBreathing(on) {
  S.settings.breathing = on;
  commit({ silent: true });
  $('#breathBtn').setAttribute('aria-pressed', String(on));
  updateBreathPatternButton(on);
  if (on) startBreathing(); else stopBreathing();
}
function setSessionBreathing(on) {
  if (!S.active) return;
  S.active.breathing = on;
  commit({ silent: true });
  $('#breathBtn').setAttribute('aria-pressed', String(on));
  updateBreathPatternButton(on);
  if (on) startBreathing(); else stopBreathing();
}
function paintBreathCompanion(phase, p) {
  const cv = $('#sessCompanion'), c = S.companion;
  if (!cv || cv.hidden || !c || S.settings.companionShown === false) return;
  const ease = .5 - .5 * Math.cos(Math.PI * clamp(p, 0, 1));
  const level = phase === 'in' ? ease * (breathPatternId() === '2-1-6' ? .72 : 1)
    : phase === 'in2' ? .72 + .28 * ease
    : phase === 'hold' ? 1
    : phase === 'out' ? 1 - ease : 0;
  const drawPhase = phase === 'in2' ? 'in' : phase;
  paintCompanion(cv, { species: c.species, wear: c.wear, pose: 'meditate', breath: { phase: drawPhase, p: clamp(p, 0, 1), level } }, 112, { t: performance.now() / 1000 });
}
function startBreathing() {
  stopBreathing();
  const wrap = $('.ring-wrap'), word = $('#breathWord'), cue = $('#breathCue'), patId = breathPatternId(), steps = BREATH_PATTERNS[patId] || BREATH_PATTERNS['5-5'];
  if (!wrap || !word) return;
  breath.active = true;
  const smooth = S.settings.ambient !== false && !reducedMotion() && !!S.companion && S.settings.companionShown !== false;
  const loopPaint = now => {
    if (!breath.active) return;
    if (document.visibilityState === 'visible' && now - breath.lastPaint >= 32) {
      breath.lastPaint = now;
      paintBreathCompanion(breath.phase, (now - breath.start) / breath.durMs);
    }
    breath.raf = requestAnimationFrame(loopPaint);
  };
  let idx = 0, turns = 0;
  const step = () => {
    if (!breath.active) return;
    const [phase, sec] = steps[idx];
    idx = (idx + 1) % steps.length;
    breath.phase = phase;
    breath.start = performance.now();
    breath.durMs = sec * 1000;
    wrap.style.setProperty('--breath-dur', sec + 's');
    const expanded = phase === 'in' || phase === 'in2' || phase === 'hold';
    wrap.classList.toggle('inhale', expanded);
    wrap.classList.toggle('inhale-partial', phase === 'in' && patId === '2-1-6');
    wrap.classList.toggle('exhale', !expanded);
    wrap.classList.toggle('hold', phase === 'hold');
    wrap.classList.toggle('rest', phase === 'rest');
    word.textContent = frTypo(t('breath.' + phase));
    word.classList.remove('fresh'); void word.offsetWidth; word.classList.add('fresh');
    if (cue) { cue.textContent = frTypo(t('breath.sec', { n: sec })); cue.hidden = false; }
    paintBreathCompanion(phase, smooth ? 0 : (expanded ? 1 : 0));
    if (turns++ > 0 && S.settings.breathTone && typeof Chime !== 'undefined' && Chime.cue) Chime.cue(phase);
    breath.timer = setTimeout(step, breath.durMs);
  };
  wrap.classList.add('breathing');
  word.hidden = false;
  $('#timerSub').hidden = true;
  void wrap.offsetWidth;   // la taille de départ d'abord : la première inspiration grandit en douceur
  step();
  if (smooth && typeof requestAnimationFrame === 'function') breath.raf = requestAnimationFrame(loopPaint);
}
function stopBreathing() {
  clearTimeout(breath.timer);
  if (breath.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(breath.raf);
  const wasActive = breath.active;
  breath = { timer: 0, raf: 0, active: false, phase: '', start: 0, durMs: BREATH_MS, lastPaint: 0 };
  const wrap = $('.ring-wrap'), word = $('#breathWord'), cue = $('#breathCue'), sub = $('#timerSub');
  if (wrap) { wrap.classList.remove('breathing', 'inhale', 'inhale-partial', 'exhale', 'hold', 'rest'); wrap.style.removeProperty('--breath-dur'); }
  if (word) word.hidden = true;
  if (cue) cue.hidden = true;
  if (sub) sub.hidden = false;
  if (wasActive && S.companion && S.settings.companionShown !== false && $('#sessCompanion') && !$('#sessCompanion').hidden) {
    paintCompanion($('#sessCompanion'), { species: S.companion.species, wear: S.companion.wear, pose: sessCompanion.pose || 'meditate' }, 112, { t: performance.now() / 1000 });
  }
}
let breathPatternSheetOpen = false;
function closeBreathPatternSheet() {
  if (breathPatternSheetOpen) closeSheet();
}
function openBreathPatternSheet() {
  openSheet(t('breath.patternTitle'), body => {
    const group = h('div', { class: 'breath-patterns', role: 'radiogroup', 'aria-label': t('breath.patternTitle') });
    for (const id of BREATH_PATTERN_ORDER) {
      group.append(h('button', { class: 'breath-pattern-opt', type: 'button', role: 'radio', 'aria-checked': String(breathPatternId() === id), onclick: () => {
        S.settings.breathPattern = id;
        if (S.active && S.active.breathPattern) S.active.breathPattern = id;
        commit({ silent: true });
        $$('button', group).forEach((b, i) => b.setAttribute('aria-checked', String(BREATH_PATTERN_ORDER[i] === id)));
        const help = $('#breathHelp');
        if (help) help.textContent = frTypo(breathHelpText(id));
        updateBreathPatternButton(true);
        if (breath.active) startBreathing();
        closeSheet();
      } }, h('strong', {}, t('breath.pattern.' + id)), h('span', { class: 'note' }, t('breath.desc.' + id))));
    }
    const toneSw = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(S.settings.breathTone === true), 'aria-label': t('practice.tone'), onclick: () => {
      S.settings.breathTone = S.settings.breathTone !== true;
      toneSw.setAttribute('aria-checked', String(S.settings.breathTone));
      commit({ silent: true });
      if (S.settings.breathTone && typeof Chime !== 'undefined' && Chime.cue) Chime.cue('in', true);
    } });
    body.append(h('p', { class: 'note' }, t('breath.patternNote')), group,
      h('div', { class: 'setting-row' }, h('span', { class: 'setting-label' }, t('practice.tone')), toneSw));
  }, { onClose: () => { breathPatternSheetOpen = false; } });
  breathPatternSheetOpen = true;
}
