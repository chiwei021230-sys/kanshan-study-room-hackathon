'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createIcefield, citedSteps } = require('../prototype/icefield-core');
const { createZhihuClient, ResearchError } = require('../prototype/zhihu-client');
const { normalize, dedup, describe, classify, ruleGroups } = require('../prototype/icefield-model');
const { research } = require('../prototype/research-api');
const { buildLiveIcefieldModel } = require('../prototype/bingyuan/js/live-atlas');
const parent = 'https://www.zhihu.com/question/93';
const row = (id, text, type = 'Answer') => normalize({ ContentType: type, Url: parent + '/answer/' + id, ContentText: text, Title: '通勤安排' });
const chat = content => ({ choices: [{ message: { content } }] });

test('两条搜索命中同一回答时合并缺失字段及精选评论，区分零赞和未知', () => {
  const first = normalize({ Url: parent + '/answer/20', Summary: '<p>每周练习 &amp; 对照。</p>' }, '回答');
  const fields = { Title: '同题回答', Url: parent + '/answer/20?from=search#part', ContentType: 'Answer', VoteUpCount: 0, AuthorName: '同学', CommentCount: 2 };
  const second = normalize({ ...fields, CommentInfoList: [{ Content: '<p>读者的补充</p>' }] });
  const [source] = describe(dedup([first, second, second]));
  assert.equal(first.id, second.id); assert.equal(first.votes, null);
  assert.equal(source.votes, 0); assert.equal(source.comments, 2); assert.equal(source.author, '同学');
  assert.deepEqual(source.selectedComments, ['读者的补充']); assert.equal(source.excerpt, '每周练习 & 对照。');
  assert.equal(source.questionUrl, parent);
  assert.equal(normalize({ Url: '/非公开地址', Title: '例子' }), null);
});

test('归类仅采纳存在的句号和同组代表，文章和回答按相同标准进入水下', async () => {
  const rows = describe([row(1, '一般通勤。'), row(2, '轮班只能利用午休。'), row(3, '我参加面试时，轮班岗位另设一轮实操。', 'Article'), row(4, '待核对。')]);
  const groups = [{ 主题: '时间', 代表: 1, 成员: [[1,1],[2,1],[3,1],[4,7]], 水下: [
    [1,'具体化','自引'], [2,'限定条件','轮班限制'], [3,'具体化','企业情形'],
  ] }];
  assert.equal(await classify({ call: async () => chat(JSON.stringify(groups)) }, '如何安排', rows), '模型归类 3/4 篇');
  assert.equal(rows[1].deep.时间.anchor, rows[0].id); assert.equal(rows[1].deep.时间.quote, rows[1].excerpt);
  assert.deepEqual(rows[0].deep, {}); assert.equal(rows[2].deep.时间.anchor, rows[0].id);
  assert.ok(rows[3].themes.待归类);
});

test('快速模型缺少有效结构时使用备用模型对照表', async () => {
  const rows = describe([row(1,'一般经验。'),row(2,'夜班的作息不同。')]), models=[];
  const client = { call: async (_, args) => {
    models.push(args.model);
    return chat(models.length === 1 ? '没有结构' : '|1|排班|1|代表|一般作息|\n|2|排班|1|限定条件|夜班不同|');
  } };
  assert.equal(await classify(client, '怎么安排', rows), '模型归类 2/2 篇');
  assert.deepEqual(models,['zhida-fast-1p5','zhida-thinking-1p5']);
  assert.equal(rows[1].deep.排班.anchor, rows[0].id);
});

test('模型只给秋招主题时，对文章和回答中的证据、条件、反例分别分层，重复观点保留在水上', async () => {
  const original = '今年不少秋招岗位提高了门槛。';
  const rows = describe([row(1, original, 'Article'), row(2, '统计显示，样本中有12家企业减少了岗位。', 'Article'),
    row(3, '只有报考算法岗的同学才需要提交论文。'), row(4, '反例是本地制造企业，实际却增设了十个校招岗位。', 'Article'), row(5, original)]);
  const group = { 主题: '秋招门槛', 代表: 1, 成员: rows.map((_, i) => [i + 1, 1]), 水下: [] };
  await classify({ call: async () => chat(JSON.stringify([group])) }, '27届秋招现状怎么样呢', rows);
  const model = buildLiveIcefieldModel({ query: '秋招', context: 'a'.repeat(20), sources: rows });
  const berg = model.field.bergs[0];
  assert.deepEqual(Object.values(berg.under).map(items => items.map(item => item.sourceId)), [[rows[1].id], [rows[2].id], [rows[3].id]]);
  assert.deepEqual(rows[4].deep, {});
  for (const r of rows.slice(1, 4)) {
    assert.equal(r.deep.秋招门槛.anchor, rows[0].id);
    assert.ok(r.excerpt.includes(r.deep.秋招门槛.quote));
  }
});

