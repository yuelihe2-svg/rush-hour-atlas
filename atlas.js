'use strict';
const $ = id => document.getElementById(id);
const days = atlas.dates.length;
const signed = n => (n > 0 ? '+' : '') + n;
const total = a => a.reduce((x,y) => x+y,0);
const stations = atlas.stations.map(([id,name,lat,lon,hours,observed]) => {
  const daily = atlas.dates.map((_,i) => hours.slice(i*24,i*24+24));
  const pairs = daily.map(h => [total(h.slice(7,10)), total(h.slice(16,19))]);
  const mean = [0,1].map(k => total(pairs.map(p => p[k]))/days);
  const flips = pairs.filter(([a,b]) => a*b<0).length;
  return {id,name,lat,lon,daily,observed,mean,flips};
}).sort((a,b) => a.name.localeCompare(b.name));
const select = $('station');
for(const [i,s] of stations.entries()) select.add(new Option(s.name+' · '+s.id,i));
const rank = s => s.flips/days * Math.min(s.mean[0],-s.mean[1]);
select.value = stations.indexOf(stations.reduce((best,s) => rank(s)>rank(best)?s:best));
for(const [i,day] of atlas.dates.entries()) $('day').add(new Option('Sep '+day,i));
$('day').value=atlas.dates.indexOf(2);
  const describeMean = value => {
    if (value === 0) return 'Equal starts and returns';
    const magnitude = Math.abs(value);
    const amount = magnitude < 0.1 ? 'Under 0.1' : magnitude.toFixed(1);
    return amount + (value > 0 ? ' more rentals' : ' more returns');
  };

let highlighted=false;
const everyDay=s=>s.flips===days && s.observed.length===days;
let showValues = false;

