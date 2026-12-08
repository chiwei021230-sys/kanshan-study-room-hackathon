# 看山自习室

一间接入知乎的线上陪伴自习室。刘看山坐在对面陪你学；卡住了，在桌边查知乎、去冰原探索，把有用的内容留进手账，再回到今天的学习任务。

知乎黑客松 S3 参赛作品 · 团队：良将、古茶、迟惟、小坨罗

[产品官网](https://kanshanstudy.asia/) · [进入自习室](https://kanshan-study-room-361134-14-1552681161.sh.run.tcloudbase.com/) · [产品设计 PRD](docs/PRD.md) · [体验指南](docs/EXPERIENCE.md)

## 产品设计文档

| 文档 | 内容 |
| --- | --- |
| [产品设计 PRD](docs/PRD.md) | 用户场景、核心学习流程、九大功能模块、数据与隐私、验收要求及后续规划 |
| [体验引导设计](docs/TOUR-DESIGN.md) | 欢迎卡、模块导览、冰原与陪伴演示、学习战报收尾 |
| [产品说明计划书](docs/PRODUCT-PLAN.md) · [PDF](docs/PRODUCT-PLAN.pdf) | 创作思路、三大核心能力、知乎社区价值和前后端技术方案 |
| [使用与体验指南](docs/EXPERIENCE.md) | 如何进入自习室、查看引导、开始自己的学习 |
| [部署说明](docs/DEPLOYMENT.md) · [验证记录](docs/VALIDATION.md) | 本地与容器运行、可选接口配置、测试结果 |

## 产品说明长图

点击图片可查看原图。

[![看山自习室产品说明计划书：创作思路、体验流程、功能全景、知乎社区价值、技术架构与体验入口](docs/assets/product-plan.png)](docs/assets/product-plan.png)

## 开始使用

打开官网，点击 **开始学习**。进入自习室后，可以在欢迎卡选择 **开始引导** 或 **跳过**；顶栏的 **体验引导** 可随时重新开启。

引导依次介绍空间、专注与目标、状态与好友、社交、讨论、检索冰原、手账和看山陪伴，以学习战报收尾。引导使用独立示例存档，结束后可选择 **回到个人空间**，已有个人任务与记录会保留。完整书桌推荐电脑 Chrome 或 Edge，官网支持手机浏览。

## 当前能力

| 能力 | 使用条件与范围 |
| --- | --- |
| 陪伴自习室 | 昼夜场景、书桌与房间全景、装扮、计时、任务、目标、学习日历和战报 |
| AI 学习伙伴 | 喝水与休息提醒；动作和坐姿识别需授权摄像头，视觉画面在本机处理 |
| 冰原知识检索 | 看山直答、知乎来源卡、冰原探索、知识导图、摘录与知识小结；自由提问需配置知乎服务 |
| 看山手账 | 个人笔记、Markdown 与数学公式、批注、AI 纪要、溯源及转为今日任务 |
| 讨论与语音 | 本地讨论桌交互、设备采集和随包基础字幕；云语音与模型纪要需配置对应服务 |
| 多人协作 | 房间、搭子、密聊与讨论成员为本地交互样例，尚未实现跨设备实时房间和通话 |
| 数据保存 | 个人与示例记录分开保存在当前浏览器；尚未提供账号与跨设备同步 |

源码更新不会自动更新官网和云端服务。在线入口的实际部署状态与本仓库的验证范围见 [验证记录](docs/VALIDATION.md)。

## 本地运行

需要 Node.js 22 或更新版本，容器使用 Node.js 24。

```bash
git clone https://github.com/chiwei021230-sys/kanshan-study-room-hackathon.git
cd kanshan-study-room-hackathon
npm ci
npm test
npm start
```

- 自习室：<http://127.0.0.1:5179/>
- 产品介绍页：<http://127.0.0.1:5179/site/>
- 健康检查：<http://127.0.0.1:5179/api/health>

未配置密钥时，可以使用个人学习功能和预置示例。需要实时检索、云语音或模型纪要时，将 `.env.example` 复制为 `.env.local` 并填写相应配置；不要提交真实密钥。

`npm run build:home` 生成可部署到 GitHub Pages 的 `dist/home/`。自习室及 API 由根目录 `Dockerfile` 构建为 Node 服务；介绍页通过 `PUBLIC_APP_URL` 指向自习室。完整部署步骤见 [部署说明](docs/DEPLOYMENT.md)。

## 目录

| 文件或目录 | 功能 |
| --- | --- |
| [.github](.github/) | 持续集成：自动化测试、首页构建与容器检查 |
| [docs](docs/) | 产品设计 PRD、计划书长图、体验与部署文档 |
| [prototype](prototype/) | 自习室前后端、产品介绍页与运行素材 |
| [tests](tests/) | 功能、计时与个人/示例数据隔离自动化测试 |
| [tools](tools/) | 首页构建、语音模型安装与引导录制工具 |
| [.dockerignore](.dockerignore) | 容器构建时排除本地凭证、依赖与非运行资料 |
| [.env.example](.env.example) | 知乎检索、语音和模型服务配置模板 |
| [.gitignore](.gitignore) | 本地凭证、依赖和生成文件的 Git 忽略规则 |
| [Dockerfile](Dockerfile) | 自习室 Node 服务容器构建与启动 |
| [package.json](package.json) | 项目依赖、运行环境与启动/测试/构建命令 |
| [package-lock.json](package-lock.json) | 依赖的固定版本与完整性校验信息 |
| [local-speech-models.json](local-speech-models.json) | 本机语音模型来源、文件与校验清单 |
| [local-speech.cjs](local-speech.cjs) | 本机语音片段识别服务 |
| [qwen-speech.cjs](qwen-speech.cjs) | 千问实时语音代理与增量字幕 |
| [COPYRIGHT.md](COPYRIGHT.md) | 原创代码与素材的版权边界 |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | 第三方组件、模型、素材与内容来源 |
| [README.md](README.md) | 产品介绍、体验入口与目录导航 |


## 版权与公开范围

本仓库是独立整理的参赛源码，不包含团队私有仓库的提交历史、内部协作资料或部署凭证。团队原创代码暂未授予开源许可证，详见 [版权说明](COPYRIGHT.md)。第三方库、模型和刘看山 IP 遵守各自授权，详见 [素材及组件说明](THIRD_PARTY_NOTICES.md)。
