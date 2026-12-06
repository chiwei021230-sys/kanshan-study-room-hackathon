# 看山自习室

**看山陪你学，也陪你歇一歇。** 把专注计时、知乎检索、知识冰原和学习手账放在同一张书桌上，让一次提问接得上接下来的学习行动。

知乎黑客松 S3 参赛作品 · 源码公开版 · `1.0.0-hackathon`

> 发布状态（2026 年 12 月 7 日）：整合源码、部署包和本地/容器验证已完成；现有域名仍运行此前版本，新版正在等待腾讯云及首页发布权限。下文体验指引对应本仓库版本。

- [在线体验](https://kanshanstudy.asia/) · [直接进入自习室](https://kanshan-study-room-361134-14-1552681161.sh.run.tcloudbase.com/)
- [体验指南](docs/EXPERIENCE.md) · [产品说明计划书](docs/PRODUCT-PLAN.md) · [部署说明](docs/DEPLOYMENT.md)
- [功能状态与验证](docs/VALIDATION.md) · [素材及组件说明](THIRD_PARTY_NOTICES.md)

## 先花一分钟体验

打开首页，选择 **1 分钟体验**，跟随七步引导：目标 → 搭子互动样例 → 看山直答 → 冰原 → 知识导图 → 手账 → 学习日历。

体验使用连贯的「2028 考研规划」样例。随时可跳过、重播，结束后选择 **回到个人空间**。个人任务与体验样例使用独立浏览器存档，切换不会清除个人记录。

选择 **开始学习** 则进入个人空间：写下任务、开始计时、整理资料并回顾产出。完整书桌推荐使用电脑 Chrome 或 Edge；介绍页支持手机浏览。

## 当前可以做什么

| 能力 | 当前版本 |
| --- | --- |
| 专注学习 | 任务、长期目标、累计计时、休息、学习回顾和日历；记录保存在浏览器 |
| 看山陪伴 | 昼夜场景、换装、喝水与休息提醒；摄像头动作/姿态识别可选 |
| 知乎检索 | 服务端配置 `ZHIHU_ACCESS_SECRET` 后可自由提问；未配置时预置样例仍可使用 |
| 知识整理 | 来源卡、冰原探索、知识导图、摘录、手账、小结和行动项 |
| 讨论与语音 | 讨论桌交互、浏览器麦克风/屏幕共享体验、随包 Vosk 基础字幕；云语音和模型纪要另需配置 |
| 多人协作 | 目前房间、搭子和对话为本地交互/示例，尚未实现跨设备实时房间、通话和消息同步 |
| 账号与同步 | 无需账号即可体验；没有跨设备账号同步，清理浏览器数据会删除本地记录 |

体验中的学习时长、伙伴消息、回答和纪要是预置样例，不代表实时用户活动或实时模型输出。实时服务取决于部署配置及浏览器权限。

## 本地运行

需要 Node.js 22 或更新版本（容器使用 Node.js 24）。

```bash
git clone https://github.com/chiwei021230-sys/kanshan-study-room-hackathon.git
cd kanshan-study-room-hackathon
npm ci
npm test
npm start
```

- 自习室：<http://127.0.0.1:5179/>
- V8 介绍页：<http://127.0.0.1:5179/site/>
- 健康检查：<http://127.0.0.1:5179/api/health>

没有密钥也能运行个人计时、手账和体验样例。启用实时接口时复制 `.env.example` 为 `.env.local`，只在本机或云端配置真实值，勿提交密钥。

## 一份源码，分别部署

```text
访客 → kanshanstudy.asia（GitHub Pages 介绍页）
          └─ 开始学习 / 1 分钟体验
               └─ CloudBase Node 服务
                    ├─ 自习室 + 内置冰原 + 静态素材
                    └─ 知乎检索 / 模型代理 / 可选语音
```

`npm run build:home` 生成 `dist/home/`，可部署到 GitHub Pages。根目录 Dockerfile 部署自习室服务。公网地址变化时，通过 `PUBLIC_APP_URL` 重新构建首页。

## 目录

```text
prototype/site/       V8 产品介绍页
prototype/index.html 自习室入口
prototype/js/        学习、陪伴、知识工作区与体验引导
prototype/bingyuan/  内置冰原资源
prototype/public/   动作识别、语音运行资源及原许可证
prototype/serve.js  Node HTTP 服务
tests/              功能与存档隔离回归测试
tools/              首页构建与可选语音模型安装
docs/               体验、产品、部署及验证说明
Dockerfile          CloudBase 容器构建入口
```

## 公开范围

这是独立整理的参赛源码快照，不包含团队私有仓库的提交历史、内部协作资料或部署凭证。团队原创代码暂未授予开源许可证，详见 [版权说明](COPYRIGHT.md)。第三方库、模型和刘看山 IP 遵守各自授权。
