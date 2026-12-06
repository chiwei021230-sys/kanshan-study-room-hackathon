/* 只在录制的语音片段内建立连接。普通开麦使用原有本机识别。 */
window.QwenSpeech = (() => {
  const storage = 'kanshan-qwen-asr';
  function config() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storage)) || {};
      saved.mode = localStorage.getItem(Study.KEY + '-speech-mode') || saved.mode;
      return saved;
    } catch { return {}; }
  }
  function save(key, region, mode) {
    sessionStorage.setItem(storage, JSON.stringify({key,region,mode}));
    localStorage.setItem(Study.KEY + '-speech-mode', mode);
  }
  function connect(options, receive, failed) {
    const socket = new WebSocket(new URL('/api/speech/qwen', location.href).href.replace(/^http/, 'ws'));
    socket.onopen = () => socket.send(JSON.stringify({type:'start',key:options.key || '',region:options.region || 'beijing'}));
    socket.onmessage = event => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'error') failed(message.reason);
        else receive(message);
      } catch { failed('千问语音响应异常'); }
    };
    socket.onclose = () => failed('千问连接已断开');
    socket.onerror = () => failed('千问连接失败');
    return socket;
  }
  function test(options) {
    return new Promise((resolve,reject) => {
      const ws = connect(options, msg => {
        if (msg.type === 'ready') {
          ws.send(JSON.stringify({type:'finish'}));
          clearTimeout(timer); ws.close(); resolve();
        }
      }, reason => { clearTimeout(timer); ws.close(); reject(new Error(reason)); });
      const timer = setTimeout(() => { ws.close(); reject(new Error('连接测试超时')); },12000);
    });
  }
  function segment(options, local, partial, final, status) {
    let ws, fallback, ready = false, ending = false, done = false, timer;
    let queued = [], queuedSamples = 0;
    const seen = new Set();
    let resolveEnd;
    const ended = new Promise(resolve => { resolveEnd = resolve; });
    function finish() {
      if (done) return;
      done = true; clearTimeout(timer); ws?.close(); resolveEnd();
    }
    function useLocal(reason) {
      if (done || fallback) return;
      clearTimeout(timer);
      fallback = local();
      ws?.close();
      partial('');
      status(reason + ' · 已转本机' + (ready ? '，未定稿的尾句请重说' : ''));
      for (const samples of queued) fallback.accept(samples);
      queued = []; queuedSamples = 0;
      if (ending) fallback.end().then(finish);
    }
    function transmit(samples) {
      const pcm = new Int16Array(samples.length);
      for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i]*32768)));
      ws.send(pcm.buffer);
    }
    function receive(msg) {
      if (fallback || done) return;
      if (msg.type === 'ready' && !ending && !ready) {
        clearTimeout(timer); ready = true; status('千问实时转写');
        for (const frame of queued) transmit(frame);
        queued = []; queuedSamples = 0;
      } else if (msg.type === 'partial') partial(msg.text || '');
      else if (msg.type === 'final' && msg.text?.trim() && (!msg.id || !seen.has(msg.id))) {
        if (msg.id) seen.add(msg.id);
        partial(''); final(msg.text.trim());
      } else if (msg.type === 'done') { if (ending) finish(); else useLocal('千问会话已结束'); }
    }
    try { ws = connect(options,receive,useLocal); timer = setTimeout(() => useLocal('千问连接超时'),8500); }
    catch { queueMicrotask(() => useLocal('千问连接失败')); }
    return {
      accept(samples) {
        if (ending || done) return;
        if (fallback) { fallback.accept(samples); return; }
        if (!ready) {
          queued.push(samples); queuedSamples += samples.length;
          if (queuedSamples > 16000 * 8) useLocal('千问连接超时');
        } else if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 256000) {
          useLocal('千问网络中断'); fallback.accept(samples);
        } else transmit(samples);
      },
      end() {
        if (ending || done) return ended;
        ending = true;
        if (fallback) fallback.end().then(finish);
        else if (!ready || ws.readyState !== WebSocket.OPEN) useLocal('千问尚未就绪');
        else {
          ws.send(JSON.stringify({type:'finish'}));
          timer = setTimeout(() => useLocal('千问未返回最终结果'),10000);
        }
        return ended;
      },
    };
  }
  return { config, save, test, segment };
})();
