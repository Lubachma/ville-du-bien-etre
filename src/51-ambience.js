/* =========================================================================
   Ambiance : sons d'ambiance stéréo pendant les séances (pluie, vagues, feu de camp, vent, bruit doux, ruisseau, grillons,
   ou météo de la ville), fabriqués localement par le navigateur sans fichier, avec possibilité de mêler deux ambiances.
   Ils passent par le contexte audio du son de fin (Chime), ouvert pendant un geste.
   ========================================================================= */
// Tampon stéréo en boucle sans couture : fondu à puissance égale (sin/cos) pour le bruit continu, ou bouclage modulo direct pour les événements discrets.
function stereoBuffer(ctx, seconds, fill, crossfade = true) {
  const rate = ctx.sampleRate || 44100, n = Math.max(1, Math.floor(rate * seconds));
  const blend = crossfade ? Math.min(Math.floor(n / 4), Math.floor(rate * .35)) : 0, total = n + blend;
  const L = new Float32Array(total), R = new Float32Array(total);
  fill(L, R, rate, n, blend);
  const buffer = ctx.createBuffer(2, n, rate);
  const outL = buffer.getChannelData(0), outR = buffer.getChannelData(1);
  for (let i = 0; i < n; i++) {
    if (i < blend) {
      const a = Math.PI * .5 * (i / blend), s = Math.sin(a), c = Math.cos(a);   // puissance égale : s² + c² = 1
      outL[i] = L[i] * s + L[n + i] * c;
      outR[i] = R[i] * s + R[n + i] * c;
    } else { outL[i] = L[i]; outR[i] = R[i]; }
  }
  return buffer;
}
// Bruit stéréo décorrélé (rose, brun ou blanc) : deux canaux indépendants donnent une vraie largeur spatiale apaisante.
function fillNoise(chan, color) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, last = 0;
  for (let i = 0; i < chan.length; i++) {
    const w = Math.random() * 2 - 1;
    if (color === 'pink') {
      b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .96900 * b2 + w * .1538520;
      b3 = .86650 * b3 + w * .3104856; b4 = .55000 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .0168980;
      chan[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * .5362) * .065;
    } else if (color === 'brown') {
      last = (last + .022 * w) / 1.022;
      chan[i] = last * 3.1;
    } else if (color === 'white') chan[i] = w * .25;
  }
}
// Gouttes d'eau résonantes (pluie ou ruisseau) : petites sinusoïdes amorties dont la hauteur monte légèrement comme une vraie bulle d'eau.
function fillDroplets(L, R, rate, n, count, fLo, fHi, ampLo, ampHi, durLo, durHi, rise) {
  for (let k = 0; k < count; k++) {
    const at = Math.floor(Math.random() * n), f0 = fLo + Math.random() * (fHi - fLo);
    const dur = Math.floor(rate * (durLo + Math.random() * (durHi - durLo))), amp = ampLo + Math.random() * (ampHi - ampLo);
    const pan = Math.random(), gl = Math.cos(pan * Math.PI * .5) * amp, gr = Math.sin(pan * Math.PI * .5) * amp;
    let phase = 0;
    for (let j = 0; j < dur; j++) {
      const q = j / dur, f = f0 * (1 + rise * q), env = Math.sin(Math.min(1, j / (rate * .002)) * Math.PI * .5) * Math.exp(-5.5 * q);
      phase += 2 * Math.PI * f / rate;
      const s = Math.sin(phase) * env, idx = (at + j) % n;
      L[idx] += s * gl; R[idx] += s * gr;
    }
  }
}
// Crépitements de bois (feu de camp) : éclats secs boisés et fines étincelles répartis en stéréo.
function fillCrackles(L, R, rate, n, count) {
  for (let k = 0; k < count; k++) {
    const at = Math.floor(Math.random() * n), woody = Math.random() < .35;
    const dur = Math.floor(rate * (woody ? .009 + Math.random() * .014 : .002 + Math.random() * .005));
    const amp = woody ? .24 + Math.random() * .26 : .12 + Math.random() * .22;
    const f0 = woody ? 450 + Math.random() * 750 : 1800 + Math.random() * 2400;
    const pan = Math.random(), gl = Math.cos(pan * Math.PI * .5) * amp, gr = Math.sin(pan * Math.PI * .5) * amp;
    let phase = 0;
    for (let j = 0; j < dur; j++) {
      const q = j / dur, env = Math.exp(-(woody ? 6 : 9) * q);
      phase += 2 * Math.PI * f0 / rate;
      const s = (Math.sin(phase) * .65 + (Math.random() * 2 - 1) * .35) * env, idx = (at + j) % n;
      L[idx] += s * gl; R[idx] += s * gr;
    }
  }
}
// Grillons d'été : trois voix lointaines en stéréo dont les périodes divisent exactement la boucle (zéro accroc au raccord).
function fillCrickets(L, R, rate, n) {
  const secs = n / rate;
  const voices = [
    { f: 3720, pan: .22, period: secs / 6, offset: .22, pulses: 4, amp: .065 },
    { f: 4080, pan: .78, period: secs / 5, offset: .74, pulses: 3, amp: .055 },
    { f: 3420, pan: .52, period: secs / 4, offset: 1.38, pulses: 4, amp: .042 },
  ];
  for (const v of voices) {
    const gl = Math.cos(v.pan * Math.PI * .5) * v.amp, gr = Math.sin(v.pan * Math.PI * .5) * v.amp;
    for (let start = v.offset; start < secs - .05; start += v.period) {
      for (let p = 0; p < v.pulses; p++) {
        const at = Math.floor((start + p * .055) * rate), dur = Math.floor(rate * .034);
        for (let j = 0; j < dur; j++) {
          const t = j / rate, env = Math.sin(Math.PI * j / dur), idx = (at + j) % n;
          const s = (Math.sin(2 * Math.PI * v.f * t) * .78 + Math.sin(2 * Math.PI * (v.f * .5) * t) * .22) * env * env;
          L[idx] += s * gl; R[idx] += s * gr;
        }
      }
    }
  }
}
// Garde-fou en fin de chaîne : le son passe tel quel jusqu'à 0,6, puis ses crêtes s'arrondissent sans jamais atteindre 0,9,
// même au volume « fort » (le bruit est tiré au hasard : ses crêtes changent d'une boucle à l'autre).
const SOFT_LIMIT = (() => {
  const n = 1025, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1) * 2 - 1, a = Math.abs(x);
    curve[i] = a <= .6 ? x : Math.sign(x) * (.6 + .3 * Math.tanh((a - .6) / .3));
  }
  return curve;
})();
// « Météo de la ville » : choisit l'ambiance selon le temps et l'heure dans la ville.
function resolveAmbienceKind(kind) {
  if (kind !== 'weather') return kind;
  const amb = typeof ambientAt === 'function' ? ambientAt() : null;
  if (!amb) return 'rain';
  if (amb.weather === 'rain') return 'rain';
  if (amb.weather === 'snow' || amb.weather === 'clouds') return 'wind';
  if (amb.weather === 'fog') return 'stream';
  return amb.moment && amb.moment.name === 'night' ? 'crickets' : 'stream';
}
// Ajoute une ambiance sur le nœud de sortie donné, en ajoutant toutes ses sources à `sources`.
function addAmbienceLayer(ctx, kind, out, sources) {
  const loop = (seconds, fill, crossfade = true) => {
    const src = ctx.createBufferSource();
    src.buffer = stereoBuffer(ctx, seconds, fill, crossfade);
    src.loop = true;
    sources.push(src);
    return src;
  };
  const noiseLoop = (seconds, color) => loop(seconds, (L, R) => { fillNoise(L, color); fillNoise(R, color); }, true);
  const filter = (type, frequency, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f; };
  const level = value => { const g = ctx.createGain(); g.gain.value = value; return g; };
  const swell = (param, rate, depth) => {
    const lfo = ctx.createOscillator(), amount = level(depth);
    lfo.frequency.value = rate;
    lfo.connect(amount); amount.connect(param);
    sources.push(lfo);
  };
  const chain = (...nodes) => { nodes.reduce((a, b) => { a.connect(b); return b; }); return nodes[nodes.length - 1]; };

  if (kind === 'rain') {
    chain(noiseLoop(10, 'pink'), filter('highpass', 220, .6), filter('lowpass', 4200, .65), level(.68), out);
    chain(loop(10, (L, R, rate, n) => fillDroplets(L, R, rate, n, 260, 850, 3200, .07, .2, .008, .024, .32), false),
      filter('bandpass', 2100, .6), level(.95), out);
  } else if (kind === 'waves') {
    const body = level(.36), foam = level(.18);
    chain(noiseLoop(12, 'brown'), filter('lowpass', 440, .65), body, out);
    swell(body.gain, .09, .18);
    chain(noiseLoop(12, 'pink'), filter('bandpass', 1400, .6), foam, out);
    swell(foam.gain, .09, .12);
  } else if (kind === 'fire') {
    const hearth = level(.42);
    chain(noiseLoop(10, 'brown'), filter('highpass', 45, .7), filter('lowpass', 280, .7), hearth, out);
    swell(hearth.gain, .22, .08);
    chain(loop(10, (L, R, rate, n) => fillCrackles(L, R, rate, n, 65), false),
      filter('highpass', 950, .7), filter('lowpass', 5200, .7), level(.46), out);
  } else if (kind === 'wind') {
    const bandA = filter('bandpass', 360, .95), bodyA = level(.78);
    const bandB = filter('bandpass', 720, .9), bodyB = level(.45);
    chain(noiseLoop(12, 'pink'), bandA, bodyA, out);
    swell(bandA.frequency, .055, 160); swell(bodyA.gain, .08, .24);
    chain(noiseLoop(12, 'pink'), bandB, bodyB, out);
    swell(bandB.frequency, .04, 210); swell(bodyB.gain, .065, .18);
  } else if (kind === 'brown') {
    chain(noiseLoop(10, 'brown'), filter('lowpass', 640, .65), level(.44), out);
    chain(noiseLoop(10, 'pink'), filter('lowpass', 420, .7), level(.18), out);
  } else if (kind === 'stream') {
    const bed = level(.58);
    chain(noiseLoop(10, 'pink'), filter('bandpass', 780, .55), bed, out);
    swell(bed.gain, .16, .08);
    chain(loop(10, (L, R, rate, n) => fillDroplets(L, R, rate, n, 320, 620, 2100, .06, .16, .014, .036, .48), false),
      filter('bandpass', 1350, .6), level(.95), out);
  } else if (kind === 'crickets') {
    chain(noiseLoop(10, 'pink'), filter('lowpass', 460, .7), level(.38), out);
    chain(loop(10, (L, R, rate, n) => fillCrickets(L, R, rate, n), false),
      filter('lowpass', 4600, .7), level(1.05), out);
  }
}
// Le graphe d'une ou deux ambiances superposées, branché sur le garde-fou SOFT_LIMIT. Rien pour « Aucune ».
function buildAmbience(ctx, kind, gain = 1, mixKind = 'none', mixGain = .5) {
  if (!AMBIENCES.includes(kind)) return null;
  const primary = resolveAmbienceKind(kind);
  const secondary = AMBIENCE_MIX.includes(mixKind) && mixKind !== 'none' && mixKind !== primary ? mixKind : 'none';
  if (primary === 'none' && secondary === 'none') return null;
  const master = ctx.createGain(), sources = [];
  master.gain.value = 1;
  if (primary !== 'none') {
    const g1 = ctx.createGain();
    g1.gain.value = gain;
    addAmbienceLayer(ctx, primary, g1, sources);
    g1.connect(master);
  }
  if (secondary !== 'none') {
    const g2 = ctx.createGain();
    g2.gain.value = mixGain * .6;
    addAmbienceLayer(ctx, secondary, g2, sources);
    g2.connect(master);
  }
  for (const src of sources) src.start();
  const limit = ctx.createWaveShaper();
  limit.curve = SOFT_LIMIT;
  master.connect(limit);
  return { output: limit, stop(when) { for (const src of sources) { try { src.stop(when); } catch (e) { /* déjà arrêtée */ } } } };
}
// L'ambiance qui joue : un graphe, son fondu, et son nom.
const Ambience = {
  kind: 'none', graph: null, fade: null, waiting: null, token: 0,
  clearGesture() {
    if (!this.waiting) return;
    const { types, fn } = this.waiting;
    this.waiting = null;
    types.forEach(type => document.removeEventListener(type, fn, true));
  },
  whenRunning(fn) {
    const c = Chime.ctx, token = ++this.token;
    if (!c) return false;
    const go = () => { if (token === this.token && c.state === 'running') { this.clearGesture(); fn(); } };
    if (c.state === 'running') go(); else c.resume().then(go, () => {});
    return true;
  },
  // Démarre l'ambiance choisie (et sa seconde couche éventuelle), en fondu d'entrée de 3 s.
  start(kind = S.settings.ambience) {
    this.stop();
    const mix = S.settings.ambience2 || 'none';
    if (kind === 'none' && mix === 'none') return;
    if (!this.whenRunning(() => { if (this.wanted()) this.play(kind, 3, mix); }) || Chime.ctx.state !== 'running') this.waitForGesture();
  },
  // Une séance tourne ici, avec au moins une ambiance choisie, et rien ne joue encore. Plus après son fondu de fin.
  wanted() {
    return typeof run !== 'undefined' && !!run && !run.ambienceFaded && !this.graph
      && (S.settings.ambience !== 'none' || (S.settings.ambience2 && S.settings.ambience2 !== 'none'));
  },
  waitForGesture() {
    if (this.waiting) return;
    const types = ['pointerdown', 'pointerup', 'click', 'keydown'];
    const resume = () => {
      if (this.wanted()) {
        Chime.unlock(true);
        this.whenRunning(() => { if (this.wanted()) this.play(S.settings.ambience, 1, S.settings.ambience2 || 'none'); });
        if (this.wanted()) return;
      }
      this.clearGesture();
    };
    this.waiting = { types, fn: resume };
    types.forEach(type => document.addEventListener(type, resume, true));
  },
  play(kind, fadeIn, mixKind = S.settings.ambience2 || 'none') {
    const c = Chime.ctx;
    if (!c || c.state !== 'running') return false;
    this.clearGesture();
    let graph;
    try {
      graph = buildAmbience(c, kind, SOUND_GAIN[S.settings.ambienceVolume] || 1, mixKind, SOUND_GAIN[S.settings.ambience2Volume] || .5);
    } catch (e) { graph = null; }
    if (!graph) return false;
    const fade = c.createGain(), t0 = c.currentTime;
    fade.gain.setValueAtTime(.0001, t0);
    fade.gain.exponentialRampToValueAtTime(1, t0 + Math.max(.05, fadeIn));
    graph.output.connect(fade);
    fade.connect(c.destination);
    Object.assign(this, { kind: kind === 'none' ? mixKind : kind, graph, fade });
    return true;
  },
  // S'éteint en douceur en « seconds », puis s'arrête.
  fadeOut(seconds) {
    this.token++;
    this.clearGesture();
    const c = Chime.ctx, graph = this.graph, fade = this.fade;
    if (!graph) return;
    this.graph = null; this.fade = null; this.kind = 'none';
    if (!c || c.state !== 'running') {
      graph.stop();
      try { if (fade && fade.disconnect) fade.disconnect(); } catch (e) { /* contexte fermé */ }
      return;
    }
    const t0 = c.currentTime, dur = Math.max(.05, seconds);
    try {
      const cur = Math.max(.0001, fade.gain.value);
      if (fade.gain.cancelAndHoldAtTime) fade.gain.cancelAndHoldAtTime(t0);
      else { fade.gain.cancelScheduledValues(t0); fade.gain.setValueAtTime(cur, t0); }
      fade.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    } catch (e) { /* contexte fermé */ }
    graph.stop(t0 + dur + .05);
    setTimeout(() => { try { if (fade && fade.disconnect) fade.disconnect(); } catch (e) { /* contexte fermé */ } }, Math.round((dur + .12) * 1000));
  },
  stop() { this.fadeOut(.1); },
  switch(kind, mixKind = S.settings.ambience2 || 'none') {
    this.fadeOut(.3);
    if (kind === 'none' && mixKind === 'none') return;
    this.whenRunning(() => this.play(kind, 1, mixKind));
  },
  // Aperçu dans les réglages, pendant le geste : 3 s, puis un fondu de sortie ; le son est ensuite remis en veille.
  preview(kind, mixKind = S.settings.ambience2 || 'none') {
    Chime.unlock(true);
    this.stop();
    if (kind === 'none' && mixKind === 'none') return;
    this.whenRunning(() => {
      if (!this.play(kind, .3, mixKind)) return;
      const graph = this.graph;
      setTimeout(() => { if (this.graph === graph && !(typeof run !== 'undefined' && run)) this.fadeOut(.8); }, 2500);
      Chime.rest(5000);
    });
  },
  // Niveaux d'une ambiance rendue 4 s hors ligne, au volume donné (normal par défaut) : crête et moyenne quadratique.
  async measure(kind, volume = 'normal') {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, rate = 44100;
    if (!OAC || kind === 'none') return { peak: 0, rms: 0 };
    const off = new OAC(1, rate * 4, rate), graph = buildAmbience(off, kind, SOUND_GAIN[volume] || 1, 'none', 0);
    if (!graph) return { peak: 0, rms: 0 };
    graph.output.connect(off.destination);
    const data = (await off.startRendering()).getChannelData(0);
    let peak = 0, sum = 0;
    for (const v of data) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    return { peak, rms: Math.sqrt(sum / data.length) };
  },
};

