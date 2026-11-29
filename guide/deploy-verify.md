# Makers 部署与验证

这是 [Makers 托管 Agent](./cloud-function) 路线的发布步骤。自有后端部署后可按 [问答 API 示例](./self-hosted-agent#用-node-js-跑一个最小示例) 验证自己的端点。

## 配置 Makers 项目

在 Makers 创建或关联项目。确认使用仓库根目录的 `edgeone.json`，并在 Makers 项目环境中填写 `CNB_KNOWLEDGE_BASE_URL` 与 `CNB_KNOWLEDGE_BASE_TOKEN`。国内或国际站点应使用对应工作空间的项目和部署令牌。 [Makers 与托管 Agent 配置](./cloud-function)

### 通过 CNB 自动部署

在 `.cnb/pipeline/deploy-edgeone.yml` 中，将 `imports` 替换为自己的 CNB 密钥仓库配置，提供 Makers 部署令牌 `EO_SECRET`，并将部署命令的 `-n` 参数换成自己的项目名。根目录的流水线还引用了项目作者的 GitHub 镜像同步配置，复用教程时可移除该引用或换成自己的镜像。

推送到 `main` 会更新 CNB 知识库。确认向量化成功后，从远端 `main` 的最新提交创建标签并推送。标签指向的提交须包含部署流水线配置。将示例中的 `v1.0.0` 换成尚未使用的版本标签。 [CNB 触发规则](https://docs.cnb.cool/zh/build/trigger-rule.html#tag-shi-jian)

```bash
git fetch origin main
git tag v1.0.0 origin/main
git push origin refs/tags/v1.0.0
```

如果密钥文件设置了 `allow_events` 或 `allow_branches`，请分别确认它们允许 `tag_push` 事件和要发布的标签名。部署流水线成功后，继续验证下方的服务端点。 [CNB 文件引用权限](https://docs.cnb.cool/zh/build/file-reference.html)

### 手动部署

在已关联的 Makers 项目目录运行预览部署：

```bash
npm ci
npm run deploy:makers -- -e preview --platform skill-unknown
```

打开 CLI 输出的完整预览链接，用网页助手确认实际检索和生成都成功。Preview 可能需要通过签名访问验证，终端检查应使用已有访问权限的测试域名或按环境配置携带授权。确认 Preview 的网关与 CNB 变量作用域正确后，再按项目的发布流程部署生产。 [Makers CLI](https://pages.edgeone.ai/document/edgeone-cli) · [Makers Agent 快速开始](https://pages.edgeone.ai/document/agents-quick-start)

## 验证 Cloud Function 和 MCP（如已启用）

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

对能命中已知文档的问题，检查 `tool_call` 和成功的 `tool_result`，确认 `ai_response` 引用了可打开的预期来源，并以 `[DONE]` 结束。在第二次请求中沿用同一个 ID，可检查回答是否继承前文。请求还在生成时，可在另一终端发出停止请求：

```bash
curl -fsS "$SITE/stop" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d "{\"conversation_id\":\"$CONVERSATION_ID\"}"
```

[网页端调用协议](./ai-assistant) · [故障排查](./troubleshooting)
