# 快速开始：跑通本模板

如果你还没有现成文档站，或者想先在本地亲手跑一遍完整效果（再改造成自己的文档站），本页就是最短路径。整个本地体验流程大约 **10 分钟**。

> **如果你已经有一个 VitePress / Docusaurus 文档站**，不需要克隆本仓库，可以直接前往 [1. 托管文档到 CNB](./deploy-cnb)，或者用 [AI Skills 自动接入](./skills-setup)。

## 本地运行路线图

```mermaid
flowchart LR
    A["1. Clone 仓库<br/>执行 npm ci"] --> B["2. 静态预览<br/>npm run dev"]
    B --> C["3. 准备 .env<br/>填 CNB 与网关配置"]
    C --> D["4. 关联 Makers<br/>edgeone makers link"]
    D --> E["5. 启动全栈代理<br/>npm run dev:makers"]
    E --> F["6. 验证链路<br/>问 AI + /api/v1/health + /mcp"]

    style A fill:#e3f2fd,stroke:#1976d2
    style B fill:#e3f2fd,stroke:#1976d2
    style C fill:#fff3e0,stroke:#f57c00
    style D fill:#fff3e0,stroke:#f57c00
    style E fill:#e8f5e9,stroke:#388e3c
    style F fill:#e8f5e9,stroke:#2e7d32
```

## 前置条件

- **Node.js `>= 24.11.0`** 与 `npm`（先运行 `node -v` 确认）
- **仅看静态页面**：无需任何账号或密钥
- **完整联调“问 AI”与 `/mcp`**：需要一个已向量化的 CNB 知识库凭据，以及可用的 EdgeOne Makers 项目与模型网关密钥

## 第一步：克隆仓库并预览静态文档

```bash
git clone https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git
cd vector-mcp-edge
npm ci
npm run dev
```

打开终端输出的地址（默认 `http://localhost:5173`）即可浏览静态站点。

::: warning 为什么此时点“问 AI”不会通？
`npm run dev` 只启动了 VitePress 静态开发服务器，**不包含** `agents/`（`/chat`、`/stop`）和 `cloud-functions/`（`/mcp`、`/api/v1/health`）。要联调问答与 MCP，必须通过下面的 Makers 本地代理启动。
:::

## 第二步：配置本地环境变量 `.env`

复制环境变量模板并填入真实值：

```bash
cp .env.example .env
```

编辑 `.env`（该文件已在 `.gitignore` 中，不会被提交到 Git）：

```dotenv
# 1. CNB 知识库凭据（若还没有，先按“准备 CNB 知识库”两步生成）
CNB_KNOWLEDGE_BASE_URL=https://api.cnb.cool/<你的仓库slug>/-/knowledge/base/query
CNB_KNOWLEDGE_BASE_TOKEN=<具备目标仓库 repo-code:r 只读权限的令牌>

# 2. 模型网关凭据（支持 Makers AI Gateway 或任意 OpenAI 兼容网关）
AI_GATEWAY_BASE_URL=https://<你的OpenAI兼容网关>/v1
AI_GATEWAY_API_KEY=<你的模型密钥>
# 可选：留空时默认使用 @makers/deepseek-v4-flash
AI_GATEWAY_MODEL=

# 3. 可选：自定义网页问答欢迎语（会暴露到浏览器，勿填敏感信息）
VITE_AI_WELCOME_MESSAGE=
```

> 还没有 CNB 知识库？先花 5 分钟完成 [1. 托管文档到 CNB](./deploy-cnb) 和 [2. 向量化配置与检索验证](./knowledge-base)，再回来填这两个变量。

## 第三步：关联 Makers 项目并启动全栈本地代理

```bash
# 关联你在 EdgeOne Makers 上的项目（首次需要登录授权）
PAGES_SOURCE=skills npm exec -- edgeone makers link

# 启动本地代理，并保留你本地 .env 中的环境变量与网关配置
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

::: details 为什么要加 `--skip-env-sync --skip-ai-gateway-sync` 和 `PAGES_SOURCE=skills`？
- `--skip-env-sync` / `--skip-ai-gateway-sync`：告诉 Makers CLI **不要用云端空配置覆盖你本地的 `.env`**，确保本地调试可控。如果云端项目已经配好全部变量和 AI Gateway，可以直接运行 `npm run dev:makers` 同步云端配置。
- `PAGES_SOURCE=skills`：用于适配本仓库 `package.json` 封装的 `edgeone` CLI 非交互运行模式，普通开发直接按上述命令执行即可。
:::

## 第四步：验证 3 条本地链路

启动后，代理默认监听 `http://127.0.0.1:8088`（以 CLI 实际输出为准）。

### 1. 网页端“问 AI”验证
在浏览器打开 `http://127.0.0.1:8088`，点击导航栏右上角 **问 AI**，输入一个文档里有的问题（例如：`如何给 VitePress 文档配置 CNB 知识库？`）。

**预期效果**：
- 顶部折叠状态栏依次展示“正在分析问题” → 调用 `query_knowledge_base` → “已找到 N 条文档片段”
- 流式输出 Markdown 回答，且包含可点击的文档来源链接

### 2. 终端验证 Cloud Function 健康检查与 MCP

```bash
# 健康检查，预期返回 {"status":"ok","message":"MCP service is running"}
curl -fsS http://127.0.0.1:8088/api/v1/health

# MCP 服务发现，预期返回 server 名称与 4 个工具清单
curl -fsS http://127.0.0.1:8088/mcp
```

### 3. 终端验证 `/chat` SSE 流式接口

```bash
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $(uuidgen)" \
  -d '{"message":"如何给 VitePress 文档配置 CNB 知识库？"}'
```

预期会依次收到 `thinking`、`tool_call`、`tool_result`、`ai_response`、`usage` 事件，最后以 `data: [DONE]` 结束。

## 改造成你自己的文档站（清单）

本地跑通后，如果想直接基于本模板改成自己的项目，只需按清单替换 5 处内容：

| 要修改的位置 | 改动内容 |
| --- | --- |
| 文档内容与导航 | 替换 `index.md`、`guide/`、`features/` 和 `.vitepress/config.mts`（如不需 PPT 可移除 `slides/` 并把 `buildCommand` 改为 `npm run build:docs`） |
| 知识库索引范围 | 修改 [.cnb/pipeline/knowledge-base.yml](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/.cnb/pipeline/knowledge-base.yml) 的 `include` / `exclude` |
| Agent 提示词 | 修改 [agents/chat/index.ts](https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/blob/main/agents/chat/index.ts) 中的 `INSTRUCTIONS` 领域描述 |
| 项目名称 | 修改 `edgeone.json` 中的 `name` |
| 清理作者专属流水线 | 删除 `.cnb.yml` 中对 `sync-github.yml` 的引用，并将 `.cnb/pipeline/deploy-edgeone.yml` 的密钥与 `-n` 换成你自己的项目 |

---

**下一步**：把仓库推送到你自己的 CNB 组织并建立专属向量索引 → [1. 托管文档到 CNB](./deploy-cnb)。
