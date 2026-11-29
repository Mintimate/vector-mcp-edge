# 给文档站接入 CNB RAG

准备一个包含文档源文件的仓库和一个可建立知识库的 CNB 仓库。VitePress、Docusaurus 等文档站都可以使用这条链路，索引范围根据项目实际的 Markdown 或 MDX 源文件目录配置。 [CNB 支持的索引格式](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html)

```mermaid
flowchart LR
    docs["文档源文件"] --> pipeline["CNB 流水线分块与建索引"]
    pipeline --> kb["CNB 知识库"]
    browser["文档站提问"] --> server["托管 Agent 或自有后端"]
    server -->|按问题查找文档| kb
    kb -->|返回相关片段和来源| server
    server -->|以片段为依据生成回答| model["模型"]
    model --> server
    server -->|回答和来源链接| browser
```

## 先跑通索引

1. [把文档托管到 CNB](./deploy-cnb)，确认仓库地址、默认分支和要索引的目录。
2. 完成 [知识库向量化](./knowledge-base)，等流水线成功后，用文档里的独特标题或术语查询。然后确认结果的 `chunk` 与问题相关，`metadata.url` 指向预期文档。

## 选择问答服务

| 现有部署 | 接入路线 |
| --- | --- |
| 文档站在 EdgeOne Makers | [Makers 托管 Agent](./cloud-function)。Agent 和站点在同一项目部署，使用 Makers 提供的模型网关、会话和流式运行时。 |
| 文档站在其他平台，已有后端或 Agent | [自有后端接入](./self-hosted-agent)。沿用现有运行时、模型和认证，在服务端加 CNB 检索。 |
| 文档站仅提供静态页面 | [自有后端接入](./self-hosted-agent) 中的独立问答服务。站点仍可用现有托管，问答请求转发给服务端。 |

接着 [给文档站接入问答](./ai-assistant)，用同一个已知问题确认服务确实查了 CNB，网页可以展示正确答案和打开来源。需要让外部 AI 客户端直接检索时，再接入 [MCP](../features/mcp-endpoint)。

> 想让编码 Agent 帮你接入，可以先安装 `cnb-docs-rag`，再让它按当前仓库的文档路径和部署方式完成配置。 [Skills 安装说明](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills)
