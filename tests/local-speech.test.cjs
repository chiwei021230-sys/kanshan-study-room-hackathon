'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const speech = require('../local-speech.cjs');

function browser(mode, draft, reply, earlyEndpoints = false) {
  const calls = [], lines = [];
  const origin = 'http://127.0.0.1:5179/';
  const context = {
    document: { baseURI: origin }, location: new URL(origin), URL, AbortSignal, setTimeout, clearTimeout,
    QwenSpeech: { config: () => ({ mode, key: '已配置的云端密钥' }) },
    async fetch(url, options) { calls.push([url, options.body.byteLength]); return reply; },
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../prototype/js/room-speech.js'), 'utf8'), context);
  class Recognizer {
    handlers = {};
    on(name, callback) { this.handlers[name] = callback; }
    acceptWaveformFloat(samples) {
      if (earlyEndpoints && samples[0]) queueMicrotask(() => this.handlers.result({ event: 'result', result: { text: draft } }));
      else queueMicrotask(() => this.handlers.partialresult({ event: 'partialresult', result: { partial: draft } }));
    }
    retrieveFinalResult() {
      queueMicrotask(() => this.handlers.result({ event: 'result', result: { text: draft } }));
    }
    remove() {}
  }
  const mic = new context.RoomMicrophone({ onPartial() {}, onFinal: (...line) => lines.push(line) });
  mic.context = { currentTime: 0, sampleRate: 16000 };
  mic.model = { KaldiRecognizer: Recognizer };
  mic.localModels = ['sensevoice', 'paraformer', 'whisper'];
  mic.cloudAvailable = true;
  return { mic, calls, lines, RoomMicrophone: context.RoomMicrophone };
}

test('切换记录时，普通话草稿为空的有声尾句仍交给选定模型并归入原记录', async () => {
  const { mic, calls, lines } = browser('whisper', '', { ok: true, json: async () => ({ ok: true, model: 'whisper', text: 'Good morning.' }) });
  const record = {};
  await mic.setTarget(record);
  mic.current.accept(new Float32Array(4800).fill(0.1));
  await mic.setTarget(null);
  assert.deepEqual(calls, [['/api/speech/local?model=whisper', 9600]]);
  assert.deepEqual(lines, [['Good morning.', record, 'whisper']]);
  mic.current.accept(new Float32Array(4800));
  await mic.current.end();
  assert.equal(calls.length, 1);
});

test('选中模型繁忙时保留 Vosk 草稿，浏览器模式和缺少权重时直接使用草稿', async () => {
  for (const mode of ['paraformer', 'vosk', 'whisper']) {
    const { mic, calls, lines } = browser(mode, '讨论', { ok: false });
    if (mode === 'whisper') mic.localModels = [];
    const record = {};
    await mic.setTarget(record);
    mic.current.accept(new Float32Array(4800).fill(0.1));
    await mic.current.end();
    assert.deepEqual(calls, mode === 'paraformer' ? [['/api/speech/local?model=paraformer', 9600]] : []);
    assert.deepEqual(lines, [['讨论', record, 'vosk']]);
  }
});

test('Whisper 按声音停顿分句，普通话识别器的提前断句不会拆开外语录音', async () => {
  const { mic, calls } = browser('whisper', '', { ok: false }, true);
  await mic.setTarget({});
  const voice = new Float32Array(3200).fill(0.1);
  mic.current.accept(voice);
  mic.current.accept(voice);
  mic.current.accept(new Float32Array(16000));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [['/api/speech/local?model=whisper', 44800]]);
  await mic.current.end();
  assert.equal(calls.length, 1);
});

test('Whisper 将无停顿的长发言连续切片，所有样本只发送一次', async () => {
  const { mic, calls } = browser('whisper', '', { ok: false }, true);
  await mic.setTarget({});
  const voice = new Float32Array(1600).fill(0.1);
  for (let i = 0; i < 310; i++) mic.current.accept(voice);
  await mic.current.end();
  assert.deepEqual(calls.map(([, size]) => size), [28 * 32000, 3 * 32000]);
});

test('Whisper 在轻微杂音和长静默之后仍保留第一句话', async () => {
  const { mic, calls, lines } = browser('whisper', '', { ok: true, json: async () => ({ ok: true, model: 'whisper', text: '开始讨论' }) });
  const target = {};
  await mic.setTarget(target);
  const impulse = new Float32Array(1600);
  impulse[700] = 0.03;
  mic.current.accept(impulse);
  for (let i = 0; i < 310; i++) mic.current.accept(new Float32Array(1600));
  mic.current.accept(new Float32Array(6400).fill(0.1));
  await mic.current.end();
  assert.equal(calls.length, 1);
  assert.deepEqual(lines, [['开始讨论', target, 'whisper']]);
});

test('旧版本本机设置和健康检查沿用 SenseVoice', () => {
  const { RoomMicrophone } = browser('local', '', null);
  assert.equal(RoomMicrophone.localModel('local'), 'sensevoice');
  assert.equal(RoomMicrophone.localModel(undefined), 'sensevoice');
  assert.equal(RoomMicrophone.localModel('qwen'), 'sensevoice');
  assert.deepEqual(Array.from(RoomMicrophone.availableModels({ localSpeech: true })), ['sensevoice']);
  assert.deepEqual(Array.from(RoomMicrophone.availableModels({ localSpeechModels: ['whisper'] })), ['whisper']);
});

test('本机转写接口只接受已登记的模型和同源请求', async () => {
  const req = {
    headers: { host: '127.0.0.1:5179', origin: 'http://127.0.0.1:5179' },
    socket: { remoteAddress: '127.0.0.1' }, url: '/api/speech/local?model=unknown',
  };
  const status = (_res, code) => code;
  assert.equal(await speech.handle(req, null, status), 400);
  req.headers.origin = 'http://localhost:5180';
  assert.equal(await speech.handle(req, null, status), 403);
});
