'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { settings, run } = require('../prototype/discussion-api');
const endpoint = 'https://llmapi.paratera.com/v1';
const config = { provider:'paratera', baseUrl:endpoint, model:'测试模型', apiKey:'testing-only' };

test('服务端配置使用并行智算云，浏览器指定其他端点时不会附带服务端密钥', () => {
  assert.equal(settings({provider:'server'},{}).model,'DeepSeek-V4.1-Flash-1017');
  assert.equal(settings({provider:'paratera'},{}).model,'DeepSeek-V4.1-Flash-1017');
  assert.equal(settings({provider:'paratera',model:'DeepSeek-V3.2'},{}).model,'DeepSeek-V3.2');
  const env = { PARATERA_API_KEY:'test-secret', PARATERA_MODEL:'指定模型' };
  assert.deepEqual(settings({provider:'server'},env),{provider:'paratera',base:endpoint,key:'test-secret',model:'指定模型'});
  assert.equal(settings({provider:'paratera',baseUrl:'https://example.com/v1'},env).key,'');
  assert.equal(settings({provider:'openai'},env).key,'');
  assert.equal(settings({provider:'server',baseUrl:'https://example.com/v1'},env).base,endpoint);
  assert.equal(settings({provider:'openai',baseUrl:'https://api.deepseek.com/v1'}, {OPENAI_API_KEY:'another-test-key'}).key,'');
});

test('断句经过模型接口，原词变化时保留本机记录', async t => {
  let answer = '学习率太大，先减半。';
  t.mock.method(global, 'fetch', async (url,opts) => {
    assert.equal(url,endpoint+'/chat/completions');
    assert.equal(opts.headers.Authorization,'Bearer testing-only');
    assert.equal(JSON.parse(opts.body).model,'测试模型');
    return Response.json({choices:[{message:{content:JSON.stringify({text:answer})}}]});
  });
  const body = {config,text:'学习率太大先减半'};
  assert.equal((await run('refine',body)).text,answer);
  answer = '学习率太小，先加倍。';
  await assert.rejects(run('refine',body),/原词/);
});

test('纪要只接受能定位到实际发言的引用，云服务错误可区分', async t => {
  let failure = false;
  t.mock.method(global,'fetch',async () => failure ? new Response('',{status:401}) : Response.json({
    choices:[{message:{content:'{"recap":[{"text":"继续实验","src":["U01","虚构"]}],"todos":[{"text":"不明事项","src":["U99"]}]}'}}],
  }));
  const body={config,topic:'实验',segs:[{id:'U01',name:'我',text:'继续实验'}]};
  const answer=await run('summarize',body);
  assert.deepEqual(answer.items.recap,[{text:'继续实验',src:['U01']}]);
  assert.deepEqual(answer.items.todos,[]);
  failure=true; await assert.rejects(run('test',{config}),/401/);
});
