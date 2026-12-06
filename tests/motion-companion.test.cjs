'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const prototype = path.join(__dirname, '..', 'prototype');
const scripts = ['public/motion/drinking.js', 'public/motion/recognition.js', 'js/perception.js'];

// 从实际摄像头回调送入姿态帧，观察自习室收到的动作；测试不需要摄像头和模型。
function room({ inTable = false, companion = true } = {}) {
  let capture, now = 0;
  const events = [];
  const context = vm.createContext({
    Date: { now: () => 1700000000000 + now },
    document: { hidden: false, addEventListener() {} },
    CustomEvent: class { constructor(type, {detail}) { this.type = type; this.detail = detail; } },
    dispatchEvent() {},
    Study: {
      S: { status: 'study', remind: { motionCompanion: companion, posture: !companion, calib: { mode: 'screen', ref: {} } } },
      isOwner: () => true, hasSharedCalib: () => !companion, isWaterOffToday: () => false, cooling: () => false,
    },
    CameraVision: {
      state: () => ({ phase: capture ? 'running' : 'idle' }),
      isActive: () => !!capture, isStarting: () => false, setCupEnabled() {},
      start(options) { capture = options; },
    },
  });
  context.window = context;
  for (const file of scripts) vm.runInContext(readFileSync(path.join(prototype, file), 'utf8'), context, { filename: file });
  context.Perception.init({ isInTable: () => inTable, onGesture: kind => events.push({ kind, t: now }) });
  return {
    events,
    get interval() { return capture.intervalMs; },
    leaveTable() { inTable = false; context.Perception.sync(); },
    frame(t, points, extra = {}) {
      now = t;
      capture.onFrame({ t, points, cups: [], objectsFresh: true, aspect: 1, bright: 100, contrast: 25, ...extra });
    },
  };
}

const point = (x, y) => ({ x, y, visibility: .95 });
function seated() {
  const p = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  p[0] = point(.50, .35); p[9] = point(.48, .38); p[10] = point(.52, .38);
  p[11] = point(.37, .55); p[12] = point(.63, .55);
  p[13] = point(.31, .62); p[14] = point(.69, .62);
  p[15] = point(.29, .77); p[16] = point(.71, .77);
  return p;
}

function raised(side, offset, hideElbow = false) {
  const p = seated();
  const handX = side ? .74 - offset : .26 + offset;
  const dir = side ? -1 : 1;
  p[13 + side] = point(handX + dir * .03, .52);
  if (hideElbow) p[13 + side].visibility = 0;
  p[15 + side] = point(handX, .38);
  p[19 + side] = point(handX - dir * .01, .34);
  return p;
}

function chin(side, wristOnly = false) {
  const p = seated();
  const x = value => side ? 1 - value : value;
  p[15 + side] = wristOnly ? point(x(.47), .41) : point(x(.455), .53);
  if (!wristOnly) {
    p[17 + side] = point(x(.478), .419);
    p[19 + side] = point(x(.490), .412);
    p[21 + side] = point(x(.499), .415);
  }
  return p;
}

function feed(target, start, end, pose) {
  for (let t = start; t <= end; t += target.interval) target.frame(t, pose(t));
}
const swing = t => .043 * Math.sin(2 * Math.PI * t / 500);
const times = (target, kind) => target.events.filter(e => e.kind === kind).map(e => e.t);

for (const [side, name] of [[0, '左手'], [1, '右手']]) {
  test(name + '小幅挥动，前臂整体移动、肘被遮挡都能回应', () => {
    for (const hidden of [false, true]) {
      const study = room();
      feed(study, 0, 1600, t => raised(side, swing(t), hidden));
      const hits = times(study, 'wave');
      assert.equal(hits.length, 1);
      assert.ok(hits[0] <= 1000);
    }
  });

  test(name + '指尖或手腕托腮，稳定后回应一次', () => {
    for (const wristOnly of [false, true]) {
      const study = room();
      feed(study, 0, 38000, () => chin(side, wristOnly));
      const hits = times(study, 'think');
      assert.equal(hits.length, 1);
      assert.ok(hits[0] >= 900 && hits[0] <= 1150);
    }
  });
}

