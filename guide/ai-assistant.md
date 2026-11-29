# 配置网页端 AI 助手

本项目的 VitePress 站点与 Agent 同域部署。导航栏的 **问 AI** 打开聊天面板，访客可以查看每条回答的检索进度、停止生成、重试中断的回答或开启新对话。代码位于 `.vitepress/theme/components/aiChat/`。

## 调用约定

| 端点 | 请求 |
| --- | --- |
| `POST /chat` | 发送 `{ "message": "..." }`，通过 `makers-conversation-id` 请求头标识会话 |
| `POST /stop` | 发送 `{ "conversation_id": "..." }`，并在 `makers-conversation-id` 请求头携带同一个 ID，以中止正在执行的请求 |

前端为每次新对话生成 UUID，并在当前页面的后续提问中复用。Makers Store 按 ID 保存历史，客户端只发送新问题。刷新页面或点击 **新对话** 会开始新的上下文。 [Makers 会话存储](https://pages.edgeone.ai/document/agents-conversation-storage)

```js
const response = await fetch('/chat', {
  method: 'POST',
  headers: {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
    'makers-conversation-id': conversationId
  },
  body: JSON.stringify({ message }),
  signal: controller.signal
})
```

## 流式响应

`/chat` 返回 `text/event-stream`，每个事件用空行分隔。客户端读取 `data:` 中的 JSON，收到 `data: [DONE]` 后完成本轮回答。

| 事件 | 内容 |
| --- | --- |
| `thinking` | Agent 当前的处理阶段 |
| `tool_call` | 开始调用知识库检索工具 |
| `tool_result` | 检索条数、空结果或失败状态 |
| `ai_response` | Markdown 答案的文字增量，包含模型引用的来源链接 |
| `ping` | 每 5 秒发送的心跳 |
| `usage` | 网关提供用量时，汇总本轮的输入和输出 token |
| `error_message` | 出错时返回可展示的信息 |

浏览器点击停止时会立即中止本地读取，并向 Makers 发送停止请求。同一会话会等待停止请求结束后再接收新问题。连接中断时，面板会保留已经收到的回答。

## 本地验证与自定义

完成项目关联和本地配置后，启动 Makers 代理并访问 CLI 输出的地址。VitePress 开发端口用于预览静态页面。若需要调整面板欢迎语，在构建环境设置 `VITE_AI_WELCOME_MESSAGE`。它会公开到浏览器，网关与 CNB 凭据由 Makers 服务端读取。 [本地联调](./cloud-function#本地联调)

[部署与验证](./deploy-verify) · [故障排查](./troubleshooting)
