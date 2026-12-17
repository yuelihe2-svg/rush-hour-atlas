'use strict';
// The explorer has a single monthly data set, station ID and weekday index.
const $ = (id) => document.getElementById(id);
const monthNames =
  'January February March April May June July August September October November December'.split(' ');
let monthNumber = 9,
  activeData = atlas,
  days = atlas.dates.length,
  inspectedHour = null;
const monthName = () => monthNames[monthNumber - 1],
  shortMonth = () => monthName().slice(0, 3);
const monthCache = new Map([[9, atlas]]),
  pendingMonths = new Map();
let requestNumber = 0;
const signed = (n) => (n > 0 ? '+' : '') + n;
const signLabel = (n) => signed(n).replace('-', '−');
const total = (a) => a.reduce((x, y) => x + y, 0);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const select = $('station'),
  current = () => stations[+select.value];
const add = (p, tag, cls = '', text = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  p.append(e);
  return e;
};
const tone = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : 'flat');
const describeMean = (n) =>
  n === 0
    ? 'Balanced'
    : `${Math.abs(n) < 0.1 ? '<0.1' : Math.abs(n).toFixed(1)} more ${n > 0 ? 'rentals' : 'returns'}`;
const meanLabel = (n) =>
  Math.abs(n) > 0 && Math.abs(n) < 0.1 ? (n > 0 ? '+' : '−') + '<0.1' : signLabel(n.toFixed(1));
