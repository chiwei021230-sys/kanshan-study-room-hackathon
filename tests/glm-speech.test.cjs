'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function discussion(reply) {
  const calls = [], subtitles = [], drafts = [], lines = [];
  const config = { provider: 'paratera', apiKey: 'test-only', model: 'DeepSeek-V4.1-Flash-1017' };
  const url = new URL('http://127.0.0.1:5179/');
  const scope = {
    document: { baseURI: url }, location: url, URL, Blob, FormData, AbortSignal, setTimeout, clearTimeout,
    QwenSpeech: { config: () => ({ mode: 'glm' }) }, Study: { S: { aiConfig: config } },
    async fetch(url, options) { calls.push({ url, options }); return reply(); },
  };
  scope.window = scope;
  vm.createContext(scope);
  for (const file of ['glm-speech', 'room-speech']) {
    vm.runInContext(readFileSync(require.resolve('../prototype/js/' + file + '.js'), 'utf8'), scope);
  }
  class Recognizer {
    handlers = {};
    on(name, fn) { this.handlers[name] = fn; }
    acceptWaveformFloat() {
      queueMicrotask(() => this.handlers.partialresult({ event: 'partialresult', result: { partial: '本机草稿' } }));
    }
    retrieveFinalResult() {
      queueMicrotask(() => this.handlers.result({ event: 'result', result: { text: '本机草稿' } }));
    }
    remove() {}
  }
  const mic = new scope.RoomMicrophone({ onPartial: text => subtitles.push(text),
    onDraft: text => drafts.push(text), onFinal: (...line) => lines.push(line) });
  mic.context = { sampleRate: 16000, currentTime: 0 }; mic.cloudAvailable = true; mic.localModels = [];
  mic.model = { KaldiRecognizer: Recognizer };
  mic.openSegment();
  return { mic, calls, subtitles, drafts, lines, engine: scope.GlmSpeech, config };
}

test('只提交记录中的原声音频，等尾句定稿再结束，纪要模型配置保持原值', async () => {
  let deliver;
  const response = new Promise(resolve => { deliver = resolve; });
  const { mic, calls, subtitles, lines, config } = discussion(() => response);
  const owner = {};
  mic.current.accept(new Float32Array(4096).fill(0.7));
  await mic.setTarget(owner);
  assert.equal(calls.length, 0);
  mic.current.accept(new Float32Array(4096).fill(0.1));
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(subtitles.includes('本机草稿'));
  assert.equal(calls.length, 0);
  const stopped = mic.setTarget(null);
  await new Promise(resolve => setImmediate(resolve));
  const [{ url, options }] = calls;
  assert.equal(url, 'https://llmapi.paratera.com/v1/audio/transcriptions');
  assert.equal(options.body.get('model'), 'GLM-ASR-2512');
  const file = options.body.get('file');
  assert.equal(file.type, 'audio/wav');
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(24), 16000);
  assert.equal(bytes.readUInt32LE(40), 8192);
  assert.equal(bytes.readInt16LE(44), 3277);
  assert.equal(lines.filter(([, target]) => target).length, 0);
  deliver({ ok: true, json: async () => ({ text: '讨论定稿' }) });
  await stopped;
  mic.current.accept(new Float32Array(4096).fill(0.9));
  await mic.current.end();
  assert.equal(calls.length, 1);
  assert.deepEqual(lines.filter(([, target]) => target), [['讨论定稿', owner, 'glm']]);
  assert.equal(config.model, 'DeepSeek-V4.1-Flash-1017');
});

test('停顿时先展示草稿，云端失败时保留同一条本机发言', async () => {
  const { mic, lines, drafts } = discussion(() => ({ ok: false, status: 503 }));
  const owner = {};
  await mic.setTarget(owner);
  mic.current.accept(new Float32Array(4096).fill(0.1));
  await new Promise(resolve => setImmediate(resolve));
  await mic.current.end();
  assert.ok(drafts.includes('本机草稿'));
  assert.deepEqual(lines.filter(([, target]) => target), [['本机草稿', owner, 'vosk']]);
});

test('长发言按时长分片，其他服务商的密钥不能用于语音调用', async () => {
  const { engine, calls } = discussion(() => ({ ok: true, json: async () => ({ text: '定稿' }) }));
  assert.equal(engine.keyFor({provider:'openai',baseUrl:'https://other.example/v1',apiKey:'other'}),'');
  assert.equal(engine.keyFor({provider:'paratera',baseUrl:'https://other.example/v1',apiKey:'other'}),'');
  assert.equal(await engine.finalize('test-only',new Int16Array(32 * 16000)), '定稿定稿');
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({options}) => options.body.get('file').size <= 44 + 30 * 32000));
});

