/* 个人密钥只保存在当前标签页，主界面与同源冰原共用。 */
window.SessionKeys = (() => {
  function get(name) {
    try { return sessionStorage.getItem('kanshan-key-' + name) || ''; }
    catch { return ''; }
  }
  function save(name, value) {
    const item = 'kanshan-key-' + name;
    if (value.trim()) sessionStorage.setItem(item, value.trim());
    else sessionStorage.removeItem(item);
  }
  function researchHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const secret = get('zhihu');
    if (secret) headers['X-Zhihu-Access-Secret'] = secret;
    return headers;
  }
  return { get, save, researchHeaders };
})();
