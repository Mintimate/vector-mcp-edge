# 部署与验证

## 配置 Makers 项目

在 Makers 创建或关联项目。确认使用仓库根目录的 `edgeone.json`，并在 Makers 项目环境中填写 `CNB_KNOWLEDGE_BASE_URL` 与 `CNB_KNOWLEDGE_BASE_TOKEN`。国内或国际站点应使用对应工作空间的项目和部署令牌。 [Makers 与托管 Agent 配置](./cloud-function)

### 通过 CNB 自动部署

在 `.cnb/pipeline/deploy-edgeone.yml` 中，将 `imports` 替换为自己的 CNB 密钥仓库配置，提供 Makers 部署令牌 `EO_SECRET`，并将部署命令的 `-n` 参数换成自己的项目名。根目录的流水线还引用了项目作者的 GitHub 镜像同步配置，复用教程时可移除该引用或换成自己的镜像。

推送到 `main` 后，CNB 会运行向量化和部署任务。首次发布时先确认两项任务都成功，再查询文档。 [CNB 密钥仓库](https://docs.cnb.cool/zh/repo/secret.html)

### 手动部署

在已关联的 Makers 项目目录运行：

```bash
npm ci
npm run deploy:makers -- --platform skill-unknown
```

在 Makers CLI 输出中确认部署域名，再执行以下检查。 [Makers Agent 快速开始](https://pages.edgeone.ai/document/agents-quick-start)

## 验证 Cloud Function 和 MCP

```bash
SITE='https://<你的域名>'
curl -fsS "$SITE/api/v1/health"
curl -fsS "$SITE/mcp"
curl -fsS "$SITE/mcp" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"query_knowledge_base","arguments":{"query":"如何快速开始","top_k":3}}}'
```

`GET /mcp` 会返回服务和工具信息，工具调用应返回相关文档片段。也可以在支持 Streamable HTTP 的 MCP 客户端连接 `$SITE/mcp`。 [本站 MCP 配置](../features/mcp-endpoint)

## 验证网页 Agent

打开站点并点击 **问 AI**，或在终端运行：

```bash
CONVERSATION_ID=$(uuidgen)
curl -N "$SITE/chat" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d '{"message":"这个项目的 MCP 如何部署？"}'
```

查找 `tool_call`、`tool_result`、`ai_response` 和最终的 `[DONE]`。在第二次请求中沿用同一个 ID，可验证回答是否继承前文。请求还在生成时，在另一终端发出停止请求：

```bash
curl -fsS "$SITE/stop" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d "{\"conversation_id\":\"$CONVERSATION_ID\"}"
```

[网页端调用协议](./ai-assistant) · [故障排查](./troubleshooting)
