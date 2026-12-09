(() => {
  const selector = document.getElementById('year-group');
  const labels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let currentMonth=9;
  function draw() {
    const matched = selector.value === 'matched';
    const strict = document.getElementById('year-rule').value==='all';
    const rule = strict ? 'every weekday' : 'at least 80% of weekdays';
    const rows = yearCheck.months.map(m => {
      const count = matched ? (strict ? m.repeated : m.frequentMatched) : (strict ? m.every : m.frequent);
      const eligible = matched ? m.matched : m.complete;
      return {label: labels[m.month-1], count, eligible, rate: 100*count/eligible, days: m.weekdays};
    });
    const ceiling = matched ? 100 : Math.ceil(Math.max(...rows.map(r=>r.rate))/5)*5;
    document.getElementById('year-explain').textContent = matched
      ? 'Of September’s 78, what share switched on '+rule+' in each month? September is 100% by selection. Each month includes only IDs observed every weekday.'
      : 'Among all stations observed every weekday that month, what share switched on '+rule+'? The eligible network changes month to month.';
    document.getElementById('annual-bars').innerHTML = rows.map((r,i) =>
      '<div class="month-bar '+(i+1===currentMonth?'current':'')+'" '+(i+1===currentMonth?'aria-current="true"':'')+' title="'+r.count+' of '+r.eligible+'"><strong>'+r.rate.toFixed(1)+'%</strong><i><b style="height:'+r.rate/ceiling*100+'%"></b></i><span>'+r.label+'</span></div>').join('');
    const current=rows[currentMonth-1];
    document.getElementById('year-current').textContent='Selected month · '+current.label+' 2025 · '+current.count+' of '+current.eligible.toLocaleString()+' eligible stations ('+current.rate.toFixed(1)+'%).';
    document.getElementById('year-result').textContent = matched
      ? 'Across the network, '+(strict?yearCheck.everyYear:yearCheck.frequentEveryMonth)+' of '+yearCheck.completeYear.toLocaleString()+' fully observed station IDs met this rule in all 12 months.'
      : 'Monthly percentages use a zero baseline. This view’s upper scale is '+ceiling+'%.';
    document.getElementById('year-table').innerHTML = '<table><thead><tr><th>Month</th><th>Weekdays</th><th>Eligible stations</th><th>Met the rule</th><th>Share</th></tr></thead><tbody>'+
      rows.map((r,i)=>'<tr'+(i+1===currentMonth?' class="year-selected"':'')+'><th scope="row">'+r.label+(i+1===currentMonth?' · selected':'')+'</th><td>'+r.days+'</td><td>'+r.eligible+'</td><td>'+r.count+'</td><td>'+r.rate.toFixed(1)+'%</td></tr>').join('')+'</tbody></table>';
  }
  document.getElementById('year-rule').addEventListener('change',draw);
  document.addEventListener('atlas-month',event=>{currentMonth=event.detail;draw();});
  selector.addEventListener('change',draw); draw();
})();

