# 常见问题 FAQ

## MCP 与 Agent 在同一个项目中如何分工？

MCP 是外部客户端的检索入口，网页端通过 Agent 获得模型回答。两者部署在同一个 Makers 项目，共用 CNB 知识库。Agent 通过平台访问 AI Gateway 和会话 Store。

## 文档站部署在其他平台时怎么接入？

站点可以继续用原有托管平台，文档源文件交给 CNB 建立索引。网页问答由原有服务端、Agent 或独立 HTTP 服务负责。 [自有后端教程](./self-hosted-agent)

## CNB Token 需要手动配置吗？

完成索引后，把具备仓库读取权限的令牌注入 Makers Agent 或自有后端的服务端环境。VitePress 的 `VITE_` 变量用于公开到浏览器的配置，例如欢迎语。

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
