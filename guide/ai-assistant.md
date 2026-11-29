# 配置网页端 AI 助手

先选定 [Makers 托管 Agent](./cloud-function) 或 [自有后端](./self-hosted-agent)，再按问答服务的协议接入网页。本站的 VitePress 组件位于 `.vitepress/theme/components/aiChat/`，通过同域 SSE 接口显示检索进度、回答和来源。

## Makers 托管 Agent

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

### 流式响应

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

### 本地验证与自定义

完成项目关联和本地配置后，启动 Makers 代理并访问 CLI 输出的地址。VitePress 开发端口用于预览静态页面。若需要调整面板欢迎语，在构建环境设置 `VITE_AI_WELCOME_MESSAGE`。它会公开到浏览器，网关与 CNB 凭据由 Makers 服务端读取。 [本地联调](./cloud-function#本地联调)

[部署与验证](./deploy-verify) · [故障排查](./troubleshooting)

## 自有后端 JSON

如果后端沿用现有协议，按现有约定消费响应。使用 [本仓库的最小示例](./self-hosted-agent) 时，向问答接口提交 `{ "message": "..." }`，响应中的 `answer` 是回答文本，`sources` 是本轮检索的文档列表。

```js
async function askDocs(message, signal) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal
  })
  if (!response.ok) throw new Error('问答请求失败')
  return response.json()
}
```

在网页显示回答，按来源的 `title` 和 `url` 渲染可打开的链接。页面可用 `AbortController` 取消本地等待，服务端在运行时支持的情况下将取消信号传给检索与模型调用。自有后端的会话、认证和跨域规则按自身的部署配置。
