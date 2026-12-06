/* 本机摄像头与视觉推理引擎（硬件层）
 * - 负责 getUserMedia 权限与视频流、离屏画布亮度采样、MediaPipe PoseLandmarker / 按需杯瓶检测 Worker 调度
 * - 不包含坐姿/学习区域业务规则或界面状态
 */
window.CameraVision = (function () {
  let stream = null;
  let engine = null;
  let starting = false;
  let frameBusy = false;
  let timer = null;
  let runToken = 0;
  let clockStart = 0;
  let lastVideoTime = -1;
  let intervalMs = 350;
  let cupEnabled = false;
  let cupDisabledByError = false;

  let phase = 'idle'; // idle | starting | running | error
  let errorText = '';

  let previewEl = null;
  let onFrameCb = null;
  let onPhaseCb = null;

  const hiddenVideo = document.createElement('video');
  hiddenVideo.muted = true;
  hiddenVideo.playsInline = true;
  hiddenVideo.setAttribute('aria-hidden', 'true');
  Object.assign(hiddenVideo.style, {
    position: 'fixed',
    left: '-9999px',
    top: '-9999px',
    width: '2px',
    height: '2px',
    opacity: '0',
    pointerEvents: 'none',
  });

  const capture = document.createElement('canvas');
  const captureCtx = capture.getContext('2d', { alpha: false });
  const meterCanvas = document.createElement('canvas');
  meterCanvas.width = 32;
  meterCanvas.height = 24;
  const meterCtx = meterCanvas.getContext('2d', { willReadFrequently: true });

  function computeLight() {
    meterCtx.drawImage(capture, 0, 0, 32, 24);
    const data = meterCtx.getImageData(0, 0, 32, 24).data;
    let sum = 0;
    let squares = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = data[i] * 0.213 + data[i + 1] * 0.715 + data[i + 2] * 0.072;
      sum += y;
      squares += y * y;
    }
    const mean = sum / (32 * 24);
    return {
      bright: mean,
      contrast: Math.sqrt(Math.max(0, squares / (32 * 24) - mean * mean)),
    };
  }

  function mapError(err, stage) {
    if (!err) return '无法开启摄像头。';
    if (err.code === 'INSECURE_CONTEXT') {
      return '开启摄像头需要通过 localhost（可运行 node prototype/serve.js）或 HTTPS 访问。';
    }
    if (err.code === 'NO_MEDIA_DEVICES') {
      return '当前浏览器不支持摄像头检测，请使用近期版本 Chrome 或 Edge。';
    }
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
      return '未获得摄像头权限。请在浏览器地址栏允许摄像头访问后重试。';
    }
    if (err.name === 'NotFoundError') {
      return '没有找到摄像头设备，连接设备后可点击重试。';
    }
    if (err.name === 'NotReadableError') {
      return '摄像头正被其他应用或标签页占用，请关闭占用后重试。';
    }
    if (stage === 'model') {
      return '本机识别模型启动失败。请用近期版本 Chrome / Edge 打开并启用图形加速。';
    }
    return (err.message && /[\u3400-\u9fff]/.test(err.message))
      ? err.message
      : '摄像头暂时不可用，请重试。';
  }

  function setPreviewVideo(el) {
    if (previewEl && previewEl !== el) {
      previewEl.pause();
      previewEl.srcObject = null;
    }
    previewEl = el || null;
    if (previewEl && stream) {
      if (previewEl.srcObject !== stream) previewEl.srcObject = stream;
      previewEl.play().catch(() => {});
    }
  }

  function setIntervalMs(ms) {
    intervalMs = Math.max(80, +ms || 350);
    if (stream && engine && !starting && !frameBusy) scheduleTick(0);
  }

  function setCupEnabled(enabled) {
    cupEnabled = !!enabled;
  }

  function notifyPhase(extra = {}) {
    onPhaseCb?.({ phase, errorText, ...extra });
  }

  function stop(opts = {}) {
    runToken++;
    clearTimeout(timer);
    timer = null;
    starting = false;
    frameBusy = false;
    lastVideoTime = -1;

    if (stream) {
      stream.getTracks().forEach((t) => {
        try { t.stop(); } catch (e) {}
      });
      stream = null;
    }
    hiddenVideo.pause();
    hiddenVideo.srcObject = null;
    if (previewEl) {
      previewEl.pause();
      previewEl.srcObject = null;
    }
    if (engine) {
      try { engine.close(); } catch (e) {}
      engine = null;
    }

    if (!opts.keepError) {
      phase = 'idle';
      errorText = '';
    }
    notifyPhase({ ready: false });
  }

  function scheduleTick(delay) {
    clearTimeout(timer);
    if (!engine || !stream || starting || frameBusy) return;
    timer = setTimeout(tick, Math.max(0, delay));
  }

  async function waitVideoReady(videoEl, token) {
    if (videoEl.readyState >= 2) return;
    await new Promise((resolve, reject) => {
      let limit;
      const clean = () => {
        clearTimeout(limit);
        videoEl.removeEventListener('loadeddata', onReady);
        videoEl.removeEventListener('error', onErr);
      };
      const onReady = () => { clean(); resolve(); };
      const onErr = () => { clean(); reject(new Error('摄像头画面初始化失败')); };
      limit = setTimeout(() => { clean(); reject(new Error('等待摄像头首帧超时')); }, 8000);
      videoEl.addEventListener('loadeddata', onReady, { once: true });
      videoEl.addEventListener('error', onErr, { once: true });
    });
    if (token !== runToken) throw new Error('CANCELLED');
  }

  async function tick() {
    if (!engine || !stream || starting || frameBusy) return;
    frameBusy = true;
    const token = runToken;
    const begin = performance.now();
    let nextDelay = intervalMs;

    try {
      if (hiddenVideo.readyState < 2 || hiddenVideo.currentTime === lastVideoTime) {
        nextDelay = 120;
        return;
      }
      lastVideoTime = hiddenVideo.currentTime;
      const vw = hiddenVideo.videoWidth;
      const vh = hiddenVideo.videoHeight;
      if (!vw || !vh) {
        nextDelay = 150;
        return;
      }

      const ratio = vw / vh;
      const factor = Math.min(1, 640 / Math.max(vw, vh));
      const w = Math.max(2, Math.round(vw * factor));
      const h = Math.max(2, Math.round(vh * factor));
      if (capture.width !== w || capture.height !== h) {
        capture.width = w;
        capture.height = h;
      }

      captureCtx.drawImage(hiddenVideo, 0, 0, w, h);
      const lighting = computeLight();
      const t = performance.now() - clockStart;

      const wantCup = cupEnabled && !cupDisabledByError;
      let objectURL = null;
      if (wantCup) {
        try {
          objectURL = await assetURL('objects');
        } catch (e) {
          if (token === runToken) cupDisabledByError = true;
          objectURL = null;
        }
      }
      if (token !== runToken) return;

      const output = await engine.frame(capture, t, objectURL);
      if (token !== runToken) return;
      if (output.cupFailure && wantCup) cupDisabledByError = true;

      const cupReady = wantCup && !output.cupFailure;
      onFrameCb?.({
        t,
        points: output.points,
        cups: cupReady ? (output.cups || []) : [],
        objectsFresh: cupReady && !!output.objectsFresh,
        videoWidth: w,
        videoHeight: h,
        aspect: ratio,
        ...lighting,
      });

      nextDelay = Math.max(0, intervalMs - (performance.now() - begin));
    } catch (err) {
      if (token !== runToken || (!stream && !engine)) return;
      stop({ keepError: true });
      phase = 'error';
      errorText = mapError(err, 'model');
      notifyPhase({ ready: false });
      return;
    } finally {
      if (token === runToken) {
        frameBusy = false;
        if (engine && stream && !starting) scheduleTick(nextDelay);
      }
    }
  }

  async function start(opts = {}) {
    if (opts.intervalMs) intervalMs = Math.max(80, +opts.intervalMs);
    if ('cupEnabled' in opts) cupEnabled = !!opts.cupEnabled;
    if (opts.onFrame) onFrameCb = opts.onFrame;
    if (opts.onPhase) onPhaseCb = opts.onPhase;
    if ('previewVideo' in opts) setPreviewVideo(opts.previewVideo);

    if (engine && stream && !starting) {
      phase = 'running';
      notifyPhase({ ready: true });
      scheduleTick(0);
      return;
    }
    if (starting) return;

    const token = ++runToken;
    starting = true;
    phase = 'starting';
    errorText = '';
    if (!hiddenVideo.isConnected && document.body) document.body.appendChild(hiddenVideo);
    notifyPhase({ ready: false, step: '正在开启摄像头…' });

    let stage = 'source';
    let localStream = null;
    let localEngine = null;
    try {
      if (!window.isSecureContext) {
        const err = new Error('INSECURE_CONTEXT');
        err.code = 'INSECURE_CONTEXT';
        throw err;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        const err = new Error('NO_MEDIA_DEVICES');
        err.code = 'NO_MEDIA_DEVICES';
        throw err;
      }

      localStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (token !== runToken) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }

      stream = localStream;
      for (const track of localStream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (stream !== localStream) return;
          stop({ keepError: true });
          phase = 'error';
          errorText = '摄像头已断开，连接设备后可点击重试。';
          notifyPhase({ ready: false });
        }, { once: true });
      }

      hiddenVideo.srcObject = localStream;
      await hiddenVideo.play();
      await waitVideoReady(hiddenVideo, token);
      if (token !== runToken) {
        localStream.getTracks().forEach((t) => t.stop());
        if (hiddenVideo.srcObject === localStream) hiddenVideo.srcObject = null;
        return;
      }

      if (previewEl) {
        previewEl.srcObject = localStream;
        previewEl.play().catch(() => {});
      }
      notifyPhase({ ready: false, step: '正在载入本机模型…' });

      stage = 'model';
      localEngine = await launchVision();
      if (token !== runToken) {
        try { localEngine.close(); } catch (e) {}
        localStream.getTracks().forEach((t) => t.stop());
        if (hiddenVideo.srcObject === localStream) hiddenVideo.srcObject = null;
        return;
      }

      engine = localEngine;
      starting = false;
      phase = 'running';
      clockStart = performance.now();
      lastVideoTime = -1;
      if (previewEl) {
        previewEl.srcObject = stream;
        previewEl.play().catch(() => {});
      }
      notifyPhase({ ready: true });
      scheduleTick(0);
    } catch (err) {
      if (localEngine) { try { localEngine.close(); } catch (e) {} }
      if (localStream) { localStream.getTracks().forEach((t) => t.stop()); }
      if (token !== runToken) return;
      starting = false;
      stop({ keepError: true });
      phase = 'error';
      errorText = mapError(err, stage);
      notifyPhase({ ready: false });
    }
  }

  window.addEventListener('pagehide', () => stop());

  return {
    start,
    stop,
    setIntervalMs,
    setCupEnabled,
    setPreviewVideo,
    isActive: () => Boolean(stream && engine && !starting),
    isStarting: () => Boolean(starting),
    getStream: () => stream,
    state: () => ({ phase, errorText }),
  };
})();
