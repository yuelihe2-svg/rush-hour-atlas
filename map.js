'use strict';
// North up; approximate local equirectangular projection in CSS pixels per km.
const mapState = {
  mode: 'am',
  filter: 'all',
  radius: false,
  lon: -73.998,
  lat: 40.752,
  scale: 235,
  home: 235,
};
const geoFactor = 111.2,
  geoCos = Math.cos((40.75 * Math.PI) / 180);
const mapPanel = () => [$('strong'), $('pm')];
const mapSize = (el) => [el.clientWidth, el.clientHeight];
const geoPoint = ([lon, lat], w, h) => [
  w / 2 + (lon - mapState.lon) * geoFactor * geoCos * mapState.scale,
  h / 2 - (lat - mapState.lat) * geoFactor * mapState.scale,
];
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.append(e);
  return e;
}
function focusMap(s, radius = false) {
  const [w, h] = mapSize($('strong'));
  Object.assign(mapState, {
    lon: s.lon,
    lat: s.lat,
    radius,
    scale: radius ? Math.min(w, h) * 0.39 : mapState.home,
  });
}
function revealStation(s) {
  mapState.filter = 'all';
  if (highlighted && !everyDay(s)) highlighted = false;
  focusMap(s, mapState.radius);
}
function selectMapMode(mode) {
  mapState.mode = mode;
  $('stage').classList.toggle('paired', mode === 'both');
  $('sheet-b').hidden = mode !== 'both';
  for (const b of document.querySelectorAll('[data-view]'))
    b.setAttribute('aria-pressed', b.dataset.view === mode);
}
function cityExtent() {
  const [w, h] = mapSize($('strong'));
  return Math.min(
    (w - 38) / (geoFactor * geoCos * (mapState.east - mapState.west)),
    (h - 74) / (geoFactor * (mapState.north - mapState.south))
  );
}
function zoomTo(lon, lat, scale) {
  Object.assign(mapState, {
    lon: clamp(lon, -74.26, -73.7),
    lat: clamp(lat, 40.48, 40.93),
    scale: clamp(scale, cityExtent(), 1300),
    radius: false,
  });
  drawMap(current());
}
function citywide() {
  const m = mapState;
  zoomTo((m.west + m.east) / 2, (m.north + m.south) / 2, cityExtent());
}
let geoLayers;
function prepareMap() {
  const tiles = typeof atlasGeo === 'object' ? atlasGeo : { land: atlas.land };
  geoLayers = ['land', 'parks', 'roads', 'major'].map((layer) => [
    layer,
    (tiles[layer] || []).map((line) => {
      const xs = line.map((p) => p[0]),
        ys = line.map((p) => p[1]);
      return {
        line,
        xmin: Math.min(...xs),
        xmax: Math.max(...xs),
        ymin: Math.min(...ys),
        ymax: Math.max(...ys),
      };
    }),
  ]);
}
function baseMap(surface, w, h) {
  const scale = mapState.scale,
    dx = w / 2 / geoFactor / geoCos / scale,
    dy = h / 2 / geoFactor / scale;
  const { lat, lon } = mapState;
  // Outside the clipping extent use a neutral margin, not a false coastline.
  const [left, top] = geoPoint([-74.28, 41.03], w, h);
  const [right, bottom] = geoPoint([-73.64, 40.49], w, h);
  svgEl('rect', { x: left, y: top, width: right - left, height: bottom - top, fill: '#c2dfeb' }, surface);
  for (const [type, lines] of geoLayers) {
    if (scale < 19 && type !== 'land') continue;
    if (type === 'roads' && scale < 65) continue;
    const paths = [];
    for (const l of lines) {
      if (l.xmin > lon + dx || l.ymin > lat + dy || l.xmax < lon - dx || l.ymax < lat - dy) continue;
      paths.push(
        'M' +
          l.line
            .map((pt) => {
              const [x, y] = geoPoint(pt, w, h);
              return x.toFixed(1) + ',' + y.toFixed(1);
            })
            .join('L') +
          (['land', 'parks'].includes(type) ? 'Z' : '')
      );
    }
    if (paths.length) svgEl('path', { d: paths.join(''), class: 'geo-' + type }, surface);
  }
  const places =
    scale > 70
      ? [
          ['HUDSON RIVER', -74.0098, 40.756, -65],
          ['HUDSON YARDS', -74.0028, 40.7543, 0],
          ['CHELSEA', -73.9997, 40.7442, 0],
          ['PENN STATION', -73.9935, 40.7501, 0],
          ['MIDTOWN', -73.984, 40.755, 0],
          ['HELL’S KITCHEN', -73.9926, 40.764, 0],
          ['BRYANT PARK', -73.9836, 40.7536, 0],
          ['CENTRAL PARK', -73.9666, 40.7832, 0],
          ['EAST RIVER', -73.9701, 40.739, -65],
        ]
      : [
          ['MANHATTAN', -73.972, 40.79, 0],
          ['BROOKLYN', -73.95, 40.65, 0],
          ['QUEENS', -73.864, 40.742, 0],
          ['THE BRONX', -73.87, 40.864, 0],
          ['NEW JERSEY', -74.061, 40.745, 0],
        ];
  for (const [name, x0, y0, rot] of places) {
    const [x, y] = geoPoint([x0, y0], w, h);
    if (x < 20 || x > w - 20 || y < 10 || y > h - 10) continue;
    svgEl(
      'text',
      { x, y, transform: 'rotate(' + rot + ' ' + x + ' ' + y + ')', class: 'place' + (rot ? ' water' : '') },
      surface
    ).textContent = name;
  }
}
function mapPeriod(s, k) {
  return k === 2 ? peak(s) : k;
}
function fitsMap(st, k) {
  if (!st.observed.length || (highlighted && !everyDay(st))) return false;
  const v = st.mean[mapPeriod(st, k)];
  return mapState.filter === 'all' || (mapState.filter === 'rentals' ? v > 0 : v < 0);
}
function mapColor(n) {
  if (!n) return '#70807a';
  const dark = n < 0 ? [17, 92, 179] : [196, 65, 11];
  const tint = n < 0 ? [133, 181, 217] : [241, 164, 118];
  const t = Math.min(1, Math.abs(n) / 30);
  return 'rgb(' + tint.map((v, i) => Math.round(v + (dark[i] - v) * t)).join(',') + ')';
}
function showTip(e, txt) {
  const tip = $('tooltip'),
    rect = $('stage').getBoundingClientRect();
  tip.textContent = txt;
  tip.hidden = false;
  tip.style.left = clamp(e.clientX - rect.left + 12, 6, rect.width - tip.offsetWidth - 6) + 'px';
  tip.style.top =
    clamp(e.clientY - rect.top - tip.offsetHeight - 10, 4, rect.height - tip.offsetHeight - 5) + 'px';
}
function marker(parent, x, y, st, k, chosen) {
  const period = mapPeriod(st, k),
    v = st.mean[period];
  const r = chosen ? 11 : mapState.scale < 70 ? 6.4 : 8.2;
  const txt =
    st.name +
    ' · ' +
    (period ? 'PM ' : 'AM ') +
    describeMean(v) +
    ' · ' +
    st.flips +
    '/' +
    st.observed.length +
    ' reversals';
  const g = svgEl(
    'g',
    { transform: `translate(${x},${y})`, 'data-point': st.id, class: 'spot', 'aria-label': txt },
    parent
  );
  svgEl('circle', { r: Math.max(r, 10), fill: 'transparent' }, g);
  if (chosen) svgEl('circle', { r: r + 4, fill: 'white', stroke: '#10372f', 'stroke-width': 2.8 }, g);
  svgEl(
    'circle',
    { r, fill: v ? mapColor(v) : 'white', stroke: v ? 'white' : '#687b75', 'stroke-width': 1.4 },
    g
  );
  if (v)
    svgEl(
      'path',
      {
        d: 'M-3.6 0h7.2' + (v > 0 ? ' M0 -3.6v7.2' : ''),
        stroke: Math.abs(v) < 6 ? '#1a333b' : 'white',
        'stroke-width': 1.8,
      },
      g
    );
  if (k === 2) {
    const pill = svgEl('g', { transform: 'translate(6,-16)' }, g);
    svgEl('rect', { width: 20, height: 12, rx: 3, fill: '#fff', stroke: '#b6c4be' }, pill);
    svgEl('text', { x: 10, y: 9, class: 'peak-tag' }, pill).textContent = period ? 'PM' : 'AM';
  }
  g.onpointermove = (e) => {
    if (!e.buttons && e.pointerType !== 'touch') showTip(e, txt);
  };
  g.onpointerleave = () => ($('tooltip').hidden = true);
  g.onclick = () => chooseStation(st.id, false, true);
}
// Keep individual stations at their coordinates. Tokens with a number represent
// a local group, never a net value. Zoom into a group to recover its members.
function drawPanel(panel, k, s) {
  const [w, h] = mapSize(panel);
  if (!w || !h) return { grouped: 0, count: 0 };
  panel.replaceChildren();
  panel.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const surface = svgEl('g', { class: 'surface' }, panel);
  baseMap(surface, w, h);
  const [cx, cy] = geoPoint([s.lon, s.lat], w, h);
  if (mapState.radius)
    svgEl(
      'circle',
      {
        cx,
        cy,
        r: mapState.scale,
        fill: '#23735e0c',
        stroke: '#245d54',
        'stroke-width': 1.7,
        'stroke-dasharray': '5 4',
      },
      surface
    );
  const visible = [];
  for (const st of stations) {
    if (!fitsMap(st, k)) continue;
    const [x, y] = geoPoint([st.lon, st.lat], w, h);
    if (x >= 0 && y >= 0 && x <= w && y <= h) visible.push({ x, y, st });
  }
  const groups = [];
  const threshold = mapState.scale < 55 ? 39 : k === 2 ? 30 : 17;
  const low = mapState.scale < 115;
  for (const dot of visible) {
    if (dot.st === s && !low) continue;
    const group = groups.find(
      (g) => Math.abs(g.x - dot.x) < threshold && Math.hypot(g.x - dot.x, g.y - dot.y) < threshold
    );
    if (group && mapState.scale < 1250) {
      const n = group.members.length;
      group.x = (group.x * n + dot.x) / (n + 1);
      group.y = (group.y * n + dot.y) / (n + 1);
      group.members.push(dot);
    } else groups.push({ ...dot, members: [dot] });
  }
  let grouped = 0;
  for (const g of groups) {
    if (g.members.length === 1) {
      marker(surface, g.x, g.y, g.st, k, g.st === s);
      continue;
    }
    grouped++;
    const n = g.members.length;
    // Show a count at a member location rather than at a centroid in the river.
    const chosen = g.members.find((item) => item.st === s);
    const nearest =
      chosen ||
      g.members.reduce((a, b) =>
        Math.hypot(a.x - g.x, a.y - g.y) < Math.hypot(b.x - g.x, b.y - g.y) ? a : b
      );
    const el = svgEl(
      'g',
      {
        transform: `translate(${nearest.x},${nearest.y})`,
        class: 'cluster',
        'aria-label': n + ' stations, zoom in',
      },
      surface
    );
    const radius = n >= 100 ? 16 : low ? 12 : 10;
    if (chosen) svgEl('circle', { r: radius + 3, fill: '#fff', stroke: '#14352b', 'stroke-width': 2.5 }, el);
    svgEl('circle', { r: radius, fill: '#f9fff9', stroke: '#516e65', 'stroke-width': 1.4 }, el);
    svgEl('text', { x: 0, y: 3.6 }, el).textContent = n;
    el.onpointermove = (e) => {
      if (!e.buttons)
        showTip(e, n + ' stations' + (chosen ? ' including ' + s.name : '') + ' · Click to zoom in');
    };
    el.onpointerleave = () => ($('tooltip').hidden = true);
    el.onclick = () => zoomTo(nearest.st.lon, nearest.st.lat, mapState.scale * 2.6);
  }
  if (!low && fitsMap(s, k) && cx >= 0 && cy >= 0 && cx < w && cy < h) {
    marker(surface, cx, cy, s, k, true);
    if (w > 235 && !low) {
      const lab = svgEl('g', { class: 'station-tag', 'pointer-events': 'none' }, surface);
      const text = svgEl('text', { x: 0, y: 17 }, lab);
      text.textContent = s.name;
      const width = text.getComputedTextLength() + 22;
      if (width < w - 8) {
        const x = clamp(cx - width / 2, 4, w - 4 - width),
          y = cy > 80 ? cy - 51 : cy + 21;
        lab.setAttribute('transform', `translate(${x},${y})`);
        svgEl('rect', { x: 0, y: 0, width, height: 26, rx: 6, fill: '#102f2b' }, lab);
        text.setAttribute('x', 11);
        lab.append(text);
      } else lab.remove();
    }
  }
  const km =
    [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02].find((n) => n * mapState.scale <= Math.min(w * 0.34, 90)) ||
    0.01;
  const bar = svgEl('g', { transform: `translate(15 ${h - 14})`, class: 'map-distance' }, panel);
  svgEl(
    'path',
    { d: `M0 -4v4h${km * mapState.scale}v-4`, fill: 'none', stroke: '#213e38', 'stroke-width': 1.6 },
    bar
  );
  svgEl('text', { y: -7 }, bar).textContent = km < 1 ? km * 1000 + ' m' : km + ' km';
  return { count: visible.length, grouped };
}
function drawMap(s) {
  const m = mapState,
    mode = m.mode;
  $('tooltip').hidden = true;
  if (m.dataset !== activeData) {
    const coords = stations.filter((o) => o.observed.length);
    const xs = coords.map((a) => a.lon),
      ys = coords.map((a) => a.lat);
    Object.assign(m, {
      dataset: activeData,
      west: Math.min(...xs),
      east: Math.max(...xs),
      south: Math.min(...ys),
      north: Math.max(...ys),
    });
  }
  const k = mode === 'largest' ? 2 : mode === 'pm' ? 1 : 0;
  const info = drawPanel($('strong'), k, s);
  const other = mode === 'both' ? drawPanel($('pm'), 1, s) : null;
  $('radius').setAttribute('aria-pressed', m.radius);
  $('zoom-in').disabled = m.scale >= 1300;
  $('zoom-out').disabled = m.scale <= cityExtent() + 0.001;
  $('map-title').textContent =
    `${shortMonth()} · Weekday mean · ` +
    { am: '07:00–10:00', pm: '16:00–19:00', both: 'AM vs PM', largest: 'Stronger peak per station' }[mode];
  $('strong').setAttribute('aria-label', $('map-title').textContent + ' station map');
  const visible = fitsMap(s, k) || (other && fitsMap(s, 1));
  const [w, h] = mapSize($('strong'));
  const [x, y] = geoPoint([s.lon, s.lat], w, h);
  $('mapped-period').textContent = !s.observed.length
    ? ''
    : !visible
      ? 'Selected station outside the filter. Recenter to restore it.'
      : x < 0 || x > w || y < 0 || y > h
        ? 'Selected station off map. Use Recenter.'
        : mode === 'largest'
          ? `Larger gap here · ${peak(s) ? 'evening' : 'morning'}`
          : other && (!fitsMap(s, k) || !fitsMap(s, 1))
            ? `Visible in the ${fitsMap(s, k) ? 'morning' : 'evening'} only with this filter.`
            : '';
  for (const b of document.querySelectorAll('[data-flow]'))
    b.setAttribute('aria-pressed', b.dataset.flow === m.filter);
  const noun =
    info.grouped || other?.grouped
      ? 'Numbers count stations. Click to zoom in.'
      : 'Select a station to inspect its peaks.';
  const count = other
    ? info.count + ' AM / ' + other.count + ' PM'
    : info.count + ' ' + (info.count === 1 ? 'station' : 'stations');
  const message =
    info.count || other?.count
      ? `${count} in view. ${noun}`
      : 'No matches here. Try Citywide or clear a filter.';
  $('map-help').textContent =
    message +
    (matchMedia('(pointer:coarse)').matches
      ? ' Use two fingers to zoom or pan.'
      : ' Drag to pan · Shift + scroll to zoom.');
}
function enableMapInput(panel) {
  const point = (x, y) => {
    const r = panel.getBoundingClientRect();
    return [x - r.x - r.width / 2, y - r.y - r.height / 2];
  };
  function transform(a, b, factor) {
    const m = mapState,
      scale = clamp(m.scale * factor, cityExtent(), 1300);
    zoomTo(
      m.lon + (a[0] / m.scale - b[0] / scale) / geoFactor / geoCos,
      m.lat - (a[1] / m.scale - b[1] / scale) / geoFactor,
      scale
    );
  }
  panel.addEventListener(
    'wheel',
    (e) => {
      if (!e.shiftKey) return;
      e.preventDefault();
      const at = point(e.clientX, e.clientY);
      transform(
        at,
        at,
        Math.exp(-clamp((e.deltaY || e.deltaX) * (e.deltaMode ? 16 : 1), -400, 400) * 0.002)
      );
    },
    { passive: false }
  );
  let start,
    dragged = false,
    pinch = null;
  panel.onpointerdown = (e) => {
    dragged = false;
    if (e.pointerType !== 'touch' && e.button === 0) start = point(e.clientX, e.clientY);
  };
  panel.onpointermove = (e) => {
    if (!start || e.pointerType === 'touch' || !(e.buttons & 1)) return;
    const now = point(e.clientX, e.clientY);
    if (!dragged && Math.hypot(now[0] - start[0], now[1] - start[1]) < 4) return;
    if (!dragged) {
      dragged = true;
      panel.setPointerCapture(e.pointerId);
    }
    transform(start, now, 1);
    start = now;
  };
  panel.onpointerup = panel.onpointercancel = () => {
    start = null;
  };
  panel.addEventListener(
    'click',
    (e) => {
      if (dragged) {
        e.stopImmediatePropagation();
        dragged = false;
      }
    },
    true
  );
  const pair = ([a, b]) => ({
    mid: point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
    length: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
  });
  panel.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        pinch = pair(e.touches);
      }
    },
    { passive: false }
  );
  panel.addEventListener(
    'touchmove',
    (e) => {
      if (!pinch || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const next = pair(e.touches);
      transform(pinch.mid, next.mid, next.length / pinch.length);
      pinch = next;
      dragged = true;
    },
    { passive: false }
  );
  panel.addEventListener('touchend', () => {
    pinch = null;
  });
  panel.addEventListener('touchcancel', () => {
    pinch = null;
  });
}
function initMap(s) {
  prepareMap();
  mapPanel().forEach(enableMapInput);
  mapState.home = innerWidth < 600 ? 175 : 235;
  focusMap(s);
  for (const b of document.querySelectorAll('[data-view]'))
    b.onclick = () => {
      selectMapMode(b.dataset.view);
      if (mapState.radius) focusMap(current(), true);
      drawMap(current());
    };
  for (const b of document.querySelectorAll('[data-flow]'))
    b.onclick = () => {
      mapState.filter = b.dataset.flow;
      drawMap(current());
    };
  $('center').onclick = () => {
    revealStation(current());
    stationDetail(current());
    drawMap(current());
  };
  $('cohort').onclick = () => {
    highlighted = !highlighted;
    stationDetail(current());
    drawMap(current());
  };
  $('radius').onclick = () => {
    focusMap(current(), !mapState.radius);
    drawMap(current());
  };
  $('reset-zoom').onclick = citywide;
  for (const [id, factor] of [
    ['zoom-in', 1.65],
    ['zoom-out', 1 / 1.65],
  ])
    $(id).onclick = () => zoomTo(mapState.lon, mapState.lat, mapState.scale * factor);
  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (mapState.radius) focusMap(current(), true);
      drawMap(current());
    });
  }).observe($('strong'));
}
