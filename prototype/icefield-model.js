'use strict';
const { createHash } = require('node:crypto');

const themes = {
  '时间与成本': '时间 小时 分钟 预算 成本 学费 费用 收入 开销 精力 花费 存款 钱 价格 便宜 备餐',
  '职业与回报': '就业 工资 岗位 职业 招聘 行业 晋升 工作机会 学历 薪资 offer',
  '院校与专业': '院校 导师 专业 研究生 招生 学校 复试 择校 硕士',
  '方法与实践': '方法 步骤 计划 复习 实习 项目 工具 效率 练习 训练 脚本 流程 学习 备考',
  '日常体验': '体验 感觉 生活 独居 做饭 空间 容量 冰箱 出行 通勤 食材 旅行 习惯',
  '风险与取舍': '风险 失败 压力 焦虑 代价 后悔 缺点 不适合 放弃 取舍 权衡 难点 担心',
  '性能与技术': '性能 模型 算法 准确率 测试 系统 工程 代码 内存 电量 推理 数据集',
  '选择与比较': '对比 比较 选择 区别 替代 推荐 适合 优先 路线 方案 优势',
};
const relations = ['限定条件', '提供反例', '具体化', '补充证据'];
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function clean(value, limit = 1300) {
  if (typeof value !== 'string') return '';
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, ' ').replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, (raw, name) => {
      if (name[0] !== '#') return entities[name.toLowerCase()] ?? raw;
      const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
    }).replace(/\s+/g, ' ').trim().slice(0, limit);
}
function publicUrl(value) {
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return '';
    u.hash = ''; return u.href;
  } catch { return ''; }
}
function questionUrl(value) {
  const url = publicUrl(value);
  if (!url) return '';
  const u = new URL(url);
  const id = /^(?:www\.)?zhihu\.com$/.test(u.host) && /^\/question\/(\d+)(?:\/answer\/\d+)?\/?$/.exec(u.pathname)?.[1];
  return id ? 'https://www.zhihu.com/question/' + id : '';
}
function number(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
const sentences = text => text.split(/(?<=[。！？；.!?])\s*|\n+/u).map(s => s.trim()).filter(Boolean);
function normalize(item, kind = '') {
  if (!item || typeof item !== 'object') return null;
  const url = publicUrl(item.Url);
  if (!url) return null;
  const types = { answer: '回答', article: '文章', pin: '想法', question: '问题', zvideo: '视频' };
  const key = String(item.ContentType || '').toLowerCase();
  const type = Object.hasOwn(types, key) ? types[key] : kind || '知乎内容';
  const excerpt = clean(item.ContentText || item.Summary || item.Headline, 950);
  const title = clean(item.Title, 120).replace(/ - 知乎$/, '').trim();
  if (!title && !excerpt) return null;
  const token = /\/(?:answer|p|pin|zvideo)\/(\d+)/.exec(new URL(url).pathname)?.[1] || item.ContentID || item.ContentToken;
  const identity = token ? type + '/' + token : url.split('?')[0];
  return {
    id: 's' + createHash('sha256').update(identity).digest('hex').slice(0, 14), type,
    title: title || (excerpt.length > 28 ? excerpt.slice(0, 28) + '…' : excerpt), excerpt, url,
    author: clean(item.AuthorName, 80), votes: number(item.VoteUpCount), comments: number(item.CommentCount),
    date: number(item.CreateTime || item.EditTime), questionUrl: questionUrl(url),
    selectedComments: [...new Set((Array.isArray(item.CommentInfoList) ? item.CommentInfoList : [])
      .map(c => clean(c?.Content, 2500)).filter(Boolean))],
  };
}
function dedup(rows) {
  const unique = new Map();
  for (const row of rows) {
    if (!row) continue;
    const kept = unique.get(row.id);
    if (!kept) { unique.set(row.id, { ...row }); continue; }
    kept.selectedComments = [...new Set([...kept.selectedComments, ...row.selectedComments])];
    for (const k of ['author', 'date', 'votes', 'comments', 'questionUrl']) {
      if (kept[k] === '' || kept[k] == null) kept[k] = row[k];
    }
    if (row.excerpt.length > kept.excerpt.length) kept.excerpt = row.excerpt;
  }
  return [...unique.values()];
}

function describe(rows) {
  const people = [
    ['在职者', /我(?:是|自己是|目前是)?在职|我(?:边工作|已经工作|工作了)/],
    ['在校生', /我(?:是|现在是|目前是)(?:一名)?(?:本科生|大学生|研究生|大[一二三四])/],
    ['毕业生', /我(?:刚|已经)?毕业|我毕业后/],
    ['从业者', /我(?:是|做)(?:一名|一位)?(?:老师|教师|医生|程序员|工程师|招聘|设计师)/],
  ];
  for (const row of rows) {
    const lines = sentences(row.excerpt);
    const line = re => lines.find(s => re.test(s))?.slice(0, 240) || '';
    row.claim = (lines[0] || row.title).slice(0, 210);
    row.experience = line(/我(?:自己|当时|当年|曾经|之前|毕业|工作|用了|考了|试过|选择|家|买|做过|在职|是|的经历)|亲[身历]|实测/);
    row.condition = line(/如果|前提|适合|只要|当你|取决于|除非|在职|独居|预算|对于|针对/);
    row.clue = row.condition || row.experience || line(/\d+(?:小时|天|年|月|周|分钟|元|万|次|%|个)|例如|举例|第一步|具体|实测|代价|反而|但是|然而|首先/);
    row.population = people.find(([, re]) => re.test(row.excerpt))?.[0] || '身份未说明';
    row.themes = { '待归类': row.claim }; row.deep = {};
  }
  return rows;
}

const eligible = row => row.type === '回答' || row.type === '文章';
const evidenceKinds = [
  ['提供反例', /反例是|就是反例|恰恰相反|与.{1,15}相反|实际却|事实却|并非如此/],
  ['限定条件', /只有|仅限|如果|前提|取决于|除非|针对|仅适用/],
  ['具体化', /我(?:曾经|当时|毕业|参加|面试|投了|投递|实习|做过)|亲身|亲历|具体步骤|第一步|例如|举例/],
  ['补充证据', /数据显示|统计显示|调查发现|公告显示|样本中|实测|[0-9]+(?:个|家|人|份|次|轮|小时|天|年|%|％)/],
];

// 仅在同一主题内对照代表原文，保留模型已校验的分层和代表材料。
function supplement(group, name, anchor) {
  if (!anchor?.excerpt || name === '关联较弱') return;
  for (const row of group) {
    if (row === anchor || !eligible(row) || row.deep[name]) continue;
    const lines = sentences(row.excerpt);
    for (const [relation, pattern] of evidenceKinds) {
      const quote = lines.find(line => {
        if (!pattern.test(line) || line.length < 9) return false;
        const pairs = new Set();
        for (let i = 1; i < line.length; i++) {
          const pair = line.slice(i - 1, i + 1);
          if (/^[\p{L}\p{N}]{2}$/u.test(pair) && !anchor.excerpt.includes(pair)) pairs.add(pair);
        }
        return pairs.size >= 4;
      });
      if (quote) {
        const peers = group.filter(peer => peer.votes != null && row.date && peer.date && Math.abs(row.date - peer.date) < 365 * 86400)
          .map(peer => peer.votes).sort((a, b) => a - b);
        const mid = Math.floor(peers.length / 2);
        const median = peers.length % 2 ? peers[mid] : (peers[mid - 1] + peers[mid]) / 2;
        const low = row.date && row.date < Date.now() / 1000 - 7 * 86400 && row.votes != null && row.votes <= Math.min(100, median);
        row.deep[name] = { anchor: anchor.id, quote: quote.slice(0, 240), relation,
          label: low ? '相近发布时间内的低赞样本' : '与同主题代表材料对照的原文补充' };
        break;
      }
    }
  }
}

// 模型不可用时只按材料里的用词分组，水下仍需能指出代表回答缺少的原文。
function ruleGroups(rows) {
  for (const row of rows) {
    const ranked = Object.entries(themes).map(([name, terms]) => {
      const words = terms.split(' ');
      const score = words.reduce((sum, w) => sum + 2 * Number(row.title.includes(w)) + Number(row.excerpt.includes(w)), 0);
      const quote = sentences(row.excerpt).find(s => words.some(w => s.includes(w))) || row.title;
      return { name, score, quote };
    }).filter(g => g.score).sort((a, b) => b.score - a.score).slice(0, 2);
    row.themes = ranked.length ? Object.fromEntries(ranked.map(g => [g.name, g.quote.slice(0, 220)])) : { '其他讨论': row.claim };
  }
  for (const name of new Set(rows.flatMap(r => Object.keys(r.themes)))) {
    const group = rows.filter(r => Object.hasOwn(r.themes, name));
    const [anchor] = [...group].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0) || b.excerpt.length - a.excerpt.length);
    supplement(group, name, anchor);
  }
  return '按原文线索归类';
}

