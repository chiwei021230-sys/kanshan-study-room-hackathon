/* ===================== 交互增强（v6） =====================
   ① 刘看山新手引导（3 步）   ② 深度计          ③ 刘看山情境气泡
   ④ 点水面起涟漪            ⑤ 鼠标视差                              */
const stage=$('.stage'), svgEl=$('#map');
const reduceMotion=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

/* SVG 坐标 ↔ 舞台坐标 */
function svgToStage(x,y){
  const m=svgEl.getScreenCTM();if(!m)return {x:0,y:0};
  const p=new DOMPoint(x,y).matrixTransform(m),r=stage.getBoundingClientRect();
  return {x:p.x-r.left,y:p.y-r.top};
}
function clientToSvg(cx,cy){
  const m=svgEl.getScreenCTM();if(!m)return {x:0,y:0};
  return new DOMPoint(cx,cy).matrixTransform(m.inverse());
}
const mapVisible=()=>!$('#app').classList.contains('hidden')&&!$('#tab-map').classList.contains('hidden');

/* ---------- 刘看山情境气泡 ---------- */
const say=document.createElement('div');say.id='say';say.setAttribute('aria-live','polite');stage.appendChild(say);
let sayTimer=0;const said=new Set();
function kanshanSay(text,ms=4200){
  if(coach.on)return;
  const fx=$('#mapFox');if(!fx||!mapVisible())return;
  const fr=fx.getBoundingClientRect(),sr=stage.getBoundingClientRect();
  if(!fr.width)return;
  say.textContent=text;
  say.style.left=Math.max(130,Math.min(sr.width-130,fr.left+fr.width/2-sr.left))+'px';
  say.style.top=Math.max(70,fr.top-sr.top-6)+'px';
  say.classList.add('show');clearTimeout(sayTimer);sayTimer=setTimeout(()=>say.classList.remove('show'),ms);
}
const hideSay=()=>say.classList.remove('show');
function sayOnce(key,text,ms){if(said.has(key))return;said.add(key);setTimeout(()=>kanshanSay(text,ms),380)}
bus.on('rotated',b=>{
  const key=state.field+':'+b.id, gems=BANDS.some(L=>b.under[L.k].some(x=>x.gem));
  if(b.kind==='core')sayOnce(key,'这座「综合解法」集成了大部分帖子，点它就能打开要点 📂');
  else if(b.cons<.55)sayOnce(key,'这里分歧很大！往下滑，深水层有不同的声音 🫧');
  else if(gems)sayOnce(key,'水下藏着 ✨ 被低估的回答，下潜去捞一捞');
  else sayOnce(key,'大家的共识：'+(b.conclusion.length>24?b.conclusion.slice(0,23)+'…':b.conclusion));
});
bus.on('dive',on=>{
  hideSay();gauge.update();
  if(on){
    bubbleBurst();
    const b=curBerg();sayOnce('dive:'+state.field+':'+b.id,BANDS.some(L=>b.under[L.k].some(x=>x.gem))?'左右两列是评论区捞上来的；金边 ✨ 赞少但特别有用':'越往下越小众、越具体，深水是不同的声音',4800);
  }
});
bus.on('sail',key=>{
  gauge.update();said.clear();
  if(key==='main')setTimeout(()=>kanshanSay('回到最初的问题啦，刚才走过的冰岛在底部航线里亮着'),500);
  else setTimeout(()=>kanshanSay(`到了「${ISLANDS[key].q}」！左上角的小岛能带你回去`),500);
});