function dailyReading(station) {
  const i=Number($('day').value);
  if(!station.observed.includes(i)){
    $('reading').textContent='Sep '+atlas.dates[i]+' · No eligible station events.';
    return;
  }
  const hours=station.daily[i];
  const am=total(hours.slice(7,10));
  const pm=total(hours.slice(16,19));
  const direction=n=>n===0?'balanced':Math.abs(n)+' more '+(n>0?'departures':'arrivals');
  const result=am*pm<0?'Reversal':'No reversal';
  $('reading').textContent='Sep '+atlas.dates[i]+' · Morning: '+direction(am)+' · Evening: '+direction(pm)+' · '+result;
}
function color(value,limit) {
  const end = value<0?[0,100,155]:[188,71,18];
  const t = Math.min(1,Math.abs(value)/limit);
  return 'rgb('+[243,240,233].map((v,i)=>Math.round(v+(end[i]-v)*t)).join(',')+')';
}
function svgEl(tag,attrs,parent) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  parent.append(el);
  return el;
}
const lons = stations.map(s=>s.lon), lats = stations.map(s=>s.lat);
const cityX=(Math.min(...lons)+Math.max(...lons))/2, cityY=(Math.min(...lats)+Math.max(...lats))/2;
const cityScale=Math.min(464/((Math.max(...lons)-Math.min(...lons))*.758),328/(Math.max(...lats)-Math.min(...lats)));
function maps(s) {
  const local=$('extent').selectedIndex===1, scale=local?17500:cityScale;
  const xy=(lon,lat)=>[250+(lon-(local?s.lon:cityX))*scale*.758,180-(lat-(local?s.lat:cityY))*scale];
  const single=$('map-mode').value==='largest';
  $('overview').hidden=!single;
  document.querySelector('.maps').hidden=single;
  const peak=(st,k)=>k===2 ? Number(Math.abs(st.mean[1])>Math.abs(st.mean[0])) : k;
  const strength=st=>Math.max(...st.mean.map(Math.abs));
  const maxGap=Math.max(...stations.map(strength));
  $('map-scale').textContent=single?'Color scale: −'+maxGap.toFixed(1)+' to +'+maxGap.toFixed(1)+'.':'Color scale: −30 to +30; darker shades stop at these limits.';
  {
    const amounts=atlas.peakTotals[s.id].map(n=>n/days);
    $('volume-bars').replaceChildren();
    ['AM departures','AM arrivals','PM departures','PM arrivals'].forEach((label,i)=>{
      const row=document.createElement('div');row.className='vrow';
      const bar=document.createElement('i');bar.style.width=(100*amounts[i]/(Math.max(...amounts)||1))+'%';
      const n=document.createElement('strong');n.textContent=amounts[i].toFixed(1);
      row.append(label,bar,n);$('volume-bars').append(row);
    });
    $('leaders-title').textContent=highlighted?'Largest gaps among the 78':'Largest gaps citywide';
    $('leaders').replaceChildren();
    const leaders=stations.filter(st=>!highlighted||everyDay(st)).sort((a,b)=>strength(b)-strength(a)).slice(0,4);
    for(const st of leaders){
      const k=peak(st,2),btn=document.createElement('button');
      btn.textContent=st.name+' · '+(k?'PM ':'AM ')+describeMean(st.mean[k]);
      btn.onclick=()=>{select.value=stations.indexOf(st);render()};
      $('leaders').append(btn);
    }
  }
  const panels=single?[[2,'strong']]:[[0,'am'],[1,'pm']];
  for(const [k,id] of panels){
    const panel=$(id);
    panel.replaceChildren();
    for(const ring of atlas.land) svgEl('path',{d:'M'+ring.map(p=>xy(...p).map(v=>v.toFixed(1)).join(',')).join('L')+'Z',fill:'#fafbfa',stroke:'#bdcbd1','stroke-width':.7},panel);
    const ordered=stations.map((st,i)=>[st,i]).sort(([a],[b])=>(highlighted && Number(everyDay(a))-Number(everyDay(b))) || Math.abs(a.mean[peak(a,k)])-Math.abs(b.mean[peak(b,k)]));
    for(const [st,i] of ordered){
      const [cx,cy]=xy(st.lon,st.lat);
      if(cx<0||cx>500||cy<0||cy>360) continue;
      const focus=highlighted && everyDay(st);
      const r=local?5:(focus?3.8:2.4);
      const period=peak(st,k);
      const balance=st.mean[period];
      const style={fill:color(balance,single?maxGap:30),stroke:'#475f70','stroke-width':.4,'data-point':st.id,'data-focus':focus,opacity:highlighted && !focus ? 0.13 : 1};
      let point;
      if(balance>0){
        point=svgEl('path',{...style,d:'M'+cx+','+(cy-r)+'l'+r+','+(2*r)+'h'+(-2*r)+'Z'},panel);
      }else if(balance<0){
        point=svgEl('circle',{...style,cx,cy,r},panel);
      }else{
        point=svgEl('rect',{...style,x:cx-r,y:cy-r,width:2*r,height:2*r},panel);
      }
      svgEl('title',{},point).textContent=st.name+' · '+(period?'Evening ':'Morning ')+signed(balance.toFixed(1));
      point.onclick=()=>{select.value=i; render();};
    }
    if(!local){
      for(const [name,lon,lat] of [['Manhattan',-73.977,40.793],['Brooklyn',-73.964,40.658],['Queens',-73.886,40.741],['Bronx',-73.891,40.851]]){
        const [x,y]=xy(lon,lat);
        svgEl('text',{x,y,class:'borough','text-anchor':'middle'},panel).textContent=name;
      }
    }
    const [cx,cy]=xy(s.lon,s.lat);
    svgEl('circle',{cx,cy,r:8,fill:'none',stroke:'#192c40','stroke-width':2,'pointer-events':'none'},panel);
  }
}
function heat(s){
  const selected=Number($('day').value);
  const month=$('heat-span').value==='month';
  const rushOnly=$('heat-hours').value==='rush';
  const week=Math.floor((atlas.dates[selected]-1)/7);
  const allHours=Array.from({length:24},(_,h)=>h);
  const bands=rushOnly?[[7,8,9,16,17,18]]:window.matchMedia('(max-width:560px)').matches
    ?[allHours.slice(0,12),allHours.slice(12)]:[allHours];
  const container=$('heat');
  container.classList.toggle('month',month);
  container.classList.toggle('full-hours',!rushOnly);
  container.replaceChildren();
  for(const visibleHours of bands){
    const table=document.createElement('table');
    table.createCaption().textContent=(bands.length===2?(visibleHours[0]===0?'Midnight–11 am. ':'Noon–11 pm. '):'')+
      'Blue: more returns · Orange: more rentals · Pale: balanced · Gray: no recorded day. Color saturates at ±10 trips per hour.';
    const head=table.createTHead();
    const groups=head.insertRow();
    const spans=[{label:'',count:1}];
    for(const hour of visibleHours){
      const label=hour>=7 && hour<10?'Morning':hour>=16 && hour<19?'Evening':'';
      if(spans.at(-1).label===label) spans.at(-1).count++;
      else spans.push({label,count:1});
    }
    for(const {label,count} of spans){
      const th=document.createElement('th');th.colSpan=count;th.textContent=label;
      if(label)th.className='rush';
      groups.append(th);
    }
    const header=head.insertRow();
    for(const val of ['Sep',...visibleHours]) header.appendChild(document.createElement('th')).textContent=val;
    const body=table.createTBody();
    s.daily.forEach((hours,i)=>{
      if(!month && Math.floor((atlas.dates[i]-1)/7)!==week) return;
      const row=body.insertRow();
      if(i===Number($('day').value)) row.className='chosen';
      row.appendChild(document.createElement('th')).textContent=atlas.dates[i];
      for(const h of visibleHours){
        const n=hours[h];
        const cell=row.insertCell(), active=s.observed.includes(i);
        const label=active?signed(n):'—';
        cell.title='Sep '+atlas.dates[i]+', '+h+':00 · '+label;
        cell.setAttribute('aria-label',cell.title);
        cell.style.background=active?color(n,10):'#cbd1d4';
        // Pick the higher-contrast text color for the actual cell background.
        const rgb=cell.style.backgroundColor.match(/[0-9]+/g).map(v=>Number(v)/255);
        const linear=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
        const luminance=0.2126*linear[0]+0.7152*linear[1]+0.0722*linear[2];
        cell.style.color=luminance>0.179?'black':'white';
        if(showValues) cell.textContent=label;
      }
    });
    container.append(table);
  }
}
for(const id of ['profile-mode','match-kind','angle']){
  $(id).addEventListener('input',()=>profile(stations[Number(select.value)]));
}

