/* 本机语音识别服务：读取模型清单，串行执行语音片段识别。
 * 音频仅在本机服务内存中处理，用于基础字幕后的第二遍识别。
 */
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('./local-speech-models.json');
const install = path.join(__dirname, '.local-asr');
const engine = path.join(install, 'node_modules', 'sherpa-onnx-node');
const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);
const modelFiles = Object.fromEntries(Object.entries(catalog).map(([id, entry]) => {
  const files = Object.entries(entry.files).map(([role, file]) => [role, path.join(install, entry.directory, file.name)]);
  return [id, Object.fromEntries(files)];
}));
let recognizer, activeModel, queue = Promise.resolve(), pending = 0;

function availableModels() {
  if (!fs.existsSync(engine)) return [];
  return Object.keys(modelFiles).filter(id => Object.values(modelFiles[id]).every(file => fs.existsSync(file)));
}

function config(id) {
  const { tokens, model, encoder, decoder } = modelFiles[id];
  const modelConfig = { tokens, numThreads: 2, provider: 'cpu' };
  if (id === 'sensevoice') modelConfig.senseVoice = { model, language: 'auto', useInverseTextNormalization: 1 };
  if (id === 'paraformer') modelConfig.paraformer = { model };
  if (id === 'whisper') modelConfig.whisper = { encoder, decoder, task: 'transcribe' };
  return { featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig };
}

async function decode(bytes, id) {
  // 请求串行执行。切换模型时只保留当前识别器，避免三个模型长期占用内存。
  if (activeModel !== id) {
    const { OfflineRecognizer } = require(engine);
    recognizer = await OfflineRecognizer.createAsync(config(id));
    activeModel = id;
  }
  const samples = new Float32Array(bytes.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = bytes.readInt16LE(i * 2) / 32768;
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate: 16000 });
  return (await recognizer.decodeAsync(stream)).text.trim();
}

async function handle(req, res, json) {
  const origin = 'http://' + req.headers.host;
  if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      || !loopback.has(new URL(origin).hostname) || req.headers.origin !== origin) return json(res,403,{ok:false});
  const id = new URL(req.url, origin).searchParams.get('model') ?? 'sensevoice';
  if (!Object.hasOwn(modelFiles, id)) return json(res,400,{ok:false,reason:'未知的本机语音模型'});
  if (!availableModels().includes(id)) return json(res,503,{ok:false,reason:'本机语音模型或推理依赖尚未安装'});
  if (req.headers['content-type'] !== 'application/octet-stream') return json(res,415,{ok:false});
  if (pending >= 4) return json(res,429,{ok:false});
  pending++;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16000 * 2 * 30) return json(res,413,{ok:false});
      chunks.push(chunk);
    }
    if (!size || size % 2) return json(res,400,{ok:false});
    const result = queue.then(() => decode(Buffer.concat(chunks), id));
    queue = result.catch(() => {});
    return json(res,200,{ok:true,model:id,text:await result});
  } catch { return json(res,503,{ok:false}); }
  finally { pending--; }
}
module.exports = { availableModels, handle };
