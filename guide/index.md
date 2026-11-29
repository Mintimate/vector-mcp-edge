# 搭建总览与路线选择

这套教程带你从零为文档站点（VitePress、Docusaurus 或其他 Markdown 文档项目）接上 **CNB 向量知识库**、**带来源引用的网页 AI 问答**，以及面向 Cursor / Claude / VS Code 的 **标准 MCP 检索端点**。

无论你选择哪种托管方式，整个系统的核心只有两段：**先把文档交给 CNB 向量化，再选一个服务端把检索结果和模型串起来**。

![你将搭建出来的整体链路](./assets/what-you-get.webp)

## 1 分钟选对你的搭建路线

```mermaid
flowchart TD
    Start["你的目标是什么？"] --> Q1{"想让 AI 编码助手<br/>直接帮你改项目？"}
    Q1 -->|是，省心最快| Skills["⚡ 用 AI Skills 自动接入<br/>一条命令安装 7 个 Skill"]
    Q1 -->|否，想自己一步步搭| Q2{"已有自己的文档站？"}

    Q2 -->|没有 / 想先抄作业跑通| Tpl["🚀 快速开始：跑通本模板<br/>Clone 本仓库本地联调"]
    Q2 -->|已有文档项目| Common["📦 第一步：准备 CNB 知识库<br/>托管文档 → 向量化 → 验证召回"]

    Tpl --> Common
    Common --> Q3{"文档站打算托管在哪？"}

    Q3 -->|EdgeOne Makers（推荐）| RouteA["🟢 路线 A：Makers 一体化托管<br/>A1 Agent → A2 MCP → A3 网页 → A4 上线"]
    Q3 -->|Vercel / GitHub Pages /<br/>自有服务器等| RouteB["🔵 路线 B：自有后端接入<br/>B1 服务端 RAG → B2 前端对接"]

    style Start fill:#f3e5f5,stroke:#7b1fa2
    style Skills fill:#fff3e0,stroke:#f57c00
    style Tpl fill:#e3f2fd,stroke:#1976d2
    style Common fill:#e8f5e9,stroke:#388e3c
    style RouteA fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style RouteB fill:#e1f5fe,stroke:#0288d1,stroke-width:2px
```

### 路线对比与入口

| 路线 | 适合谁 | 你将获得 | 推荐入口 |
| --- | --- | --- | --- |
| **AI Skills 自动接入** | 正在使用 Claude Code、Cursor、Codex 等编码 Agent | Agent 自动检查你的目录、合并 `.cnb.yml`、接入服务端与前端并验证 | [用 AI Skills 自动接入](./skills-setup) |
| **路线 A：EdgeOne Makers（推荐）** | 希望零服务器运维，把文档站、问答 Agent 和 `/mcp` 一起部署 | VitePress 站点 + `/chat` 多轮流式 Agent + `/mcp` 外部客户端入口 | 先走 [CNB 知识库](./deploy-cnb) → 再走 [A1 托管 Agent](./cloud-function) |
| **路线 B：自有后端接入** | 文档站已托管在 Vercel / Cloudflare / GitHub Pages / 内网，已有后端或只想跑独立 Node 服务 | 保留现有静态站托管 + 自控模型/鉴权/限流的 CNB RAG 问答接口 | 先走 [CNB 知识库](./deploy-cnb) → 再走 [B1 自有后端](./self-hosted-agent) |
| **先跑通本模板** | 想先在本地看完整项目怎么运行，或打算直接基于本仓库替换文档 | 10 分钟内本地启动 VitePress + Makers Agent 代理体验完整闭环 | [快速开始：跑通本模板](./getting-started) |

::: tip 可以先看效果再动手
你可以直接点击本站右上角的 **问 AI** 体验网页流式问答与来源引用，或前往 [本站 MCP 端点（Live Demo）](../features/mcp-endpoint) 在 Cursor / Cherry Studio 里直连体验。
:::

## 整体工作原理

所有路线共享同一套 **CNB 向量知识底座**，差异仅在右侧的“问答服务托管层”：

```mermaid
flowchart LR
    subgraph Step1 ["第一步：CNB 知识库（公共）"]
        MD["Markdown / MDX 文档"] -->|git push| Pipe["CNB knowledge:update<br/>自动切片 + 向量化"]
        Pipe --> KB[("CNB 知识库 API")]
    end

    subgraph Step2A ["路线 A：EdgeOne Makers"]
        Agent["托管 Agent<br/>POST /chat · /stop"]
        MCP["Node Cloud Function<br/>/mcp"]
        UI1["网页 AI 助手（SSE）"]
        IDE["Cursor / Claude / VS Code"]
        UI1 <--> Agent
        IDE <--> MCP
    end

    subgraph Step2B ["路线 B：自有后端"]
        API["自有服务 / chat-handler.mjs<br/>POST /api/chat"]
        UI2["站点前端（JSON）"]
        UI2 <--> API
    end

    Agent --> KB
    MCP --> KB
    API --> KB

    style Step1 fill:#f1f8e9,stroke:#558b2f
    style Step2A fill:#e8f5e9,stroke:#2e7d32
    style Step2B fill:#e1f5fe,stroke:#0277bd
```

## 开始前准备清单

动手前确认以下前置条件已备齐，避免做到一半卡住：

| 条件 | 适用路线 | 说明 |
| --- | --- | --- |
| **Node.js `>= 24.11.0`** 与 `npm` | 模板体验 / 路线 A / 路线 B 示例 | 本仓库 `edgeone.json` 与 `package.json` 要求 Node 24，可用 `node -v` 确认 |
| **CNB 账号** | 全部路线 | 前往 [cnb.cool](https://cnb.cool) 注册并加入或创建一个组织，用于托管文档和构建知识库 |
| **EdgeOne Makers 账号** | 路线 A | 前往 [EdgeOne Makers](https://pages.edgeone.ai/) 开通，用于部署站点、Agent 与 `/mcp` |
| **OpenAI 兼容模型接口** | 路线 B（及路线 A 本地自配） | 路线 A 线上可直接使用 Makers AI Gateway；路线 B 或本地自配需要 `BASE_URL`、`API_KEY` 与模型 ID |

## 推荐阅读顺序

1. **想偷懒让 AI 帮你改**：直接看 [用 AI Skills 自动接入](./skills-setup)。
2. **想先克隆本仓库体验**：看 [快速开始：跑通本模板](./getting-started)。
3. **按部就班手把手搭**：
   - 先完成公共第一步：[1. 托管文档到 CNB](./deploy-cnb) → [2. 向量化配置与检索验证](./knowledge-base)。
   - 拿到可用的知识库查询地址与 Token 后，按需进入 **路线 A（A1 → A2 → A3 → A4）** 或 **路线 B（B1 → B2）**。
