/* 冰原地图 · 融入房间（方案 C · 实时检索数据与离线示例共用原版入场与插画舞台）
 * 入口：
 *   · 问题检索抽屉底部「看看不同观点（进入看山冰原）」按钮 1 步直达
 *   · 收起问题检索后，书架亮起小黄点入口
 * 转场：
 *   · 约 0.6s 自动推近牛皮纸地图（kraft-map.jpg + 当前问题落点）→ 进入插画风冰原
 *   · 顶栏「回到答案」/「回书桌」精准恢复原问题、展开项、滚动位置，且学习计时持续不断
 */
window.IceMap = (function () {
  const { $, $$, esc, icon, toast, modal, register, openPanel, closePanel, renderPanel, current } = UI;
  const { formatVotes, safeHttpUrl } = window.ResearchFormat;
  const R = () => Research.state;
  const targetOrigin = location.protocol === 'file:' ? '*' : location.origin;

  let frame = null, timer = null, stage = 'closed', ready = false, queue = [];
  let S = null, view = 'berg', postData = null, shownBerg = '';
  let activeSession = null; // { mode: 'live'|'demo', context: string, query: string, mapUrl: string }
  let loadError = null;

  /* 牛皮纸地图上的问题落点（原图 1672×941 的百分比） */
  const PIN = { x: 49.9, y: 50.7 };
  /* 离线示例来源编号 → 冰原里的帖子与冰山 */
  const CITE = { 1: ['p1', 'lr'], 2: ['p2', 'scale'], 3: ['p3', 'diag'], 4: ['p4', 'opt'] };
  const bookCenter = () => {
    const key = Scene.isDesk() ? 'desk' : Study.S.room;
    return CFG.HOTSPOTS?.bookshelf?.[key] || [398, 430];
  };

  function startSession() {
    const live = Research.liveResult();
    if (live && live.context) {
      return { mode: 'live', context: live.context, query: live.query, mapUrl: live.mapUrl || '' };
    }
    return { mode: 'demo', context: '', query: R().q || Research.Q, mapUrl: '' };
  }

  const src = () => {
    const theme = Scene.isNight() ? 'night' : 'day';
    if (activeSession?.mode === 'live' && activeSession.context) {
      return `bingyuan/index.html?embed=1&context=${encodeURIComponent(activeSession.context)}&theme=${theme}`;
    }
    return `bingyuan/index.html?embed=1&q=train&theme=${theme}`;
  };

  const post = (m) => {
    if (!frame) return;
    if (!ready) return queue.push(m);
    try {
      const payload = Object.assign(
        { kbParent: 1 },
        activeSession?.context ? { context: activeSession.context } : {},
        m
      );
      frame.contentWindow.postMessage(payload, targetOrigin);
    } catch (e) {}
  };

  /* ================= 进入 / 退出 ================= */
  function build() {
    let v = $('#iceView');
    if (!v) {
      v = document.createElement('section');
      v.id = 'iceView';
      $('#app').insertBefore(v, $('#stageHost').nextSibling);
    }
    v.className = '';
    v.innerHTML = `<iframe id="iceFrame" title="冰原地图" src="${src()}"></iframe>`;
    frame = $('#iceFrame');
    ready = false;
    queue = [];
    return v;
  }

  /* v9 一键轻快直达：0.35s 轻转场直接进入看山冰原多观点视图 */
  function openDirect() {
    if (!R().asked && !Research.liveResult()) {
      Research.ensureDemoSeeded?.();
    }
    const next = startSession();
    if (stage === 'map') {
      const same = activeSession && activeSession.mode === next.mode && activeSession.context === next.context;
      if (same) {
        if (current() !== 'ice') openPanel('ice', { force: true });
        return;
      }
      close();
      setTimeout(() => openDirect(), 320);
      return;
    }
    if (stage !== 'closed') return;
    activeSession = next;
    loadError = null;
    S = null;
    view = 'berg';
    postData = null;
    shownBerg = '';
    hidePop();
    closePanel();
    build();
    UI.overlay.open('ice', close);
    const v = $('#iceView');
    stage = 'diving';
    paintBook();
    if (R().explored.indexOf('冰原地图') < 0) { R().explored.push('冰原地图'); Study.save(); }
    requestAnimationFrame(() => {
      v && v.classList.add('show');
      document.body.classList.add('ice-mode');
      buildChrome();
      view = 'berg';
      shownBerg = '';
    });
    timer = setTimeout(() => {
      if (stage !== 'diving') return;
      stage = 'map';
      openPanel('ice', { force: true });
    }, 260);
  }

  /* 保留手动两段牛皮纸展开（书架弹窗使用） */
  function open(from) {
    if (stage !== 'closed') return;
    activeSession = startSession();
    loadError = null;
    S = null;
    view = 'berg';
    postData = null;
    shownBerg = '';
    hidePop();
    closePanel();
    build();
    UI.overlay.open('ice', close);
    let k = $('#kraftCard');
    if (!k) { k = document.createElement('div'); k.id = 'kraftCard'; $('#app').appendChild(k); }
    k.className = 'kraft-card';
    k.innerHTML = `
      <div class="kc-img" id="kraftImg"><div class="kc-art"><img src="assets/bingyuan/kraft-map.jpg" alt="" draggable="false">
        <button class="kpin main" id="kraftPin" style="left:${PIN.x}%;top:${PIN.y}%"><i></i><span>${esc(activeSession.query || Research.Q)}</span></button></div></div>
      <button class="kc-x" id="kraftX" title="收起">${icon('x', 'xs')}</button>`;
    if (from) {
      const end = k.getBoundingClientRect();
      const sx = from.width / end.width, sy = from.height / end.height;
      k.style.transition = 'none'; k.style.opacity = '0';
      k.style.transform = `translate(${from.left - end.left}px,${from.top - end.top}px) scale(${sx},${sy})`;
      k.getBoundingClientRect();
    }
    setTimeout(() => { k.style.transition = ''; k.style.transform = ''; k.style.opacity = ''; k.classList.add('show'); }, 20);
    stage = 'kraft';
    paintBook();
    k.onclick = (e) => { if (!e.target.closest('#kraftX') && stage === 'kraft') expand(); };
    $('#kraftPin').onclick = (e) => { e.stopPropagation(); stage === 'full' ? dive() : expand(); };
    $('#kraftX').onclick = (e) => { e.stopPropagation(); stage === 'full' ? shrink() : close(); };
    if (R().explored.indexOf('冰原地图') < 0) { R().explored.push('冰原地图'); Study.save(); }
  }

  let small = null;
  const place = (k, b) => { for (const p in b) k.style[p] = b[p] + 'px'; };
  function expand() {
    const k = $('#kraftCard'); if (!k || stage !== 'kraft') return;
    const app = $('#app').getBoundingClientRect(), r = k.getBoundingClientRect();
    small = { left: r.left - app.left, top: r.top - app.top, width: r.width, height: r.height };
    k.style.transition = 'none'; k.classList.add('fixed'); place(k, small); k.getBoundingClientRect();
    k.style.transition = ''; k.classList.add('full'); place(k, { left: 0, top: 0, width: app.width, height: app.height });
    stage = 'full';
  }
  function shrink() {
    const k = $('#kraftCard'); if (!k || stage !== 'full') return;
    k.classList.remove('full'); place(k, small); stage = 'kraft';
    setTimeout(() => {
      if (stage !== 'kraft') return;
      k.style.transition = 'none'; k.classList.remove('fixed');
      ['left', 'top', 'width', 'height'].forEach((p) => (k.style[p] = ''));
      k.getBoundingClientRect(); k.style.transition = '';
    }, 470);
  }

  /* 在全屏地图上推近落点 → 冰原成为房间主画面（fast = 0.6s 一键直达） */
  function dive(fast = false) {
    const v = $('#iceView'), k = $('#kraftCard'); if (!v || stage !== 'full') return;
    stage = 'diving';
    const pinDot = $('#kraftPin i');
    if (pinDot) {
      const p = pinDot.getBoundingClientRect(), kr = k.getBoundingClientRect();
      $('#kraftImg').style.transformOrigin = `${p.left + p.width / 2 - kr.left}px ${p.top + p.height / 2 - kr.top}px`;
    }
    k.classList.add('diving');
    setTimeout(() => {
      v.classList.add('show');
      document.body.classList.add('ice-mode');
      buildChrome();
      view = 'berg';
      shownBerg = '';
    }, fast ? 220 : 280);
    setTimeout(() => {
      k.parentNode && k.parentNode.removeChild(k);
      stage = 'map';
      openPanel('ice', { force: true });
    }, fast ? 600 : 820);
  }

  function close() {
    if (stage === 'closed' || stage === 'closing') return;
    stage = 'closing';
    clearTimeout(timer);
    const k = $('#kraftCard');
    if (k) { k.classList.remove('show'); k.classList.add('leaving'); setTimeout(() => k.parentNode && k.parentNode.removeChild(k), 350); }
    document.body.classList.remove('ice-mode');
    if (current() === 'ice') closePanel();
    const v = $('#iceView');
    v && v.classList.add('leaving');
    ['#iceTop', '#iceTrail'].forEach((q) => { const e = $(q); e && e.parentNode.removeChild(e); });
    if (insetObs) { insetObs.disconnect(); insetObs = null; }
    setTimeout(() => {
      v && v.parentNode && v.parentNode.removeChild(v);
      frame = null;
      S = null;
      activeSession = null;
      loadError = null;
      stage = 'closed';
      UI.overlay.release('ice');
      paintBook();
    }, 400);
    Research.refresh();
  }

  /* ================= 顶栏 + 抽屉避让 ================= */
  let insetObs = null;
  function watchDrawer() {
    const d = $('#drawerR'); if (!d || insetObs) return;
    const send = () => post({ type: 'inset', r: d.classList.contains('open') ? Math.round(innerWidth - d.getBoundingClientRect().left + 16) : 0 });
    insetObs = new MutationObserver(() => setTimeout(send, 30));
    insetObs.observe(d, { attributes: true, attributeFilter: ['class'] });
    send();
  }
  function buildChrome() {
    watchDrawer();
    if (!$('#iceTop')) {
      const t = document.createElement('div'); t.id = 'iceTop'; t.className = 'ice-top glass ui';
      $('#app').appendChild(t);
    }
    paintChrome();
  }
  function paintChrome() {
    const t = $('#iceTop'); if (!t) return;
    const isNight = Scene.isNight();
    const qText = S?.q || activeSession?.query || R().q || Research.Q;
    const dir = S?.dir || '';
    const field = S?.field || 'main';
    t.innerHTML = `
      <span class="it-tag">${icon('map', 'xs')}看山冰原</span>
      <span class="it-q" title="${esc(qText)}">${dir ? `<em>${esc(dir)}</em>` : ''}${esc(qText)}</span>
      ${!activeSession || activeSession.mode === 'demo' ? (field !== 'main' ? `<button type="button" class="btn sm ghost" data-sail="main">${icon('chev-left', 'xs')}回到本题</button>` : '') : ''}
      <button type="button" class="btn sm ghost" id="iceBackAns">${icon('search', 'xs')}回到答案</button>
      <button type="button" class="icon-btn sm" id="iceThemeBtn" title="切换冰原昼夜">${icon(isNight ? 'sun' : 'moon', 'xs')}</button>
      <button type="button" class="btn sm ghost" id="iceClose">${icon('x', 'xs')}回书桌</button>`;
    $('#iceBackAns', t).onclick = () => { close(); setTimeout(() => openPanel('search', { force: true }), 120); };
    $('#iceClose', t).onclick = close;
    $('#iceThemeBtn', t).onclick = () => { window.App?.toggleNight?.(); paintChrome(); };
    $$('[data-sail]', t).forEach((x) => (x.onclick = () => post({ type: 'sail', key: x.dataset.sail })));
  }

  /* ================= 右侧页面：冰山文件夹 / 帖子详情 ================= */
  function drawerNumberMap(ctx) {
    const live = Research.liveResult();
    const record = live && live.context === ctx
      ? live
      : (Study.S.questions || []).find((x) => x.result?.context === ctx)?.result;
    return new Map((record?.sources || []).map((s) => [s.id, s.n]));
  }

  function bergView(el) {
    if (loadError) {
      el.innerHTML = `
        <div class="ib-err">
          <b>暂时无法恢复这张冰原地图</b>
          <p>${esc(loadError.message)}</p>
          <div class="sc-acts">
            <button type="button" class="btn sm primary" id="iceReSearch">${icon('search', 'xs')}用原问题重新检索</button>
            <button type="button" class="btn sm" id="iceBackToAnswer">${icon('chev-left', 'xs')}回到答案</button>
          </div>
        </div>`;
      $('#iceReSearch', el).onclick = () => {
        const q = activeSession?.query || R().q;
        close();
        setTimeout(() => {
          openPanel('search', { force: true });
          if (q) Research.ask(q, false);
        }, 420);
      };
      $('#iceBackToAnswer', el).onclick = () => {
        close();
        setTimeout(() => openPanel('search', { force: true }), 120);
      };
      return;
    }

    if (!S) { el.innerHTML = '<div class="rs-loading"><i></i><i></i><i></i><span>正在加载本次检索的主题地图…</span></div>'; return; }

    if (S.live) {
      if (!S.berg) {
        el.innerHTML = `
          <div class="ib-err">
            <b>本次检索没有返回可绘制的主题材料</b>
            <p>${esc((S.warnings || [])[0] || '可以返回调整问法后再试。')}</p>
          </div>`;
        return;
      }
      const b = S.berg;
      const nUnder = b.under.reduce((a, L) => a + L.items.length, 0);
      const numMap = drawerNumberMap(S.context);
      el.innerHTML = `
        <div class="ib-nav">
          <button type="button" class="icon-btn sm" data-rot="-1" title="上一座冰山" ${S.n <= 1 ? 'disabled' : ''}>${icon('chev-left', 'sm')}</button>
          <div class="ib-dots">${S.names.map((x, i) => `<button type="button" class="${i === S.idx ? 'on' : ''}" data-goto="${esc(x.id)}" title="${esc(x.name)}"></button>`).join('')}</div>
          <button type="button" class="icon-btn sm" data-rot="1" title="下一座冰山" ${S.n <= 1 ? 'disabled' : ''}>${icon('chev-right', 'sm')}</button>
        </div>
        <div class="ib-head"><span class="ib-emo">${b.emoji}</span><h3>${esc(b.name)}</h3><small>${b.count} 份 · 水上 ${b.aboveCount} · 水下 ${b.underCount}</small></div>
        ${S.classification ? `<p class="rs-meta">${esc(S.mode || '知乎实时检索')} · ${esc(S.classification)}</p>` : ''}
        ${(S.warnings || []).map((w) => `<p class="note">${esc(w)}</p>`).join('')}
        <p class="rs-meta">${nUnder ? b.under.map((L) => esc(L.name.split(' · ')[0]) + ' ' + L.items.length + ' 份').join(' · ') : '本主题暂无可与代表材料对照的补充证据、条件或反例。可切换上方冰山查看其他主题。'}</p>
        <p class="ib-concl">${esc(b.conclusion)}</p>
        <div class="ib-link-acts">
          <button type="button" class="btn sm" id="ibSaveSum">${icon('sparkle', 'xs')}存为问题小结</button>
          ${!window.Room?.isSolo?.() ? `<button type="button" class="btn sm ghost" id="ibDiscBerg">${icon('mic', 'xs')}${window.Room?.table ? '贴到当前讨论桌' : '围绕这观点讨论'}</button>` : ''}
        </div>
        <div class="sec">
          <div class="sec-h"><h3>水上代表与主题来源</h3><small>${b.above.length} 份</small></div>
          ${b.above.map((p) => {
            const n = numMap.get(p.id);
            return `<button type="button" class="ib-card" data-post="${esc(p.id)}">
              <b>${n ? `<span class="sc-n">〔${n}〕</span> ` : ''}${esc(p.t)}</b>
              <div class="ib-meta">${esc(p.author || '作者未提供')} · ${esc(p.role)} · ${esc(formatVotes(p.votes))}</div>
              ${p.themeQuote ? `<div class="ib-quote">${esc(p.themeQuote)}</div>` : ''}
            </button>`;
          }).join('') || '<p class="empty">该主题暂无水上代表作品</p>'}
          ${nUnder ? `
            <button type="button" class="btn sm ghost block" data-dive style="margin-top:10px">${S.dive ? '浮上水面' : `水下还有 ${nUnder} 条 · 下潜看看`}</button>
            ${b.under.map((L) => {
              if (!L.items.length) return '';
              return `<div class="ib-layer ${L.k === 'mid' ? 'mid' : L.k === 'deep' ? 'deep' : ''}">
                <h4>${esc(L.name)} <span>${L.items.length}</span></h4>
                ${L.items.map((it) => {
                  const un = numMap.get(it.sourceId);
                  return `<div class="ib-item" role="button" tabindex="0" data-post="${esc(it.post)}">
                    ${it.relation ? `<em>${esc(it.relation)}</em>` : ''}${un ? `<span class="sc-n">〔${un}〕</span> ` : ''}<b>${esc(it.t)}</b>
                    ${it.quote ? `<div class="ib-quote">${esc(it.quote)}</div>` : ''}
                    ${it.label ? `<small>${esc(it.label)}</small>` : ''}
                    ${it.anchorId ? `<button type="button" class="ib-anchor-btn" data-anchor="${esc(it.anchorId)}">${icon('link', 'xs')}所补充作品：${esc(it.anchorTitle || it.anchorId)}</button>` : ''}
                  </div>`;
                }).join('')}
              </div>`;
            }).join('')}` : '<p class="sc-note" style="margin-top:10px">本主题暂无水下补充材料</p>'}
        </div>`;
      $$('[data-rot]', el).forEach((x) => (x.onclick = () => post({ type: 'rotate', d: +x.dataset.rot })));
      $$('[data-goto]', el).forEach((x) => (x.onclick = () => post({ type: 'goto', id: x.dataset.goto })));
      $$('[data-anchor]', el).forEach((x) => (x.onclick = (e) => {
        e.stopPropagation();
        post({ type: 'getPost', id: x.dataset.anchor });
      }));
      $$('[data-post]', el).forEach((x) => (x.onclick = (e) => {
        if (e.target.closest('[data-anchor]')) return;
        post({ type: 'getPost', id: x.dataset.post });
      }));
      $$('[data-dive]', el).forEach((x) => (x.onclick = () => post({ type: 'dive', on: !S.dive })));
      $('#ibSaveSum', el) && ($('#ibSaveSum', el).onclick = () => { close(); setTimeout(() => Research.saveAsQuestionSummary?.(), 160); });
      $('#ibDiscBerg', el) && ($('#ibDiscBerg', el).onclick = () => {
        window.Room?.startDiscussionWithTopic?.({
          topic: `${b.name} · ${(S.q || activeSession?.query || '').slice(0, 18)}`,
          source: { n: 1, title: `冰原观点：${b.name}`, para: b.conclusion || '', author: '看山冰原', url: '' },
          sceneTag: '讨论分歧',
        });
      });
      shownBerg = (S.context || '') + '|' + b.id + '|' + S.dive + '|' + b.count;
      return;
    }

    const b = S.berg, nUnder = b.under.reduce((a, L) => a + L.items.length, 0);
    el.innerHTML = `
      <div class="ib-nav"><button class="icon-btn sm" data-rot="-1" title="上一座冰山">${icon('chev-left', 'sm')}</button>
        <div class="ib-dots">${S.names.map((x, i) => `<button class="${i === S.idx ? 'on' : ''}" data-goto="${x.id}" title="${esc(x.name)}"></button>`).join('')}</div>
        <button class="icon-btn sm" data-rot="1" title="下一座冰山">${icon('chev-right', 'sm')}</button></div>
      <div class="ib-head"><span class="ib-emo">${b.emoji}</span><h3>${esc(b.name)}</h3></div>
      <p class="ib-concl">${esc(b.conclusion)}</p>
      <div class="ib-link-acts">
        <button type="button" class="btn sm" id="ibSaveSum">${icon('sparkle', 'xs')}存为问题小结</button>
        ${!window.Room?.isSolo?.() ? `<button type="button" class="btn sm ghost" id="ibDiscBerg">${icon('mic', 'xs')}${window.Room?.table ? '贴到当前讨论桌' : '围绕这观点讨论'}</button>` : ''}
      </div>
      <div class="sec">
        ${b.above.slice(0, 3).map((p) => `<button class="ib-card" ${p.post ? `data-post="${esc(p.post)}"` : 'data-demo'}>
          <b>${esc(p.t)}</b>${p.author ? `<small>${esc(p.author)}</small>` : ''}</button>`).join('') || '<p class="empty">筛选后这里没有帖子</p>'}
        ${nUnder ? `<button class="btn sm ghost block" data-dive style="margin-top:8px">${S.dive ? '浮上水面' : `水下还有 ${nUnder} 条 · 下潜看看`}</button>` : ''}
      </div>`;
    $$('[data-rot]', el).forEach((x) => (x.onclick = () => post({ type: 'rotate', d: +x.dataset.rot })));
    $$('[data-goto]', el).forEach((x) => (x.onclick = () => post({ type: 'goto', id: x.dataset.goto })));
    $$('[data-post]', el).forEach((x) => (x.onclick = () => post({ type: 'getPost', id: x.dataset.post })));
    $$('[data-demo]', el).forEach((x) => (x.onclick = () => toast('示例内容')));
    $$('[data-dive]', el).forEach((x) => (x.onclick = () => post({ type: 'dive', on: !S.dive })));
    $('#ibSaveSum', el) && ($('#ibSaveSum', el).onclick = () => { close(); setTimeout(() => Research.saveAsQuestionSummary?.(), 160); });
    $('#ibDiscBerg', el) && ($('#ibDiscBerg', el).onclick = () => {
      window.Room?.startDiscussionWithTopic?.({
        topic: `${b.name} · ${(activeSession?.query || Research.Q).slice(0, 18)}`,
        source: { n: 1, title: `冰原观点：${b.name}`, para: b.conclusion || '', author: '看山冰原', url: '' },
        sceneTag: '讨论分歧',
      });
    });
    shownBerg = b.id + '|' + S.dive + '|' + JSON.stringify(S.f);
  }

  function postView(el) {
    const p = postData;
    if (p.live) {
      const found = Research.sourceById(p.context, p.id);
      const drawerSrc = found?.source || null;
      const citeN = drawerSrc?.n || 0;
      const href = safeHttpUrl(p.url);
      const count = typeof p.commentCount === 'string' && /^\d+$/.test(p.commentCount)
        ? Number(p.commentCount) : p.commentCount;
      const deepHtml = (p.deepEntries || []).map((d) => `
        <div class="ip-deep">
          <b>${esc(d.theme)} · ${esc(d.relation || '水下补充')}</b>
          ${d.label ? `<p>${esc(d.label)}</p>` : ''}
          ${d.quote ? `<small>依据引文：${esc(d.quote)}</small>` : ''}
          ${d.anchorId ? `<button type="button" class="ib-anchor-btn" data-anchor="${esc(d.anchorId)}">${icon('link', 'xs')}查看所补充作品：${esc(d.anchorTitle || d.anchorId)}</button>` : ''}
        </div>`).join('');

      el.innerHTML = `
        <button type="button" class="btn sm ghost" data-back>${icon('chev-left', 'xs')}${esc(S?.berg?.name || '返回')}</button>
        <h3 class="ip-t">${citeN ? `<span class="sc-n">〔${citeN}〕</span> ` : ''}${esc(p.title)}</h3>
        <small class="ip-m">${esc(p.author || '作者未提供')} · ${esc(p.role)} · ${esc(formatVotes(p.votes))}${Number.isSafeInteger(count) && count >= 0 ? ` · ${count} 条评论` : ''}</small>
        ${deepHtml}
        <div class="ip-body">${p.body ? esc(p.body) : '该来源仅返回标题，暂无正文片段。'}</div>
        ${p.body ? '<p class="ip-excerpt-note">以上为知乎检索摘要片段，完整正文请点击「查看原帖」核对。</p>' : ''}
        <div class="sc-acts">
          ${href ? `<button type="button" class="btn sm" id="ipOpenOrig">${icon('link', 'xs')}查看原帖</button>` : ''}
          <button type="button" class="btn sm" data-note>${icon('pen', 'xs')}摘录到笔记</button>
          ${drawerSrc ? `<button type="button" class="btn sm ghost" data-live-rcite="${esc(p.id)}">${icon('search', 'xs')}在问题检索中查看</button>` : ''}
        </div>
        ${p.selectedComments?.length
          ? `<div class="sec"><div class="sec-h"><h3>知乎精选评论 · ${p.selectedComments.length} 条</h3></div>
              <small class="sc-cmt-note">评论者姓名未提供</small>
              ${p.selectedComments.map((text) => `<div class="ip-c"><p>${esc(text)}</p></div>`).join('')}</div>`
          : '<p class="sc-note" style="margin-top:12px">平台未附带该作品的精选评论</p>'}`;

      $('[data-back]', el).onclick = () => { view = 'berg'; renderPanel(); };
      $$('[data-anchor]', el).forEach((x) => (x.onclick = () => post({ type: 'getPost', id: x.dataset.anchor })));
      $('#ipOpenOrig', el) && ($('#ipOpenOrig', el).onclick = () => window.open(href, '_blank', 'noopener,noreferrer'));
      $('[data-note]', el).onclick = () => {
        if (drawerSrc) {
          Research.clip(drawerSrc, '看山冰原', { context: p.context, q: S?.q || activeSession?.query });
        } else if (p.body) {
          DeskNotes.addClip({
            text: p.body,
            source: p.author || '作者未提供',
            title: p.title,
            cite: citeN,
            sourceId: p.id,
            context: p.context,
            url: href,
            q: S?.q || activeSession?.query || '',
            from: '看山冰原',
          });
        } else {
          toast('这份材料没有可摘录的正文片段');
        }
      };
      $('[data-live-rcite]', el) && ($('[data-live-rcite]', el).onclick = () => {
        Research.focusSource(p.context, p.id);
      });
      return;
    }

    const s = p.cite ? Research.src(p.cite) : null;
    el.innerHTML = `
      <button class="btn sm ghost" data-back>${icon('chev-left', 'xs')}${esc(S ? S.berg.name : '返回')}</button>
      <h3 class="ip-t">${esc(p.title)}</h3>
      <small class="ip-m">${esc(p.author)}</small>
      <div class="ip-body">${esc(p.body)}</div>
      <div class="sc-acts">
        <button class="btn sm" data-note>${icon('pen', 'xs')}摘录到笔记</button>
        ${p.cite ? `<button class="btn sm ghost" data-rcite="${p.cite}">${icon('search', 'xs')}在问题检索中查看</button>` : ''}
      </div>
      ${p.comments.length ? `<div class="sec"><div class="sec-h"><h3>评论</h3></div>
        ${p.comments.slice(0, 3).map((c) => `<div class="ip-c"><small>${esc(c.u)}</small><p>${esc(c.t)}</p></div>`).join('')}</div>` : ''}`;
    $('[data-back]', el).onclick = () => { view = 'berg'; renderPanel(); };
    $('[data-note]', el).onclick = () => {
      if (s) Research.clip(s, '看山冰原');
      else DeskNotes.addClip({ text: p.body, source: p.author, title: p.title, cite: 0, q: R().q || Research.Q, from: '看山冰原' });
    };
  }

  register('ice', {
    title: '冰原',
    icon: 'map',
    render(el) {
      view === 'post' && postData ? postView(el) : bergView(el);
      $$('[data-rcite]', el).forEach((x) => (x.onclick = () => Research.focus(+x.dataset.rcite)));
    },
    onClose: () => { view = 'berg'; },
  });

  /* 问题检索里的来源卡 → 在冰原里定位 */
  function locate(target) {
    if (stage !== 'map') return;
    if (activeSession?.mode === 'live') {
      let sourceId = typeof target === 'string' && /^s[0-9a-f]{14}$/.test(target) ? target : '';
      if (!sourceId) {
        const live = Research.liveResult();
        sourceId = live?.sources?.find((s) => s.n === +target)?.id || '';
      }
      if (sourceId) post({ type: 'locatePost', id: sourceId });
      return;
    }
    const c = CITE[target];
    if (!c) return;
    post({ type: 'gotoCluster', id: c[1] });
    setTimeout(() => post({ type: 'getPost', id: c[0] }), 700);
  }

  /* ================= 地图发来的消息 ================= */
  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (location.protocol !== 'file:' && e.origin !== location.origin) return;
    const d = e.data || {};
    if (!d.kb) return;
    if (activeSession?.mode === 'live') {
      if (d.context !== activeSession.context) return;
    } else if (d.context) {
      return;
    }

    if (d.type === 'ready') { ready = true; const q = queue; queue = []; q.forEach(post); post({ type: 'hello' }); }
    if (d.type === 'error') {
      loadError = { message: d.message || '冰原探索暂不可用。', expired: !!d.expired };
      S = null;
      paintChrome();
      if (current() === 'ice') renderPanel();
      return;
    }
    if (d.type === 'state') {
      loadError = null;
      S = d.s;
      paintChrome();
      if (S?.berg?.name) {
        const ex = R().explored;
        if (!ex.includes(S.berg.name)) { ex.push(S.berg.name); R().explored = ex.slice(-20); Study.save(); }
      }
      const nextKey = S?.live
        ? (S.context || '') + '|' + (S.berg?.id || 'empty') + '|' + S.dive + '|' + (S.berg?.count || 0)
        : (S.berg?.id || '') + '|' + S.dive + '|' + JSON.stringify(S.f);
      if (current() === 'ice' && view === 'berg' && shownBerg !== nextKey) renderPanel();
    }
    if (d.type === 'open') { loadError = null; S = d.s; view = 'berg'; current() === 'ice' ? renderPanel() : openPanel('ice'); }
    if (d.type === 'post') { postData = d.p; view = 'post'; current() === 'ice' ? renderPanel() : openPanel('ice'); const body = $('#dBody'); if (body) body.scrollTop = 0; }
    if (d.type === 'explore' && !/^回到/.test(d.label)) { const ex = R().explored; if (ex[ex.length - 1] !== d.label) { ex.push(d.label); R().explored = ex.slice(-20); Study.save(); } }
    if (d.type === 'toast') toast(d.t);
    if (d.type === 'related' && d.item) {
      const it = d.item;
      const href = safeHttpUrl(it.url);
      modal(`
        <h2>${esc(it.dir)} · ${esc(it.hint)}</h2>
        <p class="sub">${esc(it.q)}</p>
        <div class="card" style="font-size:13px;line-height:1.65">${esc(it.reason || '围绕当前问题延伸探索该方向。')}</div>
        <div class="foot">
          <button type="button" class="btn ghost" data-x="0">先留在本题</button>
          ${href ? `<button type="button" class="btn" data-x="orig">${icon('link', 'xs')}打开知乎问题</button>` : ''}
          <button type="button" class="btn primary" data-x="ask">${icon('search', 'xs')}在自习室中检索</button>
        </div>`,
      (m, c) => {
        $('[data-x="0"]', m).onclick = c;
        $('[data-x="orig"]', m) && ($('[data-x="orig"]', m).onclick = () => { window.open(href, '_blank', 'noopener,noreferrer'); });
        $('[data-x="ask"]', m).onclick = () => {
          c();
          close();
          setTimeout(() => {
            openPanel('search', { force: true });
            Research.ask(it.q, false);
          }, 420);
        };
      });
    }
    if (d.type === 'gap') {
      modal(`<h2>这片海域还在迷雾里</h2><p class="sub">「${esc(d.g.q)}」被多次问到，但几乎没有高质量回答。</p>
        <div class="card" style="font-size:12.5px;line-height:1.6">${esc(d.g.evidence)}<br><span style="color:var(--ink3)">${esc(d.g.stat)}</span></div>
        <div class="foot"><button class="btn" data-x="0">先不了</button><button class="btn primary" data-x="1">去知乎提问</button></div>`,
      (m, c) => { $('[data-x="0"]', m).onclick = c; $('[data-x="1"]', m).onclick = () => { c(); toast('已带入问题（Demo）'); }; });
    }
  });

  /* ================= 书架呼吸微光入口 ================= */
  const bookEl = () => document.querySelector('#shelfBook');
  function paintBook() {
    const layer = document.querySelector('#interactionLayer'); if (!layer) return;
    const key = Scene.isDesk() ? 'desk' : Study.S.room;
    const show = R().asked && (R().isDemo || Research.liveResult()?.sources.length) && current() !== 'search' && !App.inTable && !App.visiting && stage === 'closed';
    let g = bookEl();
    if (!show) { g && g.parentNode.removeChild(g); hidePop(); return; }
    if (!g || g.dataset.key !== key) {
      g && g.parentNode.removeChild(g);
      const [cx, cy] = bookCenter();
      const x = cx - 20, y = cy - 26, w = 40, h = 52;
      layer.insertAdjacentHTML('beforeend', `<g id="shelfBook" data-key="${key}" class="shelf-dot spot-hit">
        <circle class="sd-glow" cx="${cx}" cy="${cy}" r="22"/>
        <circle class="sd-dot" cx="${cx}" cy="${cy}" r="8.5"/>
        <rect class="sb-edge" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" pointer-events="none"/>
        <circle class="sb-hit" cx="${cx}" cy="${cy}" r="34" fill="transparent" pointer-events="all"/>
        <g class="spot-tag" pointer-events="none"><rect x="${cx - 46}" y="${cy - 44}" width="92" height="28" rx="14" class="st-pill"/><text x="${cx}" y="${cy - 25}" text-anchor="middle" class="st-lbl">冰原地图</text></g></g>`);
      g = bookEl();
      g.querySelector('.sb-hit').addEventListener('click', (e) => { e.stopPropagation(); window.Research?.openIceberg ? Research.openIceberg() : openDirect(); });
    }
    if ($('#bookPop') && !$('#bookPop').hidden) placePop();
  }
  const bookRect = () => { const g = bookEl(); return g ? g.querySelector('.sb-edge').getBoundingClientRect() : null; };
  function showPop() {
    if (!bookEl()) return;
    let p = $('#bookPop');
    if (!p) { p = document.createElement('div'); p.id = 'bookPop'; p.className = 'book-pop glass'; $('#app').appendChild(p); }
    p.innerHTML = `<b>想看看不同类别的观点和更多讨论吗？</b>
      <div class="bp-acts"><button class="btn sm ghost" data-bp="0">先不用</button><button class="btn sm accent" data-bp="1">打开冰原地图</button></div>`;
    p.hidden = false; placePop();
    setTimeout(() => p.classList.add('show'), 20);
    p.querySelector('[data-bp="0"]').onclick = hidePop;
    p.querySelector('[data-bp="1"]').onclick = openFromBook;
  }
  function placePop() {
    const p = $('#bookPop'), r = bookRect(); if (!p || !r) return;
    const pw = p.offsetWidth || 260, ph = p.offsetHeight || 90;
    let left = r.right + 14; const top = r.top + r.height / 2 - ph / 2;
    if (left + pw > innerWidth - 110) left = r.left - pw - 14;
    p.style.left = Math.max(12, left) + 'px';
    p.style.top = Math.max(76, Math.min(innerHeight - ph - 110, top)) + 'px';
    p.classList.toggle('flip', left < r.left);
  }
  function hidePop() { const p = $('#bookPop'); if (p) { p.classList.remove('show'); p.hidden = true; } }
  function openFromBook() { open(bookRect()); }
  addEventListener('resize', placePop);
  window.EventBus?.on('theme:change', () => { post({ type: 'theme', theme: Scene.isNight() ? 'night' : 'day' }); paintChrome(); });
  setTimeout(() => paintBook(false), 800);

  return {
    open,
    openDirect,
    close,
    paintBook,
    locate,
    isOpen: () => stage === 'map',
    currentContext: () => (stage !== 'closed' && activeSession?.mode === 'live' ? activeSession.context : ''),
    syncContext: (ctx) => {
      if (stage !== 'closed' && activeSession?.mode === 'live' && activeSession.context !== ctx) {
        close();
      }
    },
    theme: () => post({ type: 'theme', theme: Scene.isNight() ? 'night' : 'day' }),
  };
})();
