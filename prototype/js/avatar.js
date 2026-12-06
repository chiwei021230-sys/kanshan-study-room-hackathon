/* 看山动作与双视角分层控制器
 * - 专注视角（viewMode === 'desk'）：v2 像素级同画布渲染（9 动作 + 4 套无蓝渗装扮 + 自然眨眼 + 点击微笑 + 写字 3 帧微动 + 喝水端杯）
 * - 集体全景视角（viewMode === 'room'）：水彩坐姿 + 桌前/桌后分层 + 状态色点 + 朋友名片 + 空位换座
 */
window.Avatar = (function () {
  const C = CFG;
  const BASE_POSE = { idle: 'idle', read: 'read', write: 'write', rest: 'doze', away: null };

  let avatarLayer, v2Group, deskDayImg, deskNightImg, hitRect;
  let freeGroup, freeImgs = [], freeFront = 0, myTagGroup;
  let room = C.ROOMS[0], viewMode = 'desk', seatIndex = 0;
  let outfit = C.OUTFITS[0], base = 'idle', shown = null;
  let outfitRequest = 0;
  let onceTimer = null, onceInfo = null, microTimers = [], lowMotion = false;
  let onSeatPickCb = null, onFriendClickCb = null;
  const sizes = {};
  const preloaded = new Set();
  const listeners = [];

  const isDesk = () => viewMode === 'desk';
  /* 供头像（UI.face）与 9 动作预览使用 */
  const src = (pose, o = outfit, r = room) => `${(r || C.ROOMS[0]).art}${(o || C.OUTFITS[0]).prefix}${pose}.png`;
  const deskSceneSrc = (pose, o = outfit, light = 'night') => `assets/v2/desk-scenes/${(o || C.OUTFITS[0]).id}-${pose || 'idle'}-${light === 'day' ? 'day' : 'night'}.webp`;
  function preloadUrl(url) {
    if (!url || preloaded.has(url)) return Promise.resolve();
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        preloaded.add(url);
        sizes[url] = [im.naturalWidth, im.naturalHeight];
        res();
      };
      im.onerror = res;
      im.src = url;
    });
  }

  function preloadV2(targetOutfit = outfit) {
    const o = targetOutfit || outfit || C.OUTFITS[0];
    const D = C.DESK_SCENE;
    const urls = [D.day, D.night, ...C.OUTFITS.map((x) => x.thumb).filter(Boolean)];
    Object.keys(C.POSES).forEach((pk) => {
      urls.push(deskSceneSrc(pk, o, 'day'), deskSceneSrc(pk, o, 'night'));
    });
    return Promise.all([...new Set(urls)].map(preloadUrl));
  }

  function preloadFree(r = room) {
    const paths = [...RoomArt.urls(r), r.day, r.night].filter(Boolean);
    return Promise.all([...new Set(paths)].map(preloadUrl));
  }

  function preload(o = outfit, r = room) {
    return isDesk() ? preloadV2(o) : preloadFree(r);
  }

  function mount() {
    avatarLayer = document.getElementById('avatarLayer');

    // 近景书桌 v2 完整合成场景图层（保留原有书桌电脑角 + 4 装扮 × 9 动作 × 日夜真实光照）
    v2Group = Scene.el('g', { id: 'v2AvatarGroup', opacity: 0 }, avatarLayer);
    deskDayImg = Scene.el('image', {
      id: 'v2DeskDay', class: 'bg day', x: 0, y: 0, width: C.SCENE_W, height: C.SCENE_H,
      preserveAspectRatio: 'none',
    }, v2Group);
    deskNightImg = Scene.el('image', {
      id: 'v2DeskNight', class: 'bg night', x: 0, y: 0, width: C.SCENE_W, height: C.SCENE_H,
      preserveAspectRatio: 'none',
    }, v2Group);

    // 集体全景我的座位图层
    freeGroup = Scene.el('g', { id: 'freeAvatarGroup', class: 'room-actor' }, Scene.roomActorLayer(mySeat()));
    freeImgs = [0, 1].map((i) => Scene.el('image', {
      id: 'freePose' + i, class: 'pose room-character', opacity: 0,
    }, freeGroup));
    myTagGroup = Scene.el('g', { id: 'mySeatTag', 'pointer-events': 'none' }, document.getElementById('roomSeatUI'));

    const inter = document.getElementById('interactionLayer');
    hitRect = Scene.el('rect', { id: 'avatarHit', fill: 'transparent' });
    inter.insertBefore(hitRect, inter.firstChild);

    preloadV2(outfit);
  }

  function hideV2() {
    if (v2Group) v2Group.setAttribute('opacity', 0);
  }

  function hideFree() {
    freeImgs.forEach((im) => im.setAttribute('opacity', 0));
    if (myTagGroup) myTagGroup.innerHTML = '';
  }

  function setHit(box) {
    if (!box) { hitRect.setAttribute('width', 0); return; }
    hitRect.setAttribute('x', box.x);
    hitRect.setAttribute('y', box.y);
    hitRect.setAttribute('width', box.w);
    hitRect.setAttribute('height', box.h);
  }

  function mySeat() {
    const seats = room.seats || C.ROOMS[0].seats;
    const idx = Math.max(0, Math.min(seats.length - 1, seatIndex || 0));
    return seats[idx];
  }

  function drawSeatPill(parent, cx, topY, refH, label, dotColor, isMe) {
    const fs = Math.max(15, Math.min(23, refH * 0.125));
    const padX = fs * 0.68, dotR = fs * 0.27;
    const tw = label.length * fs * 0.96 + padX * 2 + dotR * 2 + fs * 0.4;
    const h = fs * 1.6;
    const x0 = cx - tw / 2, y0 = topY - h;
    Scene.el('rect', {
      x: x0, y: y0, width: tw, height: h, rx: h / 2,
      class: isMe ? 'ftag-bg me' : 'ftag-bg',
    }, parent);
    Scene.el('circle', {
      cx: x0 + padX + dotR, cy: y0 + h / 2, r: dotR, fill: dotColor || '#60a5fa',
    }, parent);
    const t = Scene.el('text', {
      x: x0 + padX + dotR * 2 + fs * 0.35, y: y0 + h / 2 + fs * 0.36,
      'font-size': fs, 'text-anchor': 'start', class: 'ftag',
    }, parent);
    t.textContent = label;
  }

  function fitRoomActor(actor, box) {
    if (box.transform) actor.setAttribute('transform', box.transform);
    else actor.removeAttribute('transform');
    if (box.clipPath) actor.setAttribute('clip-path', box.clipPath);
    else actor.removeAttribute('clip-path');
  }

  function placeFree(im, pose) {
    const seat = mySeat();
    const box = RoomArt.layout(seat, seatIndex, room, outfit, pose);
    const { x, y, w, h } = box;
    Scene.roomActorLayer(seat).appendChild(freeGroup);
    fitRoomActor(freeGroup, box);
    freeGroup.dataset.depth = box.depth;
    freeGroup.dataset.seat = seatIndex;
    freeGroup.dataset.facing = box.facing;
    freeGroup.dataset.seatId = box.id;
    im.setAttribute('href', box.href);
    im.setAttribute('x', x);
    im.setAttribute('y', y);
    im.setAttribute('width', w);
    im.setAttribute('height', h);
    im.dataset.pose = pose;
    if (box.flip) im.setAttribute('transform', `translate(${2 * box.cx},0) scale(-1,1)`);
    else im.removeAttribute('transform');
    Scene.sortRoomActors();

    myTagGroup.innerHTML = '';
    const stKey = base === 'idle' ? 'online' : base === 'read' || base === 'write' ? 'study' : base;
    const meta = C.STATUS_META[stKey] || C.STATUS_META.online;
    drawSeatPill(myTagGroup, box.cx, y - 8, h, `我 · ${meta.label}`, meta.color, true);
    return { x, y, w, h };
  }

  function show(pose) {
    shown = pose;

    if (!pose) {
      hideV2();
      hideFree();
      setHit(null);
      emit();
      return;
    }

    if (isDesk()) {
      hideFree();
      const cfg = C.POSES[pose];
      if (!cfg) return;
      deskDayImg.setAttribute('href', deskSceneSrc(pose, outfit, 'day'));
      deskNightImg.setAttribute('href', deskSceneSrc(pose, outfit, 'night'));
      v2Group.setAttribute('opacity', 1);
      setHit(C.SEAT.hitBox);
      emit();
      return;
    }

    // 集体全景视角
    hideV2();
    const next = freeImgs[1 - freeFront], prev = freeImgs[freeFront];
    const box = placeFree(next, pose);
    next.setAttribute('opacity', 1);
    prev.setAttribute('opacity', 0);
    freeFront = 1 - freeFront;
    setHit({ x: box.x + box.w * 0.12, y: box.y, w: box.w * 0.76, h: box.h * 0.9 });
    emit();
  }

  /* 轻戳看山时短暂挥手回应（全场景成片模式不再叠加旧眼睛贴图） */
  function flashSmile(ms = 1400) {
    if (!isDesk() || !shown || base === 'away') return;
    if (shown === 'idle' && !onceInfo) once('wave', ms);
  }

  function clearOnce() { clearTimeout(onceTimer); onceTimer = null; onceInfo = null; }
  function clearMicro() { microTimers.forEach(clearTimeout); microTimers = []; }

  function scheduleMicro() {
    clearMicro();
    if (lowMotion || !isDesk()) return;
    const plan = {
      read: [['page', 700, 8500, 15000], ['think', 2300, 25000, 40000]],
      write: [['think', 2200, 20000, 34000]],
    }[base];
    if (!plan) return;
    plan.forEach(([pose, ms, a, b]) => {
      const loop = () => {
        const t = setTimeout(() => {
          if (!onceInfo && base !== 'away' && isDesk()) once(pose, ms, { micro: true });
          loop();
        }, a + Math.random() * (b - a));
        microTimers.push(t);
      };
      loop();
    });
  }

  function setBase(b) {
    clearOnce();
    base = b;
    show(BASE_POSE[b]);
    scheduleMicro();
  }

  function once(pose, ms, opt = {}) {
    if (base === 'away') return;
    clearTimeout(onceTimer);
    onceInfo = { pose, ...opt };
    show(pose);
    if (ms > 0) onceTimer = setTimeout(release, ms);
  }

  function release() {
    if (!onceInfo) return;
    const cb = onceInfo.onEnd;
    clearOnce();
    show(BASE_POSE[base]);
    cb && cb();
  }

  async function setView(r, mode, mySeatIdx) {
    if (r) room = r;
    if (mode) viewMode = mode;
    if (typeof mySeatIdx === 'number') {
      const maxIdx = (room.seats?.length || 1) - 1;
      seatIndex = Math.max(0, Math.min(maxIdx, mySeatIdx));
    }
    if (isDesk()) await preloadV2();
    else await preloadFree(room);
    if (shown) show(shown);
    else { hideV2(); hideFree(); emit(); }
    scheduleMicro();
  }

  async function setRoom(r) { return setView(r, viewMode, seatIndex); }

  function setSeatIndex(idx) {
    const maxIdx = (room.seats?.length || 1) - 1;
    seatIndex = Math.max(0, Math.min(maxIdx, idx));
    if (!isDesk() && shown) show(shown);
    else emit();
  }

  /* 座位标签锚点（“暂时离开 / 讨论中”） */
  function seatPoint() {
    if (!isDesk()) {
      const s = mySeat();
      const box = RoomArt.layout(s, seatIndex, room, outfit);
      return { x: box.cx, y: box.y + box.h * 0.22 };
    }
    return { x: C.SEAT.awayTag[0], y: C.SEAT.awayTag[1] };
  }

  /* 集体全景：渲染同房朋友（静态 3 态 + 状态色点 + 可点击互动）与可点击空位 */
  function renderFriends(list) {
    Scene.svg.querySelectorAll('.room-friend-actor').forEach((node) => node.remove());
    let ui = document.getElementById('friendSeatUI');
    if (!ui) ui = Scene.el('g', { id: 'friendSeatUI' }, document.getElementById('roomSeatUI'));
    ui.innerHTML = '';
    if (isDesk()) return;

    const seats = room.seats || [];
    const myIdx = Math.max(0, Math.min(seats.length - 1, seatIndex || 0));
    const occupied = new Set([myIdx]);
    const availIndices = seats.map((_, i) => i).filter((i) => i !== myIdx);

    // 渲染空位可点击热区（放于最底层，避免遮挡任何已落座看山）
    const placed = list.map((f, idx) => ({ f, sIdx: availIndices[idx] })).filter((x) => x.sIdx !== undefined);
    placed.forEach(({ sIdx }) => occupied.add(sIdx));

    seats.forEach((seat, idx) => {
      if (occupied.has(idx)) return;
      const eg = Scene.el('g', { class: 'empty-seat', 'data-seat': idx }, ui);
      const box = RoomArt.layout(seat, idx, room, outfit);
      const refH = box.h;
      const r = Math.max(15, Math.min(34, refH * 0.16));
      const cy = box.bottom - refH * 0.45;
      Scene.el('circle', { cx: box.cx, cy, r: r * 1.45, class: 'es-hit' }, eg);
      Scene.el('circle', { cx: box.cx, cy, r: r * 0.52, class: 'es-dot' }, eg);
      const fs = Math.max(14, Math.min(20, refH * 0.11));
      const tw = fs * 4.4, th = fs * 1.5;
      Scene.el('rect', { x: box.cx - tw / 2, y: cy - r * 0.85 - th, width: tw, height: th, rx: th / 2, class: 'es-tip-bg' }, eg);
      const t = Scene.el('text', { x: box.cx, y: cy - r * 0.85 - th / 2 + fs * 0.35, 'font-size': fs, 'text-anchor': 'middle', class: 'es-tip' }, eg);
      t.textContent = '坐这里';
      eg.addEventListener('click', (e) => {
        e.stopPropagation();
        onSeatPickCb && onSeatPickCb(idx);
      });
    });

    // 人物按桌前/桌后分层；各层中的“我”和朋友共同按座位深度排序。
    placed.sort((a, b) => seats[a.sIdx].y - seats[b.sIdx].y);

    placed.forEach(({ f, sIdx }) => {
      const seat = seats[sIdx];
      const o = C.OUTFITS.find((x) => x.id === f.outfit) || C.OUTFITS[0];
      const isWave = f.poseOverride === 'wave';
      const basePose = { study: 'read', rest: 'doze', online: 'idle' }[f.status];
      const pose = basePose || (isWave ? 'idle' : null);
      const meta = C.STATUS_META[f.status] || C.STATUS_META.online;
      const box = RoomArt.layout(seat, sIdx, room, o, pose);
      const fg = Scene.el('g', { class: 'friend-seat room-friend-actor room-actor', 'data-fid': f.id,
        'data-depth': box.depth, 'data-seat': sIdx, 'data-seat-id': box.id, 'data-facing': box.facing }, Scene.roomActorLayer(seat));
      fitRoomActor(fg, box);
      const labelGroup = Scene.el('g', { class: 'friend-seat', 'data-fid': f.id }, ui);

      const refH = box.h;
      const topY = box.y - 8;
      if (pose) {
        const im = Scene.el('image', { href: box.href, x: box.x, y: box.y, width: box.w, height: box.h,
          class: 'room-character', 'data-pose': pose }, fg);
        if (box.flip) im.setAttribute('transform', `translate(${2 * box.cx},0) scale(-1,1)`);
      } else {
        Scene.el('circle', { cx: box.cx, cy: box.bottom - refH * 0.45, r: Math.max(28, refH * 0.35), fill: 'transparent' }, labelGroup);
      }
      const label = isWave ? `${f.name} 👋` : (pose ? f.name : (f.status === 'away' && f.awayNote ? `${f.name} · 暂离` : `${f.name} · ${meta.label}`));
      drawSeatPill(labelGroup, box.cx, topY, refH, label, meta.color, false);
      const onClick = (e) => {
        e.stopPropagation();
        onFriendClickCb && onFriendClickCb(f.id, e);
      };
      fg.addEventListener('click', onClick);
      labelGroup.addEventListener('click', onClick);
    });
    Scene.sortRoomActors();
  }

  async function setOutfit(o) {
    const request = ++outfitRequest;
    const nextOutfit = o || C.OUTFITS[0];
    if (isDesk()) {
      const p = shown || 'idle';
      await Promise.all([
        preloadUrl(deskSceneSrc(p, nextOutfit, 'day')),
        preloadUrl(deskSceneSrc(p, nextOutfit, 'night')),
      ]);
      preloadV2(nextOutfit);
    } else {
      await preloadFree(room);
    }
    if (request !== outfitRequest) return;
    outfit = nextOutfit;
    if (shown) show(shown);
  }

  function setLowMotion(v) {
    lowMotion = v;
    document.body.classList.toggle('low-motion', v);
    scheduleMicro();
  }

  function anchor() {
    if (!shown) return null;
    if (isDesk()) {
      const [x, y] = C.SEAT.bubbleAnchor;
      return { x, y, left: x, top: y };
    }
    const im = freeImgs[freeFront];
    const x = +im.getAttribute('x'), y = +im.getAttribute('y'), w = +im.getAttribute('width');
    return { x: x + w * 0.55, y: y + 20, left: x, top: y };
  }

  function onChange(fn) { listeners.push(fn); }
  function emit() { listeners.forEach((f) => f(shown, base)); }

  return {
    setView, setRoom, setSeatIndex, seatPoint, renderFriends,
    onSeatSelect: (fn) => { onSeatPickCb = fn; },
    onFriendClick: (fn) => { onFriendClickCb = fn; },
    get room() { return room; },
    get viewMode() { return viewMode; },
    isDesk, mount, preload, setBase, once, release, setOutfit, setLowMotion,
    flashSmile, anchor, onChange, src, deskSceneSrc,
    get base() { return base; },
    get shown() { return shown; },
    get busy() { return !!onceInfo && !onceInfo.micro; },
  };
})();
