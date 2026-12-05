/* =========================================================================
   La Gazette de ta ville : journal local poétique, rédigé sur l'appareil.
   ========================================================================= */
function buildGazette(state = S, day = today()) {
  const bornDay = dayOf(state.createdAt || Date.now());
  const weeks = Math.max(1, Math.floor((keyToUTC(day) - keyToUTC(bornDay)) / (7 * 864e5)) + 1);
  const stats = state.stats.effort || state.stats;
  const daily = state.stats.dailyCats || {};
  const gather = span => {
    const from = shiftDay(day, -(span - 1));
    const days = periodDays(from, day);
    const minutes = days.reduce((sum, d) => sum + (stats.days[d] || 0), 0);
    const activeDays = days.filter(d => (stats.days[d] || 0) >= 1).length;
    const byCat = Object.fromEntries(CAT_ORDER.map(c => [c, days.reduce((s, d) => s + (obj(daily[d])[c] || 0), 0)]));
    const cats = CAT_ORDER.filter(c => byCat[c] > 0);
    const topCat = cats.length ? cats.reduce((b, c) => (byCat[c] > byCat[b] ? c : b)) : null;
    const built = state.city.tiles.filter(tl => tl.at > (state.createdAt || 0) + 60000 && tsInPeriod(tl.at, from, day))
      .sort((a, b) => b.at - a.at);
    return { from, to: day, span, minutes, activeDays, topCat, built };
  };
  let period = gather(7);
  if (!period.activeDays && !period.built.length) period = gather(30);
  const rawName = state.personal && state.personal.name;
  const name = rawName && !langs().some(lang => DICT[lang]['city.defaultName'] === rawName) ? rawName : t('city.defaultName');
  const newest = period.built[0] || null;
  const headline = newest
    ? t('gazette.headline.built', { item: itemName(newest.item), city: name })
    : period.topCat
    ? t('gazette.headline.domain', { of: catOf(period.topCat), city: name })
    : period.activeDays > 0
    ? t('gazette.headline.gentle', { city: name })
    : t('gazette.headline.calm', { city: name });

  const stories = [];
  if (period.activeDays > 0) {
    const timeText = typeof fmtEffort === 'function' ? fmtEffort(period.minutes) : fmtMin(Math.floor(period.minutes));
    stories.push({
      tag: t('gazette.tag.life'),
      text: period.topCat
        ? t('gazette.story.practice', { time: timeText, n: period.activeDays, cat: catName(period.topCat) })
        : t('gazette.story.practiceSolo', { time: timeText, n: period.activeDays }),
    });
  }
  if (newest) {
    stories.push({
      tag: t('gazette.tag.town'),
      text: period.built.length > 1
        ? t('gazette.story.builtMany', { item: itemName(newest.item), n: period.built.length, total: state.city.tiles.length })
        : t('gazette.story.builtOne', { item: itemName(newest.item), g: itemGender(newest.item) }),
    });
  } else if (state.city.tiles.length) {
    stories.push({
      tag: t('gazette.tag.town'),
      text: t('gazette.story.townQuiet', { n: state.city.tiles.length, island: t('island.' + ((state.personal && state.personal.island) || 'meadow')) }),
    });
  }
  if (state.companion && (!state.settings || state.settings.companionShown !== false)) {
    const petName = state.companion.name || t('companion.suggest.' + state.companion.species);
    const level = typeof companionLevel === 'function' ? companionLevel(state.companion) : 1;
    stories.push({
      tag: t('gazette.tag.companion'),
      text: state.companion.wear
        ? t('gazette.story.companionWear', { name: petName, level, thing: t('companion.wearThing.' + state.companion.wear) })
        : t('gazette.story.companion', { name: petName, level }),
    });
  }
  const recentVisit = Object.entries(state.visits || {}).sort((a, b) => (b[1].last || '').localeCompare(a[1].last || ''))[0];
  const visitDef = recentVisit && inPeriod(recentVisit[1].last, period.from, day) ? VISITORS.find(v => v.id === recentVisit[0]) : null;
  if (visitDef) {
    stories.push({
      tag: t('gazette.tag.harmony'),
      text: t('gazette.story.visitor', { name: t('visitor.' + visitDef.id + '.name'), n: visitDef.plural ? 2 : 1 }),
    });
  } else if (typeof HARMONY !== 'undefined') {
    const stars = HARMONY.filter(id => state.gifts && state.gifts['star:' + id]).length;
    if (stars > 0) stories.push({ tag: t('gazette.tag.harmony'), text: t('gazette.story.harmony', { n: stars }) });
  }
  const noted = (state.history || []).find(e => e.ok && e.note);
  if (noted) {
    stories.push({
      tag: t('gazette.tag.note'),
      text: t('gazette.story.note', { note: noted.note, name: displayName(noted.name) }),
    });
  }
  return {
    issue: weeks,
    date: dayFmt('long').format(keyToUTC(day)),
    city: name,
    headline,
    stories,
  };
}

function renderGazetteCard() {
  if (!$('#view-journal')) return;
  let card = $('#gazetteCard');
  if (!card) {
    card = h('section', { id: 'gazetteCard', class: 'card feature-card gazette-card', 'aria-labelledby': 'gazetteCardTitle' });
    const anchor = $('#carnetCard') || $('#challengesCard') || $('#goalsCard') || $('#kpis');
    anchor.after(card);
  }
  const g = buildGazette();
  card.replaceChildren(
    h('div', { class: 'feature-between' },
      h('h3', { id: 'gazetteCardTitle' }, t('gazette.title')),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'data-focus-key': 'gazette:open', onclick: openGazetteSheet }, t('gazette.open'))),
    h('p', { class: 'note gazette-issue' }, t('gazette.edition', { n: g.issue, date: g.date })),
    h('p', { class: 'gazette-lead' }, g.headline));
}

function openGazetteSheet() {
  const g = buildGazette();
  openSheet(t('gazette.title'), body => {
    const paper = h('article', { class: 'gazette-paper' },
      h('header', { class: 'gazette-masthead' },
        h('p', { class: 'gazette-kicker' }, t('gazette.edition', { n: g.issue, date: g.date })),
        h('h3', { class: 'gazette-headline' }, g.headline)));
    if (g.stories.length) {
      const list = h('div', { class: 'gazette-stories' });
      for (const s of g.stories) {
        list.append(h('section', { class: 'gazette-story' },
          h('span', { class: 'gazette-tag' }, s.tag),
          h('p', {}, s.text)));
      }
      paper.append(list);
    } else {
      paper.append(h('p', { class: 'note' }, t('gazette.empty')));
    }
    paper.append(h('p', { class: 'note gazette-colophon' }, t('gazette.colophon')));
    body.append(paper, h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: closeSheet }, t('common.close')));
  }, { keep: true });
}
