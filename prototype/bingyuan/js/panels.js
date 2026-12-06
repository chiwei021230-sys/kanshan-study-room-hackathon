/* ===================== 分类文件夹面板 ===================== */
function hits(p,cid){const kw=(CLUSTERS[cid]||{}).kw||[];return kw.filter(k=>(p.title+p.body).includes(k)).slice(0,3)}
function card(p,cid){
  const h=hits(p,cid);
  return `<div class="pcard" data-post="${p.id}">
    <div class="pt">${esc(p.title)}</div>
    <div class="pm">${esc(p.author)} · ${esc(p.role)} · 👍 ${fmt(p.votes)}${p.verified?'<span class="tag v">认证</span>':''}${p.lived?'<span class="tag l">亲历</span>':''}</div>
    ${h.length?`<div class="reason">📁 「${h.join('」「')}」</div>`:''}</div>`;
}
function litem(it){
  return `<div class="litem ${it.gem?'gem':''}" ${it.post?`data-post="${it.post}"`:'data-demo="1"'}>
    <div>${it.gem?'<span class="gemtag">✨ 被低估</span>':''}${esc(it.t)}</div><small>${esc(it.src)}</small></div>`;
}
function openPanel(html){const pn=$('#panel');pn.innerHTML=html;pn.classList.add('open');pn.scrollTop=0;$('#focus').classList.add('hide')}
function closePanel(silent){$('#panel').classList.remove('open');if(!silent){renderMap();updateFocus()}}

const CORE_POINTS=[['目标岗位（研发 / 算法 / 医药 / 高校）硬性要求硕士 → 值得考',['p5','p8']],['读研真正的成本是 2-3 年的机会成本，不只是学费',['p2','p3']],['为了逃避就业而考研，是最被劝退的情况',['p14','p1']],['选对导师比选学校更重要（这一条多来自评论区）',['p1','p9']]];

function openBerg(i){
  const b=FIELD.bergs[i];state.opened=true;
  const col=COLORS[sKey(b.mean)], main=state.field==='main';
  const above=main&&typeof b.above[0]==='object'
    ? b.above.map(p=>card(p,b.id)).join('')
    : b.above.map(t=>`<div class="pcard" data-demo="1"><div class="pt">${esc(t)}</div></div>`).join('');
  const points=main&&b.kind==='core'
    ? `<div class="sec"><h3>📌 要点</h3>${CORE_POINTS.map((x,k)=>`<div class="kp"><span class="n">${k+1}</span><div>${x[0]}<br>${x[1].map(id=>`<span class="src" data-post="${id}">🔗 ${esc(P(id).author)}</span>`).join('')}</div></div>`).join('')}</div>`:'';
  const layers=BANDS.map((L,k)=>{const items=b.under[L.k];
    return `<div class="layer l${k}"><h4>${L.name}<span>${items.length}</span></h4>${items.map(litem).join('')||'<p class="empty">这一层暂时没有内容</p>'}</div>`}).join('');
  openPanel(`<div class="ph"><button class="close" aria-label="关闭">✕</button><h2>${b.emoji} ${esc(b.name)}</h2>
    <div class="concl">${esc(b.conclusion)}</div>
    <div class="metrics"><span>讨论量 <b>${b.count}</b> 帖</span><span>共识度 <b>${Math.round(b.cons*100)}%</b></span><span>立场 <b style="color:${col}">${SLABEL[sKey(b.mean)]}</b></span></div></div>
    ${points}
    <div class="sec"><h3>☀️ 水上 · 主流讨论<button class="info down" aria-label="社区已经顶上来的内容：高赞、认证答主、被多篇回答反复提到的观点"></button></h3>${above}</div>
    <div class="sec under"><h3>🫧 水下<button class="info down" aria-label="有价值但被埋住的内容：越往下越小众、越具体。✨ = 赞少但特别有用"></button></h3>${layers}</div>`);
}

/* ===================== 迷雾：信息缺口 ===================== */
function openGap(){
  addTrail('☁ 迷雾');
  showModal(`<div style="text-align:center">${fox(110)}<h2 style="margin:0">☁ 这片海域还在迷雾里</h2></div>
    <div class="concl" style="margin-top:14px">在“考研”相关讨论中，<b>“非全日制硕士的真实就业情况”</b> 被多次问到，但几乎没有高质量回答。</div>
    <div class="cmt hit"><span class="fl">证据</span>《家里条件一般，考研是不是一种奢侈？》第 6 楼：“现在很多公司也开始认非全了吗？好像一直没人说清楚”<span class="to">→ 相关讨论 3 处，高质量回答 0 条</span></div>
    <div style="margin-top:14px;display:flex;gap:10px"><button class="btn" id="askBtn">✍️ 去知乎提问</button><button class="btn ghost" data-close>先不了</button></div>`);
  $('#askBtn').onclick=()=>{hideModal();toast('已带入问题：“非全日制硕士的真实就业情况如何？”（Demo）')};
}

