/* ===================== 冰原地图（转台版 · 白天 / 黑夜） =====================
   三个维度 = 三种操作：
   · 左右转动冰台 → 子话题（冰山）
   · 上下滑动下潜 → 水上 / 水下（每座冰山都有水下部分，C 位展开成剖面）
   · 点远方冰岛   → 关联问题（换一块冰原）                                  */
const HORIZON=118;
const VB_Y0=window.KB&&KB.embed?44:0, VB_H=window.KB&&KB.embed?780:640;   // 嵌入自习室：裁掉一截天空、露出更多水下
const PLATE={cx:600,cy:398,rx:540,ry:72};
const DIVE_Y=290;
/* 嵌入自习室：视野按 iframe 的实际宽高铺满（不再左右留白）；顶部留出顶栏的高度 */
const EMBED=!!(window.KB&&KB.embed);
const VB={x:0,w:1200,h:VB_H,top:VB_Y0,dive:DIVE_Y};
function fitVB(){
  if(!EMBED)return;
  const m=$('#map'),w=m.clientWidth,h=m.clientHeight;if(!w||!h)return;
  const PAD=84,top=HORIZON-64,bot=WATER+330;
  const we=w-(VB.r||0), sc=Math.min(1.12,we/1200,(h-PAD)/(bot-top));   // VB.r：右侧信息栏挡住的宽度，内容在剩下的区域里居中
  VB.w=w/sc;VB.h=h/sc;VB.we=we/sc;VB.x=600-VB.we/2;VB.top=top-PAD/sc;VB.dive=WATER-PAD/sc-6;
}
const vb0=()=>EMBED?VB.top:VB_Y0, vbDive=()=>EMBED?VB.dive:DIVE_Y;
function setVB(y){state.vbY=y;$('#map').setAttribute('viewBox',`${EMBED?VB.x:0} ${y} ${EMBED?VB.w:1200} ${EMBED?VB.h:VB_H}`)}
/* 远方冰岛在宽屏下向两边拉开 */
const ix=x=>EMBED?600+(x-600)*Math.max(1,Math.min(1.3,((VB.we||VB.w)-180)/1000)):x;   // 下潜后视野顶端：仍能看到 C 位冰山的山尖，知道水下属于哪座冰山
const BANDS=[
  {k:'shallow',name:'浅水 · 评论区补充',y0:492,y1:632},
  {k:'mid',    name:'中层 · 具体经验',  y0:632,y1:782},
  {k:'deep',   name:'深水 · 不同声音',  y0:782,y1:932}
];

/* ---------- 白天 / 黑夜两套配色 ---------- */
const THEMES={
  day:{sky:['#cfe3f1','#e9eff5','#fde9d6'],far:['#cfe9ec','#9fcfd9','#78b3cd'],deep:['#7fb4d3','#5687b3','#3a5f8c'],shade:['#c4dce6',.6,'#7aa6cf',.7],plate:['#ffffff','#dde9ee'],sun:['#ffe6cc',.85,700],glow:['#f2b06b',.42],aurora:[['#7fdcc0',.42],['#86c8e8',.34],['#b39cee',.3]],
    bg:'#e3edf2',seaDot:0,seabed:'#3a5f8c',uDot:0,ray:['#ffffff',.07],rim:'#a9cbe0',plateDot:['dotB',0],shadow:['#5b7fae',.16],bergStroke:'#a7c3d8',
    card:{fill:'#ffffff',fo:.86,stroke:'#ffffff',so:.9,bar:'#4a7fe0',gem:'#f0a24b',text:'#1c2a44',src:'#5f7690'},empty:'#e1ecf2',line:['#ffffff',.35],
    star:'#9fbcd2',ringUp:'#6f97c8',ringUpO:.32,ringDnO:.16,bubble:'#ffffff',mound:'#6f9fd8',moundO:[.35,.55]},
  night:{sky:['#0a1120','#172645','#3d5d78'],far:['#86c2c8','#3f8399','#21506c'],deep:['#2c5674','#1a3152','#0b1324'],shade:['#b0d0de',.55,'#5a84b0',.75],plate:['#fbfcfc','#cfe0e8'],sun:['#ffb89a',.32,600],glow:['#8fe6cf',.7],aurora:[['#5ff0b8',.62],['#57d2f0',.48],['#a07cff',.44]],
    bg:'#0b1222',seaDot:0,seabed:'#0b1324',uDot:0,ray:['#cdeee9',.045],rim:'#8fb6cc',plateDot:['dot',0],shadow:['#2f4f78',.22],bergStroke:'#ffffff',
    card:{fill:'#14213a',fo:.78,stroke:'#9cbdd2',so:.45,bar:'#6fd3c8',gem:'#ffc27a',text:'#ffffff',src:'#a6bfd6'},empty:'#a6bfd6',line:['#d4e8ee',.16],
    star:'#ffffff',ringUp:'#dcefee',ringUpO:.38,ringDnO:.12,bubble:'#d4e8ee',mound:'#ffffff',moundO:[.45,.5]}
};
const themeName=()=>document.documentElement.dataset.theme==='night'?'night':'day';
/* 插画素材（art/，夜晚用 -night 版本）；[文件名, 宽, 高] 为原图像素，用来算比例 */
const ART={sky:[2346,1005],deep:[1152,2048],plate:[1800,425],under:[640,834],surface:[2400,224],fog:[460,157],fox:[320,355],chunk:[260,204],fish:[200,157],bird:[200,192],
  'berg-0':[760,537],'berg-1':[600,604],'berg-2':[640,534],'berg-3':[640,589],'berg-4':[640,535],
  'isle-1':[420,148],'isle-2':[420,142],'isle-3':[420,167],'isle-4':[420,142]};
