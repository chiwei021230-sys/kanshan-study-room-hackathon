/* 首访提供选择，老用户直接回到上次空间。体验和个人学习使用独立存档。 */
(function () {
  function ready() {
    const entry = window.KanshanEntry?.experience;
    const choose = (mode) => {
      const url = new URL(location.href);
      url.searchParams.set('experience', mode);
      location.assign(url.href);
    };
    if (entry === 'tour') {
      window.Tour.start();
      return;
    }
    if (entry === 'personal') {
      window.UI?.toast('写下今天想完成的一件事，再按「开始」。随时可以从顶部打开体验引导。', 6500);
      return;
    }
    let seen = false;
    try { seen = localStorage.getItem('kanshan-welcome-v1') === '1'; } catch (_) {}
    if (seen || Study.S.todos?.length || Study.S.history?.length) return;
    const card = document.createElement('aside');
    card.className = 'welcome-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'welcomeTitle');
    card.innerHTML = '<button class="welcome-close" aria-label="关闭欢迎提示">×</button><img src="bingyuan/img/ks-wave.png" alt="挥手的看山"><p class="welcome-eyebrow">给学习留一盏灯</p><h2 id="welcomeTitle">欢迎来到看山自习室</h2><p>先用一份考研规划，走过检索、冰原和手账；也可以直接写下自己的第一件事。</p><div class="welcome-actions"><button class="btn primary" data-mode="tour">1 分钟体验</button><button class="btn" data-mode="personal">开始我的学习</button></div><small>体验内容与个人记录分开保存。</small>';
    const dismiss = () => { try { localStorage.setItem('kanshan-welcome-v1', '1'); } catch (_) {} card.remove(); };
    card.querySelector('.welcome-close').onclick = dismiss;
    card.querySelectorAll('[data-mode]').forEach(button => { button.onclick = () => { dismiss(); choose(button.dataset.mode); }; });
    document.body.append(card);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
