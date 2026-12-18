'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const key = 'rush-hour-atlas.study2.1';
  const tasks = [
    '在 W 43 St & 10 Ave，整个 9 月的工作日早高峰，平均是借出的车更多，还是归还的车更多？平均相差几辆？',
    '在 9 Ave & W 33 St，比较 9 月 2 日和 9 月 12 日。哪一天早晚没有发生流向反转？写出那天早、晚各多借出或多归还了几辆。',
    '回到 W 43 St & 10 Ave。在 1 公里范围内，找出离它最近的另一个站点。两站相距多远？最近邻站出现反转的工作日比原站少几天？',
    '选中 W 43 St & 10 Ave，把月份换到 2025 年 1 月。这一站有记录的工作日有几天？其中几天早晚流向反转？早高峰平均借出更多还是归还更多，相差几辆？',
    '查看 2025 年全网的站点。全年每个工作日都有记录的站点 ID 有多少个？其中有多少个在每一个月都至少有 80% 的工作日发生了早晚反转？请写出这两个数字各自的含义。'
  ];
  const choices = [['independent','独立完成'],['assisted','接受了提示'],['abandoned','未完成']];
  const scale = ['非常困难','比较困难','一般','比较容易','非常容易'];
  const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n=>n.toString(16).padStart(2,'0')).join('');
  let state = null;
  let tab;
  try { state = JSON.parse(sessionStorage.getItem(key)); } catch {}
  function save(){
    try { sessionStorage.setItem(key,JSON.stringify(state)); }
    catch { $('storage').textContent='页面无法暂存，请勿刷新或关闭'; }
  }
  function openAtlas(){
    if (tab && !tab.closed) { tab.focus(); return; }
    tab=window.open('', 'atlas'+state.id);
    if (tab) {
      try {
        if (tab.location.href==='about:blank') {
          tab.opener=null;
          tab.location.replace(new URL('index.html',location.href).href);
        }
        tab.focus();
      } catch { tab.focus(); }
    } else {
      $('storage').innerHTML='浏览器拦截了新窗口，请<a href="index.html" target="_blank" rel="noopener">手动打开地图 ↗</a>。';
    }
  }
  function group(name,title,options) {
    return '<fieldset><legend>'+title+'</legend><div class="options">'+options.map(([value,label])=>
      '<label class="choice"><input required type="radio" name="'+name+'" value="'+value+'">'+label+'</label>'
    ).join('')+'</div></fieldset>';
  }
  function ask(name,title,opts) {
    return '<label class="block">'+title+'<select name="'+name+'" required><option value="">请选择</option>'+
      opts.map(v=>'<option>'+v+'</option>').join('')+'</select></label>';
  }
  const ease = title => group('ease',title,scale.map((v,i)=>[i+1,(i+1)+' '+v]));
  const submit = text => '<button type="submit" class="primary">'+text+'</button>';
  function go(view) {
    state.view=view;
    state.draft={};
    state.started=null;
    save();
    display();
  }
  function form(html,done) {
    const f=document.createElement('form');
    f.innerHTML=html;
    $('stage').append(f);
    for(const [k,val] of Object.entries(state.draft)) {
      const control=f.elements.namedItem(k);
      if(control) control.value=val;
    }
    f.addEventListener('input',()=>{
      state.draft=Object.fromEntries(new FormData(f));
      save();
    });
    f.onsubmit=e=>{e.preventDefault();done(Object.fromEntries(new FormData(f)));};
    return f;
  }
  function display(){
    const i=state.results.length,view=state.view,stage=$('stage');
    $('intro').hidden=true;
    $('workspace').hidden=false;
    $('atlas').hidden=view==='done';
    $('route').innerHTML=tasks.map((_,n)=>{
      const done=n<i, active=n===i && ['ready','task'].includes(view);
      return '<span class="stop '+(done?'done':active?'active':'')+'" '+(active?'aria-current="step"':'')+' aria-label="任务 '+(n+1)+(done?' 已确认':'')+'"><b>'+(done?'✓':n+1)+'</b></span>';
    }).join('');
    stage.replaceChildren();
    if(view==='ready'){
      const first=i===0;
      stage.innerHTML='<p class="kicker">'+(i<3?'原有任务':'跨月任务')+' · '+(i+1)+' / 5</p><h2>'+
        (first?'先熟悉一下地图':'准备好做第 '+(i+1)+' 题了吗？')+'</h2><p>'+
        (first?'请先在地图页浏览约 30 秒，保持默认的 2025 年 9 月。回到这里查看题目，再切换到地图查找答案。':'上一题已保存。可以先休息，点击下方按钮后才开始本题计时。')+
        '</p><button class="primary" id="reveal">开始第 '+(i+1)+' 题</button>';
      $('reveal').onclick=()=>{
        state.view='task'; state.started=Date.now(); save(); display();
      };
    } else if(view==='task'){
      stage.innerHTML='<p class="kicker">任务 '+(i+1)+' / 5　·　计时中，无时间限制</p><h2 class="prompt">'+esc(tasks[i])+'</h2>';
      const f=form('<label class="block">你的回答<textarea name="answer" rows="3" maxlength="1000" placeholder="中英文均可。未完成可写下卡住的地方，或留空。"></textarea></label>'+
        group('state','完成情况',choices)+submit('确认并锁定本题'),d=>{
          const answer=d.answer.trim();
          if(!answer && d.state!=='abandoned'){
            f.elements.answer.setCustomValidity('请填写回答，或选择“未完成”。');f.elements.answer.reportValidity();return;
          }
          state.results.push({task:i+1,prompt:tasks[i],answer,state:d.state,seconds:Math.max(0,Math.round((Date.now()-state.started)/1000))});
          go(i===2?'repeat':i===4?'finish':'ready');
        });
      f.addEventListener('input',()=>f.elements.answer.setCustomValidity(''));
    } else if(view==='repeat'){
      stage.innerHTML='<p class="kicker">3 / 5 · 先评价刚才的三题</p><h2>这次找答案顺手吗？</h2>';
      form(ease('整体上，你觉得完成这三项任务有多容易？')+
        ask('direction','第 1 题，你怎样确认借车和还车的方向？',['直接读站点摘要','需要另看图例或正负号','两者都看了，但不用查图例也能判断','用了其他方法','没有确认或记不清'])+
        ask('nearby','第 3 题，你有没有切换站点来比较天数？',['在同一处看到了两个站的天数','切换过站点，但不必切回','需要切回原站核对','没有比较或记不清'])+
        ask('memory','前三题中，有多少题你主要凭上次的记忆作答，没有在新版中复查？',['0 题','1 题','2 题','3 题','记不清'])+
        submit('继续到跨月任务'),d=>{state.repeat=d;go('ready')});
    } else if(view==='finish'){
      stage.innerHTML='<p class="kicker">5 / 5 · 最后一点反馈</p><h2>新版用起来怎么样？</h2>';
      form(ease('只看最后两道跨月任务，你觉得有多容易？')+
        ask('change','和上次相比，完成相同的前三题感觉如何？',['更困难','差不多','更容易','记不清，无法比较'])+
        '<label class="block">哪个地方最清楚，哪个地方还让你犹豫？（选填）<textarea name="feedback" rows="3" maxlength="1600" placeholder="可以举一个具体例子，或说说你会怎样改。"></textarea></label>'+
        '<label class="consent"><input type="checkbox" name="interrupted" value="yes">有题目计时期间被打断过（如有请勾选）</label>'+
        submit('生成我的回答'),d=>{state.final=d;go('done')});
    } else if(view==='done'){
      stage.innerHTML='<p class="kicker">5 项任务已记录</p><h2>谢谢你！还差最后一步</h2>'+
        '<p>回答没有自动发送。请把下载的 JSON 文件私发给邀请人，也可以复制后直接私聊发送。两种方式选一种就好。</p>'+
        '<div class="actions"><button id="download" class="primary">下载回答文件</button><button id="copy">复制回答</button></div>'+
        '<output id="msg" role="status"></output><textarea id="backup" aria-label="手动复制全部回答" readonly hidden></textarea>';
      const payload=JSON.stringify({study:'Rush Hour Atlas v2',atlasVersion:'c936612',responseId:state.id,
        returningVolunteer:true,consent:true,results:state.results,
        repeatEase:Number(state.repeat.ease),directionCheck:state.repeat.direction,neighborCheck:state.repeat.nearby,
        recalledWithoutChecking:state.repeat.memory,newTasksEase:Number(state.final.ease),perceivedChange:state.final.change,
        feedback:state.final.feedback.trim(),interrupted:state.final.interrupted==='yes',
        timing:'Elapsed seconds from task reveal to answer lock, including typing.'},null,2);
      $('download').onclick=()=>{
        const url=URL.createObjectURL(new Blob([payload],{type:'application/json;charset=utf-8'}));
        const a=document.createElement('a');a.href=url;a.download='Atlas_Round2_'+state.id+'.json';
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        $('msg').textContent='请检查下载文件夹，确认已保存后私发给邀请人。';
      };
      $('copy').onclick=async()=>{
        try {await navigator.clipboard.writeText(payload);$('msg').textContent='已复制，请粘贴到与邀请人的私聊中。';}
        catch {const box=$('backup');box.value=payload;box.hidden=false;box.focus();box.select();$('msg').textContent='请手动复制下方内容并私发给邀请人。';}
      };
    }
    const heading=stage.querySelector('h2');
    heading.tabIndex=-1;heading.focus({preventScroll:true});window.scrollTo(0,0);
  }
  $('consent').onchange=()=>{$('begin').disabled=!$('consent').checked};
  $('begin').onclick=()=>{
    if(!$('consent').checked)return;
    state={id:makeId(),results:[]};go('ready');openAtlas();
  };
  $('atlas').onclick=openAtlas;
  $('clear').onclick=()=>{
    if(!confirm('确定退出并清除本页的回答吗？未另行保存的回答将无法恢复。'))return;
    try { sessionStorage.removeItem(key); } catch {}
    state=null;location.reload();
  };
  if(state)display();
})();
