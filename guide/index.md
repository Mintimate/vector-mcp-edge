# 搭建教程

文档放在 CNB，流水线为其建立向量索引。读者在文档站提问时，服务端检索匹配片段并生成带来源的回答。问答服务可托管在 EdgeOne Makers，也可以部署在你现有的平台。

## 接入顺序

1. 阅读 [快速开始](./getting-started)，确认要索引的文档目录和站点的部署方式。
2. [托管文档到 CNB](./deploy-cnb)，配置 [知识库向量化](./knowledge-base) 并验证检索。
3. 按现有部署选择 [Makers 托管 Agent](./cloud-function) 或 [自有后端接入](./self-hosted-agent)。
4. [接入网页助手](./ai-assistant)，验证回答包含可打开的文档来源。Makers 项目可以用 [Preview 部署](./deploy-verify) 验证完整链路。

## 客户端与维护

- [本站 MCP 端点](../features/mcp-endpoint) · [扩展 MCP 工具](./extend-tools)
- [最佳实践](./best-practices) · [常见问题](./faq) · [故障排查](./troubleshooting) · [术语表](./glossary)

## 历史实现

- [JS Edge Function MCP Server](./mcp-server)
- [Go RAG 自建服务](../features/solution-rag)
