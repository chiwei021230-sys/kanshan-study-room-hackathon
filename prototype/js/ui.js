/* 通用界面工具：选择器、提示、弹窗、唯一右侧抽屉（含副标题与 Tab）、全屏覆盖层互斥协调器、格式化 */
window.UI = (function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (a) => (Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a);
  const pad = (n) => String(n).padStart(2, '0');
  const hms = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
  const human = (ms) => { const m = Math.floor(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} 小时 ${m % 60} 分` : `${m} 分钟`; };
  const clock = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const date = (t) => { const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const icon = (id, cls = '') => `<svg class="ic ${cls}"><use href="#i-${id}"/></svg>`;
  /* 看山头像：直接用素材关键帧裁出头部 */
  const face = (outfitId, pose = 'idle') => { const o = CFG.OUTFITS.find((x) => x.id === outfitId) || CFG.OUTFITS[0]; return `background-image:url('${Avatar.src(pose, o)}')`; };

  let toastT;
  function toast(t, ms = 2600) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = t;
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  /* 弹窗：返回 close()。支持第 4 参数 onClose（幂等回调）；已打开时原地无闪烁刷新，不重播入场动画 */
  let modalClose = null;
  let modalOnClose = null;
  let modalEnterT = null;
  function modal(html, mount, cls = '', onClose = null) {
    const mask = $('#modalMask'), m = $('#modal');
    const wasOpen = !mask.hidden && !!modalClose;
    const prevScroll = wasOpen ? m.scrollTop : 0;
    const prevSubScroll = wasOpen ? ($('.nb-scroll', m)?.scrollTop || 0) : 0;
    if (wasOpen && typeof modalOnClose === 'function') {
      try { modalOnClose(); } catch (e) {}
    }
    modalOnClose = typeof onClose === 'function' ? onClose : null;
    m.className = 'modal glass ' + cls;
    m.innerHTML = html;
    if (!wasOpen) {
      mask.classList.add('is-entering');
      mask.hidden = false;
      clearTimeout(modalEnterT);
      modalEnterT = setTimeout(() => mask.classList.remove('is-entering'), 380);
    }
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      mask.hidden = true;
      mask.classList.remove('is-entering');
      m.innerHTML = '';
      modalClose = null;
      const cb = modalOnClose;
      modalOnClose = null;
      if (typeof cb === 'function') { try { cb(); } catch (e) {} }
    };
    modalClose = close;
    mask.onclick = (e) => { if (e.target === mask && !m.dataset.sticky) close(); };
    m.dataset.sticky = '';
    mount && mount(m, close);
    if (wasOpen) {
      m.scrollTop = prevScroll;
      const subSc = $('.nb-scroll', m);
      if (subSc && prevSubScroll) subSc.scrollTop = prevSubScroll;
    }
    return close;
  }
  const closeModal = () => modalClose && modalClose();
  const modalOpen = () => !!modalClose;

  /* 全屏/宽屏覆盖层互斥协调器（讨论桌 / 看山冰原 / 决策树宽屏），彻底消除跨模块互关循环依赖 */
  const overlay = (function () {
    let active = null; // { id, close }
    function open(id, closeFn) {
      if (active && active.id !== id) {
        const prev = active;
        active = null;
        try { prev.close && prev.close(true); } catch (e) {}
      }
      active = { id, close: closeFn };
      window.EventBus?.emit('overlay:change', { id });
    }
    function close(id) {
      if (!active) return;
      if (id && active.id !== id) return;
      const prev = active;
      active = null;
      try { prev.close && prev.close(true); } catch (e) {}
      window.EventBus?.emit('overlay:change', { id: null });
    }
    function release(id) {
      if (active && (!id || active.id === id)) {
        active = null;
        window.EventBus?.emit('overlay:change', { id: null });
      }
    }
    const current = () => (active ? active.id : null);
    return { open, close, release, current };
  })();

  /* 唯一右侧抽屉 #drawerR：面板注册表（支持副标题 sub 与顶部 Tab 条） */
  const panels = {};
  let openP = null;
  function register(name, def) { panels[name] = def; }
  function renderTitle(def) {
    const sub = def.sub ? `<small class="d-sub">${esc(def.sub)}</small>` : '';
    $('#dTitle').innerHTML = `${icon(def.icon)}<span><span>${esc(def.title)}</span>${sub}</span>`;
  }
  function openPanel(name, opts = {}) {
    if (!panels[name]) return;
    if (typeof panels[name].onOpen === 'function') {
      closePanel();
      return panels[name].onOpen(opts);
    }
    if (openP === name && !opts.force) return closePanel();
    if (openP && openP !== name && panels[openP]?.onClose) panels[openP].onClose();
    openP = name;
    $$('#rail button[data-p]').forEach((b) => b.classList.toggle('active', b.dataset.p === name));
    renderTitle(panels[name]);
    renderPanel();
    $('#drawerR').classList.add('open');
    window.EventBus?.emit('panel:change', { name });
  }
  function renderPanel() {
    if (!openP || !panels[openP]) return;
    const def = panels[openP];
    renderTitle(def);
    const tabsEl = $('#dTabs');
    if (tabsEl) {
      if (typeof def.renderTabs === 'function') {
        tabsEl.hidden = false;
        def.renderTabs(tabsEl);
      } else {
        tabsEl.hidden = true;
        tabsEl.innerHTML = '';
      }
    }
    const body = $('#dBody');
    const st = body.scrollTop;
    def.render(body);
    body.scrollTop = st;
  }
  function closePanel() {
    if (!openP) return;
    const prev = openP;
    if (panels[prev]?.onClose) panels[prev].onClose();
    openP = null;
    $('#drawerR').classList.remove('open');
    const tabsEl = $('#dTabs');
    if (tabsEl) { tabsEl.hidden = true; tabsEl.innerHTML = ''; }
    $$('#rail button').forEach((b) => b.classList.remove('active'));
    window.EventBus?.emit('panel:change', { name: null, prev });
  }
  const current = () => openP;

  /* 开关按钮小工具 */
  const sw = (on, attr) => `<button class="switch ${on ? 'on' : ''}" ${attr}></button>`;
  const stopKeys = (root) => $$('input,textarea,[contenteditable]', root).forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));

  return {
    $, $$, esc, pick, pad, hms, human, clock, date, icon, face,
    toast, modal, closeModal, modalOpen, overlay,
    register, openPanel, closePanel, renderPanel, current, sw, stopKeys,
  };
})();
