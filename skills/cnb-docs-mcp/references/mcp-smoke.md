# 验证 MCP 文档检索

## 首选实际客户端

连接目标客户端或使用兼容的 [MCP Inspector](https://github.com/modelcontextprotocol/inspector)。选择远程 Streamable HTTP 或本地 stdio，使用 MCP 服务自己的认证配置。执行以下检查：

1. 在工具列表确认 `query_knowledge_base` 的名称、文本输入和可选数量参数。
2. 使用已知标题调用工具，核对结果片段和对应该文档的链接。服务可能通过 JSON 或 SSE 返回 JSON-RPC 消息，验收关注完整的工具结果和错误标记。
3. 检查空结果和无效输入。无效输入应报清晰的参数错误，上游调用失败不应被伪装成查询成功。

## 核对当前协议

- 较新的每请求元数据协议（例如 2026-07-28）由 SDK 按版本发送 HTTP 头和 JSON-RPC 元数据，工具调用无需先发旧式 `initialize`。 [版本兼容规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning) · [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
- 握手式 Streamable HTTP（例如 2025-03-26 或 2025-06-18）使用 `initialize`，匹配协商出的协议版本，再发 `notifications/initialized`。如果服务端签发 `Mcp-Session-Id`，后续调用要携带它。 [握手式生命周期](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle) · [握手式传输](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)
- 普通 `GET /mcp` 在不同实现中可返回服务信息、SSE 或 `405`。判断工具可用性时用 `tools/list` 和 `tools/call`。

## 手工验证无会话的握手式端点

以下用本项目示例的 `2025-03-26` 修订版。先将 `MCP_URL` 设置为已准备好的端点。受保护端点请用客户端的授权配置，或在可信终端单独加入服务的授权头。

```bash
mcp_post() {
  curl --silent --show-error --fail --no-buffer --max-time 20 \
    --header 'Content-Type: application/json' \
    --header 'Accept: application/json, text/event-stream' \
    "$@" "${MCP_URL:?}"
}

mcp_post --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"cnb-smoke","version":"1.0.0"}}}'
```

确认 `result.protocolVersion` 与下面的请求头相同。如果协商到不同版本，先确认客户端兼容并使用协商出的版本。服务端开启会话时改用实际客户端，或从初始化响应取得会话 ID 再发送后续请求。

```bash
mcp_post --header 'MCP-Protocol-Version: 2025-03-26' \
  --data '{"jsonrpc":"2.0","method":"notifications/initialized"}'
mcp_post --header 'MCP-Protocol-Version: 2025-03-26' \
  --data '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
mcp_post --header 'MCP-Protocol-Version: 2025-03-26' \
  --data '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"query_knowledge_base","arguments":{"query":"替换为一个已知文档标题","top_k":3}}}'
```
