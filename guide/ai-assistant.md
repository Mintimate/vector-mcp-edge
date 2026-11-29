# A3. 集成网页端 AI 助手

**本节目标**：将“问 AI”按钮和流式多轮问答面板集成到你的文档站前端，与 [A1](./cloud-function) 搭建好的 `/chat`、`/stop` 接口联通。

> 本页对应 **路线 A（EdgeOne Makers 托管 Agent，SSE 流式协议）**。如果你走的是 **路线 B（自有后端 JSON 协议）**，请直接前往 [B2. 前端对接自有问答接口](./self-hosted-frontend)。

## 前端与托管 Agent 交互流程

```mermaid
sequenceDiagram
    participant User as 文档访客
    participant UI as aiChat 组件
    participant Chat as POST /chat
    participant Stop as POST /stop

    User->>UI: 点击“问 AI”并发送问题
    UI->>UI: 新对话用 crypto.randomUUID() 生成会话 ID
    UI->>Chat: message + makers-conversation-id
    Chat-->>UI: SSE: thinking / tool_call / tool_result
    UI->>User: 实时渲染检索状态徽标
    Chat-->>UI: SSE: ai_response（Markdown 增量）
    UI->>User: 流式渲染答案与可点击来源链接
    alt 用户中途点击“停止”
        User->>UI: 点击停止按钮
        UI->>UI: AbortController.abort() 断开本地读取
        UI->>Stop: { conversation_id } + 同会话请求头
    else 正常结束
        Chat-->>UI: SSE: usage + data: [DONE]
    end
```

## 第一部分：VitePress 开箱即用集成

如果你使用的是 VitePress（或基于本模板仓库），可以直接复用本站完整的问答组件（支持右侧抽屉 / 居中宽屏切换、拖拽调宽、检索轨迹折叠、Markdown 渲染、Token 统计与一键停止）。

### 1. 确认或复制组件文件

- **基于本模板仓库**：以下文件已就绪，无需复制，直接跳到第 4 步自定义欢迎语即可。
- **已有 VitePress 项目**：安装 `markdown-it`（`npm install -D markdown-it`），并将本仓库的 `.vitepress/theme/components/aiChat/` 整个目录复制到你的项目相同路径：

```text
.vitepress/theme/components/aiChat/
├── index.vue                  # 问答主按钮、抽屉/宽屏弹窗与交互控制
├── PixelMascotIcon.vue        # 按钮与头部图标（可替换成你自己的 SVG）
├── aiChat.styles.css          # 亮/暗色主题适配与响应式样式
└── composables/
    ├── useAgent.js            # 封装 POST /chat（SSE 解析）与 POST /stop
    ├── useChat.js             # 会话 UUID、消息列表与停止状态管理
    └── useMarkdown.js         # 安全的 Markdown 与链接渲染
```

### 2. 在主题布局中挂载组件

在 `.vitepress/theme/Layout.vue` 中，通过 VitePress 默认主题的 `#nav-bar-content-after` 插槽把 `aiChat` 放到顶部导航栏右侧：

```vue
<!-- .vitepress/theme/Layout.vue -->
<script setup>
import DefaultTheme from 'vitepress/theme'
import aiChat from './components/aiChat/index.vue'

const { Layout } = DefaultTheme
const welcomeMessage = import.meta.env.VITE_AI_WELCOME_MESSAGE || undefined
</script>

<template>
  <Layout>
    <template #nav-bar-content-after>
      <div class="ask-ai-wrapper">
        <aiChat :welcome-message="welcomeMessage" />
      </div>
    </template>
  </Layout>
</template>

<style scoped>
.ask-ai-wrapper {
  display: flex;
  align-items: center;
  margin-left: 12px;
}
</style>
```

### 3. 在主题入口注册自定义 `Layout`

确保 `.vitepress/theme/index.ts`（或 `index.js`）导出了你的 `Layout`：

```ts
// .vitepress/theme/index.ts
import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'

export default {
  extends: DefaultTheme,
  Layout
}
```

### 4. 可选：自定义欢迎语

在本地 `.env` 或构建环境中配置 `VITE_AI_WELCOME_MESSAGE` 即可覆盖默认欢迎文案：

