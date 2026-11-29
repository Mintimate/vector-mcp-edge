# A1. 配置托管 Agent 与本地联调

**本节目标**：在 EdgeOne Makers 项目中启用托管 Agent（`/chat` 与 `/stop`），接通 CNB 知识库检索工具与 AI Gateway，并在本地通过 Makers 代理跑通流式问答。

**前置条件**：已完成 [2. 向量化配置与检索验证](./knowledge-base)，手头已有验证通过的 `CNB_KNOWLEDGE_BASE_URL` 和 `CNB_KNOWLEDGE_BASE_TOKEN`。

## 托管 Agent 运行原理

把站点部署到 EdgeOne Makers 后，同一个项目可以按目录约定自动注册静态站点、`agents/` 托管 Agent 与 `cloud-functions/` 云函数路由。用户提问时，Agent 运行时会自动串联会话存储、模型网关和 CNB 知识库检索：

```mermaid
sequenceDiagram
    participant Browser as 网页 AI 助手
    participant Agent as Makers Agent<br/>POST /chat
    participant Store as Makers Store
    participant LLM as AI Gateway 模型
    participant KB as CNB 知识库 API

    Browser->>Agent: message + makers-conversation-id
    Agent->>Store: openaiSession(conversationId) 读取历史
    Agent-->>Browser: SSE: thinking（正在分析问题）
    Agent->>LLM: run(agent, message, stream=true)
    LLM->>Agent: tool_call: query_knowledge_base
    Agent-->>Browser: SSE: tool_call
    Agent->>KB: GET /-/knowledge/base/query
    KB-->>Agent: 相关片段 chunk + 来源 url
    Agent-->>Browser: SSE: tool_result（已找到 N 条片段）
    Agent->>LLM: 注入检索片段作为证据
    LLM-->>Agent: 流式生成带来源链接的答案
    Agent-->>Browser: SSE: ai_response（增量文本）
    Agent-->>Browser: SSE: usage + [DONE]
```

## 第一步：准备项目文件与依赖

