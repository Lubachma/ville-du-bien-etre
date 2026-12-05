const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { loadApp, plain } = require('./helpers/app.cjs');
const { stateApp } = require('./helpers/state-vm.cjs');
const { fakeContext } = require('./helpers/fake-canvas.cjs');

const BASE_FILES = [
  '00-core.js', '05-i18n.js', '06-lang-fr.js', '07-lang-en.js', '10-state.js', '20-rules.js',
  '21-practices.js', '22-sets.js', '23-achievements.js', '24-ambient.js', '25-challenges.js',
  '26-summaries.js', '27-share.js', '28-harmony.js', '29-companion.js', '43-journal.js', '46-features.js', '59-gazette.js',
];

test('pratiques guidées : toutes les familles, programmes et traductions FR/EN sont cohérents', () => {
  const a = loadApp(BASE_FILES, { expose: ['PRACTICE_FAMILIES', 'GUIDED_PRACTICES', 'practiceStepAt', 't', 'setLang', 'CAT_ORDER', 'BREATH_PATTERNS'] });
  assert.deepEqual(plain(a.PRACTICE_FAMILIES), ['breath', 'meditation', 'relaxation', 'yoga', 'nidra']);
  const ids = Object.keys(a.GUIDED_PRACTICES);
  assert.ok(ids.length >= 12);
  for (const lang of ['fr', 'en']) {
    a.setLang(lang);
    for (const fam of a.PRACTICE_FAMILIES) {
      assert.ok(!a.t('practice.fam.' + fam).startsWith('practice.'), lang + ' ' + fam);
      assert.ok(!a.t('practice.famSub.' + fam).startsWith('practice.'), lang + ' ' + fam);
      assert.ok(!a.t('practice.famIntro.' + fam).startsWith('practice.'), lang + ' ' + fam);
    }
    for (const id of ids) {
      const def = a.GUIDED_PRACTICES[id];
      assert.ok(a.PRACTICE_FAMILIES.includes(def.family), id);
      assert.ok(a.CAT_ORDER.includes(def.cat), id);
      assert.ok(def.mins.includes(def.defMin), id);
      if (def.breathPattern) assert.ok(Object.prototype.hasOwnProperty.call(a.BREATH_PATTERNS, def.breathPattern), id);
      assert.ok(!a.t('practice.prog.' + id).startsWith('practice.'), lang + ' ' + id);
      assert.ok(!a.t('practice.progDesc.' + id).startsWith('practice.'), lang + ' ' + id);
      for (const [stepKey] of def.steps) {
        const title = a.t('practice.step.' + id + '.' + stepKey + '.title');
        const text = a.t('practice.step.' + id + '.' + stepKey + '.text');
        assert.ok(title && !title.startsWith('practice.'), `${lang} ${id}.${stepKey}.title`);
        assert.ok(text && !text.startsWith('practice.'), `${lang} ${id}.${stepKey}.text`);
      }
    }
  }
});

test('pratiques guidées : practiceStepAt répartit exactement les étapes et les poses', () => {
  const a = loadApp(BASE_FILES, { expose: ['practiceStepAt', 'cleanActive'] });
  const nidraStart = plain(a.practiceStepAt('nidra-deep', 0, 15 * 60000));
  assert.equal(nidraStart.index, 0);
  assert.equal(nidraStart.total, 7);
  assert.equal(nidraStart.key, 'settle');
  assert.equal(nidraStart.pose, 'sleep');
  assert.equal(nidraStart.progress, 0);

  const nidraMid = plain(a.practiceStepAt('nidra-deep', 6 * 60000, 15 * 60000));
  assert.equal(nidraMid.key, 'rotation');
  assert.ok(nidraMid.progress > 0 && nidraMid.progress < 1);

  const nidraEnd = plain(a.practiceStepAt('nidra-deep', 20 * 60000, 15 * 60000));
  assert.equal(nidraEnd.index, 6);
  assert.equal(nidraEnd.key, 'return');
  assert.equal(nidraEnd.pose, 'meditate');

  assert.equal(a.practiceStepAt('inconnue', 1000, 60000), null);

  const okActive = a.cleanActive({ id: 'a1', name: 'Yoga', cat: 'corps', min: 10, startedAt: Date.now(), practice: 'yoga-wake', breathPattern: '2-1-6' });
  const badActive = a.cleanActive({ id: 'a2', name: 'Yoga', cat: 'corps', min: 10, startedAt: Date.now(), practice: 'inconnue', breathPattern: '9-9' });
  assert.equal(okActive.practice, 'yoga-wake');
  assert.equal(okActive.breathPattern, '2-1-6');
  assert.equal('practice' in badActive, false);
  assert.equal('breathPattern' in badActive, false);
});

