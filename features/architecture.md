# 架构全景图

CNB 负责文档自动分块、向量化与语义检索。同一份向量知识库可以同时服务于 **EdgeOne Makers 一体化托管（网页 Agent + MCP）**，或接入你现有的 **自有后端服务**。

## 路线 A：本站的 EdgeOne Makers 混合架构

```mermaid
flowchart TB
    subgraph Base ["知识底座（CNB）"]
        A["VitePress Markdown"] -->|main 分支 push| B["CNB 流水线<br/>knowledge:update 分块与向量化"]
        B --> C[("CNB 知识库 API")]
    end

    subgraph Makers ["EdgeOne Makers（同一项目统一部署）"]
        D["VitePress 静态站点"]
        E["Node Cloud Function<br/>/mcp · /api/v1/health"]
        F["托管 Agent<br/>/chat · /stop"]
        G["Makers AI Gateway"]
        H["Makers Store<br/>会话持久化"]
    end

    I["Cursor / Claude /<br/>VS Code / 调试台"] <-->|MCP Streamable HTTP| E
    J["网页 AI 助手"] <-->|POST /chat SSE · /stop| F
    E -->|lib/cnb-knowledge.mjs| C
    F -->|query_knowledge_base| C
    F --> G
    F --> H
    D --> J

    style Base fill:#f1f8e9,stroke:#558b2f
    style Makers fill:#e8f5e9,stroke:#2e7d32
    style I fill:#fff3e0,stroke:#f57c00
    style J fill:#e3f2fd,stroke:#1976d2
```

### 数据流拆解

1. **自动建索引**：Markdown 推送到 CNB 主分支后，触发 `knowledge:update` 流水线切片并写入向量库。
2. **外部客户端检索**：Cursor、VS Code 等工具或浏览器调试台通过 `/mcp` 访问路径级 Node Cloud Function，只调用 CNB 知识库，不消耗模型额度。
3. **网页端问答**：访客在页面点击 **问 AI**，前端携带 `makers-conversation-id` 请求同域 `POST /chat`。
4. **平台托管推理**：Makers 运行时向 Agent 注入 AI Gateway、`context.store` 会话存储与中止信号。
5. **证据生成与流式推送**：Agent 调用 `query_knowledge_base` 获取真实片段与文档 URL，通过 SSE 依次推送 `thinking`、`tool_call`、`tool_result`、`ai_response`、`usage` 与 `[DONE]`。

### 为什么按运行时拆分职责？

| 模块 | 单一职责 | 拆分收益 |
| --- | --- | --- |
| **CNB 知识库** | 文档分块、Embedding 与语义检索 | 免自建向量库，与 Git 文档同步更新 |
| **Node Cloud Function** | 精确映射 `/mcp` 与 `/api/v1/health` | 不接管 VitePress 静态页面路由，无模型成本 |
| **Makers 托管 Agent** | 模型推理、Tool Calling、多轮 Store、SSE 与 `/stop` | 无需自建服务器，复用平台网关与观测能力 |
| **前端组件** | 交互展示、流式渲染与安全链接过滤 | 不再在浏览器手工拼接历史和编排两轮工具调用 |

---

## 路线 B：保留现有托管的自有后端架构

如果文档站已经托管在 Vercel、Cloudflare Pages、GitHub Pages 或企业内网，站点本身无需迁移，只需把 CNB 当作知识索引仓库，在你的服务端增加检索步骤即可：

```mermaid
flowchart LR
    Repo["文档仓库<br/>同步至 CNB"] -->|knowledge:update| KB[("CNB 知识库 API")]
    Site["现有静态站点<br/>Vercel / GitHub Pages / Nginx"] -->|POST /api/chat<br/>同域反代或 CORS 白名单| Backend["自有后端 /<br/>独立 Node 服务"]
    Backend -->|GET 检索片段| KB
    Backend -->|片段 + 问题| LLM["自有 OpenAI 兼容模型"]
    Backend -->|JSON: answer + sources| Site

    style KB fill:#e8f5e9,stroke:#388e3c
    style Site fill:#e3f2fd,stroke:#1976d2
    style Backend fill:#fff3e0,stroke:#f57c00
    style LLM fill:#f3e5f5,stroke:#7b1fa2
```

## 相关入口

- **在线体验**：[网页问答 Demo](./) · [MCP 在线调试台](./mcp-endpoint)
- **动手搭建**：[搭建总览](/guide/) · [Makers 托管 Agent 教程](/guide/cloud-function) · [自有后端接入教程](/guide/self-hosted-agent)
