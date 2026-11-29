# 术语表

## CNB
Cloud Native Build，腾讯云推出的云原生构建平台，集代码托管、声明式流水线、向量知识库与云原生开发环境于一体。

## 仓库 Slug
CNB 仓库地址中域名之后的路径标识。例如 `https://cnb.cool/your-group/my-docs` 的仓库 slug 为 `your-group/my-docs`，用于拼接知识库 API 查询地址。

## EdgeOne Makers
腾讯云的 Web 与 Agent 一体化开发部署平台（原 EdgeOne Pages 升级），支持在同一个项目中部署静态站点、Node Cloud Functions 与托管 Agent。

## Makers AI Gateway
EdgeOne Makers 提供的托管模型网关，以 OpenAI 兼容接口（`AI_GATEWAY_*`）向托管 Agent 提供模型推理能力。

## Makers Store
EdgeOne Makers 面向托管 Agent 的持久化会话存储，本项目通过 `context.store.openaiSession(conversationId)` 管理多轮历史，无需前端手工拼接消息数组。

## Node Cloud Function
EdgeOne Makers 的路径级 Node.js 服务端函数。本项目用 `cloud-functions/mcp.js` 精确映射 `/mcp`、用 `cloud-functions/api/v1/health.js` 映射 `/api/v1/health`，不会接管 VitePress 静态路由。

## Edge Function
运行在边缘节点的轻量函数运行时。本项目早期的纯 JS MCP 方案使用过这一运行时（现已归档）。

## MCP（Model Context Protocol）
AI 客户端与外部数据源/工具交互的开放标准协议。通过暴露 `/mcp` 端点，Cursor、Claude Desktop、VS Code、Cherry Studio 等客户端即可直接调用文档检索工具。

## Streamable HTTP
MCP 标准传输方式之一，支持单端点同时处理标准 JSON 响应与增量流式事件响应。

## SSE（Server-Sent Events）
基于 HTTP 的服务端单向事件流协议（`text/event-stream`）。本项目 `/chat` 接口通过 SSE 实时推送检索阶段、增量回答、Token 用量与结束标记 `[DONE]`。

## RAG（Retrieval-Augmented Generation）
检索增强生成。先从向量知识库召回与问题最相关的文档片段，再把片段作为事实依据交给大模型生成带来源链接的回答。

## Tool Calling
模型在推理过程中按工具 Schema 主动发起工具调用（如 `query_knowledge_base`），拿到真实检索结果后再生成最终回答的机制。

## 向量化与 Embedding
将文档切分为片段并通过 Embedding 模型映射为高维向量的过程，使系统可以按语义相似度而非仅按字面关键词检索内容。

## `top_k`
向量检索返回的最大文档片段条数上限。数值越大召回范围越广，但可能引入更多低相关噪声，建议从 3~5 起步。

## Agent Skills
面向编码 Agent（如 Claude Code、Cursor、Codex 等）的可安装任务指令包。本仓库 `skills/` 目录提供 7 个专项 Skill，用于自动化完成索引、服务端、前端接入与诊断。
