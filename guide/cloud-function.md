# EdgeOne Makers 与托管 Agent

将 VitePress、MCP Cloud Function 和网页问答 Agent 一起部署到 EdgeOne Makers。外部 AI 客户端连接 `/mcp`，网页客户端连接 `/chat`。这两条入口使用相同的 CNB 知识库。

## 项目结构

| 文件 | 职责 |
| --- | --- |
| `agents/chat/index.ts` | `POST /chat`，调用模型和检索工具并流式返回答案 |
| `agents/stop/index.ts` | `POST /stop`，中止当前会话的运行 |
| `agents/_model.ts` | 配置 OpenAI 兼容网关和模型 |
| `agents/chat/_knowledge.ts` | 定义 Agent 的检索工具与结果展示 |
| `cloud-functions/mcp.js` | MCP Streamable HTTP 协议与工具分发 |
| `cloud-functions/api/v1/health.js` | 检查 Cloud Function 可用性 |
| `lib/cnb-knowledge.mjs` | 发起带 Bearer 鉴权的 CNB 查询 |

Makers 根据 `agents/` 和 `cloud-functions/` 下的文件注册路由。`edgeone.json` 声明 `agents.framework: "openai-agents-sdk"`、Node.js 24.11.0 和 VitePress 构建产物目录。 [Makers Agent 概览](https://pages.edgeone.ai/document/agents) · [edgeone.json](https://pages.edgeone.ai/document/edgeone-json)

## 配置环境变量

| 变量 | 用途 |
| --- | --- |
| `CNB_KNOWLEDGE_BASE_URL` | `https://api.cnb.cool/<仓库 slug>/-/knowledge/base/query` |
| `CNB_KNOWLEDGE_BASE_TOKEN` | 具有目标仓库读取权限的 CNB 令牌 |
| `AI_GATEWAY_API_KEY` | Makers Models 或兼容网关密钥 |
| `AI_GATEWAY_BASE_URL` | OpenAI 兼容网关基础地址 |
| `AI_GATEWAY_MODEL` | 可选，默认 `@makers/deepseek-v4-flash` |

在 Makers 项目的环境变量中设置 CNB 的两个业务变量。已声明 Agent 框架的部署项目可以使用 Makers 自动注入的网关配置，也可以提供兼容网关。本地联调需把可用的配置写入从 `.env.example` 复制出的 `.env`。 [Makers Models 接入](https://pages.edgeone.ai/document/makers-models-integration)

## Agent 处理流程

1. 运行时从 `makers-conversation-id` 解析会话 ID，通过 `context.store.openaiSession(conversationId)` 为 SDK 提供历史。
2. Agent 按问题选择是否调用 `query_knowledge_base`。工具在每次请求中最多向 CNB 发起一次检索。匹配到的片段和来源地址作为回答依据。
3. SDK 在最多 3 轮内完成模型与工具交互。SSE 返回处理阶段、检索结果摘要和答案增量，停止或断开时将中止信号传给 SDK 和 CNB 请求。

Oh My Rime 用 Go 云函数转发文档站请求到一个独立的 Agent 项目。本项目的文档站直接调用同一 Makers 项目中的 Agent。 [网页端助手调用](./ai-assistant)

## 本地联调

EdgeOne CLI 1.7.7 要求 Agent 项目在本地联调前关联到 Makers 项目。先安装依赖，再通过 CLI 的关联流程选择对应的项目。手动配置 `.env` 时，以下启动参数会保留本地配置。

```bash
npm ci
PAGES_SOURCE=skills npm exec -- edgeone makers link
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

打开 Makers 代理输出的站点地址，默认端口为 8088。可先验证 Cloud Function，再验证 Agent：

```bash
curl -fsS http://127.0.0.1:8088/api/v1/health
curl -fsS http://127.0.0.1:8088/mcp
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $(uuidgen)" \
  -d '{"message":"MCP 端点如何接入？"}'
```

下一步是 [部署与验证](./deploy-verify)。