const art=k=>`art/${k}${themeName()==='night'?'-night':''}.webp`;
/* 按宽度放一张素材；anchor：'bottom' 表示 (x,y) 是底边中点 */
function img(k,x,y,w,extra='',anchor='bottom'){
  const [W,H]=ART[k],h=w*H/W,left=x-w/2,top=anchor==='bottom'?y-h:y;
  return `<image href="${art(k)}" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${extra}/>`;
}
let T=THEMES.day;

/* ---------- 静态装饰：每套配色只生成一次 ---------- */
const DECO_CACHE={};
function deco(){
  const key=themeName();if(DECO_CACHE[key])return DECO_CACHE[key];
  const r=rnd(42);let stars='',ring='',bubbles='';
  if(key==='night')for(let i=0;i<60;i++){const x=r()*1200,y=r()*100,s=r()<.15?1.6:1;stars+=`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s}" fill="${T.star}" opacity="${(.2+r()*.5).toFixed(2)}"/>`}
  for(let i=0;i<26;i++){const x=40+r()*1120,y=WATER+60+r()*420,s=r()<.3?3.2:2.2;bubbles+=`<circle class="bub" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s}" fill="none" stroke="${T.bubble}" stroke-width="1.2" style="animation-delay:${(-r()*6).toFixed(1)}s;animation-duration:${(5+r()*4).toFixed(1)}s"/>`}
  return DECO_CACHE[key]={stars,ring,bubbles};
}
/* 极光：天空里三条柔和的光带（白天很淡，黑夜更明显），只做装饰 */
function aurora(){
  const A=T.aurora;if(!A)return '';
  const band=(y,amp,ph,i)=>{let d=`M-300 ${y}`;for(let x=-300;x<=1500;x+=150){const yy=y+Math.sin((x/1200)*Math.PI*2+ph)*amp;d+=` L${x} ${yy.toFixed(1)}`}return d};
  return `<defs><filter id="auroraBlur" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="9"/></filter>
    ${A.map(([c],i)=>`<linearGradient id="aur${i}" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".3" stop-color="${c}"/><stop offset=".7" stop-color="${A[(i+1)%A.length][0]}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`).join('')}</defs>
    <g filter="url(#auroraBlur)">${A.map(([c,o],i)=>`<path d="${band(34+i*20,10+i*4,i*1.7,i)}" fill="none" stroke="url(#aur${i})" stroke-width="${16-i*3}" stroke-linecap="round" opacity="${o}"/>`).join('')}</g>`;
}
function pixelMound(x,y,w,h){
  return `<path class="mound" d="M${x-w} ${y} C${x-w*.6} ${y-h*.9} ${x-w*.2} ${y-h*1.25} ${x+w*.05} ${y-h*1.1} C${x+w*.35} ${y-h*.95} ${x+w*.6} ${y-h*.6} ${x+w} ${y} Z" fill="#ffffff" stroke="${T.bergStroke}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M${x+w*.05} ${y-h*1.1} C${x+w*.35} ${y-h*.95} ${x+w*.6} ${y-h*.6} ${x+w} ${y} L${x+w*.15} ${y} Z" fill="${T.mound}" opacity=".22"/>`;
}
const ISLAND_CACHE={};

/* ---------- 冰台位置 ---------- */
function slot(i,n){
  if(n<=1)return {x:PLATE.cx,y:PLATE.cy+PLATE.ry,k:1,c:1,fade:1};
  let th=((i-state.rot)*2*Math.PI/n)%(2*Math.PI);
  if(th>Math.PI)th-=2*Math.PI;if(th<=-Math.PI)th+=2*Math.PI;
  const c=Math.cos(th), u=Math.abs(th)/Math.PI;
  const x=PLATE.cx+Math.sign(th)*PLATE.rx*Math.pow(u,.8);
  let fade=1;if(state.rotating&&u>.85)fade=Math.max(0,(1-u)/.15);
  return {x,y:PLATE.cy+PLATE.ry*c,k:.45+.55*(1+c)/2,c,fade};
}
function bergShape(x,base,s,h,seed){
  const r=rnd(seed),j=v=>v*(0.86+r()*0.28);
  const top=[[x-s,base],[x-s*.72,base-j(h*.42)],[x-s*.38,base-j(h*.76)],[x-s*.06,base-h],[x+s*.22,base-j(h*.7)],[x+s*.5,base-j(h*.82)],[x+s*.8,base-j(h*.36)],[x+s,base]];
  return {top,shade:[top[3],top[4],top[5],top[6],top[7],[x+s*.15,base]],ridge:[top[0],top[1],top[2],top[3]]};
}
function bergSize(b,k){
  let s=(54+Math.min(b.count,8)*7.5)*(b.kind==='core'?1.22:1)*k;
  if(k>.995) s*=1.1;
  if(EMBED) s*=1.12;
  return {s,h:s*1.25};
}
function underBody(x,s,d){
  const W=WATER;
  return [[x-s*1.05,W],[x-s*1.42,W+90*d],[x-s*1.15,W+230*d],[x-s*.55,W+330*d],[x+s*.12,W+370*d],[x+s*.85,W+290*d],[x+s*1.36,W+150*d],[x+s*1.05,W]];
}

function drawBerg(b,i,n,isC){
  const sl=slot(i,n);
  const {s}=bergSize(b,sl.k), x=sl.x, base=sl.y;
  const key='berg-'+(i%5), [W,H]=ART[key], w=s*2.35, h=w*H/W;
  const op=((.55+.45*(1+sl.c)/2)*sl.fade).toFixed(2);
  let g=`<ellipse cx="${x}" cy="${base-2}" rx="${w*.46}" ry="${w*.06}" fill="${T.shadow[0]}" opacity="${T.shadow[1]}"/>
    ${img(key,x,base+w*.02,w,'class="above" preserveAspectRatio="none"')}`;
  const fs=(11+5*sl.k).toFixed(1);
  const shortName=window.KB_LIVE_MODEL&&b.name.length>12?b.name.slice(0,11)+'…':b.name;
  g+=`<text class="lbl" x="${x}" y="${base-h-(isC?14:6)}" text-anchor="middle" font-size="${fs}" font-weight="600"><title>${esc(b.name)}</title>${esc(shortName)}</text>`;
  const cls=`berg ${isC?'cur':''} ${isC&&state.landPop?'land':''}`;
  return {z:sl.c,svg:`<g class="${cls}" data-i="${i}" opacity="${op}">${g}</g>`,w,h};
}

/* 每座冰山都有水下部分；C 位冰山最亮，下潜后展开三层剖面 */
function drawUnderAll(F,ci,n){
  let o='';
  F.bergs.map((b,i)=>({b,i,sl:slot(i,n)})).sort((a,b)=>a.sl.c-b.sl.c).forEach(({b,i,sl})=>{
    const isC=i===ci&&!state.rotating;
    const {s}=bergSize(b,sl.k), d=isC?1.25:.55+.5*sl.k;
    const w=s*2.5, h=370*d;
    const op=isC?(state.dive?.7:.95):(.3+.4*(1+sl.c)/2)*sl.fade*(state.dive?.45:1);
    o+=`<image href="${art('under')}" x="${(sl.x-w/2).toFixed(1)}" y="${WATER-6}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="none" opacity="${op.toFixed(2)}" pointer-events="none"/>`;
  });
  return o;
}
function drawBands(b,i,n){
  const sl=slot(i,n),{s:bs}=bergSize(b,sl.k);
  const half=Math.max(190,bs*1.25)+26, L0=(EMBED?VB.x:0)+36, R1=(EMBED?VB.x+(VB.we||VB.w):1200)-36;
  const cw=Math.min(420,sl.x-half-L0), lx=sl.x-half-cw, rx=sl.x+half;
  const top=WATER+18, bot=EMBED?Math.max(WATER+460,Math.min(VB.dive+VB.h-30,WATER+760)):WATER+462, bh=(bot-top)/3;
  let o='';
  BANDS.map((B,li)=>({...B,y0:top+li*bh})).forEach((L,li)=>{
    const items=b.under[L.k];
    if(li)o+=`<line x1="${L0-20}" x2="${R1+20}" y1="${L.y0}" y2="${L.y0}" stroke="${T.line[0]}" stroke-opacity="${T.line[1]}" stroke-dasharray="2 6"/>`;
    o+=`<text class="band" x="${lx}" y="${L.y0+24}">${L.name}${items.length?' · '+items.length:''}</text>`;
    if(!items.length){o+=`<text x="${lx}" y="${L.y0+58}" font-size="13" fill="${T.empty}">这一层暂时没有内容</text>`;return}
    const show=items.length>4?3:items.length;
    items.slice(0,show).forEach((it,k)=>{
      const left=k%2===0,row=Math.floor(k/2),cx=left?lx:rx,cy=L.y0+38+row*58,w=cw;
      const max=Math.max(10,Math.floor((w-40)/14));
      const maxSrc=Math.max(12,Math.floor((w-36)/11.5));
      const t=it.t.length>max?it.t.slice(0,max-1)+'…':it.t;
      const srcStr=String(it.src||'');
      const srcShort=srcStr.length>maxSrc?srcStr.slice(0,maxSrc-1)+'…':srcStr;
      o+=`<g class="uitem" ${it.post?`data-post="${esc(it.post)}"`:'data-demo="1"'}>
        <rect x="${cx}" y="${cy}" width="${w}" height="46" rx="10" fill="${T.card.fill}" fill-opacity=".94" stroke="${it.gem?T.card.gem:T.card.stroke}" stroke-opacity="${it.gem?1:T.card.so}" stroke-width="${it.gem?1.6:1}"/>
        <rect x="${cx}" y="${cy+8}" width="3" height="30" fill="${it.gem?T.card.gem:T.card.bar}"/>
        <text x="${cx+16}" y="${cy+20}" font-size="14" fill="${T.card.text}">${it.gem?'✨ ':''}${esc(t)}</text>
        <text x="${cx+16}" y="${cy+37}" font-size="11.5" fill="${T.card.src}">${esc(srcShort)}</text></g>`;
    });
    if(items.length>show)o+=`<g class="umore" data-more="1"><rect x="${rx}" y="${L.y0+96}" width="${cw}" height="46" rx="10"/><text x="${rx+cw/2}" y="${L.y0+124}" text-anchor="middle">还有 ${items.length-show} 条</text></g>`;
  });
  return o;
}

