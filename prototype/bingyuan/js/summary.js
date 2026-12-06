/* ===================== AI 图形摘要 ===================== */
const STEPS=[
  ['n0','先问自己：你想去的岗位，是不是硬性要求硕士？HR 们说，研发、算法、医药、高校基本都是门槛。'],
  ['n1','如果是 —— 那就值得考。但评论区反复提醒：选对导师比选学校更重要。'],
  ['n2','如果不是，再诚实地问一句：我是不是只想逃避找工作？'],
  ['n3','如果是逃避，这是被劝退最多的情况。先实习、先就业试水，三年后才不会同样迷茫。'],
  ['n4','如果不是逃避，就算一笔账：你能不能承受 2-3 年的机会成本？'],
  ['n5','能承受，可以考，但同时准备一份就业保底，实习比论文更重要。'],
  ['n6','承受不了，也不用焦虑：先工作，之后可以考在职 / 非全，或转向考公。']
];
let stepI=-1;
function renderSummary(){
  const all=POSTS;const l=all.filter(p=>p.stance<-0.25),r=all.filter(p=>p.stance>0.25),m=all.filter(p=>Math.abs(p.stance)<=0.25);
  const pct=x=>Math.round(x.length/all.length*100);
  const src=ids=>`<div style="margin-top:4px">${ids.map(id=>`<span class="src" data-post="${id}">${esc(P(id).author)}</span>`).join('')}</div>`;
  $('#sumwrap').innerHTML=`
  <div class="card"><h3>🌳 该不该考研？<button class="info" aria-label="决策类问题自动生成决策树；节点下的蓝色名字可点开原帖溯源"></button></h3>
   <div class="tree"><ul><li><div class="node q" id="n0">目标岗位是否硬性要求硕士？</div>
     <ul>
      <li><span class="edge">是</span><div class="node good" id="n1"><b>✅ 值得考</b><p>优先选对导师，其次是院校平台</p>${src(['p5','p8','p1'])}</div></li>
      <li><span class="edge">否</span><div class="node q" id="n2">主要动机是逃避就业？</div>
        <ul>
          <li><span class="edge">是</span><div class="node warn" id="n3"><b>⚠️ 慎重</b><p>先实习 / 就业试水，避免三年后同样迷茫</p>${src(['p14','p17'])}</div></li>
          <li><span class="edge">否</span><div class="node q" id="n4">能承受 2-3 年机会成本？</div>
            <ul>
              <li><span class="edge">能</span><div class="node good" id="n5"><b>✅ 可以考</b><p>同时准备就业保底，读研期间争取实习</p>${src(['p18','p6'])}</div></li>
              <li><span class="edge">不能</span><div class="node tip" id="n6"><b>💡 先工作</b><p>之后考在职 / 非全，或考虑考公</p>${src(['p3','p4','p16'])}</div></li>
            </ul></li>
        </ul></li>
     </ul></li></ul></div>
   <div class="explain">${fox(84,"think")}<div class="say" id="say" aria-live="polite"></div>
     <div style="display:flex;flex-direction:column;gap:6px"><button class="btn" id="nextStep">▶ 刘看山讲解</button><button class="btn ghost" id="makeCard">🖼 生成一图读懂</button></div></div>
  </div>
  <div class="card"><h3>🌈 观点光谱<button class="info" aria-label="每个点是一条回答，位置代表立场，点击查看原文"></button></h3>
   <div class="spec"><div class="bar"></div>
     ${all.map(p=>`<div class="dot" data-post="${p.id}" title="${esc(p.title)}" style="left:${(p.stance+1)/2*100}%;top:${22+((parseInt(p.id.slice(1))%3)-1)*14}px;background:${COLORS[sKey(p.stance)]}"></div>`).join('')}
     <div class="end" style="left:0;color:#c76a00">学历贬值</div><div class="end" style="right:0;color:#3f6fc0">学历门槛</div></div>
   <div class="spec3" style="margin-top:34px">
     <div style="background:#fff4ea"><b style="color:#c76a00">${pct(l)}%</b>不值得 · 机会成本、内卷</div>
     <div style="background:#f4ecfd"><b style="color:#7a3fc0">${pct(m)}%</b>看情况 · 行业、导师、规划</div>
     <div style="background:#e9f2f4"><b style="color:#3f6fc0">${pct(r)}%</b>值得 · 岗位门槛、晋升</div>
   </div></div>
  <div class="card"><h3>📊 更多图形<button class="info" aria-label="按问题类型自动切换：对比类 → 对比表 / 雷达图；经验类 → 时间线；知识类 → 概念关系图"></button></h3>
   <div class="grid2" style="margin-top:12px"><div><b style="font-size:14px">⏱ 备考时间线</b>
     <div style="display:flex;margin-top:10px;font-size:12px;text-align:center">${[['3-6月','打基础','#d3e7ec'],['7-9月','强化+专业课','#b1d1de'],['10-11月','刷真题','#8fbbd0'],['12月','模考+政治','#4f8fe0']].map(x=>`<div style="flex:1;background:${x[2]};padding:10px 4px;border-right:2px solid #fff">${x[0]}<br><b>${x[1]}</b></div>`).join('')}</div>${src(['p11'])}</div>
    <div><b style="font-size:14px">⚖️ 考研 vs 直接工作</b>
     <table style="width:100%;font-size:13px;margin-top:8px;border-collapse:collapse">
      ${[['3 年支出','约 8-10 万','0'],['放弃的收入','25-35 万','—'],['起薪','高 15-25%','基准'],['5 年后','研发岗晋升更快','实习/项目经验多']].map(r=>`<tr><td style="padding:5px;border-bottom:1px solid #e5edf7;color:#64748b">${r[0]}</td><td style="padding:5px;border-bottom:1px solid #e5edf7">${r[1]}</td><td style="padding:5px;border-bottom:1px solid #e5edf7">${r[2]}</td></tr>`).join('')}
     </table>${src(['p2','p6'])}</div></div></div>`;
  stepI=-1;
  $('#nextStep').onclick=()=>{document.querySelectorAll('.node').forEach(n=>n.classList.remove('lit'));stepI=(stepI+1)%STEPS.length;const [n,t]=STEPS[stepI];$('#'+n).classList.add('lit');$('#say').textContent='🦊 '+t;$('#nextStep').textContent=stepI===STEPS.length-1?'重新讲解 ↺':`下一步 ▶（${stepI+1}/${STEPS.length}）`};
  $('#makeCard').onclick=makeCard;
}
function makeCard(){
  showModal(`<div class="onepic"><div style="display:flex;align-items:center;gap:10px">${fox(64)}<div><div style="font-size:12px;color:#64748b">看山冰原 · 一图读懂</div><div style="font-size:20px;font-weight:700">2027 年还值得考研吗？</div></div></div>
    <div class="concl" style="background:#fff">${CLUSTERS.core.conclusion}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;font-size:13px">
      <div style="background:#e9f2f4;border-radius:8px;padding:8px">✅ 岗位卡学历 → 考，导师优先</div>
      <div style="background:#fff4ea;border-radius:8px;padding:8px">⚠️ 只为逃避就业 → 先实习</div>
      <div style="background:#f4ecfd;border-radius:8px;padding:8px">💰 真正成本是机会成本</div>
      <div style="background:#eef3f6;border-radius:8px;padding:8px">🫧 评论区：导师 > 学校</div></div>
    <div class="splitbar" style="margin-top:14px"><div style="flex:5;background:var(--oppose)"></div><div style="flex:7;background:var(--mixed)"></div><div style="flex:6;background:var(--support)"></div></div>
    <div style="font-size:12px;color:#64748b;display:flex;justify-content:space-between"><span>学历贬值</span><span>来自 ${POSTS.length} 条回答 · ${POSTS.reduce((a,p)=>a+p.comments.length,0)} 条评论</span><span>学历门槛</span></div></div>
    <div style="margin-top:14px;display:flex;gap:10px"><button class="btn" onclick="toast('已保存图片（Demo）')">💾 保存图片</button><button class="btn ghost" onclick="toast('已分享到知乎想法（Demo）')">分享到想法</button></div>`);
}

