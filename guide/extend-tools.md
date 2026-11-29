# 扩展 MCP 与 Agent 工具

**本节目标**：按需为外部客户端（`/mcp`）或网页助手（`/chat`）增加新的业务工具，例如返回发版公告、查版本号、提供指定专题导航链接或调用内部只读 API。

## 两个入口的工具如何分工？

注意：**外部 MCP 工具和网页 Agent 工具是分开注册的**，互不影响，你可以只给其中一方添加，也可以两端同步扩展。

```mermaid
flowchart LR
    Shared["共享业务逻辑<br/>例如 lib/cnb-knowledge.mjs"]

    subgraph MCP ["外部客户端入口：POST /mcp"]
        MFile["cloud-functions/mcp.js"]
        MReg["1. tools 数组声明 JSON Schema<br/>2. callTool() 中分发实现"]
        MFile --> MReg
    end

    subgraph Agent ["网页助手入口：POST /chat"]
        AFile["agents/chat/index.ts<br/>agents/chat/_knowledge.ts"]
        AReg["1. 用 tool() + zod 定义工具<br/>2. 注册到 Agent({ tools }) 并映射 SSE"]
        AFile --> AReg
    end

    MReg --> Shared
    AReg --> Shared

    style Shared fill:#f3e5f5,stroke:#7b1fa2
    style MCP fill:#fff3e0,stroke:#f57c00
    style Agent fill:#e8f5e9,stroke:#388e3c
```

## 一、为 MCP 端点（`/mcp`）添加工具

外部 AI 客户端（Cursor、Claude、VS Code 等）通过 `tools/list` 发现工具，再通过 `tools/call` 调用。所有定义集中在 [`cloud-functions/mcp.js`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/cloud-functions/mcp.js)。

### 1. 在 `tools` 数组中声明工具元信息

写清动词语义的 `name`、面向模型阅读的英文 `description` 与参数约束 `inputSchema`：

```js
{
  name: 'get_deployment_docs',
  description: 'Get the EdgeOne Makers deployment and troubleshooting guide links.',
  inputSchema: {
    type: 'object',
    properties: {}
  }
}
```

### 2. 在 `callTool()` 中增加分发逻辑

复用文件内的 `rpcOK` 和 `textContent` 工具函数，返回清晰易读的 Markdown：

```js
if (name === 'get_deployment_docs') {
  return rpcOK(id, textContent(
    '- [部署上线与全链路验收](https://vector-mcp-edge.mintimate.cn/guide/deploy-verify)\n' +
    '- [故障排查](https://vector-mcp-edge.mintimate.cn/guide/troubleshooting)'
  ))
}
```

### 3. 本地验证新工具

启动 Makers 本地代理（`npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync`）后，先后验证工具发现与工具调用：

```bash
# 1. 验证 tools/list 中已出现 get_deployment_docs
curl -fsS http://127.0.0.1:8088/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 2. 验证 tools/call 正常返回 Markdown 内容
curl -fsS http://127.0.0.1:8088/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_deployment_docs","arguments":{}}}'
```

## 二、为网页托管 Agent（`/chat`）添加工具

网页端 Agent 使用 OpenAI Agents SDK 的 `tool()` 配合 `zod` 校验参数，可以参考 [`agents/chat/_knowledge.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/chat/_knowledge.ts) 的写法：

1. **定义工具模块**：用 `tool({ name, description, parameters: z.object(...), async execute(args) { ... } })` 封装只读逻辑，注意传入 `signal` 支持请求中止并设置超时。
2. **注册到 `Agent`**：在 [`agents/chat/index.ts`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/chat/index.ts) 的 `new Agent({ tools: [...] })` 中加入新工具，同时在 `INSTRUCTIONS` 中补充何时该调用它的规则。
3. **检查轮数与 SSE 事件映射**：
   - `agents/chat/index.ts` 默认限制 `MAX_AGENT_TURNS = 3`；如果单个问题可能连续调用多个工具，需适当调大该值。
   - 在流循环中按 `event.item` 区分工具名称并推送对应的 `tool_call` / `tool_result` 摘要，以便前端 UI 正确展示工具名和状态。

更多 SDK 工具用法可参考 [OpenAI Agents SDK Tools 文档](https://openai.github.io/openai-agents-js/guides/tools/)。

::: tip 工具设计建议
- 优先把复杂逻辑沉淀到 `lib/` 下的纯函数，让 `cloud-functions/mcp.js` 和 `agents/chat/` 共用，避免维护两份代码。
- 面向公开文档访客的工具尽量保持**只读、幂等、有超时上限**，避免模型被提示词注入后触发写操作。
:::
