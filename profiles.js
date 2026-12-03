'use strict';

// Linear interpolation of order statistics (including single-day baselines).
function profileQuantile(sorted, fraction) {
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

function compareProfiles(station, selected) {
  const others = station.observed.filter(day => day !== selected);
  if (!others.length) return null;
  const values = station.daily[selected];
  const ranked = others.map(day => ({
    day,
    gap: total(values.map((value, h) => Math.abs(value - station.daily[day][h]))) / 24
  })).sort((a, b) => a.gap - b.gap || a.day - b.day);
  const hours = values.map((_, h) => {
    const sorted = others.map(day => station.daily[day][h]).sort((a, b) => a - b);
    return [.25, .5, .75].map(q => profileQuantile(sorted, q));
  });
  const maxGap = ranked[ranked.length - 1].gap;
  return {hours, nearest: ranked[0], farthest: ranked.find(row => row.gap === maxGap), count: others.length};
}

function profile(station) {
  const svg = $('ridge');
  const selected = Number($('day').value);
  const paired = $('profile-mode').value === 'pair';
  const date = 'Sep ' + atlas.dates[selected];
  const hasEvents = station.observed.includes(selected);
  const comparison = hasEvents ? compareProfiles(station, selected) : null;
  const hasPair = paired && comparison;
  $('pair-controls').hidden = !hasPair;
  svg.replaceChildren();
  svg.onclick = null;
  $('hour-tools').hidden = !comparison;
  if (!hasEvents || !comparison) {
    svg.hidden = true;
    $('profile-key').textContent = hasEvents ? 'Only one weekday has recorded events here. A comparison needs a second observed weekday.' : 'No station events on this date. Choose another weekday to compare profiles.';
    $('profile-insight').textContent = '';
    return;
  }
  svg.hidden = false;
  const values = station.daily[selected];
  const match = $('match-kind').value === 'near' ? comparison.nearest : comparison.farthest;
  const other = station.daily[match.day];
  const maxAbs = Math.max(1,...(paired ? [...values,...other] : [...values,...comparison.hours.flat()]).map(Math.abs));
  const unit = 10 ** Math.floor(Math.log10(maxAbs));
  const limit = Math.ceil(maxAbs / (unit / 2)) * (unit / 2);
  const add = (tag, attrs) => svgEl(tag, attrs, svg);
  const text = (x,y,value,anchor='start') => {
    add('text',{x,y,'text-anchor':anchor}).textContent = value;
  };
  const poly = (pts,style) => add('polyline',{points:pts.map(p=>p.join(',')).join(' '),fill:'none',...style});
  const x = h => 73 + h*26.4;
  const time = h => String(h).padStart(2,'0') + ':00';
  const short = v => String(Number(v.toFixed(1)));
  let coordinates;
  let peakHour;
  if (!paired) {
    const y = value => 126 - value / limit * 85;
    coordinates=(h,lane)=>[x(h),y(lane ? comparison.hours[h][1] : values[h])];
    for (const tick of [-limit,0,limit]) {
      poly([[x(0),y(tick)],[x(23),y(tick)]],{stroke:tick===0?'#647780':'#dce3e6'});
      text(x(0)-8,y(tick)+5,signed(tick),'end');
    }
    const upper = comparison.hours.map((q,h)=>[x(h),y(q[2])]);
    const lower = comparison.hours.map((q,h)=>[x(h),y(q[0])]).reverse();
    add('polygon',{points:upper.concat(lower).map(p=>p.join(',')).join(' '),fill:'#c4d9e2',opacity:.82});
    poly(comparison.hours.map((q,h)=>[x(h),y(q[1])]),{stroke:'#4c6571','stroke-width':2,'stroke-dasharray':'6 4'});
    poly(values.map((v,h)=>[x(h),y(v)]),{stroke:'#19394f','stroke-width':3});
    const deviations = values.map((v,h)=>Math.abs(v-comparison.hours[h][1]));
    const hour = deviations.indexOf(Math.max(...deviations));
    peakHour=hour;
    add('circle',{cx:x(hour),cy:y(values[hour]),r:5,fill:'#fff',stroke:'#19394f','stroke-width':3});
    [0,4,8,12,16,20,23].forEach(h=>text(x(h),237,time(h),'middle'));
    text(x(0),20,'Net trips per hour (+ rentals / − returns)');
    $('profile-key').textContent = 'Solid: '+date+'   ·   Dashed: median   ·   Shaded: middle 50% of '+comparison.count+' other observed weekdays.';
    $('profile-insight').textContent = 'Biggest difference at '+time(hour)+': '+describeBalance(values[hour])+' on '+date+', compared with '+describeBalance(comparison.hours[hour][1])+' at the median.';
  } else {
    // Orthographic view of two separate hour-by-balance planes. The angle changes depth only.
    const differences=values.map((value,h)=>Math.abs(value-other[h]));
    peakHour=differences.indexOf(Math.max(...differences));
    const skew = Number($('angle').value);
    const project = (h,v,lane) => [x(h) + lane*skew, 167 - lane*87 - v/limit*46];
    coordinates=(h,lane)=>project(h,lane?other[h]:values[h],lane);
    for (const [lane,series,day,color] of [[1,other,match.day,'#657986'],[0,values,selected,'#19394f']]) {
      const at = (h,v)=>project(h,v,lane);
      poly([at(0,limit),at(0,-limit)],{stroke:'#a5b6bf'});
      for(const tick of [-limit,0,limit]){
        poly([at(0,tick),at(23,tick)],{stroke:tick===0?'#70828c':'#e1e7e9','stroke-dasharray':tick===0?'5 3':'none'});
      }
      const pts = series.map((v,h)=>at(h,v));
      poly(pts,{stroke:color,'stroke-width':lane?2.5:3.5});
      const [lx,ly]=at(0,0);
      text(lx-5,ly-5,'Sep '+atlas.dates[day],'end');
      for(const h of [0,8,16,23]){
        const [px,py]=at(h,series[h]);add('circle',{cx:px,cy:py,r:2.7,fill:color});
      }
    }
    for(const h of [0,8,16,23]){
      poly([project(h,0,0),project(h,0,1)],{stroke:'#c4d0d6','stroke-dasharray':'2 5'});
      text(x(h),237,time(h),'middle');
    }
    text(73,17,'Each plane: −'+limit+' to +'+limit+' net trips per hour');
    $('profile-key').textContent = 'Front: '+date+' · Back: Sep '+atlas.dates[match.day]+' · Each dashed baseline is zero. Both dates use the same height scale.';
    $('profile-insight').textContent = ($('match-kind').value==='near'?'Closest':'Most different')+' observed weekday: Sep '+atlas.dates[match.day]+'. Mean absolute gap across 24 hours: '+match.gap.toFixed(1)+' net trips per hour.';
  }
  const picker=$('inspect-hour');
  if(!picker.options.length){
    for(let h=0;h<24;h++)picker.add(new Option(time(h),h));
  }
  picker.value=inspectedHour ?? peakHour;
  const markers=[0,1].map(()=>add('circle',{r:4,fill:'#fff',stroke:'#142f42','stroke-width':2}));
  const inspect=()=>{
    const h=Number(picker.value);
    const ref=paired?other[h]:comparison.hours[h][1];
    const gap=Math.abs(values[h]-ref);
    for(const [lane,mark] of markers.entries()){
      const [cx,cy]=coordinates(h,lane);mark.setAttribute('cx',cx);mark.setAttribute('cy',cy);
    }
    const reference=paired?'Sep '+atlas.dates[match.day]:'Other days’ median';
    $('hour-detail').textContent=date+': '+describeBalance(values[h])+' · '+reference+': '+describeBalance(ref)+
      ' · Absolute gap: '+short(gap)+' net trips'+(paired && match.gap>0?' ('+(100*gap/(24*match.gap)).toFixed(1)+'% of total hourly distance).':'.');
  };
  picker.onchange=()=>{
    inspectedHour=Number(picker.value);
    inspect();
    heat(station);
  };
  svg.onclick=e=>{
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let best=Infinity, hour=0;
    for(let h=0;h<24;h++)for(const lane of [0,1]){
      const [cx,cy]=coordinates(h,lane);
      const dist=Math.hypot(cx-pt.x,cy-pt.y);
      if(dist<best){best=dist;hour=h}
    }
    picker.value=hour;picker.onchange();
  };
  inspect();
  svg.setAttribute('aria-label',$('profile-key').textContent+' '+$('profile-insight').textContent);
}
