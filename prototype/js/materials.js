/* 资料数据与共学区讨论纪要渲染（供 AI 纪要 → 讨论纪要 Tab 复用） */
window.Materials = (function () {
  const { $, $$, esc, icon, toast, renderPanel, stopKeys } = UI;
  const S = Study.S;

  const SEED = [
    { id: 'm1', type: 'link', title: '知乎回答：如何直觉理解特征缩放与梯度下降', url: 'https://www.zhihu.com/question/example-ml-scaling', note: '重点看图 2 的等高线对比' },
    { id: 'm2', type: 'text', title: '教材 3.2 节摘录', text: '不同特征数量级相差较大时，损失函数等高线会被拉扁，梯度下降容易在陡峭方向来回震荡。' },
    { id: 'm3', type: 'note', title: '我的疑问', text: '标准化应该只用训练集的均值和方差吗？验证集是不是要复用训练集的统计量？' },
  ];
  if (!S.materials) { S.materials = SEED; Study.save(); }

  const get = (id) => S.materials.find((m) => m.id === id);
  const links = () => S.materials.filter((m) => m.type === 'link');

  function miniHTML() {
    return `<div class="msg sys" style="text-align:left">把资料明确贴到桌上，大家才能看到；正在记录时会作为文字来源进入转写。</div>` +
      S.materials.map((m) => `<div class="card" style="padding:10px 11px"><div style="font-size:12.5px;font-weight:600">${esc(m.title)}</div>
        <div style="font-size:11.5px;color:var(--ink2);margin:3px 0 8px">${esc(m.type === 'link' ? m.url : m.text)}</div>
        <button class="btn sm" data-share="${m.id}">${icon('table', 'xs')}贴到桌上</button></div>`).join('');
  }

  let draft = '';
  function renderDisc(el) {
    const st = Minutes.state(), ctx = Minutes.ctx(), mine = ctx === Room.roomCtx;
    if (Room.table) {
      el.innerHTML = '<p class="note">你在讨论桌上：AI 记录请用桌面底部的“请看山记录”，转写在右侧“AI 转写”页。</p><div class="sec"><div class="sec-h"><h3>已生成的纪要</h3></div>' + Minutes.listHTML() + '</div>';
      Minutes.bindList(el);
      return;
    }
    const active = mine && ['consent', 'recording', 'paused', 'generating'].includes(st);
    el.innerHTML = `
      <div class="sec"><div class="sec-h"><h3>已生成的讨论纪要</h3></div>${Minutes.listHTML()}</div>
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div style="font-size:14px;font-weight:600">${esc(Room.roomCtx.topic)}</div><div style="font-size:12px;color:var(--ink2);margin-top:2px">范围：房间里的 ${Room.count()} 人 · 安静自习（仅文字）</div></div><span id="aiPill">${active ? Minutes.pillHTML() : '<span class="tag">未开启</span>'}</span></div></div>
      ${active ? `
        <div class="ai-box" id="aiTx"></div>
        <div class="chat-in"><input class="inp" id="aiIn" placeholder="补充一句文字或思路，记入本次共学记录…"><button class="btn sm primary" id="aiSend">记录</button></div>
        <div style="display:flex;gap:8px;margin-top:10px" id="aiBtns"></div>
      ` : `
        <button class="btn primary block" id="aiStart">${icon('sparkle', 'sm')}请看山记录这次共学</button>
        <p class="note">会先征求当前房间所有人的同意；只有明确发出的文字或资料会被记录，结束后自动生成讨论纪要。</p>
      `}`;
    Minutes.bindList(el);
    $('#aiStart', el) && ($('#aiStart', el).onclick = () => Minutes.request(Room.roomCtx));
    if (active) {
      stopKeys(el);
      const inp = $('#aiIn', el); inp.value = draft;
      inp.oninput = () => (draft = inp.value);
      const send = () => {
        const t = inp.value.trim(); if (!t) return;
        draft = ''; inp.value = '';
        Minutes.capture({ who: 'me', name: '我', kind: 'text', text: t });
        paintAI();
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
      $('#aiSend', el).onclick = send;
      paintAI();
    }
  }

  function paintAI() {
    const tx = $('#aiTx'); if (!tx) return;
    $('#aiPill').innerHTML = Minutes.pillHTML();
    tx.innerHTML = Minutes.transcriptHTML();
    tx.scrollTop = tx.scrollHeight;
    $('#aiBtns').innerHTML = `<button class="btn sm block" id="aiCtrl">记录状态与停止…</button>`;
    $('#aiCtrl') && ($('#aiCtrl').onclick = () => Minutes.control(Room.roomCtx));
  }

  function refreshAI() {
    const railNotes = $('#railNotes');
    railNotes && railNotes.classList.toggle('has-pip', Minutes.ctx() === Room.roomCtx && Minutes.state() === 'recording');
    if (!window.AISummary || !AISummary.isDisc()) return;
    const active = !!$('#aiTx'), should = Minutes.ctx() === Room.roomCtx && ['consent', 'recording', 'paused', 'generating'].includes(Minutes.state());
    active === should ? paintAI() : renderPanel();
  }
  App.refreshAI = refreshAI;

  return { get, links, miniHTML, renderDisc };
})();