const everyDay = (s) => s.flips === days && s.observed.length === days;
const strength = (s) => Math.max(...s.mean.map(Math.abs));
const peak = (s) => Number(Math.abs(s.mean[1]) > Math.abs(s.mean[0]));
function buildStations(data) {
  const names = new Map();
  for (const [, name] of data.stations) names.set(name, (names.get(name) || 0) + 1);
  return data.stations
    .map(([id, name, lat, lon, hours, observed]) => {
      const daily = data.dates.map((_, i) => hours.slice(i * 24, i * 24 + 24));
      const pairs = daily.map((h) => [total(h.slice(7, 10)), total(h.slice(16, 19))]);
      const mean = [0, 1].map((k) => total(pairs.map((p) => p[k])) / data.dates.length);
      const flips = pairs.filter(([a, b]) => a * b < 0).length;
      const display = names.get(name) > 1 ? name + ' · ' + id : name;
      return { id, name: display, street: name, lat, lon, daily, observed, pairs, mean, flips };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
let stations = buildStations(activeData),
  trail = [],
  highlighted = false;
const initialID = '6492.08';
function fillStationOptions(id) {
  select.replaceChildren(...stations.map((s, i) => new Option(s.street + ' · ' + s.id, i)));
  select.value = stations.findIndex((s) => s.id === id);
}
function fillDates(date) {
  const d = activeData.dates;
  const i = d.reduce((best, v, k) => (Math.abs(v - date) < Math.abs(d[best] - date) ? k : best), 0);
  for (const id of ['day', 'compare-day', 'story-day']) {
    $(id).replaceChildren(...d.map((n, j) => new Option(`${shortMonth()} ${n}`, j)));
    $(id).value = i;
  }
}
function setDay(index, hour = null) {
  for (const id of ['day', 'compare-day', 'story-day']) $(id).value = index;
  inspectedHour = hour;
  renderHero(current());
  renderDays(current());
}
function renderHero(s) {
  const i = +$('day').value,
    date = shortMonth() + ' ' + activeData.dates[i];
  const target = $('story-chart');
  target.replaceChildren();
  $('offpeak').parentElement.hidden = !s.observed.includes(i);
  if (!s.observed.includes(i)) {
    $('hero-story').textContent =
      `No trips were recorded at this station on ${date}. Choose another weekday or station to compare the two rush hours.`;
    add(target, 'p', 'no-data', 'No observation for this date.');
    return;
  }
  const [am, pm] = s.pairs[i],
    net = total(s.daily[i]);
  $('offpeak').textContent =
    'Morning (' +
    signLabel(am) +
    ') + evening (' +
    signLabel(pm) +
    ') + the other 18 hours (' +
    signLabel(net - am - pm) +
    ') = ' +
    signLabel(net) +
    ' net trips. The three bars use the same scale for this date.';
  const surplus = (n) =>
    n === 0
      ? 'equal rentals and returns'
      : Math.abs(n) + ' more ' + (n > 0 ? 'rental' : 'return') + (Math.abs(n) === 1 ? '' : 's');
  let text = `On ${date}, the station had ${surplus(net)} across the full day. `;
  if (am * pm < 0) text += `The morning saw ${surplus(am)} and the evening saw ${surplus(pm)}.`;
  else if (am === 0 || pm === 0)
    text += 'At least one peak was balanced, so this day does not count as a reversal.';
  else text += `Both peaks had more ${am > 0 ? 'rentals' : 'returns'}, so the direction stayed the same.`;
  $('hero-story').textContent = text;
  const axis = add(target, 'div', 'net-axis');
  add(axis, 'span', '', '');
  add(axis, 'span', 'neg', '← More returns');
  add(axis, 'span', 'pos', 'More rentals →');
  const max = Math.max(Math.abs(net), Math.abs(am), Math.abs(pm), 1);
  for (const [label, when, value] of [
    ['All day', '00–24', net],
    ['Morning', '07–10', am],
    ['Evening', '16–19', pm],
  ]) {
    const row = add(target, 'div', 'net-row');
    const head = add(row, 'div', 'net-label', label);
    add(head, 'small', '', when);
    const plot = add(row, 'div', 'net-plot ' + tone(value));
    const bar = add(plot, 'i');
    bar.style.setProperty('--fraction', Math.abs(value) / max);
    add(bar, 'strong', '', signLabel(value));
    row.setAttribute('aria-label', `${label}, ${surplus(value)}`);
  }
}

function stationDetail(s) {
  $('name').textContent = s.name;
  document.querySelectorAll('[data-station-name]').forEach((el) => (el.textContent = s.name));
  $('current-station').textContent = s.name;
  const seen = s.observed.length;
  $('mean-scope').textContent = seen
    ? `Mean per weekday · ${monthName()} 2025`
    : `No weekday observations in ${monthName()}.`;
  $('stats').replaceChildren();
  $('switch-count').replaceChildren();
  if (seen) {
    for (const k of [0, 1]) {
      const row = add($('stats'), 'div', 'stat');
      const what = add(row, 'span', '', k ? 'Evening' : 'Morning');
      add(what, 'small', '', k ? '16–19' : '07–10');
      add(row, 'strong', tone(s.mean[k]), describeMean(s.mean[k]));
    }
    const area = $('switch-count'),
      headline = add(area, 'div', 'rate');
    add(headline, 'b', '', `${s.flips} / ${seen}`);
    add(headline, 'span', '', 'weekdays reversed');
    const ribbon = add(area, 'div', 'ribbon');
    s.pairs.forEach(([a, b], i) => {
      const label =
        shortMonth() +
        ' ' +
        activeData.dates[i] +
        ' · ' +
        (!s.observed.includes(i) ? 'No observation' : a * b < 0 ? 'Reversal' : 'No reversal');
      const tick = add(ribbon, 'i', !s.observed.includes(i) ? 'unseen' : a * b < 0 ? 'yes' : 'no');
      tick.title = label;
    });
    add(
      area,
      'p',
      'micro',
      `A reversal means more rentals in one peak and more returns in the other.${seen < days ? ` Observed on ${seen} of ${days} weekdays. Means use all ${days}.` : ''}`
    );
  }
  const n = seen - s.flips;
  const toDay = $('inspect');
  toDay.textContent = n
    ? n === 1
      ? 'Find the exception'
      : 'Explore ' + n + ' exceptions'
    : 'Explore weekdays';
  add(toDay, 'span', '', '↓');
  toDay.onclick = () => {
    $('heat-span').value = 'month';
    if (n) setDay(s.pairs.findIndex(([a, b], i) => s.observed.includes(i) && a * b >= 0));
    else renderDays(s);
  };
  const y = yearCheck.months[monthNumber - 1];
  $('month-finding').textContent =
    `${y.every} of ${y.complete.toLocaleString('en-US')} fully observed station IDs reversed every weekday in ${monthName()}.`;
  $('cohort').textContent = highlighted ? 'Show all stations' : `Daily reversals only (${y.every})`;
  $('cohort').setAttribute('aria-pressed', highlighted);
  renderTotals(s);
}
function renderTotals(s) {
  const vols = (activeData.peakTotals[s.id] || []).map((n) => n / days);
  $('volume-bars').replaceChildren();
  if (!vols.length) $('volume-bars').textContent = 'No monthly estimate.';
  vols.forEach((v, i) => {
    const row = add(
      $('volume-bars'),
      'div',
      'vrow',
      ['AM rentals', 'AM returns', 'PM rentals', 'PM returns'][i]
    );
    const rail = add(row, 'span');
    add(rail, 'i', i % 2 ? 'neg' : 'pos').style.width = (100 * v) / (Math.max(...vols) || 1) + '%';
    add(row, 'strong', '', v.toFixed(1));
  });
  $('leaders-title').textContent = highlighted
    ? 'Largest gaps · daily reversals'
    : 'Largest gaps across the network';
  $('leaders').replaceChildren();
  const ranked = stations
    .filter((x) => x.observed.length && (!highlighted || everyDay(x)))
    .sort((a, b) => strength(b) - strength(a))
    .slice(0, 4);
  for (const x of ranked) {
    const k = peak(x),
      b = add($('leaders'), 'button', '', x.name);
    add(b, 'b', tone(x.mean[k]), (k ? 'PM ' : 'AM ') + meanLabel(x.mean[k]));
    b.onclick = () => chooseStation(x.id);
  }
}
function renderNearby(s) {
  const near = stations
    .filter((o) => s !== o && o.observed.length)
    .map((o) => ({
      o,
      d: 111.2 * Math.hypot(o.lat - s.lat, (o.lon - s.lon) * Math.cos((s.lat * Math.PI) / 180)),
    }))
    .filter((r) => r.d <= 1)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  const back = $('back-near');
  back.hidden = !trail.length;
  if (trail.length) back.textContent = '← Back to ' + stations.find((x) => x.id === trail.at(-1)).name;
  $('near').replaceChildren();
  $('id-note').hidden = true;
  const seen = s.observed.length;
  if (!near.length) {
    $('near-reference').textContent = `No other observed station within 1 km of ${s.name}.`;
    return;
  }
  const { o: first, d } = near[0];
  $('near-reference').textContent = seen
    ? `In ${monthName()}, ${s.name} reversed on ${s.flips} of ${seen} weekdays. Just ${Math.round(1000 * d)} m away, ${first.name} reversed on ${first.flips} of ${first.observed.length}. Select a neighbor to explore it.`
    : `No ${monthName()} trips for this station. Showing neighbors of its last observed location.`;
  const hdr = add($('near'), 'div', 'neighbor hdr');
  for (const col of ['Station', 'Distance', 'AM net', 'PM net', 'Reversal days']) add(hdr, 'span', '', col);
  const listed = [s, ...near.map((r) => r.o)];
  const twins = listed.find((a) => listed.some((b) => a !== b && a.street === b.street));
  if (twins) {
    const other = listed.find((b) => twins !== b && twins.street === b.street);
    const distance = Math.round(
      111200 *
        Math.hypot(other.lat - twins.lat, (other.lon - twins.lon) * Math.cos((twins.lat * Math.PI) / 180))
    );
    $('id-note').hidden = false;
    $('id-text').textContent =
      twins.street +
      ' appears under two published IDs, ' +
      twins.id +
      ' and ' +
      other.id +
      '. Their recorded locations are about ' +
      distance +
      ' m apart. The atlas keeps separate records because a shared street name does not establish that they refer to the same physical dock.';
  }
  for (const { o, d } of [{ o: s, d: null }, ...near]) {
    const row = add($('near'), 'div', 'neighbor' + (d === null ? ' here' : ''));
    const name = add(row, d === null ? 'strong' : 'button', '', o.street);
    if (o.name !== o.street) add(name, 'small', 'near-id', ' ID ' + o.id);
    if (d !== null) {
      add(name, 'span', '', ' ↗');
      name.onclick = () => {
        trail.push(s.id);
        chooseStation(o.id, true);
        $('back-near').focus({ preventScroll: true });
      };
    }
    add(row, 'span', 'distance', d === null ? 'Selected' : `${Math.round(1000 * d)} m`);
    for (const [i, v] of o.mean.entries()) {
      const cell = add(row, 'b', tone(v));
      add(cell, 'small', '', i ? 'PM ' : 'AM ');
      cell.append(o.observed.length ? meanLabel(v) : '—');
      cell.title = o.observed.length ? describeMean(v) : 'Missing';
    }
    const score = add(row, 'div', 'near-share');
    const track = add(score, 'span');
    add(track, 'i').style.width = (100 * o.flips) / (o.observed.length || 1) + '%';
    add(score, 'b', '', o.observed.length ? `${o.flips} / ${o.observed.length}` : '—');
  }
}
function render() {
  const s = current();
  stationDetail(s);
  drawMap(s);
  renderHero(s);
  renderDays(s);
  renderNearby(s);
}
function chooseStation(id, keepTrail = false, fromMap = false) {
  const index = stations.findIndex((o) => o.id === id);
  if (index < 0) return;
  if (!keepTrail) trail = [];
  const fromAnnual = $('picker').open && $('year').getBoundingClientRect().top < innerHeight * 0.42;
  select.value = index;
  inspectedHour = null;
  if ($('picker').open) $('picker').close();
  if (!fromMap) revealStation(current());
  else if (mapState.radius) focusMap(current(), true);
  render();
  if (fromAnnual) $('map').scrollIntoView();
}
function openPicker() {
  // A search from the header also works while viewing the annual comparison.
  $('query').value = '';
  $('matches').replaceChildren();
  $('picker').showModal();
  $('query').focus();
}
const clean = (s) => s.toLowerCase().replace(/[^a-z0-9_]/g, '');
$('query').oninput = () => {
  const q = clean($('query').value),
    list = $('matches');
  list.replaceChildren();
  if (!q) return;
  const found = stations.filter((s) => clean(s.name).includes(q) || clean(s.id).includes(q));
  found.sort((a, b) => Number(clean(b.id) === q) - Number(clean(a.id) === q));
  for (const st of found.slice(0, 8)) {
    const b = add(list, 'button', '', st.street);
    add(b, 'small', '', st.id);
    b.onclick = () => chooseStation(st.id);
  }
  if (!list.children.length) add(list, 'p', '', 'No match. Try a shorter street name.');
};
$('query').onkeydown = (e) => {
  if (e.key === 'Enter') $('matches').querySelector('button')?.click();
};
function registerAtlasMonth(month, data) {
  monthCache.set(month, data);
}
function loadMonth(month) {
  if (monthCache.has(month)) return Promise.resolve(monthCache.get(month));
  if (pendingMonths.has(month)) return pendingMonths.get(month);
  const task = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'months/2025-' + String(month).padStart(2, '0') + '.js';
    script.onload = () => {
      script.remove();
      monthCache.has(month) ? resolve(monthCache.get(month)) : reject(new Error('Invalid monthly detail'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Monthly detail unavailable'));
    };
    document.head.append(script);
  }).finally(() => pendingMonths.delete(month));
  pendingMonths.set(month, task);
  return task;
}
function monthlyInfo() {
  $('scope').textContent =
    `${monthName()} archive · ${activeData.rows.toLocaleString('en-US')} trip rows before endpoint filters.`;
  $('examples-title').textContent = monthName() + ' examples · reversal days';
  for (const btn of document.querySelectorAll('[data-case]')) {
    const s = stations.find((x) => x.id === btn.dataset.case);
    btn.disabled = !s?.observed.length;
    btn.textContent = s ? `${s.name} · ${s.flips}/${s.observed.length}` : 'Unavailable this month';
    btn.onclick = () => chooseStation(btn.dataset.case);
  }
  document.dispatchEvent(new CustomEvent('atlas-month', { detail: monthNumber }));
}
async function goMonth(wanted) {
  wanted = Number(wanted);
  const ticket = ++requestNumber;
  $('month-status').textContent = `Loading ${monthNames[wanted - 1]}…`;
  let data;
  try {
    data = await loadMonth(wanted);
  } catch (err) {
    if (ticket === requestNumber) {
      $('month').value = monthNumber;
      $('month-status').textContent =
        `Could not open ${monthNames[wanted - 1]}. Still showing ${monthName()}. Keep the months folder beside index.html.`;
    }
    return false;
  }
  if (ticket !== requestNumber) return false;
  const prev = current(),
    date = activeData.dates[+$('day').value];
  $('month').value = monthNumber = wanted;
  activeData = data;
  days = data.dates.length;
  stations = buildStations(data);
  if (!stations.some((s) => s.id === prev.id)) {
    stations.push({
      ...prev,
      mean: [0, 0],
      flips: 0,
      observed: [],
      daily: data.dates.map(() => Array(24).fill(0)),
      pairs: data.dates.map(() => [0, 0]),
    });
  }
  trail = [];
  inspectedHour = null;
  fillStationOptions(prev.id);
  fillDates(date);
  $('month-status').textContent = '';
  monthlyInfo();
  render();
  if ($('picker').open) $('query').oninput();
  return true;
}
async function goCase(id, m, date, section) {
  if (!(await goMonth(m))) return;
  highlighted = false;
  $('heat-span').value = 'month';
  $('heat-hours').value = 'rush';
  selectMapMode('am');
  chooseStation(id);
  setDay(Math.max(0, activeData.dates.indexOf(date)));
  $(section).scrollIntoView();
}
function init() {
  monthNames.forEach((n, i) => $('month').add(new Option(n, i + 1)));
  $('month').value = 9;
  $('month').onchange = () => goMonth($('month').value);
  $('story-day').onchange = () => setDay(+$('story-day').value);
  $('reset-case').onclick = () => goCase(initialID, 9, 2, 'top');
  $('choose').onclick = openPicker;
  select.onchange = () => chooseStation(current().id);
  for (const b of document.querySelectorAll('[data-picker]')) b.onclick = openPicker;
  $('about-open').onclick = () => $('about').showModal();
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
  $('back-near').onclick = () => {
    const id = trail.pop();
    if (id) chooseStation(id, true);
    (trail.length ? $('back-near') : $('near').querySelector('button'))?.focus({ preventScroll: true });
  };
  $('locate').onclick = () => {
    focusMap(current(), true);
    drawMap(current());
  };
  initDays();
  fillStationOptions(initialID);
  fillDates(2);
  initMap(current());
  monthlyInfo();
  render();
  const links = Array.from(document.querySelectorAll('.mast nav a'));
  function nav() {
    const active = links
      .filter((a) => $(a.hash.slice(1)).getBoundingClientRect().top < innerHeight * 0.36)
      .at(-1);
    for (const a of links) a.classList.toggle('active', a === active);
  }
  addEventListener('scroll', nav, { passive: true });
  nav();
}
init();
