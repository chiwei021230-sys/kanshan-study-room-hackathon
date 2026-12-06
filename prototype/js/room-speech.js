/* 讨论室的本机语音识别。模型按需加载，每次切换记录状态都使用独立的识别器。 */
window.RoomMicrophone = (() => {
  const base = new URL('public/speech/', document.baseURI);
  const modelNames = Object.freeze({ sensevoice: 'SenseVoice Small', paraformer: 'Paraformer Small', whisper: 'Whisper Small', vosk: 'Vosk' });
  const isLocal = () => location.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  let modelPromise;
  async function loadModel() {
    if (!window.Vosk) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('vosk-0.0.8.js', base);
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('中文语音引擎加载失败')); };
        document.head.append(script);
      });
    }
    return new Promise((resolve, reject) => {
      const model = new Vosk.Model(new URL('model-cn-0.22.tar.gz', base).href, -1);
      let settled = false;
      const timer = setTimeout(fail, 90000);
      function fail() {
        if (settled) return;
        settled = true; clearTimeout(timer);
        // 加载未完成时引擎尚无可释放的模型，直接关掉此次加载的 Worker。
        model.worker?.terminate();
        reject(new Error('普通话模型加载失败，请检查本地服务后重新开麦'));
      }
      model.on('error', fail);
      model.on('load', msg => {
        if (!msg.result) return fail();
        if (!settled) { settled = true; clearTimeout(timer); resolve(model); }
      });
    });
  }
  function getModel() {
    if (!modelPromise) modelPromise = loadModel().catch(error => { modelPromise = null; throw error; });
    return modelPromise;
  }
  const clean = text => String(text || '').trim().replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, '');

  // 每个音频块有一个回复，最后的取尾句指令排在它们之后。闭麦时仍能取到尚未停顿的最后一句。
  function segment(model, rate, partial, final, failure, { enhance, glm, whisper }) {
    const recognizer = new model.KaldiRecognizer(rate);
    let waiting = 0, closing = false, done = false, lastPartial = '', timer;
    let resolveEnd;
    const pendingAudio = [];
    const draftParts = [];
    let utteranceLength = 0, quietLength = 0;
    let clips = [], length = 0, voicedSamples = 0, overLimit = false;
    let lastWrite = Promise.resolve();
    function audibleFrame(samples) {
      let energy = 0;
      for (const value of samples) energy += value * value;
      return energy > samples.length * 0.008 ** 2;
    }
    function remember(frame) {
      if (!frame || overLimit) return;
      if (whisper ? audibleFrame(frame) : frame.some(value => Math.abs(value) > 0.012)) voicedSamples += frame.length;
      if (!voicedSamples && clips.length >= 4) length -= clips.shift().length;
      length += frame.length;
      if (length > rate * (glm ? 120 : 30)) { clips = []; overLimit = true; }
      else clips.push(frame);
    }
    const withDrafts = text => clean([...draftParts, text].filter(Boolean).join(' '));
    function commit(lastText) {
      const text = whisper ? withDrafts(lastText) : lastText;
      // 普通话草稿可能识别不出外语。保留有持续声音的片段，让所选模型直接听原音。
      const audio = enhance && !overLimit && voicedSamples > 0 && (text || voicedSamples >= rate * 0.2) ? clips : null;
      if (text || audio) lastWrite = Promise.resolve(final(text, audio));
      clips = []; length = 0; voicedSamples = 0; overLimit = false;
      draftParts.length = 0;
    }
    function requestFinal() {
      waiting++;
      // 空标记对应主动取尾句的回复，普通音频块的回复仍和原采样一一对应。
      if (enhance) pendingAudio.push(null);
      recognizer.retrieveFinalResult();
      utteranceLength = 0; quietLength = 0;
    }
    function checkWhisperPause(samples) {
      const audible = audibleFrame(samples);
      if (!utteranceLength && !audible) return;
      utteranceLength += samples.length;
      quietLength = audible ? 0 : quietLength + samples.length;
      // 给外语保留短停顿前后的上下文，并让连续发言留在模型的 30 秒输入上限以内。
      if (quietLength >= rate * 0.9 || utteranceLength >= rate * 28) requestFinal();
    }
    const ended = new Promise(resolve => { resolveEnd = resolve; });
    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      recognizer.remove();
      lastWrite.then(resolveEnd, resolveEnd);
    }
    function receive(message) {
      if (done) return;
      waiting--;
      const frame = enhance && pendingAudio.shift();
      if (frame) remember(frame);
      if (message.event === 'partialresult') {
        const next = clean(message.result.partial);
        if (next !== lastPartial) { lastPartial = next; partial(whisper ? withDrafts(next) : next); }
      } else {
        const text = clean(message.result.text);
        lastPartial = '';
        if (whisper && frame) {
          // 普通话引擎在外语中间断句时，暂存它的草稿，等真实停顿再送整段原音。
          if (text) draftParts.push(text);
          partial(withDrafts(''));
        } else {
          partial('');
          commit(text);
        }
      }
      if (closing && waiting === 0) finish();
    }
    recognizer.on('partialresult', receive);
    recognizer.on('result', receive);
    recognizer.on('error', () => { finish(); failure(new Error('语音识别中断，请重新开麦')); });
    return {
      accept(samples) {
        if (closing || done) return;
        waiting++;
        if (enhance) pendingAudio.push(samples);
        recognizer.acceptWaveformFloat(samples, rate);
        if (whisper) checkWhisperPause(samples);
      },
      end() {
        if (!closing && !done) {
          closing = true;
          requestFinal();
          timer = setTimeout(() => { commit(lastPartial); finish(); }, 6000);
        }
        return ended;
      },
    };
  }

  return class RoomMicrophone {
    static modelNames = modelNames;
    static localModel(mode) {
      // 旧设置的 local 和千问的本机回退都沿用 SenseVoice。
      return Object.hasOwn(modelNames, mode) ? mode : 'sensevoice';
    }
    static async health() {
      if (!isLocal()) return null;
      try {
        const response = await fetch('/api/health', { mode: 'same-origin', signal: AbortSignal.timeout(3000) });
        return response.ok ? await response.json() : null;
      } catch { return null; }
    }
    static availableModels(health) {
      return health?.localSpeechModels ?? (health?.localSpeech ? ['sensevoice'] : []);
    }
    constructor({ onState, onPartial, onFinal, onError, onEngine, onDraft }) {
      Object.assign(this, { onState, onPartial, onFinal, onError, onEngine, onDraft });
      this.target = null;
      this.closingSegments = new Set();
      this.writes = Promise.resolve();
      this.pendingWrites = 0;
      this.closed = false;
    }
    async start() {
      try {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!navigator.mediaDevices?.getUserMedia || !Context || !window.AudioWorkletNode) throw new Error('请用本机 localhost 或 HTTPS 打开讨论室并允许麦克风');
        this.context = new Context({ sampleRate: 16000 });
        const resumed = this.context.resume();
        resumed.catch(() => {});
        this.onState('正在请求麦克风权限…');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
        if (this.closed) { stream.getTracks().forEach(track => track.stop()); return; }
        this.stream = stream;
        stream.getAudioTracks()[0].onended = () => this.fail(new Error('麦克风已断开，请重新开麦'));
        this.onState('正在加载本机普通话模型…');
        const [model, health] = await Promise.all([getModel(), RoomMicrophone.health(), this.context.audioWorklet.addModule(new URL('pcm.js', base)), resumed]);
        this.localModels = this.context.sampleRate === 16000 ? RoomMicrophone.availableModels(health) : [];
        this.cloudAvailable = isLocal() && this.context.sampleRate === 16000;
        this.serverCloudKey = health?.qwenSpeech;
        if (this.closed) return;
        this.model = model;
        this.source = this.context.createMediaStreamSource(stream);
        this.node = new AudioWorkletNode(this.context, 'kanshan-pcm', { numberOfOutputs: 1 });
        this.silent = this.context.createGain();
        this.silent.gain.value = 0;
        this.openSegment();
        this.node.port.onmessage = ({data}) => {
          if (this.closed || !this.current) return;
          const skip = Math.max(0, Math.ceil((this.cut - data.at) * this.context.sampleRate));
          if (skip < data.samples.length) this.current.accept(data.samples.subarray(skip));
        };
        this.source.connect(this.node).connect(this.silent).connect(this.context.destination);
        this.onState('正在聆听');
      } catch (error) { this.fail(error); }
    }
    fail(error) {
      if (this.closed) return;
      this.close();
      const labels = { NotAllowedError: '麦克风权限未开启，请在浏览器允许后重新开麦', NotFoundError: '未找到麦克风，请连接设备后重新开麦', NotReadableError: '麦克风暂不可用，请检查设备后重新开麦' };
      this.onError(labels[error.name] || error.message || '语音识别启动失败');
    }
    writeSentence(draft, clips, target, modelId, glmKey) {
      // 慢机器优先保留原字幕，限制等待复听的音频量。
      if (this.pendingWrites >= 3) clips = null;
      this.pendingWrites++;
      this.writes = this.writes.then(async () => {
        let text = draft, source = 'vosk';
        if (clips?.length) {
          try {
            const pcm = new Int16Array(clips.reduce((sum, clip) => sum + clip.length, 0));
            let pos = 0;
            for (const clip of clips) {
              for (const value of clip) pcm[pos++] = Math.max(-32768, Math.min(32767, Math.round(value * 32768)));
            }
            if (glmKey) {
              text = await GlmSpeech.finalize(glmKey, pcm);
              source = 'glm';
            } else {
              const response = await fetch('/api/speech/local?model=' + encodeURIComponent(modelId), { method: 'POST', mode: 'same-origin', redirect: 'error',
                headers: { 'Content-Type': 'application/octet-stream' }, body: pcm.buffer, signal: AbortSignal.timeout(modelId === 'whisper' ? 45000 : 10000) });
              if (response.ok) {
                const result = await response.json();
                if (result.ok && (result.model ?? 'sensevoice') === modelId && typeof result.text === 'string' && result.text.trim()) {
                  text = result.text.trim();
                  source = modelId;
                }
              }
            }
          } catch { /* 复听失败时沿用本机实时字幕。 */ }
        }
        if (text) this.onFinal(text, target, source);
      }).finally(() => { this.pendingWrites--; });
      return this.writes;
    }
    openSegment() {
      const target = this.target;
      this.cut = this.context.currentTime;
      let current;
      const partial = text => { if (this.current === current && !this.closed) this.onPartial(text); };
      const cfg = QwenSpeech.config();
      const selected = RoomMicrophone.localModel(cfg.mode);
      const enhance = this.localModels.includes(selected);
      const glmKey = target && cfg.mode === 'glm' && this.cloudAvailable ? GlmSpeech.keyFor(Study.S.aiConfig) : '';
      const local = () => segment(this.model, this.context.sampleRate, partial,
        (text, clips) => {
          if (glmKey && text && this.current === current && !this.closed) this.onDraft?.(text);
          return this.writeSentence(text, clips, target, selected, glmKey);
        }, error => this.fail(error), { enhance: enhance || Boolean(glmKey), glm: Boolean(glmKey), whisper: enhance && selected === 'whisper' });
      if (target && cfg.mode === 'qwen' && this.cloudAvailable && (cfg.key || this.serverCloudKey)) {
        this.onEngine?.('正在连接千问');
        current = QwenSpeech.segment(cfg, local, partial, text => this.onFinal(text, target, 'qwen'), label => {
          if (this.current === current && !this.closed) this.onEngine?.(label);
        });
      } else {
        const label = enhance ? modelNames[selected] + ' 复听' : 'Vosk 实时转写';
        let activeLabel = label;
        if (cfg.mode === 'qwen') activeLabel = '千问未就绪 · ' + label;
        if (cfg.mode === 'glm') activeLabel = glmKey ? '本机字幕 · GLM 定稿' : 'GLM 未就绪 · ' + label;
        this.onEngine?.(target ? activeLabel : '');
        current = local();
      }
      this.current = current;
    }
    retire() {
      if (!this.current) return;
      const previous = this.current;
      this.current = null;
      const completion = previous.end();
      this.closingSegments.add(completion);
      completion.then(() => this.closingSegments.delete(completion));
    }
    setTarget(target) {
      if (this.target !== target && !this.closed) {
        this.retire();
        this.target = target;
        this.onPartial('');
        if (this.model) this.openSegment();
      }
      return Promise.all([...this.closingSegments]);
    }
    close() {
      if (!this.closed) {
        this.closed = true;
        if (this.node) { this.node.port.onmessage = null; this.node.disconnect(); }
        this.source?.disconnect();
        this.silent?.disconnect();
        this.stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
        this.context?.close().catch(() => {});
        this.retire();
      }
      return Promise.all([...this.closingSegments]);
    }
  };
})();
