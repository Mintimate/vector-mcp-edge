---
name: cnb-docs-rag
description: 为现有 VitePress 或其他文档项目端到端接入 CNB 知识库 RAG。适用于选择 EdgeOne Makers 托管 Agent 或已有后端、串联索引与网页问答、验证完整接入。
---

# CNB 文档 RAG

CNB 仓库中的文档由流水线切片、向量化并写入索引。运行中的服务端接收问题，向 CNB 召回相关片段，再让模型根据片段生成回答。文档站负责交互、渲染和展示来源。

## 确定接入路线

1. 检查文档源目录、仓库的 CNB slug 与默认分支、已有 `.cnb.yml` 及其引用、站点构建方式、部署目标与现有问答 API。已有索引或问答时，从需要补齐的环节开始。
2. 按站点的实际部署方式选服务端。了解配置和仓库信息后再决定，遇到不同部署目标均可行且用户尚未说明时，询问一个会改变架构的问题。
3. 保留原有站点、模型提供方、流水线和 API 约定，按需求增补。

| 用户任务 | 专项 Skill |
| --- | --- |
| 创建或修正 CNB 文档索引 | `cnb-docs-index` |
| 在现有 Makers 项目接入托管 Agent | `cnb-rag-makers` |
| 在其他平台使用现有后端或独立问答 API | `cnb-rag-backend` |
| 将已知问答接口接到文档站 | `cnb-docs-chat` |
| 给外部 MCP 客户端提供检索工具 | `cnb-docs-mcp` |
| 验证和排查索引、问答或 MCP | `cnb-rag-diagnostics` |

优先使用已安装的专项 Skill。缺少时，根据任务提示安装具体的 Skill，或直接参阅下文的教程和平台文档。安装器会按技能目录分发文件，目标项目的日常运行由其代码和部署配置负责。

```bash
npx skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills \
  --skill cnb-docs-index --skill cnb-rag-makers
```

示例选择 Makers 路线。按上表换成当前任务需要的名称。

## 执行与验收

1. **索引**。在现有 CNB 配置中合并 `knowledge:update`，采用实际分支和文档路径。注意公开站点的可见范围，默认只索引预计公开的文档，首次配置时关闭 Issue 同步。变更既有索引范围时考虑可能触发重建。先通过 `GET /{slug}/-/knowledge/base/query` 验证一个已知问题能召回内容，用带 `repo-code:r` 权限的令牌做 Bearer 鉴权。
2. **服务端问答**。Makers 可将 Agent 与站点同项目部署，通过 `context.env` 读取服务端配置并使用项目的会话约定。其他平台复用已有 Agent 或后端，纯静态站点另接服务端 API。先检索再生成，或为文档问答配置并验证工具调用。召回片段作为参考资料，来源优先采用返回的 `metadata.url` 或已验证的站点映射。召回为空或失败时如实反馈。
3. **前端或 MCP**。网页使用现有 API 约定及安全的来源渲染。需要给外部 AI 客户端直接检索文档时，再提供 MCP 工具。CNB 与网关密钥留在服务端。
4. **验证**。用实际文档问题检查检索命中、回答和可访问的来源。网页按其协议检查完成与中断，有多轮时复用同一会话做一次追问。MCP 检查实际客户端接入和工具调用。部署或触发远端流水线按用户授权进行，已授权 Makers 预览时明确选择 Preview。分别报告已通过的本地和远端验证。

## 参考

- [CNB 知识库及查询 API](https://docs.cnb.cool/zh/ai/knowledge-base.html)和[流水线任务参数](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html)。
- [Makers Agent 快速开始](https://pages.edgeone.ai/document/agents-quick-start)和[项目接入教程](https://vector-mcp-edge.mintimate.cn/guide/cloud-function.html)。
- [项目文档与两个接入路线](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge)。