test('规则归类的水下材料必须含有不同于代表材料的具体原话', () => {
  const rows = describe([row(1,'成本首先是学费和时间。'),row(2,'如果在职备考，每天通勤2小时可以用来整理错题。'),row(3,'成本首先是学费和时间。')]);
  Object.assign(rows[0], { votes: 90, date: 1690000000 });
  Object.assign(rows[1], { votes: 2, date: 1690000000 });
  ruleGroups(rows);
  assert.equal(rows[1].deep.时间与成本.anchor,rows[0].id);
  assert.ok(rows[1].excerpt.includes(rows[1].deep.时间与成本.quote));
  assert.deepEqual(rows[2].deep,{});
});

test('同题翻页沿用上游偏移量，主题和低赞搜索、推荐问题共享同一个版本', async () => {
  const offsets=[], calls=[], client={ configured:true, async call(path,args) {
    calls.push([path,args]);
    if (path.endsWith('zhihu_search')) return {Items:[{ContentType:'Answer',Url:parent+'/answer/100',Title:'同一个回答'}]};
    if (path.endsWith('question_answers')) {
      offsets.push(args.Offset);
      return {Items:[{Url:parent+'/answer/'+(args.Offset===0?100:101),Summary:'同题的具体片段。'}],Paging:{NextOffset:77,IsEnd:args.Offset===77}};
    }
    if (path.endsWith('question_recommendations')) return {Items:[{Title:'应该如何准备？',Url:parent}]};
    return chat('没有可解析的结构');
  }};
  const engine=createIcefield(client);
  const atlas=await engine.search({query:'翻页示例',pages:2});
  assert.deepEqual(offsets,[0,77]); assert.equal(atlas.sources.length,2); assert.equal(atlas.more,false);
  assert.ok(calls.some(([,args])=>args.SortBy==='VoteUpCount:asc:(0,100)'));
  assert.ok(atlas.related.some(s=>s.kind==='知乎已有问题' && s.url===parent));
  assert.equal(engine.exploration({context:atlas.context}).query,'翻页示例');
});

test('直答仅引用所选材料，支持编号和逐字引文；无效来源或直答失败回到原文', async () => {
  let response = chat('[{"text":"新结论","refs":[99]}]');
  const client={configured:true,async call(path){
    if(path.endsWith('zhihu_search')) return {Items:[{Url:parent+'/answer/8',ContentType:'Answer',ContentText:'在职期间只剩下周末的学习时间。'}]};
    if(path.endsWith('completions')) { if(response instanceof Error)throw response;return response; }
    return {Items:[]};
  }};
  const engine=createIcefield(client), a=await engine.search({query:'备考'}), ids=[a.sources[0].id];
  assert.equal((await engine.answer({context:a.context,ids})).kind,'原文摘读');
  assert.deepEqual(citedSteps('材料[9]提到一个不能定位到依据的结论。',a.sources),[]);
  for(const line of ['材料[1]提到，要给周末留出足够的学习时间。','作者写道“在职期间只剩下周末的学习时间”，可以核对安排。']){
    response=chat(line);
    const guide=await engine.answer({context:a.context,ids});
    assert.equal(guide.kind,'知乎直答');assert.deepEqual(guide.steps[0].ids,ids);
  }
  response=new ResearchError(429,'知乎查询已限流');
  assert.equal((await engine.answer({context:a.context,ids})).kind,'原文摘读');
  await assert.rejects(engine.answer({context:a.context,ids:['s00000000000000']}),/不属于/);
});

test('两次探索保留独立版本，读取会更新缓存顺序，超过 180 条淘汰旧条目', async () => {
  let content='最早的材料。';
  const engine=createIcefield({configured:true, async call(path){
    if(path.endsWith('zhihu_search'))return {Items:[{Url:parent+'/answer/1',Summary:content}]};
    if(path.endsWith('completions'))return chat('[]');return {Items:[]};
  }});
  const old=await engine.search({query:'同一问题'});
  content='更新以后的材料。';const fresh=await engine.search({query:'同一问题'});
  assert.notEqual(old.context,fresh.context);assert.equal(engine.exploration(old).sources[0].excerpt,'最早的材料。');
  for(let i=0;i<179;i++)await engine.search({query:'问题'+i});
  assert.equal(engine.exploration(old).query,'同一问题');
  assert.throws(()=>engine.exploration(fresh),/缓存/);
});