test('état : nouveaux réglages (ambiance 2, cadences, repère sonore, île) validés par normalize', () => {
  const a = loadApp(BASE_FILES, { expose: ['normalize', 'defaultState', 'ISLANDS', 'BREATH_PATTERNS', 'AMBIENCES'] });
  const def = plain(a.defaultState());
  assert.equal(def.settings.ambience2, 'none');
  assert.equal(def.settings.ambience2Volume, 'soft');
  assert.equal(def.settings.breathPattern, '5-5');
  assert.equal(def.settings.breathTone, false);
  assert.equal(def.personal.island, 'meadow');

  const ok = plain(a.normalize({
    settings: { ambience: 'weather', ambience2: 'crickets', ambience2Volume: 'loud', breathPattern: '2-1-6', breathTone: true },
    personal: { name: 'Soleil', island: 'coast' },
  }));
  assert.equal(ok.settings.ambience, 'weather');
  assert.equal(ok.settings.ambience2, 'crickets');
  assert.equal(ok.settings.ambience2Volume, 'loud');
  assert.equal(ok.settings.breathPattern, '2-1-6');
  assert.equal(ok.settings.breathTone, true);
  assert.equal(ok.personal.island, 'coast');

  // Valeurs invalides (y compris weather en 2e couche) ramenées aux valeurs sûres.
  const bad = plain(a.normalize({
    settings: { ambience: 'inconnue', ambience2: 'weather', ambience2Volume: 'boom', breathPattern: '9-9', breathTone: 'yes' },
    personal: { island: 'volcan' },
  }));
  assert.equal(bad.settings.ambience, 'none');
  assert.equal(bad.settings.ambience2, 'none');
  assert.equal(bad.settings.ambience2Volume, 'soft');
  assert.equal(bad.settings.breathPattern, '5-5');
  assert.equal(bad.settings.breathTone, false);
  assert.equal(bad.personal.island, 'meadow');
});

test('lien de ville : compagnon visible et paysage d’île voyagent en aller-retour, sans toucher au format par défaut', () => {
  const a = loadApp(BASE_FILES, {
    expose: ['encodeCity', 'decodeCity'],
    globals: { btoa, atob, crypto: webcrypto, location: { origin: 'https://lubachma.github.io', pathname: '/ville-du-bien-etre/' } },
  });
  const s = a.state;
  s.personal = { name: 'Brise', island: 'coast' };
  s.companion = { species: 'marmotte', name: 'Noisette', since: s.createdAt, minutes: 300, wear: 'lunettes' };
  s.settings.companionShown = true;
  const code = a.encodeCity();
  const decoded = plain(a.decodeCity(code));
  assert.equal(decoded.island, 'coast');
  assert.deepEqual(decoded.companion, { species: 'marmotte', wear: 'lunettes' });

  // Compagnon masqué : pas partagé dans le lien, mais le paysage reste.
  s.settings.companionShown = false;
  const hiddenDecoded = plain(a.decodeCity(a.encodeCity()));
  assert.equal(hiddenDecoded.island, 'coast');
  assert.equal('companion' in hiddenDecoded, false);

  // Île alpine sans compagnon : seul le paysage voyage.
  s.companion = null;
  s.personal.island = 'alpine';
  const alpineDecoded = plain(a.decodeCity(a.encodeCity()));
  assert.equal(alpineDecoded.island, 'alpine');
  assert.equal('companion' in alpineDecoded, false);
});

