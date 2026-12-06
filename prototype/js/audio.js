/* 环境音管理器（PRD 3.2）
 * 音乐与白噪音为“占位音源”：浏览器实时合成，素材包未提供音频，正式曲目到位后替换 load 部分即可。
 * 音乐、白噪音、提醒音量分别控制；全部静音只关环境音，不影响提醒提示音的开关逻辑。 */
window.Audio2 = (function () {
  let ctx, master, musicBus, noiseBus, remindBus;
  const noiseGain = {}, started = { music: null };
  let musicTimer = null;

  function ensure() {
    if (!ctx) build();
    if (ctx.state === 'suspended') ctx.resume();
  }
  function buf(kind) {
    const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = 0.997 * b0 + w * 0.0296; b1 = 0.985 * b1 + w * 0.0325; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.05) * 1.6; }
      else d[i] = w;
    }
    return b;
  }
  function loop(kind, out) { const s = ctx.createBufferSource(); s.buffer = buf(kind); s.loop = true; s.connect(out); s.start(); }
  function filt(type, f, out, q) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; x.connect(out); return x; }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(master);
    noiseBus = ctx.createGain(); noiseBus.connect(master);
    remindBus = ctx.createGain(); remindBus.connect(ctx.destination);
    ['rain', 'fire', 'wind'].forEach((k) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(noiseBus); noiseGain[k] = g; });
    // 雨声
    loop('white', filt('lowpass', 7000, filt('highpass', 900, noiseGain.rain)));
    { const g = ctx.createGain(); g.gain.value = 0.5; g.connect(noiseGain.rain); loop('pink', filt('lowpass', 500, g)); }
    // 炉火：低沉底噪 + 噼啪
    { const g = ctx.createGain(); g.gain.value = 0.7; g.connect(noiseGain.fire); loop('brown', filt('lowpass', 320, g));
      const crack = () => {
        if (noiseGain.fire.gain.value > 0.01) {
          const n = Math.floor(ctx.sampleRate * 0.02), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
          for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
          const s = ctx.createBufferSource(); s.buffer = b; const cg = ctx.createGain(); cg.gain.value = 0.2 + Math.random() * 0.6;
          s.connect(filt('highpass', 1500 + Math.random() * 2500, cg)); cg.connect(noiseGain.fire); s.start();
        }
        setTimeout(crack, 70 + Math.random() * 420);
      }; crack(); }
    // 风雪
    { const bp = filt('bandpass', 420, noiseGain.wind, 0.8); const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = 0.07; og.gain.value = 260; o.connect(og); og.connect(bp.frequency); o.start(); loop('brown', bp); }
  }

  /* ---------- 占位音乐 ---------- */
  const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function tone(f, t, dur, type, vol, out) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function playMusic(id) {
    clearInterval(musicTimer); musicTimer = null; started.music = id;
    if (!id || id === 'off') return;
    const lp = filt('lowpass', id === 'lofi' ? 1600 : 3200, musicBus);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.32; const fb = ctx.createGain(); fb.gain.value = 0.28;
    lp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(musicBus);
    const prog = [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]]; // Fmaj7 Em7 Dm7 Cmaj7
    let bar = 0;
    const beat = id === 'lofi' ? 0.8 : 0.6;
    const tick = () => {
      if (started.music !== id) return;
      const t = ctx.currentTime + 0.05, ch = prog[bar % 4];
      if (id === 'lofi') {
        ch.forEach((m) => tone(NOTE(m - 12), t, beat * 4, 'triangle', 0.05, lp));
        tone(NOTE(ch[0] - 24), t, beat * 1.8, 'sine', 0.12, lp);
        [0, 2].forEach((b) => tone(55, t + b * beat, 0.25, 'sine', 0.18, musicBus));
        for (let i = 0; i < 3; i++) tone(NOTE(ch[(i + bar) % 4] + 12), t + (i + 0.5) * beat * 1.2, 0.7, 'sine', 0.035, lp);
      } else {
        for (let i = 0; i < 8; i++) tone(NOTE(ch[i % 4] + (i > 3 ? 12 : 0)), t + i * beat * 0.5, 1.8, 'sine', 0.06, lp);
      }
      bar++;
    };
    tick(); musicTimer = setInterval(tick, beat * 4 * 1000);
  }

  function apply(snd) {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(snd.mute ? 0 : 1, t, 0.15);
    musicBus.gain.setTargetAtTime(snd.musicVol * 0.9, t, 0.2);
    Object.keys(noiseGain).forEach((k) => noiseGain[k].gain.setTargetAtTime((snd.noise[k] || 0) * 0.7, t, 0.3));
    remindBus.gain.value = snd.remindVol;
    if (started.music !== snd.music) playMusic(snd.music);
  }

  function chime() {
    if (!ctx) return; const t = ctx.currentTime;
    [784, 988].forEach((f, i) => tone(f, t + i * 0.16, 0.9, 'triangle', 0.18, remindBus));
  }

  return { ensure, apply, chime, get ready() { return !!ctx; } };
})();
