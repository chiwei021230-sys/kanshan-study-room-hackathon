/* 提醒界面层：手风琴提醒抽屉、原位调整间隔（分/秒）、带骨架预览的共用校准弹窗、底部徽章 */
window.ReminderPanel = (function () {
  const { $, $$, esc, icon, sw, toast, modal, register, renderPanel, current, stopKeys } = UI;

  const SKEL_LINKS = [[0, 2], [0, 5], [2, 7], [5, 8], [9, 10], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];
  const SKEL_POINTS = [0, 2, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

  let hooks = {
    isInTable: () => false,
    onChanged: () => {},
  };

  let rmdPage = 'home'; // home | motion | posture | water | rest
  let editingKey = null;
  let tickT = null;

  function formatRemain(ms) {
    const sec = Math.ceil(ms / 1000);
    if (sec <= 0) return '即将';
    if (sec < 60) return '不到 1 分钟';
    return `${Math.ceil(ms / 60000)} 分钟`;
  }

  function remainPhrase(ms) {
    const txt = formatRemain(ms);
    if (txt === '即将') return '即将提醒';
    return `再学习 ${txt}后提醒`;
  }

  function camStatus(k) {
    const st = window.Perception ? Perception.state() : { phase: 'idle', quality: 'ok', qualityText: '', liveLabel: '', errorText: '', retryRequired: false };
    const hasCal = Study.hasSharedCalib();
    const modeLabel = Study.S.remind.calib?.mode === 'paper' ? '纸笔学习' : '屏幕阅读';
    if (k === 'posture' && !hasCal) return { text: '需先校准舒适坐姿', cls: 'warn', needCal: true };
    if (st.phase === 'error') return { text: '摄像头未就绪', cls: 'warn', error: st.errorText };
    if (Study.S.status !== 'study') {
      const pauseMap = { rest: '休息中 · 已暂停', away: '暂时离开 · 已暂停', idle: '开始学习后开启' };
      return { text: pauseMap[Study.S.status] || '开始学习后开启', cls: '' };
    }
    if (st.phase === 'starting') return { text: '正在开启摄像头…', cls: '' };
    if (st.quality === 'adjust') return { text: `需要调整 · ${st.qualityText || '请正对摄像头'}`, cls: 'warn' };
    if (k === 'motionCompanion') return { text: '动作陪伴中 · 无需校准', cls: 'ok', liveLabel: st.liveLabel };
    return { text: `坐姿检测中 · ${modeLabel}`, cls: 'ok', liveLabel: st.liveLabel };
  }

  function lifeSummary(k) {
    const r = Study.S.remind;
    const status = Study.S.status;
    if (k === 'water') {
      if (Study.isWaterOffToday()) return '今天已暂停 · 明天恢复';
      const ms = Study.remainingMs('water');
      if (status === 'study') return remainPhrase(ms);
      if (status === 'rest' || status === 'away') {
        const rem = formatRemain(ms);
        return rem === '即将' ? '继续学习后即将提醒' : `继续学习后还剩 ${rem}`;
      }
      return `开始学习后每 ${r.waterMin} 分钟提醒`;
    }
    if (status === 'study') return remainPhrase(Study.remainingMs('rest'));
    if (status === 'rest' || status === 'away') return '下次开始学习时重新计时';
    return `开始学习后每 ${r.restMin} 分钟提醒`;
  }

  function lifeMeta(k) {
    const r = Study.S.remind;
    if (k === 'water') return `每 ${r.waterMin} 分钟 · 今天已记录 ${Study.waterTodayCount()} 次`;
    return `每连续学习 ${r.restMin} 分钟`;
  }

  function renderIntervalEditor(k) {
    const r = Study.S.remind;
    const isCam = k === 'posture';
    const cur = isCam
      ? (r.postureSec || 20)
      : (k === 'water' ? r.waterMin : r.restMin);
    const presets = isCam
      ? [5, 10, 20, 30]
      : (k === 'water' ? [1, 30, 45, 60] : [1, 30, 50, 60]);
    const min = isCam ? 3 : 1;
    const max = isCam ? 300 : 240;
    const unit = isCam ? '秒' : '分';
    const unitLong = isCam ? '秒' : '分钟';

    return `
      <div class="rmd-editor" data-editor="${k}">
        <div class="rmd-presets">
          ${presets.map((v) => `<button type="button" class="chip ${cur === v ? 'on' : ''}" data-preset="${v}">${v} ${unit}</button>`).join('')}
        </div>
        <div class="rmd-custom">
          <input class="num" type="number" min="${min}" max="${max}" value="${cur}" aria-label="自定义${unitLong}">
          <span class="rmd-unit">${unitLong}</span>
          <button type="button" class="btn sm primary" data-apply-val="${k}">确定</button>
          <button type="button" class="btn sm ghost" data-cancel-val="${k}">取消</button>
        </div>
      </div>`;
  }

  function renderLifeCard(k, title, icName) {
    const r = Study.S.remind;
    const on = !!r[k];
    const open = on && expandedKey === k;
    const summary = on ? lifeSummary(k) : '';
    const offToday = k === 'water' && Study.isWaterOffToday();

    return `
      <div class="rmd-card ${on ? 'is-on' : ''} ${open ? 'is-open' : ''}">
        <div class="rmd-head" data-card-head="${k}">
          <div class="rmd-title-wrap">
            ${icon(icName, 'sm rmd-ic')}
            <div class="rmd-title-col">
              <div class="rmd-title-row">
                <b>${title}</b>
                ${on ? icon(open ? 'chev-up' : 'chev-down', 'xs rmd-chev') : ''}
              </div>
              ${on && !open ? `<div class="rmd-subline">${esc(summary)}</div>` : ''}
            </div>
          </div>
          ${sw(on, `data-sw="${k}" aria-label="${title}开关"`)}
        </div>
        ${open ? `
          <div class="rmd-body">
            <div class="rmd-main">${esc(summary)}</div>
            <div class="rmd-meta">${esc(lifeMeta(k))}</div>
            <div class="rmd-actions">
              ${offToday ? `<button type="button" class="btn sm primary" data-restore-water="1">现在恢复</button>` : ''}
              <button type="button" class="btn sm rmd-btn" data-edit-val="${k}">${icon('sliders', 'xs')}调整间隔</button>
            </div>
            ${editingKey === k ? renderIntervalEditor(k) : ''}
          </div>` : ''}
      </div>`;
  }

  function renderCompanionCard() {
    const r = Study.S.remind;
    const on = !!r.motionCompanion;
    const open = on && expandedKey === 'motionCompanion';
    const status = on ? camStatus('motionCompanion') : null;
    const st = window.Perception ? Perception.state() : { phase: 'idle', retryRequired: false };
    const showRetry = on && (st.phase === 'error' || st.retryRequired);

    return `
      <div class="rmd-card ${on ? 'is-on' : ''} ${open ? 'is-open' : ''}">
        <div class="rmd-head" data-card-head="motionCompanion">
          <div class="rmd-title-wrap">
            ${icon('hand', 'sm rmd-ic')}
            <div class="rmd-title-col">
              <div class="rmd-title-row">
                <b>动作陪伴</b>
                ${on ? icon(open ? 'chev-up' : 'chev-down', 'xs rmd-chev') : ''}
              </div>
              <div class="rmd-subline ${on && !open ? status.cls : ''}">${esc(on && !open ? status.text : '挥手、伸懒腰、托腮互动 · 无需校准')}</div>
            </div>
          </div>
          ${sw(on, 'data-sw="motionCompanion" aria-label="动作陪伴开关"')}
        </div>
        ${open ? `
          <div class="rmd-body">
            <div class="rmd-main ${status.cls}">${esc(status.text)}</div>
            <div class="rmd-meta">${esc(status.error || '看山只响应你的自然动作，不评判专注度；讨论桌中举手同步举手（保持闭麦）。')}</div>
            ${status.liveLabel ? `<div class="rmd-live">当前识别：${esc(status.liveLabel)}</div>` : ''}
            <div class="rmd-subopts">
              <div class="rmd-subrow">
                <span><b>举杯喝水提示</b><small>识别举杯后先问你，点确认才记一次</small></span>
                ${sw(r.drinkDetect !== false, 'data-subsw="drinkDetect" aria-label="举杯喝水提示开关"')}
              </div>
              <div class="rmd-subrow">
                <span><b>离座建议（默认关）</b><small>起身较久提示暂停，离开超 2 分钟回座询问是否计入时长</small></span>
                ${sw(!!r.leaveSuggest, 'data-subsw="leaveSuggest" aria-label="离座建议开关"')}
              </div>
            </div>
            ${showRetry ? `<div class="rmd-actions"><button type="button" class="btn sm ghost" data-retry="1">重试开启</button></div>` : ''}
          </div>` : ''}
      </div>`;
  }

  function renderPerceptionCard(k, title, icName) {
    const r = Study.S.remind;
    const on = !!r[k];
    const open = on && expandedKey === k;
    const status = on ? camStatus(k) : null;
    const modeLabel = r.calib?.mode === 'paper' ? '纸笔学习' : '屏幕阅读';
    const sec = r.postureSec || 20;
    const ruleText = `持续偏离约 ${sec} 秒轻提醒`;
    const st = window.Perception ? Perception.state() : { phase: 'idle', retryRequired: false };
    const showRetry = on && (st.phase === 'error' || st.retryRequired);

    return `
      <div class="rmd-card ${on ? 'is-on' : ''} ${open ? 'is-open' : ''}">
        <div class="rmd-head" data-card-head="${k}">
          <div class="rmd-title-wrap">
            ${icon(icName, 'sm rmd-ic')}
            <div class="rmd-title-col">
              <div class="rmd-title-row">
                <b>${title}</b>
                ${on ? icon(open ? 'chev-up' : 'chev-down', 'xs rmd-chev') : ''}
              </div>
              <div class="rmd-subline ${on && !open ? status.cls : ''}">${esc(on && !open ? status.text : '需先校准舒适坐姿 · 仅自己可见')}</div>
            </div>
          </div>
          ${sw(on, `data-sw="${k}" aria-label="${title}开关"`)}
        </div>
        ${open ? `
          <div class="rmd-body">
            <div class="rmd-main ${status.cls}">${esc(status.text)}</div>
            <div class="rmd-meta">${esc(status.error || (status.needCal ? '尚未记录你的舒适坐姿基准' : `当前基准：${modeLabel} · ${ruleText}`))}</div>
            ${status.liveLabel ? `<div class="rmd-live">当前识别：${esc(status.liveLabel)}</div>` : ''}
            <div class="rmd-actions">
              <button type="button" class="btn sm rmd-btn" data-cal="${k}">${status.needCal ? '校准舒适坐姿' : '重新校准'}</button>
              <button type="button" class="btn sm rmd-btn" data-edit-val="${k}">${icon('sliders', 'xs')}调整间隔</button>
              ${showRetry ? `<button type="button" class="btn sm ghost" data-retry="1">重试开启</button>` : ''}
            </div>
            ${editingKey === k ? renderIntervalEditor(k) : ''}
          </div>` : ''}
      </div>`;
  }

  function drawSkeleton(canvas, points, w, h) {
    if (!canvas) return;
    const pen = canvas.getContext('2d');
    if (!pen) return;
    if (!points || !points.length || !w || !h) {
      pen.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    pen.clearRect(0, 0, w, h);

    const scale = Math.max(0.8, w / 640);
    const seen = (q) => q && (q.visibility ?? 1) > 0.45 && q.x >= -0.02 && q.x <= 1.02 && q.y >= -0.02 && q.y <= 1.02;

    pen.save();
    pen.lineWidth = 2.4 * scale;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.shadowColor = 'rgba(15, 25, 45, 0.7)';
    pen.shadowBlur = 3 * scale;
    pen.strokeStyle = 'rgba(122, 162, 255, 0.92)';

    for (const [a, b] of SKEL_LINKS) {
      if (!seen(points[a]) || !seen(points[b])) continue;
      pen.beginPath();
      pen.moveTo(points[a].x * w, points[a].y * h);
      pen.lineTo(points[b].x * w, points[b].y * h);
      pen.stroke();
    }
    for (const i of SKEL_POINTS) {
      const q = points[i];
      if (!seen(q)) continue;
      pen.beginPath();
      pen.arc(q.x * w, q.y * h, (i <= 10 ? 2.6 : 4.1) * scale, 0, Math.PI * 2);
      pen.fillStyle = (i === 15 || i === 16) ? '#fcd34d' : '#eef2f8';
      pen.fill();
      pen.strokeStyle = '#18202c';
      pen.lineWidth = 1.15 * scale;
      pen.stroke();
    }
    pen.restore();
  }

  function applyValue(k, val) {
    if (k === 'posture') Study.setRemindSeconds(k, val);
    else Study.setRemindInterval(k, val);
    editingKey = null;
    renderPanel();
    toast('提醒间隔已更新');
  }

  function stopTicker() {
    clearInterval(tickT);
    tickT = null;
  }

  function startTicker() {
    if (tickT) return;
    tickT = setInterval(() => {
      if (current() !== 'remind') {
        stopTicker();
        return;
      }
      if (!editingKey) renderPanel();
    }, 1000);
  }

  function openCalibration(targetType, then) {
    let mode = Study.S.remind.calib?.mode || 'screen';
    let doneOnce = false;
    const finish = (ok) => {
      if (doneOnce) return;
      doneOnce = true;
      then && then(ok);
    };

    modal(
      `<h2>${icon('camera')}校准舒适坐姿</h2>
      <p class="sub">先选择当前学习方式，再保持舒适姿势。此基准仅用于坐姿提醒（动作陪伴无需校准）；换姿势或切纸笔可随时重新校准。</p>
      <label class="lab">学习方式</label>
      <div class="radios" id="cm"><button type="button" data-m="screen">屏幕阅读</button><button type="button" data-m="paper">纸笔学习</button></div>
      <div class="cam" id="cam">
        <video id="calVid" muted playsinline hidden></video>
        <canvas id="calSkel" class="cam-skel" hidden></canvas>
        <div class="cam-hud">${icon('camera')}<span id="calText">正在准备摄像头和本机模型…</span><span class="tag" id="calBadge">本机处理</span></div>
      </div>
      <div class="prog" id="prog" hidden><i></i></div>
      <div class="note">画面只在本机处理，不上传、不发给朋友；不提供医学诊断。画面过暗、遮挡或摄像头移动时会显示“需要调整”并暂停判断。</div>
      <div class="foot"><button type="button" class="btn" data-x="cancel">取消</button><button type="button" class="btn primary" data-x="go" disabled>准备中…</button></div>`,
      (m, close) => {
        const camBox = $('#cam', m);
        const vid = $('#calVid', m);
        const skel = $('#calSkel', m);
        const hudIc = $('.cam-hud .ic', m);
        const calText = $('#calText', m);
        const calBadge = $('#calBadge', m);
        const pr = $('#prog', m);
        const prBar = $('i', pr);
        const goBtn = $('[data-x=go]', m);
        let ready = false;
        let latestValid = false;
        let sampling = false;

        const paint = () => $$('#cm button', m).forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
        paint();
        $('#cm', m).onclick = (e) => {
          if (sampling) return;
          const b = e.target.closest('button');
          if (b) { mode = b.dataset.m; paint(); }
        };
        $('[data-x=cancel]', m).onclick = () => { close(); finish(false); };

        const updateHud = (info) => {
          if (!m.isConnected) return;
          ready = !!info.ready;
          latestValid = !!info.valid;
          sampling = !!info.sampling;

          if (info.phase === 'error') {
            camBox.classList.remove('live');
            vid.hidden = true;
            skel.hidden = true;
            drawSkeleton(skel, null, 0, 0);
            if (hudIc) hudIc.style.display = '';
            calText.textContent = info.errorText || '无法开启摄像头，请检查权限后重试。';
            calBadge.className = 'tag warn';
            calBadge.textContent = '不可用';
            pr.hidden = true;
            goBtn.disabled = true;
            goBtn.textContent = '摄像头不可用';
            $$('#cm button', m).forEach((b) => (b.disabled = false));
            return;
          }

          if (info.phase === 'running' && ready) {
            camBox.classList.add('live');
            vid.hidden = false;
            skel.hidden = false;
            drawSkeleton(skel, info.points, info.videoWidth, info.videoHeight);
            if (hudIc) hudIc.style.display = 'none';
            calText.textContent = '';
            calBadge.className = `tag ${latestValid ? 'ok' : 'warn'}`;
            const postureHint = info.posture && info.posture !== '观察中' ? ` · ${info.posture}` : '';
            calBadge.textContent = sampling
              ? (latestValid ? '请保持舒适姿势…' : '请让头肩清晰入镜…')
              : (latestValid ? `头肩清晰${postureHint} · 可开始校准` : (info.qualityLabel || '请让头肩入镜'));
            if (sampling) {
              pr.hidden = false;
              prBar.style.width = Math.round((info.calibration || 0) * 100) + '%';
              goBtn.disabled = true;
              goBtn.textContent = '校准中…';
              $$('#cm button', m).forEach((b) => (b.disabled = true));
            } else {
              goBtn.disabled = false;
              goBtn.textContent = '开始校准';
            }
            return;
          }

          camBox.classList.remove('live');
          vid.hidden = true;
          skel.hidden = true;
          if (hudIc) hudIc.style.display = '';
          calText.textContent = info.qualityLabel || '正在开启摄像头…';
          calBadge.className = 'tag';
          calBadge.textContent = '本机处理';
          goBtn.disabled = true;
          goBtn.textContent = '准备中…';
        };

        goBtn.onclick = () => {
          if (!ready) return;
          if (!latestValid) {
            toast('请先让头肩清晰入镜后再开始校准');
            return;
          }
          pr.hidden = false;
          prBar.style.width = '0%';
          Perception.startSampling(mode);
          updateHud({ phase: 'running', ready: true, valid: latestValid, calibration: 0, sampling: true, qualityLabel: '头肩清晰' });
        };

        Perception.beginCalibration({
          mode,
          videoEl: vid,
          onUpdate: updateHud,
          onDone: (ref, savedMode) => {
            Study.setSharedCalib(savedMode, ref);
            if (targetType) {
              Study.S.remind[targetType] = true;
              Study.save();
            }
            close();
            toast(Study.S.status === 'study'
              ? '基准校准完成，已开始检测'
              : '基准校准完成，开始学习后自动启动检测');
            refresh();
            hooks.onChanged?.();
            finish(true);
          },
        });
      },
      '',
      () => {
        window.Perception?.endCalibration();
        finish(false);
      }
    );
  }

  function refresh() {
    if (current() === 'remind' && !editingKey) renderPanel();
  }

  function badgeHTML() {
    const r = Study.S.remind;
    if (r.quietSession) {
      return `<span class="badge">${icon('bell')}安静陪我（本次）</span>`;
    }
    const motionOn = !!r.motionCompanion;
    const postureOn = !!r.posture;
    if (!motionOn && !postureOn) return '';
    const st = window.Perception ? Perception.state() : { phase: 'idle', quality: 'ok', qualityText: '' };
    let warn = false;
    let label = '';

    if (postureOn && !Study.hasSharedCalib() && !motionOn) {
      warn = true;
      label = '坐姿待校准';
    } else if (st.phase === 'error') {
      warn = true;
      label = '摄像头未就绪';
    } else if (Study.S.status !== 'study') {
      const pauseMap = {
        rest: '休息中 · 已暂停',
        away: '暂时离开 · 已暂停',
        idle: '摄像头陪伴已就绪',
      };
      label = pauseMap[Study.S.status] || pauseMap.idle;
    } else if (st.phase === 'starting') {
      label = '正在开启摄像头…';
    } else if (st.quality === 'adjust') {
      warn = true;
      label = `需要调整 · ${st.qualityText || '请正对摄像头'}`;
    } else if (motionOn && postureOn && Study.hasSharedCalib()) {
      label = '动作与坐姿 · 仅本机处理';
    } else if (motionOn) {
      label = '动作陪伴中 · 仅本机处理';
    } else {
      label = '坐姿检测中 · 仅本机处理';
    }
    return `<span class="badge ${warn ? 'warn' : ''}">${icon('camera')}${esc(label)}</span>`;
  }

  register('remind', {
    title: '陪伴',
    icon: 'bell',
    onClose() {
      stopTicker();
      rmdPage = 'home';
      editingKey = null;
    },
    render(el) {
      const r = Study.S.remind;
      const hasCal = Study.hasSharedCalib();
      const calMode = r.calib?.mode === 'paper' ? '纸笔' : '屏幕';
      const st = window.Perception ? Perception.state() : { phase: 'idle', retryRequired: false, liveLabel: '' };

      if (rmdPage === 'home') {
        const motionVal = r.motionCompanion ? (Study.S.status === 'study' ? '陪伴中' : '已开启') : '未开启';
        const postureVal = !r.posture ? '未开启' : (!hasCal ? '待校准' : `${r.postureSec || 20}秒`);
        const waterVal = !r.water ? '未开启' : (Study.isWaterOffToday() ? '今日暂停' : `每${r.waterMin}分`);
        const restVal = !r.rest ? '未开启' : `每${r.restMin}分`;

        el.innerHTML = `
          <div class="rmd-apple-bar">
            <span class="tag ok">${icon('camera', 'xs')}本机识别 · 画面不上传</span>
            <button type="button" class="rm-inline-edit" data-cal="posture">${hasCal ? `已校准(${calMode})` : '校准坐姿'}</button>
          </div>

          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-ic slate">${icon('moon', 'sm')}</span>
              <span class="ag-lbl">安静陪我（本次）</span>
              ${sw(!!r.quietSession, 'data-quiet="1" aria-label="本次安静陪我开关"')}
            </div>
          </div>

          <div class="rm-tier-h"><span>本机视觉陪伴</span></div>
          <div class="apple-group">
            <button type="button" class="ag-row" data-rpage="motion">
              <span class="ag-ic blue">${icon('hand', 'sm')}</span>
              <span class="ag-lbl">动作陪伴</span>
              <span class="ag-val ${r.motionCompanion ? 'is-on' : ''}">${motionVal}</span>
              ${icon('chev-right', 'xs')}
            </button>
            <button type="button" class="ag-row" data-rpage="posture">
              <span class="ag-ic amber">${icon('posture', 'sm')}</span>
              <span class="ag-lbl">坐姿提醒</span>
              <span class="ag-val ${r.posture ? 'is-on' : ''}">${postureVal}</span>
              ${icon('chev-right', 'xs')}
            </button>
          </div>

          <div class="rm-tier-h"><span>定时关怀</span></div>
          <div class="apple-group">
            <button type="button" class="ag-row" data-rpage="water">
              <span class="ag-ic cyan">${icon('cup', 'sm')}</span>
              <span class="ag-lbl">喝水提醒</span>
              <span class="ag-val ${r.water ? 'is-on' : ''}">${waterVal}</span>
              ${icon('chev-right', 'xs')}
            </button>
            <button type="button" class="ag-row" data-rpage="rest">
              <span class="ag-ic green">${icon('stretch', 'sm')}</span>
              <span class="ag-lbl">休息提醒</span>
              <span class="ag-val ${r.rest ? 'is-on' : ''}">${restVal}</span>
              ${icon('chev-right', 'xs')}
            </button>
          </div>
          <p class="apple-foot-note">视觉识别仅在本地运行，画面从不上传。</p>`;
      } else if (rmdPage === 'motion') {
        const status = r.motionCompanion ? camStatus('motionCompanion') : null;
        const showRetry = r.motionCompanion && (st.phase === 'error' || st.retryRequired);
        el.innerHTML = `
          <div class="sub-nav">
            <button type="button" class="sub-back" data-rpage="home">${icon('chev-left', 'xs')}陪伴</button>
            <b>动作陪伴</b>
            <span></span>
          </div>
          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-lbl">开启动作陪伴</span>
              ${sw(!!r.motionCompanion, 'data-sw="motionCompanion" aria-label="动作陪伴开关"')}
            </div>
            ${r.motionCompanion ? `<div class="ag-info-row"><span>当前状态</span><b class="${status.cls}">${esc(status.text)}</b></div>` : ''}
            ${r.motionCompanion && status.liveLabel ? `<div class="ag-info-row"><span>实时识别</span><b>${esc(status.liveLabel)}</b></div>` : ''}
          </div>
          <p class="apple-foot-note">无需校准即可使用：挥手回应、伸懒腰轻关怀、托腮静默陪伴、环境变暗护眼开灯提醒，以及讨论间举手与闭麦点头。看山只响应自然动作，不评判专注度。</p>

          <div class="rm-tier-h"><span>联动选项</span></div>
          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-lbl">举杯喝水提示</span>
              ${sw(r.drinkDetect !== false, 'data-subsw="drinkDetect" aria-label="举杯喝水提示"')}
            </div>
            <div class="ag-row static">
              <span class="ag-lbl">离座与久离时长校正</span>
              ${sw(!!r.leaveSuggest, 'data-subsw="leaveSuggest" aria-label="离座建议"')}
            </div>
          </div>
          <p class="apple-foot-note">举杯仅询问确认，未点不记入；开启离座建议后，离开超过 2 分钟回座会询问是否从本次学习时长中扣除离开时间。</p>
          ${showRetry ? `<button type="button" class="btn sm block" style="margin-top:10px" data-retry="1">重试开启摄像头</button>` : ''}`;
      } else if (rmdPage === 'posture') {
        const status = r.posture ? camStatus('posture') : null;
        const showRetry = r.posture && (st.phase === 'error' || st.retryRequired);
        el.innerHTML = `
          <div class="sub-nav">
            <button type="button" class="sub-back" data-rpage="home">${icon('chev-left', 'xs')}陪伴</button>
            <b>坐姿提醒</b>
            <span></span>
          </div>
          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-lbl">开启坐姿提醒</span>
              ${sw(!!r.posture, 'data-sw="posture" aria-label="坐姿提醒开关"')}
            </div>
            <button type="button" class="ag-row" data-cal="posture">
              <span class="ag-lbl">舒适坐姿基准</span>
              <span class="ag-val">${hasCal ? `已校准 (${calMode})` : '去校准'}</span>
              ${icon('chev-right', 'xs')}
            </button>
            <button type="button" class="ag-row" data-edit-val="posture">
              <span class="ag-lbl">持续偏离触发时长</span>
              <span class="ag-val">${r.postureSec || 20} 秒</span>
              ${icon('chev-right', 'xs')}
            </button>
          </div>
          ${editingKey === 'posture' ? `<div class="apple-group ag-pad" style="margin-top:8px">${renderIntervalEditor('posture')}</div>` : ''}
          ${r.posture ? `
            <div class="apple-group" style="margin-top:10px">
              <div class="ag-info-row"><span>当前状态</span><b class="${status.cls}">${esc(status.text)}</b></div>
              ${status.liveLabel ? `<div class="ag-info-row"><span>实时识别</span><b>${esc(status.liveLabel)}</b></div>` : ''}
            </div>` : ''}
          <p class="apple-foot-note">看山会温和示范并提醒坐姿，画面仅在本地处理</p>
          ${showRetry ? `<button type="button" class="btn sm block" style="margin-top:10px" data-retry="1">重试开启摄像头</button>` : ''}`;
      } else if (rmdPage === 'water') {
        const offToday = Study.isWaterOffToday();
        el.innerHTML = `
          <div class="sub-nav">
            <button type="button" class="sub-back" data-rpage="home">${icon('chev-left', 'xs')}陪伴</button>
            <b>喝水提醒</b>
            <span></span>
          </div>
          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-lbl">开启喝水提醒</span>
              ${sw(!!r.water, 'data-sw="water" aria-label="喝水提醒开关"')}
            </div>
            <button type="button" class="ag-row" data-edit-val="water">
              <span class="ag-lbl">提醒间隔</span>
              <span class="ag-val">每 ${r.waterMin} 分钟</span>
              ${icon('chev-right', 'xs')}
            </button>
            <div class="ag-info-row"><span>今日已确认喝水</span><b>${Study.waterTodayCount()} 次</b></div>
            ${r.water ? `<div class="ag-info-row"><span>下次提醒</span><b>${esc(lifeSummary('water'))}</b></div>` : ''}
          </div>
          ${editingKey === 'water' ? `<div class="apple-group ag-pad" style="margin-top:8px">${renderIntervalEditor('water')}</div>` : ''}
          ${offToday ? `<button type="button" class="btn sm primary block" style="margin-top:10px" data-restore-water="1">现在恢复今日喝水提醒</button>` : ''}
          <p class="apple-foot-note">按实际有效学习时长累计；也可直接点击桌面水杯或在动作陪伴下举杯确认，10 秒内自动去重防误记。</p>`;
      } else {
        el.innerHTML = `
          <div class="sub-nav">
            <button type="button" class="sub-back" data-rpage="home">${icon('chev-left', 'xs')}陪伴</button>
            <b>休息提醒</b>
            <span></span>
          </div>
          <div class="apple-group">
            <div class="ag-row static">
              <span class="ag-lbl">开启休息提醒</span>
              ${sw(!!r.rest, 'data-sw="rest" aria-label="休息提醒开关"')}
            </div>
            <button type="button" class="ag-row" data-edit-val="rest">
              <span class="ag-lbl">连续学习提醒间隔</span>
              <span class="ag-val">每 ${r.restMin} 分钟</span>
              ${icon('chev-right', 'xs')}
            </button>
            <div class="ag-row static">
              <span class="ag-lbl">与喝水同时到期时合并</span>
              ${sw(r.merge !== false, 'data-subsw="merge" aria-label="合并提醒开关"')}
            </div>
            ${r.rest ? `<div class="ag-info-row"><span>下次提醒</span><b>${esc(lifeSummary('rest'))}</b></div>` : ''}
          </div>
          ${editingKey === 'rest' ? `<div class="apple-group ag-pad" style="margin-top:8px">${renderIntervalEditor('rest')}</div>` : ''}
          <p class="apple-foot-note">正在输入文字、探索看山冰原或在讨论间开麦发言时，提醒会自动暂缓队列，等退出后再温和弹出。</p>`;
      }

      stopKeys(el);
      startTicker();

      $$('[data-rpage]', el).forEach((b) => {
        b.onclick = () => {
          rmdPage = b.dataset.rpage;
          editingKey = null;
          renderPanel();
        };
      });

      $('[data-quiet]', el) && ($('[data-quiet]', el).onclick = (e) => {
        e.stopPropagation();
        r.quietSession = !r.quietSession;
        Study.save();
        if (r.quietSession) window.Reminder?.dismiss();
        toast(r.quietSession ? '已开启安静陪我，本次不再弹出提醒' : '已恢复本次学习提醒');
        renderPanel();
        hooks.onChanged?.();
      });

      $$('[data-subsw]', el).forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const k = b.dataset.subsw;
          if (k === 'drinkDetect') r.drinkDetect = r.drinkDetect === false ? true : false;
          else if (k === 'leaveSuggest') r.leaveSuggest = !r.leaveSuggest;
          else if (k === 'merge') r.merge = r.merge === false ? true : false;
          Study.save();
          window.Perception?.sync();
          renderPanel();
        };
      });

      $$('[data-sw]', el).forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const k = b.dataset.sw;
          if (k === 'posture' && !r.posture && !Study.hasSharedCalib()) {
            return openCalibration('posture');
          }
          r[k] = !r[k];
          Study.save();
          editingKey = null;
          if (k === 'posture' || k === 'motionCompanion') {
            r[k] ? window.Perception?.retry() : window.Perception?.sync();
          }
          renderPanel();
          hooks.onChanged?.();
        };
      });

      $$('[data-edit-val]', el).forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const k = b.dataset.editVal;
          editingKey = editingKey === k ? null : k;
          renderPanel();
          const inp = $('.rmd-custom input', el);
          if (inp) { inp.focus(); inp.select(); }
        };
      });

      $$('[data-preset]', el).forEach((b) => {
        b.onclick = () => {
          const k = b.closest('[data-editor]')?.dataset.editor;
          if (k) applyValue(k, +b.dataset.preset);
        };
      });

      $$('[data-apply-val]', el).forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.applyVal;
          const inp = $(`[data-editor="${k}"] input`, el);
          if (inp) applyValue(k, +inp.value);
        };
      });

      $$('[data-cancel-val]', el).forEach((b) => {
        b.onclick = () => {
          editingKey = null;
          renderPanel();
        };
      });

      $$('[data-editor] input', el).forEach((inp) => {
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const k = inp.closest('[data-editor]')?.dataset.editor;
            if (k) applyValue(k, +inp.value);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            editingKey = null;
            renderPanel();
          }
        });
      });

      $$('[data-restore-water]', el).forEach((b) => {
        b.onclick = () => {
          Study.restoreWaterToday();
          renderPanel();
          toast('已恢复今天喝水提醒');
        };
      });

      $$('[data-cal]', el).forEach((b) => {
        b.onclick = () => openCalibration(b.dataset.cal);
      });

      $$('[data-retry]', el).forEach((b) => {
        b.onclick = () => window.Perception?.retry();
      });
    },
  });

  function init(nextHooks = {}) {
    hooks = { ...hooks, ...nextHooks };
  }

  return {
    init,
    refresh,
    openCalibration,
    badgeHTML,
  };
})();
