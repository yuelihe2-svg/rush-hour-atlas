'use strict';

// The grid, its detail, and the profile all share the same weekday index.
function initDays() {
  $('weekdays').innerHTML = `
    <div class="chapter-head">
      <div>
        <p class="eyebrow">02 / Daily patterns</p>
        <h2>Did the flow reverse every day?</h2>
        <p class="sub" id="day-summary"></p>
      </div>
      <button class="primary" id="find-exception" type="button"></button>
    </div>
    <div class="daily-layout">
      <div class="daily-table">
        <div class="daily-toolbar">
          <label>Dates <select id="heat-span">
            <option value="month">Whole month</option>
            <option value="week">Selected week</option>
          </select></label>
          <label>Hours <select id="heat-hours">
            <option value="rush">Rush hours</option>
            <option value="all">All 24 hours</option>
          </select></label>
          <button type="button" id="values" aria-pressed="true">Hide values</button>
        </div>
        <p id="day-compact" aria-hidden="true"></p>
        <div id="heat"></div>
        <div class="daily-key">
          <span class="day-minus">− More returns</span>
          <span class="day-plus">+ More rentals</span>
          <span>Darkest at ±10 trips per hour</span>
          <span>— No observation</span>
        </div>
      </div>
      <div class="daily-notes">
        <label>Weekday <select id="day"></select></label>
        <div id="reading" aria-live="polite">
          <h3 id="day-outcome"></h3>
          <div class="day-balances">
            <div><small>Morning · 07–10</small><strong id="day-am"></strong></div>
            <div><small>Evening · 16–19</small><strong id="day-pm"></strong></div>
          </div>
          <p id="day-why"></p>
          <p id="day-total" class="micro"></p>
        </div>
        <p id="cell-reading" aria-live="polite"></p>
        <a href="#compare" id="day-link"></a>
      </div>
    </div>`;
  $('compare').innerHTML = `
    <div class="chapter-head">
      <div>
        <p class="eyebrow">03 / Hourly detail</p>
        <h2>Which hour stood out?</h2>
        <p id="profile-station" class="sub"></p>
      </div>
      <div class="daily-toolbar">
        <label>Weekday <select id="compare-day"></select></label>
        <label>Compare with <select id="profile-mode">
          <option value="typical">Typical weekday</option>
          <option value="near">Most similar day</option>
          <option value="far">Most different day</option>
        </select></label>
      </div>
    </div>
    <p id="profile-insight" aria-live="polite"></p>
    <div id="hour-chart">
      <div id="profile-key">
        <span id="line-date"></span><span id="line-reference"></span><span id="line-band">Middle 50%</span>
        <span id="line-peak">Largest gap</span>
      </div>
      <svg id="ridge" role="img"></svg>
      <div id="hour-tools">
        <label>Inspect hour <select id="inspect-hour"></select></label>
        <output id="hour-detail" aria-live="polite"></output>
        <button type="button" id="max-hour">Largest gap</button>
      </div>
      <p id="profile-note"></p>
    </div>`;

  for (const id of ['day', 'compare-day']) {
    $(id).onchange = () => setDay(Number($(id).value));
  }
  const selectedStation = () => stations[Number(select.value)];
  for (const id of ['heat-span', 'heat-hours']) {
    $(id).onchange = () => drawDayGrid(selectedStation());
  }
  $('values').onclick = () => {
    const show = $('values').getAttribute('aria-pressed') !== 'true';
    $('values').textContent = show ? 'Hide values' : 'Show values';
    $('values').setAttribute('aria-pressed', String(show));
    drawDayGrid(selectedStation());
  };
  $('profile-mode').onchange = () => {
    inspectedHour = null;
    renderDays(selectedStation());
  };
  // Rebuild the chart labels when the layout crosses the phone breakpoint.
  window.matchMedia('(max-width:620px)').addEventListener('change', () => profile(selectedStation()));

  function inspect(cell, keyboard) {
    if (!cell) return;
    const i = Number(cell.parentElement.dataset.day);
    const h = cell.hasAttribute('data-hour') ? Number(cell.dataset.hour) : null;
    setDay(i, h);
    const focus = $('heat').querySelector('.inspected') || $('heat').querySelector('td[tabindex="0"]');
    focus?.focus({ preventScroll: true });
    if (keyboard) focus?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('heat').onclick = (e) => inspect(e.target.closest('tbody td, tbody th'), false);
  $('heat').onkeydown = (e) => {
    const cell = e.target.closest('td[data-hour]');
    if (!cell) return;
    const row = cell.parentElement;
    const delta = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      Enter: [0, 0],
      ' ': [0, 0],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    const nextRow = row.parentElement.rows[row.sectionRowIndex + delta[0]];
    const cells = (r) => [...r.querySelectorAll('[data-hour]')];
    if (nextRow) inspect(cells(nextRow)[cells(row).indexOf(cell) + delta[1]], true);
  };
}

function dayDate(index) {
  return shortMonth() + ' ' + activeData.dates[index];
}
function daySign(value) {
  return value < 0 ? '−' + Math.abs(value) : (value > 0 ? '+' : '') + value;
}
function dayBalance(net) {
  if (!net) return 'zero net trips';
  const noun = net > 0 ? 'rental' : 'return';
  return Math.abs(net) + ' more ' + noun + (Math.abs(net) === 1 ? '' : 's');
}
function dayHour(h) {
  return String(h).padStart(2, '0') + ':00';
}
function dayTint(cell, value) {
  const target = value < 0 ? [23, 103, 179] : [193, 71, 22];
  const rgb = [242, 243, 238].map((n, k) =>
    Math.round(n + (target[k] - n) * Math.min(1, Math.abs(value) / 10))
  );
  cell.style.background = 'rgb(' + rgb.join(',') + ')';
  const linear = rgb.map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const luma = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  cell.style.color = luma > 0.179 ? '#000' : '#fff';
}

function drawDayGrid(s) {
  const selected = Number($('day').value);
  const rush = $('heat-hours').value === 'rush';
  const month = $('heat-span').value === 'month';
  const show = $('values').getAttribute('aria-pressed') === 'true';
  const hours = rush ? [7, 8, 9, 16, 17, 18] : Array.from({ length: 24 }, (_, h) => h);
  const offset = (new Date(2025, monthNumber - 1, 1).getDay() + 6) % 7;
  const week = (date) => Math.floor((date - 1 + offset) / 7);
  const table = document.createElement('table');
  table.className = (rush ? 'peaks' : 'all-hours') + (month ? '' : ' one-week');
  table.setAttribute(
    'aria-label',
    s.name + ', ' + monthName() + '. Net trips by hour and peak. Use arrow keys to inspect values.'
  );
  const head = table.createTHead();
  const groups = head.insertRow();
  const labels = head.insertRow();
  function column(row, label, span = 1, css = '') {
    const th = document.createElement('th');
    th.scope = span === 1 ? 'col' : 'colgroup';
    th.colSpan = span;
    th.className = css;
    th.textContent = label;
    row.append(th);
  }
  column(groups, '');
  if (!rush) column(groups, 'Night', 7);
  column(groups, 'Morning', 4, 'peak-block');
  if (!rush) column(groups, 'Midday', 6);
  column(groups, 'Evening', 4, 'peak-block');
  if (!rush) column(groups, 'Late', 5);
  column(groups, '');
  column(labels, shortMonth());
  for (const h of hours) {
    column(labels, String(h).padStart(2, '0'));
    if (h === 9 || h === 18) column(labels, 'Net', 1, 'day-net');
  }
  column(labels, 'Reversed?', 1, 'day-reversal');
  labels.lastElementChild.setAttribute('aria-label', 'Reversed?');
  const body = table.createTBody();
  const focusHour = hours.includes(inspectedHour) ? inspectedHour : hours[0];
  s.daily.forEach((values, i) => {
    const date = activeData.dates[i];
    if (!month && week(date) !== week(activeData.dates[selected])) return;
    const recorded = s.observed.includes(i);
    const [am, pm] = s.pairs?.[i] ?? [0, 0];
    const flips = am * pm < 0;
    const row = body.insertRow();
    row.dataset.day = i;
    if (!recorded) row.classList.add('missing');
    else if (!flips) row.classList.add('exception');
    if (i === selected) row.classList.add('chosen');
    const dateCell = document.createElement('th');
    dateCell.scope = 'row';
    dateCell.textContent = date;
    dateCell.title = dayDate(i);
    row.append(dateCell);
    for (const h of hours) {
      const cell = row.insertCell();
      cell.dataset.day = i;
      cell.dataset.hour = h;
      cell.tabIndex = i === selected && h === focusHour ? 0 : -1;
      if (i === selected && h === inspectedHour) cell.classList.add('inspected');
      cell.title =
        dayDate(i) + ' · ' + dayHour(h) + ' · ' + (recorded ? dayBalance(values[h]) : 'No observations');
      cell.setAttribute('aria-label', cell.title);
      if (recorded) dayTint(cell, values[h]);
      if (show || !recorded) cell.textContent = recorded ? daySign(values[h]) : '—';
      if (h === 9 || h === 18) {
        const net = h === 9 ? am : pm;
        const sum = row.insertCell();
        sum.className = 'day-net ' + (!recorded || !net ? '' : net > 0 ? 'day-plus' : 'day-minus');
        sum.textContent = recorded ? daySign(net) : '—';
        sum.title =
          (h === 9 ? 'Morning' : 'Evening') + ' · ' + (recorded ? dayBalance(net) : 'No observations');
      }
    }
    const status = row.insertCell();
    status.className = 'day-status';
    status.textContent = !recorded ? '—' : flips ? 'Yes' : 'No';
    status.title = !recorded ? 'No observations' : flips ? 'Opposite signs' : 'No reversal';
  });
  const scrollLeft = $('heat').scrollLeft;
  $('heat').replaceChildren(table);
  $('heat').scrollLeft = scrollLeft;
}

function renderDays(s) {
  const selected = Number($('day').value);
  const [am, pm] = s.pairs?.[selected] ?? [0, 0];
  const recorded = s.observed.includes(selected);
  const exceptions = s.observed.filter((i) => s.pairs[i][0] * s.pairs[i][1] >= 0).sort((a, b) => a - b);
  const next = exceptions.find((i) => i > selected) ?? exceptions[0];
  const action = $('find-exception');
  action.hidden = !exceptions.length;
  action.onclick = () => {
    if (next !== undefined) setDay(next);
  };
  action.textContent =
    exceptions.length === 1
      ? 'View exception · ' + dayDate(next)
      : 'Next exception · ' + exceptions.length + ' days';
  $('day-summary').textContent =
    s.name +
    ' · ' +
    monthName() +
    ' · ' +
    (s.observed.length
      ? 'Flow reversed on ' + s.flips + ' of ' + s.observed.length + ' observed weekdays.'
      : 'No weekday observations.') +
    (s.observed.length && days > s.observed.length ? ' Missing days excluded.' : '');
  $('day-outcome').textContent = !recorded
    ? 'No observations'
    : am * pm < 0
      ? 'Flow reversed'
      : 'No reversal';
  $('day-compact').textContent =
    dayDate(selected) +
    (recorded ? ' · AM ' + daySign(am) + ' · PM ' + daySign(pm) : '') +
    ' · ' +
    $('day-outcome').textContent;
  for (const [id, n] of [
    ['day-am', am],
    ['day-pm', pm],
  ]) {
    $(id).textContent = recorded ? dayBalance(n) : '—';
    $(id).className = !recorded || !n ? '' : n > 0 ? 'day-plus' : 'day-minus';
  }
  $('day-why').textContent = !recorded
    ? 'Without a recorded trip at this station we cannot assess a reversal.'
    : am * pm < 0
      ? 'The two rush hours have opposite net flows.'
      : am === 0 || pm === 0
        ? 'A peak with zero net trips breaks the reversal streak.'
        : 'Both peaks had more ' + (am < 0 ? 'returns.' : 'rentals.');
  $('day-total').textContent = recorded ? 'Full day · ' + dayBalance(total(s.daily[selected])) + '.' : '';
  $('cell-reading').textContent = !recorded
    ? 'Select a day with recorded activity.'
    : inspectedHour === null
      ? 'Pick a cell to inspect an hour. The Net columns sum the three hours in each peak.'
      : dayDate(selected) +
        ' · ' +
        dayHour(inspectedHour) +
        ' · ' +
        dayBalance(s.daily[selected][inspectedHour]);
  $('day-link').textContent = 'Explore ' + dayDate(selected) + ' by hour ↓';
  $('day-link').hidden = !recorded;
  drawDayGrid(s);
  profile(s);
}
