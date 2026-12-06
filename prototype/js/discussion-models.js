/* 浏览器设置与服务端代理共用同一组接口预设。 */
(function () {
  const presets = {
    paratera: { label: '并行智算云', baseUrl: 'https://llmapi.paratera.com/v1', model: 'DeepSeek-V4.1-Flash-1017' },
    openai: { label: 'OpenAI 兼容', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash' },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = presets;
  else window.DiscussionModels = presets;
})();