/* ===================== 帖子详情 ===================== */
function openPost(id){
  const p=P(id);addTrail('📄 '+p.title.slice(0,10)+'…');
  const priKw=(CLUSTERS[p.primary]||{}).kw||[];
  const otherKw=[...new Set(p.comments.filter(c=>c.mount).flatMap(c=>CLUSTERS[c.mount].kw))].filter(k=>!priKw.includes(k));
  let body=esc(p.body);
  priKw.forEach(k=>body=body.split(k).join(`<mark class="pri">${k}</mark>`));
  otherKw.forEach(k=>{if(!body.includes('>'+k+'<'))body=body.split(k).join(`<mark>${k}</mark>`)});
  const folders=[`<span class="chip" data-berg="${p.primary}">📁 ${CLUSTERS[p.primary].emoji} ${CLUSTERS[p.primary].name}（主归属）</span>`]
    .concat(p.comments.filter(c=>c.mount).map(c=>`<span class="chip dash" data-berg="${c.mount}">🫧 ${CLUSTERS[c.mount].emoji} ${CLUSTERS[c.mount].name}（${c.f} 楼评论）</span>`));
  showModal(`<h2>${esc(p.title)}</h2>
    <div class="pm">${esc(p.author)} · ${esc(p.role)} · 👍 ${fmt(p.votes)}${p.verified?'<span class="tag v">认证</span>':''}${p.lived?'<span class="tag l">亲历</span>':''}${p.gem?'<span class="tag g">✨ 被低估</span>':''} · ${p.type}</div>
    <div class="chips" style="margin-top:12px">${folders.join('')}<button class="info" aria-label="蓝色高亮 = 主归属的分类依据；黄色高亮 = 其他分类命中"></button></div>
    <div class="body">${body}</div>
    ${p.links.length?`<div style="margin-top:12px;font-size:13px">🔗 帖子关系：${p.links.map(l=>`<span class="src" data-post="${l.to}">${l.rel} →《${esc(P(l.to).title.slice(0,14))}…》</span>`).join('')}</div>`:''}
    <h3 style="font-size:15px;margin:18px 0 4px">💬 评论区</h3>
    ${p.comments.map(c=>`<div class="cmt ${c.mount?'hit':''}"><span class="fl">${c.f} 楼 · ${esc(c.u)}</span>${esc(c.t)}${c.mount?`<span class="to">→ 归入 ${CLUSTERS[c.mount].emoji} ${CLUSTERS[c.mount].name}</span>`:''}</div>`).join('')}
    <div style="margin-top:14px"><button class="btn ghost" data-berg="${p.primary}">🗺 在冰原中定位</button></div>`);
}
function showModal(h){const m=$('#modal');m.innerHTML=`<div class="mbox"><button class="close" data-close aria-label="关闭">✕</button>${h}</div>`;m.classList.remove('hidden')}
function hideModal(){$('#modal').classList.add('hidden')}

/* ===================== 航线 ===================== */
function addTrail(label){const last=state.trail[state.trail.length-1];if(last&&last.label===label)return;state.trail.push({label})}
/* 航线小地图：五个节点对应远方冰岛的位置，走过的点亮、路上留下脚印 */
function renderRoute(){
  const b=curBerg(),order=['up','par','main','opp','down'],mid=2;
  const lit=k=>state.visited.has(k);
  const walked=(a,c)=>{const far=Math.abs(a-mid)>Math.abs(c-mid)?a:c;return order.some((k,x)=>lit(k)&&(far<mid?x<=far:x>=far))};
  const isle='<svg class="mm-i" viewBox="0 0 14 8" aria-hidden="true"><rect x="5" y="0" width="3" height="3"/><rect x="2" y="3" width="3" height="3"/><rect x="5" y="3" width="3" height="3"/><rect x="8" y="3" width="3" height="3"/><rect x="0" y="6" width="14" height="2"/></svg>';
  const node=(k,ix)=>{const here=state.field===k,I=ISLANDS[k];
    return `<button class="mm-n ${here?'here':lit(k)?'seen':''}" data-sail="${k}" title="${esc(k==='main'?MAIN_Q:I.dir+'：'+I.q)}" aria-label="${here?'当前所在：':'航行到：'}${esc(k==='main'?MAIN_Q:I.dir+' '+I.q)}">${here?'<span class="mm-fox">'+fox(16)+'</span>':isle}<span>${k==='main'?'起点':I.dir}</span></button>`};
  $('#trail').innerHTML=`<b>🧭 航线</b><div class="mm">`+order.map((k,ix)=>(ix?`<span class="mm-c ${walked(ix-1,ix)?'walked':''}"></span>`:'')+node(k,ix)).join('')+
    `</div><span class="now">📍 ${b.emoji} ${esc(b.name)}${state.dive?' · 水下':''}</span><span class="cnt">已探索 ${state.trail.length} 处 · 点亮 ${state.visited.size}/5 片冰原</span>`;
}
document.addEventListener('click',e=>{const n=e.target.closest('[data-sail]');if(!n)return;const k=n.dataset.sail;if(k===state.field)return;sail(k,k==='main'?undefined:ISLANDS[k].q)});

/* 从帖子 / 摘要跳回主冰原的某座冰山 */
function goBerg(id){
  hideModal();document.querySelector('.tabs button[data-tab="map"]').click();
  const open=()=>{const i=ORDER.indexOf(id);if(i<0)return;rotateTo(i,()=>openBerg(i));};
  if(state.field!=='main'){sail('main');setTimeout(open,1000)}else open();
}