test('souvenir de séance : setSessionNote et fusion entre onglets', () => {
  const a = loadApp(BASE_FILES, { expose: ['setSessionNote', 'merge3', 'normalize'] });
  const now = Date.now();
  a.state.history = [
    { id: 'ok1', name: 'Lecture', cat: 'esprit', min: 15, ok: true, reward: 15e6, at: now, day: '2026-10-18', source: 'direct', mode: 'focus', elapsedSec: 900, routineRunId: '', routineStep: 0, returnPct: 0 },
    { id: 'ko1', name: 'Sport', cat: 'corps', min: 15, ok: false, reward: 0, at: now - 1000, day: '2026-10-18', source: 'direct', mode: 'focus', elapsedSec: 120, routineRunId: '', routineStep: 0, returnPct: 0 },
  ];
  assert.equal(a.setSessionNote('ok1', '  Très bon moment au soleil\u0007  '), true);
  assert.equal(a.state.history[0].note, 'Très bon moment au soleil');
  assert.equal(a.setSessionNote('ok1', 'a'.repeat(120)), true);
  assert.equal(a.state.history[0].note.length, 80);
  assert.equal(a.setSessionNote('ok1', '   '), true);
  assert.equal('note' in a.state.history[0], false);
  assert.equal(a.setSessionNote('ko1', 'Refusé'), false);
  assert.equal(a.setSessionNote('inconnu', 'Refusé'), false);

  // Fusion 3-way : note posée sur un onglet, humeur sur l'autre.
  const base = plain(a.normalize(a.state));
  const loc = structuredClone(base), rem = structuredClone(base);
  loc.history[0].note = 'Calme total';
  rem.history[0].mood = 5;
  const merged = plain(a.merge3(base, loc, rem));
  assert.equal(merged.history[0].note, 'Calme total');
  assert.equal(merged.history[0].mood, 5);

  // Nouvelle séance absente de B : une note posée sur R n'est pas effacée par L qui n'a pas de note.
  const base2 = structuredClone(base);
  base2.history = [];
  const loc2 = structuredClone(base), rem2 = structuredClone(base);
  rem2.history[0].note = 'Souvenir distant';
  const merged2 = plain(a.merge3(base2, loc2, rem2));
  assert.equal(merged2.history[0].note, 'Souvenir distant');
});

test('La Gazette de ta ville : éditions complètes en français et en anglais, sans textes cassés', () => {
  const a = loadApp(BASE_FILES, { expose: ['buildGazette', 'setLang'] });
  const s = a.state, now = Date.parse('2026-10-18T12:00:00Z');
  s.createdAt = now - 14 * 864e5;
  s.personal = { name: 'Clairière', island: 'clouds' };
  s.companion = { species: 'ourson', name: 'Caramel', since: s.createdAt, minutes: 240, wear: 'echarpe' };
  s.settings.companionShown = true;
  s.stats.days['2026-10-18'] = 25;
  s.stats.dailyCats['2026-10-18'] = { calme: 25 };
  s.stats.effort.days['2026-10-18'] = 25;
  s.stats.effort.dailyCats['2026-10-18'] = { calme: 25 };
  s.city.tiles.push({ id: 'b1', item: 'cerisier', x: 1, y: 1, at: now - 3600000, paid: 5e6 });
  s.visits = { chat: { first: now - 3600000, count: 1, last: '2026-10-18' } };
  s.history = [{ id: 'h1', name: 'Respiration', cat: 'calme', min: 10, ok: true, reward: 10e6, at: now - 1800000, day: '2026-10-18', source: 'direct', mode: 'focus', elapsedSec: 600, routineRunId: '', routineStep: 0, returnPct: 0, note: 'Un vrai bol d’air' }];

  for (const lang of ['fr', 'en']) {
    a.setLang(lang);
    const g = plain(a.buildGazette(s, '2026-10-18'));
    assert.equal(g.issue, 3);
    assert.ok(g.headline.includes('Clairière'), lang + ': ' + g.headline);
    assert.equal(g.stories.length, 5, lang);
    for (const st of g.stories) {
      assert.ok(st.tag && !st.tag.startsWith('gazette.'), lang);
      assert.ok(st.text && !st.text.includes('{'), lang + ': ' + st.text);
    }
    assert.ok(g.stories.some(st => st.text.includes('Un vrai bol d’air')), lang);
    assert.ok(g.stories.some(st => st.text.includes('Caramel') && st.text.includes('5')), lang);
  }
  // Sans visiteur récent mais avec étoiles d'harmonie, la Gazette mentionne les étoiles + accord féminin sur Bibliothèque.
  s.visits = {};
  s.gifts = { 'star:verdure': now, 'star:lumieres': now };
  s.city.tiles = [{ id: 'b2', item: 'bibliotheque', x: 1, y: 1, at: now - 3600000, paid: 5e6 }];
  a.setLang('fr');
  const gFr = plain(a.buildGazette(s, '2026-10-18'));
  assert.ok(gFr.stories.some(st => st.text.includes('inaugurée')), gFr.stories.map(x => x.text).join(' | '));
  assert.ok(gFr.stories.some(st => st.text.includes('2') && st.text.includes('harmonie')), gFr.stories.map(x => x.text).join(' | '));
});

