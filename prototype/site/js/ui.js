/* 通用组件：h()、AssetSlot、CountUp、Carousel、Accordion、AvatarStack、RoomCard、Modal、Toast */
window.SiteUI = (function () {
  const C = window.SiteCopy, A = window.SiteAssets, Store = window.SiteStore;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }

  /* 线性图标（1.7 线宽，与自习室原型同风格） */
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sound: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m23 9-6 6M17 9l6 6"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  };
  const icon = (n, cls = '') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico ' + cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[n] || ''; return s; };

  /* AssetSlot：有素材显示素材；没有就显示带规格的占位块。昼夜两套自动切换。 */
  const srcOf = (id) => { const a = A[id]; if (!a) return null; return a[Store.theme()] || a.src || null; };
  function assetSlot(id, { cls = '', alt = '', cover = true } = {}) {
    const a = A[id] || {};
    const src = srcOf(id);
    if (!src) {
      return h('div', { class: `asset-slot is-empty ${cls}`, role: 'img', 'aria-label': alt || id, 'data-asset': id },
        h('span', { class: 'as-id' }, id), a.spec ? h('span', { class: 'as-spec' }, a.spec) : null);
    }
    const img = h('img', { class: `asset-slot ${cover ? 'is-cover' : ''} ${cls}`, src, alt, loading: 'lazy', decoding: 'async', 'data-asset': id });
    img.addEventListener('error', () => {   // 文件丢失：换成占位块，不出现破图
      const ph = h('div', { class: `asset-slot is-empty ${cls}`, role: 'img', 'aria-label': alt || id }, h('span', { class: 'as-id' }, id), h('span', { class: 'as-spec' }, '素材文件缺失'));
      img.replaceWith(ph);
    }, { once: true });
    return img;
  }
  Store.onChange((what) => {
    if (what !== 'theme') return;
    document.querySelectorAll('img[data-asset]').forEach((img) => { const s = srcOf(img.dataset.asset); if (s && img.getAttribute('src') !== s) img.src = s; });
  });

  /* 进入视口时触发一次 */
  function inView(el, fn, opts = { threshold: 0.25 }) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { fn(); io.disconnect(); } }), opts);
    io.observe(el);
  }

  function countUp(el, to, ms = 1400) {
    const fmt = (n) => Math.round(n).toLocaleString('zh-CN');
    if (Store.reducedMotion()) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / ms); el.textContent = fmt(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* 横向轮播：左右按钮 + 键盘左右键 + 原生滚动 */
  function carousel(items, { label = '', cls = '' } = {}) {
    const track = h('div', { class: 'car-track', tabindex: '0', role: 'region', 'aria-label': label }, items);
    const by = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: Store.reducedMotion() ? 'auto' : 'smooth' });
    const prev = h('button', { class: 'car-btn prev', 'aria-label': '上一组', onclick: () => by(-1) }, icon('left'));
    const next = h('button', { class: 'car-btn next', 'aria-label': '下一组', onclick: () => by(1) }, icon('right'));
    track.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') by(-1); if (e.key === 'ArrowRight') by(1); });
    const sync = () => { prev.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; };
    track.addEventListener('scroll', sync, { passive: true });
    requestAnimationFrame(sync);
    return h('div', { class: `carousel ${cls}` }, prev, track, next);
  }

  /* 手风琴：同时只展开一条 */
  function accordion(list) {
    const root = h('div', { class: 'accordion' });
    list.forEach((it) => {
      const body = h('div', { class: 'acc-body', id: 'acc-' + it.id, hidden: true }, h('p', {}, it.a));
      const btn = h('button', { class: 'acc-q', 'aria-expanded': 'false', 'aria-controls': 'acc-' + it.id }, h('span', {}, it.q), icon('chev'));
      btn.onclick = () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        root.querySelectorAll('.acc-q').forEach((b) => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; });
        if (!open) { btn.setAttribute('aria-expanded', 'true'); body.hidden = false; }
      };
      root.append(h('div', { class: 'acc-item' }, btn, body));
    });
    return root;
  }

  const avatar = (outfit, name = '') => h('span', { class: 'avatar', title: name }, assetSlot('avatar.' + outfit, { alt: name, cls: 'av-img' }));
  const avatarStack = (members, max = 4) => h('span', { class: 'avatar-stack' }, members.slice(0, max).map((m) => avatar(m.outfit, m.nickname)));
  const chip = (t, attrs = {}) => h('span', { class: 'chip', ...attrs }, t);

  /* 房间卡（大厅）：纯文字。不放场景图和标签——几张长得一样的图堆在一起，反而看不出在干什么。
   * 大厅 / 固定房是否保留还待定，这里先把功能留着。 */
  function roomCard(r, { onEnter } = {}) {
    const busy = r.occupied > 0;
    const card = h('article', { class: 'room-card', tabindex: '0', role: 'link', 'aria-label': `${r.name}，${C.room.seated(r.occupied, r.capacity)}` },
      h('div', { class: 'rc-body' },
        h('div', { class: 'rc-meta' },
          h('span', { class: `badge ${busy ? 'is-live' : ''}` }, h('i'), busy ? C.room.status.busy : C.room.status.quiet),
          h('span', { class: 'rc-count' }, icon('users'), C.room.seated(r.occupied, r.capacity)),
          r.visibility !== 'public' ? h('span', { class: 'rc-lock', title: C.lobby.createDialog.visOpts[r.visibility] }, icon('lock')) : null),
        h('h3', { class: 'rc-name' }, r.name),
        h('p', { class: 'rc-sub' }, C.room.scaleName[r.scale], h('span', { class: 'rc-code' }, r.code)),
      ));
    const go = () => (onEnter ? onEnter(r) : (location.hash = '#/room/' + r.code));
    card.addEventListener('click', go);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    return card;
  }

  /* 弹窗：焦点锁定、Esc 关闭、关闭后焦点回到触发元素 */
  function modal(content, { label = '', cls = '', onClose } = {}) {
    const opener = document.activeElement;
    const closeBtn = h('button', { class: 'modal-x', 'aria-label': C.common.close }, icon('x'));
    const box = h('div', { class: `modal-box ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, closeBtn, content);
    const wrap = h('div', { class: 'modal' }, box);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); opener && opener.focus && opener.focus(); };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const f = box.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]');
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    closeBtn.onclick = close;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    requestAnimationFrame(() => (box.querySelector('input,button:not(.modal-x)') || closeBtn).focus());
    return { close, box };
  }

  function toast(msg) {
    const t = h('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2600);
  }

  const skeleton = (n, cls) => Array.from({ length: n }, () => h('div', { class: `skeleton ${cls}` }));

  return { h, icon, assetSlot, inView, countUp, carousel, accordion, avatar, avatarStack, chip, roomCard, modal, toast, skeleton };
})();
