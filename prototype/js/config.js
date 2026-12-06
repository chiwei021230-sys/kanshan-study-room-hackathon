/* 看山自习室 · 交互原型 · 配置
 * - 专注视角（viewMode: 'desk'）：无论房间规模，均使用 v2 像素级同画布分层引擎（2047 × 1152），
 *   9 个完整动作 + 4 套无蓝渗预合成装扮 + 表情眨眼/微笑 + 写字 3 帧微动 + 喝水端杯空碟。
 * - 集体全景视角（viewMode: 'room'）：4 人 / 12 人 / 25 人三种规模，模块化朝向静态小人 + 镜像 + 点座换位/轻互动。
 */
window.CFG = (function () {
  const SCENE_W = 2047, SCENE_H = 1152;
  const V2_DIR = 'assets/v2/';
  const LAYER_DIR = 'assets/v2/layers/';
  const WARDROBE_DIR = 'assets/v2/wardrobe/';

  /* 专注近景书桌（v2 像素级抗锯齿分层，全部房间规模共用） */
  const DESK_SCENE = {
    day: V2_DIR + 'room-v2-day.png',
    night: V2_DIR + 'room-v2-night.png',
    deskDay: LAYER_DIR + 'desk-day.png',
    deskNight: LAYER_DIR + 'desk-night.png',
    fgDay: LAYER_DIR + 'fg-props-day.png',
    fgNight: LAYER_DIR + 'fg-props-night.png',
    fgNoMugDay: LAYER_DIR + 'fg-props-nomug-day.png',
    fgNoMugNight: LAYER_DIR + 'fg-props-nomug-night.png',
    saucerDay: LAYER_DIR + 'empty-saucer-day.png',
    saucerNight: LAYER_DIR + 'empty-saucer-night.png',
    saucerBgDay: LAYER_DIR + 'empty-saucer-bg-day.png',
    saucerBgNight: LAYER_DIR + 'empty-saucer-bg-night.png',
    master: V2_DIR + 'master-night.png',
  };

  /* 讨论桌专属场景贴图配置（预留独立新图替换位） */
  const TABLE_SCENE = {
    day: 'assets/scene/room-medium-day.png',
    night: 'assets/scene/room-medium-night.png',
  };

  /* 房间规模：4 人 / 12 人 / 25 人（全部配套昼夜无人物空场底图：白天全关灯、夜晚暖光）
   * - seats：集体全景视角座位坐标（椅子/桌沿基准点，场景像素），s = 缩放，facing = 'pan'|'front'|'back'，flip = 水平镜像 */
  const ROOMS = [
    {
      id: 'small', name: '极光小屋', size: '4 人小自习室', cap: 4,
      art: 'assets/kanshan/',
      thumbDay: 'assets/scene/webp/room-small-day.webp', thumbNight: 'assets/scene/webp/room-small-night.webp',
      day: 'assets/scene/webp/room-small-day.webp',
      night: 'assets/scene/webp/room-small-night.webp',
      fgDay: 'assets/scene/fg/room-small-fg-day.webp', fgNight: 'assets/scene/fg/room-small-fg-night.webp',
      seats: [
        { x: 572, y: 904, s: 0.34, facing: 'pan' },
        { x: 1482, y: 904, s: 0.34, facing: 'pan', flip: true },
        { x: 782, y: 798, s: 0.305, facing: 'pan' },
        { x: 1268, y: 798, s: 0.305, facing: 'pan', flip: true },
      ],
    },
    {
      id: 'medium', name: '看山研习社', size: '12 人中自习室', cap: 12,
      art: 'assets/kanshan/',
      thumbDay: 'assets/scene/webp/room-medium-day.webp', thumbNight: 'assets/scene/webp/room-medium-night.webp',
      day: 'assets/scene/webp/room-medium-day.webp',
      night: 'assets/scene/webp/room-medium-night.webp',
      fgDay: 'assets/scene/fg/room-medium-fg-day.webp', fgNight: 'assets/scene/fg/room-medium-fg-night.webp',
      seats: [
        // 中间桌（4 席：2 正面对面 + 2 背面）
        { x: 936, y: 786, s: 2.04, facing: 'front' },
        { x: 1112, y: 786, s: 2.04, facing: 'front' },
        { x: 924, y: 954, s: 1.96, facing: 'back' },
        { x: 1122, y: 954, s: 1.96, facing: 'back', flip: true },
        // 左桌（4 席）
        { x: 416, y: 786, s: 2.04, facing: 'front' },
        { x: 576, y: 786, s: 2.04, facing: 'front' },
        { x: 280, y: 954, s: 1.96, facing: 'back' },
        { x: 462, y: 954, s: 1.96, facing: 'back' },
        // 右桌（4 席）
        { x: 1446, y: 786, s: 2.04, facing: 'front' },
        { x: 1614, y: 786, s: 2.04, facing: 'front' },
        { x: 1564, y: 954, s: 1.96, facing: 'back', flip: true },
        { x: 1746, y: 954, s: 1.96, facing: 'back', flip: true },
      ],
    },
    {
      id: 'large', name: '冰原图书馆', size: '25 人大自习室', cap: 25,
      art: 'assets/kanshan-seat/',
      thumbDay: 'assets/scene/webp/room-large-day.webp', thumbNight: 'assets/scene/webp/room-large-night.webp',
      day: 'assets/scene/webp/room-large-day.webp',
      night: 'assets/scene/webp/room-large-night.webp',
      fgDay: 'assets/scene/fg/room-large-fg-day.webp', fgNight: 'assets/scene/fg/room-large-fg-night.webp',
      seats: [
        // 右前 4 人桌（左右面对面，前景核心区）
        { x: 1272, y: 758, s: 1.15, facing: 'front' },
        { x: 1236, y: 808, s: 1.20, facing: 'front' },
        { x: 1425, y: 780, s: 1.05, facing: 'back', flip: true },
        { x: 1392, y: 838, s: 1.12, facing: 'back', flip: true },
        // 右中 4 人桌（左右面对面）
        { x: 1326, y: 556, s: 1.04, facing: 'front' },
        { x: 1296, y: 598, s: 1.08, facing: 'front' },
        { x: 1456, y: 580, s: 0.96, facing: 'back', flip: true },
        { x: 1426, y: 626, s: 1.02, facing: 'back', flip: true },
        // 左前 4 人桌
        { x: 418, y: 584, s: 1.08, facing: 'front' },
        { x: 482, y: 554, s: 1.04, facing: 'front' },
        { x: 522, y: 654, s: 1.02, facing: 'back', flip: true },
        { x: 582, y: 620, s: 0.98, facing: 'back', flip: true },
        // 左中 4 人桌
        { x: 650, y: 460, s: 0.94, facing: 'front' },
        { x: 706, y: 434, s: 0.90, facing: 'front' },
        { x: 736, y: 506, s: 0.90, facing: 'back', flip: true },
        { x: 786, y: 478, s: 0.86, facing: 'back', flip: true },
        // 右侧 4 个靠窗单人座（面朝右侧书桌）
        { x: 1418, y: 446, s: 0.82, facing: 'back' },
        { x: 1554, y: 542, s: 0.88, facing: 'back' },
        { x: 1654, y: 656, s: 0.95, facing: 'back' },
        { x: 1564, y: 794, s: 1.02, facing: 'back' },
        // 左侧 5 个靠墙/靠窗单人座（面朝左侧书桌）
        { x: 326, y: 570, s: 0.96, facing: 'back', flip: true },
        { x: 514, y: 446, s: 0.86, facing: 'back', flip: true },
        { x: 648, y: 382, s: 0.78, facing: 'back', flip: true },
        { x: 774, y: 364, s: 0.76, facing: 'back', flip: true },
        { x: 910, y: 352, s: 0.74, facing: 'back', flip: true },
      ],
    },
  ];

  /* 自习室大厅 · 预设公共开放自习室（对标 Soul 陪伴大厅结构：搜索 + 热门标签 + 沉浸卡片） */
  const LOBBY_TAGS = ['推荐', '考研考公', '编程科研', '外语阅读', '深夜陪伴', '自律打卡'];
  const LOBBY_ROOMS = [
    {
      id: 'pub_kaoyan', name: '26 考研冲刺 · 数学/专业课', type: 'public', visibility: 'public', scale: 'medium',
      code: 'KY26M8', tag: '考研考公', signature: '整点可去讨论间答疑，平时保持安静专注', desc: '整点可去讨论间答疑，平时保持安静专注', members: ['lin', 'zhou'], extraOnline: 4, hot: true,
    },
    {
      id: 'pub_code', name: '深夜安静写代码 · 极光小屋', type: 'public', visibility: 'public', scale: 'small',
      code: 'CD409X', tag: '编程科研', signature: '4 人安静推进项目与论文，键盘声陪伴', desc: '4 人安静推进项目与论文，键盘声陪伴', members: ['qing'], extraOnline: 1, hot: true,
    },
    {
      id: 'pub_lib', name: '冰原通宵图书馆 · 自由打卡', type: 'public', visibility: 'public', scale: 'large',
      code: 'LB25N9', tag: '深夜陪伴', signature: '25 人大图书馆，彼此陪伴不孤单', desc: '25 人大图书馆，彼此陪伴不孤单', members: ['lin', 'zhou', 'qing'], extraOnline: 11, hot: true,
    },
    {
      id: 'pub_eng', name: '英语六级 / 雅思阅读精读房', type: 'public', visibility: 'public', scale: 'medium',
      code: 'EN68R2', tag: '外语阅读', signature: '每天两篇精读，互助背词打卡', desc: '每天两篇精读，互助背词打卡', members: ['zhou'], extraOnline: 3, hot: false,
    },
    {
      id: 'pub_habit', name: '番茄钟自律打卡 · 早晚自习', type: 'public', visibility: 'public', scale: 'medium',
      code: 'TM50K3', tag: '自律打卡', signature: '写下今日目标，一起稳稳完成', desc: '写下今日目标，一起稳稳完成', members: ['lin'], extraOnline: 5, hot: false,
    },
  ];

  /* 个人状态规范（QQ 风格状态色 + 文字双重表达） */
  const STATUS_META = {
    study:   { id: 'study',   label: '学习中',   color: '#22c55e', cls: 'st-study',   desc: '专注计时中' },
    online:  { id: 'online',  label: '在线',     color: '#60a5fa', cls: 'st-online',  desc: '未开始计时' },
    rest:    { id: 'rest',    label: '休息中',   color: '#fb923c', cls: 'st-rest',    desc: '暂停计时，放松一下' },
    away:    { id: 'away',    label: '暂时离开', color: '#facc15', cls: 'st-away',    desc: '离座挂牌，可留一句话' },
    discuss: { id: 'discuss', label: '讨论中',   color: '#a78bfa', cls: 'st-discuss', desc: '正在讨论桌交流' },
    offline: { id: 'offline', label: '离线',     color: '#64748b', cls: 'st-offline', desc: '当前不在线' },
  };

  /* 暂时离开快捷留言（统一三分支文案） */
  const AWAY_PRESETS = ['接水 / 去洗手间', '去拿外卖，马上回', '吃饭去啦，有事留言', '活动休息一下'];

  /* 装扮：近景书桌采用 v2 逐动作预合成无蓝渗层；全景及头像使用对应 prefix 素材 */
  const OUTFITS = [
    { id: 'base', name: '围巾款', desc: '蓝色围巾（默认）', prefix: 'kanshan-', overlay: null, thumb: WARDROBE_DIR + 'outfit-base.png' },
    { id: 'hat', name: '毛线帽款', desc: '橙红毛线帽 + 橙红围巾', prefix: 'kanshan-hat-', overlay: LAYER_DIR + 'outfit-hat.png', thumb: WARDROBE_DIR + 'outfit-hat.png' },
    { id: 'scholar', name: '学者款', desc: '圆框眼镜 + 深绿格纹围巾', prefix: 'kanshan-scholar-', overlay: LAYER_DIR + 'outfit-scholar.png', thumb: WARDROBE_DIR + 'outfit-scholar.png' },
    { id: 'traveler', name: '旅人款', desc: '黄色围巾 + 绿色小背包', prefix: 'kanshan-traveler-', overlay: LAYER_DIR + 'outfit-traveler.png', thumb: WARDROBE_DIR + 'outfit-traveler.png' },
  ];

  /* v2 表情差分 */
  const EXPR = {
    open: LAYER_DIR + 'expr-open.png',
    blink: LAYER_DIR + 'expr-blink.png',
    smile: LAYER_DIR + 'expr-smile.png',
    think: LAYER_DIR + 'expr-think.png',
  };

  /* 全部 9 个动作（近景 v2 完整分层 + 后续扩展更多陪伴动作贴图预留） */
  const POSES = {
    idle: {
      k: ['K01', 'K12'], label: '待机 / 坐直',
      body: LAYER_DIR + 'pose-idle-body.png',
      front: [LAYER_DIR + 'pose-idle-front.png'],
      hasBlink: true, eyeShift: [3, 6], outfitKey: 'idle',
      thumb: WARDROBE_DIR + 'pose-idle.png',
    },
    read: {
      k: ['K04'], label: '阅读',
      body: LAYER_DIR + 'pose-read-body.png',
      front: [LAYER_DIR + 'pose-read-front.png'],
      hasBlink: true, eyeShift: [3, 6], outfitKey: 'read',
      thumb: WARDROBE_DIR + 'pose-read.png',
    },
    page: {
      k: ['K05'], label: '翻页',
      body: LAYER_DIR + 'pose-read-body.png',
      front: [LAYER_DIR + 'pose-page-front.png'],
      hasBlink: true, eyeShift: [3, 6], outfitKey: 'read',
      thumb: WARDROBE_DIR + 'pose-read.png',
    },
    write: {
      k: ['K06'], label: '写作',
      body: LAYER_DIR + 'kanshan-body-noeye.png',
      front: [LAYER_DIR + 'props-notebook.png', LAYER_DIR + 'write-left-arm.png'],
      handFrames: [
        LAYER_DIR + 'write-hand-0.png',
        LAYER_DIR + 'write-hand-1.png',
        LAYER_DIR + 'write-hand-0.png',
        LAYER_DIR + 'write-hand-2.png',
      ],
      hasBlink: true, eyeShift: [0, 0], outfitKey: 'write',
      thumb: WARDROBE_DIR + 'pose-write.png',
    },
    think: {
      k: ['K07'], label: '托腮思考',
      body: LAYER_DIR + 'pose-think-body.png',
      front: [LAYER_DIR + 'pose-think-front.png'],
      hasBlink: false, outfitKey: 'think',
      thumb: WARDROBE_DIR + 'pose-think.png',
    },
    drink: {
      k: ['K14'], label: '喝水',
      body: LAYER_DIR + 'pose-drink-body.png',
      front: [LAYER_DIR + 'pose-drink-front.png'],
      hasBlink: false, liftMug: true, outfitKey: 'drink',
      thumb: WARDROBE_DIR + 'pose-drink.png',
    },
    stretch: {
      k: ['K15'], label: '伸懒腰', standing: true,
      body: LAYER_DIR + 'pose-stretch-body.png',
      front: [],
      hasBlink: false, outfitKey: 'stretch',
      thumb: WARDROBE_DIR + 'pose-stretch.png',
    },
    wave: {
      k: ['K02', 'K10', 'K13'], label: '挥手', standing: true,
      body: LAYER_DIR + 'pose-wave-body.png',
      front: [LAYER_DIR + 'pose-wave-front.png'],
      frontByOutfit: {
        hat: [LAYER_DIR + 'pose-wave-front-hat.png'],
        scholar: [LAYER_DIR + 'pose-wave-front-scholar.png'],
        traveler: [LAYER_DIR + 'pose-wave-front-traveler.png'],
      },
      hasBlink: false, outfitKey: 'wave',
      thumb: WARDROBE_DIR + 'pose-wave.png',
    },
    doze: {
      k: ['K16'], label: '休息',
      body: LAYER_DIR + 'pose-doze-body.png',
      front: [LAYER_DIR + 'pose-doze-front.png'],
      frontByOutfit: {
        hat: [LAYER_DIR + 'pose-doze-front-hat.png'],
        scholar: [LAYER_DIR + 'pose-doze-front-scholar.png'],
        traveler: [LAYER_DIR + 'pose-doze-front-traveler.png'],
      },
      hasBlink: false, outfitKey: null,
      thumb: WARDROBE_DIR + 'pose-doze.png',
    },
  };

  /* 近景书桌单座位锚点与交互热区（屏幕主体与顶部镜头边框彻底分离，零重叠） */
  const SEAT = {
    x: 1120,
    bubbleAnchor: [940, 320],
    awayTag: [1155, 625],
    hitBox: { x: 850, y: 275, w: 420, h: 430 },
    laptopCamHit: '1596,508 1732,526 1728,550 1592,532',
    laptopCamDot: [1664, 529],
  };

  /* 统一场景热区表：按视角（desk/room）与房间规模精确映射，避免多模块硬编码坐标冲突 */
  const HOTSPOTS = {
    bookshelf: {
      desk: [398, 430],      // 我的书桌 v2：左侧书架清晰处（避开台灯与桌面便利贴）
      small: [1628, 466],    // 4 人全景：右侧弧形书架
      medium: [1024, 650],   // 12 人全景：后墙中央书柜（避开右墙软木板）
      large: [1132, 476],    // 25 人全景：中轴双排书架右侧（避开入口公告栏）
    },
  };

  /* 校准模式参考轮廓（近景书桌） */
  const DEV_OUTLINES = {
    desk: '439,637 777,564 1210,642 1900,740 2047,763 2047,945 1815,1080 1792,1072 1450,963 1200,875 880,791 770,756 520,682 442,661',
    seatBox: { x: 830, y: 275, w: 470, h: 650 },
  };

  function outfitOverlay(outfit, poseKey) {
    if (!outfit || !outfit.overlay) return null;
    const p = POSES[poseKey];
    if (!p || !p.outfitKey) return null;
    return `${LAYER_DIR}outfit-${outfit.id}-${p.outfitKey}.png`;
  }

  function poseFronts(outfit, poseKey) {
    const p = POSES[poseKey];
    if (!p) return [];
    if (outfit && p.frontByOutfit && p.frontByOutfit[outfit.id]) return p.frontByOutfit[outfit.id];
    return p.front || [];
  }

  /* 全景视角角色与朋友环境调色滤镜 */
  const LIGHT = {
    grade: {
      gradeDay: '0.87 0 0 0 0.105  0 0.87 0 0 0.095  0 0 0.85 0 0.080  0 0 0 1 0',
      gradeNight: '0.81 0 0 0 0.110  0 0.81 0 0 0.090  0 0 0.80 0 0.065  0 0 0 1 0',
    },
  };

  /* 提醒文案（PRD v5.1：统一为做到了 / 稍后 / 本次不提醒；取消学习区域提醒） */
  const REMINDERS = {
    posture: { name: '坐姿提醒', pose: 'idle', camera: true, text: '换个舒服点的姿势？', actions: [['ok', '做到了'], ['later', '稍后'], ['session-off', '本次不提醒']] },
    water:   { name: '喝水提醒', pose: 'drink', camera: false, text: '我喝口水，你也来一点？', actions: [['done', '做到了'], ['later', '稍后'], ['session-off', '本次不提醒']], interval: 45 },
    rest:    { name: '休息提醒', pose: 'stretch', camera: false, text: '要不要放下书，活动一下？', actions: [['rest', '去休息'], ['later', '稍后'], ['session-off', '本次不提醒']], interval: 50 },
    goal:    { name: '自设时长到达', pose: 'stretch', camera: false, text: '定好的学习时间到啦，要怎么继续？', actions: [['continue', '继续'], ['rest', '休息'], ['end', '收尾']] },
  };

  const LINES = {
    enter: '我在呢，开始吧。',
    start: ['开始吧，我陪着你。', '一起学一会儿。'],
    reading: ['我也看会儿书。', '慢慢读。'],
    writing: ['我也写点东西。', '想到什么就写下来。'],
    rest: '休息一下，喝口水吧。',
    back: '回来啦，继续吧。',
    away: '我在这儿等你。',
    end: '今天辛苦啦。',
    poke: ['嗯？', '我在呢。', '要不要喝口水？', '加油～'],
  };

  return {
    SCENE_W, SCENE_H, DESK_SCENE, TABLE_SCENE, ROOMS, LOBBY_TAGS, LOBBY_ROOMS,
    STATUS_META, AWAY_PRESETS, OUTFITS, EXPR, POSES, SEAT, HOTSPOTS, DEV_OUTLINES, LIGHT,
    REMINDERS, LINES, outfitOverlay, poseFronts,
  };
})();
