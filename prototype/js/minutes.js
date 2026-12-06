/* 讨论桌 AI 记录：麦克风字幕在本机生成，开启记录后才收集发言、调用文本整理接口。 */
window.Minutes = (function () {
  const { $, $$, esc, icon, toast, modal, clock, date, human, stopKeys } = UI;
  const S = Study.S;
  let st = 'off';          // off | consent | recording | paused | generating | done
  let rec = null;          // 当前记录：{ table, sources:{voice,text}, consent:{id:bool|null}, segs:[], gaps:[], from, pausedAt, reason, owner }

  const PROP = { open: 'assets/props/prop-notebook-open.png', done: 'assets/props/prop-notebook-done.png' };
  const state = () => st;
  const ctx = () => rec?.table || lastCtx;
  let lastCtx = null, lastTranscript = null;
  const voiceTarget = table => st === 'recording' && rec?.table === table && rec.sources.voice ? rec : null;

  /* ---------- 桌面道具与状态胶囊 ---------- */
  function pillHTML() {
    const map = {
      off: ['', '未开启 AI 记录'], done: ['', '记录已结束'],
      consent: ['paused', `等待成员同意 ${rec ? Object.values(rec.consent).filter((x) => x).length + '/' + Object.keys(rec.consent).length : ''}`],
      recording: ['on', `正在记录 · ${rec ? clock(rec.from) : ''} 起`],
      paused: ['paused', `已暂停 · ${rec?.reason || ''}`],
      generating: ['', '正在整理纪要…'],
    };
    const [c, t] = map[st];
    return `<span class="recpill ${c}" title="看山只记录这张桌子、授权之后的内容"><i></i>${esc(t)}</span>`;
  }
  function propHTML() {
    const t = Room.table || ctx();
    const saved = t?.id && (st === 'off' || st === 'done') && S.minutes.find(m => m.tableId === t.id);
    if (saved) {
      const label = saved.status === 'transcript' || saved.status === 'insufficient' ? '查看转写原文' : '查看讨论纪要';
      return `<img src="${PROP.done}" alt=""><b>${esc(t.topic)}</b><button type="button" class="btn sm" data-mn="${esc(saved.id)}">${label}</button>`;
    }
    const sub = { off: '合上的记录本 · 未记录', done: '合上的记录本 · 未记录', consent: '记录本已打开 · 笔静止，等待同意', recording: '记录笔正在书写', paused: '笔已放下 · 暂停中', generating: '正在整理纸张…' }[st];
    return `<img src="${st === 'off' || st === 'done' ? PROP.done : PROP.open}" alt=""><b style="font-size:14px">${esc(t?.topic || '')}</b><small>${sub}</small>`;
  }
  const refresh = () => Room.refresh();

  /* ---------- 开启 / 控制（无需全员同意，自己点一下立即开始记录） ---------- */
  function control(table) {
    if (rec && rec.table !== table) return toast('另一处讨论正在记录，请先结束那段记录');
    if (st === 'generating') return toast('正在整理上一段记录，稍等');
    if (st === 'off' || st === 'done') return request(table);
    if (st === 'consent') return startRec();
    modal(`<h2>${icon('book')}${st === 'recording' ? '正在记录' : '记录已暂停'}</h2>
      <p class="sub">${st === 'recording' ? `从 ${clock(rec.from)} 开始，已记录 ${rec.segs.length} 条。` : `暂停原因：${esc(rec.reason)}。`}</p>
      <div class="foot">${st === 'recording' ? '<button class="btn" data-x="pause">暂停</button>' : '<button class="btn" data-x="resume">恢复</button>'}
      <button class="btn" data-x="stop">仅停止</button><button class="btn primary" data-x="gen">停止并生成纪要</button></div>`, (m, close) => {
      $$('[data-x]', m).forEach((b) => (b.onclick = () => { close(); ({ pause: () => pause('手动暂停'), resume, stop: () => stop(false), gen: () => stop(true) })[b.dataset.x](); }));
    });
  }
  function request(table) {
    if (rec || st === 'generating') return toast('请先结束当前记录');
    lastTranscript = null;
    rec = { table, sources: { voice: true, text: true }, consent: {}, segs: [], gaps: [], from: 0, owner: '我', participants: new Set(), n: { U: 0, T: 0 } };
    lastCtx = table;
    table.members.forEach((id) => (rec.consent[id] = true));
    startRec();
  }
  function friendsConsent() { startRec(); }
  function waiting() {
    const ppl = Object.entries(rec.consent);
    modal(`<h2>等待成员同意</h2><p class="sub">全部在桌成员同意后才开始采集；在此之前什么都不会记录。</p>
      <div class="ppl">${ppl.map(([id, v]) => `<div><span class="m-face" style="${UI.face(Room.person(id).outfit)}"></span>${Room.person(id).name}<span class="tag ${v ? 'ok' : ''}">${v ? '已同意' : '等待中'}</span></div>`).join('')}</div>
      <p class="note sim">模拟：<button class="btn sm ghost" data-x="no">让一位朋友拒绝</button></p>
      <div class="foot"><button class="btn" data-x="cancel">取消请求</button><button class="btn primary" data-x="ok">好</button></div>`, (m, close) => {
      $('[data-x=ok]', m).onclick = close;
      $('[data-x=cancel]', m).onclick = () => { close(); st = 'off'; rec = null; refresh(); toast('已取消记录请求'); };
      $('[data-x=no]', m).onclick = () => { close(); const id = ppl.find(([i, v]) => i !== 'me' && !v)?.[0] || ppl.find(([i]) => i !== 'me')?.[0]; declined(id ? Room.person(id).name : '有人'); };
    });
  }
  function declined(name) { st = 'off'; rec = null; refresh(); toast(`${name}拒绝了记录，讨论照常进行，记录保持关闭`); }
  function startRec() { st = 'recording'; rec.from = Date.now(); rec.table.rec = true; if (rec.table.kind === 'room') Room.startRoomTalk(); sys('开始记录（之前的内容不会补录）'); refresh(); toast('AI 记录已开启'); Room.sync(); }
  function pause(reason) { if (st !== 'recording') return; st = 'paused'; rec.pausedAt = Date.now(); rec.reason = reason; sys(`记录暂停：${reason}`); refresh(); }
  function resume() {
    // 恢复需要当前所有在桌成员仍同意
    const pending = rec.table.members.filter((id) => !rec.consent[id]);
    if (pending.length) return toast(`还需要 ${pending.map((id) => Room.person(id).name).join('、')} 同意`);
    rec.gaps.push({ from: rec.pausedAt, to: Date.now() });
    st = 'recording'; rec.reason = ''; sys('记录恢复'); refresh();
  }
  function sys(text) { if (rec) rec.segs.push({ sys: true, text, at: Date.now() }); }

  function append(target, line) {
    const prefix = line.kind === 'voice' ? 'U' : 'T';
    const at = Date.now();
    const seg = { id: prefix + String(++target.n[prefix]).padStart(2, '0'), who: line.who, name: line.name,
      text: line.text, at, kind: line.kind, offset: Math.max(0, Math.min(at, target.to || at) - target.from) };
    target.segs.push(seg);
    target.participants.add(line.name);
    return seg;
  }
  function capture(line, table = Room.table || Room.roomCtx) {
    if (!rec || rec.table !== table || st !== 'recording' || !rec.sources[line.kind]) return;
    append(rec, line);
  }
  function captureVoice(target, text, source) {
    const seg = append(target, { who: 'me', name: '我', kind: 'voice', text });
    if (source) seg.speechEngine = source;
    if (source === 'qwen' || source === 'glm') return;
    const config = Study.S.aiConfig;
    // 片段归属在采集时确定，闭麦时回来的尾句仍属于原来那一轮记录。
    target.formatQueue = (target.formatQueue || Promise.resolve()).then(async () => {
      if (target.noKeyConfig === config && config) return;
      try {
        const response = await fetch('/api/transcript/refine', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ config, text: seg.text }), signal: AbortSignal.timeout(26000),
        });
        const result = await response.json();
        if (result.ok && result.text) { seg.formatted = result.text; seg.formatModel = result.model; target.formatNote = ''; }
        else { target.formatNote = result.reason || '模型整理不可用，已保留原文'; if (result.unconfigured) target.noKeyConfig = config; }
      } catch { target.formatNote = '模型连接失败，已保留识别原文'; }
      if ((rec === target || lastTranscript === target) && Room.table === target.table) Room.refreshTranscript?.();
      if (seg.formatted && S.minutes.some(m => m.segs?.includes(seg))) Study.save();
    }).catch(() => {});
  }
  function onMemberJoin(id, name, table) {
    if (!rec || rec.table !== table || (st !== 'recording' && st !== 'paused')) return;
    rec.consent[id] = true;
    sys(`${name}加入了讨论，后续发言将一并整理`);
  }
  function onMemberLeave() {}

  async function generateMinutes(r, version) {
    const segs = r.segs.filter((s) => !s.sys);
    const base = {
      id: 'm' + Date.now(), version, topic: r.table.topic, link: r.table.link,
      at: r.from, to: r.to, owner: '我', participants: [...r.participants],
      status: 'draft', segs, gaps: r.gaps, edited: {}, removed: [], sourceEngine: 'local',
    };
    if (segs.length < 1) return { ...base, status: 'insufficient', items: {} };

    try {
      const resp = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: r.table.topic,
          participants: [...r.participants],
          segs,
          config: Study.S.aiConfig || {},
        }),
      });
      const data = await resp.json();
      if (data && data.ok && data.items) {
        return { ...base, items: data.items, sourceEngine: `${DiscussionModels[data.provider]?.label || 'AI'} · ${data.model}` };
      }
      if (data?.reason) return { ...build(r, version), modelNote: data.reason };
    } catch (e) {
      // 静态文件打开或网络异常时优雅降级为本地真实转写整理
    }
    return { ...build(r, version), modelNote: '模型服务连接失败，已保留讨论原文' };
  }

  async function stop(generate) {
    if (!rec) return;
    const r = rec;
    if (st === 'paused') r.gaps.push({ from: r.pausedAt, to: Date.now() });
    r.to = Date.now(); r.table.rec = false; r.formatNote ||= '';
    rec = null; st = 'generating'; lastTranscript = r;
    const drained = Room.finishSpeech?.(r.table);
    refresh();
    await drained;
    const segs = r.segs.filter(s => !s.sys);
    const m = generate ? await generateMinutes(r, 1) : {
      id: 'm' + Date.now(), version: 1, topic: r.table.topic, link: r.table.link,
      at: r.from, to: r.to, owner: '我', participants: [...r.participants], status: 'transcript', segs,
      gaps: r.gaps, edited: {}, removed: [], items: {}, sourceEngine: '本机转写原文',
    };
    m.tableId = r.table.id;
    st = 'done'; S.minutes.unshift(m); Study.save(); refresh(); notifyReady(m);
  }
  function finish(table) { if (rec && rec.table === table && (st === 'recording' || st === 'paused')) stop(true); else if (rec?.table === table && st === 'consent') { st = 'off'; rec = null; } }
  function notifyReady(m) {
    $('#railNotes')?.classList.add('has-pip');
    toast(m.status === 'transcript' ? '讨论转写原文已保存到笔记' : m.status === 'insufficient' ? '内容不足，暂不生成结论；已保留记录' : `纪要草稿已生成：「${m.topic}」`, 3600);
    if (UI.current() === 'notes') UI.renderPanel();
    window.DeskNotes?.refreshWorkspace?.();
  }

  /* ---------- 转写视图 ---------- */
  function speechLabel(seg) {
    if (seg.kind === 'text') return '文字';
    if (seg.speechEngine === 'qwen') return '千问转写';
    if (seg.speechEngine === 'glm') return 'GLM 定稿';
    const name = window.RoomMicrophone?.modelNames?.[seg.speechEngine] || '语音原文';
    return seg.formatted ? name + ' · AI 断句' : name;
  }
  function transcriptHTML(table = Room.table || Room.roomCtx) {
    const current = rec?.table === table ? rec : lastTranscript?.table === table ? lastTranscript : null;
    if (!current) return '<div class="msg sys">开启麦克风可查看自己的实时字幕。点底部「AI 转写」后记录本桌新发言，配置的模型用于断句和生成纪要。</div>';
    const rows = current.segs.map(s => s.sys
      ? '<div class="msg sys">' + esc(s.text) + ' · ' + clock(s.at) + '</div>'
      : '<div class="msg"><small><span class="uid">' + esc(s.id) + '</span>' + esc(s.name) + ' · ' + clock(s.at)
        + ' · ' + esc(speechLabel(s)) + '</small><p>' + esc(s.formatted || s.text) + '</p></div>');
    if (current.formatNote) rows.push('<div class="msg sys">' + esc(current.formatNote) + '</div>');
    if (st === 'paused') rows.push('<div class="msg gap">已暂停记录</div>');
    if (!rec) rows.push('<div class="msg sys">' + (st === 'generating' ? '正在整理…' : '此段记录已结束') + '</div>');
    return rows.join('');
  }
  /* ---------- 降级本地智能整理（支持任意真实转写语音/文字，不再只认写死台词） ---------- */
  function build(r, version) {
    const segs = r.segs.filter((s) => !s.sys);
    const ids = (...xs) => xs.filter(Boolean).map((s) => s.id);
    const base = { id: 'm' + Date.now(), version, topic: r.table.topic, link: r.table.link, at: r.from, to: r.to, owner: '我', participants: [...r.participants], status: 'draft', segs, gaps: r.gaps, edited: {}, removed: [], sourceEngine: '本地智能整理' };
    if (segs.length < 1) return { ...base, status: 'insufficient', items: {} };

    const questions = segs.filter((s) => /[？?]|怎么|为什么|能否|是不是/.test(s.text)).map((s) => ({ text: s.text, src: [s.id] }));
    const todos = segs.filter((s) => /明天|晚点|待会|先试|补个|再确认|回头|计划|接下来/.test(s.text)).map((s) => ({ text: s.text, src: [s.id], ownerName: s.name, due: '待跟进' }));
    const disputes = segs.filter((s) => /可能|猜想|还没|不确定|待确认|不过/.test(s.text)).map((s) => ({ text: s.text, src: [s.id], flag: '待验证' }));
    const explains = segs.filter((s) => /例子|比如|因为|所以|原因|发现/.test(s.text)).map((s) => ({ text: s.text, src: [s.id] }));
    const recapText = `围绕「${r.table.topic}」共记录 ${segs.length} 条真实发言（参与：${[...r.participants].join('、') || '我'}）。`;
    const items = {
      recap: [{ text: recapText, src: ids(...segs.slice(0, 3)) }],
      questions: questions.slice(0, 5),
      explain: explains.slice(0, 5),
      conclusions: [{ text: segs.length >= 2 ? '以上要点均来自本场实际转写，如需深度归纳可在「设置 → AI 纪要模型配置」填入 API Key。' : '发言条数较少，已完整保留原文。', src: ids(segs[segs.length - 1]) }],
      disputes: disputes.slice(0, 4),
      todos: todos.slice(0, 4),
      refs: r.table.link ? [{ text: `${r.table.link}（仅附链接）`, src: [] }] : [],
    };
    return { ...base, items };
  }

  /* ---------- 记录面板列表 ---------- */
  function listHTML() {
    $('#railNotes')?.classList.remove('has-pip');
    if (st === 'generating') return '<div class="mcard"><b>正在整理…</b><small>完成后出现在这里</small></div>' + list();
    return list() || '<p class="empty">还没有讨论纪要。<br>在讨论桌或「笔记 → AI 纪要 → 讨论纪要」里请看山记录，结束后会在这里出现。</p>';
  }
  const STATUS = { transcript: ['', '转写原文'], draft: ['warn', 'AI 草稿 · 待核对'], confirmed: ['ok', '已确认'], insufficient: ['', '内容不足'], stale: ['warn', '源内容已删除 · 需重新生成'] };
  function list() {
    return S.minutes.map((m) => `<button class="mcard" data-mn="${m.id}"><b>${esc(m.topic)}</b><small>${date(m.at)} ${clock(m.at)} · ${m.participants.join('、') || '—'} · v${m.version}</small><div style="margin-top:6px"><span class="tag ${STATUS[m.status][0]}" style="margin-left:0">${STATUS[m.status][1]}</span></div></button>`).join('');
  }
  function bindList(el) { $$('[data-mn]', el).forEach((b) => (b.onclick = () => open(b.dataset.mn))); }

  /* ---------- 纪要详情：查原文、修改、确认、导出、重新生成、删除 ---------- */
  const SECS = [['recap', '简短回顾'], ['questions', '讨论的问题'], ['explain', '解释与例子'], ['conclusions', '已形成的结论'], ['disputes', '分歧与待解决问题'], ['todos', '后续事项'], ['refs', '相关资料']];
  async function regenerate(id) {
    const m = S.minutes.find((x) => x.id === id);
    if (!m) return null;
    const r = { table: { topic: m.topic, link: m.link }, segs: (m.segs || []).filter((s) => !(m.removed || []).includes(s.id)), gaps: m.gaps || [], from: m.at, to: m.to || m.at, participants: new Set(m.participants || []) };
    const nextVer = Math.max(1, ...S.minutes.filter((x) => x.topic === m.topic).map((x) => x.version || 1)) + 1;
    toast('正在重新整理纪要…');
    const n = await generateMinutes(r, nextVer);
    n.tableId = m.tableId;
    S.minutes.unshift(n);
    Study.save();
    toast(`已生成 v${n.version}，原版本保留`);
    window.Report?.refresh?.();
    return n;
  }

  /* 统一收口到 M7 居中宽幅知识手账工作台（精简 4 区块审校） */
  function open(id, editing = false) {
    if (window.DeskNotes?.openWorkspace) {
      return window.DeskNotes.openWorkspace({ tab: 'summary', kind: 'min', id, editing });
    }
    return openLegacy(id, editing);
  }

  function openLegacy(id, editing = false) {
    const m = S.minutes.find((x) => x.id === id); if (!m) return;
    const segBy = (sid) => m.segs.find((s) => s.id === sid);
    const itemHTML = (k, x, i) => {
      const key = `${k}.${i}`, removed = x.src.some((s) => m.removed.includes(s));
      return `<div class="mn-item ${m.edited[key] !== undefined ? 'edited' : ''}" data-k="${key}">
        <div class="tx" ${editing ? 'contenteditable="true"' : ''}>${esc(m.edited[key] ?? x.text)}</div>
        ${x.speaker ? `<span class="tag" style="margin-left:0">个人观点 · ${esc(x.speaker)}</span>` : ''}${x.flag ? `<span class="tag warn">${esc(x.flag)}</span>` : ''}
        ${x.ownerName ? `<div style="font-size:12px;color:var(--ink2);margin-top:4px;display:flex;align-items:center;justify-content:space-between;gap:8px"><span>负责人：${esc(x.ownerName)} · 时间：${esc(x.due)}</span><button type="button" class="btn sm ghost" data-mn-task="${esc(m.edited[key] ?? x.text)}">+今日任务</button></div>` : (k === 'todos' ? `<div style="margin-top:4px"><button type="button" class="btn sm ghost" data-mn-task="${esc(m.edited[key] ?? x.text)}">+今日任务</button></div>` : '')}
        <div class="src">${x.src.length ? `<span class="lbl">依据</span>${x.src.map((s) => `<button data-q="${s}" ${m.removed.includes(s) ? 'disabled style="text-decoration:line-through;opacity:.5"' : ''}>${s}</button>`).join('')}` : '<span class="lbl">无原发言依据</span>'}${removed ? '<span class="flag">引用的片段已删除，此条失效</span>' : ''}</div>
        <div class="quotes"></div></div>`;
    };
    const ins = m.status === 'insufficient';
    modal(`
      <div class="mn-head"><div><h2>${esc(m.topic)}</h2>
        <div class="mn-meta"><span class="tag ${STATUS[m.status][0]}">${STATUS[m.status][1]}</span><span class="tag">v${m.version}</span><span class="tag">${date(m.at)} ${clock(m.at)}–${clock(m.to)}</span><span class="tag">参与：${esc(m.participants.join('、') || '—')}</span><span class="tag">负责人：${m.owner}</span>${m.gaps.length ? `<span class="tag warn">含 ${m.gaps.length} 段暂停，未记录</span>` : ''}<span class="tag ok">${esc(m.sourceEngine || '本地智能整理')}</span></div></div>
        <button class="icon-btn sm" data-x="close" title="收起">${icon('x', 'sm')}</button></div>
      ${m.modelNote ? '<p class="note">' + esc(m.modelNote) + '</p>' : ''}
      ${ins ? '<div class="note" style="margin-top:16px">有效内容太少（问候、长时间静音或发言过少），暂不生成结论。已保留记录的原文。</div>' : SECS.map(([k, n]) => (m.items[k]?.length ? `<div class="mn-sec"><h4>${n}</h4>${m.items[k].map((x, i) => itemHTML(k, x, i)).join('')}</div>` : '')).join('')}
      <div class="mn-sec"><h4>原发言（${m.segs.length} 条 · 时间用于定位文字，首版不提供录音回放）</h4>
        <div class="card" style="padding:4px 12px;max-height:200px;overflow:auto;user-select:text">${m.segs.map((s) => `<div class="list-i" style="align-items:flex-start"><div style="flex:1"><small><span class="uid" style="font-family:ui-monospace,Consolas,monospace">${s.id}</span> ${esc(s.name)} · ${clock(s.at)}${s.kind === 'text' ? ' · 文字' : ''}</small><span style="${m.removed.includes(s.id) ? 'text-decoration:line-through;opacity:.5' : ''}">${m.removed.includes(s.id) ? '（已删除）' : esc(s.text)}</span></div>${s.who === 'me' && !m.removed.includes(s.id) ? `<button class="btn sm ghost" data-del="${s.id}">删除我的片段</button>` : ''}</div>`).join('')}</div></div>
      <p class="note">确认代表负责人完成核对，不代表所有参与者同意每条观点。导出的文件不会随站内删除自动收回。</p>
      <div class="foot" style="flex-wrap:wrap">
        <button class="btn danger" data-x="del">${icon('trash', 'xs')}删除</button>
        <button class="btn" data-x="regen">${icon('refresh', 'xs')}重新生成</button>
        <button class="btn" data-x="md">${icon('download', 'xs')}导出 Markdown</button>
        ${ins ? '' : editing ? '<button class="btn accent" data-x="done">完成修改</button>' : '<button class="btn" data-x="edit">' + icon('pen', 'xs') + '修改</button>'}
        ${m.status === 'draft' && !editing ? '<button class="btn primary" data-x="ok">' + icon('check', 'xs') + '确认保存</button>' : ''}
      </div>`, (el, close) => {
      stopKeys(el);
      $$('[data-q]', el).forEach((b) => (b.onclick = () => {
        const box = $('.quotes', b.closest('.mn-item')), s = segBy(b.dataset.q);
        const ex = box.querySelector(`[data-sq="${s.id}"]`); if (ex) return ex.remove();
        box.insertAdjacentHTML('beforeend', `<div class="quote" data-sq="${s.id}">${s.id} · ${esc(s.name)} · ${clock(s.at)}<br>“${esc(s.text)}”</div>`);
      }));
      $$('.tx[contenteditable]', el).forEach((t) => (t.onblur = () => { const k = t.closest('.mn-item').dataset.k; const [sec, i] = k.split('.'); if (t.textContent.trim() !== m.items[sec][i].text) { m.edited[k] = t.textContent.trim(); Study.save(); } }));
      $$('[data-mn-task]', el).forEach((b) => (b.onclick = () => window.App?.promoteNoteToTask?.(b.dataset.mnTask.slice(0, 36))));
      $$('[data-del]', el).forEach((b) => (b.onclick = () => { m.removed.push(b.dataset.del); if (m.status !== 'insufficient') m.status = 'stale'; Study.save(); toast('已删除该片段，引用它的条目已失效；请重新生成供核对'); open(id, editing); }));
      const act = {
        close, edit: () => open(id, true), done: () => { toast('修改已保存，标记为“已修改”'); open(id, false); },
        ok: () => { m.status = 'confirmed'; Study.save(); toast('已确认保存'); open(id); UI.renderPanel(); },
        md: () => exportMd(m),
        regen: async () => {
          const r = { table: { topic: m.topic, link: m.link }, segs: m.segs.filter((s) => !m.removed.includes(s.id)), gaps: m.gaps, from: m.at, to: m.to, participants: new Set(m.participants) };
          const nextVer = Math.max(...S.minutes.filter((x) => x.topic === m.topic).map((x) => x.version)) + 1;
          toast('正在重新整理纪要…');
          const n = await generateMinutes(r, nextVer);
          n.tableId = m.tableId;
          S.minutes.unshift(n); Study.save(); toast(`已生成 v${n.version}，原版本保留`); open(n.id); UI.renderPanel();
        },
        del: () => modal(`<h2>删除整份记录？</h2><p class="sub">会删除这一版纪要及其原文，无法恢复。已经导出的文件不会被收回。</p><div class="foot"><button class="btn" data-y="0">取消</button><button class="btn danger" data-y="1">删除</button></div>`,
          (mm, c2) => { $('[data-y="0"]', mm).onclick = () => open(id); $('[data-y="1"]', mm).onclick = () => { S.minutes = S.minutes.filter((x) => x.id !== id); Study.S.minutes = S.minutes; Study.save(); c2(); toast('已删除'); UI.renderPanel(); }; }),
      };
      $$('[data-x]', el).forEach((b) => (b.onclick = () => act[b.dataset.x]()));
    }, 'minutes-detail');
  }
  function exportMd(m) {
    const L = [`# ${m.topic}`, '', `- 状态：${STATUS[m.status][1]} · v${m.version}（模拟生成）`, `- 时间：${date(m.at)} ${clock(m.at)}–${clock(m.to)}`, `- 参与者：${m.participants.join('、')}`, `- 记录负责人：${m.owner}`, ''];
    SECS.forEach(([k, n]) => { const xs = m.items[k]; if (!xs?.length) return; L.push(`## ${n}`, ''); xs.forEach((x, i) => L.push(`- ${m.edited[`${k}.${i}`] ?? x.text}${x.ownerName ? `（负责人：${x.ownerName}；时间：${x.due}）` : ''}${x.src.length ? `  〔依据 ${x.src.join(', ')}〕` : ''}`)); L.push(''); });
    L.push('## 原发言', ''); m.segs.filter((s) => !m.removed.includes(s.id)).forEach((s) => L.push(`- ${s.id} ${s.name} ${clock(s.at)}：${s.text}`));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\n')], { type: 'text/markdown' })); a.download = `纪要-${m.topic.replace(/[\\/:*?"<>|]/g, '')}-v${m.version}.md`; a.click();
    toast('已导出 Markdown');
  }

  return { state, ctx, request, voiceTarget, captureVoice, pillHTML, propHTML, control, capture, onMemberJoin, onMemberLeave, transcriptHTML, finish, listHTML, bindList, open, regenerate, exportMd, STATUS };
})();
