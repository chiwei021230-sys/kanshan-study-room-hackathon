/* ===================== 我的冰原 ===================== */
function renderMine(){
  const hexes=[['考研',90,'#4a7fe0'],['选导师',60,'#4a7fe0'],['考公',55,'#8f78e6'],['实习',50,'#4a7fe0'],['租房',40,'#f0a066'],['健身',35,'#27ae60'],['AI 编程',70,'#8f78e6'],['理财',30,'#f0a066'],['读博',38,'#4a7fe0'],['旅行',28,'#27ae60'],['咖啡',22,'#f0a066'],['摄影',26,'#27ae60']];
  $('#minewrap').innerHTML=`<div class="grid3">
   <div class="card"><h3>📅 今日</h3><div class="sub">11 月 30 日</div>
     <div class="onepic" style="padding:14px"><div style="display:flex;align-items:center;gap:8px">${fox(48)}<b>今天你探索了 ${state.trail.length} 个地点</b></div>
     <div style="font-size:13px;line-height:1.9;margin-top:8px">${state.trail.map(t=>'🐾 '+esc(t.label)).join('<br>')}</div>
     <div class="callout">今日发现：“导师比学校重要”——来自评论区，不在任何一篇正文里。</div></div></div>
   <div class="card"><h3>🗓 本月</h3><div class="sub">11 月</div>
     <div class="hexes">${hexes.map(h=>`<div class="hex" style="background:${h[2]};width:${h[1]+30}px;opacity:${.55+h[1]/200}">${h[0]}</div>`).join('')}</div>
     <div class="stat"><span>本月新增冰山</span><b>12 座</b></div><div class="stat"><span>版图扩张最快</span><b>升学规划 ↑</b></div><div class="stat"><span>下潜次数</span><b>37 次</b></div></div>
   <div class="card"><h3>📆 年度探险志</h3><div class="sub">2026</div>
     <div style="display:flex;gap:4px;margin:8px 0">${['春 · 求职','夏 · 考研','秋 · 选导师','冬 · 读博？'].map((s,i)=>`<div style="flex:1;text-align:center;font-size:12px;background:hsl(${210-i*15},70%,${88-i*8}%);border-radius:8px;padding:12px 2px">${s}</div>`).join('')}</div>
     <div class="stat"><span>刘看山陪你走了</span><b>128 公里</b></div><div class="stat"><span>发现冰山</span><b>86 座</b></div><div class="stat"><span>挖到海底宝藏</span><b>19 个</b></div><div class="stat"><span>提出新问题</span><b>6 个</b></div><div class="stat"><span>年度关键词</span><b>抉择</b></div></div>
  </div>
  <div style="text-align:center"><button class="btn" onclick="toast('已生成冰原分享链接，好友可沿你的脚印再走一遍（Demo）')">🔗 分享我的冰原</button></div>`;
}