test('timelapse : groupe les tuiles de départ puis déroule chaque construction par ordre chronologique', () => {
  const a = loadApp(BASE_FILES, { expose: ['timelapseSteps'] });
  const s = a.state, t0 = s.createdAt;
  s.city.tiles = [
    { id: 's1', item: 'maison', x: 3, y: 3, at: t0, paid: 0 },
    { id: 's2', item: 'arbre', x: 2, y: 3, at: t0 + 500, paid: 0 },
    { id: 'n2', item: 'cerisier', x: 1, y: 1, at: t0 + 500000, paid: 5e6 },
    { id: 'n1', item: 'banc', x: 4, y: 4, at: t0 + 120000, paid: 2e6 },
  ];
  const steps = plain(a.timelapseSteps(s));
  assert.equal(steps.length, 3);
  assert.equal(steps[0].tiles.length, 2);
  assert.equal(steps[0].added, null);
  assert.equal(steps[1].added.id, 'n1');
  assert.equal(steps[1].tiles.length, 3);
  assert.equal(steps[2].added.id, 'n2');
  assert.equal(steps[2].tiles.length, 4);
});

test('audio enrichi : Chime (fin, pose, jouets, repères) et Ambience (7 textures, météo, 2 couches) sans erreur', () => {
  const AUDIO_FILES = ['00-core.js', '05-i18n.js', '06-lang-fr.js', '07-lang-en.js', '10-state.js', '20-rules.js', '24-ambient.js', '50-session.js', '51-ambience.js'];
  const fullAudio = () => {
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
    const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), pan: param(), type: 'sine', threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), start() {}, stop() {} });
    return {
      currentTime: 0, sampleRate: 22050, state: 'running', destination: {}, resume: () => Promise.resolve(),
      createOscillator: node, createGain: node, createBiquadFilter: node, createStereoPanner: node, createDynamicsCompressor: node,
      createWaveShaper: () => ({ curve: null, oversample: 'none', connect() {}, disconnect() {} }),
      createConvolver: () => ({ buffer: null, connect() {}, disconnect() {} }),
      createBuffer: (ch, len) => {
        const data = Array.from({ length: ch }, () => new Float32Array(len));
        return { numberOfChannels: ch, length: len, getChannelData: i => data[i] };
      },
      createBufferSource: () => ({ buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, stop() {} }),
    };
  };
  const a = loadApp(AUDIO_FILES, { expose: ['Chime', 'buildAmbience', 'resolveAmbienceKind', 'AMBIENCES', 'AMBIENCE_MIX'], globals: { document: { addEventListener() {}, removeEventListener() {}, querySelector: () => null, visibilityState: 'visible' } } });
  a.Chime.ctx = fullAudio();
  a.Chime.rest = () => {};
  a.state.settings.sound = true;
  a.state.settings.vibrate = false;

  const expRamps = [];
  let oscCount = 0;
  const spyAudio = () => {
    const base = fullAudio();
    const origOsc = base.createOscillator;
    base.createOscillator = () => { oscCount++; return origOsc(); };
    const origGain = base.createGain;
    base.createGain = () => {
      const g = origGain();
      g.gain.exponentialRampToValueAtTime = v => { expRamps.push(v); };
      return g;
    };
    const origFilter = base.createBiquadFilter;
    base.createBiquadFilter = () => {
      const f = origFilter();
      f.frequency.exponentialRampToValueAtTime = v => { expRamps.push(v); };
      return f;
    };
    return base;
  };
  a.Chime.ctx = spyAudio();
  a.state.settings.soundType = 'chime';
  a.state.settings.soundVolume = 'soft';
  a.Chime.sound();
  assert.ok(Math.max(...expRamps) < 1, 'le filtre ne doit pas polluer les rampes de volume : ' + Math.max(...expRamps));

  // Le repère sonore joue pendant une pratique même si le son de fin est coupé.
  oscCount = 0;
  a.state.settings.sound = false;
  a.state.settings.breathTone = true;
  a.Chime.cue('step');
  assert.ok(oscCount > 0, 'Chime.cue doit jouer quand breathTone est actif même sans son de fin');
  a.state.settings.sound = true;
  a.Chime.ctx = fullAudio();

  for (const kind of ['pet', 'water', 'clock', 'star', 'leaf', 'tap']) a.Chime.toy(kind);
  for (const phase of ['in', 'in2', 'hold', 'out', 'rest', 'step']) a.Chime.cue(phase, true);
  a.Chime.place('build');
  a.Chime.place('move');

  const ctx = fullAudio();
  assert.equal(a.buildAmbience(ctx, 'none', 1, 'none', 0), null);
  for (const kind of a.AMBIENCES) {
    if (kind === 'none') continue;
    const g = a.buildAmbience(ctx, kind, 1, 'none', 0);
    assert.ok(g && g.output && typeof g.stop === 'function', kind);
    g.stop();
  }
  const mixed = a.buildAmbience(ctx, 'rain', 1, 'fire', .45);
  assert.ok(mixed && mixed.output);
  mixed.stop();
  const onlySecond = a.buildAmbience(ctx, 'none', 1, 'crickets', .5);
  assert.ok(onlySecond && onlySecond.output);
  onlySecond.stop();

  // Météo de la ville : résout vers une vraie texture connue.
  assert.ok(a.AMBIENCE_MIX.includes(a.resolveAmbienceKind('weather')));
});