const sessionRunning = () => typeof run !== 'undefined' && !!run && !run.ended;
function resumeSound() {
  const c = Chime.ctx;
  if (!c || !sessionRunning() || c.state === 'running') return;
  try { c.resume().catch(armSoundGesture); } catch (e) { /* refusé : le toucher s'en charge */ }
  if (c.state !== 'running') armSoundGesture();
}
let soundGestureArmed = false;
function armSoundGesture() {
  if (soundGestureArmed) return;
  soundGestureArmed = true;
  const types = ['pointerup', 'click', 'keydown'];
  const unlock = () => {
    types.forEach(type => document.removeEventListener(type, unlock, true));
    soundGestureArmed = false;
    if (!sessionRunning()) return;
    Chime.unlock(true);
    if (Ambience.wanted()) Ambience.whenRunning(() => { if (Ambience.wanted()) Ambience.play(S.settings.ambience, 1, S.settings.ambience2 || 'none'); });
  };
  types.forEach(type => document.addEventListener(type, unlock, true));
}

// Bouton de l'écran de la séance : « Ambiance : Pluie » ou « Ambiance : Pluie + Feu de camp ».
function renderAmbienceButton() {
  const btn = $('#ambienceBtn');
  if (!btn) return;
  const a = S.settings.ambience, b = S.settings.ambience2 || 'none';
  const label = a !== 'none' && b !== 'none' && a !== b
    ? t('ambience.buttonMix', { a: t('ambience.' + a), b: t('ambience.' + b) })
    : t('ambience.button', { name: t('ambience.' + (a !== 'none' ? a : b)) });
  btn.lastChild.textContent = frTypo(label);
}
let ambienceSheetOpen = false;
function openAmbienceSheet() {
  openSheet(t('ambience.title'), body => {
    const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': t('ambience.title') });
    const apply = () => {
      commit({ silent: true });
      if (typeof run !== 'undefined' && run) {
        Chime.unlock(true);
        if (S.settings.ambience === 'none' && (!S.settings.ambience2 || S.settings.ambience2 === 'none')) Ambience.stop();
        else Ambience.switch(S.settings.ambience, S.settings.ambience2 || 'none');
      }
      renderAmbienceButton();
    };
    for (const kind of AMBIENCES) chips.append(h('button', { class: 'chip', type: 'button', role: 'radio', 'aria-checked': String(S.settings.ambience === kind), onclick: () => {
      S.settings.ambience = kind;
      $$('.chip', chips).forEach((b, i) => b.setAttribute('aria-checked', String(AMBIENCES[i] === kind)));
      apply();
    } }, t('ambience.' + kind)));
    const mixSel = h('select', { class: 'select', id: 'ambienceMixSel' }, AMBIENCE_MIX.map(k => h('option', { value: k, selected: k === (S.settings.ambience2 || 'none') ? true : null }, t('ambience.' + k))));
    const mixVol = h('select', { class: 'select', id: 'ambienceMixVol' }, Object.keys(SOUND_GAIN).map(v => h('option', { value: v, selected: v === (S.settings.ambience2Volume || 'soft') ? true : null },
      t({ soft: 'settings.volumeSoft', normal: 'settings.volumeNormal', loud: 'settings.volumeLoud' }[v]))));
    const syncMix = () => { mixVol.disabled = mixSel.value === 'none'; };
    mixSel.addEventListener('change', () => { S.settings.ambience2 = mixSel.value; syncMix(); apply(); });
    mixVol.addEventListener('change', () => { S.settings.ambience2Volume = mixVol.value; apply(); });
    syncMix();
    body.append(chips,
      h('div', { class: 'row-2 ambience-mix-row' },
        h('div', { class: 'field' }, h('label', { for: 'ambienceMixSel' }, t('ambience.mixLabel')), mixSel),
        h('div', { class: 'field' }, h('label', { for: 'ambienceMixVol' }, t('ambience.mixVolume')), mixVol)),
      h('p', { class: 'note' }, t('ambience.note')));
  }, { onClose: () => { ambienceSheetOpen = false; } });
  ambienceSheetOpen = true;
}
function closeAmbienceSheet() {
  if (ambienceSheetOpen) closeSheet();
}
