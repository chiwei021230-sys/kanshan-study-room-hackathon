/* M6 精修版（v13）：Gemini 左 4 板块 × Markdown 规范排版 × 原版一体 SVG 转台冰原 + Canvas 物理破冰 × 全局鸟瞰可缩放知识导图
 * 1. 看山直答：居中大搜索栏 + 看山头像气泡（规范 Markdown 排版，拒绝 raw 堆砌）+ 底部横滑精要卡片（点开精排阅读）
 * 2. 破冰冰原：100% 沿用原版 bingyuan/js/map.js 一体化 SVG 透视转台与平滑 viewBox 下潜；取消右侧拥挤栏，
 *              水上 C 位极简 1 句话焦点卡 + 水下冰根左右两侧极简原理/避坑卡 + 60fps Canvas 冰晶物理破冰 + 平滑渐亮日照金山
 * 3. 知识导图：默认一屏完整鸟瞰全局大导图（只显清晰标题脉络），点击任意节点平滑缩放居中聚焦展开该部分详解，支持滚轮缩放与拖拽
 * 4. 知识小结：左侧第 4 板块直接勾选沉淀进 AI 纪要
 */
window.Research = (function () {
  const { $, $$, esc, icon, toast, modal, register, stopKeys } = UI;
  const {
    formatVotes, safeHttpUrl, formatStepHtml,
    cleanZhihuText, formatInlineMd, renderMarkdown, summarizeOneLine, extractCoreViewpoint,
  } = window.ResearchFormat;

  const Q = '2028 考研怎么规划全年复习节奏？';
  const SOURCES = [
    { n: 1, title: '2028 考研全年四阶段时间轴', short: '全年四阶段时间轴', author: '上岸学长阿禾', role: '拟录取研究生', votes: '4.1k', topic: '全年四阶段节奏', post: 'p1',
      para: '全年建议按基础（现在–6月）、强化（7–9月）、真题（10–11月）、冲刺（12月）四段推进。前期重点拉起数学与英语基本盘，暑假前把专业课参考书框架过完一轮，避免战线过长导致后期疲惫。',
      comments: ['基础阶段别追求把所有网课二倍速听完，每学一章立刻做对应基础题才有效。'] },
    { n: 2, title: '数学与英语起步：每天固定节奏不断档', short: '数学英语起步策略', author: '数一 136 复盘笔记', role: '理工科上岸', votes: '2.6k', topic: '数学英语起步', post: 'p2',
      para: '数学前期核心是计算准确率与基本概念，听课和刷题时间比控制在 1:2；英语核心词每天固定 40 分钟不断档，尽早用早年真题精读积累同义替换，不必盲目刷模拟阅读。',
      comments: ['错题本只记卡住的思路拐点，不要整题抄题干浪费时间。'] },
    { n: 3, title: '2028 择校建议：先定专业方向，暑假再敲定学校', short: '动态梯度择校', author: '研途观察员', role: '志愿规划师', votes: '1.9k', topic: '动态梯度择校', post: 'p3',
      para: '前期无需过早死磕单一院校。先按数学种类（数一/数二/数三）和专业课统考/自命题圈出两档梯度备选，7–8 月结合强化阶段真实做题水平再定稿院校，能明显降低择校踩雷概率。',
      comments: ['一定要查目标院校近 3 年复试线与拟录取最低分，不能只看国家线。'] },
    { n: 4, title: '备考常见避坑：别用进度条制造虚假努力', short: '资料与心态避坑', author: '二战上岸的林屿', role: '亲历者', votes: '1.4k', topic: '资料与心态避坑', post: 'p4',
      para: '前期最容易踩的坑是囤积五六位老师的网课和讲义，反复换资料导致知识体系割裂。跟定 1 位核心老师 + 吃透 1 本习题册与真题，比听完三轮网课提分快得多。',
      comments: ['每周留半天做复盘与休息，比每天硬撑 14 小时更容易坚持到考前。'] },
  ];

  /* 原版 bingyuan 插画原始像素尺寸表（与 map.js 100% 一致，确保比例完美调校） */
  const ART_DIM = {
    sky: [2346, 1005], deep: [1152, 2048], plate: [1800, 425], under: [640, 834],
    surface: [2400, 224], fog: [460, 157], fox: [320, 355], chunk: [260, 204],
    fish: [200, 157], bird: [200, 192],
    'berg-0': [760, 537], 'berg-1': [600, 604], 'berg-2': [640, 534], 'berg-3': [640, 589], 'berg-4': [640, 535],
    'isle-1': [420, 148], 'isle-2': [420, 142], 'isle-3': [420, 167], 'isle-4': [420, 142],
  };

  /* 5 座冰山与高清日照金山版精准对应（与原图同轮廓无缝渐亮） */
  const BERG_SKINS = [
    { key: 'berg-1', gold: 'v2/berg-1-gold.webp', hasGold: true },
    { key: 'berg-2', gold: 'v2/berg-2-gold.webp', hasGold: true },
    { key: 'berg-3', gold: 'v2/berg-3-gold.webp', hasGold: true },
    { key: 'berg-0', gold: 'v2/berg-0-gold.webp', hasGold: true },
    { key: 'berg-4', gold: '',                    hasGold: false },
  ];

  /* 原版 bingyuan 白天/黑夜柔和配色（保持你最认可的调色质感） */
  const ICE_THEMES = {
    day: {
      sky: ['#cfe3f1', '#e9eff5', '#fde9d6'], far: ['#cfe9ec', '#9fcfd9', '#78b3cd'],
      deep: ['#7fb4d3', '#5687b3', '#3a5f8c'], bg: '#e3edf2', seabed: '#3a5f8c',
      shadow: ['#5b7fae', 0.16], star: '#9fbcd2', bubble: '#ffffff',
      aurora: [['#7fdcc0', 0.35], ['#86c8e8', 0.28], ['#b39cee', 0.22]],
    },
    night: {
      sky: ['#0a1120', '#172645', '#3d5d78'], far: ['#86c2c8', '#3f8399', '#21506c'],
      deep: ['#2c5674', '#1a3152', '#0b1324'], bg: '#0b1222', seabed: '#0b1324',
      shadow: ['#2f4f78', 0.24], star: '#ffffff', bubble: '#d4e8ee',
      aurora: [['#5ff0b8', 0.55], ['#57d2f0', 0.44], ['#a07cff', 0.38]],
    },
  };

  const ART_BASE = 'bingyuan/art/';
  const KS_BASE = 'bingyuan/img/';
  const isNight = () => document.body.classList.contains('is-night');
  const artPath = (k) => `${ART_BASE}${k}${isNight() ? '-night' : ''}.webp`;

  const src = (n) => SOURCES.find((s) => s.n === +n);
  const url = (s) => (s && s.id ? safeHttpUrl(s.url) : `https://www.zhihu.com/question/000000/answer/${s.n}`);

  function getR() {
    const r = Study.S.research ||= {};
    r.collected ||= [];
    r.cited ||= {};
    r.explored ||= [];
    r.searches ??= 0;
    if (!Array.isArray(Study.S.questions)) Study.S.questions = [];
    if (!Study.S.iceProgress || typeof Study.S.iceProgress !== 'object') Study.S.iceProgress = {};
    return Study.S.research;
  }

  /* ---------- 工作台状态 ---------- */
  let phase = getR().asked ? 'answer' : 'empty';
  let draft = getR().q || '';
  let wsTab = 'answer';       // 'answer' | 'ice' | 'tree' | 'summary'
  let dropOpen = false;
  let activeSrcDetailN = 0;
  let returnToNotes = false;

  /* 原版一体 SVG 冰原转台 & 下潜引擎状态（紧凑精巧构图） */
  const ICE_HORIZON = 128;
  const ICE_WATER = 468;
  const ICE_PLATE = { cx: 600, cy: 400, rx: 430, ry: 58 };
  const ICE_VB_TOP = 12;
  const ICE_VB_DIVE = 330;
  const ICE_VB_H = 660;

  let iceRot = 0;             // 当前转台旋转索引（浮点用于平滑插值）
  let iceRotating = false;
  let iceDiving = false;
  let iceWheelLockUntil = 0;
  let iceGestureHintSeen = false;
  let iceKeyHandler = null;
  let iceDive = false;        // false=海面全貌 | true=平滑下潜至水下
  let iceVbY = ICE_VB_TOP;
  let iceFoxHop = false;
  let iceBreakInputOpen = false;
  let iceDetailCard = null;   // 水下点击某张极简卡展开的 Markdown 详解 { kind, title, author, text, cite }
  let iceCrackBergId = '';    // 破冰瞬间金色裂纹光脉
  let breakDraft = '';

  /* 可缩放知识导图状态 */
  let selectedTreeNode = '';
  let mapZoom = 1;
  let mapFitZoom = 1;
  let mapTx = 0;
  let mapTy = 0;
  let mapManualMoved = false;
  let mapAnimKey = 1;

  /* 极简知识小结状态（只保留：本次学了什么 + 可选心得 + 是否加入 AI 纪要） */
  let sumNoteDraft = '';
  let sumAddToMinutes = true;

  let pending = null;
  let answerLoading = false;
  let distillLoading = false;
  const distillStarted = new Set();
  let failure = '';
  let fallbackNotice = '';
  let wsModalOpen = false;
  let wsCloseFn = null;
  let scrollTargetN = 0;
  let rafIds = [];
  let timers = [];

  function stopAnimations() {
    rafIds.forEach((id) => cancelAnimationFrame(id));
    rafIds = [];
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  const saved = (q) => Study.S.questions.find((x) => x.q === q);

  function liveResult() {
    const r = getR();
    const result = saved(r.q)?.result;
    return r.asked && result && r.liveContext === result.context ? result : null;
  }

  function openLiveMap() {
    const result = liveResult();
    const href = safeHttpUrl(result?.mapUrl);
    if (!href) return false;
    window.open(href, '_blank', 'noopener,noreferrer');
    return true;
  }

  const isDemoTopic = (text) => {
    const t = String(text || '').trim();
    if (!t) return false;
    if (t.replace(/[？?]$/, '') === Q.replace(/[？?]$/, '')) return true;
    return /2028\s*考研/.test(t) && /规划|复习|节奏/.test(t);
  };

  const cite = (n) => `<button type="button" class="cite" data-cite="${n}" title="定位下方精要依据">〔${n}〕</button>`;
  const tableName = () => (window.Room && Room.table ? Room.table.topic : '');
  const tableId = () => (window.Room && Room.table ? Room.table.id : '');
  const isSolo = () => !!window.Room?.isSolo?.();

  const isCited = (key) => {
    const tid = tableId();
    if (!tid) return false;
    if (window.Room?.table) {
      return (Room.table.pins || []).some((x) => (x.sourceId || x.n) === key);
    }
    return (getR().cited[tid] || []).includes(key);
  };

  function saveQuestionRecord(q, isDemo) {
    const qs = Study.S.questions;
    const idx = qs.findIndex((x) => x.q === q);
    if (idx >= 0) {
      const exist = qs.splice(idx, 1)[0];
      exist.at = Date.now();
      exist.isDemo = isDemo;
      qs.unshift(exist);
      Study.S.questions = qs.slice(0, 12);
      return exist;
    }
    const rec = { id: 'q_' + Date.now(), q, isDemo, at: Date.now() };
    qs.unshift(rec);
    Study.S.questions = qs.slice(0, 12);
    return rec;
  }

  /* ==================== 精要前后文片段提取（用于底部横滑卡） ==================== */
  function extractContextSnippet(s, queryText) {
    const raw = cleanZhihuText(s?.para || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '该条知乎材料暂未返回正文片段，点击查看原帖。';
    const parts = raw.split(/(?<=[。！？；])/).map((x) => x.trim()).filter(Boolean);
    const kws = String(queryText || s.title || '')
      .replace(/[，。！？、：；“”‘’（）()\[\]《》\s]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 2)
      .slice(0, 8);

    let bestIdx = 0, bestScore = -1;
    parts.forEach((seg, idx) => {
      let sc = 0;
      kws.forEach((k) => { if (seg.includes(k)) sc += k.length; });
      if (sc > bestScore) { bestScore = sc; bestIdx = idx; }
    });
    let picked = parts[bestIdx] || raw;
    if (picked.length < 36 && parts[bestIdx + 1]) picked += parts[bestIdx + 1];
    const prefix = bestIdx > 0 ? '…' : '';
    const clipped = picked.length > 76 ? picked.slice(0, 74) + '…' : picked;
    let html = esc(prefix + clipped);
    let hits = 0;
    kws.forEach((k) => {
      if (hits >= 2 || k.length < 2) return;
      const safeK = esc(k);
      if (html.includes(safeK)) { html = html.replace(safeK, `<mark>${safeK}</mark>`); hits++; }
    });
    return html;
  }

  /* 将后端 answer.steps 规范渲染为清晰 Markdown 要点（绝不裸奔输出 ** / ### / 杂乱原始文本） */
  function renderCleanStepItem(step, opts) {
    const rawHtml = formatStepHtml(step, opts);
    // 清理行首残余 Markdown 列表/标题标记（如 "1. " / "- " / "### "）并渲染行内 **加粗** 与 `代码`
    const cleaned = rawHtml.replace(/^\s*(?:#{1,4}\s+|[-*•]\s+|\d+[.)、]\s+)/, '');
    return formatInlineMd(cleaned);
  }

  /* ==================== 知识点冰山构建（极简 1 句话总结 + 完整讲解分离） ==================== */
  function progressMapFor(qText) {
    const key = String(qText || '').trim().slice(0, 48) || '_default';
    getR();
    if (!Study.S.iceProgress[key]) Study.S.iceProgress[key] = {};
    return Study.S.iceProgress[key];
  }

  function buildKnowledgeBergs() {
    const R = getR();
    const live = liveResult();

    if (live && live.sources?.length) {
      // 优先使用大模型（zhida-fast-1p5）直接提炼的精炼观点冰山（彻底告别截断开头废话！）
      if (Array.isArray(live.distilled) && live.distilled.length) {
        const byId = new Map(live.sources.map((s) => [s.id, s]));
        return live.distilled.slice(0, 5).map((d, idx) => {
          const fallbackSrc = live.sources[idx % live.sources.length] || {};
          const understand = (d.principles || []).map((p) => {
            const s = byId.get(p.id) || fallbackSrc;
            return {
              n: s.n || 0,
              title: cleanZhihuText(s.title || d.name),
              author: s.author || '知乎答主',
              votes: s.votes,
              short: p.point,
              full: cleanZhihuText(s.para || p.point),
            };
          });
          const deep = (d.pitfalls || []).map((p) => {
            const s = byId.get(p.id) || fallbackSrc;
            const cmt = Array.isArray(s.comments) && s.comments[0] ? `\n\n> 评论区补充：${cleanZhihuText(s.comments[0])}` : '';
            return {
              kind: p.kind || '避坑',
              n: s.n || 0,
              author: s.author || '知乎答主',
              short: p.point,
              full: cleanZhihuText(s.para || p.point) + cmt,
            };
          });
          const cites = [...new Set([...understand, ...deep].map((x) => x.n).filter(Boolean))];
          return {
            id: `live_d_${idx}_${d.name.slice(0, 8)}`,
            idx,
            skin: BERG_SKINS[idx % BERG_SKINS.length],
            name: d.name.slice(0, 10),
            fullTitle: d.name,
            sourceCount: Math.max(1, cites.length),
            cites,
            oneLine: d.oneLine,
            understand: understand.length ? understand : [{ n: fallbackSrc.n || 0, title: d.name, author: fallbackSrc.author || '知乎答主', short: d.oneLine, full: cleanZhihuText(fallbackSrc.para || d.oneLine) }],
            deep: deep.length ? deep : [{ kind: '提醒', n: fallbackSrc.n || 0, author: '学习边界', short: `确认「${d.name}」在当前条件下的适用前提`, full: cleanZhihuText(fallbackSrc.para || d.oneLine) }],
          };
        });
      }

      const groups = new Map();
      live.sources.forEach((s) => {
        const themeName = (Array.isArray(s.themes) && s.themes[0]) ? String(s.themes[0]).trim() : '';
        if (themeName) {
          if (!groups.has(themeName)) groups.set(themeName, []);
          groups.get(themeName).push(s);
        }
      });

      let entries = [...groups.entries()].filter(([, arr]) => arr.length > 0).slice(0, 5);
      if (entries.length < 2) {
        const chunkCount = Math.min(4, Math.max(2, Math.ceil(live.sources.length / 3)));
        const labels = ['核心概念与门槛', '方法路径与实操', '关键细节与权衡', '进阶边界与反例'];
        entries = [];
        for (let i = 0; i < chunkCount; i++) {
          const slice = live.sources.filter((_, idx) => idx % chunkCount === i);
          if (!slice.length) continue;
          const leadTitle = cleanZhihuText(slice[0].title || '').replace(/[？?！!。].*$/, '').slice(0, 12);
          entries.push([leadTitle || labels[i], slice]);
        }
      }

      return entries.map(([name, items], idx) => {
        const lead = items[0] || {};
        const second = items[1] || lead;
        const allCmts = items.flatMap((x) => (x.comments || []).map((c) => ({ text: c, n: x.n, author: x.author })));
        const oneLine = extractCoreViewpoint(lead.para || lead.title || '', 34, 'point') || `掌握「${name}」的核心做法与判断依据`;

        const understand = items.slice(0, 2).map((x) => ({
          n: x.n, title: cleanZhihuText(x.title || name), author: x.author || '知乎答主', votes: x.votes,
          short: extractCoreViewpoint(x.para || x.title || '', 28, 'point'),
          full: cleanZhihuText(x.para || x.title || ''),
        }));
        const deep = [];
        allCmts.slice(0, 2).forEach((c) => deep.push({
          kind: '避坑', n: c.n, author: c.author || '知乎评论区',
          short: extractCoreViewpoint(c.text, 28, 'pitfall'),
          full: cleanZhihuText(c.text),
        }));
        if (deep.length < 2 && items[2]?.para) {
          deep.push({
            kind: '边界', n: items[2].n, author: items[2].author || '知乎答主',
            short: extractCoreViewpoint(items[2].para, 28, 'pitfall'),
            full: cleanZhihuText(items[2].para),
          });
        }
        if (!deep.length) {
          const fb = second && second !== lead ? cleanZhihuText(second.para || second.title) : `注意确认「${name}」在你具体场景下的适用前提。`;
          deep.push({ kind: '边界', n: second?.n || lead.n || 0, author: second?.author || '学习提醒', short: extractCoreViewpoint(fb, 28, 'pitfall'), full: fb });
        }

        return {
          id: `live_b_${idx}_${name.slice(0, 8)}`,
          idx,
          skin: BERG_SKINS[idx % BERG_SKINS.length],
          name: name.slice(0, 12),
          fullTitle: name,
          sourceCount: items.length,
          cites: items.map((x) => x.n),
          oneLine,
          understand,
          deep,
        };
      });
    }

    if (R.isDemo) {
      return [
        {
          id: 'demo_ky_stage', idx: 0, skin: BERG_SKINS[0], name: '全年四阶段节奏', fullTitle: '2028 考研全年四阶段推进节奏',
          sourceCount: 1, cites: [1],
          oneLine: '基础–强化–真题–冲刺四段推进，暑假前先把数学与英语基本盘打牢。',
          understand: [
            { n: 1, title: SOURCES[0].title, author: SOURCES[0].author, votes: SOURCES[0].votes, short: '6 月前过基础，7–9 月强化，10 月起真题复盘', full: SOURCES[0].para },
          ],
          deep: [
            { kind: '避坑', n: 1, author: '高赞评论', short: '别沉迷二倍速刷完网课，每章结束立刻做基础题', full: '基础阶段最忌讳只刷网课不动笔；每听完一节立刻配基础题检验，才能真正留下记忆。' },
            { kind: '边界', n: 1, author: '节奏提醒', short: '战线拉得过长易疲惫，前期保持日均 5–6 小时即可', full: '2028 考研战线较长，前期没必要每天硬撑 12 小时，稳定节奏比透支更重要。' },
          ],
        },
        {
          id: 'demo_ky_math', idx: 1, skin: BERG_SKINS[1], name: '数学英语起步', fullTitle: '数学计算基本功与英语每日不断档',
          sourceCount: 1, cites: [2],
          oneLine: '数学听课与做题保持 1:2，英语核心词每天 40 分钟不断档。',
          understand: [
            { n: 2, title: SOURCES[1].title, author: SOURCES[1].author, votes: SOURCES[1].votes, short: '数学主攻计算准确率，英语精读早年真题积累同义替换', full: SOURCES[1].para },
          ],
          deep: [
            { kind: '避坑', n: 2, author: '错题方法', short: '错题本只记卡住的思路拐点，别整题抄题干', full: '整理错题时标注“哪一步没转过弯”和对应考点，周末重做比抄满满一本有效得多。' },
            { kind: '边界', n: 2, author: '真题优先', short: '英语真题逻辑最纯正，前期不必刷低质量模拟题', full: '考研英语阅读出题逻辑高度稳定，优先吃透近 15 年真题，远胜盲目刷模拟卷。' },
          ],
        },
        {
          id: 'demo_ky_school', idx: 2, skin: BERG_SKINS[2], name: '动态梯度择校', fullTitle: '先定考科方向，强化后再敲定院校',
          sourceCount: 1, cites: [3],
          oneLine: '先按数学和专业课圈出两档备选，7–8 月结合强化水平再定稿。',
          understand: [
            { n: 3, title: SOURCES[2].title, author: SOURCES[2].author, votes: SOURCES[2].votes, short: '先确定数一/二/三与专业课范围，保留两档梯度院校', full: SOURCES[2].para },
          ],
          deep: [
            { kind: '避坑', n: 3, author: '数据核查', short: '查近 3 年复试线与拟录取最低分，别只盯国家线', full: '热门院校实际复试线常远高于国家线，务必核对目标院系官网近 3 年录取名单与专业课大纲。' },
          ],
        },
        {
          id: 'demo_ky_pitfall', idx: 3, skin: BERG_SKINS[3], name: '资料与心态避坑', fullTitle: '精简资料体系，拒绝虚假努力',
          sourceCount: 1, cites: [4],
          oneLine: '跟定 1 位核心老师 + 吃透 1 本习题册，胜过囤积五套网课。',
          understand: [
            { n: 4, title: SOURCES[3].title, author: SOURCES[3].author, votes: SOURCES[3].votes, short: '精简核心资料并二刷错题，每周留半天固定复盘休整', full: SOURCES[3].para },
          ],
          deep: [
            { kind: '误区', n: 4, author: '上岸复盘', short: '反复更换老师和讲义会让知识框架彻底割裂', full: '前期最容易因为焦虑反复换老师、囤资料，导致每套只学了前两章；定好主线后稳步二刷最提分。' },
          ],
        },
      ];
    }

    const topic = (R.q || '当前知识点').slice(0, 16);
    return [
      {
        id: 'cust_def', idx: 0, skin: BERG_SKINS[0], name: '限定最小问题', fullTitle: `拆解「${topic}」的核心定义`,
        sourceCount: 0, cites: [],
        oneLine: `把「${topic}」缩小成 1 个可验证的具体卡点。`,
        understand: [{ n: 0, title: '明确已知与卡点', author: '学习法', votes: '', short: '写下已知条件、目标结论与卡住的那一步', full: '写出已知条件、目标结论以及你目前卡住的那一步推导或实操现象。' }],
        deep: [{ kind: '避坑', n: 0, author: '学习提醒', short: '别一次同时查五六个宽泛概念，先写清最小反例', full: '不要一上来同时查五六个宽泛概念，先把最小反例写清楚再去搜。' }],
      },
      {
        id: 'cust_var', idx: 1, skin: BERG_SKINS[1], name: '单变量验证', fullTitle: '控制单个变量做对照验证',
        sourceCount: 0, cites: [],
        oneLine: '每次只改 1 个条件做对照，快速锁定真正原因。',
        understand: [{ n: 0, title: '记录对照变化', author: '学习法', votes: '', short: '记清“固定了什么、改动了什么、观察到什么差异”', full: '记录“固定了什么、改动了什么、观察到什么差异”，避免凭直觉猜测。' }],
        deep: [{ kind: '避坑', n: 0, author: '学习提醒', short: '同时改多个条件，下次换题依然不知道原因', full: '一次改多个变量就算变好了，下次换题依然不知道真正起作用的是哪一项。' }],
      },
      {
        id: 'cust_note', idx: 2, skin: BERG_SKINS[2], name: '费曼沉淀', fullTitle: '用自己的话讲明白并入笔记',
        sourceCount: 0, cites: [],
        oneLine: '能用 2 句话讲明白，才算真正吃透这个知识点。',
        understand: [{ n: 0, title: '写一句自己的理解', author: '学习法', votes: '', short: '点破冰写一句心得，自动沉淀进个人笔记与日历', full: '把刚理清的结论用自己的话写进个人笔记，避免查资料打断主线后过两天又忘记。' }],
        deep: [{ kind: '提示', n: 0, author: '实时检索', short: '在设置高级功能填入知乎密钥即可拉取全网高赞回答', full: '配置知乎实时检索密钥后，系统会自动拉取知乎高赞回答并按知识点拆成冰山。' }],
      },
    ];
  }

  /* ==================== 知识导图数据构建 ==================== */
  function buildBranchTree(bergs) {
    const R = getR();
    if (R.isDemo && !liveResult()) {
      return {
        root: { id: 'root', title: '2028 考研全年规划', short: '四阶段 · 稳步上岸', detail: '围绕 2028 考研全年备考，按「时间节奏 → 数学英语起步 → 梯度择校 → 避坑稳态」四条主线系统推进。', cites: [1, 2] },
        branches: [
          {
            id: 'b1', edge: '时间节奏', title: '全年四阶段推进', short: '基础 → 强化 → 真题 → 冲刺',
            detail: '6 月前过完一轮基础与框架，7–9 月强化刷题，10–11 月套卷真题，12 月背诵冲刺，前期重在稳态不断档。', cites: [1],
            leaves: [
              { id: 'l1a', edge: '基础期', kind: 'ans', title: '听课做题 1:2', short: '每章立刻配基础题', detail: '基础阶段切忌二倍速连刷网课不做题，每学完一章马上配合对应基础例题巩固。', cites: [1, 2] },
              { id: 'l1b', edge: '强化期', kind: 'next', title: '暑假突破与专业课', short: '专业课一轮过框架', detail: '暑假前把专业课参考书框架梳理完毕，7–9 月集中攻克强化习题与高频题型。', cites: [1] },
            ],
          },
          {
            id: 'b2', edge: '核心学科', title: '数学与英语基本盘', short: '计算准确 + 单词精读',
            detail: '数学抓计算基本功与错题拐点，英语每天 40 分钟核心词并尽早切入早年真题阅读精读。', cites: [2],
            leaves: [
              { id: 'l2a', edge: '数学', kind: 'ans', title: '错题只记思路拐点', short: '周末集中重做复盘', detail: '不要把时间浪费在整题抄题干上，重点记录卡壳那一步对应的定理或技巧。', cites: [2] },
              { id: 'l2b', edge: '英语', kind: 'next', title: '真题同义替换积累', short: '优先近 15 年真题', detail: '用早年真题阅读练长难句和同义替换，比盲目刷模拟题提分更稳。', cites: [2] },
            ],
          },
          {
            id: 'b3', edge: '择校避坑', title: '梯度择校与资料精简', short: '两档备选 · 不盲目囤课',
            detail: '先按考科定专业方向，7–8 月根据强化水平敲定最终院校；跟定 1 套核心资料吃透二刷。', cites: [3, 4],
            leaves: [
              { id: 'l3a', edge: '择校', kind: 'ans', title: '看近 3 年拟录取线', short: '保留两档院校梯度', detail: '核对目标院系官网近 3 年复试线与最低拟录取分，不单看国家线。', cites: [3] },
              { id: 'l3b', edge: '避坑', kind: 'warn', title: '忌频繁换老师囤资料', short: '每周留半天复盘休整', detail: '反复更换讲义会让体系割裂；保持可持续作息，避免前期透支。', cites: [4] },
            ],
          },
        ],
      };
    }

    const q = cleanZhihuText(R.q || '当前问题');
    return {
      root: { id: 'root', title: q.slice(0, 20) + (q.length > 20 ? '…' : ''), short: `${bergs.length} 个知识点`, detail: `围绕「${q}」拆解出的 ${bergs.length} 个核心知识点。`, cites: [] },
      branches: bergs.map((b, i) => ({
        id: `tb_${i}`,
        edge: `知识点 ${i + 1}`,
        title: b.name,
        short: b.oneLine.slice(0, 18) + (b.oneLine.length > 18 ? '…' : ''),
        detail: b.oneLine + (b.understand[0]?.full ? `\n\n${b.understand[0].full.slice(0, 220)}` : ''),
        cites: b.cites,
        leaves: [
          {
            id: `tl_${i}_a`, edge: '原理做法', kind: 'ans',
            title: (b.understand[0]?.title || '核心做法').slice(0, 14),
            short: (b.understand[0]?.short || b.oneLine).slice(0, 18),
            detail: b.understand[0]?.full || b.oneLine,
            cites: b.cites.slice(0, 2),
          },
          {
            id: `tl_${i}_b`, edge: b.deep[0]?.kind || '避坑边界', kind: 'warn',
            title: (b.deep[0]?.kind || '避坑') + '提醒',
            short: (b.deep[0]?.short || '').slice(0, 18),
            detail: b.deep[0]?.full || '',
            cites: b.deep[0]?.n ? [b.deep[0].n] : b.cites.slice(0, 1),
          },
        ],
      })),
    };
  }

  /* ==================== 快照与联动 ==================== */
  function currentSnapshot() {
    const R = getR();
    const live = liveResult();
    const bergs = buildKnowledgeBergs();
    const prog = progressMapFor(live?.query || R.q);
    if (live) {
      const steps = (live.answer?.steps || []).map((st) => cleanZhihuText(st.text || '')).filter(Boolean);
      return {
        q: live.query || R.q,
        isLive: true,
        context: live.context,
        points: steps.length ? steps.slice(0, 5) : bergs.map((b) => `${b.name}：${b.oneLine}`),
        sources: live.sources.slice(0, 6),
        bergs: bergs.map((b) => ({ id: b.id, name: b.name, broken: Boolean(prog[b.id]?.broken), note: prog[b.id]?.note || '' })),
        explored: [...(R.explored || [])],
      };
    }
    if (R.isDemo) {
      return {
        q: R.q || Q,
        isLive: false,
        context: '',
        points: bergs.map((b) => `${b.name}：${b.oneLine}`),
        sources: SOURCES.slice(),
        bergs: bergs.map((b) => ({ id: b.id, name: b.name, broken: Boolean(prog[b.id]?.broken), note: prog[b.id]?.note || '' })),
        explored: [...(R.explored || [])],
      };
    }
    return {
      q: R.q || draft || '学习卡点',
      isLive: false,
      context: '',
      points: bergs.map((b) => `${b.name}：${b.oneLine}`),
      sources: [],
      bergs: bergs.map((b) => ({ id: b.id, name: b.name, broken: Boolean(prog[b.id]?.broken), note: prog[b.id]?.note || '' })),
      explored: [...(R.explored || [])],
    };
  }

  function launchDiscussFromResearch(customTopic = '', customSrc = null) {
    const snap = currentSnapshot();
    const topSrc = customSrc || snap.sources[0];
    const sourcePayload = topSrc ? {
      n: topSrc.n || 1,
      sourceId: topSrc.id || '',
      title: topSrc.title,
      para: topSrc.para || '',
      url: topSrc.url || url(topSrc),
      author: topSrc.author || '',
    } : null;
    closeWorkspace();
    window.Room?.startDiscussionWithTopic?.({
      topic: (customTopic || snap.q).slice(0, 32),
      source: sourcePayload,
      sceneTag: '答疑',
    });
  }

  function saveAsQuestionSummary() {
    openWorkspace('summary');
  }

  /* ==================== 板块 ①：看山直答（居中大搜索框 + 规范 Markdown 气泡 + 底部横滑精要） ==================== */
  function renderAnswerView(bergs, sources, prog, activeGoal, inT) {
    const R = getR();
    const live = liveResult();
    const brokenCnt = bergs.filter((b) => prog[b.id]?.broken).length;
    const isEmpty = phase === 'empty';
    const isLoading = phase === 'loading';

    const searchBoxHTML = `
      <div class="m6-search-hero ${isEmpty ? 'is-center' : 'is-docked'}">
        ${isEmpty ? `
          <div class="m6-hero-brand">
            <img src="${KS_BASE}ks-wave.png" alt="看山" class="m6-hero-ks" draggable="false">
            <div>
              <h2>问看山一个问题</h2>
              <p>一起把知识点拆清、学透</p>
            </div>
          </div>` : ''}
        <div class="m6-search-bar">
          ${icon('search', 'md')}
          <input class="m6-search-in" id="rwSearchIn" maxlength="150" placeholder="输入你想弄明白的知识点或问题…" value="${esc(draft)}" autocomplete="off">
          ${draft ? `<button type="button" class="m6-s-clr" id="rwSearchClr" title="清空">${icon('x', 'xs')}</button>` : ''}
          <button type="button" class="m6-search-go" id="rwSearchGo">${icon('search', 'xs')}<span>检索</span></button>

          <div class="m6-drop" id="rwDrop" ${dropOpen ? '' : 'hidden'}>
            ${activeGoal ? `
              <div class="m6-drop-sec">
                <small>当前任务</small>
                <button type="button" class="m6-drop-item is-goal" data-dq="${esc(activeGoal)}">
                  <span>${esc(activeGoal)}</span>
                </button>
              </div>` : ''}
            <div class="m6-drop-sec">
              <small>推荐问题</small>
              <button type="button" class="m6-drop-item" data-dq="${esc(Q)}"><span>${esc(Q)}</span></button>
              <button type="button" class="m6-drop-item" data-dq="2027年还值得考研吗"><span>2027年还值得考研吗</span></button>
            </div>
          </div>
        </div>
        ${isEmpty ? `
          <div class="m6-hero-picks">
            ${activeGoal ? `<button type="button" class="m6-pick-pill is-primary" id="rwPickGoal">${icon('target', 'xs')}${esc(activeGoal.slice(0, 18))}</button>` : ''}
            <button type="button" class="m6-pick-pill" id="rwUseDemo">${icon('sparkle', 'xs')}${esc(Q)}</button>
            <button type="button" class="m6-pick-pill" id="rwUseKaoyan">${icon('search', 'xs')}2027年还值得考研吗</button>
          </div>` : ''}
      </div>`;

    if (isEmpty) return `<div class="m6-ans-stage is-empty">${searchBoxHTML}</div>`;

    if (isLoading) {
      return `
        <div class="m6-ans-stage">
          ${searchBoxHTML}
          <div class="m6-ks-dialog">
            <img src="${KS_BASE}ks-think.png" alt="看山" class="m6-ks-av" draggable="false">
            <div class="m6-ks-bubble is-loading">
              <div class="rs-loading" role="status"><i></i><i></i><i></i><span>看山正在整理知乎高赞材料并提炼清晰要点…</span></div>
            </div>
          </div>
        </div>`;
    }

    let bubbleBody = '';
    if (live) {
      const numberById = new Map(sources.map((s) => [s.id, s.n]));
      const sourceByIdMap = new Map(sources.map((s) => [s.id, s]));
      const answer = live.answer;
      const canAnswer = sources.some((s) => s.para);
      const fallbackInputIds = sources.filter((s) => s.para).slice(0, 4).map((s) => s.id);
      const inputIds = Array.isArray(answer?.inputIds) && answer.inputIds.length ? answer.inputIds : fallbackInputIds;
      const isExcerptOnly = answer?.kind === '原文摘读';
      const steps = Array.isArray(answer?.steps) ? answer.steps : [];

      bubbleBody = `
        <div class="m6-b-head">
          <b>${esc((live.query || R.q || '').slice(0, 38))}</b>
          <span class="m6-b-meta">提炼自 ${sources.length} 篇知乎参考</span>
        </div>
        ${steps.length ? `
          <div class="m6-md-body">
            ${isExcerptOnly
              ? `<p class="m6-b-lead">为你提炼了最相关的核心要点（点击角标或下方卡片看原文）：</p>
                 <ol class="m6-md-list">
                   ${steps.slice(0, 4).map((st) => `<li>${renderCleanStepItem({ ...st, text: summarizeOneLine(st.text, 84) }, { numberById, inputIds, sourceById: sourceByIdMap, isExcerptOnly: true, citeHtml: (n) => cite(n), esc })}</li>`).join('')}
                 </ol>`
              : `<ol class="m6-md-list">
                   ${steps.map((st) => `<li>${renderCleanStepItem(st, { numberById, inputIds, sourceById: sourceByIdMap, isExcerptOnly: false, citeHtml: (n) => cite(n), esc })}</li>`).join('')}
                 </ol>`}
          </div>` : ''}
        ${answerLoading ? '<div class="rs-loading" role="status"><i></i><i></i><i></i><span>材料已就绪，正在整理结构化要点…</span></div>' : ''}
        ${!answer && !answerLoading && canAnswer ? `
          <div class="m6-ans-retry">
            <p>${esc(failure || '暂未生成综合要点，可直接浏览下方精要参考，或进入左侧「破冰冰原」按知识点学习。')}</p>
            <button type="button" class="btn sm" id="rsAnswer">${icon('refresh', 'xs')}重新生成</button>
          </div>` : ''}`;
    } else if (R.isDemo) {
      bubbleBody = `
        <div class="m6-b-head">
          <b>${esc(Q)}</b>
          <span class="m6-b-meta">4 个核心要点</span>
        </div>
        <div class="m6-md-body">
          <p class="m6-b-lead"><strong>核心节奏：</strong>按四阶段稳步推进，前期抓牢数学与英语基本盘，暑假结合进度再敲定院校。</p>
          <ol class="m6-md-list">
            <li><strong>全年四阶段推进：</strong>6 月前打基础、7–9 月强化、10–11 月真题、12 月冲刺，避免前期透支${cite(1)}</li>
            <li><strong>数学英语不断档：</strong>数学听课与做题保持 <code class="md-code">1:2</code>，英语每天 40 分钟核心词并早开早年真题精读${cite(2)}</li>
            <li><strong>动态梯度择校：</strong>先按考科圈定两档院校备选，结合暑假强化水平与近 3 年录取线定稿${cite(3)}</li>
            <li><strong>精简资料避坑：</strong>跟定 1 位主讲与 1 套核心习题册二刷，远离盲目囤课的虚假努力${cite(4)}</li>
          </ol>
        </div>`;
    } else {
      bubbleBody = `
        <div class="m6-b-head">
          <b>${esc((R.q || '').slice(0, 34))}</b>
          <span class="m6-b-meta">学习拆解</span>
        </div>
        ${fallbackNotice ? `<p class="m6-b-hint">${esc(fallbackNotice)} <button type="button" class="link-inline" id="rsGoZhihuCfg">去配置知乎密钥 →</button></p>` : ''}
        <div class="m6-md-body">
          <ol class="m6-md-list">
            ${bergs.map((b) => `<li><strong>${esc(b.name)}：</strong>${esc(b.oneLine)}</li>`).join('')}
          </ol>
        </div>`;
    }

    const activeSrc = activeSrcDetailN ? (sources.find((s) => s.n === activeSrcDetailN) || src(activeSrcDetailN)) : null;
    const hRailHTML = sources.length ? `
      <section class="m6-src-rail-sec">
        <div class="m6-sr-head">
          <div>
            <b>参考来源</b>
            <small>${sources.length} 篇</small>
          </div>
          <div class="m6-sr-arrows">
            <button type="button" class="icon-btn sm" id="m6RailPrev" title="向左滑">${icon('chev-left', 'xs')}</button>
            <button type="button" class="icon-btn sm" id="m6RailNext" title="向右滑">${icon('chev-right', 'xs')}</button>
          </div>
        </div>
        <div class="m6-src-track" id="m6SrcTrack">
          ${sources.map((s) => {
            const isSel = activeSrcDetailN === s.n;
            const kept = R.collected.includes(s.id || s.n);
            return `
              <article class="m6-src-card ${isSel ? 'on' : ''}" data-scard="${s.n}">
                <div class="m6-sc-top">
                  <span class="m6-sc-num">〔${s.n}〕</span>
                  <b title="${esc(s.title)}">${esc(s.short || s.title)}</b>
                </div>
                <p class="m6-sc-snip">${extractContextSnippet(s, live?.query || R.q)}</p>
                <div class="m6-sc-foot">
                  <small>${esc(s.author || '知乎答主')} · ${esc(formatVotes(s.votes))}</small>
                  <span class="m6-sc-more">${kept ? '已摘录 · ' : ''}${isSel ? '收起' : '精读 ›'}</span>
                </div>
              </article>`;
          }).join('')}
        </div>

        ${activeSrc ? `
          <div class="m6-src-detail" id="m6SrcDetail">
            <div class="m6-sd-top">
              <div>
                <span class="m6-sc-num">〔${activeSrc.n}〕</span>
                <b>${esc(activeSrc.title)}</b>
                <small>${esc(activeSrc.author || '知乎答主')} · ${esc(formatVotes(activeSrc.votes))}</small>
              </div>
              <button type="button" class="icon-btn sm" id="m6SdClose">${icon('x', 'xs')}</button>
            </div>
            <div class="m6-sd-md">${renderMarkdown(activeSrc.para || '该来源仅返回标题，暂无正文片段。', esc)}</div>
            ${activeSrc.comments?.length ? `
              <div class="m6-sd-cmts">
                <small>精选评论</small>
                ${activeSrc.comments.slice(0, 2).map((c) => `<p>${formatInlineMd(esc(cleanZhihuText(c)))}</p>`).join('')}
              </div>` : ''}
            <div class="m6-sd-acts">
              <button type="button" class="btn sm primary" data-note="${activeSrc.n}">${icon('pen', 'xs')}摘录到笔记</button>
              <button type="button" class="btn sm" data-open="${activeSrc.n}">${icon('link', 'xs')}看知乎原帖</button>
              ${inT ? `<button type="button" class="btn sm accent" data-share="${activeSrc.n}">${icon('table', 'xs')}${isCited(activeSrc.id || activeSrc.n) ? '已贴上桌' : '贴到讨论桌'}</button>` : ''}
            </div>
          </div>` : ''}
      </section>` : '';

    return `
      <div class="m6-ans-stage">
        ${searchBoxHTML}
        <div class="m6-ans-scroll" id="m6AnsScroll">
          <div class="m6-ks-dialog">
            <img src="${KS_BASE}ks-think.png" alt="看山" class="m6-ks-av" draggable="false">
            <div class="m6-ks-bubble">
              ${bubbleBody}
              <div class="m6-b-foot">
                <span class="m6-b-tip">冰原进度 ${brokenCnt}/${bergs.length}</span>
                <button type="button" class="btn sm ghost" id="m6QuickClipAns">${icon('pen', 'xs')}摘录到笔记</button>
              </div>
            </div>
          </div>
          ${hRailHTML}
        </div>
      </div>`;
  }

  /* ==================== 板块 ②：原版一体调校 SVG 转台冰原 + Canvas 物理破冰 ==================== */
  function curBergIdx(n) {
    if (!n) return 0;
    return ((Math.round(iceRot) % n) + n) % n;
  }

  /* 与原版 bingyuan/js/map.js 完全一致的 3D 透视转台槽位计算 */
  function iceSlot(i, n) {
    if (n <= 1) return { x: ICE_PLATE.cx, y: ICE_PLATE.cy + ICE_PLATE.ry, k: 1, c: 1, fade: 1 };
    let th = ((i - iceRot) * 2 * Math.PI / n) % (2 * Math.PI);
    if (th > Math.PI) th -= 2 * Math.PI;
    if (th <= -Math.PI) th += 2 * Math.PI;
    const c = Math.cos(th), u = Math.abs(th) / Math.PI;
    const x = ICE_PLATE.cx + Math.sign(th) * ICE_PLATE.rx * Math.pow(u, 0.82);
    let fade = 1;
    if (iceRotating && u > 0.86) fade = Math.max(0, (1 - u) / 0.14);
    return { x, y: ICE_PLATE.cy + ICE_PLATE.ry * c, k: 0.48 + 0.52 * (1 + c) / 2, c, fade };
  }

  function svgImg(k, x, y, w, extra = '', anchor = 'bottom', customHref = '') {
    const [W, H] = ART_DIM[k] || [600, 500];
    const h = (w * H) / W;
    const left = x - w / 2;
    const top = anchor === 'bottom' ? y - h : y;
    const href = customHref || artPath(k);
    return `<image href="${href}" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${extra}/>`;
  }

  function renderIceBgLayers() {
    const T = isNight() ? ICE_THEMES.night : ICE_THEMES.day;
    const auroraSvg = T.aurora.map(([col, op], idx) => {
      const y = 34 + idx * 18;
      return `<path d="M-60 ${y} Q 300 ${y - 16} 600 ${y + 10} T 1260 ${y - 8}" fill="none" stroke="${col}" stroke-width="${14 - idx * 3}" stroke-linecap="round" opacity="${isNight() ? op : op * 0.4}"/>`;
    }).join('');

    const horizonIsles = [
      { x: 165, k: 'isle-1' }, { x: 420, k: 'isle-2' }, { x: 805, k: 'isle-3' }, { x: 1045, k: 'isle-4' },
    ].map((it) => svgImg(it.k, it.x, ICE_HORIZON + 10, 96, 'opacity=".8" pointer-events="none"')).join('');

    const bubs = [140, 290, 445, 760, 915, 1060].map((bx, idx) =>
      `<circle class="m6-svg-bub" cx="${bx}" cy="${ICE_WATER + 120 + (idx % 3) * 110}" r="${idx % 2 ? 3 : 2.2}" fill="none" stroke="${T.bubble}" stroke-width="1.1" style="animation-delay:${(-idx * 1.1).toFixed(1)}s"/>`
    ).join('');

    return `
      <defs>
        <linearGradient id="m6SkyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sky[0]}"/><stop offset=".6" stop-color="${T.sky[1]}"/><stop offset="1" stop-color="${T.sky[2]}"/></linearGradient>
        <linearGradient id="m6FarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.far[0]}"/><stop offset=".35" stop-color="${T.far[1]}"/><stop offset="1" stop-color="${T.far[2]}"/></linearGradient>
        <linearGradient id="m6DeepG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.deep[0]}"/><stop offset=".5" stop-color="${T.deep[1]}"/><stop offset="1" stop-color="${T.deep[2]}"/></linearGradient>
        <filter id="m6AurBlur" x="-15%" y="-150%" width="130%" height="400%"><feGaussianBlur stdDeviation="8"/></filter>
        <filter id="m6GoldBerg" x="-20%" y="-20%" width="140%" height="140%">
          <feColorMatrix type="matrix" values="1.22 0.14 0 0 0.08  0.08 1.06 0 0 0.04  0 0 0.58 0 0  0 0 0 1 0" result="warm"/>
          <feDropShadow dx="0" dy="0" stdDeviation="9" flood-color="#fbbf24" flood-opacity="0.58"/>
        </filter>
        <clipPath id="m6AboveW"><rect x="-600" y="-400" width="2400" height="${ICE_WATER + 402}"/></clipPath>
      </defs>
      <rect x="-300" y="-200" width="1800" height="450" fill="${T.bg}"/>
      <rect x="-300" y="${ICE_HORIZON}" width="1800" height="${ICE_WATER - ICE_HORIZON}" fill="url(#m6FarG)"/>
      <image href="${artPath('sky')}" x="-40" y="${ICE_HORIZON - 210}" width="1280" height="${ICE_WATER - ICE_HORIZON + 216}" preserveAspectRatio="none" pointer-events="none"/>
      <g filter="url(#m6AurBlur)" pointer-events="none">${auroraSvg}</g>
      ${svgImg('bird', 295, ICE_HORIZON - 46, 24, 'opacity=".76" pointer-events="none"')}
      ${svgImg('bird', 332, ICE_HORIZON - 58, 17, 'opacity=".62" pointer-events="none"')}
      <g pointer-events="none">${horizonIsles}</g>

      <rect x="-300" y="${ICE_WATER}" width="1800" height="760" fill="url(#m6DeepG)"/>
      <image href="${artPath('deep')}" x="-40" y="${ICE_WATER}" width="1280" height="680" preserveAspectRatio="none" pointer-events="none"/>
      ${svgImg('fish', 160, ICE_WATER + 210, 32, 'opacity=".75" pointer-events="none"')}
      ${svgImg('fish', 1030, ICE_WATER + 340, 26, 'opacity=".7" pointer-events="none"')}
      <g pointer-events="none">${bubs}</g>`;
  }

  /* 拆分水下冰根层与水上冰山层，确保 sky/deep/plate 全部常驻 DOM 零闪屏 */
  function renderIceUnderLayer(bergs, prog) {
    const n = bergs.length;
    const ci = curBergIdx(n);
    return bergs.map((b, i) => ({ b, i, sl: iceSlot(i, n) }))
      .sort((a, b) => a.sl.c - b.sl.c)
      .map(({ b, i, sl }) => {
        const isC = i === ci && !iceRotating;
        const st = prog[b.id] || {};
        const glowOn = isC && (iceDive || st.broken || st.deepDone);
        const s = (58 * sl.k) * (isC ? 1.12 : 0.92);
        const w = s * 2.4;
        const h = 320 * (isC ? 1.14 : 0.58 + 0.4 * sl.k);
        const op = isC ? (iceDive ? 0.9 : 0.92) : (0.26 + 0.36 * (1 + sl.c) / 2) * sl.fade * (iceDive ? 0.32 : 0.88);
        return `
          <image href="${artPath('under')}" x="${(sl.x - w / 2).toFixed(1)}" y="${ICE_WATER - 8}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="none" opacity="${op.toFixed(2)}" pointer-events="none"/>
          ${glowOn ? `<image href="${ART_BASE}v2/under-glow.webp" class="m6-svg-uglow" x="${(sl.x - w / 2).toFixed(1)}" y="${ICE_WATER - 8}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="none" opacity="${st.broken ? '0.92' : '0.68'}" pointer-events="none"/>` : ''}`;
      }).join('');
  }

  function renderIceBergsLayer(bergs, prog) {
    const T = isNight() ? ICE_THEMES.night : ICE_THEMES.day;
    const n = bergs.length;
    const ci = curBergIdx(n);

    const bergSvgs = bergs.map((b, i) => {
      const sl = iceSlot(i, n);
      const isC = i === ci && !iceRotating;
      const st = prog[b.id] || {};
      const isBroken = Boolean(st.broken);
      const isCracking = iceCrackBergId === b.id;
      const s = (58 * sl.k) * (isC ? 1.14 : 0.9);
      const w = s * 2.3;
      const [W, H] = ART_DIM[b.skin.key];
      const h = (w * H) / W;
      const op = ((0.64 + 0.36 * (1 + sl.c) / 2) * sl.fade).toFixed(2);
      const goldHref = b.skin.hasGold ? (ART_BASE + b.skin.gold) : artPath(b.skin.key);
      const labelY = sl.y - h - (isC ? 14 : 7);
      const fs = (11 + 4 * sl.k).toFixed(1);

      return {
        z: sl.c,
        svg: `
          <g class="m6-svg-berg ${isC ? 'is-c' : ''} ${isBroken ? 'is-broken' : ''}" data-bi="${i}" opacity="${op}">
            <ellipse cx="${sl.x.toFixed(1)}" cy="${(sl.y - 2).toFixed(1)}" rx="${(w * 0.44).toFixed(1)}" ry="${(w * 0.06).toFixed(1)}" fill="${T.shadow[0]}" opacity="${T.shadow[1]}"/>
            ${svgImg(b.skin.key, sl.x, sl.y + w * 0.02, w, `class="m6-sb-base" opacity="${isBroken && b.skin.hasGold ? '0' : '1'}" ${isBroken && !b.skin.hasGold ? 'filter="url(#m6GoldBerg)"' : ''}`)}
            ${b.skin.hasGold ? svgImg(b.skin.key, sl.x, sl.y + w * 0.02, w, `class="m6-sb-gold" opacity="${isBroken ? '1' : '0'}"`, 'bottom', goldHref) : ''}
            ${isCracking ? `<path d="M ${(sl.x - w * 0.03).toFixed(1)} ${(sl.y - h * 0.82).toFixed(1)} L ${(sl.x + w * 0.06).toFixed(1)} ${(sl.y - h * 0.54).toFixed(1)} L ${(sl.x - w * 0.09).toFixed(1)} ${(sl.y - h * 0.28).toFixed(1)} L ${(sl.x + w * 0.04).toFixed(1)} ${(sl.y - h * 0.05).toFixed(1)} M ${(sl.x + w * 0.06).toFixed(1)} ${(sl.y - h * 0.54).toFixed(1)} L ${(sl.x + w * 0.22).toFixed(1)} ${(sl.y - h * 0.38).toFixed(1)} M ${(sl.x - w * 0.09).toFixed(1)} ${(sl.y - h * 0.28).toFixed(1)} L ${(sl.x - w * 0.24).toFixed(1)} ${(sl.y - h * 0.14).toFixed(1)}" class="m6-svg-crack"/>` : ''}
            <text class="m6-svg-lbl ${isBroken ? 'is-gold' : ''}" x="${sl.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="${fs}">${isBroken ? '✦ ' : ''}${esc(b.name)}</text>
          </g>`,
      };
    }).sort((a, b) => a.z - b.z).map((x) => x.svg).join('');

    let foxSvg = '';
    if (!iceRotating && n > 0) {
      const sl = iceSlot(ci, n);
      const s = 58 * sl.k * 1.14;
      const fw = 52, fh = (fw * ART_DIM.fox[1]) / ART_DIM.fox[0];
      foxSvg = `<g class="m6-svg-fox ${iceFoxHop ? 'hop' : ''}" transform="translate(${(sl.x + s * 1.04).toFixed(1)}, ${(sl.y - fh + 4).toFixed(1)})" pointer-events="none">
        <image href="${artPath('fox')}" width="${fw}" height="${fh.toFixed(1)}"/>
      </g>`;
      iceFoxHop = false;
    }

    return `${bergSvgs}${foxSvg}`;
  }

  function updateIceDynamicDom(m, bergs, prog) {
    const uEl = $('#m6IceUnder', m);
    const bEl = $('#m6IceBergs', m);
    if (uEl) uEl.innerHTML = renderIceUnderLayer(bergs, prog);
    if (bEl) bEl.innerHTML = renderIceBergsLayer(bergs, prog);
  }

  function renderIceSvgContent(bergs, prog) {
    const pw = (ICE_PLATE.rx + 66) * 2;
    const ph = (pw * ART_DIM.plate[1]) / ART_DIM.plate[0];
    return `
      <g id="m6IceBg">${renderIceBgLayers()}</g>
      <g id="m6IceUnder">${renderIceUnderLayer(bergs, prog)}</g>
      <g id="m6IcePlate" pointer-events="none"><image ${iceDive ? 'clip-path="url(#m6AboveW)"' : ''} href="${artPath('plate')}" x="${(ICE_PLATE.cx - pw / 2).toFixed(1)}" y="${(ICE_PLATE.cy - ph * 0.47).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" preserveAspectRatio="none"/></g>
      <g id="m6IceBergs">${renderIceBergsLayer(bergs, prog)}</g>
      <g pointer-events="none">${svgImg('chunk', 76, ICE_WATER + 12, 48, 'opacity=".8"')}${svgImg('chunk', 1126, ICE_WATER + 14, 40, 'opacity=".76"')}</g>`;
  }

  /* 60fps HTML5 Canvas 真实物理冰晶粒子破冰特效（最后一座全亮时额外增强金光粒子） */
  function playCanvasIceBreak(stageEl, allLit = false) {
    const canvas = $('#m6FxCanvas', stageEl);
    if (!canvas) return;
    const rect = stageEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const ox = rect.width * 0.5;
    const oy = rect.height * 0.44;
    const total = allLit ? 72 : 48;
    const particles = [];
    for (let i = 0; i < total; i++) {
      const ang = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.25;
      const spd = (allLit ? 3.2 : 2.4) + Math.random() * 5.8;
      const isGold = allLit ? (i % 2 === 0) : (i % 3 === 0);
      particles.push({
        x: ox + (Math.random() - 0.5) * 34,
        y: oy + (Math.random() - 0.5) * 28,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.6,
        size: isGold ? (2.5 + Math.random() * 3.5) : (4 + Math.random() * 6.5),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.16,
        alpha: 1,
        life: 0,
        maxLife: 48 + Math.random() * 26,
        isGold,
      });
    }

    let ringR = 14, ringA = 0.78;
    function tick() {
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = false;
      if (ringA > 0.02) {
        alive = true;
        ringR += 4.6;
        ringA *= 0.91;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ox, oy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${ringA.toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }
      for (const p of particles) {
        p.life++;
        if (p.life >= p.maxLife) continue;
        alive = true;
        p.vx *= 0.965;
        p.vy = p.vy * 0.965 + 0.11; // 柔和重力抛物线
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 1.4));

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        if (p.isGold) {
          ctx.fillStyle = '#fde047';
          ctx.shadowColor = 'rgba(251, 191, 36, .85)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 晶莹多边形冰片
          ctx.fillStyle = 'rgba(224, 242, 254, .92)';
          ctx.strokeStyle = 'rgba(125, 211, 252, .85)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.75, -p.size * 0.15);
          ctx.lineTo(p.size * 0.42, p.size * 0.85);
          ctx.lineTo(-p.size * 0.68, p.size * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (alive) rafIds.push(requestAnimationFrame(tick));
      else ctx.clearRect(0, 0, rect.width, rect.height);
    }
    rafIds.push(requestAnimationFrame(tick));
  }

  function renderIcefieldView(bergs, prog) {
    const n = bergs.length;
    if (!n) return '<div class="m6-empty-sub">先在「看山直答」里搜一个问题，再进入破冰冰原。</div>';
    const ci = curBergIdx(n);
    const b = bergs[ci];
    const st = prog[b.id] || {};
    const isBroken = Boolean(st.broken);
    const brokenCnt = bergs.filter((x) => prog[x.id]?.broken).length;
    const nextUnbrokenIdx = bergs.findIndex((x, idx) => idx !== ci && !prog[x.id]?.broken);

    return `
      <div class="m6-ice-full">
        <div class="m6-ice-stage-v13 ${brokenCnt === n && n > 0 ? 'is-all-lit' : ''}" id="m6IceStage">
          <svg class="m6-ice-svg" id="m6IceSvg" viewBox="0 ${iceVbY.toFixed(1)} 1200 ${ICE_VB_H}" preserveAspectRatio="xMidYMid slice">
            ${renderIceSvgContent(bergs, prog)}
          </svg>
          <canvas class="m6-fx-canvas" id="m6FxCanvas" aria-hidden="true"></canvas>

          <!-- 顶部轻导航条：一个个小冰山图标切换（告别纯文字条！） -->
          <div class="m6-ice-topbar">
            <div class="m6-ice-icons">
              <button type="button" class="m6-it-arr" id="m6RotPrev" title="上一座冰山">${icon('chev-left', 'xs')}</button>
              ${bergs.map((item, idx) => {
                const done = Boolean(prog[item.id]?.broken);
                const iconHref = done && item.skin.hasGold ? (ART_BASE + item.skin.gold) : artPath(item.skin.key);
                return `
                  <button type="button" class="m6-ic-berg-btn ${idx === ci ? 'on' : ''} ${done ? 'done' : ''}" data-rot-to="${idx}" title="${esc(item.name)}${done ? '（已破冰）' : ''}">
                    <img src="${iconHref}" alt="${esc(item.name)}" draggable="false">
                    ${done ? '<i class="m6-ic-star">✦</i>' : ''}
                    <span class="m6-ic-tip">${esc(item.name.slice(0, 5))}</span>
                  </button>`;
              }).join('')}
              <button type="button" class="m6-it-arr" id="m6RotNext" title="下一座冰山">${icon('chev-right', 'xs')}</button>
            </div>
            <span class="m6-ice-prog-pill">✦ 已点亮 <b>${brokenCnt}/${n}</b> 座</span>
          </div>

          <!-- 水上模式：彩色磨砂玻璃极简焦点卡 -->
          ${!iceDive ? `
            <div class="m6-ice-focus-card ${isBroken ? 'is-broken' : ''}" id="m6IceFocus">
              <div class="m6-if-head">
                <div class="m6-if-title-block">
                  <div class="m6-if-badges">
                    <span class="m6-if-idx">知识点 ${ci + 1} / ${n}</span>
                    ${isBroken ? '<span class="m6-if-lit">✦ 已破冰掌握</span>' : ''}
                  </div>
                  <h3>${esc(b.fullTitle)}</h3>
                </div>
                <div class="m6-if-mini-ops">
                  <button type="button" class="m6-if-chip-btn" id="ibxClipLayer" title="摘录到看山手账">${icon('pen', 'xs')}<span>摘录</span></button>
                  ${!isSolo() ? `<button type="button" class="m6-if-chip-btn" id="ibxDiscBerg" title="带去讨论桌">${icon('mic', 'xs')}<span>讨论</span></button>` : ''}
                  ${isBroken ? `<button type="button" class="m6-if-chip-btn is-subtle" id="m6ResetBreak" title="重置此座冰山状态">重置</button>` : ''}
                </div>
              </div>
              <p class="m6-if-oneline">${esc(b.oneLine)}</p>
              <div class="m6-if-foot">
                <div class="m6-if-acts">
                  <button type="button" class="btn m6-dive-btn" id="m6DiveToggle">🫧 潜入水下 <em>${b.understand.length} 原理 · ${b.deep.length} 避坑</em></button>
                  ${isBroken ? `
                    ${nextUnbrokenIdx >= 0
                      ? `<button type="button" class="btn m6-gold-btn" id="m6NextBerg">下一座：${esc(bergs[nextUnbrokenIdx].name)} ›</button>`
                      : `<button type="button" class="btn m6-gold-btn" id="m6AllDoneSum">${icon('sparkle', 'xs')}全部点亮 · 生成小结</button>`}
                  ` : `<button type="button" class="btn m6-gold-btn" id="m6DirectBreak">✦ 破冰掌握</button>`}
                </div>
                ${!iceGestureHintSeen ? '<span class="m6-gesture-cue">↔ 滑动切冰山 · ↓ 下潜</span>' : ''}
              </div>
            </div>` : `
            <!-- 水下模式：彩色磨砂玻璃观点卡挂在冰根左右两侧 -->
            <div class="m6-under-overlay">
              <div class="m6-under-col left">
                <div class="m6-uc-title">浅水 · 核心观点与做法${distillLoading ? '（提炼中…）' : ''}</div>
                ${b.understand.map((u, idx) => `
                  <button type="button" class="m6-uc-card" data-ucard="u:${idx}">
                    <b>${esc(u.short)}</b>
                    <small>${u.n ? `〔${u.n}〕` : ''}${esc(u.author)} · 查看详述 ›</small>
                  </button>`).join('')}
              </div>

              <div class="m6-under-col right">
                <div class="m6-uc-title is-warn">深水 · 必看避坑与边界</div>
                ${b.deep.map((d, idx) => `
                  <button type="button" class="m6-uc-card is-warn" data-ucard="d:${idx}">
                    <span class="tag warn">${esc(d.kind)}</span>
                    <b>${esc(d.short)}</b>
                    <small>${d.n ? `〔${d.n}〕` : ''}${esc(d.author)} · 点击看详述 ›</small>
                  </button>`).join('')}
              </div>
            </div>

            <div class="m6-under-foot">
              <span class="m6-uf-cue">↑ 上滑回海面 · ↔ 切换冰山</span>
              <button type="button" class="btn sm m6-gold-btn" id="m6AscendBreak">⬆ 浮回海面 · 破冰点亮</button>
              <button type="button" class="btn sm m6-if-chip-btn" id="m6BackSurface">回海面</button>
            </div>`}

          <!-- 水下极简卡点开后的 Markdown 精排详情浮层 -->
          ${iceDetailCard ? `
            <div class="m6-uc-modal" id="m6UcModal">
              <div class="m6-ucm-head">
                <div>
                  <span class="tag ${iceDetailCard.isWarn ? 'warn' : ''}">${esc(iceDetailCard.kind)}</span>
                  <b>${esc(iceDetailCard.title)}</b>
                  <small>${esc(iceDetailCard.author)}</small>
                </div>
                <button type="button" class="icon-btn sm" id="m6UcClose">${icon('x', 'xs')}</button>
              </div>
              <div class="m6-ucm-body">${renderMarkdown(iceDetailCard.full, esc)}</div>
              <div class="m6-ucm-foot">
                <button type="button" class="btn sm primary" id="m6UcClip">${icon('pen', 'xs')}摘录到笔记</button>
                ${iceDetailCard.cite ? `<button type="button" class="btn sm" data-cite="${iceDetailCard.cite}">查看知乎依据 〔${iceDetailCard.cite}〕</button>` : ''}
              </div>
            </div>` : ''}
        </div>
      </div>`;
  }

  /* 60fps 平滑转台旋转（原版 map.js 缓动算法） */
  function animateIceRot(m, close, bergs, prog, targetIdx) {
    const n = bergs.length;
    if (iceRotating || n <= 1) return;
    let diff = ((targetIdx - curBergIdx(n)) % n + n) % n;
    if (diff > n / 2) diff -= n;
    if (!diff) return;
    const from = iceRot;
    const to = Math.round(iceRot) + diff;
    const t0 = performance.now();
    iceRotating = true;
    iceBreakInputOpen = false;
    iceDetailCard = null;
    const focusEl = $('#m6IceFocus', m);
    if (focusEl) focusEl.style.opacity = '0';

    function step(now) {
      const k = Math.min(1, (now - t0) / 520);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      iceRot = from + (to - from) * e;
      // 仅更新动态冰山与冰根层，sky/deep/plate 全程常驻 DOM 绝不闪绿屏！
      if (k < 1 && $('#m6IceBergs', m)) {
        updateIceDynamicDom(m, bergs, prog);
        rafIds.push(requestAnimationFrame(step));
      } else {
        iceRot = to;
        iceRotating = false;
        iceFoxHop = true;
        const b = bergs[curBergIdx(n)];
        if (b && !getR().explored.includes(b.name)) { getR().explored.push(b.name); Study.save(); }
        paintWorkspace(m, close);
      }
    }
    rafIds.push(requestAnimationFrame(step));
  }

  /* 60fps 平滑 viewBox 下潜/上浮（若 breakOnArrive=true，回到海面立刻自动一键破冰！） */
  function animateIceDive(m, close, bergs, prog, diveOn, breakOnArrive = false) {
    if (iceDiving || iceRotating) return;
    if (iceDive === diveOn && !breakOnArrive) return;
    const svg = $('#m6IceSvg', m);
    const fromY = iceVbY;
    const toY = diveOn ? ICE_VB_DIVE : ICE_VB_TOP;
    iceDiving = true;
    iceDive = diveOn;
    iceDetailCard = null;
    if (diveOn) {
      const b = bergs[curBergIdx(bergs.length)];
      if (b) { prog[b.id] = { ...(prog[b.id] || {}), deepDone: true }; Study.save(); }
    }
    const t0 = performance.now();
    function step(now) {
      const k = Math.min(1, (now - t0) / 560);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      iceVbY = fromY + (toY - fromY) * e;
      if (svg) svg.setAttribute('viewBox', `0 ${iceVbY.toFixed(1)} 1200 ${ICE_VB_H}`);
      if (k < 1) {
        rafIds.push(requestAnimationFrame(step));
      } else {
        iceVbY = toY;
        iceDiving = false;
        paintWorkspace(m, close);
        if (breakOnArrive) {
          const curB = bergs[curBergIdx(bergs.length)];
          if (curB && !prog[curB.id]?.broken) {
            timers.push(setTimeout(() => executeIceBreak(m, close, bergs, prog, liveResult(), getR()), 80));
          }
        }
      }
    }
    rafIds.push(requestAnimationFrame(step));
  }

  /* 克制高级的破冰反馈：金色细裂纹 → 60fps Canvas 物理冰晶粒子爆发 → 平滑渐亮为日照金山 */
  function executeIceBreak(m, close, bergs, prog, live, R) {
    const b = bergs[curBergIdx(bergs.length)];
    if (!b) return;
    const noteText = breakDraft.trim();
    iceCrackBergId = b.id;
    iceBreakInputOpen = false;
    updateIceDynamicDom(m, bergs, prog);

    timers.push(setTimeout(() => {
      iceCrackBergId = '';
      prog[b.id] = { broken: true, deepDone: true, depth: 3, note: noteText, at: Date.now() };
      if (!R.explored.includes(b.name)) R.explored.push(b.name);
      Study.save();
      const allLit = bergs.every((x) => prog[x.id]?.broken);
      const stage = $('#m6IceStage', m);
      if (stage) {
        if (allLit) stage.classList.add('is-all-lit');
        playCanvasIceBreak(stage, allLit);
      }
      breakDraft = '';
      if (noteText) {
        window.DeskNotes?.addStudyNote?.(`【破冰 · ${b.name}】${noteText}`, (live?.query || R.q || '').slice(0, 14));
      } else {
        window.Report?.refresh?.();
      }
      updateIceDynamicDom(m, bergs, prog);
      toast(allLit ? '✦ 全部知识点已点亮！' : `✦ 已点亮「${b.name}」`);
      timers.push(setTimeout(() => paintWorkspace(m, close), 850));
    }, 340));
  }

  /* ==================== 板块 ③：接入知乎生态的一屏鸟瞰 → 平滑缩放聚焦知识导图 ==================== */
  function renderMindMapView(bergs, sources) {
    const tree = buildBranchTree(bergs);
    const findSrc = (n) => sources.find((s) => s.n === +n) || src(n);
    const totalVotes = sources.reduce((sum, s) => sum + (typeof s.votes === 'number' && s.votes > 0 ? s.votes : 0), 0);
    const prog = progressMapFor(liveResult()?.query || getR().q);

    let activeNode = null;
    let activeBergIdx = -1;
    const activeIds = new Set();
    if (selectedTreeNode) {
      activeIds.add('root');
      activeIds.add(selectedTreeNode);
      if (selectedTreeNode === 'root') activeNode = tree.root;
      tree.branches.forEach((b, bi) => {
        if (b.id === selectedTreeNode) {
          activeNode = b;
          activeBergIdx = bi;
          (b.leaves || []).forEach((lf) => activeIds.add(lf.id));
        } else {
          const lf = (b.leaves || []).find((x) => x.id === selectedTreeNode);
          if (lf) { activeNode = lf; activeBergIdx = bi; activeIds.add(b.id); }
        }
      });
    }

    const activeSrcs = activeNode
      ? [...new Set(activeNode.cites || [])].map((n) => findSrc(n)).filter(Boolean)
      : [];

    let leafIdx = 0;
    return `
      <div class="m6-zm-wrap" data-anim-key="${mapAnimKey}">
        <div class="m6-zm-head">
          <div class="m6-zm-title-row">
            <span class="m6-zh-mark" aria-hidden="true">知</span>
            <h3>知识导图</h3>
            <span class="m6-zh-eco-pill">知乎生态 · ${sources.length} 篇问答${totalVotes ? ` · 累计 ${formatVotes(totalVotes)}` : ''}</span>
          </div>
          <div class="m6-zm-ctrls">
            <button type="button" class="btn sm ghost" id="m6ZmOut" title="缩小">－</button>
            <button type="button" class="btn sm ghost" id="m6ZmFit" title="一屏全局总览">全局总览</button>
            <button type="button" class="btn sm ghost" id="m6ZmIn" title="放大">＋</button>
          </div>
        </div>

        <div class="m6-zm-viewport ${selectedTreeNode ? 'is-focused' : ''}" id="m6ZmViewport">
          <div class="m6-zm-stage" id="m6ZmStage">
            <svg class="m6-zm-wires" id="m6ZmWires" aria-hidden="true"></svg>

            <div class="m6-zm-col is-root">
              <button type="button"
                class="m6-znode is-root ${selectedTreeNode === 'root' ? 'sel' : ''} ${selectedTreeNode && !activeIds.has('root') ? 'dim' : ''}"
                data-tn="root" data-node-id="root" style="--pop-d:40ms">
                <small><i class="m6-zh-dot">知</i> 核心主题</small>
                <b>${esc(tree.root.title)}</b>
                <span>${esc(tree.root.short)} · ${sources.length} 篇知乎依据</span>
              </button>
            </div>

            <div class="m6-zm-rows">
              ${tree.branches.map((b, bi) => {
                const berg = bergs[bi];
                const isLit = Boolean(berg && prog[berg.id]?.broken);
                const bCiteCnt = new Set([...(b.cites || []), ...((b.leaves || []).flatMap((x) => x.cites || []))]).size;
                return `
                <div class="m6-zm-row">
                  <div class="m6-zm-bcell">
                    <button type="button"
                      class="m6-znode is-branch ${isLit ? 'is-lit' : ''} ${selectedTreeNode === b.id ? 'sel' : ''} ${selectedTreeNode && !activeIds.has(b.id) ? 'dim' : ''}"
                      data-tn="${esc(b.id)}" data-node-id="${esc(b.id)}" data-parent="root"
                      style="--pop-d:${160 + bi * 100}ms">
                      <em class="m6-zn-tag">${esc(b.edge)}${isLit ? ' · ✦ 已破冰' : ''}</em>
                      <b>${esc(b.title)}</b>
                      <span>${esc(b.short)}</span>
                      ${bCiteCnt ? `<div class="m6-zn-zh"><i class="m6-zh-dot">知</i><span>关联 ${bCiteCnt} 篇知乎回答</span></div>` : ''}
                    </button>
                  </div>
                  <div class="m6-zm-lcell">
                    ${(b.leaves || []).map((lf) => {
                      const lfSrc = (lf.cites || []).map((n) => findSrc(n)).find(Boolean);
                      const voteTxt = lfSrc ? formatVotes(lfSrc.votes) : '';
                      return `
                      <button type="button"
                        class="m6-znode is-leaf ${lf.kind || ''} ${selectedTreeNode === lf.id ? 'sel' : ''} ${selectedTreeNode && !activeIds.has(lf.id) ? 'dim' : ''}"
                        data-tn="${esc(lf.id)}" data-node-id="${esc(lf.id)}" data-parent="${esc(b.id)}"
                        style="--pop-d:${360 + (leafIdx++) * 80}ms">
                        <em class="m6-zn-tag sm">${esc(lf.edge)}</em>
                        <b>${esc(lf.title)}</b>
                        <span>${esc(lf.short)}</span>
                        ${lfSrc ? `
                          <div class="m6-zn-zh">
                            <i class="m6-zh-dot">知</i>
                            <span>${esc((lfSrc.author || '知乎答主').slice(0, 10))}${voteTxt ? ` · ${esc(voteTxt)}` : ''}</span>
                            <em>原帖 ↗</em>
                          </div>` : ''}
                      </button>`;
                    }).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>

          <!-- 聚焦节点后优雅展开的知乎生态精排详解卡 -->
          ${activeNode ? `
            <div class="m6-zm-detail" id="m6ZmDetail" data-berg-idx="${activeBergIdx}">
              <div class="m6-zmd-top">
                <div>
                  <b>${esc(activeNode.title)}</b>
                  <small>${esc(activeNode.short || '')}</small>
                </div>
                <button type="button" class="btn sm ghost" id="m6ZmBackAll">返回全局总览</button>
              </div>
              <div class="m6-zmd-body">${renderMarkdown(activeNode.detail || activeNode.short || '', esc)}</div>
              ${activeSrcs.length ? `
                <div class="m6-zmd-zhlist">
                  ${activeSrcs.map((s) => `
                    <div class="m6-zmd-zhrow">
                      <span class="m6-zh-dot">知</span>
                      <div class="m6-zmd-zhmeta">
                        <b>〔${s.n}〕${esc(s.title || s.short || '')}</b>
                        <small>${esc(s.author || '知乎答主')}${s.votes != null ? ` · ${esc(formatVotes(s.votes))}` : ''}</small>
                      </div>
                      <button type="button" class="btn sm ghost" data-jump-src="${s.n}">精读</button>
                      <button type="button" class="btn sm primary" data-open="${s.n}">${icon('link', 'xs')}知乎原帖 ↗</button>
                    </div>`).join('')}
                </div>` : ''}
              <div class="m6-zmd-acts">
                <button type="button" class="btn sm primary" id="m6ZmAskMore" data-q="${esc(`${(liveResult()?.query || getR().q || '').slice(0, 16)} ${activeNode.title}`)}">${icon('search', 'xs')}顺着追问知乎</button>
                <button type="button" class="btn sm" id="m6ZmClip">${icon('pen', 'xs')}摘录到看山手账</button>
                ${activeBergIdx >= 0 && activeBergIdx < bergs.length ? `<button type="button" class="btn sm ghost" id="m6ZmGoIce">🫧 去冰原深潜</button>` : ''}
              </div>
            </div>` : ''}
        </div>
      </div>`;
  }

  /* 计算鸟瞰自动适配缩放比例、绘制精准贝塞尔曲线、并处理点击节点平滑缩放居中 */
  function setupMindMapGeometry(rootEl) {
    const vp = $('#m6ZmViewport', rootEl);
    const stage = $('#m6ZmStage', rootEl);
    const svg = $('#m6ZmWires', rootEl);
    if (!vp || !stage || !svg) return;

    // 1. 先按原始 1:1 尺寸测量节点并绘制精准贝塞尔曲线
    stage.style.transition = 'none';
    stage.style.transform = 'translate(0px, 0px) scale(1)';

    const sRect = stage.getBoundingClientRect();
    const w = stage.offsetWidth;
    const h = stage.offsetHeight;
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const nodes = new Map();
    $$('[data-node-id]', stage).forEach((el) => {
      const r = el.getBoundingClientRect();
      nodes.set(el.dataset.nodeId, {
        el,
        left: r.left - sRect.left,
        right: r.right - sRect.left,
        cx: r.left - sRect.left + r.width / 2,
        cy: r.top - sRect.top + r.height / 2,
        isDim: el.classList.contains('dim'),
      });
    });

    const paths = [];
    nodes.forEach((child) => {
      const pid = child.el.dataset.parent;
      if (!pid || !nodes.has(pid)) return;
      const parent = nodes.get(pid);
      const x1 = parent.right, y1 = parent.cy;
      const x2 = child.left, y2 = child.cy;
      const dx = Math.max(30, (x2 - x1) * 0.52);
      const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      const hot = selectedTreeNode && !child.isDim && !parent.isDim;
      paths.push(`<path d="${d}" class="m6-zm-wire ${hot ? 'is-hot' : ''} ${selectedTreeNode && !hot ? 'is-dim' : ''}"/>`);
    });
    svg.innerHTML = paths.join('');

    // 2. 自动计算一屏全貌适配缩放（Fit-to-View，留足周围呼吸感，绝不撑满像全屏弹出！）
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    mapFitZoom = Math.min(0.92, Math.max(0.5, Math.min((vpW - 90) / w, (vpH - 90) / h)));

    const applyTransform = (durMs = 480) => {
      stage.style.transition = durMs > 0 ? `transform ${durMs}ms cubic-bezier(.22, 1, .36, 1)` : 'none';
      stage.style.transform = `translate(${mapTx.toFixed(1)}px, ${mapTy.toFixed(1)}px) scale(${mapZoom.toFixed(3)})`;
    };

    if (selectedTreeNode && nodes.has(selectedTreeNode) && !mapManualMoved) {
      // 两段式推进镜头：先轻微回拉缩小（看清上下文），再丝滑推进放大聚焦到具体节点！
      const nd = nodes.get(selectedTreeNode);
      const pullZ = Math.max(0.46, mapFitZoom * 0.86);
      mapZoom = pullZ;
      mapTx = (vpW - w * pullZ) / 2;
      mapTy = (vpH - h * pullZ) / 2;
      applyTransform(0);
      requestAnimationFrame(() => {
        // 第 1 拍：轻快缩小呼吸（160ms）
        const targetZ = Math.min(1.52, Math.max(1.18, mapFitZoom * 1.56));
        const targetTx = vpW * 0.5 - nd.cx * targetZ;
        const targetTy = vpH * 0.34 - nd.cy * targetZ;
        timers.push(setTimeout(() => {
          mapZoom = targetZ;
          mapTx = targetTx;
          mapTy = targetTy;
          applyTransform(540);
        }, 140));
      });
    } else if (!mapManualMoved) {
      mapZoom = mapFitZoom;
      mapTx = (vpW - w * mapZoom) / 2;
      mapTy = (vpH - h * mapZoom) / 2;
      applyTransform(0);
    } else {
      applyTransform(0);
    }

    // 3. 滚轮缩放 & 鼠标拖拽平移 & 点击空白回到全局总览
    vp.onwheel = (e) => {
      e.preventDefault();
      mapManualMoved = true;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZ = Math.min(2.1, Math.max(0.48, mapZoom * factor));
      const vr = vp.getBoundingClientRect();
      const mx = e.clientX - vr.left;
      const my = e.clientY - vr.top;
      mapTx = mx - (mx - mapTx) * (nextZ / mapZoom);
      mapTy = my - (my - mapTy) * (nextZ / mapZoom);
      mapZoom = nextZ;
      applyTransform(0);
    };

    let dragging = false, sx = 0, sy = 0, stx = 0, sty = 0, moved = false;
    vp.onmousedown = (e) => {
      if (e.target.closest('button, .m6-zm-detail')) return;
      dragging = true; moved = false;
      sx = e.clientX; sy = e.clientY; stx = mapTx; sty = mapTy;
      vp.classList.add('is-grab');
    };
    vp.onmousemove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      mapManualMoved = true;
      mapTx = stx + dx; mapTy = sty + dy;
      applyTransform(0);
    };
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      vp.classList.remove('is-grab');
      if (!moved && selectedTreeNode && !e.target.closest('button, .m6-zm-detail')) {
        selectedTreeNode = '';
        mapManualMoved = false;
        refresh();
      }
    };
    vp.onmouseup = endDrag;
    vp.onmouseleave = endDrag;

    $('#m6ZmFit', rootEl) && ($('#m6ZmFit', rootEl).onclick = () => {
      selectedTreeNode = '';
      mapManualMoved = false;
      mapZoom = mapFitZoom;
      mapTx = (vpW - w * mapZoom) / 2;
      mapTy = (vpH - h * mapZoom) / 2;
      applyTransform(420);
      setTimeout(() => refresh(), 220);
    });
    $('#m6ZmIn', rootEl) && ($('#m6ZmIn', rootEl).onclick = () => {
      mapManualMoved = true;
      const nextZ = Math.min(2.1, mapZoom * 1.22);
      mapTx = vpW / 2 - (vpW / 2 - mapTx) * (nextZ / mapZoom);
      mapTy = vpH / 2 - (vpH / 2 - mapTy) * (nextZ / mapZoom);
      mapZoom = nextZ;
      applyTransform(320);
    });
    $('#m6ZmOut', rootEl) && ($('#m6ZmOut', rootEl).onclick = () => {
      mapManualMoved = true;
      const nextZ = Math.max(0.48, mapZoom * 0.82);
      mapTx = vpW / 2 - (vpW / 2 - mapTx) * (nextZ / mapZoom);
      mapTy = vpH / 2 - (vpH / 2 - mapTy) * (nextZ / mapZoom);
      mapZoom = nextZ;
      applyTransform(320);
    });
  }

  /* ==================== 板块 ④：极简知识小结（学了什么 + 写一句心得 + 是否加入会议纪要） ==================== */
  function renderSummaryTabView() {
    const snap = currentSnapshot();
    const brokenBergs = snap.bergs.filter((b) => b.broken);
    const mdLines = [
      `### ${snap.q}`,
      '',
      ...snap.points.slice(0, 4).map((p, i) => `${i + 1}. ${summarizeOneLine(p, 78)}`),
    ];
    if (brokenBergs.length) {
      mdLines.push('', `> 已破冰掌握（${brokenBergs.length}/${snap.bergs.length}）：${brokenBergs.map((b) => `**${b.name}**`).join('、')}`);
    }

    return `
      <div class="m6-sum-simple">
        <div class="m6-ss-head">
          <h3>知识小结</h3>
        </div>

        <section class="m6-ss-card">
          <div class="m6-ss-label">本次所学</div>
          <div class="m6-md-body">${renderMarkdown(mdLines.join('\n'), esc)}</div>
        </section>

        <section class="m6-ss-card">
          <div class="m6-ss-label">个人心得</div>
          <textarea class="inp m6-ss-ta" id="m6SumNote" rows="3" maxlength="240" placeholder="写一句自己的收获或易错点…">${esc(sumNoteDraft)}</textarea>
        </section>

        <div class="m6-ss-foot">
          <label class="m6-ss-chk">
            <input type="checkbox" id="m6SumJoinMin" ${sumAddToMinutes ? 'checked' : ''}>
            <span>同步到 AI 会议纪要</span>
          </label>
          <button type="button" class="btn primary" id="m6SumCommit">${icon('check', 'xs')}${sumAddToMinutes ? '保存并加入会议纪要' : '保存到笔记'}</button>
        </div>
      </div>`;
  }

  /* ==================== 主工作台渲染（Gemini 左 4 板块 + 右侧纯净大画布） ==================== */
  function paintWorkspace(m, close) {
    const R = getR();
    const live = liveResult();
    const activeGoal = window.App?.activeGoalTitle?.() || '';
    const recent = (Study.S.questions || []).slice(0, 7);
    const inT = !!(window.Room && Room.table);
    const sources = live ? live.sources : (R.isDemo ? SOURCES : []);
    const bergs = phase === 'answer' ? buildKnowledgeBergs() : [];
    const prog = progressMapFor(live?.query || R.q);
    const brokenCnt = bergs.filter((b) => prog[b.id]?.broken).length;
    const hasTopic = phase === 'answer';

    let canvasHTML = '';
    if (wsTab === 'ice' && hasTopic) canvasHTML = renderIcefieldView(bergs, prog);
    else if (wsTab === 'tree' && hasTopic) canvasHTML = renderMindMapView(bergs, sources);
    else if (wsTab === 'summary' && hasTopic) canvasHTML = renderSummaryTabView();
    else canvasHTML = renderAnswerView(bergs, sources, prog, activeGoal, inT);

    m.innerHTML = `
      <div class="m6-shell">
        <aside class="m6-rail">
          <div class="m6-rail-brand">
            <img src="${KS_BASE}ks-wave.png" alt="看山" draggable="false">
            <div>
              <b>看山智学</b>
              <small>直答 · 破冰 · 导图</small>
            </div>
          </div>

          <button type="button" class="m6-new-btn" id="m6NewAsk">${icon('pen', 'xs')}<span>问一个新问题</span></button>

          <nav class="m6-nav" aria-label="知识探索板块">
            <button type="button" class="m6-nav-i ${wsTab === 'answer' ? 'on' : ''}" data-wt="answer">
              <span class="m6-nav-num">1</span>
              <span class="m6-nav-txt"><b>看山直答</b><small>精炼结论与知乎精要</small></span>
            </button>
            <button type="button" class="m6-nav-i is-ice ${wsTab === 'ice' ? 'on' : ''}" data-wt="ice" ${hasTopic ? '' : 'data-need-topic="1"'}>
              <span class="m6-nav-num">2</span>
              <span class="m6-nav-txt"><b>破冰冰原</b><small>${hasTopic ? `已点亮 ${brokenCnt}/${bergs.length} 座冰山` : '转台下潜与破冰点亮'}</small></span>
            </button>
            <button type="button" class="m6-nav-i ${wsTab === 'tree' ? 'on' : ''}" data-wt="tree" ${hasTopic ? '' : 'data-need-topic="1"'}>
              <span class="m6-nav-num">3</span>
              <span class="m6-nav-txt"><b>知识导图</b><small>全局预览与点击缩放</small></span>
            </button>
            <button type="button" class="m6-nav-i ${wsTab === 'summary' ? 'on' : ''}" data-wt="summary" ${hasTopic ? '' : 'data-need-topic="1"'}>
              <span class="m6-nav-num">4</span>
              <span class="m6-nav-txt"><b>知识小结</b><small>沉淀存入 AI 纪要</small></span>
            </button>
          </nav>

          <div class="m6-hist">
            <small class="m6-hist-h">最近探索</small>
            <div class="m6-hist-list">
              ${recent.length ? recent.map((x) => `
                <button type="button" class="m6-hist-i ${hasTopic && R.q === x.q ? 'on' : ''}" data-dq="${esc(x.q)}" data-hist="1" title="${esc(x.q)}">
                  <span>${esc(x.q)}</span>
                </button>`).join('') : '<p class="m6-hist-empty">搜过的知识点会收在这里</p>'}
            </div>
          </div>

          <div class="m6-rail-foot">
            ${!isSolo() && hasTopic ? `<button type="button" class="btn sm ghost block" id="rwToDisc">${icon('mic', 'xs')}${inT ? '回到讨论桌' : '带去讨论桌'}</button>` : ''}
          </div>
        </aside>

        <main class="m6-main">
          ${returnToNotes ? `<button type="button" class="m6-back-notes" id="m6BackNotes">${icon('chev-left', 'xs')}返回手账</button>` : ''}
          <button type="button" class="icon-btn sm m6-close-btn" id="rwClose" title="关闭">${icon('x', 'sm')}</button>
          ${canvasHTML}
        </main>
      </div>`;

    stopKeys(m);
    $('#rwClose', m).onclick = () => close();
    $('#m6BackNotes', m) && ($('#m6BackNotes', m).onclick = () => {
      returnToNotes = false;
      close();
      window.DeskNotes?.openWorkspace?.();
    });

    $('#m6NewAsk', m).onclick = () => {
      resetRequest();
      draft = '';
      phase = 'empty';
      wsTab = 'answer';
      activeSrcDetailN = 0;
      dropOpen = true;
      paintWorkspace(m, close);
      $('#rwSearchIn', m)?.focus();
    };
    $$('[data-wt]', m).forEach((b) => {
      b.onclick = () => {
        if (b.dataset.needTopic === '1') ensureDemoSeeded();
        wsTab = b.dataset.wt;
        if (wsTab === 'ice') {
          if (!R.explored.includes('冰原地图')) { R.explored.push('冰原地图'); Study.save(); }
          const curLive = liveResult();
          if (curLive && !curLive.distilled?.length) loadDistilled(curLive);
        }
        if (wsTab === 'tree') {
          selectedTreeNode = '';
          mapManualMoved = false;
          mapAnimKey++;
        }
        paintWorkspace(m, close);
      };
    });
    $('#rwToDisc', m) && ($('#rwToDisc', m).onclick = () => launchDiscussFromResearch());

    /* 板块 ① 交互 */
    const sIn = $('#rwSearchIn', m);
    const dropEl = $('#rwDrop', m);
    if (sIn) {
      sIn.oninput = (e) => { draft = e.target.value; };
      sIn.onfocus = () => { dropOpen = true; if (dropEl) dropEl.hidden = false; };
      sIn.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); dropOpen = false; ask(); }
        if (e.key === 'Escape') { dropOpen = false; if (dropEl) dropEl.hidden = true; }
      };
    }
    m.onclick = (e) => {
      if (dropOpen && !e.target.closest('.m6-search-bar')) {
        dropOpen = false;
        const d = $('#rwDrop', m);
        if (d) d.hidden = true;
      }
    };
    $('#rwSearchClr', m) && ($('#rwSearchClr', m).onclick = () => { draft = ''; dropOpen = true; paintWorkspace(m, close); $('#rwSearchIn', m)?.focus(); });
    $('#rwSearchGo', m) && ($('#rwSearchGo', m).onclick = () => { dropOpen = false; ask(); });
    $$('[data-dq]', m).forEach((b) => {
      b.onclick = () => { dropOpen = false; draft = b.dataset.dq; wsTab = 'answer'; ask(b.dataset.dq, b.dataset.hist === '1'); };
    });

    $('#rwPickGoal', m) && ($('#rwPickGoal', m).onclick = () => { draft = activeGoal; ask(activeGoal); });
    $('#rwUseDemo', m) && ($('#rwUseDemo', m).onclick = () => { draft = Q; ask(Q); });
    $('#rwUseKaoyan', m) && ($('#rwUseKaoyan', m).onclick = () => { draft = '2027年还值得考研吗'; ask('2027年还值得考研吗'); });
    $('#rsGoZhihuCfg', m) && ($('#rsGoZhihuCfg', m).onclick = () => { close(); window.App?.openSettingsAdvanced?.('zhihu'); });
    $('#rsAnswer', m) && ($('#rsAnswer', m).onclick = () => live && loadAnswer(live));
    $('#m6QuickClipAns', m) && ($('#m6QuickClipAns', m).onclick = () => {
      const snap = currentSnapshot();
      window.DeskNotes?.addClip?.({ text: snap.points.join('\n'), source: '看山知识直答', title: snap.q, q: snap.q, from: '看山直答' });
    });

    const track = $('#m6SrcTrack', m);
    if (track) {
      track.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); track.scrollLeft += e.deltaY; }
      }, { passive: false });
      $('#m6RailPrev', m) && ($('#m6RailPrev', m).onclick = () => track.scrollBy({ left: -300, behavior: 'smooth' }));
      $('#m6RailNext', m) && ($('#m6RailNext', m).onclick = () => track.scrollBy({ left: 300, behavior: 'smooth' }));
    }
    $$('[data-scard]', m).forEach((card) => {
      card.onclick = () => {
        const n = +card.dataset.scard;
        activeSrcDetailN = activeSrcDetailN === n ? 0 : n;
        paintWorkspace(m, close);
        if (activeSrcDetailN) setTimeout(() => $('#m6SrcDetail', m)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
      };
    });
    $('#m6SdClose', m) && ($('#m6SdClose', m).onclick = () => { activeSrcDetailN = 0; paintWorkspace(m, close); });

    /* 板块 ② 原版一体 SVG 转台冰原交互 */
    if (wsTab === 'ice' && hasTopic && bergs.length) {
      const ci = curBergIdx(bergs.length);
      const curB = bergs[ci];
      $$('[data-bi]', m).forEach((g) => {
        g.onclick = () => {
          const idx = +g.dataset.bi;
          if (idx === ci && !iceDive) animateIceDive(m, close, bergs, prog, true);
          else animateIceRot(m, close, bergs, prog, idx);
        };
      });
      $$('[data-rot-to]', m).forEach((btn) => { btn.onclick = () => animateIceRot(m, close, bergs, prog, +btn.dataset.rotTo); });
      $('#m6RotPrev', m) && ($('#m6RotPrev', m).onclick = () => animateIceRot(m, close, bergs, prog, (ci - 1 + bergs.length) % bergs.length));
      $('#m6RotNext', m) && ($('#m6RotNext', m).onclick = () => animateIceRot(m, close, bergs, prog, (ci + 1) % bergs.length));

      $('#m6DiveToggle', m) && ($('#m6DiveToggle', m).onclick = () => animateIceDive(m, close, bergs, prog, true));
      $('#m6BackSurface', m) && ($('#m6BackSurface', m).onclick = () => animateIceDive(m, close, bergs, prog, false));
      $('#m6AscendBreak', m) && ($('#m6AscendBreak', m).onclick = () => animateIceDive(m, close, bergs, prog, false, true));

      $('#m6DirectBreak', m) && ($('#m6DirectBreak', m).onclick = () => executeIceBreak(m, close, bergs, prog, live, R));
      $('#m6ResetBreak', m) && ($('#m6ResetBreak', m).onclick = () => { delete prog[curB.id]; Study.save(); paintWorkspace(m, close); });
      $('#m6NextBerg', m) && ($('#m6NextBerg', m).onclick = () => {
        const nextIdx = bergs.findIndex((x, idx) => idx !== ci && !prog[x.id]?.broken);
        if (nextIdx >= 0) animateIceRot(m, close, bergs, prog, nextIdx);
      });
      $('#m6AllDoneSum', m) && ($('#m6AllDoneSum', m).onclick = () => { wsTab = 'summary'; paintWorkspace(m, close); });

      $$('[data-ucard]', m).forEach((btn) => {
        btn.onclick = () => {
          const [tp, iStr] = btn.dataset.ucard.split(':');
          const idx = +iStr;
          if (tp === 'u' && curB.understand[idx]) {
            const u = curB.understand[idx];
            iceDetailCard = { kind: '浅水 · 核心原理', isWarn: false, title: u.title, author: u.author, full: u.full, cite: u.n };
          } else if (tp === 'd' && curB.deep[idx]) {
            const d = curB.deep[idx];
            iceDetailCard = { kind: `深水 · ${d.kind}`, isWarn: true, title: d.short, author: d.author, full: d.full, cite: d.n };
          }
          paintWorkspace(m, close);
        };
      });
      $('#m6UcClose', m) && ($('#m6UcClose', m).onclick = () => { iceDetailCard = null; paintWorkspace(m, close); });
      $('#m6UcClip', m) && ($('#m6UcClip', m).onclick = () => {
        if (!iceDetailCard) return;
        window.DeskNotes?.addClip?.({
          text: iceDetailCard.full, source: `破冰冰原 · ${iceDetailCard.kind}`,
          title: `${curB.name}：${iceDetailCard.title}`, cite: iceDetailCard.cite || 0,
          q: live?.query || R.q || Q, from: '破冰冰原',
        });
      });

      $('#ibxClipLayer', m) && ($('#ibxClipLayer', m).onclick = () => {
        window.DeskNotes?.addClip?.({
          text: `${curB.oneLine}\n\n${curB.understand[0]?.full || ''}`.trim(),
          source: '破冰冰原', title: curB.fullTitle, cite: curB.cites[0] || 0,
          q: live?.query || R.q || Q, from: '破冰冰原',
        });
      });
      $('#ibxDiscBerg', m) && ($('#ibxDiscBerg', m).onclick = () => {
        launchDiscussFromResearch(`${curB.name} · ${(live?.query || R.q || '').slice(0, 14)}`, {
          n: curB.cites[0] || 1, title: `知识点：${curB.fullTitle}`, para: curB.oneLine, author: '破冰冰原',
        });
      });

      /* 冰原四向全手势交互：触控板/滚轮 + 鼠标拖拽/触屏划动 + 键盘方向键 */
      const stageEl = $('#m6IceStage', m);
      if (stageEl) {
        const goLeft = () => { iceGestureHintSeen = true; animateIceRot(m, close, bergs, prog, (ci - 1 + bergs.length) % bergs.length); };
        const goRight = () => { iceGestureHintSeen = true; animateIceRot(m, close, bergs, prog, (ci + 1) % bergs.length); };
        const goDown = () => { if (!iceDive) { iceGestureHintSeen = true; animateIceDive(m, close, bergs, prog, true); } };
        const goUp = () => { if (iceDive && !iceDetailCard) { iceGestureHintSeen = true; animateIceDive(m, close, bergs, prog, false); } };

        stageEl.addEventListener('wheel', (e) => {
          if (e.target.closest('.m6-uc-modal')) return;
          const ax = Math.abs(e.deltaX), ay = Math.abs(e.deltaY);
          if (ax < 18 && ay < 18) return;
          e.preventDefault();
          const now = Date.now();
          if (now < iceWheelLockUntil || iceRotating || iceDiving) return;
          if (ax > ay && ax >= 24) {
            iceWheelLockUntil = now + 520;
            if (e.deltaX > 0) goRight(); else goLeft();
          } else if (ay >= 22) {
            if (e.deltaY > 0 && !iceDive) { iceWheelLockUntil = now + 560; goDown(); }
            else if (e.deltaY < 0 && iceDive && !iceDetailCard) { iceWheelLockUntil = now + 560; goUp(); }
          }
        }, { passive: false });

        let dragPt = null;
        stageEl.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.target.closest('button, a, input, textarea, .m6-uc-modal')) return;
          dragPt = { x: e.clientX, y: e.clientY, t: Date.now() };
        });
        const finishDrag = (e) => {
          if (!dragPt) return;
          const dx = e.clientX - dragPt.x;
          const dy = e.clientY - dragPt.y;
          dragPt = null;
          if (iceRotating || iceDiving || iceDetailCard) return;
          const ax = Math.abs(dx), ay = Math.abs(dy);
          if (ax >= 46 && ax > ay * 1.15) {
            if (dx < 0) goRight(); else goLeft();
          } else if (ay >= 44 && ay > ax * 1.15) {
            if (!iceDive) goDown();
            else goUp();
          }
        };
        stageEl.addEventListener('pointerup', finishDrag);
        stageEl.addEventListener('pointercancel', () => { dragPt = null; });

        if (iceKeyHandler) window.removeEventListener('keydown', iceKeyHandler);
        iceKeyHandler = (e) => {
          if (!wsModalOpen || wsTab !== 'ice' || iceDetailCard) return;
          if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
          if (e.key === 'ArrowLeft') { e.preventDefault(); goLeft(); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); goRight(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); goDown(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); goUp(); }
        };
        window.addEventListener('keydown', iceKeyHandler);
      }
    } else if (iceKeyHandler) {
      window.removeEventListener('keydown', iceKeyHandler);
      iceKeyHandler = null;
    }

    /* 板块 ③ 可缩放知识导图交互 */
    if (wsTab === 'tree' && hasTopic) {
      requestAnimationFrame(() => setupMindMapGeometry(m));
      $$('[data-tn]', m).forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          selectedTreeNode = selectedTreeNode === b.dataset.tn ? '' : b.dataset.tn;
          mapManualMoved = false;
          paintWorkspace(m, close);
        };
      });
      $('#m6ZmBackAll', m) && ($('#m6ZmBackAll', m).onclick = () => {
        selectedTreeNode = '';
        mapManualMoved = false;
        paintWorkspace(m, close);
      });
      $$('[data-jump-src]', m).forEach((b) => {
        b.onclick = () => {
          wsTab = 'answer';
          activeSrcDetailN = +b.dataset.jumpSrc;
          scrollTargetN = +b.dataset.jumpSrc;
          paintWorkspace(m, close);
        };
      });
      $('#m6ZmAskMore', m) && ($('#m6ZmAskMore', m).onclick = () => {
        const nextQ = $('#m6ZmAskMore', m).dataset.q;
        if (!nextQ) return;
        wsTab = 'answer';
        ask(nextQ, false);
      });
      $('#m6ZmClip', m) && ($('#m6ZmClip', m).onclick = () => {
        const det = $('#m6ZmDetail', m);
        const title = det?.querySelector('.m6-zmd-top b')?.textContent?.trim() || '知识导图节点';
        const body = det?.querySelector('.m6-zmd-body')?.textContent?.trim() || '';
        const firstCiteBtn = det?.querySelector('[data-open]');
        const s = firstCiteBtn ? (sources.find((x) => x.n === +firstCiteBtn.dataset.open) || src(+firstCiteBtn.dataset.open)) : null;
        window.DeskNotes?.addClip?.({
          text: body || title,
          source: s ? `知乎 · ${s.author || '知乎答主'}` : '知识导图',
          title,
          cite: s?.n || 0,
          sourceId: s?.id || '',
          url: s?.url || '',
          q: live?.query || R.q || Q,
          from: '知识导图',
        });
      });
      $('#m6ZmGoIce', m) && ($('#m6ZmGoIce', m).onclick = () => {
        const bIdx = +($('#m6ZmDetail', m)?.dataset.bergIdx ?? -1);
        wsTab = 'ice';
        iceDive = false;
        iceVbY = ICE_VB_TOP;
        if (bIdx >= 0 && bIdx < bergs.length) iceRot = bIdx;
        paintWorkspace(m, close);
      });
    }

    /* 板块 ④ 极简知识小结 */
    if (wsTab === 'summary' && hasTopic) {
      const noteEl = $('#m6SumNote', m);
      if (noteEl) noteEl.oninput = (e) => { sumNoteDraft = e.target.value; };
      $('#m6SumJoinMin', m) && ($('#m6SumJoinMin', m).onchange = (e) => {
        sumAddToMinutes = e.target.checked;
        const btn = $('#m6SumCommit', m);
        if (btn) btn.innerHTML = `${icon('check', 'xs')}${sumAddToMinutes ? '保存并加入会议纪要' : '保存到个人笔记'}`;
      });
      $('#m6SumCommit', m) && ($('#m6SumCommit', m).onclick = () => {
        const snap = currentSnapshot();
        const myNote = sumNoteDraft.trim();
        const points = myNote ? [...snap.points, `我的心得：${myNote}`] : snap.points;
        sumNoteDraft = '';
        close();
        if (sumAddToMinutes) {
          window.AISummary?.createQuestionSummary?.({
            ...snap,
            goal: window.App?.activeGoalTitle?.() || '',
            points,
          });
        } else {
          const text = `【知识小结 · ${snap.q}】\n` + snap.points.slice(0, 4).map((p, i) => `${i + 1}. ${summarizeOneLine(p, 80)}`).join('\n') + (myNote ? `\n\n我的心得：${myNote}` : '');
          window.DeskNotes?.addStudyNote?.(text, (window.App?.activeGoalTitle?.() || '').slice(0, 14));
          window.DeskNotes?.openTab?.('notes');
        }
      });
    }

    bindCards(m, (n) => sources.find((s) => s.n === +n) || src(n));
  }

  function openWorkspace(tab = null, opts = {}) {
    if (tab) wsTab = tab;
    if (opts.openSource) { activeSrcDetailN = opts.openSource; scrollTargetN = opts.openSource; }
    returnToNotes = Boolean(opts.fromNotes);
    if (wsTab === 'tree') { selectedTreeNode = ''; mapManualMoved = false; mapAnimKey++; }
    dropOpen = false;
    wsModalOpen = true;
    modal('', (m, close) => {
      wsCloseFn = close;
      paintWorkspace(m, close);
      // 若浏览器会话已配置知乎实时检索密钥，且当前停留在离线示例，自动用真实知乎接口拉取一次真实问答与原帖链接
      const curR = getR();
      if (curR.isDemo && !liveResult() && !pending && window.SessionKeys?.get('zhihu') && location.protocol !== 'file:') {
        ask(curR.q || Q, false);
      }
    }, 'rw-modal-shell m6-modal-shell', () => {
      stopAnimations();
      iceRotating = false;
      iceDetailCard = null;
      iceCrackBergId = '';
      iceDiving = false;
      if (iceKeyHandler) { window.removeEventListener('keydown', iceKeyHandler); iceKeyHandler = null; }
      returnToNotes = false;
      wsModalOpen = false;
      wsCloseFn = null;
      dropOpen = false;
      setTimeout(() => window.IceMap && IceMap.paintBook(), 220);
    });
  }

  function closeWorkspace() { if (wsCloseFn) wsCloseFn(); }

  /* ---------- 讨论桌侧栏紧凑渲染 ---------- */
  function renderCompact(el) {
    const R = getR();
    const live = liveResult();
    const sources = live ? live.sources : (R.isDemo ? SOURCES : []);
    el.innerHTML = `
      <div class="rs-ask">
        <div class="rs-box">
          <textarea class="inp" id="rsIn" rows="2" maxlength="150" placeholder="在讨论桌里快速搜知乎资料…">${esc(draft)}</textarea>
          <div class="rs-tools"><button type="button" class="btn sm accent" id="rsGo">${icon('search', 'xs')}检索</button></div>
        </div>
      </div>
      <div id="rsBody">
        ${phase === 'loading' ? '<div class="rs-loading"><i></i><i></i><i></i><span>检索中…</span></div>' : ''}
        ${phase === 'answer' && sources.length ? `
          <section class="rs-srcs">
            <div class="rs-h"><span>参考依据（${sources.length} 份）</span></div>
            ${sources.map((s) => srcCard(s, true)).join('')}
          </section>` : (phase === 'empty' ? '<div class="rs-empty-hero"><b>桌内快速检索</b><p>搜到的知乎材料可一键「贴到讨论桌」共享给大家。</p><button type="button" class="btn sm primary" id="rsUseDemo">体验示例题</button></div>' : '')}
      </div>`;
    stopKeys(el);
    const inp = $('#rsIn', el);
    inp.oninput = () => (draft = inp.value);
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } };
    $('#rsGo', el).onclick = () => ask();
    $('#rsUseDemo', el) && ($('#rsUseDemo', el).onclick = () => { draft = Q; ask(Q); });
    bindCards(el, (n) => sources.find((s) => s.n === +n) || src(n));
  }

  function bindCards(box, find) {
    $$('[data-cite]', box).forEach((b) => (b.onclick = () => {
      const n = +b.dataset.cite;
      getR().open = n;
      activeSrcDetailN = n;
      scrollTargetN = n;
      iceDetailCard = null;
      if (wsModalOpen && wsTab !== 'answer') wsTab = 'answer';
      Study.save();
      refresh();
    }));
    $$('[data-srch]', box).forEach((b) => (b.onclick = (e) => {
      if (e.target.closest('button,a,details,summary')) return;
      toggle(+b.dataset.srch);
    }));
    $$('[data-note]', box).forEach((b) => (b.onclick = () => clip(find(b.dataset.note))));
    $$('[data-share]', box).forEach((b) => (b.onclick = () => share(find(b.dataset.share))));
    $$('[data-open]', box).forEach((b) => (b.onclick = () => openOriginal(find(b.dataset.open))));
    if (scrollTargetN) {
      const targetEl = $(`[data-scard="${scrollTargetN}"]`, box) || $(`[data-srch="${scrollTargetN}"]`, box);
      scrollTargetN = 0;
      if (targetEl) {
        setTimeout(() => {
          targetEl.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
          targetEl.classList.add('flash');
          setTimeout(() => targetEl.classList.remove('flash'), 1400);
        }, 45);
      }
    }
  }

  function srcCard(s, inT) {
    const R = getR();
    const key = s.id || s.n;
    const open = R.open === s.n, cited = isCited(key), kept = R.collected.includes(key);
    const commentsHtml = s.comments?.length
      ? `<details class="sc-cmts"><summary>知乎精选评论 · ${s.comments.length} 条</summary>${s.comments.map((text) => `<blockquote>${esc(cleanZhihuText(text))}</blockquote>`).join('')}</details>`
      : '';
    return `<div class="src-card ${open ? 'open' : ''}" data-srch="${s.n}">
      <div class="sc-top"><span class="sc-n">〔${s.n}〕</span><div class="sc-t"><b>${esc(s.title)}</b><small>${esc(s.author || '作者未提供')} · ${esc(formatVotes(s.votes))}</small></div>
        ${cited ? '<span class="tag ok">已贴上桌</span>' : ''}<span class="sc-chev">${icon(open ? 'chev-up' : 'chev-down', 'xs')}</span></div>
      ${open ? `<div class="sc-para">${renderMarkdown(s.para || '该来源仅返回标题，暂无正文片段。', esc)}</div>
        ${commentsHtml}
        <div class="sc-acts">
          <button type="button" class="btn sm" data-open="${s.n}">${icon('link', 'xs')}看原帖</button>
          <button type="button" class="btn sm primary" data-note="${s.n}">${icon('pen', 'xs')}${kept ? '再存一条' : '摘录到笔记'}</button>
          ${inT ? `<button type="button" class="btn sm ${cited ? '' : 'accent'}" data-share="${s.n}">${icon('table', 'xs')}${cited ? '已引用' : '贴到讨论桌'}</button>` : ''}
        </div>` : ''}
    </div>`;
  }

  /* ---------- 检索请求 ---------- */
  function resetRequest() {
    pending?.abort();
    pending = null;
    answerLoading = false;
    failure = '';
    fallbackNotice = '';
  }

  function ensureDemoSeeded() {
    const R = getR();
    if (!R.asked) {
      R.q = draft = Q;
      R.isDemo = true;
      R.asked = true;
      R.liveContext = '';
      phase = 'answer';
      saveQuestionRecord(Q, true);
      Study.save();
    }
  }

  function enterDemoFallback(queryText, notice = '') {
    const R = getR();
    const isDemoQ = isDemoTopic(queryText);
    R.q = draft = queryText;
    R.isDemo = isDemoQ;
    R.asked = true;
    R.liveContext = '';
    R.open = 0;
    activeSrcDetailN = 0;
    iceRot = 0;
    iceDive = false;
    iceVbY = ICE_VB_TOP;
    iceDetailCard = null;
    fallbackNotice = notice;
    saveQuestionRecord(queryText, isDemoQ);
    phase = 'answer';
    Study.save();
    refresh();
    window.IceMap?.paintBook?.();
  }

  async function request(action, args, signal) {
    const res = await fetch('/api/research/' + action, {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      headers: window.SessionKeys?.researchHeaders?.() || { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal,
    });
    if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('offline');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.reason || '检索服务暂不可用');
    return data;
  }

  /* 后台静默调用大模型将知乎原文提炼为极简核心观点（不阻塞主回答） */
  async function loadDistilled(result) {
    if (!result?.context || (Array.isArray(result.distilled) && result.distilled.length)) return;
    if (distillStarted.has(result.context)) return;
    distillStarted.add(result.context);
    distillLoading = true;
    try {
      const data = await request('distill', { context: result.context });
      if (Array.isArray(data?.bergs) && data.bergs.length) {
        result.distilled = data.bergs;
        Study.save();
        if (wsModalOpen && wsTab === 'ice') refresh();
      }
    } catch {
      // 回退到本地智能观点提炼器，静默无感知
    } finally {
      distillLoading = false;
      if (wsModalOpen && wsTab === 'ice') refresh();
    }
  }

  async function loadAnswer(result) {
    const ids = result.sources.filter((s) => s.para).slice(0, 4).map((s) => s.id);
    if (!ids.length) return;
    resetRequest();
    const job = pending = new AbortController();
    answerLoading = true;
    refresh();
    try {
      const answer = await request('answer', { context: result.context, ids }, job.signal);
      if (pending !== job) return;
      result.answer = { ...answer, inputIds: ids };
      Study.save();
    } catch (error) {
      if (pending === job) failure = error.message || '综合答案暂未生成，可直接滑动查看下方精要参考。';
    } finally {
      if (pending === job) { pending = null; answerLoading = false; refresh(); }
    }
  }

  function activate(record, opts = {}) {
    const r = getR();
    r.q = draft = record.q;
    r.isDemo = false;
    r.asked = true;
    r.liveContext = record.result.context;
    r.open = opts.open || 0;
    activeSrcDetailN = opts.open || 0;
    iceRot = 0;
    iceDive = false;
    iceVbY = ICE_VB_TOP;
    iceDetailCard = null;
    fallbackNotice = '';
    phase = 'answer';
    Study.save();
    refresh();
    window.IceMap?.paintBook();
  }

  async function ask(explicitQ, history = false) {
    const R = getR();
    const v = String(explicitQ !== undefined ? explicitQ : draft).trim();
    if (!v) return toast('先写下你想弄明白的问题');
    if (v.length > 150) return toast('请将问题缩短到 150 个字符以内');
    resetRequest();
    scrollTargetN = 0;
    activeSrcDetailN = 0;
    if (history && saved(v)?.result) return activate(saved(v));

    const offline = location.protocol === 'file:';
    if (offline) { R.searches++; enterDemoFallback(v, ''); return; }

    R.q = draft = v;
    R.isDemo = false;
    R.asked = false;
    R.liveContext = '';
    R.open = 0;
    R.searches++;
    const record = saveQuestionRecord(v, false);
    phase = 'loading';
    Study.save();
    refresh();

    const job = pending = new AbortController();
    try {
      const result = await request('search', { query: v }, job.signal);
      if (pending !== job) return;
      record.result = result;
      pending = null;
      activate(record);
      loadDistilled(result);
      await loadAnswer(result);
    } catch (error) {
      if (pending !== job) return;
      pending = null;
      const errMsg = error?.message && error.message !== 'offline' ? error.message : '';
      enterDemoFallback(v, isDemoTopic(v)
        ? ''
        : (errMsg || '当前使用本地知识拆解；如需全网实时知乎回答，可在「设置 → 高级功能」配置密钥。'));
    }
  }

  function toggle(n) {
    const R = getR();
    const next = R.open === n ? 0 : n;
    R.open = next;
    scrollTargetN = next;
    Study.save();
    refresh();
  }

  function focus(n, opts = {}) {
    resetRequest();
    const R = getR();
    if (!R.asked) { R.q = Q; draft = Q; R.isDemo = true; R.asked = true; phase = 'answer'; }
    R.open = n;
    Study.save();
    openWorkspace('answer', { openSource: n, fromNotes: Boolean(opts.fromNotes) });
  }

  function sourceById(ctx, sourceId) {
    if (!sourceId) return null;
    const qs = Study.S.questions || [];
    let record = ctx ? qs.find((x) => x.result?.context === ctx) : null;
    if (!record) {
      const live = liveResult();
      if (live && (!ctx || live.context === ctx)) {
        const matched = live.sources.find((s) => s.id === sourceId);
        if (matched) return { record: saved(getR().q), source: matched };
      }
      record = qs.find((x) => x.result?.sources?.some((s) => s.id === sourceId));
    }
    const source = record?.result?.sources?.find((s) => s.id === sourceId) || null;
    return source ? { record, source } : null;
  }

  function focusSource(ctx, sourceId, opts = {}) {
    const found = sourceById(ctx, sourceId);
    if (!found) { toast('该记录已不在当前缓存，可重新检索'); return false; }
    resetRequest();
    activate(found.record, { open: found.source.n });
    openWorkspace('answer', { openSource: found.source.n, fromNotes: Boolean(opts.fromNotes) });
    return true;
  }

  function focusClip(item, opts = {}) {
    if (!item?.sourceId) return focus(item?.cite || 1, opts);
    const qs = Study.S.questions || [];
    const record = (item.context && qs.find((x) => x.result?.context === item.context))
      || (item.q && saved(item.q)?.result ? saved(item.q) : null)
      || qs.find((x) => x.result?.sources?.some((s) => s.id === item.sourceId));
    const matched = record?.result?.sources?.find((s) => s.id === item.sourceId);
    if (!matched) {
      const href = safeHttpUrl(item.url);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
      else toast('暂无可跳转的原始记录');
      return;
    }
    resetRequest();
    activate(record, { open: matched.n });
    openWorkspace('answer', { openSource: matched.n, fromNotes: Boolean(opts.fromNotes) });
  }

  function openOriginal(s) {
    if (!s) return;
    const href = safeHttpUrl(s.url);
    if (href) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    const q = String(s.title || getR().q || Q).trim();
    if (q) {
      window.open(`https://www.zhihu.com/search?type=content&q=${encodeURIComponent(q)}`, '_blank', 'noopener,noreferrer');
      return;
    }
    toast('该来源暂无可打开的原始链接');
  }

  function clip(s, from, meta) {
    const R = getR();
    if (!s || !s.para) return toast('这份材料没有可摘录的正文片段');
    const key = s.id || s.n;
    if (!R.collected.includes(key)) R.collected.push(key);
    const live = liveResult();
    const ctx = meta?.context || (s.id ? (live?.context || '') : '');
    const qText = meta?.q || (s.id && ctx ? (Study.S.questions.find((x) => x.result?.context === ctx)?.q || R.q) : (R.q || Q));
    window.DeskNotes?.addClip({
      text: cleanZhihuText(s.para),
      source: s.author || '作者未提供',
      title: s.title,
      cite: s.n,
      sourceId: s.id || '',
      context: ctx,
      url: url(s),
      q: qText,
      from: from || '看山直答',
    });
    Study.save();
    refresh();
  }

  function share(s) {
    const R = getR();
    if (!Room.table) return toast('加入讨论桌后可共享');
    const tid = tableId();
    const key = s.id || s.n;
    if (isCited(key)) { Room.locateSource && Room.locateSource(key); return toast('本桌已引用过，已在桌上定位'); }
    const ok = Room.shareSource({ n: s.n, sourceId: s.id, title: s.title, para: cleanZhihuText(s.para), url: url(s), author: s.author });
    if (!ok) { toast('发送失败'); return false; }
    (R.cited[tid] = R.cited[tid] || []).push(key);
    Study.save();
    refresh();
    toast(`已发到「${tableName()}」公共主题区`);
    return true;
  }

  function refresh() {
    const m = $('#modal');
    const mask = $('#modalMask');
    if (wsModalOpen && m && mask && !mask.hidden && wsCloseFn) {
      paintWorkspace(m, wsCloseFn);
    }
    const tb = $('#tvSearch');
    if (tb) renderCompact(tb);
  }

  register('search', {
    title: '看山智学',
    icon: 'search',
    onOpen: (opts) => openWorkspace(opts?.tab || null, opts || {}),
    render: (el) => renderCompact(el),
  });

  const hasActivity = () => {
    const R = getR();
    return R.collected.length > 0 || R.explored.length > 0 || R.searches > 0 || R.asked;
  };

  return {
    Q, SOURCES, src, url,
    render: (el, compact) => (compact ? renderCompact(el) : openWorkspace()),
    openWorkspace, closeWorkspace,
    openIceberg: () => { ensureDemoSeeded(); openWorkspace('ice'); },
    ask, focus, focusSource, focusClip, sourceById,
    clip, share, refresh, isCited, hasActivity, liveResult, openLiveMap,
    currentSnapshot, saveAsQuestionSummary, launchDiscussFromResearch, ensureDemoSeeded,
    get state() { return getR(); },
  };
})();
