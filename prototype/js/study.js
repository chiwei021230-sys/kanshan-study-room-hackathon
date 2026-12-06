/* 统一学习状态与持久化层（Schema v4 · PRD v5.1）
 * - 支持「演示模式（demo）」与「空白个人模式（blank）」完全独立存储键，互不污染
 * - 支持跨午夜自然日拆分、学习中切换任务分段记录、结束即生成本次回顾与下次起点
 * - 支持 10 秒喝水防重复与撤销、动作陪伴与坐姿提醒解耦（取消学习区域监督）
 */
window.Study = (function () {
  const MODE_KEY = 'kanshan-proto-mode-v6';
  const rawMode = localStorage.getItem(MODE_KEY) || localStorage.getItem('kanshan-proto-mode');
  let mode = rawMode === 'demo' ? 'demo' : 'blank';
  const isDemo = () => mode === 'demo';
  const KEY = mode === 'demo' ? 'kanshan-proto-demo-v6' : 'kanshan-proto-user-v6';
  const LEGACY_KEY = '';

  const nav = window.performance?.getEntriesByType?.('navigation')[0];
  const previousTab = sessionStorage.getItem('kanshan-tab');
  const TAB = previousTab && (!nav || nav.type !== 'navigate') ? previousTab : Math.random().toString(36).slice(2);
  sessionStorage.setItem('kanshan-tab', TAB);
  const GAP = 2 * 60000;
  const DRINK_DEDUP_MS = 10000;

  const dayKey = (ts = Date.now()) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const today = () => dayKey(Date.now());

  const DEMO_LONG_GOALS = [
    {
      id: 'lg_ky28', title: '2028 考研一战上岸规划', deadline: '2027-12-25', progress: 35, primary: true,
      milestones: [
        { id: 'ms_k1', text: '基础阶段：高数线代一轮 + 核心词 5500', done: true },
        { id: 'ms_k2', text: '强化阶段：数学真题分类刷题 + 英语阅读精析', done: false },
        { id: 'ms_k3', text: '院校定稿 + 专业课真题二轮复盘', done: false },
        { id: 'ms_k4', text: '12 月全真模考与政治押题冲刺', done: false },
      ],
    },
    {
      id: 'lg_eng28', title: '考研英语一 75+ 精读突破', deadline: '2027-11-30', progress: 42, primary: false,
      milestones: [
        { id: 'ms_e1', text: '真题高频同义替换词整理', done: true },
        { id: 'ms_e2', text: '近 10 年阅读错题逻辑复盘', done: false },
        { id: 'ms_e3', text: '大小作文模板定制与限时默写', done: false },
      ],
    },
  ];
  const DEMO_TODOS = [
    { id: 't0', text: '2028 考研全年四阶段时间轴定稿', note: '基础–强化–真题–冲刺四段拆解完成', done: true, goalId: 'lg_ky28' },
    { id: 't1', text: '高数中值定理基础例题 15 题', note: '罗尔/拉格朗日辅助函数构造重点标红', done: false, goalId: 'lg_ky28' },
    { id: 't2', text: '考研英语一 2021 Text 1 精读', note: '整理长难句与 10 组同义替换', done: false, goalId: 'lg_eng28' },
    { id: 't3', text: '整理 2 所目标院校近 3 年报录比', note: '暑假前保持两档梯度择校', done: false, goalId: 'lg_ky28' },
  ];

  const DEF = {
    schemaVersion: 5,
    status: 'idle',            // idle | study | rest | away
    activity: 'read',          // read | write
    studyPose: 'auto',         // auto | read | write
    awayNote: '',              // 暂离贴牌留言（≤30字）
    viewMode: 'desk',          // desk | room
    seatIndex: 0,
    session: null,             // { start, closed, openStart, owner, corrections, discuss, segStart, curTaskId, curTaskTitle, taskMs: {} }
    lastTick: 0,
    pendingGapMs: 0,
    goal: isDemo() ? '高数中值定理基础例题 15 题' : '',
    longGoals: isDemo() ? DEMO_LONG_GOALS : [],
    todos: isDemo() ? DEMO_TODOS : [],
    activeTodoId: isDemo() ? 't1' : null,
    timer: { mode: 'up', targetMin: 60, segBase: 0, alerted: false },
    outfit: 'base', night: true, lowMotion: false, room: 'small',
    activeRoomId: 'perm_home',
    myRooms: null,
    materials: null,
    days: {},
    history: [],
    reviews: [],               // [{ id, at, start, end, ms, tasks:[{id,title,outcome}], noteCount, clipCount, sumCount, nextAnchor }]
    nextAnchor: null,          // { text, taskId, taskTitle, at }
    remind: {
      motionCompanion: false,  // 动作陪伴主开关（独立于坐姿监督）
      leaveSuggest: false,     // 离座建议（动作陪伴下默认关闭）
      posture: false,          // 坐姿提醒（自愿开启）
      focus: false,            // 已废弃（R07 取消学习区域监督，保留字段仅防旧代码报错）
      water: false,
      rest: false,
      waterMin: 45, restMin: 50, postureSec: 20, focusSec: 30,
      merge: true, gestureLink: true, drinkDetect: true,
      quietSession: false,     // 安静陪我（本次关闭主动提醒）
      waterBase: 0, restBase: 0, snooze: {}, waterOffDate: '', cooldownUntil: {},
      calib: null,
      waterLog: [],            // [{ id, d, t }]
    },
    remindLog: [],
    sound: { mode: 'music', track: 'lofi', playing: true, noise: 'rain', envVol: 0.5, voiceVol: 0.8, remindVol: 0.6, duck: true },
    ui: { bar: true, rail: true, members: true, friendsFolded: false, chat: true },
    dev: { motionPanel: false },
    privacy: { showStatus: 'buddies', invite: 'buddies', showGoal: false, showToday: false, rememberProgress: true },
    buddies: isDemo() ? null : {},
    deskNotes: null,
    questions: [],             // F2 按问题独立保存 [{ id, q, isDemo, at, collected, explored }]
    research: null,
    summaries: [],
    sumVer: 'card',
    minutes: [],
  };

  function deepMerge(a, b) {
    for (const k in b) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deepMerge(a[k], b[k]);
      else a[k] = b[k];
    }
    return a;
  }

  let S, lastRaw = null, saveFailed = false, needsDemoBoot = false;
  try {
    let raw = lastRaw = localStorage.getItem(KEY);
    if (!raw && isDemo()) needsDemoBoot = true;
    S = deepMerge(structuredClone(DEF), JSON.parse(raw || '{}'));
  } catch (e) {
    S = structuredClone(DEF);
    if (isDemo()) needsDemoBoot = true;
  }
  // 另一个窗口可能刚写入心跳或接管，普通界面设置沿用最新会话。
  const timerKeys = ['session', 'status', 'lastTick', 'beat', 'pendingGapMs', 'timer', 'goal', 'activeTodoId', 'awayNote'];
  function save() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw && raw !== lastRaw) {
        const latest = JSON.parse(raw), before = JSON.parse(lastRaw || '{}');
        for (const key of Object.keys(latest)) {
          if (JSON.stringify(latest[key]) === JSON.stringify(before[key])) continue;
          if (JSON.stringify(S[key]) === JSON.stringify(before[key]) ||
              (timerKeys.includes(key) && latest.session?.owner !== TAB)) S[key] = latest[key];
        }
      }
      const next = JSON.stringify(S);
      localStorage.setItem(KEY, next);
      lastRaw = next;
      saveFailed = false;
      return true;
    } catch (e) {
      saveFailed = true;
      window.UI?.toast('本机存档写入失败，请保留此页，释放浏览器存储空间后重试。', 6500);
      return false;
    }
  }
  const isValidCalib = (c) => Boolean(c && c.ref && typeof c.ref.span === 'number');

  function migrateCalib() {
    const c = S.remind?.calib;
    if (!c) return;
    if (isValidCalib(c)) {
      S.remind.calib = { mode: c.mode === 'paper' ? 'paper' : 'screen', at: c.at || Date.now(), ref: { ...c.ref } };
      return;
    }
    const cand = isValidCalib(c.posture) ? c.posture : isValidCalib(c.focus) ? c.focus : null;
    if (cand) S.remind.calib = { mode: cand.mode === 'paper' ? 'paper' : 'screen', at: cand.at || Date.now(), ref: { ...cand.ref } };
    else { S.remind.calib = null; S.remind.posture = false; }
  }

  function migrateSchema() {
    let dirty = false;
    if (!Array.isArray(S.todos)) { S.todos = isDemo() ? structuredClone(DEMO_TODOS) : []; dirty = true; }
    if (!Array.isArray(S.longGoals)) { S.longGoals = isDemo() ? structuredClone(DEMO_LONG_GOALS) : []; dirty = true; }
    if (!Array.isArray(S.reviews)) { S.reviews = []; dirty = true; }
    if (!Array.isArray(S.questions)) { S.questions = []; dirty = true; }
    if (!Array.isArray(S.summaries)) { S.summaries = []; dirty = true; }
    if (!Array.isArray(S.remindLog)) { S.remindLog = []; dirty = true; }
    if (!Array.isArray(S.minutes)) { S.minutes = []; dirty = true; }
    if (!S.dev || typeof S.dev !== 'object') { S.dev = { motionPanel: false }; dirty = true; }
    if (S.remind.focus) { S.remind.focus = false; dirty = true; } // R07 取消学习区域监督
    // 兼容水杯记录补 id
    if (Array.isArray(S.remind.waterLog)) {
      S.remind.waterLog.forEach((w, i) => { if (!w.id) { w.id = `w_${w.t || i}_${i}`; dirty = true; } });
    }
    if (isDemo() && !S.remind._demoWaterSeed && (!Array.isArray(S.remind.waterLog) || !S.remind.waterLog.filter((x) => x.d === today()).length)) {
      const now = Date.now(), d = today();
      S.remind.waterLog = [...(S.remind.waterLog || []),
        { id: 'w_demo_1', d, t: now - 135 * 60000 },
        { id: 'w_demo_2', d, t: now - 48 * 60000 },
      ];
      S.remind._demoWaterSeed = true;
      dirty = true;
    }
    if (S.sound && !S.sound._v9DefaultBgm) {
      S.sound.mode = 'music';
      S.sound.track = S.sound.track || 'lofi';
      S.sound.playing = true;
      S.sound._v9DefaultBgm = true;
      dirty = true;
    }
    migrateCalib();
    if ((S.schemaVersion || 0) < 4) { S.schemaVersion = 4; dirty = true; }
    if (dirty) save();
  }
  migrateSchema();

  /* ---------- 模式切换（演示模式 / 空白个人模式） ---------- */
  function setMode(nextMode) {
    const m = nextMode === 'blank' ? 'blank' : 'demo';
    if (!save()) return false;
    localStorage.setItem(MODE_KEY, m);
    location.reload();
  }

  /* ---------- 跨午夜自然日时长拆分 ---------- */
  function addSpanByDate(days, startTs, endTs) {
    if (!startTs || !endTs || endTs <= startTs) return;
    let cur = startTs;
    while (cur < endTs) {
      const d = new Date(cur);
      const nextMid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const sliceEnd = Math.min(endTs, nextMid);
      const k = dayKey(cur);
      days[k] = (days[k] || 0) + (sliceEnd - cur);
      cur = sliceEnd;
    }
  }

  /* ---------- 任务分段与计时 ---------- */
  function segments(s) {
    if (!s.spans) {
      // 旧版只保存累计值，按已知的最后计时边界还原已结算部分。
      const until = s.openStart || S.lastTick || s.start + s.closed;
      s.spans = s.closed > 0 ? [{ from: until - s.closed, to: until, task: null }] : [];
    }
    return s.spans;
  }
  function credit(s, from, to, task) {
    if (to <= from) return;
    const spans = segments(s), last = spans[spans.length - 1];
    if (last && last.to === from && last.task === task) last.to = to;
    else spans.push({ from, to, task });
    s.closed += to - from;
    s.taskMs ||= {};
    s.taskMs[task] = (s.taskMs[task] || 0) + to - from;
  }
  function closeSegment(s, until) {
    if (s.openStart) credit(s, s.openStart, until, s.curTaskTitle || S.goal || '自由学习');
    s.openStart = null;
  }
  function sessionDays(s, now) {
    const days = {};
    for (const span of segments(s)) addSpanByDate(days, span.from, span.to);
    if (s.openStart) addSpanByDate(days, s.openStart, now);
    return days;
  }
  function studied() {
    const s = S.session; if (!s) return 0;
    return s.closed + (s.openStart ? Date.now() - s.openStart : 0);
  }
  function dayTotal(key) {
    return (S.days[key] || 0) + (S.session ? sessionDays(S.session, Date.now())[key] || 0 : 0);
  }
  function todayTotal() { return dayTotal(today()); }
  function segmentStudied() { return Math.max(0, studied() - (S.timer.segBase || 0)); }
  function countdownRemaining() {
    const targetMs = Math.max(1, S.timer.targetMin || 60) * 60000;
    return Math.max(0, targetMs - segmentStudied());
  }
  function countdownProgress() {
    const targetMs = Math.max(1, S.timer.targetMin || 60) * 60000;
    return Math.min(1, segmentStudied() / targetMs);
  }

  /* 学习中切换当前任务：将已发生的时长保留在原任务下，后续计入新任务 */
  function switchTask(todoId, title) {
    if (!canControl()) return;
    const now = Date.now();
    const s = S.session;
    if (s && s.openStart) {
      closeSegment(s, now);
      s.openStart = now;
    }
    S.activeTodoId = todoId || null;
    S.goal = String(title || '').trim();
    if (s) {
      s.curTaskId = S.activeTodoId;
      s.curTaskTitle = S.goal || '自由学习';
    }
    save();
    window.EventBus?.emit('study:task', { todoId: S.activeTodoId, goal: S.goal });
  }

  function start(activity) {
    if (!canControl()) return;
    const now = Date.now();
    if (activity) S.activity = activity;
    S.awayNote = '';
    if (!S.session) {
      S.session = {
        start: now, closed: 0, openStart: null, owner: TAB, corrections: [], discuss: 0,
        curTaskId: S.activeTodoId, curTaskTitle: S.goal || '自由学习', taskMs: {}, spans: [], pendingGaps: [],
      };
      Object.assign(S.remind, { waterBase: 0, restBase: 0, snooze: {}, quietSession: false, mutedTypes: [] });
      S.timer.segBase = 0;
      S.timer.alerted = false;
    }
    if (!S.session.openStart) {
      S.session.openStart = now;
      S.session.curTaskId = S.activeTodoId;
      S.session.curTaskTitle = S.goal || '自由学习';
    }
    if (S.status !== 'study') {
      S.remind.restBase = studied();
      if (S.timer.alerted) { S.timer.segBase = studied(); S.timer.alerted = false; }
    }
    S.session.owner = TAB; S.status = 'study'; S.lastTick = now; save();
    window.EventBus?.emit('study:status', { status: S.status, awayNote: S.awayNote });
  }

  function setActivity(a) { S.activity = a; save(); }
  function setAwayNote(note) {
    if (!canControl()) return;
    S.awayNote = String(note || '').trim().slice(0, 30);
    save();
    window.EventBus?.emit('study:status', { status: S.status, awayNote: S.awayNote });
    return S.awayNote;
  }
  function pause(kind) {
    if (!canControl()) return;
    const now = Date.now(), s = S.session;
    if (s && s.openStart) {
      closeSegment(s, now);
    }
    S.status = kind; save();
    window.EventBus?.emit('study:status', { status: S.status, awayNote: S.awayNote });
  }

  /* 结束学习：按自然日拆分写入 S.days，返回本次事实回顾草稿供立即弹出收尾 */
  function end() {
    if (!canControl()) return;
    const now = Date.now(), s = S.session;
    if (!s) {
      S.status = 'idle'; S.awayNote = ''; save();
      window.EventBus?.emit('study:status', { status: S.status, awayNote: '' });
      return null;
    }
    if (s.openStart) {
      closeSegment(s, now);
    }
    const ms = s.closed, dayMs = sessionDays(s, now);
    let review = null;
    if (ms >= 0) {
      if (ms > 0) {
        // 跨午夜按自然日拆分统计
        for (const [day, amount] of Object.entries(dayMs)) S.days[day] = (S.days[day] || 0) + amount;
        S.history.unshift({ id: 'h' + now, start: s.start, end: now, ms, discuss: s.discuss || 0, corrected: (s.corrections || []).length > 0 });
        S.history = S.history.slice(0, 80);
      }
      const taskEntries = Object.entries(s.taskMs || {}).filter(([, t]) => t > 0);
      const tasks = taskEntries.length
        ? taskEntries.map(([title, t]) => ({ title, text: title, ms: t, state: '推进了一些' }))
        : (S.goal ? [{ title: S.goal, text: S.goal, ms, state: '推进了一些' }] : []);
      const waterCount = (S.remind.waterLog || []).filter((w) => (w.t || 0) >= s.start && (w.t || 0) <= now).length;
      review = {
        id: 'rev_' + now,
        at: now,
        start: s.start,
        end: now,
        ms,
        discuss: s.discuss || 0,
        waterCount,
        dayMs,
        tasks,
        reflection: '',
        nextAnchor: '',
        saved: false,
      };
      S.reviews.unshift(review);
      S.reviews = S.reviews.slice(0, 80);
    }
    S.pendingGapMs = 0;
    S.session = null; S.status = 'idle'; S.awayNote = ''; S.timer.segBase = 0; S.timer.alerted = false;
    S.remind.quietSession = false;
    save();
    window.EventBus?.emit('study:status', { status: S.status, awayNote: '' });
    return review;
  }

  function getNextAnchorText() {
    if (!S.nextAnchor) return '';
    return typeof S.nextAnchor === 'string' ? S.nextAnchor.trim() : String(S.nextAnchor.text || '').trim();
  }

  function consumeNextAnchor() {
    S.nextAnchor = null;
    save();
  }

  function updateReview(id, patch) {
    const r = S.reviews.find((x) => x.id === id);
    if (!r) return null;
    Object.assign(r, patch);
    if (patch.reflection !== undefined) {
      r.reflection = String(patch.reflection || '').trim().slice(0, 140);
    }
    if (patch.nextAnchor !== undefined) {
      const txt = String(patch.nextAnchor || '').trim().slice(0, 80);
      r.nextAnchor = txt;
      if (txt) {
        S.nextAnchor = { text: txt, taskId: S.activeTodoId, taskTitle: S.goal || r.tasks?.[0]?.text || r.tasks?.[0]?.title || '', at: Date.now() };
      }
    }
    return save() ? r : null;
  }

  function deleteReview(id) {
    const idx = S.reviews.findIndex((x) => x.id === id);
    if (idx < 0) return null;
    const [removed] = S.reviews.splice(idx, 1);
    // 同步扣除对应日期已计入的时长与 history
    if (removed.ms > 0) {
      const dayMs = removed.dayMs || {};
      const end = removed.end || removed.at;
      if (!removed.dayMs) addSpanByDate(dayMs, end - removed.ms, end);
      for (const [day, amount] of Object.entries(dayMs)) S.days[day] = Math.max(0, (S.days[day] || 0) - amount);
      const hIdx = S.history.findIndex((h) => h.end === end && h.start === removed.start && h.ms === removed.ms);
      if (hIdx >= 0) S.history.splice(hIdx, 1);
    }
    save();
    return removed;
  }

  function clearMemory() {
    S.nextAnchor = null;
    save();
  }

  function setTimer(opts) {
    if (!canControl()) return;
    Object.assign(S.timer, opts);
    if (opts.targetMin !== undefined || opts.resetSeg) {
      S.timer.segBase = studied();
      S.timer.alerted = false;
    }
    save();
  }

  function tick() {
    if (!S.session || !isOwner()) return null;
    const now = Date.now();
    const heartbeatDue = now - (S.beat || 0) > 5000;
    if (heartbeatDue && !canControl()) return null;
    const s = S.session;
    if (!s) return null;
    let gap = null;
    if (S.status === 'study' && s.openStart && S.lastTick && now - S.lastTick > GAP) {
      const from = Math.max(s.openStart, S.lastTick), to = now;
      closeSegment(s, from);
      s.openStart = now;
      gap = { from, to, ms: to - from, task: s.curTaskTitle || S.goal || '自由学习' };
      (s.pendingGaps ||= []).push(gap);
      S.pendingGapMs = (S.pendingGapMs || 0) + gap.ms;
    }
    S.lastTick = now;
    if (heartbeatDue) { S.beat = now; save(); }
    else if (gap) save();
    return s.pendingGaps?.[0] || null;
  }
  function resolveGap(gap, include) {
    const s = S.session;
    if (!s || !isOwner()) return;
    const i = s.pendingGaps?.findIndex((item) => item.from === gap.from && item.to === gap.to) ?? -1;
    if (i < 0) return;
    s.pendingGaps.splice(i, 1);
    if (include) credit(s, gap.from, gap.to, gap.task);
    S.pendingGapMs = Math.max(0, (S.pendingGapMs || 0) - gap.ms);
    s.corrections.push({ from: gap.from, to: gap.to, include, at: Date.now() });
    save();
  }
  function deductAway(ms, fromTs = null, toTs = null) {
    const s = S.session;
    const raw = Math.round(Number(ms) || 0);
    if (!s || !isOwner() || raw <= 0) return 0;
    const now = Date.now();
    if (s.openStart) {
      closeSegment(s, now);
      s.openStart = now;
    }
    const to = toTs ?? now, from = fromTs ?? (to - raw);
    let actual = 0;
    s.spans = segments(s).flatMap((span) => {
      const left = Math.max(from, span.from), right = Math.min(to, span.to, left + raw - actual);
      if (left >= right) return [span];
      const amount = right - left;
      actual += amount;
      const task = span.task || s.curTaskTitle;
      if (s.taskMs?.[task]) s.taskMs[task] = Math.max(0, s.taskMs[task] - amount);
      const keep = [];
      if (span.from < left) keep.push({ ...span, to: left });
      if (right < span.to) keep.push({ ...span, from: right });
      return keep;
    });
    if (!actual) return 0;
    s.closed -= actual;
    if ((S.remind.waterBase || 0) > s.closed) S.remind.waterBase = s.closed;
    if ((S.remind.restBase || 0) > s.closed) S.remind.restBase = s.closed;
    if ((S.timer.segBase || 0) > s.closed) S.timer.segBase = s.closed;
    s.corrections = s.corrections || [];
    s.corrections.push({
      from: fromTs || (now - actual),
      to: toTs || now,
      include: false,
      kind: 'away-deduct',
      ms: actual,
      at: now,
    });
    save();
    return actual;
  }
  function simulateGap(min) { if (S.status === 'study') { S.lastTick = Date.now() - min * 60000; } }

  const isOwner = () => !S.session || S.session.owner === TAB;
  function canControl() {
    // 操作前核对所有权，涵盖另一窗口的存储事件尚未送达的间隙。
    try { if (localStorage.getItem(KEY) !== lastRaw) reload(); } catch {}
    return isOwner();
  }
  function takeOver() {
    reload();
    if (!S.session) return false;
    S.session.owner = TAB;
    if (!save()) return false;
    tick();
    return true;
  }
  function reload() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw === lastRaw) return;
      const previous = JSON.parse(lastRaw || '{}');
      const fresh = JSON.parse(raw || '{}');
      lastRaw = raw;
      for (const k in fresh) {
        if (JSON.stringify(fresh[k]) !== JSON.stringify(previous[k])) S[k] = fresh[k];
      }
      migrateSchema();
    } catch (e) {}
  }

  /* ---------- 提醒、喝水防重复与撤销 ---------- */
  const hasSharedCalib = () => isValidCalib(S.remind.calib);
  function setSharedCalib(modeName, ref) {
    S.remind.calib = { mode: modeName === 'paper' ? 'paper' : 'screen', at: Date.now(), ref: { ...ref } };
    save();
  }
  const waterTodayList = () => (S.remind.waterLog || []).filter((x) => x.d === today());
  const waterTodayCount = () => waterTodayList().length;
  const isWaterOffToday = () => S.remind.waterOffDate === today();
  function restoreWaterToday() {
    const r = S.remind, t = studied();
    r.waterOffDate = '';
    delete r.snooze.water;
    if (t - (r.waterBase || 0) >= r.waterMin * 60000) r.waterBase = t;
    save();
  }
  function setRemindInterval(type, min) {
    const r = S.remind, t = studied();
    const def = type === 'water' ? 45 : 50;
    const v = Math.max(1, Math.min(240, Math.round(+min || def)));
    const minKey = type === 'water' ? 'waterMin' : 'restMin';
    const baseKey = type === 'water' ? 'waterBase' : 'restBase';
    r[minKey] = v;
    delete r.snooze[type];
    if (t - (r[baseKey] || 0) >= v * 60000) r[baseKey] = t;
    save();
    return v;
  }
  function setRemindSeconds(type, sec) {
    const r = S.remind;
    const v = Math.max(3, Math.min(300, Math.round(+sec || 20)));
    r.postureSec = v;
    save();
    return v;
  }
  function remainingMs(type) {
    const r = S.remind, t = studied();
    if (type === 'water') {
      const dueAt = Math.max((r.waterBase || 0) + r.waterMin * 60000, r.snooze.water || 0);
      return Math.max(0, dueAt - t);
    }
    if (S.status !== 'study') return r.restMin * 60000;
    const dueAt = Math.max((r.restBase || 0) + r.restMin * 60000, r.snooze.rest || 0);
    return Math.max(0, dueAt - t);
  }
  function waterDue(t) {
    const r = S.remind;
    return !!(r.water && !r.mutedTypes?.includes('water') && !r.quietSession && r.waterOffDate !== today() && t - (r.waterBase || 0) >= r.waterMin * 60000 && t >= (r.snooze.water || 0));
  }
  function restDue(t) {
    const r = S.remind;
    return !!(r.rest && !r.mutedTypes?.includes('rest') && !r.quietSession && t - (r.restBase || 0) >= r.restMin * 60000 && t >= (r.snooze.rest || 0));
  }
  function isReminderDue(type) {
    if (S.status !== 'study' || !isOwner()) return false;
    const t = studied();
    if (type === 'water') return waterDue(t);
    if (type === 'rest') return restDue(t);
    if (type === 'both') return waterDue(t) && restDue(t) && !!S.remind.merge;
    return false;
  }
  function dueReminder() {
    if (S.status !== 'study' || !isOwner()) return null;
    if (S.timer.mode === 'down' && !S.timer.alerted && countdownRemaining() <= 0) {
      S.timer.alerted = true; save();
      return 'goal';
    }
    const t = studied();
    const w = waterDue(t), z = restDue(t);
    if (w && z && S.remind.merge) return 'both';
    return w ? 'water' : z ? 'rest' : null;
  }
  function logWater(force = false) {
    const now = Date.now(), d = today();
    const list = (S.remind.waterLog || []).filter((x) => x.d === d);
    const last = list[list.length - 1];
    if (!force && last && now - (last.t || 0) < DRINK_DEDUP_MS) {
      return { ok: false, duplicate: true, last };
    }
    const item = { id: 'w_' + now + '_' + Math.random().toString(36).slice(2, 5), d, t: now };
    S.remind.waterLog = (S.remind.waterLog || []).concat(item);
    save();
    return { ok: true, duplicate: false, item };
  }
  function undoWater(id) {
    const list = S.remind.waterLog || [];
    const idx = id ? list.findIndex((x) => x.id === id) : list.length - 1;
    if (idx < 0) return null;
    const [removed] = list.splice(idx, 1);
    S.remind.waterLog = list;
    save();
    return removed;
  }
  function answer(type, act) {
    const r = S.remind, t = studied();
    if (act === 'session-off') {
      const types = type === 'both' ? ['water', 'rest'] : [type];
      r.mutedTypes = [...new Set([...(r.mutedTypes || []), ...types])];
    }
    const later = (k) => { r.snooze[k] = t + 10 * 60000; };
    if (type === 'goal') {
      if (act === 'continue') { S.timer.segBase = t; S.timer.alerted = false; }
      save(); return { ok: true };
    }
    let drinkRes = { ok: true };
    if (type === 'water' || type === 'both') {
      if (act === 'done') { r.waterBase = t; delete r.snooze.water; drinkRes = logWater(); }
      else if (act === 'later') later('water');
      else if (act === 'today') r.waterOffDate = today();
    }
    if (type === 'rest' || type === 'both') {
      if (act === 'skip') { r.restBase = t; delete r.snooze.rest; }
      else if (act === 'later') later('rest');
      else if (act === 'done' && type === 'both') later('rest');
    }
    if (type === 'posture') {
      r.cooldownUntil[type] = Date.now() + (act === 'later' ? 10 : 5) * 60000;
    }
    save();
    return drinkRes;
  }
  function ignored(type) {
    if (type === 'goal') return;
    if (type === 'water' || type === 'rest') S.remind.snooze[type] = studied() + 10 * 60000;
    else if (type === 'both') { S.remind.snooze.water = S.remind.snooze.rest = studied() + 10 * 60000; }
    else S.remind.cooldownUntil[type] = Date.now() + 10 * 60000;
    save();
  }
  const cooling = (type) => (S.remind.cooldownUntil[type] || 0) > Date.now();
  function addDiscuss(ms) { if (S.session) { S.session.discuss = (S.session.discuss || 0) + ms; save(); } }

  const priorModel = S.aiConfig;
  if (!priorModel || typeof priorModel !== 'object' || (!priorModel.apiKey && priorModel.provider === 'openai'
      && priorModel.baseUrl === 'https://api.deepseek.com/v1' && priorModel.model === 'deepseek-chat')) {
    S.aiConfig = { provider: 'server' };
  }
  if (!S.buddyMeta || typeof S.buddyMeta !== 'object') {
    S.buddyMeta = {};
  }

  /* 构建 M1–M9 全模块「2028 考研复习规划」多日连贯体验数据集 */
  function populateShowcaseState(target) {
    const now = Date.now();
    const DAY = 86400000;
    const baseDate = new Date(now);
    const atDayHour = (daysAgo, h, m = 0) => new Date(
      baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - daysAgo, h, m, 0, 0
    ).getTime();
    const d0 = today();
    const dayAgo = (n) => dayKey(atDayHour(n, 12, 0));

    target.goal = '高数中值定理基础例题 15 题';
    target.longGoals = structuredClone(DEMO_LONG_GOALS);
    target.todos = structuredClone(DEMO_TODOS);
    target.activeTodoId = 't1';

    // M2 学习日历：近 14 天多档热力格（<1h / 1-2h / >2h）+ 连续专注 10 天
    target.days = {
      [dayAgo(13)]: 85 * 60000,
      [dayAgo(12)]: 140 * 60000,
      [dayAgo(11)]: 48 * 60000,
      [dayAgo(9)]:  72 * 60000,
      [dayAgo(8)]:  128 * 60000,
      [dayAgo(7)]:  150 * 60000,
      [dayAgo(6)]:  52 * 60000,
      [dayAgo(5)]:  96 * 60000,
      [dayAgo(4)]:  142 * 60000,
      [dayAgo(3)]:  112 * 60000,
      [dayAgo(2)]:  158 * 60000,
      [dayAgo(1)]:  132 * 60000,
      [d0]:         115 * 60000,
    };

    // 6:00–24:00 专注时段分布（覆盖今日及近 6 天，点任意一天都能看到清晰时间轴）
    target.history = [
      // 今日 2 段（共 115m）
      { start: atDayHour(0, 9, 5),  end: atDayHour(0, 10, 5),  ms: 60 * 60000, goal: '2028 考研全年四阶段时间轴定稿', d: d0 },
      { start: atDayHour(0, 14, 15), end: atDayHour(0, 15, 10), ms: 55 * 60000, goal: '高数中值定理基础例题 15 题', d: d0 },
      // 昨天 3 段（共 132m）
      { start: atDayHour(1, 9, 10),  end: atDayHour(1, 10, 2),  ms: 52 * 60000, goal: '高数极限与连续错题二刷', d: dayAgo(1) },
      { start: atDayHour(1, 14, 30), end: atDayHour(1, 15, 15), ms: 45 * 60000, goal: '考研英语一 2020 Text 2 精读', d: dayAgo(1) },
      { start: atDayHour(1, 20, 15), end: atDayHour(1, 20, 50), ms: 35 * 60000, goal: '目标院校专业课参考书对照', d: dayAgo(1) },
      // 2 天前（158m）
      { start: atDayHour(2, 8, 50),  end: atDayHour(2, 10, 5),  ms: 75 * 60000, goal: '线代矩阵秩与初等变换专题', d: dayAgo(2) },
      { start: atDayHour(2, 15, 0),  end: atDayHour(2, 16, 23), ms: 83 * 60000, goal: '2028 考研择校梯度调研', d: dayAgo(2) },
      // 3 天前（112m）
      { start: atDayHour(3, 9, 20),  end: atDayHour(3, 10, 22), ms: 62 * 60000, goal: '英语核心词 Unit 4–5 + 长难句', d: dayAgo(3) },
      { start: atDayHour(3, 19, 40), end: atDayHour(3, 20, 30), ms: 50 * 60000, goal: '高数导数与微分基础题 20 题', d: dayAgo(3) },
      // 4 天前（142m）
      { start: atDayHour(4, 9, 0),   end: atDayHour(4, 10, 12), ms: 72 * 60000, goal: '高数不定积分换元法梳理', d: dayAgo(4) },
      { start: atDayHour(4, 14, 40), end: atDayHour(4, 15, 50), ms: 70 * 60000, goal: '英语阅读同义替换高频整理', d: dayAgo(4) },
      // 5 天前（96m）
      { start: atDayHour(5, 10, 0),  end: atDayHour(5, 10, 50), ms: 50 * 60000, goal: '408 操作系统进程调度梳理', d: dayAgo(5) },
      { start: atDayHour(5, 20, 10), end: atDayHour(5, 20, 56), ms: 46 * 60000, goal: '每日英语核心词与错题复盘', d: dayAgo(5) },
    ];

    // M3 喝水与坐姿身体照顾记录（跨多日，日历身体照顾卡片不再空或未开启）
    target.remind.water = true;
    target.remind.rest = true;
    target.remind._demoWaterSeed = true;
    target.remind.waterLog = [
      { id: 'wd_d3_1', d: dayAgo(3), t: atDayHour(3, 9, 45) },
      { id: 'wd_d3_2', d: dayAgo(3), t: atDayHour(3, 15, 10) },
      { id: 'wd_d3_3', d: dayAgo(3), t: atDayHour(3, 20, 5) },
      { id: 'wd_d2_1', d: dayAgo(2), t: atDayHour(2, 9, 20) },
      { id: 'wd_d2_2', d: dayAgo(2), t: atDayHour(2, 11, 5) },
      { id: 'wd_d2_3', d: dayAgo(2), t: atDayHour(2, 15, 30) },
      { id: 'wd_d2_4', d: dayAgo(2), t: atDayHour(2, 19, 50) },
      { id: 'wd_d1_1', d: dayAgo(1), t: atDayHour(1, 9, 30) },
      { id: 'wd_d1_2', d: dayAgo(1), t: atDayHour(1, 11, 0) },
      { id: 'wd_d1_3', d: dayAgo(1), t: atDayHour(1, 14, 45) },
      { id: 'wd_d1_4', d: dayAgo(1), t: atDayHour(1, 16, 40) },
      { id: 'wd_d1_5', d: dayAgo(1), t: atDayHour(1, 20, 30) },
      { id: 'wd_0_1',  d: d0,        t: atDayHour(0, 9, 25) },
      { id: 'wd_0_2',  d: d0,        t: atDayHour(0, 10, 40) },
      { id: 'wd_0_3',  d: d0,        t: atDayHour(0, 14, 35) },
      { id: 'wd_0_4',  d: d0,        t: atDayHour(0, 16, 5) },
    ];
    target.remindLog = [
      { id: 'rl_d2_1', d: dayAgo(2), t: atDayHour(2, 9, 50),  type: 'posture', act: 'fine' },
      { id: 'rl_d2_2', d: dayAgo(2), t: atDayHour(2, 15, 45), type: 'posture', act: 'fine' },
      { id: 'rl_d1_1', d: dayAgo(1), t: atDayHour(1, 9, 55),  type: 'posture', act: 'fine' },
      { id: 'rl_d1_2', d: dayAgo(1), t: atDayHour(1, 15, 5),  type: 'posture', act: 'ok' },
      { id: 'rl_d1_3', d: dayAgo(1), t: atDayHour(1, 20, 35), type: 'posture', act: 'fine' },
      { id: 'rl_0_1',  d: d0,        t: atDayHour(0, 9, 45),  type: 'posture', act: 'fine' },
      { id: 'rl_0_2',  d: d0,        t: atDayHour(0, 14, 50), type: 'posture', act: 'fine' },
    ];

    // 多日本趟回顾（点日历上的今天、昨天、前天都能看到回顾）
    target.reviews = [
      {
        id: 'rev_ky0', at: atDayHour(0, 15, 12), start: atDayHour(0, 14, 15), end: atDayHour(0, 15, 10), ms: 55 * 60000,
        tasks: [{ id: 't1', title: '高数中值定理基础例题 15 题', ms: 55 * 60000, outcome: 'half' }],
        reflection: '罗尔定理辅助函数构造思路顺了很多，剩下 5 道综合题今晚收尾。',
        nextAnchor: '接着做高数中值定理第 11–15 题', waterCount: 4, noteCount: 2, sumCount: 1,
      },
      {
        id: 'rev_ky1', at: atDayHour(1, 20, 52), start: atDayHour(1, 14, 30), end: atDayHour(1, 15, 15), ms: 45 * 60000,
        tasks: [{ id: 't_y1', title: '考研英语一 2020 Text 2 精读', ms: 45 * 60000, outcome: 'done' }],
        reflection: '主旨题错在过度推断，后面严格回原文定位首尾句。',
        nextAnchor: '明天开始 2021 Text 1 精读', waterCount: 5, noteCount: 1, sumCount: 1,
      },
      {
        id: 'rev_ky2', at: atDayHour(2, 16, 25), start: atDayHour(2, 15, 0), end: atDayHour(2, 16, 23), ms: 83 * 60000,
        tasks: [{ id: 't_y2', title: '2028 考研择校梯度调研', ms: 83 * 60000, outcome: 'done' }],
        reflection: '先锁定两档梯度院校（冲刺+稳妥），7 月结合数学强化成绩再最终拍板。',
        nextAnchor: '汇总两所院校近 3 年复试线', waterCount: 4, noteCount: 1, sumCount: 0,
      },
    ];

    // M4 书桌便利贴 + 好友纸条 + 房间留言板 & M7 个人笔记/摘录/收藏
    target.deskNotes = {
      clips: [
        {
          id: 'clip_ky1', kind: 'clip', from: 'me', cite: 1, origin: '看山直答',
          title: '2028 考研四阶段复习时间轴',
          text: '建议把全年分成基础（现在–6月）、强化（7–9月）、真题（10–11月）、冲刺（12月）四段。前期每天保持数学与英语稳定推进，暑假前把专业课参考书过完一轮框架。',
          source: '上岸学长阿禾', q: '2028 考研怎么规划全年复习节奏？',
          note: '自己暑假前务必先把高数与线代基础题全刷完。', at: atDayHour(0, 10, 12),
        },
        {
          id: 'clip_ky2', kind: 'clip', from: 'me', cite: 2, origin: '破冰冰原',
          title: '数学切忌只听网课不刷题',
          text: '前期最大的坑是二倍速把基础班全部刷完却一道题不动手，建议每听完一节立刻配套 15 道基础题，周末复盘错题。',
          source: '数一 138 复盘帖', q: '2028 考研怎么规划全年复习节奏？',
          note: '已纳入今日高数中值定理打卡节奏。', at: atDayHour(2, 15, 40),
        },
      ],
      studyNotes: [
        {
          id: 'sn_ky1', kind: 'study', from: 'me', goalTag: '2028 考研一战上岸规划',
          text: '### 2028 考研起步 3 条铁律\n\n1. **数学先做题再补网课**：不要把时间耗在二倍速刷完所有基础班视频上。\n2. **英语单词每天 40 分钟不断档**：真题阅读从早年精读起，积累同义替换。\n3. **择校留出两档备选**：7 月结合强化进度再最终定稿，避免前期陷入焦虑。',
          at: atDayHour(0, 10, 28),
        },
        {
          id: 'sn_ky2', kind: 'study', from: 'me', goalTag: '高数中值定理基础例题 15 题',
          text: '### 中值定理辅助函数 4 步构造法\n\n- 出现 $f\'(\\xi) + k f(\\xi) = 0$ → 直接乘积分因子 $e^{kx}$\n- 出现 $f\'(\\xi)g(\\xi) + f(\\xi)g\'(\\xi)$ → 反向合为 $[f(x)g(x)]\'$\n- 含双中值 $\\xi, \\eta$ 时优先拆区间，分别用拉格朗日与柯西定理。',
          at: atDayHour(1, 10, 15),
        },
        {
          id: 'sn_ky3', kind: 'study', from: 'me', goalTag: '考研英语一 75+ 精读突破',
          text: '### 英语一阅读高频同义替换（2020 Text 2）\n\n- `address the issue` = `tackle / resolve the problem`\n- `undermine` = `weaken / erode`\n- **避坑**：选项里出现绝对化词（only / exclusively）先回原文核对限定范围。',
          at: atDayHour(3, 10, 20),
        },
      ],
      boardNotes: [
        {
          id: 'bn_ky1', kind: 'board', from: 'lin', color: 'yellow', source: '来自 小林 的便签',
          text: '高数错题本按「题型+卡壳一步」记录，比抄整道题省一半时间！',
          at: atDayHour(1, 15, 30),
        },
      ],
      myDesk: [
        {
          id: 'dm_lin1', kind: 'social', from: 'lin', color: 'pink',
          text: '我刚把中值定理 15 道经典题整理完了，你休息时随时来讨论间一起对节奏～',
          at: now - 14 * 60000, unread: true, pinned: false, liked: false,
          comments: [
            { id: 'cm_dm1', from: 'zhou', text: '小林整理的题单超顺手，晚上一起冲！', at: now - 8 * 60000 },
          ],
        },
        {
          id: 'dm_me1', kind: 'self', from: 'me', color: 'yellow',
          text: '本周目标：定下 2 所目标院校近 3 年复试线，高数基础题每天稳推 15 道',
          at: now - 90 * 60000, unread: false, pinned: true, liked: false, comments: [],
        },
        {
          id: 'dm_me2', kind: 'self', from: 'me', color: 'blue',
          text: '英语核心词每日 40 分钟不断档 · 2028 考研稳扎稳打！',
          at: now - 180 * 60000, unread: false, pinned: true, liked: true, comments: [],
        },
      ],
      friendDesks: {
        lin: [
          { id: 'fl_ky1', kind: 'self', from: 'lin', color: 'yellow', text: '2028 数一基础一轮推进中，欢迎串门打卡～', at: now - 80 * 60000, pinned: true, liked: true },
          { id: 'fl_ky2', kind: 'social', from: 'me', color: 'mint', text: '小林冲鸭！晚上讨论间一起复盘中值定理', at: now - 35 * 60000, pinned: false, liked: false },
        ],
        zhou: [
          { id: 'fz_ky1', kind: 'self', from: 'zhou', color: 'blue', text: '考研英语一阅读精读第 11 天，不在座位就是去倒水了', at: now - 55 * 60000, pinned: true, liked: false },
        ],
        qing: [
          { id: 'fq_ky1', kind: 'self', from: 'qing', color: 'mint', text: '408 数据结构二刷中，路过的考研搭子留个言！', at: now - 50 * 60000, pinned: true, liked: false },
        ],
        chen: [
          { id: 'fc_ky1', kind: 'self', from: 'chen', color: 'yellow', text: '马原逻辑框架梳理完毕，欢迎来交流', at: now - 120 * 60000, pinned: true, liked: false },
        ],
      },
      roomBoards: {
        perm_home: [
          {
            id: 'ph_ky1', from: 'lin', color: 'mint', cat: 'checkin',
            text: '@我 今晚目标：高数中值定理 15 题 + 英语单词 40 分钟，一起稳住！',
            mentions: ['me'], unreadMention: true, at: now - 32 * 60000, likes: 3, liked: false,
            comments: [
              { id: 'cm_phk1', from: 'zhou', text: '收到！我把英语一 2021 Text 1 拆完就来讨论间对进度～', at: now - 18 * 60000 },
            ],
          },
          { id: 'ph_ky2', from: 'zhou', color: 'pink', cat: 'checkin', text: '休息中喝了杯温水，大家刷数学刷久了记得抬头活动颈椎 ☕', at: now - 58 * 60000, likes: 2, liked: false },
          { id: 'ph_ky3', from: 'me', color: 'yellow', cat: 'checkin', text: '2028 考研全年规划已定稿：基础–强化–真题–冲刺四步走，和搭子们一起上岸！', at: now - 2 * DAY, likes: 5, liked: true },
        ],
        pub_kaoyan: [
          {
            id: 'pk1', from: 'lin', color: 'blue', cat: 'help',
            text: '@我 晚上 9 点在讨论间一起复盘 2028 考研数学与英语起步分工，有搭子一起吗？',
            mentions: ['me'], unreadMention: true, at: now - 12 * 60000, likes: 4, liked: false,
            comments: [
              { id: 'cm_pk1', from: 'zhou', text: '算我一个！我把真题同义替换表也带进去～', at: now - 7 * 60000 },
            ],
          },
          { id: 'pk2', from: 'qing', color: 'yellow', cat: 'checkin', text: '408 二叉树遍历手写代码打卡第 7 天，稳步推进中！', at: now - 40 * 60000, likes: 3, liked: false },
        ],
      },
    };

    // M7 知识小结（跨 2 日）
    target.summaries = [
      {
        id: 'sum_ky1', at: atDayHour(0, 10, 42), status: 'confirmed',
        title: '2028 考研怎么规划全年复习节奏？',
        goal: '2028 考研一战上岸规划',
        core: [
          { t: '全年按基础、强化、真题、冲刺四阶段推进，避免战线拉长后劲不足。' },
          { t: '数学切忌只听课不做题，英语单词与阅读精读保持每日不断档。' },
          { t: '择校先按数学与专业课难度定两档梯度，暑假强化后再敲定最终目标。' },
        ],
        bergs: [
          { id: 'demo_ky_stage', name: '全年四阶段节奏', broken: true },
          { id: 'demo_ky_math', name: '数学英语起步', broken: true },
          { id: 'demo_ky_school', name: '动态梯度择校', broken: false },
          { id: 'demo_ky_pitfall', name: '资料与心态避坑', broken: false },
        ],
        sources: [{ n: 1, short: '2028 考研四阶段复习时间轴', title: '2028 考研四阶段复习时间轴' }],
        todos: [
          { text: '确定 2 所目标院校与近 3 年报录比', done: false },
          { text: '制定本周高数与英语每日固定作息表', done: true },
        ],
      },
      {
        id: 'sum_ky2', at: atDayHour(2, 16, 15), status: 'confirmed',
        title: '2028 考研择校如何避免信息差？',
        goal: '2028 考研一战上岸规划',
        core: [
          { t: '以近 3 年统考实际录取最低分与中位数为准，不要只看国家线或复试线。' },
          { t: '优先对比目标院校专业课参考书体量与压分情况，暑假强化后最终拍板。' },
        ],
        bergs: [],
        sources: [{ n: 3, short: '考研择校梯度与信息差排查', title: '考研择校梯度与信息差排查' }],
        todos: [],
      },
    ];

    // M7 精简 4 块讨论桌 AI 纪要（跨 2 日）
    target.minutes = [
      {
        id: 'm_ky1', version: 1, topic: '2028 考研数学与英语起步分工', at: atDayHour(0, 14, 5), to: atDayHour(0, 14, 32),
        owner: '我', participants: ['我', '小林', '小周'], status: 'confirmed', sourceEngine: '看山整理',
        gaps: [], edited: {}, removed: [],
        items: {
          recap: [{ text: '围绕 2028 考研基础阶段复习节奏对齐了数学刷题与英语单词方案。', src: ['S1'] }],
          conclusions: [
            { text: '数学基础阶段每听完 1 节立即配 15 道基础题，周末集中复盘错题本。', src: ['S2'] },
            { text: '英语每天固定 40 分钟核心词，3 月起每周精读 2 篇早年真题阅读。', src: ['S3'] },
          ],
          disputes: [{ text: '是否要在 4 月提前开启专业课背诵，需根据目标院校参考书体量再确认。', src: ['S4'], flag: '待确认' }],
          todos: [
            { text: '整理目标院校近 3 年数学与专业课真题目录', src: ['S4'], ownerName: '我', due: '本周五' },
            { text: '建一份共享高数错题复盘表', src: ['S2'], ownerName: '小林', due: '本周日' },
          ],
        },
        segs: [
          { id: 'S1', who: 'me', name: '我', at: atDayHour(0, 14, 7), text: '大家一起对一下 2028 考研基础阶段的时间分配，免得前期光看课没产出。' },
          { id: 'S2', who: 'lin', name: '小林', at: atDayHour(0, 14, 14), text: '数学一定每听完一节马上做 15 道基础题，周末把错题重做一遍效果最好。' },
          { id: 'S3', who: 'zhou', name: '小周', at: atDayHour(0, 14, 21), text: '英语每天 40 分钟背词别断，下个月开始每周精读 2 篇早年真题阅读就行。' },
          { id: 'S4', who: 'me', name: '我', at: atDayHour(0, 14, 28), text: '专业课什么时候开始背要看目标院校参考书厚度，我周五前先把近三年真题目录整理出来。' },
        ],
      },
      {
        id: 'm_ky2', version: 1, topic: '高数错题复盘与英语长难句拆解', at: atDayHour(1, 20, 48), to: atDayHour(1, 21, 10),
        owner: '小林', participants: ['小林', '我', '小周'], status: 'confirmed', sourceEngine: '看山整理',
        gaps: [], edited: {}, removed: [],
        items: {
          recap: [{ text: '复盘了本周高数极限题常见卡点与英语主旨题定位方法。', src: ['S1'] }],
          conclusions: [
            { text: '高数错题只记录「卡壳一步与突破口」，周末用白纸盲推验证。', src: ['S1'] },
          ],
          disputes: [],
          todos: [
            { text: '整理中值定理 4 类辅助函数模板发到房聊', src: ['S2'], ownerName: '我', due: '明晚' },
          ],
        },
        segs: [
          { id: 'S1', who: 'lin', name: '小林', at: atDayHour(1, 20, 52), text: '高数错题别抄全题干，只写卡壳那一步和突破口，周末拿白纸盲推一遍最扎实。' },
          { id: 'S2', who: 'me', name: '我', at: atDayHour(1, 21, 2), text: '太实用了！我明天把中值定理 4 类辅助函数模板整理出来发大家。' },
        ],
      },
    ];

    // M5 社交：搭子、密聊、房聊
    target.buddies = { lin: 'friend', zhou: 'friend', chen: 'friend', qing: 'request' };
    target.buddyDMs = {
      lin: [
        { id: 'dm0', who: 'me',  text: '小林，你高数基础班刷完一节大概配多少道题呀？', at: now - 34 * 60000, unread: false },
        { id: 'dm1', who: 'lin', text: '我每节固定配 15 道基础题，错题周末集中重做，效率比只刷课高很多！休息时一起进讨论间对一下 2028 考研进度？', at: now - 9 * 60000, unread: true },
      ],
      zhou: [
        { id: 'dm2', who: 'zhou', text: '我把 2021 英语一 Text 1 的同义替换整理好了，今晚九点一起复盘不？', at: now - 42 * 60000, unread: false },
        { id: 'dm3', who: 'me',   text: '太棒了！我先把今天的高数中值定理刷完就找你对答案。', at: now - 28 * 60000, unread: false },
      ],
      chen: [
        { id: 'dm4', who: 'chen', text: '目标院校近三年报录比整理完发我一份，咱俩对照下专业课大纲。', at: now - 115 * 60000, unread: false },
      ],
    };
    target.roomChats = {
      perm_home: [
        { id: 'rc1', who: 'lin',  name: '小林', text: '2028 考研搭子们晚上好！我先冲 15 道高数中值定理基础题～', at: now - 22 * 60000 },
        { id: 'rc2', who: 'zhou', name: '小周', text: '跟上！我先把 2021 英语一阅读精读拆完，休息时一起进讨论间对节奏', at: now - 12 * 60000 },
        { id: 'rc3', who: 'me',   name: '我',   text: '好的，我刚把全年四阶段规划整理进看山手账了，待会同步给你们', at: now - 5 * 60000 },
      ],
    };

    // M6 看山智学：预置 2028 考研探索记录（4 座冰山：2 座已破冰金光、2 座待破冰）
    target.research = {
      q: '2028 考研怎么规划全年复习节奏？',
      isDemo: true,
      asked: true,
      open: 0,
      searches: 1,
      collected: [1, 2],
      explored: ['全年四阶段节奏', '数学英语起步'],
      cited: {},
      liveContext: '',
    };
    target.questions = [
      { id: 'q_ky28', q: '2028 考研怎么规划全年复习节奏？', isDemo: true, at: atDayHour(0, 10, 5), collected: [1, 2], explored: ['全年四阶段节奏', '数学英语起步'], result: null },
    ];
    target.iceProgress = {
      '2028 考研怎么规划全年复习节奏？': {
        demo_ky_stage: { broken: true, deepDone: true, depth: 3, at: atDayHour(0, 10, 20) },
        demo_ky_math:  { broken: true, deepDone: true, depth: 3, at: atDayHour(0, 10, 35) },
      },
    };
  }

  if (needsDemoBoot) {
    populateShowcaseState(S);
    save();
  }

  /* 一键加载「2028 考研复习规划」全模块连贯体验样本 */
  function loadDemoPack() {
    // 重载后由初始化逻辑读取独立示例存档，避免覆盖当前个人记录。
    if (mode !== 'demo') return setMode('demo');
    try { localStorage.setItem(MODE_KEY, 'demo'); } catch (e) {}
    populateShowcaseState(S);
    save();
    window.Room?.syncShowcaseState?.(true);
    window.DeskNotes?.syncDesk?.();
    window.App?.syncLaptopGoal?.();
    window.App?.renderBar?.();
    window.Report?.refresh?.();
    window.IceMap?.paintBook?.();
  }

  /* 一键恢复纯净空白个人自习室 */
  function clearAllToBlank() {
    // 从示例回个人空间时，恢复个人存档；不得清空它。
    if (mode !== 'blank') return setMode('blank');
    try { localStorage.setItem(MODE_KEY, 'blank'); } catch (e) {}
    S.goal = '';
    S.longGoals = [];
    S.todos = [];
    S.activeTodoId = null;
    S.days = {};
    S.history = [];
    S.reviews = [];
    S.nextAnchor = null;
    S.remind.waterLog = [];
    S.remindLog = [];
    S.deskNotes = { clips: [], studyNotes: [], boardNotes: [], myDesk: [], friendDesks: {}, roomBoards: {} };
    S.summaries = [];
    S.minutes = [];
    S.questions = [];
    S.research = null;
    S.iceProgress = {};
    S.buddies = {};
    S.buddyDMs = {};
    S.roomChats = {};
    save();
    window.Room?.syncShowcaseState?.(false);
    window.DeskNotes?.syncDesk?.();
    window.App?.syncLaptopGoal?.();
    window.App?.renderBar?.();
    window.Report?.refresh?.();
    window.IceMap?.paintBook?.();
  }

  return {
    S, save, saveFailed: () => saveFailed, getMode: () => mode, isDemo, setMode, dayKey, today, KEY, TAB,
    loadDemoPack, clearAllToBlank,
    studied, todayTotal, dayTotal, segmentStudied, countdownRemaining, countdownProgress,
    switchTask, start, setActivity, setAwayNote, pause, end, updateReview, deleteReview, clearMemory,
    getNextAnchorText, consumeNextAnchor,
    setTimer, tick, resolveGap, deductAway, simulateGap, isOwner, takeOver, reload,
    hasSharedCalib, setSharedCalib, waterTodayList, waterTodayCount, isWaterOffToday, restoreWaterToday, logWater, undoWater,
    setRemindInterval, setRemindSeconds, remainingMs, isReminderDue,
    dueReminder, answer, ignored, cooling, logWater, undoWater, addDiscuss,
  };
})();
