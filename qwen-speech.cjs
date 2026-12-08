/* 千问实时语音代理：连接讨论桌与百炼，转发音频并返回增量字幕。
 * 仅接受同源本机连接，负责会话初始化、停止收尾和连接清理。
 */
const { WebSocket, WebSocketServer } = require('ws');
const { randomUUID } = require('node:crypto');
const endpoints = {
  beijing: 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime',
  singapore: 'wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime',
};
const model = 'qwen3-asr-flash-realtime';
function attachQwen(server, connect = (url, options) => new WebSocket(url, options)) {
  const hub = new WebSocketServer({ noServer: true, maxPayload: 65536, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const host = req.headers.host || '';
    if (req.url !== '/api/speech/qwen' || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
        || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        || req.headers.origin !== 'http://' + host || hub.clients.size >= 8) return socket.destroy();
    hub.handleUpgrade(req, socket, head, client => hub.emit('connection', client));
  });
  hub.on('connection', client => {
    let upstream, ready = false, finishing = false, closed = false;
    const send = (type, fields = {}) => {
      if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({type, ...fields}));
    };
    const push = (type, fields = {}) => upstream.send(JSON.stringify({event_id:randomUUID(), type, ...fields}));
    function close(reason) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      if (reason) send('error', {reason});
      if (upstream && upstream.readyState !== WebSocket.CLOSED) upstream.terminate();
      client.close();
    }
    let timer = setTimeout(() => close('千问连接超时'), 12000);
    client.on('close', () => close());
    client.on('error', () => close());
    client.on('message', (data, binary) => {
      if (closed || finishing) return;
      if (binary) {
        if (!ready || upstream.readyState !== WebSocket.OPEN || data.length % 2 || upstream.bufferedAmount > 262144) return close('千问音频传输中断');
        push('input_audio_buffer.append', {audio:data.toString('base64')});
        return;
      }
      let event;
      try { event = JSON.parse(data); } catch { return close('转写请求格式错误'); }
      if (event?.type === 'finish' && ready) {
        finishing = true;
        push('session.finish');
        timer = setTimeout(() => close('千问尾句返回超时'), 9000);
        return;
      }
      if (event?.type !== 'start' || upstream) return close('转写会话状态错误');
      const userKey = typeof event.key === 'string' ? event.key.trim() : '';
      const key = userKey || process.env.DASHSCOPE_API_KEY || '';
      const region = (userKey ? event.region : process.env.QWEN_ASR_REGION) || 'beijing';
      if (!key) return close('尚未配置百炼语音 Key');
      if (!Object.hasOwn(endpoints,region) || !/^[!-~]{1,512}$/.test(key)) return close('请核对百炼语音 Key 和地域');
      upstream = connect(endpoints[region] + '?model=' + model, {headers:{Authorization:'Bearer ' + key}, handshakeTimeout:8000, followRedirects:false, maxPayload:1048576});
      upstream.on('unexpected-response', (_, res) => { res.resume(); close('百炼握手返回 HTTP ' + res.statusCode + '，请核对地域与模型权限'); });
      upstream.on('error', () => close('无法连接百炼语音服务'));
      upstream.on('close', () => close('百炼语音连接已断开'));
      upstream.on('open', () => push('session.update', {session:{modalities:['text'],input_audio_format:'pcm',sample_rate:16000,
        input_audio_transcription:{language:'zh'},turn_detection:{type:'server_vad',silence_duration_ms:600,threshold:0.2}}}));
      upstream.on('message', raw => {
        let msg;
        try { msg = JSON.parse(raw); } catch { return close('百炼语音响应格式错误'); }
        if (closed) return;
        switch (msg.type) {
          case 'session.updated': clearTimeout(timer); ready = true; send('ready'); break;
          case 'conversation.item.input_audio_transcription.text': send('partial',{text:(msg.text || '') + (msg.stash || '')}); break;
          case 'conversation.item.input_audio_transcription.completed': send('final',{id:msg.item_id,text:msg.transcript}); break;
          case 'session.finished': send('done'); close(); break;
          case 'conversation.item.input_audio_transcription.failed':
          case 'error': close('百炼语音识别失败，请检查模型权限和额度'); break;
        }
      });
    });
  });
}
module.exports = { attachQwen };
