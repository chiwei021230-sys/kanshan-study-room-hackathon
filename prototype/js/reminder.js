/* 提醒调度、动作联动与呈现层（仅本人视图）
 * - 统一管理四类提醒与合并提醒的到期检查、排队、发言延后、闭麦复核
 * - 响应 Perception 输出的 M3~M8 动作联动（挥手、伸懒腰、久离回座、举杯喝水确认、讨论桌举手、托腮思考）
 * - 所有互动联动遵循“低优先级不打断正式提醒、不自动扣时长、未确认不记喝水”
 */
window.Reminder = (function () {
  const { $, $$, esc } = UI;

  let hooks = {
    say: () => {},
    hideBubble: () => {},
    rest: () => {},
    away: () => {},
    endStudy: () => {},
    isInTable: () => false,
    openCalibration: () => {},
    tableHandUp: () => {},
    tableWave: () => {},
    tableNod: () => {},
    turnOnNight: () => {},
    roomCount: () => 1,
    greetFriends: () => [],
    onChanged: () => {},
  };

  let activeReminder = null;
  let speaking = false;
  let pcardT = null;
  let pollT = null;
  const queue = [];
  let drainTimer = null;

  const RMD = () => ({
    ...CFG.REMINDERS,
    both: {
      name: '喝水和休息',
      pose: 'drink',
      text: '喝口水，顺便活动一下？',
      actions: [['rest', '去休息'], ['done', '喝过了'], ['later', '稍后'], ['session-off', '本次不提醒']],
    },
  });

  function isUserTyping() {
    const a = document.activeElement;
    return !!(a && a.closest && a.closest('input, textarea, [contenteditable="true"]'));
  }

  function emitEvent(detail) {
    try { window.dispatchEvent(new CustomEvent('kanshan:perception-event', { detail })); } catch (e) {}
  }

  function isStillValid(type) {
    if (Study.S.status !== 'study' || !Study.isOwner()) return false;
    if (type === 'goal') return true;
    if (Study.S.remind.quietSession) return false;
    if (Study.S.remind.mutedTypes?.includes(type)) return false;
    if (type === 'water' || type === 'rest' || type === 'both') return Study.isReminderDue(type);
    if (type === 'posture') {
      return !!(Study.S.remind.posture && !Study.cooling('posture') && window.Perception?.isDeviated('posture'));
    }
    return false;
  }

  function resolveNextFromQueue() {
    while (queue.length) {
      const type = queue.shift();
      if (type === 'both') {
        const wDue = Study.isReminderDue('water');
        const rDue = Study.isReminderDue('rest');
        if (wDue && rDue && Study.S.remind.merge) return 'both';
        if (wDue) return 'water';
        if (rDue) return 'rest';
        continue;
      }
      if (isStillValid(type)) return type;
    }
    return null;
  }

  function updateQueuePip() {
    $('#railRemind')?.classList.toggle('has-pip', queue.length > 0);
  }

  function drainQueue() {
    clearTimeout(drainTimer);
    drainTimer = setTimeout(() => {
      if (speaking || activeReminder || isUserTyping() || window.IceMap?.isOpen?.()) return;
      const next = resolveNextFromQueue();
      updateQueuePip();
      if (next) present(next);
    }, 450);
  }

  function showPcard(text, actions, handlers) {
    const p = $('#pcard');
    if (!p) return;
    clearTimeout(pcardT);
    p.innerHTML = `<span class="tag" style="margin:0 0 8px">仅自己可见</span><p>${esc(text)}</p><div class="b-actions">${actions.map(([id, l]) => `<button data-a="${id}">${l}</button>`).join('')}</div>`;
    p.hidden = false;
    $$('[data-a]', p).forEach((b) => {
      b.onclick = () => {
        p.hidden = true;
        clearTimeout(pcardT);
        handlers.onAction(b.dataset.a);
      };
    });
    pcardT = setTimeout(() => {
      p.hidden = true;
      handlers.onTimeout();
    }, 15000);
  }

  function present(type) {
    const R = RMD()[type];
    if (!R) return;
    activeReminder = type;
    $('#railRemind')?.classList.add('alert');
    Audio2.chime();
    const handlers = {
      onAction: (act) => onAction(type, act),
      onTimeout: () => {
        Study.ignored(type);
        endReminder();
        hooks.onChanged?.();
      },
    };
    if (hooks.isInTable() || window.IceMap?.isOpen?.()) {
      showPcard(R.text, R.actions, handlers);
      return;
    }
    if (Study.S.status !== 'away') Avatar.once(R.pose, 0);
    hooks.say(R.text, 15000, { private: true, reminder: true, actions: R.actions, ...handlers });
  }

  function trigger(type) {
    if (!isStillValid(type)) return;
    if (activeReminder) {
      if (activeReminder !== type && !queue.includes(type)) {
        queue.push(type);
        updateQueuePip();
        emitEvent({ source: 'reminder', kind: type, action: 'queue', text: `${RMD()[type]?.name || type}因当前有提醒正在展示而排队` });
      }
      return;
    }
    const deferForBusy = type !== 'goal' && (speaking || isUserTyping() || window.IceMap?.isOpen?.());
    if (deferForBusy) {
      if (!queue.includes(type)) {
        queue.push(type);
        updateQueuePip();
        const reason = speaking ? '讨论桌发言' : window.IceMap?.isOpen?.() ? '冰原阅读' : '输入文字';
        emitEvent({ source: 'reminder', kind: type, action: 'defer', text: `${RMD()[type]?.name || type}因${reason}而暂缓` });
      }
      return;
    }
    emitEvent({ source: 'reminder', kind: type, action: 'present', text: `弹出「${RMD()[type]?.name || type}」：${RMD()[type]?.text || ''}` });
    present(type);
  }

  function endReminder() {
    clearTimeout(pcardT);
    activeReminder = null;
    $('#railRemind')?.classList.remove('alert');
    if (!hooks.isInTable()) Avatar.release();
    drainQueue();
  }

  function falsePositive() {
    hooks.say('收到，那就不打扰啦。', 2200);
    UI.modal(
      `<h2>感谢反馈</h2><p class="sub">已结束这次提醒。如果经常误报，可以重新校准你的舒适坐姿；反馈不会直接让模型“学会”，重新校准才会更新基准。</p>
      <div class="foot"><button class="btn" data-x="0">暂不</button><button class="btn primary" data-x="1">重新校准</button></div>`,
      (m, close) => {
        $$('[data-x]', m).forEach((b) => {
          b.onclick = () => {
            close();
            if (b.dataset.x === '1') hooks.openCalibration('posture');
          };
        });
      }
    );
  }

  function onAction(type, act) {
    if (activeReminder !== type) return;
    hooks.hideBubble(true);
    const pc = $('#pcard');
    if (pc) pc.hidden = true;

    if (act === 'session-off') {
      Study.answer(type, act);
      endReminder();
      hooks.onChanged?.();
      UI.toast('本次学习不再提醒这项');
      hooks.say('好，这次学习先不打扰你这项。', 2200);
      return;
    }

    const res = Study.answer(type, act);
    if (!((type === 'water' || type === 'both') && act === 'done' && res?.duplicate)) {
      window.Report?.log?.(type, act);
    }
    endReminder();
    hooks.onChanged?.();

    if (act === 'rest') return hooks.rest();
    if (type === 'goal' && act === 'end') return hooks.endStudy?.();
    if (type === 'posture' && act === 'fine') return falsePositive();
    if ((type === 'water' || type === 'both') && act === 'done' && res?.duplicate) {
      UI.toast('刚刚已经记过喝水啦');
      return;
    }

    let msg = '';
    if (type === 'both' && act === 'done') msg = '已记一次喝水，再学习 10 分钟提醒休息。';
    else if (act === 'done') msg = '已记一次喝水，下次再提醒你。';
    else if (act === 'later') msg = type === 'posture' ? '好，10 分钟后再提醒你。' : '好，再学习 10 分钟后提醒你。';
    else if (act === 'today') msg = '今天不再提醒喝水，明天会自动恢复。';
    else if (act === 'skip') msg = '好，跳过这次休息提醒。';
    else if (act === 'ok') msg = '嗯，坐舒服一点。';
    else if (act === 'continue') msg = '继续吧，我陪着你。';
    if (msg) hooks.say(msg, 2600);
  }

  function recordDrink(source = 'bar') {
    if (activeReminder === 'water' || activeReminder === 'both') {
      return onAction(activeReminder, 'done');
    }
    const res = Study.answer('water', 'done');
    if (res?.duplicate) {
      UI.toast('刚刚已经记过喝水啦');
      return;
    }
    window.Report?.log?.('water', 'done');
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i] === 'water') queue.splice(i, 1);
      else if (queue[i] === 'both') {
        if (Study.isReminderDue('rest')) queue[i] = 'rest';
        else queue.splice(i, 1);
      }
    }
    updateQueuePip();
    if (!hooks.isInTable() && !(window.IceMap?.isOpen?.()) && Study.S.status !== 'away') Avatar.once('drink', 2500);
    hooks.say('记下了，刚喝过水。', 2200);
    UI.toast(source === 'mug' ? '已点击水杯记录喝水，下次提醒重新计算' : '已记录喝水，下次提醒重新计算');
    hooks.onChanged?.();
  }
  const manualDrink = (source) => recordDrink(source || 'bar');

  function handleGesture(kind, meta = {}) {
    if (Study.S.status !== 'study' || !Study.isOwner()) {
      emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「${kind}」：当前未处于本窗口学习中` });
      return;
    }
    const inTable = hooks.isInTable();
    const inIce = !!window.IceMap?.isOpen?.();
    const visiting = !!window.App?.visiting;
    if (visiting) {
      emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「${kind}」：正在串门浏览` });
      return;
    }
    if (Study.S.remind.quietSession && !['table-hand-up', 'wave', 'table-nod'].includes(kind)) {
      emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「${kind}」：已开启本次安静陪我` });
      return;
    }
    if (inIce && kind !== 'drink') {
      emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「${kind}」：正在看山冰原探索` });
      return;
    }

    if (kind === 'table-hand-up') {
      if (inTable) {
        hooks.tableHandUp();
        emitEvent({ source: 'linkage', kind, action: 'run', text: '讨论桌联动：看山已在桌上举手（保持闭麦）' });
      } else {
        emitEvent({ source: 'linkage', kind, action: 'skip', text: '跳过「讨论举手」：当前不在讨论桌内' });
      }
      return;
    }

    if (kind === 'table-nod') {
      if (inTable && !speaking) {
        hooks.tableNod();
        emitEvent({ source: 'linkage', kind, action: 'run', text: '讨论间联动：闭麦聆听点头回应（座位轻闪「点头」）' });
      } else {
        emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「讨论点头」：${!inTable ? '当前不在讨论间' : '当前正在开麦发言'}` });
      }
      return;
    }

    if (kind === 'wave') {
      if (inTable) {
        hooks.tableWave();
        emitEvent({ source: 'linkage', kind, action: 'run', text: '讨论桌联动：座位播报“挥手”回应' });
      } else if (!activeReminder && !speaking) {
        Avatar.once('wave', 2200);
        if (hooks.roomCount() > 1) {
          const names = hooks.greetFriends();
          hooks.say('向房间里的朋友招招手～', 2400);
          UI.toast(names.length ? `已向同房伙伴挥手，${names.join('、')}也向你挥了挥手～` : '已向同房伙伴挥手打招呼');
          emitEvent({ source: 'linkage', kind, action: 'run', text: `全景/多人联动：看山挥手${names.length ? `，${names.join('、')}回礼` : ''}` });
        } else {
          hooks.say('嗨，我在陪着你呢！', 2400);
          emitEvent({ source: 'linkage', kind, action: 'run', text: '书桌联动：看山挥手并回应“嗨，我在陪着你呢！”' });
        }
      } else {
        emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「挥手」：${activeReminder ? '正在展示正式提醒' : '当前正在发言'}` });
      }
      return;
    }

    if (kind === 'drink') {
      if (activeReminder === 'water' || activeReminder === 'both') {
        if (!inTable) Avatar.once('drink', 2200);
        UI.toast('检测到举杯喝水，可点气泡里的“喝过了”确认记录');
        emitEvent({ source: 'linkage', kind, action: 'run', text: '举杯联动：当前已有喝水提醒，提示点选“喝过了”' });
        return;
      }
      if (!activeReminder && !speaking && !inTable) {
        Avatar.once('drink', 2400);
        hooks.say('刚喝过水啦？要不要记一次喝水？', 12000, {
          private: true,
          actions: [['confirm-drink', '记一次喝水'], ['ignore', '不用了']],
          onAction: (act) => {
            hooks.hideBubble();
            if (act === 'confirm-drink') manualDrink();
          },
        });
        emitEvent({ source: 'linkage', kind, action: 'run', text: '举杯联动：看山举杯并询问是否记录喝水（需手动确认）' });
      } else {
        emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「举杯喝水」：${inTable ? '正在讨论桌' : activeReminder ? '正在展示其他提醒' : '发言中'}` });
      }
      return;
    }

    if (kind === 'stretch') {
      if (activeReminder === 'rest' || activeReminder === 'both' || activeReminder === 'goal') {
        if (!inTable && !inIce && Study.S.status !== 'away') Avatar.once('stretch', 2400);
        const btnLabel = activeReminder === 'goal' ? '休息' : '去休息';
        UI.toast(`看你也伸懒腰啦，要不要点一下气泡里的「${btnLabel}」放松一下？`);
        emitEvent({ source: 'linkage', kind, action: 'run', text: '伸懒腰联动：当前已有休息/到点提醒，看山同步伸懒腰并轻提示' });
        return;
      }
      if (!activeReminder && !speaking && !inTable) {
        Avatar.once('stretch', 2600);
        hooks.say('伸个懒腰舒服多了？要不要顺便休息一下？', 10000, {
          private: true,
          actions: [['rest', '去休息'], ['keep', '继续学习']],
          onAction: (act) => {
            hooks.hideBubble();
            if (act === 'rest') hooks.rest();
            else hooks.say('继续加油，我陪着你。', 2000);
          },
        });
        emitEvent({ source: 'linkage', kind, action: 'run', text: '伸懒腰联动：看山同步伸懒腰并询问是否去休息' });
      } else {
        emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「伸懒腰」：${inTable ? '正在讨论间' : activeReminder ? '正在展示其他提醒' : '发言中'}` });
      }
      return;
    }

    if (activeReminder || speaking || inTable) {
      emitEvent({ source: 'linkage', kind, action: 'skip', text: `跳过「${kind}」：${inTable ? '正在讨论桌' : activeReminder ? '正在展示正式提醒' : '发言中'}` });
      return;
    }

    if (kind === 'posture-nudge') {
      if (Study.S.status !== 'away') {
        Avatar.once('idle', 3600);
        Avatar.flashSmile(1800);
      }
      emitEvent({ source: 'linkage', kind, action: 'run', text: '无声榜样：看山静默坐直并轻眨眼微笑，不弹窗打扰' });
      return;
    }

    if (kind === 'dim-light') {
      const isDay = window.Scene ? !Scene.isNight() : false;
      if (isDay) {
        hooks.say('天色好像暗下来了，记得开盏灯保护眼睛哦～', 12000, {
          private: true,
          actions: [['night', '点亮桌面暖灯'], ['ok', '知道了']],
          onAction: (act) => {
            hooks.hideBubble();
            if (act === 'night') {
              hooks.turnOnNight?.();
              hooks.say('好，桌面暖灯已经点亮啦，你也要记得开灯哦～', 2600);
            }
          },
        });
      } else {
        hooks.say('天色好像暗下来了，记得开盏灯保护眼睛哦～', 6500);
      }
      emitEvent({ source: 'linkage', kind, action: 'run', text: `环境变暗护眼关怀：提醒开灯${isDay ? '（附带点亮桌面暖灯）' : ''}` });
      return;
    }

    if (kind === 'stood-long') {
      hooks.say('起身活动一下啦？要不要先暂停计时？', 12000, {
        private: true,
        actions: [['away-water', '接水/洗手间'], ['rest', '去休息'], ['away', '暂时离开'], ['keep', '继续学习']],
        onAction: (act) => {
          hooks.hideBubble();
          if (act === 'rest') hooks.rest();
          else if (act === 'away-water') hooks.away(CFG.AWAY_PRESETS?.[0] || '接水 / 去洗手间');
          else if (act === 'away') hooks.away('');
        },
      });
      emitEvent({ source: 'linkage', kind, action: 'run', text: '离座联动：提供快捷离开留言（接水/洗手间）与去休息选项' });
      return;
    }

    if (kind === 'returned') {
      hooks.say('回来啦，继续吧。', 2200);
      emitEvent({ source: 'linkage', kind, action: 'run', text: '回座联动：看山轻声欢迎回来' });
      return;
    }

    if (kind === 'returned-long') {
      const awayMs = Math.max(0, Number(meta?.awayMs) || 0);
      const mins = awayMs >= 60000 ? Math.max(2, Math.round(awayMs / 60000)) : 0;
      const durText = mins ? `约 ${mins} 分钟` : '一会儿';
      hooks.say(`欢迎回来～刚才离开${durText}，这段时间要算进学习时长吗？`, 15000, {
        private: true,
        actions: [['keep', '算进学习'], ['deduct', '不计入这段'], ['rest', '先去休息']],
        onAction: (act) => {
          hooks.hideBubble();
          if (act === 'deduct') {
            const deducted = Study.deductAway(awayMs, meta?.from, meta?.to);
            hooks.onChanged?.();
            if (deducted > 0) {
              const label = deducted >= 60000 ? `${Math.max(1, Math.round(deducted / 60000))} 分钟` : `${Math.max(1, Math.round(deducted / 1000))} 秒`;
              UI.toast(`已从本次学习时长中减去 ${label}`);
              hooks.say('好，已经把刚才离开的时间扣掉啦，继续学吧。', 2600);
            } else {
              hooks.say('好，那我们接着重新开始学吧。', 2200);
            }
          } else if (act === 'rest') {
            hooks.rest();
          } else {
            hooks.say('好，这段也留着，继续学吧。', 2200);
          }
        },
      });
      emitEvent({ source: 'linkage', kind, action: 'run', text: `久离回座联动：离开${durText}，询问是否计入学习时长` });
      return;
    }

    if (kind === 'think') {
      Avatar.once('think', 3200);
      emitEvent({ source: 'linkage', kind, action: 'run', text: '托腮联动：看山同步托腮陪伴（不打断弹窗）' });
    }
  }

  function resolveRecovered(type) {
    if (activeReminder !== type) return;
    hooks.hideBubble(true);
    const pc = $('#pcard');
    if (pc) pc.hidden = true;
    Study.answer(type, type === 'posture' ? 'ok' : 'continue');
    endReminder();
    if (!hooks.isInTable()) hooks.say(type === 'posture' ? '嗯，坐直就好啦。' : '回来继续学啦。', 2200);
  }

  function dismiss() {
    clearTimeout(drainTimer);
    clearTimeout(pcardT);
    if (activeReminder) {
      hooks.hideBubble(true);
      const pc = $('#pcard');
      if (pc) pc.hidden = true;
      activeReminder = null;
      $('#railRemind')?.classList.remove('alert');
      if (!hooks.isInTable()) Avatar.release();
    }
    queue.length = 0;
    updateQueuePip();
  }

  function setSpeaking(v) {
    speaking = !!v;
    if (!speaking && !activeReminder) drainQueue();
  }

  function resetSessionMute() {
    Study.S.remind.mutedTypes = [];
    Study.save();
  }

  function init(nextHooks = {}) {
    hooks = { ...hooks, ...nextHooks };
    clearInterval(pollT);
    pollT = setInterval(() => {
      const due = Study.dueReminder();
      if (due) trigger(due);
    }, 3000);
    window.EventBus?.on('study:status', (ev) => {
      if (ev?.status !== 'study') dismiss();
    });
    window.EventBus?.on('overlay:change', () => setTimeout(drainQueue, 260));
    document.addEventListener('focusout', () => setTimeout(drainQueue, 260));
  }

  return {
    init,
    trigger,
    recordDrink,
    manualDrink,
    handleGesture,
    resolveRecovered,
    dismiss,
    setSpeaking,
    resetSessionMute,
    activeType: () => activeReminder,
  };
})();
