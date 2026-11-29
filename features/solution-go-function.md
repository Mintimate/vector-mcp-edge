# EdgeOne Makers：MCP + 托管 Agent

同一个 EdgeOne Makers 项目同时托管 VitePress 文档站、`/mcp` Node Cloud Function 和 `/chat` 网页问答 Agent。托管 Agent 在回答问题时通过 CNB 知识库检索相关文档片段并返回来源链接。

> 想先亲眼看运行效果？前往 [上手体验（网页问答 Demo）](./) 或 [MCP 在线调试台](./mcp-endpoint)。

## 方案组成

| 组件 | 职责 |
| --- | --- |
| VitePress | 文档站点与网页端「问 AI」抽屉 UI |
| Node Cloud Function | `/mcp` 标准 Streamable HTTP 端点与 `/api/v1/health` 探活，不拦截静态路由 |
| Makers Agent | `/chat` 多轮流式问答与 `/stop` 实时中止端点 |
| Makers AI Gateway | 托管模型访问，统一通过 `AI_GATEWAY_*` 配置 |
| Makers Store | 通过 `context.store.openaiSession(conversationId)` 持久化多轮会话 |
| CNB 知识库 | 文档自动分块向量化与 `query_knowledge_base` 语义检索 |

## 路由规划

| 路由 | 运行时 | 说明 |
| --- | --- | --- |
| `/chat` | Makers Agent | SSE 多轮知识库问答，请求头须携带 `makers-conversation-id` |
| `/stop` | Makers Agent | 中止当前运行，请求体 `conversation_id` 需与请求头一致 |
| `/mcp` | Node Cloud Function | 面向 Cursor、Claude、VS Code、Cherry Studio 等客户端的 MCP 端点 |
| `/api/v1/health` | Node Cloud Function | 云函数健康检查，返回 `{"status":"ok",...}` |

## Agent 运行流程

```mermaid
sequenceDiagram
    participant UI as VitePress 问 AI
    participant Agent as Makers Agent
    participant Store as context.store
    participant KB as CNB 知识库
    participant LLM as AI Gateway

    UI->>Agent: POST /chat + makers-conversation-id
    Agent->>Store: openaiSession(conversationId)
    Agent->>LLM: run(agent, message, stream=true)
    LLM->>Agent: tool_call query_knowledge_base
    Agent->>KB: GET /-/knowledge/base/query
    KB-->>Agent: 文档片段 chunk + metadata.url
    Agent->>LLM: 注入检索片段作为证据
    LLM-->>Agent: 流式生成带来源的回答
    Agent-->>UI: ai_response SSE + usage + [DONE]
```

Agent 流每 5 秒发送 `ping` 心跳，结束时发送 `[DONE]`；单轮工具调用限制最大轮数并透传 `context.request.signal`，支持用户随时点击停止。

## 环境变量清单

仓库根目录的 `.env.example` 声明了 5 个服务端变量（外加 1 个可选前端展示变量）：

```dotenv
AI_GATEWAY_API_KEY=
AI_GATEWAY_BASE_URL=
AI_GATEWAY_MODEL=

CNB_KNOWLEDGE_BASE_URL=
CNB_KNOWLEDGE_BASE_TOKEN=

# 可选：自定义网页问答欢迎语（公开变量）
VITE_AI_WELCOME_MESSAGE=
```

Makers 可为线上 Agent 注入 AI Gateway 凭据，CNB 查询地址和只读令牌需要在 Makers 项目的 Preview 与 Production 环境中配置。详细步骤见 [配置服务端环境变量与本地联调](/guide/cloud-function#配置服务端环境变量)。

## 相比旧方案的改进

| 维度 | 旧 Go Function 一体化 | Makers 托管 Agent + Node Function |
| --- | --- | --- |
| 模型访问 | 自行配置第三方 OpenAI 兼容 API | Makers AI Gateway 统一托管 |
| 会话历史 | 浏览器手工拼接最近 N 轮消息 | `context.store.openaiSession()` 服务端持久化 |
| Tool Calling | 浏览器两轮手工编排 | OpenAI Agents SDK Runner 自动编排 |
| 流式协议 | 自定义多套 SSE | 统一 Makers SSE 事件流（含心跳与用量统计） |
| 中止运行 | 仅断开前端连接 | `/stop` + `abortActiveRun` 真正中止服务端推理 |
| MCP 入口 | 与推理揉在同一路由 | 独立路径级 `cloud-functions/mcp.js`，不拦截静态页面 |

## 下一步

- [立即在线体验网页问答与 MCP 调试台](./)
- [配置 Makers 托管 Agent 与本地联调](/guide/cloud-function)
- [配置网页端 AI 助手](/guide/ai-assistant)
- [查看架构全景图](./architecture)
