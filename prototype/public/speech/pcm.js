/* 按采样时钟标记音频，记录开始前的样本由主线程截掉。 */
class KanshanPCM extends AudioWorkletProcessor {
  constructor() { super(); this.samples = new Float32Array(1024); this.used = 0; }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    let pos = 0;
    while (pos < channel.length) {
      if (!this.used) this.at = (currentFrame + pos) / sampleRate;
      const count = Math.min(channel.length - pos, this.samples.length - this.used);
      this.samples.set(channel.subarray(pos, pos + count), this.used);
      pos += count; this.used += count;
      if (this.used === this.samples.length) {
        this.port.postMessage({ at: this.at, samples: this.samples }, [this.samples.buffer]);
        this.samples = new Float32Array(1024); this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor('kanshan-pcm', KanshanPCM);
