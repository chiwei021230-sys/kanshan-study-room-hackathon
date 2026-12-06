'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const vm = require('node:vm');
const { once } = require('node:events');
const { WebSocket, WebSocketServer } = require('ws');
const { attachQwen } = require('../qwen-speech.cjs');

test('千问实时链路使用独立密钥，返回增量字幕，停止后只收尾句', async t => {
  const upstream = new WebSocketServer({port:0, host:'127.0.0.1'});
  await once(upstream,'listening');
  const service = http.createServer();
  const seen = [], packets = [];
  upstream.on('connection', socket => socket.on('message', bytes => {
    const msg = JSON.parse(bytes); seen.push(msg.type);
    const send = value => socket.send(JSON.stringify(value));
    if (msg.type === 'session.update') {
      assert.equal(msg.session.sample_rate,16000);
      send({type:'session.updated'});
    } else if (msg.type === 'input_audio_buffer.append') {
      packets.push(Buffer.from(msg.audio,'base64'));
      send({type:'conversation.item.input_audio_transcription.text',text:'学习',stash:'率'});
    } else if (msg.type === 'session.finish') {
      const result = {type:'conversation.item.input_audio_transcription.completed',item_id:'a1',transcript:'学习率。'};
      send(result); send(result); send({type:'session.finished'});
    }
  }));
  attachQwen(service,(url,options) => {
    assert.equal(url,'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime');
    assert.equal(options.headers.Authorization,'Bearer test-voice-key');
    return new WebSocket('ws://127.0.0.1:'+upstream.address().port);
  });
  service.listen(0,'127.0.0.1'); await once(service,'listening');
  t.after(()=>{ for(const s of upstream.clients)s.terminate(); upstream.close(); service.close(); });
  const origin='http://127.0.0.1:'+service.address().port;
  const scope={window:{},location:{href:origin},URL,Int16Array,queueMicrotask,setTimeout,clearTimeout,
    WebSocket:class extends WebSocket { constructor(url){super(url,{origin});} }};
  vm.runInNewContext(fs.readFileSync(require.resolve('../prototype/js/qwen-speech.js'),'utf8'),scope);
  let notify;
  const partial=new Promise(resolve=>{notify=resolve;});
  const results=[];
  const segment=scope.window.QwenSpeech.segment({key:'test-voice-key'},()=>{throw Error('意外进入本机识别')}, text=>{if(text)notify(text);},text=>results.push(text),()=>{});
  segment.accept(new Float32Array([0.5,-1]));
  assert.equal(await partial,'学习率');
  const end=segment.end();segment.accept(new Float32Array([0.8]));await end;
  assert.deepEqual(results,['学习率。']);assert.deepEqual(seen,['session.update','input_audio_buffer.append','session.finish']);
  assert.equal(packets[0].readInt16LE(0),16384);assert.equal(packets[0].readInt16LE(2),-32768);
});