function render(){
  const s=stations[Number(select.value)];
  $('name').textContent=s.name;
  $('current-station').textContent=s.name;
  for(const label of document.querySelectorAll('[data-station-name]')) label.textContent=s.name;
  $('selection').textContent='Weekday average · AM '+describeMean(s.mean[0])+' / PM '+describeMean(s.mean[1]);
  const metrics = [
    [describeMean(s.mean[0]), 'Morning average per weekday'],
    [describeMean(s.mean[1]), 'Evening average per weekday'],
    [s.flips+' / '+s.observed.length, 'Observed weekdays with reversal'],
    [Math.round(100*s.flips/s.observed.length)+'%', 'Reversal rate']
  ];
  $('stats').innerHTML=metrics.map(([v,label])=>'<div><b>'+v+'</b><small>'+label+'</small></div>').join('');
  maps(s); heat(s); dailyReading(s); profile(s);
  const near=stations.map((other,i)=>({i,other,d:111.2*Math.hypot(other.lat-s.lat,(other.lon-s.lon)*Math.cos(s.lat*Math.PI/180))})).filter(v=>v.other!==s&&v.d<=1).sort((a,b)=>a.d-b.d).slice(0,5);
  $('near-reference').textContent = s.name+' · Reversed on '+s.flips+' of '+s.observed.length+' observed weekdays.';
  const container=$('near');
  container.replaceChildren();
  if(!near.length){
    container.textContent='No other mapped station within 1 km.';
    return;
  }
  const table=document.createElement('table');
  table.className='neighbors';
  table.createCaption().textContent='AM / PM = average net trips. Positive means more rentals.';
  const head=table.createTHead().insertRow();
  for(const label of ['Station','Distance','AM','PM','Reversal days']){
    const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);
  }
  const body=table.createTBody();
  for(const {i,other,d} of near){
    const row=body.insertRow();
    const btn=document.createElement('button');btn.textContent=other.name;
    btn.onclick=()=>{select.value=i;render();$('near').querySelector('button')?.focus({preventScroll:true});};
    row.insertCell().append(btn);
    for(const value of [Math.round(d*1000)+' m',signed(other.mean[0].toFixed(1)),signed(other.mean[1].toFixed(1)),other.flips+' / '+other.observed.length]){
      row.insertCell().textContent=value;
    }
  }
  container.append(table);
}
$('scope').textContent=atlas.rows.toLocaleString()+' source trips across six NYC files; '+stations.length.toLocaleString()+' mapped station IDs. Each endpoint needs a station ID, name, coordinates and an in-month weekday timestamp. Station positions use the first retained coordinates for each ID.';
for(const button of document.querySelectorAll('[data-case]')){
  button.onclick=()=>{
    select.value=stations.findIndex(s=>s.id===button.dataset.case);
    $('picker').close();
    render();
  };
}
$('day').onchange=()=>{
  $('compare-day').value=$('day').value;
  const station=stations[Number(select.value)];
  heat(station);
  dailyReading(station); profile(station);
};
$('cohort').onclick=()=>{
  highlighted=!highlighted;
  if(highlighted) $('extent').selectedIndex=0;
  $('cohort').setAttribute('aria-pressed',highlighted);
  $('cohort').textContent=highlighted?'Clear highlight':'Highlight 78 stations';
  render();
};
$('query').oninput=()=>{
  const query=$('query').value.trim().toLowerCase();
  const list=$('matches');list.replaceChildren();
  if(!query)return;
  const matches=stations.filter(st=>st.name.toLowerCase().includes(query)||st.id.includes(query)).slice(0,8);
  for(const st of matches){
    const btn=document.createElement('button');btn.textContent=st.name+' · '+st.id;
    btn.onclick=()=>{select.value=stations.indexOf(st);list.replaceChildren();$('query').value='';$('picker').close();render();};
    list.append(btn);
  }
  if(!matches.length)list.textContent='No matching stations.';
};
$('query').onkeydown=e=>{
  if(e.key==='Enter')$('matches').querySelector('button')?.click();
  if(e.key==='Escape'){$('query').value='';$('matches').replaceChildren();}
};
$('map-mode').onchange=render;
select.onchange=()=>{$('picker').close();render()};
$('extent').onchange=render;
$('values').onclick=()=>{showValues=!showValues;$('values').textContent=showValues?'Hide values':'Show values';$('values').setAttribute('aria-pressed',showValues);heat(stations[+select.value]);};
// Both date controls inspect the same station-day, wherever the reader is on the page.
for(const option of $('day').options) $('compare-day').add(new Option(option.text,option.value));
$('compare-day').value=$('day').value;
$('compare-day').onchange=()=>{
  $('day').value=$('compare-day').value;
  $('day').onchange();
};
function openPicker(){
  $('query').value='';
  $('matches').replaceChildren();
  $('picker').showModal();
  $('query').focus();
}
$('choose').onclick=openPicker;
document.querySelector('[data-picker]').onclick=openPicker;
window.matchMedia('(max-width:560px)').addEventListener('change',()=>heat(stations[Number(select.value)]));
$('about-open').onclick=()=>$('about').showModal();
for(const button of document.querySelectorAll('[data-close]')) button.onclick=()=>button.closest('dialog').close();
$('heat-span').value=window.matchMedia('(min-width:900px) and (min-height:740px)').matches?'month':'week';
$('heat-hours').value=window.matchMedia('(max-width:560px)').matches?'rush':'all';
for(const id of ['heat-hours','heat-span']) $(id).onchange=()=>heat(stations[Number(select.value)]);

render();
