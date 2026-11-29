# A2. 接入 MCP 端点（可选）

**本节目标**：在同一个 EdgeOne Makers 项目里通过路径级 **Node Cloud Function** 暴露标准 Streamable HTTP `/mcp` 端点和 `/api/v1/health` 探活接口，让 Cursor、VS Code、Claude Desktop、Cherry Studio 等外部 AI 客户端直接语义检索你的文档。

> 如果你只需要站点内的网页问答按钮，不需要外部 AI 客户端连接，可以跳过本节，直接前往 [A3. 集成网页端 AI 助手](./ai-assistant)。

## 为什么用路径级 Node Cloud Function 实现 MCP？

在 EdgeOne Makers 中，`agents/` 负责需要模型推理与多轮会话的网页问答（`/chat`），而外部 MCP 客户端自带模型，只需要一个轻量、标准的协议入口。用路径级文件路由 `cloud-functions/mcp.js` 有两个直接好处：
1. **精确映射 `/mcp`**，绝不会拦截 VitePress 静态页面和 `/chat` 路由；
2. **复用同一份 `lib/cnb-knowledge.mjs` 和 CNB 环境变量**，无需额外配置模型密钥，也不消耗你的 AI Gateway 额度。

```mermaid
flowchart LR
    IDE["Cursor / Claude /<br/>VS Code / Cherry Studio"] <-->|MCP Streamable HTTP<br/>JSON-RPC 2.0| MCP["Node Cloud Function<br/>cloud-functions/mcp.js<br/>路由：/mcp"]
    Health["探活监控"] -->|GET /api/v1/health| HFn["cloud-functions/api/v1/health.js"]
    MCP --> Shared["lib/cnb-knowledge.mjs<br/>共用 CNB 检索客户端"]
    Shared -->|GET + Bearer Token| KB[("CNB 向量知识库")]

    style IDE fill:#e3f2fd,stroke:#1976d2
    style MCP fill:#fff3e0,stroke:#f57c00
    style Shared fill:#f3e5f5,stroke:#7b1fa2
    style KB fill:#e8f5e9,stroke:#388e3c
```

## 添加 MCP 云函数文件

EdgeOne Makers 会自动扫描根目录 `cloud-functions/` 下的文件，并按相对路径注册路由：

| 仓库文件路径 | 注册路由 | 职责 |
| --- | --- | --- |
| [`cloud-functions/mcp.js`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/cloud-functions/mcp.js) | `/mcp` | 实现 MCP Streamable HTTP（协议 `2025-03-26`），支持 `GET` 服务发现与 `POST` JSON-RPC 调度 |
| [`cloud-functions/api/v1/health.js`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/cloud-functions/api/v1/health.js) | `/api/v1/health` | 返回 `{"status":"ok","message":"MCP service is running"}`，用于部署后快速探活 |
| [`lib/cnb-knowledge.mjs`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/lib/cnb-knowledge.mjs) | 内部公共模块 | 已经在 [A1](./cloud-function) 复制过，直接复用 |

- **如果你基于本模板仓库**：上述文件已就绪，按需修改 `cloud-functions/mcp.js` 顶部的 `SERVER_NAME`、`PROJECT_INFO`、`QUICKSTART` 等常量文案即可。
- **如果你集成到已有项目**：直接复制上述 2 个文件到项目根目录的 `cloud-functions/` 下即可，无需额外安装任何 npm 依赖。

### `cloud-functions/mcp.js` 核心处理结构

整个云函数只导出一个 `onRequest(context)`，支持 4 类 HTTP 方法和 5 类 JSON-RPC 方法：

| 请求方式 / JSON-RPC 方法 | 行为说明 |
| --- | --- |
| `OPTIONS /mcp` | 返回 CORS 预检头（允许跨域客户端连接） |
| `GET /mcp` | 返回服务元信息与 `availableTools` 列表，方便浏览器或 `curl` 快速自检 |
| `POST /mcp` (`initialize` / `ping`) | 完成 MCP 握手与存活探测，声明协议版本 `2025-03-26` |
| `POST /mcp` (`tools/list`) | 向 AI 客户端返回工具定义和 JSON Schema |
| `POST /mcp` (`tools/call`) | 执行 `query_knowledge_base`（调用 `lib/cnb-knowledge.mjs` 查 CNB）及静态导航工具，按 `Accept` 头返回 JSON 或 SSE |

环境变量直接复用 `CNB_KNOWLEDGE_BASE_URL` 和 `CNB_KNOWLEDGE_BASE_TOKEN`（也向后兼容旧变量名 `KNOWLEDGE_API_URL` / `CNB_TOKEN`），无需新增配置。

## 本地验证 MCP 与健康检查

确保已在本地启动 Makers 代理（`npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync`，默认 `http://127.0.0.1:8088`），依次执行 3 条命令验证：

```bash
BASE_URL='http://127.0.0.1:8088'

# 1. 健康检查
curl -fsS "$BASE_URL/api/v1/health"

# 2. 查看 MCP 服务信息与工具清单
curl -fsS "$BASE_URL/mcp"

# 3. 模拟 AI 客户端调用 query_knowledge_base 工具
curl -fsS "$BASE_URL/mcp" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"query_knowledge_base","arguments":{"query":"如何配置知识库向量化","top_k":3}}}'
```

### 预期响应示例

第 3 条工具调用在正常情况下会返回包含格式化 Markdown 片段与 `Source:` 链接的 JSON-RPC 结果（若客户端携带 `Accept: text/event-stream`，则以 `event: message\ndata: ...` 包装）：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "## 1. knowledge-base (relevance: 0.892)\n\n# 2. 向量化配置与检索验证...\nSource: https://cnb.cool/your-group/my-docs/-/blob/main/guide/knowledge-base.md"
      }
    ]
  }
}
```

## 在外部 AI 客户端中连接测试

上线（或本地联调）后，把下面配置中的地址替换成你的域名即可在主流 AI 工具中接入（本站线上 Live Demo 地址为 `https://vector-mcp-edge.mintimate.cn/mcp`）：

::: code-group

```json [Cursor (.cursor/mcp.json)]
{
  "mcpServers": {
    "my-docs-mcp": {
      "url": "https://<你的域名>/mcp",
      "transport": "streamable-http"
    }
  }
}
```

```json [VS Code (.vscode/mcp.json)]
{
  "servers": {
    "my-docs-mcp": {
      "type": "http",
      "url": "https://<你的域名>/mcp"
    }
  }
}
```

```json [Claude Desktop]
{
  "mcpServers": {
    "my-docs-mcp": {
      "url": "https://<你的域名>/mcp",
      "transport": "streamable-http"
    }
  }
}
```

```json [Cherry Studio]
{
  "mcpServers": {
    "my-docs-mcp": {
      "isActive": true,
      "name": "My Docs Knowledge",
      "type": "streamable-http",
      "description": "文档站点向量知识库检索",
      "baseUrl": "https://<你的域名>/mcp"
    }
  }
}
```

:::

在 Cherry Studio 中通过“编辑 JSON”添加的效果如下：

![在 Cherry Studio 中添加 Streamable HTTP MCP 服务](./assets/cherry-studio-add-mcp.webp)

> 后续想为外部客户端增加更多自定义工具（如查询版本、返回指定导航页），完成上线后可继续阅读 [扩展 MCP 与 Agent 工具](./extend-tools)。

---

**下一步**：把“问 AI”按钮和流式问答抽屉挂载到文档站页面中 → [A3. 集成网页端 AI 助手](./ai-assistant)。
