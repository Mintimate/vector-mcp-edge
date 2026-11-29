# 架构全景图

CNB 负责索引文档和查询片段。同一份知识库可供 Makers 托管 Agent、自有后端或 MCP 工具访问。文档站通过问答服务获得回答和来源。

## 本站的 Makers 托管方案

```mermaid
flowchart TB
    subgraph Base ["知识底座"]
        A["VitePress Markdown"] -->|文档 push| B["CNB 流水线<br/>分块与向量化"]
        B --> C["CNB 知识库 API"]
    end

    subgraph Makers ["EdgeOne Makers"]
        D["VitePress 静态站点"]
        E["Node Cloud Function<br/>/mcp"]
        F["托管 Agent<br/>/chat /stop"]
        G["AI Gateway"]
        H["会话 Store"]
    end

    I["Cursor / Claude / VS Code"] <-->|MCP Streamable HTTP| E
    J["网页 AI 助手"] -->|POST /chat + SSE| F
    E --> C
    F -->|query_knowledge_base| C
    F --> G
    F --> H
    D --> J
```

## 数据流

1. Markdown 更新触发 CNB 流水线，文档被分块并写入知识库。
2. 外部 AI 工具通过 `/mcp` 调用路径级 Node Cloud Function 中的知识库工具。
3. 网页组件调用 `/chat`，并在请求头携带 `makers-conversation-id`。
4. Makers 将 AI Gateway、`context.store`、中止信号与观测能力注入 Agent 运行时。
5. Agent 按需调用 `query_knowledge_base`，有文档证据时随回答提供来源链接。前端通过 SSE 接收处理阶段、检索状态和答案。

## 职责边界

- **CNB**：文档向量化、知识库存储和语义查询。
- **Node Cloud Function**：精确映射 `/mcp`，实现标准 MCP 协议且不承担模型推理。
- **Makers Agent**：模型推理、知识库工具调用、多轮会话、SSE 和停止运行。
- **前端组件**：交互与渲染，不再手工编排 Function Calling 或拼接历史消息。

## 为什么这样拆分

MCP 是面向外部客户端的协议入口，路径级 Node Function 不会接管静态站点路由；网页问答需要模型、会话与流式运行，放进 Makers Agent 能直接使用平台托管能力。两者共享 CNB 知识库，但各自只有一个明确职责。

## 自有后端方案

文档站保留原有托管。已有 Agent 可以把 CNB 接为检索工具，也可以由服务端先检索再调用模型，将答案和来源返回浏览器。纯静态站点可接独立服务。 [自有后端接入](../guide/self-hosted-agent) · [选择接入路线](../guide/getting-started)
