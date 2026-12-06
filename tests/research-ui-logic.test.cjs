'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const { formatVotes, safeHttpUrl, formatStepHtml } = require('../prototype/js/research-format.js');
const { buildLiveIcefieldModel } = require('../prototype/bingyuan/js/live-atlas.js');

const citeHtml = (n) => `<button type="button" class="cite" data-cite="${n}">〔${n}〕</button>`;

test('赞数区分 0 赞与未知赞数，网址校验拒绝非 HTTP(S) 协议', () => {
  assert.equal(formatVotes(0), '👍 0');
  assert.equal(formatVotes(12), '👍 12');
  assert.equal(formatVotes('3.2k'), '👍 3.2k');
  assert.equal(formatVotes(null), '赞数未提供');
  assert.equal(formatVotes(undefined), '赞数未提供');
  assert.equal(formatVotes(''), '赞数未提供');

  assert.equal(safeHttpUrl('https://www.zhihu.com/question/1/answer/2'), 'https://www.zhihu.com/question/1/answer/2');
  assert.equal(safeHttpUrl('http://127.0.0.1:18763/?explore=abc'), 'http://127.0.0.1:18763/?explore=abc');
  assert.equal(safeHttpUrl('javascript:alert(1)'), '');
  assert.equal(safeHttpUrl('data:text/html,hi'), '');
  assert.equal(safeHttpUrl(''), '');
});

test('引用替换复现截图去重、交换输入映射、非引用保留、逐字引文保护与原文摘读', () => {
  const idA = 'saaaaaaaaaaaaaa';
  const idB = 'sbbbbbbbbbbbbbb';
  const idC = 'scccccccccccccc';
  const idD = 'sdddddddddddddd';
  const numberById = new Map([[idA, 1], [idB, 2], [idC, 3], [idD, 4]]);
  const sourceById = new Map([
    [idA, { id: idA, n: 1, para: '固定预处理后比较不同学习率，比如列表第[1]项。' }],
    [idB, { id: idB, n: 2, para: '保持相同学习率，分别观察标准化前后的曲线。' }],
    [idC, { id: idC, n: 3, para: '画梯度范数看周期性尖峰。' }],
    [idD, { id: idD, n: 4, para: '围绕射手打连体体系，大字后截断。' }],
  ]);

  // 1. 复现反馈截图：「输出。” [4] ... 局限[4]。」只保留一个有效 〔4〕
  const dup = formatStepHtml({
    text: '他们的整体输出。” [4] 这类组合的适用条件是队伍愿意围绕射手打；材料也提示“大”字后内容被截断，未完整说明其局限[4]。',
    ids: [idD],
  }, { numberById, inputIds: [idA, idB, idC, idD], sourceById, citeHtml });
  assert.equal((dup.match(/data-cite="4"/g) || []).length, 1);
  assert.ok(!dup.includes('[4]'));
  assert.ok(dup.includes('局限' + citeHtml(4) + '。'));

  // 2. 对读字段示例：交换输入顺序时，模型 [1] 落在页面 〔2〕 上
  const swapped = formatStepHtml({
    text: '先固定学习率观察标准化前后的差异[1]。',
    ids: [idB],
  }, { numberById, inputIds: [idB, idA], sourceById, citeHtml });
  assert.equal(swapped, `先固定学习率观察标准化前后的差异${citeHtml(2)}。`);

  // 3. 保留非引用方括号（[图片]、[0, 1]、[9]、未在 step.ids 的 [2]）与逐字引文内的 [1]
  const kept = formatStepHtml({
    text: '如[图片]所示，数组[0, 1]在材料未选中[2]或越界[9]时照录，且原文“列表第[1]项”也照录。',
    ids: [idA],
  }, { numberById, inputIds: [idA, idB], sourceById, citeHtml });
  assert.ok(kept.includes('[图片]'));
  assert.ok(kept.includes('[0, 1]'));
  assert.ok(kept.includes('[2]'));
  assert.ok(kept.includes('[9]'));
  assert.ok(kept.includes('“列表第[1]项”'));
  assert.ok(kept.endsWith(citeHtml(1)));
  assert.equal((kept.match(/data-cite="1"/g) || []).length, 1);

  // 4. 支持 材料1 写法，以及带前缀的 材料[1] 优先保留
  const wordRef = formatStepHtml({
    text: '根据材料1的对照说明，可这样排查。',
    ids: [idA],
  }, { numberById, inputIds: [idA, idB], sourceById, citeHtml });
  assert.equal(wordRef, `根据材料${citeHtml(1)}的对照说明，可这样排查。`);

  const prefixBracketRef = formatStepHtml({
    text: '根据材料[1]的对照说明，可这样排查[1]。',
    ids: [idA],
  }, { numberById, inputIds: [idA, idB], sourceById, citeHtml });
  assert.equal(prefixBracketRef, `根据材料${citeHtml(1)}的对照说明，可这样排查。`);

  // 5. 原文摘读模式不改写正文，在段末补齐 〔n〕
  const excerptOnly = formatStepHtml({
    text: '原文中本来就有[1]这个编号。',
    ids: [idA],
  }, { numberById, inputIds: [idA], sourceById, isExcerptOnly: true, citeHtml });
  assert.equal(excerptOnly, `原文中本来就有[1]这个编号。${citeHtml(1)}`);
});

