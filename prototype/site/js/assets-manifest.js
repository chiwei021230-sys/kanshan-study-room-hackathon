/* 素材位清单：所有图片 / 视频只在这里登记路径。
 * - 路径相对于 site/index.html。
 * - site/assets/ 下是 2026-12-06 生成的开屏素材（场景图压缩为 1920 宽 JPG，角色为透明 PNG）。
 * - temp: true 表示仍在借用原型里的旧图；src 为 null 时显示带规格说明的占位块。
 */
window.SiteAssets = {
  'brand.logo':        { src: 'assets/logo.png' },

  /* 开屏互动动画（js/intro.js）：雪夜走向小屋 → 点亮台灯 → 跟看山挥手 */
  'intro.walk':        { src: 'assets/scene-intro-walk.jpg' },

  /* 场景图：首页滚动时作为整屏背景依次切换 */
  'scene.lamp':        { src: 'assets/scene-01-lamp.jpg' },       // 序：一盏灯（空椅、台灯刚亮）
  'scene.companion':   { src: 'assets/scene-02-companion.jpg' },  // 第一幕：看山陪你坐下
  'scene.village':     { src: 'assets/scene-03-village.jpg' },    // 第三幕：三间亮灯小屋
  'scene.stuck':       { src: 'assets/scene-04-stuck.jpg' },      // 第二幕：书页问号
  'scene.answer':      { src: 'assets/scene-05-answer.jpg' },     // 第二幕：答案在桌边
  'scene.iceberg':     { src: 'assets/scene-06-iceberg.jpg' },    // 第二幕：看山冰原
  'scene.table':       { src: 'assets/scene-07-table.jpg' },      // 第三幕：讨论桌 + AI 纪要
  'scene.review':      { src: 'assets/scene-08-review.jpg' },     // 第四幕：本次回顾
  'scene.morning':     { src: 'assets/scene-09-morning.jpg' },    // 尾声：清晨书签
  'scene.dawn':        { src: 'assets/scene-10-welcome.jpg' },    // 关于 / 问答：冰原远景
  /* 第二批：镜头视角互动、空间、检索、沉淀、便签墙 */
  'scene.camWave':     { src: 'assets/scene-cam-wave.jpg' },      // 你挥手，它回礼
  'scene.camStretch':  { src: 'assets/scene-cam-stretch.jpg' },   // 你伸懒腰，它也伸懒腰
  'scene.camDrink':    { src: 'assets/scene-cam-drink.jpg' },     // 你举杯，它陪你干杯
  'scene.camLocal':    { src: 'assets/scene-cam-local.jpg' },     // 摄像头只在本机识别
  'scene.answerBack':  { src: 'assets/scene-answer-back.jpg' },   // 问完回到原来的地方
  'scene.iceDive':     { src: 'assets/scene-ice-dive.jpg' },      // 下潜看水面下
  'scene.tableCite':   { src: 'assets/scene-table-cite.jpg' },    // 讨论时引用来源
  'scene.tableMinutes':{ src: 'assets/scene-table-minutes.jpg' }, // 纪要自动生成
  'scene.keepClose':   { src: 'assets/scene-keep-close.jpg' },    // 合上书
  'scene.keepBookmark':{ src: 'assets/scene-keep-bookmark.jpg' }, // 进度书签特写（书签留白，叠字）
  'scene.notes':       { src: 'assets/scene-notes-wall.jpg' },    // 便签墙（便签留白，叠字）
  'room.small':        { day: 'assets/room-small-day.jpg', night: 'assets/room-small-night.jpg' },    // 极光小屋 · 4 人
  'room.medium':       { day: 'assets/room-medium-day.jpg', night: 'assets/room-medium-night.jpg' },   // 看山研习社 · 12 人
  'room.large':        { day: 'assets/room-large-day.jpg', night: 'assets/room-large-night.jpg' },    // 冰原图书馆 · 25 人
  'welcome.bg':        { src: 'assets/scene-10-welcome.jpg' },
  'welcome.task':      { src: 'assets/scene-guide-task.jpg' },    // 引导第 3 步：写今日任务
  'welcome.room':      { src: 'assets/scene-guide-room.jpg' },    // 引导第 4 步：选房间

  'kanshan.action.wave':    { src: 'assets/ks-wave.png' },
  'kanshan.action.stretch': { src: 'assets/ks-stretch.png' },
  'kanshan.action.drink':   { src: 'assets/ks-drink.png' },
  'kanshan.action.think':   { src: 'assets/ks-think.png' },
  'kanshan.guide':          { src: 'assets/ks-guide.png' },

  'outfit.base':       { src: 'assets/outfit-base.png' },
  'outfit.hat':        { src: 'assets/outfit-hat.png' },
  'outfit.scholar':    { src: 'assets/outfit-scholar.png' },
  'outfit.traveler':   { src: 'assets/outfit-traveler.png' },
  'avatar.base':       { src: 'assets/avatar-base.png' },
  'avatar.hat':        { src: 'assets/avatar-hat.png' },
  'avatar.scholar':    { src: 'assets/avatar-scholar.png' },
  'avatar.traveler':   { src: 'assets/avatar-traveler.png' },

  /* 房间卡缩略图（大厅） */
  'scene.small.thumb':  { day: 'assets/room-small-day.jpg', night: 'assets/room-small-night.jpg' },
  'scene.medium.thumb': { day: 'assets/room-medium-day.jpg', night: 'assets/room-medium-night.jpg' },
  'scene.large.thumb':  { day: 'assets/room-large-day.jpg', night: 'assets/room-large-night.jpg' },
};
