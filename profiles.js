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
  const date = shortMonth()+' '+activeData.dates[selected];
  const hasEvents = station.observed.includes(selected);
  const comparison = hasEvents ? compareProfiles(station, selected) : null;
  const hasPair = paired && comparison;
  $('pair-controls').hidden = !hasPair;
  svg.replaceChildren();
  svg.onclick = null;
  $('hour-tools').hidden = !comparison;
  if (!hasEvents || !comparison) {
    svg.hidden = true;
    svg.removeAttribute('aria-label');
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
  const reference=paired?other:comparison.hours.map(q=>q[1]);
  const referenceLabel=paired?shortMonth()+' '+activeData.dates[match.day]:'Other days’ median';
  const y=value=>133-value/limit*73;
  const coordinates=(h,series)=>[x(h),y(series?reference[h]:values[h])];
  const differences=values.map((v,h)=>Math.abs(v-reference[h]));
  const peakGap=Math.max(...differences);
  const peakHours=Array.from({length:24},(_,h)=>h).filter(h=>differences[h]===peakGap);
  const peakHour=peakHours[0];
  const referenceColor=paired?'#844316':'#516b77';

  text(x(0),20,'Net trips per hour (+ rentals / − returns)');
  for(const tick of [-limit,0,limit]){
    poly([[x(0),y(tick)],[x(23),y(tick)]],{stroke:tick===0?'#526b78':'#dce3e6'});
    text(x(0)-8,y(tick)+5,signed(tick),'end');
  }
  if(!paired){
    const upper=comparison.hours.map((q,h)=>[x(h),y(q[2])]);
    const lower=comparison.hours.map((q,h)=>[x(h),y(q[0])]).reverse();
    add('polygon',{points:upper.concat(lower).map(p=>p.join(',')).join(' '),fill:'#c4d9e2',opacity:.7});
  }
  if(peakGap>0){
    add('rect',{x:x(peakHour)-8,y:52,width:16,height:157,fill:'#f2d57a',opacity:.55});
    const anchor=peakHour<4?'start':peakHour>19?'end':'middle';
    text(x(peakHour),44,'Largest gap  '+time(peakHour)+'  ·  '+short(peakGap),anchor);
  }
  poly(values.map((v,h)=>[x(h),y(v)]),{stroke:'#163e55','stroke-width':3,'data-series':'selected'});
  poly(reference.map((v,h)=>[x(h),y(v)]),{stroke:referenceColor,'stroke-width':2.5,'stroke-dasharray':'7 5','data-series':'reference'});
  if(peakGap>0){
    poly([coordinates(peakHour,0),coordinates(peakHour,1)],{stroke:'#54471f','stroke-width':2});
    for(const series of [0,1]){
      const [cx,cy]=coordinates(peakHour,series);
      add('circle',{cx,cy,r:4,fill:'white',stroke:series?referenceColor:'#163e55','stroke-width':2});
    }
  }
  [0,4,8,12,16,20,23].forEach(h=>text(x(h),236,time(h),'middle'));
  $('profile-key').textContent=paired
    ?'Solid: '+date+' · Dashed: '+referenceLabel+' ('+($('match-kind').value==='near'?'most similar':'most different')+' day, average hourly gap '+match.gap.toFixed(1)+').'
    :'Solid: '+date+' · Dashed: other weekdays’ median · Shaded: middle 50% of '+comparison.count+' other observed days.';
  const tie=peakHours.length>1?' First of '+peakHours.length+' tied hours.':'';
  $('profile-insight').textContent=peakGap===0?'Both lines match at every hour.':
    'Largest gap at '+time(peakHour)+' — '+short(peakGap)+' net trips. '+date+': '+describeBalance(values[peakHour])+'. '+referenceLabel+': '+describeBalance(reference[peakHour])+'.'+tie;
  const picker=$('inspect-hour');
  if(!picker.options.length){
    for(let h=0;h<24;h++)picker.add(new Option(time(h),h));
  }
  picker.value=inspectedHour ?? peakHour;
  const markers=[0,1].map(()=>add('circle',{r:4,fill:'#fff',stroke:'#142f42','stroke-width':2}));
  const inspect=()=>{
    const h=Number(picker.value);
    const gap=Math.abs(values[h]-reference[h]);
    for(const [series,mark] of markers.entries()){
      const [cx,cy]=coordinates(h,series);mark.setAttribute('cx',cx);mark.setAttribute('cy',cy);
    }
    $('hour-detail').textContent=date+' '+signed(values[h])+' · '+referenceLabel+' '+signed(short(reference[h]))+' · Gap '+short(gap)+' net trips.';
  };
  picker.onchange=()=>{
    inspectedHour=Number(picker.value);
    inspect();
    heat(station);
  };
  svg.onclick=e=>{
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const hour=Math.max(0,Math.min(23,Math.round((pt.x-x(0))/(x(1)-x(0)))));
    picker.value=hour;picker.onchange();
  };
  inspect();
  svg.setAttribute('aria-label',$('profile-key').textContent+' '+$('profile-insight').textContent);
}
