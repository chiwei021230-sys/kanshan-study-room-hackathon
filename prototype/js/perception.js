/* 本机动作陪伴与坐姿感知层（v5.1 彼此解耦，已取消学习区域监督）
 * - 消费 CameraVision 帧数据并驱动 MotionSession（public/motion/recognition.js + drinking.js）
 * - 动作陪伴（挥手、伸懒腰、托腮、举杯喝水提示、讨论桌举手）无需坐姿校准即可开启
 * - 坐姿提醒（默认 20 秒，可调）需要用户主动校准舒适坐姿
 */
window.Perception = (function () {
  const BAD_DEBOUNCE_MS = 2500;
  const RECOVER_MS = 1200;
  const CAL_INTERVAL_MS = 130;
  const WATCH_INTERVAL_MS = 350;
  const COMPANION_INTERVAL_MS = 125;
  const STOOD_LONG_MS = 15000;
  const RETURN_GREET_MS = 3000;
  const RETURN_LONG_MS = 2 * 60000;
  const DIM_BRIGHT_READY = 35;
  const DIM_BRIGHT_LOW = 20;
  const DIM_HOLD_MS = 25000;

  const session = new MotionSession();

  let hooks = {
    onStatus: null,
    onTrigger: null,
    onRecover: null,
    onGesture: null,
    isInTable: () => false,
    isSpeaking: () => false,
    activeRealReminder: () => null,
  };

  let initialized = false;
  let quality = 'ok'; // ok | adjust
  let qualityText = '头肩清晰';
  let liveLabel = '';
  let retryRequired = false;
  let badSince = null;
  let recoverSince = null;
  let awaySince = null;
  let awayPrompted = false;
  let seenNormalLight = false;
  let dimSince = null;
  let dimPromptedSession = false;
  let postureNudged = false;
  let lastReading = null;
  let lastSnapshot = '';
  let calibrating = null; // { mode, videoEl, onUpdate, onDone, started, finished }
  const gestureCooldowns = {};

  const postureMs = () => (Study.S.remind.postureSec || 20) * 1000;
  const hasCalibration = () => Study.hasSharedCalib();

  function restoreRef() {
    session.refs = { screen: null, paper: null };
    if (hasCalibration()) {
      const c = Study.S.remind.calib;
      const mode = c.mode === 'paper' ? 'paper' : 'screen';
      session.refs[mode] = { ...c.ref };
    }
  }

  function wantCompanion() {
    return !!Study.S.remind.motionCompanion;
  }

  function wantPosture() {
    return !!(Study.S.remind.posture && hasCalibration());
  }

  function shouldMonitor() {
    return Study.S.status === 'study'
      && Study.isOwner()
      && !document.hidden
      && !retryRequired
      && (wantCompanion() || wantPosture());
  }

  function wantDrinkDetect() {
    return Boolean(
      !calibrating
      && shouldMonitor()
      && wantCompanion()
      && Study.S.remind.drinkDetect !== false
      && !Study.isWaterOffToday()
    );
  }

  function shouldRun() {
    return Boolean(calibrating) || shouldMonitor();
  }

  function state() {
    const cam = window.CameraVision ? CameraVision.state() : { phase: 'idle', errorText: '' };
    return {
      phase: cam.phase,
      errorText: cam.errorText,
      quality,
      qualityText,
      liveLabel,
      retryRequired,
    };
  }

  function emitTelemetry(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) {}
  }

  function idleReason(st) {
    if (shouldRun()) return calibrating ? '正在校准中' : '监测中';
    if (!Study.S.remind.motionCompanion && !Study.S.remind.posture) return '动作陪伴与坐姿提醒均未开启';
    if (Study.S.remind.posture && !Study.S.remind.motionCompanion && !hasCalibration()) return '尚未完成坐姿校准';
    if (Study.S.status !== 'study') return '未开始学习或已暂停';
    if (document.hidden) return '当前标签页在后台';
    if (retryRequired) return st.errorText || '摄像头需要重试开启';
    return '监测未运行';
  }

  function emitStatus(force = false) {
    const st = state();
    const c = Study.S.remind.calib;
    const snap = JSON.stringify([
      st.phase,
      st.errorText,
      st.quality,
      st.qualityText,
      st.liveLabel,
      st.retryRequired,
      c?.mode || '',
      c?.at || 0,
      shouldMonitor(),
      Study.S.remind.motionCompanion,
      Study.S.remind.posture,
      Study.S.status,
    ]);
    if (!force && snap === lastSnapshot) return;
    lastSnapshot = snap;
    emitTelemetry('kanshan:perception-phase', {
      ...st,
      active: window.CameraVision ? CameraVision.isActive() : false,
      calibrating: Boolean(calibrating),
      shouldMonitor: shouldMonitor(),
      hasCalib: hasCalibration(),
      wantCompanion: wantCompanion(),
      wantPosture: wantPosture(),
      wantFocus: false,
      status: Study.S.status,
      reason: idleReason(st),
    });
    hooks.onStatus?.(st);
  }

  function canFireGesture(key, cooldownMs, now) {
    if ((gestureCooldowns[key] || 0) > now) return false;
    gestureCooldowns[key] = now + cooldownMs;
    return true;
  }

  function resetGestureTimers() {
    awaySince = null;
    awayPrompted = false;
  }

  function handlePhase(info) {
    if (info.phase === 'error') {
      const inCal = Boolean(calibrating);
      retryRequired = !inCal;
      lastReading = null;
      badSince = null;
      recoverSince = null;
      dimSince = null;
      postureNudged = false;
      liveLabel = '';
      resetGestureTimers();
      if (calibrating) {
        calibrating.onUpdate?.({ phase: 'error', ready: false, errorText: info.errorText });
      }
      emitStatus(true);
      return;
    }

    if (info.phase === 'starting') {
      if (calibrating) {
        calibrating.onUpdate?.({
          phase: 'starting',
          ready: false,
          valid: false,
          qualityLabel: info.step || '正在开启摄像头…',
          calibration: 0,
          sampling: false,
        });
      }
      emitStatus();
      return;
    }

    if (info.phase === 'running') {
      if (calibrating) {
        calibrating.onUpdate?.({
          phase: 'running',
          ready: true,
          valid: false,
          qualityLabel: '等待头肩入镜',
          calibration: 0,
          sampling: Boolean(session.pending),
        });
      }
      emitStatus();
      return;
    }

    emitStatus();
  }

  function processGestures(reading, newEvents, now) {
    if (!wantCompanion()) {
      resetGestureTimers();
      return;
    }
    const inTable = !!(hooks.isInTable && hooks.isInTable());
    const leaveOn = !!Study.S.remind.leaveSuggest;

    // M6：举杯喝水确认
    if (wantDrinkDetect() && reading.drink?.recorded && canFireGesture('drink', 15000, now)) {
      emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'drink', label: '举杯喝水', action: 'gesture', text: '识别到举杯喝水动作' });
      hooks.onGesture?.('drink');
    }

    for (const ev of newEvents) {
      // M3：左右手挥动
      if (ev.group === '手部' && (ev.label === '左手挥动' || ev.label === '右手挥动')) {
        if (canFireGesture('wave', 3000, now)) {
          emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'wave', label: ev.label, action: 'gesture', text: `识别到${ev.label}` });
          hooks.onGesture?.('wave');
        }
      }
      // M8：同一只手持续托腮后响应一次，松手后下次可以再次回应。
      if (!inTable && ev.group === '手部' && ev.label === '托腮思考') {
        emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'think', label: ev.label, action: 'gesture', text: '识别到托腮思考' });
        hooks.onGesture?.('think');
      }
      // M4：双臂上伸（伸懒腰）
      if (!inTable && ev.group === '手部' && ev.label === '双臂上伸') {
        if (canFireGesture('stretch', 45000, now)) {
          emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'stretch', label: ev.label, action: 'gesture', text: '识别到双臂上伸（伸懒腰）' });
          hooks.onGesture?.('stretch');
        }
      }
      // M7：讨论桌内举手过肩
      if (inTable && ev.group === '手部' && ['左手举起', '右手举起', '双手举起'].includes(ev.label)) {
        if (canFireGesture('table-hand-up', 8000, now)) {
          emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'table-hand-up', label: ev.label, action: 'gesture', text: `讨论桌识别到${ev.label}` });
          hooks.onGesture?.('table-hand-up');
        }
      }
      // M5：回座提示（受离座建议开关控制，默认关闭；2 分钟内轻声欢迎，≥ 2 分钟询问是否计入离开时长）
      if (leaveOn && !inTable && ev.group === '座位' && ['回到座位', '坐回座位', '回到画面'].includes(ev.label)) {
        if (awaySince !== null) {
          const awayFrom = awaySince;
          const awayDur = now - awayFrom;
          awaySince = null;
          awayPrompted = false;
          const meta = { awayMs: awayDur, from: awayFrom, to: now };
          if (awayDur >= RETURN_LONG_MS && canFireGesture('returned', 12000, now)) {
            const mins = Math.max(2, Math.round(awayDur / 60000));
            emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'returned-long', label: ev.label, action: 'gesture', text: `离开约 ${mins} 分钟后回座，询问是否计入学习时长` });
            hooks.onGesture?.('returned-long', meta);
          } else if (awayDur >= RETURN_GREET_MS && canFireGesture('returned', 12000, now)) {
            emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'returned', label: ev.label, action: 'gesture', text: '短离后回座，轻声欢迎' });
            hooks.onGesture?.('returned', meta);
          }
        }
      }
    }

    // M7b：讨论间闭麦聆听点头（仅在讨论间且闭麦时）
    if (inTable && !hooks.isSpeaking?.() && reading.valid && reading.nodding) {
      if (canFireGesture('table-nod', 8000, now)) {
        emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'table-nod', label: '点头', action: 'gesture', text: '讨论间闭麦聆听时识别到点头' });
        hooks.onGesture?.('table-nod');
      }
    }

    // M5：持续起身 / 离座计时（仅离座建议开启时）
    if (leaveOn && !inTable && (reading.seat === '站立' || reading.seat === '可能离座')) {
      awaySince ??= now;
      if (!awayPrompted && now - awaySince >= STOOD_LONG_MS && canFireGesture('stood-long', 60000, now)) {
        awayPrompted = true;
        emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'stood-long', label: reading.seat, action: 'gesture', text: '离座超过 15 秒，询问是否暂停计时' });
        hooks.onGesture?.('stood-long');
      }
    } else if (leaveOn && reading.valid && (reading.seat === '在座' || reading.seat === '在画面')) {
      if (awaySince !== null) {
        const awayFrom = awaySince;
        const awayDur = now - awayFrom;
        awaySince = null;
        awayPrompted = false;
        if (awayDur >= RETURN_GREET_MS && canFireGesture('returned', 12000, now)) {
          const k = awayDur >= RETURN_LONG_MS ? 'returned-long' : 'returned';
          const mins = Math.max(2, Math.round(awayDur / 60000));
          emitTelemetry('kanshan:perception-event', {
            source: 'perception',
            kind: k,
            label: reading.seat,
            action: 'gesture',
            text: k === 'returned-long' ? `离开约 ${mins} 分钟后回座，询问是否计入学习时长` : '短离后回到座位，轻声欢迎',
          });
          hooks.onGesture?.(k, { awayMs: awayDur, from: awayFrom, to: now });
        }
      }
    } else if (!leaveOn) {
      awaySince = null;
      awayPrompted = false;
    }
  }

  function handleFrame({ t, points, cups, objectsFresh, videoWidth, videoHeight, aspect, bright, contrast }) {
    if (!shouldRun()) return;

    if (calibrating) {
      const cal = calibrating;
      const reading = session.step({ t, points, aspect, bright, contrast, detectThinking: false });
      lastReading = reading;
      emitTelemetry('kanshan:perception-frame', {
        t,
        mode: 'calibrate',
        calMode: cal.mode,
        reading,
        points,
        cups: [],
        objectsFresh: false,
        videoWidth,
        videoHeight,
        bright,
        contrast,
        postureHeldMs: 0,
        focusHeldMs: 0,
        postureTargetMs: postureMs(),
        focusTargetMs: 0,
        wantPosture: false,
        wantFocus: false,
        cupOn: false,
        drinkCount: session.drinkCount,
        phase: 'running',
        quality: reading.valid ? 'ok' : 'adjust',
        qualityText: reading.qualityLabel || '',
        liveLabel: reading.action || '',
        newEvents: [],
      });
      if (cal.started && !cal.finished && !session.pending && session.refs[cal.mode]) {
        cal.finished = true;
        const ref = { ...session.refs[cal.mode] };
        const savedMode = cal.mode;
        cal.onUpdate?.({
          phase: 'running',
          ready: true,
          valid: reading.valid,
          qualityLabel: reading.qualityLabel,
          posture: reading.posture,
          hand: reading.hand,
          points,
          videoWidth,
          videoHeight,
          calibration: 1,
          sampling: false,
        });
        cal.onDone?.(ref, savedMode);
        return;
      }
      cal.onUpdate?.({
        phase: 'running',
        ready: true,
        valid: reading.valid,
        qualityLabel: reading.qualityLabel,
        posture: reading.posture,
        hand: reading.hand,
        points,
        videoWidth,
        videoHeight,
        calibration: reading.calibration,
        sampling: Boolean(session.pending),
      });
      return;
    }

    if (!shouldMonitor()) return;
    const pOn = wantPosture();
    const prevSeq = session.sequence;
    const reading = session.step({
      t, points, aspect, bright, contrast, cups, objectsFresh,
      detectThinking: wantCompanion() && !hooks.isInTable?.(),
    });
    const newEvents = session.history.filter((ev) => ev.id > prevSeq);
    lastReading = reading;
    if (!pOn) session.held.posture = null;
    session.held.area = null;

    const now = Date.now();
    if (bright >= DIM_BRIGHT_READY) {
      seenNormalLight = true;
      dimSince = null;
    } else if (seenNormalLight && !dimPromptedSession && bright < DIM_BRIGHT_LOW) {
      dimSince ??= now;
      if (now - dimSince >= DIM_HOLD_MS) {
        dimPromptedSession = true;
        dimSince = null;
        emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'dim-light', label: '环境变暗', action: 'gesture', text: '环境亮度持续偏暗达 25 秒，触发护眼开灯关怀' });
        hooks.onGesture?.('dim-light');
      }
    } else if (bright >= DIM_BRIGHT_LOW) {
      dimSince = null;
    }

    if (!reading.valid) {
      badSince ??= now;
      qualityText = reading.qualityLabel || '画面需要调整';
      liveLabel = reading.seat === '可能离座' ? '可能离座' : qualityText;
      recoverSince = null;
      if (now - badSince >= BAD_DEBOUNCE_MS && quality !== 'adjust') {
        quality = 'adjust';
        emitStatus();
      } else {
        emitStatus();
      }
    } else {
      badSince = null;
      qualityText = '头肩清晰';
      const nextLive = reading.action && reading.action !== '观察中' ? reading.action : reading.posture;
      const liveChanged = nextLive !== liveLabel;
      liveLabel = nextLive;
      if (quality !== 'ok' || liveChanged) {
        quality = 'ok';
        emitStatus();
      }
    }

    // 坐姿偏离前的「无声榜样」缓冲：偏离过半时由看山静默坐直示范
    const targetPostureMs = postureMs();
    if (!pOn || !reading.valid || !reading.postureDeviated) {
      postureNudged = false;
    } else if (
      !postureNudged
      && targetPostureMs >= 5000
      && !Study.cooling('posture')
      && !hooks.activeRealReminder?.()
      && reading.postureHeldMs >= Math.round(targetPostureMs * 0.55)
      && reading.postureHeldMs < targetPostureMs
    ) {
      postureNudged = true;
      emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'posture-nudge', label: '无声榜样', action: 'gesture', text: '坐姿偏离过半，看山静默坐直做无声提示' });
      hooks.onGesture?.('posture-nudge');
    }

    // M1：坐姿持续偏离提醒（已移除学习区域监督）
    if (pOn && reading.valid && reading.postureDeviated && reading.postureHeldMs >= targetPostureMs && !Study.cooling('posture')) {
      session.held.posture = null;
      postureNudged = false;
      emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'posture', label: '坐姿偏离', action: 'trigger', text: `坐姿持续偏离达 ${Study.S.remind.postureSec || 20} 秒，触发提醒` });
      hooks.onTrigger?.('posture');
    }

    const active = hooks.activeRealReminder?.();
    if (active === 'posture') {
      if (reading.valid && !reading.postureDeviated) {
        recoverSince ??= now;
        if (now - recoverSince >= RECOVER_MS) {
          recoverSince = null;
          emitTelemetry('kanshan:perception-event', { source: 'perception', kind: 'posture', label: '坐姿恢复', action: 'recover', text: '检测到坐直恢复，自动收起坐姿提醒' });
          hooks.onRecover?.('posture');
        }
      } else {
        recoverSince = null;
      }
    } else {
      recoverSince = null;
    }

    // M3 ~ M8：动作互动联动
    processGestures(reading, newEvents, now);

    emitTelemetry('kanshan:perception-frame', {
      t,
      mode: 'watch',
      calMode: Study.S.remind.calib?.mode || 'screen',
      reading,
      points,
      cups: cups || [],
      objectsFresh: !!objectsFresh,
      videoWidth,
      videoHeight,
      bright,
      contrast,
      postureHeldMs: reading.postureHeldMs || 0,
      focusHeldMs: 0,
      postureTargetMs: postureMs(),
      focusTargetMs: 0,
      wantCompanion: wantCompanion(),
      wantPosture: pOn,
      wantFocus: false,
      cupOn: wantDrinkDetect(),
      drinkCount: session.drinkCount,
      phase: 'running',
      quality,
      qualityText,
      liveLabel,
      newEvents,
    });
  }

  function sync() {
    if (!initialized) return;
    if (hooks.isInTable && hooks.isInTable()) {
      resetGestureTimers();
    }
    if (!wantPosture()) session.held.posture = null;
    session.held.area = null;

    const cupOn = wantDrinkDetect();
    if (session.cupOn !== cupOn) session.setCup(cupOn);
    CameraVision.setCupEnabled(cupOn);

    if (!shouldRun()) {
      if (CameraVision.isActive() || CameraVision.isStarting()) {
        CameraVision.stop({ keepError: retryRequired });
      }
      session.resetTiming();
      lastReading = null;
      badSince = null;
      recoverSince = null;
      dimSince = null;
      postureNudged = false;
      resetGestureTimers();
      quality = 'ok';
      qualityText = '头肩清晰';
      liveLabel = '';
      emitStatus();
      return;
    }

    const watchInterval = wantCompanion() ? COMPANION_INTERVAL_MS : WATCH_INTERVAL_MS;
    CameraVision.start({
      intervalMs: calibrating ? CAL_INTERVAL_MS : watchInterval,
      cupEnabled: cupOn,
      previewVideo: calibrating?.videoEl || null,
      onFrame: handleFrame,
      onPhase: handlePhase,
    });
    emitStatus();
  }

  function retry() {
    retryRequired = false;
    CameraVision.stop();
    sync();
  }

  function beginCalibration(opts = {}) {
    if (calibrating) endCalibration();
    retryRequired = false;
    session.cancelCalibration();
    session.resetTiming();
    lastReading = null;
    dimSince = null;
    postureNudged = false;
    resetGestureTimers();
    calibrating = {
      mode: opts.mode === 'paper' ? 'paper' : 'screen',
      videoEl: opts.videoEl || null,
      onUpdate: opts.onUpdate || null,
      onDone: opts.onDone || null,
      started: false,
      finished: false,
    };
    sync();
  }

  function startSampling(mode) {
    if (!calibrating || !CameraVision.isActive()) return false;
    session.refs = { screen: null, paper: null };
    calibrating.mode = mode === 'paper' ? 'paper' : 'screen';
    calibrating.started = true;
    calibrating.finished = false;
    session.calibrate(calibrating.mode);
    CameraVision.setIntervalMs(CAL_INTERVAL_MS);
    return true;
  }

  function endCalibration() {
    if (!calibrating) return;
    calibrating = null;
    session.cancelCalibration();
    restoreRef();
    CameraVision.setPreviewVideo(null);
    sync();
  }

  function isDeviated(type) {
    if (!lastReading || !lastReading.valid) return false;
    if (type === 'posture') return !!lastReading.postureDeviated;
    return false;
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (!calibrating) {
        CameraVision.stop({ keepError: retryRequired });
        session.resetTiming();
        lastReading = null;
        badSince = null;
        recoverSince = null;
        dimSince = null;
        postureNudged = false;
        resetGestureTimers();
        liveLabel = '';
        emitStatus();
      }
    } else {
      sync();
    }
  }

  function init(nextHooks = {}) {
    hooks = { ...hooks, ...nextHooks };
    restoreRef();
    if (!initialized) {
      initialized = true;
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.EventBus?.on('study:status', (ev) => {
        if (ev?.status === 'idle') {
          dimPromptedSession = false;
          seenNormalLight = false;
          dimSince = null;
          postureNudged = false;
        }
        sync();
      });
      window.EventBus?.on('overlay:change', () => sync());
    }
    sync();
  }

  return {
    init,
    sync,
    retry,
    beginCalibration,
    startSampling,
    endCalibration,
    hasCalibration,
    isDeviated,
    state,
  };
})();
