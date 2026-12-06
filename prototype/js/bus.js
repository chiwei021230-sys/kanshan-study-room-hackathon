/* 轻量事件总线：用于各业务域解耦通信（状态变更 / 昼夜切换 / 覆盖层互斥 / 提醒与报告） */
window.EventBus = (function () {
  const map = new Map();
  function on(event, fn) {
    if (!map.has(event)) map.set(event, new Set());
    map.get(event).add(fn);
    return () => off(event, fn);
  }
  function off(event, fn) {
    const s = map.get(event);
    if (s) s.delete(fn);
  }
  function emit(event, payload) {
    const s = map.get(event);
    if (!s) return;
    [...s].forEach((fn) => {
      try { fn(payload); } catch (err) { console.error('[EventBus]', event, err); }
    });
  }
  return { on, off, emit };
})();