function drawHorizon(){
  let o='';
  const isl=(key,x0,l1,l2,attrs,n)=>{const x=ix(x0);return `<g ${attrs}><rect x="${x-80}" y="${HORIZON-58}" width="160" height="70" fill="transparent"/>
      ${img('isle-'+n,x,HORIZON+8,96,'class="mound"')}
      <text class="isl-l1" x="${x}" y="${HORIZON-42}" text-anchor="middle">${l1}</text>
      <text class="isl-l2" x="${x}" y="${HORIZON-20}" text-anchor="middle">${l2}</text></g>`};
  if(window.KB_LIVE_MODEL){
    (window.KB_LIVE_MODEL.relatedIslands||[]).forEach((I,j)=>{
      const qShort=I.q.length>14?I.q.slice(0,13)+'…':I.q;
      o+=isl(I.key,I.x,`${esc(I.dir)} · ${esc(I.hint)}`,esc(qShort),`class="isl" data-isl="${esc(I.key)}"`,j%4+1);
    });
    return o;
  }
  if(state.field==='main'){
    ISL_ORDER.forEach((k,j)=>{const I=ISLANDS[k];o+=isl(k,I.x,`${I.dir} · ${I.hint}`,esc(I.q),`class="isl" data-isl="${k}"`,j%4+1)});
    o+=`<g class="fog"><rect x="530" y="${HORIZON-50}" width="140" height="62" fill="transparent"/>${img('fog',600,HORIZON+10,130)}
      <text class="isl-l1" x="600" y="${HORIZON-42}" text-anchor="middle">迷雾 · 还没人答好</text>
      <text class="isl-l2" x="600" y="${HORIZON-20}" text-anchor="middle">去知乎提问</text></g>`;
  } else {
    o+=isl('back',150,'◀ 返回来时的冰原',esc(MAIN_Q.length>10?MAIN_Q.slice(0,10)+'…':MAIN_Q),`class="isl" data-back="1"`,1);
  }
  return o;
}

