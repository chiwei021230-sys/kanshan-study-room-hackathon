/* ===================== 白天 / 黑夜 ===================== */
function paintThemeBtns(){
  const night=document.documentElement.dataset.theme==='night';
  document.querySelectorAll('.theme-btn').forEach(b=>{b.textContent=night?'☀️ 白天':'🌙 黑夜';b.setAttribute('aria-label',night?'切换到白天版':'切换到黑夜版');b.title=b.getAttribute('aria-label')});
}
function setTheme(t){
  const html=document.documentElement;html.classList.add('theme-anim');
  const svg=$('#map'),inApp=!$('#app').classList.contains('hidden');
  if(inApp){svg.style.opacity='0'}
  setTimeout(()=>{html.dataset.theme=t;try{localStorage.setItem('kb-theme',t)}catch(e){}paintThemeBtns();
    if(inApp){renderMap();svg.style.opacity='1'}},inApp?220:0);
  setTimeout(()=>html.classList.remove('theme-anim'),900);
}
document.querySelectorAll('.theme-btn').forEach(b=>b.onclick=()=>setTheme(document.documentElement.dataset.theme==='night'?'day':'night'));
paintThemeBtns();

/* ===================== 事件 ===================== */
let started=false;
function startSearch(){
  if(started)return;started=true;
  const L=$('#landing');L.classList.add('morph');stopHero.morph();
  const msgs=['🔍 意图识别：决策类问题','📥 汇集 18 条回答 · '+POSTS.reduce((a,p)=>a+p.comments.length,0)+' 条评论','🧠 多源理解：标题 / 正文 / 评论区 / 作者身份','🧊 冰山正在浮出水面…'];
  const box=document.createElement('div');box.className='morph-steps';box.setAttribute('aria-live','polite');L.appendChild(box);
  msgs.forEach((m,i)=>setTimeout(()=>{const d=document.createElement('div');d.textContent=m;box.appendChild(d)},200+i*430));
  setTimeout(()=>{
    const A=$('#app');A.classList.remove('hidden');A.classList.add('enter');state.animate=true;renderMap();updateFocus();renderRoute();
    L.classList.add('out');
    setTimeout(()=>{L.classList.add('hidden');stopHero();A.classList.remove('enter');bus.emit('enter')},750);
  },2350);
}
$('#heroFox').innerHTML=fox(84,true);$('#navFox').innerHTML=fox(30);const stopHero=initHeroFx($('#heroFx'));$('#loadFox').innerHTML=fox(110,true);$('#logoFox').innerHTML=fox(30);
$('#go').onclick=startSearch;$('#q').onkeydown=e=>{if(e.key==='Enter')startSearch()};
document.querySelectorAll('.angles button').forEach(b=>b.onclick=startSearch);
$('#q').oninput=e=>{const v=e.target.value;$('#intent').textContent=/值得|要不要|该不该|吗/.test(v)?'决策类':/vs|还是|对比/.test(v)?'对比类':'知识类'};
$('#go2').onclick=()=>toast('Demo 使用“考研”示例数据；下一步接入知乎 API');

document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));
  ['map','summary','mine'].forEach(t=>$('#tab-'+t).classList.toggle('hidden',t!==b.dataset.tab));
  if(b.dataset.tab==='summary')renderSummary();if(b.dataset.tab==='mine')renderMine();
});
document.querySelectorAll('[data-f]').forEach(c=>c.onchange=()=>{
  state.f[c.dataset.f]=c.checked;renderMap();updateFocus();
  if($('#panel').classList.contains('open'))openBerg(curIdx());
});
$('#diveBtn').onclick=()=>setDive(!state.dive);
$('#rotL').onclick=()=>rotateBy(-1);
$('#rotR').onclick=()=>rotateBy(1);

/* ---------- 地图点击 ---------- */
let swallowClick=false;
$('#map').addEventListener('click',e=>{
  if(swallowClick){swallowClick=false;return}
  const t=e.target;
  const g=t.closest('.berg');
  if(g){const i=+g.dataset.i;if(i===curIdx())openBerg(i);else rotateTo(i);return}
  const isl=t.closest('.isl');
  if(isl){if(window.KB_LIVE_MODEL){return window.KB_OPEN_RELATED&&window.KB_OPEN_RELATED(isl.dataset.isl)}if(isl.dataset.back)return sail('main');const k=isl.dataset.isl;return sail(k,ISLANDS[k].q)}
  if(t.closest('.fog'))return openGap();
  if(t.closest('.upeek'))return setDive(true);
  if(t.closest('.umore'))return openBerg(curIdx());
  const u=t.closest('.uitem');
  if(u){if(u.dataset.post)return openPost(u.dataset.post);return toast('示例内容：接入知乎 API 后可打开原帖')}
});