/* ---------- 深度计 ---------- */
const gauge=(()=>{
  const el=document.createElement('div');el.id='gauge';el.setAttribute('role','group');el.setAttribute('aria-label','深度计：点一层直接潜到那里');
  const segs=[{name:'水上',sub:'主流讨论'}].concat(BANDS.map(L=>({name:L.name.split(' · ')[0],sub:L.name.split(' · ')[1],k:L.k})));
  el.innerHTML=`<span class="g-fox" aria-hidden="true">${fox(26)}</span>`+segs.map((s,i)=>`<button class="g-seg" data-g="${i}" style="--gc:${['#ffffff','#a6dcd6','#6aa8cf','#3e64a8'][i]}"><b>${s.name}</b><small>${s.sub}</small><em></em></button>`).join('');
  stage.appendChild(el);
  let hover=null;
  function level(){return state.dive?(hover??1):0}
  function update(){
    if(!FIELD||!FIELD.bergs||!FIELD.bergs.length)return;const b=curBerg(),lv=level();
    el.querySelectorAll('.g-seg').forEach((s,i)=>{
      s.classList.toggle('on',i===lv);
      s.querySelector('em').textContent=i?b.under[segs[i].k].length:(Array.isArray(b.above)?b.above.length:'');
    });
    const on=el.querySelector('.g-seg.on');el.querySelector('.g-fox').style.top=(on.offsetTop+on.offsetHeight/2-13)+'px';
    el.classList.toggle('hide',state.rotating||$('#panel').classList.contains('open'));el.classList.toggle('mini',state.dive);
  }
  el.addEventListener('click',e=>{
    const s=e.target.closest('.g-seg');if(!s)return;const i=+s.dataset.g;
    if(!i){setDive(false);return}
    hover=i;if(!state.dive)setDive(true);else update();
    setTimeout(()=>{const t=svgEl.querySelectorAll('.band')[i-1];if(t){t.classList.remove('flash');void t.getBBox();t.classList.add('flash')}},state.dive?720:40);
  });
  svgEl.addEventListener('mousemove',e=>{
    if(!state.dive)return;const y=clientToSvg(e.clientX,e.clientY).y;
    const k=BANDS.findIndex(L=>y>=L.y0&&y<L.y1),nh=k<0?hover:k+1;
    if(nh!==hover){hover=nh;update()}
  });
  return {update,reset(){hover=null}};
})();
bus.on('rotated',()=>{gauge.reset();gauge.update()});
['#rotL','#rotR'].forEach(s=>$(s).addEventListener('click',()=>{hideSay();gauge.update()}));
new MutationObserver(()=>{gauge.update();if($('#panel').classList.contains('open'))hideSay()}).observe($('#panel'),{attributes:true,attributeFilter:['class']});

/* 下潜时一串像素气泡往上冒 */
function bubbleBurst(){
  if(reduceMotion)return;
  const w=stage.clientWidth,h=stage.clientHeight;
  for(let i=0;i<22;i++){
    const d=document.createElement('i');d.className='burst';
    d.style.left=(w*.3+Math.random()*w*.4)+'px';d.style.top=(h*.75+Math.random()*h*.25)+'px';
    d.style.animationDelay=(Math.random()*.35)+'s';d.style.setProperty('--s',(3+Math.round(Math.random()*3))+'px');
    stage.appendChild(d);setTimeout(()=>d.remove(),1500);
  }
}

/* ---------- 点水面起涟漪 ---------- */
let rdown=null;
svgEl.addEventListener('pointerdown',e=>{rdown={x:e.clientX,y:e.clientY}});
svgEl.addEventListener('click',e=>{
  if(!rdown||Math.hypot(e.clientX-rdown.x,e.clientY-rdown.y)>6)return;
  if(e.target.closest('.berg,.isl,.fog,.uitem'))return;
  const p=clientToSvg(e.clientX,e.clientY);
  if(p.y<HORIZON+4)return;
  if(p.y<WATER&&((p.x-PLATE.cx)/(PLATE.rx+40))**2+((p.y-PLATE.cy)/(PLATE.ry+14))**2<1)return;   // 冰台上不起涟漪
  const r=stage.getBoundingClientRect();
  [0,180].forEach(dl=>{const d=document.createElement('i');d.className='ripple';d.style.left=(e.clientX-r.left)+'px';d.style.top=(e.clientY-r.top)+'px';d.style.animationDelay=dl+'ms';stage.appendChild(d);setTimeout(()=>d.remove(),1300+dl)});
  hideSay();
});

/* ---------- 鼠标视差：星星、点阵光环、远方冰岛按不同幅度移动 ---------- */
if(!reduceMotion){
  let praf=0,px=0,py=0;
  stage.addEventListener('mousemove',e=>{
    const r=stage.getBoundingClientRect();px=((e.clientX-r.left)/r.width-.5)*2;py=((e.clientY-r.top)/r.height-.5)*2;
    if(!praf)praf=requestAnimationFrame(()=>{praf=0;svgEl.style.setProperty('--px',px.toFixed(3));svgEl.style.setProperty('--py',py.toFixed(3))});
  });
  stage.addEventListener('mouseleave',()=>{svgEl.style.setProperty('--px',0);svgEl.style.setProperty('--py',0)});
}

