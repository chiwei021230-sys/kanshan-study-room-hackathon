/* 在学习状态初始化前选择存档；跨域首页只传体验类型，不传私密数据。 */
(function () {
  const url = new URL(location.href);
  const experience = url.searchParams.get('experience');
  window.KanshanEntry = { experience };
  if (experience === 'tour' || experience === 'personal') {
    try { localStorage.setItem('kanshan-proto-mode-v6', experience === 'tour' ? 'demo' : 'blank'); } catch (_) {}
    url.searchParams.delete('experience');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
})();
