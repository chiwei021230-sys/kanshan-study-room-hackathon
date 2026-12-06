/* ===================== 融入看山自习室（方案 C · 实时数据 + 离线示例） =====================
   自习室用 iframe 打开本页：
   - 实时模式：?embed=1&context=<20hex>&theme=day|night
   - 离线示例：?embed=1&q=train&theme=day|night
   本页只负责「地图画面」本身：冰台、冰山、水下、远方冰岛。
   顶栏、冰山文件夹、帖子详情、航线由自习室用自己的组件绘制，两边通过 postMessage 同步。 */
(function () {
  const K = window.KB;
  if (!K) return;

  const GAP = {
    q: 'Transformer 里 LayerNorm 放在前面还是后面，对震荡有多大影响？',
    evidence: '《warmup 为什么能缓解前期震荡》评论区：“Pre-LN 是不是就不需要 warmup 了？”',
    stat: '相关讨论 3 处，高质量回答 0 条',
  };

  /* ---------- 离线示例题的文案替换 ---------- */
  if (!K.live && K.q === 'train') {
    Object.assign(SLABEL, { support: '倾向学习率', mixed: '看情况', oppose: '倾向特征尺度' });
    state.route[0].label = MAIN_Q;
    state.trail[0].label = '🔍 ' + MAIN_Q;
    $('#q').value = $('#q2').value = MAIN_Q;
    if (!K.embed) {
      openGap = function () {
        addTrail('☁ 迷雾');
        showModal(`<div style="text-align:center">${fox(110, 'think')}<h2 style="margin:0">☁ 这片海域还在迷雾里</h2></div>
          <div class="concl" style="margin-top:14px">在“训练震荡”相关讨论中，<b>“${GAP.q}”</b> 被多次问到，但几乎没有高质量回答。</div>
          <div class="cmt hit"><span class="fl">证据</span>${GAP.evidence}<span class="to">→ ${GAP.stat}</span></div>`);
      };
    }
  }

  if (!K.embed) return;

  const targetOrigin = location.protocol === 'file:' ? '*' : location.origin;
  const post = (m) => {
    try {
      if (parent !== window) {
        parent.postMessage(Object.assign({ kb: 1, context: K.context || '' }, m), targetOrigin);
      }
    } catch (e) {}
  };

  /* ---------- 只留地图画面 ---------- */
  document.documentElement.classList.add('bare');
  document.title = '冰原地图 · 看山自习室';
  $('#landing').classList.add('hidden');
  $('#loading').classList.add('hidden');
  try { stopHero(); } catch (e) {}
  try { coachEnd && coachEnd(false); } catch (e) {}
  try { localStorage.setItem('kb-coach-done', '1'); } catch (e) {}
  const A = $('#app');
  A.classList.remove('hidden');
  state.animate = true;
  fitVB();
  setVB(vb0());
  let fitT = 0;
  addEventListener('resize', () => {
    clearTimeout(fitT);
    fitT = setTimeout(() => {
      fitVB();
      setVB(state.dive ? vbDive() : vb0());
      renderMap();
    }, 60);
  });

  /* ---------- 状态打包给自习室 ---------- */
  const item = (it) => {
    const p = it.post && P(it.post);
    return { t: it.t, src: it.src, post: it.post || '', gem: !!it.gem, cite: (p && p.cite) || 0 };
  };
  const card = (p) => (typeof p === 'object'
    ? { post: p.id, t: p.title, author: p.author, role: p.role, votes: fmt(p.votes), verified: p.verified, lived: p.lived, gem: !!p.gem, cite: p.cite || 0 }
    : { t: p, post: '' });

  function demoSnapshot() {
    const b = curBerg(), i = curIdx(), n = FIELD.bergs.length;
    const main = state.field === 'main', I = main ? null : ISLANDS[state.field];
    const order = ['up', 'par', 'main', 'opp', 'down'];
    return {
      live: false,
      field: state.field,
      q: main ? MAIN_Q : I.q,
      dir: main ? '' : I.dir,
      dive: state.dive,
      f: state.f,
      idx: i,
      n,
      names: FIELD.bergs.map((x) => ({ id: x.id, name: x.name, emoji: x.emoji })),
      berg: {
        id: b.id, name: b.name, emoji: b.emoji, conclusion: b.conclusion, count: b.count,
        cons: Math.round(b.cons * 100), stance: SLABEL[sKey(b.mean)],
        pos: Math.round((Math.max(-1, Math.min(1, b.mean)) + 1) / 2 * 100),
        ends: window.KB_ENDS || ['不值得', '值得'],
        above: (b.above || []).map(card),
        under: BANDS.map((L) => ({ k: L.k, name: L.name, items: (b.under[L.k] || []).map(item) })),
      },
      route: order.map((k) => ({ k, label: k === 'main' ? '起点' : ISLANDS[k].dir, q: k === 'main' ? MAIN_Q : ISLANDS[k].q, here: state.field === k, seen: state.visited.has(k) })),
      explored: state.trail.length,
      lit: state.visited.size,
    };
  }

  function liveSnapshot() {
    const M = window.KB_LIVE_MODEL;
    if (!M) return null;
    const F = M.field;
    const n = F.bergs.length;
    const i = n ? curIdx() : 0;
    const b = n ? F.bergs[i] : null;
    return {
      live: true,
      context: M.context,
      field: 'main',
      q: M.query,
      dir: '',
      mode: M.mode,
      classification: M.classification,
      fromCache: M.fromCache,
      warnings: M.warnings,
      dive: state.dive,
      f: state.f,
      idx: i,
      n,
      names: F.bergs.map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, count: x.count })),
      berg: b ? {
        id: b.id,
        name: b.name,
        emoji: b.emoji,
        conclusion: b.conclusion,
        count: b.count,
        aboveCount: b.aboveCount,
        underCount: b.underCount,
        above: b.above,
        under: M.bands.map((L) => ({ k: L.k, name: L.name, items: b.under[L.k] || [] })),
      } : null,
      related: M.relatedIslands,
    };
  }

  function snapshot() {
    return K.live ? liveSnapshot() : demoSnapshot();
  }

  let sendT = 0;
  const sync = () => {
    clearTimeout(sendT);
    sendT = setTimeout(() => {
      const s = snapshot();
      if (s) post({ type: 'state', s });
    }, 60);
  };

  /* 地图自己的面板 / 弹窗 / 航线 / 信息卡都不再显示，改为通知自习室 */
  const _updateFocus = updateFocus;
  updateFocus = function () {
    if (K.live && !window.KB_LIVE_MODEL) return;
    _updateFocus();
    $('#focus').classList.add('hide');
    sync();
  };
  const _renderRoute = renderRoute;
  renderRoute = function () {
    if (K.live && !window.KB_LIVE_MODEL) return;
    _renderRoute();
    sync();
  };
  const _setDive = setDive;
  setDive = function (on) {
    if (K.live && (!window.KB_LIVE_MODEL || !window.KB_LIVE_MODEL.bergs.length)) return;
    _setDive(on);
    sync();
    if (on) post({ type: 'explore', label: curBerg().name + ' · 水下' });
  };
  openBerg = function (i) {
    if (K.live && (!window.KB_LIVE_MODEL || !window.KB_LIVE_MODEL.bergs.length)) return;
    state.opened = true;
    const s = snapshot();
    if (s) post({ type: 'open', s });
    post({ type: 'explore', label: FIELD.bergs[i].name });
  };

  function openLivePost(id) {
    const M = window.KB_LIVE_MODEL;
    const p = M?.postsById?.[id];
    if (!p) return;
    post({
      type: 'post',
      p: {
        live: true,
        context: M.context,
        id: p.id,
        title: p.title,
        author: p.author,
        role: p.role,
        type: p.type,
        votes: p.votes,
        commentCount: p.commentCount,
        selectedComments: p.selectedComments,
        body: p.body,
        url: p.url,
        date: p.date,
        population: p.population,
        themes: p.themes,
        deep: p.deep,
        deepEntries: p.deepEntries,
        primaryBergId: p.primaryBergId,
      },
    });
  }

  openPost = function (id) {
    if (K.live) return openLivePost(id);
    const p = P(id);
    if (!p) return;
    addTrail('📄 ' + p.title.slice(0, 10) + '…');
    post({
      type: 'post',
      p: {
        id: p.id, cite: p.cite || 0, title: p.title, author: p.author, role: p.role,
        votes: fmt(p.votes), verified: p.verified, lived: p.lived, gem: !!p.gem, type: p.type,
        body: p.body, cluster: (CLUSTERS[p.primary] || {}).name || '', clusterId: p.primary,
        comments: p.comments.map((c) => ({ f: c.f, u: c.u, t: c.t, to: c.mount ? (CLUSTERS[c.mount] || {}).name : '', kind: c.kind || '' })),
      },
    });
  };

  openGap = function () {
    if (K.live) return;
    addTrail('☁ 迷雾');
    post({ type: 'gap', g: GAP });
  };

  const _addTrail = addTrail;
  addTrail = function (l) {
    _addTrail(l);
    if (/⛵/.test(l)) post({ type: 'explore', label: l.replace('⛵ ', '') });
  };
  toast = function (t) { post({ type: 'toast', t }); };
  closePanel = function () {};

  let pendingLocate = '';
  function locateLivePost(id) {
    const M = window.KB_LIVE_MODEL;
    if (!M || !id) return;
    const loc = M.locateSource(id);
    if (!loc) {
      post({ type: 'toast', t: '当前冰原中未找到这份材料' });
      return;
    }
    const hasUnder = Object.keys(loc.post.deep || {}).length > 0;
    if (hasUnder && !state.dive) setDive(true);
    const go = () => openLivePost(loc.post.id);
    if (curIdx() !== loc.bergIndex) rotateTo(loc.bergIndex, go);
    else go();
  }

  window.KB_OPEN_RELATED = function (key) {
    const M = window.KB_LIVE_MODEL;
    const itemObj = (M?.relatedIslands || []).find((x) => x.key === key);
    if (itemObj) post({ type: 'related', item: itemObj });
  };

  /* ---------- 自习室发来的指令 ---------- */
  window.addEventListener('message', (e) => {
    if (e.source !== parent) return;
    if (location.protocol !== 'file:' && e.origin !== location.origin) return;
    const d = e.data || {};
    if (!d.kbParent) return;
    if (K.live && d.context && d.context !== K.context) return;

    if (d.type === 'theme' && (d.theme === 'day' || d.theme === 'night')) {
      document.documentElement.dataset.theme = d.theme;
      renderMap();
    }
    if (d.type === 'filter' && !K.live) { state.f[d.k] = !!d.on; renderMap(); updateFocus(); }
    if (d.type === 'dive') setDive(!!d.on);
    if (d.type === 'rotate') rotateBy(d.d);
    if (d.type === 'goto' && FIELD && FIELD.bergs) {
      const i = FIELD.bergs.findIndex((b) => b.id === d.id);
      if (i >= 0) rotateTo(i);
    }
    if (d.type === 'gotoCluster' && !K.live) {
      const go = () => { const i = ORDER.indexOf(d.id); if (i >= 0) rotateTo(i); };
      if (state.field !== 'main') { sail('main'); setTimeout(go, 1000); } else go();
    }
    if (d.type === 'sail' && !K.live && (d.key === 'main' || ISLANDS[d.key]) && state.field !== d.key) {
      sail(d.key, d.key === 'main' ? undefined : ISLANDS[d.key].q);
    }
    if (d.type === 'getPost') openPost(d.id);
    if (d.type === 'locatePost' && K.live) {
      if (!window.KB_LIVE_MODEL) pendingLocate = d.id;
      else locateLivePost(d.id);
    }
    if (d.type === 'inset') {
      const from = VB.r || 0, to = +d.r || 0, t0 = performance.now();
      if (from === to) return;
      (function step(t) {
        const k = Math.min(1, (t - t0) / 380), q = 1 - Math.pow(1 - k, 3);
        VB.r = from + (to - from) * q;
        fitVB();
        setVB(state.dive ? vbDive() : vb0());
        renderMap();
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    if (d.type === 'hello') {
      if (!K.live || window.KB_LIVE_MODEL) sync();
    }
  });

  if (K.live) {
    renderMap();
    post({ type: 'ready' });
    window.LiveAtlas.loadExploration(K.context)
      .then(({ atlas, fromCache, warnings }) => {
        const model = window.LiveAtlas.buildLiveIcefieldModel(atlas, { fromCache, warnings });
        window.KB_LIVE_MODEL = model;
        MAIN_Q = model.query;
        BANDS.splice(0, BANDS.length, ...model.bands);
        state.field = 'main';
        state.rot = 0;
        state.dive = false;
        state.opened = false;
        fitVB();
        setVB(vb0());
        renderMap();
        if (model.bergs.length) {
          post({ type: 'explore', label: model.bergs[0].name });
        }
        post({ type: 'state', s: snapshot() });
        if (pendingLocate) {
          const pid = pendingLocate;
          pendingLocate = '';
          locateLivePost(pid);
        }
      })
      .catch((err) => {
        renderMap();
        post({ type: 'error', message: err.message || '冰原探索暂不可用。', expired: !!err.expired });
      });
    return;
  }

  renderMap();
  updateFocus();
  renderRoute();
  post({ type: 'ready' });
  if (/[?&]dive=1/.test(location.search)) setTimeout(() => setDive(true), 300);
})();