```dotenv
VITE_AI_WELCOME_MESSAGE=你好！我可以基于本站文档回答问题，并附上对应文档链接。
```

> `VITE_` 开头的变量会在构建时打包进前端静态资源，**只用于公开展示文案**，切勿把 CNB 令牌或模型 API Key 放进 `VITE_` 变量。

### 5. 本地界面验证

启动 Makers 代理后访问 `http://127.0.0.1:8088`（而非 VitePress 5173 端口），点击右上角 **问 AI**：
1. 提一个文档中的真实问题，观察顶部是否出现“调用 `query_knowledge_base` → 已找到 N 条文档片段”的轨迹；
2. 点击回答中的来源链接，确认能正常打开目标页面；
3. 连续追问一句“能展开说说第二步吗？”，确认多轮上下文由 Makers Store 自动继承；
4. 在回答输出一半时点击 **停止**，确认生成立即停止且保留已输出内容。

---

## 第二部分：非 VitePress 或自定义 UI 协议参考

如果你的站点使用 Docusaurus、Astro、React 等框架，或者想自己写一套 UI，可以按以下协议直接对接 `/chat` 与 `/stop`。

### 接口约定

| 端点 | 请求头 | 请求体 |
| --- | --- | --- |
| `POST /chat` | `Content-Type: application/json`<br/>`Accept: text/event-stream`<br/>`makers-conversation-id: <36位UUID>` | `{ "message": "你的问题" }` |
| `POST /stop` | `Content-Type: application/json`<br/>`makers-conversation-id: <同上UUID>` | `{ "conversation_id": "<同上UUID>" }` |

前端每次开启新对话时用 `crypto.randomUUID()` 生成一个会话 ID，并在同一对话的后续提问中复用。Makers Store 会按该 ID 持久化历史，前端**不需要**把历史消息数组拼回请求体（[Makers 会话存储](https://pages.edgeone.ai/document/agents-conversation-storage)）。

### SSE 事件类型定义

`/chat` 返回 `text/event-stream`，每个事件以空行分隔，数据行格式为 `data: <JSON>`，以 `data: [DONE]` 结束：

| `type` | 说明 | 示例载荷 |
| --- | --- | --- |
| `thinking` | Agent 当前处理阶段 | `{"type":"thinking","content":"正在分析问题"}` |
| `tool_call` | 开始调用知识库检索工具 | `{"type":"tool_call","name":"query_knowledge_base"}` |
| `tool_result` | 检索结果状态（`ok` / `empty` / `error`） | `{"type":"tool_result","name":"query_knowledge_base","status":"ok","content":"已找到 5 条文档片段"}` |
| `ai_response` | Markdown 答案文字增量（含来源链接） | `{"type":"ai_response","content":"..."}` |
| `ping` | 每 5 秒保活心跳，可忽略 | `{"type":"ping"}` |
| `usage` | 本轮 Token 统计（网关提供时返回） | `{"type":"usage","input_tokens":1200,"output_tokens":180,"total_tokens":1380}` |
| `error_message` | 服务端出错时返回的可展示提示 | `{"type":"error_message","content":"..."}` |

### 可直接复用的轻量前端客户端

不想手写 SSE 拆包与缓冲区解析，可以直接复制本仓库的 [`skills/cnb-docs-chat/assets/chat-client.mjs`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/skills/cnb-docs-chat/assets/chat-client.mjs)，它同时兼容 Makers SSE 和自有后端 JSON 两种响应：

```js
import { askDocs } from './chat-client.mjs'

const controller = new AbortController()
const conversationId = crypto.randomUUID()

const { answer } = await askDocs({
  endpoint: '/chat',
  message: '如何给文档配置 CNB 知识库？',
  conversationId,
  signal: controller.signal,
  onEvent(event) {
    if (event.type === 'tool_result') console.log('检索状态:', event.content)
    if (event.type === 'ai_response') console.log('增量文本:', event.content)
  }
})
```

---

**下一步**：把已经本地跑通的站点、Agent 与 MCP 部署到 EdgeOne Makers 线上环境，并完成端到端验收 → [A4. 部署上线与全链路验收](./deploy-verify)。
