/* 看山自习室 · 互动体验引导系统（聚光灯高亮 + 7 步核心闭环导览）
 * - 零遮挡交互：引导卡悬停角落，高亮环透传点击，引导途中可直接体验划冰原、点导图、看日历
 * - 若当前为空白空间，开始引导时自动载入「2028 考研复习规划」完整体验数据
 * - 结束时支持保留体验数据继续探索，或一键清空进入纯净个人空白空间
 */
window.Tour = (function () {
  const KS = 'bingyuan/img/';
  let active = false;
  let stepIdx = 0;
  let rootEl = null;
  let ringEl = null;
  let rafSync = 0;

  const STEPS = [
    {
      id: 'desk-goal',
      tag: '01 · 沉浸书桌与双层目标',
      title: '长期方向与今日任务，一眼对齐',
      desc: '用「2028 考研规划」走一遍学习流程。点右侧笔记本，看看长期目标怎样拆成今天的任务。这里的体验内容与个人记录分开保存。',
      ks: 'ks-wave.png',
      target: '#laptopHit',
      enter() {
        UI.closePanel();
        window.Research?.closeWorkspace?.();
        window.DeskNotes?.closeWorkspace?.();
        window.Report?.close?.();
        if (Study.S.viewMode !== 'desk') {
          document.querySelector('#viewSwitch [data-v="desk"]')?.click();
        }
      },
      actionLabel: '展开学习目标看看',
      action() { window.App?.openGoalHub?.(); },
    },
    {
      id: 'social-dm',
      tag: '02 · 搭子共学与 1v1 密聊',
      title: '安静并肩自习，随时密聊或进讨论间',
      desc: '看看学习搭子如何交流问题、邀请讨论。这一步使用示例伙伴和对话；当前版本尚未开放跨设备实时共学。',
      ks: 'ks-sit.png',
      target: '#leftDockStack',
      enter() {
        UI.closePanel();
        window.Research?.closeWorkspace?.();
        window.DeskNotes?.closeWorkspace?.();
        window.Report?.close?.();
      },
      actionLabel: '打开聊天与密聊',
      action() { document.getElementById('cdExpand')?.click(); },
    },
    {
      id: 'research-answer',
      tag: '03 · 看山直答',
      title: '基于知乎真实问答的结构化拆解',
      desc: '先阅读这份考研规划示例。你也可以输入自己的问题，检索知乎来源，再点来源卡核对原文；实时检索需要本站已接通知乎服务。',
      ks: 'ks-think.png',
      target: '.m6-main',
      enter() {
        UI.closePanel();
        window.DeskNotes?.closeWorkspace?.();
        window.Report?.close?.();
        window.Research?.ensureDemoSeeded?.();
        window.Research?.openWorkspace?.('answer');
      },
    },
    {
      id: 'research-ice',
      tag: '04 · 破冰冰原',
      title: '四向划动探索，一键破冰点亮',
      desc: '左右切换一座冰山，向下探索观点与依据，向上回到海面。理解后点「破冰掌握」，把这一块知识点亮。',
      ks: 'ks-wave.png',
      target: '#m6IceStage',
      enter() {
        window.DeskNotes?.closeWorkspace?.();
        window.Report?.close?.();
        window.Research?.openWorkspace?.('ice');
      },
    },
    {
      id: 'research-map',
      tag: '05 · 知识导图',
      title: '一屏看全貌，点击平滑聚焦',
      desc: '刚才的知识点在这里连成一张图。点一个节点看详述，也可以滚轮缩放、拖动，找到知识之间的关系。',
      ks: 'ks-read.png',
      target: '.m6-zm-viewport',
      enter() {
        window.Research?.openWorkspace?.('tree');
      },
    },
    {
      id: 'notes-minutes',
      tag: '06 · 看山手账与 AI 纪要',
      title: '笔记、摘录与讨论纪要一站汇聚',
      desc: '把值得记住的内容留下来：写笔记、保留来源、查看小结，再把行动项加入今天的任务。你看到的纪要属于本次体验样例。',
      ks: 'ks-read.png',
      target: '.m7-main',
      enter() {
        window.Research?.closeWorkspace?.();
        window.Report?.close?.();
        window.DeskNotes?.openWorkspace?.('summary');
      },
    },
    {
      id: 'calendar-report',
      tag: '07 · 学习日历与完整报告',
      title: '每天的专注、喝水与产出都有迹可循',
      desc: '选择一个日期，回顾专注时间、喝水和学习产出。接下来可以继续探索示例，也可以回到自己的学习空间，已有记录会保留。',
      ks: 'ks-sit.png',
      target: '.calrep-modal-shell',
      isFinal: true,
      enter() {
        window.Research?.closeWorkspace?.();
        window.DeskNotes?.closeWorkspace?.();
        window.Report?.open?.();
      },
    },
  ];

  function ensureDom() {
    if (rootEl) return;
    ringEl = document.createElement('div');
    ringEl.className = 'tour-ring';
    ringEl.hidden = true;
    document.body.appendChild(ringEl);

    rootEl = document.createElement('aside');
    rootEl.className = 'tour-card';
    rootEl.hidden = true;
    rootEl.setAttribute('role', 'dialog');
    rootEl.setAttribute('aria-label', '看山自习室体验引导');
    rootEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(rootEl);
  }

  function syncRing() {
    if (!active || !ringEl) return;
    const step = STEPS[stepIdx];
    const el = step?.target ? document.querySelector(step.target) : null;
    if (!el) {
      ringEl.hidden = true;
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) {
      ringEl.hidden = true;
      return;
    }
    const pad = 8;
    ringEl.hidden = false;
    ringEl.style.left = `${Math.max(4, r.left - pad)}px`;
    ringEl.style.top = `${Math.max(4, r.top - pad)}px`;
    ringEl.style.width = `${Math.min(window.innerWidth - 8, r.width + pad * 2)}px`;
    ringEl.style.height = `${Math.min(window.innerHeight - 8, r.height + pad * 2)}px`;
  }

  function renderCard() {
    ensureDom();
    const step = STEPS[stepIdx];
    if (!step) return;

    rootEl.hidden = false;
    rootEl.innerHTML = `
      <div class="tour-head">
        <img class="tour-ks" src="${KS}${step.ks}" alt="看山" draggable="false">
        <div class="tour-meta">
          <span class="tour-tag">${step.tag}</span>
          <h4>${step.title}</h4>
        </div>
        <button type="button" class="tour-x" id="tourClose" title="退出引导">✕</button>
      </div>
      <p class="tour-desc">${step.desc}</p>
      ${step.actionLabel ? `<button type="button" class="tour-try-btn" id="tourTry">${step.actionLabel} ›</button>` : ''}
      <div class="tour-dots" aria-label="体验步骤">
        ${STEPS.map((s, i) => `<button type="button" class="${i === stepIdx ? 'on' : (i < stepIdx ? 'done' : '')}" data-ti="${i}" aria-label="第 ${i + 1} 步：${s.title}" ${i === stepIdx ? 'aria-current="step"' : ''}></button>`).join('')}
      </div>
      ${step.isFinal ? `
        <div class="tour-foot is-final">
          <button type="button" class="btn sm ghost" id="tourPrev">上一步</button>
          <button type="button" class="btn sm" id="tourFinishBlank">回到个人空间</button>
          <button type="button" class="btn sm primary" id="tourFinishKeep">保留内容继续逛</button>
        </div>` : `
        <div class="tour-foot">
          <button type="button" class="btn sm ghost" id="tourSkip">跳过</button>
          <div class="tour-nav">
            ${stepIdx > 0 ? '<button type="button" class="btn sm ghost" id="tourPrev">上一步</button>' : ''}
            <button type="button" class="btn sm primary" id="tourNext">下一步 ›</button>
          </div>
        </div>`}
    `;

    rootEl.querySelector('#tourClose').onclick = () => stop();
    const skipBtn = rootEl.querySelector('#tourSkip');
    if (skipBtn) skipBtn.onclick = () => stop();
    const prevBtn = rootEl.querySelector('#tourPrev');
    if (prevBtn) prevBtn.onclick = () => go(stepIdx - 1);
    const nextBtn = rootEl.querySelector('#tourNext');
    if (nextBtn) nextBtn.onclick = () => go(stepIdx + 1);
    const tryBtn = rootEl.querySelector('#tourTry');
    if (tryBtn && step.action) tryBtn.onclick = () => step.action();
    const keepBtn = rootEl.querySelector('#tourFinishKeep');
    if (keepBtn) keepBtn.onclick = () => { stop(); window.UI?.toast?.('欢迎自由体验看山自习室'); };
    const blankBtn = rootEl.querySelector('#tourFinishBlank');
    if (blankBtn) blankBtn.onclick = () => {
      stop();
      window.Report?.close?.();
      Study.setMode('blank');
    };
    rootEl.querySelectorAll('[data-ti]').forEach((dot) => {
      dot.onclick = () => go(+dot.dataset.ti);
    });
  }

  function go(idx) {
    if (!active) return;
    stepIdx = Math.max(0, Math.min(STEPS.length - 1, idx));
    const step = STEPS[stepIdx];
    try { step.enter && step.enter(); } catch (e) { window.UI?.toast('这个面板暂时未打开，可以继续下一步。'); }
    renderCard();
    cancelAnimationFrame(rafSync);
    setTimeout(() => { syncRing(); }, 180);
    setTimeout(() => { syncRing(); }, 460);
  }

  function onKey(e) {
    if (!active) return;
    if (e.key === 'Escape') { stop(); }
  }

  function start() {
    if (!Study.isDemo()) {
      if (!Study.save()) return;
      const url = new URL(location.href);
      url.searchParams.set('experience', 'tour');
      location.assign(url.href);
      return;
    }
    // 若用户处于空白空间，先载入 2028 考研完整体验数据以保证每一步都丰满可互动
    if (!Study.S.todos?.length && !Study.S.longGoals?.length && !Object.keys(Study.S.days || {}).length) {
      Study.loadDemoPack();
      window.App?.syncLaptopGoal?.();
      window.App?.renderBar?.();
    }
    ensureDom();
    active = true;
    document.body.classList.add('tour-active');
    window.addEventListener('resize', syncRing);
    window.addEventListener('scroll', syncRing, true);
    window.addEventListener('keydown', onKey);
    go(0);
  }

  function stop() {
    if (!active) return;
    active = false;
    document.body.classList.remove('tour-active');
    window.removeEventListener('resize', syncRing);
    window.removeEventListener('scroll', syncRing, true);
    window.removeEventListener('keydown', onKey);
    if (rootEl) rootEl.hidden = true;
    if (ringEl) ringEl.hidden = true;
  }

  // 绑定顶栏「体验引导」入口
  const bindBtn = () => {
    const btn = document.getElementById('tourStartBtn');
    if (btn && !btn.dataset.tourBound) {
      btn.dataset.tourBound = '1';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (active) stop(); else start();
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindBtn);
  else bindBtn();

  return { start, stop, go, isActive: () => active };
})();