function renderMap(){
  T=THEMES[themeName()];const D=deco();
  const BX=Math.min(-80,VB.x-10),BW=Math.max(1280,VB.x+VB.w+10)-BX,DH=Math.max(560,(EMBED?VB.dive+VB.h:0)-WATER+10);
  const F=window.KB&&window.KB.live&&!window.KB_LIVE_MODEL?null:getField(), n=F&&F.bergs?F.bergs.length:0, ci=n?curIdx():0, svg=$('#map');
  let o=`<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sky[0]}"/><stop offset=".6" stop-color="${T.sky[1]}"/><stop offset="1" stop-color="${T.sky[2]}"/></linearGradient>
    <linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.far[0]}"/><stop offset=".35" stop-color="${T.far[1]}"/><stop offset="1" stop-color="${T.far[2]}"/></linearGradient>
    <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.deep[0]}"/><stop offset=".5" stop-color="${T.deep[1]}"/><stop offset="1" stop-color="${T.deep[2]}"/></linearGradient>
    <linearGradient id="iceTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8e8ee"/></linearGradient>
    <linearGradient id="iceShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.shade[0]}" stop-opacity="${T.shade[1]}"/><stop offset="1" stop-color="${T.shade[2]}" stop-opacity="${T.shade[3]}"/></linearGradient>
    <linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdeee9" stop-opacity=".5"/><stop offset="1" stop-color="#7fb8cc" stop-opacity=".03"/></linearGradient>
    <linearGradient id="underC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2f0f0" stop-opacity=".8"/><stop offset=".7" stop-color="#9cc8d6" stop-opacity=".25"/><stop offset="1" stop-color="#7fb8cc" stop-opacity=".05"/></linearGradient>
    <radialGradient id="plateG" cx=".5" cy=".35" r=".65"><stop offset="0" stop-color="${T.plate[0]}"/><stop offset="1" stop-color="${T.plate[1]}"/></radialGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${T.sun[0]}" stop-opacity="1"/><stop offset="1" stop-color="${T.sun[0]}" stop-opacity="0"/></radialGradient>
    <pattern id="dot" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="2.2" height="2.2" fill="#ffffff"/></pattern>
    <pattern id="seaDot" width="10" height="12" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#ffffff"/></pattern>
    <pattern id="dotB" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="2.2" height="2.2" fill="#6f9fd8"/></pattern>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="7" result="b"/><feFlood flood-color="${T.glow[0]}" flood-opacity="${T.glow[1]}"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect x="-1500" y="-800" width="4200" height="1000" fill="${T.bg}"/><rect x="-1500" y="${HORIZON}" width="4200" height="${WATER-HORIZON}" fill="url(#far)"/>
  <image href="${art('sky')}" x="${BX}" y="${HORIZON-226}" width="${BW}" height="${WATER-HORIZON+226+4}" preserveAspectRatio="none" pointer-events="none"/>
  ${themeName()==='night'?`<g class="px-sky aurora" pointer-events="none">${aurora()}</g><g class="px-sky">${D.stars}</g>`:''}
  ${img('bird',300,HORIZON-58,26,'class="deco bird" pointer-events="none"')}${img('bird',338,HORIZON-70,18,'class="deco bird b2" pointer-events="none"')}`;
  o+=`<g class="px-far">${drawHorizon()}</g>`;
  // 水下
  o+=`<rect x="-1500" y="${WATER}" width="4200" height="560" fill="url(#deep)"/><rect x="-1500" y="${WATER+DH-10}" width="4200" height="900" fill="${T.seabed}"/>
      <image href="${art('deep')}" x="${BX}" y="${WATER}" width="${BW}" height="${DH}" preserveAspectRatio="none" pointer-events="none"/>
      ${img('fish',150,WATER+250,34,'class="deco fish" pointer-events="none"')}${img('fish',1040,WATER+380,26,'class="deco fish f2" pointer-events="none" transform="scale(-1,1)" transform-origin="1040 '+(WATER+370)+'"')}`;
  o+=`<g class="bubbles" pointer-events="none">${D.bubbles}</g>`;
  const {cx,cy,rx,ry}=PLATE;
  const pw=(rx+48)*2, ph=pw*ART.plate[1]/ART.plate[0];
  if(!n){
    o+=`<image href="${art('plate')}" x="${cx-pw/2}" y="${(cy-ph*.47).toFixed(1)}" width="${pw}" height="${ph.toFixed(1)}" preserveAspectRatio="none" pointer-events="none"/>`;
    svg.innerHTML=o;
    return;
  }
  o+=drawUnderAll(F,ci,n);
  if(state.dive&&!state.rotating)o+=drawBands(F.bergs[ci],ci,n);
  else if(!state.rotating){
    const b=F.bergs[ci];
    const sl=slot(ci,n),{s:bs}=bergSize(b,sl.k),tx=sl.x+bs*1.25+14;
    BANDS.forEach((L,li)=>{const c=b.under[L.k].length,y=WATER+104+li*40,lab=L.name.split(' · ')[0];
      o+=`<g class="upeek" data-dive="1"><rect x="${tx}" y="${y-15}" width="${c?84:78}" height="28" rx="14"/><circle cx="${tx+15}" cy="${y-1}" r="4.5" fill="${['#7fd0c8','#5c9fd0','#3d6aa8'][li]}"/><text x="${tx+26}" y="${y+4}" class="upk">${lab} ${c}</text></g>`;});
  }
  // 冰台
  { o+=`<clipPath id="aboveW"><rect x="-3000" y="-1000" width="7000" height="${WATER+1002}"/></clipPath><image ${state.dive?'clip-path="url(#aboveW)"':''} href="${art('plate')}" x="${cx-pw/2}" y="${(cy-ph*.47).toFixed(1)}" width="${pw}" height="${ph.toFixed(1)}" preserveAspectRatio="none" pointer-events="none"/>`; }
  F.bergs.map((b,i)=>drawBerg(b,i,n,i===ci&&!state.rotating)).sort((a,b)=>a.z-b.z).forEach(x=>o+=x.svg);
  // 水面线
  o+=`${img('chunk',70,WATER+10,58,'class="deco" pointer-events="none"')}${img('chunk',1135,WATER+12,46,'class="deco" pointer-events="none"')}`;
  if(state.dive&&!state.rotating){const b=F.bergs[ci];o+=`<text class="dcap" x="600" y="${WATER+0}" text-anchor="middle" dy="-8">${esc(b.name)} · 水下</text>`}
  // 刘看山
  if(!state.rotating){
    const b=F.bergs[ci],sl=slot(ci,n),{s,h}=bergSize(b,sl.k);
    const fw=60,fh=fw*ART.fox[1]/ART.fox[0];
    o+=`<g id="mapFox" style="transform:translate(${(sl.x+s*1.05).toFixed(1)}px,${(sl.y-fh+4).toFixed(1)}px)" pointer-events="none"><g class="${state.foxHop?'hop':''}"><image href="${art('fox')}" width="${fw}" height="${fh.toFixed(1)}"/></g></g>`;
    state.foxHop=false;
  }
  state.landPop=false;
  svg.innerHTML=o;
}

