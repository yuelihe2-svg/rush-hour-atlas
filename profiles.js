'use strict';

// Linear interpolation of order statistics (including single-day baselines).
function profileQuantile(sorted, fraction) {
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

function compareProfiles(station, selected) {
  const others = station.observed.filter((day) => day !== selected);
  if (!others.length) return null;
  const values = station.daily[selected];
  const ranked = others
    .map((day) => ({
      day,
      gap: total(values.map((value, h) => Math.abs(value - station.daily[day][h]))) / 24,
    }))
    .sort((a, b) => a.gap - b.gap || a.day - b.day);
  const hours = values.map((_, h) => {
    const sorted = others.map((day) => station.daily[day][h]).sort((a, b) => a - b);
    return [0.25, 0.5, 0.75].map((q) => profileQuantile(sorted, q));
  });
  const maxGap = ranked[ranked.length - 1].gap;
  return {
    hours,
    nearest: ranked[0],
    farthest: ranked.find((row) => row.gap === maxGap),
    count: others.length,
  };
}

function profile(station) {
  const selected = Number($('day').value);
  const mode = $('profile-mode').value;
  const paired = mode !== 'typical';
  const date = dayDate(selected);
  const recorded = station.observed.includes(selected);
  const comparison = recorded ? compareProfiles(station, selected) : null;
  const svg = $('ridge');
  svg.replaceChildren();
  $('profile-station').textContent =
    station.name + ' · ' + date + ' · Net trips per hour (+ rentals, − returns)';
  $('hour-chart').hidden = !comparison;
  if (!comparison) {
    $('profile-insight').textContent = recorded
      ? 'Only one weekday has recorded activity here. Comparison requires at least two.'
      : 'Choose a weekday with recorded activity to compare its hourly flow.';
    return;
  }
  const values = station.daily[selected];
  const match = mode === 'near' ? comparison.nearest : comparison.farthest;
  const reference = paired ? station.daily[match.day] : comparison.hours.map((q) => q[1]);
  const referenceLabel = paired ? dayDate(match.day) : 'Median';
  const differences = values.map((v, h) => Math.abs(v - reference[h]));
  const peakGap = Math.max(...differences);
  const peakHour = differences.indexOf(peakGap);
  const ties = differences.filter((gap) => gap === peakGap).length;
  const observed = comparison.count + ' other observed weekday' + (comparison.count === 1 ? '' : 's');
  const gapText = (n) => n + ' net trip' + (n === 1 ? '' : 's');
  const key = paired ? referenceLabel : 'the median of ' + observed;
  const baseline = paired ? referenceLabel + ' had ' : 'The median for ' + observed + ' was ';
  const explanation = peakGap
    ? 'At ' +
      dayHour(peakHour) +
      ', ' +
      date +
      ' had ' +
      dayBalance(values[peakHour]) +
      '. ' +
      baseline +
      dayBalance(reference[peakHour]) +
      '.'
    : date + ' matched ' + key + ' at every hour.';
  $('profile-insight').textContent = explanation;
  $('line-date').textContent = date;
  $('line-reference').textContent = paired ? referenceLabel : 'Other weekdays’ median';
  $('line-band').hidden = paired;
  $('line-peak').hidden = !peakGap;
  $('profile-note').textContent =
    (paired
      ? 'The match uses the average absolute difference across all 24 hours. ' +
        dayDate(match.day) +
        ' differs by ' +
        match.gap.toFixed(1) +
        ' net trips per hour on average.'
      : 'For each hour, the shaded band spans the middle 50% of ' +
        observed +
        ' at this station in ' +
        monthName() +
        '.') + (ties > 1 && peakGap ? ' The earliest of ' + ties + ' tied hours is highlighted.' : '');
  svg.setAttribute(
    'aria-label',
    $('line-date').textContent +
      ' and ' +
      $('line-reference').textContent +
      ', hourly net trips. ' +
      explanation +
      ' Select an hour below to read exact values.'
  );
  const phone = matchMedia('(max-width:620px)').matches;
  const width = phone ? 350 : 930;
  const height = phone ? 227 : 267;
  const left = phone ? 38 : 48;
  const right = width - (phone ? 17 : 25);
  const top = 20;
  const bottom = height - 35;
  svg.setAttribute('viewBox', [0, 0, width, height].join(' '));
  const add = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
    return node;
  };
  const text = (x, y, value, anchor) => {
    add('text', { x, y, 'text-anchor': anchor }).textContent = value;
  };
  const line = (x1, y1, x2, y2, stroke, sw = 1) =>
    add('line', { x1, y1, x2, y2, stroke, 'stroke-width': sw });
  const coords = (pts) => pts.map((p) => p.join(',')).join(' ');
  const step = (right - left) / 23;
  const x = (h) => left + step * h;
  // Both lines always share a symmetric domain with zero at the midpoint.
  const maxAbs = Math.max(
    1,
    ...(paired ? [...values, ...reference] : [...values, ...comparison.hours.flat()]).map(Math.abs)
  );
  const unit = Math.max(1, 10 ** Math.floor(Math.log10(maxAbs)) / 2);
  const limit = Math.ceil(maxAbs / unit) * unit;
  const y = (v) => (bottom + top) / 2 - ((v / limit) * (bottom - top)) / 2;
  if (!paired) {
    const upper = comparison.hours.map((q, h) => [x(h), y(q[2])]);
    const lower = comparison.hours.map((q, h) => [x(h), y(q[0])]).reverse();
    add('polygon', { points: coords(upper.concat(lower)), fill: '#c6e1d9' });
  }
  for (const tick of limit % 2 ? [-limit, 0, limit] : [-limit, -limit / 2, 0, limit / 2, limit]) {
    line(left, y(tick), right, y(tick), tick ? '#dce4df' : '#80968b', tick ? 1 : 1.4);
    text(left - 8, y(tick) + 4, daySign(tick), 'end');
  }
  if (peakGap) {
    add('rect', {
      x: x(peakHour) - step * 0.38,
      y: top,
      width: step * 0.76,
      height: bottom - top,
      fill: '#f4d270',
      opacity: 0.6,
    });
    line(x(peakHour), y(values[peakHour]), x(peakHour), y(reference[peakHour]), '#a4740f', 2);
  }
  for (const [series, stroke, dash] of [
    [values, '#07614f', 'none'],
    [reference, '#526773', '6 5'],
  ]) {
    add('polyline', {
      points: coords(series.map((v, h) => [x(h), y(v)])),
      stroke,
      'stroke-width': (series === values ? 3 : 2) * (phone ? 0.8 : 1),
      'stroke-dasharray': dash,
      fill: 'none',
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    });
  }
  const ticks = phone ? [0, 6, 12, 18, 23] : [0, 3, 6, 9, 12, 15, 18, 21, 23];
  for (const hour of ticks) text(x(hour), bottom + 24, dayHour(hour), 'middle');
  const picker = $('inspect-hour');
  if (!picker.options.length) {
    for (let h = 0; h < 24; h++) picker.add(new Option(dayHour(h), h));
  }
  picker.value = inspectedHour ?? peakHour;
  const bar = line(0, top, 0, bottom, '#445b51');
  bar.setAttribute('stroke-dasharray', '3 4');
  const marks = ['#07614f', '#526773'].map((stroke, i) =>
    add('circle', { r: i ? 3.5 : 5, fill: '#fff', stroke, 'stroke-width': 2 })
  );
  function inspect(hour) {
    bar.setAttribute('x1', x(hour));
    bar.setAttribute('x2', x(hour));
    bar.setAttribute('opacity', hour === peakHour && peakGap ? 0 : 0.7);
    for (const [index, mark] of marks.entries()) {
      mark.setAttribute('cx', x(hour));
      mark.setAttribute('cy', y(index ? reference[hour] : values[hour]));
    }
    $('hour-detail').textContent =
      date +
      '  ' +
      daySign(values[hour]) +
      '   ·   ' +
      referenceLabel +
      '  ' +
      daySign(reference[hour]) +
      '   ·   Gap  ' +
      gapText(differences[hour]);
    $('max-hour').hidden = !peakGap;
    $('max-hour').disabled = hour === peakHour;
  }
  const chooseHour = (hour) => setDay(selected, hour);
  picker.onchange = () => chooseHour(Number(picker.value));
  $('max-hour').onclick = () => chooseHour(peakHour);
  svg.onclick = (e) => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    chooseHour(Math.max(0, Math.min(23, Math.round((pt.x - left) / step))));
  };
  inspect(Number(picker.value));
}