/* ---------- 手势：左右 = 转冰台，上下 = 下潜 ---------- */
let wheelLock=0;
$('#map').addEventListener('wheel',e=>{
  if(!FIELD||!FIELD.bergs||!FIELD.bergs.length)return;
  e.preventDefault();
  const now=Date.now();if(now<wheelLock)return;
  if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>20){rotateBy(e.deltaX>0?1:-1);wheelLock=now+650;return}
  if(e.deltaY>25&&!state.dive){setDive(true);wheelLock=now+700}
  else if(e.deltaY<-25&&state.dive){setDive(false);wheelLock=now+700}
},{passive:false});
/* 按住冰台左右拖：跟手转动，松手带惯性并吸附到最近的一座冰山 */
let down=null,drag=null,dragRaf=0;
const mapEl=$('#map');
mapEl.addEventListener('pointerdown',e=>{if(e.button||state.rotating||!FIELD||!FIELD.bergs||!FIELD.bergs.length)return;down={x:e.clientX,y:e.clientY,rot:state.rot,id:e.pointerId};drag=null});
mapEl.addEventListener('pointermove',e=>{
  if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;
  if(!drag){
    if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.2){drag={s:[]};state.rotating=true;$('#focus').classList.add('hide');$('#tip').classList.add('hidden');mapEl.setPointerCapture(down.id);mapEl.classList.add('dragging')}
    else return;
  }
  const per=Math.max(150,mapEl.clientWidth/(FIELD.bergs.length*.95));
  state.rot=down.rot-dx/per;drag.s.push({t:performance.now(),r:state.rot});if(drag.s.length>8)drag.s.shift();
  if(!dragRaf)dragRaf=requestAnimationFrame(()=>{dragRaf=0;renderMap()});
});
function endDrag(e){
  if(!down)return;
  if(drag){
    swallowClick=true;setTimeout(()=>swallowClick=false,80);mapEl.classList.remove('dragging');
    const s=drag.s,a=s[0],b=s[s.length-1],v=s.length>1&&b.t-a.t>0?(b.r-a.r)/(b.t-a.t):0;
    const base=Math.round(down.rot);let target=Math.round(state.rot+v*260);
    target=Math.max(base-3,Math.min(base+3,target));
    cancelAnimationFrame(dragRaf);dragRaf=0;state.rotating=false;drag=null;down=null;animateRot(target);return;
  }
  if(e.type==='pointerup'){const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(Math.abs(dy)>50&&Math.abs(dy)>Math.abs(dx)){swallowClick=true;setTimeout(()=>swallowClick=false,80);setDive(dy<0)}}
  down=null;
}
mapEl.addEventListener('pointerup',endDrag);mapEl.addEventListener('pointercancel',endDrag);
document.addEventListener('keydown',e=>{
  if($('#tab-map').classList.contains('hidden')||$('#app').classList.contains('hidden'))return;
  if(/INPUT|TEXTAREA/.test(document.activeElement.tagName)||!$('#modal').classList.contains('hidden'))return;
  if(e.key==='ArrowLeft'){rotateBy(-1);e.preventDefault()}
  if(e.key==='ArrowRight'){rotateBy(1);e.preventDefault()}
  if(e.key==='ArrowDown'){setDive(true);e.preventDefault()}
  if(e.key==='ArrowUp'){setDive(false);e.preventDefault()}
});

/* ---------- 悬停提示 ---------- */
$('#map').addEventListener('mousemove',e=>{
  const tip=$('#tip'),g=e.target.closest('.berg'),isl=e.target.closest('.isl');
  let html='';
  if(g){const b=FIELD&&FIELD.bergs&&FIELD.bergs[+g.dataset.i];if(b)html=`<b>${b.emoji} ${esc(b.name)}</b><br>${esc(b.conclusion)}${+g.dataset.i===curIdx()?'':'<br><span style="opacity:.7">点击转到正中</span>'}`}
  else if(isl){if(window.KB_LIVE_MODEL){const I=(window.KB_LIVE_MODEL.relatedIslands||[]).find(x=>x.key===isl.dataset.isl);if(I)html=`<b>${esc(I.dir)} · ${esc(I.q)}</b><br>${esc(I.reason||I.hint)}`}else if(isl.dataset.back)html='回到最初的问题';else{const I=ISLANDS[isl.dataset.isl];html=`<b>${I.dir} · ${esc(I.q)}</b><br>${esc(I.desc)}`}}
  if(!html){tip.classList.add('hidden');return}
  const r=$('.stage').getBoundingClientRect();
  tip.innerHTML=html;tip.style.left=Math.min(e.clientX-r.left+14,r.width-280)+'px';tip.style.top=(e.clientY-r.top+14)+'px';tip.classList.remove('hidden');
});
$('#map').addEventListener('mouseleave',()=>$('#tip').classList.add('hidden'));

/* ---------- 通用点击 ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  if(t.closest('#panel .close'))return closePanel();
  const act=t.closest('[data-act]');
  if(act){if(act.dataset.act==='open')return openBerg(curIdx());if(act.dataset.act==='dive')return setDive(true)}
  const rt=t.closest('[data-route]');
  if(rt){const r=state.route[+rt.dataset.route];if(r.field!==state.field)sail(r.field,r.label);return}
  if(t.closest('#map'))return;
  const bg=t.closest('[data-berg]');if(bg)return goBerg(bg.dataset.berg);
  const po=t.closest('[data-post]');if(po)return openPost(po.dataset.post);
  if(t.closest('[data-demo]'))return toast('示例内容：接入知乎 API 后可打开原帖');
  if(t.closest('[data-close]')||t.id==='modal')hideModal();
});
