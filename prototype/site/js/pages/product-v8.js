/* 产品介绍页 v8（v8.html）：在 v7 上改——首屏副标题分两行；提醒卡竖向均分；日历报告压扁；
 * 冰原里「看山直答 + 看山手账」并排两格，图上浮一张小界面卡，导图和小结缩小放在冰原旁；
 * 结尾文字竖向居中；常见问题压成 5 条。
 * 文案在 js/copy.v8.zh-CN.js；index.html 和 v5–v7 不受影响。
 */
window.SitePages = window.SitePages || {};
window.SitePages.home = function () {
  const { h, icon, assetSlot, accordion } = window.SiteUI;
  const Store = window.SiteStore;
  const C = window.SiteCopy, V = C.productV8;
  const reduce = Store.reducedMotion();
  if (Store.theme() !== 'day') Store.setTheme('day');   // 介绍页只做白天版

  const ICONS = {
    lamp: '<path d="M9 21h6M12 17v4"/><path d="M6 10h12l-3-6H9z"/><path d="M12 10v7"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    wave: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 15.5a1.5 1.5 0 0 1 2.4-1.8L8 16"/>',
    ice: '<path d="M3 14h18"/><path d="m7 14 5-9 5 9"/><path d="m8 14 4 6 4-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    clip: '<path d="M9 5h6M8 5H6v16h12V5h-2"/><path d="M9 11h6M9 15h4"/>',
    quote: '<path d="M7 7h4v4c0 3-1.5 5-4 6M15 7h4v4c0 3-1.5 5-4 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    heart: '<path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1z"/>',
    chart: '<path d="M4 20h16"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m12 8 1.4 2.6L16 12l-2.6 1.4L12 16l-1.4-2.6L8 12l2.6-1.4z"/>',
    tree: '<rect x="9" y="3" width="6" height="4" rx="1"/><rect x="3" y="16" width="6" height="4" rx="1"/><rect x="15" y="16" width="6" height="4" rx="1"/><path d="M12 7v5M6 16v-2h12v2"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  };
  const ic = (n, cls = '') => h('span', { class: 'v5-ic ' + cls, html: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>` });
  const img = (file, alt = '', eager = false) => h('img', { src: 'assets/' + file, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async', ...(eager ? { fetchpriority: 'high' } : {}) });
  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  const jump = (id) => (e) => { e.preventDefault(); scrollTo(id); };
  const rv = (el, d = 0) => { el.classList.add('v5-rv'); if (d) el.style.setProperty('--d', d + 's'); return el; };
  const enterHref = window.KanshanEntryUrl('personal');
  const tourHref = window.KanshanEntryUrl('tour');

  /* 格子：cls 决定在拼图里占几格 */
  const tile = (cls, ...kids) => rv(h('article', { class: 'v5-tile ' + cls }, ...kids));
  const tileHead = (o, big) => h('div', { class: 'v5-th' + (big ? ' is-big' : '') },
    o.icon ? ic(o.icon, 'v5-th-ic') : null, h('h3', {}, o.name), o.badge ? h('span', { class: 'v5-badge' }, o.badge) : null);
  const bigNum = (big, unit) => h('p', { class: 'v5-big' }, big, unit ? h('small', {}, unit) : null);
  const chip = ([n, t, b]) => h('span', { class: 'v5-chip' }, ic(n), t, b ? h('b', {}, b) : null);

  /* 每一大块的标题行：左边「01 陪伴」，右边一句说明 */
  const partHead = (o, id) => rv(h('header', { class: 'v5-part' },
    h('h2', { id }, h('span', {}, o.no), o.name),
    h('div', {}, h('p', { class: 'v5-part-t' }, o.title), h('p', { class: 'v5-part-d' }, o.d))));

  /* ---------- 顶栏 ---------- */
  const header = h('header', { class: 'v5-header' },
    h('div', { class: 'v5-wrap v5-header-in' },
      h('a', { class: 'v5-brand', href: '#/', onclick: jump('v5-top') }, img('logo.png', '', true), h('b', {}, C.brand.name), h('span', {}, '知乎')),
      h('nav', { 'aria-label': '页面导航' }, V.nav.map(([id, t]) => h('a', { href: '#/', onclick: jump(id) }, t)))));

  /* ---------- 首屏 ---------- */
  const H = V.hero;
  const Hero = () => h('section', { class: 'v5-hero', id: 'v5-top', 'aria-labelledby': 'v5-title' },
    img(H.img, H.alt, true),
    h('div', { class: 'v5-hero-scrim', 'aria-hidden': 'true' }),
    h('div', { class: 'v5-wrap v5-hero-in' }, h('div', { class: 'v5-hero-copy' },
      h('h1', { id: 'v5-title' }, H.title[0], h('br'), H.title[1]),
      h('p', {}, H.sub[0], h('br'), H.sub[1]),
      h('div', { class: 'v8-entry-actions' }, h('a', { class: 'v5-btn', href: enterHref }, H.cta, icon('arrow')), h('a', { class: 'v5-btn v8-btn-secondary', href: tourHref }, '1 分钟体验', icon('arrow'))))));

  /* ---------- 01 陪伴 ---------- */
  /* 对齐规则：同一行的格子等高，图片固定比例并贴在格子底部 → 同一行的图上下边都对齐 */
  const M = V.companion;
  const sceneTile = (o, cls) => tile(cls,
    h('div', { class: 'v5-tx' }, tileHead(o, true), h('p', {}, o.d)),
    h('figure', { class: 'v5-pic is-wide' }, img(o.img, o.alt), h('div', { class: 'v5-chips', 'aria-hidden': 'true' }, o.chips.map(chip))));
  const smallTile = (o) => tile('v5-s',
    h('div', { class: 'v5-tx' }, tileHead(o), h('p', {}, o.d)),
    h('figure', { class: 'v5-pic is-small' }, img(o.img, o.name)));
  const Companion = () => h('section', { class: 'v5-sec', id: 'v5-companion', 'aria-labelledby': 'v5-c' },
    h('div', { class: 'v5-wrap' }, partHead(M, 'v5-c'),
      h('div', { class: 'v5-grid v5-grid-c' },
        sceneTile(M.solo, 'v5-c-big'), sceneTile(M.table, 'v5-c-big'),
        M.small.map(smallTile))));

  /* ---------- 02 AI 学习伙伴：久坐与坐姿提醒是亮点 ---------- */
  const A = V.ai, CA = A.care, PO = A.pose, SU = A.summary;
  const remindCard = (r) => h('div', { class: 'v5-remind' },
    h('div', { class: 'v5-remind-ks' }, img(r.ks, '')),
    h('div', { class: 'v5-remind-tx' },
      h('p', {}, h('b', {}, r.name), h('span', {}, r.when)),
      h('p', { class: 'v5-remind-say' }, r.text),
      h('div', { class: 'v5-remind-btns' }, r.btns.map((t, i) => h('span', { class: i ? '' : 'is-pri' }, t)))));
  const summaryUi = () => {
    const cells = [];
    for (let i = 1; i < SU.firstDow; i++) cells.push(h('i', { class: 'is-empty' }));
    for (let d = 1; d <= SU.days; d++) {
      const lv = SU.level[d] || 0;
      cells.push(h('i', { class: ['lv' + lv, d === SU.today ? 'is-today' : '', SU.dots.includes(d) ? 'has-dot' : ''].join(' ') }, String(d)));
    }
    const pct = (t) => ((t - 6) / 18) * 100 + '%';
    return h('div', { class: 'v5-rep', 'aria-hidden': 'true' },
      h('div', { class: 'v5-rep-cal' },
        h('p', { class: 'v5-rep-h' }, h('b', {}, SU.month), h('span', {}, SU.streak)),
        h('div', { class: 'v5-rep-dow' }, ['一', '二', '三', '四', '五', '六', '日'].map((t) => h('span', {}, t))),
        h('div', { class: 'v5-rep-days' }, cells),
        h('p', { class: 'v5-rep-leg' }, h('span', { class: 'lv1' }, '<1h'), h('span', { class: 'lv2' }, '1–2h'), h('span', { class: 'lv3' }, '>2h'), h('span', { class: 'dot' }, '有笔记/纪要'))),
      h('div', { class: 'v5-rep-mid' },
        h('div', { class: 'v5-rep-stat' }, h('p', {}, ic('clock'), '今日专注'), h('b', {}, SU.focus), h('i', { class: 'v5-rep-prog' }, h('i', {}))),
        h('div', { class: 'v5-rep-stat' }, h('p', {}, ic('heart'), '身体照顾'),
          h('div', { class: 'v5-rep-two' }, h('div', {}, h('b', {}, SU.water), h('span', {}, '次喝水')), h('div', {}, h('b', {}, SU.posture), h('span', {}, '坐姿提醒')))),
        h('div', { class: 'v5-rep-stat is-wide' }, h('p', {}, '专注时段分布', h('span', {}, '6:00 — 24:00')),
          h('div', { class: 'v5-rep-line' }, SU.spans.map(([a, b]) => h('i', { style: { left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` } }))),
          h('div', { class: 'v5-rep-ticks' }, ['6:00', '12:00', '18:00', '24:00'].map((t) => h('span', {}, t))))),
      h('div', { class: 'v5-rep-out' },
        h('p', { class: 'v5-rep-h' }, h('b', {}, '当日学习产出与回顾')),
        h('div', { class: 'v5-rep-filters' }, SU.filters.map((t, i) => h('span', { class: i ? '' : 'is-on' }, t))),
        SU.outputs.map((o) => h('div', { class: 'v5-rep-item is-' + o.tone }, h('p', {}, h('b', {}, o.t), h('em', {}, o.tag)), h('span', {}, o.s)))));
  };
  const AI = () => h('section', { class: 'v5-sec', id: 'v5-ai', 'aria-labelledby': 'v5-a' },
    h('div', { class: 'v5-wrap' }, partHead(A, 'v5-a'),
      h('div', { class: 'v5-grid v5-grid-a' },
        // 亮点：三条提醒卡叠在伸懒腰的看山旁边
        tile('v5-a-care',
          img(CA.img, '看山在台灯边伸懒腰'),
          h('div', { class: 'v5-tx' }, tileHead(CA, true), h('p', {}, CA.d)),
          h('div', { class: 'v5-reminds', 'aria-hidden': 'true' }, CA.cards.map(remindCard)),
          h('p', { class: 'v5-note' }, ic('lock'), CA.note)),
        tile('v5-a-pose',
          h('div', { class: 'v5-tx' }, tileHead(PO), h('p', {}, PO.d)),
          h('div', { class: 'v5-pose-rows' }, PO.shots.map(([f, you, ks], i) => h('figure', { class: 'v5-pose-row' },
            h('div', { class: 'v5-pose-img' }, img(f, `${you}，${ks}`)),
            h('figcaption', { class: 'v5-pose-cap' }, h('em', {}, '0' + (i + 1)), h('span', {}, you), h('b', {}, ks))))),
          h('p', { class: 'v5-note' }, ic('lock'), A.privacy)),
        tile('v5-a-sum',
          h('div', { class: 'v5-tx v5-sum-tx' }, tileHead(SU), h('p', {}, SU.d)),
          summaryUi()))));

  /* ---------- 03 冰原知识检索：看山直答 → 破冰冰原 → 摘录 → 导图 → 小结 ---------- */
  const I = V.ice, DI = I.direct, IM = I.main, CL = I.clip, MP = I.map, RC = I.recap;
  /* 导图：根节点 → 三个知识点 → 每点两张卡（原理精选 / 边界提醒），中间用曲线连 */
  const mapUi = () => {
    const n = MP.branches.length, leaves = n * 2;
    const svg = (paths) => h('div', { class: 'v5-map-link', html: `<svg viewBox="0 0 10 ${leaves * 10}" preserveAspectRatio="none">${paths}</svg>` });
    const curve = (y1, y2) => `<path d="M0 ${y1} C5 ${y1} 5 ${y2} 10 ${y2}" vector-effect="non-scaling-stroke"/>`;
    const mid = leaves * 5;
    return h('div', { class: 'v5-map', style: { '--rows': leaves }, 'aria-hidden': 'true' },
      h('div', { class: 'v5-map-root' }, h('small', {}, '核心主题'), h('b', {}, MP.root), h('span', {}, n + ' 个知识点')),
      svg(MP.branches.map((_, i) => curve(mid, i * 20 + 10)).join('')),
      h('div', { class: 'v5-map-col' }, MP.branches.map(([b], i) => h('div', { class: 'v5-map-pt' }, h('small', {}, '知识点 ' + (i + 1)), h('b', {}, b)))),
      svg(MP.branches.map((_, i) => curve(i * 20 + 10, i * 20 + 5) + curve(i * 20 + 10, i * 20 + 15)).join('')),
      h('div', { class: 'v5-map-col is-leaf' }, MP.branches.flatMap(([, ls]) => ls.map(([tag, t]) => h('div', { class: 'v5-map-leaf' + (tag === '边界提醒' ? ' is-warn' : '') }, h('small', {}, tag), h('b', {}, t))))));
  };
  const mapMini = () => {
    const n = MP.pts.length;
    const zh = () => h('i', { class: 'v5-zh' }, '知');
    const curve = (y1, y2) => `<path d="M0 ${y1} C5 ${y1} 5 ${y2} 10 ${y2}" vector-effect="non-scaling-stroke"/>`;
    return h('div', { class: 'v5-map is-mini', 'aria-hidden': 'true' },
      h('div', { class: 'v5-map-root' }, h('p', { class: 'v5-map-tag' }, zh(), '核心主题'), h('b', {}, MP.root), h('span', {}, MP.rootMeta)),
      h('div', { class: 'v5-map-link', html: `<svg viewBox="0 0 10 ${n * 10}" preserveAspectRatio="none">${MP.pts.map((_, i) => curve(n * 5, i * 10 + 5)).join('')}</svg>` }),
      h('div', { class: 'v5-map-col' }, MP.pts.map(([t, d, k], i) => h('div', { class: 'v5-map-pt' },
        h('span', { class: 'v5-map-pill' }, '知识点 ' + (i + 1)),
        h('b', {}, t), h('p', { class: 'v5-map-d' }, d),
        h('p', { class: 'v5-map-rel' }, zh(), `关联 ${k} 篇知乎回答`)))));
  };
  const Ice = () => h('section', { class: 'v5-sec', id: 'v5-ice', 'aria-labelledby': 'v5-i' },
    h('div', { class: 'v5-wrap' }, partHead(I, 'v5-i'),
      h('div', { class: 'v5-grid v5-grid-i' },
        // 最重要的两格：看山直答 + 看山手账。图在上，一张小界面卡浮在图上，字少一点
        tile('v5-i-duo',
          h('div', { class: 'v5-tx' }, tileHead(DI, true), h('p', {}, DI.d)),
          h('figure', { class: 'v5-duo-pic' }, img(DI.img, DI.alt),
            h('div', { class: 'v5-duo-card v5-ans', 'aria-hidden': 'true' },
              h('p', { class: 'v5-duo-q' }, DI.q),
              h('ol', {}, DI.points.map(([k, t], i) => h('li', { class: i === 1 ? 'is-clip' : '' }, h('b', {}, k), t, h('em', {}, `〔${i + 1}〕`)))),
              h('p', { class: 'v5-duo-meta' }, DI.meta)))),
        tile('v5-i-duo',
          h('div', { class: 'v5-tx' }, tileHead(CL, true), h('p', {}, CL.d)),
          h('figure', { class: 'v5-duo-pic' }, img(CL.img, CL.alt),
            h('div', { class: 'v5-duo-card v5-book', 'aria-hidden': 'true' },
              h('p', { class: 'v5-book-h' }, h('span', {}, CL.tag), h('em', {}, CL.ice)),
              h('p', { class: 'v5-duo-q' }, CL.title),
              h('p', { class: 'v5-book-q' }, CL.quote),
              h('p', { class: 'v5-book-ft' }, h('span', {}, CL.src), h('b', {}, CL.todo))))),
        tile('v5-i-sm v5-i-map',
          h('div', { class: 'v5-tx' }, tileHead(MP), h('p', {}, MP.d)),
          mapMini()),
        tile('v5-i-main',
          img(IM.img, '冰原上插着小旗的冰山'),
          h('div', { class: 'v5-tx' }, tileHead(IM, true), h('p', {}, IM.d)),
          h('figure', { class: 'v5-inset' }, img(IM.inset, '冰山水下，漂着过来人的纸条'), h('figcaption', {}, IM.insetCap))),
        tile('v5-i-sm v5-i-recap',
          h('div', { class: 'v5-tx' }, tileHead(RC), h('p', {}, RC.d)),
          h('div', { class: 'v5-card v5-sumup is-mini', 'aria-hidden': 'true' },
            h('p', { class: 'v5-sumup-l' }, RC.label),
            h('ol', {}, RC.points.map(([t, n]) => h('li', {}, t, h('em', {}, `[${n}]`)))),
            h('div', { class: 'v5-sumup-ft' },
              h('span', { class: 'v5-sumup-ck' }, ic('check'), RC.sync),
              h('span', { class: 'v5-sumup-btn' }, RC.btn)))))));

  /* ---------- 结尾 + 常见问题 + 页脚 ---------- */
  const E = V.ending;
  const faqBox = h('div', { class: 'v5-faq-list' }, accordion(V.faq.map(([q, a], i) => ({ id: 'q' + i, q, a }))));
  const End = () => h('section', { class: 'v5-sec v5-end', id: 'v5-faq' },
    h('div', { class: 'v5-wrap v5-end-in' },
      rv(h('div', { class: 'v5-cta' }, img(E.img, '夜里的冰屋，书桌上的台灯已经亮了'), h('div', { class: 'v5-cta-tx' }, h('h2', {}, E.title), h('p', {}, E.d), h('a', { class: 'v5-btn', href: enterHref }, E.cta, icon('arrow'))))),
      rv(h('div', { class: 'v5-faq' }, h('h2', {}, V.faqTitle), faqBox))));
  const Footer = () => h('footer', { class: 'v5-footer' }, h('div', { class: 'v5-wrap v5-footer-in' },
    h('b', {}, C.brand.name), h('nav', {}, h('a', { href: window.KanshanSiteConfig.repositoryUrl, target: '_blank', rel: 'noopener' }, '项目源码'), h('a', { href: window.KanshanSiteConfig.repositoryUrl + '/blob/main/docs/EXPERIENCE.md', target: '_blank', rel: 'noopener' }, '体验指南'), h('button', { class: 'v8-intro-link', onclick: () => window.SiteIntro.open() }, '看看开场')), h('small', {}, '知乎黑客松参赛作品 · 刘看山 IP 归原权利方所有')));

  const page = h('div', { class: 'v5-page' }, header, h('main', {}, Hero(), Companion(), AI(), Ice(), End()), Footer());

  const onScroll = () => header.classList.toggle('is-solid', window.scrollY > 40);
  window.addEventListener('scroll', onScroll, { passive: true });
  requestAnimationFrame(onScroll);
  if (reduce || !('IntersectionObserver' in window)) page.querySelectorAll('.v5-rv').forEach((el) => el.classList.add('is-in'));
  else {
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    requestAnimationFrame(() => page.querySelectorAll('.v5-rv').forEach((el) => io.observe(el)));
  }
  window.addEventListener('hashchange', function off() { window.removeEventListener('scroll', onScroll); window.removeEventListener('hashchange', off); });

  return page;
};
