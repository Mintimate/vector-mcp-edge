# EdgeOne Makers：MCP + 托管 Agent

同一个 EdgeOne Makers 项目提供 VitePress、MCP Cloud Function 和网页问答。托管 Agent 在回答时通过 CNB 知识库获取相关文档。

## 方案组成

| 组件 | 职责 |
|------|------|
| VitePress | 文档站点与网页聊天 UI |
| Node Cloud Function | `/mcp` 标准 Streamable HTTP 端点，不拦截静态站点 |
| Makers Agent | `/chat` 多轮问答与 `/stop` 中止端点 |
| Makers AI Gateway | 托管模型访问，使用 `AI_GATEWAY_*` 配置 |
| Makers Store | 通过 `openaiSession(conversation_id)` 持久化会话 |
| CNB 知识库 | 文档向量化与 `query_knowledge_base` 语义检索 |

## 路由

| 路由 | 运行时 | 说明 |
|------|--------|------|
| `/chat` | Makers Agent | SSE 多轮知识库问答，请求头必须带 `makers-conversation-id` |
| `/stop` | Makers Agent | 中止运行，body 与请求头使用同一个会话 ID |
| `/mcp` | Node Cloud Function | 面向 Cursor、Claude、VS Code 等客户端的 MCP 端点 |
| `/api/v1/health` | Node Cloud Function | MCP 服务健康检查 |

## Agent 运行流程

```mermaid
sequenceDiagram
    participant UI as VitePress UI
    participant Agent as Makers Agent
    participant Store as context.store
    participant KB as CNB 知识库
    participant LLM as AI Gateway

    UI->>Agent: POST /chat + makers-conversation-id
    Agent->>Store: openaiSession(conversation_id)
    Agent->>LLM: run(agent, message, stream=true)
    LLM->>Agent: tool call query_knowledge_base
    Agent->>KB: GET /knowledge/base/query
    KB-->>Agent: document chunks
    Agent->>LLM: tool result
    LLM-->>Agent: text deltas
    Agent-->>UI: ai_response SSE
```

Agent 流每 5 秒发送 `ping`，结束时发送 `[DONE]`。模型调用和工具循环设置了最大轮数，并透传 `context.request.signal`。

## 环境变量

提交到仓库的 `.env.example` 声明：

```env
AI_GATEWAY_API_KEY=
AI_GATEWAY_BASE_URL=
AI_GATEWAY_MODEL=

CNB_KNOWLEDGE_BASE_URL=
CNB_KNOWLEDGE_BASE_TOKEN=
```

Makers 可为线上 Agent 注入网关配置，CNB URL 和 Token 需要在 Makers 项目中设置。 [环境变量与本地联调](/guide/cloud-function#配置环境变量)

## 相比旧方案

| 维度 | 旧 Go Function 一体化 | Makers 托管 Agent |
|------|------------------------|-------------------|
| 模型访问 | 自行配置 OpenAI 兼容 API | Makers AI Gateway |
| 会话历史 | 浏览器手工拼接最近消息 | `context.store.openaiSession()` |
| Tool Calling | 浏览器两轮编排 | Agent SDK Runner 托管 |
| 流式协议 | 自定义多套 SSE | 统一 Makers SSE 事件 |
| 中止运行 | 仅断开前端请求 | `/stop` + `abortActiveRun` |
| MCP | 与推理揉在同一服务 | 独立路径级 Node Function，不影响静态路由 |

## 下一步

- [搭建 Makers 与托管 Agent](/guide/cloud-function)
- [配置网页端 AI 助手](/guide/ai-assistant)
- [查看架构全景图](/features/architecture)
