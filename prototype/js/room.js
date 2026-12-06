/* 房间、大厅、搭子与全屏讨论间（v5.2 全面升级）
 * 1. 房间卡片：微信九宫格群头像（支持自定义上传）+ 清晰房间名/标签/可见范围/房间签名 + 全房间统一 6 位房间码与复制链接
 * 2. 本房成员：完整展示全部在座成员（含公共房在线伙伴），按在线/学习状态排序，不再折叠隐藏
 * 3. 讨论间：一键直接创建并进入；全能力支持（默认开语音不开视频、发起者自动开麦、加入者默认闭麦）；主题进桌后原位修改
 * 4. 低优先级互动（举手/点头/鼓掌）收拢至次级小按钮；真实浏览器共享屏幕 (getDisplayMedia) + 真实中文语音转写 (SpeechRecognition)
 * 5. 大厅建房：支持选择 公开到大厅 / 仅好友可见 / 私密房间
 * 6. 搭子增强：学习卡片（在学内容/今日时长/所在房间/共同天数 + 一键跟进同房）+ 拍一拍/约一起学 + 分组/搜索/在线优先排序
 */
window.Room = (function () {
  const { $, $$, esc, pick, icon, face, toast, modal, human, clock, date, stopKeys } = UI;
  const S = Study.S, C = CFG;
  const curRoom = () => C.ROOMS.find((r) => r.id === S.room) || C.ROOMS[0];
  const scaleMeta = (id) => C.ROOMS.find((r) => r.id === id) || C.ROOMS[0];

  const VIS_META = {
    public:  { label: '大厅公开', desc: '所有人可在公共大厅搜到并进入' },
    friends: { label: '仅好友可见', desc: '仅你的搭子可见并进入，不对陌生人公开' },
    private: { label: '私密房间', desc: '不出现在大厅，仅凭房间码或邀请链接加入' },
  };
  const DEFAULT_BUDDY_GROUPS = ['常一起学', '考研', '编程'];
  if (!Array.isArray(S.buddyGroups) || !S.buddyGroups.length) {
    S.buddyGroups = DEFAULT_BUDDY_GROUPS.slice();
    Study.save();
  }
  const buddyGroups = () => S.buddyGroups;
  const openGroups = new Set(S.buddyGroups); // QQ/游戏风格分组折叠状态（默认展开）
  let expandedMember = null; // 房间成员列表「三个点」展开项

  /* ---------- 永久固定自习室 & 公共自习室大厅 ---------- */
  const genCode = () => 'KS' + Math.random().toString(36).slice(2, 6).toUpperCase();
  if (!Array.isArray(S.myRooms) || !S.myRooms.length) {
    S.myRooms = [{
      id: 'perm_home', name: '我的极光小屋', type: 'permanent', visibility: 'friends', scale: S.room || 'small',
      code: 'KS7Q2M', tag: '自律打卡', signature: '熟人固定自习据点，随时来坐', desc: '熟人固定自习据点，随时来坐',
      avatar: '', createdAt: Date.now() - 52 * 86400000,
    }];
    Study.save();
  }
  S.myRooms.forEach((r) => {
    if (!r.code) r.code = genCode();
    if (!r.visibility) r.visibility = r.type === 'public' ? 'public' : 'friends';
    if (r.signature === undefined) r.signature = r.desc || '';
  });

  const lobbyRooms = C.LOBBY_ROOMS.map((r) => ({
    ...r,
    code: r.code || genCode(),
    visibility: r.visibility || 'public',
    signature: r.signature || r.desc || '',
    avatar: r.avatar || '',
    members: [...(r.members || [])],
  }));
  const SOLO_ROOM = {
    id: 'solo_desk',
    name: '单人独处自习',
    type: 'solo',
    isSolo: true,
    visibility: 'private',
    scale: 'small',
    cap: 1,
    code: '',
    tag: '单人静心',
    signature: '就你和看山，安静专注不被打扰',
    desc: '就你和看山，安静专注不被打扰',
    avatar: '',
    members: [],
    extraOnline: 0,
  };
  const allSpaces = () => {
    const ids = new Set(S.myRooms.map((r) => r.id));
    return [...S.myRooms, ...lobbyRooms.filter((r) => !ids.has(r.id))];
  };
  const activeRoom = () => (S.activeRoomId === SOLO_ROOM.id ? SOLO_ROOM : (allSpaces().find((r) => r.id === S.activeRoomId) || S.myRooms[0]));
  const isSolo = () => activeRoom().id === SOLO_ROOM.id;
  const capOf = () => (isSolo() ? 1 : scaleMeta(activeRoom().scale).cap);
  const roomName = () => activeRoom().name;

  /* ---------- 成员与搭子增强数据 ---------- */
  const PEOPLE = {
    lin:  { name: '小林', ksid: 'KS1024', outfit: 'scholar',  goal: '2028 考研数一 · 中值定理刷题', group: '考研', streakDays: 14, roomId: 'perm_home' },
    zhou: { name: '小周', ksid: 'KS2048', outfit: 'hat',      goal: '2028 考研英语一 · 阅读精读',   group: '考研', streakDays: 11, roomId: 'pub_eng' },
    qing: { name: '阿青', ksid: 'KS3096', outfit: 'traveler', goal: '408 数据结构 · 二叉树与图论',  group: '考研', streakDays: 7, roomId: 'pub_code' },
    chen: { name: '老陈', ksid: 'KS4012', outfit: 'base',     goal: '政治马原框架梳理与笔记',       group: '常一起学', streakDays: 18, roomId: 'pub_lib' },
  };
  const isDemo = () => Study.isDemo();
  if (!S.buddies || typeof S.buddies !== 'object') {
    S.buddies = isDemo() ? { lin: 'friend', zhou: 'friend', chen: 'friend', qing: 'request' } : {};
    Study.save();
  }
  if (!S.buddyMeta || typeof S.buddyMeta !== 'object') S.buddyMeta = {};

  const room = {
    join: 'link',
    quiet: true,
    code: activeRoom().code || 'KS7Q2M',
    members: isSolo() ? ['me'] : (isDemo() ? ['me', 'lin', 'zhou'] : ['me']),
  };
  const invitedSet = new Set();
  let lobbyTag = '推荐';
  let lobbyQuery = '';
  let buddyGroup = '全部';
  let buddyQuery = '';
  let expandedBuddy = null;

  const fstate = {
    lin:  { status: 'study', today: 78 * 60000, joinedAt: Date.now() - 42 * 60000, awayNote: '' },
    zhou: { status: 'study', today: 52 * 60000, joinedAt: Date.now() - 25 * 60000, awayNote: '' },
    qing: { status: 'study', today: 46 * 60000, joinedAt: Date.now() - 22 * 60000, awayNote: '' },
  };
  const tables = isDemo() ? [
    { id: 't_seed', topic: '2028 考研数学与英语起步分工', desc: '', link: '', para: '', join: 'room', cap: 6, host: 'lin', members: ['lin', 'zhou'], rec: false },
  ] : [];
  let my = null; // { table, mode, mic, video, share, hand, joinedAt, speaking, acts }
  let shareStream = null;
  let camStream = null;
  let microphone = null, speechInterim = '', speechStatus = '', speechEngine = '', lastCaption = '';
  const finishingSpeech = new Set();
  let gesturePopOpen = false;
  let editingTopic = false;
  const sentGuestReqs = new Set();

  const GUEST_POOL = [
    { name: '阿宁', outfit: 'hat', status: 'study', goal: '考研数学一 · 线代强化', today: 68 * 60000 },
    { name: '白鹿', outfit: 'scholar', status: 'study', goal: '雅思阅读精读 2 篇', today: 42 * 60000 },
    { name: '清风', outfit: 'traveler', status: 'online', goal: '整理专业课笔记', today: 25 * 60000 },
    { name: '小满', outfit: 'base', status: 'study', goal: '刷完 15 道算法题', today: 95 * 60000 },
    { name: '星辰', outfit: 'hat', status: 'rest', goal: '番茄钟小憩中', today: 47 * 60000 },
    { name: '橘子', outfit: 'scholar', status: 'study', goal: '背 100 个考研核心词', today: 53 * 60000 },
    { name: '初雪', outfit: 'traveler', status: 'study', goal: '撰写文献综述初稿', today: 112 * 60000 },
    { name: '知秋', outfit: 'base', status: 'study', goal: '高数错题复盘', today: 61 * 60000 },
    { name: '晚风', outfit: 'hat', status: 'online', goal: '准备明日组会 PPT', today: 18 * 60000 },
    { name: '念安', outfit: 'scholar', status: 'study', goal: '英语六级真题精听', today: 76 * 60000 },
    { name: '远山', outfit: 'traveler', status: 'study', goal: '推进毕业设计代码', today: 88 * 60000 },
    { name: '拾光', outfit: 'base', status: 'rest', goal: '起身接杯热水', today: 34 * 60000 },
    { name: '云深', outfit: 'hat', status: 'study', goal: '精读专业教材第 4 章', today: 64 * 60000 },
    { name: '沐阳', outfit: 'scholar', status: 'study', goal: '法考客观题刷题', today: 105 * 60000 },
  ];

  const me = () => ({ id: 'me', name: '我', outfit: S.outfit, goal: S.goal });
  const guestById = (id) => {
    if (!String(id).startsWith('guest_')) return null;
    const g = GUEST_POOL[(+String(id).slice(6) || 0) % GUEST_POOL.length];
    return { id, ...g, isGuest: true };
  };
  const person = (id) => (id === 'me' ? me() : guestById(id) || { id, ...(PEOPLE[id] || { name: '伙伴', outfit: 'base', goal: '' }) });
  const myStatus = () => (my ? 'discuss' : { idle: 'online', study: 'study', rest: 'rest', away: 'away' }[S.status]);
  const statusOf = (id) => (id === 'me' ? myStatus() : guestById(id)?.status || fstate[id]?.status || (S.buddies[id] === 'friend' && id === 'chen' ? 'offline' : 'online'));
  const stMeta = (st) => C.STATUS_META[st] || C.STATUS_META.online;
  const STATUS_RANK = { study: 0, discuss: 1, online: 2, rest: 3, away: 4, offline: 5 };

  function extraGuestsOf(ar) {
    if (ar?.isSolo) return [];
    const sc = scaleMeta(ar.scale);
    const extraOnline = (Study.isDemo() || ar.type === 'public') ? (ar.extraOnline || 0) : 0;
    const cnt = Math.max(0, Math.min(sc.cap - room.members.length, extraOnline));
    return Array.from({ length: cnt }, (_, i) => `guest_${i}`);
  }

  function allPresentMemberIds(ar = activeRoom()) {
    const ids = [...room.members, ...extraGuestsOf(ar)];
    return ids.sort((a, b) => {
      if (a === 'me') return -1;
      if (b === 'me') return 1;
      return (STATUS_RANK[statusOf(a)] ?? 9) - (STATUS_RANK[statusOf(b)] ?? 9);
    });
  }

  /* 微信群风格九宫格 / 四宫格拼接群头像（或自定义上传头像） */
  function roomAvatarHTML(r, memberIds = null, editable = false) {
    const ids = memberIds || (() => {
      if (r.id === activeRoom().id) return allPresentMemberIds(r);
      const base = [...(r.members || [])];
      if (!base.length) base.push('me');
      const extra = Math.min(9 - base.length, r.extraOnline || 0);
      for (let i = 0; i < extra; i++) base.push(`guest_${i}`);
      return base;
    })();
    const pickIds = ids.slice(0, 9);
    const cols = pickIds.length <= 1 ? 1 : pickIds.length <= 4 ? 2 : 3;
    const inner = r.avatar
      ? `<img class="rm-av-custom" src="${esc(r.avatar)}" alt="">`
      : `<div class="rm-av-grid c${cols}">${pickIds.map((id) => `<span style="${face(person(id).outfit)}"></span>`).join('')}</div>`;
    return `<div class="rm-av-box ${editable ? 'editable' : ''}" ${editable ? 'id="rmAvBtn" title="点击更换房间群头像"' : ''}>${inner}${editable ? '<span class="rm-av-cam">换图</span>' : ''}</div>`;
  }

  function pickRoomAvatarFile(r, onDone) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) return toast('图片超过 2MB，请选择更小的图片');
      const reader = new FileReader();
      reader.onload = () => {
        r.avatar = String(reader.result || '');
        Study.save();
        toast('房间群头像已更新');
        sync();
        onDone && onDone();
      };
      reader.readAsDataURL(f);
    };
    inp.click();
  }

  /* ---------- 左上角可折叠朋友头像串 & 工具栏角标 ---------- */
  function paintMembers() {
    const ids = room.members;
    const friends = ids.filter((id) => id !== 'me');
    const ar = activeRoom();
    const sc = scaleMeta(ar.scale);
    const guestIds = extraGuestsOf(ar);
    const onlineCnt = allPresentMemberIds(ar).length;

    const cntEl = $('#railRoomCnt');
    if (cntEl) cntEl.textContent = ar.isSolo ? '单人' : `${onlineCnt}/${sc.cap}`;
    const pendingReqs = Object.values(S.buddies || {}).filter((v) => v === 'request').length;
    // 右侧「社交」红点只提醒待处理搭子申请（放左上角，与右上角人数角标彻底分离不重叠）；未读聊天/私聊红点归左下角聊天图标
    $('#railRoom')?.classList.toggle('has-pip', pendingReqs > 0);
    const br = $('#brandRoom');
    if (br) br.textContent = ar.name;

    const guests = guestIds.map((gid) => {
      const g = guestById(gid);
      return { ...g, statusText: stMeta(g.status).label, awayNote: '' };
    });
    Avatar.renderFriends([
      ...friends.map((id) => ({
        ...person(id),
        status: statusOf(id),
        statusText: stMeta(statusOf(id)).label,
        awayNote: fstate[id]?.awayNote || '',
        poseOverride: (fstate[id]?.waveUntil || 0) > Date.now() ? 'wave' : null,
      })),
      ...guests,
    ]);

    const rDisc = $('#railDiscCnt');
    if (rDisc) {
      const liveCnt = ar.isSolo ? 0 : tables.filter((t) => t.join === 'room' || t.members.includes('me') || t.host === 'me').length;
      rDisc.hidden = liveCnt === 0;
      rDisc.textContent = liveCnt > 0 ? String(liveCnt) : '';
    }
    const others = [...friends, ...guestIds];
    const MAX_STRIP = 4;
    const shown = others.slice(0, MAX_STRIP);
    const overflow = Math.max(0, others.length - shown.length);
    const strip = $('#friendsStrip');
    strip.hidden = others.length === 0;
    strip.classList.toggle('folded', !!S.ui.friendsFolded);
    $('#friendsCnt').textContent = S.ui.friendsFolded ? `${others.length} 人` : '';
    $('#friendAvatars').innerHTML = shown.map((id) => {
      const p = person(id), st = statusOf(id), m = stMeta(st);
      return `<button class="f-av-btn ${m.cls}" data-fid="${id}" style="${face(p.outfit)}" title="${p.name} · ${m.label}${fstate[id]?.awayNote && st === 'away' ? '（' + fstate[id].awayNote + '）' : ''}"></button>`;
    }).join('') + (overflow > 0
      ? `<button type="button" class="f-more-btn" id="friendsMoreBtn" title="查看本房全部 ${others.length} 位伙伴">+${overflow}</button>`
      : '');
    $$('#friendAvatars [data-fid]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); openFriendCard(b.dataset.fid, e); }));
    $('#friendsMoreBtn') && ($('#friendsMoreBtn').onclick = (e) => { e.stopPropagation(); openModule('room', 'members'); });
  }
  $('#friendsFold').onclick = () => { S.ui.friendsFolded = !S.ui.friendsFolded; Study.save(); paintMembers(); };

  /* ---------- 好友 1v1 密聊数据（持久化保存，带未读红点） ---------- */
  function ensureDMStore() {
    if (!S.buddyDMs || typeof S.buddyDMs !== 'object') {
      const now = Date.now();
      S.buddyDMs = Study.isDemo() ? {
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
      } : {};
    }
    return S.buddyDMs;
  }
  function dmListOf(fid) {
    const store = ensureDMStore();
    if (!Array.isArray(store[fid])) store[fid] = [];
    return store[fid];
  }
  function unreadDMOf(fid) {
    return dmListOf(fid).filter((m) => m.who !== 'me' && m.unread).length;
  }
  function totalUnreadDMs() {
    const store = ensureDMStore();
    return Object.keys(store).reduce((sum, fid) => sum + store[fid].filter((m) => m.who !== 'me' && m.unread).length, 0);
  }
  let activeDmId = null;
  let dmDraft = '';
  let dmSearch = '';
  let dmView = 'list';        // list | chat（微信式两层私聊：搜索+最近对话列表 → 单人左右气泡对话）
  let chatDockOpen = false;   // 左下角独立聊天栏：默认收起为简洁对话小图标
  let chatDockTab = 'room';   // room | dm | feed
  let chatW = S.ui?.chatW || 344;
  let chatH = S.ui?.chatH || 308;
  let feedItems = Study.isDemo() ? [
    { id: 'fd_t1', text: '小林 发起了讨论间「2028 考研数学与英语起步分工」', at: Date.now() - 4 * 60000, act: 'table', targetId: 't_seed', actLabel: '加入讨论' },
    { id: 'fd_b1', text: '小林 在房间留言板 @了你', at: Date.now() - 8 * 60000, act: 'board', targetId: 'pk1', actLabel: '去看看' },
    { id: 'fd_r1', text: '阿青 正在「408 考研冲刺自习室」专注学习', at: Date.now() - 11 * 60000, act: 'room', targetId: 'pub_code', actLabel: '一键跟随' },
    { id: 'fd_n1', text: '小林 给你留了一张书桌纸条', at: Date.now() - 14 * 60000, act: 'deskNote', targetId: 'myDesk', actLabel: '去看看' },
  ] : [];
  function pushFeed(text, opts = {}) {
    feedItems.unshift({ id: 'fd_' + Date.now(), text, at: Date.now(), ...opts });
    if (feedItems.length > 40) feedItems.length = 40;
    paintChatDock();
  }

  /* 点「密聊 / 私聊」直接唤起左下角聊天弹窗进入该好友 1 对 1 气泡对话 */
  function openBuddyDM(fid) {
    if (!fid || fid === 'me') return;
    if (S.buddies[fid] !== 'friend') {
      toast(`先加${person(fid).name}为搭子，就能开启私聊`);
      return;
    }
    activeDmId = fid;
    chatDockTab = 'dm';
    dmView = 'chat';
    chatDockOpen = true;
    let changed = false;
    dmListOf(fid).forEach((m) => { if (m.who !== 'me' && m.unread) { m.unread = false; changed = true; } });
    if (changed) { Study.save(); paintMembers(); }
    paintChatDock();
    $('#cdInput')?.focus();
  }

  /* 左下角独立聊天弹窗：收起为对话小图标 + 红点；展开为半透明对话窗（微信式左右气泡 + 搜索私聊 + 动态一键跟随） */
  function paintChatDock(focusSel = null) {
    const dock = $('#chatDock');
    if (!dock) return;
    const ar = activeRoom();
    const unreadDm = totalUnreadDMs();

    if (!chatDockOpen) {
      dock.className = 'chat-dock is-fab glass-d';
      dock.style.width = '';
      dock.style.height = '';
      dock.innerHTML = `
        <button type="button" class="cd-fab-btn" id="cdExpand" title="${unreadDm ? `聊天（${unreadDm} 条未读私聊）` : '聊天'}">
          ${icon('chat', 'sm')}
          ${unreadDm > 0 ? '<i class="cd-fab-pip"></i>' : ''}
        </button>`;
      $('#cdExpand', dock).onclick = () => {
        chatDockOpen = true;
        if (unreadDm > 0) {
          chatDockTab = 'dm';
          dmView = 'list';
        }
        paintChatDock();
      };
      return;
    }

    const friends = Object.keys(PEOPLE).filter((id) => S.buddies[id] === 'friend');
    const roomChats = ensureRoomChats(ar.id);
    const curDmPerson = activeDmId ? person(activeDmId) : null;
    const curDmList = activeDmId ? dmListOf(activeDmId) : [];

    const renderBubble = (whoId, name, text, at) => {
      const isMe = whoId === 'me';
      const p = isMe ? { outfit: S.outfit } : person(whoId);
      return `<div class="wx-row ${isMe ? 'me' : ''}">
        ${!isMe ? `<span class="wx-av" style="${face(p.outfit)}"></span>` : ''}
        <div class="wx-col">
          ${!isMe ? `<small class="wx-name">${esc(name)} <em>${clock(at)}</em></small>` : ''}
          <div class="wx-bbl">${esc(text)}</div>
          ${isMe ? `<small class="wx-tm-me">${clock(at)}</small>` : ''}
        </div>
        ${isMe ? `<span class="wx-av" style="${face(S.outfit)}"></span>` : ''}
      </div>`;
    };

    const q = dmSearch.trim().toLowerCase();
    const dmConvList = friends
      .filter((fid) => !q || (PEOPLE[fid].name + ' ' + (PEOPLE[fid].goal || '')).toLowerCase().includes(q))
      .sort((a, b) => {
        const ua = unreadDMOf(a), ub = unreadDMOf(b);
        if (ub !== ua) return ub - ua;
        const ta = dmListOf(a).slice(-1)[0]?.at || 0;
        const tb = dmListOf(b).slice(-1)[0]?.at || 0;
        if (tb !== ta) return tb - ta;
        return (STATUS_RANK[statusOf(a)] ?? 9) - (STATUS_RANK[statusOf(b)] ?? 9);
      });

    const sc = scaleMeta(ar.scale);
    const onlineCnt = allPresentMemberIds(ar).length;
    if (ar.isSolo && chatDockTab === 'room') chatDockTab = 'dm';

    dock.className = 'chat-dock is-open glass-d';
    dock.style.width = `${chatW}px`;
    dock.style.height = `${chatH}px`;
    dock.innerHTML = `
      <div class="cd-resize-tr" id="cdResize" title="拖动调整聊天窗大小"></div>
      <div class="cd-head">
        <div class="cd-tabs">
          ${!ar.isSolo ? `<button type="button" data-ct="room" class="${chatDockTab === 'room' ? 'on' : ''}">房间</button>` : ''}
          <button type="button" data-ct="dm" class="${chatDockTab === 'dm' ? 'on' : ''}">私聊${unreadDm ? `<i class="cd-tpip"></i>` : ''}</button>
          <button type="button" data-ct="feed" class="${chatDockTab === 'feed' ? 'on' : ''}">动态</button>
        </div>
        <button type="button" class="icon-btn sm cd-min" id="cdCollapse" title="收起">${icon('chev-down', 'xs')}</button>
      </div>

      ${chatDockTab === 'room' && !ar.isSolo ? `
        <div class="cd-room-bar">
          <i class="cd-rb-dot"></i>
          <b title="${esc(ar.name)}">${esc(ar.name)}</b>
          <small>${onlineCnt}/${sc.cap} 人</small>
        </div>` : ''}

      ${chatDockTab === 'dm' && dmView === 'list' ? `
        <div class="cd-search-bar">
          ${icon('search', 'xs')}
          <input id="cdDmSearch" maxlength="20" placeholder="搜索好友开启私聊…" value="${esc(dmSearch)}">
          ${q ? `<button type="button" class="cd-sclr" id="cdDmSearchClr">${icon('x', 'xs')}</button>` : ''}
        </div>
        <div class="cd-conv-list">
          ${dmConvList.length ? dmConvList.map((fid) => {
            const fp = person(fid), st = statusOf(fid), m = stMeta(st);
            const u = unreadDMOf(fid);
            const last = dmListOf(fid).slice(-1)[0];
            const preview = last ? (last.who === 'me' ? `我：${last.text}` : last.text) : `${m.label} · 点击开启私聊`;
            return `<button type="button" class="cd-conv-row" data-open-dm="${fid}">
              <span class="cd-conv-av" style="${face(fp.outfit)}"><i style="background:${m.color}"></i></span>
              <span class="cd-conv-mid">
                <span class="cd-conv-top"><b>${esc(fp.name)}</b><em>${last ? clock(last.at) : ''}</em></span>
                <small class="${u ? 'is-new' : ''}">${esc(preview)}</small>
              </span>
              ${u ? `<span class="cd-conv-badge">${u}</span>` : ''}
            </button>`;
          }).join('') : `<div class="cd-empty">${q ? '没有找到这位好友' : '添加搭子后可在这里随时私聊'}</div>`}
        </div>` : ''}

      ${chatDockTab === 'dm' && dmView === 'chat' && curDmPerson ? `
        <div class="cd-dm-bar">
          <button type="button" class="cd-dm-back" id="cdDmBack">${icon('chev-left', 'xs')}列表</button>
          <span class="cd-dm-who">
            <b>${esc(curDmPerson.name)}</b>
            <small>${stMeta(statusOf(activeDmId)).label}</small>
          </span>
          <button type="button" class="icon-btn sm cd-dm-act" id="cdDmCard" title="查看名片与互动">${icon('more', 'xs')}</button>
        </div>
        <div class="cd-body wx-stream" id="cdMsgs">
          ${curDmList.length ? curDmList.map((m) => renderBubble(m.who, curDmPerson.name, m.text, m.at)).join('') : `<div class="cd-empty">和${esc(curDmPerson.name)}打个招呼吧</div>`}
        </div>
        <div class="cd-foot">
          <input class="cd-in" id="cdInput" maxlength="160" placeholder="发消息给 ${esc(curDmPerson.name)}…" value="${esc(dmDraft)}">
          <button type="button" class="cd-send" id="cdSend">发送</button>
        </div>` : ''}

      ${chatDockTab === 'room' ? `
        ${roomChats.length ? `
          <div class="cd-room-bar">
            <small>${esc(ar.name)} · 近期 ${roomChats.length} 条</small>
            <button type="button" class="cd-sum-btn" id="cdRoomSum" title="把近期房聊精华整理进「笔记 → AI 纪要」">${icon('sparkle', 'xs')}总结房聊</button>
          </div>` : ''}
        <div class="cd-body wx-stream" id="cdMsgs">
          ${roomChats.length ? roomChats.map((m) => renderBubble(m.who, m.name, m.text, m.at)).join('') : '<div class="cd-empty">房间很安静，打个招呼吧</div>'}
        </div>
        <div class="cd-foot">
          <input class="cd-in" id="cdInput" maxlength="160" placeholder="在「${esc(ar.name)}」发言…" value="${esc(roomChatDraft)}">
          <button type="button" class="cd-send" id="cdSend">发送</button>
        </div>` : ''}

      ${chatDockTab === 'feed' ? `
        <div class="cd-body cd-feed-list" id="cdMsgs">
          ${feedItems.length ? feedItems.map((f) => `
            <div class="cd-feed-card">
              <div class="cd-feed-txt">
                <span>${esc(f.text)}</span>
                <em>${clock(f.at)}</em>
              </div>
              ${f.act ? `<button type="button" class="cd-feed-go" data-fact="${f.act}" data-ftid="${esc(f.targetId || '')}">${esc(f.actLabel || '前往')}</button>` : ''}
            </div>`).join('') : '<div class="cd-empty">暂无最新动态</div>'}
        </div>` : ''}`;

    stopKeys(dock);
    const body = $('#cdMsgs', dock);
    if (body && chatDockTab !== 'feed') body.scrollTop = body.scrollHeight;

    $('#cdCollapse', dock).onclick = () => { chatDockOpen = false; paintChatDock(); };

    // 右上角自由拖拽缩放（左下角锚定，向右上拉宽拉高，气泡文字随框宽实时自适应换行）
    const rHandle = $('#cdResize', dock);
    if (rHandle) {
      rHandle.onpointerdown = (ev) => {
        ev.preventDefault();
        const startX = ev.clientX, startY = ev.clientY;
        const startW = dock.offsetWidth, startH = dock.offsetHeight;
        const maxW = Math.min(680, window.innerWidth - 40);
        const maxH = Math.min(620, Math.round(window.innerHeight * 0.74));
        dock.classList.add('is-resizing');
        const onMove = (me) => {
          chatW = Math.round(Math.max(280, Math.min(maxW, startW + (me.clientX - startX))));
          chatH = Math.round(Math.max(240, Math.min(maxH, startH - (me.clientY - startY))));
          dock.style.width = `${chatW}px`;
          dock.style.height = `${chatH}px`;
        };
        const onUp = () => {
          dock.classList.remove('is-resizing');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          S.ui = { ...(S.ui || {}), chatW, chatH };
          Study.save();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };
    }
    $$('[data-ct]', dock).forEach((b) => (b.onclick = () => {
      chatDockTab = b.dataset.ct;
      if (chatDockTab === 'dm' && !activeDmId) dmView = 'list';
      paintChatDock();
    }));

    const sIn = $('#cdDmSearch', dock);
    if (sIn) {
      let ime = false;
      sIn.addEventListener('compositionstart', () => { ime = true; });
      sIn.addEventListener('compositionend', (e) => { ime = false; dmSearch = e.target.value; paintChatDock('#cdDmSearch'); });
      sIn.oninput = (e) => { if (ime || e.isComposing) return; dmSearch = e.target.value; paintChatDock('#cdDmSearch'); };
    }
    $('#cdDmSearchClr', dock) && ($('#cdDmSearchClr', dock).onclick = () => { dmSearch = ''; paintChatDock('#cdDmSearch'); });
    $$('[data-open-dm]', dock).forEach((b) => (b.onclick = () => openBuddyDM(b.dataset.openDm)));
    $('#cdDmBack', dock) && ($('#cdDmBack', dock).onclick = () => { dmView = 'list'; paintChatDock(); });
    $('#cdDmCard', dock) && ($('#cdDmCard', dock).onclick = () => openFriendCard(activeDmId));
    $('#cdRoomSum', dock) && ($('#cdRoomSum', dock).onclick = () => window.AISummary?.createFromRoomChat?.(ar.name, roomChats));

    // 动态一键跳转：加入讨论 / 一键跟随进房 / 查看纸条
    $$('[data-fact]', dock).forEach((b) => (b.onclick = () => {
      const act = b.dataset.fact, tid = b.dataset.ftid;
      if (act === 'table') {
        const t = tables.find((x) => x.id === tid) || tables[0];
        if (!t) return toast('该讨论间已结束');
        if (my && my.table === t) return restoreTable();
        joinTableDirect(t);
      } else if (act === 'room') {
        const target = allSpaces().find((x) => x.id === tid);
        if (target) { enterStudyRoom(target); toast(`已一键跟随进入「${target.name}」`); }
      } else if (act === 'deskNote') {
        window.DeskNotes?.openMyDesk();
      } else if (act === 'board') {
        window.DeskNotes?.openRoomBoard(null, { filter: 'mentions', highlightId: tid, openThread: true });
      }
    }));

    const inp = $('#cdInput', dock);
    const doSend = () => {
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      if (chatDockTab === 'room') {
        roomChats.push({ id: 'rc_' + Date.now(), who: 'me', name: '我', text: txt, at: Date.now() });
        if (roomChats.length > 60) roomChats.splice(0, roomChats.length - 60);
        roomChatDraft = '';
        Study.save();
        paintChatDock('#cdInput');
        if (Study.isDemo()) {
          const peerId = allPresentMemberIds(ar).find((id) => id !== 'me' && statusOf(id) !== 'offline' && statusOf(id) !== 'away');
          if (peerId && Math.random() < 0.72) {
            setTimeout(() => {
              const replies = ['收到收到，一起加油！', '我也刚好学到这一段～', '加油呀，学累了记得喝口水 ☕', '休息时可以去讨论间聊两句'];
              ensureRoomChats(ar.id).push({ id: 'rc_' + Date.now(), who: peerId, name: person(peerId).name, text: pick(replies), at: Date.now() });
              Study.save();
              paintChatDock();
            }, 1500);
          }
        }
      } else if (activeDmId) {
        const fid = activeDmId;
        dmListOf(fid).push({ id: 'dm_' + Date.now(), who: 'me', text: txt, at: Date.now(), unread: false });
        dmDraft = '';
        Study.save();
        paintChatDock('#cdInput');
        if (Study.isDemo() && statusOf(fid) !== 'offline') {
          setTimeout(() => {
            const replies = ['收到啦！我把手头这题写完就找你～', '好呀，待会我们进讨论间语音对一下？', '一起加油！记得喝水别久坐', '刚在桌角给你贴了张纸条，记得看～'];
            const viewingThis = chatDockOpen && chatDockTab === 'dm' && dmView === 'chat' && activeDmId === fid;
            dmListOf(fid).push({ id: 'dm_' + Date.now(), who: fid, text: pick(replies), at: Date.now(), unread: !viewingThis });
            Study.save();
            paintChatDock();
          }, 1450);
        }
      }
    };
    if (inp) {
      inp.oninput = (e) => { if (chatDockTab === 'room') roomChatDraft = e.target.value; else dmDraft = e.target.value; };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSend(); });
    }
    $('#cdSend', dock) && ($('#cdSend', dock).onclick = doSend);

    if (focusSel) {
      const fe = $(focusSel, dock);
      if (fe) {
        fe.focus();
        const len = fe.value?.length || 0;
        try { fe.setSelectionRange(len, len); } catch (e) {}
      }
    }
  }

  /* ---------- MMO 顶部目标名片（《燕云十六声》/《剑网3》风格：全站统一，绝不溢出） ---------- */
  let friendCardMore = false;
  let friendCardId = null;

  function openFriendCard(fid) {
    const p = person(fid); if (!p || fid === 'me') return;
    if (friendCardId !== fid) friendCardMore = false;
    friendCardId = fid;
    const renderCard = () => {
      const ar = activeRoom();
      const isMyRoom = S.myRooms.some((x) => x.id === ar.id);
      const inRoom = room.members.includes(fid);
      const st = statusOf(fid), m = stMeta(st), fs = fstate[fid];
      const todayMs = fs ? fs.today : (p.today || 0);
      const isBuddy = S.buddies[fid] === 'friend';
      const isSent = sentGuestReqs.has(fid);
      const bRoom = buddyRoomOf(fid);
      const canFollow = isBuddy && !inRoom && st !== 'offline' && bRoom;
      const card = $('#friendCard');
      App.closePopovers('friendCard');
      card.className = 'friend-card mmo-target glass';
      card.style.left = '';
      card.style.top = '';
      card.innerHTML = `
        <div class="fc-head ${m.cls}">
          <span class="m-face" style="${face(p.outfit)}"><i class="fc-st-dot" style="background:${m.color}"></i></span>
          <div class="fc-meta">
            <div class="fc-name-row">
              <b>${esc(p.name)}</b>
              <span class="tag ${isBuddy ? 'ok' : ''}">${isBuddy ? '搭子' : '同房'}</span>
              ${bRoom && !inRoom && st !== 'offline' ? `<span class="tag">在「${esc(bRoom.name.slice(0, 6))}」</span>` : ''}
            </div>
            <small>${m.label}${todayMs ? ` · 今日 ${human(todayMs)}` : ''}${p.goal ? ` · ${esc(p.goal)}` : ''}</small>
          </div>
          <button type="button" class="icon-btn sm" id="fcClose" title="关闭">${icon('x', 'xs')}</button>
        </div>

        <div class="fc-core-acts">
          ${isBuddy
            ? `<button type="button" class="fc-btn primary" id="fcDm">${icon('chat', 'xs')}<span>密聊</span></button>
               <button type="button" class="fc-btn" id="fcVisit">${icon('door', 'xs')}<span>串门</span></button>
               <button type="button" class="fc-btn" id="fcDiscuss">${icon('mic', 'xs')}<span>讨论</span></button>`
            : `<button type="button" class="fc-btn" id="fcWave">${icon('hand', 'xs')}<span>打招呼</span></button>
               <button type="button" class="fc-btn" id="fcVisit">${icon('door', 'xs')}<span>串门</span></button>
               <button type="button" class="fc-btn primary" id="fcAdd" ${isSent ? 'disabled' : ''}>${icon('user-plus', 'xs')}<span>${isSent ? '已申请' : '加搭子'}</span></button>`}
          <button type="button" class="fc-btn more ${friendCardMore ? 'on' : ''}" id="fcMore"><span>更多</span>${icon(friendCardMore ? 'chev-up' : 'chev-down', 'xs')}</button>
        </div>

        ${friendCardMore ? `
          <div class="fc-more-drawer">
            ${st === 'away' && fs?.awayNote ? `<div class="fc-note"><strong>离开贴牌：</strong>“${esc(fs.awayNote)}”</div>` : ''}
            ${p.goal ? `<div class="fc-note"><strong>正在学习：</strong>${esc(p.goal)}${p.streakDays ? ` · 共学 ${p.streakDays} 天` : ''}</div>` : ''}
            <div class="fc-sub-acts">
              ${isBuddy ? `<button type="button" class="btn sm ghost" id="fcWave2">${icon('hand', 'xs')}拍一拍</button>` : ''}
              ${!isBuddy ? `<button type="button" class="btn sm ghost" id="fcDiscuss2">${icon('mic', 'xs')}邀进讨论间</button>` : ''}
              ${canFollow ? `<button type="button" class="btn sm ghost" id="fcFollow">${icon('compass', 'xs')}跟进同房</button>` : ''}
              ${isBuddy && !inRoom && st !== 'offline' ? `<button type="button" class="btn sm ghost" id="fcInv">${icon('user-plus', 'xs')}${invitedSet.has(fid) ? '已邀来房' : '邀来我房'}</button>` : ''}
              <button type="button" class="btn sm ghost" id="fcLeaveNote">${icon('note', 'xs')}留便签</button>
              ${isBuddy ? `<button type="button" class="btn sm ghost" id="fcSched">${icon('timer', 'xs')}约一起学</button>` : ''}
              ${isBuddy ? `<button type="button" class="btn sm ghost" id="fcMoveGrp">${icon('list', 'xs')}移分组</button>` : ''}
              ${isMyRoom && inRoom && !p.isGuest ? `<button type="button" class="btn sm ghost danger" id="fcKick">${icon('trash', 'xs')}移出房间</button>` : ''}
            </div>
          </div>` : ''}`;
      card.hidden = false;

      $('#fcClose', card).onclick = () => { card.hidden = true; friendCardMore = false; };
      $('#fcDm', card) && ($('#fcDm', card).onclick = () => { card.hidden = true; openBuddyDM(fid); });
      $('#fcWave', card) && ($('#fcWave', card).onclick = () => { card.hidden = true; pokeBuddy(fid); });
      $('#fcWave2', card) && ($('#fcWave2', card).onclick = () => { card.hidden = true; pokeBuddy(fid); });
      $('#fcVisit', card).onclick = () => { card.hidden = true; App.visitFriend(fid); };
      $('#fcDiscuss', card) && ($('#fcDiscuss', card).onclick = () => { card.hidden = true; quickInviteDiscuss(fid); });
      $('#fcDiscuss2', card) && ($('#fcDiscuss2', card).onclick = () => { card.hidden = true; quickInviteDiscuss(fid); });
      $('#fcAdd', card) && ($('#fcAdd', card).onclick = () => { sendBuddyRequest(fid); renderCard(); });
      $('#fcMore', card).onclick = (e) => { e.stopPropagation(); friendCardMore = !friendCardMore; renderCard(); };
      $('#fcFollow', card) && ($('#fcFollow', card).onclick = () => { card.hidden = true; if (bRoom) { enterStudyRoom(bRoom); openModule('room', 'home'); } });
      $('#fcInv', card) && ($('#fcInv', card).onclick = () => { sendInvite(fid); renderCard(); });
      $('#fcLeaveNote', card) && ($('#fcLeaveNote', card).onclick = () => { card.hidden = true; window.DeskNotes?.openFriendDesk(fid); });
      $('#fcSched', card) && ($('#fcSched', card).onclick = () => { card.hidden = true; scheduleCoStudyModal(fid); });
      $('#fcMoveGrp', card) && ($('#fcMoveGrp', card).onclick = () => { card.hidden = true; moveBuddyGroupModal(fid); });
      $('#fcKick', card) && ($('#fcKick', card).onclick = () => {
        room.members = room.members.filter((x) => x !== fid);
        card.hidden = true;
        toast(`已将${p.name}移出房间`);
        sync();
      });
    };
    renderCard();
  }

  function sendBuddyRequest(fid) {
    const p = person(fid);
    if (!p || fid === 'me') return;
    if (S.buddies[fid] === 'friend') return toast(`${p.name}已经是你的搭子啦`);
    if (sentGuestReqs.has(fid)) return toast(`已向${p.name}发过搭子申请`);
    sentGuestReqs.add(fid);
    toast(`已向${p.name}发送搭子申请`);
    renderDrawer();
    // 演示模式下 2.5 秒自动通过，方便体验把公共房同桌加进好友分组
    if (Study.isDemo()) {
      setTimeout(() => {
        if (!PEOPLE[fid]) {
          PEOPLE[fid] = { name: p.name, ksid: 'KS' + Math.floor(1000 + Math.random() * 8999), outfit: p.outfit, goal: p.goal || '安静自习中', group: buddyGroups()[0] || '常一起学', streakDays: 1, roomId: activeRoom().id };
          fstate[fid] = { status: p.status || 'study', today: p.today || 30 * 60000, joinedAt: Date.now(), awayNote: '' };
        }
        S.buddies[fid] = 'friend';
        Study.save();
        toast(`${p.name}已通过你的搭子申请，已加入「${buddyGroupOf(fid)}」分组`);
        sync();
      }, 2500);
    }
  }

  function pokeBuddy(fid) {
    const p = person(fid);
    if (!p) return;
    if (Avatar.isDesk() && S.status !== 'away' && !App.inTable) Avatar.once('wave', 1800);
    App.say(`给${p.name}拍了拍肩，一起加油～`, 2200);
    toast(`已轻拍${p.name}加油，TA 向你回了个微笑`);
    pushFeed(`你拍了拍${p.name}加油`);
  }

  /* ---------- v6 剑网3式「社交中枢」：当前房间 ｜ 搭子与密聊 ｜ 换房大厅 ---------- */
  let socialTab = 'room';      // room | buddies | lobby
  let roomPage = 'home';       // home | members | tables | settings
  let buddySubPage = 'list';   // list | dm | add
  let lobbySubTab = 'public';  // public | permanent
  let memberSearch = '';

  UI.register('room', {
    title: '社交',
    icon: 'users',
    renderTabs(tabsEl) {
      const pendingReqs = Object.values(S.buddies || {}).filter((v) => v === 'request').length;
      const tabs = [
        ['room', '当前房间'],
        ['buddies', `搭子${pendingReqs ? ` (${pendingReqs})` : ''}`],
        ['lobby', '换房大厅'],
      ];
      tabsEl.innerHTML = tabs.map(([k, lbl]) => `<button type="button" data-st="${k}" class="${k === socialTab ? 'on' : ''}">${lbl}</button>`).join('');
      tabsEl.onclick = (e) => {
        const b = e.target.closest('button[data-st]');
        if (!b) return;
        socialTab = b.dataset.st;
        if (socialTab === 'room') roomPage = 'home';
        if (socialTab === 'buddies') buddySubPage = 'list';
        UI.renderPanel();
      };
    },
    render(el) {
      if (socialTab === 'room') {
        if (roomPage === 'settings') renderRoomSettingsPage(el);
        else renderRoomHomePage(el);
      } else if (socialTab === 'buddies') {
        if (buddySubPage === 'add') renderBuddiesAddTab(el);
        else renderBuddiesListTab(el);
      } else {
        renderLobbyHubTab(el);
      }
      stopKeys(el);
    },
    onClose() {
      roomPage = 'home';
      memberSearch = '';
    },
  });

  /* ---------- 独立直达模块：右侧工具栏「讨论」一键进入语音讨论间列表 ---------- */
  UI.register('discuss', {
    title: '语音讨论间',
    icon: 'mic',
    render(el) {
      renderTablesTab(el, true);
      stopKeys(el);
    },
  });

  function openModule(mod = 'room', tab = null) {
    if (mod === 'discuss') {
      if (my && my.minimized) return restoreTable();
      UI.openPanel('discuss', { force: true });
      return;
    }
    if (mod === 'lobby') {
      socialTab = 'lobby';
      lobbySubTab = tab === 'permanent' ? 'permanent' : 'public';
      UI.openPanel('room', { force: true });
      return;
    }
    if (mod === 'buddies') {
      socialTab = 'buddies';
      buddySubPage = tab === 'add' ? 'add' : 'list';
      UI.openPanel('room', { force: true });
      return;
    }
    socialTab = 'room';
    roomPage = ['home', 'members', 'tables', 'settings'].includes(tab) ? tab : 'home';
    UI.openPanel('room', { force: true });
  }
  function toggleModule(mod) { openModule(mod || 'room'); }
  function openDrawer(tab) {
    if (tab === 'lobby') return openModule('lobby', 'public');
    if (tab === 'buddies') return openModule('buddies', 'list');
    if (tab === 'tables') return openModule('discuss');
    openModule('room', tab || 'home');
  }
  function closeDrawer() { if (['room', 'discuss'].includes(UI.current())) UI.closePanel(); }
  function renderDrawer() { if (['room', 'discuss'].includes(UI.current())) UI.renderPanel(); }

  function enterSoloMode(silent = false) {
    if (my) leave(false);
    S.activeRoomId = SOLO_ROOM.id;
    Study.save();
    room.code = '';
    room.members = ['me'];
    invitedSet.clear();
    if (S.viewMode !== 'desk') App.setViewMode('desk', false);
    else App.paintViewSwitch && App.paintViewSwitch();
    window.DeskNotes?.syncDesk();
    sync();
    if (!silent) {
      App.say('现在只有我们俩，安心专注吧～', 2600);
      toast('已退出房间，进入「单人独处自习」模式');
    }
  }

  function enterStudyRoom(r) {
    if (!r) return;
    if (r.isSolo || r.id === SOLO_ROOM.id) return enterSoloMode();
    if (!r.code) r.code = genCode();
    S.activeRoomId = r.id;
    S.room = r.scale;
    Study.save();
    room.code = r.code;
    const baseMembers = r.type === 'permanent'
      ? (Study.isDemo() ? (r.id === 'perm_home' ? ['lin', 'zhou'] : ['lin']) : [])
      : (r.members || []);
    room.members = ['me', ...baseMembers.filter((id) => PEOPLE[id] && id !== 'me')];
    invitedSet.clear();
    App.setRoom(r.scale, false);
    window.DeskNotes?.syncDesk();
    sync();
    toast(`已进入「${r.name}」`);
  }

  function switchCurrentScale(scaleId) {
    const ar = activeRoom();
    if (ar.scale === scaleId) return;
    ar.scale = scaleId;
    Study.save();
    App.setRoom(scaleId, true);
    window.DeskNotes?.syncDesk();
    sync();
  }

  function sendInvite(fid) {
    if (!PEOPLE[fid] || invitedSet.has(fid) || room.members.includes(fid)) return;
    invitedSet.add(fid);
    toast(`已向${PEOPLE[fid].name}发送房间邀请`);
    renderDrawer();
  }

  /* 明确规范的房间编辑弹窗：名称 / 群头像 / 标签 / 可见范围 / 房间签名 */
  function editRoomModal(r) {
    let pickTag = r.tag || '';
    let pickVis = r.visibility || (r.type === 'public' ? 'public' : 'friends');
    const render = () => {
      modal(`<h2>${icon('pen')}房间信息设置</h2>
        <div class="rm-edit-av">
          ${roomAvatarHTML(r, null, false)}
          <div style="display:flex;flex-direction:column;gap:6px">
            <b style="font-size:13px">房间群头像</b>
            <small style="font-size:11.5px;color:var(--ink2)">默认自动拼接房内成员头像，也支持自定义上传</small>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn sm" id="erUploadAv">上传自定义头像</button>
              ${r.avatar ? '<button type="button" class="btn sm ghost" id="erResetAv">恢复成员拼接</button>' : ''}
            </div>
          </div>
        </div>
        <label class="lab">房间名称</label>
        <input class="inp" id="erName" maxlength="20" value="${esc(r.name)}">
        <label class="lab">房间签名</label>
        <input class="inp" id="erSig" maxlength="40" placeholder="写一句房间氛围签名…" value="${esc(r.signature || r.desc || '')}">
        <label class="lab">房间标签</label>
        <div class="radios" id="erTag">
          ${C.LOBBY_TAGS.slice(1).map((t) => `<button type="button" data-t="${t}" class="${t === pickTag ? 'on' : ''}">${t}</button>`).join('')}
        </div>
        <label class="lab">可见范围（隐私权限）</label>
        <div class="radios" id="erVis">
          ${Object.entries(VIS_META).map(([k, v]) => `<button type="button" data-v="${k}" class="${k === pickVis ? 'on' : ''}">${v.label}</button>`).join('')}
        </div>
        <small style="display:block;margin-top:4px;font-size:11.5px;color:var(--ink2)" id="erVisDesc">${VIS_META[pickVis].desc}</small>
        <div class="foot"><button class="btn" data-x="0">取消</button><button class="btn primary" data-x="1">保存</button></div>`,
      (m, close) => {
        stopKeys(m);
        $('#erUploadAv', m).onclick = () => pickRoomAvatarFile(r, () => render());
        $('#erResetAv', m) && ($('#erResetAv', m).onclick = () => { r.avatar = ''; Study.save(); sync(); render(); });
        $$('#erTag button', m).forEach((b) => (b.onclick = () => {
          pickTag = pickTag === b.dataset.t ? '' : b.dataset.t;
          $$('#erTag button', m).forEach((x) => x.classList.toggle('on', x.dataset.t === pickTag));
        }));
        $$('#erVis button', m).forEach((b) => (b.onclick = () => {
          pickVis = b.dataset.v;
          $$('#erVis button', m).forEach((x) => x.classList.toggle('on', x.dataset.v === pickVis));
          $('#erVisDesc', m).textContent = VIS_META[pickVis].desc;
        }));
        $('[data-x="0"]', m).onclick = close;
        const saveEdit = () => {
          r.name = $('#erName', m).value.trim() || r.name;
          r.signature = $('#erSig', m).value.trim();
          r.desc = r.signature;
          r.tag = pickTag;
          r.visibility = pickVis;
          r.type = pickVis === 'public' ? 'public' : 'permanent';
          if (pickVis === 'public' && !lobbyRooms.some((x) => x.id === r.id)) {
            lobbyRooms.unshift(r);
          }
          Study.save();
          window.DeskNotes?.syncDesk();
          close(); sync();
          toast('房间信息已更新');
        };
        $('[data-x="1"]', m).onclick = saveEdit;
        $('#erName', m).addEventListener('keydown', (e) => { if (e.key === 'Enter') saveEdit(); });
      });
    };
    render();
  }

  /* 统一创建自习室弹窗：支持大厅公开 / 仅好友可见 / 私密房间 */
  function openCreateRoomModal(defaultVis = 'public') {
    let pickVis = VIS_META[defaultVis] ? defaultVis : 'public';
    let pickScale = pickVis === 'public' ? 'medium' : 'small';
    let pickTag = C.LOBBY_TAGS[1];
    modal(`<h2>${icon('users')}创建自习室</h2>
      <label class="lab">可见范围</label>
      <div class="radios" id="crVis">
        ${Object.entries(VIS_META).map(([k, v]) => `<button type="button" data-v="${k}" class="${k === pickVis ? 'on' : ''}">${v.label}</button>`).join('')}
      </div>
      <small style="display:block;margin-top:4px;font-size:11.5px;color:var(--ink2)" id="crVisDesc">${VIS_META[pickVis].desc}</small>
      <label class="lab">房间名称</label>
      <input class="inp" id="crName" maxlength="20" placeholder="例如：今晚考研数学冲刺小屋">
      <label class="lab">房间标签</label>
      <div class="radios" id="crTag">${C.LOBBY_TAGS.slice(1).map((t) => `<button type="button" data-t="${t}" class="${t === pickTag ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="lab">房间签名</label>
      <input class="inp" id="crSig" maxlength="36" placeholder="一句话描述房间氛围，如：安静自习，整点休息">
      <label class="lab">空间规模</label>
      <div class="scale-grid" id="crScales">${C.ROOMS.map((sc) => `
        <button type="button" class="scale-card ${sc.id === pickScale ? 'on' : ''}" data-sc="${sc.id}">
          <img src="${Scene.isNight() ? sc.thumbNight : sc.thumbDay}" alt="">
          <b>${sc.name}</b><small>${sc.size}</small>
        </button>`).join('')}</div>
      <div class="foot"><button class="btn" data-x="0">取消</button><button class="btn primary" data-x="1">创建并进入</button></div>`,
    (m, close) => {
      stopKeys(m);
      $$('#crVis button', m).forEach((b) => (b.onclick = () => {
        pickVis = b.dataset.v;
        $$('#crVis button', m).forEach((x) => x.classList.toggle('on', x.dataset.v === pickVis));
        $('#crVisDesc', m).textContent = VIS_META[pickVis].desc;
      }));
      $$('[data-sc]', m).forEach((b) => (b.onclick = () => {
        pickScale = b.dataset.sc;
        $$('[data-sc]', m).forEach((x) => x.classList.toggle('on', x.dataset.sc === pickScale));
      }));
      $$('#crTag button', m).forEach((b) => (b.onclick = () => {
        pickTag = b.dataset.t;
        $$('#crTag button', m).forEach((x) => x.classList.toggle('on', x.dataset.t === pickTag));
      }));
      $('[data-x="0"]', m).onclick = close;
      $('[data-x="1"]', m).onclick = () => {
        const name = $('#crName', m).value.trim() || (pickVis === 'private' ? '我的私密自习室' : pickVis === 'friends' ? '好友固定自习室' : '公共安静自习室');
        const sig = $('#crSig', m).value.trim() || '安静专注，一起加油';
        const obj = {
          id: (pickVis === 'public' ? 'pub_' : 'perm_') + Date.now(),
          name,
          type: pickVis === 'public' ? 'public' : 'permanent',
          visibility: pickVis,
          scale: pickScale,
          code: genCode(),
          tag: pickTag,
          signature: sig,
          desc: sig,
          avatar: '',
          members: [],
          extraOnline: 0,
          createdAt: Date.now(),
        };
        S.myRooms.unshift(obj);
        if (pickVis === 'public') lobbyRooms.unshift(obj);
        Study.save();
        close();
        enterStudyRoom(obj);
        openModule('room', 'home');
      };
    });
  }

  /* ---------- M4 · 房间三级架构（对标 Apple 设置 / Soul 语音厅 / KOOK）：L1 总览 → L2 成员 / 讨论间 / 设置 ---------- */
  function openRoomMemberProfile(id) {
    const ar = activeRoom();
    const isMyRoom = S.myRooms.some((x) => x.id === ar.id);
    const p = person(id), st = statusOf(id), m = stMeta(st);
    const isMe = id === 'me';
    const isBuddy = S.buddies[id] === 'friend';
    const isSent = sentGuestReqs.has(id);
    const todayMs = isMe ? Study.todayTotal() : (fstate[id]?.today || p.today || 0);
    const note = isMe ? (st === 'away' ? S.awayNote : '') : (st === 'away' ? fstate[id]?.awayNote : '');

    modal(`
      <div class="tm-prof-head">
        <span class="m-face" style="width:54px;height:54px;${face(p.outfit)}"></span>
        <div style="flex:1;min-width:0">
          <b style="font-size:15.5px;display:flex;align-items:center;gap:6px">
            ${esc(p.name)}${isMe ? '（我）' : ''}
            ${isMe && isMyRoom ? '<span class="tag ok">房主</span>' : (isBuddy ? '<span class="tag ok">搭子</span>' : '<span class="tag">同房</span>')}
          </b>
          <div class="mp-st ${m.cls}" style="font-size:12px;color:var(--ink2);margin-top:4px;display:flex;align-items:center;gap:6px">
            <i style="width:7px;height:7px;border-radius:50%;background:${m.color};display:inline-block"></i>
            <span>${m.label}${todayMs ? ` · 今日已学 ${human(todayMs)}` : ''}</span>
          </div>
        </div>
        <button type="button" class="icon-btn sm" data-x="close">${icon('x', 'xs')}</button>
      </div>
      <div class="apple-group" style="margin-top:12px">
        <div class="ag-info-row"><span>当前学习</span><b>${esc(isMe ? (S.goal || '自由专注中') : (p.goal || '安静自习中'))}</b></div>
        ${note ? `<div class="ag-info-row"><span>离开贴牌</span><b>“${esc(note)}”</b></div>` : ''}
        ${!isMe && p.streakDays ? `<div class="ag-info-row"><span>共同学习</span><b>累计 ${p.streakDays} 天</b></div>` : ''}
      </div>
      ${!isMe ? `
        <div class="mp-grid-acts">
          <button type="button" class="mp-act" data-x="wave">${icon('hand', 'sm')}<span>打招呼</span></button>
          <button type="button" class="mp-act" data-x="visit">${icon('door', 'sm')}<span>去串门</span></button>
          <button type="button" class="mp-act" data-x="disc">${icon('table', 'sm')}<span>约讨论</span></button>
          ${!isBuddy
            ? `<button type="button" class="mp-act primary" data-x="add" ${isSent ? 'disabled' : ''}>${icon('user-plus', 'sm')}<span>${isSent ? '已申请' : '加搭子'}</span></button>`
            : `<button type="button" class="mp-act" data-x="sched">${icon('timer', 'sm')}<span>约一起学</span></button>`}
        </div>
        ${isMyRoom && !p.isGuest ? `
          <div class="tm-host-zone">
            <small>房主管理</small>
            <div style="margin-top:6px"><button type="button" class="btn sm danger" data-x="kick">${icon('trash', 'xs')}移出当前房间</button></div>
          </div>` : ''}
      ` : '<p class="apple-foot-note" style="margin-top:10px">这是你在本房的个人名片，同房伙伴点击你的座位会看到这些信息。</p>'}`,
    (mEl, close) => {
      $('[data-x="close"]', mEl).onclick = close;
      $('[data-x="wave"]', mEl) && ($('[data-x="wave"]', mEl).onclick = () => { close(); pokeBuddy(id); });
      $('[data-x="visit"]', mEl) && ($('[data-x="visit"]', mEl).onclick = () => { close(); closeDrawer(); App.visitFriend(id); });
      $('[data-x="disc"]', mEl) && ($('[data-x="disc"]', mEl).onclick = () => { close(); closeDrawer(); quickInviteDiscuss(id); });
      $('[data-x="add"]', mEl) && ($('[data-x="add"]', mEl).onclick = () => { close(); sendBuddyRequest(id); });
      $('[data-x="sched"]', mEl) && ($('[data-x="sched"]', mEl).onclick = () => { close(); scheduleCoStudyModal(id); });
      $('[data-x="kick"]', mEl) && ($('[data-x="kick"]', mEl).onclick = () => {
        room.members = room.members.filter((x) => x !== id);
        close(); toast(`已将${p.name}移出房间`); sync();
      });
    });
  }

  /* ---------- 本房纯文字聊天公屏数据（默认开放文字打字，语音讨论去讨论间） ---------- */
  function ensureRoomChats(rid) {
    if (!S.roomChats || typeof S.roomChats !== 'object') S.roomChats = {};
    if (!Array.isArray(S.roomChats[rid])) {
      const now = Date.now();
      S.roomChats[rid] = Study.isDemo() ? [
        { id: 'rc1', who: 'lin', name: '小林', text: '2028 考研搭子们晚上好！我先冲 15 道高数中值定理基础题～', at: now - 22 * 60000 },
        { id: 'rc2', who: 'zhou', name: '小周', text: '跟上！我先把 2021 英语一阅读精读拆完，休息时一起进讨论间对节奏', at: now - 12 * 60000 },
        { id: 'rc3', who: 'me', name: '我', text: '好的，我刚把全年四阶段规划整理进看山手账了，待会同步给你们', at: now - 5 * 60000 },
      ] : [];
    }
    return S.roomChats[rid];
  }
  let roomChatDraft = '';
  let showRoomDetails = false;

  /* L1 · 房间页（支持单人独处自习专属态 + 多人房间退出按钮） */
  function renderRoomHomePage(el) {
    const ar = activeRoom();
    if (ar.isSolo) {
      el.innerHTML = `
        <div class="rm-solo-card">
          <div class="rm-solo-top">
            <span class="rm-solo-av" style="${face(S.outfit, 'idle')}"></span>
            <div class="rm-solo-meta">
              <b>单人独处自习 <span class="tag ok">静心模式</span></b>
              <small>现在只有你和看山在书桌前，没有任何打扰</small>
            </div>
          </div>
          <div class="rm-solo-tips">
            <span>✓ 专注计时、学习目标、检索与笔记均正常记录</span>
            <span>✓ 仍可随时通过「搭子」和左下角私聊联系朋友</span>
            <span>✓ 本趟结束将触发看山专属独伴暖光战报</span>
          </div>
          <div class="rm-solo-acts">
            <button type="button" class="btn primary" id="soloGoLobby">${icon('compass', 'xs')}去大厅加入房间</button>
            <button type="button" class="btn" id="soloNewRoom">+ 创建我的房间</button>
          </div>
        </div>`;
      $('#soloGoLobby', el).onclick = () => { socialTab = 'lobby'; UI.renderPanel(); };
      $('#soloNewRoom', el).onclick = () => openCreateRoomModal('friends');
      return;
    }

    if (!ar.code) ar.code = genCode();
    const sc = scaleMeta(ar.scale);
    const isMyRoom = S.myRooms.some((x) => x.id === ar.id);
    const visKey = ar.visibility || (ar.type === 'public' ? 'public' : 'friends');
    const vis = VIS_META[visKey];
    const allIds = allPresentMemberIds(ar);
    const sig = ar.signature || ar.desc || '';
    const linkLabel = visKey === 'public' ? '公开链接' : '房间链接';
    const shortLink = `kanshan.study/r/${ar.code.toLowerCase()}`;

    const q = memberSearch.trim().toLowerCase();
    const matched = allIds.filter((id) => !q || (person(id).name + ' ' + (person(id).goal || '')).toLowerCase().includes(q));
    const tierTop = [], tierStudy = [], tierRest = [];
    matched.forEach((id) => {
      const st = statusOf(id);
      if ((id === 'me' && isMyRoom) || st === 'discuss') tierTop.push(id);
      else if (st === 'study' || st === 'online') tierStudy.push(id);
      else tierRest.push(id);
    });

    const renderMemberRow = (id) => {
      const p = person(id), st = statusOf(id), m = stMeta(st);
      const isBuddy = S.buddies[id] === 'friend';
      const note = id === 'me' ? (st === 'away' ? S.awayNote : '') : (st === 'away' ? fstate[id]?.awayNote : '');
      const sub = note ? `“${note}”` : (id === 'me' ? (S.goal || m.label) : (p.goal || m.label));
      return `<button type="button" class="ag-member-row ${m.cls}" data-mprof="${id}">
        <span class="ag-m-av" style="${face(p.outfit)}"><i style="background:${m.color}"></i></span>
        <span class="ag-m-info">
          <b>${esc(p.name)}${id === 'me' ? (isMyRoom ? '<span class="tag ok">房主</span>' : '<span class="tag">我</span>') : (isBuddy ? '<span class="tag ok">搭子</span>' : '')}</b>
          <small>${esc(sub)}</small>
        </span>
        <span class="ag-m-st">${m.label}</span>
        ${icon('chev-right', 'xs')}
      </button>`;
    };

    const metaParts = [
      `${sc.cap}人${sc.name.replace('看山', '')}`,
      vis.label,
      ar.tag || '',
    ].filter(Boolean);

    el.innerHTML = `
      <div class="rm-clean-card rm-clean-v2">
        <div class="rm-cc-top">
          ${roomAvatarHTML(ar, allIds, isMyRoom)}
          <div class="rm-l1-meta">
            <div class="rm-l1-title">
              <b>${esc(ar.name)}</b>
              <div class="rm-l1-tr">
                <span class="rm-live-pill"><i></i>${allIds.length}/${sc.cap}</span>
                <button type="button" class="rm-gear-btn" data-rnav="settings" title="房间设置与规模切换">${icon('gear', 'xs')}</button>
              </div>
            </div>
            <div class="rm-l1-subline">${esc(metaParts.join(' · '))}</div>
            ${sig ? `<div class="rm-l1-sig">${esc(sig)}</div>` : ''}
          </div>
        </div>

        <div class="rm-cc-inv rm-cc-inv-v2">
          <button type="button" class="rm-inv-tag code" id="cpCode" title="点击复制邀请码"><em>邀请码</em><b>${esc(ar.code)}</b>${icon('copy', 'xs')}</button>
          <button type="button" class="rm-inv-tag link" id="cpLink" title="点击复制${linkLabel}">${icon('link', 'xs')}<b>复制邀请链接</b></button>
        </div>
      </div>

      <div class="rm-sec-split">
        <b>本房成员</b>
        <small>${allIds.length} 人在座</small>
      </div>

      ${allIds.length > 5 ? `
        <div class="soul-search" style="margin-bottom:10px">
          ${icon('search', 'xs')}
          <input id="rmMemSearch" maxlength="20" placeholder="搜索本房成员…" value="${esc(memberSearch)}">
          ${q ? `<button type="button" class="icon-btn sm" style="width:22px;height:22px" id="rmMemClr">${icon('x', 'xs')}</button>` : ''}
        </div>` : ''}

      <div class="apple-group">
        ${[...tierTop, ...tierStudy, ...tierRest].map(renderMemberRow).join('') || '<p class="empty" style="padding:16px">没有找到匹配的成员</p>'}
      </div>`;

    $('#rmAvBtn', el) && ($('#rmAvBtn', el).onclick = () => pickRoomAvatarFile(ar));
    $('#cpCode', el) && ($('#cpCode', el).onclick = () => copy(ar.code, `邀请码 ${ar.code} 已复制`));
    $('#cpLink', el) && ($('#cpLink', el).onclick = () => copy(shortLink, `${linkLabel}已复制`));
    $('#rmLeaveBtn', el) && ($('#rmLeaveBtn', el).onclick = () => enterSoloMode());
    $$('[data-rnav]', el).forEach((b) => (b.onclick = () => { roomPage = b.dataset.rnav; UI.renderPanel(); }));
    const sIn = $('#rmMemSearch', el);
    if (sIn) {
      let ime = false;
      const apply = (val) => {
        memberSearch = val;
        renderRoomHomePage(el);
        const ni = $('#rmMemSearch', el);
        if (ni) { ni.focus(); ni.setSelectionRange(memberSearch.length, memberSearch.length); }
      };
      sIn.addEventListener('compositionstart', () => { ime = true; });
      sIn.addEventListener('compositionend', (e) => { ime = false; apply(e.target.value); });
      sIn.oninput = (e) => { if (ime || e.isComposing) return; apply(e.target.value); };
    }
    $('#rmMemClr', el) && ($('#rmMemClr', el).onclick = () => { memberSearch = ''; renderRoomHomePage(el); });
    $$('[data-mprof]', el).forEach((b) => (b.onclick = () => {
      const id = b.dataset.mprof;
      if (id === 'me') openRoomMemberProfile('me');
      else openFriendCard(id);
    }));
  }

  /* L2-A · 本房成员分级页（对标 Soul / KOOK：分梯队 + 极简单行 + 点整行弹名片卡） */
  function renderMembersPage(el) {
    const ar = activeRoom();
    const sc = scaleMeta(ar.scale);
    const isMyRoom = S.myRooms.some((x) => x.id === ar.id);
    const allIds = allPresentMemberIds(ar);
    const q = memberSearch.trim().toLowerCase();
    const matched = allIds.filter((id) => {
      if (!q) return true;
      const p = person(id);
      return (p.name + ' ' + (p.goal || '')).toLowerCase().includes(q);
    });

    // 分梯队：1. 房主 / 讨论中  2. 专注学习中  3. 休息 / 离开
    const tierTop = [], tierStudy = [], tierRest = [];
    matched.forEach((id) => {
      const st = statusOf(id);
      if ((id === 'me' && isMyRoom) || st === 'discuss') tierTop.push(id);
      else if (st === 'study' || st === 'online') tierStudy.push(id);
      else tierRest.push(id);
    });

    const renderTier = (label, ids) => {
      if (!ids.length) return '';
      return `
        <div class="rm-tier-h"><span>${label}</span><small>${ids.length}</small></div>
        <div class="apple-group">
          ${ids.map((id) => {
            const p = person(id), st = statusOf(id), m = stMeta(st);
            const isBuddy = S.buddies[id] === 'friend';
            const note = id === 'me' ? (st === 'away' ? S.awayNote : '') : (st === 'away' ? fstate[id]?.awayNote : '');
            const sub = note ? `“${note}”` : (id === 'me' ? (S.goal || m.label) : (p.goal || m.label));
            return `<button type="button" class="ag-member-row ${m.cls}" data-mprof="${id}">
              <span class="ag-m-av" style="${face(p.outfit)}"><i style="background:${m.color}"></i></span>
              <span class="ag-m-info">
                <b>${esc(p.name)}${id === 'me' ? (isMyRoom ? '<span class="tag ok">房主</span>' : '<span class="tag">我</span>') : (isBuddy ? '<span class="tag ok">搭子</span>' : '')}</b>
                <small>${esc(sub)}</small>
              </span>
              <span class="ag-m-st">${m.label}</span>
              ${icon('chev-right', 'xs')}
            </button>`;
          }).join('')}
        </div>`;
    };

    el.innerHTML = `
      <div class="sub-nav">
        <button type="button" class="sub-back" id="rmBackHome">${icon('chev-left', 'xs')}返回</button>
        <b>本房成员 (${allIds.length}/${sc.cap})</b>
        <span></span>
      </div>
      <div class="soul-search" style="margin-bottom:10px">
        ${icon('search', 'xs')}
        <input id="rmMemSearch" maxlength="20" placeholder="搜索本房成员…" value="${esc(memberSearch)}">
        ${q ? `<button type="button" class="icon-btn sm" style="width:22px;height:22px" id="rmMemClr">${icon('x', 'xs')}</button>` : ''}
      </div>
      ${matched.length
        ? `${renderTier('房主 / 讨论中', tierTop)}${renderTier('专注学习中', tierStudy)}${renderTier('休息 / 离开', tierRest)}`
        : '<p class="empty">没有找到匹配的成员</p>'}
      <p class="apple-foot-note">点选成员可打招呼或发起讨论</p>`;

    $('#rmBackHome', el).onclick = () => { roomPage = 'home'; memberSearch = ''; UI.renderPanel(); };
    const sIn = $('#rmMemSearch', el);
    if (sIn) {
      let ime = false;
      const apply = (val) => {
        memberSearch = val;
        renderMembersPage(el);
        const ni = $('#rmMemSearch', el);
        if (ni) { ni.focus(); ni.setSelectionRange(memberSearch.length, memberSearch.length); }
      };
      sIn.addEventListener('compositionstart', () => { ime = true; });
      sIn.addEventListener('compositionend', (e) => { ime = false; apply(e.target.value); });
      sIn.oninput = (e) => { if (ime || e.isComposing) return; apply(e.target.value); };
    }
    $('#rmMemClr', el) && ($('#rmMemClr', el).onclick = () => { memberSearch = ''; renderMembersPage(el); });
    $$('[data-mprof]', el).forEach((b) => (b.onclick = () => {
      const id = b.dataset.mprof;
      if (id === 'me') openRoomMemberProfile('me');
      else openFriendCard(id);
    }));
  }

  /* L2-B · 房间设置与管理页（实时切换空间大小 + 自动保存基本设置 + 可折叠自定义标签/签名 + 退出房间） */
  let rsMoreOpen = false;
  let rsCustomTagDraft = '';

  function scaleGridHTML(curScaleId) {
    return `<div class="scale-grid">${C.ROOMS.map((r) => `
      <button type="button" class="scale-card ${r.id === curScaleId ? 'on' : ''}" data-qscale="${r.id}">
        <img src="${Scene.isNight() ? r.thumbNight : r.thumbDay}" alt="">
        <b>${esc(r.name)}</b>
        <small>${esc(r.size)}</small>
      </button>`).join('')}</div>`;
  }

  function allRoomTags() {
    const presets = C.LOBBY_TAGS.slice(1);
    const custom = Array.isArray(S.customRoomTags) ? S.customRoomTags : [];
    const seen = new Set(presets);
    return [
      ...presets.map((t) => ({ text: t, custom: false })),
      ...custom.filter((t) => t && !seen.has(t)).map((t) => ({ text: t, custom: true })),
    ];
  }

  function renderRoomSettingsPage(el) {
    const ar = activeRoom();
    const isMyRoom = S.myRooms.some((x) => x.id === ar.id);
    const vis = VIS_META[ar.visibility || (ar.type === 'public' ? 'public' : 'friends')];
    const sc = scaleMeta(ar.scale);

    if (!isMyRoom) {
      el.innerHTML = `
        <div class="sub-nav">
          <button type="button" class="sub-back" id="rmBackHome">${icon('chev-left', 'xs')}返回</button>
          <b>房间设置</b>
          <span></span>
        </div>

        <div class="rm-tier-h"><span>空间大小 · 点击即刻切换</span></div>
        <div class="apple-group ag-pad">
          ${scaleGridHTML(ar.scale)}
        </div>

        <div class="rm-tier-h"><span>房间信息</span></div>
        <div class="apple-group">
          <div class="ag-info-row"><span>房间名称</span><b>${esc(ar.name)}</b></div>
          <div class="ag-info-row"><span>可见范围</span><b>${esc(vis.label)}</b></div>
          <div class="ag-info-row"><span>6 位房间号</span><b>${esc(ar.code)}</b></div>
        </div>
        <p class="apple-foot-note">公共大厅房间的资料仅房主可改；你也可以创建自己的专属房间。</p>

        <div class="rs-foot-acts">
          <button type="button" class="btn sm primary block" id="rmNewOwn">+ 创建我的自习室</button>
          <button type="button" class="rm-leave-btn is-danger-foot" id="rsLeaveBtn">${icon('door', 'xs')}退出当前房间 · 切为单人独处</button>
        </div>`;
      $('#rmBackHome', el).onclick = () => { roomPage = 'home'; UI.renderPanel(); };
      $$('[data-qscale]', el).forEach((b) => (b.onclick = () => switchCurrentScale(b.dataset.qscale)));
      $('#rmNewOwn', el).onclick = () => openCreateRoomModal('friends');
      $('#rsLeaveBtn', el).onclick = () => { roomPage = 'home'; enterSoloMode(); };
      return;
    }

    const curTag = ar.tag || '';
    const curVis = ar.visibility || (ar.type === 'public' ? 'public' : 'friends');
    const tags = allRoomTags();
    if (curTag && !tags.some((x) => x.text === curTag)) {
      tags.push({ text: curTag, custom: true });
    }

    const persistRoom = (msg = '') => {
      Study.save();
      window.DeskNotes?.syncDesk();
      sync();
      if (msg) toast(msg);
    };

    el.innerHTML = `
      <div class="sub-nav">
        <button type="button" class="sub-back" id="rmBackHome">${icon('chev-left', 'xs')}返回</button>
        <b>房间设置</b>
        <small class="rs-auto-tag">即时保存</small>
      </div>

      <div class="rm-tier-h"><span>空间大小 · 点击即刻切换</span></div>
      <div class="apple-group ag-pad">
        ${scaleGridHTML(ar.scale)}
      </div>

      <div class="rm-tier-h"><span>基本设置</span></div>
      <div class="apple-group ag-pad">
        <div class="rs-name-row">
          <button type="button" class="rs-av-pick" id="rsUploadAv" title="点击更换房间头像">
            ${roomAvatarHTML(ar, null, false)}
            <span class="rs-av-cap">换图</span>
          </button>
          <div class="rs-name-col">
            <label class="lab" style="margin:0 0 4px">房间名称</label>
            <input class="inp" id="rsName" maxlength="20" value="${esc(ar.name)}" placeholder="给自习室起个名字">
            ${ar.avatar ? '<button type="button" class="rs-reset-av" id="rsResetAv">恢复默认拼图头像</button>' : ''}
          </div>
        </div>
        <label class="lab" style="margin-top:10px">谁可以进入</label>
        <div class="radios" id="rsVis">
          ${Object.entries(VIS_META).map(([k, v]) => `<button type="button" data-v="${k}" class="${k === curVis ? 'on' : ''}">${v.label}</button>`).join('')}
        </div>
        <small class="rs-vis-hint" id="rsVisDesc">${VIS_META[curVis].desc}</small>
      </div>

      <div class="set-acc rs-more-acc ${rsMoreOpen ? 'is-open' : ''}">
        <button type="button" class="set-acc-h" id="rsMoreToggle">
          <div class="set-acc-l">
            ${icon('pen', 'sm')}
            <div>
              <b>更多资料</b>
              <small>${curTag ? `标签：${esc(curTag)}` : '未设标签'}${ar.signature ? ' · 已写签名' : ' · 签名与自定义标签'}</small>
            </div>
          </div>
          ${icon(rsMoreOpen ? 'chev-up' : 'chev-down', 'xs')}
        </button>
        <div class="set-acc-b" ${rsMoreOpen ? '' : 'hidden'}>
          <label class="lab" style="margin-top:6px">房间签名</label>
          <input class="inp" id="rsSig" maxlength="40" placeholder="写一句房间氛围签名…" value="${esc(ar.signature || ar.desc || '')}">

          <label class="lab" style="margin-top:10px">房间标签（可选预设或自定义）</label>
          <div class="rm-tag-wrap" id="rsTag">
            ${tags.map((t) => `
              <span class="rm-tag-pill ${t.text === curTag ? 'on' : ''}">
                <button type="button" class="rm-tp-btn" data-t="${esc(t.text)}">${esc(t.text)}</button>
                ${t.custom ? `<button type="button" class="rm-tp-del" data-tdel="${esc(t.text)}" title="删除自定义标签">×</button>` : ''}
              </span>`).join('')}
          </div>
          <div class="rs-custom-tag-row">
            <input class="inp" id="rsCustomTagIn" maxlength="8" placeholder="自定义标签（最多 8 字）" value="${esc(rsCustomTagDraft)}">
            <button type="button" class="btn sm" id="rsAddTagBtn">添加</button>
          </div>
        </div>
      </div>

      <div class="rs-foot-acts">
        <button type="button" class="rm-leave-btn is-danger-foot" id="rsLeaveBtn">${icon('door', 'xs')}退出当前房间 · 切为单人独处</button>
      </div>`;

    stopKeys(el);
    $('#rmBackHome', el).onclick = () => { roomPage = 'home'; UI.renderPanel(); };
    $('#rsMoreToggle', el).onclick = () => { rsMoreOpen = !rsMoreOpen; renderRoomSettingsPage(el); };
    $('#rsUploadAv', el).onclick = () => pickRoomAvatarFile(ar, () => renderRoomSettingsPage(el));
    $('#rsResetAv', el) && ($('#rsResetAv', el).onclick = () => { ar.avatar = ''; persistRoom('已恢复默认拼图头像'); renderRoomSettingsPage(el); });
    $$('[data-qscale]', el).forEach((b) => (b.onclick = () => switchCurrentScale(b.dataset.qscale)));

    const nameIn = $('#rsName', el);
    const saveName = () => {
      const val = (nameIn?.value || '').trim();
      if (!val || val === ar.name) return;
      ar.name = val;
      persistRoom('房间名称已更新');
    };
    nameIn.addEventListener('blur', saveName);
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });

    const sigIn = $('#rsSig', el);
    if (sigIn) {
      const saveSig = () => {
        const val = sigIn.value.trim();
        if (val === (ar.signature || '')) return;
        ar.signature = val;
        ar.desc = val;
        persistRoom('房间签名已更新');
      };
      sigIn.addEventListener('blur', saveSig);
      sigIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sigIn.blur(); } });
    }

    $$('#rsVis button', el).forEach((b) => (b.onclick = () => {
      const next = b.dataset.v;
      if (next === ar.visibility) return;
      ar.visibility = next;
      ar.type = next === 'public' ? 'public' : 'permanent';
      if (next === 'public' && !lobbyRooms.some((x) => x.id === ar.id)) lobbyRooms.unshift(ar);
      persistRoom(`已设为「${VIS_META[next].label}」`);
      renderRoomSettingsPage(el);
    }));

    $$('[data-t]', el).forEach((b) => (b.onclick = () => {
      ar.tag = ar.tag === b.dataset.t ? '' : b.dataset.t;
      persistRoom(ar.tag ? `已选用标签「${ar.tag}」` : '已取消房间标签');
      renderRoomSettingsPage(el);
    }));
    $$('[data-tdel]', el).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      const targetTag = b.dataset.tdel;
      S.customRoomTags = (S.customRoomTags || []).filter((x) => x !== targetTag);
      if (ar.tag === targetTag) ar.tag = '';
      persistRoom(`已删除标签「${targetTag}」`);
      renderRoomSettingsPage(el);
    }));

    const ctIn = $('#rsCustomTagIn', el);
    const addCustomTag = () => {
      const val = (ctIn?.value || '').trim().slice(0, 8);
      if (!val) return toast('先输入标签文字');
      if (!Array.isArray(S.customRoomTags)) S.customRoomTags = [];
      if (!C.LOBBY_TAGS.includes(val) && !S.customRoomTags.includes(val)) {
        S.customRoomTags.push(val);
        S.customRoomTags = S.customRoomTags.slice(-12);
      }
      ar.tag = val;
      rsCustomTagDraft = '';
      persistRoom(`已添加并启用标签「${val}」`);
      renderRoomSettingsPage(el);
    };
    if (ctIn) {
      ctIn.oninput = (e) => { rsCustomTagDraft = e.target.value; };
      ctIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomTag(); } });
    }
    $('#rsAddTagBtn', el) && ($('#rsAddTagBtn', el).onclick = addCustomTag);
    $('#rsLeaveBtn', el).onclick = () => { roomPage = 'home'; enterSoloMode(); };
  }

  /* ---------- 换房大厅融合子页（单人独处快捷入口 + 公共大厅 ｜ 我的固定房） ---------- */
  function renderLobbyHubTab(el) {
    const soloNow = isSolo();
    el.innerHTML = `
      <div class="rm-solo-strip ${soloNow ? 'on' : ''}">
        <div class="rss-ic" aria-hidden="true">${icon('moon', 'sm')}</div>
        <div class="rss-meta">
          <b>${soloNow ? '当前正在「单人独处自习」' : '想一个人静静学？'}</b>
          <small>${soloNow ? '点击下方任意房间即可重新加入多人自习' : '退出当前多人房间，只留你和看山在书桌专注'}</small>
        </div>
        ${soloNow
          ? '<span class="tag ok">当前模式</span>'
          : `<button type="button" class="btn sm rss-btn" id="lobbyGoSolo">${icon('desk', 'xs')}进入单人模式</button>`}
      </div>
      <div class="seg-mini" id="lobbySeg">
        <button type="button" data-ls="public" class="${lobbySubTab === 'public' ? 'on' : ''}">公共大厅</button>
        <button type="button" data-ls="permanent" class="${lobbySubTab === 'permanent' ? 'on' : ''}">我的固定房 (${S.myRooms.length})</button>
      </div>
      <div id="lobbySubBody"></div>`;
    $('#lobbyGoSolo', el) && ($('#lobbyGoSolo', el).onclick = () => { enterSoloMode(); openModule('room', 'home'); });
    $$('#lobbySeg button', el).forEach((b) => (b.onclick = () => { lobbySubTab = b.dataset.ls; renderLobbyHubTab(el); }));
    const host = $('#lobbySubBody', el);
    if (lobbySubTab === 'permanent') renderLobbyPermanentTab(host);
    else renderLobbyPublicTab(host);
  }

  /* ---------- 模块 2 · 大厅（公共大厅 + 我的固定房，完善公开/好友/私密权限） ---------- */
  function renderLobbyPublicTab(el) {
    const curId = activeRoom().id;
    const q = lobbyQuery.trim();
    const qUp = q.toUpperCase();
    const codeMatch = q.length >= 4 ? allSpaces().find((r) => r.code && r.code.toUpperCase().includes(qUp)) : null;

    // 公共大厅仅展示大厅公开房（以及好友可见房标记提示），私密房不曝光在列表（凭房间码直达）
    const pool = allSpaces().filter((r) => (r.visibility || (r.type === 'public' ? 'public' : 'friends')) !== 'private');
    const filtered = pool.filter((r) => {
      const tagOk = lobbyTag === '推荐' || r.tag === lobbyTag;
      if (!q) return tagOk;
      return (r.name + ' ' + (r.tag || '') + ' ' + (r.signature || r.desc || '') + ' ' + (r.code || '')).toLowerCase().includes(q.toLowerCase());
    });

    el.innerHTML = `
      <div class="soul-search">
        ${icon('search', 'xs')}
        <input id="lobbySearchIn" maxlength="24" placeholder="搜索房间名、标签或输入 6 位房间码…" value="${esc(lobbyQuery)}">
        ${q ? `<button class="icon-btn sm" style="width:22px;height:22px" id="lobbySearchClr">${icon('x', 'xs')}</button>` : ''}
      </div>

      ${codeMatch ? `
        <div class="lcard on" style="margin-bottom:10px">
          ${roomAvatarHTML(codeMatch)}
          <div class="lc-info">
            <b>${esc(codeMatch.name)}</b>
            <small>房间码匹配 · ${esc(codeMatch.code)} · ${VIS_META[codeMatch.visibility || 'public'].label}</small>
          </div>
          ${codeMatch.id === curId ? '<span class="tag">当前</span>' : `<button class="btn sm primary" data-enter="${codeMatch.id}">进入</button>`}
        </div>` : ''}

      <div class="soul-tags" id="lobbyTags">
        ${C.LOBBY_TAGS.map((t) => `<button type="button" class="${t === lobbyTag ? 'on' : ''}" data-lt="${t}">${t === '考研考公' ? '🔥 ' : ''}${t}</button>`).join('')}
      </div>

      <div class="sec" style="margin-top:12px">
        <div class="sec-h"><h3>${q ? `搜索结果（${filtered.length}）` : (lobbyTag === '推荐' ? '大厅自习室' : `${lobbyTag} · 自习室`)}</h3><button class="btn sm accent" id="newPubBtn">+ 创建自习室</button></div>
        <div class="soul-grid">
          ${filtered.map((r) => {
            const sc = scaleMeta(r.scale), active = r.id === curId;
            const cnt = Math.min(sc.cap, (r.members?.length || 0) + (r.extraOnline || 0) + (active ? 1 : 0));
            const avs = (r.members || []).slice(0, 3);
            const visLbl = VIS_META[r.visibility || 'public'].label;
            return `<div class="soul-card ${active ? 'on' : ''}">
              <div class="sc-bg" style="background-image:url('${Scene.isNight() ? sc.thumbNight : sc.thumbDay}')"></div>
              <div class="sc-body">
                <div class="sc-top">
                  <span class="sc-pill">${esc(r.tag || visLbl)}</span>
                  <span class="sc-live"><i></i>${cnt}/${sc.cap}</span>
                </div>
                <div class="sc-mid">
                  <b>${esc(r.name)}</b>
                  <small>${esc(r.signature || r.desc || '')}</small>
                </div>
                <div class="sc-foot">
                  <div class="sc-avs">${avs.map((id) => `<span style="${face(person(id).outfit)}" title="${person(id).name}"></span>`).join('')}</div>
                  ${active ? '<span class="sc-here">当前所在</span>' : `<button class="sc-go" data-enter="${r.id}">进入</button>`}
                </div>
              </div>
            </div>`;
          }).join('') || '<p class="empty" style="grid-column:1/-1">没有找到匹配的自习室，换个关键词或自己建一间吧</p>'}
        </div>
      </div>`;

    const inp = $('#lobbySearchIn', el);
    if (inp) {
      let ime = false;
      const apply = (val) => { lobbyQuery = val; renderLobbyPublicTab(el); const ni = $('#lobbySearchIn', el); if (ni) { ni.focus(); ni.setSelectionRange(lobbyQuery.length, lobbyQuery.length); } };
      inp.addEventListener('compositionstart', () => { ime = true; });
      inp.addEventListener('compositionend', (e) => { ime = false; apply(e.target.value); });
      inp.oninput = (e) => { if (ime || e.isComposing) return; apply(e.target.value); };
    }
    $('#lobbySearchClr', el) && ($('#lobbySearchClr', el).onclick = () => { lobbyQuery = ''; renderLobbyPublicTab(el); });
    $$('#lobbyTags [data-lt]', el).forEach((b) => (b.onclick = () => { lobbyTag = b.dataset.lt; renderLobbyPublicTab(el); }));
    $('#newPubBtn', el).onclick = () => openCreateRoomModal('public');
    $$('[data-enter]', el).forEach((b) => (b.onclick = () => {
      const target = allSpaces().find((x) => x.id === b.dataset.enter);
      if (target) { enterStudyRoom(target); openModule('room', 'home'); }
    }));
  }

  function renderLobbyPermanentTab(el) {
    const curId = activeRoom().id;
    el.innerHTML = `
      <div class="sec" style="margin-top:4px">
        <div class="sec-h"><h3>我的自习室（${S.myRooms.length}）</h3><button class="btn sm accent" id="newPermBtn">+ 创建房间</button></div>
        <div class="lobby-list">
          ${S.myRooms.map((r) => {
            const sc = scaleMeta(r.scale), active = r.id === curId;
            const vis = VIS_META[r.visibility || 'friends'];
            return `<div class="lcard ${active ? 'on' : ''}">
              ${roomAvatarHTML(r)}
              <div class="lc-info">
                <b>${esc(r.name)}</b>
                <small>${vis.label} · ${sc.cap}人 · 码 ${esc(r.code)}</small>
              </div>
              <button class="icon-btn sm" data-pedit="${r.id}" title="房间设置">${icon('pen', 'xs')}</button>
              ${active ? '<span class="tag">当前</span>' : `<button class="btn sm primary" data-enter="${r.id}">进入</button>`}
            </div>`;
          }).join('')}
        </div>
      </div>`;

    $('#newPermBtn', el).onclick = () => openCreateRoomModal('private');
    $$('[data-pedit]', el).forEach((b) => (b.onclick = () => {
      const r = S.myRooms.find((x) => x.id === b.dataset.pedit);
      if (r) editRoomModal(r);
    }));
    $$('[data-enter]', el).forEach((b) => (b.onclick = () => {
      const target = S.myRooms.find((x) => x.id === b.dataset.enter);
      if (target) { enterStudyRoom(target); openModule('room', 'home'); }
    }));
  }

  /* ---------- 模块 3 · 搭子（QQ / 游戏好友列表风格：折叠自定义分组 + 极简单行 + 三个点收纳全部互动） ---------- */
  function buddyGroupOf(id) {
    const g = S.buddyMeta[id]?.group || PEOPLE[id]?.group || buddyGroups()[0] || '常一起学';
    return buddyGroups().includes(g) ? g : (buddyGroups()[0] || '常一起学');
  }
  function buddyRoomOf(id) {
    if (room.members.includes(id)) return activeRoom();
    const rid = PEOPLE[id]?.roomId;
    return allSpaces().find((r) => r.id === rid) || null;
  }

  function createBuddyGroupModal() {
    modal(`<h2>${icon('users')}新建好友分组</h2>
      <label class="lab">分组名称</label>
      <input class="inp" id="bgName" maxlength="12" placeholder="例如：高数冲刺、室友、英语打卡">
      <div class="foot"><button class="btn" data-x="0">取消</button><button class="btn primary" data-x="1">创建</button></div>`,
    (m, close) => {
      stopKeys(m);
      $('[data-x="0"]', m).onclick = close;
      const go = () => {
        const name = $('#bgName', m).value.trim();
        if (!name) return toast('请填写分组名称');
        if (buddyGroups().includes(name)) return toast('已有同名分组');
        S.buddyGroups.push(name);
        openGroups.add(name);
        Study.save();
        close();
        toast(`已创建分组「${name}」`);
        renderDrawer();
      };
      $('[data-x="1"]', m).onclick = go;
      $('#bgName', m).addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
  }

  function deleteBuddyGroup(name) {
    if (S.buddyGroups.length <= 1) return toast('至少保留一个分组');
    const fallback = S.buddyGroups.find((g) => g !== name);
    Object.keys(PEOPLE).forEach((id) => {
      if (buddyGroupOf(id) === name) {
        S.buddyMeta[id] = { ...(S.buddyMeta[id] || {}), group: fallback };
      }
    });
    S.buddyGroups = S.buddyGroups.filter((g) => g !== name);
    openGroups.delete(name);
    Study.save();
    toast(`已删除分组「${name}」，成员已移至「${fallback}」`);
    renderDrawer();
  }

  function scheduleCoStudyModal(id) {
    const p = person(id); if (!p) return;
    const presets = ['30 分钟后', '今晚 20:00', '明早 09:00', '明天下午 14:30'];
    modal(`<h2>${icon('timer')}和${esc(p.name)}约一起学</h2>
      <p class="sub">定个共同上桌时间，到点看山会轻声提醒你一起开始。</p>
      <div class="radios" id="csPre">${presets.map((t, i) => `<button type="button" data-t="${t}" class="${i === 0 ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="lab">或自定义约定</label>
      <input class="inp" id="csCustom" maxlength="24" placeholder="例如：今晚 21:30 刷两套真题" value="${presets[0]}">
      <div class="foot"><button class="btn" data-x="0">取消</button><button class="btn primary" data-x="1">发出约定</button></div>`,
    (m, close) => {
      stopKeys(m);
      $$('#csPre button', m).forEach((b) => (b.onclick = () => {
        $$('#csPre button', m).forEach((x) => x.classList.toggle('on', x === b));
        $('#csCustom', m).value = b.dataset.t;
      }));
      $('[data-x="0"]', m).onclick = close;
      $('[data-x="1"]', m).onclick = () => {
        const val = $('#csCustom', m).value.trim() || presets[0];
        S.buddyMeta[id] = { ...(S.buddyMeta[id] || {}), schedule: val };
        Study.save();
        close();
        toast(`已向${p.name}发出约定：${val} 一起自习`);
        renderDrawer();
      };
    });
  }

  function moveBuddyGroupModal(id) {
    const p = person(id);
    const cur = buddyGroupOf(id);
    const groups = buddyGroups();
    modal(`<h2>${icon('list')}移动「${esc(p.name)}」到分组</h2>
      <div class="radios" style="margin-top:12px" id="mvGrpList">
        ${groups.map((g) => `<button type="button" data-g="${esc(g)}" class="${g === cur ? 'on' : ''}">${esc(g)}</button>`).join('')}
      </div>
      <div class="foot"><button type="button" class="btn" data-x="0">关闭</button></div>`,
    (m, close) => {
      $('[data-x="0"]', m).onclick = close;
      $$('#mvGrpList button', m).forEach((b) => (b.onclick = () => {
        S.buddyMeta[id] = { ...(S.buddyMeta[id] || {}), group: b.dataset.g };
        openGroups.add(b.dataset.g);
        Study.save();
        close();
        toast(`已将${p.name}移至「${b.dataset.g}」`);
        renderDrawer();
      }));
    });
  }

  function manageBuddyDangerModal(id) {
    const p = person(id);
    modal(`<h2>管理搭子 · ${esc(p.name)}</h2>
      <p class="sub">你可以将 TA 从搭子列表移除，或屏蔽后不再接收 TA 的邀请与申请。</p>
      <div class="foot" style="justify-content:space-between">
        <button type="button" class="btn" data-x="0">取消</button>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" data-x="rm">移除搭子</button>
          <button type="button" class="btn danger" data-x="bl">屏蔽此人</button>
        </div>
      </div>`,
    (m, close) => {
      $('[data-x="0"]', m).onclick = close;
      $('[data-x="rm"]', m).onclick = () => { S.buddies[id] = 'none'; expandedBuddy = null; Study.save(); close(); toast(`已移除${p.name}`); sync(); };
      $('[data-x="bl"]', m).onclick = () => { S.buddies[id] = 'blocked'; expandedBuddy = null; Study.save(); close(); toast(`已屏蔽${p.name}`); sync(); };
    });
  }

  /* ---------- 好友 1v1 密聊页（剑网3风格私聊 + 快捷跨房联动条） ---------- */
  function renderBuddyDMPage(el, fid) {
    const p = person(fid);
    if (!p) { buddySubPage = 'list'; return renderBuddiesListTab(el); }
    const msgs = dmListOf(fid);
    const inRoom = room.members.includes(fid);
    const st = inRoom ? statusOf(fid) : (fid === 'chen' ? 'offline' : statusOf(fid));
    const m = stMeta(st);
    const bRoom = buddyRoomOf(fid);
    const canFollow = !inRoom && st !== 'offline' && bRoom;

    el.innerHTML = `
      <div class="sub-nav" style="margin-bottom:8px">
        <button type="button" class="sub-back" id="dmBack">${icon('chev-left', 'xs')}搭子</button>
        <div class="dm-head-who">
          <b>${esc(p.name)}</b>
          <small><i style="background:${m.color}"></i>${m.label}${bRoom && st !== 'offline' ? ` · ${esc(bRoom.name)}` : ''}</small>
        </div>
        <button type="button" class="icon-btn sm" id="dmCardBtn" title="打开目标名片">${icon('more', 'xs')}</button>
      </div>

      <div class="dm-quick-bar">
        ${canFollow ? `<button type="button" class="dm-qbtn" id="dmFollow">${icon('compass', 'xs')}跟进同房</button>` : ''}
        ${!inRoom && st !== 'offline' ? `<button type="button" class="dm-qbtn" id="dmInv">${icon('user-plus', 'xs')}${invitedSet.has(fid) ? '已邀来房' : '邀来我房'}</button>` : ''}
        <button type="button" class="dm-qbtn" id="dmVisit">${icon('door', 'xs')}串门</button>
        ${st !== 'offline' ? `<button type="button" class="dm-qbtn" id="dmDisc">${icon('mic', 'xs')}拉讨论</button>` : ''}
        <button type="button" class="dm-qbtn" id="dmNote">${icon('note', 'xs')}留便签</button>
      </div>

      <div class="rm-chat-box dm-box">
        <div class="rm-chat-msgs dm-msgs" id="dmMsgs">
          ${msgs.length ? msgs.map((msg) => `
            <div class="rm-cmsg ${msg.who === 'me' ? 'me' : ''}">
              <small>${msg.who === 'me' ? '我' : esc(p.name)} · ${clock(msg.at)}</small>
              <p>${esc(msg.text)}</p>
            </div>`).join('') : `<p class="empty" style="padding:28px 0">和${esc(p.name)}开启 1 对 1 密聊吧，消息仅你们可见～</p>`}
        </div>
        <div class="rm-chat-input">
          <input class="inp" id="dmIn" maxlength="180" placeholder="给${esc(p.name)}发一条密聊（回车发送）…" value="${esc(dmDraft)}">
          <button type="button" class="btn sm primary" id="dmSend">发送</button>
        </div>
      </div>`;

    $('#dmBack', el).onclick = () => { buddySubPage = 'list'; UI.renderPanel(); };
    $('#dmCardBtn', el).onclick = () => openFriendCard(fid);
    $('#dmFollow', el) && ($('#dmFollow', el).onclick = () => { if (bRoom) { enterStudyRoom(bRoom); openModule('room', 'home'); } });
    $('#dmInv', el) && ($('#dmInv', el).onclick = () => { sendInvite(fid); renderBuddyDMPage(el, fid); });
    $('#dmVisit', el).onclick = () => { closeDrawer(); App.visitFriend(fid); };
    $('#dmDisc', el) && ($('#dmDisc', el).onclick = () => { closeDrawer(); quickInviteDiscuss(fid); });
    $('#dmNote', el).onclick = () => window.DeskNotes?.openFriendDesk(fid);

    const box = $('#dmMsgs', el);
    if (box) box.scrollTop = box.scrollHeight;
    const inp = $('#dmIn', el);
    const sendDM = () => {
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      msgs.push({ id: 'dm_' + Date.now(), who: 'me', text: txt, at: Date.now(), unread: false });
      if (msgs.length > 80) msgs.splice(0, msgs.length - 80);
      dmDraft = '';
      Study.save();
      renderBuddyDMPage(el, fid);
      $('#dmIn', el)?.focus();
      if (Study.isDemo() && st !== 'offline') {
        setTimeout(() => {
          const replies = [
            '收到啦！我把手头这题写完就找你～',
            '好呀，待会我们直接进讨论间语音对一下？',
            '哈哈哈一起加油！记得喝水别久坐',
            '我刚在桌角给你贴了张小纸条，记得看～',
          ];
          const isOpen = UI.current() === 'room' && socialTab === 'buddies' && buddySubPage === 'dm' && activeDmId === fid;
          dmListOf(fid).push({ id: 'dm_' + Date.now(), who: fid, text: pick(replies), at: Date.now(), unread: !isOpen });
          Study.save();
          paintMembers();
          if (UI.current() === 'room' && socialTab === 'buddies') renderDrawer();
        }, 1450);
      }
    };
    if (inp) {
      inp.oninput = (e) => { dmDraft = e.target.value; };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendDM(); });
    }
    $('#dmSend', el).onclick = sendDM;
  }

  let creatingGroup = false;
  let renamingGroup = '';
  let dragState = null; // { kind: 'buddy' | 'group', id: string }

  function renameBuddyGroup(oldName, newName) {
    const clean = String(newName || '').trim().slice(0, 12);
    if (!clean || clean === oldName) { renamingGroup = ''; return; }
    if (buddyGroups().includes(clean)) { toast('已有同名分组'); return; }
    const idx = S.buddyGroups.indexOf(oldName);
    if (idx < 0) return;
    S.buddyGroups[idx] = clean;
    Object.keys(PEOPLE).forEach((id) => {
      if (buddyGroupOf(id) === oldName) {
        S.buddyMeta[id] = { ...(S.buddyMeta[id] || {}), group: clean };
      }
    });
    if (openGroups.has(oldName)) { openGroups.delete(oldName); openGroups.add(clean); }
    renamingGroup = '';
    Study.save();
    toast(`分组已更名为「${clean}」`);
  }

  function moveBuddyToGroup(id, targetGrp) {
    if (!id || !targetGrp || !buddyGroups().includes(targetGrp)) return;
    const prev = buddyGroupOf(id);
    if (prev === targetGrp) return;
    S.buddyMeta[id] = { ...(S.buddyMeta[id] || {}), group: targetGrp };
    openGroups.add(targetGrp);
    Study.save();
    toast(`已将${PEOPLE[id]?.name || '搭子'}移至「${targetGrp}」`);
  }

  function reorderBuddyGroup(fromGrp, toGrp, after = false) {
    if (!fromGrp || !toGrp || fromGrp === toGrp) return;
    const list = S.buddyGroups;
    const fromIdx = list.indexOf(fromGrp);
    if (fromIdx < 0) return;
    list.splice(fromIdx, 1);
    let toIdx = list.indexOf(toGrp);
    if (toIdx < 0) { list.push(fromGrp); }
    else { list.splice(after ? toIdx + 1 : toIdx, 0, fromGrp); }
    Study.save();
    toast(`已调整分组「${fromGrp}」顺序`);
  }

  function renderBuddiesListTab(el) {
    const B = S.buddies, ids = Object.keys(PEOPLE);
    const pendingReqs = Object.values(B || {}).filter((v) => v === 'request').length;
    const q = buddyQuery.trim().toLowerCase();
    const allFriends = ids
      .filter((id) => B[id] === 'friend')
      .filter((id) => !q || (PEOPLE[id].name + ' ' + (PEOPLE[id].ksid || '') + ' ' + (PEOPLE[id].goal || '')).toLowerCase().includes(q))
      .sort((a, b) => (unreadDMOf(b) - unreadDMOf(a)) || ((STATUS_RANK[statusOf(a)] ?? 9) - (STATUS_RANK[statusOf(b)] ?? 9)));

    const groups = buddyGroups();
    el.innerHTML = `
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px">
        <div class="soul-search" style="flex:1;margin:0">
          ${icon('search', 'xs')}
          <input id="bdSearchIn" maxlength="20" placeholder="搜索搭子…" value="${esc(buddyQuery)}">
          ${q ? `<button class="icon-btn sm" style="width:22px;height:22px" id="bdSearchClr">${icon('x', 'xs')}</button>` : ''}
        </div>
        <button type="button" class="btn sm ${pendingReqs ? 'primary' : ''}" id="openBdAddBtn" title="好友申请与添加">${icon('user-plus', 'xs')}${pendingReqs ? `申请 ${pendingReqs}` : '添加'}</button>
        <button type="button" class="icon-btn sm ${creatingGroup ? 'on' : ''}" id="newBgBtn" title="新建好友分组">${icon('list', 'xs')}</button>
      </div>

      ${creatingGroup ? `
        <div class="bd-inline-grp" id="bdInlineGrpBox">
          <input class="inp" id="bdNewGrpIn" maxlength="12" placeholder="输入新分组名（如：高数冲刺）">
          <button type="button" class="btn sm primary" id="bdNewGrpOk">创建</button>
          <button type="button" class="icon-btn sm" id="bdNewGrpCancel" title="取消">${icon('x', 'xs')}</button>
        </div>` : ''}

      <div class="qq-groups" id="bdGroupsList">
        ${groups.map((grp) => {
          const members = allFriends.filter((id) => buddyGroupOf(id) === grp);
          const onlineCnt = members.filter((id) => statusOf(id) !== 'offline').length;
          const isOpen = q ? members.length > 0 : openGroups.has(grp);
          const isCustom = !DEFAULT_BUDDY_GROUPS.includes(grp);
          const isRenaming = renamingGroup === grp;
          return `<div class="qq-grp ${isOpen ? 'open' : ''}" data-grp-box="${esc(grp)}">
            <div class="qq-grp-head" data-ghead="${esc(grp)}" draggable="${isRenaming ? 'false' : 'true'}">
              <span class="qq-drag-grip" title="按住拖动调整分组顺序">⋮⋮</span>
              ${icon(isOpen ? 'chev-down' : 'chev-right', 'xs')}
              ${isRenaming
                ? `<input class="inp qq-gname-in" id="qqRenameIn" maxlength="12" value="${esc(grp)}">`
                : `<b title="双击可重命名">${esc(grp)}</b>`}
              <span class="qq-cnt">${onlineCnt}/${members.length}</span>
              ${!isRenaming ? `<button type="button" class="icon-btn sm qq-gedit" data-gedit="${esc(grp)}" title="重命名分组">${icon('pen', 'xs')}</button>` : ''}
              ${isCustom && !isRenaming ? `<button type="button" class="icon-btn sm qq-gdel" data-gdel="${esc(grp)}" title="删除此分组">${icon('x', 'xs')}</button>` : ''}
            </div>
            ${isOpen ? `
              <div class="qq-list" data-glist="${esc(grp)}">
                ${members.map((id) => {
                  const p = PEOPLE[id], inRoom = room.members.includes(id);
                  const st = inRoom ? statusOf(id) : (id === 'chen' ? 'offline' : statusOf(id));
                  const m = stMeta(st);
                  const bRoom = buddyRoomOf(id);
                  const unread = unreadDMOf(id);
                  const isExp = expandedBuddy === id;
                  const lastMsg = dmListOf(id).slice(-1)[0];
                  const sub = unread && lastMsg
                    ? `密聊：${lastMsg.text}`
                    : [m.label, bRoom && !inRoom && st !== 'offline' ? `在「${bRoom.name}」` : (p.goal ? p.goal.slice(0, 14) : '')].filter(Boolean).join(' · ');
                  return `<div class="bd-item-wrap ${isExp ? 'is-open' : ''}" draggable="true" data-drag-buddy="${id}">
                    <div class="bd-clean-row ${m.cls}" data-bcard="${id}">
                      <span class="ag-m-av" style="${face(p.outfit)}"><i style="background:${m.color}"></i></span>
                      <div class="ag-m-info">
                        <b>${esc(p.name)}${inRoom ? '<span class="tag ok">同房</span>' : ''}${unread ? `<span class="bd-unread-pill">${unread}</span>` : ''}</b>
                        <small class="${unread ? 'is-unread' : ''}">${esc(sub)}</small>
                      </div>
                      <button type="button" class="icon-btn sm bd-dm-btn ${unread ? 'has-new' : ''}" data-bdm="${id}" title="1 对 1 密聊">${icon('chat', 'xs')}</button>
                      <button type="button" class="icon-btn sm bd-exp-btn" data-bexp="${id}" title="${isExp ? '收起互动' : '展开全部互动与分组'}">${icon(isExp ? 'chev-up' : 'more', 'xs')}</button>
                    </div>
                    ${isExp ? `
                      <div class="bd-act-tray">
                        <div class="bd-act-grid">
                          <button type="button" class="bd-act-ic" data-ba="dm:${id}">${icon('chat', 'xs')}<span>密聊</span></button>
                          <button type="button" class="bd-act-ic" data-ba="poke:${id}">${icon('hand', 'xs')}<span>拍一拍</span></button>
                          <button type="button" class="bd-act-ic" data-ba="visit:${id}">${icon('desk', 'xs')}<span>去串门</span></button>
                          <button type="button" class="bd-act-ic" data-ba="note:${id}">${icon('note', 'xs')}<span>留纸条</span></button>
                          <button type="button" class="bd-act-ic" data-ba="disc:${id}">${icon('mic', 'xs')}<span>约讨论</span></button>
                          <button type="button" class="bd-act-ic" data-ba="sched:${id}">${icon('timer', 'xs')}<span>约一起学</span></button>
                          ${bRoom && !inRoom && st !== 'offline' ? `<button type="button" class="bd-act-ic is-hi" data-ba="follow:${id}">${icon('door', 'xs')}<span>跟进同房</span></button>` : ''}
                          <button type="button" class="bd-act-ic is-warn" data-ba="more:${id}">${icon('sliders', 'xs')}<span>管理</span></button>
                        </div>
                        <div class="bd-grp-pills">
                          <span>分组</span>
                          ${groups.map((gName) => `<button type="button" class="bd-gpill ${gName === grp ? 'on' : ''}" data-mv="${id}:${esc(gName)}">${esc(gName)}</button>`).join('')}
                        </div>
                      </div>` : ''}
                  </div>`;
                }).join('') || '<div class="qq-empty">把搭子拖到这里即可加入分组</div>'}
              </div>` : ''}
          </div>`;
        }).join('')}
      </div>`;

    const sIn = $('#bdSearchIn', el);
    if (sIn) {
      let ime = false;
      const apply = (val) => { buddyQuery = val; renderBuddiesListTab(el); const ni = $('#bdSearchIn', el); if (ni) { ni.focus(); ni.setSelectionRange(buddyQuery.length, buddyQuery.length); } };
      sIn.addEventListener('compositionstart', () => { ime = true; });
      sIn.addEventListener('compositionend', (e) => { ime = false; apply(e.target.value); });
      sIn.oninput = (e) => { if (ime || e.isComposing) return; apply(e.target.value); };
    }
    $('#bdSearchClr', el) && ($('#bdSearchClr', el).onclick = () => { buddyQuery = ''; renderBuddiesListTab(el); });
    $('#openBdAddBtn', el).onclick = () => { buddySubPage = 'add'; UI.renderPanel(); };
    $('#newBgBtn', el).onclick = () => {
      creatingGroup = !creatingGroup;
      renamingGroup = '';
      renderBuddiesListTab(el);
      if (creatingGroup) setTimeout(() => $('#bdNewGrpIn', el)?.focus(), 20);
    };

    if (creatingGroup) {
      const doCreateGrp = () => {
        const name = ($('#bdNewGrpIn', el)?.value || '').trim();
        if (!name) return toast('请填写分组名称');
        if (buddyGroups().includes(name)) return toast('已有同名分组');
        S.buddyGroups.push(name);
        openGroups.add(name);
        creatingGroup = false;
        Study.save();
        toast(`已创建分组「${name}」`);
        renderBuddiesListTab(el);
      };
      $('#bdNewGrpOk', el).onclick = doCreateGrp;
      $('#bdNewGrpCancel', el).onclick = () => { creatingGroup = false; renderBuddiesListTab(el); };
      $('#bdNewGrpIn', el)?.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') doCreateGrp();
        if (e.key === 'Escape') { creatingGroup = false; renderBuddiesListTab(el); }
      });
    }

    if (renamingGroup) {
      const rin = $('#qqRenameIn', el);
      if (rin) {
        rin.focus(); rin.select();
        const commitRename = () => { renameBuddyGroup(renamingGroup, rin.value); renderBuddiesListTab(el); };
        rin.onclick = (e) => e.stopPropagation();
        rin.onblur = commitRename;
        rin.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') commitRename();
          if (e.key === 'Escape') { renamingGroup = ''; renderBuddiesListTab(el); }
        };
      }
    }

    $$('[data-ghead]', el).forEach((h) => {
      h.onclick = (e) => {
        if (e.target.closest('[data-gdel], [data-gedit], input')) return;
        const g = h.dataset.ghead;
        if (openGroups.has(g)) openGroups.delete(g); else openGroups.add(g);
        renderBuddiesListTab(el);
      };
      h.ondblclick = (e) => {
        if (e.target.closest('button, input')) return;
        e.stopPropagation();
        renamingGroup = h.dataset.ghead;
        creatingGroup = false;
        renderBuddiesListTab(el);
      };
    });
    $$('[data-gedit]', el).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      renamingGroup = b.dataset.gedit;
      creatingGroup = false;
      renderBuddiesListTab(el);
    }));
    $$('[data-gdel]', el).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); deleteBuddyGroup(b.dataset.gdel); }));
    $$('[data-bdm]', el).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); openBuddyDM(b.dataset.bdm); }));
    $$('[data-bexp]', el).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      const id = b.dataset.bexp;
      expandedBuddy = expandedBuddy === id ? null : id;
      renderBuddiesListTab(el);
    }));
    $$('[data-bcard]', el).forEach((row) => (row.onclick = (e) => {
      if (e.target.closest('button')) return;
      const id = row.dataset.bcard;
      expandedBuddy = expandedBuddy === id ? null : id;
      renderBuddiesListTab(el);
    }));
    $$('[data-ba]', el).forEach((btn) => (btn.onclick = (e) => {
      e.stopPropagation();
      const [act, id] = btn.dataset.ba.split(':');
      if (act === 'dm') openBuddyDM(id);
      else if (act === 'poke') pokeBuddy(id);
      else if (act === 'visit') { closeDrawer(); App.visitFriend(id); }
      else if (act === 'note') window.DeskNotes?.openFriendDesk?.(id);
      else if (act === 'disc') { closeDrawer(); quickInviteDiscuss(id); }
      else if (act === 'sched') scheduleCoStudyModal(id);
      else if (act === 'follow') { const br = buddyRoomOf(id); if (br) { enterStudyRoom(br); openModule('room', 'home'); } }
      else if (act === 'more') manageBuddyDangerModal(id);
    }));
    $$('[data-mv]', el).forEach((btn) => (btn.onclick = (e) => {
      e.stopPropagation();
      const idx = btn.dataset.mv.indexOf(':');
      const id = btn.dataset.mv.slice(0, idx);
      const grp = btn.dataset.mv.slice(idx + 1);
      moveBuddyToGroup(id, grp);
      renderBuddiesListTab(el);
    }));

    /* 拖拽改分组 & 拖拽调整分组排序 */
    const clearDropMarks = () => {
      $$('.qq-grp', el).forEach((g) => g.classList.remove('is-drop-buddy', 'is-drop-before', 'is-drop-after'));
    };
    $$('[data-drag-buddy]', el).forEach((row) => {
      row.addEventListener('dragstart', (e) => {
        dragState = { kind: 'buddy', id: row.dataset.dragBuddy };
        row.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', `buddy:${row.dataset.dragBuddy}`); } catch {}
      });
      row.addEventListener('dragend', () => {
        dragState = null;
        row.classList.remove('is-dragging');
        clearDropMarks();
      });
    });
    $$('[data-ghead]', el).forEach((head) => {
      head.addEventListener('dragstart', (e) => {
        if (renamingGroup) { e.preventDefault(); return; }
        dragState = { kind: 'group', id: head.dataset.ghead };
        head.closest('.qq-grp')?.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', `group:${head.dataset.ghead}`); } catch {}
      });
      head.addEventListener('dragend', () => {
        dragState = null;
        $$('.qq-grp', el).forEach((g) => g.classList.remove('is-dragging'));
        clearDropMarks();
      });
    });
    $$('[data-grp-box]', el).forEach((box) => {
      const targetGrp = box.dataset.grpBox;
      box.addEventListener('dragover', (e) => {
        if (!dragState) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearDropMarks();
        if (dragState.kind === 'buddy') {
          box.classList.add('is-drop-buddy');
        } else if (dragState.kind === 'group' && dragState.id !== targetGrp) {
          const rect = box.getBoundingClientRect();
          const after = (e.clientY - rect.top) > rect.height / 2;
          box.classList.add(after ? 'is-drop-after' : 'is-drop-before');
        }
      });
      box.addEventListener('dragleave', (e) => {
        if (!box.contains(e.relatedTarget)) {
          box.classList.remove('is-drop-buddy', 'is-drop-before', 'is-drop-after');
        }
      });
      box.addEventListener('drop', (e) => {
        if (!dragState) return;
        e.preventDefault();
        const st = dragState;
        dragState = null;
        const after = box.classList.contains('is-drop-after');
        clearDropMarks();
        if (st.kind === 'buddy') {
          moveBuddyToGroup(st.id, targetGrp);
          renderBuddiesListTab(el);
        } else if (st.kind === 'group' && st.id !== targetGrp) {
          reorderBuddyGroup(st.id, targetGrp, after);
          renderBuddiesListTab(el);
        }
      });
    });
  }

  function renderBuddiesAddTab(el) {
    const B = S.buddies, ids = Object.keys(PEOPLE);
    const reqs = ids.filter((id) => B[id] === 'request'), blocked = ids.filter((id) => B[id] === 'blocked');
    el.innerHTML = `
      <div class="sub-nav">
        <button type="button" class="sub-back" id="bdAddBack">${icon('chev-left', 'xs')}返回</button>
        <b>申请与添加搭子</b>
        <span></span>
      </div>
      ${reqs.length ? `<div class="sec" style="margin-top:4px"><div class="sec-h"><h3>搭子申请</h3><small>${reqs.length} 条</small></div>${reqs.map((id) => `<div class="person"><span class="m-face" style="${face(PEOPLE[id].outfit)}"></span><div class="pi"><b>${PEOPLE[id].name}</b><small>想和你成为自习搭子 · ${esc(PEOPLE[id].goal)}</small></div><button class="btn sm ghost" data-no="${id}">忽略</button><button class="btn sm accent" data-yes="${id}">接受</button></div>`).join('')}</div>` : ''}
      <div class="sec" ${reqs.length ? '' : 'style="margin-top:4px"'}><div class="sec-h"><h3>添加新搭子</h3></div><div style="display:flex;gap:6px"><input class="inp" id="addId" placeholder="输入看山号（如 KS1024）"><button class="btn sm accent" id="addBtn">发送申请</button></div></div>
      ${blocked.length ? `<div class="sec"><div class="sec-h"><h3>已屏蔽</h3></div>${blocked.map((id) => `<div class="person"><span class="m-face" style="${face(PEOPLE[id].outfit)}"></span><div class="pi"><b>${PEOPLE[id].name}</b><small>已屏蔽</small></div><button class="btn sm ghost" data-unb="${id}">取消屏蔽</button></div>`).join('')}</div>` : ''}`;
    $('#bdAddBack', el).onclick = () => { buddySubPage = 'list'; UI.renderPanel(); };
    const set = (id, v, msg) => { S.buddies[id] = v; Study.save(); toast(msg); sync(); };
    $$('[data-yes]', el).forEach((b) => (b.onclick = () => set(b.dataset.yes, 'friend', `已和${PEOPLE[b.dataset.yes].name}成为自习搭子`)));
    $$('[data-no]', el).forEach((b) => (b.onclick = () => set(b.dataset.no, 'none', '已忽略')));
    $$('[data-unb]', el).forEach((b) => (b.onclick = () => set(b.dataset.unb, 'friend', '已取消屏蔽')));
    $('#addBtn', el).onclick = () => { const v = $('#addId', el).value.trim(); if (!v) return toast('先输入看山号'); toast(`已向 ${v} 发送搭子申请`); $('#addId', el).value = ''; };
  }

  function copy(text, msg) { navigator.clipboard?.writeText(text).catch(() => {}); toast(msg); }

  /* ---------- 共学区 AI 记录兼容 ---------- */
  const roomCtx = { id: 'room', kind: 'room', get topic() { return `共学区 · ${roomName()}`; }, desc: '', link: '', join: 'room', get cap() { return capOf(); }, host: 'me', get members() { return room.members; }, rec: false };
  let roomTalkI = 0, roomTalkT = null;
  function roomTalk() {
    const present = room.members.filter((id) => id !== 'me' && statusOf(id) !== 'discuss');
    if (Minutes.ctx() !== roomCtx || Minutes.state() !== 'recording' || room.quiet || !present.length || roomTalkI >= SCRIPT.length) return;
    const [role, text] = SCRIPT[roomTalkI++];
    const who = role === 'lin' ? present[0] : present[1] || present[0];
    if (isDemo()) Minutes.capture({ who, name: PEOPLE[who].name, text, kind: 'voice' }, roomCtx);
    App.refreshAI && App.refreshAI();
  }
  function startRoomTalk() { roomTalkI = 0; clearInterval(roomTalkT); roomTalkT = setInterval(roomTalk, 4800); }
  function setQuiet(v) { room.quiet = v; renderDrawer(); }

  setInterval(() => {
    Object.entries(fstate).forEach(([id, f]) => {
      if (f.status !== 'discuss' && f.status !== 'away') {
        if (f.status === 'study') f.today += 20000;
        if (Math.random() < 0.08) f.status = f.status === 'study' ? 'rest' : 'study';
      }
    });
    paintMembers();
    if (App.visiting) App.syncAvatar();
    if (UI.current() === 'room' && (roomPage === 'home' || roomPage === 'members')) renderDrawer();
  }, 20000);

  /* ---------- 讨论间：一键直接创建、默认仅语音（发起者开麦/加入者闭麦）、原位改主题 ---------- */
  const roomRecBusy = () => Minutes.ctx() === roomCtx && ['consent', 'recording', 'paused'].includes(Minutes.state());
  const myOwnedOrActiveTable = () => my?.table || tables.find((t) => t.host === 'me' || t.members.includes('me'));

  function quickInviteDiscuss(friendId) {
    if (roomRecBusy()) return toast('共学区正在 AI 记录，请先停止再去讨论间');
    const p = person(friendId); if (!p || friendId === 'me') return createTable();
    const mine = myOwnedOrActiveTable();
    if (mine) {
      if (my) return toast('你已在讨论间中，同一时间仅支持在一个讨论间');
      connectAndEnterTable(mine, mine.host === 'me', friendId);
      return;
    }
    const friendTable = tables.find((t) => t.members.includes(friendId) && t.members.length < t.cap);
    if (friendTable) {
      connectAndEnterTable(friendTable, false);
      return;
    }
    const topic = S.goal || `和${p.name}的讨论间`;
    const t = { id: 't' + Date.now(), topic, desc: '', link: '', para: '', join: 'room', cap: 6, host: 'me', members: [], rec: false };
    tables.unshift(t);
    connectAndEnterTable(t, true, friendId);
  }

  let discDraftTopic = '';
  let discSceneTag = '答疑';
  let discCreateOpen = false;

  function createTable(customTopic = '', sceneTag = '') {
    if (myOwnedOrActiveTable()) return toast('你已有进行中的讨论间');
    if (roomRecBusy()) return toast('共学区正在 AI 记录，请先停止');
    const topic = String(customTopic || '').trim() || S.goal || '学习讨论间';
    const t = { id: 't' + Date.now(), topic, tag: sceneTag || discSceneTag || '答疑', desc: '', link: '', para: '', join: 'room', cap: 6, host: 'me', members: [], rec: false };
    tables.unshift(t);
    discCreateOpen = false;
    pushFeed(`你发起了讨论间「${topic}」`, { act: 'table', targetId: t.id, actLabel: '回到讨论' });
    connectAndEnterTable(t, true);
  }

  function startDiscussionWithTopic({ topic = '', source = null, sceneTag = '答疑' } = {}) {
    if (isSolo()) {
      toast('单人模式下暂不支持多人语音讨论，先去换房大厅加入一个房间吧');
      openModule('lobby', 'public');
      return false;
    }
    if (window.IceMap?.isOpen?.()) window.IceMap.close();
    if (my) {
      if (source) shareSource(source);
      if (my.minimized) restoreTable();
      toast(`已带入当前讨论间「${my.table.topic}」`);
      return true;
    }
    if (roomRecBusy()) { toast('请先结束当前正在进行的记录'); return false; }
    const cleanTopic = String(topic || '').trim().slice(0, 36) || S.goal || '学习讨论间';
    const t = { id: 't' + Date.now(), topic: cleanTopic, tag: sceneTag || '答疑', desc: '', link: '', para: '', join: 'room', cap: 6, host: 'me', members: [], rec: false, pins: [] };
    if (source && source.title) {
      t.pins.push({ n: source.n || 1, sourceId: source.sourceId || '', title: source.title, para: source.para || '', url: source.url || '', author: source.author || '' });
    }
    tables.unshift(t);
    discCreateOpen = false;
    pushFeed(`你发起了讨论间「${cleanTopic}」`, { act: 'table', targetId: t.id, actLabel: '回到讨论' });
    connectAndEnterTable(t, true);
    return true;
  }

  function joinTableDirect(t) {
    if (!t) return;
    if (my) return toast('同一时间只能在一张讨论桌上');
    if (roomRecBusy()) return toast('共学区正在 AI 记录，先停止再去讨论桌');
    if (t.members.length >= t.cap) return toast('这张桌子已满');
    connectAndEnterTable(t, t.host === 'me');
  }

  function connectAndEnterTable(t, isCreator = false, invitedId = null) {
    const el = $('#tableTrans');
    const partner = invitedId ? person(invitedId) : (t.members.find((id) => id !== 'me') ? person(t.members.find((id) => id !== 'me')) : null);
    el.innerHTML = `
      <div class="tvt-av">
        <span style="${face(S.outfit)}"></span>
        ${partner ? `<div class="tvt-link"></div><span style="${face(partner.outfit)}"></span>` : ''}
      </div>
      <div style="text-align:center">
        <b style="font-size:16px;display:block">${partner ? `正在进入与${partner.name}的讨论间` : '正在进入讨论间'}</b>
        <small style="opacity:.75;font-size:12px;display:block;margin-top:4px">${isCreator ? '默认开启语音麦克风，视频保持关闭…' : '默认闭麦静音加入，视频保持关闭…'}</small>
      </div>
      <div class="tvt-bar"><i></i></div>`;
    el.hidden = false;
    setTimeout(() => {
      el.hidden = true; el.innerHTML = '';
      enterTable(t, isCreator, invitedId);
    }, 850);
  }

  /* 语音讨论间高质感产品界面：首屏去表单化 + L1 极光氛围6席微缩麦位主卡 + L3 去框沉底历史纪要 */
  function renderTablesTab(el) {
    const recentMins = (S.minutes || []).slice(0, 4);
    if (isSolo()) {
      el.innerHTML = `
        <div class="vdisc-solo-empty">
          <b>当前处于单人独处自习</b>
          <p>加入任意自习室后，即可和同房伙伴发起或加入语音讨论。</p>
          <button type="button" class="btn sm primary" id="discGoLobby">${icon('compass', 'xs')}去换房大厅加入房间</button>
        </div>
        ${recentMins.length ? `
          <div class="vhist-sec">
            <div class="vhist-h"><span>最近讨论与纪要</span><small>${recentMins.length}</small></div>
            <div class="vhist-list">
              ${recentMins.map((min) => `
                <div class="vhist-row">
                  <div class="vhist-meta">
                    <b>${esc(min.topic || '语音讨论')}</b>
                    <small>${min.at ? `${date(min.at)} ${clock(min.at)}` : ''}</small>
                  </div>
                  <div class="vhist-acts">
                    <button type="button" data-omin="${min.id}">看纪要</button>
                  </div>
                </div>`).join('')}
            </div>
          </div>` : ''}`;
      $('#discGoLobby', el).onclick = () => openModule('lobby', 'public');
      $$('[data-omin]', el).forEach((b) => (b.onclick = () => {
        if (window.Minutes?.open) Minutes.open(b.dataset.omin);
        else window.AISummary?.openDisc();
      }));
      return;
    }

    const visible = tables.filter((t) => t.join === 'room' || t.members.includes('me') || t.host === 'me');
    const mine = myOwnedOrActiveTable();
    const defaultTopic = discDraftTopic || S.goal || '';
    const showCreate = !mine && (discCreateOpen || visible.length === 0);

    el.innerHTML = `
      <div class="vdisc-top">
        <span class="vdisc-room-ctx"><b>${esc(activeRoom().name)}</b></span>
        ${mine
          ? `<button type="button" class="vdisc-new-btn live" id="backMineTop">${icon('mic', 'xs')}回到讨论</button>`
          : (visible.length > 0
            ? `<button type="button" class="vdisc-new-btn ${discCreateOpen ? 'on' : ''}" id="toggleDiscCreate">${discCreateOpen ? '收起' : '+ 发起讨论'}</button>`
            : '')}
      </div>

      ${showCreate ? `
        <div class="vdisc-create ${visible.length === 0 ? 'hero-empty' : ''}">
          <div class="dc-head">
            <b>${visible.length === 0 ? '开启本房第一间语音讨论' : '发起新的语音讨论'}</b>
            <div class="dc-scenes">
              ${['答疑', '复盘', '闲聊'].map((tag) => `<button type="button" class="${discSceneTag === tag ? 'on' : ''}" data-dscene="${tag}">${tag}</button>`).join('')}
            </div>
          </div>
          <div class="dc-in-row">
            <input class="inp" id="dcTopicIn" maxlength="36" placeholder="输入讨论议题…" value="${esc(defaultTopic)}">
            <button type="button" class="vdisc-go-btn" id="newT">${icon('mic', 'xs')}开始讨论</button>
          </div>
        </div>` : ''}

      ${visible.length ? `
        <div class="vhero-list">
          ${visible.map((t) => {
            const inHere = t.members.includes('me');
            const isMine = my && my.table === t;
            const hasBuddy = t.members.some((id) => id !== 'me' && S.buddies[id] === 'friend');
            const cap = t.cap || 6;
            const seatsHTML = [...Array(cap)].map((_, i) => {
              const mid = t.members[i];
              if (!mid) return `<span class="vh-slot empty" title="空席位"><i></i></span>`;
              const mp = person(mid);
              const isHost = mid === t.host;
              return `<span class="vh-slot filled ${isHost ? 'is-host' : ''}" style="${face(mp.outfit)}" title="${esc(mp.name)}${isHost ? ' · 主持' : ''}">${isHost ? '<em class="vh-crown">👑</em>' : ''}</span>`;
            }).join('');
            return `<div class="vhero-card ${inHere ? 'is-mine' : ''}">
              <div class="vh-head">
                <span class="vh-live">
                  <span class="eq-wave"><i></i><i></i><i></i></span>
                  ${t.rec ? 'AI 纪要中' : '语音中'}${t.tag ? ` · ${esc(t.tag)}` : ''}
                </span>
                ${hasBuddy ? '<span class="vh-buddy-tag">搭子在桌</span>' : ''}
                <span class="vh-cap">${t.members.length}/${cap}</span>
              </div>

              <h3 class="vh-title">${esc(t.topic)}</h3>

              <div class="vh-seats-wrap">
                <div class="vh-seats">${seatsHTML}</div>
                <small class="vh-host-lbl">${esc(person(t.host).name)} 主持 · 还有 ${Math.max(0, cap - t.members.length)} 个空位</small>
              </div>

              <div class="vh-foot">
                ${isMine
                  ? `<button type="button" class="vh-cta live" data-back="${t.id}">${icon('mic', 'xs')}回到语音讨论 <span>→</span></button>`
                  : `<button type="button" class="vh-cta" data-join="${t.id}" ${mine && mine !== t ? 'disabled' : ''}>${icon('mic', 'xs')}加入语音讨论 <span>→</span></button>`}
              </div>
            </div>`;
          }).join('')}
        </div>` : ''}

      ${recentMins.length ? `
        <div class="vhist-sec">
          <div class="vhist-h"><span>最近讨论与纪要</span><small>${recentMins.length}</small></div>
          <div class="vhist-list">
            ${recentMins.map((min) => `
              <div class="vhist-row">
                <div class="vhist-meta">
                  <b>${esc(min.topic || '语音讨论')}</b>
                  <small>${min.at ? `${date(min.at)} ${clock(min.at)}` : ''}</small>
                </div>
                <div class="vhist-acts">
                  <button type="button" data-omin="${min.id}">看纪要</button>
                  ${!mine ? `<i>·</i><button type="button" data-reopen="${esc(min.topic || '')}">再开一桌</button>` : ''}
                </div>
              </div>`).join('')}
          </div>
        </div>` : ''}`;

    stopKeys(el);
    $('#backMineTop', el) && ($('#backMineTop', el).onclick = () => { closeDrawer(); restoreTable(); });
    $('#toggleDiscCreate', el) && ($('#toggleDiscCreate', el).onclick = () => {
      discCreateOpen = !discCreateOpen;
      renderTablesTab(el);
      if (discCreateOpen) $('#dcTopicIn', el)?.focus();
    });
    $$('[data-dscene]', el).forEach((b) => (b.onclick = () => { discSceneTag = b.dataset.dscene; renderTablesTab(el); }));
    const tIn = $('#dcTopicIn', el);
    if (tIn) {
      tIn.oninput = (e) => { discDraftTopic = e.target.value; };
      tIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = tIn.value.trim(); discDraftTopic = ''; createTable(v, discSceneTag); } });
    }
    $('#newT', el) && ($('#newT', el).onclick = () => { const v = tIn?.value.trim() || ''; discDraftTopic = ''; createTable(v, discSceneTag); });
    $$('[data-join]', el).forEach((b) => (b.onclick = () => joinTableDirect(tables.find((t) => t.id === b.dataset.join))));
    $$('[data-back]', el).forEach((b) => (b.onclick = () => { closeDrawer(); restoreTable(); }));
    $$('[data-omin]', el).forEach((b) => (b.onclick = () => {
      if (window.Minutes?.open) Minutes.open(b.dataset.omin);
      else window.AISummary?.openDisc();
    }));
    $$('[data-reopen]', el).forEach((b) => (b.onclick = () => createTable(b.dataset.reopen, discSceneTag)));
  }

  /* M5 · Discord/KOOK 风格悬浮语音状态条（最小化回书桌后持续显示连麦状态与快捷控麦/挂断） */
  function paintVoiceDock() {
    const dock = $('#voiceDock');
    if (!dock) return;
    if (!my || !my.minimized) {
      dock.hidden = true;
      dock.innerHTML = '';
      return;
    }
    const t = my.table;
    dock.hidden = false;
    dock.innerHTML = `
      <span class="vd-dot"></span>
      <button type="button" class="vd-info" id="vdRestore" title="点击回到讨论间">
        <b>${esc(t.topic)}</b>
        <small>语音中 · ${t.members.length}/${t.cap} 人</small>
      </button>
      <button type="button" class="icon-btn sm ${my.mic ? 'vd-mic-on' : ''}" id="vdMic" title="${my.mic ? '闭麦' : '开麦'}">${icon(my.mic ? 'mic' : 'mic-off', 'xs')}</button>
      <button type="button" class="icon-btn sm vd-leave" id="vdLeave" title="离开讨论间">${icon('door', 'xs')}</button>`;
    $('#vdRestore', dock).onclick = restoreTable;
    $('#vdMic', dock).onclick = (e) => {
      e.stopPropagation();
      my.mic = !my.mic;
      App.setSpeaking(my.mic);
      paintVoiceDock();
      syncSpeechRec();
      toast(my.mic ? '麦克风已打开' : '已闭麦');
    };
    $('#vdLeave', dock).onclick = (e) => { e.stopPropagation(); leave(); };
  }

  function minimizeTable() {
    if (!my || my.minimized) return;
    my.minimized = true;
    App.inTable = false;
    document.body.classList.remove('in-table');
    $('#tableView').hidden = true;
    UI.overlay.release('table');
    paintVoiceDock();
    App.syncAvatar(); App.applySound(); App.renderBar();
    window.Perception?.sync(); window.ReminderPanel?.refresh();
    toast('讨论间已最小化，语音保持连接');
    sync();
  }

  function restoreTable() {
    if (!my) return;
    if (!my.minimized) return;
    if (App.visiting) App.leaveVisit(true);
    my.minimized = false;
    App.inTable = true;
    document.body.classList.add('in-table');
    UI.overlay.open('table', leave);
    UI.closePanel(); App.closePopovers(); App.hideBubble();
    $('#tableView').hidden = false;
    paintVoiceDock();
    paintAll();
    App.syncAvatar(); App.applySound(); App.renderBar();
    window.Perception?.sync(); window.ReminderPanel?.refresh();
  }

  /* ---------- 真实浏览器视频摄像头 (getUserMedia) + 真实屏幕共享 (getDisplayMedia) 与清晰权限引导 ---------- */
  async function toggleRealVideo() {
    if (!my) return;
    if (my.video) {
      stopRealVideo();
      toast('视频已关闭，切回看山形象');
      paintAll();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return showPermGuideModal('camera', '当前浏览器环境不支持获取摄像头权限。');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' }, audio: false });
      camStream = stream;
      my.video = true;
      my.mode = 'video';
      const track = stream.getVideoTracks()[0];
      if (track) track.onended = () => { stopRealVideo(); paintAll(); };
      toast('摄像头已开启，已显示实时视频画面');
      paintAll();
    } catch (err) {
      const reason = err.name === 'NotAllowedError'
        ? '浏览器或系统拒绝了摄像头权限。'
        : err.name === 'NotFoundError'
          ? '未检测到可用的摄像头设备。'
          : `无法开启摄像头（${err.name || err.message}）。`;
      showPermGuideModal('camera', reason);
    }
  }

  function stopRealVideo() {
    if (camStream) {
      camStream.getTracks().forEach((tr) => { try { tr.stop(); } catch (e) {} });
      camStream = null;
    }
    if (my) {
      my.video = false;
      my.mode = 'ip';
    }
  }

  function showPermGuideModal(kind, reason) {
    const isCam = kind === 'camera';
    modal(`<h2>${icon(isCam ? 'video' : 'screen')}${isCam ? '如何开启摄像头权限' : '如何开启屏幕共享权限'}</h2>
      <p class="sub">${esc(reason)}</p>
      <div class="card" style="font-size:12.5px;line-height:1.7">
        <b>授权步骤：</b><br>
        1. 若你正在使用内嵌预览窗口，建议在系统 <b>Chrome / Edge</b> 浏览器中打开 <code>${esc(location.href)}</code>；<br>
        2. 点击浏览器地址栏左侧的权限图标，允许本页使用<b>${isCam ? '摄像头' : '屏幕共享'}</b>；<br>
        3. macOS 请检查「系统设置 → 隐私与安全性 → <b>${isCam ? '摄像头' : '录屏与系统录音'}</b>」，勾选当前浏览器后重试。
      </div>
      <div class="foot">
        <button type="button" class="btn ghost" data-x="0">取消</button>
        ${!isCam ? '<button type="button" class="btn" data-x="demo">使用演示共享画布</button>' : ''}
        <button type="button" class="btn primary" data-x="retry">重新请求权限</button>
      </div>`,
    (m, close) => {
      $('[data-x="0"]', m).onclick = close;
      $('[data-x="demo"]', m) && ($('[data-x="demo"]', m).onclick = () => {
        close();
        if (my) { my.share = true; paintAll(); toast('已开启演示共享画布'); }
      });
      $('[data-x="retry"]', m).onclick = () => {
        close();
        if (isCam) toggleRealVideo(); else startRealShare();
      };
    });
  }

  async function startRealShare() {
    if (!my) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      return showPermGuideModal('screen', '当前浏览器环境不支持原生 getDisplayMedia 屏幕共享接口。');
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: false });
      shareStream = stream;
      my.share = true;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => { stopRealShare(true); };
      }
      toast('已开启真实屏幕共享');
      paintAll();
    } catch (err) {
      const reason = err.name === 'NotAllowedError'
        ? '未授予屏幕录制权限，或取消了系统屏幕选择窗口。'
        : `当前环境无法直接拉起屏幕选择器（${err.name || err.message}）。`;
      showPermGuideModal('screen', reason);
    }
  }

  function stopRealShare(silent = false) {
    if (shareStream) {
      shareStream.getTracks().forEach((tr) => { try { tr.stop(); } catch (e) {} });
      shareStream = null;
    }
    if (my && my.share) {
      my.share = false;
      paintAll();
      if (!silent) toast('已停止屏幕共享');
    }
  }

  function paintCaption() {
    const bar = $('#txBar');
    if (!bar || !my) return;
    const recording = Boolean(Minutes.voiceTarget(my.table));
    const hasLiveWords = Boolean(speechInterim || lastCaption);
    // 聊天 Tab 不插入大横条；仅在 AI 转写 Tab，或真正有实时识别文字时轻柔呈现
    const shouldShow = (sideTab === 'transcript' && (my.mic || recording || hasLiveWords))
      || (sideTab === 'chat' && (recording || Boolean(speechInterim)));
    bar.hidden = !shouldShow;
    if (bar.hidden) return;
    bar.classList.toggle('is-rec', recording);
    bar.classList.toggle('is-mic', Boolean(my.mic));
    const statusText = speechStatus && speechStatus !== '正在聆听' ? speechStatus
      : (recording ? 'AI 记录中' : (my.mic ? '语音中' : '已闭麦'));
    const liveWords = speechInterim || lastCaption || '';
    bar.innerHTML = `<span class="tx-pill"><i class="tx-dot"></i><b>${esc(statusText)}</b></span>${liveWords ? `<span class="tx-words" id="txLive" role="status">${esc(liveWords)}</span>` : '<span class="tx-words is-idle" id="txLive" role="status">说话将自动转成文字</span>'}`;
  }
  function closeMic() {
    if (!microphone) return;
    const old = microphone;
    microphone = null;
    speechInterim = ''; speechStatus = ''; speechEngine = '';
    const done = old.close();
    finishingSpeech.add(done);
    done.then(() => finishingSpeech.delete(done));
  }
  function finishSpeech(table) {
    const drains = [...finishingSpeech];
    if (my?.table === table && microphone) drains.push(microphone.setTarget(null));
    return Promise.all(drains);
  }
  function syncSpeechRec() {
    if (!my?.mic) { closeMic(); paintCaption(); return; }
    const seat = my;
    const target = window.Minutes?.voiceTarget(seat.table) || null;
    if (microphone) { microphone.setTarget(target); return; }
    lastCaption = ''; speechInterim = '';
    const input = new RoomMicrophone({
      onState(label) {
        if (my !== seat) return;
        speechStatus = label;
        if (label === '正在聆听') App.setSpeaking(true);
        paintCaption(); paintSeats(); paintCtrls();
      },
      onPartial(text) { if (microphone === input && my === seat) { speechInterim = text; paintCaption(); } },
      onDraft(text) { if (microphone === input && my === seat) { lastCaption = text; paintCaption(); } },
      onEngine(label) { if (microphone === input && my === seat) { speechEngine = label; paintCaption(); } },
      onFinal(text, owner, source) {
        if (owner) Minutes.captureVoice(owner, text, source);
        if (my !== seat || (microphone && microphone !== input)) return;
        lastCaption = text; paintCaption();
        if (sideTab === 'transcript') paintMsgs();
      },
      onError(message) {
        if (microphone !== input || my !== seat) return;
        closeMic(); seat.mic = false; speechStatus = message;
        App.setSpeaking(false); paintSeats(); paintCtrls(); paintCaption(); toast(message);
      },
    });
    microphone = input;
    input.setTarget(target);
    input.start();
  }

  /* ---------- 全屏讨论桌视图 ---------- */
  const SEATS = [[50, 80], [17, 64], [17, 30], [50, 14], [83, 30], [83, 64]];
  const SCRIPT = [
    ['lin', '我觉得主要是学习率太大，可以先减半再试，不过我还没跑完实验。'],
    ['zhou', '也可能是特征没做归一化，先保留这个猜想，我晚点补个对比。'],
    ['lin', '可以，我们把这两个可能原因记进纪要里。'],
    ['zhou', '举个例子：房价和面积量纲差太多，等高线被拉扁，梯度就会震荡。'],
    ['lin', '这个例子很直观！还有个待确认点：动量能不能缓解震荡？'],
  ];
  let scriptI = 0, scriptT = null, chat = [], sideTab = 'chat', sideOpen = true;

  function enterTable(t, isCreator = false, invitedId = null) {
    if (App.visiting) App.leaveVisit(true);
    if (!t.members.includes('me')) t.members.push('me');
    if (invitedId && !t.members.includes(invitedId) && t.members.length < t.cap) {
      t.members.push(invitedId);
      if (fstate[invitedId]) fstate[invitedId].status = 'discuss';
    }
    // 第 4 项：全部能力支持，默认开启语音、关闭视频；发起者默认开麦，他人加入默认闭麦
    const startMic = !!isCreator;
    my = { table: t, mode: 'ip', mic: startMic, video: false, share: false, hand: false, minimized: false, joinedAt: Date.now(), speaking: null, acts: {} };
    lastCaption = speechInterim = speechStatus = '';
    sideTab = 'chat';
    paintVoiceDock();
    gesturePopOpen = false;
    editingTopic = false;
    App.inTable = true; document.body.classList.add('in-table');
    App.setSpeaking(false);
    UI.overlay.open('table', leave);
    UI.closePanel(); App.closePopovers(); App.hideBubble(); App.syncAvatar();
    chat = [{ sys: true, text: `你加入了讨论间 · ${clock(Date.now())}` }];
    if (t.id === 't_seed' && Study.isDemo()) {
      const now = Date.now();
      chat.push(
        { who: 'lin', name: '小林', text: '咱们先对齐 2028 考研基础阶段的时间分配：数学每听完一节马上配 15 道基础题。', at: now - 3 * 60000 },
        { who: 'zhou', name: '小周', text: '同意！英语我建议每天 40 分钟核心词不断档，早年真题阅读先精读拆逻辑。', at: now - 90000 },
      );
    }
    if (invitedId) chat.push({ sys: true, text: `${person(invitedId).name}已同步落座` });
    buildView(); App.applySound(); App.renderBar(); window.Perception?.sync(); window.ReminderPanel?.refresh();
    toast(startMic ? '已创建讨论间，正在开启麦克风' : `已加入「${t.topic}」`);
    const inRoom = room.members.filter((id) => id !== 'me' && !t.members.includes(id) && !tables.some((x) => x !== t && x.members.includes(id)));
    if (!invitedId) {
      inRoom.slice(0, t.cap - t.members.length).forEach((id, i) => setTimeout(() => { if (my && my.table === t) memberJoin(id); }, 2000 + i * 1600));
    }
    scriptI = 0; clearInterval(scriptT); if (isDemo()) scriptT = setInterval(talk, 6200);
    sync();
  }

  function memberJoin(id) {
    const t = my.table; if (t.members.includes(id) || t.members.length >= t.cap) return;
    t.members.push(id); if (fstate[id]) fstate[id].status = 'discuss';
    sysMsg(`${PEOPLE[id].name}加入了讨论间（默认闭麦）`);
    Minutes.onMemberJoin(id, PEOPLE[id].name);
    paintSeats(); sync();
  }
  function sysMsg(text) { chat.push({ sys: true, text }); paintMsgs(); }

  function talk() {
    if (!my) return;
    const t = my.table, present = t.members.filter((id) => id !== 'me');
    if (scriptI >= SCRIPT.length || !present.length) { my.speaking = null; paintSeats(); return; }
    const [role] = SCRIPT[scriptI++];
    const who = role === 'lin' ? present[0] : present[1] || present[0];
    my.speaking = who; paintSeats(); paintMembers();
    if (sideTab === 'transcript') paintMsgs();
    setTimeout(() => { if (my && my.speaking === who) { my.speaking = null; paintSeats(); paintMembers(); } }, 3800);
  }

  function buildView() {
    const v = $('#tableView'); v.hidden = false;
    v.innerHTML = `
      <div class="tv-bg" id="tvBg"></div>
      <div class="tv-top ui">
        <button class="btn" id="tvMin" title="最小化回书桌（保持语音连麦）" style="background:rgba(15,22,38,.55);color:#fff;backdrop-filter:blur(10px)">${icon('chev-down', 'sm')}最小化</button>
        <div class="tv-title" id="tvTitleBox"><b id="tvTopic" title="点击直接修改讨论主题"></b><small id="tvMeta"></small></div>
        <span class="recpill" id="tvTimer"></span>
        <span id="tvRec"></span>
        <button class="icon-btn glass-d" id="tvSide" title="收起 / 展开侧栏">${icon('chat')}</button>
        <div style="position:relative"><button class="icon-btn glass-d" id="tvMore" title="更多">${icon('more')}</button><div class="menu glass" id="tvMenu" hidden style="top:calc(100% + 8px);bottom:auto"></div></div>
      </div>
      <div class="tv-main">
        <div class="tv-stage" id="tvStage">
          <div class="round"><div class="round-top" id="roundTop"></div></div>
          <div id="tvShareHost"></div>
          <div id="seats"></div>
        </div>
        <aside class="tv-side glass ui ${sideOpen ? '' : 'folded'}" id="tvSidePanel">
          <div class="tv-src" id="tvSrc" hidden></div>
          <div class="d-tabs"><button data-st="chat">聊天</button><button data-st="transcript">AI 转写</button><button data-st="search">问题检索</button></div>
          <div class="tx-live-bar" id="txBar" hidden><span id="txLive" role="status"></span></div>
          <div class="msgs" id="msgs"></div>
          <div class="composer" id="composer"><input class="inp" id="chatIn" placeholder="发消息到本桌…" maxlength="200"><button class="btn sm accent" id="chatSend">发送</button></div>
        </aside>
      </div>
      <div class="tv-bottom ui"><div class="ctrls glass" id="ctrls"></div></div>`;
    paintBg();
    $('#tvMin').onclick = minimizeTable;
    $('#tvSide').onclick = () => { sideOpen = !sideOpen; $('#tvSidePanel').classList.toggle('folded', !sideOpen); };
    $('#tvMore').onclick = (e) => { e.stopPropagation(); const m = $('#tvMenu'); m.hidden = !m.hidden; if (!m.hidden) paintMenu(); };
    document.addEventListener('click', closeMenu);
    $$('#tvSidePanel [data-st]').forEach((b) => (b.onclick = () => { sideTab = b.dataset.st; paintMsgs(); }));
    $('#chatIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); });
    $('#chatSend').onclick = send;
    paintAll();
  }
  const closeMenu = () => {
    const m = $('#tvMenu'); if (m) m.hidden = true;
    if (gesturePopOpen) { gesturePopOpen = false; paintCtrls(); }
  };
  function paintBg() {
    const bg = $('#tvBg');
    if (bg) bg.style.backgroundImage = `url('${Scene.isNight() ? C.TABLE_SCENE.night : C.TABLE_SCENE.day}')`;
  }
  function paintAll() { paintTop(); paintSeats(); paintShare(); paintCtrls(); paintMsgs(); syncSpeechRec(); }

  function paintShare() {
    const h = $('#tvShareHost'); if (!h || !my) return;
    if (!my.share) { h.innerHTML = ''; return; }
    if (shareStream) {
      h.innerHTML = `<div class="tv-share is-live">
        <div class="tv-share-h"><span>${icon('screen', 'xs')} 正在共享真实屏幕</span><button class="btn sm danger" id="stopShare">停止共享</button></div>
        <div class="tv-share-vid-wrap"><video id="tvShareVid" autoplay playsinline muted></video></div>
      </div>`;
      const vid = $('#tvShareVid', h);
      if (vid) vid.srcObject = shareStream;
    } else {
      h.innerHTML = `<div class="tv-share">
        <div class="tv-share-h"><span>${icon('screen', 'xs')} 正在共享屏幕（演示画布）</span><button class="btn sm danger" id="stopShare">停止共享</button></div>
        <div class="tv-share-body">${icon('screen', 'lg')}<b>当前共享：${esc(my.table.topic)}</b><small>桌面成员实时可见</small></div>
      </div>`;
    }
    $('#stopShare', h).onclick = () => stopRealShare();
  }

  function paintTop() {
    if (!my) return; const t = my.table;
    const topicEl = $('#tvTopic');
    if (editingTopic) {
      topicEl.innerHTML = `<input class="tv-topic-in" id="tvTopicIn" maxlength="40" value="${esc(t.topic)}">`;
      const inp = $('#tvTopicIn');
      if (inp) {
        inp.focus(); inp.select();
        const saveT = () => {
          const val = inp.value.trim();
          if (val && val !== t.topic) { t.topic = val; sysMsg(`主题已改为「${t.topic}」`); }
          editingTopic = false;
          paintTop();
        };
        inp.onblur = saveT;
        inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') saveT(); if (e.key === 'Escape') { editingTopic = false; paintTop(); } };
      }
    } else {
      topicEl.innerHTML = `<span>${esc(t.topic)}</span> <button type="button" class="tv-edit-t" id="tvEditTopicBtn" title="修改讨论主题">${icon('pen', 'xs')}</button>`;
      $('#tvEditTopicBtn').onclick = (e) => { e.stopPropagation(); editingTopic = true; paintTop(); };
      topicEl.onclick = () => { editingTopic = true; paintTop(); };
    }
    $('#tvMeta').innerHTML = `${icon('crown', 'xs')}主持 ${person(t.host).name}<span>·</span>${t.members.length}/${t.cap} 人<span>·</span>语音讨论间`;
    $('#tvRec').innerHTML = Minutes.pillHTML();
    const src = $('#tvSrc');
    src.hidden = !t.link && !t.para;
    src.innerHTML = `<div style="font-size:11px;color:var(--ink3);margin-bottom:6px">讨论资料</div>${t.link ? `<a class="lk" href="${esc(t.link)}" target="_blank" rel="noopener">${icon('link', 'sm')}${esc(t.link)}</a>` : ''}${t.para ? `<p>想讨论：${esc(t.para)}</p>` : ''}`;
    const pins = t.pins || [];
    if (pins.length) {
      src.hidden = false;
      src.innerHTML = (t.link || t.para ? src.innerHTML : '') + `<div class="pin-h">本桌公共主题区 · 已引用 ${pins.length} 条</div>` + pins.map((p) => `<div class="pin-src" data-pin="${esc(p.sourceId || p.n)}"><b>${p.n ? `〔${p.n}〕` : ''}${esc(p.title)}</b><p>${p.para ? esc(p.para.slice(0, 64)) + (p.para.length > 64 ? '…' : '') : '仅返回标题'}</p>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">原链接</a>` : ''}</div>`).join('');
    }
    const notebook = $('#roundTop');
    notebook.innerHTML = Minutes.propHTML();
    Minutes.bindList(notebook);
  }

  function openTableMemberProfile(id) {
    if (!my) return;
    const t = my.table, p = person(id), isMe = id === 'me', hostMe = t.host === 'me';
    const isBuddy = S.buddies[id] === 'friend', isSent = sentGuestReqs.has(id);
    const fs = fstate[id];
    const todayMs = isMe ? Study.todayTotal() : (fs?.today || p.today || 0);
    const micOn = isMe ? my.mic && speechStatus === '正在聆听' : my.speaking === id;
    modal(`
      <div class="tm-prof-head">
        <span class="m-face" style="width:52px;height:52px;${face(p.outfit)}"></span>
        <div style="flex:1;min-width:0">
          <b style="font-size:15px">${esc(p.name)}${isMe ? '（我）' : ''} ${id === t.host ? '<span class="tag ok">主持人</span>' : '<span class="tag">成员</span>'}</b>
          <div style="font-size:12px;color:var(--ink2);margin-top:4px">${micOn ? '麦克风开启 / 发言中' : '当前已闭麦'}${todayMs ? ` · 今日已学 ${human(todayMs)}` : ''}</div>
        </div>
        <button type="button" class="icon-btn sm" data-x="close">${icon('x', 'xs')}</button>
      </div>
      <div class="card" style="margin-top:12px;font-size:12.5px;line-height:1.65">
        <div><b>正在学习：</b>${esc(p.goal || '自由专注中')}</div>
        ${p.streakDays ? `<div><b>共同学习：</b>累计 ${p.streakDays} 天</div>` : ''}
      </div>
      ${!isMe ? `
        <div class="tm-prof-acts">
          <button type="button" class="btn sm" data-x="poke">${icon('hand', 'xs')}拍一拍加油</button>
          ${!isBuddy ? `<button type="button" class="btn sm primary" data-x="add" ${isSent ? 'disabled' : ''}>${isSent ? '已发搭子申请' : `${icon('user-plus', 'xs')}加为搭子`}</button>` : ''}
        </div>
        ${hostMe ? `
          <div class="tm-host-zone">
            <small>主持人管理</small>
            <div style="display:flex;gap:8px;margin-top:6px">
              <button type="button" class="btn sm" data-x="handover">${icon('crown', 'xs')}移交主持人给 TA</button>
              <button type="button" class="btn sm danger" data-x="kick">${icon('x', 'xs')}请 TA 离开讨论间</button>
            </div>
          </div>` : ''}
      ` : '<p class="note">这是你在讨论间里的名片；其他成员点你头像也会看到你的学习目标。</p>'}`,
    (m, close) => {
      $('[data-x="close"]', m).onclick = close;
      $('[data-x="poke"]', m) && ($('[data-x="poke"]', m).onclick = () => { close(); pokeBuddy(id); });
      $('[data-x="add"]', m) && ($('[data-x="add"]', m).onclick = () => { close(); sendBuddyRequest(id); });
      $('[data-x="handover"]', m) && ($('[data-x="handover"]', m).onclick = () => {
        t.host = id;
        sysMsg(`主持人已移交给${p.name}`);
        close(); paintAll(); sync(); toast(`已将主持人移交给${p.name}`);
      });
      $('[data-x="kick"]', m) && ($('[data-x="kick"]', m).onclick = () => {
        t.members = t.members.filter((x) => x !== id);
        if (fstate[id]) fstate[id].status = 'study';
        sysMsg(`${p.name}已离开讨论间`);
        Minutes.onMemberLeave(id);
        close(); paintAll(); sync(); toast(`已请${p.name}离开讨论间`);
      });
    });
  }

  function paintSeats() {
    if (!my) return; const t = my.table;
    $('#seats').innerHTML = SEATS.slice(0, Math.max(t.cap, t.members.length)).map(([x, y], i) => {
      const id = t.members[i];
      if (!id) return `<div class="seatx empty" style="left:${x}%;top:${y}%"><div class="fig"></div><span class="nm">空位</span></div>`;
      const p = person(id), isMe = id === 'me';
      const mic = isMe ? my.mic && speechStatus === '正在聆听' : my.speaking === id;
      const speaking = isMe ? mic : my.speaking === id;
      const act = isMe ? (my.hand ? 'hand' : my.acts.me) : my.acts[id];
      const actTxt = { hand: '举手', nod: '点头', clap: '鼓掌', wave: '挥手' }[act];
      const pose = speaking ? 'think' : 'idle';
      const showCam = isMe && my.video && camStream;
      return `<div class="seatx ${speaking ? 'speaking' : ''}" data-id="${id}" style="left:${x}%;top:${y}%" title="点击查看${esc(p.name)}资料与操作">
        <div class="fig ${showCam ? 'has-cam' : ''}" style="${showCam ? '' : face(p.outfit, pose)}">${showCam ? '<video id="mySeatCam" autoplay playsinline muted></video>' : ''}${actTxt ? `<span class="act ${act === 'hand' ? 'hand' : ''}">${actTxt}</span>` : ''}</div>
        <span class="nm">${id === t.host ? icon('crown') : ''}${p.name}${isMe ? '（我）' : ''}${speaking ? ' · 发言中' : ''}${mic ? icon('mic') : `<span class="off">${icon('mic-off')}</span>`}</span></div>`;
    }).join('');
    if (my.video && camStream) {
      const v = $('#mySeatCam');
      if (v) v.srcObject = camStream;
    }
    $$('#seats .seatx[data-id]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); openTableMemberProfile(el.dataset.id); };
    });
  }

  /* 第 5 项：主控栏仅保留核心 5 项，举手/点头/鼓掌收拢至低优先级次级小菜单 */
  function paintCtrls() {
    if (!my) return;
    const recState = Minutes.state();
    $('#ctrls').innerHTML = `
      <button class="cbtn ${my.mic ? 'on' : 'off'}" data-c="mic">${icon(my.mic ? 'mic' : 'mic-off')}${my.mic ? (speechStatus === '正在聆听' ? '麦克风开' : '正在开麦…') : '已闭麦'}</button>
      <button class="cbtn ${my.video ? 'on' : ''}" data-c="view">${icon(my.video ? 'video' : 'layout')}${my.video ? '视频已开' : '开启视频'}</button>
      <button class="cbtn ${my.share ? 'on' : ''}" data-c="share">${icon('screen')}${my.share ? '停止共享' : '共享屏幕'}</button>
      <span class="sep"></span>
      <button class="cbtn ${recState === 'recording' ? 'rec' : ''}" data-c="rec" title="记录本桌新发言，使用配置的模型断句和整理纪要">${icon(recState === 'off' || recState === 'done' ? 'sparkle' : recState === 'recording' ? 'stop' : 'book')}${{ off: 'AI 转写', done: 'AI 转写', consent: '等待同意', recording: '停止并总结', paused: '转写暂停', generating: 'AI 总结中' }[recState] || 'AI 转写'}</button>
      <div class="cbtn-more-wrap">
        <button class="cbtn ${my.hand ? 'on' : ''}" data-c="gestures" title="互动表情">${icon('hand')}互动</button>
        ${gesturePopOpen ? `
          <div class="tv-gest-pop glass">
            <small>桌面互动</small>
            <button type="button" data-c="hand">${icon('hand', 'xs')}${my.hand ? '放下手' : '举手'}</button>
            <button type="button" data-c="nod">${icon('nod', 'xs')}点头</button>
            <button type="button" data-c="clap">${icon('clap', 'xs')}鼓掌</button>
          </div>` : ''}
      </div>
      <button class="cbtn leave" data-c="leave">${icon('door')}回书桌</button>`;
    $$('#ctrls [data-c]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); ctrl(b.dataset.c); }));
  }

  function ctrl(c) {
    const t = my.table;
    if (c === 'mic') {
      my.mic = !my.mic;
      if (!my.mic) App.setSpeaking(false);
      if (!my.mic) toast('已闭麦');
    }
    if (c === 'view') {
      toggleRealVideo();
      return;
    }
    if (c === 'share') {
      if (my.share) stopRealShare();
      else startRealShare();
      return;
    }
    if (c === 'gestures') {
      gesturePopOpen = !gesturePopOpen;
      paintCtrls();
      return;
    }
    if (c === 'hand') { my.hand = !my.hand; gesturePopOpen = false; if (!my.hand) delete my.acts.me; toast(my.hand ? '已举手' : '已放下手'); }
    if (c === 'nod' || c === 'clap') {
      gesturePopOpen = false;
      my.acts.me = c;
      const el = $('.seatx[data-id="me"]'); el && (el.classList.remove('bump'), void el.offsetWidth, el.classList.add('bump'));
      setTimeout(() => { if (my && my.acts.me === c) { delete my.acts.me; paintSeats(); } }, 2000);
    }
    if (c === 'rec') {
      sideTab = 'transcript';
      Minutes.control(t);
    }
    if (c === 'leave') return leave();
    paintAll(); App.applySound();
  }

  /* 第 3 项：右上角仅保留房间级系统功能，移交主持与请人离开已下沉到点击对应成员头像打开个人资料卡 */
  function paintMenu() {
    const t = my.table, host = t.host === 'me';
    $('#tvMenu').innerHTML = host ? `
      <button data-m="topic">${icon('pen', 'sm')}修改讨论主题</button>
      <button data-m="end" style="color:var(--red)">${icon('stop', 'sm')}结束讨论间</button>`
      : '<div class="sim">点任意成员头像可查看资料；当前由主持人管理讨论间</div>';
    $$('#tvMenu [data-m]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); closeMenu(); menu(b.dataset.m); }));
  }
  function menu(k) {
    if (k === 'topic') { editingTopic = true; paintTop(); return; }
    if (k === 'end') return endTable();
  }

  function send() {
    const v = $('#chatIn').value.trim(); if (!v) return;
    chat.push({ who: 'me', name: '我', text: v, at: Date.now() });
    Minutes.capture({ who: 'me', name: '我', text: v, kind: 'text' });
    $('#chatIn').value = ''; paintMsgs();
    const origin = my;
    const other = isDemo() && my.table.members.find((x) => x !== 'me');
    if (other) setTimeout(() => { if (my !== origin) return; const r = pick(['有道理 👍', '这个节奏很稳，我也按这个来', '周末一起对一下错题本', '我把这条先记下来了']); chat.push({ who: other, name: PEOPLE[other].name, text: r, at: Date.now() }); paintMsgs(); }, 1800);
  }
  function shareMaterial(id) {
    const m = Materials.get(id); if (!m || !my) return;
    const text = m.type === 'link' ? `【资料】${m.title} ${m.url}${m.note ? ' · 想讨论：' + m.note : ''}` : `【资料摘录】${m.title}：${m.text}`;
    chat.push({ who: 'me', name: '我', text, at: Date.now() });
    Minutes.capture({ who: 'me', name: '我', text, kind: 'text' });
    sideTab = 'chat'; paintMsgs(); toast('已贴到桌上');
  }
  function shareSource(p) {
    if (!my) return false;
    const t = my.table; t.pins = t.pins || [];
    const key = p.sourceId || p.n;
    if (key && t.pins.some((x) => (x.sourceId || x.n) === key)) { locateSource(key); return true; }
    t.pins.push({ n: p.n, sourceId: p.sourceId, title: p.title, para: p.para, url: p.url });
    const text = `【来源卡${p.n ? ' 〔' + p.n + '〕' : ''}】${p.title}${p.para ? '：' + p.para : '（仅返回标题）'}`;
    chat.push({ who: 'me', name: '我', text, at: Date.now(), src: 1 });
    Minutes.capture({ who: 'me', name: '我', text, kind: 'text' });
    paintTop(); if (sideTab === 'chat') paintMsgs();
    return true;
  }
  function locateSource(n) {
    if (!my) return;
    const el = $(`#tvSrc [data-pin="${CSS.escape(String(n))}"]`); if (!el) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1400);
  }
  function shareNote(text) {
    if (!my) return toast('加入讨论桌后可发给本桌');
    chat.push({ who: 'me', name: '我', text: '【笔记】' + text, at: Date.now() });
    Minutes.capture({ who: 'me', name: '我', text: '【笔记】' + text, kind: 'text' });
    sideTab = 'chat'; paintMsgs(); toast('已发给本桌');
  }

  function paintMsgs() {
    const box = $('#msgs'); if (!box) return;
    $$('#tvSidePanel [data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === sideTab));
    $('#composer').hidden = sideTab !== 'chat';
    paintCaption();
    if (sideTab === 'chat') {
      box.innerHTML = chat.map((m) => (m.sys
        ? `<div class="msg sys">${esc(m.text)}</div>`
        : `<div class="msg ${m.who === 'me' ? 'me' : ''}"><small>${esc(m.name)} · ${clock(m.at)}</small><div class="msg-bbl">${esc(m.text)}</div></div>`)).join('');
    } else if (sideTab === 'search') {
      box.innerHTML = '<div id="tvSearch" class="tv-search"></div>';
      window.Research?.render($('#tvSearch'), true);
      return;
    } else {
      box.innerHTML = Minutes.transcriptHTML(my?.table);
    }
    box.scrollTop = box.scrollHeight;
  }

  function leave() {
    if (!my) return;
    const t = my.table, others = t.members.filter((x) => x !== 'me');
    if (!others.length) return endTable();
    let handed = '';
    if (t.host === 'me') { t.host = others[0]; handed = person(others[0]).name; }
    exit(false, handed);
  }
  function endTable() {
    const t = my.table;
    Minutes.finish(t);
    t.members.forEach((id) => { if (fstate[id]) fstate[id].status = 'study'; });
    const idx = tables.indexOf(t);
    if (idx >= 0) tables.splice(idx, 1);
    exit(true);
  }
  function exit(ended, handed = '') {
    stopRealShare(true);
    stopRealVideo();
    closeMic();
    Minutes.finish(my.table);
    const t = my.table, ms = Date.now() - my.joinedAt;
    if (S.status === 'study') Study.addDiscuss(ms);
    if (!ended) { t.members = t.members.filter((x) => x !== 'me'); Minutes.onMemberLeave('me'); }
    clearInterval(scriptT); document.removeEventListener('click', closeMenu);
    if (my.mic) App.setSpeaking(false);
    my = null; App.inTable = false; document.body.classList.remove('in-table');
    paintVoiceDock();
    $('#tableView').hidden = true; $('#tableView').innerHTML = '';
    UI.overlay.release('table');
    App.syncAvatar(); App.applySound(); App.renderBar(); window.Perception?.sync(); window.ReminderPanel?.refresh();
    window.IceMap && setTimeout(() => IceMap.paintBook(), 400);
    App.say(ended ? '讨论结束啦，继续学习吧。' : (S.status === 'study' ? '回来啦，继续吧。' : '回来啦。'), 2600);
    toast(ended ? '讨论间已结束，已回到书桌' : (handed ? `已回到书桌（主持已移交给${handed}）` : '已回到书桌'));
    sync();
  }

  function setHand(v) {
    if (!my) return;
    const next = !!v;
    if (my.hand === next) return;
    my.hand = next;
    if (!my.hand) delete my.acts.me;
    paintSeats(); paintCtrls();
    toast(my.hand ? '检测到举手，已在讨论间举手' : '已放下手');
  }
  function waveMe() {
    if (!my) return;
    my.acts.me = 'wave';
    paintSeats();
    setTimeout(() => { if (my && my.acts.me === 'wave') { delete my.acts.me; paintSeats(); } }, 2200);
  }
  function nodMe() {
    if (!my || my.mic) return;
    my.acts.me = 'nod';
    paintSeats();
    const seatEl = $('.seatx[data-id="me"]');
    if (seatEl) { seatEl.classList.remove('bump'); void seatEl.offsetWidth; seatEl.classList.add('bump'); }
    setTimeout(() => { if (my && my.acts.me === 'nod') { delete my.acts.me; paintSeats(); } }, 2000);
  }
  function greetFriends() {
    const now = Date.now();
    const responders = room.members
      .filter((id) => id !== 'me' && !['discuss', 'away', 'offline'].includes(statusOf(id)))
      .slice(0, 2);
    if (!responders.length) return [];
    responders.forEach((id) => { if (fstate[id]) fstate[id].waveUntil = now + 2400; });
    paintMembers();
    setTimeout(() => {
      responders.forEach((id) => { if (fstate[id]?.waveUntil && fstate[id].waveUntil <= Date.now() + 50) delete fstate[id].waveUntil; });
      paintMembers();
    }, 2500);
    return responders.map((id) => PEOPLE[id].name);
  }

  function syncShowcaseState(enableDemo) {
    if (enableDemo) {
      S.buddies = { lin: 'friend', zhou: 'friend', chen: 'friend', qing: 'request' };
      S.buddyDMs = null;
      S.roomChats = null;
      ensureDMStore();
      ensureRoomChats(activeRoom().id);
      if (!isSolo()) room.members = ['me', 'lin', 'zhou'];
      if (!tables.length) {
        tables.push({ id: 't_seed', topic: '2028 考研数学与英语起步分工', desc: '', link: '', para: '', join: 'room', cap: 6, host: 'lin', members: ['lin', 'zhou'], rec: false });
      }
      feedItems = [
        { id: 'fd_t1', text: '小林 发起了讨论间「2028 考研数学与英语起步分工」', at: Date.now() - 4 * 60000, act: 'table', targetId: 't_seed', actLabel: '加入讨论' },
        { id: 'fd_b1', text: '小林 在房间留言板 @了你', at: Date.now() - 8 * 60000, act: 'board', targetId: 'pk1', actLabel: '去看看' },
        { id: 'fd_r1', text: '阿青 正在「408 考研冲刺自习室」专注学习', at: Date.now() - 11 * 60000, act: 'room', targetId: 'pub_code', actLabel: '一键跟随' },
        { id: 'fd_n1', text: '小林 给你留了一张书桌纸条', at: Date.now() - 14 * 60000, act: 'deskNote', targetId: 'myDesk', actLabel: '去看看' },
      ];
    } else {
      S.buddies = {};
      S.buddyDMs = {};
      S.roomChats = {};
      room.members = ['me'];
      tables.length = 0;
      feedItems = [];
    }
    Study.save();
    sync();
  }

  function sync() { paintMembers(); paintVoiceDock(); paintChatDock(); renderDrawer(); if (my && !my.minimized) { paintTop(); paintSeats(); paintCtrls(); syncSpeechRec(); } }
  function openTables() { if (my && my.minimized) return restoreTable(); openModule('discuss'); }
  paintMembers();
  paintChatDock();
  return {
    roomCtx, startRoomTalk, setQuiet, get quiet() { return room.quiet; }, roomName, activeRoom, isSolo, enterSoloMode,
    shareMaterial, shareSource, locateSource, shareNote, setHand, waveMe, nodMe, greetFriends, finishSpeech,
    syncShowcaseState, openBuddyDM,
    refreshTranscript() { if (my && sideTab === 'transcript') paintMsgs(); },
    count: () => allPresentMemberIds().length,
    presentPeers: () => allPresentMemberIds().filter((id) => id !== 'me').map((id) => ({ id, ...person(id) })),
    sync, openTables, openDrawer, openModule, toggleModule, closeDrawer, openFriendCard,
    quickInviteDiscuss, startDiscussionWithTopic, paintBg, pushFeed, voiceOn: () => !!my,
    refresh: () => { if (my) { paintTop(); paintCtrls(); paintMsgs(); syncSpeechRec(); } App.refreshAI && App.refreshAI(); },
    get table() { return my?.table; }, people: PEOPLE, person, statusOf,
    awayNoteOf: (id) => fstate[id]?.awayNote || '',
  };
})();
