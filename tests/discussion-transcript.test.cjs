'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path'), vm = require('node:vm');

test('个人字幕、暂停和不同讨论桌隔离，停止前已经采集的尾句保存在原记录', async () => {
  let actions = [], flush;
  const table = {topic:'测试讨论',members:['me']}, other = {topic:'另一桌',members:['me']};
  const state = {minutes:[],aiConfig:{provider:'server'}};
  const ctx = {
    UI: { $:()=>null, $$:()=>actions, toast(){}, icon:()=>'', clock:()=>'', esc:String,
      modal(html, bind) { actions=['pause','resume','stop','gen'].map(x=>({dataset:{x}})); bind({},()=>{}); },
      current:()=>'', },
    Study: {S:state,save(){}}, Room: {table, person:()=>({name:'我'}), refresh(){},sync(){}, finishSpeech:()=>new Promise(r=>{flush=r;})},
    AbortSignal, fetch:async()=>({json:async()=>({ok:false,unconfigured:true,reason:'未配置'})}),
  };
  ctx.window=ctx;vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(__dirname,'../prototype/js/minutes.js'),'utf8'),ctx);
  const minutes=ctx.Minutes;
  assert.equal(minutes.voiceTarget(table),null);
  minutes.request(table);
  const record=minutes.voiceTarget(table);
  minutes.captureVoice(record,'第一句');
  assert.equal(minutes.voiceTarget(other),null);
  minutes.capture({name:'其他',kind:'text',text:'其他桌的文字'},other);
  const press = key => {minutes.control(table); actions.find(b=>b.dataset.x===key).onclick();};
  press('pause');assert.equal(minutes.voiceTarget(table),null);
  minutes.capture({name:'我',kind:'text',text:'暂停期间'},table);
  press('resume');assert.equal(minutes.voiceTarget(table),record);
  press('stop');assert.equal(minutes.voiceTarget(table),null);
  assert.equal(state.minutes.length,0);
  minutes.captureVoice(record,'闭麦前的最后一句');
  flush();await new Promise(r=>setImmediate(r));
  assert.equal(state.minutes[0].status,'transcript');
  assert.deepEqual(Array.from(state.minutes[0].segs,s=>[s.id,s.text]),[['U01','第一句'],['U02','闭麦前的最后一句']]);
  assert.ok(minutes.transcriptHTML(table).includes('闭麦前的最后一句'));
  assert.ok(!minutes.transcriptHTML(other).includes('第一句'));
});
