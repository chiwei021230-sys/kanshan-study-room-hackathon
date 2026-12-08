# 首页构建与语音演示辅助工具

工具从仓库根目录使用。

| 工具 | 用途 | 使用方式 |
| --- | --- | --- |
| [build-home.cjs](build-home.cjs) | 导出产品介绍页与资源到 `dist/home/` | `npm run build:home`；可通过 `PUBLIC_APP_URL` 指定自习室地址 |
| [install-speech-models.ps1](install-speech-models.ps1) | 按模型清单安装可选本机语音模型并核验文件 | 配置步骤见 [语音与模型接入](../docs/讨论室语音与模型接入.md) |
| [record-tour.cjs](record-tour.cjs) | 使用 Windows Chrome 或 Edge 录制体验引导 | 先启动服务，再执行 `node tools/record-tour.cjs http://localhost:5179/` |

录制工具使用独立浏览器资料夹，结果保存到 `recordings/`。工具会自动允许该浏览器访问真实摄像头与麦克风，供动作陪伴演示使用。
