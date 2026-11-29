# EdgeOne Makers 与托管 Agent

先完成 [知识库向量化](./knowledge-base)，确认 CNB 能召回已知文档。站点部署到 EdgeOne Makers 时，可以把网页问答 Agent 放在同一个项目，通过同域的 `/chat` 请求它。需要让外部客户端直接检索时，也可追加 `/mcp` Cloud Function。

## 配置项目入口

Makers 根据 `agents/` 和 `cloud-functions/` 下的文件注册路由。在已有项目中保留站点的构建命令、输出目录和原有 Agent 框架。下面示例适用于本站的 VitePress 和 OpenAI Agents SDK。 [Makers Agent 概览](https://pages.edgeone.ai/document/agents) · [edgeone.json 配置](https://pages.edgeone.ai/document/edgeone-json)

```json
{
  "name": "my-docs",
  "devCommand": "npm run dev --",
  "buildCommand": "npm run build",
  "installCommand": "npm ci",
  "outputDirectory": ".vitepress/dist",
  "nodeVersion": "24.11.0",
  "agents": {
    "framework": "openai-agents-sdk",
    "externalNodeModules": ["openai", "@openai/agents"]
  }
}
```

| 本仓库文件 | 职责 |
| --- | --- |
| `agents/chat/index.ts` | `POST /chat`，调用模型和检索工具并流式返回答案 |
| `agents/chat/_knowledge.ts` | CNB 检索工具和工具结果摘要 |
| `agents/stop/index.ts` | `POST /stop`，中止当前会话的执行 |
| `agents/_model.ts` | 配置 OpenAI 兼容网关和模型 |
| `lib/cnb-knowledge.mjs` | Agent 与 MCP 共用的 CNB 查询逻辑 |
| `cloud-functions/mcp.js` | 可选的 MCP Streamable HTTP 接入 |

## 配置服务端环境变量

| 变量 | 用途 |
| --- | --- |
| `CNB_KNOWLEDGE_BASE_URL` | `https://api.cnb.cool/<仓库 slug>/-/knowledge/base/query` |
| `CNB_KNOWLEDGE_BASE_TOKEN` | 具有目标仓库读取权限的 CNB 令牌 |
| `AI_GATEWAY_API_KEY` | Makers Models 或 OpenAI 兼容网关密钥 |
| `AI_GATEWAY_BASE_URL` | OpenAI 兼容网关基础地址 |
| `AI_GATEWAY_MODEL` | 可选，本站默认使用 `@makers/deepseek-v4-flash` |

Makers Agent 通过运行时环境读取变量。先核对准备部署的环境是否已有网关配置和 CNB 凭据。Makers 可以为已声明 Agent 框架的项目配置网关变量，也可以按模型提供商设置兼容网关。将凭据放在服务端的目标环境，预览测试时确认 Preview 环境也具备所需变量。 [Makers Models 接入](https://pages.edgeone.ai/document/makers-models-integration)

## 网页问答流程

1. 网页将新问题发送到 `/chat`，用 `makers-conversation-id` 标识会话。本站通过 `context.store.openaiSession(conversationId)` 为 SDK 提供历史。
2. 涉及文档的问题需要 CNB 检索。本站的 Agent 按问题选择调用 `query_knowledge_base`，给模型提供匹配片段和来源。
3. 网页按 SSE 事件显示处理阶段、检索结果摘要和答案，完成时收到 `[DONE]`。停止请求传入同一会话 ID。 [网页端调用协议](./ai-assistant)

## 本地联调

把项目关联到自己的 Makers 项目。手动配置时，将 `.env.example` 复制为 `.env` 并填入服务端凭据，启动代理时保留本地设置。

```bash
npm ci
PAGES_SOURCE=skills npm exec -- edgeone makers link
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

用 CLI 输出的代理地址访问站点，默认端口为 8088。点 **问 AI**，用一条能够召回已知文档的问题检查询问过程和来源。

```bash
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $(uuidgen)" \
  -d '{"message":"MCP 端点如何接入？"}'
```

本地通过后，继续 [Makers 部署与验证](./deploy-verify)。
