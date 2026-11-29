---
name: cnb-docs-chat
description: 把已经存在的 CNB RAG 问答接口接到 VitePress 或其他文档站。适用于添加或改进网页聊天入口、SSE 流式渲染、停止生成、来源展示和错误交互。
---

# 接入文档站聊天

## 先确认接口

1. 检查站点框架、主题入口、部署路径、已有聊天组件以及真实 API 请求和响应。复用当前认证、路由、主题与组件。
2. 记录请求体、响应格式、会话 ID、取消方式。按现场契约修改客户端。下列两种是常见起点：
   - Makers 参考实现使用 `POST /chat`，发送 `{ "message": "…" }`，同一对话复用 `makers-conversation-id`。SSE 通过 `ai_response` 的 `content` 输出文字，`tool_call` 和 `tool_result` 可显示检索进度，`error_message` 表示错误，以 `data: [DONE]` 结束。采用本项目的 `/stop` 时，当前会话 ID 同时出现在请求头和 JSON 的 `conversation_id`。
   - 独立后端可以用 `POST /api/docs/chat` 接收同样的问题，返回 JSON `{ "answer": "…", "sources": [{ "title": "…", "url": "https://…" }] }`。已有接口字段或流式协议不同，适配已有格式。
3. 首选同源调用。静态站点直连独立 API 时，预检响应应允许站点的具体 Origin、POST、Content-Type 及实际用到的自定义请求头。沿用应用认证，必要时用已有同源代理访问 API。浏览器只接收公开接口地址及授权访问所需的应用会话，CNB Token 与模型密钥由服务端保管。

## 接到现有主题

- **VitePress**。优先复用 `.vitepress/theme/` 与已有 Layout；参考 `nav-bar-content-after` slot，把聊天入口接在现有导航中。异步请求、会话 ID、浏览器全局对象在客户端使用，与 SSR 兼容。
- **其他框架**。在其布局或共享导航中放同一个聊天控制器，复用框架的按钮、表单和渲染组件。需要在子路径部署时，以项目配置解析 API 地址与引用，测试部署后的实际路径。
- **状态管理**。每次发送用独立的 `AbortController`，生成期间限制重复提交。协调服务端停止和本地取消再开放同一会话的下一次请求。开始新对话时分配新 ID，丢弃旧请求的迟到分片。保留已收到的文本并说明回答中断。
- **呈现**。Markdown 关闭原生 HTML 或做消毒。校验来源链接的协议与目标，保留现有路由的站内跳转行为。对话弹窗支持键盘打开和关闭，关闭后恢复入口焦点。窄屏时验证输入框仍可用。

[双协议请求示例](assets/chat-client.mjs)是浏览器端的零依赖请求适配器，支持上述 JSON 和 Makers SSE。将它放入目标项目并按现有契约调整。调用 `askDocs({ endpoint, message, conversationId, signal, onEvent })`。仅在 Makers 路线传 `conversationId`。Makers 的响应增量通过 `onEvent` 获取，完成后使用返回的 `answer`。独立后端在 JSON 响应中提供 `sources`，Makers 参考实现通常在 Markdown 回答中附引用。服务端停止请求由 UI 根据实际的停止接口发出。

## 验收

1. 验证站点能构建。Makers 用其代理或预览地址测 Agent 接口，其他部署用实际配置的 API 地址。
2. 用已知文档问题从浏览器发起请求。验证引用能打开到正确页面。有流式响应时确认能逐段显示，结束后按钮恢复可用。
3. 测试后端失败和重试。支持取消时测试中途停止，使用 SSE 时测试断流后的部分回答与提示。有会话时测试同一会话的追问，并核对新对话使用不同 ID。
4. 检查网页加载的资产、客户端环境变量及浏览器请求，确认 CNB 和模型密钥留在服务端。

参考 [VitePress 自定义主题](https://vitepress.dev/guide/custom-theme)和[本项目的网页助手接入说明](https://vector-mcp-edge.mintimate.cn/guide/ai-assistant.html)。