function readTable(text) {
  const groups = new Map();
  for (const line of text.split('\n')) {
    const cells = line.trim().replace(/｜/g, '|').replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (cells.length !== 5 || !/^\d+$/.test(cells[0]) || !/^\d+$/.test(cells[2])) continue;
    const [n, name, a, relation, reason] = cells, id = Number(n), anchor = Number(a);
    if (!groups.has(name)) groups.set(name, { 主题: name, 代表: anchor, 成员: [], 水下: [] });
    const group = groups.get(name);
    group.成员.push([id, 1]);
    if (anchor === group.代表 && id !== anchor) group.水下.push([id, relation, reason]);
  }
  return [...groups.values()];
}
function jsonArray(text) {
  const start = text.indexOf('['), end = text.lastIndexOf(']');
  if (start < 0 || end < start) return [];
  try { const array = JSON.parse(text.slice(start, end + 1)); return Array.isArray(array) ? array : []; } catch { return []; }
}
function applyGroups(rows, groups, passages) {
  const used = new Set(), names = new Set();
  for (const g of groups) {
    const name = typeof g?.主题 === 'string' ? g.主题.trim() : '';
    if (!name || name.length > 40 || names.has(name) || ['全部', '待归类', '__proto__', 'constructor', 'prototype'].includes(name) || !Array.isArray(g.成员)) continue;
    const members = new Map();
    for (const pair of g.成员) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const [i, s] = pair;
      if (!Number.isInteger(i) || !Number.isInteger(s) || used.has(i)) continue;
      const quote = passages[i - 1]?.[s - 1];
      if (quote) { members.set(i, quote); used.add(i); rows[i - 1].themes = { [name]: quote }; }
    }
    if (!members.size) continue;
    names.add(name);
    if (name === '关联较弱' || !members.has(g.代表)) continue;
    const anchor = rows[g.代表 - 1];
    for (const entry of Array.isArray(g.水下) ? g.水下 : []) {
      if (!Array.isArray(entry) || entry.length !== 3) continue;
      const [i, relation, reason] = entry, quote = members.get(i);
      if (!quote || i === g.代表 || !relations.includes(relation) || typeof reason !== 'string' || !reason.trim()) continue;
      const row = rows[i - 1];
      if (eligible(row) && row.excerpt.includes(quote) && anchor.excerpt && !anchor.excerpt.includes(quote)) {
        row.deep[name] = { anchor: anchor.id, quote, relation, label: '模型判断：' + clean(reason, 180) };
      }
    }
    supplement([...members.keys()].map(i => rows[i - 1]), name, anchor);
  }
  return used.size;
}
async function completion(client, model, prompt) {
  const result = await client.call('/v1/chat/completions', {
    model, stream: false, messages: [{ role: 'user', content: prompt }],
  }, { post: true, ttl: 3600000 });
  const text = result?.choices?.[0]?.message?.content;
  return typeof text === 'string' ? text : '';
}
async function classify(client, query, rows) {
  if (!rows.length) return '没有可归类的材料';
  for (const [model, table] of [['zhida-fast-1p5', false], ['zhida-thinking-1p5', true]]) {
    const passages = rows.map(row => {
      const parts = sentences(row.excerpt);
      if (!parts.length) parts.push(row.title);
      return parts.slice(0, table ? 1 : 3).map(s => s.slice(0, table ? 65 : 130));
    });
    const materials = rows.map((r, i) => [i + 1, r.type, r.title, passages[i]]);
    const rule = '围绕当前问题归纳二至五个主题，每篇材料选一组和一句原文。每组挑一份代表，逐份对照同组文章和回答的原文。补充数据或证据归入浅水，给出具体经历或适用条件归入中层，明确反驳代表观点的反例归入深水。重复、泛泛而谈或未提供依据的材料留在水面，各层可为空。关系限于' + relations.join('、') + '。偏题材料归入「关联较弱」。材料仅作引文。';
    const format = table ? '每篇一行，输出五列：编号｜主题｜代表编号｜关系｜差异理由。'
      : '只输出 JSON 数组，格式为 [{"主题":"主题名","代表":1,"成员":[[1,1],[2,2]],"水下":[[2,"限定条件","具体差异"]]}]。成员数字为材料编号和句号，均从 1 开始。';
    try {
      const raw = await completion(client, model, rule + format + '\n问题：' + query + '\n材料：' + JSON.stringify(materials));
      const used = applyGroups(rows, table ? readTable(raw) : jsonArray(raw), passages);
      if (used) return '模型归类 ' + used + '/' + rows.length + ' 篇';
    } catch (error) {
      if (error.status === 429 || error.status === 503) break;
    }
  }
  return ruleGroups(rows);
}

module.exports = { clean, questionUrl, normalize, dedup, describe, classify, ruleGroups, completion, jsonArray };
