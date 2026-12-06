/* 开发者姿态识别调试插件（100% 解耦，可随时整文件删除）
 * 卸载方法：删除本文件并移除 prototype/index.html 末尾对应的 <script src="js/dev-motion.js"></script> 一行即可。
 * 特性：
 * - 不修改任何业务状态或 localStorage（折叠/位置仅存 sessionStorage）
 * - 通过只读 CameraVision.getStream() 与标准事件 kanshan:perception-frame / phase / event 驱动
 * - 复刻《看山动作识别演示》视频流 + 骨架 + 杯框 + 五通道读数 + 偏离进度条 + 联动日志 + 无摄像头模拟区
 */
(function () {
  if (typeof window === 'undefined' || !document.body) return;

  const STORE_KEY = 'kanshan-dev-motion-v1';
  const LINKS = [[0, 2], [0, 5], [2, 7], [5, 8], [9, 10], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];
  const POINTS = [0, 2, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

  let prefs = { open: false, showSkel: true, showCup: true, left: null, top: null };
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') prefs = { ...prefs, ...raw };
  } catch (e) {}
  const savePrefs = () => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch (e) {}
  };

  /* ================= 作用域隔离样式 ================= */
  const style = document.createElement('style');
  style.id = 'kdev-motion-style';
  style.textContent = `
    .kdev-toggle{position:fixed;left:16px;bottom:16px;z-index:64;display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:99px;background:rgba(16,24,42,.86);color:#eef2f8;border:1px solid rgba(122,162,255,.35);backdrop-filter:blur(12px);font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer;transition:transform .15s,border-color .2s,background .2s}
    .kdev-toggle:hover{transform:translateY(-1px);border-color:rgba(122,162,255,.75);background:rgba(20,30,52,.94)}
    .kdev-dot{width:8px;height:8px;border-radius:50%;background:#64748b;flex:none}
    .kdev-dot.run{background:#4ade80;box-shadow:0 0 8px rgba(74,222,128,.7)}
    .kdev-dot.warn{background:#fbbf24}
    .kdev-dot.err{background:#f87171}
    .kdev-pill-act{font-size:11px;font-weight:500;padding:1px 7px;border-radius:99px;background:rgba(122,162,255,.18);color:#bfdbfe;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kdev-panel{position:fixed;left:16px;top:82px;width:396px;max-width:calc(100vw - 24px);max-height:calc(100vh - 76px);z-index:65;display:flex;flex-direction:column;border-radius:16px;background:rgba(15,22,38,.92);color:#eef2f8;border:1px solid rgba(148,176,230,.24);box-shadow:0 22px 54px rgba(0,0,0,.55);backdrop-filter:blur(18px);overflow:hidden;font-size:12.5px}
    .kdev-panel[hidden]{display:none!important}
    .kdev-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:rgba(255,255,255,.04);border-bottom:1px solid rgba(255,255,255,.08);cursor:move;user-select:none}
    .kdev-head-l{display:flex;align-items:center;gap:8px;min-width:0}
    .kdev-head-l b{font-size:13px;font-weight:600;white-space:nowrap}
    .kdev-badge{font-size:10.5px;padding:1px 6px;border-radius:5px;background:rgba(122,162,255,.16);color:#93c5fd;border:1px solid rgba(122,162,255,.28)}
    .kdev-head-r{display:flex;align-items:center;gap:6px}
    .kdev-fps{font-variant-numeric:tabular-nums;font-size:11px;color:#94a3b8;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.06)}
    .kdev-icon-btn{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;color:#cbd5e1;background:rgba(255,255,255,.06);cursor:pointer}
    .kdev-icon-btn:hover{background:rgba(255,255,255,.14);color:#fff}
    .kdev-body{overflow:auto;padding:10px 12px 12px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}
    .kdev-body::-webkit-scrollbar{width:5px}
    .kdev-body::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:3px}
    .kdev-stage{position:relative;height:196px;border-radius:12px;background:#0a101d;border:1px solid rgba(255,255,255,.09);overflow:hidden;display:flex;align-items:center;justify-content:center}
    .kdev-video,.kdev-ink{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transform:scaleX(-1)}
    .kdev-ink{pointer-events:none}
    .kdev-empty{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px;text-align:center;color:#94a3b8;font-size:12px;line-height:1.5;max-width:88%}
    .kdev-empty b{color:#e2e8f0;font-size:12.5px}
    .kdev-stage-hud{position:absolute;left:8px;top:8px;z-index:3;display:flex;gap:6px;pointer-events:none}
    .kdev-hud-tag{font-size:10.5px;padding:2px 7px;border-radius:99px;background:rgba(10,16,30,.76);color:#e2e8f0;border:1px solid rgba(255,255,255,.12)}
    .kdev-controls{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:#cbd5e1}
    .kdev-checks{display:flex;align-items:center;gap:10px}
    .kdev-checks label{display:inline-flex;align-items:center;gap:4px;cursor:pointer;user-select:none}
    .kdev-diag{display:flex;gap:6px;font-size:11px;color:#94a3b8;font-variant-numeric:tabular-nums}
    .kdev-hero{padding:9px 11px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
    .kdev-hero-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .kdev-hero-act{font-size:15px;font-weight:700;color:#fff}
    .kdev-hero-sig{font-size:11px;padding:2px 8px;border-radius:99px;background:rgba(148,163,184,.18);color:#cbd5e1}
    .kdev-hero-sig.ok{background:rgba(34,197,94,.18);color:#86efac}
    .kdev-hero-sig.warn{background:rgba(245,158,11,.22);color:#fde68a}
    .kdev-hero-hint{font-size:11.5px;color:#94a3b8;margin-top:4px;line-height:1.4}
    .kdev-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .kdev-cell{padding:7px 8px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);min-width:0}
    .kdev-cell span{display:block;font-size:10.5px;color:#94a3b8}
    .kdev-cell b{display:block;font-size:12px;font-weight:600;color:#f1f5f9;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .kdev-bars{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04)}
    .kdev-bar-row{display:flex;flex-direction:column;gap:4px}
    .kdev-bar-lbl{display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1;font-variant-numeric:tabular-nums}
    .kdev-prog{height:5px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
    .kdev-prog i{display:block;height:100%;width:0;background:#7aa2ff;transition:width .18s linear}
    .kdev-prog i.warn{background:#f59e0b}
    .kdev-drink{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:9px;background:rgba(59,130,246,.1);border:1px solid rgba(122,162,255,.2);font-size:11px}
    .kdev-drink-steps{display:flex;gap:4px}
    .kdev-drink-steps span{padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.08);color:#94a3b8}
    .kdev-drink-steps span.seen{background:rgba(74,222,128,.22);color:#86efac;font-weight:600}
    .kdev-sec-h{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:600;color:#94a3b8;margin-bottom:4px}
    .kdev-btn-xs{font-size:11px;padding:2px 8px;border-radius:6px;background:rgba(255,255,255,.1);color:#e2e8f0;cursor:pointer}
    .kdev-btn-xs:hover{background:rgba(255,255,255,.18)}
    .kdev-btn-xs.accent{background:#3f6fe0;color:#fff}
    .kdev-log{list-style:none;max-height:132px;overflow:auto;display:flex;flex-direction:column;gap:4px;padding:6px 8px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.06);font-size:11.5px;scrollbar-width:thin}
    .kdev-log li{display:flex;align-items:flex-start;gap:6px;line-height:1.4;color:#e2e8f0}
    .kdev-log time{color:#64748b;font-variant-numeric:tabular-nums;flex:none}
    .kdev-tag{font-size:10px;padding:0 5px;border-radius:4px;background:rgba(122,162,255,.2);color:#93c5fd;flex:none}
    .kdev-tag.run{background:rgba(34,197,94,.2);color:#86efac}
    .kdev-tag.skip{background:rgba(245,158,11,.2);color:#fde68a}
    .kdev-tag.rem{background:rgba(167,139,250,.24);color:#ddd6fe}
    .kdev-sim{border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);padding:6px 9px}
    .kdev-sim summary{cursor:pointer;font-size:11.5px;font-weight:600;color:#cbd5e1;user-select:none}
    .kdev-sim-warn{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,.14);color:#fde68a;font-size:11px}
    .kdev-sim-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:8px}
    .kdev-sim-btn{padding:6px 4px;border-radius:7px;background:rgba(255,255,255,.08);color:#e2e8f0;font-size:11px;text-align:center;cursor:pointer;transition:background .15s}
    .kdev-sim-btn:hover{background:rgba(122,162,255,.28);color:#fff}
  `;
  document.head.appendChild(style);

  /* ================= DOM 构建 ================= */
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.id = 'kdevToggle';
  toggleBtn.className = 'kdev-toggle';
  toggleBtn.title = '打开 / 关闭姿态识别调试面板（Alt+M）';
  toggleBtn.innerHTML = `<i class="kdev-dot" id="kdevToggleDot"></i><span>DEV · 姿态调试</span><span class="kdev-pill-act" id="kdevToggleAct" hidden></span>`;

  const panel = document.createElement('aside');
  panel.id = 'kdevPanel';
  panel.className = 'kdev-panel';
  panel.hidden = !prefs.open;
  panel.innerHTML = `
    <div class="kdev-head" id="kdevDrag">
      <div class="kdev-head-l">
        <i class="kdev-dot" id="kdevHeadDot"></i>
        <b>姿态识别调试面板</b>
        <span class="kdev-badge">Alt+M</span>
      </div>
      <div class="kdev-head-r">
        <span class="kdev-fps" id="kdevFps">— FPS</span>
        <button type="button" class="kdev-icon-btn" id="kdevClose" title="收起调试面板">✕</button>
      </div>
    </div>
    <div class="kdev-body">
      <div class="kdev-stage">
        <video class="kdev-video" id="kdevVideo" autoplay muted playsinline></video>
        <canvas class="kdev-ink" id="kdevInk"></canvas>
        <div class="kdev-stage-hud" id="kdevHud" hidden><span class="kdev-hud-tag" id="kdevHudTxt">镜像预览</span></div>
        <div class="kdev-empty" id="kdevEmpty">
          <b id="kdevEmptyTitle">摄像头监测未启动</b>
          <span id="kdevEmptyDesc">校准并开始学习后，这里会实时显示画面、骨架与识别通道。</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center" id="kdevEmptyActs"></div>
        </div>
      </div>
      <div class="kdev-controls">
        <div class="kdev-checks">
          <label><input type="checkbox" id="kdevSkel" ${prefs.showSkel ? 'checked' : ''}>显示骨架</label>
          <label><input type="checkbox" id="kdevCup" ${prefs.showCup ? 'checked' : ''}>显示杯框</label>
        </div>
        <div class="kdev-diag">
          <span id="kdevBright">亮度 —</span>
          <span id="kdevContrast">对比 —</span>
          <span id="kdevVisible">节点 —</span>
        </div>
      </div>
      <div class="kdev-hero">
        <div class="kdev-hero-top">
          <span class="kdev-hero-act" id="kdevAction">等待监测</span>
          <span class="kdev-hero-sig" id="kdevSignal">待机</span>
        </div>
        <div class="kdev-hero-hint" id="kdevNotice">开启「坐姿提醒」或「学习区域提醒」后将显示实时动作与联动原因。</div>
      </div>
      <div class="kdev-grid">
        <div class="kdev-cell"><span>身体姿势</span><b id="kdevPosture">—</b></div>
        <div class="kdev-cell"><span>手部动作</span><b id="kdevHand">—</b></div>
        <div class="kdev-cell"><span>座位状态</span><b id="kdevSeat">—</b></div>
        <div class="kdev-cell"><span>学习区域</span><b id="kdevArea">—</b></div>
        <div class="kdev-cell"><span>杯瓶识别</span><b id="kdevCupState">—</b></div>
        <div class="kdev-cell"><span>基准模式</span><b id="kdevMode">—</b></div>
      </div>
      <div class="kdev-bars">
        <div class="kdev-bar-row">
          <div class="kdev-bar-lbl"><span>坐姿偏离累计</span><span id="kdevPostureSec">0.0s / 20s</span></div>
          <div class="kdev-prog"><i id="kdevPostureBar"></i></div>
        </div>
        <div class="kdev-bar-row">
          <div class="kdev-bar-lbl"><span>学习区域偏离累计</span><span id="kdevFocusSec">0.0s / 30s</span></div>
          <div class="kdev-prog"><i id="kdevFocusBar"></i></div>
        </div>
      </div>
      <div class="kdev-drink" id="kdevDrinkBox" hidden>
        <div class="kdev-drink-steps" id="kdevDrinkSteps"><span>1 拿杯</span><span>2 到嘴</span><span>3 放下</span></div>
        <span id="kdevDrinkMeta">本轮 0 次</span>
      </div>
      <div>
        <div class="kdev-sec-h"><span>联动实时日志</span><button type="button" class="kdev-btn-xs" id="kdevClearLog">清空</button></div>
        <ul class="kdev-log" id="kdevLog"><li style="color:#64748b">等待识别事件或联动动作…</li></ul>
      </div>
      <details class="kdev-sim">
        <summary>动作联动快捷模拟（无摄像头可测）</summary>
        <div class="kdev-sim-warn" id="kdevSimWarn" hidden>
          <span>当前未在学习中，动作联动会被跳过</span>
          <button type="button" class="kdev-btn-xs accent" id="kdevQuickStudy">开始学习</button>
        </div>
        <div class="kdev-sim-grid">
          <button type="button" class="kdev-sim-btn" data-sim="wave">挥手问候</button>
          <button type="button" class="kdev-sim-btn" data-sim="stretch">伸懒腰</button>
          <button type="button" class="kdev-sim-btn" data-sim="think">托腮思考</button>
          <button type="button" class="kdev-sim-btn" data-sim="stood-long">久离提示</button>
          <button type="button" class="kdev-sim-btn" data-sim="returned">短离回座</button>
          <button type="button" class="kdev-sim-btn" data-sim="returned-long">久离回座</button>
          <button type="button" class="kdev-sim-btn" data-sim="drink">举杯喝水</button>
          <button type="button" class="kdev-sim-btn" data-sim="table-hand-up">讨论举手</button>
          <button type="button" class="kdev-sim-btn" data-sim="table-nod">讨论点头</button>
          <button type="button" class="kdev-sim-btn" data-sim="dim-light">环境变暗</button>
          <button type="button" class="kdev-sim-btn" data-sim="posture-nudge">无声榜样</button>
        </div>
      </details>
    </div>
  `;

  document.body.append(toggleBtn, panel);

  const el = (id) => panel.querySelector('#' + id);
  const videoEl = el('kdevVideo');
  const inkEl = el('kdevInk');
  const pen = inkEl.getContext('2d');

  if (typeof prefs.left === 'number' && typeof prefs.top === 'number') {
    panel.style.left = Math.max(8, Math.min(window.innerWidth - 160, prefs.left)) + 'px';
    panel.style.top = Math.max(8, Math.min(window.innerHeight - 120, prefs.top)) + 'px';
  }

  /* ================= 拖拽定位 ================= */
  let drag = null;
  el('kdevDrag').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const rect = panel.getBoundingClientRect();
    drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    el('kdevDrag').setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const maxL = Math.max(8, window.innerWidth - panel.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - 80);
    const left = Math.max(8, Math.min(maxL, e.clientX - drag.dx));
    const top = Math.max(8, Math.min(maxT, e.clientY - drag.dy));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    prefs.left = Math.round(left);
    prefs.top = Math.round(top);
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    drag = null;
    savePrefs();
  });

  /* ================= 日志工具 ================= */
  const logs = [];
  let lastSessionEvId = 0;

  function timeStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function pushLog(source, text) {
    logs.unshift({ t: timeStr(), source, text });
    if (logs.length > 40) logs.length = 40;
    const ul = el('kdevLog');
    const tagMap = {
      perception: ['识别', ''],
      linkage: ['联动', 'run'],
      reminder: ['提醒', 'rem'],
      skip: ['跳过', 'skip'],
      session: ['通道', ''],
    };
    ul.innerHTML = logs.map((item) => {
      const [lbl, cls] = tagMap[item.source] || ['事件', ''];
      return `<li><time>${item.t}</time><span class="kdev-tag ${cls}">${lbl}</span><span>${escapeHtml(item.text)}</span></li>`;
    }).join('');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ================= 骨架与杯框绘制 ================= */
  function drawOverlay(points, cups, w, h, valid) {
    if (!w || !h) return;
    if (inkEl.width !== w || inkEl.height !== h) {
      inkEl.width = w;
      inkEl.height = h;
    }
    pen.clearRect(0, 0, w, h);
    const scale = Math.max(0.8, w / 640);
    pen.save();

    if (prefs.showSkel && valid && points && points.length) {
      const seen = (q) => q && (q.visibility ?? 1) > 0.54 && q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1;
      pen.lineWidth = 2.5 * scale;
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      pen.shadowColor = 'rgba(16,35,27,.64)';
      pen.shadowBlur = 3 * scale;
      pen.strokeStyle = '#d0ef95';
      for (const [a, b] of LINKS) {
        if (!seen(points[a]) || !seen(points[b])) continue;
        pen.beginPath();
        pen.moveTo(points[a].x * w, points[a].y * h);
        pen.lineTo(points[b].x * w, points[b].y * h);
        pen.stroke();
      }
      for (const i of POINTS) {
        const q = points[i];
        if (!seen(q)) continue;
        pen.beginPath();
        pen.arc(q.x * w, q.y * h, (i <= 10 ? 2.6 : 4.2) * scale, 0, Math.PI * 2);
        pen.fillStyle = (i === 15 || i === 16) ? '#ffad82' : '#ecf8b6';
        pen.fill();
        pen.strokeStyle = '#364d37';
        pen.lineWidth = 1.15 * scale;
        pen.stroke();
      }
    }

    if (prefs.showCup && cups && cups.length) {
      pen.strokeStyle = '#ffa877';
      pen.lineWidth = 2.3 * scale;
      pen.setLineDash([6 * scale, 3 * scale]);
      for (const b of cups) {
        pen.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h);
      }
    }
    pen.restore();
  }

  /* ================= 视频流绑定 & 状态刷新 ================= */
  let fpsTimes = [];

  function syncVideoStream() {
    const stream = window.CameraVision?.getStream?.() || null;
    if (stream && videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
      videoEl.play().catch(() => {});
    } else if (!stream && videoEl.srcObject) {
      videoEl.pause();
      videoEl.srcObject = null;
      pen.clearRect(0, 0, inkEl.width, inkEl.height);
    }
    return Boolean(stream);
  }

  function renderEmptyHints(phaseInfo) {
    const hasStream = syncVideoStream();
    const emptyBox = el('kdevEmpty');
    const hud = el('kdevHud');
    const running = hasStream && phaseInfo?.phase === 'running';
    emptyBox.hidden = running;
    hud.hidden = !running;

    const status = window.Study?.S?.status || 'idle';
    el('kdevSimWarn').hidden = status === 'study';

    if (running) {
      el('kdevHudTxt').textContent = phaseInfo?.calibrating ? '摄像头 · 校准镜像' : '摄像头 · 监测镜像';
      return;
    }

    const title = phaseInfo?.phase === 'starting'
      ? '正在开启摄像头…'
      : phaseInfo?.phase === 'error'
        ? '摄像头开启异常'
        : '摄像头监测未启动';
    const reason = phaseInfo?.errorText || phaseInfo?.reason || '点击电脑顶部摄像头完成校准并开始学习后即可实时观察。';
    el('kdevEmptyTitle').textContent = title;
    el('kdevEmptyDesc').textContent = reason;

    const acts = el('kdevEmptyActs');
    acts.innerHTML = '';
    if (window.Study && !Study.hasSharedCalib?.()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kdev-btn-xs accent';
      b.textContent = '去校准摄像头';
      b.onclick = () => window.ReminderPanel?.openCalibration?.('posture');
      acts.appendChild(b);
    } else if (window.Study && Study.S.status !== 'study') {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kdev-btn-xs accent';
      b.textContent = '开始学习并监测';
      b.onclick = () => window.App?.startStudy?.();
      acts.appendChild(b);
    } else if (window.Study && !Study.S.remind.posture && !Study.S.remind.focus) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kdev-btn-xs accent';
      b.textContent = '开启坐姿提醒';
      b.onclick = () => {
        Study.S.remind.posture = true;
        Study.save();
        window.Perception?.sync?.();
        window.ReminderPanel?.refresh?.();
        window.App?.renderBar?.();
      };
      acts.appendChild(b);
    }
  }

  function setDotClass(mode) {
    const cls = mode === 'run' ? 'kdev-dot run' : mode === 'warn' ? 'kdev-dot warn' : mode === 'err' ? 'kdev-dot err' : 'kdev-dot';
    el('kdevHeadDot').className = cls;
    toggleBtn.querySelector('#kdevToggleDot').className = cls;
  }

  function onPhase(ev) {
    const d = ev.detail || {};
    renderEmptyHints(d);
    if (d.phase === 'error') setDotClass('err');
    else if (d.phase === 'starting' || d.quality === 'adjust') setDotClass('warn');
    else if (d.phase === 'running') setDotClass('run');
    else setDotClass('idle');

    if (d.phase !== 'running') {
      el('kdevFps').textContent = '— FPS';
      el('kdevAction').textContent = d.phase === 'starting' ? '准备中' : d.phase === 'error' ? '设备异常' : '未运行';
      el('kdevSignal').className = `kdev-hero-sig ${d.phase === 'error' ? 'warn' : ''}`;
      el('kdevSignal').textContent = d.phase === 'error' ? '异常' : '待机';
      el('kdevNotice').textContent = d.errorText || d.reason || '等待开启监测。';
      toggleBtn.querySelector('#kdevToggleAct').hidden = true;
    }
  }

  function onFrame(ev) {
    const d = ev.detail || {};
    const r = d.reading;
    if (!r) return;

    syncVideoStream();
    el('kdevEmpty').hidden = true;
    el('kdevHud').hidden = false;
    el('kdevHudTxt').textContent = d.mode === 'calibrate' ? '摄像头 · 校准镜像' : '摄像头 · 监测镜像';
    el('kdevSimWarn').hidden = (window.Study?.S?.status || 'idle') === 'study';

    const now = performance.now();
    fpsTimes = fpsTimes.filter((x) => now - x < 2500);
    fpsTimes.push(now);
    if (fpsTimes.length > 1) {
      const fps = ((fpsTimes.length - 1) * 1000) / (now - fpsTimes[0]);
      el('kdevFps').textContent = `${fps.toFixed(1)} FPS`;
    }

    drawOverlay(d.points, d.cups, d.videoWidth, d.videoHeight, r.valid);

    const visiblePts = (d.points || []).filter((q) => q && (q.visibility ?? 1) > 0.54).length;
    el('kdevBright').textContent = `亮度 ${Math.round(d.bright || 0)}`;
    el('kdevContrast').textContent = `对比 ${Math.round(d.contrast || 0)}`;
    el('kdevVisible').textContent = `节点 ${visiblePts}`;

    setDotClass(r.valid ? 'run' : 'warn');
    const actText = r.action || '观察中';
    el('kdevAction').textContent = actText;
    el('kdevNotice').textContent = r.notice || '';
    const sig = el('kdevSignal');
    sig.className = `kdev-hero-sig ${r.valid ? 'ok' : 'warn'}`;
    sig.textContent = r.valid ? '头肩清晰' : (r.qualityLabel || '画面待调整');

    const pillAct = toggleBtn.querySelector('#kdevToggleAct');
    pillAct.textContent = actText;
    pillAct.hidden = false;

    el('kdevPosture').textContent = r.posture || '—';
    el('kdevHand').textContent = r.hand || '—';
    el('kdevSeat').textContent = r.seat || '—';
    el('kdevArea').textContent = r.area || '待校准';
    el('kdevCupState').textContent = d.cupOn ? (r.cup || '寻找杯瓶') : '未开启';
    el('kdevMode').textContent = `${d.mode === 'calibrate' ? '校准中' : '监测中'} · ${d.calMode === 'paper' ? '纸笔' : '屏幕'}`;

    const pHeld = d.postureHeldMs || 0;
    const pTarget = Math.max(1000, d.postureTargetMs || 20000);
    const fHeld = d.focusHeldMs || 0;
    const fTarget = Math.max(1000, d.focusTargetMs || 30000);
    el('kdevPostureSec').textContent = `${(pHeld / 1000).toFixed(1)}s / ${Math.round(pTarget / 1000)}s${d.wantPosture ? '' : ' (关)'}`;
    el('kdevFocusSec').textContent = `${(fHeld / 1000).toFixed(1)}s / ${Math.round(fTarget / 1000)}s${d.wantFocus ? '' : ' (关)'}`;

    const pBar = el('kdevPostureBar');
    pBar.style.width = `${Math.min(100, (pHeld / pTarget) * 100)}%`;
    pBar.classList.toggle('warn', r.postureDeviated);

    const fBar = el('kdevFocusBar');
    fBar.style.width = `${Math.min(100, (fHeld / fTarget) * 100)}%`;
    fBar.classList.toggle('warn', r.areaDeviated);

    const drinkBox = el('kdevDrinkBox');
    drinkBox.hidden = !d.cupOn;
    if (d.cupOn) {
      const stage = r.drink?.stage ?? 0;
      Array.from(el('kdevDrinkSteps').children).forEach((sp, i) => sp.classList.toggle('seen', i < stage));
      el('kdevDrinkMeta').textContent = `识别 ${d.drinkCount || 0} 次`;
    }

    if (Array.isArray(d.newEvents)) {
      for (const item of d.newEvents) {
        if (item.id > lastSessionEvId) {
          lastSessionEvId = item.id;
          pushLog('session', `[${item.group}] ${item.label}`);
        }
      }
    }
  }

  function onPerceptionEvent(ev) {
    const d = ev.detail || {};
    const src = d.action === 'skip' ? 'skip' : d.source || 'perception';
    pushLog(src, d.text || d.label || d.kind || '事件');
  }

  /* ================= 开发者模式显隐控制（默认隐藏左下角悬浮胶囊，由设置开关或 Alt+M 调出） ================= */
  const isEnabled = () => Boolean(window.Study?.S?.dev?.motionPanel);
  function syncVisibility() {
    const en = isEnabled();
    toggleBtn.hidden = !en;
    if (!en && prefs.open) setOpen(false);
  }
  function setEnabled(next, alsoOpen = false) {
    if (window.Study?.S) {
      window.Study.S.dev = window.Study.S.dev || {};
      window.Study.S.dev.motionPanel = !!next;
      window.Study.save?.();
    }
    syncVisibility();
    if (next && alsoOpen) setOpen(true);
  }

  function setOpen(next) {
    prefs.open = !!next;
    if (prefs.open && !isEnabled()) setEnabled(true, false);
    panel.hidden = !prefs.open;
    savePrefs();
    if (prefs.open) {
      const st = window.Perception?.state?.() || { phase: 'idle', errorText: '' };
      renderEmptyHints({
        ...st,
        hasCalib: window.Study?.hasSharedCalib?.(),
        reason: window.Study?.hasSharedCalib?.() ? '开始学习并开启感知提醒后监测' : '尚未完成摄像头校准',
      });
    }
  }

  toggleBtn.addEventListener('click', () => setOpen(!prefs.open));
  el('kdevClose').addEventListener('click', () => setOpen(false));
  el('kdevSkel').addEventListener('change', (e) => { prefs.showSkel = e.target.checked; savePrefs(); });
  el('kdevCup').addEventListener('change', (e) => { prefs.showCup = e.target.checked; savePrefs(); });
  el('kdevClearLog').addEventListener('click', () => {
    logs.length = 0;
    el('kdevLog').innerHTML = '<li style="color:#64748b">日志已清空</li>';
  });
  el('kdevQuickStudy').addEventListener('click', () => {
    window.App?.startStudy?.();
    renderEmptyHints(window.Perception?.state?.() || {});
  });
  panel.querySelectorAll('[data-sim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.sim;
      if (window.Study?.S?.status !== 'study') {
        pushLog('skip', `模拟「${btn.textContent}」前请先开始学习`);
        window.UI?.toast?.('请先点“开始学习”，再测试动作联动');
        renderEmptyHints(window.Perception?.state?.() || {});
        return;
      }
      const meta = kind === 'returned-long'
        ? { awayMs: 3 * 60000, from: Date.now() - 3 * 60000, to: Date.now(), simulated: true }
        : undefined;
      window.Reminder?.handleGesture?.(kind, meta);
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (e.altKey && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      if (!isEnabled()) setEnabled(true, true);
      else setOpen(!prefs.open);
    }
  });

  window.addEventListener('kanshan:perception-phase', onPhase);
  window.addEventListener('kanshan:perception-frame', onFrame);
  window.addEventListener('kanshan:perception-event', onPerceptionEvent);

  window.DevMotion = { isEnabled, setEnabled, setOpen, toggle: () => setOpen(!prefs.open) };
  syncVisibility();
  if (isEnabled() && prefs.open) setOpen(true);
})();
