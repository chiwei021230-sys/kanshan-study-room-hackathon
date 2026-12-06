'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { research } = require('../prototype/research-api');

const env = { ICEFIELD_API_URL: 'http://icefield.internal:18000', ICEFIELD_PUBLIC_URL: 'https://icefield.example' };
const context = '0123456789abcdef0123';
const id = 's0123456789abcd';

test('自习室只转发问题，引用编号和地图链接与冰原上下文一致', async t => {
  const query = '为什么要固定一个变量？';
  const rows = [
    { id: 'sabcdef01234567', title: '仅返回标题', type: '回答', votes: null },
    { id, title: '对照实验', excerpt: '先保持学习率不变。', url: 'https://www.zhihu.com/question/1/answer/2',
      author: '某作者', type: '回答', votes: 0, themes: { '实验': 1 }, selectedComments: ['再试一次。'] },
  ];
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url.href, env.ICEFIELD_API_URL + '/api/search');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { query });
    return Response.json({ query, context, sources: rows, mode: '知乎实时检索', warnings: ['同题摘要暂不可用'] });
  });
  const res = await research('search', { query: '  ' + query + '  ', ids: [id] }, env);
  assert.equal(res.status, 200);
  const data = res.data;
  assert.equal(data.sources[0].n, 1);
  assert.equal(data.sources[0].id, id);
  assert.equal(data.sources[0].votes, 0);
  assert.deepEqual(data.sources[0].themes, ['实验']);
  assert.deepEqual(data.sources[0].comments, ['再试一次。']);
  assert.equal(data.sources[1].votes, null);
  assert.equal(data.sources[1].para, '');
  assert.deepEqual(data.warnings, ['同题摘要暂不可用']);
  const link = new URL(data.mapUrl);
  assert.equal(link.origin, env.ICEFIELD_PUBLIC_URL);
  assert.equal(link.searchParams.get('explore'), context);
  assert.equal(link.searchParams.get('q'), query);
});

test('综合答案和原文摘读都保留真实材料引用与上游提示', async t => {
  const guide = { kind: '知乎直答', steps: [{ text: '复核这一观点。', ids: [id] }] };
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url.href, env.ICEFIELD_API_URL + '/api/guide');
    const body = JSON.parse(options.body);
    assert.equal(body.context, context);
    assert.deepEqual(body.ids, [id]);
    assert.ok(body.question);
    return Response.json(guide);
  });
  assert.deepEqual((await research('answer', {context, ids: [id]}, env)).data, guide);
  guide.kind = '原文摘读';
  guide.notice = '当前仅展示可复核的片段。';
  assert.deepEqual((await research('answer', {context, ids: [id]}, env)).data, guide);
});

test('空问题、无效引用及未配置的服务可以区分', async t => {
  const called = t.mock.method(global, 'fetch', async () => Response.json({ error: '这次探索已离开服务缓存' }, { status: 400 }));
  for (const q of ['', '问'.repeat(151)]) assert.equal((await research('search', {query: q}, env)).status, 400);
  for (const ids of [[], ['找不到'], Array(5).fill(id)]) assert.equal((await research('answer', {context, ids}, env)).status, 400);
  assert.equal((await research('answer', {context: '无效', ids: [id]}, env)).status, 400);
  assert.equal((await research('search', {query: '有效问题'}, {ICEFIELD_API_URL: '无效地址'})).status, 503);
  assert.equal(called.mock.callCount(), 0);
  const expired = await research('answer', {context, ids: [id]}, env);
  assert.equal(expired.status, 400);
  assert.equal(expired.data.error, '这次探索已离开服务缓存');
  called.mock.mockImplementation(async () => { throw new Error('连接不可用'); });
  assert.equal((await research('search', {query: '另一个问题'}, env)).status, 503);
});

test('同源读图代理仅向 /api/exploration 转发经过校验的 context 并透传缓存失效', async t => {
  const payload = {
    query: '为什么要固定一个变量？',
    context,
    classification: '模型归类 1/1 篇',
    related: [],
    sources: [{ id, title: '对照实验', excerpt: '先保持学习率不变。', themes: { '对照实验': '先保持学习率不变。' }, deep: {} }],
  };
  const called = t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url.href, env.ICEFIELD_API_URL + '/api/exploration');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { context });
    return Response.json(payload);
  });

  const ok = await research('exploration', { context, extra: 'ignored' }, env);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data, payload);

  for (const bad of [null, {}, { context: 'bad' }, { context: 123 }]) {
    const res = await research('exploration', bad, env);
    assert.equal(res.status, 400);
  }
  assert.equal(called.mock.callCount(), 1);

  called.mock.mockImplementation(async () => Response.json({ error: '这次探索已离开服务缓存' }, { status: 400 }));
  const expired = await research('exploration', { context }, env);
  assert.equal(expired.status, 400);
  assert.equal(expired.data.error, '这次探索已离开服务缓存');

  called.mock.mockImplementation(async () => Response.json({ context: 'ffffffffffffffffffff', sources: [] }));
  const mismatch = await research('exploration', { context }, env);
  assert.equal(mismatch.status, 503);

  called.mock.mockImplementation(async () => { throw new Error('连接中断'); });
  const down = await research('exploration', { context }, env);
  assert.equal(down.status, 503);
});
