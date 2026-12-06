const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const code = fs.readFileSync(require.resolve('../prototype/js/study.js'), 'utf8');
const minute = 60000;
function memory() {
  const rows = new Map([['kanshan-proto-mode', 'blank']]);
  return { getItem: k => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, v) };
}
function open(clock, localStorage = memory(), sessionStorage = memory()) {
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  const window = {};
  vm.runInNewContext(code, { window, Date: ClockDate, structuredClone, localStorage, sessionStorage, location: { reload() {} } });
  return window.Study;
}

test('跨午夜休息、切换任务、刷新和删除都按实际学习日期结算', () => {
  const clock = { now: new Date(2026, 11, 5, 23, 40).getTime() };
  const storage = memory(), tab = memory();
  let study = open(clock, storage, tab);
  study.switchTask('a', '读书');
  study.start();
  clock.now += 10 * minute;
  study.pause('rest');
  clock.now += 20 * minute;
  study = open(clock, storage, tab);
  study.switchTask('b', '笔记');
  study.start();
  clock.now += 10 * minute;
  assert.equal(study.todayTotal(), 10 * minute);
  const review = study.end();
  assert.deepEqual({ ...review.dayMs }, { '2026-12-05': 10 * minute, '2026-12-06': 10 * minute });
  assert.equal(review.tasks.length, 2);
  study.start();
  clock.now += 15 * minute;
  study.end();
  study.deleteReview(review.id);
  assert.deepEqual({ ...study.S.days }, { '2026-12-05': 0, '2026-12-06': 15 * minute });
});

test('旧版跨日回顾按原版入账规则扣除，保留同日其他时长', () => {
  const end = new Date(2026, 11, 6, 0, 10).getTime(), ms = 20 * minute;
  const study = open({ now: end });
  study.S.days = { '2026-12-05': 10 * minute, '2026-12-06': 25 * minute };
  study.S.reviews = [{ id: '旧回顾', start: end-ms, end, ms }];
  study.deleteReview('旧回顾');
  assert.equal(study.S.days['2026-12-05'], 0);
  assert.equal(study.S.days['2026-12-06'], 15 * minute);
});

test('休眠区间只按确认结果入账一次，同时归入发生时的任务', () => {
  for (const include of [false, true]) {
    const clock = { now: new Date(2026, 11, 5, 9).getTime() };
    const study = open(clock);
    study.switchTask('a', '读书');
    study.start();
    for (let i = 0; i < 10; i++) { clock.now += minute; study.tick(); }
    clock.now += 5 * minute;
    const gap = study.tick();
    study.switchTask('b', '笔记');
    study.resolveGap(gap, include);
    study.resolveGap(gap, include);
    clock.now += minute;
    const r = study.end();
    assert.equal(r.ms, (include ? 16 : 11) * minute);
    assert.equal(r.tasks.find(t => t.title === '读书').ms, (include ? 15 : 10) * minute);
    assert.equal(r.tasks.find(t => t.title === '笔记').ms, minute);
  }
});

test('当天首次喝水和撤销不影响昨天的记录', () => {
  const clock = { now: new Date(2026, 11, 5, 23, 59).getTime() };
  const s = open(clock);
  const yesterday = s.logWater().item;
  clock.now += 2 * minute;
  const today = s.logWater().item;
  assert.ok(s.logWater().duplicate);
  s.reload();
  assert.equal(s.S.remind.waterLog.length, 2);
  s.undoWater(today.id);
  assert.equal(s.S.remind.waterLog[0].id, yesterday.id);
});

test('第二页只在手动接管后成为计时页，原页保存设置不会写回旧会话', () => {
  const clock = { now: Date.now() }, storage = memory(), tab = memory();
  const a = open(clock, storage, tab);
  a.start();
  const b = open(clock, storage);
  assert.equal(b.isOwner(), false);
  b.pause('rest');
  clock.now += 6000;
  b.tick();
  b.S.night = false;
  b.save();
  assert.equal(open(clock, storage, tab).isOwner(), true);
  assert.equal(b.takeOver(), true);
  a.S.ui.chat = false;
  a.save();
  assert.equal(a.isOwner(), false);
  assert.equal(JSON.parse(storage.getItem(a.KEY)).session.owner, b.TAB);
});

test('存档空间不足有失败结果，释放空间后可重试', () => {
  const storage = memory(), study = open({ now: Date.now() }, storage);
  const write = storage.setItem;
  storage.setItem = () => { throw Error('存储已满'); };
  assert.equal(study.save(), false);
  assert.equal(study.saveFailed(), true);
  storage.setItem = write;
  assert.equal(study.save(), true);
  assert.equal(study.saveFailed(), false);
});


test('本次关闭喝水提醒后休息单独到期，新一轮学习可重新提醒', () => {
  const clock = { now: Date.now() }, s = open(clock);
  Object.assign(s.S.remind, { water: true, rest: true, waterMin: 1, restMin: 1 });
  s.start();
  clock.now += minute;
  assert.equal(s.dueReminder(), 'both');
  s.answer('water', 'session-off');
  assert.equal(s.dueReminder(), 'rest');
  s.reload();
  assert.equal(s.dueReminder(), 'rest');
  s.end();
  s.start();
  clock.now += minute;
  assert.equal(s.dueReminder(), 'both');
});

test('个人空间进入体验再返回，不会用示例覆盖原有任务和记录', () => {
  const clock = { now: Date.now() }, storage = memory();
  const personal = open(clock, storage);
  personal.S.todos.push({ id: 'personal-task', text: '阅读自己的论文', done: false });
  personal.S.days[personal.today()] = 900000;
  personal.save();
  const before = storage.getItem(personal.KEY);
  personal.loadDemoPack();
  assert.equal(storage.getItem(personal.KEY), before);
  const demo = open(clock, storage);
  assert.equal(demo.isDemo(), true);
  assert.notEqual(demo.KEY, personal.KEY);
  assert.ok(demo.S.todos.length > 0);
  demo.clearAllToBlank();
  const restored = open(clock, storage);
  assert.equal(restored.isDemo(), false);
  assert.equal(restored.S.todos[0].id, 'personal-task');
  assert.equal(restored.S.days[restored.today()], 900000);
});

test('个人存档写入失败时，不切换到体验空间', () => {
  const storage = memory(), personal = open({ now: Date.now() }, storage);
  storage.setItem = () => { throw Error('存储已满'); };
  assert.equal(personal.setMode('demo'), false);
  assert.equal(personal.isDemo(), false);
});
