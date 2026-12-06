/* 开屏互动动画：不是一段从头放到尾的视频，而是点一下走一步的小序幕。
 *   ① 雪夜，看山走向亮灯的小屋 —— 点门 → 镜头推进门里
 *   ② 黑着的书桌 —— 点台灯 → 灯亮起来
 *   ③ 看山坐在对面 —— 跟它挥手 → 它挥手回礼「嗨，我在呢。」
 *   ④ 主张 + 「进入看山自习室」
 * 点画面任意处也能前进；Esc / 「跳过」直接结束。第一次来的访客自动播放一次，首屏可「重看开场动画」。
 * 热点坐标按原图百分比，舞台保持 16:9 铺满，所以坐标与画面对齐。
 */
window.SiteIntro = (function () {
  const { h, icon } = window.SiteUI;
  const KEY = 'kanshan-site-intro-v1';
  const src = (id) => (window.SiteAssets[id] || {}).src;

  function open({ onClose } = {}) {
    const C = window.SiteCopy.intro, H = window.SiteCopy.hero;
    const reduce = window.SiteStore.reducedMotion();
    const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? Math.min(ms, 300) : ms));

    // 场景：图 + 热点（x, y 为原图百分比）
    const SC = [
      { key: 'walk', img: 'intro.walk', hot: [62.5, 55] },
      { key: 'lamp', img: 'scene.lamp', hot: [47.8, 43.5] },
      { key: 'comp', img: 'scene.companion', hot: [58, 47] },
      { key: 'wave', img: 'scene.camWave', hot: null },
    ];
    const layers = {}, hots = {};
    SC.forEach((s) => {
      const box = h('div', { class: 'in-box' }, h('img', { src: src(s.img), alt: '', decoding: 'async' }));
      if (s.hot) {
        hots[s.key] = h('button', { class: 'in-hot', style: { left: s.hot[0] + '%', top: s.hot[1] + '%' } }, h('i'), h('i'));
        box.append(hots[s.key]);
      }
      if (s.key === 'lamp') box.append(h('span', { class: 'in-glow', style: { left: s.hot[0] + '%', top: s.hot[1] + '%' } }));
      if (s.key === 'wave') box.append(h('span', { class: 'in-bubble', style: { left: '66%', top: '27%' } }, C.beats[2].bubble));
      layers[s.key] = h('div', { class: 'in-layer in-' + s.key }, box);
    });

    const cap = h('p', { class: 'in-cap-t' });
    const hint = h('p', { class: 'in-hint' }, h('i'), h('span'));
    const capBox = h('div', { class: 'in-cap' }, cap, hint);
    const prog = h('ol', { class: 'in-prog', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('li')));
    const skip = h('button', { class: 'in-skip' }, C.skip, icon('arrow'));
    const enter = h('button', { class: 'btn btn-primary btn-lg' }, C.enter, icon('arrow'));
    const end = h('div', { class: 'in-end' },
      h('p', { class: 'in-end-k' }, h('img', { src: 'assets/logo.png', alt: '' }), C.endKicker),
      h('h1', {}, H.title.map((t) => h('span', {}, t))),
      h('p', { class: 'in-end-sub' }, H.sub),
      enter);
    const root = h('div', { class: 'intro', role: 'dialog', 'aria-modal': 'true', 'aria-label': window.SiteCopy.brand.name },
      Object.values(layers), h('div', { class: 'snow', 'aria-hidden': 'true' }), h('div', { class: 'in-shade' }),
      h('div', { class: 'in-top' }, prog, skip), capBox, end);

    let beat = -1, busy = false;
    const show = (k) => Object.entries(layers).forEach(([key, l]) => l.classList.toggle('on', key === k));
    const setCap = (t, hintText) => {
      capBox.classList.remove('in'); void capBox.offsetWidth;
      cap.textContent = t; hint.lastChild.textContent = hintText || ''; hint.hidden = !hintText;
      capBox.classList.add('in');
    };
    const go = (i) => {
      beat = i;
      prog.querySelectorAll('li').forEach((li, j) => li.className = j < i ? 'done' : j === i ? 'on' : '');
      if (i < 3) {
        show(SC[i].key);
        setCap(C.beats[i].cap, C.beats[i].hint);
        setTimeout(() => hots[SC[i].key] && hots[SC[i].key].focus({ preventScroll: true }), 50);
      } else {
        show('wave'); capBox.classList.remove('in'); root.classList.add('is-end');
        setTimeout(() => enter.focus({ preventScroll: true }), 50);
      }
    };

    // 每一步被「点中」之后发生的事
    const act = async () => {
      if (busy || beat >= 3) return;
      busy = true;
      if (beat === 0) {                       // 推门：镜头朝门推进，暖光铺满
        layers.walk.classList.add('push');
        await wait(1100);
        layers.lamp.classList.add('dark');
        go(1);
      } else if (beat === 1) {                // 点亮台灯
        layers.lamp.classList.remove('dark'); layers.lamp.classList.add('lit');
        setCap(C.beats[1].done);
        await wait(1500);
        go(2);
      } else if (beat === 2) {                // 跟看山挥手 → 它回礼
        show('wave'); layers.wave.classList.add('hello');
        setCap(C.beats[2].done);
        await wait(2000);
        go(3);
      }
      busy = false;
    };

    const close = () => {
      localStorage.setItem(KEY, '1');
      document.removeEventListener('keydown', onKey);
      root.classList.add('out');
      document.documentElement.style.overflow = '';
      setTimeout(() => { root.remove(); onClose && onClose(); }, reduce ? 0 : 700);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    root.addEventListener('click', (e) => { if (e.target.closest('.in-skip, .in-end')) return; act(); });
    skip.onclick = close;
    enter.onclick = close;
    document.addEventListener('keydown', onKey);
    Object.values(hots).forEach((b, i) => b.setAttribute('aria-label', C.beats[i].hint));

    document.documentElement.style.overflow = 'hidden';
    document.body.append(root);
    go(0);
    return close;
  }

  return { open, seen: () => localStorage.getItem(KEY) === '1' };
})();
