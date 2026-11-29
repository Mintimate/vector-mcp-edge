# 常见问题 FAQ

## MCP 与 Agent 在同一个项目中如何分工？

MCP 是外部客户端的检索入口，网页端通过 Agent 获得模型回答。两者部署在同一个 Makers 项目，共用 CNB 知识库。Agent 通过平台访问 AI Gateway 和会话 Store。

## 为什么我会觉得“快速开始”和“方案对比”冲突？

当两者处于同级主入口时，新用户会在“先做什么”上犹豫。正确做法是：先主线落地，再做方案选型。

## CNB Token 需要手动配置吗？

托管 Agent 中的 `CNB_KNOWLEDGE_BASE_TOKEN` 是业务变量，需要通过 `edgeone makers env set` 配置。凭据只在服务端读取。浏览器公开配置使用 `VITE_` 前缀。

## `top_k` 设置多少合适？

建议从 3 开始。召回不足时可增到 5。结果偏题时，试着缩小问题范围或加入相关术语。

## 多轮历史保存在哪里？

Makers Store 通过 `context.store.openaiSession(conversationId)` 管理消息。网页在当前对话中复用 ID，刷新页面或开始新对话时生成新 ID。

## AI Gateway 变量需要手动上传吗？

声明 Agent 框架后，Makers 可为线上运行时注入网关凭据。本地联调时在 `.env` 中填写可用的网关配置。`AI_GATEWAY_MODEL` 可留空以使用项目默认模型。 [Makers Models 接入](https://pages.edgeone.ai/document/makers-models-integration)

## 如何判断检索质量是否变差？

- 看同类问题命中率是否下降
- 看返回片段是否更“偏题”
- 看用户是否频繁重问同一问题

可通过增加关键词约束、调整文档结构、优化工具描述来改进。
