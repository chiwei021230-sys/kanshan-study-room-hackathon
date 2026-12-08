/* 响应用户显式开启的引导；欢迎卡由 tour.js 统一管理。 */
(function () {
  function ready() {
    if (window.KanshanEntry?.experience === 'tour') {
      window.Tour.start();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
