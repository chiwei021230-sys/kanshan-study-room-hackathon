# 功能与数据隔离自动化测试

从仓库根目录执行 `npm test`。测试使用 Node 内置测试运行器，部分用例需要在本机监听 HTTP 或 WebSocket 端口。

| 测试文件 | 验证范围 |
| --- | --- |
| [study-state.test.cjs](study-state.test.cjs) | 学习状态、计时、个人与示例存档隔离及保存失败保护 |
| [research-api.test.cjs](research-api.test.cjs) | 检索服务接口与错误处理 |
| [research-ui-logic.test.cjs](research-ui-logic.test.cjs) | 知识工作区的前端交互逻辑 |
| [icefield-core.test.cjs](icefield-core.test.cjs) | 冰原、来源引用、探索缓存与接口整合 |
| [motion-companion.test.cjs](motion-companion.test.cjs) | 动作陪伴与提醒逻辑 |
| [discussion-api.test.cjs](discussion-api.test.cjs) | 讨论整理、模型配置与纪要溯源 |
| [discussion-transcript.test.cjs](discussion-transcript.test.cjs) | 转写片段、暂停和讨论桌记录隔离 |
| [local-speech.test.cjs](local-speech.test.cjs) | 本机语音识别、分句与模型回退 |
| [qwen-speech.test.cjs](qwen-speech.test.cjs) | 千问实时字幕、音频提交与结束收尾 |
| [glm-speech.test.cjs](glm-speech.test.cjs) | 云语音分片、模型失败回退与密钥隔离 |

当前执行结果与浏览器验收范围见 [验证记录](../docs/VALIDATION.md)。