test('实时冰原模型完整保留全部来源、多主题、水下三层与 anchor 指向、关联方向与缺省态', () => {
  const sampleAtlas = {
    query: '还值得考研吗？',
    context: '0123456789abcdef0123',
    mode: '知乎实时检索',
    classification: '模型归类 4/5 篇',
    warnings: ['同题摘要暂不可用'],
    sources: [
      {
        id: 's11111111111111', type: '回答', title: '代表作：成本与门槛', excerpt: '先算清楚三年机会成本与岗位门槛。',
        author: '作者甲', url: 'https://www.zhihu.com/question/1/answer/1',
        votes: 0, comments: 0, selectedComments: [],
        themes: { '门槛与选择': '先算清楚三年机会成本与岗位门槛。' }, deep: {},
      },
      {
        id: 's22222222222222', type: '回答', title: '限定条件补充', excerpt: '',
        author: '', url: 'https://www.zhihu.com/question/1/answer/2',
        votes: null, comments: null, selectedComments: [],
        themes: { '门槛与选择': '取决于具体行业。' },
        deep: { '门槛与选择': { anchor: 's11111111111111', quote: '取决于具体行业。', relation: '限定条件', label: '模型判断：补齐行业前提' } },
      },
      {
        id: 's33333333333333', type: '回答', title: '反例补充', excerpt: '有些岗位本科加实习反而更占优势。',
        author: '作者乙', url: 'https://www.zhihu.com/question/1/answer/3',
        votes: 18, comments: 3, selectedComments: ['很认同这一点。'],
        themes: { '门槛与选择': '有些岗位本科加实习反而更占优势。' },
        deep: { '门槛与选择': { anchor: 's11111111111111', quote: '本科加实习更占优。', relation: '提供反例', label: '模型判断：给出反例' } },
      },
      {
        id: 's44444444444444', type: '文章', title: '第二主题文章', excerpt: '复习节奏安排建议。',
        author: '作者丙', url: 'https://zhuanlan.zhihu.com/p/4',
        votes: 5, comments: null, selectedComments: ['收藏了'],
        themes: { '备考规划': '复习节奏安排建议。' }, deep: {},
      },
      {
        id: 's55555555555555', type: '回答', title: '未归类材料', excerpt: '',
        author: '', url: 'https://www.zhihu.com/question/1/answer/5',
        votes: null, comments: null, selectedComments: [],
        themes: {}, deep: {},
      },
    ],
    related: [
      { direction: '反向', title: '反向问题', url: 'https://www.zhihu.com/question/2', kind: '知乎已有问题', reason: '换个假设' },
      { direction: '上游', title: '上游问题', url: '', kind: '建议问法', reason: '先补前提' },
      { direction: '平行', title: '平行问题', url: 'https://www.zhihu.com/question/3', kind: '知乎已有问题', reason: '比较路线' },
      { direction: '下游', title: '下游问题', url: '', kind: '建议问法', reason: '继续行动' },
    ],
  };

  const model = buildLiveIcefieldModel(sampleAtlas);
  const allIds = sampleAtlas.sources.map((r) => r.id).sort();
  assert.deepEqual(Object.keys(model.postsById).sort(), allIds);
  assert.equal(model.bergs.length, 3);

  const themeMain = model.bergs[0];
  assert.equal(themeMain.name, '门槛与选择');
  assert.equal(themeMain.above.length, 1);
  assert.equal(themeMain.above[0].votes, 0);
  assert.equal(themeMain.under.mid.length, 1);
  assert.equal(themeMain.under.mid[0].anchorId, 's11111111111111');
  assert.equal(themeMain.under.mid[0].anchorTitle, '代表作：成本与门槛');
  assert.equal(themeMain.under.deep.length, 1);
  assert.equal(themeMain.under.deep[0].relation, '提供反例');

  const themeSecond = model.bergs[1];
  assert.equal(themeSecond.name, '备考规划');
  assert.equal(themeSecond.underCount, 0);

  const ungrouped = model.bergs[2];
  assert.equal(ungrouped.name, '待归类');
  assert.equal(ungrouped.underCount, 0);

  assert.equal(model.postsById['s22222222222222'].votes, null);
  assert.equal(model.postsById['s22222222222222'].body, '');
  assert.deepEqual(model.postsById['s44444444444444'].selectedComments, ['收藏了']);

  for (const r of sampleAtlas.sources) {
    const loc = model.locateSource(r.id);
    assert.ok(loc, `应能定位到 ${r.id}`);
    assert.equal(loc.post.id, r.id);
  }
  assert.deepEqual(model.relatedIslands.map((x) => x.key), ['opp', 'up', 'par', 'down']);
});
