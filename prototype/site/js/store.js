/* 本地偏好与引导进度（localStorage） */
window.SiteStore = (function () {
  const K = { theme: 'kanshan-site-theme', sound: 'kanshan-site-sound', onboarding: 'kanshan-site-onboarding-v1' };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const listeners = new Set();

  const sysNight = () => !window.matchMedia || !window.matchMedia('(prefers-color-scheme: light)').matches;
  let theme = read(K.theme, sysNight() ? 'night' : 'day');
  let sound = read(K.sound, false);

  const applyTheme = () => { document.documentElement.dataset.theme = theme; };
  applyTheme();

  return {
    theme: () => theme,
    setTheme(t) { theme = t; write(K.theme, t); applyTheme(); listeners.forEach((f) => f('theme')); },
    sound: () => sound,
    setSound(v) { sound = v; write(K.sound, v); listeners.forEach((f) => f('sound')); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    onboarding: () => read(K.onboarding, { step: 0, nickname: '', outfit: 'base', task: '', done: false }),
    saveOnboarding: (o) => write(K.onboarding, o),
    /* 读取自习室原型（同源）里的学习状态，用于给老用户显示「上次停在这里」 */
    readStudy() {
      try {
        const mode = localStorage.getItem('kanshan-proto-mode') === 'blank' ? 'blank' : 'demo';
        const raw = localStorage.getItem(mode === 'blank' ? 'kanshan-proto-user-v4' : 'kanshan-proto-demo-v4');
        if (!raw) return null;
        const S = JSON.parse(raw);
        const d = new Date();
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return {
          todayMin: Math.round(((S.days && S.days[key]) || 0) / 60000),
          goal: S.goal || '',
          anchor: (S.nextAnchor && S.nextAnchor.text) || '',
          roomId: S.activeRoomId || 'perm_home',
          outfit: S.outfit || 'base',
        };
      } catch (e) { return null; }
    },
    /* 老用户：走完过引导，或者已经进过自习室 */
    // 点过「不是我」后只认引导完成，不再用自习室本地数据判定老用户
    isReturning() { const ob = this.onboarding(); if (ob.done) return true; return localStorage.getItem('kanshan-site-fresh') === '1' ? false : !!this.readStudy(); },
    resetVisitor() { localStorage.removeItem(K.onboarding); localStorage.setItem('kanshan-site-fresh', '1'); },
    reducedMotion: () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
})();
