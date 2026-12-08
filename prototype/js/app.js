/* 看山自习室 · 交互原型 · 主流程
 * 覆盖：双视角舞台（我的书桌 ↔ 4/12/25人全景）、左上角个人状态切换器 + 离开贴牌留言、
 * 极简底部学习栏（书桌便利贴每日清单 + 正/倒计时 + 非核心收纳）、提醒、声音、装扮、记录与设置。 */
window.App = (function () {
  const { $, $$, esc, pick, hms, human, clock, icon, face, toast, modal, register, openPanel, closePanel, renderPanel, sw, stopKeys } = UI;
  const S = Study.S, C = CFG;
  const app = { inTable: false, speaking: false, visiting: null };

  /* ================= 舞台 ================= */
  Scene.mount($('#stageHost'));
  Avatar.mount();
  const tags = document.getElementById('tagLayer');
  Scene.el('polygon', { points: C.DEV_OUTLINES.desk, class: 'occ-outline dev-only-desk' }, tags);
  const sb = C.DEV_OUTLINES.seatBox;
  Scene.el('rect', { x: sb.x, y: sb.y, width: sb.w, height: sb.h, class: 'pose-outline dev-only-desk' }, tags);
  const freePoseBox = Scene.el('rect', { class: 'pose-outline' }, tags);
  Avatar.onChange(() => {
    const im = !Avatar.isDesk() && $$('#freeAvatarGroup .pose').find((i) => i.getAttribute('opacity') === '1');
    if (im) ['x', 'y', 'width', 'height'].forEach((a) => freePoseBox.setAttribute(a, im.getAttribute(a)));
    else freePoseBox.setAttribute('width', 0);
    placeFloating();
  });
  const masterSlider = $('#masterSlider');
  if (masterSlider) {
    masterSlider.oninput = (e) => {
      const v = +e.target.value;
      Scene.setMasterOpacity(v / 100);
      $('#masterVal').textContent = v + '%';
    };
  }

  // 全景点击空位换座 / 点击朋友弹出轻名片
  Avatar.onSeatSelect((idx) => {
    S.seatIndex = idx; Study.save();
    Avatar.setSeatIndex(idx);
    window.Room?.sync();
    placeFloating();
    toast('已换到新座位');
  });
  Avatar.onFriendClick((fid, ev) => window.Room?.openFriendCard(fid, ev));

  /* ================= 气泡 / 座位贴牌 ================= */
  const bubble = $('#bubble'); let bubbleT;
  function say(text, ms = 3200, opts = {}) {
    if (app.inTable && !opts.force) return;
    clearTimeout(bubbleT);
    $('.b-text', bubble).textContent = text;
    const acts = $('.b-actions', bubble); acts.innerHTML = '';
    (opts.actions || []).forEach(([id, label]) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => opts.onAction(id); acts.appendChild(b); });
    bubble.classList.toggle('private', !!opts.private);
    bubble.classList.add('show'); placeFloating();
    if (ms) bubbleT = setTimeout(() => { bubble.classList.remove('show'); opts.onTimeout && opts.onTimeout(); }, ms);
  }
  function hideBubble() { clearTimeout(bubbleT); bubble.classList.remove('show'); }
  function placeFloating() {
    const w = bubble.offsetWidth, h = bubble.offsetHeight;
    if (Avatar.isDesk()) {
      const a = Avatar.anchor() || { x: C.SEAT.bubbleAnchor[0], y: C.SEAT.bubbleAnchor[1] };
      const p = Scene.toScreen(a.x, a.y);
      bubble.style.left = Math.max(12, p.x - w - 36) + 'px';
      bubble.style.top = Math.max(84, p.y + 24) + 'px';
    } else {
      const a = Avatar.anchor() || { x: C.SEAT.x - 200, y: 380, left: C.SEAT.x - 300 };
      const p = Scene.toScreen(a.left + 40, a.y);
      bubble.style.left = Math.max(12, p.x - w) + 'px';
      bubble.style.top = Math.max(84, p.y - h + 20) + 'px';
    }
    const sp = Avatar.seatPoint(), seat = Scene.toScreen(sp.x, sp.y);
    const st = $('#seatTag'); st.style.left = seat.x + 'px'; st.style.top = seat.y + 'px';
  }
  window.addEventListener('resize', placeFloating);
  function seatTag(titleHtml, noteText = '') {
    const st = $('#seatTag');
    if (!titleHtml) { st.innerHTML = ''; st.classList.remove('show'); return; }
    st.innerHTML = `<span class="st-title">${titleHtml}</span>${noteText ? `<small class="st-note">“${esc(noteText)}”</small>` : ''}`;
    st.classList.add('show');
    placeFloating();
  }

  /* ================= 全局浮卡管理 ================= */
  function closePopovers(exceptId = '') {
    ['statusPop', 'todoPop', 'timerPop', 'calPop', 'friendCard'].forEach((id) => {
      if (id !== exceptId) { const el = $('#' + id); if (el) el.hidden = true; }
    });
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#statusWrap,#goalTrigger,#todoPop,#timerModeBtn,#timerPop,#barCalBtn,#calPop,#friendCard,.f-av-btn,.friend-seat')) return;
    closePopovers();
  });

  /* ================= 左上角：个人状态切换器 ================= */
  function currentStatusKey() {
    if (app.inTable) return 'discuss';
    return S.status === 'idle' ? 'online' : S.status;
  }
  function renderStatusPill() {
    const k = currentStatusKey();
    const m = C.STATUS_META[k] || C.STATUS_META.online;
    const btn = $('#myStatusBtn');
    btn.className = `status-pill glass-d ${m.cls}`;
    $('#myStatusAv').style.cssText = face(S.outfit);
    $('#myStatusDot').style.background = m.color;
    $('#myStatusLabel').textContent = m.label;
    $('#myStatusSub').textContent = k === 'away' && S.awayNote ? S.awayNote : (k === 'study' ? `今日 ${human(Study.todayTotal())}` : m.desc);
  }
  function renderStatusPop() {
    const pop = $('#statusPop');
    const cur = currentStatusKey();
    const opts = ['online', 'study', 'rest', 'away'];
    pop.innerHTML = `
      <div style="font-size:11.5px;color:var(--ink2);padding:2px 6px 6px">切换个人状态（任意时刻可切）</div>
      ${opts.map((k) => {
        const m = C.STATUS_META[k];
        return `<button class="sp-item ${m.cls} ${cur === k ? 'on' : ''}" data-st="${k}"><i></i><div><b>${m.label}</b><small>${m.desc}</small></div></button>`;
      }).join('')}
      <div class="sp-away">
        <div style="font-size:11.5px;color:var(--ink2);margin-bottom:6px">暂时离开桌面贴牌留言（给来找你的人看）</div>
        <div style="display:flex;gap:6px">
          <input class="inp" id="awayNoteIn" maxlength="30" placeholder="写一句离开留言，如：拿外卖 10 分钟回" value="${esc(S.awayNote)}">
          <button class="btn sm accent" id="awayNoteSave">保存</button>
        </div>
        <div class="presets">${C.AWAY_PRESETS.map((t) => `<button type="button" data-pre="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>
      <div class="sp-room-foot">
        ${window.Room?.isSolo?.()
          ? `<button type="button" class="sp-room-act" id="spJoinLobby">${icon('users', 'xs')}当前单人独处 · 去换房大厅${icon('chev-right', 'xs')}</button>`
          : `<button type="button" class="sp-room-act is-leave" id="spLeaveRoom">${icon('door', 'xs')}退出「${esc((window.Room?.roomName?.() || '当前房间').slice(0, 10))}」· 切为单人自习</button>`}
      </div>`;
    stopKeys(pop);
    $('#spLeaveRoom', pop) && ($('#spLeaveRoom', pop).onclick = () => {
      pop.hidden = true;
      window.Room?.enterSoloMode?.();
    });
    $('#spJoinLobby', pop) && ($('#spJoinLobby', pop).onclick = () => {
      pop.hidden = true;
      window.Room?.openModule?.('lobby', 'public');
    });
    $$('[data-st]', pop).forEach((b) => (b.onclick = () => {
      const k = b.dataset.st;
      if (app.inTable) { toast('正在讨论桌中，回书桌后可切换状态'); return; }
      if (k === 'study') startStudy();
      else if (k === 'rest') rest();
      else if (k === 'away') {
        const note = $('#awayNoteIn', pop).value.trim();
        S.awayNote = note; Study.save();
        away();
      } else if (k === 'online') {
        dismissReminder(); Study.pause('idle'); syncAvatar(); renderBar(); window.Room?.sync();
        toast('状态已切为「在线」');
      }
      renderStatusPill();
      if (k !== 'away') pop.hidden = true; else renderStatusPop();
    }));
    const applyNote = (val) => {
      S.awayNote = val.trim().slice(0, 30); Study.save();
      if (S.status !== 'away' && !app.inTable) away();
      else { syncAvatar(); renderStatusPill(); window.Room?.sync(); }
      toast(S.awayNote ? `离开贴牌已更新：“${S.awayNote}”` : '已清空离开留言');
      pop.hidden = true;
    };
    $('#awayNoteSave', pop).onclick = () => applyNote($('#awayNoteIn', pop).value);
    $('#awayNoteIn', pop).addEventListener('keydown', (e) => { if (e.key === 'Enter') applyNote(e.target.value); });
    $$('[data-pre]', pop).forEach((b) => (b.onclick = () => { $('#awayNoteIn', pop).value = b.dataset.pre; applyNote(b.dataset.pre); }));
  }
  $('#myStatusBtn').onclick = (e) => {
    e.stopPropagation();
    const pop = $('#statusPop');
    const willOpen = pop.hidden;
    closePopovers('statusPop');
    if (willOpen) { renderStatusPop(); pop.hidden = false; } else pop.hidden = true;
  };

  /* ================= 个人学习目标工作台（桌面电脑入口：长期目标 + 今日目标） ================= */
  function primaryLongGoal() {
    return S.longGoals.find((g) => g.primary) || S.longGoals[0] || null;
  }
  function calcLongPct(g) {
    if (!g) return 0;
    if (g.milestones && g.milestones.length) {
      const done = g.milestones.filter((m) => m.done).length;
      return Math.round((done / g.milestones.length) * 100);
    }
    return Math.max(0, Math.min(100, g.progress || 0));
  }
  function daysLeft(dateStr) {
    if (!dateStr) return '';
    const d = Math.ceil((new Date(dateStr + 'T23:59:59') - Date.now()) / 86400000);
    if (isNaN(d)) return '';
    return d > 0 ? `剩 ${d} 天` : d === 0 ? '今天截止' : `已过 ${-d} 天`;
  }
  function syncLaptopGoal() {
    if (app.visiting || S.viewMode !== 'desk') {
      Scene.renderLaptopGoal({ hidden: true });
      return;
    }
    const doneCnt = S.todos.filter((t) => t.done).length;
    const lg = primaryLongGoal();
    const curTodo = S.todos.find((t) => t.id === S.activeTodoId && !t.done) || S.todos.find((t) => !t.done) || S.todos[0] || null;
    Scene.renderLaptopGoal({
      hidden: false,
      longTitle: lg ? lg.title : '',
      longPct: lg ? calcLongPct(lg) : 0,
      longDays: lg?.deadline ? daysLeft(lg.deadline) : '',
      activeTitle: curTodo?.text || S.goal || '',
      todayDone: doneCnt,
      todayTotal: S.todos.length,
    });
  }

  /* ================= 电脑屏入口：「学习目标」双标签分级抽屉（今日目标 | 长期目标） ================= */
  let goalTab = 'today'; // today | long
  let addingLongInDrawer = false;
  let expandGoalId = primaryLongGoal()?.id || null;

  register('goals', {
    title: '学习目标',
    icon: 'target',
    renderTabs(tabsEl) {
      const todayPending = S.todos.filter((t) => !t.done).length;
      const longCnt = (S.longGoals || []).length;
      tabsEl.innerHTML = [
        ['today', `今日目标${todayPending ? ` (${todayPending})` : ''}`],
        ['long', `长期目标${longCnt ? ` (${longCnt})` : ''}`],
      ].map(([k, lbl]) => `<button type="button" data-gt="${k}" class="${goalTab === k ? 'on' : ''}">${lbl}</button>`).join('');
      tabsEl.onclick = (e) => {
        const b = e.target.closest('button[data-gt]');
        if (b) { goalTab = b.dataset.gt; renderPanel(); }
      };
    },
    render(el) {
      const lgs = S.longGoals || [];
      const anchorText = Study.getNextAnchorText();
      const anchorTask = (typeof S.nextAnchor === 'object' && S.nextAnchor?.taskTitle) ? S.nextAnchor.taskTitle : '';
      const doneCnt = S.todos.filter((t) => t.done).length;

      if (goalTab === 'today') {
        el.innerHTML = `
          ${anchorText ? `
            <div class="gl-bookmark">
              <div class="gl-bm-body">
                <small>🔖 上次进度书签${anchorTask ? ` · ${esc(anchorTask)}` : ''}</small>
                <span>${esc(anchorText)}</span>
              </div>
              <button type="button" class="icon-btn sm" id="glClrAnchor" title="清除书签">${icon('x', 'xs')}</button>
            </div>` : ''}

          <div class="gl-summary-bar">
            <span>今日已完成 <b>${doneCnt}</b> / ${S.todos.length}</span>
            <div class="gl-sum-track"><i style="width:${S.todos.length ? Math.round((doneCnt / S.todos.length) * 100) : 0}%"></i></div>
          </div>

          <div class="tp-add" style="margin:10px 0">
            <input class="inp" id="glTodoIn" maxlength="36" placeholder="写一条今天要完成的目标…">
            <button type="button" class="btn sm primary" id="glTodoAdd">添加</button>
          </div>

          <div class="gl-today-list">
            ${S.todos.map((t) => {
              const isAct = t.id === S.activeTodoId;
              const parentGoal = t.goalId ? lgs.find((g) => g.id === t.goalId) : null;
              return `<div class="gl-todo-item ${t.done ? 'done' : ''} ${isAct ? 'active' : ''}">
                <button type="button" class="tp-chk" data-tchk="${t.id}" title="勾选完成">${t.done ? icon('check', 'xs') : ''}</button>
                <button type="button" class="gl-todo-txt" data-tpick="${t.id}" title="设为当前专注目标">
                  <b>${esc(t.text)}</b>
                  ${parentGoal ? `<small>${esc(parentGoal.title)}</small>` : ''}
                </button>
                ${isAct ? '<span class="tag ok" style="margin:0">当前</span>' : ''}
                <button type="button" class="icon-btn sm hover-del" data-tdel="${t.id}" title="删除">${icon('x', 'xs')}</button>
              </div>`;
            }).join('') || '<p class="empty">今天还没有目标，写下第一条开始专注吧</p>'}
          </div>`;

        stopKeys(el);
        $('#glClrAnchor', el) && ($('#glClrAnchor', el).onclick = () => { Study.consumeNextAnchor(); renderPanel(); toast('已清除进度书签'); });
        const addTodo = () => {
          const v = $('#glTodoIn', el).value.trim(); if (!v) return;
          const item = { id: 't' + Date.now(), text: v, done: false, goalId: primaryLongGoal()?.id || '' };
          S.todos.unshift(item); S.activeTodoId = item.id;
          if (S.status === 'study') Study.switchTask(item.id, item.text);
          Study.save(); syncActiveGoal(); renderPanel();
        };
        $('#glTodoAdd', el).onclick = addTodo;
        $('#glTodoIn', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });
        $$('[data-tchk]', el).forEach((b) => (b.onclick = () => {
          const it = S.todos.find((x) => x.id === b.dataset.tchk); if (!it) return;
          it.done = !it.done;
          if (it.done) toast(`完成今日目标：“${it.text}”`);
          Study.save(); syncActiveGoal(); renderPanel();
        }));
        $$('[data-tpick]', el).forEach((b) => (b.onclick = () => {
          const it = S.todos.find((x) => x.id === b.dataset.tpick); if (!it) return;
          S.activeTodoId = it.id;
          if (S.status === 'study') Study.switchTask(it.id, it.text);
          Study.save(); syncActiveGoal(); renderPanel();
        }));
        $$('[data-tdel]', el).forEach((b) => (b.onclick = () => {
          S.todos = S.todos.filter((x) => x.id !== b.dataset.tdel);
          Study.save(); syncActiveGoal(); renderPanel();
        }));
        return;
      }

      /* Tab 2: 长期目标（独立分级视图，可一键将阶段子步骤推入今日目标） */
      el.innerHTML = `
        <div class="sec" style="margin-top:4px">
          <div class="sec-h">
            <h3>阶段与长期目标</h3>
            <button type="button" class="btn sm ${addingLongInDrawer ? 'ghost' : 'primary'}" id="glAddLongBtn">${addingLongInDrawer ? '取消' : '+ 新建长期目标'}</button>
          </div>
          ${addingLongInDrawer ? `
            <div class="gh-new-long card" style="margin-bottom:10px">
              <div class="nb-row">
                <input class="inp" id="glTitle" maxlength="24" placeholder="长期目标名称，如：考研数学一轮复习">
                <button type="button" class="btn sm primary" id="glSave">创建</button>
              </div>
              <div class="nb-row" style="margin-top:6px">
                <span style="font-size:11.5px;color:var(--ink2)">截止日期（可选）</span>
                <input class="inp" id="glDate" type="date" style="flex:0 0 142px;margin-left:auto" value="">
              </div>
            </div>` : ''}
          <div class="gh-long-list">
            ${lgs.map((g) => {
              const pct = calcLongPct(g), left = daysLeft(g.deadline), exp = expandGoalId === g.id;
              return `<div class="gl-card">
                <div class="gl-top" data-exp="${g.id}" style="cursor:pointer">
                  <div class="gl-title">
                    <b>${esc(g.title)}</b>
                    ${left ? `<small style="color:var(--ink2);font-size:11px">${left}</small>` : ''}
                  </div>
                  <div class="gl-acts">
                    <span class="gl-pct">${pct}%</span>
                    <button type="button" class="icon-btn sm hover-del" data-delg="${g.id}" title="删除">${icon('x', 'xs')}</button>
                  </div>
                </div>
                <div class="gl-prog" data-exp="${g.id}" style="cursor:pointer"><div class="gl-bar"><i style="width:${pct}%"></i></div></div>
                ${exp ? `
                  <div class="gl-ms">
                    ${(g.milestones || []).map((ms) => `
                      <div class="gl-ms-i ${ms.done ? 'done' : ''}">
                        <button type="button" class="tp-chk" data-mchk="${g.id}:${ms.id}">${ms.done ? icon('check', 'xs') : ''}</button>
                        <span>${esc(ms.text)}</span>
                        ${!ms.done ? `<button type="button" class="gl-ms-push" data-mpush="${g.id}:${ms.id}" title="加入今日目标">加入今日</button>` : ''}
                        <button type="button" class="icon-btn sm hover-del" style="width:20px;height:20px" data-mdel="${g.id}:${ms.id}">${icon('x', 'xs')}</button>
                      </div>`).join('')}
                    <div class="gl-ms-add">
                      <input class="inp" data-minp="${g.id}" maxlength="32" placeholder="添加阶段子步骤，回车创建…">
                    </div>
                  </div>` : ''}
              </div>`;
            }).join('') || '<p class="empty">暂无长期目标，点击右上角创建一个阶段方向吧</p>'}
          </div>
        </div>`;

      stopKeys(el);
      $('#glAddLongBtn', el).onclick = () => { addingLongInDrawer = !addingLongInDrawer; renderPanel(); };
      if (addingLongInDrawer) {
        const saveLg = () => {
          const title = $('#glTitle', el).value.trim();
          if (!title) return toast('请填写长期目标名称');
          const g = {
            id: 'lg' + Date.now(), title, deadline: $('#glDate', el).value || '', progress: 0,
            primary: !S.longGoals.length, milestones: [],
          };
          S.longGoals.unshift(g);
          expandGoalId = g.id; addingLongInDrawer = false;
          Study.save(); syncLaptopGoal(); renderPanel();
        };
        $('#glSave', el).onclick = saveLg;
        $('#glTitle', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') saveLg(); });
      }
      $$('[data-exp]', el).forEach((b) => (b.onclick = (e) => {
        if (e.target.closest('[data-delg]')) return;
        expandGoalId = expandGoalId === b.dataset.exp ? null : b.dataset.exp;
        renderPanel();
      }));
      $$('[data-delg]', el).forEach((b) => (b.onclick = (e) => {
        e.stopPropagation();
        S.longGoals = S.longGoals.filter((x) => x.id !== b.dataset.delg);
        if (S.longGoals.length && !S.longGoals.some((x) => x.primary)) S.longGoals[0].primary = true;
        Study.save(); syncLaptopGoal(); renderPanel();
      }));
      $$('[data-mchk]', el).forEach((b) => (b.onclick = () => {
        const [gid, mid] = b.dataset.mchk.split(':');
        const g = S.longGoals.find((x) => x.id === gid), ms = g?.milestones?.find((x) => x.id === mid);
        if (!ms) return;
        ms.done = !ms.done; g.progress = calcLongPct(g);
        Study.save(); syncLaptopGoal(); renderPanel();
      }));
      $$('[data-mpush]', el).forEach((b) => (b.onclick = () => {
        const [gid, mid] = b.dataset.mpush.split(':');
        const g = S.longGoals.find((x) => x.id === gid), ms = g?.milestones?.find((x) => x.id === mid);
        if (!ms) return;
        const exist = S.todos.find((x) => x.text === ms.text);
        if (exist) { S.activeTodoId = exist.id; exist.done = false; }
        else {
          const item = { id: 't' + Date.now(), text: ms.text, done: false, goalId: g.id };
          S.todos.unshift(item);
          S.activeTodoId = item.id;
        }
        if (S.status === 'study') Study.switchTask(S.activeTodoId, ms.text);
        Study.save(); syncActiveGoal();
        toast(`已加入今日目标：「${ms.text}」`);
      }));
      $$('[data-mdel]', el).forEach((b) => (b.onclick = () => {
        const [gid, mid] = b.dataset.mdel.split(':');
        const g = S.longGoals.find((x) => x.id === gid);
        if (!g) return;
        g.milestones = (g.milestones || []).filter((x) => x.id !== mid);
        g.progress = calcLongPct(g);
        Study.save(); syncLaptopGoal(); renderPanel();
      }));
      $$('[data-minp]', el).forEach((inp) => {
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          const v = inp.value.trim(); if (!v) return;
          const g = S.longGoals.find((x) => x.id === inp.dataset.minp);
          if (!g) return;
          g.milestones = g.milestones || [];
          g.milestones.push({ id: 'ms' + Date.now(), text: v, done: false });
          g.progress = calcLongPct(g);
          Study.save(); syncLaptopGoal(); renderPanel();
        });
      });
    },
  });

  function openGoalHub(tab = 'today') {
    closePopovers();
    if (tab === 'today' || tab === 'long') goalTab = tab;
    openPanel('goals', { force: true });
  }

  /* ================= 底部简洁学习栏：仅展示与添加「今日目标」（不含长期目标） ================= */
  function syncActiveGoal() {
    const active = S.todos.find((t) => t.id === S.activeTodoId) || S.todos.find((t) => !t.done) || S.todos[0];
    if (active) { S.activeTodoId = active.id; S.goal = active.text; }
    else { S.activeTodoId = ''; S.goal = ''; }
    const doneCnt = S.todos.filter((t) => t.done).length;
    const gt = $('#goalText');
    if (gt) gt.textContent = S.goal || '添加今日目标';
    const tc = $('#todoCount');
    if (tc) tc.textContent = S.todos.length ? `今日 ${doneCnt}/${S.todos.length}` : '今日目标';
    syncLaptopGoal();
  }

  function promoteNoteToTask(title) {
    const v = String(title || '').trim().slice(0, 36);
    if (!v) return;
    const exist = S.todos.find((x) => x.text === v);
    if (exist) {
      S.activeTodoId = exist.id;
      exist.done = false;
    } else {
      const item = { id: 't' + Date.now(), text: v, done: false, goalId: primaryLongGoal()?.id || '' };
      S.todos.unshift(item);
      S.activeTodoId = item.id;
    }
    S.goal = v;
    if (S.status === 'study') Study.switchTask(S.activeTodoId, v);
    Study.save();
    syncActiveGoal();
    if (UI.current() === 'goals') renderPanel();
    toast(`已加入今日目标：「${v}」`);
  }

  function renderTodoPop() {
    const pop = $('#todoPop');
    const anchorText = Study.getNextAnchorText();
    const doneCnt = S.todos.filter((t) => t.done).length;
    pop.innerHTML = `
      <div class="tp-head">
        <b>${icon('target', 'sm')}今日目标</b>
        <small style="color:var(--ink2);font-size:11.5px">${doneCnt}/${S.todos.length} 已完成</small>
      </div>
      ${anchorText ? `
        <div class="tp-bm-strip">
          <span>🔖 上次停在：${esc(anchorText)}</span>
          <button type="button" class="icon-btn sm" id="tpClrBm" title="清除进度书签" style="width:20px;height:20px">${icon('x', 'xs')}</button>
        </div>` : ''}
      <div class="tp-list">
        ${S.todos.map((t) => `
          <div class="tp-item ${t.done ? 'done' : ''} ${t.id === S.activeTodoId ? 'active' : ''}">
            <button type="button" class="tp-chk" data-chk="${t.id}" title="勾选完成">${t.done ? icon('check', 'xs') : ''}</button>
            <button type="button" class="tp-txt" data-pick="${t.id}" title="设为当前目标">${esc(t.text)}</button>
            <button type="button" class="icon-btn sm hover-del" style="width:22px;height:22px" data-del="${t.id}" title="删除">${icon('x', 'xs')}</button>
          </div>`).join('') || '<p class="empty" style="padding:10px 0">今天还没有目标，在下方写一条吧</p>'}
      </div>
      <div class="tp-add">
        <input class="inp" id="todoIn" maxlength="36" placeholder="添加今日目标…">
        <button type="button" class="btn sm primary" id="todoAdd">添加</button>
      </div>
      <button type="button" class="tp-all-link" id="tpOpenAll">
        <span>管理全部目标与长期计划</span>
        ${icon('chev-right', 'xs')}
      </button>`;
    stopKeys(pop);
    $('#tpOpenAll', pop).onclick = () => openGoalHub('long');
    $('#tpClrBm', pop) && ($('#tpClrBm', pop).onclick = () => { Study.consumeNextAnchor(); renderTodoPop(); });
    $$('[data-chk]', pop).forEach((b) => (b.onclick = () => {
      const it = S.todos.find((x) => x.id === b.dataset.chk);
      if (!it) return;
      it.done = !it.done;
      if (it.done) toast(`完成今日目标：“${it.text}”`);
      Study.save(); syncActiveGoal(); renderTodoPop();
    }));
    $$('[data-pick]', pop).forEach((b) => (b.onclick = () => {
      const it = S.todos.find((x) => x.id === b.dataset.pick);
      if (!it) return;
      S.activeTodoId = it.id;
      if (S.status === 'study') Study.switchTask(it.id, it.text);
      Study.save(); syncActiveGoal(); renderTodoPop();
    }));
    $$('[data-del]', pop).forEach((b) => (b.onclick = () => {
      S.todos = S.todos.filter((x) => x.id !== b.dataset.del);
      Study.save(); syncActiveGoal(); renderTodoPop();
    }));
    const add = () => {
      const v = $('#todoIn', pop).value.trim(); if (!v) return;
      const item = { id: 't' + Date.now(), text: v, done: false, goalId: primaryLongGoal()?.id || '' };
      S.todos.unshift(item); S.activeTodoId = item.id;
      if (S.status === 'study') Study.switchTask(item.id, item.text);
      Study.save(); syncActiveGoal(); renderTodoPop();
    };
    $('#todoAdd', pop).onclick = add;
    $('#todoIn', pop).addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  }

  function openTaskPop() {
    openGoalHub('today');
  }

  $('#goalTrigger') && ($('#goalTrigger').onclick = (e) => {
    e.stopPropagation();
    openGoalHub('today');
  });

  /* 单时钟模式切换浮卡：默认正计时，可选 15 / 30 / 60 / 90 分钟 + 自定义倒计时，或切回正计时 */
  function renderTimerPop() {
    const pop = $('#timerPop'), tm = S.timer;
    const isOn = tm.mode === 'down';
    pop.innerHTML = `
      <div class="tpop-head">
        <b>计时方式</b>
        ${isOn ? `<span class="tag ok">倒计时 · ${tm.targetMin} 分钟</span>` : '<span class="tag">当前正计时</span>'}
      </div>
      <div class="radios tm-grid" id="tmPreset">
        ${[15, 30, 60, 90].map((m) => `<button type="button" data-min="${m}" class="${isOn && tm.targetMin === m ? 'on' : ''}">${m} 分钟</button>`).join('')}
      </div>
      <div class="tpop-custom">
        <span>自定义</span>
        <input class="num" id="tmCustom" type="number" min="1" max="240" value="${tm.targetMin || 60}">
        <span>分钟</span>
        <button type="button" class="btn sm primary" id="tmApply" style="margin-left:auto">开启</button>
      </div>
      ${isOn ? `<button type="button" class="btn sm ghost block" id="tmOff" style="margin-top:8px">切回正计时</button>` : ''}`;
    stopKeys(pop);
    $$('#tmPreset button', pop).forEach((b) => (b.onclick = () => {
      const m = +b.dataset.min;
      Study.setTimer({ mode: 'down', targetMin: m, resetSeg: true });
      pop.hidden = true;
      renderBar();
      toast(`已切换为 ${m} 分钟倒计时，到点轻声提醒`);
    }));
    const applyCustom = () => {
      const v = Math.max(1, Math.min(240, +$('#tmCustom', pop).value || 60));
      Study.setTimer({ mode: 'down', targetMin: v, resetSeg: true });
      renderBar(); pop.hidden = true;
      toast(`已切换为 ${v} 分钟倒计时`);
    };
    $('#tmApply', pop).onclick = applyCustom;
    $('#tmCustom', pop).addEventListener('keydown', (e) => { if (e.key === 'Enter') applyCustom(); });
    $('#tmOff', pop) && ($('#tmOff', pop).onclick = () => {
      Study.setTimer({ mode: 'up' });
      renderBar(); pop.hidden = true;
      toast('已切回正计时');
    });
  }

  const fmtCd = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
  };

  $('#timerModeBtn') && ($('#timerModeBtn').onclick = (e) => {
    e.stopPropagation();
    const pop = $('#timerPop'); const open = pop.hidden;
    closePopovers('timerPop');
    if (open) { renderTimerPop(); pop.hidden = false; } else pop.hidden = true;
  });

  /* 底部最左单个音乐图标：默认静音，点击打开声音抽屉，开启播放后点亮轻音波 */
  function renderBarSound() {
    const s = S.sound;
    const btn = $('#barSoundBtn');
    if (!btn) return;
    const isPlaying = s.mode === 'noise' || (s.mode === 'music' && s.playing);
    btn.classList.toggle('is-playing', isPlaying);
    if (!isPlaying) {
      btn.title = '声音 · 当前静音，点击开启音乐或白噪音';
    } else if (s.mode === 'music') {
      const nm = MUSIC.find((x) => x[0] === s.track)?.[1] || '轻音乐';
      btn.title = `正在播放：${nm} · 点击切换或静音`;
    } else {
      const nm = NOISE.find((x) => x[0] === s.noise)?.[1] || '白噪音';
      btn.title = `正在播放：${nm} · 点击切换或静音`;
    }
  }
  $('#barSoundBtn') && ($('#barSoundBtn').onclick = (e) => {
    e.stopPropagation();
    closePopovers();
    openPanel('sound');
  });

  /* 底部日历按钮：直接打开一体化「学习日历与完整报告」 */
  $('#barCalBtn') && ($('#barCalBtn').onclick = (e) => {
    e.stopPropagation();
    closePopovers();
    window.Report?.open?.('month');
  });

  /* 纯点击喝水计数（详细统计归入学习报告） */
  function pulseWaterBtn(showPlus = true) {
    const btn = $('#btnWater');
    if (!btn) return;
    btn.classList.remove('pop');
    if (showPlus) btn.classList.remove('show-plus');
    void btn.offsetWidth;
    btn.classList.add('pop');
    if (showPlus) btn.classList.add('show-plus');
  }
  function drinkWater(source = 'btn') {
    if (source === 'btn') {
      Study.logWater(true);
      S.remind.waterBase = Study.studied();
      delete S.remind.snooze.water;
      Study.save();
      window.Report?.log?.('water', 'done');
      if (!app.inTable && S.status !== 'away') Avatar.once('drink', 2200);
      pulseWaterBtn(true);
      renderBar();
      const cnt = Study.waterTodayCount();
      say(`记下了，今天第 ${cnt} 杯水～`, 2000);
      return;
    }
    if (window.Reminder) {
      const r = Reminder.recordDrink('mug');
      pulseWaterBtn(true);
      renderBar();
      return r;
    }
    Study.logWater(true);
    if (!app.inTable && S.status !== 'away') Avatar.once('drink', 2400);
    pulseWaterBtn(true);
    renderBar();
    say('记下了，刚喝过水。', 2000);
  }
  $('#btnWater').onclick = (e) => { e.stopPropagation(); drinkWater('btn'); };
  $('#barFold').onclick = () => setBarFolded(true);

  function renderBar() {
    document.body.className = document.body.className.replace(/\bstate-\w+/g, '').trim() + ' state-' + S.status;
    const owner = Study.isOwner();
    const hasCountdown = S.timer.mode === 'down';
    const studiedStr = hms(Study.studied());
    const remMs = hasCountdown ? Study.countdownRemaining() : 0;
    const isDone = hasCountdown && remMs <= 0;
    const isWarn = hasCountdown && !isDone && remMs <= 3 * 60000;

    // 单时钟显示：正计时走累计时间，倒计时直接原地切换为剩余时间
    const mainClockStr = hasCountdown ? (isDone ? '00:00' : fmtCd(remMs)) : studiedStr;
    $('#barTime').textContent = mainClockStr;
    $('#capTime').textContent = mainClockStr;

    const barEl = $('#bar');
    if (barEl) {
      barEl.classList.toggle('is-cd', hasCountdown);
      barEl.classList.toggle('is-cd-warn', isWarn);
      barEl.classList.toggle('is-cd-done', isDone);
    }
    const tBtn = $('#timerModeBtn');
    if (tBtn) {
      tBtn.classList.toggle('on', hasCountdown);
      tBtn.title = hasCountdown
        ? (isDone ? `倒计时已完成（${S.timer.targetMin || 30}分钟）· 点击调整或切回正计时` : `倒计时中（共 ${S.timer.targetMin || 30} 分钟）· 点击修改或切回正计时`)
        : '设置倒计时（当前为正计时）';
    }
    const calDayEl = $('#barCalDay');
    const nowDt = new Date();
    if (calDayEl) calDayEl.textContent = String(nowDt.getDate());
    const calBtn = $('#barCalBtn');
    if (calBtn) {
      const wk = '日一二三四五六'[nowDt.getDay()];
      calBtn.title = `${nowDt.getMonth() + 1}月${nowDt.getDate()}日 周${wk} · 今日已学 ${human(Study.todayTotal())} · 点击打开学习日历与报告`;
    }
    if (window.Report?.refresh) Report.refresh();

    const edgeProg = $('#timerProg');
    const fill = $('#timerProgFill');
    if (edgeProg && fill) {
      edgeProg.hidden = !hasCountdown;
      if (hasCountdown) {
        const remPct = Math.max(0, Math.min(100, (1 - Study.countdownProgress()) * 100));
        fill.style.width = `${isDone ? 100 : remPct.toFixed(2)}%`;
      }
    }

    const wCnt = Study.waterTodayCount();
    const wEl = $('#waterCnt');
    if (wEl) wEl.textContent = String(wCnt);
    const wBtn = $('#btnWater');
    if (wBtn) {
      wBtn.classList.toggle('has-water', wCnt > 0);
      wBtn.title = `今日已喝 ${wCnt} 杯水 · 点击 +1（详细记录见学习报告）`;
    }

    const tt = $('#tvTimer');
    if (tt) {
      const stLabel = app.inTable && S.status === 'study' ? '学习中 · 讨论' : (C.STATUS_META[currentStatusKey()]?.label || '在线');
      tt.innerHTML = `<i style="background:${S.status === 'study' ? '#22c55e' : '#94a3b8'}"></i>${S.status === 'idle' ? '未开始计时' : stLabel} · ${mainClockStr}`;
    }

    // 有设计感的「开始学习 / 休息 / 继续学习」与「结束」按钮状态
    const mainBtn = $('#btnMain');
    if (mainBtn) {
      const stateMap = {
        idle:  { cls: 'is-idle',  ic: 'play',   lbl: '开始学习' },
        study: { cls: 'is-study', ic: 'coffee', lbl: '休息' },
        rest:  { cls: 'is-rest',  ic: 'play',   lbl: '继续学习' },
        away:  { cls: 'is-rest',  ic: 'play',   lbl: '继续学习' },
      };
      const stCfg = stateMap[S.status] || stateMap.idle;
      mainBtn.className = `act-main ${stCfg.cls}`;
      if (mainBtn.dataset.st !== S.status) {
        mainBtn.dataset.st = S.status;
        mainBtn.innerHTML = `${icon(stCfg.ic, 'xs')}<span>${stCfg.lbl}</span>`;
      }
      mainBtn.disabled = !owner;
    }
    $('#btnEnd').disabled = !owner;
    $('#btnEnd').hidden = !S.session && S.status === 'idle';
    document.title = S.status === 'study' ? `${mainClockStr} · 看山自习室` : '看山自习室';
    renderBarSound();
    syncActiveGoal();
    renderStatusPill();
    renderBadges();
  }
  function ensureTimerOwner(onOwned) {
    if (Study.isOwner()) { onOwned(); return; }
    const lastBeat = Math.max(S.beat || 0, S.lastTick || 0);
    // 若原计时标签页已超过 15 秒无心跳（大概率已关闭），直接自动接管避免卡死
    if (!lastBeat || Date.now() - lastBeat > 15000) {
      Study.takeOver();
      renderBar();
      onOwned();
      return;
    }
    modal(`<h2>另一窗口正在计时</h2>
      <p class="sub">当前学习计时正由另一个标签页控制。接管后本窗口将无缝继续，原窗口会自动停止，时长不会重复累计。</p>
      <div class="foot"><button type="button" class="btn" data-x="0">取消</button><button type="button" class="btn primary" data-x="1">接管到当前窗口</button></div>`,
    (m, close) => {
      $('[data-x="0"]', m).onclick = close;
      $('[data-x="1"]', m).onclick = () => {
        Study.takeOver();
        close();
        renderBar();
        toast('已将计时接管到当前窗口');
        onOwned();
      };
    });
  }

  function renderBadges() {
    const b = [];
    const camBadge = window.ReminderPanel ? ReminderPanel.badgeHTML() : '';
    if (camBadge) b.push(camBadge);
    if (!Study.isOwner()) b.push(`<button type="button" class="badge warn is-takeover" id="barTakeOverBtn" title="点击立即将计时接管到当前窗口">另一窗口计时中 · 点击接管</button>`);
    $('#barBadges').innerHTML = b.join('');
    const toBtn = $('#barTakeOverBtn');
    if (toBtn) {
      toBtn.onclick = (e) => {
        e.stopPropagation();
        Study.takeOver();
        renderBar();
        toast('已接管计时，现在可正常暂停或结束');
      };
    }
    document.body.classList.toggle('cam-active', window.Perception?.state?.().phase === 'running');
  }
  setInterval(() => {
    // 若旧窗口超过 18 秒无心跳（已关闭或离开），自动接管以免长期挂着不可操作的提示
    if (S.session && !Study.isOwner()) {
      const lastBeat = Math.max(S.beat || 0, S.lastTick || 0);
      if (!lastBeat || Date.now() - lastBeat > 18000) Study.takeOver();
    }
    renderBar();
    const g = Study.tick();
    if (g) askGap(g);
  }, 500);

  // 自动陪伴动作轮换（当 studyPose === 'auto' 且处于学习中时，偶尔柔和切换阅读/写作）
  setInterval(() => {
    if (S.status === 'study' && S.studyPose === 'auto' && !app.inTable && !Avatar.busy && Avatar.isDesk() && !S.lowMotion) {
      const next = S.activity === 'read' ? 'write' : 'read';
      Study.setActivity(next);
      Avatar.setBase(next);
    }
  }, 55000);

  function setBarFolded(f) { S.ui.bar = !f; Study.save(); $('#bar').classList.toggle('folded', f); $('#capsule').hidden = !f; }
  $('#capsule').onclick = () => { if (app.visiting) leaveVisit(); else setBarFolded(false); };

  /* ================= 好友房间「串门」模式 ================= */
  function renderVisitBanner() {
    const el = $('#visitBanner');
    if (!el) return;
    if (!app.visiting) { el.hidden = true; return; }
    const p = Room.person(app.visiting);
    const st = Room.statusOf(app.visiting);
    const m = C.STATUS_META[st] || C.STATUS_META.online;
    el.innerHTML = `
      <span class="vb-av ${m.cls}" style="${face(p.outfit)}"><i></i></span>
      <span class="vb-txt">正在 <b>${esc(p.name)}的书桌</b> 串门<small> · ${m.label}</small></span>
      <button class="btn sm accent" id="vbNote">${icon('note', 'xs')}贴便签</button>
      <button class="btn sm" id="vbBack">回到我的书桌</button>`;
    el.hidden = false;
    $('#vbNote', el).onclick = () => window.DeskNotes?.openFriendDesk(app.visiting);
    $('#vbBack', el).onclick = () => leaveVisit();
  }
  function playVisitTransition(opts, midWork) {
    const el = $('#visitTrans');
    if (!el || S.lowMotion) {
      return Promise.resolve().then(midWork);
    }
    return new Promise((resolve) => {
      el.innerHTML = `
        <div class="vt-curtain left"></div>
        <div class="vt-curtain right"></div>
        <div class="vt-badge">
          <div class="vt-av-ring">
            <span class="vt-av" style="${face(opts.outfit || S.outfit)}"></span>
            <i class="vt-wave"></i>
            <i class="vt-wave d2"></i>
          </div>
          <b>${esc(opts.title)}</b>
          ${opts.sub ? `<small>${esc(opts.sub)}</small>` : ''}
        </div>`;
      el.classList.remove('open');
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('in'));
      setTimeout(async () => {
        try { await midWork(); } catch (e) {}
        el.classList.add('open');
        setTimeout(() => {
          el.classList.remove('in', 'open');
          el.hidden = true;
          el.innerHTML = '';
          resolve();
        }, 320);
      }, opts.holdMs || 360);
    });
  }

  async function visitFriend(fid) {
    if (!fid || fid === 'me') return leaveVisit();
    if (app.inTable) return toast('正在讨论桌中，回书桌后再去串门');
    const p = Room.person(fid); if (!p) return;
    closePopovers(); closePanel();
    window.Room?.closeDrawer();
    await playVisitTransition({
      outfit: p.outfit,
      title: `轻敲门 · 去${p.name}的书桌串门`,
      sub: '不会打扰 TA 的专注计时',
      holdMs: 380,
    }, async () => {
      app.visiting = fid;
      document.body.classList.add('is-visiting');
      const r = C.ROOMS.find((x) => x.id === S.room) || C.ROOMS[0];
      Scene.setView(r, 'desk');
      await Avatar.setView(r, 'desk', S.seatIndex);
      await Avatar.setOutfit(C.OUTFITS.find((o) => o.id === p.outfit) || C.OUTFITS[0]);
      hideBubble();
      syncAvatar();
      renderVisitBanner();
      syncLaptopGoal();
      window.DeskNotes?.syncDesk();
      window.IceMap?.paintBook();
      window.Perception?.sync();
    });
    const st = Room.statusOf(fid);
    toast(st === 'away' || st === 'offline' ? `来到了${p.name}的书桌，TA 刚好不在，可以去桌角留张便签` : `来到了${p.name}的书桌，点击桌角便利贴可悄悄留纸条`);
  }
  async function leaveVisit(silent = false) {
    if (!app.visiting) return;
    const work = async () => {
      app.visiting = null;
      document.body.classList.remove('is-visiting');
      renderVisitBanner();
      const r = C.ROOMS.find((x) => x.id === S.room) || C.ROOMS[0];
      Scene.setView(r, S.viewMode);
      await Avatar.setView(r, S.viewMode, S.seatIndex);
      await Avatar.setOutfit(C.OUTFITS.find((o) => o.id === S.outfit) || C.OUTFITS[0]);
      hideBubble();
      syncAvatar();
      paintViewSwitch();
      syncLaptopGoal();
      window.DeskNotes?.syncDesk();
      window.IceMap?.paintBook();
      window.Perception?.sync();
    };
    if (silent) await work();
    else await playVisitTransition({ outfit: S.outfit, title: '回到我的书桌', sub: '看山还在等你继续', holdMs: 280 }, work);
    if (!silent) toast('已回到我的书桌');
  }

  /* ================= 学习状态流转 ================= */
  const studyAct = () => (S.studyPose === 'auto' ? S.activity : S.studyPose);
  const baseFor = () => (app.inTable ? 'away' : { idle: 'idle', study: studyAct(), rest: 'rest', away: 'away' }[S.status]);
  function syncAvatar() {
    if (app.visiting) {
      const fid = app.visiting;
      const st = Room.statusOf(fid);
      const pose = st === 'study' ? (fid === 'lin' || fid === 'qing' ? 'write' : 'read')
        : st === 'rest' ? 'rest'
        : (st === 'away' || st === 'offline') ? 'away'
        : 'idle';
      Avatar.setBase(pose);
      if (st === 'away') seatTag(`${icon('door', 'xs')}暂时离开`, Room.awayNoteOf(fid));
      else if (st === 'offline') seatTag(`${icon('door', 'xs')}离线中`, '可以在桌角留张便签');
      else seatTag('');
      renderVisitBanner();
      return;
    }
    Avatar.setBase(baseFor());
    if (app.inTable) seatTag(`${icon('table', 'xs')}讨论中`);
    else if (S.status === 'away') seatTag(`${icon('door', 'xs')}暂时离开`, S.awayNote);
    else seatTag('');
  }

  function humanPrecise(ms) {
    if (!ms || ms < 1000) return '不到 1 秒';
    if (ms < 60000) return `${Math.round(ms / 1000)} 秒`;
    return human(ms);
  }

  /* 进度书签只做轻量提醒与切回原目标，绝不往今日清单里塞入一条假的新目标 */
  function showNextAnchorPrompt(anchorText, inStudy = false) {
    if (!anchorText) return;
    const obj = (typeof S.nextAnchor === 'object' && S.nextAnchor) ? S.nextAnchor : null;
    const linkedTodo = obj?.taskId ? S.todos.find((x) => x.id === obj.taskId) : null;
    const needSwitch = linkedTodo && linkedTodo.id !== S.activeTodoId;
    const taskHint = obj?.taskTitle ? `（${obj.taskTitle}）` : '';
    const actions = needSwitch
      ? [['switch-orig', `切回「${linkedTodo.text.slice(0, 10)}」`], ['ok-bm', '知道了'], ['clr-bm', '清除书签']]
      : [['ok-bm', '知道了'], ['clr-bm', '清除书签']];

    say(`🔖 上次进度书签：「${anchorText}」${taskHint}`, 0, {
      actions,
      onAction: (act) => {
        hideBubble();
        if (act === 'switch-orig' && linkedTodo) {
          S.activeTodoId = linkedTodo.id;
          if (S.status === 'study') Study.switchTask(linkedTodo.id, linkedTodo.text);
          Study.save();
          syncActiveGoal();
          toast(`已切回原目标：「${linkedTodo.text}」`);
        } else if (act === 'clr-bm') {
          Study.consumeNextAnchor();
          if (UI.current() === 'goals') renderPanel();
          toast('已清除进度书签');
        }
      },
    });
  }

  function startStudy() {
    ensureTimerOwner(() => {
      const wasIdle = S.status === 'idle';
      Study.start();
      if (!app.inTable) { Avatar.setBase('idle'); setTimeout(() => { if (S.status === 'study') syncAvatar(); }, 520); }
      seatTag('');
      const anchor = (wasIdle && S.privacy.rememberProgress !== false) ? Study.getNextAnchorText() : '';
      if (anchor) {
        showNextAnchorPrompt(anchor, true);
      } else {
        say(wasIdle ? pick(C.LINES.start) : C.LINES.back);
      }
      renderBar(); window.Room?.sync(); window.Perception?.sync(); window.ReminderPanel?.refresh();
    });
  }
  function rest() {
    ensureTimerOwner(() => {
      window.Reminder?.dismiss(); Study.pause('rest');
      if (!app.inTable) { Avatar.setBase('rest'); if (Avatar.isDesk()) Avatar.once('stretch', 2400); }
      say(C.LINES.rest); renderBar(); window.Room?.sync(); window.Perception?.sync(); window.ReminderPanel?.refresh();
    });
  }
  function away(note) {
    ensureTimerOwner(() => {
      if (note !== undefined) Study.setAwayNote(note);
      window.Reminder?.dismiss(); Study.pause('away'); hideBubble(); syncAvatar(); renderBar(); window.Room?.sync(); window.Perception?.sync(); window.ReminderPanel?.refresh();
      toast(S.awayNote ? `已暂离 · 桌面已挂牌：“${S.awayNote}”` : '已暂停累计，桌面已挂“暂时离开”贴牌');
    });
  }

  /* M2-3：轻量化闯关结算战报（双时长接力动画 + 伙伴逐一点亮/看山独伴暖光特效 + 单输入框默认展开） */
  function openSessionReview(rev) {
    if (!rev) return;
    const noteCnt = window.DeskNotes ? DeskNotes.countSince(rev.start) : 0;
    const sumCnt = (S.summaries || []).filter((s) => (s.at || 0) >= rev.start).length;
    const waterCnt = rev.waterCount ?? (S.remind.waterLog || []).filter((w) => (w.t || 0) >= rev.start && (w.t || 0) <= (rev.end || Date.now())).length;
    const ms = rev.ms || 0;
    const isShort = ms < 30000;
    const mins = Math.floor(ms / 60000);
    const badgeText = mins >= 90 ? '超长续航' : mins >= 45 ? '深度沉浸' : mins >= 15 ? '稳稳推进' : '顺利起步';
    const peers = window.Room?.presentPeers ? Room.presentPeers() : [];
    const showPeers = peers.slice(0, 5);
    const extraPeers = Math.max(0, peers.length - showPeers.length);
    const isSolo = peers.length === 0;
    const activeTodo = S.todos.find((t) => t.id === S.activeTodoId && !t.done);

    const todayAfter = Study.todayTotal();
    const todayBefore = Math.max(0, todayAfter - ms);

    const fmtTally = (curMs) => {
      const s = Math.max(0, Math.round(curMs / 1000));
      if (s < 60) return `${s} 秒`;
      const m = Math.floor(s / 60), rs = s % 60;
      if (m < 60) return rs ? `${m} 分 ${rs} 秒` : `${m} 分钟`;
      const h = Math.floor(m / 60), rm = m % 60;
      return `${h} 小时 ${rm} 分`;
    };
    const fmtTodayRoll = (curMs) => {
      // 若本趟不足 1 分钟但有秒数，滚动时也展示精确分钟/秒变化让动画清晰可见
      if (todayAfter - todayBefore < 60000 && curMs < todayAfter && todayAfter > 0) {
        const s = Math.max(0, Math.round(curMs / 1000));
        if (s < 60) return `${s} 秒`;
      }
      return human(curMs);
    };

    // 14 枚轻量纸花彩屑参数（落定瞬间炸开飘落）
    const sparks = [
      [-92, -46, '#fbbf24', 0], [-64, -68, '#34d399', 40], [-28, -76, '#60a5fa', 20],
      [18, -78, '#f472b6', 60], [58, -66, '#fbbf24', 30], [94, -44, '#38bdf8', 50],
      [-110, -8, '#a78bfa', 70], [112, -10, '#4ade80', 80], [-78, 28, '#fb7185', 90],
      [82, 26, '#facc15', 45], [-42, -52, '#38bdf8', 110], [44, -50, '#fb923c', 100],
      [-14, -58, '#4ade80', 130], [16, -54, '#c084fc', 120],
    ];

    const companionHTML = isSolo ? `
      <div class="tally-row companion is-solo" data-trow="2" id="tallyCompRow">
        <div class="solo-stage">
          <span class="solo-halo"></span>
          <span class="solo-stars" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✧</i></span>
          <span class="tt-av solo-av" style="${face(S.outfit, 'idle')}"></span>
        </div>
        <div class="tr-comp">
          <b>这一趟看山一直在桌前静静陪着你</b>
          <small>独自专注的每一分钟，都很闪亮</small>
        </div>
      </div>` : `
      <div class="tally-row companion is-group" data-trow="2" id="tallyCompRow">
        <div class="tc-group-wrap">
          <div class="tc-avs" id="tallyCompAvs">
            <span class="tc-av is-me ${S.lowMotion ? 'lit' : ''}" data-cav="0" title="看山（一直陪着你）">
              <span class="tc-av-img" style="${face(S.outfit, 'idle')}"></span>
              <em class="tc-star">✦</em>
              <small>看山</small>
            </span>
            ${showPeers.map((p, idx) => `
              <span class="tc-av ${S.lowMotion ? 'lit' : ''}" data-cav="${idx + 1}" title="${esc(p.name)}">
                <span class="tc-av-img" style="${face(p.outfit, 'idle')}"></span>
                <em class="tc-star">✦</em>
                <small>${esc(p.name)}</small>
              </span>`).join('')}
            ${extraPeers > 0 ? `<span class="tc-av tc-more ${S.lowMotion ? 'lit' : ''}" data-cav="${showPeers.length + 1}"><b>+${extraPeers}</b></span>` : ''}
          </div>
          <div class="tr-comp">
            <b>看山和 ${peers.length} 位同房伙伴一直陪着你</b>
            <small>只记录真实投入，不评判、不打分</small>
          </div>
        </div>
      </div>`;

    const initNote = rev.reflection || rev.nextAnchor || '';

    modal(`
      <div class="rev-modal tally-modal">
        <div class="tally-hero" id="tallyHero">
          <div class="tally-shimmer"></div>
          <div class="tally-sparks" id="tallySparks" aria-hidden="true">
            ${sparks.map(([tx, ty, col, delay]) => `<i style="--tx:${tx}px;--ty:${ty}px;--c:${col};--sd:${delay}ms"></i>`).join('')}
          </div>
          <div class="tally-top-row">
            <span class="tally-kicker">✨ 本趟自习战报 <em>${clock(rev.start)} – ${clock(rev.end)}</em></span>
            <button type="button" class="tally-skip-pill" id="tallySkipAnim">${S.lowMotion ? '直接关闭 ×' : '跳过动画 ›'}</button>
          </div>
          <div class="tally-dual">
            <div class="td-card">
              <div class="td-head">
                <small>本次专注</small>
                <span class="tally-stamp ${S.lowMotion ? 'pop' : ''}" id="tallyStamp">${badgeText}</span>
              </div>
              <strong class="td-num ${S.lowMotion ? 'landed' : 'rolling'}" id="tallyScore">${S.lowMotion ? fmtTally(ms) : '0 秒'}</strong>
            </div>
            <div class="td-card is-today">
              <div class="td-head">
                <small>今日累计</small>
                <em class="tr-today-delta" id="tallyTodayDelta">+${fmtTally(ms)}</em>
              </div>
              <strong class="td-num ${S.lowMotion ? 'landed' : ''}" id="tallyTodayVal">${human(S.lowMotion ? todayAfter : todayBefore)}</strong>
            </div>
          </div>
          <div class="tally-prog-wrap">
            <div class="tally-prog-track">
              <i class="tally-prog-fill ${S.lowMotion ? 'done' : ''}" id="tallyProgFill" style="width:${S.lowMotion ? 100 : 0}%"></i>
            </div>
            <div class="tally-prog-meta">
              <span id="tallyProgHint">${S.lowMotion ? '本趟收获已稳稳汇入今日累计' : '正在将本趟专注汇入今日累计…'}</span>
              <b id="tallyProgPct">${S.lowMotion ? '100%' : '0%'}</b>
            </div>
          </div>
        </div>

        <div class="tally-rows">
          <div class="tally-row" data-trow="0">
            <span class="tt-ic water">${icon('drop', 'sm')}</span>
            <span class="tr-lbl">本趟补水打卡</span>
            <b class="tr-val" id="tallyWater">+${S.lowMotion ? waterCnt : 0} 次</b>
          </div>
          <div class="tally-row" data-trow="1">
            <span class="tt-ic note">${icon('pen', 'sm')}</span>
            <span class="tr-lbl">留下的笔记与纪要</span>
            <b class="tr-val">+${noteCnt + sumCnt} 条</b>
          </div>
          ${companionHTML}
        </div>

        ${isShort ? '<div class="note" style="margin-top:10px">本次不足 30 秒，若是误点开始，点左下角可直接丢弃。</div>' : ''}

        <!-- 默认展开的单一轻量输入框（合并心得与进度书签，零额外点击负担） -->
        <div class="tally-note-box">
          <label class="tally-note-lbl" for="revNote">${icon('pen', 'xs')}顺手记一句本趟心得或进度（可选）</label>
          <input class="inp" id="revNote" maxlength="120" placeholder="写一句本趟心得或下次进度（如：线代看到 P37 例 4，下次提醒我）…" value="${esc(initNote)}">
          ${activeTodo ? `
            <label class="tally-done-chk">
              <input type="checkbox" id="revMarkDone">
              <span>顺便把「${esc(activeTodo.text)}」勾为已完成</span>
            </label>` : ''}
        </div>

        <div class="tally-foot">
          ${isShort
            ? '<button type="button" class="btn sm ghost danger" id="revDiscard">丢弃本次</button>'
            : '<button type="button" class="btn sm ghost" id="revQuickSkip">跳过复盘</button>'}
          <div class="tally-foot-r">
            ${!isShort ? '<button type="button" class="btn sm ghost" id="revOpenRep">看学习报告</button>' : ''}
            <button type="button" class="btn primary" id="revSave">收下，去休息</button>
          </div>
        </div>
      </div>`,
    (m, close) => {
      stopKeys(m);
      const scoreEl = $('#tallyScore', m);
      const stampEl = $('#tallyStamp', m);
      const todayEl = $('#tallyTodayVal', m);
      const deltaEl = $('#tallyTodayDelta', m);
      const progFill = $('#tallyProgFill', m);
      const progPct = $('#tallyProgPct', m);
      const progHint = $('#tallyProgHint', m);
      const waterEl = $('#tallyWater', m);
      const sparksEl = $('#tallySparks', m);
      const skipBtn = $('#tallySkipAnim', m);
      const rows = $$('[data-trow]', m);
      const compAvs = $$('[data-cav]', m);
      const compRow = $('#tallyCompRow', m);
      let rafId = null;
      let rafTodayId = null;
      let timers = [];
      let animDone = !!S.lowMotion;

      const clearAll = () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (rafTodayId) cancelAnimationFrame(rafTodayId);
        timers.forEach((t) => clearTimeout(t));
        timers = [];
      };

      const finishAnim = (withBurst = true) => {
        clearAll();
        animDone = true;
        if (scoreEl) {
          scoreEl.textContent = fmtTally(ms);
          scoreEl.classList.remove('rolling');
          scoreEl.classList.add('landed');
        }
        if (todayEl) {
          todayEl.textContent = human(todayAfter);
          todayEl.classList.remove('rolling');
          todayEl.classList.add('landed');
        }
        if (progFill) { progFill.style.width = '100%'; progFill.classList.add('done'); }
        if (progPct) progPct.textContent = '100%';
        if (progHint) progHint.textContent = '本趟收获已稳稳汇入今日累计';
        if (waterEl) waterEl.textContent = `+${waterCnt} 次`;
        if (stampEl) stampEl.classList.add('pop');
        if (withBurst && sparksEl && !S.lowMotion) sparksEl.classList.add('burst');
        rows.forEach((r) => r.classList.add('in'));
        compAvs.forEach((av) => av.classList.add('lit'));
        if (compRow && isSolo) compRow.classList.add('solo-lit');
        if (skipBtn) skipBtn.textContent = '直接关闭 ×';
        $('#revSave', m)?.classList.add('ready-glow');
      };

      const runTodayRelay = () => {
        if (todayEl) todayEl.classList.add('rolling');
        if (deltaEl && ms > 0) deltaEl.classList.add('fly');
        const dur2 = 560;
        const t1 = performance.now();
        const step2 = (now) => {
          const p = Math.min(1, (now - t1) / dur2);
          const ease = 1 - Math.pow(1 - p, 3);
          const cur = todayBefore + (todayAfter - todayBefore) * ease;
          const pct = Math.round(58 + ease * 42);
          if (todayEl) todayEl.textContent = p >= 1 ? human(todayAfter) : fmtTodayRoll(cur);
          if (progFill) progFill.style.width = `${pct}%`;
          if (progPct) progPct.textContent = `${pct}%`;
          if (p < 1) {
            rafTodayId = requestAnimationFrame(step2);
          } else {
            if (todayEl) {
              todayEl.classList.remove('rolling');
              todayEl.classList.add('landed');
            }
            if (progFill) { progFill.style.width = '100%'; progFill.classList.add('done'); }
            if (progPct) progPct.textContent = '100%';
            if (progHint) progHint.textContent = '本趟收获已稳稳汇入今日累计';
            if (sparksEl) sparksEl.classList.add('burst');
            animDone = true;
            if (skipBtn) skipBtn.textContent = '直接关闭 ×';
            $('#revSave', m)?.classList.add('ready-glow');
          }
        };
        rafTodayId = requestAnimationFrame(step2);
      };

      if (animDone) {
        finishAnim(false);
      } else {
        // Phase 1：本次时长滚动 + 进度条 0%→58% + 评价印章
        const dur1 = 740;
        const t0 = performance.now();
        const step1 = (now) => {
          const p = Math.min(1, (now - t0) / dur1);
          const ease = 1 - Math.pow(1 - p, 3);
          const pct = Math.round(ease * 58);
          if (scoreEl) scoreEl.textContent = fmtTally(ms * ease);
          if (waterEl) waterEl.textContent = `+${Math.round(waterCnt * ease)} 次`;
          if (progFill) progFill.style.width = `${pct}%`;
          if (progPct) progPct.textContent = `${pct}%`;
          if (p < 1) {
            rafId = requestAnimationFrame(step1);
          } else {
            if (scoreEl) {
              scoreEl.textContent = fmtTally(ms);
              scoreEl.classList.remove('rolling');
              scoreEl.classList.add('landed');
            }
            if (waterEl) waterEl.textContent = `+${waterCnt} 次`;
            if (stampEl) stampEl.classList.add('pop');
            // Phase 2：今日累计接力上涨 + 进度条 58%→100% 满格撒花
            runTodayRelay();
          }
        };
        rafId = requestAnimationFrame(step1);

        // 战报行依次滑入 + 陪伴者逐一点亮 / 看山独伴暖光点亮
        rows.forEach((r, i) => {
          timers.push(setTimeout(() => {
            r.classList.add('in');
            if (i === 2) {
              if (isSolo) {
                timers.push(setTimeout(() => compRow?.classList.add('solo-lit'), 120));
              } else {
                compAvs.forEach((av, idx) => {
                  timers.push(setTimeout(() => av.classList.add('lit'), 100 + idx * 160));
                });
              }
            }
          }, 220 + i * 200));
        });
      }

      const doSave = (openReportAfter = false, silentToast = false) => {
        clearAll();
        // 体验引导里的示例战报：只展示，不写入学习记录
        if (rev.preview) { close(); if (openReportAfter) window.Report?.open('day'); return; }
        const noteVal = ($('#revNote', m)?.value || '').trim();
        const markDone = Boolean($('#revMarkDone', m)?.checked);
        if (markDone && activeTodo) activeTodo.done = true;
        Study.updateReview(rev.id, { reflection: noteVal, nextAnchor: noteVal, waterCount: waterCnt, saved: true });
        syncActiveGoal();
        close();
        if (UI.current() === 'goals') renderPanel();
        window.Report?.refresh();
        if (openReportAfter) {
          window.Report?.open('day');
          toast('已存入今日学习报告');
        } else if (noteVal) {
          say(`收下啦！下次开始学习我会提醒你：「${noteVal}」`, 4200);
          toast('已收下战报并记好本趟记录');
        } else if (!silentToast) {
          toast(`本趟 ${humanPrecise(ms)} 已收进学习报告，好好休息～`);
        }
      };

      skipBtn.onclick = () => {
        if (!animDone) finishAnim(true);
        else doSave(false, false);
      };
      $('#tallyHero', m).onclick = (e) => {
        if (e.target.closest('#tallySkipAnim')) return;
        if (!animDone) finishAnim(true);
      };

      $('#revDiscard', m) && ($('#revDiscard', m).onclick = () => {
        clearAll();
        if (rev.preview) { close(); return; }
        Study.deleteReview(rev.id);
        close();
        renderBar(); window.Report?.refresh();
        toast('已丢弃本次短暂记录');
      });
      $('#revQuickSkip', m) && ($('#revQuickSkip', m).onclick = () => doSave(false, false));
      $('#revOpenRep', m) && ($('#revOpenRep', m).onclick = () => doSave(true, false));
      $('#revSave', m).onclick = () => doSave(false, false);
      $('#revNote', m)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSave(false, false); });
    });
  }

  /* 体验引导：展示一份示例战报（52 分钟、2 杯水），不写入学习记录 */
  function previewSessionReview() {
    const end = Date.now();
    openSessionReview({ id: 'tour-preview', preview: true, start: end - 52 * 60000, end, ms: 52 * 60000, waterCount: 2 });
  }

  function endStudy() {
    ensureTimerOwner(() => {
      window.Reminder?.dismiss();
      const rev = Study.end();
      const ms = rev?.ms || 0;
      if (!app.inTable) { Avatar.setBase('idle'); if (Avatar.isDesk()) Avatar.once('wave', 2200); }
      say(`${C.LINES.end} 本次学习 ${humanPrecise(ms)}`, 4000);
      renderBar(); window.Room?.sync(); window.Perception?.sync(); window.ReminderPanel?.refresh(); window.Report?.refresh();
      if (rev) openSessionReview(rev);
      else toast('已结束本次学习');
    });
  }

  $('#btnMain').onclick = () => ({ idle: startStudy, study: rest, rest: startStudy, away: startStudy }[S.status])();
  $('#btnEnd').onclick = endStudy;
  let pokeTimes = [];
  document.getElementById('avatarHit').addEventListener('click', () => {
    if (app.visiting) {
      const p = Room.person(app.visiting), st = Room.statusOf(app.visiting);
      if (st === 'study') say(`${p.name}正专心学习，去桌角悄悄留张便签吧～`, 2400);
      else if (st !== 'away' && st !== 'offline') { Avatar.flashSmile(1500); say(`${p.name}朝你微笑点头～`, 2200); }
      return;
    }
    if (!window.Reminder?.activeType?.()) {
      const now = Date.now();
      pokeTimes = pokeTimes.filter((t) => now - t < 4000);
      pokeTimes.push(now);
      if (pokeTimes.length >= 3) {
        pokeTimes = [];
        Avatar.once('wave', 1800);
        Avatar.flashSmile(2200);
        say(pick(['别一直戳我啦，快回去看题，我在旁边陪你呢～', '哈哈好痒！歇够了咱们接着推进一点？', '被你戳醒啦，一起再专注一会儿吧！']), 2800);
      } else {
        Avatar.flashSmile(1600);
        say(pick(C.LINES.poke), 2200);
      }
    }
  });
  // 直接点击桌面上的水杯 = 喝过水
  document.getElementById('mugHit').addEventListener('click', (e) => {
    e.stopPropagation();
    if (app.visiting) return toast(`这是${Room.person(app.visiting).name}的水杯，别偷喝哦～`);
    drinkWater('mug');
  });
  // 直接点击右桌角个人笔记本电脑屏幕主体 = 打开统一「学习目标」右侧大抽屉
  document.getElementById('laptopHit')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (app.visiting) return;
    openGoalHub();
  });
  // 直接点击右桌角笔记本顶部摄像头边框 = 打开「提醒」侧边栏并跳转重新校准坐姿
  document.getElementById('laptopCamHit')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (app.visiting) return;
    closePopovers();
    openPanel('remind', { force: true });
    window.ReminderPanel?.openCalibration('posture');
  });

  /* ================= 计时异常 & 跨窗口接管 ================= */
  let gapOpen = false;
  function askGap(g) {
    if (gapOpen) return; gapOpen = true;
    modal(`<h2>有一段时间无法确认</h2>
      <p class="sub">${clock(g.from)} – ${clock(g.to)}（约 ${human(g.ms)}）这台设备可能休眠或断网了，期间无法确认你是否在学习。已保存的时长不受影响。</p>
      <div class="note">选择后会记为“更正记录”，在「记录」里可以看到。</div>
      <div class="foot"><button class="btn" data-x="0">不计入</button><button class="btn primary" data-x="1">计入这段时间</button></div>`,
    (m, close) => { m.dataset.sticky = '1'; $$('[data-x]', m).forEach((b) => (b.onclick = () => { Study.resolveGap(g, b.dataset.x === '1'); gapOpen = false; close(); toast(b.dataset.x === '1' ? '已计入' : '这段时间不计入'); })); });
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== Study.KEY) return;
    const wasOwner = Study.isOwner();
    Study.reload();
    if (wasOwner && !Study.isOwner()) {
      syncAvatar();
      modal(`<h2>已在另一个窗口继续学习</h2><p class="sub">同一时间只保留一个有效的学习记录。这个窗口已停止计时，时长不会重复累计。</p>
        <div class="foot"><button class="btn" data-x="0">知道了</button><button class="btn primary" data-x="1">在这里接管</button></div>`,
      (m, close) => { $$('[data-x]', m).forEach((b) => (b.onclick = () => { if (b.dataset.x === '1') { Study.takeOver(); toast('已在这个窗口接管计时'); } close(); })); });
    }
    renderBar();
    window.Perception?.sync();
    window.ReminderPanel?.refresh();
  });

  /* ================= 提醒委托（已解耦至 Reminder / Perception / ReminderPanel） ================= */
  app.setSpeaking = (v) => { app.speaking = v; window.Reminder?.setSpeaking(v); };
  const triggerReminder = (type) => window.Reminder?.trigger(type);
  const dismissReminder = () => window.Reminder?.dismiss();

  /* ================= 面板：氛围（双 Tab 合并：声音 + 装扮，保证右侧栏精简 8 槽） ================= */
  const MUSIC = [['lofi', '雪夜 lofi', '舒缓电子钢琴'], ['piano', '冰原钢琴', '慢板分解和弦']];
  const NOISE = [['rain', '雨声'], ['fire', '壁炉'], ['wind', '风雪']];
  function applySound() {
    const s = S.sound; Audio2.ensure();
    const duck = app.inTable && s.duck && window.Room?.voiceOn() ? 0.3 : 1;
    const env = s.envVol * duck;
    Audio2.apply({
      mute: s.mode === 'mute',
      music: s.mode === 'music' && s.playing ? s.track : 'off', musicVol: env,
      noise: { rain: 0, fire: 0, wind: 0, ...(s.mode === 'noise' ? { [s.noise]: env } : {}) },
      remindVol: s.remindVol,
    });
  }
  function renderSoundBody(el) {
    const s = S.sound;
    el.innerHTML = `
      <div class="sec"><div class="sec-h"><h3>模式</h3><small>只影响你自己</small></div>
        <div class="tiles">${[['mute', '静音', '不播放环境声'], ['noise', '白噪音', '雨声、壁炉…'], ['music', '音乐', '内置曲目']].map(([id, n, d]) => `<button class="tile ${s.mode === id ? 'on' : ''}" data-mode="${id}"><b>${n}</b><small>${d}</small></button>`).join('')}</div></div>
      ${s.mode === 'music' ? `<div class="sec"><div class="sec-h"><h3>曲目</h3><small>内置轻音乐</small></div>
        ${MUSIC.map(([id, n, d]) => `<div class="track ${s.track === id ? 'on' : ''}"><button class="play" data-play="${id}">${icon(s.track === id && s.playing ? 'pause' : 'play', 'xs')}</button><b>${n}</b><small>${d}</small></div>`).join('')}</div>` : ''}
      ${s.mode === 'noise' ? `<div class="sec"><div class="sec-h"><h3>白噪音</h3></div><div class="tiles">${NOISE.map(([id, n]) => `<button class="tile ${s.noise === id ? 'on' : ''}" data-noise="${id}"><b>${n}</b></button>`).join('')}</div></div>` : ''}
      <div class="sec"><div class="sec-h"><h3>音量</h3><small>三项分别控制</small></div>
        <div class="card">
          ${[['envVol', '环境声音'], ['voiceVol', '连麦'], ['remindVol', '提醒']].map(([k, n]) => `<div class="vol"><span>${n}</span><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-vol="${k}"><span>${Math.round(s[k] * 100)}</span></div>`).join('')}
        </div>
        <div class="row"><div><div class="t">进入语音讨论时降低背景音</div><div class="desc">离开讨论桌后自动恢复</div></div>${sw(s.duck, 'id="duckSw"')}</div></div>`;
    const upd = () => { applySound(); Study.save(); renderBarSound(); };
    $$('[data-mode]', el).forEach((b) => (b.onclick = () => { s.mode = b.dataset.mode; s.playing = true; upd(); renderPanel(); }));
    $$('[data-play]', el).forEach((b) => (b.onclick = () => { const id = b.dataset.play; if (s.track === id) s.playing = !s.playing; else { s.track = id; s.playing = true; } upd(); renderPanel(); }));
    $$('[data-noise]', el).forEach((b) => (b.onclick = () => { s.noise = b.dataset.noise; upd(); renderPanel(); }));
    $$('[data-vol]', el).forEach((i) => (i.oninput = () => { s[i.dataset.vol] = i.value / 100; i.nextElementSibling.textContent = i.value; upd(); }));
    $('#duckSw', el).onclick = () => { s.duck = !s.duck; upd(); renderPanel(); };
  }

  let wdPick = S.outfit, wdPose = 'idle', ambTab = 'sound';
  function wdPreviewHTML(pose, cur) {
    if (!Avatar.isDesk()) return `<img src="${Avatar.src(pose, cur)}" alt="">`;
    const href = Avatar.deskSceneSrc(pose, cur, Scene.isNight() ? 'night' : 'day');
    return `<svg viewBox="540 165 980 620" preserveAspectRatio="xMidYMid slice">
      <image href="${href}" x="0" y="0" width="${C.SCENE_W}" height="${C.SCENE_H}" preserveAspectRatio="none"/>
    </svg>`;
  }
  function renderWardrobeBody(el) {
    const cur = C.OUTFITS.find((o) => o.id === wdPick) || C.OUTFITS[0];
    const previews = Object.entries(C.POSES);
    if (!previews.some(([p]) => p === wdPose)) wdPose = previews[0][0];
    const useV2Thumb = Avatar.isDesk();
    el.innerHTML = `
      <div class="wd-stage"><span class="tag ${wdPick === S.outfit ? '' : 'warn'}">${wdPick === S.outfit ? '当前装扮' : '预览中 · 房间里还没变'}</span>${wdPreviewHTML(wdPose, cur)}</div>
      <div class="chips">${previews.map(([p, v]) => `<button class="chip ${p === wdPose ? 'on' : ''}" data-pp="${p}">${v.label.split(' / ')[0]}</button>`).join('')}</div>
      <div class="sec"><div class="sec-h"><h3>预设装扮</h3><small>${cur.name} · ${cur.desc}</small></div>
      <div class="wd-grid" style="margin-top:0">${C.OUTFITS.map((o) => `<button class="wd-item ${o.id === wdPick ? 'on' : ''} ${o.id === S.outfit ? 'saved' : ''}" data-o="${o.id}"><img class="${useV2Thumb && o.thumb ? 'v2-thumb' : ''}" src="${useV2Thumb && o.thumb ? o.thumb : Avatar.src('idle', o)}" alt="">${o.name}</button>`).join('')}</div></div>
      <div class="foot"><button class="btn" id="wdCancel">恢复</button><button class="btn primary" id="wdSave" ${wdPick === S.outfit ? 'disabled' : ''}>保存装扮</button></div>`;
    $$('[data-o]', el).forEach((b) => (b.onclick = () => { wdPick = b.dataset.o; renderPanel(); }));
    $$('[data-pp]', el).forEach((b) => (b.onclick = () => { wdPose = b.dataset.pp; renderPanel(); }));
    $('#wdCancel', el).onclick = () => { wdPick = S.outfit; renderPanel(); };
    $('#wdSave', el).onclick = async () => {
      S.outfit = wdPick; Study.save();
      if (!app.visiting) await Avatar.setOutfit(C.OUTFITS.find((o) => o.id === wdPick));
      renderPanel(); renderStatusPill(); say('换好啦！', 2000); toast('已保存，房间里的朋友也会看到新装扮'); window.Room?.sync();
    };
  }
  register('sound', {
    title: '声音',
    sub: '仅影响你自己',
    icon: 'music',
    render: renderSoundBody,
  });

  register('wardrobe', {
    title: '装扮',
    sub: '换一套看山形象',
    icon: 'hanger',
    onClose: () => { wdPick = S.outfit; },
    render: renderWardrobeBody,
  });

  app.openRecords = (tab) => (tab === 'minutes' ? window.AISummary?.openDisc() : window.Report?.open('month'));
  app.renderBar = renderBar;
  app.activeGoalTitle = () => {
    const active = (S.todos || []).find((t) => t.id === S.activeTodoId && !t.done) || (S.todos || []).find((t) => !t.done);
    return (active?.text || S.goal || '').trim();
  };

  /* ================= 面板：设置（v9.2 视觉精修：清晰分区卡片 + 宽松边距 + 点击渐淡反馈与柔和转场） ================= */
  let settingsPage = 'root'; // 'root' | 'advanced'
  let advOpenSec = '';       // '' | 'zhihu' | 'voice' | 'ai'
  let settingsFlashKey = '';
  let settingsPrevPage = '';
  let settingsFlashTimer = null;

  function triggerSettingFade(key) {
    settingsFlashKey = key;
    clearTimeout(settingsFlashTimer);
    settingsFlashTimer = setTimeout(() => { settingsFlashKey = ''; }, 680);
  }

  function voiceSummaryLabel() {
    const cfg = window.QwenSpeech?.config?.() || {};
    const m = ['qwen', 'glm'].includes(cfg.mode) ? cfg.mode : (window.RoomMicrophone?.localModel?.(cfg.mode) || 'sensevoice');
    const map = {
      sensevoice: '本机 SenseVoice',
      paraformer: '本机 Paraformer',
      whisper: '本机 Whisper',
      vosk: '浏览器 Vosk',
      glm: '本机 + GLM 定稿',
      qwen: '千问实时转写',
    };
    return map[m] || '本机语音';
  }

  function aiModelSummaryLabel() {
    const c = S.aiConfig || {};
    if (c.provider === 'server') return '服务端默认';
    if (c.apiKey) return c.model ? `${c.model}` : '已配置密钥';
    return '未配置';
  }

  app.openSettingsAdvanced = (sec = 'ai') => {
    settingsPage = 'advanced';
    advOpenSec = sec || '';
    if (UI.current() === 'settings') renderPanel();
    else openPanel('settings', { force: true });
  };

  register('settings', {
    title: '设置',
    icon: 'gear',
    onClose() {
      settingsPage = 'root';
      advOpenSec = '';
      settingsPrevPage = '';
      settingsFlashKey = '';
    },
    render(el) {
      const isDemo = Study.isDemo();
      const solo = !!window.Room?.isSolo?.();
      S.dev = S.dev || {};
      const devOn = !!S.dev.enabled;
      const pageChanged = settingsPrevPage !== settingsPage;
      settingsPrevPage = settingsPage;
      const flashCls = (k) => (settingsFlashKey === k ? 'is-fade-hit' : '');

      if (settingsPage === 'root') {
        el.innerHTML = `
          <div class="set-stage ${pageChanged ? 'is-entering' : ''}">
            <div class="set-group">
              <div class="set-group-h">
                <h3>${icon('eye', 'xs')}隐私与边界</h3>
                <small>即时生效</small>
              </div>

              <div class="set-card">
                <div class="set-card-h">
                  <span class="set-kicker">${icon('sparkle', 'xs')}陪伴记忆</span>
                  <small>仅你与看山之间</small>
                </div>
                <div class="row ${flashCls('pvMem')}">
                  <div>
                    <div class="t">记住上次学习起点</div>
                    <div class="desc">下次打开时轻声提醒上次停在哪里</div>
                  </div>
                  ${sw(S.privacy.rememberProgress !== false, 'id="pvMem"')}
                </div>
                <div class="row ${flashCls('clearMem')}">
                  <div>
                    <div class="t">清除陪伴记忆</div>
                    <div class="desc">仅清除起点与回顾记忆，不影响学习时长</div>
                  </div>
                  <button type="button" class="btn sm ghost" id="clearMemBtn">清除</button>
                </div>
              </div>

              <div class="set-card ${solo ? 'is-solo-soft' : ''}">
                <div class="set-card-h">
                  <span class="set-kicker is-social">${icon('users', 'xs')}社交可见性</span>
                  <small>${solo ? '单人模式 · 进房后生效' : '控制他人可见边界'}</small>
                </div>
                <div class="row ${flashCls('pvS')}">
                  <div><div class="t">在线状态可见范围</div></div>
                  <select class="inp set-sel" id="pvS">
                    <option value="buddies">自习搭子</option>
                    <option value="room">同房间的人</option>
                    <option value="none">不公开</option>
                  </select>
                </div>
                <div class="row ${flashCls('pvI')}">
                  <div><div class="t">谁可以邀请我</div></div>
                  <select class="inp set-sel" id="pvI">
                    <option value="buddies">自习搭子</option>
                    <option value="none">不接受邀请</option>
                  </select>
                </div>
                <div class="row ${flashCls('pvGoal')}">
                  <div><div class="t">向同房朋友展示当前任务</div></div>
                  ${sw(S.privacy.showGoal !== false, 'id="pvGoal"')}
                </div>
                <div class="row ${flashCls('pvToday')}">
                  <div><div class="t">向同房朋友展示今日时长</div></div>
                  ${sw(S.privacy.showToday !== false, 'id="pvToday"')}
                </div>
              </div>

              <p class="set-trust">动作陪伴与坐姿识别永远仅自己可见，摄像头画面仅在本机处理，绝不上传。</p>
            </div>

            <div class="set-group is-split">
              <div class="set-group-h">
                <h3>${icon('sparkle', 'xs')}体验引导与学习空间</h3>
                <small>体验核心功能，或回到自己的学习记录</small>
              </div>
              <div class="set-card">
                <div class="row">
                  <div>
                    <div class="t">互动体验引导</div>
                    <div class="sub">1 分钟串联目标、冰原、导图、手账与日历</div>
                  </div>
                  <button type="button" class="btn sm primary" id="setStartTour">开始引导</button>
                </div>
                <div class="row">
                  <div>
                    <div class="t">学习空间数据</div>
                    <div class="sub">${Study.isDemo() ? '当前为「2028 考研复习规划」完整体验空间' : '当前为个人学习空间'}</div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                    <button type="button" class="btn sm" id="setLoadShowcase">载入示例</button>
                    <button type="button" class="btn sm ghost" id="setClearBlank">回到个人空间</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="set-group is-split">
              <div class="set-group-h">
                <h3>${icon('sliders', 'xs')}专业与进阶</h3>
                <small>接口密钥与调试工具</small>
              </div>
              <button type="button" class="set-entry" id="openSetAdv">
                <div class="set-entry-ic">${icon('sliders', 'sm')}</div>
                <div class="set-entry-meta">
                  <b>高级功能</b>
                  <small>${window.SessionKeys?.get('zhihu') ? '知乎个人密钥 · ' : ''}${esc(voiceSummaryLabel())} · 纪要：${esc(aiModelSummaryLabel())}${devOn ? ' · 开发者已开' : ''}</small>
                </div>
                ${icon('chev-right', 'sm')}
              </button>
            </div>
          </div>`;

        $('#pvMem', el).onclick = () => { S.privacy.rememberProgress = S.privacy.rememberProgress === false; Study.save(); triggerSettingFade('pvMem'); renderPanel(); };
        $('#clearMemBtn', el).onclick = () => { Study.clearMemory(); toast('已清除陪伴记忆与下次起点'); triggerSettingFade('clearMem'); renderPanel(); window.Report?.refresh(); };
        $('#pvS', el).value = S.privacy.showStatus;
        $('#pvI', el).value = S.privacy.invite;
        $('#pvS', el).onchange = (e) => { S.privacy.showStatus = e.target.value; Study.save(); triggerSettingFade('pvS'); toast('在线状态隐私已更新'); renderPanel(); };
        $('#pvI', el).onchange = (e) => { S.privacy.invite = e.target.value; Study.save(); triggerSettingFade('pvI'); toast('邀请权限已更新'); renderPanel(); };
        $('#pvGoal', el).onclick = () => { S.privacy.showGoal = S.privacy.showGoal === false; Study.save(); triggerSettingFade('pvGoal'); renderPanel(); };
        $('#pvToday', el).onclick = () => { S.privacy.showToday = S.privacy.showToday === false; Study.save(); triggerSettingFade('pvToday'); renderPanel(); };
        $('#setStartTour', el).onclick = () => { UI.closePanel(); window.Tour?.start?.(); };
        $('#setLoadShowcase', el).onclick = () => { Study.loadDemoPack(); syncLaptopGoal(); renderBar(); toast('已载入「2028 考研复习规划」完整体验空间'); renderPanel(); };
        $('#setClearBlank', el).onclick = () => Study.setMode('blank');
        $('#openSetAdv', el).onclick = () => { settingsPage = 'advanced'; renderPanel(); };
        return;
      }

      /* ---------- 二级子页：高级功能（知乎实时检索密钥 / 讨论室语音识别 / AI 纪要模型接入 / 独立开发者模式） ---------- */
      const zhihuOpen = advOpenSec === 'zhihu';
      const voiceOpen = advOpenSec === 'voice';
      const aiOpen = advOpenSec === 'ai';
      const hasPersonalZhihu = Boolean(window.SessionKeys?.get('zhihu'));
      const hasPersonalGlm = Boolean(window.SessionKeys?.get('glm'));

      el.innerHTML = `
        <div class="set-stage ${pageChanged ? 'is-entering' : ''}">
        <div class="set-sub-bar">
          <button type="button" class="btn sm ghost" id="setBackRoot">${icon('chev-left', 'xs')}返回设置</button>
          <b>高级功能</b>
        </div>

        <div class="set-acc ${zhihuOpen ? 'is-open' : ''}">
          <button type="button" class="set-acc-h" data-acc="zhihu">
            <div class="set-acc-l">
              ${icon('search', 'sm')}
              <div>
                <b>知乎实时检索与个人密钥</b>
                <small>直连知乎官方检索，仅存当前标签页</small>
              </div>
            </div>
            <span class="tag ${hasPersonalZhihu ? 'ok' : ''}">${hasPersonalZhihu ? '已填个人密钥' : '默认/服务端'}</span>
            ${icon(zhihuOpen ? 'chev-up' : 'chev-down', 'xs')}
          </button>
          <div class="set-acc-b" ${zhihuOpen ? '' : 'hidden'}>
            <div class="set-form">
              <label>知乎检索密钥（Access Secret）
                <input id="personalZhihuKey" class="inp" type="password" autocomplete="off" placeholder="留空则使用服务端 .env.local 配置">
              </label>
              <label>并行智算云 GLM 语音密钥（可选）
                <input id="personalGlmKey" class="inp" type="password" autocomplete="off" placeholder="仅用于 GLM 语音定稿，不填则复用纪要 Key">
              </label>
              <small id="personalKeysStatus" role="status" class="set-hint">${hasPersonalZhihu || hasPersonalGlm ? '已保存在当前标签页，下次检索或开启转写即生效。' : '也可在仓库根目录 .env.local 填写 ZHIHU_ACCESS_SECRET 后重启服务。'}</small>
              <div class="set-form-foot">
                <span class="set-hint">仅本标签页有效，关闭后清除</span>
                <button type="button" id="personalKeysSave" class="btn sm primary">保存密钥</button>
              </div>
            </div>
          </div>
        </div>

        <div class="set-acc ${voiceOpen ? 'is-open' : ''}">
          <button type="button" class="set-acc-h" data-acc="voice">
            <div class="set-acc-l">
              ${icon('mic', 'sm')}
              <div>
                <b>讨论室语音识别</b>
                <small>实时字幕与语音定稿引擎</small>
              </div>
            </div>
            <span class="tag">${esc(voiceSummaryLabel())}</span>
            ${icon(voiceOpen ? 'chev-up' : 'chev-down', 'xs')}
          </button>
          <div class="set-acc-b" ${voiceOpen ? '' : 'hidden'}>
            <div class="set-form">
              <label>转写方式
                <select id="voiceMode" class="inp">
                  <option value="sensevoice">本机 · SenseVoice Small（普通话、粤语等）</option>
                  <option value="paraformer">本机 · Paraformer Small（中英双语）</option>
                  <option value="whisper">本机 · Whisper Small（多语种）</option>
                  <option value="vosk">浏览器 · Vosk（普通话实时字幕）</option>
                  <option value="glm">本机字幕 + GLM 语音定稿（并行智算云）</option>
                  <option value="qwen">千问实时转写（阿里云百炼）</option>
                </select>
              </label>
              <small id="voiceModeHint" class="set-hint"></small>
              <div class="set-inline-acts">
                <button type="button" id="glmVoiceTest" class="btn sm">测试并行智算云语音权限</button>
              </div>
              <small id="glmVoiceResult" role="status" class="set-hint">使用已保存的并行智算云 Key 转写一条合成短句。</small>
              <div id="voiceCloudFields" class="set-form">
                <label>百炼地域
                  <select id="qwenRegion" class="inp">
                    <option value="beijing">北京</option>
                    <option value="singapore">新加坡</option>
                  </select>
                </label>
                <label>百炼语音 API Key
                  <input id="qwenKey" class="inp" type="password" autocomplete="off" placeholder="仅本标签页保存，也可由本机服务配置">
                </label>
                <div><button type="button" id="qwenTest" class="btn sm">测试语音连接</button></div>
              </div>
              <small id="qwenStatus" role="status" class="set-hint"></small>
              <div class="set-form-foot">
                <button type="button" id="qwenSave" class="btn sm primary">保存语音配置</button>
              </div>
            </div>
          </div>
        </div>

        <div class="set-acc ${aiOpen ? 'is-open' : ''}">
          <button type="button" class="set-acc-h" data-acc="ai">
            <div class="set-acc-l">
              ${icon('sparkle', 'sm')}
              <div>
                <b>AI 纪要模型接入</b>
                <small>用于讨论纪要、房聊总结与问题小结</small>
              </div>
            </div>
            <span class="tag ${S.aiConfig?.apiKey || S.aiConfig?.provider === 'server' ? 'ok' : ''}">${esc(aiModelSummaryLabel())}</span>
            ${icon(aiOpen ? 'chev-up' : 'chev-down', 'xs')}
          </button>
          <div class="set-acc-b" ${aiOpen ? '' : 'hidden'}>
            <div class="set-form">
              <div class="set-field-row">
                <label>接口协议</label>
                <select class="inp" id="aiProv">
                  <option value="server" ${S.aiConfig.provider === 'server' ? 'selected' : ''}>使用服务端配置</option>
                  <option value="paratera" ${S.aiConfig.provider === 'paratera' ? 'selected' : ''}>并行智算云（OpenAI 兼容）</option>
                  <option value="openai" ${(S.aiConfig?.provider || 'openai') === 'openai' ? 'selected' : ''}>OpenAI 兼容（DeepSeek / OpenAI / 中转）</option>
                  <option value="gemini" ${S.aiConfig.provider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
                </select>
              </div>
              <div class="set-field-row">
                <label>Base URL</label>
                <input class="inp" id="aiBase" placeholder="https://api.deepseek.com/v1" value="${esc(S.aiConfig.baseUrl || '')}">
              </div>
              <div class="set-field-row">
                <label>模型名称</label>
                <input class="inp" id="aiModel" placeholder="deepseek-chat / gemini-2.0-flash" value="${esc(S.aiConfig.model || '')}">
              </div>
              <div class="set-field-row">
                <label>API Key</label>
                <input class="inp" id="aiKey" type="password" placeholder="粘贴 API Key（仅存本机浏览器）" value="${esc(S.aiConfig?.apiKey || '')}">
              </div>
              <div class="set-form-foot">
                <small id="aiCfgStatus" role="status" class="set-hint">未接通云模型时使用本机整理</small>
                <div class="set-inline-acts">
                  <button type="button" class="btn sm" id="aiCfgTest">测试连接</button>
                  <button type="button" class="btn sm primary" id="aiCfgSave">保存配置</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="set-card set-dev-card ${devOn ? 'is-on' : ''}">
          <div class="row set-dev-head">
            <div>
              <div class="t">开发者模式</div>
              <div class="desc">开启后可使用演示模式切换、姿态调试与异常模拟</div>
            </div>
            ${sw(devOn, 'id="devMasterSw"')}
          </div>
          ${devOn ? `
            <div class="set-dev-body">
              <div class="mode-switch-card" style="margin:0 0 8px">
                <div class="ms-head">
                  <div>
                    <b>体验模式</b>
                    <small>${isDemo ? '演示模式：含完整多人全景、搭子与示例记录' : '个人空白模式：零预填数据，100% 真实记录'}</small>
                  </div>
                  <span class="tag ${isDemo ? 'ok' : ''}">${isDemo ? '演示模式' : '个人模式'}</span>
                </div>
                <div class="radios" id="modeSw">
                  <button type="button" data-md="demo" class="${isDemo ? 'on' : ''}">示例体验模式</button>
                  <button type="button" data-md="blank" class="${!isDemo ? 'on' : ''}">个人空白模式</button>
                </div>
              </div>
              <div class="row">
                <div><div class="t">姿态识别调试浮窗（Alt+M）</div><div class="desc">查看本机骨架、通道读数及无摄像头动作模拟器</div></div>
                ${sw(!!S.dev?.motionPanel, 'id="devMotionSw"')}
              </div>
              <div class="row">
                <div><div class="t">模拟设备休眠 10 分钟</div><div class="desc">学习中有效：回来后触发未确认时段弹窗</div></div>
                <button type="button" class="btn sm" id="simGap">模拟</button>
              </div>
              <div class="row">
                <div><div class="t">模拟另一端开始学习</div><div class="desc">在新窗口打开本页验证跨端接管提示</div></div>
                <button type="button" class="btn sm" id="simTab">新窗口</button>
              </div>
              <div class="row">
                <div><div class="t">重置当前模式本机数据</div><div class="desc">清空当前模式的学习记录、任务、便签与偏好</div></div>
                <button type="button" class="btn sm danger" id="resetBtn">重置</button>
              </div>
            </div>` : ''}
        </div>
        </div>`;

      stopKeys(el);
      $('#setBackRoot', el).onclick = () => { settingsPage = 'root'; advOpenSec = ''; renderPanel(); };
      $$('[data-acc]', el).forEach((b) => {
        b.onclick = () => {
          const sec = b.dataset.acc;
          advOpenSec = advOpenSec === sec ? '' : sec;
          renderPanel();
        };
      });

      /* 知乎与个人密钥绑定 */
      const personalZhihu = $('#personalZhihuKey', el), personalGlm = $('#personalGlmKey', el);
      if (personalZhihu && personalGlm && window.SessionKeys) {
        personalZhihu.value = SessionKeys.get('zhihu');
        personalGlm.value = SessionKeys.get('glm');
        $('#personalKeysSave', el).onclick = () => {
          const stEl = $('#personalKeysStatus', el);
          if ([personalZhihu, personalGlm].some((input) => /[^!-~]/.test(input.value.trim()))) {
            stEl.textContent = '密钥中含有空格或无效字符，请核对后保存。';
            return;
          }
          try {
            SessionKeys.save('zhihu', personalZhihu.value);
            SessionKeys.save('glm', personalGlm.value);
            stEl.textContent = '已保存。下次检索或开启转写时生效。';
            toast('个人检索与语音密钥已保存');
            renderPanel();
          } catch {
            stEl.textContent = '浏览器未允许保存，请检查当前标签页的存储权限。';
          }
        };
      }

      /* 语音配置绑定 */
      const voiceKey = $('#qwenKey', el), voiceRegion = $('#qwenRegion', el), voiceStatus = $('#qwenStatus', el);
      const savedVoice = QwenSpeech.config();
      const voiceMode = $('#voiceMode', el);
      voiceMode.value = ['qwen', 'glm'].includes(savedVoice.mode) ? savedVoice.mode : RoomMicrophone.localModel(savedVoice.mode);
      let installedModels;
      function showVoiceMode() {
        const selected = voiceMode.value;
        const cloud = voiceMode.value === 'qwen';
        $('#voiceCloudFields', el).hidden = !cloud;
        const hint = $('#voiceModeHint', el);
        if (cloud) hint.textContent = '开启「AI 转写」后，录制期间的麦克风音频会发给百炼。';
        else if (selected === 'glm') hint.textContent = '点击「AI 转写」后本机先出字幕，停顿时将本句音频发给并行智算云定稿。';
        else if (selected === 'vosk') hint.textContent = '浏览器直接生成普通话字幕和定稿。';
        else if (!installedModels) hint.textContent = '正在检查本机复听模型…';
        else if (installedModels.includes(selected)) hint.textContent = 'Vosk 实时显示普通话草稿，说完一句后由本机的 ' + RoomMicrophone.modelNames[selected] + ' 定稿。';
        else hint.textContent = '本机复听服务或所选模型不可用，当前使用 Vosk 普通话字幕。';
      }
      voiceMode.onchange = () => { voiceStatus.textContent = ''; showVoiceMode(); };
      showVoiceMode();
      RoomMicrophone.health().then((health) => { installedModels = RoomMicrophone.availableModels(health); showVoiceMode(); });
      voiceKey.value = savedVoice.key || ''; voiceRegion.value = savedVoice.region || 'beijing';
      $('#qwenSave', el).onclick = () => {
        if (voiceMode.value === 'glm' && !GlmSpeech.keyFor(S.aiConfig)) { voiceStatus.textContent = '请先保存并行智算云的纪要 Key'; return; }
        QwenSpeech.save(voiceKey.value.trim(), voiceRegion.value, voiceMode.value);
        voiceStatus.textContent = '语音配置已保存，下次开启或恢复转写时生效';
        toast('语音配置已保存');
      };
      $('#qwenTest', el).onclick = async (event) => {
        const button = event.currentTarget;
        button.disabled = true; voiceStatus.textContent = '正在测试语音连接…';
        try {
          await QwenSpeech.test({ key: voiceKey.value.trim(), region: voiceRegion.value });
          voiceStatus.textContent = '已接通千问实时语音识别';
        } catch (error) { voiceStatus.textContent = error.message; }
        finally { button.disabled = false; }
      };
      $('#glmVoiceTest', el).onclick = async (event) => {
        const button = event.currentTarget, result = $('#glmVoiceResult', el);
        button.disabled = true;
        result.textContent = '正在转写合成短句…';
        try {
          const sample = await fetch('public/speech/glm-test.wav', { mode: 'same-origin' });
          if (!sample.ok) throw Error('无法读取测试语音');
          const audio = new Blob([await sample.arrayBuffer()], { type: 'audio/wav' });
          const text = await GlmSpeech.transcribe(GlmSpeech.keyFor(S.aiConfig), audio);
          result.textContent = 'GLM 转写结果 · ' + text;
        } catch (error) {
          result.textContent = error.name === 'TypeError' ? '浏览器未收到可读取的响应' : error.message;
        } finally { button.disabled = false; }
      };

      /* AI 纪要模型绑定 */
      const providerField = $('#aiProv', el), baseField = $('#aiBase', el), modelField = $('#aiModel', el), keyField = $('#aiKey', el);
      const status = $('#aiCfgStatus', el), testButton = $('#aiCfgTest', el);
      const readConfig = () => (providerField.value === 'server' ? { provider: 'server' } : {
        provider: providerField.value, baseUrl: baseField.value.trim(), model: modelField.value.trim(), apiKey: keyField.value.trim(),
      });
      function showProvider(changed) {
        const server = providerField.value === 'server', preset = DiscussionModels[providerField.value];
        baseField.disabled = server || providerField.value === 'paratera';
        modelField.disabled = keyField.disabled = server;
        if (changed || server) {
          baseField.value = preset?.baseUrl || ''; modelField.value = preset?.model || ''; keyField.value = '';
        }
        if (server) {
          baseField.placeholder = '由本机服务配置'; modelField.placeholder = '由本机服务配置'; keyField.placeholder = '读取服务端密钥';
          fetch('/api/health').then((r) => r.json()).then((d) => {
            if (providerField.value !== 'server') return;
            modelField.value = d.model || '';
            if (status.dataset.tested) return;
            status.textContent = d.hasEnvKey ? '已配置服务端密钥，可测试连接' : '尚未配置服务端密钥，可选择并行智算云填写';
          }).catch(() => {});
        } else {
          baseField.placeholder = preset.baseUrl; modelField.placeholder = preset.model; keyField.placeholder = '粘贴 API Key（仅存本机浏览器）';
          status.textContent = '测试使用一条简短请求';
        }
      }
      providerField.onchange = () => { delete status.dataset.tested; showProvider(true); };
      showProvider(false);
      testButton.onclick = async () => {
        const config = readConfig();
        testButton.disabled = true; status.dataset.tested = '1'; status.textContent = '正在测试模型连接…';
        try {
          const r = await fetch('/api/model-test', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config }), signal: AbortSignal.timeout(32000),
          });
          const data = await r.json();
          if (config.provider === providerField.value) status.textContent = data.ok ? '已接通 · ' + data.model : (data.reason || '模型连接失败');
        } catch { status.textContent = '无法连接模型代理，请检查本地服务'; }
        finally { testButton.disabled = false; }
      };
      $('#aiCfgSave', el).onclick = () => {
        S.aiConfig = readConfig(); Study.save(); toast('AI 纪要模型配置已保存'); renderPanel();
      };

      /* 独立开发者模式绑定 */
      $('#devMasterSw', el).onclick = () => {
        S.dev.enabled = !S.dev.enabled;
        if (!S.dev.enabled && S.dev.motionPanel) {
          window.DevMotion ? DevMotion.setEnabled(false, false) : (S.dev.motionPanel = false);
        }
        Study.save();
        toast(S.dev.enabled ? '已开启开发者模式' : '已关闭开发者模式');
        renderPanel();
      };

      if (devOn) {
        $$('#modeSw button', el).forEach((b) => {
          b.onclick = () => {
            const next = b.dataset.md;
            if (next === Study.getMode()) return;
            Study.setMode(next);
            toast(next === 'blank' ? '正在切换到空白个人模式…' : '正在切换到演示模式…');
            setTimeout(() => location.reload(), 220);
          };
        });
        $('#devMotionSw', el).onclick = () => {
          const next = !S.dev?.motionPanel;
          window.DevMotion ? DevMotion.setEnabled(next, next) : (S.dev.motionPanel = next, Study.save());
          renderPanel();
        };
        $('#simGap', el).onclick = () => { if (S.status !== 'study') return toast('先开始学习，再模拟'); Study.simulateGap(10); closePanel(); };
        $('#simTab', el).onclick = () => window.open(location.href, '_blank', 'noopener');
        $('#resetBtn', el).onclick = () => modal(`<h2>重置当前模式数据？</h2><p class="sub">会清空当前模式的本机学习记录、清单、便签和全部偏好，无法恢复。</p><div class="foot"><button class="btn" data-x="0">取消</button><button class="btn danger" data-x="1">清空并重新加载</button></div>`,
          (m, close) => { $$('[data-x]', m).forEach((b) => (b.onclick = () => { if (b.dataset.x === '1') { localStorage.removeItem(Study.KEY); location.reload(); } close(); })); });
      }
    },
  });

  /* ================= 房间规模 & 双视角切换 ================= */
  function paintViewSwitch() {
    const solo = window.Room?.isSolo?.();
    $$('#viewSwitch button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === S.viewMode);
      if (b.dataset.v === 'room') {
        b.classList.toggle('is-solo-muted', !!solo);
        b.title = solo ? '当前为单人独处自习，加入任意房间后可查看全景' : '切换到集体自习室全景';
      }
    });
    const r = C.ROOMS.find((x) => x.id === S.room) || C.ROOMS[0];
    const name = window.Room ? Room.roomName() : r.name;
    const br = $('#brandRoom');
    if (br) br.textContent = name;
  }
  async function setViewMode(mode, announce) {
    const next = mode === 'room' ? 'room' : 'desk';
    if (next === 'room' && window.Room?.isSolo?.()) {
      toast('当前为单人独处自习，先去换房大厅加入一个房间吧');
      window.Room?.openModule?.('lobby', 'public');
      return;
    }
    if (app.visiting) await leaveVisit(true);
    S.viewMode = next; Study.save();
    const r = C.ROOMS.find((x) => x.id === S.room) || C.ROOMS[0];
    Scene.setView(r, next);
    await Avatar.setView(r, next, S.seatIndex);
    syncAvatar(); paintViewSwitch(); syncLaptopGoal(); window.Room?.sync(); window.DeskNotes?.syncDesk(); window.IceMap?.paintBook(); renderPanel();
    const rn = window.Room ? Room.roomName() : r.name;
    if (announce) toast(next === 'room' ? `已切到「${rn}」集体全景，可点空位换座、点朋友串门或点留言板` : '已回到「我的书桌」专注视角');
  }
  async function setRoom(id, announce) {
    if (app.visiting) await leaveVisit(true);
    const r = C.ROOMS.find((x) => x.id === id) || C.ROOMS[0];
    const cnt = window.Room ? Room.count() : 1;
    if (cnt > r.cap) {
      toast(`当前有 ${cnt} 人，超过「${r.name}」${r.cap} 人上限，建议保留大房间或调整位置`, 3600);
    }
    S.room = r.id;
    if (S.seatIndex >= r.seats.length) S.seatIndex = 0;
    Study.save();
    Scene.setView(r, S.viewMode);
    await Avatar.setView(r, S.viewMode, S.seatIndex);
    syncAvatar(); paintViewSwitch(); syncLaptopGoal(); window.Room?.sync(); window.DeskNotes?.syncDesk(); window.IceMap?.paintBook(); renderPanel();
    if (announce) {
      toast(`已切换到「${r.name}」（${r.size}）`);
      say(S.viewMode === 'room' ? '换个新空间，大家一起学。' : `已切换到 ${r.name}，我陪你继续学。`, 2400);
    }
  }
  app.setRoom = setRoom;
  app.setViewMode = setViewMode;
  app.paintViewSwitch = paintViewSwitch;
  $('#viewSwitch').onclick = (e) => { const b = e.target.closest('button[data-v]'); if (b) setViewMode(b.dataset.v, true); };

  /* ================= 独立使用指引（右上角 ? 按钮） & 全局场景物件高亮 ================= */
  let spotT = null;
  function flashHotspots() {
    document.body.classList.add('show-hotspots');
    clearTimeout(spotT);
    spotT = setTimeout(() => document.body.classList.remove('show-hotspots'), 5000);
    toast('已高亮当前画面中的全部可点击物件（5 秒）');
  }
  function openHelpModal() {
    closePopovers();
    modal(`
      <div class="nb-head">
        <div>
          <h2>${icon('help')}使用指引</h2>
          <p class="nb-sub">快速了解书桌交互、房间全景与空间模块</p>
        </div>
        <button class="icon-btn sm" id="hpClose" title="关闭">${icon('x', 'xs')}</button>
      </div>
      <div class="help-grid">
        <div class="help-card">
          <b>${icon('desk', 'sm')}我的书桌 · 桌面可点击物件</b>
          <ul>
            <li><b>左侧便利贴</b>：独立桌面便签与好友串门纸条（不与学习笔记混排）</li>
            <li><b>中间水杯</b>：轻点即可记录「刚喝过水」并触发看山抬杯（10 秒去重）</li>
            <li><b>右侧电脑屏幕</b>：打开统一「今日任务」浮卡（与底部学习栏同源）</li>
            <li><b>电脑顶部摄像头</b>：打开提醒侧边栏并快速重新校准坐姿</li>
            <li><b>书架呼吸黄点</b>：示例题检索后亮起，一键直达插画风看山冰原</li>
          </ul>
        </div>
        <div class="help-card">
          <b>${icon('pano', 'sm')}房间全景 · 互动与串门</b>
          <ul>
            <li><b>4/12/25 人实体留言板</b>：独立空间留言板（小屋木立牌 / 12人软木板 / 25人告示板）</li>
            <li><b>空座位</b>：点击任意空椅即可换座落位</li>
            <li><b>好友座位 / 头像</b>：打招呼、去 TA 书桌串门留便签、或发起语音讨论</li>
          </ul>
        </div>
        <div class="help-card">
          <b>${icon('compass', 'sm')}右侧 8 槽直觉工具栏</b>
          <ul>
            <li><b>房间 / 大厅 / 搭子</b>：房间（房间与成员 / 讨论间）、大厅（公共大厅 / 我的固定房）、搭子（我的搭子 / 申请与添加）</li>
            <li><b>检索 / 笔记</b>：检索（直答与看山冰原多观点视图）、笔记（笔记与摘录 / AI 纪要）；学习报告已集成到底部日历</li>
            <li><b>提醒 / 声音 / 装扮</b>：动作陪伴与坐姿解耦、白噪音与音乐、换看山形象</li>
          </ul>
        </div>
        <div class="help-card">
          <b>${icon('sparkle', 'sm')}沉浸与快捷键</b>
          <ul>
            <li>按 <b>H</b> 键或点右上角眼睛图标，一键收起全部界面沉浸学习</li>
            <li>按 <b>Alt+M</b>（或在「设置 → 开发者调试」）调出姿态识别调试浮窗</li>
          </ul>
        </div>
      </div>
      <div class="foot" style="justify-content:space-between">
        <button class="btn accent" id="hpSpot">${icon('sparkle', 'xs')}标出画面中全部可点物件</button>
        <button class="btn primary" id="hpOk">知道了</button>
      </div>`,
    (m, close) => {
      $('#hpClose', m).onclick = close;
      $('#hpOk', m).onclick = close;
      $('#hpSpot', m).onclick = () => { close(); flashHotspots(); };
    }, 'wide');
  }

  /* ================= 工具栏 / 顶栏 / 快捷键 ================= */
  $('#rail').onclick = (e) => {
    const b = e.target.closest('button[data-p]'); if (!b) return;
    closePopovers();
    openPanel(b.dataset.p);
  };
  $('#dClose').onclick = closePanel;
  function setRailFolded(f) { S.ui.rail = !f; Study.save(); $('#rail').classList.toggle('folded', f); $('#railTab').hidden = !f; document.body.classList.toggle('rail-folded', f); }
  $('#railFold').onclick = () => setRailFolded(true);
  $('#railTab').onclick = () => setRailFolded(false);
  $('#helpBtn') && ($('#helpBtn').onclick = openHelpModal);
  window.EventBus?.on('panel:change', ({ name }) => {
    $('#barSoundBtn')?.classList.toggle('is-open', name === 'sound');
  });
  $('#wardrobeBtn') && ($('#wardrobeBtn').onclick = () => { closePopovers(); openPanel('wardrobe'); });
  $('#spotHintBtn') && ($('#spotHintBtn').onclick = () => flashHotspots());
  $('#settingsBtn').onclick = () => openPanel('settings');
  window.EventBus?.on('panel:change', ({ name }) => {
    $('#soundBtn')?.classList.toggle('active', name === 'sound');
    $('#wardrobeBtn')?.classList.toggle('active', name === 'wardrobe');
    $('#settingsBtn')?.classList.toggle('active', name === 'settings');
  });
  function paintDayNight() { $('#dayNight use').setAttribute('href', Scene.isNight() ? '#i-moon' : '#i-sun'); }
  function toggleNight() {
    S.night = !Scene.isNight();
    Scene.setNight(S.night);
    Study.save();
    paintDayNight();
    renderPanel();
    window.Room?.paintBg();
    window.EventBus?.emit('theme:change', { night: S.night });
  }
  $('#dayNight').onclick = toggleNight;
  function setZen(v) {
    document.body.classList.toggle('zen', v); $('#zenChip').hidden = !v;
    if (v) { closePopovers(); closePanel(); }
  }
  $('#zenBtn').onclick = () => setZen(true);
  $('#zenChip').onclick = () => setZen(false);
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (e.key === 'Escape') {
      if (UI.modalOpen()) return;
      closePopovers();
      if (document.body.classList.contains('zen')) return setZen(false);
      if (UI.current()) { closePanel(); return; }
      if (app.visiting) leaveVisit();
    }
    if (e.key === 'h' || e.key === 'H') setZen(!document.body.classList.contains('zen'));
    if (e.key === 'd' || e.key === 'D') {
      const on = document.body.classList.toggle('dev');
      $('#devHint').hidden = !on;
      if (!on && masterSlider) { masterSlider.value = 0; $('#masterVal').textContent = '0%'; Scene.setMasterOpacity(0); }
    }
  });
  window.addEventListener('pointerdown', () => applySound(), { once: true });

  /* ================= 启动 ================= */
  (async function boot() {
    Scene.setNight(S.night, true); paintDayNight();
    Avatar.setLowMotion(S.lowMotion);
    setBarFolded(!S.ui.bar); setRailFolded(!S.ui.rail);
    const r0 = C.ROOMS.find((x) => x.id === S.room) || C.ROOMS[0];
    Scene.setView(r0, S.viewMode);
    await Avatar.setView(r0, S.viewMode, S.seatIndex);
    await Avatar.setOutfit(C.OUTFITS.find((o) => o.id === S.outfit) || C.OUTFITS[0]);
    paintViewSwitch(); renderBar(); syncAvatar(); syncLaptopGoal(); window.Room?.sync();

    window.ReminderPanel?.init({
      onChanged: () => renderBar(),
      onNeedPerception: () => window.Perception?.sync(),
    });
    window.Reminder?.init({
      say, hideBubble, rest, away, endStudy,
      isInTable: () => app.inTable,
      openCalibration: (t) => window.ReminderPanel?.openCalibration(t),
      tableHandUp: () => window.Room?.setHand(true),
      tableWave: () => window.Room?.waveMe(),
      tableNod: () => window.Room?.nodMe(),
      turnOnNight: () => { if (!Scene.isNight()) toggleNight(); },
      roomCount: () => (window.Room ? Room.count() : 1),
      greetFriends: () => (window.Room ? Room.greetFriends() : []),
      onChanged: () => { renderBar(); window.ReminderPanel?.refresh(); window.Report?.refresh(); },
    });
    window.Perception?.init({
      isInTable: () => app.inTable,
      isSpeaking: () => app.speaking,
      activeRealReminder: () => window.Reminder?.activeType?.() || null,
      onStatus: () => { renderBadges(); window.ReminderPanel?.refresh(); },
      onTrigger: (type) => window.Reminder?.trigger(type),
      onRecover: (type) => window.Reminder?.resolveRecovered(type),
      onGesture: (kind, meta) => window.Reminder?.handleGesture(kind, meta),
    });

    if (S.status === 'idle' && Avatar.isDesk()) {
      Avatar.once('wave', 2200);
      const anchor = S.privacy.rememberProgress !== false ? Study.getNextAnchorText() : '';
      if (anchor) {
        setTimeout(() => showNextAnchorPrompt(anchor, false), 380);
      } else {
        setTimeout(() => say(C.LINES.enter), 300);
      }
      // 首次进入自动亮出 3.2 秒桌面热区中文铭牌，让新朋友一眼看懂每个物件的作用
      if (!sessionStorage.getItem('ks-spot-intro')) {
        sessionStorage.setItem('ks-spot-intro', '1');
        setTimeout(() => {
          document.body.classList.add('show-hotspots');
          clearTimeout(spotT);
          spotT = setTimeout(() => document.body.classList.remove('show-hotspots'), 3400);
        }, 550);
      }
    }
    const g = Study.tick(); if (g) askGap(g);
  })();

  return Object.assign(app, {
    say, hideBubble, renderBar, syncAvatar, syncLaptopGoal, seatTag, applySound, toggleNight,
    triggerReminder, dismissReminder, startStudy, endStudy, placeFloating, closePopovers,
    visitFriend, leaveVisit, openGoalHub, previewSessionReview, openTaskPop, promoteNoteToTask, openHelpModal,
  });
})();
