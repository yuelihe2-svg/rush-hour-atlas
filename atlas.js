'use strict';
const $ = id => document.getElementById(id);
const monthNames = Array.from({length:12}, (_,i) => new Date(2025,i,1).toLocaleString('en-US',{month:'long'}));
let monthNumber = 9, activeData = atlas, days = activeData.dates.length;
const monthName = () => monthNames[monthNumber-1];
const shortMonth = () => monthName().slice(0,3);
const monthCache = new Map([[9, atlas]]), pendingMonths = new Map();
let requestNumber = 0;
for(const [i,name] of monthNames.entries()) $('month').add(new Option(name,i+1));
$('month').value='9';
const signed = n => (n > 0 ? '+' : '') + n;
const total = a => a.reduce((x,y) => x+y,0);
function buildStations(data){ return data.stations.map(([id,name,lat,lon,hours,observed]) => {
  const daily = data.dates.map((_,i) => hours.slice(i*24,i*24+24));
  const pairs = daily.map(h => [total(h.slice(7,10)), total(h.slice(16,19))]);
  const mean = [0,1].map(k => total(pairs.map(p => p[k]))/days);
  const flips = pairs.filter(([a,b]) => a*b<0).length;
  return {id,name,lat,lon,daily,observed,mean,flips};
}).sort((a,b) => a.name.localeCompare(b.name));
}
let stations = buildStations(activeData);
const select = $('station');
function fillStationOptions(id){
  const options = document.createDocumentFragment();
  for(const [i,s] of stations.entries()) options.append(new Option(s.name+' · '+s.id,i));
  select.replaceChildren(options);
  select.value=stations.findIndex(s=>s.id===id);
}
function fillDates(dayNumber){
  const dates=activeData.dates;
  const dayIndex=dates.reduce((best,d,i)=>Math.abs(d-dayNumber)<Math.abs(dates[best]-dayNumber)?i:best,0);
  for(const id of ['day','compare-day']){
    const picker=$(id);
    picker.replaceChildren(...dates.map((day,i)=>new Option(shortMonth()+' '+day,i)));
    picker.value=dayIndex;
  }
}
fillStationOptions('6756.01');
fillDates(2);
function describeBalance(value, average=false) {
  if(value===0) return 'equal rentals and returns';
  const magnitude=Math.abs(value);
  const amount=average ? (magnitude<0.1?'under 0.1':magnitude.toFixed(1)) : String(magnitude);
  return amount+(value>0?' more rental':' more return')+(Number(amount)===1?'':'s');
}
const describeMean=value=>describeBalance(value,true);
let inspectedHour=null;
let neighborTrail=[];
let neighborCenter=null;

let highlighted=false;
const everyDay=s=>s.flips===days && s.observed.length===days;
let showValues = false;