EdgeOne Makers 通过根目录 `edgeone.json` 识别构建配置与 Agent 框架，并根据 `agents/` 目录自动注册路由（[Makers Agent 概览](https://pages.edgeone.ai/document/agents) · [edgeone.json 配置](https://pages.edgeone.ai/document/edgeone-json)）。

请按你的起点选择操作方式：

### 场景 1：基于本模板仓库开发
本仓库已内置全部 `agents/`、依赖与 `edgeone.json`，你只需确认 `edgeone.json` 中的 `name` 已改为自己的项目名，并按需调整 `agents/chat/index.ts` 中的 `INSTRUCTIONS`（领域提示词），然后直接跳到 [配置服务端环境变量](#配置服务端环境变量)。

### 场景 2：集成到已有 VitePress（或其他文档）项目

1. **安装运行时与 CLI 依赖**（要求 Node.js `>= 24.11.0`）：

```bash
npm install openai @openai/agents zod
npm install -D edgeone
```

2. **在根目录新增或合并 `edgeone.json`**（保留你项目原有的构建命令与输出目录，追加 `agents` 字段）：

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

3. **在 `package.json` 中补充快捷脚本**：

```json
{
  "scripts": {
    "dev:makers": "PAGES_SOURCE=skills edgeone makers dev",
    "build:makers": "PAGES_SOURCE=skills edgeone makers build",
    "deploy:makers": "PAGES_SOURCE=skills edgeone makers deploy"
  }
}
```

4. **从本仓库复制以下 6 个核心服务端文件**到你项目的对应路径（可点击文件名直接查看源码）：

| 文件路径 | 注册路由 / 职责 | 是否必须 |
| --- | --- | --- |
| [`lib/cnb-knowledge.mjs`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/lib/cnb-knowledge.mjs) | 封装 CNB `GET` 查询、Bearer 鉴权、超时与取消信号透传（Agent 与 MCP 共用） | 必须 |
| [`agents/_model.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/_model.ts) | 校验环境变量，创建基于 AI Gateway 的 OpenAI 兼容模型实例 | 必须 |
| [`agents/_shared.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/_shared.ts) | 封装 SSE 响应流（含 5 秒 `ping` 心跳、`[DONE]` 结束帧与防缓冲头） | 必须 |
| [`agents/chat/_knowledge.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/chat/_knowledge.ts) | 注册 `query_knowledge_base` 工具，解析片段并回调检索状态摘要 | 必须 |
| [`agents/chat/index.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/chat/index.ts) | 注册 `POST /chat`，串联 `context.store.openaiSession()`、模型与检索工具 | 必须 |
| [`agents/stop/index.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/stop/index.ts) | 注册 `POST /stop`，校验会话 ID 并调用 `context.utils.abortActiveRun()` | 推荐 |

> 复制后记得修改 `agents/chat/index.ts` 顶部的 `INSTRUCTIONS`，把项目名称、文档范围改成你自己的项目。如果只需网页问答，可暂不复制 `cloud-functions/mcp.js`；如需开放外部客户端检索，在 [A2. 接入 MCP 端点](./makers-mcp) 中继续补齐。

## 配置服务端环境变量

Makers Agent 从运行时 `context.env` 读取凭据。为避免混淆，按来源与作用域把变量分为三类：

| 变量名 | 填写要求 | 用途与示例 |
| --- | --- | --- |
| `CNB_KNOWLEDGE_BASE_URL` | **手动必填**（本地 `.env` + 线上控制台） | `https://api.cnb.cool/<仓库slug>/-/knowledge/base/query` |
| `CNB_KNOWLEDGE_BASE_TOKEN` | **手动必填**（本地 `.env` + 线上控制台） | 具备目标仓库 `repo-code:r` 只读权限的 CNB 令牌 |
| `AI_GATEWAY_API_KEY` | **本地自填 / 线上可由 Makers 注入** | Makers AI Gateway 或任意 OpenAI 兼容网关的密钥 |
| `AI_GATEWAY_BASE_URL` | **本地自填 / 线上可由 Makers 注入** | OpenAI 兼容网关基础地址（如 `https://.../v1`） |
| `AI_GATEWAY_MODEL` | **可选** | 留空时 `agents/_model.ts` 默认使用 `@makers/deepseek-v4-flash`；使用第三方网关时需填写对应模型 ID |

::: warning 重要安全边界
上述 5 个变量**全部属于服务端机密配置**，绝对不要加上 `VITE_` 前缀，也不要把包含真实值的 `.env` 提交到 Git。如果你在 EdgeOne Makers 控制台配置环境变量，请确认 **Preview** 和 **Production** 两个作用域都具备所需变量（[Makers Models 接入文档](https://pages.edgeone.ai/document/makers-models-integration)）。
:::

## 本地联调

### 1. 准备本地 `.env`
将 `.env.example` 复制为 `.env` 并填入真实的 CNB 与模型网关配置。

### 2. 关联 Makers 项目并启动本地代理

```bash
npm ci
PAGES_SOURCE=skills npm exec -- edgeone makers link
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

::: tip 命令参数速解
- `edgeone makers link`：将当前目录关联到你在 EdgeOne Makers 控制台的项目（首次会引导登录授权）。
- `--skip-env-sync --skip-ai-gateway-sync`：强制本地调试优先使用你 `.env` 中的配置，避免被云端尚未配好的环境变量覆盖。若云端已经完整配置好变量和 AI Gateway，可去掉这两个参数直接运行 `npm run dev:makers`。
- `PAGES_SOURCE=skills`：与本仓库 `package.json` 保持一致的 CLI 运行环境声明，照常保留即可。
:::

启动后，CLI 会输出本地代理地址（默认为 `http://127.0.0.1:8088`）。**注意：联调必须访问 8088 代理端口，而不是 VitePress 裸端口（5173）**。

### 3. 用 `curl` 验证 `/chat` 流式问答与检索链路

```bash
CONVERSATION_ID=$(uuidgen)
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d '{"message":"你的文档里的一个具体问题？"}'
```

### 预期 SSE 输出示例

正常链路会依次推送以下事件（确认包含 `tool_call`、`tool_result` 的 `status: "ok"` 以及带来源链接的 `ai_response`）：

```text
data: {"type":"thinking","content":"正在分析问题"}

data: {"type":"tool_call","name":"query_knowledge_base"}

data: {"type":"tool_result","name":"query_knowledge_base","status":"ok","content":"已找到 5 条文档片段"}

data: {"type":"ai_response","content":"根据文档，配置步骤如下..."}

data: {"type":"ai_response","content":"\n\n参考来源：[知识库向量化](https://cnb.cool/...)"}

data: {"type":"usage","input_tokens":1420,"output_tokens":186,"total_tokens":1606}

data: [DONE]
```

> 若跳过 `tool_call` 直接回答、返回 `503` 或 `tool_result` 为 `error`，可对照 [故障排查](./troubleshooting) 快速定位。

---

**下一步**：
- 想同时让 Cursor / Claude / VS Code 等外部 AI 工具检索文档（推荐）→ [A2. 接入 MCP 端点（可选）](./makers-mcp)
- 只需要网页问答，跳过 MCP → [A3. 集成网页端 AI 助手](./ai-assistant)
