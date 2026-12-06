/* 模块职责彻底拆清：
 * 1. 「笔记」右侧三标签抽屉（摘录笔记 / AI 纪要 / 学习报告）—— 纯个人学习笔记与检索/冰原完整摘录，绝不混入好友便签或房间留言板
 * 2. 「桌面便利贴」与「房间留言板」—— 独立空间互动功能，只通过场景实体热区（书桌角便利贴 #deskNotesHit / 全景实体留言板 #roomBoardHit）触发
 */
window.DeskNotes = (function () {
  const { $, $$, esc, icon, face, clock, date, toast, modal, register, openPanel, renderPanel, current, stopKeys } = UI;

  const COLORS = [
    ['yellow', '暖黄', '#f5de96'],
    ['blue',   '冰蓝', '#cde1ee'],
    ['mint',   '薄荷', '#cde4cc'],
    ['pink',   '樱粉', '#f0cfd8'],
  ];
  const QUICK_VISIT = ['加油呀～', '路过看看你', '记得喝口水歇会儿', '休息时喊我一起聊！'];
  const QUICK_BOARD_PUBLIC = ['今天也要稳稳专注！', '刚学完一节，歇会儿喝口水', '来这里自习打卡～', '大家一起加油！'];
  const QUICK_BOARD_PERM = ['今天也要稳稳专注！', '来固定房打卡啦～', '刚学完一节，歇会儿喝口水', '大家一起加油！'];
  const DAY = 86400000;

  let activeTab = 'notes'; // notes | summary
  let noteFilter = 'all';  // all | clip | study | board
  let attachGoalTag = true;
  let expandedClipId = null;
  let editingStudyId = null;
  let editingAnnotId = null;
  let focusItemId = null;

  function dayKeyOf(ts) {
    const d = new Date(ts || Date.now());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function seedData() {
    const now = Date.now();
    return {
      /* 个人学习笔记（进入「笔记 → 摘录笔记」） */
      studyNotes: [
        { id: 'sn1', kind: 'study', from: 'me', text: '先把输入标准化和学习率三档对照分开跑，不要同时改两个变量。', at: now - 75 * 60000 },
      ],
      clips: [],
      /* 独立空间便利贴 & 串门纸条（只通过书桌实体便利贴入口查看） */
      myDesk: [
        { id: 'm1', kind: 'social', from: 'lin',  color: 'yellow', text: '我刚看懂特征值的几何意义了，你休息时随时来找我聊两句～', at: now - 14 * 60000, unread: true,  pinned: false, liked: false, comments: [
          { id: 'cm_m1', from: 'zhou', text: '小林讲特征值真的通透，待会休息我也蹭听一下哈哈', at: now - 8 * 60000 },
        ] },
        { id: 'm2', kind: 'social', from: 'zhou', color: 'blue',   text: '去拿外卖啦，大概 10 分钟回，一起加油！', at: now - 38 * 60000, unread: false, pinned: false, liked: true, comments: [] },
        { id: 'm3', kind: 'self',   from: 'me',   color: 'mint',   text: '欢迎来我书桌串门～今天目标搞定线代笔记！', at: now - 95 * 60000, unread: false, pinned: true,  liked: false, comments: [] },
      ],
      friendDesks: {
        lin: [
          { id: 'fl1', kind: 'self',   from: 'lin',  color: 'yellow', text: '今天刷完特征值分解，欢迎串门留纸条～', at: now - 90 * 60000, pinned: true,  liked: true },
          { id: 'fl2', kind: 'social', from: 'zhou', color: 'pink',   text: '小林学霸冲呀！晚点一起吃宵夜', at: now - 42 * 60000, pinned: false, liked: false },
        ],
        zhou: [
          { id: 'fz1', kind: 'self',   from: 'zhou', color: 'blue',   text: '六级阅读冲刺中，不在座位就是去拿外卖了', at: now - 60 * 60000, pinned: true,  liked: false },
          { id: 'fz2', kind: 'social', from: 'lin',  color: 'mint',   text: '外卖到了记得趁热吃～', at: now - 20 * 60000, pinned: false, liked: false },
        ],
        qing: [
          { id: 'fq1', kind: 'self',   from: 'qing', color: 'mint',   text: 'Pandas 清洗数据中，路过的朋友请给我加加油', at: now - 55 * 60000, pinned: true,  liked: false },
        ],
        chen: [
          { id: 'fc1', kind: 'self',   from: 'chen', color: 'yellow', text: '动态规划状态转移方程太上头了', at: now - 120 * 60000, pinned: true,  liked: false },
        ],
      },
      /* 独立全景房间实体留言板（只通过全景留言板入口查看） */
      roomBoards: {
        perm_home: [
          { id: 'ph1', from: 'lin',  color: 'mint',   cat: 'checkin', text: '@我 今晚目标：搞定机器学习第三章 + 线性代数笔记，一起冲！', mentions: ['me'], unreadMention: true, at: now - 45 * 60000, likes: 2, liked: false, comments: [
            { id: 'cm_ph1', from: 'zhou', text: '收到！我晚点把第三章推导笔记也贴上来～', at: now - 32 * 60000 },
          ] },
          { id: 'ph2', from: 'zhou', color: 'pink',   cat: 'checkin', text: '休息中喝了杯热可可，大家学累了记得活动下肩膀 ☕', at: now - 25 * 60000, likes: 1, liked: false },
          { id: 'ph3', from: 'me',   color: 'yellow', cat: 'checkin', text: '欢迎常来这间固定小屋自习，大家一起把每段冲刺记录下来～', at: now - 3 * DAY, likes: 3, liked: false },
          { id: 'ph4', from: 'lin',  color: 'blue',   cat: 'checkin', text: '期中周打卡第 6 天！熬过微积分就是胜利！', at: now - 24 * DAY, periodTag: '期中复习周', likes: 4, liked: true },
          { id: 'ph5', from: 'zhou', color: 'yellow', cat: 'checkin', text: '第一天把我们三个人的固定自习室建起来啦，以后常来～', at: now - 52 * DAY, periodTag: '建房纪念', likes: 5, liked: true },
        ],
        pub_kaoyan: [
          { id: 'pk1', from: 'lin',  color: 'blue',   cat: 'help',    text: '@我 有人晚上一起进讨论间对一下线代第三章特征值大题吗？', mentions: ['me'], unreadMention: true, at: now - 12 * 60000, likes: 4, liked: false, comments: [
            { id: 'cm_pk1', from: 'zhou', text: '算我一个！我刚把特征值几何意义那题推完～', at: now - 9 * 60000 },
            { id: 'cm_pk2', from: 'lin', replyToName: '小周', text: '@小周 太好了，@我 晚上 9 点在讨论间不见不散！', mentions: ['zhou', 'me'], unreadMention: true, at: now - 5 * 60000 },
          ] },
          { id: 'pk2', from: 'zhou', color: 'yellow', cat: 'checkin', text: '专业课背完两章，继续稳住，今晚 11 点收工！', at: now - 28 * 60000, likes: 3, liked: false },
          { id: 'pk3', from: 'lin',  color: 'mint',   cat: 'checkin', text: '26 考研数学一真题二刷打卡，@小周 一起稳住！', mentions: ['zhou'], at: now - 52 * 60000, likes: 2, liked: false },
          { id: 'pk4', from: 'zhou', color: 'pink',   cat: 'checkin', text: '昨日复盘：英语阅读错题集中主旨题，明天先练 2 篇精读再限时。', at: now - 1 * DAY - 90 * 60000, likes: 5, liked: false },
          { id: 'pk5', from: 'qing', color: 'yellow', cat: 'help',    text: '中值定理辅助函数构造总卡壳，求推荐一套讲得通透的例题集！', at: now - 1 * DAY - 210 * 60000, likes: 3, liked: false },
          { id: 'pk6', from: 'me',   color: 'mint',   cat: 'checkin', text: '把梯度下降和学习率衰减手推了一遍，曲线终于收敛稳了。', at: now - 2 * DAY - 60 * 60000, likes: 4, liked: false },
        ],
        pub_code: [
          { id: 'pc1', from: 'qing', color: 'mint',   cat: 'help',    text: '找位刷 LeetCode 动态规划的搭子，一起互催打卡～', at: now - 40 * 60000, likes: 2, liked: false },
        ],
        pub_lib: [
          { id: 'pl1', from: 'zhou', color: 'mint',   cat: 'checkin', text: '冰原通宵图书馆打卡，夜晚和大家一起学真安静', at: now - 50 * 60000, likes: 4, liked: false },
        ],
        pub_eng: [
          { id: 'pe1', from: 'zhou', color: 'pink',   cat: 'checkin', text: '精读完 2 篇六级阅读，生词本 +18', at: now - 28 * 60000, likes: 1, liked: false },
        ],
      },
    };
  }

  function ensureStore() {
    const S = Study.S;
    if (!S.deskNotes || typeof S.deskNotes !== 'object') {
      S.deskNotes = { studyNotes: [], clips: [], boardNotes: [], myDesk: [], friendDesks: {}, roomBoards: {} };
      Study.save();
    }
    if (!Array.isArray(S.deskNotes.studyNotes)) S.deskNotes.studyNotes = [];
    if (!Array.isArray(S.deskNotes.clips)) S.deskNotes.clips = [];
    if (!Array.isArray(S.deskNotes.boardNotes)) S.deskNotes.boardNotes = [];
    if (!Array.isArray(S.deskNotes.myDesk)) S.deskNotes.myDesk = [];
    if (!S.deskNotes.friendDesks || typeof S.deskNotes.friendDesks !== 'object') S.deskNotes.friendDesks = {};
    if (!S.deskNotes.roomBoards || typeof S.deskNotes.roomBoards !== 'object') S.deskNotes.roomBoards = {};
    return S.deskNotes;
  }
  ensureStore();

  const friendDeskOf = (fid) => {
    const st = ensureStore();
    if (!st.friendDesks[fid]) st.friendDesks[fid] = [];
    return st.friendDesks[fid];
  };
  const roomBoardOf = (rid) => {
    const st = ensureStore();
    if (!st.roomBoards[rid]) st.roomBoards[rid] = [];
    return st.roomBoards[rid];
  };
  const roomCount = (rid) => roomBoardOf(rid || (window.Room ? Room.activeRoom().id : 'perm_home')).length;

  function dayGroupOf(ts) {
    const now = new Date(), d = new Date(ts || Date.now());
    const diffDays = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / DAY);
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    const key = dayKeyOf(ts);
    if (diffDays <= 0) return { key, label: `今天 · ${md}`, short: '今天' };
    if (diffDays === 1) return { key, label: `昨天 · ${md}`, short: '昨天' };
    if (d.getFullYear() === now.getFullYear()) return { key, label: md, short: `${d.getMonth() + 1}/${d.getDate()}` };
    return { key, label: `${d.getFullYear()}年${md}`, short: `${d.getMonth() + 1}/${d.getDate()}` };
  }
  const noteTimeStr = (ts, showDate) => (showDate ? `${date(ts)} ${clock(ts)}` : clock(ts));

  /* 桌面实景便利贴只渲染 myDesk（或好友书桌的 friendDesks），不混入学习笔记 */
  function syncDesk() {
    const st = ensureStore();
    if (window.App && App.visiting) {
      const p = window.Room ? Room.person(App.visiting) : { name: '好友' };
      Scene.renderDeskNotes(friendDeskOf(App.visiting), { showUnread: false, ownerName: p?.name || '好友' });
    } else {
      Scene.renderDeskNotes(st.myDesk, { showUnread: true });
    }
    if (window.Room && !Scene.isDesk()) {
      const ar = Room.activeRoom();
      Scene.renderRoomBoard(roomCount(ar.id), ar.name);
    }
  }

  /* ---------- 纯个人学习笔记与摘录 API（归口「笔记 → 摘录笔记」） ---------- */
  function addClip(clip) {
    const st = ensureStore();
    const fullText = String(clip?.text || '').trim();
    if (!fullText) return null;
    const item = {
      id: 'clip_' + Date.now() + Math.random().toString(36).slice(2, 5),
      kind: 'clip',
      from: 'me',
      text: fullText,
      source: String(clip?.source || '').trim(),
      title: String(clip?.title || '').trim(),
      cite: Number(clip?.cite) || 0,
      sourceId: String(clip?.sourceId || ''),
      context: String(clip?.context || ''),
      url: String(clip?.url || '').trim(),
      q: String(clip?.q || '').trim(),
      origin: String(clip?.from || '问题检索').trim(),
      note: String(clip?.note || '').trim(),
      at: Date.now(),
    };
    st.clips.unshift(item);
    st.clips = st.clips.slice(0, 60);
    Study.save();
    toast('已完整摘录到「笔记 → 摘录笔记」');
    $('#railNotes')?.classList.add('has-pip');
    window.EventBus?.emit('desknotes:change', { item });
    if (current() === 'notes') renderPanel();
    refreshWorkspace();
    return item;
  }

  function addStudyNote(text, goalTag = '') {
    const st = ensureStore();
    const val = String(text || '').trim();
    if (!val) return null;
    const item = {
      id: 'sn_' + Date.now() + Math.random().toString(36).slice(2, 4),
      kind: 'study',
      from: 'me',
      text: val,
      goalTag: String(goalTag || '').trim(),
      at: Date.now(),
    };
    st.studyNotes.unshift(item);
    st.studyNotes = st.studyNotes.slice(0, 60);
    Study.save();
    toast('已记入「笔记 → 笔记与摘录」');
    window.EventBus?.emit('desknotes:change', { item });
    window.Report?.refresh?.();
    if (current() === 'notes') renderPanel();
    refreshWorkspace();
    return item;
  }

  function addBoardNote({ text, author = '', origin = '便利贴' } = {}) {
    const st = ensureStore();
    const val = String(text || '').trim();
    if (!val) return null;
    const item = {
      id: 'bn_' + Date.now() + Math.random().toString(36).slice(2, 4),
      kind: 'board',
      from: 'me',
      text: val,
      source: String(author || '').trim(),
      origin: String(origin || '便利贴').trim(),
      at: Date.now(),
    };
    st.boardNotes.unshift(item);
    st.boardNotes = st.boardNotes.slice(0, 60);
    Study.save();
    $('#railNotes')?.classList.add('has-pip');
    toast('已收进「笔记 → 笔记与摘录（便签收藏）」');
    window.EventBus?.emit('desknotes:change', { item });
    window.Report?.refresh?.();
    if (current() === 'notes') renderPanel();
    refreshWorkspace();
    return item;
  }

  function add(note) { return addClip(note); }

  function list() {
    const st = ensureStore();
    return [...st.clips, ...st.studyNotes, ...st.boardNotes].sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  function listByDay(dayKey) {
    const st = ensureStore();
    const clips = st.clips.filter((c) => dayKeyOf(c.at) === dayKey).map((c) => ({ ...c, kind: 'clip' }));
    const notes = st.studyNotes.filter((n) => dayKeyOf(n.at) === dayKey).map((n) => ({ ...n, kind: 'study' }));
    const boards = st.boardNotes.filter((b) => dayKeyOf(b.at) === dayKey).map((b) => ({ ...b, kind: 'board' }));
    return [...clips, ...notes, ...boards].sort((a, b) => (a.at || 0) - (b.at || 0));
  }

  function countSince(ts) {
    const st = ensureStore();
    return st.clips.filter((x) => (x.at || 0) >= ts).length
      + st.studyNotes.filter((x) => (x.at || 0) >= ts).length
      + st.boardNotes.filter((x) => (x.at || 0) >= ts).length;
  }

  /* ---------- 右侧抽屉「笔记」（v9 清爽两栏：笔记与摘录 · AI 纪要） ---------- */
  function renderNotesTab(el) {
    const st = ensureStore();
    $('#railNotes')?.classList.remove('has-pip');
    const activeGoal = window.App?.activeGoalTitle?.() || '';
    const inTable = !!(window.Room && Room.table);

    const allItems = [
      ...st.clips.map((c) => ({ ...c, _type: 'clip' })),
      ...st.studyNotes.map((n) => ({ ...n, _type: 'study' })),
      ...st.boardNotes.map((b) => ({ ...b, _type: 'board' })),
    ].sort((a, b) => (b.at || 0) - (a.at || 0));

    const filtered = noteFilter === 'all' ? allItems : allItems.filter((x) => x._type === noteFilter);

    el.innerHTML = `
      <div class="dn-composer">
        <textarea class="inp" id="dnInput" rows="2" placeholder="随手记一条思路、公式或易错点…"></textarea>
        <div class="dn-comp-foot">
          ${activeGoal ? `
            <button type="button" class="dn-goal-tag ${attachGoalTag ? 'on' : ''}" id="dnGoalToggle" title="点击切换是否自动关联当前学习目标">
              #${esc(activeGoal.slice(0, 14))}${activeGoal.length > 14 ? '…' : ''}
            </button>` : '<span></span>'}
          <button type="button" class="btn sm primary" id="dnAdd">${icon('pen', 'xs')}保存</button>
        </div>
      </div>

      <div class="dn-filters">
        <button type="button" class="chip ${noteFilter === 'all' ? 'on' : ''}" data-nf="all">全部 ${allItems.length}</button>
        <button type="button" class="chip ${noteFilter === 'clip' ? 'on' : ''}" data-nf="clip">摘录 ${st.clips.length}</button>
        <button type="button" class="chip ${noteFilter === 'study' ? 'on' : ''}" data-nf="study">随手记 ${st.studyNotes.length}</button>
        <button type="button" class="chip ${noteFilter === 'board' ? 'on' : ''}" data-nf="board">便签收藏 ${st.boardNotes.length}</button>
      </div>

      <div class="dn-list">
        ${filtered.length ? filtered.map((item) => {
          const isFocus = focusItemId && focusItemId === item.id;
          if (item._type === 'clip') {
            const expanded = expandedClipId === item.id || isFocus || item.text.length <= 100;
            const isAnnot = editingAnnotId === item.id;
            return `
              <article class="dn-card is-clip ${isFocus ? 'flash' : ''}" data-id="${item.id}">
                <div class="dn-card-top">
                  <span class="tag">${esc(item.origin || '问题检索')}${item.cite ? ` 〔${item.cite}〕` : ''}</span>
                  <small>${date(item.at)} ${clock(item.at)}</small>
                </div>
                ${item.title ? `<b class="dn-clip-title">${esc(item.title)}</b>` : ''}
                <div class="dn-clip-body ${expanded ? 'full' : 'clamp'}">${esc(item.text)}</div>
                ${item.text.length > 100 ? `<button type="button" class="dn-expand" data-exp="${item.id}">${expanded ? '收起正文' : '展开全文'}</button>` : ''}
                ${item.source ? `<div class="dn-clip-src">出处：${esc(item.source)}</div>` : ''}
                ${item.note && !isAnnot ? `<div class="dn-annot"><b>我的批注：</b>${esc(item.note)}</div>` : ''}
                ${isAnnot ? `
                  <div class="dn-edit-box">
                    <textarea class="inp" id="dnAnnotIn" rows="2" placeholder="写下你对这条摘录的理解或疑问…">${esc(item.note || '')}</textarea>
                    <div class="dn-edit-acts">
                      <button type="button" class="btn sm ghost" data-annot-cancel>取消</button>
                      <button type="button" class="btn sm primary" data-annot-save="${item.id}">保存批注</button>
                    </div>
                  </div>` : ''}
                <div class="dn-acts">
                  <button type="button" class="btn sm ghost" data-read-note="${item.id}">${icon('book', 'xs')}精读</button>
                  ${(item.cite || item.sourceId) ? `<button type="button" class="btn sm ghost" data-cite="${item.cite || 0}">${icon('search', 'xs')}回来源</button>` : ''}
                  <button type="button" class="btn sm ghost" data-totask="${item.id}">${icon('target', 'xs')}+任务</button>
                  ${inTable ? `<button type="button" class="btn sm ghost" data-sendtable="${item.id}">${icon('table', 'xs')}贴上桌</button>` : ''}
                  <button type="button" class="btn sm ghost danger" data-del="${item.id}" data-kind="clip" title="删除">${icon('trash', 'xs')}</button>
                </div>
              </article>`;
          }

          if (item._type === 'board') {
            return `
              <article class="dn-card is-board ${isFocus ? 'flash' : ''}" data-id="${item.id}">
                <div class="dn-card-top">
                  <span class="tag is-board-tag">${esc(item.origin || '便签收藏')}${item.source ? ` · ${esc(item.source)}` : ''}</span>
                  <small>${date(item.at)} ${clock(item.at)}</small>
                </div>
                <div class="dn-note-body">${esc(item.text)}</div>
                <div class="dn-acts">
                  <button type="button" class="btn sm ghost" data-totask="${item.id}">${icon('target', 'xs')}+今日任务</button>
                  ${inTable ? `<button type="button" class="btn sm ghost" data-sendtable="${item.id}">${icon('table', 'xs')}贴上桌</button>` : ''}
                  <button type="button" class="btn sm ghost danger" data-del="${item.id}" data-kind="board" title="删除">${icon('trash', 'xs')}</button>
                </div>
              </article>`;
          }

          const isEdit = editingStudyId === item.id;
          return `
            <article class="dn-card is-study ${isFocus ? 'flash' : ''}" data-id="${item.id}">
              <div class="dn-card-top">
                <span class="tag is-study-tag">随手记${item.goalTag ? ` · #${esc(item.goalTag.slice(0, 12))}` : ''}</span>
                <small>${date(item.at)} ${clock(item.at)}</small>
              </div>
              ${isEdit ? `
                <div class="dn-edit-box">
                  <textarea class="inp" id="dnEditIn" rows="2">${esc(item.text)}</textarea>
                  <div class="dn-edit-acts">
                    <button type="button" class="btn sm ghost" data-edit-cancel>取消</button>
                    <button type="button" class="btn sm primary" data-edit-save="${item.id}">保存</button>
                  </div>
                </div>` : `<div class="dn-note-body">${esc(item.text)}</div>`}
              <div class="dn-acts">
                <button type="button" class="btn sm ghost" data-read-note="${item.id}">${icon('book', 'xs')}精读</button>
                <button type="button" class="btn sm ghost" data-totask="${item.id}">${icon('target', 'xs')}+任务</button>
                ${inTable ? `<button type="button" class="btn sm ghost" data-sendtable="${item.id}">${icon('table', 'xs')}贴上桌</button>` : ''}
                <button type="button" class="btn sm ghost" data-edit="${item.id}">编辑</button>
                <button type="button" class="btn sm ghost danger" data-del="${item.id}" data-kind="study" title="删除">${icon('trash', 'xs')}</button>
              </div>
            </article>`;
        }).join('') : `<div class="rs-empty-hero"><b>个人学习知识箱</b><p>在上方随手记一句，或在「检索 / 看山冰原 / 便利贴评论区」点摘录与收藏，都会沉淀在这里。</p></div>`}
      </div>`;

    stopKeys(el);
    const submitNew = () => {
      const inp = $('#dnInput', el);
      const val = (inp?.value || '').trim();
      if (!val) return toast('先写一句再保存吧');
      addStudyNote(val, attachGoalTag ? activeGoal : '');
    };
    $('#dnGoalToggle', el) && ($('#dnGoalToggle', el).onclick = () => { attachGoalTag = !attachGoalTag; renderPanel(); });
    $('#dnAdd', el).onclick = submitNew;
    $('#dnInput', el).addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitNew(); }
    });
    $$('[data-nf]', el).forEach((b) => { b.onclick = () => { noteFilter = b.dataset.nf; renderPanel(); }; });
    $$('[data-read-note]', el).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.readNote;
        const it = st.clips.find((x) => x.id === id) || st.studyNotes.find((x) => x.id === id) || st.boardNotes.find((x) => x.id === id);
        if (it) openNoteReader(it);
      };
    });
    $$('[data-sendtable]', el).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.sendtable;
        const it = st.clips.find((x) => x.id === id) || st.studyNotes.find((x) => x.id === id) || st.boardNotes.find((x) => x.id === id);
        if (!it || !window.Room?.table) return;
        Room.shareSource({ n: it.cite || 1, sourceId: it.sourceId || '', title: it.title || '个人笔记', para: it.text || '', author: it.source || '我', url: it.url || '' });
        toast(`已贴到「${Room.table.topic}」讨论桌`);
      };
    });
    $$('[data-exp]', el).forEach((b) => { b.onclick = () => { expandedClipId = expandedClipId === b.dataset.exp ? null : b.dataset.exp; renderPanel(); }; });
    $$('[data-cite]', el).forEach((b) => { b.onclick = () => {
      const item = st.clips.find((x) => x.id === b.closest('[data-id]')?.dataset.id);
      if (item) window.Research?.focusClip(item);
    }; });
    $$('[data-annot]', el).forEach((b) => { b.onclick = () => { editingAnnotId = editingAnnotId === b.dataset.annot ? null : b.dataset.annot; renderPanel(); }; });
    $('[data-annot-cancel]', el) && ($('[data-annot-cancel]', el).onclick = () => { editingAnnotId = null; renderPanel(); });
    $('[data-annot-save]', el) && ($('[data-annot-save]', el).onclick = () => {
      const id = $('[data-annot-save]', el).dataset.annotSave;
      const it = st.clips.find((x) => x.id === id);
      if (it) { it.note = ($('#dnAnnotIn', el)?.value || '').trim(); Study.save(); }
      editingAnnotId = null; toast('批注已保存'); renderPanel();
    });
    $$('[data-totask]', el).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.totask;
        const it = st.clips.find((x) => x.id === id) || st.studyNotes.find((x) => x.id === id) || st.boardNotes.find((x) => x.id === id);
        if (!it) return;
        window.App?.promoteNoteToTask?.((it.title || it.text || '').trim().slice(0, 36));
      };
    });
    $$('[data-edit]', el).forEach((b) => { b.onclick = () => { editingStudyId = b.dataset.edit; renderPanel(); }; });
    $('[data-edit-cancel]', el) && ($('[data-edit-cancel]', el).onclick = () => { editingStudyId = null; renderPanel(); });
    $('[data-edit-save]', el) && ($('[data-edit-save]', el).onclick = () => {
      const id = $('[data-edit-save]', el).dataset.editSave;
      const val = ($('#dnEditIn', el)?.value || '').trim();
      if (!val) return toast('笔记内容不能为空');
      const it = st.studyNotes.find((x) => x.id === id);
      if (it) { it.text = val; Study.save(); }
      editingStudyId = null; toast('已更新笔记'); renderPanel();
    });
    $$('[data-del]', el).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.del, kind = b.dataset.kind;
        if (kind === 'clip') st.clips = st.clips.filter((x) => x.id !== id);
        else if (kind === 'board') st.boardNotes = st.boardNotes.filter((x) => x.id !== id);
        else st.studyNotes = st.studyNotes.filter((x) => x.id !== id);
        Study.save(); toast('已删除'); renderPanel(); window.Report?.refresh();
      };
    });

    if (focusItemId) {
      const targetEl = $(`[data-id="${focusItemId}"]`, el);
      targetEl && setTimeout(() => targetEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 40);
      focusItemId = null;
    }
  }

  /* ==================== M7 统一居中宽幅知识手账工作台（左目录快筛 + 右 Markdown 精读/编辑画布） ==================== */
  let m7Open = false;
  let m7CloseFn = null;
  let m7AiFilter = 'all';   // 'all' | 'table' | 'search' | 'chat'
  let m7Search = '';
  let m7Sel = null;         // { kind: 'note' | 'sum' | 'min', id: string }
  let m7Composing = false;
  let m7ComposeDraft = '';
  let m7EditingNote = false;
  let m7EditingMin = false;

  const renderMd = (txt) => (window.ResearchFormat?.renderMarkdown ? window.ResearchFormat.renderMarkdown(txt, esc) : `<p class="md-p">${esc(txt)}</p>`);
  const cleanTxt = (txt) => (window.ResearchFormat?.cleanZhihuText ? window.ResearchFormat.cleanZhihuText(txt) : String(txt || ''));

  function allPersonalNotes() {
    const st = ensureStore();
    return [
      ...st.clips.map((c) => ({ ...c, _type: 'clip' })),
      ...st.studyNotes.map((n) => ({ ...n, _type: 'study' })),
      ...st.boardNotes.map((b) => ({ ...b, _type: 'board' })),
    ].sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  function findPersonalNote(id) {
    const st = ensureStore();
    return st.clips.find((x) => x.id === id)
      || st.studyNotes.find((x) => x.id === id)
      || st.boardNotes.find((x) => x.id === id)
      || null;
  }

  function noteTitleOf(item) {
    if (item.title) return item.title;
    const first = cleanTxt(item.text).split('\n')[0].trim();
    return first.slice(0, 26) || (item.kind === 'clip' ? '知识摘录' : (item.kind === 'board' ? '便签收藏' : '学习随手记'));
  }

  function downloadMd(filename, content) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
    a.download = filename.replace(/[\\/:*?"<>|]/g, '').slice(0, 48) + '.md';
    a.click();
    toast('已导出 Markdown');
  }

  function buildLeftListHTML() {
    const q = m7Search.trim().toLowerCase();
    if (activeTab === 'notes') {
      const all = allPersonalNotes();
      let list = noteFilter === 'all' ? all : all.filter((x) => x._type === noteFilter);
      if (q) list = list.filter((x) => `${x.title || ''} ${x.text || ''} ${x.source || ''} ${x.note || ''} ${x.goalTag || ''}`.toLowerCase().includes(q));
      if (!list.length) return `<div class="m7-list-empty">${q ? '没有匹配的笔记' : '还没有笔记，点上方「新建笔记」或在检索/冰原中摘录'}</div>`;
      return list.map((it) => {
        const sel = !m7Composing && m7Sel?.kind === 'note' && m7Sel?.id === it.id;
        const badge = it._type === 'clip' ? (it.origin || '摘录') : (it._type === 'board' ? '便签收藏' : '随手记');
        const cls = it._type === 'clip' ? 'is-clip' : (it._type === 'board' ? 'is-board' : 'is-study');
        const title = noteTitleOf(it);
        const prev = cleanTxt(it.text).replace(/\s+/g, ' ').slice(0, 48);
        return `
          <button type="button" class="m7-row ${sel ? 'on' : ''}" data-m7-pick="note:${esc(it.id)}">
            <div class="m7-row-top">
              <span class="m7-badge ${cls}">${esc(badge)}</span>
              <small>${date(it.at)}</small>
            </div>
            <b>${esc(title)}</b>
            <p>${esc(prev)}</p>
          </button>`;
      }).join('');
    }

    const items = window.AISummary?.allUnified ? AISummary.allUnified() : [];
    let list = m7AiFilter === 'all' ? items : items.filter((x) => x.sourceKey === m7AiFilter);
    if (q) list = list.filter((x) => `${x.title || ''} ${x.preview || ''} ${(x.members || []).join(' ')}`.toLowerCase().includes(q));
    if (!list.length) return `<div class="m7-list-empty">${q ? '没有匹配的纪要' : '讨论桌语音记录、房聊总结或知识小结都会沉淀在这里'}</div>`;
    const metaMap = window.AISummary?.SRC_META || {
      table: { label: '讨论桌', cls: 'is-table' },
      chat: { label: '房聊精华', cls: 'is-chat' },
      search: { label: '知识小结', cls: 'is-search' },
    };
    return list.map((it) => {
      const sel = !m7Composing && m7Sel?.kind === it.kind && m7Sel?.id === it.id;
      const meta = metaMap[it.sourceKey] || metaMap.table;
      return `
        <button type="button" class="m7-row ${sel ? 'on' : ''}" data-m7-pick="${esc(it.kind)}:${esc(it.id)}">
          <div class="m7-row-top">
            <span class="m7-badge ${meta.cls}">${esc(meta.label)}</span>
            <small>${date(it.at)}</small>
          </div>
          <b>${esc(it.title)}</b>
          <p>${esc(cleanTxt(it.preview || '').slice(0, 48))}</p>
        </button>`;
    }).join('');
  }

  /* 右侧画布 A：新建个人笔记 */
  function renderComposeCanvas() {
    const activeGoal = window.App?.activeGoalTitle?.() || '';
    return `
      <div class="m7-doc">
        <div class="m7-doc-head">
          <div>
            <span class="m7-badge is-study">新建笔记</span>
            <h2>记下此刻的想法</h2>
          </div>
        </div>
        <div class="m7-compose-body">
          <textarea class="inp m7-compose-ta" id="m7CompIn" rows="12" placeholder="写下思路、要点或复盘…">${esc(m7ComposeDraft)}</textarea>
          <div class="m7-compose-foot">
            ${activeGoal ? `
              <button type="button" class="dn-goal-tag ${attachGoalTag ? 'on' : ''}" id="m7GoalTag" title="关联当前目标">
                #${esc(activeGoal.slice(0, 16))}${activeGoal.length > 16 ? '…' : ''}
              </button>` : '<span></span>'}
            <div class="m7-cf-btns">
              <button type="button" class="btn sm ghost" id="m7CompCancel">取消</button>
              <button type="button" class="btn sm primary" id="m7CompSave">${icon('check', 'xs')}保存</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* 右侧画布 B：个人笔记 / 检索摘录 / 便签收藏 精读与批注 */
  function renderNoteCanvas(item) {
    const isClip = item.kind === 'clip';
    const isBoard = item.kind === 'board';
    const inT = !!(window.Room && Room.table);
    const badge = isClip ? `${item.origin || '检索摘录'}${item.cite ? ` 〔${item.cite}〕` : ''}` : (isBoard ? (item.origin || '便签收藏') : '学习随手记');
    const cls = isClip ? 'is-clip' : (isBoard ? 'is-board' : 'is-study');

    return `
      <div class="m7-doc">
        <div class="m7-doc-head">
          <div>
            <div class="m7-dh-tags">
              <span class="m7-badge ${cls}">${esc(badge)}</span>
              ${item.goalTag ? `<span class="tag">#${esc(item.goalTag.slice(0, 14))}</span>` : ''}
            </div>
            <h2>${esc(noteTitleOf(item))}</h2>
            <small>${date(item.at)} ${clock(item.at)}${item.source ? ` · 出处：${esc(item.source)}` : ''}${item.q ? ` · 问题：${esc(item.q.slice(0, 26))}` : ''}</small>
          </div>
        </div>

        <div class="m7-toolbar">
          ${(item.cite || item.sourceId) ? `<button type="button" class="btn sm primary" id="m7JumpSrc">${icon('search', 'xs')}回到原检索 / 冰原</button>` : ''}
          <button type="button" class="btn sm" id="m7ToTask">${icon('target', 'xs')}+今日任务</button>
          ${inT ? `<button type="button" class="btn sm accent" id="m7ToTable">${icon('table', 'xs')}贴上讨论桌</button>` : ''}
          ${!isClip ? `<button type="button" class="btn sm ghost" id="m7EditToggle">${icon('pen', 'xs')}${m7EditingNote ? '取消编辑' : '编辑正文'}</button>` : ''}
          <button type="button" class="btn sm ghost" id="m7CopyMd">${icon('copy', 'xs')}复制 MD</button>
          <button type="button" class="btn sm ghost danger" id="m7DelItem">${icon('trash', 'xs')}删除</button>
        </div>

        <div class="m7-doc-scroll">
          ${m7EditingNote && !isClip ? `
            <div class="m7-edit-panel">
              <textarea class="inp m7-compose-ta" id="m7EditBody" rows="10">${esc(item.text)}</textarea>
              <div class="m7-cf-btns">
                <button type="button" class="btn sm ghost" id="m7EditCancel">取消</button>
                <button type="button" class="btn sm primary" id="m7EditSave">${icon('check', 'xs')}保存修改</button>
              </div>
            </div>` : `
            <article class="m7-paper m6-md-body">${renderMd(item.text)}</article>`}

          ${isClip || isBoard ? `
            <section class="m7-annot-box">
              <div class="m7-annot-head">
                <img src="bingyuan/img/ks-sit.png" alt="看山" draggable="false">
                <h4>我的批注</h4>
              </div>
              <textarea class="inp m7-annot-ta" id="m7AnnotIn" rows="3" placeholder="写一句自己的理解…">${esc(item.note || '')}</textarea>
              <div class="m7-annot-foot">
                <span></span>
                <button type="button" class="btn sm primary" id="m7AnnotSave">${icon('check', 'xs')}保存批注</button>
              </div>
            </section>` : ''}
        </div>
      </div>`;
  }

  /* 右侧画布 C：讨论桌会议纪要（精简 4 区块审校：核心结论 / 分歧与待确认 / 后续行动项 / 原发言溯源） */
  function renderDiscussionMinuteCanvas(m) {
    const STATUS = window.Minutes?.STATUS || {
      transcript: ['', '转写原文'], draft: ['warn', 'AI 草稿 · 待核对'], confirmed: ['ok', '已确认'],
      insufficient: ['', '内容不足'], stale: ['warn', '源片段已删 · 建议重生成'],
    };
    const stMeta = STATUS[m.status] || ['', '讨论纪要'];
    const items = m.items || {};
    const removed = m.removed || [];
    const edited = m.edited || {};
    const segs = m.segs || [];
    const ins = m.status === 'insufficient';

    // 将原 7 区块干净精简合并为 3 个核心阅读块 + 1 个可折叠原发言溯源块
    const mergedGroups = [
      { title: '核心结论', keys: ['recap', 'conclusions', 'explain'], accent: '' },
      { title: '分歧与待确认', keys: ['questions', 'disputes', 'refs'], accent: 'is-warn' },
      { title: '后续行动项', keys: ['todos'], accent: 'is-todo' },
    ];

    const renderEntry = (secKey, x, idx, isTodo) => {
      const k = `${secKey}.${idx}`;
      const txt = edited[k] ?? x.text;
      const srcIds = Array.isArray(x.src) ? x.src : [];
      const stale = srcIds.some((sid) => removed.includes(sid));
      return `
        <div class="m7-mn-item ${edited[k] !== undefined ? 'is-edited' : ''}" data-mk="${esc(k)}">
          <div class="m7-mn-tx" ${m7EditingMin ? 'contenteditable="true"' : ''}>${esc(txt)}</div>
          <div class="m7-mn-sub">
            <div class="m7-mn-meta">
              ${x.speaker ? `<span class="tag">${esc(x.speaker)}</span>` : ''}
              ${x.flag ? `<span class="tag warn">${esc(x.flag)}</span>` : ''}
              ${x.ownerName ? `<span class="m7-mn-owner">负责人：${esc(x.ownerName)}${x.due ? ` · ${esc(x.due)}` : ''}</span>` : ''}
              ${srcIds.length ? srcIds.map((sid) => `<button type="button" class="m7-src-chip" data-mn-q="${esc(sid)}" ${removed.includes(sid) ? 'disabled' : ''}>${esc(sid)}</button>`).join('') : ''}
              ${stale ? '<span class="tag warn">原片段已删</span>' : ''}
            </div>
            ${isTodo ? `<button type="button" class="btn sm ghost" data-addtask="${esc(txt)}">${icon('target', 'xs')}+今日任务</button>` : ''}
          </div>
          <div class="m7-mn-quotes"></div>
        </div>`;
    };

    return `
      <div class="m7-doc">
        <div class="m7-doc-head">
          <div>
            <div class="m7-dh-tags">
              <span class="m7-badge is-table"><img src="bingyuan/img/ks-think.png" class="m7-ks-mini" alt="" draggable="false">看山纪要</span>
              <span class="tag ${stMeta[0]}">${esc(stMeta[1])}</span>
              <span class="tag">v${m.version || 1}</span>
            </div>
            <h2>${esc(m.topic || '讨论纪要')}</h2>
            <small>${date(m.at)} ${clock(m.at)}${m.to ? `–${clock(m.to)}` : ''}${m.participants?.length ? ` · ${esc(m.participants.join('、'))}` : ''}</small>
          </div>
        </div>

        <div class="m7-toolbar">
          ${m.status === 'draft' && !m7EditingMin ? `<button type="button" class="btn sm primary" id="m7MinConfirm">${icon('check', 'xs')}确认保存</button>` : ''}
          ${!ins ? `<button type="button" class="btn sm ${m7EditingMin ? 'accent' : ''}" id="m7MinEdit">${icon('pen', 'xs')}${m7EditingMin ? '完成修改' : '修改条目'}</button>` : ''}
          <button type="button" class="btn sm" id="m7MinRegen">${icon('refresh', 'xs')}重新生成</button>
          <button type="button" class="btn sm ghost" id="m7MinExport">${icon('download', 'xs')}导出 Markdown</button>
          <button type="button" class="btn sm ghost danger" id="m7DelMin">${icon('trash', 'xs')}删除</button>
        </div>

        <div class="m7-doc-scroll">
          ${m.modelNote ? `<p class="m7-note-tip">${esc(m.modelNote)}</p>` : ''}
          ${ins ? `<div class="m7-note-tip">本场有效发言较少，暂未归纳结论，已完整保留下方原发言记录。</div>` : mergedGroups.map((g) => {
            const entries = [];
            g.keys.forEach((k) => (items[k] || []).forEach((x, idx) => entries.push(renderEntry(k, x, idx, g.accent === 'is-todo'))));
            if (!entries.length) return '';
            return `
              <section class="m7-sec ${g.accent}">
                <h4>${g.title}</h4>
                <div class="m7-mn-list">${entries.join('')}</div>
              </section>`;
          }).join('')}

          <details class="m7-raw-box" ${ins ? 'open' : ''}>
            <summary>原发言（${segs.length} 条）</summary>
            <div class="m7-seg-list">
              ${segs.map((s) => {
                const isDel = removed.includes(s.id);
                return `
                  <div class="m7-seg-row ${isDel ? 'is-del' : ''}">
                    <div class="m7-seg-main">
                      <small><code>${esc(s.id)}</code> ${esc(s.name)} · ${clock(s.at)}${s.kind === 'text' ? ' · 文字' : ''}</small>
                      <p>${isDel ? '（已删除）' : esc(s.text)}</p>
                    </div>
                    ${s.who === 'me' && !isDel ? `<button type="button" class="btn sm ghost" data-del-seg="${esc(s.id)}">删除我的片段</button>` : ''}
                  </div>`;
              }).join('') || '<p class="m7-list-empty">暂无原发言记录</p>'}
            </div>
          </details>
        </div>
      </div>`;
  }

  /* 右侧画布 D：知识小结（M6）& 房聊精华（M3） */
  function renderSummaryOrChatCanvas(kind, obj) {
    const isSum = kind === 'sum';
    const title = isSum ? (obj.title || '知识小结') : (obj.topic || '房聊精华');
    const bergs = isSum && Array.isArray(obj.bergs) ? obj.bergs : [];
    const brokenBergs = bergs.filter((b) => b.broken);
    const sources = isSum && Array.isArray(obj.sources) ? obj.sources : [];
    const todos = isSum
      ? (Array.isArray(obj.todos) ? obj.todos : (obj.open || []).map((x, idx) => ({ text: x.t || x.text || '', done: Boolean(obj.done?.[idx]) })))
      : (obj.actions || obj.todos || []).map((a) => ({ text: typeof a === 'string' ? a : (a.text || a.task || ''), done: false }));
    if (isSum) obj.todos = todos;

    const points = isSum
      ? (obj.core || []).map((c) => (typeof c === 'string' ? c : (c.t || c.text || ''))).filter(Boolean)
      : (obj.conclusions || obj.points || (obj.summary ? [obj.summary] : [])).map((c) => (typeof c === 'string' ? c : (c.text || c.t || ''))).filter(Boolean);
    const mdText = points.map((p, i) => `${i + 1}. ${cleanTxt(p)}`).join('\n');

    return `
      <div class="m7-doc">
        <div class="m7-doc-head">
          <div>
            <div class="m7-dh-tags">
              <span class="m7-badge ${isSum ? 'is-search' : 'is-chat'}">${isSum ? '知识小结' : '房聊精华'}</span>
              ${obj.goal ? `<span class="tag">#${esc(obj.goal.slice(0, 16))}</span>` : ''}
            </div>
            <h2>${esc(title)}</h2>
            <small>${date(obj.at)} ${clock(obj.at)}${obj.members?.length ? ` · 参与：${esc(obj.members.join('、'))}` : ''}</small>
          </div>
        </div>

        <div class="m7-toolbar">
          <button type="button" class="btn sm" id="m7SumCopy">${icon('copy', 'xs')}复制 Markdown</button>
          <button type="button" class="btn sm ghost" id="m7SumExport">${icon('download', 'xs')}导出 .md</button>
          <button type="button" class="btn sm ghost danger" id="m7SumDel">${icon('trash', 'xs')}删除</button>
        </div>

        <div class="m7-doc-scroll">
          ${bergs.length ? `
            <div class="m7-ice-strip">
              <b>✦ 冰原破冰进展（${brokenBergs.length}/${bergs.length}）</b>
              <div class="m7-is-pills">
                ${bergs.map((b) => `<span class="m7-is-pill ${b.broken ? 'on' : ''}">${b.broken ? '✦ ' : ''}${esc(b.name)}</span>`).join('')}
              </div>
            </div>` : ''}

          <section class="m7-sec">
            <h4>${isSum ? '核心要点与心得' : '聊天精华提炼'}</h4>
            <article class="m7-paper m6-md-body">${renderMd(mdText || obj.summary || '暂无正文要点')}</article>
          </section>

          ${sources.length ? `
            <section class="m7-sec">
              <h4>引用依据（点击回到原检索与冰原）</h4>
              <div class="m7-src-pills">
                ${sources.map((s, idx) => `<button type="button" class="m7-src-jump" data-sum-src="${idx}"><b>〔${s.n || idx + 1}〕</b><span>${esc((s.short || s.title || '').slice(0, 26))}</span></button>`).join('')}
              </div>
            </section>` : ''}

          ${todos.length ? `
            <section class="m7-sec is-todo">
              <h4>后续待办</h4>
              <div class="m7-todo-list">
                ${todos.map((td, idx) => `
                  <div class="m7-todo-row ${td.done ? 'done' : ''}">
                    <label>
                      ${isSum ? `<input type="checkbox" data-sum-td="${idx}" ${td.done ? 'checked' : ''}>` : ''}
                      <span>${esc(td.text)}</span>
                    </label>
                    <button type="button" class="btn sm ghost" data-addtask="${esc(td.text)}">${icon('target', 'xs')}+今日任务</button>
                  </div>`).join('')}
              </div>
            </section>` : ''}

          ${!isSum && obj.raw ? `
            <details class="m7-raw-box">
              <summary>查看原始房聊记录</summary>
              <pre class="m7-raw-pre">${esc(obj.raw)}</pre>
            </details>` : ''}
        </div>
      </div>`;
  }

  function resolveCurrentSelection() {
    const S = Study.S;
    if (m7Composing) return { mode: 'compose' };
    if (activeTab === 'notes') {
      if (m7Sel?.kind === 'note') {
        const found = findPersonalNote(m7Sel.id);
        if (found) return { mode: 'note', item: found };
      }
      const first = allPersonalNotes()[0];
      if (first) {
        m7Sel = { kind: 'note', id: first.id };
        return { mode: 'note', item: findPersonalNote(first.id) };
      }
      return { mode: 'empty-note' };
    }
    const unified = window.AISummary?.allUnified ? AISummary.allUnified() : [];
    if (m7Sel && (m7Sel.kind === 'sum' || m7Sel.kind === 'min')) {
      const obj = m7Sel.kind === 'sum'
        ? (S.summaries || []).find((x) => x.id === m7Sel.id)
        : (S.minutes || []).find((x) => x.id === m7Sel.id);
      if (obj) return { mode: m7Sel.kind === 'min' && obj.sourceType !== 'room_chat' ? 'disc-min' : m7Sel.kind, item: obj };
    }
    const first = unified[0];
    if (first) {
      m7Sel = { kind: first.kind, id: first.id };
      const obj = first.raw;
      return { mode: first.kind === 'min' && obj.sourceType !== 'room_chat' ? 'disc-min' : first.kind, item: obj };
    }
    return { mode: 'empty-ai' };
  }

  function paintNotesWorkspace(m, close) {
    $('#railNotes')?.classList.remove('has-pip');
    const st = ensureStore();
    const notesTotal = st.clips.length + st.studyNotes.length + st.boardNotes.length;
    const aiItems = window.AISummary?.allUnified ? AISummary.allUnified() : [];
    const selState = resolveCurrentSelection();
    const solo = !!window.Room?.isSolo?.();
    const modelReady = window.AISummary?.isModelConfigured ? AISummary.isModelConfigured() : false;

    let rightHTML = '';
    if (selState.mode === 'compose') rightHTML = renderComposeCanvas();
    else if (selState.mode === 'note') rightHTML = renderNoteCanvas(selState.item);
    else if (selState.mode === 'disc-min') rightHTML = renderDiscussionMinuteCanvas(selState.item);
    else if (selState.mode === 'sum' || selState.mode === 'min') rightHTML = renderSummaryOrChatCanvas(selState.mode, selState.item);
    else if (selState.mode === 'empty-note') {
      rightHTML = `
        <div class="m7-empty-canvas">
          <img src="bingyuan/img/ks-read.png" alt="看山" class="m7-ec-ks" draggable="false">
          <h3>翻开看山手账</h3>
          <p>记下今天的想法，或把问看山学到的要点收进这里</p>
          <div class="m7-ec-acts">
            <button type="button" class="btn primary" id="m7EmptyNew">${icon('pen', 'xs')}新建笔记</button>
            <button type="button" class="btn" id="m7EmptySearch">${icon('search', 'xs')}去问看山</button>
          </div>
        </div>`;
    } else {
      rightHTML = `
        <div class="m7-empty-canvas">
          <img src="bingyuan/img/ks-think.png" alt="看山" class="m7-ec-ks" draggable="false">
          <h3>看山帮你收好每次整理</h3>
          <p>讨论纪要与知识小结会静静沉淀在这里</p>
          <div class="m7-ec-acts">
            <button type="button" class="btn primary" id="m7EmptySearch">${icon('search', 'xs')}去问看山</button>
            ${!solo ? `<button type="button" class="btn" id="m7EmptyDisc">${icon('mic', 'xs')}发起讨论</button>` : ''}
          </div>
        </div>`;
    }

    m.innerHTML = `
      <div class="m7-shell">
        <aside class="m7-rail">
          <div class="m7-rail-top">
            <div class="m7-brand-row">
              <img src="bingyuan/img/ks-read.png" alt="看山" class="m7-brand-ks" draggable="false">
              <div class="m7-brand">
                <b>看山手账</b>
                <small>笔记 · 纪要</small>
              </div>
            </div>
            <button type="button" class="btn sm primary" id="m7NewBtn">${icon('pen', 'xs')}新建</button>
          </div>

          <div class="m7-search-box">
            ${icon('search', 'xs')}
            <input class="m7-search-in" id="m7SearchIn" placeholder="搜索笔记与纪要…" value="${esc(m7Search)}" autocomplete="off">
            ${m7Search ? `<button type="button" class="m7-s-clr" id="m7SearchClr">${icon('x', 'xs')}</button>` : ''}
          </div>

          <div class="m7-tabs">
            <button type="button" class="${activeTab === 'notes' ? 'on' : ''}" data-m7-tab="notes">个人笔记 <em>${notesTotal}</em></button>
            <button type="button" class="${activeTab === 'summary' ? 'on' : ''}" data-m7-tab="summary">AI 纪要 <em>${aiItems.length}</em></button>
          </div>

          <div class="m7-filters">
            ${activeTab === 'notes' ? `
              <button type="button" class="chip ${noteFilter === 'all' ? 'on' : ''}" data-m7-f="all">全部</button>
              <button type="button" class="chip ${noteFilter === 'clip' ? 'on' : ''}" data-m7-f="clip">摘录</button>
              <button type="button" class="chip ${noteFilter === 'study' ? 'on' : ''}" data-m7-f="study">随手记</button>
              <button type="button" class="chip ${noteFilter === 'board' ? 'on' : ''}" data-m7-f="board">便签</button>
            ` : `
              <button type="button" class="chip ${m7AiFilter === 'all' ? 'on' : ''}" data-m7-af="all">全部</button>
              <button type="button" class="chip ${m7AiFilter === 'table' ? 'on' : ''}" data-m7-af="table">讨论桌</button>
              <button type="button" class="chip ${m7AiFilter === 'search' ? 'on' : ''}" data-m7-af="search">知识小结</button>
              <button type="button" class="chip ${m7AiFilter === 'chat' ? 'on' : ''}" data-m7-af="chat">房聊</button>
            `}
          </div>

          <div class="m7-list" id="m7List">${buildLeftListHTML()}</div>
        </aside>

        <main class="m7-main">
          <button type="button" class="icon-btn sm m6-close-btn" id="m7Close" title="收起回书桌">${icon('x', 'sm')}</button>
          ${rightHTML}
        </main>
      </div>`;

    stopKeys(m);
    $('#m7Close', m).onclick = () => close();

    const bindListClicks = () => {
      $$('[data-m7-pick]', m).forEach((btn) => {
        btn.onclick = () => {
          const [kind, id] = btn.dataset.m7Pick.split(':');
          m7Composing = false;
          m7EditingNote = false;
          m7EditingMin = false;
          m7Sel = { kind, id };
          paintNotesWorkspace(m, close);
        };
      });
    };
    bindListClicks();

    // 搜索框仅局部更新 #m7List，中文输入法不丢焦点！
    const sIn = $('#m7SearchIn', m);
    if (sIn) {
      sIn.oninput = (e) => {
        m7Search = e.target.value;
        const listEl = $('#m7List', m);
        if (listEl) { listEl.innerHTML = buildLeftListHTML(); bindListClicks(); }
      };
    }
    $('#m7SearchClr', m) && ($('#m7SearchClr', m).onclick = () => { m7Search = ''; paintNotesWorkspace(m, close); });

    $('#m7NewBtn', m).onclick = () => {
      activeTab = 'notes';
      m7Composing = true;
      m7EditingNote = false;
      paintNotesWorkspace(m, close);
      $('#m7CompIn', m)?.focus();
    };
    $$('[data-m7-tab]', m).forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.m7Tab;
        m7Composing = false;
        m7EditingNote = false;
        m7EditingMin = false;
        paintNotesWorkspace(m, close);
      };
    });
    $$('[data-m7-f]', m).forEach((b) => { b.onclick = () => { noteFilter = b.dataset.m7F; paintNotesWorkspace(m, close); }; });
    $$('[data-m7-af]', m).forEach((b) => { b.onclick = () => { m7AiFilter = b.dataset.m7Af; paintNotesWorkspace(m, close); }; });
    $('#m7CfgAi', m) && ($('#m7CfgAi', m).onclick = () => { close(); window.App?.openSettingsAdvanced?.('ai'); });

    /* 空态快捷按钮 */
    $('#m7EmptyNew', m) && ($('#m7EmptyNew', m).onclick = () => { m7Composing = true; paintNotesWorkspace(m, close); $('#m7CompIn', m)?.focus(); });
    $('#m7EmptySearch', m) && ($('#m7EmptySearch', m).onclick = () => { close(); UI.openPanel('search', { force: true }); });
    $('#m7EmptyDisc', m) && ($('#m7EmptyDisc', m).onclick = () => { close(); window.Room?.openModule?.('discuss'); });

    /* 新建笔记交互 */
    if (selState.mode === 'compose') {
      const ta = $('#m7CompIn', m);
      if (ta) {
        ta.oninput = (e) => { m7ComposeDraft = e.target.value; };
        ta.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') $('#m7CompSave', m)?.click(); });
      }
      $('#m7GoalTag', m) && ($('#m7GoalTag', m).onclick = () => { attachGoalTag = !attachGoalTag; paintNotesWorkspace(m, close); });
      $('#m7CompCancel', m).onclick = () => { m7Composing = false; paintNotesWorkspace(m, close); };
      $('#m7CompSave', m).onclick = () => {
        const val = ($('#m7CompIn', m)?.value || '').trim();
        if (!val) return toast('先写下一点内容再保存吧');
        const created = addStudyNote(val, attachGoalTag ? (window.App?.activeGoalTitle?.() || '') : '');
        m7ComposeDraft = '';
        m7Composing = false;
        if (created) m7Sel = { kind: 'note', id: created.id };
        paintNotesWorkspace(m, close);
      };
    }

    /* 个人笔记精读交互 */
    if (selState.mode === 'note' && selState.item) {
      const it = selState.item;
      $('#m7JumpSrc', m) && ($('#m7JumpSrc', m).onclick = () => { close(); window.Research?.focusClip?.(it, { fromNotes: true }); });
      $('#m7ToTask', m).onclick = () => window.App?.promoteNoteToTask?.(noteTitleOf(it).slice(0, 36));
      $('#m7ToTable', m) && ($('#m7ToTable', m).onclick = () => {
        if (!window.Room?.table) return;
        Room.shareSource({ n: it.cite || 1, sourceId: it.sourceId || '', title: noteTitleOf(it), para: it.text || '', author: it.source || '我', url: it.url || '' });
        toast(`已贴到「${Room.table.topic}」讨论桌`);
      });
      $('#m7EditToggle', m) && ($('#m7EditToggle', m).onclick = () => { m7EditingNote = !m7EditingNote; paintNotesWorkspace(m, close); });
      $('#m7EditCancel', m) && ($('#m7EditCancel', m).onclick = () => { m7EditingNote = false; paintNotesWorkspace(m, close); });
      $('#m7EditSave', m) && ($('#m7EditSave', m).onclick = () => {
        const val = ($('#m7EditBody', m)?.value || '').trim();
        if (!val) return toast('笔记内容不能为空');
        it.text = val;
        Study.save();
        m7EditingNote = false;
        toast('笔记已更新');
        window.Report?.refresh?.();
        paintNotesWorkspace(m, close);
      });
      $('#m7AnnotSave', m) && ($('#m7AnnotSave', m).onclick = () => {
        it.note = ($('#m7AnnotIn', m)?.value || '').trim();
        Study.save();
        toast('批注已保存');
      });
      $('#m7CopyMd', m).onclick = () => {
        const md = `# ${noteTitleOf(it)}\n\n${it.text}${it.note ? `\n\n> 我的批注：${it.note}` : ''}`;
        navigator.clipboard?.writeText?.(md).then(() => toast('已复制 Markdown')).catch(() => toast('复制失败'));
      };
      $('#m7DelItem', m).onclick = () => {
        if (it.kind === 'clip') st.clips = st.clips.filter((x) => x.id !== it.id);
        else if (it.kind === 'board') st.boardNotes = st.boardNotes.filter((x) => x.id !== it.id);
        else st.studyNotes = st.studyNotes.filter((x) => x.id !== it.id);
        Study.save();
        m7Sel = null;
        m7EditingNote = false;
        toast('已删除');
        window.Report?.refresh?.();
        paintNotesWorkspace(m, close);
      };
    }

    /* 讨论桌精简 4 区块纪要交互 */
    if (selState.mode === 'disc-min' && selState.item) {
      const dm = selState.item;
      const segBy = (sid) => (dm.segs || []).find((s) => s.id === sid);
      $$('[data-mn-q]', m).forEach((btn) => {
        btn.onclick = () => {
          const box = $('.m7-mn-quotes', btn.closest('.m7-mn-item'));
          const s = segBy(btn.dataset.mnQ);
          if (!box || !s) return;
          const ex = box.querySelector(`[data-sq="${s.id}"]`);
          if (ex) return ex.remove();
          box.insertAdjacentHTML('beforeend', `<div class="m7-quote-pop" data-sq="${esc(s.id)}"><b>${esc(s.id)} · ${esc(s.name)} · ${clock(s.at)}</b><p>“${esc(s.text)}”</p></div>`);
        };
      });
      $$('.m7-mn-tx[contenteditable]', m).forEach((t) => {
        t.onblur = () => {
          const k = t.closest('.m7-mn-item')?.dataset.mk;
          if (!k) return;
          const [sec, idx] = k.split('.');
          const orig = dm.items?.[sec]?.[+idx]?.text;
          const next = t.textContent.trim();
          if (next && next !== orig) {
            dm.edited ||= {};
            dm.edited[k] = next;
            Study.save();
          }
        };
      });
      $$('[data-del-seg]', m).forEach((btn) => {
        btn.onclick = () => {
          dm.removed ||= [];
          dm.removed.push(btn.dataset.delSeg);
          if (dm.status !== 'insufficient') dm.status = 'stale';
          Study.save();
          toast('已删除该片段，引用它的条目已标示，可重新生成');
          paintNotesWorkspace(m, close);
        };
      });
      $('#m7MinConfirm', m) && ($('#m7MinConfirm', m).onclick = () => { dm.status = 'confirmed'; Study.save(); toast('纪要已确认保存'); paintNotesWorkspace(m, close); });
      $('#m7MinEdit', m) && ($('#m7MinEdit', m).onclick = () => {
        m7EditingMin = !m7EditingMin;
        if (!m7EditingMin) toast('修改已保存');
        paintNotesWorkspace(m, close);
      });
      $('#m7MinRegen', m) && ($('#m7MinRegen', m).onclick = async () => {
        const fresh = await window.Minutes?.regenerate?.(dm.id);
        if (fresh) { m7Sel = { kind: 'min', id: fresh.id }; m7EditingMin = false; paintNotesWorkspace(m, close); }
      });
      $('#m7MinExport', m) && ($('#m7MinExport', m).onclick = () => window.Minutes?.exportMd?.(dm));
      $('#m7DelMin', m) && ($('#m7DelMin', m).onclick = () => {
        Study.S.minutes = (Study.S.minutes || []).filter((x) => x.id !== dm.id);
        Study.save();
        m7Sel = null;
        m7EditingMin = false;
        toast('已删除该讨论纪要');
        window.Report?.refresh?.();
        paintNotesWorkspace(m, close);
      });
    }

    /* 知识小结 & 房聊精华交互 */
    if ((selState.mode === 'sum' || selState.mode === 'min') && selState.item) {
      const obj = selState.item;
      const isSum = selState.mode === 'sum';
      const title = isSum ? (obj.title || '知识小结') : (obj.topic || '房聊精华');
      const lines = isSum
        ? (obj.core || []).map((c) => `- ${typeof c === 'string' ? c : (c.t || c.text || '')}`)
        : (obj.conclusions || obj.points || []).map((c) => `- ${typeof c === 'string' ? c : (c.text || '')}`);
      const mdDoc = `# ${title}\n\n${lines.join('\n')}`;

      $$('[data-sum-td]', m).forEach((c) => {
        c.onchange = () => { if (obj.todos?.[+c.dataset.sumTd]) { obj.todos[+c.dataset.sumTd].done = c.checked; Study.save(); paintNotesWorkspace(m, close); } };
      });
      $$('[data-sum-src]', m).forEach((btn) => {
        btn.onclick = () => {
          const s = (obj.sources || [])[+btn.dataset.sumSrc];
          if (!s) return;
          close();
          if (s.id && obj.context) window.Research?.focusSource?.(obj.context, s.id, { fromNotes: true });
          else if (s.n) window.Research?.focus?.(s.n, { fromNotes: true });
        };
      });
      $('#m7SumCopy', m) && ($('#m7SumCopy', m).onclick = () => navigator.clipboard?.writeText?.(mdDoc).then(() => toast('已复制 Markdown')).catch(() => toast('复制失败')));
      $('#m7SumExport', m) && ($('#m7SumExport', m).onclick = () => downloadMd(title, mdDoc));
      $('#m7SumDel', m) && ($('#m7SumDel', m).onclick = () => {
        if (isSum) Study.S.summaries = (Study.S.summaries || []).filter((x) => x.id !== obj.id);
        else Study.S.minutes = (Study.S.minutes || []).filter((x) => x.id !== obj.id);
        Study.save();
        m7Sel = null;
        toast('已删除');
        window.Report?.refresh?.();
        paintNotesWorkspace(m, close);
      });
    }

    /* 通用联动：一键 +今日任务 */
    $$('[data-addtask]', m).forEach((btn) => {
      btn.onclick = () => window.App?.promoteNoteToTask?.(btn.dataset.addtask.slice(0, 36));
    });
  }

  function openWorkspace(opts = {}) {
    if (opts.tab) activeTab = opts.tab === 'summary' ? 'summary' : 'notes';
    if (opts.filter) {
      if (activeTab === 'summary') m7AiFilter = opts.filter;
      else noteFilter = opts.filter;
    }
    if (opts.id) {
      m7Sel = { kind: opts.kind || (activeTab === 'summary' ? 'sum' : 'note'), id: opts.id };
      m7Composing = false;
    }
    if (opts.compose) { activeTab = 'notes'; m7Composing = true; }
    m7EditingMin = Boolean(opts.editing);
    m7EditingNote = false;
    m7Open = true;
    modal('', (m, close) => {
      m7CloseFn = close;
      paintNotesWorkspace(m, close);
    }, 'rw-modal-shell m7-modal-shell', () => {
      m7Open = false;
      m7CloseFn = null;
      m7EditingMin = false;
      m7EditingNote = false;
    });
  }

  function refreshWorkspace() {
    const m = $('#modal');
    const mask = $('#modalMask');
    if (m7Open && m && mask && !mask.hidden && m7CloseFn) {
      paintNotesWorkspace(m, m7CloseFn);
    }
  }

  register('notes', {
    title: '笔记',
    sub: '个人笔记 · AI 纪要',
    icon: 'note',
    onOpen: (opts) => openWorkspace(opts || {}),
    render(el) {
      if (activeTab === 'summary') window.AISummary?.renderTab?.(el);
      else renderNotesTab(el);
    },
  });

  function openTab(tab = 'notes', focusId = null) {
    if (tab === 'report') return window.Report?.open?.('month');
    const targetTab = tab === 'summary' ? 'summary' : 'notes';
    openWorkspace({
      tab: targetTab,
      id: focusId || undefined,
      kind: targetTab === 'summary' ? 'sum' : 'note',
    });
  }

  /* ---------- 独立小产品：桌面便利贴（左侧 3 分区 + 所见即所得便签编辑 + 草稿永不丢失 + 好友已读/未读分层）& 房间留言板 ---------- */
  let pickColor = 'yellow';
  let pickRemind = false;
  let draftText = '';
  let composerOpen = false;
  let noteSearch = '';
  let replyToFriend = null; // { fid, name }
  let replyDraft = '';
  let openMenuId = null;
  let modalEditingId = null;
  let periodFilter = 'all';
  let dateMenuOpen = false;
  let boardFilter = 'all';   // all | checkin | help | mentions
  let pickBoardCat = 'checkin'; // checkin | help
  let atPickerOpen = false;
  let atSearch = '';
  let atScope = 'all'; // 'all' | 'room' | 'friends'
  let highlightBoardId = null;
  let activeThreadId = null;
  let commentDraft = '';
  let commentReplyTo = null; // { name, fid }
  let cmtAtOpen = false;
  let cmtAtSearch = '';
  let cmtAtScope = 'all'; // 'all' | 'room' | 'friends'
  let myDeskTab = 'mine'; // mine | remind | friends
  const BOARD_CATS = { checkin: '今日打卡', help: '求助组队' };
  const sorted = (arr) => [...arr].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.remind ? 1 : 0) - (a.remind ? 1 : 0) || (b.at || 0) - (a.at || 0));

  /* 合并「当前房间在座成员」+「我的自习搭子/好友」，支持按范围筛选与关键字搜索 */
  function mentionCandidates(query = '', scope = 'all') {
    const map = new Map();
    const peers = window.Room?.presentPeers ? Room.presentPeers() : [];
    const buddiesMap = Study.S.buddies || {};
    peers.forEach((p) => {
      if (!p || p.id === 'me') return;
      map.set(p.id, {
        id: p.id,
        name: p.name,
        outfit: p.outfit || 'base',
        inRoom: true,
        isFriend: buddiesMap[p.id] === 'friend',
      });
    });
    if (window.Room?.people) {
      Object.entries(Room.people).forEach(([id, p]) => {
        if (id === 'me') return;
        const isF = buddiesMap[id] === 'friend' || Study.isDemo();
        if (map.has(id)) {
          map.get(id).isFriend = map.get(id).isFriend || isF;
        } else if (isF) {
          map.set(id, {
            id,
            name: p.name,
            outfit: p.outfit || 'base',
            inRoom: false,
            isFriend: true,
          });
        }
      });
    }
    let list = [...map.values()].sort((a, b) => (b.inRoom ? 1 : 0) - (a.inRoom ? 1 : 0) || (b.isFriend ? 1 : 0) - (a.isFriend ? 1 : 0));
    if (scope === 'room') list = list.filter((x) => x.inRoom);
    else if (scope === 'friends') list = list.filter((x) => x.isFriend);
    const q = String(query || '').trim().toLowerCase();
    if (q) list = list.filter((x) => (x.name || '').toLowerCase().includes(q));
    return list;
  }

  function renderMentionListHTML(query, scope, attrName) {
    const cands = mentionCandidates(query, scope);
    if (!cands.length) return '<span class="nb-at-empty">没有匹配的伙伴</span>';
    return cands.map((c) => `
      <button type="button" ${attrName}="${esc(c.name)}">
        <span class="nb-at-av" style="${face(c.outfit)}"></span>
        <b>@${esc(c.name)}</b>
        <em class="nb-at-tag ${c.inRoom ? 'room' : 'friend'}">${c.inRoom ? '同房' : '好友'}</em>
      </button>`).join('');
  }

  function resolveMentionId(name) {
    if (!name || name === '我') return 'me';
    const cands = mentionCandidates();
    const hit = cands.find((c) => c.name === name);
    return hit ? hit.id : null;
  }

  function isCommentMentioningMe(c) {
    return (Array.isArray(c?.mentions) && c.mentions.includes('me')) || /@我(?:\s|$|[，。！？~])/.test(c?.text || '');
  }

  function isMentioningMe(n) {
    const selfHit = (Array.isArray(n.mentions) && n.mentions.includes('me')) || /@我(?:\s|$|[，。！？~])/.test(n.text || '');
    const cmtHit = Array.isArray(n.comments) && n.comments.some((c) => isCommentMentioningMe(c));
    return selfHit || cmtHit;
  }

  function hasUnreadMention(n) {
    const selfU = Boolean(n.unreadMention && ((Array.isArray(n.mentions) && n.mentions.includes('me')) || /@我(?:\s|$|[，。！？~])/.test(n.text || '')));
    const cmtU = Array.isArray(n.comments) && n.comments.some((c) => c.unreadMention && isCommentMentioningMe(c));
    return selfU || cmtU;
  }

  function clearNoteMentionUnread(n) {
    let changed = false;
    if (n.unreadMention) { n.unreadMention = false; changed = true; }
    if (Array.isArray(n.comments)) {
      n.comments.forEach((c) => { if (c.unreadMention) { c.unreadMention = false; changed = true; } });
    }
    return changed;
  }

  function formatNoteBody(text) {
    return esc(text || '').replace(/@([\u4e00-\u9fa5A-Za-z0-9_]+)/g, (_, nm) => {
      const fid = resolveMentionId(nm);
      return `<button type="button" class="nb-mention ${fid === 'me' ? 'is-me' : ''}" data-mname="${esc(nm)}" ${fid && fid !== 'me' ? `data-mfid="${fid}"` : ''}>@${esc(nm)}</button>`;
    });
  }

  function openStickyBoard(kind, target = null, opts = {}) {
    const st = ensureStore();
    openMenuId = null;
    modalEditingId = null;
    periodFilter = 'all';
    dateMenuOpen = false;
    boardFilter = opts.filter || 'all';
    highlightBoardId = opts.highlightId || null;
    activeThreadId = opts.openThread && opts.highlightId ? opts.highlightId : null;
    commentDraft = '';
    commentReplyTo = null;
    cmtAtOpen = false;
    atPickerOpen = false;
    noteSearch = '';
    replyToFriend = null;
    replyDraft = '';
    if (kind === 'myDesk') {
      myDeskTab = 'mine';
    }
    composerOpen = draftText.trim().length > 0;

    const render = (focusSel = null) => {
      const isMy = kind === 'myDesk';
      const isFriend = kind === 'friendDesk';
      const isBoard = kind === 'roomBoard';
      const friend = isFriend ? Room.person(target) : null;
      const roomObj = isBoard ? (target || (window.Room ? Room.activeRoom() : { id: 'perm_home', name: '我的极光小屋', type: 'permanent' })) : null;
      const isPermBoard = isBoard && roomObj.type === 'permanent';
      const arr = isMy ? st.myDesk : isFriend ? friendDeskOf(target) : roomBoardOf(roomObj.id);

      const myNotes = isMy ? arr.filter((n) => n.from === 'me') : [];
      const remindNotes = isMy ? arr.filter((n) => n.from === 'me' && n.remind) : [];
      const friendNotes = isMy ? arr.filter((n) => n.from !== 'me') : [];
      const friendUnreadNotes = friendNotes.filter((n) => n.unread);
      const friendReadNotes = friendNotes.filter((n) => !n.unread);

      const q = noteSearch.trim().toLowerCase();
      const matchQ = (n) => {
        if (!q) return true;
        const author = n.from === 'me' ? '我' : (Room.person(n.from)?.name || '');
        const dayLbl = dayGroupOf(n.at).label;
        const catLbl = n.cat ? (BOARD_CATS[n.cat] || '') : '';
        return (n.text + ' ' + author + ' ' + dayLbl + ' ' + catLbl + ' ' + (n.periodTag || '')).toLowerCase().includes(q);
      };

      const scopedArr = isMy
        ? (myDeskTab === 'mine' ? myNotes : myDeskTab === 'remind' ? remindNotes : friendNotes)
        : arr;
      const items = sorted(scopedArr).filter(matchQ);

      const days = [];
      if (isBoard) {
        const seen = new Map();
        items.forEach((n) => {
          const g = dayGroupOf(n.at);
          if (!seen.has(g.key)) {
            const entry = { ...g, count: 1 };
            seen.set(g.key, entry);
            days.push(entry);
          } else {
            seen.get(g.key).count += 1;
          }
        });
      }
      const unreadMentions = isBoard ? items.filter((n) => hasUnreadMention(n)).length : 0;
      const mentionCount = isBoard ? items.filter((n) => isMentioningMe(n)).length : 0;
      if (isBoard && boardFilter === 'mentions' && unreadMentions > 0 && !activeThreadId) {
        items.forEach((n) => clearNoteMentionUnread(n));
        Study.save();
      }
      let filtered = items;
      if (isBoard) {
        if (periodFilter !== 'all') filtered = filtered.filter((n) => dayGroupOf(n.at).key === periodFilter);
        if (boardFilter === 'mentions') filtered = filtered.filter((n) => isMentioningMe(n));
        else if (boardFilter === 'checkin') filtered = filtered.filter((n) => (n.cat || 'checkin') === 'checkin');
        else if (boardFilter === 'help') filtered = filtered.filter((n) => n.cat === 'help');
      }

      const headerTitle = isMy ? '桌面便利贴' : isFriend ? `${friend.name}的桌面便利贴` : `${roomObj.name} · 留言板`;
      const paneTitle = isMy
        ? (myDeskTab === 'mine' ? '我的便签' : myDeskTab === 'remind' ? '自我提醒' : '好友纸条')
        : isFriend ? `给${friend.name}留一张纸条` : (isPermBoard ? '永久固定房留言板' : '公共自习室留言板');
      const placeholder = isMy
        ? '写下知识点、灵感备忘或提醒自己的话…'
        : isFriend
          ? `悄悄在${friend.name}的书桌角贴一张便利贴…`
          : `在${roomObj.name}留言板留下一句打卡或打气…`;
      const sendLabel = isMy ? '贴上便签' : isFriend ? '贴在TA桌上' : '贴到留言板';
      const quicks = isMy ? [] : isFriend ? QUICK_VISIT : (isPermBoard ? QUICK_BOARD_PERM : QUICK_BOARD_PUBLIC);

      const cardHTML = (n, opts = {}) => {
        const p = Room.person(n.from);
        const isEdit = modalEditingId === n.id;
        const isMenu = openMenuId === n.id;
        const showFullDate = false;
        const isUnreadCard = isMy && n.from !== 'me' && n.unread;
        const rows = [];
        if (isMy) {
          if (n.from === 'me') {
            rows.push(`<button data-act="remind" data-id="${n.id}">${n.remind ? '取消外部红点提醒' : '设为外部红点提醒'}</button>`);
            rows.push(`<button data-act="pin" data-id="${n.id}">${n.pinned ? '取消桌角置顶' : '置顶到桌角'}</button>`);
            rows.push(`<button data-act="edit" data-id="${n.id}">编辑内容</button>`);
          } else {
            if (n.unread) rows.push(`<button data-act="read" data-id="${n.id}">标为已读</button>`);
            rows.push(`<button data-act="reply" data-fid="${n.from}">回贴一张纸条</button>`);
            rows.push(`<button data-act="visit" data-fid="${n.from}">去${esc(p.name)}书桌串门</button>`);
          }
          rows.push(`<button class="danger" data-act="tear" data-id="${n.id}">撕下</button>`);
        } else if (n.from === 'me') {
          rows.push(`<button data-act="edit" data-id="${n.id}">编辑</button>`);
          rows.push(`<button class="danger" data-act="tear" data-id="${n.id}">撕下</button>`);
        } else {
          if (isBoard) rows.push(`<button data-act="visit" data-fid="${n.from}">去${esc(p.name)}书桌串门</button>`);
          rows.push(`<button data-act="report" data-id="${n.id}">反馈内容</button>`);
        }

        const isBoardHelp = isBoard && n.cat === 'help';
        const isHl = highlightBoardId && highlightBoardId === n.id;
        const cmtCnt = Array.isArray(n.comments) ? n.comments.length : 0;
        const cmtHasAt = Array.isArray(n.comments) && n.comments.some((c) => c.unreadMention && isCommentMentioningMe(c));
        return `<div class="sticky c-${n.color || 'yellow'} ${isMenu ? 'menu-open' : ''} ${isUnreadCard ? 'is-unread' : ''} ${isHl ? 'is-focus' : ''}" data-nid="${n.id}">
          <div class="st-top">
            <div class="st-badges">
              ${isUnreadCard ? '<span class="st-new-pill">新纸条</span>' : ''}
              ${isBoard && n.cat === 'help' ? '<span class="st-cat-pill help">求助组队</span>' : ''}
              ${isBoard && isMentioningMe(n) ? '<span class="st-at-badge">@了你</span>' : ''}
              ${n.remind ? `<button type="button" class="st-rmd-dot" data-act="remind" data-id="${n.id}" title="点击完成并取消桌角小红点"><i></i>红点提醒 ×</button>` : ''}
              ${n.pinned ? '<span class="st-pin" title="已置顶到桌角">📌</span>' : ''}
              ${n.periodTag ? `<span class="st-self">${esc(n.periodTag)}</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:2px">
              ${isMy && n.from === 'me' ? `<button type="button" class="st-bell ${n.remind ? 'on' : ''}" data-act="remind" data-id="${n.id}" title="${n.remind ? '取消外部红点' : '设为桌角外部红点提醒'}">${icon('bell', 'xs')}</button>` : ''}
              <button type="button" class="st-more" data-more="${n.id}" title="更多操作">${icon('more', 'xs')}</button>
            </div>
            ${isMenu ? `<div class="st-menu glass">${rows.join('')}</div>` : ''}
          </div>
          ${isEdit ? `
            <div class="st-edit">
              <textarea class="inp" id="stEditIn" maxlength="140" rows="2">${esc(n.text)}</textarea>
              <div class="st-edit-acts">
                <button type="button" class="btn sm ghost" id="stEditCancel">取消</button>
                <button type="button" class="btn sm primary" id="stEditSave">保存</button>
              </div>
            </div>
          ` : `<div class="st-body st-body-tap" data-cmt="${n.id}" title="点击查看详情与评论">${formatNoteBody(n.text)}</div>`}
          <div class="st-foot">
            <div class="st-who"><span style="${face(p.outfit)}"></span><b>${esc(n.from === 'me' ? '我' : p.name)}</b><em>${noteTimeStr(n.at, showFullDate)}</em></div>
            <div style="display:flex;align-items:center;gap:5px">
              <button type="button" class="st-cmt-btn ${cmtCnt ? 'has-c' : ''} ${cmtHasAt ? 'has-at' : ''}" data-cmt="${n.id}" title="查看与发表评论">
                ${icon('chat', 'xs')}<span>${cmtCnt || '评论'}</span>${cmtHasAt ? '<i class="st-cmt-pip"></i>' : ''}
              </button>
              ${isUnreadCard
                ? `<button type="button" class="st-act-pill unread" data-act="read" data-id="${n.id}">收下已读</button>`
                : (isMy && n.from === 'me' && n.remind
                  ? `<button type="button" class="st-act-pill done" data-act="remind" data-id="${n.id}">${icon('check', 'xs')}消红点</button>`
                  : `<button type="button" class="st-like ${n.liked ? 'on' : ''}" data-like="${n.id}" title="轻点回应">👍${isBoard && n.likes ? ' ' + n.likes : (n.liked && !isBoard ? ' 1' : '')}</button>`)}
            </div>
          </div>
        </div>`;
      };

      let bodyHTML = '';
      if (isMy && myDeskTab === 'friends') {
        const unreadFiltered = sorted(friendUnreadNotes).filter(matchQ);
        const readFiltered = sorted(friendReadNotes).filter(matchQ);
        if (!unreadFiltered.length && !readFiltered.length) {
          bodyHTML = `<div class="nb-grid"><p class="empty" style="grid-column:1/-1">${q ? '没有匹配的好友纸条' : '还没有好友留下的纸条，去搭子书桌串串门吧～'}</p></div>`;
        } else {
          bodyHTML = `<div class="nb-scroll">
            ${unreadFiltered.length ? `
              <div class="nb-sec-bar unread">
                <span><b>新收到的纸条</b><em>${unreadFiltered.length} 条未读</em></span>
                <button type="button" class="btn sm ghost" id="nbReadAll">全部标为已读</button>
              </div>
              <div class="nb-grid-sub">${unreadFiltered.map((n) => cardHTML(n)).join('')}</div>` : ''}
            ${readFiltered.length ? `
              <div class="nb-sec-bar">
                <span><b>已读纸条</b><em>${readFiltered.length} 条</em></span>
              </div>
              <div class="nb-grid-sub">${readFiltered.map((n) => cardHTML(n)).join('')}</div>` : ''}
          </div>`;
        }
      } else if (!filtered.length) {
        const emptyText = isMy
          ? (q ? '没有找到匹配的便签' : (myDeskTab === 'mine'
            ? '还没有自己的便签，点右上角「+ 新建便签」写下第一条吧～'
            : '当前没有外显红点提醒的便签，很清爽～'))
          : isFriend
            ? `${friend.name}的桌角还是空的，留第一张纸条吧～`
            : (q ? `没有找到包含「${esc(noteSearch)}」的留言` : '这一天还没有留言，点右上角「+ 写留言」贴第一张便利贴吧～');
        bodyHTML = `<div class="nb-grid"><p class="empty" style="grid-column:1/-1">${emptyText}</p></div>`;
      } else if (isBoard) {
        const groups = [], map = new Map();
        filtered.forEach((n) => {
          const g = dayGroupOf(n.at);
          if (!map.has(g.key)) { const entry = { key: g.key, label: g.label, items: [] }; map.set(g.key, entry); groups.push(entry); }
          map.get(g.key).items.push(n);
        });
        bodyHTML = `<div class="nb-scroll">${groups.map((g) => `
          <div class="nb-period-h"><span>${esc(g.label)}</span><small>${g.items.length} 张</small></div>
          <div class="nb-grid-sub nb-wall-3">${g.items.map((n) => cardHTML(n)).join('')}</div>
        `).join('')}</div>`;
      } else {
        bodyHTML = `<div class="nb-grid ${isFriend ? 'nb-wall-3' : ''}">${filtered.map((n) => cardHTML(n)).join('')}</div>`;
      }

      const threadNote = activeThreadId ? arr.find((x) => x.id === activeThreadId) : null;
      if (activeThreadId && !threadNote) activeThreadId = null;
      if (threadNote) {
        let dirty = clearNoteMentionUnread(threadNote);
        if (isMy && threadNote.from !== 'me' && threadNote.unread) { threadNote.unread = false; dirty = true; }
        if (dirty) { Study.save(); syncDesk(); }
      }

      const threadHTML = threadNote ? (() => {
        const tp = Room.person(threadNote.from);
        const cmts = Array.isArray(threadNote.comments) ? threadNote.comments : [];
        return `
          <div class="nb-thread-bar">
            <button type="button" class="nb-thread-back" id="nbThreadBack">${icon('chev-left', 'xs')}返回${isBoard ? '留言板' : '便利贴墙'}</button>
            <span class="nb-thread-meta">${esc(dayGroupOf(threadNote.at).label)} ${clock(threadNote.at)}</span>
          </div>
          <div class="nb-thread-split">
            <div class="nb-thread-paper sticky c-${threadNote.color || 'yellow'}">
              <div class="st-top">
                <div class="st-badges">
                  ${isBoard && threadNote.cat === 'help' ? '<span class="st-cat-pill help">求助组队</span>' : ''}
                  ${isBoard && isMentioningMe(threadNote) ? '<span class="st-at-badge">@了你</span>' : ''}
                  ${threadNote.periodTag ? `<span class="st-self">${esc(threadNote.periodTag)}</span>` : ''}
                </div>
              </div>
              <div class="st-body">${formatNoteBody(threadNote.text)}</div>
              <div class="st-foot">
                <div class="st-who"><span style="${face(tp.outfit)}"></span><b>${esc(threadNote.from === 'me' ? '我' : tp.name)}</b><em>${clock(threadNote.at)}</em></div>
                <div class="st-thread-ops">
                  <button type="button" class="st-save-note" id="nbSaveOrigNote" title="把这条便签收进个人笔记">${icon('pen', 'xs')}收进笔记</button>
                  ${isBoard && threadNote.cat === 'help' && !window.Room?.isSolo?.() ? `<button type="button" class="st-save-note is-disc" id="nbHelpDisc" title="围绕这条求助发起语音讨论">${icon('mic', 'xs')}发起讨论</button>` : ''}
                  <button type="button" class="st-like ${threadNote.liked ? 'on' : ''}" data-like="${threadNote.id}">👍${isBoard && threadNote.likes ? ' ' + threadNote.likes : (threadNote.liked && !isBoard ? ' 1' : '')}</button>
                </div>
              </div>
            </div>

            <div class="nb-cmt-pane">
              <div class="nb-cmt-head">
                <b>全部评论 <em>${cmts.length}</em></b>
                <small>点「回复」@ 伙伴，或「收进笔记」留存干货</small>
              </div>
              <div class="nb-cmt-list" id="nbCmtList">
                ${cmts.length ? cmts.map((c) => {
                  const cp = Room.person(c.from);
                  const cname = c.from === 'me' ? '我' : cp.name;
                  return `<div class="nb-cmt-item ${c.from === 'me' ? 'is-me' : ''}">
                    <span class="nb-cmt-av" style="${face(cp.outfit)}"></span>
                    <div class="nb-cmt-body">
                      <div class="nb-cmt-meta">
                        <b>${esc(cname)}</b>
                        ${c.replyToName ? `<span class="nb-cmt-rto">回复 <em>@${esc(c.replyToName)}</em></span>` : ''}
                        <time>${clock(c.at)}</time>
                        <span class="nb-cmt-ops">
                          <button type="button" data-csave="${c.id}" title="把这条评论收进个人笔记">收进笔记</button>
                          ${c.from !== 'me' ? `<button type="button" data-creply="${esc(cname)}" data-crfid="${esc(c.from)}">回复</button>` : `<button type="button" class="danger" data-cdel="${c.id}">删除</button>`}
                        </span>
                      </div>
                      <div class="nb-cmt-txt">${formatNoteBody(c.text)}</div>
                    </div>
                  </div>`;
                }).join('') : '<p class="nb-cmt-empty">还没有评论，来写第一句回应吧～</p>'}
              </div>

              <div class="nb-cmt-compose">
                ${commentReplyTo ? `
                  <div class="nb-cmt-rbar">
                    <span>正在回复 <b>@${esc(commentReplyTo.name)}</b></span>
                    <button type="button" id="nbCmtRClr">${icon('x', 'xs')}</button>
                  </div>` : ''}
                ${cmtAtOpen ? `
                  <div class="nb-cmt-atpick is-searchable">
                    <div class="nb-at-bar">
                      <input class="nb-at-search" id="nbCmtAtSearch" maxlength="16" placeholder="搜索同房成员或好友…" value="${esc(cmtAtSearch)}">
                      <div class="nb-at-tabs">
                        <button type="button" class="${cmtAtScope === 'all' ? 'on' : ''}" data-catsc="all">全部</button>
                        <button type="button" class="${cmtAtScope === 'room' ? 'on' : ''}" data-catsc="room">同房</button>
                        <button type="button" class="${cmtAtScope === 'friends' ? 'on' : ''}" data-catsc="friends">好友</button>
                      </div>
                    </div>
                    <div class="nb-at-grid" id="nbCmtAtList">
                      ${renderMentionListHTML(cmtAtSearch, cmtAtScope, 'data-cmtat')}
                    </div>
                  </div>` : ''}
                <div class="nb-cmt-inrow">
                  <button type="button" class="nb-cmt-atbtn ${cmtAtOpen ? 'on' : ''}" id="nbCmtAtBtn" title="@ 提及伙伴">@</button>
                  <input class="inp" id="nbCmtIn" maxlength="140" placeholder="${commentReplyTo ? `回复 @${esc(commentReplyTo.name)}…` : '写一条评论，点 @ 可提及伙伴…'}" value="${esc(commentDraft)}">
                  <button type="button" class="btn sm primary" id="nbCmtSend">发送</button>
                </div>
              </div>
            </div>
          </div>`;
      })() : '';

      const showComposer = !threadNote && (isMy ? (composerOpen && myDeskTab !== 'friends') : composerOpen);

      modal(`
        <div class="nb-head nb-head-pro">
          <div class="nb-h-left">
            <h2>${icon('note')}${esc(headerTitle)}${isBoard ? `<span class="tag">${isPermBoard ? '固定房' : '公共房'}</span>` : ''}</h2>
          </div>
          <div class="nb-h-right">
            ${isMy || isBoard ? `
              <div class="nb-search-mini">
                ${icon('search', 'xs')}
                <input id="nbSearchIn" maxlength="20" placeholder="${isBoard ? '搜索留言、伙伴或日期…' : '搜索便签…'}" value="${esc(noteSearch)}">
                ${noteSearch ? `<button type="button" class="nb-sclr" id="nbSearchClr">${icon('x', 'xs')}</button>` : ''}
              </div>` : ''}
            <button type="button" class="btn sm primary" id="nbToggleCompose">${isMy
              ? (composerOpen && myDeskTab !== 'friends' ? '收起编辑' : '+ 新建便签')
              : (composerOpen ? '收起' : (isFriend ? '+ 贴一张' : '+ 写留言'))}</button>
            <button class="icon-btn sm" id="nbClose" title="关闭">${icon('x', 'xs')}</button>
          </div>
        </div>

        <div class="nb-product ${isMy ? 'with-nav' : ''}">
          ${isMy ? `
            <nav class="nb-left-nav" aria-label="便签分区">
              <button type="button" class="nb-nav-item ${myDeskTab === 'mine' ? 'on' : ''}" data-dtab="mine">
                ${icon('note', 'sm')}
                <span class="nb-nav-lbl">我的便签</span>
                <em class="nb-nav-cnt">${myNotes.length}</em>
              </button>
              <button type="button" class="nb-nav-item ${myDeskTab === 'remind' ? 'on' : ''}" data-dtab="remind">
                ${icon('bell', 'sm')}
                <span class="nb-nav-lbl">自我提醒</span>
                ${remindNotes.length ? `<i class="nb-nav-dot"></i><em class="nb-nav-cnt">${remindNotes.length}</em>` : '<em class="nb-nav-cnt">0</em>'}
              </button>
              <button type="button" class="nb-nav-item ${myDeskTab === 'friends' ? 'on' : ''}" data-dtab="friends">
                ${icon('chat', 'sm')}
                <span class="nb-nav-lbl">好友纸条</span>
                ${friendUnreadNotes.length ? `<i class="nb-nav-dot"></i><em class="nb-nav-cnt unread">${friendUnreadNotes.length}</em>` : `<em class="nb-nav-cnt">${friendNotes.length}</em>`}
              </button>
              <div class="nb-nav-foot">
                <small>书桌角小红点仅在「未读好友纸条」或「自我提醒」有项时亮起</small>
              </div>
            </nav>` : ''}

          <div class="nb-main-pane">
            ${threadNote ? threadHTML : `
            ${isMy ? `<div class="nb-pane-bar"><b>${esc(paneTitle)}</b><small>${myDeskTab === 'mine' ? '个人知识点与备忘，不与好友留言混排' : myDeskTab === 'remind' ? '正在桌角亮小红点提醒自己的便签' : '按未读 / 已读清晰分层，拆完才消红点'}</small></div>` : ''}

            ${replyToFriend ? `
              <div class="nb-reply-box c-${pickColor}">
                <div class="nb-reply-top">
                  <b>回贴给 ${esc(replyToFriend.name)} 的书桌</b>
                  <button type="button" class="icon-btn sm" id="nbReplyClose">${icon('x', 'xs')}</button>
                </div>
                <textarea class="nb-paper-ta" id="nbReplyIn" rows="2" maxlength="140" placeholder="悄悄贴在 ${esc(replyToFriend.name)} 的书桌角…">${esc(replyDraft)}</textarea>
                <div class="nb-paper-foot">
                  <div class="nb-colors" id="nbReplyColors">
                    ${COLORS.map(([k, lbl, hex]) => `<button type="button" class="nb-c ${pickColor === k ? 'on' : ''}" data-rc="${k}" style="background:${hex}" title="${lbl}"></button>`).join('')}
                  </div>
                  <button type="button" class="btn sm primary" id="nbReplySend">贴到TA桌上</button>
                </div>
              </div>` : ''}

            ${showComposer ? `
              <div class="nb-compose-wrap ${isBoard ? 'with-side' : ''}">
                <div class="nb-sticky-draft c-${pickColor}">
                  <textarea class="nb-paper-ta" id="nbInput" rows="4" maxlength="140" placeholder="${esc(isBoard ? '写一张便利贴，输入 @ 可提及伙伴…' : placeholder)}">${esc(draftText)}</textarea>
                  <div class="nb-paper-foot">
                    <div class="nb-colors" id="nbColors" title="选择便签纸色">
                      ${COLORS.map(([k, lbl, hex]) => `<button type="button" class="nb-c ${pickColor === k ? 'on' : ''}" data-c="${k}" style="background:${hex}" title="${lbl}"></button>`).join('')}
                    </div>
                    <div class="nb-paper-acts">
                      ${isMy
                        ? `<button type="button" class="nb-rmd-toggle ${pickRemind || myDeskTab === 'remind' ? 'on' : ''}" id="nbRemindToggle" title="勾选后在书桌外部亮小红点提醒自己"><i></i>${pickRemind || myDeskTab === 'remind' ? '桌角亮红点' : '红点提醒'}</button>`
                        : ''}
                      <span class="nb-char">${draftText.length}/140</span>
                      <button type="button" class="btn sm primary" id="nbSend">${sendLabel}</button>
                    </div>
                  </div>
                </div>
                ${isBoard ? `
                  <div class="nb-compose-side">
                    <div class="nb-cs-row">
                      <small>类型</small>
                      <div class="nb-cat-pick">
                        <button type="button" class="${pickBoardCat === 'checkin' ? 'on' : ''}" data-bcat="checkin">今日打卡</button>
                        <button type="button" class="${pickBoardCat === 'help' ? 'on' : ''}" data-bcat="help">求助组队</button>
                      </div>
                    </div>
                    <div class="nb-cs-row">
                      <div class="nb-at-head-row">
                        <small>@ 提及伙伴</small>
                        <div class="nb-at-tabs">
                          <button type="button" class="${atScope === 'all' ? 'on' : ''}" data-atsc="all">全部</button>
                          <button type="button" class="${atScope === 'room' ? 'on' : ''}" data-atsc="room">同房</button>
                          <button type="button" class="${atScope === 'friends' ? 'on' : ''}" data-atsc="friends">好友</button>
                        </div>
                      </div>
                      <input class="nb-at-search" id="nbAtSearch" maxlength="16" placeholder="搜索当前房间成员或好友…" value="${esc(atSearch)}">
                      <div class="nb-at-list" id="nbAtList">
                        ${renderMentionListHTML(atSearch, atScope, 'data-atpick')}
                      </div>
                    </div>
                    ${quicks.length ? `
                      <div class="nb-cs-row">
                        <small>快捷填入</small>
                        <div class="nb-quick">${quicks.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
                      </div>` : ''}
                  </div>` : (quicks.length ? `<div class="nb-compose-side"><div class="nb-cs-row"><small>快捷纸条</small><div class="nb-quick">${quicks.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div></div>` : '')}
              </div>` : ''}

            ${isBoard ? `
              <div class="nb-board-bar">
                <div class="nb-board-left">
                  <div class="nb-date-dd ${dateMenuOpen ? 'open' : ''}" id="nbDateDd">
                    <button type="button" class="nb-date-btn ${periodFilter !== 'all' ? 'on' : ''}" id="nbDateBtn">
                      ${icon('calendar', 'xs')}
                      <span>${esc(periodFilter === 'all' ? '全部日期' : (days.find((d) => d.key === periodFilter)?.label || periodFilter))}</span>
                      ${icon('chev-down', 'xs')}
                    </button>
                    ${dateMenuOpen ? `
                      <div class="nb-date-menu glass" id="nbDateMenu">
                        <button type="button" data-p="all" class="${periodFilter === 'all' ? 'on' : ''}">
                          <span>全部日期</span><em>${items.length} 张</em>
                        </button>
                        ${days.map((d) => `
                          <button type="button" data-p="${d.key}" class="${periodFilter === d.key ? 'on' : ''}">
                            <span>${esc(d.label)}</span><em>${d.count} 张</em>
                          </button>`).join('')}
                      </div>` : ''}
                  </div>
                  ${periodFilter !== 'all' ? `<button type="button" class="nb-date-clr" id="nbDateClr" title="查看全部日期">重置日期</button>` : ''}
                  <button type="button" class="nb-jump-btn" id="nbJumpEdge" title="一键滑到底部 / 回到顶部">${icon('chev-down', 'xs')}<span>直达底部</span></button>
                </div>
                <div class="nb-board-tabs" id="nbBoardTabs">
                  <button type="button" data-bf="all" class="${boardFilter === 'all' ? 'on' : ''}">全部</button>
                  <button type="button" data-bf="checkin" class="${boardFilter === 'checkin' ? 'on' : ''}">打卡</button>
                  <button type="button" data-bf="help" class="${boardFilter === 'help' ? 'on' : ''}">求助</button>
                  <button type="button" data-bf="mentions" class="${boardFilter === 'mentions' ? 'on' : ''}">@我的${mentionCount ? ` ${mentionCount}` : ''}${unreadMentions ? '<i class="nb-bf-pip"></i>' : ''}</button>
                </div>
              </div>` : ''}

            ${bodyHTML}
            `}
          </div>
        </div>`, (m, close) => {
        stopKeys(m);
        $('#nbClose', m).onclick = close;

        // 实时同步输入草稿，彻底根除「换色/切状态清空已输入内容」Bug
        const inp = $('#nbInput', m);
        if (inp) {
          inp.oninput = (e) => {
            draftText = e.target.value;
            const ch = $('.nb-char', m);
            if (ch) ch.textContent = `${draftText.length}/140`;
          };
          inp.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey || !e.shiftKey) && e.key === 'Enter') { e.preventDefault(); submit(); }
          });
        }
        $('#nbAtBtn', m) && ($('#nbAtBtn', m).onclick = () => { atPickerOpen = !atPickerOpen; render('#nbInput'); });
        $$('[data-bcat]', m).forEach((b) => (b.onclick = () => { pickBoardCat = b.dataset.bcat; render('#nbInput'); }));
        const bindAtPickButtons = () => {
          $$('[data-atpick]', m).forEach((b) => (b.onclick = () => {
            const nm = b.dataset.atpick;
            draftText = draftText.endsWith('@') ? `${draftText}${nm} ` : `${draftText}${draftText && !draftText.endsWith(' ') ? ' ' : ''}@${nm} `;
            atPickerOpen = false;
            atSearch = '';
            render('#nbInput');
          }));
        };
        bindAtPickButtons();
        const atSearchIn = $('#nbAtSearch', m);
        if (atSearchIn) {
          let atIme = false;
          const refreshAtList = () => {
            const box = $('#nbAtList', m);
            if (box) { box.innerHTML = renderMentionListHTML(atSearch, atScope, 'data-atpick'); bindAtPickButtons(); }
          };
          atSearchIn.addEventListener('compositionstart', () => { atIme = true; });
          atSearchIn.addEventListener('compositionend', (e) => { atIme = false; atSearch = e.target.value; refreshAtList(); });
          atSearchIn.oninput = (e) => { if (atIme || e.isComposing) return; atSearch = e.target.value; refreshAtList(); };
        }
        $$('[data-atsc]', m).forEach((b) => (b.onclick = () => {
          atScope = b.dataset.atsc;
          $$('[data-atsc]', m).forEach((x) => x.classList.toggle('on', x.dataset.atsc === atScope));
          const box = $('#nbAtList', m);
          if (box) { box.innerHTML = renderMentionListHTML(atSearch, atScope, 'data-atpick'); bindAtPickButtons(); }
        }));
        $$('[data-bf]', m).forEach((b) => (b.onclick = () => {
          boardFilter = b.dataset.bf;
          highlightBoardId = null;
          render();
        }));
        $$('[data-cmt]', m).forEach((b) => (b.onclick = (e) => {
          if (e.target.closest('[data-mfid]')) return;
          e.stopPropagation();
          activeThreadId = b.dataset.cmt;
          commentDraft = '';
          commentReplyTo = null;
          cmtAtOpen = false;
          openMenuId = null;
          render('#nbCmtIn');
        }));
        $('#nbThreadBack', m) && ($('#nbThreadBack', m).onclick = () => {
          activeThreadId = null;
          commentDraft = '';
          commentReplyTo = null;
          cmtAtOpen = false;
          render();
        });
        const cmtListEl = $('#nbCmtList', m);
        if (cmtListEl) cmtListEl.scrollTop = cmtListEl.scrollHeight;
        const cmtIn = $('#nbCmtIn', m);
        const sendComment = () => {
          if (!threadNote) return;
          const txt = commentDraft.trim();
          if (!txt) return toast('先写一句评论吧');
          if (!Array.isArray(threadNote.comments)) threadNote.comments = [];
          const mentionedNames = [...txt.matchAll(/@([\u4e00-\u9fa5A-Za-z0-9_]+)/g)].map((x) => x[1]);
          if (commentReplyTo && !mentionedNames.includes(commentReplyTo.name)) mentionedNames.unshift(commentReplyTo.name);
          const mentions = mentionedNames.map(resolveMentionId).filter(Boolean);
          threadNote.comments.push({
            id: 'cm_' + Date.now(),
            from: 'me',
            replyToName: commentReplyTo ? commentReplyTo.name : '',
            text: txt,
            mentions,
            at: Date.now(),
          });
          commentDraft = '';
          commentReplyTo = null;
          cmtAtOpen = false;
          Study.save(); syncDesk();
          if (mentionedNames.length && isBoard) {
            window.Room?.pushFeed?.(`你在留言板评论里 @了 ${mentionedNames.map((nm) => `@${nm}`).join(' ')}`, { act: 'board', targetId: threadNote.id, openThread: true, actLabel: '看评论' });
          }
          toast(mentionedNames.length ? `已评论并通知 @${mentionedNames[0]}` : '评论已发送');
          render('#nbCmtIn');
        };
        if (cmtIn) {
          cmtIn.oninput = (e) => { commentDraft = e.target.value; };
          cmtIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendComment(); } });
        }
        $('#nbCmtSend', m) && ($('#nbCmtSend', m).onclick = sendComment);
        $('#nbCmtAtBtn', m) && ($('#nbCmtAtBtn', m).onclick = () => { cmtAtOpen = !cmtAtOpen; cmtAtSearch = ''; render(cmtAtOpen ? '#nbCmtAtSearch' : '#nbCmtIn'); });
        $('#nbCmtRClr', m) && ($('#nbCmtRClr', m).onclick = () => { commentReplyTo = null; render('#nbCmtIn'); });
        const bindCmtAtButtons = () => {
          $$('[data-cmtat]', m).forEach((b) => (b.onclick = () => {
            const nm = b.dataset.cmtat;
            commentDraft = `${commentDraft}${commentDraft && !commentDraft.endsWith(' ') ? ' ' : ''}@${nm} `;
            cmtAtOpen = false;
            cmtAtSearch = '';
            render('#nbCmtIn');
          }));
        };
        bindCmtAtButtons();
        const cmtAtIn = $('#nbCmtAtSearch', m);
        if (cmtAtIn) {
          let cIme = false;
          const refreshCmtAt = () => {
            const box = $('#nbCmtAtList', m);
            if (box) { box.innerHTML = renderMentionListHTML(cmtAtSearch, cmtAtScope, 'data-cmtat'); bindCmtAtButtons(); }
          };
          cmtAtIn.addEventListener('compositionstart', () => { cIme = true; });
          cmtAtIn.addEventListener('compositionend', (e) => { cIme = false; cmtAtSearch = e.target.value; refreshCmtAt(); });
          cmtAtIn.oninput = (e) => { if (cIme || e.isComposing) return; cmtAtSearch = e.target.value; refreshCmtAt(); };
        }
        $$('[data-catsc]', m).forEach((b) => (b.onclick = () => {
          cmtAtScope = b.dataset.catsc;
          $$('[data-catsc]', m).forEach((x) => x.classList.toggle('on', x.dataset.catsc === cmtAtScope));
          const box = $('#nbCmtAtList', m);
          if (box) { box.innerHTML = renderMentionListHTML(cmtAtSearch, cmtAtScope, 'data-cmtat'); bindCmtAtButtons(); }
        }));
        $$('[data-creply]', m).forEach((b) => (b.onclick = () => {
          commentReplyTo = { name: b.dataset.creply, fid: b.dataset.crfid };
          render('#nbCmtIn');
        }));
        $$('[data-cdel]', m).forEach((b) => (b.onclick = () => {
          if (!threadNote || !Array.isArray(threadNote.comments)) return;
          threadNote.comments = threadNote.comments.filter((c) => c.id !== b.dataset.cdel);
          Study.save(); syncDesk();
          toast('已删除评论');
          render();
        }));
        $('#nbSaveOrigNote', m) && ($('#nbSaveOrigNote', m).onclick = () => {
          if (!threadNote) return;
          const who = threadNote.from === 'me' ? '我' : (Room.person(threadNote.from)?.name || '伙伴');
          addBoardNote({ text: threadNote.text, author: who, origin: isBoard ? `${roomObj.name}留言板` : '桌面便利贴' });
        });
        $('#nbHelpDisc', m) && ($('#nbHelpDisc', m).onclick = () => {
          if (!threadNote) return;
          close();
          window.Room?.startDiscussionWithTopic?.({
            topic: threadNote.text.replace(/@[\u4e00-\u9fa5A-Za-z0-9_]+\s*/g, '').trim().slice(0, 28) || '留言板求助讨论',
            source: { n: 1, title: `${roomObj.name} · 求助贴`, para: threadNote.text, author: threadNote.from === 'me' ? '我' : (Room.person(threadNote.from)?.name || '伙伴') },
            sceneTag: '求助答疑',
          });
        });
        $$('[data-csave]', m).forEach((b) => (b.onclick = () => {
          const c = (threadNote?.comments || []).find((x) => x.id === b.dataset.csave);
          if (!c) return;
          const cname = c.from === 'me' ? '我' : (Room.person(c.from)?.name || '伙伴');
          addBoardNote({ text: c.text, author: cname, origin: isBoard ? '留言板评论' : '便利贴评论' });
        }));
        $$('[data-mfid]', m).forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          close();
          window.Room?.openFriendCard(b.dataset.mfid);
        }));
        const rInp = $('#nbReplyIn', m);
        if (rInp) {
          rInp.oninput = (e) => { replyDraft = e.target.value; };
          rInp.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey || !e.shiftKey) && e.key === 'Enter') { e.preventDefault(); sendReply(); }
          });
        }
        const sInp = $('#nbSearchIn', m);
        if (sInp) {
          let ime = false;
          sInp.addEventListener('compositionstart', () => { ime = true; });
          sInp.addEventListener('compositionend', (e) => { ime = false; noteSearch = e.target.value; render('#nbSearchIn'); });
          sInp.oninput = (e) => { if (ime || e.isComposing) return; noteSearch = e.target.value; render('#nbSearchIn'); };
        }
        $('#nbSearchClr', m) && ($('#nbSearchClr', m).onclick = () => { noteSearch = ''; render('#nbSearchIn'); });

        $('#nbToggleCompose', m) && ($('#nbToggleCompose', m).onclick = () => {
          activeThreadId = null;
          if (isMy && myDeskTab === 'friends') { myDeskTab = 'mine'; composerOpen = true; }
          else composerOpen = !composerOpen;
          replyToFriend = null;
          render(composerOpen ? '#nbInput' : null);
        });

        $$('[data-dtab]', m).forEach((b) => (b.onclick = () => {
          activeThreadId = null;
          myDeskTab = b.dataset.dtab;
          pickRemind = myDeskTab === 'remind';
          openMenuId = null; modalEditingId = null;
          if (myDeskTab !== 'friends') replyToFriend = null;
          render();
        }));

        $('#nbRemindToggle', m) && ($('#nbRemindToggle', m).onclick = () => {
          pickRemind = !(pickRemind || myDeskTab === 'remind');
          if (!pickRemind && myDeskTab === 'remind') myDeskTab = 'mine';
          render('#nbInput');
        });

        m.addEventListener('click', (e) => {
          let dirty = false;
          if (openMenuId && !e.target.closest('.st-more,.st-menu')) { openMenuId = null; dirty = true; }
          if (dateMenuOpen && !e.target.closest('#nbDateDd')) { dateMenuOpen = false; dirty = true; }
          if (dirty) render();
        });

        $('#nbDateBtn', m) && ($('#nbDateBtn', m).onclick = (e) => {
          e.stopPropagation();
          dateMenuOpen = !dateMenuOpen;
          render();
        });
        $('#nbDateClr', m) && ($('#nbDateClr', m).onclick = () => { periodFilter = 'all'; dateMenuOpen = false; render(); });
        $$('#nbDateMenu button[data-p]', m).forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          periodFilter = b.dataset.p;
          dateMenuOpen = false;
          render();
        }));
        const scEl = $('.nb-scroll', m);
        const jumpBtn = $('#nbJumpEdge', m);
        if (jumpBtn && scEl) {
          const syncJumpLbl = () => {
            const atBottom = scEl.scrollTop + scEl.clientHeight >= scEl.scrollHeight - 24;
            const sp = $('span', jumpBtn);
            if (sp) sp.textContent = atBottom ? '回到顶部' : '直达底部';
            jumpBtn.classList.toggle('is-bottom', atBottom);
          };
          scEl.addEventListener('scroll', syncJumpLbl, { passive: true });
          jumpBtn.onclick = () => {
            const atBottom = scEl.scrollTop + scEl.clientHeight >= scEl.scrollHeight - 24;
            scEl.scrollTo({ top: atBottom ? 0 : scEl.scrollHeight, behavior: 'smooth' });
          };
          setTimeout(syncJumpLbl, 30);
        }

        $$('#nbColors button[data-c]', m).forEach((b) => (b.onclick = () => {
          pickColor = b.dataset.c;
          render('#nbInput');
        }));
        $$('#nbReplyColors button', m).forEach((b) => (b.onclick = () => {
          pickColor = b.dataset.rc;
          render('#nbReplyIn');
        }));
        $$('.nb-quick button', m).forEach((b) => (b.onclick = () => {
          draftText = b.dataset.q;
          render('#nbInput');
        }));

        $('#nbReadAll', m) && ($('#nbReadAll', m).onclick = () => {
          st.myDesk.forEach((n) => { if (n.from !== 'me' && n.unread) n.unread = false; });
          Study.save(); syncDesk();
          toast('已将全部好友纸条标为已读');
          render();
        });

        const sendReply = () => {
          if (!replyToFriend) return;
          const text = replyDraft.trim();
          if (!text) return toast('先写一句回贴吧');
          const desk = friendDeskOf(replyToFriend.fid);
          desk.unshift({ id: 'n' + Date.now(), kind: 'social', from: 'me', color: pickColor, text, at: Date.now(), pinned: false, liked: false });
          st.friendDesks[replyToFriend.fid] = desk.slice(0, 20);
          const name = replyToFriend.name;
          replyDraft = '';
          replyToFriend = null;
          Study.save(); syncDesk();
          toast(`已悄悄把纸条回贴到${name}的书桌角`);
          render();
        };
        $('#nbReplyClose', m) && ($('#nbReplyClose', m).onclick = () => { replyToFriend = null; render(); });
        $('#nbReplySend', m) && ($('#nbReplySend', m).onclick = sendReply);

        const submit = () => {
          const text = draftText.trim();
          if (!text) return toast('先写一句话再贴上吧');
          const id = 'n' + Date.now();
          if (isMy) {
            const asRemind = pickRemind || myDeskTab === 'remind';
            st.myDesk.unshift({ id, kind: 'self', from: 'me', color: pickColor, text, at: Date.now(), unread: false, remind: asRemind, pinned: false, liked: false });
            st.myDesk = st.myDesk.slice(0, 30);
            draftText = '';
            pickRemind = myDeskTab === 'remind';
            composerOpen = false;
            Study.save(); syncDesk();
            toast(asRemind ? '已贴上并在书桌角亮小红点提醒' : '已贴入「我的便签」');
            render();
          } else if (isFriend) {
            const desk = friendDeskOf(target);
            desk.unshift({ id, kind: 'social', from: 'me', color: pickColor, text, at: Date.now(), pinned: false, liked: false });
            st.friendDesks[target] = desk.slice(0, 20);
            draftText = '';
            composerOpen = false;
            Study.save(); syncDesk(); toast(`已悄悄贴在${friend.name}的书桌角`); render();
          } else {
            const bd = roomBoardOf(roomObj.id);
            const mentionedNames = [...text.matchAll(/@([\u4e00-\u9fa5A-Za-z0-9_]+)/g)].map((x) => x[1]);
            const mentions = mentionedNames.map(resolveMentionId).filter(Boolean);
            bd.unshift({ id, from: 'me', color: pickColor, cat: pickBoardCat, text, mentions, at: Date.now(), likes: 0, liked: false });
            st.roomBoards[roomObj.id] = bd.slice(0, isPermBoard ? 80 : 48);
            draftText = '';
            composerOpen = false;
            atPickerOpen = false;
            periodFilter = 'all';
            boardFilter = 'all';
            Study.save(); syncDesk();
            if (mentionedNames.length) {
              window.Room?.pushFeed?.(`你在留言板 @了 ${mentionedNames.map((n) => `@${n}`).join(' ')}`, { act: 'board', targetId: id, actLabel: '去看看' });
            }
            toast(mentionedNames.length ? `已贴上并通知 @${mentionedNames[0]}` : `已贴到${roomObj.name}留言板`);
            render();
          }
        };
        $('#nbSend', m) && ($('#nbSend', m).onclick = submit);

        $$('[data-like]', m).forEach((b) => (b.onclick = () => {
          const it = arr.find((x) => x.id === b.dataset.like);
          if (!it) return;
          it.liked = !it.liked;
          if (isBoard) it.likes = Math.max(0, (it.likes || 0) + (it.liked ? 1 : -1));
          Study.save(); render();
        }));
        $$('[data-more]', m).forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          openMenuId = openMenuId === b.dataset.more ? null : b.dataset.more;
          render();
        }));
        $$('[data-act]', m).forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          const act = b.dataset.act, id = b.dataset.id;
          openMenuId = null;
          if (act === 'read') {
            const it = arr.find((x) => x.id === id);
            if (it && it.unread) {
              it.unread = false;
              Study.save(); syncDesk();
              toast('已收下纸条');
            }
            render();
          } else if (act === 'reply') {
            const fid = b.dataset.fid;
            const fp = Room.person(fid);
            replyToFriend = { fid, name: fp?.name || '好友' };
            render('#nbReplyIn');
          } else if (act === 'remind') {
            const it = arr.find((x) => x.id === id);
            if (it) {
              it.remind = !it.remind;
              Study.save(); syncDesk();
              toast(it.remind ? '已设为桌角小红点提醒' : '已完成并消掉红点');
            }
            render();
          } else if (act === 'pin') {
            const it = arr.find((x) => x.id === id);
            if (it) {
              const next = !it.pinned;
              arr.forEach((x) => { x.pinned = false; });
              it.pinned = next;
              Study.save(); syncDesk();
              toast(next ? '已置顶到书桌角展示' : '已取消置顶');
            }
            render();
          } else if (act === 'edit') { modalEditingId = id; render(); }
          else if (act === 'tear') {
            const idx = arr.findIndex((x) => x.id === id);
            if (idx >= 0) arr.splice(idx, 1);
            Study.save(); syncDesk(); toast('已撕下便利贴'); render();
          } else if (act === 'visit') { close(); App.visitFriend(b.dataset.fid); }
          else if (act === 'report') { toast('已收到反馈'); render(); }
        }));
        if (modalEditingId) {
          $('#stEditCancel', m).onclick = () => { modalEditingId = null; render(); };
          $('#stEditSave', m).onclick = () => {
            const val = $('#stEditIn', m).value.trim();
            if (!val) return toast('便签内容不能为空');
            const it = arr.find((x) => x.id === modalEditingId);
            if (it) it.text = val.slice(0, 140);
            modalEditingId = null;
            Study.save(); syncDesk(); toast('已更新便利贴'); render();
          };
        }

        if (focusSel) {
          const fe = $(focusSel, m);
          if (fe) {
            fe.focus();
            const len = fe.value?.length || 0;
            try { fe.setSelectionRange(len, len); } catch (e) {}
          }
        }
      }, 'wide');
    };
    render();
  }

  const openMyDesk = () => openStickyBoard('myDesk');
  const openFriendDesk = (fid) => openStickyBoard('friendDesk', fid);
  const openRoomBoard = (roomObj, opts = {}) => openStickyBoard('roomBoard', roomObj || (window.Room ? Room.activeRoom() : null), opts);

  /* 场景实体热区：便签/留言板完全独立，不和「笔记」或「房间」抽屉耦合 */
  document.getElementById('deskNotesHit')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (window.App && App.visiting) openFriendDesk(App.visiting);
    else openMyDesk();
  });
  document.getElementById('roomBoardHit')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openRoomBoard();
  });

  syncDesk();
  return {
    openTab,
    openWorkspace,
    closeWorkspace: () => { if (m7Open && m7CloseFn) m7CloseFn(); },
    refreshWorkspace,
    isWorkspaceOpen: () => m7Open,
    openMyDesk,
    openFriendDesk,
    openRoomBoard,
    roomBoardOf,
    syncDesk,
    roomCount,
    add,
    addClip,
    addStudyNote,
    addBoardNote,
    list,
    listByDay,
    countSince,
    currentTab: () => activeTab,
  };
})();
