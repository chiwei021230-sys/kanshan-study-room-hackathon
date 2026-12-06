/* 问题检索格式化与引用精准替换模块（浏览器 & Node 通用） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ResearchFormat = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function defaultEsc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function formatVotes(votes) {
    if (votes === null || votes === undefined || votes === '') return '赞数未提供';
    return '👍 ' + votes;
  }

  function safeHttpUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
    } catch {
      return '';
    }
  }

  function normWs(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function mapGet(container, key) {
    if (!container || key == null) return undefined;
    if (typeof container.get === 'function') return container.get(key);
    return Object.hasOwn(container, key) ? container[key] : undefined;
  }

  function collectProtectedRanges(text, paraList) {
    const ranges = [];
    if (!paraList.length) return ranges;
    const quoteRe = /“([^”]{2,240})”|「([^」]{2,240})」|『([^』]{2,240})』|"([^"]{2,240})"/g;
    let m;
    while ((m = quoteRe.exec(text)) !== null) {
      const inner = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
      const innerNorm = normWs(inner);
      if (innerNorm.length >= 2 && paraList.some((p) => p.norm.includes(innerNorm))) {
        ranges.push([m.index, m.index + m[0].length]);
      }
    }
    return ranges;
  }

  function isVerbatimMarker(text, start, end, raw, paraList, quoteRanges) {
    if (quoteRanges.some(([qs, qe]) => start >= qs && end <= qe)) return true;
    if (!paraList.length) return false;
    const left = text.slice(Math.max(0, start - 16), start);
    const right = text.slice(end, Math.min(text.length, end + 16));
    const leftMatch = left.match(/([^\s，。！？、；：（）《》「」『』“”"'\[\]【】.,!?;:()]{2,8})$/);
    if (leftMatch) {
      const snippet = leftMatch[1] + raw;
      const snippetNorm = normWs(snippet);
      if (paraList.some((p) => p.raw.includes(snippet) || p.norm.includes(snippetNorm))) return true;
    }
    const rightMatch = right.match(/^([^\s，。！？、；：（）《》「」『』“”"'\[\]【】.,!?;:()]{2,8})/);
    if (rightMatch) {
      const snippet = raw + rightMatch[1];
      const snippetNorm = normWs(snippet);
      if (paraList.some((p) => p.raw.includes(snippet) || p.norm.includes(snippetNorm))) return true;
    }
    return false;
  }

  function formatStepHtml(step, opts = {}) {
    const esc = opts.esc || defaultEsc;
    const citeHtml = opts.citeHtml || ((n) => `[${n}]`);
    const numberById = opts.numberById;
    const inputIds = Array.isArray(opts.inputIds) ? opts.inputIds : [];
    const sourceById = opts.sourceById;
    const isExcerptOnly = Boolean(opts.isExcerptOnly);

    const text = String(step?.text || '');
    const validIds = [];
    const validIdSet = new Set();
    for (const id of Array.isArray(step?.ids) ? step.ids : []) {
      if (typeof id === 'string' && !validIdSet.has(id) && mapGet(numberById, id) != null) {
        validIdSet.add(id);
        validIds.push(id);
      }
    }

    if (isExcerptOnly || !inputIds.length || !validIds.length) {
      return esc(text) + validIds.map((id) => citeHtml(mapGet(numberById, id), id)).join('');
    }

    const paraList = [];
    const seenPara = new Set();
    for (const id of [...inputIds, ...validIds]) {
      if (seenPara.has(id)) continue;
      seenPara.add(id);
      const src = mapGet(sourceById, id);
      const rawPara = String(src?.para ?? src?.excerpt ?? '');
      if (rawPara) paraList.push({ raw: rawPara, norm: normWs(rawPara) });
    }
    const quoteRanges = collectProtectedRanges(text, paraList);

    const candidates = [];
    const bracketRe = /[\[【](\d{1,3})[\]】](?!\()/g;
    let m;
    while ((m = bracketRe.exec(text)) !== null) {
      const refIndex = Number(m[1]);
      if (refIndex < 1 || refIndex > inputIds.length) continue;
      const id = inputIds[refIndex - 1];
      if (!validIdSet.has(id)) continue;
      const start = m.index;
      const end = start + m[0].length;
      if (isVerbatimMarker(text, start, end, m[0], paraList, quoteRanges)) continue;
      const before = text.slice(0, start);
      const hasPrefix = /(?:材料|来源|片段|资料)\s*(?:第)?\s*$/.test(before);
      candidates.push({ start, end, id, hasPrefix, pass: 1 });
    }

    const pass1Ids = new Set(candidates.map((c) => c.id));
    const wordRe = /(?:材料|来源|片段|资料)(\s*(?:第)?\s*(\d{1,2}))(?!\d)/g;
    while ((m = wordRe.exec(text)) !== null) {
      const refIndex = Number(m[2]);
      if (refIndex < 1 || refIndex > inputIds.length) continue;
      const id = inputIds[refIndex - 1];
      if (!validIdSet.has(id) || pass1Ids.has(id)) continue;
      const fullStart = m.index;
      const numEnd = fullStart + m[0].length;
      const numStart = numEnd - m[1].length;
      if (candidates.some((c) => !(numEnd <= c.start || fullStart >= c.end))) continue;
      if (
        isVerbatimMarker(text, fullStart, numEnd, m[0], paraList, quoteRanges) ||
        isVerbatimMarker(text, numStart, numEnd, m[1], paraList, quoteRanges)
      ) {
        continue;
      }
      candidates.push({ start: numStart, end: numEnd, id, hasPrefix: true, pass: 2 });
    }

    const byId = new Map();
    for (const cand of candidates) {
      if (!byId.has(cand.id)) byId.set(cand.id, []);
      byId.get(cand.id).push(cand);
    }

    const actions = [];
    for (const group of byId.values()) {
      const withPrefix = group.find((c) => c.hasPrefix);
      const winner = withPrefix || group[group.length - 1];
      for (const cand of group) {
        actions.push({ ...cand, action: cand === winner ? 'replace' : 'remove' });
      }
    }
    actions.sort((a, b) => a.start - b.start);

    const renderedIds = new Set();
    let html = '';
    let cursor = 0;
    for (let i = 0; i < actions.length; i++) {
      const act = actions[i];
      let seg = text.slice(cursor, act.start);
      if (act.action === 'replace') {
        html += esc(seg) + citeHtml(mapGet(numberById, act.id), act.id);
        renderedIds.add(act.id);
        cursor = act.end;
      } else {
        let nextCursor = act.end;
        const nextChar = text[nextCursor] || '';
        const prevEndsSpace = /[ \t]+$/.test(seg);
        const nextStartsSpace = /^[ \t]+/.test(text.slice(nextCursor));
        if (prevEndsSpace && nextStartsSpace) {
          seg = seg.replace(/[ \t]+$/, '');
          if (/[，。！？、；：”」』）]$/.test(seg)) {
            nextCursor += text.slice(nextCursor).match(/^[ \t]+/)[0].length;
          }
        } else if (prevEndsSpace && (!nextChar || /^[，。！？、；：,.!?;:）」』”]/.test(nextChar))) {
          seg = seg.replace(/[ \t]+$/, '');
        }
        html += esc(seg);
        cursor = nextCursor;
      }
    }
    html += esc(text.slice(cursor));

    for (const id of validIds) {
      if (!renderedIds.has(id)) {
        html += citeHtml(mapGet(numberById, id), id);
      }
    }
    return html;
  }

  /* 清洗知乎/大模型原始文本中的残余 HTML 实体、连续杂乱空白与粗暴换行 */
  function cleanZhihuText(raw) {
    let s = String(raw || '');
    s = s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#39;/gi, "'")
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return s;
  }

  /* 零依赖离线 LaTeX 数学公式 → HTML 排版渲染器（支持希腊字母、上下标、分式、根号、运算符与行内/块级公式） */
  const TEX_SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
    zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
    sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    infty: '∞', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩',
    forall: '∀', exists: '∃', partial: '∂', nabla: '∇',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼',
    pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', cdots: '⋯', ldots: '…',
    to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
    int: '∫', iint: '∬', sum: '∑', prod: '∏', lim: '<span class="km-fn">lim</span>',
    sin: '<span class="km-fn">sin</span>', cos: '<span class="km-fn">cos</span>', tan: '<span class="km-fn">tan</span>',
    ln: '<span class="km-fn">ln</span>', log: '<span class="km-fn">log</span>', exp: '<span class="km-fn">exp</span>',
    max: '<span class="km-fn">max</span>', min: '<span class="km-fn">min</span>',
    left: '', right: '', quad: ' ', qquad: ' ', ',': ' ', ';': ' ', '!': '',
  };

  function renderTexBody(escapedTex) {
    // 兼容已 HTML 转义的文本（如 &#39; / &amp;）
    let s = String(escapedTex || '').replace(/&#39;|&apos;/g, "'");
    // 先处理 \frac{a}{b} 与 \sqrt{a}（最多嵌套 3 层）
    for (let k = 0; k < 3; k++) {
      s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="km-frac"><span class="km-num">$1</span><span class="km-den">$2</span></span>');
      s = s.replace(/\\sqrt\{([^{}]+)\}/g, '<span class="km-sqrt"><span class="km-rad-sign">√</span><span class="km-rad">$1</span></span>');
      s = s.replace(/\\text\{([^{}]+)\}/g, '<span class="km-fn">$1</span>');
      s = s.replace(/\\mathrm\{([^{}]+)\}/g, '<span class="km-fn">$1</span>');
      s = s.replace(/\\mathbf\{([^{}]+)\}/g, '<strong class="km-fn">$1</strong>');
    }
    // 替换常见符号命令
    s = s.replace(/\\([A-Za-z]+|[,;!])/g, (_, name) => (Object.prototype.hasOwnProperty.call(TEX_SYM, name) ? TEX_SYM[name] : `\\${name}`));
    // 处理上下标（先花括号，再单字符）
    for (let k = 0; k < 2; k++) {
      s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>');
      s = s.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
    }
    s = s.replace(/\^([A-Za-z0-9α-ωΑ-Ω′'+\-])/g, '<sup>$1</sup>');
    s = s.replace(/_([A-Za-z0-9α-ωΑ-Ω])/g, '<sub>$1</sub>');
    // 导数撇号与二元运算符微调间距
    s = s.replace(/'/g, '′');
    return s.trim();
  }

  function renderLatexFormula(escapedTex, display = false) {
    const body = renderTexBody(escapedTex);
    return display
      ? `<div class="ks-math-block" role="math">${body}</div>`
      : `<span class="ks-math" role="math">${body}</span>`;
  }

  /* 安全行内 Markdown 渲染（先保护代码与 LaTeX 公式，再渲染 **加粗** / *斜体*，保留已有安全 HTML 标签） */
  function formatInlineMd(escapedHtml) {
    const slots = [];
    const hold = (html) => {
      const idx = slots.length;
      slots.push(html);
      return `\uE000MD${idx}\uE001`;
    };
    let s = String(escapedHtml || '');
    // 1. 行内代码
    s = s.replace(/`([^`\n]{1,120})`/g, (_, code) => hold(`<code class="md-code">${code}</code>`));
    // 2. 块级/行内 LaTeX 公式（$$...$$、$...$、\(...\)）
    s = s.replace(/\$\$([^$\n]{1,240})\$\$/g, (_, tex) => hold(renderLatexFormula(tex, true)));
    s = s.replace(/\$([^$\n]{1,180})\$/g, (_, tex) => (tex.trim() ? hold(renderLatexFormula(tex, false)) : `$${tex}$`));
    s = s.replace(/\\\(([^\n]{1,180})\\\)/g, (_, tex) => hold(renderLatexFormula(tex, false)));
    // 3. 加粗与斜体
    s = s
      .replace(/\*\*([^*\n]{1,120})\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(（])\*([^*\n]{1,80})\*(?=$|[\s)），。！？、；：])/g, '$1<em>$2</em>');
    // 4. 还原受保护的代码与公式节点
    return s.replace(/\uE000MD(\d+)\uE001/g, (_, i) => slots[+i] || '');
  }

  /* 完整安全轻量 Markdown 块级渲染（用于看山直答 & 知乎长文精读） */
  function renderMarkdown(raw, escFn = defaultEsc) {
    const cleaned = cleanZhihuText(raw);
    if (!cleaned) return '';
    // 若原始知乎段落没有换行但很长，按句号智能切分自然段（每 ~130 字成段）
    let normalized = cleaned;
    if (!normalized.includes('\n') && normalized.length > 160) {
      const sents = normalized.split(/(?<=[。！？])/).filter(Boolean);
      const paras = [];
      let buf = '';
      sents.forEach((st) => {
        if (buf.length + st.length > 145 && buf.length > 50) {
          paras.push(buf.trim());
          buf = st;
        } else {
          buf += st;
        }
      });
      if (buf.trim()) paras.push(buf.trim());
      normalized = paras.join('\n\n');
    }

    const lines = normalized.split('\n');
    const out = [];
    let listType = ''; // 'ul' | 'ol' | ''
    const closeList = () => {
      if (listType) { out.push(`</${listType}>`); listType = ''; }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) { closeList(); continue; }
      const mathBlockMatch = line.match(/^(?:\$\$(.+)\$\$|\\\[(.+)\\\])$/);
      if (mathBlockMatch) {
        closeList();
        out.push(renderLatexFormula(escFn(mathBlockMatch[1] || mathBlockMatch[2]), true));
        continue;
      }
      const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeList();
        const lvl = Math.min(4, Math.max(3, hMatch[1].length + 1));
        out.push(`<h${lvl} class="md-h">${formatInlineMd(escFn(hMatch[2]))}</h${lvl}>`);
        continue;
      }
      const qMatch = line.match(/^>\s*(.+)$/);
      if (qMatch) {
        closeList();
        out.push(`<blockquote class="md-quote">${formatInlineMd(escFn(qMatch[1]))}</blockquote>`);
        continue;
      }
      const ulMatch = line.match(/^[-*•·]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== 'ul') { closeList(); listType = 'ul'; out.push('<ul class="md-ul">'); }
        out.push(`<li>${formatInlineMd(escFn(ulMatch[1]))}</li>`);
        continue;
      }
      const olMatch = line.match(/^\d+[.)、]\s+(.+)$/);
      if (olMatch) {
        if (listType !== 'ol') { closeList(); listType = 'ol'; out.push('<ol class="md-ol">'); }
        out.push(`<li>${formatInlineMd(escFn(olMatch[1]))}</li>`);
        continue;
      }
      closeList();
      out.push(`<p class="md-p">${formatInlineMd(escFn(line))}</p>`);
    }
    closeList();
    return out.join('');
  }

  /* 智能提炼 1 句核心观点（跳过“以XX为例/很多人担心/通常指的是”等开头铺垫废话，精准抓取结论/建议/避坑句） */
  function extractCoreViewpoint(raw, maxLen = 34, mode = 'point') {
    const cleaned = cleanZhihuText(raw)
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';
    const sents = cleaned.split(/[。！？；\n]/).map((x) => x.trim()).filter((x) => x.length >= 6);
    if (!sents.length) return cleaned.slice(0, maxLen);

    const introFluff = /^(?:以.{1,16}为例|很多(?:人|同学|在职|新手)|通常指的是|先说(?:一下|背景|结论前)|大家(?:好|都知道)|作为一个|最近看到|首先我们要|关于.{1,14}[，,]?$|「[^」]{1,12}」通常)/;
    const pointCues = mode === 'pitfall'
      ? /不要|切忌|千万|避免|坑|误区|风险|失败|不适合|反例|反而|代价|后果|注意|除非|前提|容易|导致|别/
      : /建议|核心|关键|应该|必须|重点|结论|本质|最好|优先|直接|决定|区别|取决于|方法|关键在于|核心在于|最有效|一定要|可以/;

    let best = sents[0];
    let bestScore = -999;
    sents.slice(0, 12).forEach((st, idx) => {
      let sc = 0;
      if (introFluff.test(st)) sc -= 12;
      if (pointCues.test(st)) sc += 10;
      if (st.length >= 12 && st.length <= 42) sc += 4;
      if (idx > 0 && idx <= 5) sc += 2;
      if (/[？?]$/.test(st)) sc -= 4;
      if (sc > bestScore) { bestScore = sc; best = st; }
    });

    // 去掉句首冗余过渡词，直奔观点本身
    const crisp = best
      .replace(/^(?:其实|所以说|总的来说|简而言之|换句话说|也就是说|个人建议|我的建议是|最重要的是|关键在于|首先|其次|最后|另外)[，,：:\s]*/, '')
      .trim();
    const finalText = crisp.length >= 8 ? crisp : best;
    return finalText.length > maxLen ? finalText.slice(0, maxLen - 1) + '…' : finalText;
  }

  /* 提炼成 1 句可读核心要点 */
  function summarizeOneLine(raw, maxLen = 42) {
    return extractCoreViewpoint(raw, maxLen, 'point');
  }

  function formatSearchResult(atlas, mapUrl) {
    const ordered = atlas.sources.filter(row => row.excerpt).concat(atlas.sources.filter(row => !row.excerpt));
    const sources = ordered.map((row, i) => ({
      n: i + 1, id: row.id, title: row.title, para: row.excerpt || '', author: row.author,
      role: row.type, votes: row.votes, url: row.url, themes: Object.keys(row.themes || {}),
      comments: row.selectedComments || [],
    }));
    return { query: atlas.query, context: atlas.context, mode: atlas.mode, asOf: atlas.asOf,
      warnings: atlas.warnings || [], mapUrl, sources };
  }

  return {
    formatVotes, safeHttpUrl, formatStepHtml, formatSearchResult,
    cleanZhihuText, formatInlineMd, renderMarkdown, summarizeOneLine, extractCoreViewpoint,
  };
});