function dailyReading(station) {
  const i=Number($('day').value);
  if(!station.observed.includes(i)){
    $('reading').textContent=shortMonth()+' '+activeData.dates[i]+' · No rentals or returns recorded.';
    return;
  }
  const hours=station.daily[i];
  const am=total(hours.slice(7,10));
  const pm=total(hours.slice(16,19));
  const result=am*pm<0?'Flow switched':'No switch';
  $('reading').textContent=shortMonth()+' '+activeData.dates[i]+' · Morning: '+describeBalance(am)+' · Evening: '+describeBalance(pm)+' · '+result;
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
const cityCamera={lon:cityX,lat:cityY,scale:cityScale};
const radiusScale=111.2*147;
const maxScale=Math.max(radiusScale*2,cityScale*32);
const minLon=Math.min(...lons),maxLon=Math.max(...lons),minLat=Math.min(...lats),maxLat=Math.max(...lats);
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
const example=stations.find(s=>s.id==="6756.01");
const midtownCamera={lon:example.lon,lat:example.lat,scale:cityScale*7};
let camera={...midtownCamera}, paintedCamera={...midtownCamera};
let radiusView=false, mappedStation=null, settleTimer=0, previewFrame=0;

let flowFilter='all';
function includesFlow(balance){
  return flowFilter==='all' || (flowFilter==='rentals' ? balance>0 : balance<0);
}
function isCitywide(){
  return camera.scale===cityScale && camera.lon===cityX && camera.lat===cityY;
}
function resetCamera(){
  radiusView=false;
  camera={...cityCamera};
}
function zoomControls(){
  $('radius').setAttribute('aria-pressed',String(radiusView));
  $('reset-zoom').disabled=isCitywide() && !radiusView;
  $('zoom-out').disabled=camera.scale<=cityScale;
  $('zoom-in').disabled=camera.scale>=maxScale;
}

function drawDistance(group){
  const pixelsPerKm=camera.scale*.758/(111.2*Math.cos(camera.lat*Math.PI/180));
  const distance=[10,5,2,1,.5,.2,.1,.05].find(km=>km*pixelsPerKm<=83) ?? .05;
  const length=distance*pixelsPerKm;
  group.replaceChildren();
  svgEl('rect',{x:6,y:335,width:Math.max(54,length+12),height:23,rx:3,fill:'white',opacity:.94},group);
  svgEl('path',{d:'M12 348v5h'+length+'v-5',stroke:'#17374b','stroke-width':1.6,fill:'none'},group);
  svgEl('text',{x:12,y:346,class:'scale-distance'},group).textContent=distance>=1?distance+' km':distance*1000+' m';
}

function maps(s){
  clearTimeout(settleTimer);
  cancelAnimationFrame(previewFrame);
  previewFrame=0;
  if(mappedStation!==s.id && !isCitywide()){
    camera.lon=s.lon;
    camera.lat=s.lat;
  }
  mappedStation=s.id;
  paintedCamera={...camera};
  const scale=camera.scale, local=scale>cityScale*1.2;
  const xy=(lon,lat)=>[250+(lon-camera.lon)*scale*.758,180-(lat-camera.lat)*scale];
  zoomControls();
  const single=$('map-mode').value==='largest';
  $('overview').hidden=!single;
  document.querySelector('.maps').hidden=single;
  const peak=(st,k)=>k===2 ? Number(Math.abs(st.mean[1])>Math.abs(st.mean[0])) : k;
  const selectedPeriod=peak(s,2);
  const shown=includesFlow(s.mean[selectedPeriod]);
  if(single){
    const period=selectedPeriod?'evening':'morning';
    $('mapped-period').textContent=shown?'Mapped: '+period+'.':'The '+period+' mark is hidden by your filter.';
  }else{
    const matching=['morning','evening'].filter((_,k)=>includesFlow(s.mean[k]));
    $('mapped-period').textContent=flowFilter==='all'?'':matching.length?'Visible in: '+matching.join(' and ')+'.':'This station is hidden by your filter.';
  }
  if(!s.observed.length) $('mapped-period').textContent='';
  const strength=st=>Math.max(...st.mean.map(Math.abs));
  const maxGap=Math.max(...stations.map(strength));
  $('map-scale').textContent=single?'Darker = larger gap, up to '+maxGap.toFixed(1)+' trips.':'Darker = larger gap, up to 30 trips.';
  {
    const amounts=(activeData.peakTotals[s.id] || []).map(n=>n/days);
    $('volume-bars').replaceChildren();
    if(!amounts.length) $('volume-bars').textContent='No recorded weekday trips.';
    ['AM rentals','AM returns','PM rentals','PM returns'].slice(0,amounts.length).forEach((label,i)=>{
      const row=document.createElement('div');row.className='vrow';
      const bar=document.createElement('i');bar.style.width=(100*amounts[i]/(Math.max(...amounts)||1))+'%';
      const n=document.createElement('strong');n.textContent=amounts[i].toFixed(1);
      row.append(label,bar,n);$('volume-bars').append(row);
    });
    $('leaders-title').textContent=highlighted?'Largest gaps among highlighted stations':'Largest gaps citywide';
    $('leaders').replaceChildren();
    const leaders=stations.filter(st=>st.observed.length && (!highlighted||everyDay(st))).sort((a,b)=>strength(b)-strength(a)).slice(0,4);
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
    const layer=svgEl('g',{class:'geo-layer'},panel);
    for(const ring of atlas.land) svgEl('path',{d:'M'+ring.map(p=>xy(...p).map(v=>v.toFixed(1)).join(',')).join('L')+'Z',fill:'#fafbfa',stroke:'#bdcbd1','stroke-width':.7},layer);
    const [cx,cy]=xy(s.lon,s.lat);
    const pixelsPerKm=scale*.758/(111.2*Math.cos(s.lat*Math.PI/180));
    if(radiusView){
      // Match the local straight-line distance calculation in the nearby table.
      svgEl('ellipse',{cx,cy,rx:pixelsPerKm,ry:scale/111.2,fill:'none',stroke:'#384f60','stroke-width':1.8,'stroke-dasharray':'6 4','pointer-events':'none'},layer);
    }
    const ordered=stations.map((st,i)=>[st,i]).sort(([a],[b])=>(highlighted && Number(everyDay(a))-Number(everyDay(b))) || Math.abs(a.mean[peak(a,k)])-Math.abs(b.mean[peak(b,k)]));
    for(const [st,i] of ordered){
      if(!st.observed.length) continue;
      const [cx,cy]=xy(st.lon,st.lat);

      const focus=highlighted && everyDay(st);
      const r=local?5:(focus?3.8:2.4);
      const period=peak(st,k);
      const balance=st.mean[period];
      if(!includesFlow(balance)) continue;
      const style={fill:color(balance,single?maxGap:30),stroke:focus?'#213f50':'#475f70','stroke-width':focus ? 0.9 : 0.4,'data-point':st.id,'data-focus':focus,opacity:highlighted && !focus ? 0.13 : 1};
      let point;
      if(balance>0){
        point=svgEl('path',{...style,d:'M'+cx+','+(cy-r)+'l'+r+','+(2*r)+'h'+(-2*r)+'Z'},layer);
      }else if(balance<0){
        point=svgEl('circle',{...style,cx,cy,r},layer);
      }else{
        point=svgEl('rect',{...style,x:cx-r,y:cy-r,width:2*r,height:2*r},layer);
      }
      svgEl('title',{},point).textContent=st.name+' · '+(period?'Evening: ':'Morning: ')+describeMean(balance);
      point.onclick=()=>{select.value=i; if(!radiusView) mappedStation=st.id; render();};
    }
    if(!local){
      for(const [name,lon,lat] of [['Manhattan',-73.977,40.793],['Brooklyn',-73.964,40.658],['Queens',-73.886,40.741],['Bronx',-73.891,40.851]]){
        const [x,y]=xy(lon,lat);
        svgEl('text',{x,y,class:'borough','text-anchor':'middle'},layer).textContent=name;
      }
    }
    // A fixed-size locator marks one station. Only the dashed boundary encodes a radius.
    const overlay=svgEl('g',{'pointer-events':'none',class:'map-annotation'},layer);
    if(s.observed.length && includesFlow(s.mean[peak(s,k)])){
      svgEl('circle',{cx,cy,r:8,fill:'none',stroke:'#172e40','stroke-width':2},overlay);
      const label=svgEl('text',{class:'station-label'},overlay);
      label.textContent=s.name;
      const w=Math.min(470,Math.ceil(label.getComputedTextLength())+12);
      const x=cx>=0 && cx<=500 ? Math.max(4,Math.min(cx+17,496-w)) : cx+17, y=cy>42?cy-30:cy+20;
      svgEl('path',{d:'M'+cx+' '+(cy+(cy>42?-8:8))+' L'+(x+5)+' '+(y+8),fill:'none',stroke:'#172e40','stroke-width':1.5},overlay);
      svgEl('rect',{x,y,width:w,height:18,rx:3,fill:'#fff',stroke:'#526b79'},overlay);
      label.setAttribute('x',x+6);label.setAttribute('y',y+13);
      overlay.append(label);
    }
    if(radiusView){
      const caption=svgEl('text',{x:cx,y:cy-scale/111.2-5,'text-anchor':'middle',class:'radius-label'},overlay);
      caption.textContent='1 km radius';
    }
    drawDistance(svgEl('g',{class:'map-annotation scale-overlay','pointer-events':'none'},panel));
  }
}
// Keep the geographic point under the old anchor under the new one.
// Coordinates are in the shared 500 × 360 map, including on a resized SVG.
function moveCamera(from,to,factor){
  const scale=clamp(camera.scale*factor,cityScale,maxScale);
  const lon=camera.lon+(from.x-250)/(camera.scale*.758)-(to.x-250)/(scale*.758);
  const lat=camera.lat-(from.y-180)/camera.scale+(to.y-180)/scale;
  camera={scale,lon:clamp(lon,minLon,maxLon),lat:clamp(lat,minLat,maxLat)};
  clearTimeout(settleTimer);
  if(!previewFrame) previewFrame=requestAnimationFrame(previewCamera);
}

// Transform the existing geography during the gesture. Repaint once at rest
// so station symbols, labels and line widths return to their reading sizes.
function previewCamera(){
  previewFrame=0;
  const ratio=camera.scale/paintedCamera.scale;
  const dx=250*(1-ratio)+(paintedCamera.lon-camera.lon)*camera.scale*.758;
  const dy=180*(1-ratio)+(camera.lat-paintedCamera.lat)*camera.scale;
  for(const layer of document.querySelectorAll('.geo-layer')){
    const panel=layer.ownerSVGElement;
    if(!panel.getClientRects().length) continue;
    layer.setAttribute('transform','matrix('+[ratio,0,0,ratio,dx,dy].join(' ')+')');
    drawDistance(panel.querySelector('.scale-overlay'));
  }
  zoomControls();
}
function finishCamera(){
  clearTimeout(settleTimer);
  settleTimer=setTimeout(()=>maps(stations[Number(select.value)]),140);
}
function enableMapGestures(panel){
  const position=(x,y)=>new DOMPoint(x,y).matrixTransform(panel.getScreenCTM().inverse());
  let mouse=null,dragging=false,pinch=null,ignoreClick=false;
  panel.addEventListener('wheel',event=>{
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?panel.clientHeight:1;
    const factor=Math.exp(-clamp(event.deltaY*unit,-400,400)*.0025);
    const anchor=position(event.clientX,event.clientY);
    moveCamera(anchor,anchor,factor);
    finishCamera();
  },{passive:false});
  panel.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch' || event.button!==0) return;
    mouse={x:event.clientX,y:event.clientY,id:event.pointerId};
    dragging=false;
    ignoreClick=false;
  });
  panel.addEventListener('pointermove',event=>{
    if(!mouse || mouse.id!==event.pointerId) return;
    if(!(event.buttons&1)){endDrag();return;}
    if(!dragging && Math.hypot(event.clientX-mouse.x,event.clientY-mouse.y)<4) return;
    if(!dragging){
      panel.setPointerCapture(event.pointerId);
      panel.classList.add('dragging');
      dragging=true;
      ignoreClick=true;
    }
    moveCamera(position(mouse.x,mouse.y),position(event.clientX,event.clientY),1);
    mouse.x=event.clientX;
    mouse.y=event.clientY;
  });
  function endDrag(){
    mouse=null;
    if(!dragging) return;
    dragging=false;
    panel.classList.remove('dragging');
    finishCamera();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    panel.addEventListener(type,event=>{if(mouse?.id===event.pointerId) endDrag();});
  }
  panel.addEventListener('click',event=>{
    if(ignoreClick){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  const touchPair=touches=>{
    const [a,b]=touches;
    return {mid:position((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2),
      distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
  };
  panel.addEventListener('touchstart',event=>{
    if(event.touches.length===1){ignoreClick=false;return;}
    if(event.touches.length===2){
      if(event.cancelable) event.preventDefault();
      pinch=touchPair(event.touches);
      ignoreClick=true;
    }
  },{passive:false});
  panel.addEventListener('touchmove',event=>{
    if(!pinch || event.touches.length!==2) return;
    if(event.cancelable) event.preventDefault();
    const next=touchPair(event.touches);
    moveCamera(pinch.mid,next.mid,next.distance/pinch.distance);
    pinch=next;
  },{passive:false});
  for(const type of ['touchend','touchcancel']){
    panel.addEventListener(type,event=>{
      if(!pinch) return;
      pinch=event.touches.length===2?touchPair(event.touches):null;
      if(!pinch) finishCamera();
    });
  }
}
for(const id of ['strong','am','pm']) enableMapGestures($(id));

function heat(s){
  const selected=Number($('day').value);
  $('cell-reading').textContent=inspectedHour===null ? 'Select a square to read that hour. Each row is one weekday.' : shortMonth()+' '+activeData.dates[selected]+' at '+String(inspectedHour).padStart(2,'0')+':00 · '+(s.observed.includes(selected)?describeBalance(s.daily[selected][inspectedHour]):'no recorded station activity that day')+'.';
  const month=$('heat-span').value==='month';
  const rushOnly=$('heat-hours').value==='rush';
  const firstDayOffset=(new Date(2025,monthNumber-1,1).getDay()+6)%7;
  const weekOf=d=>Math.floor((d-1+firstDayOffset)/7);
  const week=weekOf(activeData.dates[selected]);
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
      'Blue: more returns · Orange: more rentals · Pale: near zero · Gray: day missing. Darkest shades: 10+ net trips.';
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
    for(const val of [shortMonth(),...visibleHours]) header.appendChild(document.createElement('th')).textContent=val;
    const body=table.createTBody();
    s.daily.forEach((hours,i)=>{
      if(!month && weekOf(activeData.dates[i])!==week) return;
      const row=body.insertRow();
      if(i===Number($('day').value)) row.className='chosen';
      row.appendChild(document.createElement('th')).textContent=activeData.dates[i];
      for(const h of visibleHours){
        const n=hours[h];
        const cell=row.insertCell(), active=s.observed.includes(i);
        const label=active?signed(n):'—';
        cell.dataset.day=i;
        cell.dataset.hour=h;
        const focusHour=inspectedHour!==null && visibleHours.includes(inspectedHour)?inspectedHour:visibleHours[0];
        cell.tabIndex=i===selected && h===focusHour?0:-1;
        if(i===selected && h===inspectedHour) cell.classList.add('inspected');
        cell.title=shortMonth()+' '+activeData.dates[i]+', '+h+':00 · '+(active?describeBalance(n):'no recorded station activity that day');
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
for(const id of ['profile-mode','match-kind']){
  $(id).addEventListener('input',()=>profile(stations[Number(select.value)]));
}

function render(){
  const s=stations[Number(select.value)];
  $('name').textContent=s.name;
  $('current-station').textContent=s.name;
  for(const label of document.querySelectorAll('[data-station-name]')) label.textContent=s.name;
  if(neighborCenter!==s.id) neighborTrail=[];
  neighborCenter=s.id;
  $('back-near').hidden=!neighborTrail.length;
  if(neighborTrail.length) $('back-near').textContent='← Back to '+stations[neighborTrail.at(-1)].name;
  $('selection').textContent='Weekday average · AM '+describeMean(s.mean[0])+' / PM '+describeMean(s.mean[1]);
  if(highlighted) $('selection').textContent+=everyDay(s)?' · Highlighted.':' · Outside this month’s highlighted group.';
  const coverage=s.observed.length;
  const absent='No weekday trips recorded for this station in '+monthName()+'.';
  $('station-finding').textContent=coverage?s.name+' switched direction on '+s.flips+' of '+coverage+' observed '+monthName()+' weekdays.':absent;
  if(!coverage) $('selection').textContent=absent;
  else $('selection').textContent=monthName()+' · '+$('selection').textContent;
  const metrics = [
    [describeMean(s.mean[0]), 'Morning average per weekday'],
    [describeMean(s.mean[1]), 'Evening average per weekday'],
    [s.flips+' of '+s.observed.length+' days', 'Morning and evening switched direction']
  ];
  $('stats').innerHTML=metrics.map(([v,label])=>'<div><b>'+v+'</b><small>'+label+'</small></div>').join('');
  if(!coverage) $('stats').textContent='0 of '+days+' weekdays observed. Monthly averages unavailable.';
  maps(s); heat(s); dailyReading(s); profile(s);
  if(!coverage) $('mapped-period').textContent='';
  const near=stations.map((other,i)=>({i,other,d:111.2*Math.hypot(other.lat-s.lat,(other.lon-s.lon)*Math.cos(s.lat*Math.PI/180))})).filter(v=>v.other.observed.length && v.other!==s&&v.d<=1).sort((a,b)=>a.d-b.d).slice(0,5);
  $('near-reference').textContent = s.name+' · Reversed on '+s.flips+' of '+s.observed.length+' observed weekdays.';
  if(!coverage) $('near-reference').textContent='Neighbors around the last observed location of '+s.name+'.';
  const container=$('near');
  container.replaceChildren();
  if(!near.length){
    container.textContent='No other mapped station within 1 km.';
    return;
  }
  const table=document.createElement('table');
  table.className='neighbors';
  table.createCaption().textContent='Weekday averages: + more rentals, − more returns.';
  const head=table.createTHead().insertRow();
  for(const label of ['Station','Distance','AM','PM','Reversal days']){
    const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);
  }
  const body=table.createTBody();
  for(const {i,other,d} of near){
    const row=body.insertRow();
    const btn=document.createElement('button');btn.textContent=other.name;
    btn.onclick=()=>{
      neighborTrail.push(Number(select.value));
      neighborCenter=other.id;
      select.value=i;
      render();
      $('back-near').focus({preventScroll:true});
    };
    row.insertCell().append(btn);
    for(const value of [Math.round(d*1000)+' m',signed(other.mean[0].toFixed(1)),signed(other.mean[1].toFixed(1)),other.flips+' / '+other.observed.length]){
      row.insertCell().textContent=value;
    }
  }
  container.append(table);
}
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
$('midtown').onclick=()=>{
  select.value=stations.findIndex(st=>st.id===example.id); highlighted=false; radiusView=false; flowFilter='all';
  for(const btn of document.querySelectorAll('[data-flow]')) btn.setAttribute('aria-pressed',String(btn.dataset.flow==='all'));
  $('cohort').setAttribute('aria-pressed','false'); $('cohort').textContent=highlightText();
  camera={...midtownCamera}; render();
};
$('cohort').onclick=()=>{
  highlighted=!highlighted;
  if(highlighted) resetCamera();
  $('cohort').setAttribute('aria-pressed',highlighted);
  $('cohort').textContent=highlighted?'Clear highlight':highlightText();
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
$('radius').onclick=()=>{
  radiusView=!radiusView;
  const station=stations[Number(select.value)];
  if(radiusView) camera={lon:station.lon,lat:station.lat,scale:radiusScale};
  maps(station);
};
$('reset-zoom').onclick=()=>{
  resetCamera();
  maps(stations[Number(select.value)]);
  $('zoom-in').focus({preventScroll:true});
};
const flowButtons=document.querySelectorAll('[data-flow]');
for(const button of flowButtons){
  button.onclick=()=>{
    flowFilter=button.dataset.flow;
    for(const item of flowButtons) item.setAttribute('aria-pressed',String(item===button));
    maps(stations[Number(select.value)]);
  };
}
for(const [id,factor] of [['zoom-in',2],['zoom-out',0.5]]){
  $(id).onclick=()=>{
    moveCamera({x:250,y:180},{x:250,y:180},factor);
    maps(stations[Number(select.value)]);
  };
}
$('values').onclick=()=>{showValues=!showValues;$('values').textContent=showValues?'Hide values':'Show values';$('values').setAttribute('aria-pressed',showValues);heat(stations[+select.value]);};
// Both date controls inspect the same station-day, wherever the reader is on the page.
$('compare-day').onchange=()=>{
  $('day').value=$('compare-day').value;
  $('day').onchange();
};
$('back-near').onclick=()=>{
  const i=neighborTrail.pop();
  if(i===undefined) return;
  neighborCenter=stations[i].id;
  select.value=i;
  render();
  const focusTarget=neighborTrail.length?$('back-near'):$('near').querySelector('button');
  focusTarget?.focus({preventScroll:true});
};
function inspectCell(cell,keyboard){
  inspectedHour=Number(cell.dataset.hour);
  $('day').value=cell.dataset.day;
  $('day').onchange();
  const activeCell=$('heat').querySelector('.inspected');
  activeCell?.focus({preventScroll:true});
  if(keyboard) activeCell?.scrollIntoView({block:'nearest',inline:'nearest'});
}
$('heat').onclick=event=>{
  const cell=event.target.closest('td[data-hour]');
  if(cell) inspectCell(cell,false);
};
$('heat').onkeydown=event=>{
  const cell=event.target.closest('td[data-hour]');
  if(!cell) return;
  const offsets={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],Enter:[0,0],' ':[0,0]};
  const offset=offsets[event.key];
  if(!offset) return;
  event.preventDefault();
  const row=cell.parentElement;
  const target=row.parentElement.rows[row.sectionRowIndex+offset[0]]?.cells[cell.cellIndex+offset[1]];
  if(target?.hasAttribute('data-hour')) inspectCell(target,true);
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

function highlightText(){
  return 'Highlight '+yearCheck.months[monthNumber-1].every+' stations';
}
function updateMonthLabels(){
  const summary=yearCheck.months[monthNumber-1];
  for(const node of document.querySelectorAll('[data-month]')) node.textContent=monthName();
  $('month-finding').textContent='Citywide, '+summary.every+' of '+summary.complete.toLocaleString()+' fully observed stations switched every '+monthName()+' weekday.';
  $('cohort').textContent=highlighted?'Clear highlight':highlightText();
  $('scope').textContent=monthName()+' archive: '+activeData.rows.toLocaleString()+' trip records. Each endpoint needs an ID, name, valid coordinates and an in-month weekday timestamp.';
  for(const btn of document.querySelectorAll('[data-case]')){
    const st=stations.find(s=>s.id===btn.dataset.case);
    btn.disabled=!st?.observed.length;
    if(st)btn.textContent=st.name+' · '+st.flips+'/'+st.observed.length+' reversals';
  }
  document.dispatchEvent(new CustomEvent('atlas-month',{detail:monthNumber}));
}
function registerAtlasMonth(month,data){
  monthCache.set(month,data);
}
function loadMonth(month){
  if(monthCache.has(month)) return Promise.resolve(monthCache.get(month));
  if(pendingMonths.has(month))return pendingMonths.get(month);
  const task=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='months/2025-'+String(month).padStart(2,'0')+'.js';
    script.onload=()=>{script.remove();monthCache.has(month)?resolve(monthCache.get(month)):reject(new Error('Invalid monthly detail'));};
    script.onerror=()=>{script.remove();reject(new Error('Monthly detail unavailable'));};
    document.head.append(script);
  }).finally(()=>pendingMonths.delete(month));
  pendingMonths.set(month,task);
  return task;
}
$('month').onchange=async()=>{
  const wanted=Number($('month').value), ticket=++requestNumber;
  $('month-status').textContent='Loading '+monthNames[wanted-1]+'…';
  try{
    const data=await loadMonth(wanted);
    if(ticket!==requestNumber)return;
    const previous=stations[Number(select.value)];
    const day=activeData.dates[Number($('day').value)];
    monthNumber=wanted;activeData=data;days=data.dates.length;
    stations=buildStations(data);
    if(!stations.some(s=>s.id===previous.id)){
      stations.push({...previous,mean:[0,0],flips:0,observed:[],daily:data.dates.map(()=>Array(24).fill(0))});
    }
    neighborTrail=[];neighborCenter=null;
    fillStationOptions(previous.id);fillDates(day);
    mappedStation=previous.id;
    updateMonthLabels();render();
    $('month-status').textContent='';
    if($('picker').open)$('query').oninput();
  } catch(error){
    if(ticket!==requestNumber)return;
    $('month').value=monthNumber;
    $('month-status').textContent='Could not load '+monthNames[wanted-1]+'. Showing '+monthName()+'. Select the month to retry.';
  }
};


updateMonthLabels();
render();
