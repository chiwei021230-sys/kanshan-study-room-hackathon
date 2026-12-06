/* ===================== 自习室示例题：训练震荡（编撰的示例数据） =====================
   只在 ?q=train 时替换 data.js 里的「考研」数据。
   带 cite 的四条帖子 = 自习室右侧「回答依据」里的〔1〕〔2〕〔3〕〔4〕，原段文字完全一致。
   stance：-1 = 倾向“特征尺度 / 数据问题”，+1 = 倾向“学习率 / 步长问题”            */
(function(){
if(!window.KB||KB.q!=='train')return;

const C={
  core: {name:'综合解法',emoji:'🧊',kw:[],conclusion:'先固定一个条件，再比较另一个：只调学习率看震荡是否单调变小〔1〕；固定学习率对照标准化前后〔2〕。'},
  lr:   {name:'学习率',emoji:'📉',kw:['学习率','步长','warmup','衰减','调小','调大'],conclusion:'震荡幅度随学习率单调变小，基本就是步长过大；三档曲线形态一样，就要怀疑别的因素。'},
  scale:{name:'特征尺度',emoji:'📏',kw:['标准化','归一化','尺度','量级','z-score','缩放'],conclusion:'特征量级差上百倍时，损失面被拉成狭长椭圆；标准化后曲线明显变平稳。'},
  diag: {name:'诊断方法',emoji:'🩺',kw:['梯度范数','曲线','监控','可视化','更新量','日志'],conclusion:'只看 loss 容易误判：把梯度范数和每层更新量一起画出来再下结论。'},
  opt:  {name:'优化器',emoji:'⚙️',kw:['Adam','SGD','动量','自适应','优化器'],conclusion:'用 Adam 时特征尺度的影响会被部分吸收，结论要看你用的是 SGD 还是 Adam。'},
  data: {name:'数据与 batch',emoji:'🧺',kw:['batch','噪声','打乱','异常值','脏数据','排序'],conclusion:'batch 太小或数据没打乱，也会出现“看起来像震荡”的周期性跳动。'},
};
Object.keys(CLUSTERS).forEach(k=>delete CLUSTERS[k]);Object.assign(CLUSTERS,C);
// 不放「综合解法」冰山：综合答案只保留在自习室右侧的问题检索里
ORDER.splice(0,ORDER.length,'lr','scale','diag','opt','data');

const PS=[
 {id:'p1',cite:1,primary:'lr',title:'学习率对照实验：先只动一个变量',author:'调参的阿岳',role:'算法工程师',crowd:'工程师',type:'经验',verified:true,lived:true,votes:3200,stance:.6,
  body:'把数据预处理固定住，只把学习率按 3 倍梯度往下调（3e-3 → 1e-3 → 3e-4）。如果震荡幅度随学习率单调变小，基本可以判断主要是步长过大；如果三档曲线的震荡形态几乎一样，就该怀疑别的因素。',
  comments:[{f:4,u:'小白求带',t:'三档都要跑同样的 epoch 数吗？',kind:'补充'},{f:9,u:'凌晨三点的 loss',t:'顺手把梯度范数也画上，判断更快',mount:'diag'},{f:15,u:'优化器爱好者',t:'我用 Adam 时三档差别不大，SGD 才明显',mount:'opt'}],links:[{to:'p2',rel:'对照'}]},
 {id:'p2',cite:2,primary:'scale',title:'特征尺度实验：缩放前后对照同一学习率',author:'数据清洗工',role:'课程助教',crowd:'老师',type:'经验',verified:false,lived:true,votes:1800,stance:-.6,
  body:'选定同一个学习率，分别跑「原始特征」和「z-score 标准化后」两组。若原始特征里有量级差上百倍的列，标准化后曲线会明显变平稳——这说明震荡来自损失面被拉成狭长的椭圆，而不是学习率本身。',
  comments:[{f:3,u:'房价预测选手',t:'面积和房间数差了 1000 倍，标准化完立刻不抖了',kind:'补充'},{f:11,u:'严谨一点',t:'标准化的均值方差只能用训练集算',mount:'data'}],links:[{to:'p1',rel:'对照'}]},
 {id:'p3',cite:3,primary:'diag',title:'评论区补充：先看梯度范数再下结论',author:'凌晨三点的 loss',role:'研究生',crowd:'研究者',type:'分析',verified:false,lived:true,votes:640,stance:0,gem:true,
  body:'只看 loss 曲线容易误判。把每一步的梯度范数也画出来：学习率过大时梯度范数会周期性尖峰；特征尺度问题则表现为某几维参数的更新量远大于其他维。',
  comments:[{f:6,u:'工具人',t:'TensorBoard 里加一个 histogram 就能看每层',kind:'补充'},{f:13,u:'调参的阿岳',t:'这条值得置顶，比看 loss 靠谱',mount:'lr'}],links:[]},
 {id:'p4',cite:4,primary:'opt',title:'不同意见：用 Adam 时特征尺度影响没那么大',author:'优化器爱好者',role:'研究生',crowd:'研究者',type:'分析',verified:false,lived:false,votes:920,stance:.5,
  body:'自适应优化器会按维度缩放步长，特征尺度带来的震荡会被部分吸收；这时更常见的原因是学习率或 batch 太小带来的噪声。所以结论要看你用的是 SGD 还是 Adam。',
  comments:[{f:5,u:'数据清洗工',t:'部分吸收不等于完全不用标准化，收敛速度还是有差',kind:'反驳'},{f:8,u:'batch 党',t:'同意，小 batch 的噪声经常被当成震荡',mount:'data'}],links:[{to:'p2',rel:'反驳'}]},
 {id:'p5',primary:'diag',title:'训练 loss 一直震荡，到底先查什么？一份排查清单',author:'炼丹老师傅',role:'机器学习讲师',crowd:'老师',type:'分析',verified:true,lived:false,votes:12400,stance:0,
  body:'按成本从低到高排查：①学习率降一档 ②检查输入是否标准化 ③数据是否打乱 ④batch 是否过小 ⑤画梯度范数。每次只改一个变量，并记录固定了什么。',
  comments:[{f:2,u:'收藏从未停止',t:'每次只改一个变量，这条太重要了',kind:'补充'},{f:7,u:'数据清洗工',t:'第②条建议放第一，成本最低',mount:'scale'},{f:19,u:'小 batch',t:'第④条我踩过，batch=8 抖得不行',mount:'data'}],links:[{to:'p1',rel:'展开'}]},
 {id:'p6',primary:'scale',title:'同一个模型换了数据集就开始震荡，最后发现是特征没缩放',author:'转行三年',role:'数据分析师',crowd:'工程师',type:'经验',verified:false,lived:true,votes:5300,stance:-.4,
  body:'模型和学习率都没动，只换了数据集。新数据集里有一列金额以“分”为单位，量级比其他列大四个数量级。缩放之后同样的学习率就稳了。',
  comments:[{f:4,u:'调参的阿岳',t:'这个例子很好地说明了先固定学习率再比较',mount:'lr'}],links:[]},
 {id:'p7',primary:'lr',title:'warmup 为什么能缓解前期震荡',author:'Transformer 研究员',role:'认证答主',crowd:'研究者',type:'分析',verified:true,lived:false,votes:4100,stance:.7,
  body:'训练初期参数离最优点很远、梯度方差大，直接用目标学习率容易冲过头。warmup 让步长从小到大，前期震荡明显减少。',
  comments:[{f:3,u:'实操派',t:'warmup 步数一般取总步数的 1%-5%',kind:'补充'}],links:[]},
 {id:'p8',primary:'lr',title:'学习率衰减策略对比：step / cosine / plateau',author:'调参的阿岳',role:'算法工程师',crowd:'工程师',type:'数据',verified:true,lived:true,votes:2700,stance:.5,
  body:'同一任务三种衰减策略的曲线对比：后期震荡都能被衰减压住，但如果前期就剧烈震荡，衰减救不了，需要先把初始学习率降下来。',
  comments:[{f:6,u:'看不懂',t:'plateau 在震荡时会误判“没进步”而提前降',kind:'补充'}],links:[]},
 {id:'p9',primary:'scale',title:'房价预测里面积和房间数量级差 1000 倍，标准化救了我',author:'房价预测选手',role:'大三学生',crowd:'学生',type:'经验',verified:false,lived:true,votes:860,stance:-.8,gem:true,
  body:'课程作业用 SGD 做线性回归，loss 来回跳。把每一列都减均值除标准差后，同样的学习率 20 个 epoch 就收敛了，等高线从细长条变得接近圆形。',
  comments:[{f:2,u:'助教',t:'可以把标准化前后的等高线图都放上，很直观',kind:'补充'}],links:[]},
 {id:'p10',primary:'scale',title:'归一化放在 train/test 划分之前，是隐形的数据泄露',author:'严谨一点',role:'数据科学家',crowd:'工程师',type:'分析',verified:true,lived:false,votes:2200,stance:-.4,
  body:'做尺度实验时要注意：统计量只能用训练集算，否则验证集曲线会显得比真实情况更稳，误导你对震荡原因的判断。',
  comments:[{f:5,u:'房价预测选手',t:'原来我之前的对照实验不严谨…',kind:'补充'}],links:[]},
 {id:'p11',primary:'diag',title:'用 TensorBoard 看每层“更新量 / 参数量”比值',author:'工具人',role:'后端转算法',crowd:'工程师',type:'经验',verified:false,lived:true,votes:1500,stance:.1,
  body:'经验值是 1e-3 左右。某一层远大于这个值，通常是学习率对它来说太大；只有输入层附近异常，多半是输入特征尺度问题。',
  comments:[{f:3,u:'凌晨三点的 loss',t:'和梯度范数一起看效果最好',kind:'补充'}],links:[{to:'p3',rel:'补充'}]},
 {id:'p12',primary:'opt',title:'SGD+动量 和 Adam 的震荡形态有什么不同',author:'优化器爱好者',role:'研究生',crowd:'研究者',type:'分析',verified:false,lived:false,votes:3600,stance:.3,
  body:'SGD+动量的震荡更像在峡谷两壁来回弹，和特征尺度强相关；Adam 的抖动更多是噪声，和 batch 大小、学习率关系更大。',
  comments:[{f:4,u:'调参的阿岳',t:'所以先确认自己用的是哪种优化器再比较',mount:'lr'}],links:[]},
 {id:'p13',primary:'data',title:'batch 太小时的“震荡”其实是噪声',author:'batch 党',role:'CV 工程师',crowd:'工程师',type:'经验',verified:false,lived:true,votes:2900,stance:.2,
  body:'batch=8 时 loss 曲线抖得很厉害，换成 64 并按比例调整学习率后平滑很多。看曲线时最好加滑动平均，区分噪声和真正的发散。',
  comments:[{f:6,u:'小 batch',t:'显存不够可以用梯度累积',kind:'补充'}],links:[]},
 {id:'p14',primary:'data',title:'数据没打乱：按类别排序的 batch 会让 loss 周期性跳',author:'踩坑记录员',role:'研一',crowd:'学生',type:'经验',verified:false,lived:true,votes:780,stance:-.3,gem:true,
  body:'我的数据按类别排好序存的，DataLoader 忘了 shuffle，每个 epoch 里 loss 规律地上下跳。打乱之后周期性消失了。',
  comments:[{f:3,u:'炼丹老师傅',t:'周期和 epoch 对得上，基本就是这个原因',kind:'补充'}],links:[]},
 {id:'p15',primary:'lr',title:'学习率越小越好？别把收敛慢当成稳定',author:'反直觉研究所',role:'博士在读',crowd:'研究者',type:'分析',verified:false,lived:false,votes:1100,stance:-.6,
  body:'学习率调到很小，曲线确实平了，但可能只是走得太慢。如果特征尺度没处理，小学习率只是掩盖了问题，换个优化器又会抖。',
  comments:[{f:2,u:'调参的阿岳',t:'所以对照实验要看收敛到的位置，不只看平不平',kind:'反驳'}],links:[]},
 {id:'p16',primary:'scale',title:'有 BatchNorm 之后还需要做输入标准化吗',author:'CNN 老兵',role:'认证答主',crowd:'工程师',type:'分析',verified:true,lived:false,votes:1900,stance:.4,
  body:'BN 能缓解中间层的尺度问题，但第一层之前的输入尺度它管不到。实际中输入标准化仍然推荐做，成本几乎为零。',
  comments:[{f:5,u:'数据清洗工',t:'输入层是最容易被忽略的',kind:'补充'}],links:[]},
];
POSTS.splice(0,POSTS.length,...PS);

GROUPS.crowd.splice(0,GROUPS.crowd.length,{key:'学生',name:'学生',emoji:'🎒'},{key:'研究者',name:'研究生·研究者',emoji:'🧪'},{key:'工程师',name:'工程师',emoji:'💼'},{key:'老师',name:'老师·助教',emoji:'👩‍🏫'});

const ISL={
  up:  {dir:'上游',hint:'先补前提',q:'损失曲线怎么读？',x:150,desc:'判断震荡原因之前，先读懂曲线本身',
        core:'先分清“噪声抖动”“周期性跳动”和“发散”三种形态，再谈原因。',
        bergs:[
          {name:'曲线形态',emoji:'📈',count:6,mean:0,cons:.72,conclusion:'加滑动平均后仍然大幅来回，才算真正的震荡。',
           above:['loss 曲线的 5 种典型形态','什么样的抖动可以忽略'],
           under:{shallow:[['平滑系数 0.9 和 0.99 看到的是两条完全不同的曲线','7 楼 · loss 曲线的 5 种典型形态']],mid:[['我把 train/val 两条曲线放一起，才看懂是过拟合不是震荡','亲历 · 👍 310',1]],deep:[['别迷信平滑，平滑会藏住真正的尖峰','少数观点']]}},
          {name:'训练 vs 验证',emoji:'🔀',count:4,mean:-.1,cons:.6,conclusion:'只有验证集抖、训练集平，多半是数据或评估问题。',
           above:['验证集 loss 抖动是什么原因','验证集太小会怎样'],
           under:{shallow:[['验证集只有 200 条，抖动很正常','4 楼 · 验证集太小会怎样']],mid:[['换成 5 折交叉验证后曲线稳多了','亲历 · 👍 180']],deep:[['验证集抖就是模型不稳，不用找借口','反对']]}},
          {name:'记录习惯',emoji:'🗒',count:3,mean:.1,cons:.7,conclusion:'每次实验记录固定了什么、改了什么，否则对照没有意义。',
           above:['实验记录模板分享','为什么我的对照实验总说不清'],
           under:{shallow:[['用表格记：变量 / 固定项 / 结果 / 结论','3 楼 · 实验记录模板分享']],mid:[['一张表救了我的毕设','亲历 · 👍 260',1]],deep:[['记录太花时间，看曲线就够了','少数观点']]}}]},
  par: {dir:'平行',hint:'比较相近问题',q:'梯度爆炸和震荡有什么区别？',x:400,desc:'容易和“震荡”混在一起的另外几种训练问题',
        core:'爆炸是越来越大直到 NaN，震荡是来回但不发散；处理手段有重叠但不相同。',
        bergs:[
          {name:'梯度爆炸',emoji:'💥',count:5,mean:.4,cons:.66,conclusion:'梯度裁剪 + 降学习率是首选，RNN 里最常见。',
           above:['梯度爆炸的识别与处理','梯度裁剪阈值怎么选'],
           under:{shallow:[['loss 突然变 NaN 基本就是爆炸','6 楼 · 梯度爆炸的识别与处理']],mid:[['LSTM 加了 clip=1.0 后再没出现 NaN','亲历 · 👍 240',1]],deep:[['裁剪只是止痛药，根源在初始化','反对']]}},
          {name:'梯度消失',emoji:'🕳',count:4,mean:-.2,cons:.6,conclusion:'曲线很平但不下降，和震荡正好相反。',
           above:['loss 不下降怎么办','残差连接为什么有用'],
           under:{shallow:[['激活函数换成 ReLU 立刻开始下降','5 楼 · loss 不下降怎么办']],mid:[['深层 MLP 加了 BN 才训得动','亲历 · 👍 150']],deep:[['大多数“消失”其实是学习率太小','少数观点']]}},
          {name:'过拟合',emoji:'🎯',count:5,mean:0,cons:.55,conclusion:'训练降、验证升，不是震荡；要正则化而不是调学习率。',
           above:['过拟合和震荡怎么区分','早停的时机'],
           under:{shallow:[['看两条曲线的距离，而不是单条的抖动','8 楼 · 过拟合和震荡怎么区分']],mid:[['数据增强之后验证曲线也稳了','亲历 · 👍 200']],deep:[['小数据集上过拟合几乎不可避免','反对']]}}]},
  opp: {dir:'反向',hint:'检查原有假设',q:'震荡一定是坏事吗？',x:800,desc:'质疑问题本身：轻微震荡是不是反而有好处',
        core:'适度的噪声能帮模型跳出尖锐极小值；要消除的是“不收敛”，不是所有抖动。',
        bergs:[
          {name:'有益噪声',emoji:'🌊',count:4,mean:.5,cons:.6,conclusion:'小 batch 的噪声有正则化效果，泛化可能更好。',
           above:['为什么小 batch 泛化更好','平坦极小值与泛化'],
           under:{shallow:[['大 batch 训练要配合更大的学习率才不掉点','5 楼 · 为什么小 batch 泛化更好']],mid:[['把 batch 从 512 降到 64，测试集反而涨了 1 个点','亲历 · 👍 330',1]],deep:[['这个结论在大模型上不一定成立','研究者 · 反对']]}},
          {name:'必须消除',emoji:'🚫',count:4,mean:-.5,cons:.65,conclusion:'震荡导致收敛位置不稳定、复现困难，应该尽量消除。',
           above:['实验不可复现的常见原因','论文里的曲线为什么都那么平'],
           under:{shallow:[['固定随机种子之后结果还是差 2 个点','3 楼 · 实验不可复现的常见原因']],mid:[['论文曲线大多是平滑后的','亲历 · 👍 210']],deep:[['平滑曲线不代表训练真的稳定','少数观点']]}},
          {name:'看任务',emoji:'⚖️',count:3,mean:0,cons:.5,conclusion:'强化学习、GAN 里震荡几乎是常态，判断标准不同。',
           above:['GAN 训练为什么总是震荡','强化学习 reward 曲线怎么看'],
           under:{shallow:[['GAN 的 loss 本来就不该单调下降','4 楼 · GAN 训练为什么总是震荡']],mid:[['用 FID 而不是 loss 判断 GAN 训练','亲历 · 👍 190',1]],deep:[['GAN 震荡大多还是学习率没配好','反对']]}}]},
  down:{dir:'下游',hint:'继续行动',q:'怎么系统地做学习率搜索？',x:1050,desc:'确定了原因之后，接着要解决的行动问题',
        core:'先用 LR range test 找区间，再在区间内做对数网格；每次只改学习率。',
        bergs:[
          {name:'LR range test',emoji:'🔎',count:5,mean:.6,cons:.7,conclusion:'从很小开始指数增大学习率，loss 开始上升前的一段就是可用区间。',
           above:['LR range test 怎么做','fastai 的 lr_find 原理'],
           under:{shallow:[['取 loss 下降最快的点再除以 10','6 楼 · LR range test 怎么做']],mid:[['用这个方法 10 分钟就找到了合适的学习率','亲历 · 👍 280',1]],deep:[['range test 对 Adam 不太准','少数观点']]}},
          {name:'网格与随机搜索',emoji:'🎲',count:4,mean:.3,cons:.6,conclusion:'学习率要在对数尺度上搜索，随机搜索往往比网格更高效。',
           above:['超参搜索：网格还是随机','学习率为什么要按对数取值'],
           under:{shallow:[['1e-4 到 1e-2 之间取 5 个点就够了','5 楼 · 学习率为什么要按对数取值']],mid:[['Optuna 跑一晚上比手调一周好','亲历 · 👍 220']],deep:[['小项目手调足够，别过度工程','反对']]}},
          {name:'调度策略',emoji:'📅',count:4,mean:.4,cons:.62,conclusion:'warmup + cosine 是目前最省心的默认组合。',
           above:['warmup + cosine 为什么好用','one-cycle 策略'],
           under:{shallow:[['one-cycle 对小数据集效果特别好','4 楼 · one-cycle 策略']],mid:[['换成 cosine 之后后期不再抖','亲历 · 👍 170']],deep:[['调度器比初始学习率影响小得多','少数观点']]}}]},
};
Object.keys(ISLANDS).forEach(k=>delete ISLANDS[k]);Object.assign(ISLANDS,ISL);
})();
