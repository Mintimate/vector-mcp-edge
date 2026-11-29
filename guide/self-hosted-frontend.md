# B2. 前端对接自有问答接口

**本节目标**：在任意文档站前端（VitePress、Docusaurus、MkDocs 或纯静态 HTML）中调用 [B1](./self-hosted-agent) 搭好的 `POST /api/chat` 接口，展示回答、安全渲染可点击的来源列表，并支持取消等待与错误兜底。

> 本页对应 **路线 B（自有后端 JSON 协议）**。如果你使用的是 EdgeOne Makers 托管 Agent，请查看 [A3. 集成网页端 AI 助手](./ai-assistant)。

## 前后端交互约定

```mermaid
sequenceDiagram
    participant User as 文档访客
    participant UI as 文档站前端
    participant API as POST /api/chat

    User->>UI: 提交问题
    UI->>UI: 创建 AbortController + 展示加载态
    UI->>API: JSON { "message": "..." }
    alt 用户取消或重新提问
        UI->>API: abort() 断开请求
    else 服务端返回成功
        API-->>UI: 200 OK { answer, sources[] }
        UI->>UI: 校验 source.url 为 http/https 后渲染
        UI->>User: 展示答案与可打开来源链接
    else 检索为空或服务异常
        API-->>UI: 提示无依据或 4xx/5xx error
        UI->>User: 展示友好错误提示并允许重试
    end
```

## 方式一：直接复用轻量客户端模块（推荐）

本仓库提供了可直接拷贝到前端项目的 [`skills/cnb-docs-chat/assets/chat-client.mjs`](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/skills/cnb-docs-chat/assets/chat-client.mjs)，它已内置以下能力：
- 自动识别 `application/json`（路线 B）和 `text/event-stream`（路线 A）；
- 过滤非法协议链接（仅保留 `http:` / `https:` 且不含内嵌凭据的 `sources`）；
- 支持通过 `AbortController` 取消进行中的请求。

将 `chat-client.mjs` 复制到你的前端源码目录后调用：

```js
import { askDocs } from './chat-client.mjs'

let currentController = null

export async function handleSubmit(question) {
  // 如果上一轮还在请求，先中止避免乱序覆盖
  currentController?.abort()
  currentController = new AbortController()

  try {
    const { answer, sources } = await askDocs({
      endpoint: '/api/chat', // 若使用独立 API 域名，改为 https://rag-api.your-domain.com/api/chat
      message: question,
      signal: currentController.signal
    })
    return { answer, sources, error: null }
  } catch (err) {
    if (err.name === 'AbortError') return null
    return { answer: '', sources: [], error: err.message || '问答请求失败，请稍后重试。' }
  }
}
```

## 方式二：零依赖原生 `fetch` 对接

如果你的后端沿用自定义 JSON 字段或想极简接入，只需不到 20 行原生代码：

```js
async function askDocs(message, signal) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal
  })

  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || `问答请求失败（HTTP ${response.status}）`)
  }

  return response.json() // 预期：{ answer: string, sources: Array<{ title: string, url: string }> }
}
```

## 安全渲染答案与来源链接

在前端展示后端返回的 `answer` 和 `sources` 时，务必注意 3 点安全与体验细节：

1. **校验来源 URL 协议**：只渲染 `https:` / `http:` 链接，防止异常数据注入 `javascript:` 伪协议。
2. **外链打开属性**：来源链接统一添加 `target="_blank" rel="noopener noreferrer"`。
3. **区分“未命中文档”和“服务异常”**：当 `sources` 为空时展示明确提示（如“未在当前文档库中找到直接依据”），避免读者把无依据的回复误当成官方文档结论。

一个可直接套用的安全渲染片段（原生 DOM 示例，Vue/React 同理）：

```js
function renderSources(container, sources = []) {
  container.replaceChildren()
  for (const item of sources) {
    try {
      const url = new URL(item.url)
      if (!['http:', 'https:'].includes(url.protocol)) continue
      const link = document.createElement('a')
      link.href = url.href
      link.textContent = item.title || url.href
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      container.appendChild(link)
    } catch {
      // 忽略格式非法的 URL
    }
  }
}
```

## 常见文档框架的挂载位置

| 文档框架 | 推荐挂载位置 |
| --- | --- |
| **VitePress** | `.vitepress/theme/Layout.vue` 的 `#nav-bar-content-after` 插槽（可参考 [A3 的 Layout 写法](./ai-assistant#2-在主题布局中挂载组件)） |
| **Docusaurus** | 通过 `swizzle` 包装 `NavbarItem` 或 `Root` 组件，在导航栏右侧挂载问答按钮 |
| **MkDocs / 静态 HTML** | 在自定义主题模板或 `extra_javascript` 中注入右下角悬浮问答入口 |

## 路线 B 最终验收清单

- [ ] 浏览器 DevTools 的 Network 面板中，发往 `/api/chat` 的请求不含任何 CNB Token 或模型 API Key。
- [ ] 用文档中特有的术语提问，页面能展示与文档一致的回答。
- [ ] 下方来源列表展示对应文档标题，点击能正常打开目标文档页。
- [ ] 提问一个文档里完全没有的主题，回答明确说明找不到依据，不会凭空编造来源链接。
- [ ] 点击取消或连续快速提问时，旧请求被正常中止，界面不会闪烁或错乱。

---

**恭喜完成路线 B 全部接入！** 如遇跨域、召回为空或上游超时，可按层对照 [故障排查](./troubleshooting) 定位；需要进一步提升检索命中率可阅读 [最佳实践](./best-practices)。
