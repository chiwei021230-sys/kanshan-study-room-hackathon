/* 看山自习室 · 体验引导（按 PRD 模块 M1–M8）
 * 方案定稿见 docs/TOUR-DESIGN.md
 * - 普通模块：先依次框出它在屏幕上的入口（不打开页面），再弹一张功能卡
 * - 亮点模块（M6 检索冰原、M8 看山陪伴）：直接打开界面，自动把每一项过一遍（沿用 v1 做法）
 * - 功能卡上每个功能都有「去看看」：引导暂停，打开该功能，角落出现「回到引导」
 * - 全自动播放；鼠标停在功能卡上时暂停计时
 * - 键盘：空格 暂停/继续，Esc 直接退出，← / → 上一个 / 下一个
 * - 设置（M9）不单独成一站，放在结束卡里
 * - M8 会真实打开摄像头（只在本机识别）；没有摄像头时自动改为示例演示
 * - 结束卡的探索清单会给逛过的模块打勾
 */
window.Tour = (function () {
  const KS = 'bingyuan/img/';
  const SEEN_KEY = 'kanshan.tourSeen.v1';
  const VISITED_KEY = 'kanshan.tourVisited.v1';
  const BACKUP_KEY = 'kanshan.tourRemindBackup.v1'; // v1 遗留：恢复中途刷新留下的陪伴设置
  const SPOT_MS = 1600;            // 每个入口框住多久
  const ROW_MS = 1000;             // 功能卡每行停多久
  const CARD_MIN_MS = 3500;        // 功能卡最少停多久
  const ACT_WAIT = 1600;           // 亮点模块：框住要点的地方后，停多久再替用户点
  const NCOLORS = 9;

  const $ = (s) => document.querySelector(s);
  const visible = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && +cs.opacity > 0.05;
  };
  const shown = (s) => [...document.querySelectorAll(s)].some(visible);
  const tap = (sel) => {
    const el = typeof sel === 'string' ? [...document.querySelectorAll(sel)].find(visible) : sel;
    if (!el) return false;
    el.click();
    return true;
  };
  const later = (fn, ms = 320) => setTimeout(() => { try { fn(); } catch (e) {} }, ms);
  const isTyping = (t) => !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 打开 / 关闭页面 ---------- */
  const openPanel = (k) => { try { UI.openPanel(k, { force: true }); } catch (e) {} };
  const openSocial = (tab) => {
    openPanel('room');
    if (tab) later(() => tap(`#dTabs [data-st="${tab}"]`));
  };
  const openRemindPage = (pg) => {
    openPanel('remind');
    later(() => {
      if (shown(`[data-rpage="${pg}"].ag-row`)) return tap(`[data-rpage="${pg}"].ag-row`);
      tap('.sub-back[data-rpage="home"]');
      later(() => tap(`[data-rpage="${pg}"].ag-row`));
    });
  };
  const openResearch = (tab) => {
    try { window.Research?.ensureDemoSeeded?.(); } catch (e) {}
    try { window.Research?.openWorkspace?.(tab); } catch (e) {}
  };
  const openDiscussTable = () => {
    openPanel('discuss');
    // 有同屋的桌就加入，没有就开一桌（这时才申请麦克风）
    later(() => tap('[data-join]') || tap('#newT'), 400);
  };
  const firstFriend = () => $('.f-av-btn')?.dataset.fid;
  const closeAll = () => {
    try { window.App?.closePopovers?.(); } catch (e) {}
    try { UI.closePanel(); } catch (e) {}
    try { window.Research?.closeWorkspace?.(); } catch (e) {}
    try { window.DeskNotes?.closeWorkspace?.(); } catch (e) {}
    try { window.Report?.close?.(); } catch (e) {}
    try { if (UI.modalOpen && UI.modalOpen()) UI.closeModal(); } catch (e) {}
    try { if (window.App?.visiting) window.App.leaveVisit(true); } catch (e) {}
    if (window.App?.inTable) tap('#ctrls [data-c="leave"]');
    if (Study.S.viewMode && Study.S.viewMode !== 'desk') tap('#viewSwitch [data-v="desk"]');
    document.body.classList.remove('show-hotspots');
  };
  const hotspotsOn = () => document.body.classList.add('show-hotspots');
  const hotspotsOff = () => document.body.classList.remove('show-hotspots');

  /* ---------- 亮点模块用到的状态与判断 ---------- */
  let memo = {};
  let perceptionLog = [];
  let cameraFallback = false;
  let searchSubmitted = false;
  let clickHit = false;
  let lastUserAt = 0;
  let remindBackup = null;
  const panelIs = (k) => UI.current && UI.current() === k;
  const litCount = () => [...document.querySelectorAll('.m6-ic-berg-btn')].filter((b) => b.textContent.includes('✦')).length;
  const onBerg = () => ($('.m6-ic-berg-btn.on')?.textContent || '').trim();
  const onBergLit = () => onBerg().includes('✦');
  const sawEvent = (kind, action) => perceptionLog.some((d) => d.at >= memo.phaseAt && d.kind === kind && (!action || d.action === action));
  const camError = () => window.CameraVision?.state?.().phase === 'error';
  const noCam = () => cameraFallback || camError();
  let tourStartedStudy = false;   // 这段学习是不是引导替用户开始的
  let endDone = false;            // 收尾一步：已经点了「结束」
  const ensureStudying = () => {
    if (Study.S.status === 'study') return;
    if (!Study.S.session) tourStartedStudy = true;
    try { window.App?.startStudy?.(); } catch (e) {}
  };
  /* 撤销引导替用户开始的那段学习：结束后立刻删掉这条记录，今日时长不变 */
  const undoTourStudy = () => {
    if (!tourStartedStudy) return;
    tourStartedStudy = false;
    try {
      if (Study.S.session) { const rev = Study.end(); if (rev?.id) Study.deleteReview(rev.id); }
    } catch (e) {}
    try { window.Reminder?.dismiss?.(); } catch (e) {}
    try { window.App?.renderBar?.(); window.App?.syncAvatar?.(); window.Room?.sync?.(); window.Perception?.sync?.(); window.Report?.refresh?.(); } catch (e) {}
  };
  /* 收尾一步：点「结束」= 学完这一趟（引导开始的计时不计入），接着生成战报 */
  const finishStudy = () => {
    if (endDone) return;
    undoTourStudy();
    endDone = true;
  };
  const closeModalOnly = () => { try { if (UI.modalOpen && UI.modalOpen()) UI.closeModal(); } catch (e) {} };
  // 陪伴面板停在别的子页时，先退回首页（已经进到目标子页就不动）
  const remindBack = (row, page) => { if (panelIs('remind') && !shown(row) && !shown(page) && shown('.sub-back[data-rpage="home"]')) tap('.sub-back[data-rpage="home"]'); };

  /* M6 检索 × 破冰冰原：打开界面，把直答、冰原、导图、摘录、小结过一遍 */
  const DEEP_SEARCH = [
    { target: '#rail [data-p="search"]', label: '点右侧「检索」', enter() { try { window.Research?.ensureDemoSeeded?.(); } catch (e) {} }, done: () => shown('.m6-main'), act: () => tap('#rail [data-p="search"]') },
    {
      target: '.m6-search-bar', label: '问题已经填好，点「检索」',
      enter() {
        searchSubmitted = false;
        const inp = $('#rwSearchIn');
        if (inp && !inp.value) inp.value = window.Research?.Q || '2028 考研怎么规划全年复习节奏？';
      },
      done: () => searchSubmitted, act: () => { searchSubmitted = true; tap('#rwSearchGo'); },
    },
    { target: () => (shown('.m6-src-rail-sec') ? '.m6-src-rail-sec' : '.m6-main'), label: '看山直答：答案来自知乎的真实回答，点卡片能看原帖' },
    {
      target: '#m6IceStage',
      label: () => (onBergLit() ? '破冰冰原：一座冰山一个知识点，先换到一座还没亮的' : '破冰冰原：一座冰山一个知识点，左右划换一座'),
      enter() {
        window.Research?.openWorkspace?.('ice');
        later(() => {
          const all = document.querySelectorAll('.m6-ic-berg-btn').length;
          if (all && litCount() >= all) tap('#m6ResetBreak');
          memo.berg = onBerg();
        }, 500);
      },
      done: () => !!memo.berg && !!onBerg() && onBerg() !== memo.berg && !onBergLit(),
      act: () => tap([...document.querySelectorAll('.m6-ic-berg-btn')].find((b) => !b.textContent.includes('✦') && !b.classList.contains('on')) || '#m6RotNext'),
    },
    {
      target: () => (onBergLit() ? '#m6IceStage' : '#m6DiveToggle'),
      label: () => (onBergLit() ? '这座已经亮了，换一座没亮的' : '往下潜，看看水下藏着什么'),
      done: () => shown('.m6-uc-card') && !onBergLit(),
      act: () => tap('#m6DiveToggle'),
    },
    {
      target: () => ($('#m6AscendBreak') ? '#m6AscendBreak' : ($('#m6DirectBreak') ? '#m6DirectBreak' : '#m6IceStage')),
      label: '弄懂了？浮上来，把它点亮',
      enter() { memo.lit = litCount(); },
      done: () => litCount() > memo.lit,
      act: () => tap('#m6AscendBreak') || tap('#m6DirectBreak'),
    },
    { target: '#m6IceStage', label: '点亮了！每弄懂一个知识点，就点亮一座' },
    { target: '.m6-zm-viewport', label: '知识导图：点一个知识点，拉近看看', enter() { window.Research?.openWorkspace?.('tree'); }, done: () => shown('#m6ZmClip'), act: () => tap('.m6-znode.is-leaf') },
    { target: () => $('#m6ZmClip')?.parentElement, label: '能直达知乎原帖，也能顺着继续追问' },
    { target: '#m6ZmClip', label: '有用的点「摘录到看山手账」', click: '#m6ZmClip', act: () => tap('#m6ZmClip') },
    { target: '.m6-main', label: '知识小结：勾选范围，一键存进 AI 纪要', enter() { window.Research?.openWorkspace?.('summary'); } },
  ];

  /* M8 看山陪着你：打开陪伴面板，把动作陪伴、喝水、坐姿提醒、白噪音过一遍 */
  const DEEP_COMPANION = [
    { target: '#railRemind', label: '点右侧「陪伴」', enter() { ensureStudying(); cameraFallback = false; }, done: () => panelIs('remind'), act: () => tap('#railRemind') },
    {
      target: '[data-rpage="motion"].ag-row', label: '点「动作陪伴」',
      ensure: () => remindBack('[data-rpage="motion"].ag-row', '[data-sw="motionCompanion"]'),
      done: () => shown('[data-sw="motionCompanion"]'), act: () => tap('[data-rpage="motion"].ag-row'),
    },
    {
      target: '[data-sw="motionCompanion"]', label: '打开动作陪伴。画面只在本机识别，不上传',
      done: () => !!Study.S.remind.motionCompanion, act: () => tap('[data-sw="motionCompanion"]'),
    },
    {
      target: '#dBody',
      label: () => (camError() ? '摄像头没打开也没关系，接下来看示例' : '挥手、伸懒腰、举杯，看山都会回应你'),
      enter() { later(() => { if (camError()) cameraFallback = true; }, 1500); },
    },
    {
      target: '#avatarHit',
      label: () => (noCam() ? '看看你挥手时，看山怎么回应' : '对着摄像头挥挥手，看山会回应你'),
      enter() { UI.closePanel(); window.Perception?.sync?.(); },
      wait: () => (noCam() ? ACT_WAIT : 6000),
      done: () => sawEvent('wave', 'run'),
      act: () => window.Reminder?.handleGesture?.('wave'),
    },
    {
      target: '#avatarHit',
      label: () => (noCam() ? '再看看举杯喝水时的反应' : '再举起杯子喝口水试试'),
      enter() { memo.water = Study.waterTodayCount(); },
      wait: () => (noCam() ? ACT_WAIT : 6000),
      done: () => sawEvent('drink') || Study.waterTodayCount() > memo.water,
      act: () => window.Reminder?.handleGesture?.('drink'),
    },
    {
      target: () => (shown('#bubble') && shown('#bubble button') ? '#bubble' : '#avatarHit'), label: '点「记一次喝水」，帮你记一杯',
      done: () => Study.waterTodayCount() > memo.water,
      act: () => tap([...document.querySelectorAll('#bubble button')].find((b) => /记一次|喝过/.test(b.textContent))),
    },
    { target: '#btnWater', label: '记上了，今天喝了几杯一目了然' },
    { target: '#railRemind', label: '再点「陪伴」，看看坐姿提醒', done: () => panelIs('remind'), act: () => tap('#railRemind') },
    {
      target: '[data-rpage="posture"].ag-row', label: '点「坐姿提醒」',
      ensure: () => remindBack('[data-rpage="posture"].ag-row', '[data-sw="posture"]'),
      done: () => shown('[data-sw="posture"]'), act: () => openRemindPage('posture'),
    },
    {
      target: '[data-cal="posture"].ag-row', label: '先「去校准」，让看山记住你坐正的样子',
      enter() { memo.calAt = Study.S.remind.calib?.at || 0; },
      wait: () => (camError() ? ACT_WAIT : 3500),
      done: () => (Study.S.remind.calib?.at || 0) > memo.calAt,
      act: () => { cameraFallback = true; closeModalOnly(); },
    },
    {
      target: '[data-sw="posture"]', label: '打开坐姿提醒',
      done: () => !!Study.S.remind.posture,
      act: () => { if (!Study.S.remind.posture) tap('[data-sw="posture"]'); },
    },
    {
      target: '#avatarHit',
      label: () => (noCam() ? '看看坐歪时，看山怎么提醒你' : '故意驼一下背，保持几秒'),
      enter() {
        closeModalOnly();
        if (Study.S.remind.posture) { Study.S.remind.postureSec = 4; Study.save(); window.Perception?.sync?.(); }
        UI.closePanel();
      },
      wait: () => (noCam() ? ACT_WAIT : 8000),
      done: () => sawEvent('posture') || window.Reminder?.activeType?.() === 'posture',
      act: () => {
        try { window.App?.triggerReminder?.('posture'); } catch (e) {}
        // 没有摄像头时真实提醒不会弹出，看山直接说出同样的提醒
        if (window.Reminder?.activeType?.() !== 'posture') {
          try { window.Reminder?.handleGesture?.('posture-nudge'); } catch (e) {}
          window.App?.say?.('换个舒服点的姿势？', 9000, { private: true });
        }
      },
    },
    { target: () => (shown('#bubble') ? '#bubble' : '#avatarHit'), label: '看山会温柔提醒你，坐直就好' },
    {
      target: '#barSoundBtn', label: '学累了，还能开白噪音和轻音乐',
      leave() { if (window.Reminder?.activeType?.() === 'posture') window.Reminder?.dismiss?.(); },
    },
  ];

  /* ---------- 模块（M1–M8） ----------
   * spots：依次框出的入口，label 是框住时的一句说明
   * feats：功能卡上的功能，go 是「去看看」打开的页面（没有 go 的只做说明）
   * track：平时点到这些地方，就算逛过这个模块（结束卡打勾）
   */
  const MODULES = [
    {
      code: 'M1', name: '自习室空间', sub: '这间小屋就是你的自习室', ks: 'ks-wave.png',
      track: '#viewSwitch, #wardrobeBtn, #dayNight, #spotHintBtn, #zenBtn',
      spots: [
        { target: '#viewSwitch', label: '切换「我的书桌」和「房间全景」' },
        { target: '#deskNotesHit, #mugHit, #laptopHit, #laptopCamHit', all: true, label: '桌上发光的东西都能点', enter: hotspotsOn, leave: hotspotsOff },
        { target: '#wardrobeBtn, #dayNight, #spotHintBtn, #zenBtn', all: true, label: '装扮、昼夜、桌面提示、沉浸模式' },
      ],
      feats: [
        { ic: '🪑', name: '两种视角', desc: '自己的书桌，或全屋的人', go: () => tap('#viewSwitch [data-v="room"]') },
        { ic: '✨', name: '桌上都能点', desc: '便利贴、水杯、笔记本……', go: () => tap('#spotHintBtn') || hotspotsOn() },
        { ic: '🧣', name: '装扮衣橱', desc: '给看山换一身衣服', go: () => tap('#wardrobeBtn') },
        { ic: '🌙', name: '昼夜与沉浸', desc: '切换昼夜，按 H 隐藏界面', go: () => window.App?.toggleNight?.() },
      ],
    },
    {
      code: 'M2', name: '专注与目标', sub: '计时、定目标、看报告', ks: 'ks-read.png',
      track: '#btnMain, #timerModeBtn, #barCalBtn, #laptopHit',
      spots: [
        { target: '#bar', label: '专注条：计时、开始和结束' },
        { target: '#laptopHit', label: '桌上的笔记本：今天学什么', enter: hotspotsOn, leave: hotspotsOff },
        { target: '#barCalBtn', label: '学习日历和每日报告' },
      ],
      feats: [
        { ic: '⏱️', name: '正计时 / 倒计时', desc: '25、45、60、90 分钟一键选', go: () => tap('#timerModeBtn') },
        { ic: '🎯', name: '今日任务与长期目标', desc: '里程碑一键推到今天', go: () => window.App?.openGoalHub?.('today') },
        { ic: '🏆', name: '学习结算战报', desc: '学完一段，自动出战报', go: () => window.App?.previewSessionReview?.() },
        { ic: '📅', name: '学习日历', desc: '每一天都有完整报告', go: () => tap('#barCalBtn') },
      ],
    },
    {
      code: 'M3', name: '状态与好友', sub: '谁在学，一眼就知道', ks: 'ks-sit.png',
      track: '#myStatusBtn, .f-av-btn, #chatDock',
      spots: [
        { target: '#myStatusBtn', label: '你的状态，同屋的人都看得到' },
        { target: '#friendAvatars', label: '在线的好友，点头像能互动' },
        { target: '#chatDock', label: '房聊、密聊和动态' },
      ],
      feats: [
        { ic: '🟢', name: '状态切换', desc: '学习中、休息、暂离可留言', go: () => tap('#myStatusBtn') },
        { ic: '👋', name: '好友名片', desc: '拍一拍、送水、密聊', go: () => tap('.f-av-btn') },
        { ic: '🚪', name: '串门', desc: '去好友书桌，贴张便签', go: () => { const f = firstFriend(); if (f) window.App?.visitFriend?.(f); } },
        { ic: '💬', name: '聊天栏', desc: '一键总结房聊精华', go: () => tap('#cdExpand') || tap('#chatDock') },
      ],
    },
    {
      code: 'M4', name: '社交中枢', sub: '和朋友一起学，在这里找人', ks: 'ks-wave.png',
      track: '#railRoom, #deskNotesHit, #roomBoardHit',
      spots: [
        { target: '#railRoom', label: '社交：房间、搭子、换房大厅' },
        { target: '#deskNotesHit', label: '桌上的便利贴', enter: hotspotsOn, leave: hotspotsOff },
      ],
      feats: [
        { ic: '🏠', name: '我的房间', desc: '发邀请码，朋友就能进来', go: () => openSocial('room') },
        { ic: '👥', name: '搭子分组', desc: '自建分组，拖一拖就调整', go: () => openSocial('buddies') },
        { ic: '🧭', name: '换房大厅', desc: '逛公开自习室，随时换房', go: () => openSocial('lobby') },
        { ic: '📝', name: '桌面便利贴', desc: '给自己留言，也收好友留言', go: () => window.DeskNotes?.openMyDesk?.() || tap('#deskNotesHit') },
        { ic: '📌', name: '房间留言板', desc: '打卡、求助组队', go: () => window.DeskNotes?.openRoomBoard?.() },
      ],
    },
    {
      code: 'M5', name: '语音讨论间', sub: '卡住了，拉上搭子聊一聊', ks: 'ks-think.png',
      track: '#railDiscuss',
      spots: [
        { target: '#railDiscuss', label: '讨论：开一桌语音讨论' },
      ],
      feats: [
        { ic: '🎙️', name: '开桌 / 加入', desc: '一键开桌，或加入同屋讨论', go: () => openPanel('discuss') },
        { ic: '⭕', name: '圆桌讨论', desc: '麦克风、摄像头、共享屏幕', go: openDiscussTable },
        { ic: '📎', name: '资料贴上桌', desc: '桌内查资料，一起看', go: openDiscussTable },
        { ic: '📝', name: '实时转文字', desc: '散会自动出纪要', go: openDiscussTable },
      ],
    },
    {
      code: 'M6', name: '检索与破冰冰原', sub: '不会的题，问看山', ks: 'ks-think.png',
      track: '#rail [data-p="search"]',
      spots: [
        { target: '#rail [data-p="search"]', label: '检索：问看山、破冰冰原' },
      ],
      deep: DEEP_SEARCH,
      feats: [
        { ic: '💡', name: '看山直答', desc: '答案来自知乎真实回答', go: () => openResearch('answer') },
        { ic: '🏔️', name: '破冰冰原', desc: '一座冰山一个知识点', go: () => { try { window.Research?.openIceberg?.(); } catch (e) { openResearch('ice'); } } },
        { ic: '🗺️', name: '知识导图', desc: '一张图看清来龙去脉', go: () => openResearch('tree') },
        { ic: '📦', name: '知识小结', desc: '一键存进 AI 纪要', go: () => openResearch('summary') },
      ],
    },
    {
      code: 'M7', name: '看山手账', sub: '学过的都存在这里', ks: 'ks-read.png',
      track: '#railNotes',
      spots: [
        { target: '#railNotes', label: '笔记：个人笔记和 AI 纪要' },
      ],
      feats: [
        { ic: '📒', name: '个人笔记', desc: '随手记、摘录、便签收藏', go: () => window.DeskNotes?.openWorkspace?.('notes') },
        { ic: '🤖', name: 'AI 纪要', desc: '讨论纪要、小结、房聊精华', go: () => window.DeskNotes?.openWorkspace?.('summary') },
        { ic: '↩️', name: '回到出处', desc: '一键回原检索或冰原', go: () => window.DeskNotes?.openWorkspace?.('notes') },
        { ic: '✅', name: '+今日任务', desc: '笔记里的待办一键加入', go: () => window.DeskNotes?.openWorkspace?.('summary') },
      ],
    },
    {
      code: 'M8', name: '看山陪着你', sub: '学累了，看山会提醒你', ks: 'ks-wave.png',
      track: '#railRemind, #barSoundBtn',
      spots: [
        { target: '#railRemind', label: '陪伴：动作、坐姿、提醒' },
        { target: '#avatarHit', label: '提醒会从看山这里冒出来' },
        { target: '#barSoundBtn', label: '白噪音和轻音乐' },
      ],
      deep: DEEP_COMPANION,
      feats: [
        { ic: '🙌', name: '动作陪伴', desc: '挥手、举杯，看山会回应', go: () => openRemindPage('motion') },
        { ic: '🧘', name: '坐姿提醒', desc: '坐歪了，温柔提醒你', go: () => openRemindPage('posture') },
        { ic: '💧', name: '喝水与休息', desc: '到点提醒，只有你看得到', go: () => openPanel('remind') },
        { ic: '🎧', name: '白噪音', desc: '雨声、咖啡馆、轻音乐', go: () => tap('#barSoundBtn') },
      ],
    },
  ];

  /* ---------- 状态 ---------- */
  let active = false;      // 引导进行中（含「去看看」暂离）
  let away = false;        // 用户点了「去看看」，引导暂离
  let mi = 0;              // 当前模块
  let si = 0;              // 当前入口；si === spots.length 时显示功能卡
  let elapsed = 0;         // 当前环节已播放的时长（暂停、悬停时不计）
  let lastTick = 0;
  let autoplay = true;
  let hovering = false;
  let ticker = 0;
  let loadedDemo = false;
  let rootEl = null, ringEl = null, pillEl = null;

  /* 最后一步：全部学完，点「结束」生成战报 */
  const END_MOD = {
    code: '✓', name: '学完收尾', sub: '', ks: 'ks-read.png', end: true, feats: [],
    deep: [
      {
        target: '#btnEnd', label: '今天的都学完啦！点「结束」，生成这次的学习战报',
        enter() { endDone = false; closeAll(); ensureStudying(); later(() => window.App?.renderBar?.(), 200); },
        wait: 2600,
        done: () => endDone,
        act: finishStudy,
      },
    ],
  };
  const mod = () => (mi >= MODULES.length ? END_MOD : MODULES[mi]);
  const val = (v) => (typeof v === 'function' ? v() : v);
  // 普通模块：入口框选 + 功能卡；亮点模块：打开界面逐项演示（不再弹功能卡）
  const seq = () => (mod().deep ? mod().deep.map((d) => ({ ...d, kind: 'deep' })) : [...mod().spots.map((x) => ({ ...x, kind: 'spot' })), { kind: 'card' }]);
  let SEQ = [];
  const isCard = () => SEQ[si]?.kind === 'card';
  const curSpot = () => (SEQ[si] && SEQ[si].kind !== 'card' ? SEQ[si] : null);
  const isAction = (p) => !!(p && p.kind === 'deep' && p.act && (p.done || p.click));
  const viewDwell = (p) => Math.min(4200, Math.max(2200, String(val(p.label)).length * 150 + 900));
  const cardMs = () => Math.max(CARD_MIN_MS, mod().feats.length * ROW_MS);
  const curMs = () => {
    const p = SEQ[si];
    if (!p) return SPOT_MS;
    if (p.kind === 'card') return cardMs();
    if (p.kind === 'spot') return SPOT_MS;
    return isAction(p) ? (val(p.wait) || ACT_WAIT) : viewDwell(p);
  };
  let acted = false, actedAt = 0, handled = false;
  const isDoneNow = (p) => { try { return !!(p.click ? clickHit : (p.done && p.done())); } catch (e) { return false; } };

  /* ---------- 逛过的模块（结束卡打勾） ---------- */
  const visited = () => { try { return JSON.parse(localStorage.getItem(VISITED_KEY) || '{}'); } catch (e) { return {}; } };
  const markVisited = (code) => {
    const v = visited();
    if (v[code]) return;
    v[code] = 1;
    try { localStorage.setItem(VISITED_KEY, JSON.stringify(v)); } catch (e) {}
  };
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || (active && !away)) return;
    const m = MODULES.find((x) => e.target.closest?.(x.track));
    if (m) markVisited(m.code);
  }, true);

  /* ---------- DOM ---------- */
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
    // 引导卡上的点击不传给页面，避免页面把浮层当成"点到外面"而关掉
    rootEl.addEventListener('click', (e) => e.stopPropagation());
    rootEl.addEventListener('mouseenter', () => { hovering = true; });
    rootEl.addEventListener('mouseleave', () => { hovering = false; });
    document.body.appendChild(rootEl);

    pillEl = document.createElement('button');
    pillEl.type = 'button';
    pillEl.className = 'tour-back-pill';
    pillEl.hidden = true;
    pillEl.addEventListener('click', (e) => { e.stopPropagation(); comeBack(); });
    document.body.appendChild(pillEl);
  }

  function setColor(el, idx) {
    for (let i = 0; i < NCOLORS; i++) el.classList.remove(`tc-${i}`);
    if (idx != null) el.classList.add(`tc-${idx}`);
  }

  function targetRect() {
    const s = curSpot();
    if (!s) return null;
    const t = val(s.target);
    if (!t) return null;
    const els = (t instanceof Element ? [t] : [...document.querySelectorAll(t)]).filter(visible);
    const rects = (s.all ? els : els.slice(0, 1)).map((e) => e.getBoundingClientRect()).filter((r) => r.width >= 8 && r.height >= 8);
    if (!rects.length) return null;
    const left = Math.min(...rects.map((r) => r.left)), top = Math.min(...rects.map((r) => r.top));
    const right = Math.max(...rects.map((r) => r.right)), bottom = Math.max(...rects.map((r) => r.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  function syncRing() {
    if (!active || away || !ringEl) return;
    const r = isCard() ? null : targetRect();
    if (!r) { ringEl.hidden = true; if (!isCard()) placeCard(null); return; }
    const pad = 8;
    const left = Math.max(4, r.left - pad), top = Math.max(4, r.top - pad);
    ringEl.hidden = false;
    ringEl.style.left = `${left}px`;
    ringEl.style.top = `${top}px`;
    ringEl.style.width = `${Math.min(window.innerWidth - 4 - left, r.right + pad - left)}px`;
    ringEl.style.height = `${Math.min(window.innerHeight - 4 - top, r.bottom + pad - top)}px`;
    placeCard(r);
  }

  /* 小卡停在离框选区域最远的角落；功能卡和结束卡居中偏下 */
  function placeCard(r) {
    if (!rootEl || rootEl.hidden) return;
    const W = window.innerWidth, H = window.innerHeight;
    const cw = rootEl.offsetWidth, chh = rootEl.offsetHeight;
    if (rootEl.classList.contains('is-show') || rootEl.classList.contains('is-final')) {
      rootEl.style.left = `${Math.max(8, (W - cw) / 2)}px`;
      rootEl.style.top = `${Math.max(64, Math.min(H - chh - 24, H * 0.55 - chh / 2))}px`;
      return;
    }
    const m = 24, topSafe = 76, botSafe = 100;
    const corners = [
      { x: W - cw - m, y: H - chh - botSafe },
      { x: m, y: H - chh - botSafe },
      { x: W - cw - m, y: topSafe },
      { x: m, y: topSafe },
    ];
    let best = corners[0];
    if (r) {
      const overlap = (c) => Math.max(0, Math.min(c.x + cw, r.right) - Math.max(c.x, r.left)) * Math.max(0, Math.min(c.y + chh, r.bottom) - Math.max(c.y, r.top));
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      best = corners
        .map((c) => ({ c, o: overlap(c), d: Math.hypot(c.x + cw / 2 - cx, c.y + chh / 2 - cy) }))
        .sort((a, b) => a.o - b.o || b.d - a.d)[0].c;
    }
    rootEl.style.left = `${Math.max(8, best.x)}px`;
    rootEl.style.top = `${Math.max(8, best.y)}px`;
  }

  const dotsHtml = () => `<div class="tour-dots" aria-hidden="true">${MODULES.map((m, i) => `<i class="${i === mi ? 'on' : (i < mi ? 'done' : '')}" data-mi="${i}" title="${m.code} · ${m.name}"></i>`).join('')}</div>`;
  const playBtnHtml = () => `<button type="button" class="btn sm ghost tour-play" id="tourPlay" title="空格">${autoplay ? '❚❚ 暂停' : '▶ 继续'}</button>`;

  function render() {
    ensureDom();
    const m = mod();
    rootEl.hidden = false;
    rootEl.classList.remove('is-final');
    rootEl.classList.toggle('is-show', isCard());
    setColor(rootEl, m.end ? 1 : mi);
    setColor(ringEl, m.end ? 1 : mi);
    document.body.classList.toggle('tour-showing', isCard());
    const head = `
      <div class="tour-head">
        <img class="tour-ks" src="${KS}${m.ks}" alt="看山" draggable="false">
        <div class="tour-meta">
          <span class="tour-tag">${m.end ? '最后一步 · 学完收尾' : `${m.code} · ${m.name} <em>${mi + 1} / ${MODULES.length}</em>`}</span>
          <h4>${isCard() ? m.sub : esc(val(curSpot().label))}</h4>
        </div>
        <button type="button" class="tour-x" id="tourClose" title="退出引导（Esc）">✕</button>
      </div>`;
    const feats = isCard() ? `
      <ul class="tour-feats">
        ${m.feats.map((f, i) => `
          <li>
            <span class="tf-ic" aria-hidden="true">${f.ic}</span>
            <span class="tf-txt"><b>${f.name}</b><small>${f.desc}</small></span>
            ${f.go ? `<button type="button" class="tf-go" data-go="${i}">去看看</button>` : ''}
          </li>`).join('')}
      </ul>` : '';
    rootEl.innerHTML = `${head}${feats}
      <div class="tour-foot">
        ${dotsHtml()}
        <div class="tour-nav">
          ${playBtnHtml()}
          <button type="button" class="btn sm primary" id="tourNext">${m.end ? '结束' : (isCard() ? '下一个' : '下一步')} ›</button>
        </div>
      </div>
      <div class="tour-prog"><i style="width:0%"></i></div>
      <div class="tour-keys">空格 暂停 · Esc 退出 · ← → 切换</div>`;
    rootEl.querySelector('#tourClose').onclick = exitNow;
    rootEl.querySelector('#tourNext').onclick = () => manualNext();
    rootEl.querySelector('#tourPlay').onclick = togglePlay;
    rootEl.querySelectorAll('[data-mi]').forEach((d) => { d.onclick = () => goModule(+d.dataset.mi); });
    rootEl.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => tryFeature(+b.dataset.go); });
    placeCard(isCard() ? null : targetRect());
    syncRing();
  }

  function paintProgress() {
    const bar = rootEl?.querySelector('.tour-prog i');
    if (bar) bar.style.width = `${Math.min(100, (elapsed / curMs()) * 100)}%`;
    rootEl?.classList.toggle('is-paused', !autoplay || hovering);
  }

  /* ---------- 推进 ---------- */
  function enterSpot(i) {
    try { curSpot()?.leave?.(); } catch (e) {}
    si = i;
    elapsed = 0;
    acted = false; actedAt = 0; handled = false; clickHit = false;
    memo.phaseAt = Date.now();
    ringEl?.classList.remove('is-done');
    try { curSpot()?.enter?.(); } catch (e) {}
    render();
    setTimeout(syncRing, 150);
  }
  function goModule(i) {
    if (i > MODULES.length) return showWrapReport();
    try { curSpot()?.leave?.(); } catch (e) {}
    const wasDeep = !!mod()?.deep;
    if (wasDeep && SEQ.length) closeAll();
    mi = Math.max(0, Math.min(MODULES.length, i));
    SEQ = seq();
    if (mod().deep) closeAll();
    si = -1;
    memo = {};
    enterSpot(0);
  }
  function next() {
    if (si + 1 < SEQ.length) enterSpot(si + 1);
    else goModule(mi + 1);
  }
  function prev() {
    if (si > 0) enterSpot(si - 1);
    else if (mi > 0) goModule(mi - 1);
  }
  /* 亮点模块里，动作还没做就替用户做，做完再往下走 */
  function doAct() {
    const p = curSpot();
    acted = true;
    actedAt = elapsed;
    try { p.act(); } catch (e) {}
    if (p.click) clickHit = true;
  }
  function manualNext() {
    const p = curSpot();
    if (isAction(p) && !handled && !acted && !isDoneNow(p)) return doAct();
    next();
  }
  function phaseCompleted() {
    handled = true;
    ringEl?.classList.add('is-done');
    const at = si, m0 = mi;
    setTimeout(() => {
      ringEl?.classList.remove('is-done');
      if (active && !away && si === at && mi === m0) next();
    }, 550);
  }
  function togglePlay() {
    autoplay = !autoplay;
    const b = rootEl?.querySelector('#tourPlay');
    if (b) b.textContent = autoplay ? '❚❚ 暂停' : '▶ 继续';
    paintProgress();
  }

  function tick() {
    if (!active || away) return;
    const now = Date.now();
    const dt = now - lastTick;
    lastTick = now;
    syncRing();
    const p = curSpot();
    if (p?.kind === 'deep') {
      if (p.ensure && !handled) { try { p.ensure(); } catch (e) {} }
      // 标题跟着状态变（如摄像头没开时改成示例）
      const h = rootEl?.querySelector('.tour-meta h4');
      if (h && h.textContent !== String(val(p.label))) h.textContent = val(p.label);
      if (isAction(p)) {
        if (!handled && isDoneNow(p)) return phaseCompleted();
        if (handled) return;
        // 用户刚点过页面，先等用户停手
        if (autoplay && Date.now() - lastUserAt > 1500) elapsed += dt;
        paintProgress();
        if (!acted && elapsed >= curMs()) doAct();
        else if (acted && elapsed - actedAt > 1400) next(); // 示例演示没触发完成条件，也继续往下走
        return;
      }
    }
    if (autoplay && !(hovering && isCard())) elapsed += dt;
    paintProgress();
    if (elapsed >= curMs()) next();
  }

  /* 「去看看」：引导暂离，打开该功能，角落出现「回到引导」 */
  function tryFeature(i) {
    const m = mod(), f = m.feats[i];
    if (!f?.go) return;
    markVisited(m.code);
    away = true;
    try { curSpot()?.leave?.(); } catch (e) {}
    rootEl.hidden = true;
    ringEl.hidden = true;
    document.body.classList.remove('tour-active', 'tour-showing');
    closeAll();
    later(() => f.go(), 120);
    const nextName = MODULES[mi + 1] ? `${MODULES[mi + 1].code} ${MODULES[mi + 1].name}` : '结束';
    pillEl.innerHTML = `回到引导 <small>下一站：${nextName}</small> ›`;
    pillEl.hidden = false;
  }
  function comeBack() {
    if (!away) return;
    away = false;
    pillEl.hidden = true;
    closeAll();
    document.body.classList.add('tour-active');
    autoplay = true;
    hovering = false;
    lastTick = Date.now();
    goModule(mi + 1);
  }

  /* ---------- 键盘：空格 暂停，Esc 退出，← → 切换 ---------- */
  function onKey(e) {
    if (!active) return;
    if (e.isTrusted && !(rootEl && rootEl.contains(e.target))) lastUserAt = Date.now();
    if (e.key === 'Enter' && e.target?.id === 'rwSearchIn') searchSubmitted = true;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      return exitNow();
    }
    if (away || isTyping(e.target)) return;
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault(); e.stopPropagation();
      if (!rootEl.classList.contains('is-final')) togglePlay();
    } else if (e.key === 'ArrowRight' && !rootEl.classList.contains('is-final')) {
      e.preventDefault(); e.stopPropagation(); manualNext();
    } else if (e.key === 'ArrowLeft' && !rootEl.classList.contains('is-final')) {
      e.preventDefault(); e.stopPropagation(); prev();
    }
  }

  function onClickCapture(e) {
    if (!active || away) return;
    if (mod().end && e.target.closest?.('#btnEnd')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      lastUserAt = Date.now();
      finishStudy();
      return;
    }
    if (rootEl && rootEl.contains(e.target)) return;
    if (e.isTrusted) lastUserAt = Date.now();
    const p = curSpot();
    if (p?.click && e.target.closest?.(p.click)) clickHit = true;
    if (e.target.closest?.('#rwSearchGo')) searchSubmitted = true;
  }
  function onPerception(e) {
    const d = e.detail || {};
    perceptionLog.push({ at: Date.now(), kind: d.kind, action: d.action });
    perceptionLog = perceptionLog.slice(-40);
  }

  /* M8 会临时改动陪伴设置：开始前备份，结束（或下次打开页面）时恢复 */
  function backupRemind() {
    const r = Study.S.remind || {};
    remindBackup = { motionCompanion: r.motionCompanion, posture: r.posture, postureSec: r.postureSec };
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify(remindBackup)); } catch (e) {}
  }
  function restoreRemind() {
    if (!remindBackup) return;
    Object.assign(Study.S.remind, remindBackup);
    remindBackup = null;
    try { localStorage.removeItem(BACKUP_KEY); } catch (e) {}
    try { Study.save(); window.Perception?.sync?.(); window.ReminderPanel?.refresh?.(); } catch (e) {}
  }

  /* ---------- 开始 / 结束 ---------- */
  function start() {
    if (active) return;
    // 进入独立示例存档；重载后由入口脚本继续引导，保留个人任务和记录。
    if (!Study.isDemo()) {
      if (!Study.save()) return;
      const url = new URL(location.href);
      url.searchParams.set('experience', 'tour');
      location.assign(url.href);
      return;
    }
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
    loadedDemo = false;
    if (!Study.S.todos?.length && !Study.S.longGoals?.length && !Object.keys(Study.S.days || {}).length) {
      try {
        Study.loadDemoPack();
        loadedDemo = true;
        window.App?.syncLaptopGoal?.();
        window.App?.renderBar?.();
      } catch (e) {}
    }
    ensureDom();
    rootEl.classList.remove('is-welcome');
    document.body.classList.remove('tour-welcoming');
    closeAll();
    revealUi();
    active = true;
    away = false;
    autoplay = true;
    hovering = false;
    lastTick = Date.now();
    document.body.classList.add('tour-active');
    window.addEventListener('resize', syncRing);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClickCapture, true);
    window.addEventListener('kanshan:perception-event', onPerception);
    backupRemind();
    perceptionLog = [];
    cameraFallback = false;
    lastUserAt = 0;
    tourStartedStudy = false;
    endDone = false;
    clearInterval(ticker);
    ticker = setInterval(tick, 200);
    mi = 0; si = -1; SEQ = seq(); memo = {};
    enterSpot(0);
  }

  function teardown() {
    active = false;
    away = false;
    clearInterval(ticker);
    try { curSpot()?.leave?.(); } catch (e) {}
    document.body.classList.remove('tour-active', 'tour-showing', 'show-hotspots');
    window.removeEventListener('resize', syncRing);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('click', onClickCapture, true);
    window.removeEventListener('kanshan:perception-event', onPerception);
    try { if (window.Reminder?.activeType?.() === 'posture') window.Reminder.dismiss(); } catch (e) {}
    restoreRemind();
    undoTourStudy();
    if (ringEl) ringEl.hidden = true;
    if (pillEl) pillEl.hidden = true;
  }
  function stop() {
    teardown();
    if (rootEl) { rootEl.hidden = true; rootEl.classList.remove('is-final', 'is-show'); }
  }
  /* Esc / ✕：直接退出，关掉引导打开的页面，回到书桌 */
  function exitNow() {
    stop();
    closeAll();
  }

  const REPORT_MS = 9000; // 战报自动收起的时间（含开场动画）
  /* 收尾：弹出示例学习战报，约 9 秒后自动收起（用户点了或打字就不自动收）；收起后出探索清单 */
  function showWrapReport() {
    try { curSpot()?.leave?.(); } catch (e) {}
    clearInterval(ticker);
    closeAll();
    away = true; // 战报期间键盘只响应 Esc
    ringEl.hidden = true;
    rootEl.hidden = true;
    document.body.classList.remove('tour-active', 'tour-showing', 'show-hotspots');
    setTimeout(() => {
      if (!active) return;
      try { window.App?.previewSessionReview?.(); } catch (e) {}
      let opened = false;
      let touched = false;
      const t0 = Date.now();
      const onTouch = (ev) => { if (ev.target.closest?.('#modal, .modal')) touched = true; };
      document.addEventListener('pointerdown', onTouch, true);
      document.addEventListener('keydown', onTouch, true);
      const wait = setInterval(() => {
        if (!active) { document.removeEventListener('pointerdown', onTouch, true); document.removeEventListener('keydown', onTouch, true); return clearInterval(wait); }
        let open = !!(UI.modalOpen && UI.modalOpen());
        if (open) opened = true;
        if (open && !touched && Date.now() - t0 > REPORT_MS) {
          // 自动收起：走示例战报的「收下」（不写入记录）
          if (!tap('#revSave')) { try { UI.closeModal(); } catch (e) {} }
          open = !!(UI.modalOpen && UI.modalOpen());
        }
        // 战报关掉了（或 3 秒内没打开）就进入结束卡
        if ((opened && !open) || (!opened && Date.now() - t0 > 3000)) {
          clearInterval(wait);
          document.removeEventListener('pointerdown', onTouch, true);
          document.removeEventListener('keydown', onTouch, true);
          away = false;
          document.body.classList.add('tour-active');
          showFinal();
        }
      }, 300);
    }, 450);
  }

  /* 结束卡：探索清单（逛过的打勾）+ 设置入口 */
  function showFinal() {
    try { curSpot()?.leave?.(); } catch (e) {}
    clearInterval(ticker);
    ringEl.hidden = true;
    document.body.classList.remove('tour-showing', 'show-hotspots');
    rootEl.hidden = false;
    rootEl.classList.remove('is-show');
    rootEl.classList.add('is-final');
    setColor(rootEl, null);
    const v = visited();
    const canClear = loadedDemo || Study.isDemo?.();
    rootEl.innerHTML = `
      <div class="tour-head">
        <img class="tour-ks" src="${KS}ks-wave.png" alt="看山" draggable="false">
        <div class="tour-meta"><h4>转完啦，剩下的交给你</h4><span class="tour-sub">点一格，直接去逛</span></div>
        <button type="button" class="tour-x" id="tourClose" title="关闭（Esc）">✕</button>
      </div>
      <div class="tour-explore">
        ${MODULES.map((m, i) => `
          <button type="button" class="te-cell tc-${i} ${v[m.code] ? 'is-done' : ''}" data-ex="${i}">
            <span class="te-ic">${m.feats[0].ic}</span><b>${m.name}</b>${v[m.code] ? '<i>✓</i>' : ''}
          </button>`).join('')}
      </div>
      <p class="tour-desc tour-set">隐私和密钥在右上角 <button type="button" class="tf-go" id="tourSettings">⚙ 设置</button></p>
      <div class="tour-foot is-final">
        ${canClear ? '<button type="button" class="btn sm" id="tourFinishBlank">回到个人空间</button>' : ''}
        <button type="button" class="btn sm primary" id="tourFinishKeep">开始自习</button>
      </div>`;
    rootEl.querySelector('#tourClose').onclick = exitNow;
    rootEl.querySelector('#tourFinishKeep').onclick = () => { exitNow(); UI.toast?.('欢迎自由体验看山自习室'); };
    rootEl.querySelector('#tourSettings').onclick = () => { exitNow(); later(() => tap('#settingsBtn'), 120); };
    rootEl.querySelectorAll('[data-ex]').forEach((b) => {
      b.onclick = () => {
        const m = MODULES[+b.dataset.ex];
        markVisited(m.code);
        exitNow();
        later(() => m.feats.find((f) => f.go)?.go(), 120);
      };
    });
    const blank = rootEl.querySelector('#tourFinishBlank');
    if (blank) blank.onclick = () => {
      exitNow();
      if (Study.S.status !== 'idle') { try { Study.end?.(); } catch (e) {} }
      Study.setMode('blank');
    };
    placeCard(null);
  }

  /* 每次打开页面：放大弹出欢迎卡，问用户开始引导还是跳过（Enter 开始，Esc 跳过） */
  function showWelcome() {
    if (active) return;
    ensureDom();
    ringEl.hidden = true;
    rootEl.hidden = false;
    rootEl.classList.remove('is-show');
    rootEl.classList.add('is-final', 'is-welcome');
    document.body.classList.add('tour-welcoming');
    setColor(rootEl, 0);
    rootEl.innerHTML = `
      <img class="tw-ks" src="${KS}ks-wave.png" alt="看山" draggable="false">
      <h3 class="tw-title">欢迎来到看山自习室</h3>
      <p class="tw-sub">我带你转一圈，大约 2 分钟</p>
      <div class="tour-foot is-final">
        <button type="button" class="btn ghost" id="tourWelcomeNo">跳过</button>
        <button type="button" class="btn primary" id="tourWelcomeGo">开始引导 ›</button>
      </div>
      <div class="tour-keys">Enter 开始 · Esc 跳过</div>`;
    const close = () => {
      document.removeEventListener('keydown', onWelcomeKey, true);
      document.body.classList.remove('tour-welcoming');
      rootEl.classList.remove('is-welcome');
      try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
    };
    const skip = () => { close(); rootEl.hidden = true; rootEl.classList.remove('is-final'); };
    const go = () => { close(); start(); };
    function onWelcomeKey(e) {
      if (active) return document.removeEventListener('keydown', onWelcomeKey, true);
      if (isTyping(e.target)) return;
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); }
    }
    document.addEventListener('keydown', onWelcomeKey, true);
    rootEl.querySelector('#tourWelcomeNo').onclick = skip;
    rootEl.querySelector('#tourWelcomeGo').onclick = go;
    placeCard(null);
  }

  /* 引导需要的界面元素若被收起，先展开 */
  function revealUi() {
    if (document.body.classList.contains('zen')) tap('#zenChip');
    if (shown('#railTab')) tap('#railTab');
    if (shown('#capsule')) tap('#capsule');
    if ($('#friendsStrip')?.classList.contains('folded')) tap('#friendsFold');
  }

  // v1 引导中途刷新留下的陪伴设置：恢复
  try {
    const saved = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
    if (saved && Study.S.remind) {
      Object.assign(Study.S.remind, saved);
      localStorage.removeItem(BACKUP_KEY);
      Study.save();
    }
  } catch (e) {}

  // 顶栏「体验引导」：未开始时开始；进行中则退出（欢迎卡还在时直接开始）
  const bindBtn = () => {
    const btn = document.getElementById('tourStartBtn');
    if (btn && !btn.dataset.tourBound) {
      btn.dataset.tourBound = '1';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (active) exitNow(); else start();
      });
    }
    // 每次打开 / 刷新页面都弹出欢迎卡
    setTimeout(() => {
      if (!active && !(UI.modalOpen && UI.modalOpen()) && !window.App?.inTable) showWelcome();
    }, 700);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindBtn);
  else bindBtn();

  return { start, stop, go: goModule, isActive: () => active };
})();