/* ---------- 转动冰台 ---------- */
function animateRot(target,done){
  const from=state.rot,t0=performance.now();state.rotating=true;$('#focus').classList.add('hide');
  function step(t){
    const k=Math.min(1,(t-t0)/560),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
    state.rot=from+(target-from)*e;
    if(k<1){renderMap();requestAnimationFrame(step)}
    else{state.rot=target;state.rotating=false;state.foxHop=true;state.landPop=true;renderMap();updateFocus();
      const b=curBerg();addTrail(`${b.emoji} ${b.name}`);renderRoute();
      if($('#panel').classList.contains('open'))openBerg(curIdx());
      bus.emit('rotated',curBerg());done&&done()}
  }
  requestAnimationFrame(step);
}
function rotateBy(d){if(state.rotating||!FIELD||!FIELD.bergs||FIELD.bergs.length<=1)return;animateRot(Math.round(state.rot)+d)}
function rotateTo(i,done){
  if(state.rotating)return;const n=FIELD&&FIELD.bergs?FIELD.bergs.length:0;
  if(n<=1){done&&done();return}
  let d=((i-curIdx())%n+n)%n;if(d>n/2)d-=n;
  if(!d){done&&done();return}
  animateRot(Math.round(state.rot)+d,done);
}

/* ---------- 下潜 ---------- */
function animateView(toY){
  const from=state.vbY,t0=performance.now();
  function step(t){const k=Math.min(1,(t-t0)/700),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;setVB(from+(toY-from)*e);if(k<1)requestAnimationFrame(step)}
  requestAnimationFrame(step);
}
function setDive(on){
  if(state.dive===on)return;
  state.dive=on;$('#diveBtn').classList.toggle('on',on);$('#diveBtn').textContent=on?'⬆ 浮出水面':'🫧 下潜';
  renderMap();updateFocus();animateView(on?vbDive():vb0());renderRoute();
  if(on)addTrail(`🫧 ${curBerg().name} · 水下`);
  bus.emit('dive',on);
}

