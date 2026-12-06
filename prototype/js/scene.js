/* 统一双视角分层舞台（2047 × 1152 画布）：
 * - 专注视角（viewMode === 'desk'）：
 *   无论房间规模（4/12/25人），均启用 v2 像素级同画布分层：
 *   底图 → 桌后杯口补丁 → 角色/表情/装扮 → 桌面木板 → 桌面空杯碟 → 桌面手/书/笔 → 前景物品 → 母版对照 → 交互
 * - 集体全景视角（viewMode === 'room'）：
 *   空场 WebP → 远侧人物 → 桌面遮挡 → 近侧人物 → 局部桌沿和椅背 → 交互与名牌。 */
window.Scene = (function () {
  const C = CFG, NS = 'http://www.w3.org/2000/svg';
  let svg, room = C.ROOMS[0], viewMode = 'desk', night = true, mugLifted = false;
  let masterEl = null;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const img = (href, cls, parent) => el('image', {
    href, x: 0, y: 0, width: C.SCENE_W, height: C.SCENE_H,
    class: cls, preserveAspectRatio: 'none',
  }, parent);

  function mount(host) {
    svg = el('svg', { id: 'stage', viewBox: `0 0 ${C.SCENE_W} ${C.SCENE_H}`, preserveAspectRatio: 'xMidYMid slice' }, host);
    const defs = el('defs', {}, svg);
    Object.entries(C.LIGHT.grade).forEach(([id, matrix]) => {
      const f = el('filter', { id, 'color-interpolation-filters': 'sRGB' }, defs);
      el('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: matrix }, f);
    });

    const D = C.DESK_SCENE;

    // 0. 房间底图（昼 / 夜）
    const bg = el('g', { id: 'bgLayer' }, svg);
    img(D.day, 'bg day', bg).id = 'bgDay';
    img(D.night, 'bg night', bg).id = 'bgNight';

    // 0.5 喝水态桌后杯口背景补丁（位于角色之后，避免遮挡围巾尾）
    const saucerBg = el('g', { id: 'saucerBgLayer', 'pointer-events': 'none', opacity: 0 }, svg);
    img(D.saucerBgDay, 'fg day', saucerBg);
    img(D.saucerBgNight, 'fg night', saucerBg);

    // 1. 角色层（包含近景 v2 角色 与 全景我的座位角色；#friendLayer 由 Avatar 插入在其之前）
    el('g', { id: 'avatarLayer' }, svg);

    // 全景四层：底图已在 bgLayer；远/近侧按桌沿关系分开。
    el('g', { id: 'roomFarLayer', style: 'display:none' }, svg);
    el('g', { id: 'roomFgLayer', 'pointer-events': 'none', style: 'display:none' }, svg);
    for (const id of ['roomTableMask', 'roomNearTableMask', 'roomChairMask']) {
      el('clipPath', { id, clipPathUnits: 'userSpaceOnUse' }, defs);
    }
    el('g', { id: 'roomSeatClips' }, defs);
    el('g', { id: 'roomNearLayer', style: 'display:none' }, svg);
    el('g', { id: 'roomNearTableLayer', 'pointer-events': 'none' }, svg);
    el('g', { id: 'roomChairLayer', 'pointer-events': 'none' }, svg);

    // 2. 近景 v2 桌面木板遮挡层
    const desk = el('g', { id: 'deskLayer', 'pointer-events': 'none' }, svg);
    img(D.deskDay, 'fg day', desk);
    img(D.deskNight, 'fg night', desk);

    // 3. 近景 v2 喝水态桌面空杯碟层
    const saucer = el('g', { id: 'saucerLayer', 'pointer-events': 'none', opacity: 0 }, svg);
    img(D.saucerDay, 'fg day', saucer);
    img(D.saucerNight, 'fg night', saucer);

    // 4. 近景 v2 桌面手部、书本、笔记本与书写微动层
    el('g', { id: 'handsLayer', class: 'char-lit', 'pointer-events': 'none' }, svg);

    // 5. 近景 v2 前景物体遮挡层（含杯版 & 喝水无杯版）
    const propsFull = el('g', { id: 'propsLayer', 'pointer-events': 'none' }, svg);
    img(D.fgDay, 'fg day', propsFull);
    img(D.fgNight, 'fg night', propsFull);

    const propsNoMug = el('g', { id: 'propsNoMugLayer', 'pointer-events': 'none', opacity: 0 }, svg);
    img(D.fgNoMugDay, 'fg day', propsNoMug);
    img(D.fgNoMugNight, 'fg night', propsNoMug);

    // 6. 校准模式母版叠加层（仅近景书桌模式可用）
    masterEl = img(D.master, 'master-overlay', svg);
    masterEl.id = 'masterOverlay';
    masterEl.setAttribute('opacity', 0);
    masterEl.setAttribute('pointer-events', 'none');

    // 7. 交互层（位于看山层之上，确保热区无遮挡：水杯、桌面便利贴、个人电脑学习目标、全景房间留言板）
    const inter = el('g', { id: 'interactionLayer' }, svg);

    // 7a. 桌面水杯热区（去掉无意义常驻黄点，改为悬停高光 + 清晰中文名牌）
    const mug = el('g', { id: 'mugHit', class: 'desk-prop-hit spot-hit' }, inter);
    el('title', {}, mug).textContent = '喝水打卡 · 点击记录刚喝过水';
    el('ellipse', { cx: 1262, cy: 668, rx: 92, ry: 78, class: 'prop-ring' }, mug);
    el('rect', { x: 1162, y: 580, width: 200, height: 176, rx: 32, fill: 'transparent' }, mug);
    addSpotTag(mug, 1262, 566, '喝水打卡');

    // 7b. 桌面实景便利贴（贴在台灯前空木桌面上，完全避开书本与台灯）
    const deskNotes = el('g', { id: 'deskNotesHit', class: 'desk-note-hit spot-hit' }, inter);
    el('title', {}, deskNotes).textContent = '桌面便利贴';

    // 7c. 右桌角个人笔记本电脑屏幕主体（仅在「我的书桌」显示，承载今日任务）
    const laptop = el('g', { id: 'laptopHit', class: 'desk-prop-hit laptop-hit spot-hit' }, inter);
    el('title', {}, laptop).textContent = '点击电脑 · 查看与管理今日任务';

    // 7c-2. 笔记本顶部边框摄像头热区（打开提醒侧边栏并快速重新校准坐姿）
    const camHit = el('g', { id: 'laptopCamHit', class: 'laptop-cam-hit spot-hit' }, inter);
    el('title', {}, camHit).textContent = '点击摄像头 · 打开提醒并校准舒适坐姿';
    el('polygon', { points: C.SEAT.laptopCamHit, class: 'cam-bezel-hit' }, camHit);
    const [camX, camY] = C.SEAT.laptopCamDot;
    el('circle', { cx: camX, cy: camY, r: 11, class: 'cam-lens-ring' }, camHit);
    el('circle', { cx: camX, cy: camY, r: 4, class: 'cam-lens-dot' }, camHit);
    addSpotTag(camHit, camX, camY - 37, '坐姿校准');

    // 7d. 自习室全景场景内的实体房间留言板（4人小屋木立牌 / 12人研习社右墙软木板 / 25人图书馆入口告示板）
    const board = el('g', { id: 'roomBoardHit', class: 'desk-prop-hit room-board-hit spot-hit', style: 'display:none' }, inter);
    el('title', {}, board).textContent = '点击房间留言板 · 查看与贴上留言';

    // 座位点击热区和所有名牌不参与家具遮挡。
    el('g', { id: 'roomSeatUI', style: 'display:none' }, inter);

    el('g', { id: 'tagLayer', 'pointer-events': 'none' }, svg);

    setView(room, viewMode);
    setNight(night, true);
    return svg;
  }

  function updateFurnitureMask(groupId, maskId, paths, visible) {
    const group = svg.querySelector('#' + groupId);
    const mask = svg.querySelector('#' + maskId);
    group.replaceChildren();
    mask.replaceChildren();
    const isTable = groupId === 'roomFgLayer';
    if ((!visible || !paths?.length) && !isTable) return;
    const transform = `scale(${C.SCENE_W / 1920} ${C.SCENE_H / 1080})`;
    (paths || []).forEach((d) => el('path', { d, transform }, mask));
    for (const [href, phase] of [[room.day, 'day'], [room.night, 'night']]) {
      const layer = img(visible && paths?.length ? href : '', 'fg ' + phase, group);
      layer.setAttribute('clip-path', `url(#${maskId})`);
      if (isTable) layer.id = phase === 'day' ? 'roomFgDay' : 'roomFgNight';
    }
  }

  function updateSeatClips(occlusions) {
    const clips = svg.querySelector('#roomSeatClips');
    clips.replaceChildren();
    const transform = `scale(${C.SCENE_W / 1920} ${C.SCENE_H / 1080})`;
    for (const [seat, path] of Object.entries(occlusions || {})) {
      const clip = el('clipPath', { id: `roomSeatClip${seat}`, clipPathUnits: 'userSpaceOnUse' }, clips);
      // Keep the sprite everywhere except behind the desk apron at this seat.
      el('path', { d: `M0 0H1920V1080H0Z ${path}`, 'clip-rule': 'evenodd', transform }, clip);
    }
  }

  function setView(r, mode) {
    if (r) room = r;
    if (mode) viewMode = mode;
    document.body.dataset.room = room.id;
    document.body.dataset.view = viewMode;
    if (!svg) return;
    const isDesk = viewMode === 'desk';
    // Fill the viewport in both views without letterboxing. All scene layers and
    // hit areas share the same proportional crop as the window changes size.
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const D = C.DESK_SCENE;
    svg.querySelector('#bgDay').setAttribute('href', isDesk ? D.day : room.day);
    svg.querySelector('#bgNight').setAttribute('href', isDesk ? D.night : room.night);
    const masks = RoomArt.masks(room);
    updateFurnitureMask('roomFgLayer', 'roomTableMask', masks.tables, !isDesk);
    // The near-right table corners are in front of the two nearest actors' feet.
    updateFurnitureMask('roomNearTableLayer', 'roomNearTableMask', masks.nearTables, !isDesk);
    updateSeatClips(isDesk ? null : masks.seatOcclusions);
    updateFurnitureMask('roomChairLayer', 'roomChairMask', [...masks.chairs, ...(masks.seatRails || [])], !isDesk);
    ['roomFarLayer', 'roomFgLayer', 'roomNearLayer', 'roomSeatUI'].forEach((id) => {
      svg.querySelector('#' + id).style.display = isDesk ? 'none' : '';
    });
    ['#saucerBgLayer', '#deskLayer', '#saucerLayer', '#handsLayer', '#propsLayer', '#propsNoMugLayer'].forEach((sel) => {
      const n = svg.querySelector(sel);
      if (n) n.style.display = 'none';
    });
    ['#masterOverlay', '#mugHit', '#deskNotesHit', '#laptopHit', '#laptopCamHit'].forEach((sel) => {
      const n = svg.querySelector(sel);
      if (n) n.style.display = isDesk ? '' : 'none';
    });
    const board = svg.querySelector('#roomBoardHit');
    if (board) {
      board.style.display = !isDesk ? '' : 'none';
      if (!isDesk) renderRoomBoard();
    }
    if (!isDesk) {
      setMugLifted(false);
      setMasterOpacity(0);
    }
  }

  function setRoom(r) { setView(r, viewMode); }

  function roomActorLayer(seat) {
    return document.getElementById(seat.facing === 'front' ? 'roomFarLayer' : 'roomNearLayer');
  }

  function sortRoomActors() {
    ['roomFarLayer', 'roomNearLayer'].forEach((id) => {
      const group = document.getElementById(id);
      [...group.children].sort((a, b) => +a.dataset.depth - +b.dataset.depth || +a.dataset.seat - +b.dataset.seat)
        .forEach((actor) => group.appendChild(actor));
    });
  }

  function setNight(v) {
    night = v;
    document.body.classList.toggle('is-night', v);
    document.body.classList.toggle('is-day', !v);
  }

  function setMugLifted(v) {
    mugLifted = !!v && viewMode === 'desk';
    const sb = document.getElementById('saucerBgLayer');
    const s = document.getElementById('saucerLayer');
    const full = document.getElementById('propsLayer');
    const nomug = document.getElementById('propsNoMugLayer');
    if (sb) sb.setAttribute('opacity', mugLifted ? 1 : 0);
    if (s) s.setAttribute('opacity', mugLifted ? 1 : 0);
    if (full) full.setAttribute('opacity', mugLifted ? 0 : 1);
    if (nomug) nomug.setAttribute('opacity', mugLifted ? 1 : 0);
  }

  function setMasterOpacity(v) {
    if (masterEl) masterEl.setAttribute('opacity', viewMode === 'desk' ? Math.max(0, Math.min(1, v)) : 0);
  }

  function toScreen(x, y) {
    const m = svg.getScreenCTM();
    const p = svg.createSVGPoint();
    p.x = x; p.y = y;
    const r = p.matrixTransform(m);
    return { x: r.x, y: r.y };
  }

  /* 通用：方案 A 柔和呼吸微光点 + 悬停/高亮浮标胶囊 */
  function addSpotBeacon(parent, cx, cy) {
    const g = el('g', { class: 'spot-beacon', 'pointer-events': 'none' }, parent);
    el('circle', { cx, cy, r: 12, class: 'sb-ring' }, g);
    el('circle', { cx, cy, r: 5.5, class: 'sb-core' }, g);
    return g;
  }
  function addSpotTag(parent, cx, cy, text, persist = false) {
    const w = Math.max(88, text.length * 16 + 26);
    const g = el('g', { class: `spot-tag${persist ? ' persist' : ''}`, 'pointer-events': 'none' }, parent);
    el('rect', { x: cx - w / 2, y: cy - 16, width: w, height: 32, rx: 16, class: 'st-pill' }, g);
    const t = el('text', { x: cx, y: cy + 5, 'text-anchor': 'middle', class: 'st-lbl' }, g);
    t.textContent = text;
    return g;
  }

  /* 在近景木桌上按透视绘制实景便利贴叠（台灯前平桌面 x=552..725, y=616..690） */
  function renderDeskNotes(list = [], opts = {}) {
    const g = document.getElementById('deskNotesHit');
    if (!g) return;
    g.innerHTML = '';
    const showUnread = opts.showUnread !== false;
    const ownerName = opts.ownerName || '';
    const unread = showUnread ? list.filter((n) => n.unread && n.from !== 'me').length : 0;
    const selfRemind = showUnread ? list.filter((n) => n.from === 'me' && n.remind).length : 0;
    const totalRed = unread + selfRemind;
    const tagParts = [];
    if (selfRemind) tagParts.push(`${selfRemind} 提醒`);
    if (unread) tagParts.push(`${unread} 好友留言`);
    const tagText = ownerName
      ? `给${ownerName}贴便签`
      : (tagParts.length ? `桌面便利贴 · ${tagParts.join(' · ')}` : '桌面便利贴');
    el('title', {}, g).textContent = tagText;

    const st = 'rgba(104,70,44,.46)';
    el('polygon', { points: '558,649 642,629 696,659 612,681', fill: 'rgba(68,38,16,.20)' }, g);
    el('polygon', { points: '556,645 639,625 692,654 609,676', fill: '#e5d4b3', stroke: st, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g);
    el('polygon', { points: '556,641 639,621 692,650 609,672', fill: '#f7edd2', stroke: st, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g);

    const colors = {
      yellow: ['#f5de96', '#b57b28'],
      blue:   ['#cde1ee', '#4f7ea0'],
      mint:   ['#cde4cc', '#4b865c'],
      pink:   ['#f0cfd8', '#a85a73'],
    };
    const ordered = [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0));
    const topTwo = ordered.slice(0, 2);
    const slots = [
      { sh: '568,647 650,627 702,657 620,679', pts: '566,643 648,623 699,652 617,674', fold: '677,659 699,652 685,643', l1: [589, 644, 643, 631], l2: [602, 653, 654, 640], l3: [614, 661, 646, 653] },
      { sh: '625,664 689,648 730,673 666,691', pts: '623,660 687,644 727,668 663,686', fold: '709,673 727,668 716,660', l1: [643, 662, 684, 652], l2: [654, 670, 691, 660], l3: [663, 677, 685, 671] },
    ];
    topTwo.forEach((n, i) => {
      const sl = slots[i];
      const [fill, ink] = colors[n.color] || colors.yellow;
      el('polygon', { points: sl.sh, fill: 'rgba(62,36,14,.18)' }, g);
      el('polygon', { points: sl.pts, fill, stroke: st, 'stroke-width': 1.5, 'stroke-linejoin': 'round', class: 'note-paper' }, g);
      el('polygon', { points: sl.pts, fill: 'rgba(255,244,210,.16)', 'pointer-events': 'none' }, g);
      el('polygon', { points: sl.fold, fill: 'rgba(255,250,238,.52)', stroke: st, 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, g);
      el('line', { x1: sl.l1[0], y1: sl.l1[1], x2: sl.l1[2], y2: sl.l1[3], stroke: ink, 'stroke-width': 1.9, 'stroke-linecap': 'round', opacity: 0.45 }, g);
      el('line', { x1: sl.l2[0], y1: sl.l2[1], x2: sl.l2[2], y2: sl.l2[3], stroke: ink, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.34 }, g);
      el('line', { x1: sl.l3[0], y1: sl.l3[1], x2: sl.l3[2], y2: sl.l3[3], stroke: ink, 'stroke-width': 1.7, 'stroke-linecap': 'round', opacity: 0.26 }, g);
    });

    // 悬停柔光外框与统一外部小红点（仅当有未读好友留言或自我提醒时亮小红点，平时无多余黄点）
    el('polygon', { points: '542,638 650,610 744,666 618,700', fill: 'transparent', class: 'prop-ring' }, g);
    if (totalRed > 0) {
      el('circle', { cx: 696, cy: 639, r: 9, fill: '#e05d4e', stroke: '#fdf5e6', 'stroke-width': 2.2, class: 'note-unread-dot' }, g);
    }
    addSpotTag(g, 642, 594, tagText);
  }

  /* M2-1：在近景右桌角笔记本电脑屏幕内绘制极简「今日目标」微型仪表卡（只显示今日 几/几 与进度条） */
  function renderLaptopGoal(info = null) {
    const g = document.getElementById('laptopHit');
    if (!g) return;
    g.innerHTML = '';
    if (!info || info.hidden) {
      g.style.display = 'none';
      return;
    }
    g.style.display = viewMode === 'desk' ? '' : 'none';
    const total = info.todayTotal || 0;
    const done = Math.min(total, info.todayDone || 0);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const hoverLbl = total ? `今日目标 · ${done}/${total}` : '今日目标 · 点击规划';
    el('title', {}, g).textContent = hoverLbl;

    // 柔和屏幕底面
    el('polygon', { points: '1510,548 1802,586 1756,796 1466,718', class: 'lp-screen' }, g);

    // 简洁居中仪表卡（只显示今日目标 几/几）
    const cx = 1632, cy = 664;
    const font = "-apple-system,'PingFang SC','Microsoft YaHei',sans-serif";
    const card = el('g', { 'pointer-events': 'none' }, g);
    el('rect', {
      x: cx - 86, y: cy - 54, width: 172, height: 108, rx: 16,
      fill: 'rgba(15,23,42,.7)', stroke: 'rgba(186,230,253,.36)', 'stroke-width': 1.5,
    }, card);

    // 标题行：靶心图标 + 今日目标
    el('circle', { cx: cx - 44, cy: cy - 27, r: 6.5, fill: 'none', stroke: '#fbbf24', 'stroke-width': 2 }, card);
    el('circle', { cx: cx - 44, cy: cy - 27, r: 2.2, fill: '#fbbf24' }, card);
    const hdr = el('text', {
      x: cx - 30, y: cy - 22, fill: 'rgba(226,232,240,.92)',
      'font-size': 13.5, 'font-weight': 600, 'font-family': font,
    }, card);
    hdr.textContent = '今日目标';

    // 主进度数字：几 / 几
    const ratio = el('text', {
      x: cx, y: cy + 14, 'text-anchor': 'middle', fill: '#ffffff',
      'font-size': 27, 'font-weight': 700, 'font-family': font,
    }, card);
    ratio.textContent = total ? `${done} / ${total}` : '待添加';

    // 清晰进度条
    el('rect', { x: cx - 62, y: cy + 28, width: 124, height: 7, rx: 3.5, fill: 'rgba(255,255,255,.18)' }, card);
    if (pct > 0) {
      el('rect', { x: cx - 62, y: cy + 28, width: Math.max(10, Math.round(124 * (pct / 100))), height: 7, rx: 3.5, fill: '#4ade80' }, card);
    }

    el('polygon', { points: '1504,548 1806,586 1764,812 1456,724', fill: 'transparent', class: 'prop-ring' }, g);
    addSpotTag(g, 1634, 586, hoverLbl);
  }

  /* 在 4/12/25 人自习室全景场景内绘制/绑定实体房间留言板（带方案 A 呼吸光点与淡标识） */
  function renderRoomBoard(count = 0, label = '') {
    const g = document.getElementById('roomBoardHit');
    if (!g) return;
    g.innerHTML = '';
    const title = label
      ? `${label} · 留言板（${count} 条）`
      : `房间留言板${count ? `（${count} 条）` : ''}`;
    el('title', {}, g).textContent = title;

    if (room.id === 'small') {
      const st = '#5c422c';
      el('ellipse', { cx: 1024, cy: 647, rx: 64, ry: 9, fill: 'rgba(18,30,52,.28)' }, g);
      el('rect', { x: 969, y: 618, width: 11, height: 28, rx: 3, fill: '#9f764e', stroke: st, 'stroke-width': 2 }, g);
      el('rect', { x: 1068, y: 618, width: 11, height: 28, rx: 3, fill: '#9f764e', stroke: st, 'stroke-width': 2 }, g);
      el('rect', { x: 954, y: 528, width: 140, height: 96, rx: 8, fill: '#b58759', stroke: st, 'stroke-width': 2.2 }, g);
      el('rect', { x: 963, y: 537, width: 122, height: 78, rx: 4, fill: '#d4ab79', stroke: 'rgba(92,66,44,.45)', 'stroke-width': 1.4 }, g);
      const pins = [
        [972, 545, 29, 25, '#f5de96', -3],
        [1009, 543, 30, 24, '#cde1ee', 2],
        [1046, 547, 29, 25, '#f0cfd8', -2],
        [988, 577, 32, 26, '#cde4cc', 2.5],
      ];
      pins.forEach(([x, y, w, h, c, rot]) => {
        const ng = el('g', { transform: `rotate(${rot} ${x + w / 2} ${y + h / 2})` }, g);
        el('rect', { x: x + 1.5, y: y + 2, width: w, height: h, rx: 2, fill: 'rgba(72,44,20,.22)' }, ng);
        el('rect', { x, y, width: w, height: h, rx: 2, fill: c, stroke: 'rgba(92,66,44,.45)', 'stroke-width': 1.1 }, ng);
        el('circle', { cx: x + w / 2, cy: y + 4, r: 2, fill: '#d65a4a' }, ng);
        el('line', { x1: x + 5, y1: y + 11, x2: x + w - 5, y2: y + 11, stroke: 'rgba(92,66,44,.38)', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, ng);
        el('line', { x1: x + 5, y1: y + 17, x2: x + w - 9, y2: y + 17, stroke: 'rgba(92,66,44,.3)', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, ng);
      });
      el('rect', { x: 948, y: 522, width: 152, height: 128, rx: 12, class: 'prop-ring' }, g);
      addSpotBeacon(g, 1088, 534);
      addSpotTag(g, 1024, 504, `留言板${count ? ` · ${count}` : ''}`, true);
    } else if (room.id === 'medium') {
      // 12 人研习社：右墙已绘木框软木板（精确对齐新中型空场底图）
      el('polygon', { points: '1634,458 1882,456 1872,684 1630,636', class: 'prop-ring' }, g);
      addSpotBeacon(g, 1864, 474);
      addSpotTag(g, 1756, 434, `留言板${count ? ` · ${count}` : ''}`, true);
    } else if (room.id === 'large') {
      // 25 人冰原图书馆：接待台左侧入口立式木质布告栏（精确对齐新大型空场底图）
      el('polygon', { points: '662,616 756,642 756,734 662,704', class: 'prop-ring' }, g);
      addSpotBeacon(g, 748, 640);
      addSpotTag(g, 709, 596, `留言板${count ? ` · ${count}` : ''}`, true);
    }
  }

  return {
    mount, setView, setRoom, room: () => room, viewMode: () => viewMode, isDesk: () => viewMode === 'desk',
    setNight, isNight: () => night, setMugLifted, setMasterOpacity, renderDeskNotes, renderLaptopGoal, renderRoomBoard, toScreen, el,
    roomActorLayer, sortRoomActors,
    get svg() { return svg; },
  };
})();
