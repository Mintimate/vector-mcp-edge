# 在线体验：本站 MCP 端点 <Badge type="tip" text="Live Demo" />

本项目不仅是一份教程，**它本身就是一个可直接调用的线上 MCP Server**。本站通过 EdgeOne Makers 路径级 Node Cloud Function 暴露标准 Streamable HTTP `/mcp` 端点，同时由 Makers 托管 Agent 提供网页问答，两条入口共享同一份 CNB 文档向量知识库。

> 💡 这是 [Makers 托管方案](./solution-go-function) 的外部协议入口。你可以先用下方调试台在浏览器里直接发真实请求，再把配置复制到 Cursor、VS Code、Claude 或 Cherry Studio 中使用。

## 在线调试（浏览器直连）

<McpPlayground />

## 端点与工具一览

| 项目 | 说明 |
| --- | --- |
| **服务地址** | `https://vector-mcp-edge.mintimate.cn/mcp` |
| **健康检查** | `https://vector-mcp-edge.mintimate.cn/api/v1/health` |
| **传输协议** | Streamable HTTP（兼容 JSON 与 SSE 双响应） |
| **协议版本** | `2025-03-26` |

| 工具名 | 参数 | 说明 |
| --- | --- | --- |
| `query_knowledge_base` | `query`（必填）、`keyword`、`top_k`（1~10，默认 5） | 对本站文档执行 CNB 语义向量检索，返回 Markdown 片段、相关度分数与来源链接 |
| `get_project_info` | 无 | 获取项目概览（当前架构、定位与仓库地址） |
| `get_quickstart` | 无 | 获取当前 Makers 快速开始步骤指南 |
| `get_solutions` | 无 | 查看现行 Makers 混合架构与历史方案的对比摘要 |

## 接入你的 AI 客户端

复制对应客户端的配置即可立即接入本站知识库：

::: code-group

```json [Cursor (.cursor/mcp.json)]
{
  "mcpServers": {
    "vector-mcp-edge-docs": {
      "url": "https://vector-mcp-edge.mintimate.cn/mcp",
      "transport": "streamable-http"
    }
  }
}
```

```json [VS Code (.vscode/mcp.json)]
{
  "servers": {
    "vector-mcp-edge-docs": {
      "type": "http",
      "url": "https://vector-mcp-edge.mintimate.cn/mcp"
    }
  }
}
```

```bash [Claude Code CLI]
claude mcp add --transport http vector-mcp-edge-docs https://vector-mcp-edge.mintimate.cn/mcp
```

```json [Claude Desktop]
{
  "mcpServers": {
    "vector-mcp-edge-docs": {
      "url": "https://vector-mcp-edge.mintimate.cn/mcp",
      "transport": "streamable-http"
    }
  }
}
```

```json [Windsurf]
{
  "mcpServers": {
    "vector-mcp-edge-docs": {
      "serverUrl": "https://vector-mcp-edge.mintimate.cn/mcp",
      "transport": "streamable-http"
    }
  }
}
```

```json [Cherry Studio]
{
  "mcpServers": {
    "vector-mcp-edge-docs": {
      "isActive": true,
      "name": "VitePress MCP Docs",
      "type": "streamable-http",
      "description": "VitePress MCP 智能检索教程知识库",
      "baseUrl": "https://vector-mcp-edge.mintimate.cn/mcp"
    }
  }
}
```

:::

::: warning Cherry Studio 字段差异
Cherry Studio 的配置格式与其他客户端不同：地址字段为 `baseUrl`（而非 `url`），传输类型为 `type`（而非 `transport`），且 `name` 与 `type` 为必填项。
:::

![在 Cherry Studio 中添加本站 MCP 服务](../guide/assets/cherry-studio-add-mcp.webp)

## 试试在 AI 工具里问这些问题

接入客户端后直接用自然语言提问，模型会自动决定调用哪个工具：

- *“CNB 知识库怎么配置向量化，有哪些常用参数？”* → 调用 `query_knowledge_base`
- *“如何通过 Git Tag 自动把项目部署到 EdgeOne Makers？”* → 调用 `query_knowledge_base`
- *“这个项目用了什么技术栈和架构？”* → 调用 `get_project_info`
- *“本地跑通这个项目需要几步？”* → 调用 `get_quickstart`
- *“现在的 Makers 方案和旧版 Go RAG 有什么区别？”* → 调用 `get_solutions`

## 终端 `curl` 验证示例

```bash
# 1. 探活检查
curl -fsS https://vector-mcp-edge.mintimate.cn/api/v1/health

# 2. 查看服务发现信息与可用工具（GET）
curl -fsS https://vector-mcp-edge.mintimate.cn/mcp

# 3. 初始化握手（POST JSON-RPC）
curl -fsS -X POST https://vector-mcp-edge.mintimate.cn/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}'

# 4. 调用 query_knowledge_base 搜索文档
curl -fsS -X POST https://vector-mcp-edge.mintimate.cn/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"query_knowledge_base","arguments":{"query":"如何部署到 EdgeOne Makers","top_k":3}}}'
```

第 4 条调用的典型返回如下（每条结果附带相关性分数与 `Source:` 原文链接）：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "## 1. deploy-verify (relevance: 0.884)\n\n# Makers 部署与验证...\nSource: https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/guide/deploy-verify.md"
      }
    ]
  }
}
```

## 技术实现

本 MCP 端点部署在同一个 EdgeOne Makers 项目中，由 `cloud-functions/mcp.js` 精确映射 `/mcp` 路由，与 `agents/chat/` 共用 `lib/cnb-knowledge.mjs` 检索模块：

```mermaid
flowchart LR
    A["AI 客户端 /<br/>在线调试台"] <-->|MCP Streamable HTTP<br/>JSON-RPC 2.0| B["Node Cloud Function<br/>cloud-functions/mcp.js<br/>/mcp"]
    B -->|GET 语义检索 API| C[("CNB 知识库<br/>向量索引")]
    D["教程仓库 Markdown"] -->|push 自动向量化| C

    style A fill:#e3f2fd,stroke:#1976d2
    style B fill:#fff3e0,stroke:#f57c00
    style C fill:#e8f5e9,stroke:#388e3c
    style D fill:#f3e5f5,stroke:#7b1fa2
```

> 想为自己的文档站搭建同款 MCP 端点和网页 AI 助手？前往 [搭建教程](/guide/) 开始动手，或直接阅读 [EdgeOne Makers 与托管 Agent](/guide/cloud-function) 与 [部署与验证](/guide/deploy-verify)。