/* ---------- 刘看山新手引导：三步，每步要真的做一次 ---------- */
const coach={on:false,step:0,el:null,hint:null};
const COACH=[
  {t:'按住冰台<b>左右拖一拖</b>（或点两侧的 ‹ ›）。每座冰山都是一个子话题，转到正中的那座最大。',ev:'rotated',hint:'swipe'},
  {t:'现在<b>往下滑</b>（或按 ↓）潜到水下，看看评论区里藏着什么。',ev:'dive',hint:'down',ok:v=>v===true},
  {t:()=>state.dive?'看够了就<b>往上滑</b>（或按 ↑）浮出水面，再点<b>远方任意一座冰岛</b>，航行到相关问题的另一片冰原。':'最后，点<b>远方任意一座冰岛</b>，就会航行到相关问题的另一片冰原。',ev:'sail',hint:'islands'}
];
function coachHint(kind){
  coach.hint&&coach.hint.remove();coach.hint=document.createElement('div');coach.hint.className='coach-hints';
  const put=(cls,x,y,html='')=>{const p=svgToStage(x,y),d=document.createElement('i');d.className='ch '+cls;d.style.left=p.x+'px';d.style.top=p.y+'px';d.innerHTML=html;coach.hint.appendChild(d)};
  if(kind==='swipe')put('swipe',PLATE.cx,PLATE.cy+10,'<span>👆</span>');
  if(kind==='down')put('down',PLATE.cx,WATER+40,'<span></span><span></span><span></span>');
  if(kind==='islands'&&state.dive)put('up',PLATE.cx,WATER-60,'<span></span><span></span><span></span>');
  else if(kind==='islands'){if(state.field==='main')ISL_ORDER.forEach(k=>put('ring',ISLANDS[k].x,HORIZON-6));else put('ring',150,HORIZON-6)}
  stage.appendChild(coach.hint);
}
function coachRender(){
  const S=COACH[coach.step];
  coach.el.innerHTML=`<div class="c-fox">${fox(58)}</div><div class="c-body">
    <div class="c-step">${COACH.map((_,i)=>`<i class="${i<coach.step?'done':i===coach.step?'now':''}"></i>`).join('')}<span>第 ${coach.step+1} / ${COACH.length} 步</span></div>
    <p>${typeof S.t==='function'?S.t():S.t}</p><div class="c-acts"><button class="c-skip">跳过引导</button></div></div>`;
  coach.el.classList.remove('bump');void coach.el.offsetWidth;coach.el.classList.add('bump');
  setTimeout(()=>coach.on&&coachHint(S.hint),120);
}
function coachStart(){
  if(!mapVisible())return;
  closePanel(true);hideSay();coach.on=true;coach.step=0;stage.classList.add('coaching');
  if(!coach.el){coach.el=document.createElement('div');coach.el.className='coach-card';coach.el.setAttribute('role','dialog');coach.el.setAttribute('aria-label','刘看山新手引导');stage.appendChild(coach.el);
    coach.el.addEventListener('click',e=>{if(e.target.closest('.c-skip'))coachEnd(false)})}
  coach.el.classList.remove('hidden');coachRender();
}
function coachEnd(finished){
  coach.on=false;store.set('kb-coach','1');if(!finished)stage.classList.remove('coaching');coach.hint&&coach.hint.remove();coach.hint=null;
  if(finished){
    coach.el.innerHTML=`<div class="c-fox">${fox(58,true)}</div><div class="c-body"><div class="c-step"><i class="done"></i><i class="done"></i><i class="done"></i><span>完成！</span></div>
      <p>三种操作你都会了 🎉 转冰台换子话题、下潜看水下、点冰岛换问题。工具栏的「❔ 玩法」可以随时重看。</p></div>`;
    setTimeout(()=>{coach.el.classList.add('hidden');stage.classList.remove('coaching')},4200);
  } else coach.el.classList.add('hidden');
}
['rotated','dive','sail'].forEach(ev=>bus.on(ev,v=>{
  if(!coach.on)return;const S=COACH[coach.step];
  if(S.ev!==ev||(S.ok&&!S.ok(v)))return;
  coach.hint&&coach.hint.remove();coach.hint=null;
  if(coach.step===COACH.length-1)return setTimeout(()=>coachEnd(true),500);
  coach.step++;setTimeout(()=>coach.on&&coachRender(),ev==='dive'?1100:420);
}));
// 第 3 步在水下时：浮上来后换成指向冰岛的提示
bus.on('dive',on=>{if(coach.on&&coach.step===2&&!on)setTimeout(()=>coach.on&&coachRender(),760)});
window.addEventListener('resize',()=>{if(coach.on&&coach.hint)coachHint(COACH[coach.step].hint);gauge.update()});
// 工具栏里加「❔ 玩法」按钮
const replay=document.createElement('button');replay.className='replay';replay.textContent='❔ 玩法';replay.setAttribute('aria-label','重看刘看山新手引导');replay.onclick=coachStart;
$('.legend').appendChild(replay);

bus.on('enter',()=>{
  gauge.update();
  if(!store.get('kb-coach'))setTimeout(coachStart,350);
  else setTimeout(()=>kanshanSay('欢迎回到冰原！按住冰台拖一拖，看看其他子话题'),400);
});
