/* Compare monthly cohorts separately from the intersection of all 12 months.
   check_findings.py reproduces both populations from the shipped hourly grids. */
(() => {
  'use strict';
  const root = document.getElementById('year');
  const labels = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const sept = yearCheck.months[8].every;
  const stats = yearFindings;
  const switched = stats.inOut + stats.outIn;
  const fmt = (n) => n.toLocaleString('en-US');
  const pct = (n, d) => ((100 * n) / d).toFixed(1) + '%';
  const el = (id) => document.getElementById(id);
  const direction = (out) =>
    out ? '<span class="yr-out">+ More rentals</span>' : '<span class="yr-in">− More returns</span>';
  const patterns = [
    [stats.outOut, true, true],
    [stats.inIn, false, false],
    [stats.outIn, true, false],
    [stats.inOut, false, true],
  ];
  let current = 9;

  root.innerHTML = `
    <div class="chapter-head">
      <div><p class="eyebrow">05 / THE FULL YEAR</p>
      <h2>Did the pattern last?</h2></div>
      <div class="yr-controls">
        <label>Station group<select id="year-group">
          <option value="matched">September’s ${sept} stations</option>
          <option value="network">Entire network</option>
        </select></label>
        <label>Reversal rule<select id="year-rule">
          <option value="both">Compare both</option>
          <option value="all">Every weekday</option>
          <option value="often">At least 80% of weekdays</option>
        </select></label>
      </div>
    </div>
    <p id="year-explain" class="sub"></p>
    <div class="yr-key">
      <strong>Share of eligible stations</strong>
      <span class="yr-every">Every weekday</span>
      <span class="yr-often">At least 80% of weekdays</span>
      <small>Choose a month to update the atlas.</small>
    </div>
    <div id="annual-bars" role="group" aria-label="Reversals by month. Both rules use a 0 to 100 percent scale."></div>
    <p id="year-current" aria-live="polite"></p>
    <details class="yr-detail">
      <summary>Exact counts and coverage</summary>
      <div id="year-table"></div>
      <p>Weekdays include holidays. A station needs at least one recorded rental or return each weekday that month. A zero in either peak breaks a streak. The 80% rule rounds up to whole days and includes every perfect streak.</p>
    </details>
    <div class="yr-result" aria-live="polite">
      <div><span class="yr-label">All 12 months</span><strong id="yr-share"></strong></div>
      <div><p id="year-result"></p><p id="yr-overlap"></p></div>
    </div>
    <div class="yr-focus">
      <div>
        <p class="eyebrow">SEPTEMBER / DIRECTION CHECK</p>
        <h3>Even a perfect streak can change direction.</h3>
        <p>All ${sept} stations reversed every weekday. At <strong>${switched} of them</strong>, morning flow on Labor Day (Sep 1) ran opposite to every other weekday that month. The records alone cannot explain why.</p>
        <button type="button" id="yr-case"></button>
      </div>
      <table class="yr-pattern">
        <caption>Morning flow at the ${sept} stations <span>Evening flow went the other way.</span></caption>
        <thead><tr><th scope="col">Stations</th><th scope="col">Sep 1</th><th scope="col">Other 21 weekdays</th></tr></thead>
        <tbody>${patterns
          .map(
            ([n, first, rest]) => `
          <tr><th scope="row">${n}</th><td>${direction(first)}</td><td>${direction(rest)}</td></tr>`
          )
          .join('')}
        </tbody>
      </table>
    </div>
    <div class="omission">
      <div class="eyebrow">06 / September sensitivity test</div>
      <h2>What changes if we skip one weekday?</h2>
      <p class="sub">Keep the same 2,029 station IDs. Pick a September date below a bar. The number above it counts extra IDs with a perfect streak over the other 21 weekdays.</p>
      <div id="omit-bars" role="group" aria-label="Extra qualifying station IDs by September date omitted"></div>
      <div id="omit-read" aria-live="polite"><b id="omit-count"></b><span id="omit-text"></span></div>
      <p id="omit-why"></p>
    </div>`;
  // A single omission admits exactly the IDs whose only exception was that date.
  const gains = stats.omitted;
  const top = Math.max(...gains.map((d) => d[1]));
  const runner = [...gains].sort((a, b) => b[1] - a[1])[1];
  function omit(day, n) {
    for (const b of el('omit-bars').children) b.setAttribute('aria-pressed', Number(b.dataset.skip) === day);
    el('omit-count').textContent = sept + ' → ' + (sept + n);
    el('omit-text').textContent =
      'Without Sep ' +
      day +
      (day === 1 ? ' (Labor Day)' : '') +
      ', ' +
      (sept + n) +
      ' of 2,029 IDs reverse on every remaining weekday. ' +
      (n ? n + ' more qualify.' : 'The count stays the same.');
  }
  for (const [day, n] of gains) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.skip = day;
    b.style.setProperty('--h', (100 * n) / top + '%');
    b.setAttribute('aria-label', 'Omit September ' + day + ' · ' + n + ' more IDs');
    b.innerHTML = '<strong>' + n + '</strong><i></i><span>' + day + '</span>';
    b.onclick = () => omit(day, n);
    el('omit-bars').append(b);
  }
  omit(...gains[0]);
  el('omit-why').textContent =
    'Of the ' +
    stats.singleException +
    ' IDs with just one exception, ' +
    top +
    ' (' +
    pct(top, stats.singleException) +
    ') missed Sep 1. The next highest was Sep ' +
    runner[0] +
    ' with ' +
    runner[1] +
    '. These IDs are separate from the 18 that reversed every day but changed direction on Sep 1.';
  el('yr-case').textContent = 'See ' + stats.example.name + ' on Sep 1 →';
  el('yr-case').onclick = () => window.goCase(stats.example.id, 9, 1, 'weekdays');

  function draw() {
    const matched = el('year-group').value === 'matched';
    const rule = el('year-rule').value;
    const showAll = rule !== 'often';
    const showOften = rule !== 'all';
    const rows = yearCheck.months.map((m) => ({
      month: m.month,
      label: labels[m.month - 1],
      days: m.weekdays,
      total: matched ? m.matched : m.complete,
      all: matched ? m.repeated : m.every,
      often: matched ? m.frequentMatched : m.frequent,
    }));
    const row = rows[current - 1];
    const explanation = matched
      ? `Track the ${sept} station IDs that reversed every September weekday. September reaches 100% by definition.`
      : 'Compare all station IDs in the network each month.';
    el('year-explain').textContent = explanation + ' Only stations observed every weekday that month count.';
    root.querySelector('.yr-every').hidden = !showAll;
    root.querySelector('.yr-often').hidden = !showOften;
    root.dataset.rule = rule;

    const readings = (r) =>
      [
        showAll && `${fmt(r.all)} of ${fmt(r.total)} reversed every weekday`,
        showOften &&
          `${fmt(r.often)} of ${fmt(r.total)} reversed on at least ${Math.ceil(r.days * 0.8)} of ${r.days} weekdays`,
      ]
        .filter(Boolean)
        .join('. ') + '.';
    const bar = (n, d, cls) => `<i class="${cls}" style="--rate:${(n / d) * 100}%"></i>`;
    const rate = (n, d, cls) => `<span class="${cls}">${pct(n, d)}</span>`;
    const focusMonth = document.activeElement?.dataset?.yrMonth;
    el('annual-bars').innerHTML =
      `
      <div class="yr-axis" aria-hidden="true">
        <div><span>100%</span><span>50%</span><span>0%</span></div>
        <strong>Month</strong>${showAll ? '<span>Every day</span>' : ''}${showOften ? '<span>≥ 80%</span>' : ''}
      </div>` +
      rows
        .map(
          (r) => `
      <button type="button" class="yr-column" data-yr-month="${r.month}"
        aria-label="${r.label} 2025. ${readings(r)}" title="${r.label} · ${readings(r)}"
        ${r.month === current ? 'aria-current="true"' : ''}>
        <span aria-hidden="true" class="yr-bars">
          ${showAll ? bar(r.all, r.total, 'yr-a') : ''}
          ${showOften ? bar(r.often, r.total, 'yr-b') : ''}
        </span>
        <strong>${r.label}</strong>
        ${showAll ? rate(r.all, r.total, 'yr-all-number') : ''}
        ${showOften ? rate(r.often, r.total, 'yr-often-number') : ''}
      </button>`
        )
        .join('');
    if (focusMonth) root.querySelector(`[data-yr-month="${focusMonth}"]`)?.focus({ preventScroll: true });
    el('year-current').textContent = row.label + ' 2025  ·  ' + readings(row);
    el('year-table').innerHTML = `
      <table><thead><tr><th scope="col">Month</th><th scope="col">Weekdays</th><th scope="col">Eligible stations</th>
        ${showAll ? '<th scope="col">Every day</th>' : ''}
        ${showOften ? '<th scope="col">At least 80%</th>' : ''}
      </tr></thead><tbody>${rows
        .map(
          (r) => `
        <tr${r.month === current ? ' aria-current="true"' : ''}><th scope="row">${r.label}</th>
        <td>${r.days}</td><td>${fmt(r.total)}</td>
        ${showAll ? `<td>${fmt(r.all)} (${pct(r.all, r.total)})</td>` : ''}
        ${showOften ? `<td>${fmt(r.often)} (${pct(r.often, r.total)})</td>` : ''}
        </tr>`
        )
        .join('')}</tbody></table>`;

    const eligible = matched ? stats.coveredSeptember : yearCheck.completeYear;
    const strict = matched ? stats.perfectSeptember : yearCheck.everyYear;
    const frequent = matched ? stats.steadySeptember : yearCheck.frequentEveryMonth;
    const group = matched ? `of September’s ${sept} stations` : 'stations across the network';
    el('yr-share').textContent = fmt(showOften ? frequent : strict) + ' / ' + fmt(eligible);
    const explanationYear = showOften
      ? `${fmt(frequent)} (${pct(frequent, eligible)}) reached 80% in every month.`
      : `${fmt(strict)} reversed every weekday all year.`;
    el('year-result').textContent =
      `${fmt(eligible)} ${group} had records on all ${stats.weekdays} weekdays. ` + explanationYear;
    el('yr-overlap').textContent =
      rule === 'both'
        ? strict
          ? `${strict} reversed every weekday all year.`
          : `No station in this group reversed on all ${stats.weekdays} weekdays.`
        : showOften
          ? 'Each month must clear the threshold separately.'
          : 'One missed reversal breaks a perfect year.';
  }

  el('annual-bars').onclick = (event) => {
    const column = event.target.closest('[data-yr-month]');
    if (column) window.goMonth(Number(column.dataset.yrMonth));
  };
  el('year-group').addEventListener('change', draw);
  el('year-rule').addEventListener('change', draw);
  document.addEventListener('atlas-month', (event) => {
    current = Number(event.detail);
    draw();
  });
  draw();
})();
