---
name: cnb-docs-mcp
description: 为外部 AI 客户端接入 CNB 文档的只读 MCP 检索工具。用于已有或新建 MCP Server 的工具设计、Streamable HTTP 或 stdio 接入，以及从客户端验证查询和来源。
---

# 接入 CNB 文档 MCP

为目标 MCP 客户端提供 `query_knowledge_base` 检索工具。服务端查询 CNB，返回相关片段和来源，调用方可把结果用作模型上下文。

## 接入步骤

1. 检查项目现有 MCP Server、SDK、传输以及目标客户端支持的协议版本。已有服务时注册新工具，保留其他工具、鉴权与协议配置。远程服务优先采用 Streamable HTTP，本地子进程可沿用 stdio，标准输出仅承载协议消息。新增服务时选择运行时兼容的 MCP SDK，使用 SDK 提供的工具注册和传输实现。 [MCP SDK](https://modelcontextprotocol.io/docs/sdk)
2. 确认已有 CNB 索引能召回预期文档。服务端调用 `GET https://api.cnb.cool/<仓库 slug>/-/knowledge/base/query`，把 `query` 和 `top_k` 放在 URL 查询参数，用有目标仓库 `repo-code:r` 权限的令牌发送 `Authorization: Bearer <token>`。从服务端配置取得仓库、地址和令牌，只允许客户端传检索参数。 [CNB 知识库 Open API](https://docs.cnb.cool/zh/ai/knowledge-base.html)
3. 为工具定义必填的非空文本 `query`，限制长度，并为可选的 `top_k` 设置有限的整数范围，例如 `1–10`，默认 `5`。限制检索时长与输出长度。成功时返回相关片段以及可公开的来源链接或文档路径，空结果单独说明，查询失败按 SDK 的工具错误类型返回 `isError: true`。让调用方看得到失败原因，同时省略凭据、请求头和上游内部错误内容。 [MCP 工具规范](https://modelcontextprotocol.io/specification/latest/server/tools)
4. 用与目标客户端匹配的协议和传输验证工具发现及调用。Makers 可将只读 MCP 部署于 Cloud Function，沿用实际文件路由，并从 `context.env` 读服务端变量。通用部署沿用已有框架的路由和鉴权。按文档可见性配置客户端访问权限和限流，并依照使用的 Streamable HTTP 修订版处理 Origin 校验。 [Makers Cloud Functions](https://pages.edgeone.ai/document/cloud-functions) · [Streamable HTTP](https://modelcontextprotocol.io/specification/latest/basic/transports/streamable-http)

## 验收

按 [MCP 验证步骤](references/mcp-smoke.md) 验证客户端能列出工具并调用它。使用一个已知问题，确认返回目标文档片段及对应的来源，再使用一个无结果的输入检查空结果行为。对公开或私有的文档分别遵循部署项目的可见性与鉴权约定。记录工具名、端点、传输、兼容的客户端及真实检索结果。
