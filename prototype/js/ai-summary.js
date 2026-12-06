/* AI 纪要统一视图（v9：挂入「笔记 → AI 纪要」· 零二级嵌套 · 三大真实来源统一沉淀）
 * 来源 1：🎙 讨论桌纪要（语音讨论间自动生成）
 * 来源 2：💬 房聊精华（多人房左下角房聊一键总结）
 * 来源 3：🧊 问题小结（检索直答 + 看山冰原真实探索一键整理，单人模式也完全可用）
 */
window.AISummary = (function () {
  const { $, $$, esc, icon, toast, clock, date, renderPanel, current } = UI;

  function getS() {
    if (!Array.isArray(Study.S.summaries)) Study.S.summaries = [];
    if (!Array.isArray(Study.S.minutes)) Study.S.minutes = [];
    return Study.S;
  }

  let filter = 'all';   // 'all' | 'table' | 'chat' | 'search'
  let openRef = null;   // { kind: 'sum' | 'min', id: string }

  const dayOf = (t) => {
    const d = new Date(t || Date.now());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  function isModelConfigured() {
    const c = Study.S.aiConfig || {};
    return c.provider === 'server' || Boolean(c.apiKey);
  }

  /* ---------- 来源 3：基于真实检索 + 冰原探索生成「问题小结」 ---------- */
  function createQuestionSummary(snap) {
    const S = getS();
    const q = String(snap?.q || Research?.state?.q || '学习问题小结').trim();
    const points = (snap?.points || []).filter(Boolean);
    const sources = (snap?.sources || []).slice(0, 6).map((s) => ({
      n: s.n || 0,
      id: s.id || '',
      title: s.title || '',
      short: s.short || s.title || '',
      author: s.author || '',
      url: s.url || '',
    }));
    const explored = [...new Set((snap?.explored || []).filter((x) => x && x !== '冰原地图' && !/^回到/.test(x)))].slice(-6);
    const bergs = Array.isArray(snap?.bergs) ? snap.bergs : [];
    const goal = snap?.goal !== undefined ? snap.goal : (window.App?.activeGoalTitle?.() || '');
    const todos = [];
    const unbroken = bergs.filter((b) => !b.broken);
    if (unbroken.length) todos.push({ text: `继续破冰掌握：${unbroken.slice(0, 2).map((b) => b.name).join('、')}`, done: false });
    if (points.length) todos.push({ text: `围绕「${q.slice(0, 22)}」做一次对照验证并记录结果`, done: false });
    if (!todos.length) todos.push({ text: `整理「${q.slice(0, 22)}」的关键笔记`, done: false });

    const item = {
      id: 'sum_' + Date.now(),
      at: Date.now(),
      status: 'confirmed',
      title: q.slice(0, 36),
      goal,
      context: snap?.context || '',
      core: points.length ? points.map((t) => ({ t })) : [{ t: `已记录围绕「${q}」的检索与冰原探索。` }],
      sources,
      bergs,
      explored,
      todos,
    };
    S.summaries.unshift(item);
    S.summaries = S.summaries.slice(0, 40);
    Study.save();
    window.Report?.refresh?.();
    filter = 'all';
    openRef = { kind: 'sum', id: item.id };
    if (window.DeskNotes?.openWorkspace) window.DeskNotes.openWorkspace({ tab: 'summary', kind: 'sum', id: item.id });
    else window.DeskNotes?.openTab?.('summary');
    toast('已生成「知识小结」并存入 AI 纪要');
    return item;
  }

  /* ---------- 来源 2：从左下角房聊一键生成「房聊精华」 ---------- */
  function createFromRoomChat(roomName, messages) {
    const S = getS();
    const list = (messages || []).filter((m) => m && String(m.text || '').trim());
    if (!list.length) {
      toast('房聊里还没有内容可以总结');
      return null;
    }
    const recent = list.slice(-20);
    const speakers = [...new Set(recent.map((m) => m.name || (m.who === 'me' ? '我' : '伙伴')))];
    const highlights = recent.slice(-5).map((m) => `${m.name || '伙伴'}：${String(m.text).trim()}`);
    const actionCandidates = recent
      .filter((m) => /一起|明天|今晚|待会|计划|目标|复习|刷|看|试|整理|讨论/.test(m.text || ''))
      .slice(-3)
      .map((m) => String(m.text).trim().slice(0, 42));

    const item = {
      id: 'rcm_' + Date.now(),
      at: Date.now(),
      sourceType: 'room_chat',
      topic: `${roomName || '自习室'} · 房聊精华`,
      roomName: roomName || '自习室',
      members: speakers,
      summary: `汇总「${roomName || '自习室'}」近期 ${recent.length} 条聊天（${speakers.join('、')}参与）。`,
      conclusions: highlights,
      divergences: [],
      actions: actionCandidates.length ? actionCandidates : [`回看「${roomName || '自习室'}」刚才聊到的学习要点`],
      raw: recent.map((m) => `${clock(m.at)} ${m.name || '伙伴'}：${m.text}`).join('\n'),
    };
    S.minutes.unshift(item);
    S.minutes = S.minutes.slice(0, 40);
    Study.save();
    window.Report?.refresh?.();
    filter = 'all';
    openRef = { kind: 'min', id: item.id };
    if (window.DeskNotes?.openWorkspace) window.DeskNotes.openWorkspace({ tab: 'summary', kind: 'min', id: item.id });
    else window.DeskNotes?.openTab?.('summary');
    toast('已总结房聊精华并存入 AI 纪要');
    return item;
  }

  /* ---------- 汇总全部三类纪要条目 ---------- */
  function allUnified() {
    const S = getS();
    const mins = (S.minutes || []).map((m) => ({
      kind: 'min',
      sourceKey: m.sourceType === 'room_chat' ? 'chat' : 'table',
      id: m.id,
      at: m.at || Date.now(),
      title: m.topic || '讨论纪要',
      preview: m.summary || (m.conclusions?.[0] || m.points?.[0] || '查看完整讨论纪要与行动项'),
      todoCount: (m.actions || m.todos || []).length,
      members: m.members || [],
      raw: m,
    }));
    const sums = (S.summaries || []).map((s) => ({
      kind: 'sum',
      sourceKey: 'search',
      id: s.id,
      at: s.at || Date.now(),
      title: s.title || '问题小结',
      preview: s.core?.[0]?.t || '围绕检索与冰原探索整理的问题小结',
      todoCount: (s.todos || s.open || []).length,
      members: [],
      raw: s,
    }));
    return [...mins, ...sums].sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  const SRC_META = {
    table:  { label: '讨论桌纪要', ic: 'mic',     cls: 'is-table' },
    chat:   { label: '房聊精华',   ic: 'chat',    cls: 'is-chat' },
    search: { label: '问题小结',   ic: 'sparkle', cls: 'is-search' },
  };

  /* 恢复 F4：动态迷你知识点破冰进度图（适配任意检索主题的 2-5 座冰山） */
  function dynamicMiniIceSVG(bergs) {
    if (!Array.isArray(bergs) || !bergs.length) return '';
    const list = bergs.slice(0, 5);
    const n = list.length;
    const broken = list.filter((b) => b.broken).length;
    const step = 360 / Math.max(1, n);
    return `
      <div class="mini-ice is-dyn">
        <svg viewBox="0 0 400 96" aria-hidden="true">
          <line x1="12" y1="62" x2="388" y2="62" stroke="rgba(125,211,252,.28)" stroke-width="1.5"/>
          ${list.map((b, i) => {
            const x = Math.round(20 + step * (i + 0.5));
            const h = b.broken ? 40 : 30;
            const w = h * 0.62;
            return `<g class="mi-b ${b.broken ? 'on' : ''}">
              <polygon points="${x - w},62 ${x - w * 0.3},${62 - h * 0.7} ${x},${62 - h} ${x + w * 0.4},${62 - h * 0.55} ${x + w},62"/>
              ${b.broken ? `<text x="${x}" y="${62 - h - 5}" text-anchor="middle" fill="#fde047" font-size="11">✦</text>` : ''}
              <text x="${x}" y="82" text-anchor="middle" class="mi-t ${b.broken ? 'on' : ''}">${esc(b.name.length > 5 ? b.name.slice(0, 4) + '…' : b.name)}</text>
            </g>`;
          }).join('')}
        </svg>
        <span class="mi-c"><b>${broken}</b>/${n} 破冰</span>
      </div>`;
  }

  function renderSummaryDetail(el, s) {
    const S = getS();
    const todos = Array.isArray(s.todos)
      ? s.todos
      : (s.open || []).map((x, idx) => ({ text: x.t || x.text || '', done: Boolean(s.done?.[idx]) }));
    s.todos = todos;
    const sources = Array.isArray(s.sources) ? s.sources : [];
    const bergs = Array.isArray(s.bergs) ? s.bergs : [];
    const explored = Array.isArray(s.explored) ? s.explored : (s.scope?.route || []);

    el.innerHTML = `
      <div class="aim-detail-head">
        <button type="button" class="btn sm ghost" id="aimBack">${icon('chev-left', 'xs')}返回列表</button>
        <span class="aim-badge is-search">${icon('sparkle', 'xs')}知识小结</span>
      </div>

      <article class="aim-detail-card">
        <div class="aim-d-top">
          <h3>${esc(s.title || '知识小结')}</h3>
          <small>${date(s.at)} ${clock(s.at)}${s.goal ? ` · 目标：${esc(s.goal.slice(0, 18))}` : ''}</small>
        </div>

        ${bergs.length ? `
          <div class="aim-sec">
            <h4>知识点破冰进度</h4>
            ${dynamicMiniIceSVG(bergs)}
          </div>` : ''}

        ${(s.core || []).length ? `
          <div class="aim-sec">
            <h4>核心结论</h4>
            <ul class="aim-ul">${s.core.map((c) => `<li>${esc(c.t || c)}</li>`).join('')}</ul>
          </div>` : ''}

        ${!bergs.length && explored.length ? `
          <div class="aim-sec">
            <h4>冰原探索视角</h4>
            <div class="aim-tags">${explored.map((r) => `<span class="tag">${esc(r)}</span>`).join('')}</div>
          </div>` : ''}

        ${sources.length ? `
          <div class="aim-sec">
            <h4>引用依据（点击溯源）</h4>
            <div class="aim-srcs">
              ${sources.map((src, i) => `
                <button type="button" class="aim-src-btn" data-src-idx="${i}">
                  <b>〔${src.n || i + 1}〕</b>
                  <span>${esc((src.short || src.title || '').slice(0, 26))}</span>
                </button>`).join('')}
            </div>
          </div>` : ''}

        ${todos.length ? `
          <div class="aim-sec">
            <h4>下一步待验证</h4>
            <div class="aim-todos">
              ${todos.map((td, idx) => `
                <div class="aim-todo-row ${td.done ? 'done' : ''}">
                  <label><input type="checkbox" data-td="${idx}" ${td.done ? 'checked' : ''}><span>${esc(td.text)}</span></label>
                  <button type="button" class="btn sm ghost" data-addtask="${esc(td.text)}" title="加入书桌今日任务">+任务</button>
                </div>`).join('')}
            </div>
          </div>` : ''}

        <div class="aim-d-foot">
          <button type="button" class="btn sm" id="aimToNote">${icon('pen', 'xs')}收到笔记</button>
          <button type="button" class="btn sm ghost" id="aimCopy">${icon('copy', 'xs')}复制</button>
          <button type="button" class="btn sm ghost danger" id="aimDel">${icon('trash', 'xs')}删除</button>
        </div>
      </article>`;

    $('#aimBack', el).onclick = () => { openRef = null; renderPanel(); };
    $$('[data-td]', el).forEach((c) => {
      c.onchange = () => { todos[+c.dataset.td].done = c.checked; Study.save(); renderPanel(); };
    });
    $$('[data-addtask]', el).forEach((b) => {
      b.onclick = () => window.App?.promoteNoteToTask?.(b.dataset.addtask.slice(0, 36));
    });
    $$('[data-src-idx]', el).forEach((b) => {
      b.onclick = () => {
        const src = sources[+b.dataset.srcIdx];
        if (!src) return;
        if (src.id && s.context) window.Research?.focusSource?.(s.context, src.id);
        else if (src.n) window.Research?.focus?.(src.n);
      };
    });
    $('#aimToNote', el).onclick = () => {
      const txt = `【问题小结】${s.title}：${(s.core || []).map((c) => c.t || c).join(' ')}`;
      window.DeskNotes?.addStudyNote?.(txt.slice(0, 260));
    };
    $('#aimCopy', el).onclick = () => {
      const md = `# ${s.title}\n\n${(s.core || []).map((c) => `- ${c.t || c}`).join('\n')}`;
      navigator.clipboard?.writeText?.(md).then(() => toast('已复制小结内容')).catch(() => toast('复制失败'));
    };
    $('#aimDel', el).onclick = () => {
      S.summaries = S.summaries.filter((x) => x.id !== s.id);
      Study.save(); openRef = null; renderPanel(); window.Report?.refresh?.();
      toast('已删除这条问题小结');
    };
  }

  function renderMinuteDetail(el, m) {
    const S = getS();
    const isChat = m.sourceType === 'room_chat';
    const meta = isChat ? SRC_META.chat : SRC_META.table;
    const conclusions = m.conclusions || m.points || m.decisions || (m.summary ? [m.summary] : []);
    const divergences = m.divergences || m.openQuestions || [];
    const actions = m.actions || m.todos || m.nextSteps || [];
    const rawText = m.raw || (Array.isArray(m.transcript) ? m.transcript.map((x) => `${x.name || '成员'}：${x.text || ''}`).join('\n') : '');

    el.innerHTML = `
      <div class="aim-detail-head">
        <button type="button" class="btn sm ghost" id="aimBack">${icon('chev-left', 'xs')}返回列表</button>
        <span class="aim-badge ${meta.cls}">${icon(meta.ic, 'xs')}${meta.label}</span>
      </div>

      <article class="aim-detail-card">
        <div class="aim-d-top">
          <h3>${esc(m.topic || '讨论纪要')}</h3>
          <small>${date(m.at)} ${clock(m.at)}${m.members?.length ? ` · 参与：${esc(m.members.join('、'))}` : ''}</small>
        </div>

        ${m.summary && conclusions[0] !== m.summary ? `<p class="aim-lead">${esc(m.summary)}</p>` : ''}

        ${conclusions.length ? `
          <div class="aim-sec">
            <h4>核心结论与要点</h4>
            <ul class="aim-ul">${conclusions.map((c) => `<li>${esc(typeof c === 'string' ? c : (c.text || c.t || ''))}</li>`).join('')}</ul>
          </div>` : ''}

        ${divergences.length ? `
          <div class="aim-sec">
            <h4>分歧与待确认</h4>
            <ul class="aim-ul is-muted">${divergences.map((c) => `<li>${esc(typeof c === 'string' ? c : (c.text || ''))}</li>`).join('')}</ul>
          </div>` : ''}

        ${actions.length ? `
          <div class="aim-sec">
            <h4>行动待办</h4>
            <div class="aim-todos">
              ${actions.map((a) => {
                const txt = typeof a === 'string' ? a : (a.text || a.task || '');
                return `
                  <div class="aim-todo-row">
                    <span>• ${esc(txt)}</span>
                    <button type="button" class="btn sm ghost" data-addtask="${esc(txt)}" title="一键加入书桌今日任务">+今日任务</button>
                  </div>`;
              }).join('')}
            </div>
          </div>` : ''}

        ${rawText ? `
          <details class="aim-raw">
            <summary>查看原始记录</summary>
            <pre>${esc(rawText)}</pre>
          </details>` : ''}

        <div class="aim-d-foot">
          <button type="button" class="btn sm" id="aimToNote">${icon('pen', 'xs')}收到笔记</button>
          <button type="button" class="btn sm ghost" id="aimCopy">${icon('copy', 'xs')}复制</button>
          <button type="button" class="btn sm ghost danger" id="aimDel">${icon('trash', 'xs')}删除</button>
        </div>
      </article>`;

    $('#aimBack', el).onclick = () => { openRef = null; renderPanel(); };
    $$('[data-addtask]', el).forEach((b) => {
      b.onclick = () => window.App?.promoteNoteToTask?.(b.dataset.addtask.slice(0, 36));
    });
    $('#aimToNote', el).onclick = () => {
      const txt = `【${meta.label}】${m.topic}：${conclusions.slice(0, 2).map((x) => (typeof x === 'string' ? x : x.text)).join(' ')}`;
      window.DeskNotes?.addStudyNote?.(txt.slice(0, 260));
    };
    $('#aimCopy', el).onclick = () => {
      const md = `# ${m.topic}\n\n${conclusions.map((c) => `- ${typeof c === 'string' ? c : c.text}`).join('\n')}`;
      navigator.clipboard?.writeText?.(md).then(() => toast('已复制纪要内容')).catch(() => toast('复制失败'));
    };
    $('#aimDel', el).onclick = () => {
      S.minutes = S.minutes.filter((x) => x.id !== m.id);
      Study.save(); openRef = null; renderPanel(); window.Report?.refresh?.();
      toast('已删除这条纪要');
    };
  }

  /* ---------- 嵌入「笔记 → AI 纪要」主列表 ---------- */
  function renderTab(el) {
    const S = getS();
    if (openRef) {
      if (openRef.kind === 'sum') {
        const s = S.summaries.find((x) => x.id === openRef.id);
        if (s) return renderSummaryDetail(el, s);
      } else if (openRef.kind === 'min') {
        const m = S.minutes.find((x) => x.id === openRef.id);
        if (m) return renderMinuteDetail(el, m);
      }
      openRef = null;
    }

    const items = allUnified();
    const cnt = {
      all: items.length,
      table: items.filter((x) => x.sourceKey === 'table').length,
      chat: items.filter((x) => x.sourceKey === 'chat').length,
      search: items.filter((x) => x.sourceKey === 'search').length,
    };
    const shown = filter === 'all' ? items : items.filter((x) => x.sourceKey === filter);
    const solo = !!window.Room?.isSolo?.();

    el.innerHTML = `
      ${!isModelConfigured() ? `
        <button type="button" class="aim-banner" id="aimCfgGo">
          ${icon('sparkle', 'xs')}
          <span>当前使用本机整理 · 点此配置 AI 纪要模型</span>
          ${icon('chev-right', 'xs')}
        </button>` : ''}

      <div class="dn-filters">
        <button type="button" class="chip ${filter === 'all' ? 'on' : ''}" data-af="all">全部 ${cnt.all}</button>
        <button type="button" class="chip ${filter === 'table' ? 'on' : ''}" data-af="table">讨论桌 ${cnt.table}</button>
        <button type="button" class="chip ${filter === 'chat' ? 'on' : ''}" data-af="chat">房聊 ${cnt.chat}</button>
        <button type="button" class="chip ${filter === 'search' ? 'on' : ''}" data-af="search">问题小结 ${cnt.search}</button>
      </div>

      <div class="aim-list">
        ${shown.length ? shown.map((it) => {
          const meta = SRC_META[it.sourceKey] || SRC_META.table;
          return `
            <button type="button" class="aim-card ${meta.cls}" data-open-kind="${it.kind}" data-open-id="${it.id}">
              <div class="aim-c-top">
                <span class="aim-badge ${meta.cls}">${icon(meta.ic, 'xs')}${meta.label}</span>
                <small>${date(it.at)} ${clock(it.at)}</small>
              </div>
              <b class="aim-c-title">${esc(it.title)}</b>
              <p class="aim-c-prev">${esc(String(it.preview || '').slice(0, 68))}</p>
              <div class="aim-c-foot">
                ${it.members.length ? `<span>${esc(it.members.slice(0, 3).join('、'))}</span>` : '<span>个人沉淀</span>'}
                ${it.todoCount ? `<em>${it.todoCount} 条待办</em>` : ''}
              </div>
            </button>`;
        }).join('') : `
          <div class="rs-empty-hero">
            <div class="rs-eh-ic">${icon('sparkle', 'md')}</div>
            <b>这里统一沉淀你的 AI 纪要</b>
            <p>${solo
              ? '单人模式下，在「检索」或「看山冰原」点「存为问题小结」即可生成结构化总结；加入多人房后还可沉淀语音讨论纪要与房聊精华。'
              : '支持 3 种自动沉淀：语音讨论桌结束生成纪要、房聊点「总结」、或在检索/冰原里一键存为问题小结。'}</p>
            <div class="rs-eh-acts">
              <button type="button" class="btn sm primary" id="aimGoSearch">${icon('search', 'xs')}去检索与冰原</button>
              ${!solo ? `<button type="button" class="btn sm" id="aimGoDisc">${icon('mic', 'xs')}去发起讨论</button>` : ''}
            </div>
          </div>`}
      </div>`;

    $('#aimCfgGo', el) && ($('#aimCfgGo', el).onclick = () => window.App?.openSettingsAdvanced?.('ai'));
    $$('[data-af]', el).forEach((b) => { b.onclick = () => { filter = b.dataset.af; renderPanel(); }; });
    $$('[data-open-id]', el).forEach((b) => {
      b.onclick = () => {
        const kind = b.dataset.openKind, id = b.dataset.openId;
        if (kind === 'min') {
          const m = S.minutes.find((x) => x.id === id);
          // 恢复 F1：讨论桌纪要直接打开完整的 7 分区审校/溯源/版本/导出工作台
          if (m && m.sourceType !== 'room_chat' && window.Minutes?.open) {
            return Minutes.open(id);
          }
        }
        openRef = { kind, id };
        renderPanel();
      };
    });
    $('#aimGoSearch', el) && ($('#aimGoSearch', el).onclick = () => UI.openPanel('search', { force: true }));
    $('#aimGoDisc', el) && ($('#aimGoDisc', el).onclick = () => window.Room?.openModule?.('discuss'));
  }

  const openStudy = () => {
    if (window.DeskNotes?.openWorkspace) return window.DeskNotes.openWorkspace({ tab: 'summary', filter: 'search' });
    filter = 'search'; openRef = null; window.DeskNotes?.openTab('summary');
  };
  const openDisc = () => {
    if (window.DeskNotes?.openWorkspace) return window.DeskNotes.openWorkspace({ tab: 'summary', filter: 'all' });
    filter = 'all'; openRef = null; window.DeskNotes?.openTab('summary');
  };
  const openSummary = (id) => {
    if (window.DeskNotes?.openWorkspace) return window.DeskNotes.openWorkspace({ tab: 'summary', kind: 'sum', id });
    openRef = { kind: 'sum', id }; window.DeskNotes?.openTab('summary');
  };
  const openMinute = (id) => {
    if (window.DeskNotes?.openWorkspace) return window.DeskNotes.openWorkspace({ tab: 'summary', kind: 'min', id });
    openRef = { kind: 'min', id }; window.DeskNotes?.openTab('summary');
  };

  return {
    renderTab,
    allUnified,
    isModelConfigured,
    SRC_META,
    closeGraph: () => {},
    isDisc: () => (current() === 'notes' || window.DeskNotes?.isWorkspaceOpen?.()) && window.DeskNotes?.currentTab?.() === 'summary',
    openStudy,
    openDisc,
    openSummary,
    openMinute,
    createQuestionSummary,
    createFromRoomChat,
    dayOf,
  };
})();
