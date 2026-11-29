# 方案演进与对比

本项目始终以 **CNB 向量知识库** 作为统一底座，当前提供两条现行路线：**EdgeOne Makers 混合方案（一体化托管首选）** 与 **自有后端 CNB RAG 方案（适合保留现有托管平台）**。

## 演进背景

EdgeOne 平台早期还没有当前的托管 Agent 能力，本项目先后采用过纯 JS MCP 和自建 Go RAG 服务：

- **早期场景一（JS Serverless MCP）**：用 JS Edge Function 实现 MCP Server，仅支持外部 AI 工具检索，没有网页问答。
- **早期场景二（Go RAG 自建服务）**：需要额外部署和维护一台 Go 服务器，为网页端提供 AI 问答。

随着 EdgeOne Pages 升级为 **EdgeOne Makers** 并原生支持托管 Agent（内置 AI Gateway、会话 Store 与流式中止），本项目把网页模型推理迁入 `agents/`、把 MCP 精简为路径级 `cloud-functions/mcp.js`；同时为未部署在 Makers 上的文档站保留了轻量的 **自有后端 CNB RAG** 路线。

## 演进路径

```mermaid
flowchart TD
    K["📄 Markdown / MDX 文档"] --> V["🔄 CNB 流水线<br/>knowledge:update 向量化"]
    V --> DB[("🗄️ CNB 向量知识库")]

    DB --> OLD{"⚠️ 早期方案（已归档）"}
    OLD -->|仅外部 MCP 端点| A["📦 场景一：JS Serverless MCP<br/>（已归档）"]
    OLD -->|仅网页助手，需自建服务器| B["📦 场景二：Go RAG 自建服务<br/>（已归档）"]

    DB --> NEW{"✅ 现行双路线"}
    NEW -->|托管在 EdgeOne Makers| C["🟢 Makers 混合方案（推荐）<br/>托管 Agent /chat + Node Function /mcp"]
    NEW -->|保留 Vercel / GitHub Pages /<br/>自有服务器| D["🔵 自有后端 CNB RAG<br/>chat-handler.mjs 或已有服务接入"]

    A -.->|合并升级| C
    B -.->|零运维替代| C

    style K fill:#f3e5f5,stroke:#7b1fa2
    style V fill:#fff3e0,stroke:#f57c00
    style DB fill:#e8f5e9,stroke:#388e3c
    style OLD fill:#ffebee,stroke:#e53935
    style NEW fill:#e8f5e9,stroke:#2e7d32
    style A fill:#eeeeee,stroke:#9e9e9e,stroke-dasharray: 5 5
    style B fill:#eeeeee,stroke:#9e9e9e,stroke-dasharray: 5 5
    style C fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style D fill:#e1f5fe,stroke:#0277bd,stroke-width:2px
```

## 方案对比表

| 维度 | JS Serverless MCP | Go RAG 自建服务 | Makers 混合方案（现行推荐） | 自有后端 CNB RAG（现行可选） |
| --- | --- | --- | --- | --- |
| **状态** | ⚠️ 已归档 | ⚠️ 已归档 | ✅ **现行首选** | ✅ **现行支持** |
| **适用平台** | EdgeOne JS Function | 自建服务器 | EdgeOne Makers | Vercel / GitHub Pages / 任意后端 |
| **网页 AI 助手** | ❌ | ✅ | ✅（SSE + 多轮 Store + `/stop`） | ✅（JSON 或沿用现有协议） |
| **MCP 端点** | ✅ | ❌ | ✅（路径级 Node Function `/mcp`） | 按需自行扩展 |
| **LLM 调用** | 外部工具自带 | Go 后端调用 | Makers AI Gateway / 兼容网关 | 自有 OpenAI 兼容网关 |
| **运维复杂度** | 低 | 中 ~ 高 | **极低（零服务器）** | 低 ~ 中（随现有后端） |
| **知识底座** | CNB 知识库 API | CNB 知识库 API | CNB 知识库 API | CNB 知识库 API |

## 选型建议

1. **新文档站 / 希望零运维一站式托管**：直接采用 **Makers 混合方案**，一次部署同时拥有 VitePress 站点、网页「问 AI」和 `/mcp` 端点。👉 [查看 Makers 托管方案](./solution-go-function)
2. **已有文档站托管在其他平台或已有后端**：采用 **自有后端 CNB RAG**，保留原有托管与权限体系，只把 CNB 当作免运维向量知识库接入。👉 [查看自有后端接入教程](/guide/self-hosted-agent)
3. **先直观体验再决定**：直接在 [上手体验](./) 一键试用网页问答，或在 [MCP 在线调试台](./mcp-endpoint) 实测语义检索效果。

## 历史方案（已归档）

以下页面仅作技术演进留档，不再作为新建项目推荐：

- [场景一：JS Serverless MCP（已归档）](./solution-mcp) — 已被当前路径级 Node Cloud Function `cloud-functions/mcp.js` 替代
- [场景二：Go RAG 自建服务（已归档）](./solution-rag) — 已被 Makers 托管 Agent 替代；相关历史项目见 [Knowledge Maker](https://cnb.cool/Mintimate/tool-forge/knowledge-maker) 与博客 [将 VitePress 文档数据向量化，配合 RAG 实现 AI 助手插件](https://www.mintimate.cn/2025/08/24/knowledgeRagCnb/)
