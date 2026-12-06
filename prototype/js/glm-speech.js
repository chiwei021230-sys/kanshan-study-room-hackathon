/* 浏览器只把本轮记录的短句发给已经配置的并行智算云。 */
window.GlmSpeech = (() => {
  const base = 'https://llmapi.paratera.com/v1';
  function keyFor(config) {
    const personalKey = window.SessionKeys?.get('glm');
    if (personalKey) return personalKey;
    const configuredBase = String(config?.baseUrl || '').replace(/\/+$/, '');
    if ((config?.provider === 'paratera' && (!configuredBase || configuredBase === base))
        || (config?.provider === 'openai' && configuredBase === base)) return config.apiKey?.trim() || '';
    return '';
  }
  function wave(samples) {
    const size = samples.length * 2, buffer = new ArrayBuffer(44 + size), view = new DataView(buffer);
    function label(offset, value) {
      for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    }
    label(0, 'RIFF'); view.setUint32(4, 36 + size, true); label(8, 'WAVE'); label(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    label(36, 'data'); view.setUint32(40, size, true);
    for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
    return new Blob([buffer], { type: 'audio/wav' });
  }
  async function transcribe(key, audio) {
    if (!key) throw Error('请在设置中保存 GLM 语音密钥或并行智算云纪要密钥');
    const body = new FormData();
    body.append('model', 'GLM-ASR-2512');
    body.append('file', audio, 'speech.wav');
    const response = await fetch(base + '/audio/transcriptions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key }, body,
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error('并行智算云返回 HTTP ' + response.status);
    const data = await response.json();
    if (typeof data.text !== 'string' || !data.text.trim()) throw Error('语音接口没有返回转写文本');
    return data.text.trim();
  }
  async function finalize(key, pcm) {
    const lines = [];
    // 超过接口的时长上限时，在靠近片尾的较安静处切开。
    for (let from = 0, to; from < pcm.length; from = to) {
      to = Math.min(pcm.length, from + 29 * 16000);
      if (to < pcm.length) {
        let best = Infinity;
        for (let end = to - 16000; end <= from + 29 * 16000; end += 160) {
          let energy = 0;
          for (let i = end - 160; i < end; i++) energy += Math.abs(pcm[i]);
          if (energy < best) { to = end; best = energy; }
        }
      }
      lines.push(await transcribe(key, wave(pcm.subarray(from, to))));
    }
    return lines.join(' ').replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '');
  }
  return { keyFor, transcribe, finalize };
})();