test('compagnon en respiration guidée : peint les 3 espèces et toutes les phases sans erreur', () => {
  const PAINT_FILES = ['00-core.js', '05-i18n.js', '06-lang-fr.js', '07-lang-en.js', '10-state.js', '29-companion.js', '30-paint.js', '34-paint-life.js', '36-paint-companion.js'];
  const a = loadApp(PAINT_FILES, { expose: ['drawCompanion', 'makePainter', 'COMPANION_SPECIES'] });
  const ctx = fakeContext();
  const g = a.makePainter(ctx, 80, 56, 56, { esprit: '#3b74b8', corps: '#3e8a62', calme: '#6d6ab8', foyer: '#c57c3b', crea: '#c0557d', prestige: '#b89436', decor: '#6b9460', accent: '#2e6f4e', danger: '#b4452e' });
  for (const species of a.COMPANION_SPECIES) {
    for (const phase of ['in', 'hold', 'out', 'rest']) {
      a.drawCompanion(g, 56, 78, { species, wear: 'echarpe', pose: 'meditate', scale: 1.5, breath: { phase, p: .5, level: phase === 'out' ? .4 : .8 } }, 1.2);
    }
    a.drawCompanion(g, 56, 78, { species, wear: '', pose: 'meditate', scale: 1.5 }, 0);
  }
  assert.ok(ctx.points.length > 0);
  assert.ok(ctx.points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
});
