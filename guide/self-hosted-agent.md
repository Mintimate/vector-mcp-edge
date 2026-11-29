# 自有后端接入 CNB RAG

文档站继续使用现有托管平台，CNB 负责分块、向量化和查询索引。已有后端或 Agent 时，在现有调用流程中增加 CNB 检索。纯静态站点可以部署一个独立的 HTTP 服务，再从文档站请求它。

## 准备 CNB 和模型

先按 [知识库向量化](./knowledge-base) 验证一个已知问题能召回相关片段和来源。然后在问答服务的运行环境配置下列变量。

| 变量 | 用途 |
| --- | --- |
| `CNB_KNOWLEDGE_BASE_URL` | 查询地址，例如 `https://api.cnb.cool/your-group/my-docs/-/knowledge/base/query` |
| `CNB_KNOWLEDGE_BASE_TOKEN` | 具有目标仓库读取权限（`repo-code:r`）的令牌 |
| `AI_GATEWAY_BASE_URL` | OpenAI 兼容网关的 API 根地址，包含服务商需要的版本路径，例如 `/v1` |
| `AI_GATEWAY_API_KEY` | 模型访问密钥 |
| `AI_GATEWAY_MODEL` | 该网关支持的模型 ID |

服务端保管令牌和模型密钥。给浏览器公开的配置仅包含问答接口地址等公开信息。

## 接入已有服务

1. 接收并校验提问，识别请求能访问的知识库。
2. 以问题为查询词调用 CNB。带上 Bearer 鉴权、请求超时和返回数量限制。提取相关 `chunk` 和 `metadata.url`，并区分空结果、权限错误与上游故障。
3. 把检索片段交给现有模型或 Agent，明确片段是引用资料，模型应按已有依据回答。没有相关片段时，告诉用户目前找不到依据。
4. 从检索结果中收集来源链接。沿用已有的问答接口和认证，或者使用下面的最小 JSON 约定。 [CNB Open API](https://docs.cnb.cool/zh/ai/knowledge-base.html)

## 用 Node.js 跑一个最小示例

把仓库中 `skills/cnb-rag-backend/assets/chat-handler.mjs` 复制到服务端目录。这个模块导出 `createChatHandler(env)`，返回一个接受 Web `Request` 并返回 `Response` 的处理器。框架原生支持 Web Request 时，可以直接把处理器交给你的路由。 [问答处理器源码](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/skills/cnb-rag-backend/assets/chat-handler.mjs)

使用 Node.js 24 时，可在同目录创建以下 `server.mjs`，在回环地址跑通独立 HTTP 服务。

```js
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
}).listen(Number(endpoint.port), endpoint.hostname)
```

通过 shell 环境或服务端的环境变量注入机制提供上述配置，再运行 `node server.mjs`。从另一个终端发送一个能命中已知文档的问题。

```bash
curl -fsS http://127.0.0.1:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"如何安装这个项目？"}'
```

成功响应包含 `answer` 和 `sources`。每条来源包含 `title` 和 `url`。来源列表是本轮检索返回的文档。替换示例问题，确认回答依据里确实有预期文档，且站点访客能打开来源。随后在浏览器 [接入问答接口](./ai-assistant#自有后端-json)。

部署到服务端平台后，按平台要求挂载 HTTP 路由或监听地址。静态站点可以通过同域反向代理访问该路由。使用独立 API 域名时，由后端允许具体的站点 Origin，并沿用项目现有的访问控制。公开接口应根据访问量配置限流，私有知识库还需要校验用户权限。
