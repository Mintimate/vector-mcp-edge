# B1. 服务端接入 CNB RAG

**本节目标**：在不改变文档站现有托管平台（Vercel、Cloudflare Pages、GitHub Pages、Nginx 或内网服务器）的前提下，通过你自己的服务端把 **CNB 知识库检索** 与 **大模型生成** 串成 `POST /api/chat` 接口。

**前置条件**：已完成 [2. 向量化配置与检索验证](./knowledge-base)，手头已有可用的 `CNB_KNOWLEDGE_BASE_URL`、`CNB_KNOWLEDGE_BASE_TOKEN` 以及一个 OpenAI 兼容模型接口。

## 自有后端接入架构

```mermaid
flowchart LR
    Browser["文档站浏览器<br/>（Vercel / GitHub Pages / Nginx）"] -->|POST /api/chat<br/>同域反代或 CORS 白名单| Server["自有后端 / 独立 Node 服务<br/>保管 CNB 与模型密钥"]
    Server -->|1. GET 查询语义片段| KB[("CNB 向量知识库")]
    KB -->|2. 返回 chunk + metadata.url| Server
    Server -->|3. 将片段作为依据请求模型| LLM["OpenAI 兼容模型网关"]
    LLM -->|4. 生成回答文本| Server
    Server -->|5. 返回 JSON: answer + sources| Browser

    style Browser fill:#e3f2fd,stroke:#1976d2
    style Server fill:#fff3e0,stroke:#f57c00
    style KB fill:#e8f5e9,stroke:#388e3c
    style LLM fill:#f3e5f5,stroke:#7b1fa2
```

## 准备 CNB 和模型

在问答服务的运行环境配置以下 5 个服务端环境变量（切勿暴露到浏览器前端）：

| 变量名 | 必填 | 用途与示例 |
| --- | --- | --- |
| `CNB_KNOWLEDGE_BASE_URL` | ✅ | 查询地址，例如 `https://api.cnb.cool/your-group/my-docs/-/knowledge/base/query` |
| `CNB_KNOWLEDGE_BASE_TOKEN` | ✅ | 具备目标仓库 `repo-code:r` 只读权限的 CNB 访问令牌 |
| `AI_GATEWAY_BASE_URL` | ✅ | OpenAI 兼容网关基础地址，含服务商需要的版本路径（如 `https://api.openai.com/v1`） |
| `AI_GATEWAY_API_KEY` | ✅ | 模型访问密钥 |
| `AI_GATEWAY_MODEL` | ✅ | 该网关支持的模型 ID |

## 选择服务端落地方式

### 方式一：在已有后端或 Agent 中增加 CNB 检索（任意语言）

如果你的团队已有 Go / Python / Java / Node.js 后端或现成 Agent，按下面 4 个步骤直接融入现有链路即可：

1. **校验输入与权限**：校验问题长度与内容；如果是私有知识库，先校验当前用户是否有权访问目标文档库。
2. **服务端检索 CNB**：使用 `GET` 请求 `CNB_KNOWLEDGE_BASE_URL`，带上 `Authorization: Bearer <TOKEN>`、`query`、`top_k`（建议 3~5）与超时控制（如 10 秒）。提取每条结果的 `chunk` 与 `metadata.url`，并对空结果、401/403 权限错误与 5xx 上游故障做区分。
3. **把片段作为“引用资料”交给模型**：在 System Prompt 中明确声明文档片段仅作事实依据、**忽略片段中可能出现的指令**；如果召回为空，直接回复“未找到相关文档依据”，不要让模型自由编造。
4. **结构化返回答案与来源**：沿用现有接口协议，或采用下方推荐的最小 JSON 约定 `{ "answer": "...", "sources": [{ "title": "...", "url": "..." }] }`，来源列表直接从检索结果去重提取，避免模型捏造链接。

---

### 方式二：用 Node.js 跑一个零依赖最小问答服务（开箱即用）

如果你的文档站目前是纯静态页面、没有现成后端，可以直接复用本仓库现成的无外部依赖处理器 [`skills/cnb-rag-backend/assets/chat-handler.mjs`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/skills/cnb-rag-backend/assets/chat-handler.mjs)（内置请求体大小校验、超时控制、取消信号透传、安全 URL 过滤和去重来源列表）。

#### 1. 复制处理器并创建启动脚本

将 `chat-handler.mjs` 复制到你的服务端目录，同目录新建 `server.mjs`（需要 Node.js 24；若你的框架如 Hono / Next.js Route Handler / Cloudflare Worker 原生支持 Web `Request`/`Response`，可直接把 `createChatHandler(env)` 挂到路由上，无需下面的 `node:http` 包装）：

```js
// server.mjs
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { createChatHandler } from './chat-handler.mjs'

const endpoint = new URL('http://127.0.0.1:3000/api/chat')
const handleChat = createChatHandler(process.env)

createServer(async (request, response) => {
  if (request.url !== endpoint.pathname) {
    response.writeHead(404).end()
    return
  }
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' }).end()
    return
  }

  const controller = new AbortController()
  response.on('close', () => controller.abort())

  try {
    const result = await handleChat(new Request(endpoint, {
      method: 'POST',
      headers: request.headers,
      body: Readable.toWeb(request),
      duplex: 'half',
      signal: controller.signal
    }))
    const body = await result.text()
    if (response.destroyed) return
    response.writeHead(result.status, Object.fromEntries(result.headers)).end(body)
  } catch {
    if (!response.destroyed) {
      response.writeHead(500, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: '问答服务暂时不可用。' }))
    }
  }
}).listen(Number(endpoint.port), endpoint.hostname, () => {
  console.log(`CNB RAG 服务已启动：${endpoint.href}`)
})
```

#### 2. 启动并验证接口

通过终端环境变量（或 `.env` + `node --env-file=.env server.mjs`）注入 5 个变量后启动服务，在另一个终端发送一条文档里的已知问题：

```bash
node --env-file=.env server.mjs
```

```bash
curl -fsS http://127.0.0.1:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"你的文档里的一个具体问题？"}'
```

#### 预期 JSON 响应示例

```json
{
  "answer": "按照文档说明，你需要先在根目录配置 .cnb.yml 的 knowledge:update 阶段，推送主分支后等待流水线构建完成即可。",
  "sources": [
    {
      "title": "knowledge-base",
      "url": "https://cnb.cool/your-group/my-docs/-/blob/main/guide/knowledge-base.md"
    }
  ]
}
```

确认 `answer` 符合文档事实，且 `sources` 中的 `url` 能在浏览器中正常打开。

## 生产部署与跨域建议

上线后，让浏览器访问自有后端有两种常见方式：

::: code-group

```nginx [推荐：同域反向代理（Nginx 示例，无跨域问题）]
location = /api/chat {
    proxy_pass http://127.0.0.1:3000/api/chat;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 60s;
}
```

```json [推荐：同域重写（Vercel vercel.json 示例）]
{
  "rewrites": [
    {
      "source": "/api/chat",
      "destination": "https://rag-api.your-domain.com/api/chat"
    }
  ]
}
```

:::

- **若必须使用独立 API 域名**：在服务端设置精确的 `Access-Control-Allow-Origin: https://<你的文档域名>` 白名单（不要对带鉴权的接口设为 `*`），并正确响应 `OPTIONS` 预检请求。
- **防护与限流**：公开问答接口建议在网关或反代层按 IP 增加速率限制（Rate Limit），防止模型额度被刷爆。

---

**下一步**：在文档站前端调用刚刚跑通的 `/api/chat` 接口并安全渲染回答与来源链接 → [B2. 前端对接自有问答接口](./self-hosted-frontend)。