test('单次横移、静止举手或身体带着手摇晃均不算挥手', () => {
  for (const movement of ['横移', '举手', '身体移动']) {
    const study = room({ inTable: true });
    feed(study, 0, 2200, t => {
      const p = raised(0, movement === '横移' ? Math.min(t / 500, 1) * .15 : 0);
      if (movement === '身体移动') for (const keypoint of p) keypoint.x += swing(t) * 1.8;
      return p;
    });
    assert.deepEqual(times(study, 'wave'), []);
    assert.equal(times(study, 'table-hand-up').length, 1);
  }
});

test('短暂摸脸、左右手轮流碰脸和过暗画面均不触发托腮', () => {
  const study = room();
  feed(study, 0, 2000, t => t < 625 ? chin(0) : t < 1250 ? chin(1) : seated());
  for (let t = 2125; t <= 4500; t += study.interval) study.frame(t, chin(0), { bright: 5 });
  assert.deepEqual(study.events, []);
});

test('揉眼和扶眼镜停留在上半脸，或只有一个指尖靠近下巴，都不算托腮', () => {
  for (const gesture of ['揉眼', '扶眼镜', '单个指尖']) {
    const study = room();
    feed(study, 0, 2500, () => {
      const p = chin(0);
      if (gesture === '单个指尖') {
        p[17].visibility = 0; p[21].visibility = 0;
      } else {
        p[15] = point(gesture === '揉眼' ? .49 : .57, .335);
        for (const index of [17, 19, 21]) p[index] = point(p[15].x, .31);
      }
      return p;
    });
    assert.deepEqual(study.events, []);
  }
});

test('托腮中短暂遮挡能够续接，放手后能重新回应', () => {
  const study = room();
  feed(study, 0, 3000, t => t === 500 ? [] : chin(0));
  feed(study, 3125, 3750, seated);
  feed(study, 3875, 5250, () => chin(0));
  const hits = times(study, 'think');
  assert.equal(hits.length, 2);
  assert.ok(hits[0] >= 1125 && hits[0] <= 1375);
  assert.ok(hits[1] >= 4775 && hits[1] <= 5000);
});

test('两次独立挥手可以分别回应', () => {
  const study = room();
  feed(study, 0, 1000, t => raised(0, swing(t)));
  feed(study, 1125, 3750, seated);
  feed(study, 3875, 5000, t => raised(1, swing(t - 3875)));
  assert.equal(times(study, 'wave').length, 2);
});

test('喝水和长时间把杯子停在嘴边都不会被当作托腮', () => {
  function cupFrame(target, t, cy) {
    const p = seated();
    p[15] = point(.51, cy + .01);
    target.frame(t, p, { cups: [{ x: .47, y: cy - .055, w: .08, h: .11, score: .95 }] });
  }
  const study = room();
  const heights = [.68, .68, .68, .62, .55, .48, .43, ...Array(15).fill(.402), .46, .55, .63, .68, .68];
  heights.forEach((cy, i) => cupFrame(study, i * study.interval, cy));
  assert.deepEqual(study.events.map(e => e.kind), ['drink']);
  const alreadyRaised = room();
  for (let t = 0; t <= 2200; t += alreadyRaised.interval) cupFrame(alreadyRaised, t, .402);
  assert.deepEqual(alreadyRaised.events, []);
});

test('讨论桌和仅开启坐姿提醒时遵循各自的互动设置', () => {
  const table = room({ inTable: true });
  feed(table, 0, 1700, () => chin(0));
  assert.deepEqual(times(table, 'think'), []);
  table.leaveTable();
  feed(table, 1750, 3250, () => chin(0));
  assert.deepEqual(times(table, 'think'), [2750]);
  const posture = room({ companion: false });
  assert.ok(posture.interval > table.interval);
  feed(posture, 0, 4500, () => chin(0));
  assert.deepEqual(posture.events, []);
});

test('一只手稳稳拿着杯子时，空着的另一只手仍可托腮', () => {
  const study = room();
  for (let t = 0; t <= 2000; t += study.interval) {
    const p = chin(0);
    p[16] = point(.66, .70);
    study.frame(t, p, { cups: [{ x: .61, y: .64, w: .10, h: .12, score: .95 }] });
  }
  assert.deepEqual(study.events.map(e => e.kind), ['think']);
});
