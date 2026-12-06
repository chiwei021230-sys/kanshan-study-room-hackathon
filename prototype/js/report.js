/* 学习日历与完整报告一体化视图（v9：从笔记抽屉拆出，由底部日历按钮与结束战报直接打开）
 * - 左栏：可视化月历热力格 / 本周柱状图，点任意一天右侧立即切换当日完整报告
 * - 右栏：专注时长 & 身体照顾图形卡、6:00-24:00 可视时间轴、可筛选当日产出与本趟回顾（点卡片直达原笔记/纪要）
 */
window.Report = (function () {
  const { $, $$, esc, icon, clock, date, toast, modal, current } = UI;
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const shift = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const WEEK_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

  let calMode = 'month';   // 'month' | 'week'
  let dayK = Study.today();
  let monthOff = 0;
  let outFilter = 'all';   // 'all' | 'note' | 'ai' | 'rev'
  let isModalOpen = false;
  let closeModalFn = null;

  function getS() {
    if (!Array.isArray(Study.S.remindLog)) Study.S.remindLog = [];
    if (!Array.isArray(Study.S.reviews)) Study.S.reviews = [];
    return Study.S;
  }

  /* 仅在演示模式下生成过去日期的示例数据；空白个人模式绝不虚构历史 */
  function demo(k) {
    if (!Study.isDemo() || k >= Study.today()) return null;
    let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const r = (n) => { h = (h * 9301 + 49297) % 233280; return Math.floor((h / 233280) * n); };
    const dow = parse(k).getDay();
    if (r(10) < 2) return { ms: 0, water: 0, rem: null, demo: true };
    const off = r(10) < 3 || dow === 0;
    const pn = r(4), fine = pn ? r(pn + 1) : 0;
    return { ms: (35 + r(140)) * 60000, water: 1 + r(5), rem: off ? null : { posture: pn, fine }, rest: 1 + r(3), demo: true };
  }

  function dayData(k) {
    const S = getS();
    const isToday = k === Study.today();
    if (!isToday) {
      const real = S.days[k] || 0;
      const waterReal = (S.remind.waterLog || []).filter((x) => x.d === k).length;
      const logs = S.remindLog.filter((x) => x.d === k);
      const sess = (S.history || []).filter((h) => keyOf(new Date(h.start)) === k);
      if (real > 0 || waterReal > 0 || logs.length || !Study.isDemo()) {
        return {
          ms: real,
          water: waterReal,
          demo: false,
          sess,
          rem: logs.length ? { posture: logs.filter((x) => x.type === 'posture').length, fine: logs.filter((x) => x.type === 'posture' && x.act === 'fine').length } : null,
        };
      }
      return demo(k) || { ms: 0, water: 0, rem: null, demo: false };
    }

    const logs = S.remindLog.filter((x) => x.d === k);
    const postureLogs = logs.filter((x) => x.type === 'posture');
    const postureTracked = !!(S.remind.posture || postureLogs.length);
    const waterList = Study.waterTodayList();
    const sess = (S.history || []).filter((h) => keyOf(new Date(h.start)) === k);
    return {
      ms: Study.todayTotal(),
      water: waterList.length,
      waterList,
      demo: false,
      sess,
      rem: postureTracked ? { posture: postureLogs.length, fine: postureLogs.filter((x) => x.act === 'fine').length, postureOn: !!S.remind.posture } : null,
      rest: logs.filter((x) => x.type === 'rest').length,
    };
  }

  const dayOf = (t) => keyOf(new Date(t || Date.now()));

  function outputs(k) {
    const S = getS();
    const notes = (window.DeskNotes ? DeskNotes.listByDay(k) : []).map((n) => ({
      at: n.at,
      group: 'note',
      kind: 'note',
      id: n.id,
      t: n.title || n.text || '',
      sub: n.source ? `出处：${n.source}` : '',
      tag: n.kind === 'clip' ? '检索摘录' : (n.kind === 'board' ? '便签收藏' : '随手记'),
    }));
    const sums = (S.summaries || []).filter((s) => dayOf(s.at) === k).map((s) => ({
      at: s.at,
      group: 'ai',
      kind: 'sum',
      id: s.id,
      t: s.title || '问题小结',
      sub: s.core?.[0]?.t || '',
      tag: '问题小结',
    }));
    const mins = (S.minutes || []).filter((m) => dayOf(m.at) === k).map((m) => ({
      at: m.at,
      group: 'ai',
      kind: 'min',
      id: m.id,
      t: m.topic || '讨论纪要',
      sub: m.summary || '',
      tag: m.sourceType === 'room_chat' ? '房聊精华' : '讨论纪要',
    }));
    const revs = (S.reviews || []).filter((r) => dayOf(r.at) === k).map((r) => ({
      at: r.at,
      group: 'rev',
      kind: 'rev',
      id: r.id,
      t: `${clock(r.start || r.at)} – ${clock(r.end || r.at)} · ${hm(r.ms || 0)}`,
      sub: r.reflection || r.nextAnchor || (r.tasks?.[0]?.text || '完成一趟专注'),
      waterCount: r.waterCount || 0,
      tag: '本趟回顾',
    }));
    return [...notes, ...sums, ...mins, ...revs].sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  const hm = (ms) => {
    const m = Math.round((ms || 0) / 60000);
    if (m <= 0) return ms > 0 ? '不到 1m' : '0m';
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  };

  function calcStreak() {
    let streak = 0;
    let cur = Study.today();
    for (let i = 0; i < 90; i++) {
      const d = dayData(cur);
      if (d.ms > 0) streak += 1;
      else if (i > 0) break;
      cur = shift(cur, -1);
    }
    return streak;
  }

  /* 当天时间线（6:00–24:00）：仅展示学习段、喝水、坐姿提醒 */
  function dayEvents(k, d) {
    const S = getS();
    const day0 = parse(k).getTime(), at = (h) => day0 + h * 3600000;
    if (k === Study.today() || !d.demo) {
      const blocks = (d.sess || []).map((h) => [h.start, h.end]);
      const water = (S.remind.waterLog || []).filter((x) => x.d === k && x.t).map((x) => x.t);
      const logs = S.remindLog.filter((x) => x.d === k);
      return { blocks, water, posture: logs.filter((x) => x.type === 'posture').map((x) => x.t) };
    }
    let left = d.ms; const blocks = []; const starts = [9.2, 14.5, 20];
    starts.forEach((st, i) => {
      if (left <= 0) return;
      const len = i === starts.length - 1 ? left : Math.min(left, Math.max(1800000, left * 0.45));
      blocks.push([at(st), at(st) + len]);
      left -= len;
    });
    const spread = (n, off) => [...Array(n)].map((_, i) => at(9.5 + off + i * (11 / Math.max(1, n))));
    return { blocks, water: spread(d.water, 0), posture: d.rem ? spread(d.rem.posture, 0.7) : [] };
  }

  function timelineHTML(k, d) {
    const day0 = parse(k).getTime(), H0 = 6, H1 = 24;
    const pct = (t) => Math.max(0, Math.min(100, ((t - day0) / 3600000 - H0) / (H1 - H0) * 100));
    const ev = dayEvents(k, d);
    const mk = (ts, cls, ic) => ts.map((t) => `<span class="tl-m ${cls}" style="left:${pct(t)}%">${icon(ic, 'xs')}</span>`).join('');
    return `
      <div class="cr-tl-card">
        <div class="cr-sec-h">
          <span>专注时段分布</span>
          <small>6:00 – 24:00</small>
        </div>
        <div class="tl">
          <div class="tl-row marks">${mk(ev.water, 'water', 'drop')}${mk(ev.posture, 'posture', 'chair')}</div>
          <div class="tl-bar">${ev.blocks.map(([s, e]) => `<i style="left:${pct(s)}%;width:${Math.max(1.4, pct(e) - pct(s))}%"></i>`).join('')}</div>
          <div class="tl-ax">${[6, 9, 12, 15, 18, 21, 24].map((h) => `<span style="left:${(h - H0) / (H1 - H0) * 100}%">${h}:00</span>`).join('')}</div>
        </div>
      </div>`;
  }

  function monthCalendarHTML() {
    const todayK = Study.today();
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() + monthOff, 1);
    const y = first.getFullYear(), m = first.getMonth();
    const totalDays = new Date(y, m + 1, 0).getDate();
    // 周一优先（0=周一 ... 6=周日）
    const lead = (first.getDay() + 6) % 7;
    let monthMs = 0, studiedDays = 0;

    const cells = [...Array(lead)].map(() => '<span class="cr-cal-pad"></span>');
    for (let i = 1; i <= totalDays; i++) {
      const k = keyOf(new Date(y, m, i));
      const fut = k > todayK;
      const d = fut ? null : dayData(k);
      const hasOut = fut ? false : outputs(k).length > 0;
      if (d && d.ms > 0) { monthMs += d.ms; studiedDays += 1; }
      const lv = !d || !d.ms ? 0 : d.ms < 3600000 ? 1 : d.ms < 7200000 ? 2 : 3;
      const isSel = k === dayK;
      const isToday = k === todayK;
      cells.push(`
        <button type="button" class="cr-cal-cell lv${lv} ${isToday ? 'is-today' : ''} ${isSel ? 'is-sel' : ''}" ${fut ? 'disabled' : `data-crday="${k}"`} title="${d ? hm(d.ms) : ''}">
          <b>${i}</b>
          ${hasOut ? '<i class="cr-dot" aria-hidden="true"></i>' : ''}
        </button>`);
    }

    return `
      <div class="cr-cal-nav">
        <button type="button" class="icon-btn sm" id="crPrevM" title="上个月">${icon('chev-left', 'sm')}</button>
        <b>${y} 年 ${m + 1} 月</b>
        <div class="cr-cal-nav-r">
          ${monthOff !== 0 || dayK !== todayK ? `<button type="button" class="btn sm ghost" id="crGoToday">今天</button>` : ''}
          <button type="button" class="icon-btn sm" id="crNextM" ${monthOff >= 0 ? 'disabled' : ''} title="下个月">${icon('chev-right', 'sm')}</button>
        </div>
      </div>
      <div class="cr-cal-wk">${['一', '二', '三', '四', '五', '六', '日'].map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="cr-cal-grid">${cells.join('')}</div>
      <div class="cr-cal-leg">
        <span><i class="lv1"></i>&lt;1h</span>
        <span><i class="lv2"></i>1–2h</span>
        <span><i class="lv3"></i>&gt;2h</span>
        <span><i class="dot"></i>有笔记/纪要</span>
      </div>
      <div class="cr-month-stats">
        <div class="cr-ms-item"><small>本月累计专注</small><b>${hm(monthMs)}</b></div>
        <div class="cr-ms-item"><small>本月专注天数</small><b>${studiedDays} 天</b></div>
      </div>`;
  }

  function weekChartHTML() {
    const todayK = Study.today();
    const days = [...Array(7)].map((_, i) => {
      const k = shift(todayK, i - 6);
      const dt = parse(k);
      return { k, num: dt.getDate(), w: WEEK_NAMES[dt.getDay()], ...dayData(k), outCnt: outputs(k).length };
    });
    const maxMs = Math.max(...days.map((d) => d.ms), 30 * 60000);
    const weekTotal = days.reduce((s, d) => s + d.ms, 0);
    const weekDays = days.filter((d) => d.ms > 0).length;
    const weekWater = days.reduce((s, d) => s + d.water, 0);

    const hmShort = (ms) => {
      const m = Math.round((ms || 0) / 60000);
      if (m <= 0) return '';
      if (m < 60) return `${m}m`;
      const h = Math.floor(m / 60), rm = m % 60;
      return rm ? `${h}h${rm}` : `${h}h`;
    };

    return `
      <div class="cr-wk-box">
        <div class="cr-sec-h"><span>近 7 天专注分布</span><small>点任意柱子看当日报告</small></div>
        <div class="cr-wk-bars">
          ${days.map((d) => {
            const h = d.ms > 0 ? Math.max(8, Math.round((d.ms / maxMs) * 112)) : 4;
            return `
              <button type="button" class="cr-wk-col ${d.k === dayK ? 'is-sel' : ''} ${d.k === todayK ? 'is-today' : ''}" data-crday="${d.k}" title="${d.num}日 · ${hm(d.ms)}${d.outCnt ? ` · ${d.outCnt} 条产出` : ''}">
                <span class="cr-wk-val">${hmShort(d.ms)}</span>
                <span class="cr-wk-track"><i class="${d.ms > 0 ? 'on' : ''}" style="height:${h}px"></i></span>
                <b>周${d.w}</b>
                <small>${d.num}日${d.outCnt ? '<i class="cr-wk-dot"></i>' : ''}</small>
              </button>`;
          }).join('')}
        </div>
      </div>
      <div class="cr-month-stats">
        <div class="cr-ms-item"><small>近 7 天累计</small><b>${hm(weekTotal)}</b></div>
        <div class="cr-ms-item"><small>专注 / 喝水</small><b>${weekDays} 天 · ${weekWater} 杯</b></div>
      </div>`;
  }

  function rightReportHTML() {
    const S = getS();
    const todayK = Study.today();
    const isToday = dayK === todayK;
    const dt = parse(dayK);
    const d = dayData(dayK);
    const allOut = outputs(dayK);
    const noteCnt = allOut.filter((x) => x.group === 'note').length;
    const aiCnt = allOut.filter((x) => x.group === 'ai').length;
    const revCnt = allOut.filter((x) => x.group === 'rev').length;
    const list = outFilter === 'all' ? allOut : allOut.filter((x) => x.group === outFilter);
    const postureVal = !d.rem ? '未开启' : (d.rem.posture === 0 ? '无提醒' : `${d.rem.posture} 次`);
    const hasCustomTarget = isToday && S.timer?.mode === 'down' && S.timer?.targetMin > 0;
    const targetPct = hasCustomTarget ? Math.min(100, Math.round((d.ms / (S.timer.targetMin * 60000)) * 100)) : Math.min(100, Math.round((d.ms / (120 * 60000)) * 100));

    const kindMeta = {
      note: { ic: 'pen', cls: 'is-note' },
      sum:  { ic: 'sparkle', cls: 'is-ai' },
      min:  { ic: 'mic', cls: 'is-ai' },
      rev:  { ic: 'calendar', cls: 'is-rev' },
    };

    return `
      <div class="cr-day-head">
        <div>
          <h3>${isToday ? '今天 · ' : ''}${dt.getMonth() + 1}月${dt.getDate()}日 周${WEEK_NAMES[dt.getDay()]}${d.demo ? ' <span class="tag">示例</span>' : ''}</h3>
          <small>${d.ms > 0 ? '点左侧日历任意日期可随时切换报告' : '这一天没有专注记录'}</small>
        </div>
        <div class="cr-day-arrows">
          <button type="button" class="icon-btn sm" id="crPrevD" title="前一天">${icon('chev-left', 'sm')}</button>
          <button type="button" class="icon-btn sm" id="crNextD" ${isToday ? 'disabled' : ''} title="后一天">${icon('chev-right', 'sm')}</button>
        </div>
      </div>

      ${d.ms <= 0 && !allOut.length ? `
        <div class="cr-rest-empty">
          <div class="cr-rest-ic">${icon('coffee', 'lg')}</div>
          <b>这一天好好休息了</b>
          <p>没有记录专注时长或笔记产出；点左侧带颜色的日期，即可查看那一天的完整学习报告。</p>
        </div>
      ` : `
        <div class="cr-kpi-row">
          <div class="cr-kpi is-focus">
            <div class="cr-kpi-top">
              <span>${icon('timer', 'xs')} ${isToday ? '今日专注' : '当日专注'}</span>
              ${hasCustomTarget ? `<em class="tag ok">倒计时 ${S.timer.targetMin}m</em>` : ''}
            </div>
            <strong>${hm(d.ms)}</strong>
            <div class="cr-kpi-bar"><i style="width:${d.ms > 0 ? Math.max(8, targetPct) : 0}%"></i></div>
          </div>
          <div class="cr-kpi is-care">
            <div class="cr-kpi-top">
              <span>${icon('drop', 'xs')} 身体照顾</span>
            </div>
            <div class="cr-care-nums">
              <div><b>${d.water}</b><small>次喝水</small></div>
              <i></i>
              <div><b>${postureVal}</b><small>坐姿提醒</small></div>
            </div>
            ${isToday && d.waterList?.length ? `
              <div class="cr-water-undo">
                ${d.waterList.slice(-4).map((w) => `<button type="button" class="chip" data-undo-water="${w.id}" title="点击撤销这次喝水记录">${clock(w.t)} ×</button>`).join('')}
              </div>` : `<small class="cr-care-hint">如实记录，不评判、不打分</small>`}
          </div>
        </div>

        ${timelineHTML(dayK, d)}

        <div class="cr-out-sec">
          <div class="cr-sec-h">
            <span>当日学习产出与回顾</span>
            <div class="cr-out-chips">
              <button type="button" class="chip ${outFilter === 'all' ? 'on' : ''}" data-of="all">全部 ${allOut.length}</button>
              <button type="button" class="chip ${outFilter === 'note' ? 'on' : ''}" data-of="note">笔记 ${noteCnt}</button>
              <button type="button" class="chip ${outFilter === 'ai' ? 'on' : ''}" data-of="ai">纪要 ${aiCnt}</button>
              <button type="button" class="chip ${outFilter === 'rev' ? 'on' : ''}" data-of="rev">回顾 ${revCnt}</button>
            </div>
          </div>
          <div class="cr-out-list">
            ${list.length ? list.map((o) => {
              const km = kindMeta[o.kind] || kindMeta.note;
              if (o.kind === 'rev') {
                return `
                  <div class="cr-out-card ${km.cls}">
                    <span class="cr-oc-ic">${icon(km.ic, 'sm')}</span>
                    <div class="cr-oc-body">
                      <div class="cr-oc-top"><b>${esc(o.t)}</b><span class="tag">${esc(o.tag)}</span></div>
                      <p>${esc(o.sub)}${o.waterCount ? ` · 💧${o.waterCount}` : ''}</p>
                    </div>
                    <button type="button" class="icon-btn sm" data-del-rev="${o.id}" title="删除这条回顾">${icon('trash', 'xs')}</button>
                  </div>`;
              }
              return `
                <button type="button" class="cr-out-card is-jump ${km.cls}" data-jump="${o.kind}:${o.id}">
                  <span class="cr-oc-ic">${icon(km.ic, 'sm')}</span>
                  <div class="cr-oc-body">
                    <div class="cr-oc-top"><b>${esc(o.t.slice(0, 32))}</b><span class="tag">${esc(o.tag)}</span></div>
                    ${o.sub ? `<p>${esc(o.sub.slice(0, 56))}</p>` : `<p>${clock(o.at)} 记录</p>`}
                  </div>
                  ${icon('chev-right', 'xs')}
                </button>`;
            }).join('') : `<div class="cr-out-empty">该分类下暂无记录</div>`}
          </div>
        </div>
      `}
    `;
  }

  function paintModal(m, close) {
    const streak = calcStreak();
    m.classList.add('calrep-modal-shell');
    m.innerHTML = `
      <div class="cr-wrap">
        <div class="cr-top">
          <div class="cr-brand">
            <span class="cr-brand-ic">${icon('calendar', 'sm')}</span>
            <div>
              <h2>学习日历与报告</h2>
              <small>${streak ? `已连续专注 ${streak} 天` : '从今天开始记录你的专注足迹'}</small>
            </div>
          </div>
          <div class="cr-top-r">
            <div class="radios cr-mode-sw">
              <button type="button" data-cm="month" class="${calMode === 'month' ? 'on' : ''}">月历</button>
              <button type="button" data-cm="week" class="${calMode === 'week' ? 'on' : ''}">近7天</button>
            </div>
            <button type="button" class="icon-btn sm" id="crClose" title="关闭">${icon('x', 'sm')}</button>
          </div>
        </div>

        <div class="cr-grid">
          <section class="cr-left">${calMode === 'month' ? monthCalendarHTML() : weekChartHTML()}</section>
          <section class="cr-right">${rightReportHTML()}</section>
        </div>
      </div>`;

    $('#crClose', m).onclick = () => { isModalOpen = false; closeModalFn = null; close(); };
    $$('[data-cm]', m).forEach((b) => {
      b.onclick = () => { calMode = b.dataset.cm; paintModal(m, close); };
    });
    $('#crPrevM', m) && ($('#crPrevM', m).onclick = () => { monthOff -= 1; paintModal(m, close); });
    $('#crNextM', m) && ($('#crNextM', m).onclick = () => { if (monthOff < 0) { monthOff += 1; paintModal(m, close); } });
    $('#crGoToday', m) && ($('#crGoToday', m).onclick = () => { monthOff = 0; dayK = Study.today(); outFilter = 'all'; paintModal(m, close); });
    $('#crPrevD', m) && ($('#crPrevD', m).onclick = () => { dayK = shift(dayK, -1); syncMonthOffset(); outFilter = 'all'; paintModal(m, close); });
    $('#crNextD', m) && ($('#crNextD', m).onclick = () => { if (dayK < Study.today()) { dayK = shift(dayK, 1); syncMonthOffset(); outFilter = 'all'; paintModal(m, close); } });
    $$('[data-crday]', m).forEach((b) => {
      b.onclick = () => { dayK = b.dataset.crday; syncMonthOffset(); outFilter = 'all'; paintModal(m, close); };
    });
    $$('[data-of]', m).forEach((b) => {
      b.onclick = () => { outFilter = b.dataset.of; paintModal(m, close); };
    });
    $$('[data-undo-water]', m).forEach((b) => {
      b.onclick = () => {
        if (Study.undoWater(b.dataset.undoWater)) {
          toast('已撤销一条喝水记录');
          window.App?.renderBar?.();
          paintModal(m, close);
        }
      };
    });
    $$('[data-del-rev]', m).forEach((b) => {
      b.onclick = () => {
        Study.deleteReview(b.dataset.delRev);
        toast('已删除这条回顾');
        paintModal(m, close);
      };
    });
    $$('[data-jump]', m).forEach((b) => {
      b.onclick = () => {
        const [k, id] = b.dataset.jump.split(':');
        isModalOpen = false;
        closeModalFn = null;
        close();
        if (k === 'note') window.DeskNotes?.openTab('notes', id);
        else if (k === 'sum') window.AISummary?.openSummary?.(id);
        else if (k === 'min') window.AISummary?.openMinute?.(id) || window.Minutes?.open?.(id);
      };
    });
  }

  function syncMonthOffset() {
    const now = new Date();
    const dt = parse(dayK);
    monthOff = (dt.getFullYear() - now.getFullYear()) * 12 + (dt.getMonth() - now.getMonth());
    if (monthOff > 0) monthOff = 0;
  }

  function open(modeOrDate) {
    if (modeOrDate === 'week') {
      calMode = 'week';
      dayK = Study.today();
    } else if (modeOrDate && /^\d{4}-\d{2}-\d{2}$/.test(modeOrDate)) {
      dayK = modeOrDate;
      calMode = 'month';
    } else {
      dayK = Study.today();
      calMode = 'month';
    }
    syncMonthOffset();
    outFilter = 'all';
    isModalOpen = true;
    modal('', (m, close) => {
      closeModalFn = close;
      paintModal(m, close);
    }, 'calrep-modal-shell', () => {
      isModalOpen = false;
      closeModalFn = null;
    });
  }

  function refresh() {
    const m = $('#modal');
    const mask = $('#modalMask');
    if (isModalOpen && m && mask && !mask.hidden && closeModalFn) {
      paintModal(m, closeModalFn);
    }
  }

  return {
    open,
    close: () => { if (isModalOpen && closeModalFn) closeModalFn(); },
    refresh,
    log: (type, act) => {
      if (type === 'focus') return;
      const S = getS();
      S.remindLog.push({ d: Study.today(), t: Date.now(), type, act });
      S.remindLog = S.remindLog.slice(-300);
      Study.save();
    },
  };
})();