/* ---------- 航行到另一块冰原 ---------- */
function sail(key,label){
  const svg=$('#map'),x=key==='main'?150:ISLANDS[key].x;
  closePanel(true);setDive(false);
  svg.style.transition='opacity .45s, transform .45s';svg.style.transformOrigin=`${x/12}% 30%`;
  svg.style.transform='scale(2.2)';svg.style.opacity='0';
  setTimeout(()=>{
    state.field=key;state.rot=0;state.opened=false;setVB(vb0());
    if(key==='main'){state.route=[state.route[0]]}else{const at=state.route.findIndex(r=>r.field===key);if(at>=0)state.route=state.route.slice(0,at+1);else state.route.push({field:key,label})}
    svg.style.transition='none';svg.style.transform='scale(.85)';state.foxHop=true;renderMap();updateFocus();renderRoute();
    state.visited.add(key);
    setTimeout(()=>{svg.style.transition='opacity .45s, transform .45s';svg.style.transform='none';svg.style.opacity='1';bus.emit('sail',key)},30);
  },460);
  addTrail(key==='main'?'⛵ 回到：'+MAIN_Q:`⛵ ${ISLANDS[key].dir}：${ISLANDS[key].q}`);
}

/* ---------- C 位信息卡：立场用带文字的刻度条表达，不再用冰山颜色 ---------- */
function updateFocus(){
  const b=curBerg(), fc=$('#focus');
  const nUnder=BANDS.reduce((a,L)=>a+b.under[L.k].length,0);
  const pos=Math.round((Math.max(-1,Math.min(1,b.mean))+1)/2*100);
  const split=b.cons<.55;
  fc.innerHTML=`<div class="ft"><b>${b.emoji} ${esc(b.name)}</b><span class="meta">${b.count} 帖</span>${split?'<span class="flag">分歧大</span>':''}</div>
    <p>${esc(b.conclusion)}</p>
    <div class="stance" aria-label="立场倾向：${SLABEL[sKey(b.mean)]}，共识度 ${Math.round(b.cons*100)}%">
      <span>${(window.KB_ENDS||['不值得','值得'])[0]}</span><div class="track"><i style="left:${pos}%"></i></div><span>${(window.KB_ENDS||['不值得','值得'])[1]}</span>
      <em>共识 ${Math.round(b.cons*100)}%</em>
    </div>
    <div class="acts"><button class="btn lime" data-act="open">📂 打开文件夹</button><button class="btn glass" data-act="dive">🫧 下潜 · 水下 ${nUnder} 条</button></div>`;
  fc.classList.toggle('hide',state.dive||state.rotating||$('#panel').classList.contains('open'));
}
