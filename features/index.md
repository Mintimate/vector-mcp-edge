# 上手体验与 Live Demo <Badge type="tip" text="在线可玩" />

本项目不仅是一份文档教程，**你现在浏览的这个站点本身就是完整的线上运行 Demo**：同一份 EdgeOne Makers 项目同时托管了 VitePress 文档站、`/chat` 托管问答 Agent、`/mcp` 标准检索端点以及 Slidev 演示文稿，两条 AI 入口共享同一份 CNB 向量知识库。

<WebChatDemo />

## 本站能体验哪些能力？

```mermaid
flowchart LR
    KB[("CNB 向量知识库<br/>主分支 push 自动更新")]

    subgraph Web ["入口一：网页端问 AI"]
        Chat["Makers 托管 Agent<br/>POST /chat · /stop"]
        UI["右上角「问 AI」抽屉<br/>检索轨迹 · 多轮记忆 · 来源链接"]
        Chat <--> UI
    end

    subgraph External ["入口二：MCP 在线调试与客户端接入"]
        MCP["Node Cloud Function<br/>/mcp · /api/v1/health"]
        Client["浏览器调试台 / Cursor /<br/>Claude / VS Code / Cherry Studio"]
        MCP <--> Client
    end

    KB --> Chat
    KB --> MCP

    style KB fill:#e8f5e9,stroke:#388e3c
    style Web fill:#e3f2fd,stroke:#1976d2
    style External fill:#fff3e0,stroke:#f57c00
```

## 推荐体验顺序

| 体验项目 | 你将看到什么 | 入口 |
| --- | --- | --- |
| **1. 网页端「问 AI」** | 点击上方场景卡片或右上角按钮，实时体验 SSE 流式回答、CNB 检索状态折叠栏、多轮追问与中途点击停止 | 就在本页上方 |
| **2. MCP 在线调试台** | 无需配置客户端，直接在浏览器调用 `GET /mcp`、`tools/list`、`tools/call`，并一键复制等效 `curl` 与客户端 JSON | [本站 MCP 端点（Live Demo）](./mcp-endpoint) |
| **3. 演示文稿（Slidev）** | 全屏浏览“从传统搜索到 RAG 智能检索的进化之路”完整分享幻灯片 | [演示文稿](./slides) |
| **4. 架构与方案选型** | 看清 CNB 知识库、Makers 托管 Agent、Node Cloud Function 与自有后端的职责边界和演进脉络 | [架构全景图](./architecture) · [方案演进与对比](./solutions) |

## 体验完想给自己的文档站搭一套？

- **EdgeOne Makers 一体化托管**：了解方案组成 [Makers 托管方案](./solution-go-function)，或按 [搭建教程](/guide/) 从零搭建。
- **保留原有托管平台（Vercel / GitHub Pages / 自有服务器）**：前往 [自有后端接入](/guide/self-hosted-agent)。
