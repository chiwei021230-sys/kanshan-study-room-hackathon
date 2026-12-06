/* 看山自习室 · 官网文案（集中管理，组件里不写死中文）
 * 改文案只改这个文件。标注「待定」的是产品还没拍板的句子。
 */
window.SiteCopy = {
  brand: { name: '看山自习室', kicker: '知乎 · 线上自习室' },
  common: { close: '关闭' },
  header: { login: '登录', soundOn: '打开声音', soundOff: '关闭声音', toDay: '切到白天', toNight: '切到夜晚', lobby: '大厅' },

  /* 主张 A：看山陪伴 + 健康放松；检索放副标题。开屏结尾页、页脚都引用这里。 */
  hero: {
    title: ['看山陪你学，', '也陪你歇一歇。'],
    sub: '卡住时，知乎的答案就在桌边；坐久了，它提醒你转转脖子、看看远处。',
    primary: '进入看山自习室',
    solo: { t: '一个人安静学', d: '只有你和看山' },
    together: { t: '和大家一起学', d: '进房间，找个搭子' },
    live: (n) => `此刻有 ${Number(n).toLocaleString('zh-CN')} 人在学`,
    replay: '重看开场',
  },

  /* 产品首页 v4（三大块：陪伴 / AI 学习伙伴 / 冰原知识检索）。图片文件名写在这里，方便和文案一起换。 */
  product: {
    nav: [['part-companion', '陪伴'], ['part-ai', 'AI 学习伙伴'], ['part-ice', '冰原检索'], ['part-faq', '常见问题']],
    hero: {
      img: { night: 'scene-02-companion.jpg', day: 'scene-09-morning.jpg' },
      alt: '冰屋里，刘看山坐在台灯旁陪你读书',
      title: ['看山陪你学，', '也陪你歇一歇。'],
      sub: '一间接入知乎的线上自习室。卡住了，答案就在桌边；学累了，看山喊你起来动一动。',
      primary: '开始学习',
      continue: '继续学习',
    },
    overview: {
      title: '三件事，都是为了有人陪着学',
      sub: '一个人也好，一群人也好；卡住了有人帮，学累了有人喊。',
      cards: [
        { to: 'part-companion', no: '01', name: '陪伴', icon: 'lamp', d: '一个人学，或者开一桌一起学。', img: 'scene-02-companion.jpg', tags: ['个人陪伴自习室', '互动开桌', '装扮', '便签'],
          subs: [['scene-02-companion.jpg', '个人陪伴自习室', '看山坐在对面'], ['scene-07-table.jpg', '互动开桌', '卡住了，大家一起想']] },
        { to: 'part-ai', no: '02', name: 'AI 学习伙伴', icon: 'spark', d: '会跟你动的看山，和帮你整理的 AI。',
          img: 'scene-cam-stretch.jpg', tags: ['姿态互动', 'AI 纪要', '学习总结', '知识树'] },
        { to: 'part-ice', no: '03', name: '冰原知识检索', icon: 'ice', d: '不离开书桌，问知乎。',
          img: 'scene-06-iceberg.jpg', tags: ['桌边提问', '冰山观点', '摘录笔记'] },
      ],
    },
    companion: {
      no: '01', name: '陪伴', title: '一个人学，或者一群人学', d: '先选一种陪法。都不对的话，随时换。',
      solo: {
        icon: 'lamp', name: '个人陪伴自习室',
        ui: { focus: '专注中', time: '25:00', goal: '今日目标', goals: [['英语阅读 2 篇', true], ['错题整理 1 页', false]], with: '看山陪你学了 1 小时 12 分' }, title: '一个人学，也有人陪', d: '看山坐在对面。你写下今天的目标，它陪你做完。',
        img: { night: 'scene-02-companion.jpg', day: 'scene-09-morning.jpg' },
        items: [
          ['outfit', '换身装扮', '围巾、学士帽、旅行包，今天穿哪套？'],
          ['scene-notes-wall.jpg', '桌边便签', '随手记一句，贴在墙上不会丢'],
          ['scene-guide-task.jpg', '今日目标', '只写一件事，做完就打勾'],
          ['scene-keep-bookmark.jpg', '进度书签', '合上书前夹一张，下次从这里接着读'],
        ],
      },
      table: {
        icon: 'users', name: '互动开桌',
        ui: { seat: '讨论桌 · 4 人在座', share: '共享屏幕中 · 第 3 题', cite: '背单词到底有没有用？', citeSrc: '知乎回答〔1〕' }, title: '卡住了，开一桌一起想', d: '拉上搭子开讨论桌，刚查到的知乎回答直接引用进来。',
        img: 'scene-07-table.jpg',
        list: [['users', '一键开桌', '房间里的人点一下就能坐过来'], ['screen', '共享屏幕', '题目、代码、笔记，摊开给大家看'], ['quote', '引用知乎来源', '说到哪条回答，出处跟着贴上'], ['heart', '学习搭子', '常一起学的人，下次一喊就到']],
        cite: ['scene-table-cite.jpg', '讨论时，直接引用刚查到的回答'],
        roomsTitle: '三种房间，按人数挑',
        rooms: [['room.small', '极光小屋', '4 人', '自己，或两三个熟人'], ['room.medium', '看山研习社', '12 人', '有人陪着，各学各的'], ['room.large', '冰原图书馆', '25 人', '人多，灯也多']],
      },
    },
    ai: {
      no: '02', name: 'AI 学习伙伴', title: '会跟你动的看山，和帮你整理的 AI', d: '摄像头可选；不开，AI 整理照样能用。',
      pose: { icon: 'wave', name: '姿态互动', badge: '亮点', title: '你伸懒腰，它也伸' },
      remind: { t: '坐了 50 分钟啦', d: '起来转转脖子、看看远处，看山陪你一起。', ok: '好的', later: '再学 10 分钟' }, poseD: '摄像头认出你的动作，看山跟着你动；坐久了，它喊你起来。',
      base: 'scene-cam-local.jpg',
      shots: [['scene-cam-wave.jpg', '你挥手，它回礼'], ['scene-cam-stretch.jpg', '你伸懒腰，它也伸'], ['scene-cam-drink.jpg', '你举杯，它陪你干杯']],
      moves: [['neck', '转转脖子'], ['shoulder', '松松肩膀'], ['eye', '看看远处']],
      privacy: '摄像头可选，只在本机识别，画面不上传。',
      more_: { icon: 'spark', name: 'AI 整理', title: '学完之后，AI 帮你理一理', d: '纪要、总结、知识树，散桌和下课时自动生成。' },
      more: {
        minutes: { t: 'AI 讨论纪要', d: '散桌时，把谁说了什么、结论是什么整理好。', img: 'scene-table-minutes.jpg' },
        summary: { t: '学习总结', d: '只算真正坐下来的时间，不催、不排名。',
          total: '2 小时 14 分', label: '今天专注', week: [40, 75, 30, 90, 60, 134, 0], days: ['一', '二', '三', '四', '五', '六', '日'],
          done: ['英语阅读 2 篇', '错题整理 1 页'] },
        tree: { t: '知识树', d: '把今天学的、查的、讨论的，连成一棵树。',
          root: '线性代数', branches: [['特征值', ['定义', '求法']], ['相似矩阵', ['对角化']], ['二次型', ['正定']]] },
      },
    },
    ice: {
      no: '03', name: '冰原知识检索', title: '不离开书桌，问知乎', d: '回答和出处摊在手边。看完，书还翻在刚才那一页。',
      q: '背单词到底有没有用？',
      author: '过来人', votes: '3,201 人赞同',
      a: '有用，但别一口气背太多。每天 20 个，第二天先复习再背新的，坚持三个月最明显……',
      actions: ['摘录到笔记', '引用到讨论桌'], src: '出处〔1〕',
      list: [['search', '桌边提问', '不用切走，在书桌旁直接问'], ['ice', '一种观点一座冰山', '同一个问题，几种说法分开看'], ['book', '摘录回笔记', '整段带出处，回到原来那一页']],
      img: 'scene-06-iceberg.jpg', inset: 'scene-ice-dive.jpg', cap: '潜到水下，是评论区里过来人的经验',
    },
    ending: { img: 'scene-01-lamp.jpg', title: '今晚，就来坐一会儿', d: '看山已经把灯点上了。', cta: '开始学习' },
    faqTitle: '常见问题',
  },

  /* 老用户首屏：只留「欢迎回来 + 上次停在 + 继续学习」，其余收进头像菜单 */
  back: {
    hello: (n) => (n ? `欢迎回来，${n}` : '欢迎回来'),
    lastAt: '上次停在',
    today: (m) => (m >= 60 ? `今天已学 ${Math.floor(m / 60)} 小时 ${m % 60} 分` : `今天已学 ${m} 分钟`),
    continue: '继续学习',
    menu: '更多',
    soloLink: '一个人回书桌',
    togetherLink: '去大厅找人一起学',
    notMe: '不是我，重新开始',
  },

  chapters: ['陪伴', '解惑', '一起学', '留下来'],

  companion: {
    beats: [
      { scene: 'camWave', t: '它就坐在你对面', d: '你抬手打个招呼，它也朝你挥挥手。' },
      { scene: 'camStretch', t: '你伸懒腰，它也伸', d: '学累了一起舒展一下。' },
      { scene: 'camDrink', t: '举起杯子，碰一下', d: '喝口水的工夫，也有人陪着。' },
    ],
  },

  health: {
    title: '坐久了，它会喊你起来',
    body: '到点了，它会提醒你起来活动一下。',
    moves: ['转转脖子', '松松肩膀', '看看远处'],
    privacy: '摄像头可选，只在本机识别，画面不上传。',
  },

  answer: {
    steps: [
      { scene: 'stuck', t: '卡住了，先别拿手机', d: '一拿起手机，半小时就没了。' },
      { scene: 'answer', t: '在桌边问一句', d: '知乎的回答和出处，就摊在手边。' },
      { scene: 'answerBack', t: '问完，接着往下学', d: '书还翻在刚才那一页。' },
    ],
    srcs: ['〔1〕', '〔2〕', '〔3〕', '〔4〕'],
    ice: [
      { scene: 'iceberg', t: '一个问题，好几种看法', d: '每座冰山是一种观点，插着它的小旗。' },
      { scene: 'iceDive', t: '潜下去看看', d: '水面下，是过来人的经验和评论。' },
    ],
    flags: ['每天固定背一点', '在阅读里记', '用词根串起来', '先听熟再背', '不背，多读'],
    strips: ['过来人：每天 20 个，坚持三个月最管用', '评论区：别只背单词书，读原文更快', '经验：睡前过一遍，第二天再复习'],
  },

  together: {
    village: { t: '想有人陪，就出门', d: '冰原上亮着好几间屋子，大家都在学。' },
    roomsTitle: '三间屋子，挑一间坐下',
    roomsBody: '每个人都是一只看山，不用露脸。',
    rooms: [
      { id: 'small', name: '极光小屋', n: '4 人', d: '自己，或两三个熟人' },
      { id: 'medium', name: '看山研习社', n: '12 人', d: '有人陪着，各学各的' },
      { id: 'large', name: '冰原图书馆', n: '25 人', d: '人多，灯也多' },
    ],
    tableBeats: [
      { scene: 'table', t: '想不通，就开一桌', d: '拉上搭子，一键开讨论桌。' },
      { scene: 'tableCite', t: '查到的，直接引用', d: '刚才搜到的出处，可以贴进讨论里。' },
      { scene: 'tableMinutes', t: '散了，纪要还在', d: '结束时，AI 帮你记下讨论的重点。' },
    ],
  },

  keep: {
    close: { t: '合上书，这一晚记下了', d: '学了多久、做了什么，已经替你整理好。', note: '只算真正在学的时间，没有排名。' },
    bookmark: { t: '夹一张书签', d: '明天打开，看山先把它递给你。', tag: '下次从第 3 篇开始' },
  },

  notes: {
    title: '大家为什么在学',
    body: '每个人写下一句，贴在墙上。',
    quotes: [
      ['想当一名儿科医生', '南风'],
      ['把学到的用回家乡', '阿青'],
      ['明年去交换', '小周'],
      ['给自己一个交代', '小满'],
      ['考上那所学校', '小林'],
      ['换一份喜欢的工作', '阿树'],
      ['读完这一整本书', '一一'],
    ],
  },

  about: {
    title: '关于看山自习室',
    facts: [                                             // 待定：全部
      { k: '可用平台', v: '电脑网页浏览器（手机端待定）' },
      { k: '费用', v: '待定' },
      { k: '开发方', v: '待定' },
      { k: '语言', v: '简体中文' },
    ],
    faqTitle: '常见问题',
    kicker: '写在最后',
  },

  final: {
    title: '今晚就来坐一会儿',
    body: '看山已经把灯点上了。',
  },

  footer: { links: ['关于', '隐私说明', '用户协议', '反馈'], copy: '© 2026 看山自习室 · 原型演示' },

  intro: {
    skip: '跳过',
    beats: [
      { cap: '雪夜。冰原上，有一间小屋还亮着灯。', hint: '点一下小屋的门' },
      { cap: '推开门，书桌已经摆好了。', hint: '点亮台灯', done: '灯亮了。' },
      { cap: '刘看山坐到了你对面。', hint: '跟它挥挥手', done: '它也朝你挥了挥手。', bubble: '嗨，我在呢。' },
    ],
    endKicker: '知乎 · 线上自习室',
    enter: '进入看山自习室',
    replay: '重看开场动画',
  },

  welcome: {
    enter: '进入看山自习室',
    hasAccount: '已有账号',
    guideName: '刘看山',
    lines: [
      '你来啦。我是刘看山，从冰原来的。',
      '你学习的时候，我就坐在对面陪你；卡住了，就问我。',
      '学完了，这一晚的事我都替你记着。先认识一下吧？',
    ],
    tapHint: '点击继续',
    steps: ['起个名字', '选个装扮', '今天做什么', '去哪里学'],
    nick: { label: '在自习室里，大家怎么称呼你？', ph: '2 到 12 个字', err: '昵称需要 2 到 12 个字' },
    outfit: { label: '选一只看山，它会代表你坐在自习室里。' },
    task: { label: '这次想做什么？', ph: '例如：英语阅读 2 篇', skip: '跳过，先进去' },
    stepsSolo: ['起个名字', '选个装扮', '今天做什么'],
    room: {
      label: '今天想怎么学？',
      labelTogether: '和谁一起学？',
      solo: { t: '一个人安静学', d: '极光小屋，只有你和看山' },
      pick: { t: '推荐给我一个房间', d: '找一间正在学的房间坐下' },
      code: { t: '输入房间码', d: '朋友发给你的 6 位码' },
      create: { t: '建一间房，邀请朋友', d: '生成房间码，发给朋友就能进来' },
      createName: (n) => `${n} 的自习室`,
      codePh: '6 位房间码',
      codeErr: '没有找到这个房间，检查一下房间码',
    },
    back: '上一步',
    next: '下一步',
    done: '进入自习室',
  },

  lobby: {
    title: '大厅',
    searchPh: '搜索房名或房间码',
    tabs: { public: '公共大厅', mine: '我的固定房' },
    all: '全部',
    joinCode: '输入房间码',
    create: '建房',
    empty: '没有找到匹配的房间',
    mineEmpty: '还没有固定房，建一间吧',
    createDialog: {
      title: '建一间自习室', name: '房间名称', namePh: '例如：深夜写论文', scale: '规模', tags: '标签（最多 3 个）',
      vis: '可见范围', submit: '建好并进入', cancel: '取消',
      visOpts: { public: '大厅公开', friends: '仅好友可见', private: '私密房间' },
    },
    codePrompt: '输入 6 位房间码',
  },

  room: {
    status: { busy: '在学中', quiet: '安静中' },
    seated: (n, c) => `在座 ${n}/${c}`,
    scaleName: { small: '极光小屋 · 4 人', medium: '看山研习社 · 12 人', large: '冰原图书馆 · 25 人' },
  },

  gate: {
    going: '正在带你进入自习室…',
    narrow: '自习室需要在电脑上打开',
    narrowBody: '书桌、看山和讨论桌需要更大的屏幕。你也可以先进去看看。',
    goAnyway: '仍然进入',
    back: '回到首页',
  },

  notFound: { title: '这片冰原上什么也没有', back: '回到首页' },
};
