# 部署说明

## 本地与配置

Node.js 22+，执行 `npm ci && npm test && npm start`，打开 `http://127.0.0.1:5179/`。首页位于 `/site/`，健康检查为 `/api/health`。

复制 `.env.example` 为 `.env.local` 后重启。配置只放服务端或云平台环境变量：

| 变量 | 用途 |
| --- | --- |
| `HOST` / `PORT` | 本地默认 `127.0.0.1:5179`；容器使用 `0.0.0.0:8080` |
| `ZHIHU_ACCESS_SECRET` | 自由提问的知乎检索凭证 |
| `ICEFIELD_API_URL` / `ICEFIELD_PUBLIC_URL` | 仅使用外部冰原时填写；使用随包冰原时留空 |
| `LLM_PROVIDER` / `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` | 按所选模型配置真实讨论纪要服务 |
| `DASHSCOPE_API_KEY` | 可选实时云语音服务凭证，未使用时留空 |

额外语音模型见 [语音与模型接入](讨论室语音与模型接入.md)。基础功能不要求这些密钥。

## 发布介绍页

执行 `npm run build:home`，将 `dist/home/` 内容发布至 GitHub Pages，保留现有域名仓库的 `CNAME`。所有图片、CSS 和 JS 要一起发布。新仓库默认 Pages 地址可作备用首页，不要同时把同一域名绑定到两个仓库。

自习室地址改变时，使用 `PUBLIC_APP_URL=https://your-room.example/ npm run build:home`。Windows PowerShell 先执行 `$env:PUBLIC_APP_URL='https://your-room.example/'`，再运行构建命令。

首页只导航到自习室，不跨域读取个人记录，也不携带密钥。`?experience=tour` 进入完整体验，`?experience=personal` 进入个人空间；自习室读取后清除参数。

## 发布 CloudBase 容器

使用根目录 Dockerfile，入口 `node prototype/serve.js`，监听 `0.0.0.0:8080`。代码包顶层包含 Dockerfile、package.json、package-lock.json、三个根目录语音文件和完整 `prototype/`。

1. 登录团队环境的腾讯云身份，核对地域、环境 ID 和已有服务名。
2. 记录当前承接流量的版本与比例。保留原有变量、访问策略、公网入口和服务规格。
3. 创建新版本，优先手工灰度；不要创建新的计费环境或覆盖原配置。
4. 在新版本核验静态资源、`/api/health` 中的 `version`、真实检索与体验指引。健康检查成功不代表所有接口可用。
5. 验收后切流，从原域名再走完整流程；回归时将流量切回旧版本。

CLI 可使用 `tcb cloudrun deploy -e YOUR_ENV_ID -s YOUR_SERVICE --source . --port 8080 --traffic` 创建灰度版本。参数随版本更新，执行前查看 `--help`；不要传入会覆盖已有变量的空配置。

## 验证

至少检查：官网「开始学习」入口、欢迎卡开始/跳过、八个功能模块、示例战报收尾、退出/重播、个人存档保留、真实检索原文、资源完整性。容器运行本机语音模型需要额外系统依赖和模型；基础 Dockerfile 不承诺这些可选能力已安装。