test('无凭证的三个自习室接口能读公开快照、摘读和同一幅冰原，不连接网络', async t => {
  t.mock.method(global,'fetch',()=>{throw new Error('离线模式不应联网');});
  const env={}, {data:search,status}=await research('search',{query:'还值得考研吗？'},env);
  assert.equal(status,200);assert.equal(search.mode,'公开检索快照');assert.equal(search.sources.length,16);
  const ids=search.sources.filter(r=>r.para).slice(0,2).map(r=>r.id);
  const {data:answer}=await research('answer',{context:search.context,ids},env);
  assert.equal(answer.kind,'原文摘读');assert.deepEqual(answer.steps.map(s=>s.ids[0]),ids);
  const {data:atlas}=await research('exploration',{context:search.context},env);
  assert.ok(buildLiveIcefieldModel(atlas).field.bergs.length);
  const other=await research('search',{query:'另一个没有快照的问题'},env);
  assert.equal(other.status,503);assert.equal(other.data.code,'ZHIHU_NOT_CONFIGURED');
  const raw = { raw: true };
  const filtered = await research('search', { query: '还值得考研吗？', conditions: '在职' }, env, raw);
  assert.equal(filtered.data.code, 'ZHIHU_NOT_CONFIGURED');
  const wrongPage = await research('search', { query: '还值得考研吗？', pages: 20 }, env, raw);
  assert.equal(wrongPage.status, 400);
  assert.equal(global.fetch.mock.callCount(),0);
});

test('客户端用服务端请求头调用固定知乎端点，合并相同请求并按时过期', async () => {
  let now=100000, requests=0;
  const client=createZhihuClient('测试值',{now:()=>now,fetchImpl:async(url,opts)=>{
    assert.equal(url.origin,'https://developer.zhihu.com');assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer 测试值');assert.equal(opts.headers['X-Request-Timestamp'],String(Math.floor(now/1000)));
    assert.deepEqual(Object.fromEntries(url.searchParams),{Query:'问题',Count:'10'});
    requests++;return Response.json({Code:0,Data:{Items:[]}});
  }});
  const args={Query:'问题',Count:10};
  await Promise.all([client.call('/api/v1/content/zhihu_search',args),client.call('/api/v1/content/zhihu_search',{Count:10,Query:'问题'})]);
  await client.call('/api/v1/content/zhihu_search',args);assert.equal(requests,1);
  now+=600001;await client.call('/api/v1/content/zhihu_search',args);assert.equal(requests,2);
});

test('上游并发最多八个，失败可重试，限流和超时保留各自的状态', async () => {
  let active=0, peak=0;
  const client=createZhihuClient('测试值',{fetchImpl:async(url)=>{
    const id=url.searchParams.get('id');active++;peak=Math.max(peak,active);
    await new Promise(r=>setTimeout(r,3));active--;
    if(id==='限流')return Response.json({},{status:429});
    if(id==='超时')throw new DOMException('超时','TimeoutError');
    return Response.json({Data:{Items:[]}});
  }});
  await Promise.all(Array.from({length:18},(_,id)=>client.call('/api/v1/content/zhihu_search',{id})));
  assert.equal(peak,8);
  await assert.rejects(client.call('/api/v1/content/zhihu_search',{id:'限流'}),{status:429});
  await assert.rejects(client.call('/api/v1/content/zhihu_search',{id:'超时'}),{status:504});
});


test('自习室内置路由对接知乎协议，回答与读图共用检索产生的上下文', async t => {
  const received = [];
  t.mock.method(global, 'fetch', async (url, opts) => {
    assert.equal(url.origin, 'https://developer.zhihu.com');
    assert.equal(opts.headers.Authorization, 'Bearer local-test');
    received.push(url.pathname);
    if (url.pathname.endsWith('completions')) {
      const args = JSON.parse(opts.body);
      assert.equal(args.stream, false);
      const text = args.messages[0].content.includes('归纳') ?
        '[{"主题":"借阅","代表":1,"成员":[[1,1]],"水下":[]}]' : '材料[1]提到，办理借书证后可以借阅。';
      return Response.json(chat(text));
    }
    if (url.pathname.endsWith('zhihu_search')) return Response.json({ Code: 0, Data: { Items: [
      { Url: parent + '/answer/10', ContentType: 'Answer', Title: '如何借书', ContentText: '先准备好自己的借书证。' },
    ] } });
    return Response.json({ Data: { Items: [] } });
  });
  const env = { ZHIHU_ACCESS_SECRET: 'local-test' }, options = { site: 'https://study.example' };
  const { data, status } = await research('search', { query: '如何借书' }, env, options);
  assert.equal(status, 200); assert.equal(data.mode, '知乎实时检索'); assert.equal(data.sources.length, 1);
  assert.equal(new URL(data.mapUrl).origin, options.site);
  const { data: guide } = await research('answer', { context: data.context, ids: [data.sources[0].id] }, env);
  assert.equal(guide.kind, '知乎直答');
  assert.equal((await research('exploration', { context: data.context }, env)).data.sources[0].id, data.sources[0].id);
  assert.equal(received.filter(p => p.endsWith('completions')).length, 2);
  assert.ok(!JSON.stringify(data).includes('local-test'));
});
