# 扩展更多 MCP 工具

外部 AI 客户端通过 `/mcp` 发现并执行工具。要扩展这个入口，修改 `cloud-functions/mcp.js` 的工具定义和分发逻辑。网页助手的工具在 `agents/chat/` 单独注册。

## 为 MCP 添加工具

先在 `tools` 数组里声明名称、用途与 JSON Schema。例如添加一个无需参数的文档导航工具：

```js
{
  name: 'get_deployment_docs',
  description: 'Get the deployment and troubleshooting guide links.',
  inputSchema: { type: 'object', properties: {} }
}
```

在 `callTool` 中添加对应的实现，沿用现有响应工具：

```js
if (name === 'get_deployment_docs') {
  return rpcOK(id, textContent(
    '[部署与验证](https://vector-mcp-edge.mintimate.cn/guide/deploy-verify)'
  ))
}
```

启动 Makers 本地代理后，通过 `tools/list` 检查定义，再用 `tools/call` 调用。 [本站 MCP 端点](../features/mcp-endpoint) · [部署验证命令](./deploy-verify)

## 为网页 Agent 添加工具

用 OpenAI Agents SDK 的 `tool()` 定义名称、参数和 `execute`，并在 `agents/chat/index.ts` 的 `Agent` 配置中注册。检索工具的实现位于 `agents/chat/_knowledge.ts`，可以参考它如何把上游查询与 SSE 中显示的结果摘要关联。新增工具时也要更新事件映射，使前端可以显示正确的工具名称与状态。 [OpenAI Agents SDK 工具文档](https://openai.github.io/openai-agents-js/guides/tools/)
