# VitePress MCP 智能检索

这是一个可运行的教程项目，演示如何在 CNB 为文档建立向量索引，并在一个 EdgeOne Makers 项目里部署 VitePress、MCP 和网页问答 Agent。

访客点开站点导航栏的 **问 AI** 即可提问。Makers Agent 检索 CNB 文档后流式输出答案和来源链接。外部 AI 客户端通过 `/mcp` 查询同一个知识库。 [在线文档](https://vector-mcp-edge.mintimate.cn/) · [MCP 体验](https://vector-mcp-edge.mintimate.cn/features/mcp-endpoint)

## 架构

| 目录或配置 | 职责 |
| --- | --- |
| `.cnb/pipeline/knowledge-base.yml` | 主分支推送后，通过 `knowledge:update` 对站点 Markdown 切片并建立索引 |
| `agents/chat/`、`agents/stop/` | OpenAI Agents SDK、Makers AI Gateway、会话及流式问答 |
| `cloud-functions/` | Node.js Cloud Function 提供 `/mcp` 和 `/api/v1/health` |
| `lib/cnb-knowledge.mjs` | Agent 与 MCP 共用的 CNB 检索客户端 |
| `.vitepress/theme/components/aiChat/` | 同域调用 Agent，显示检索进度和 Markdown 答案 |
| `guide/`、`features/`、`slides/` | 搭建指南、架构介绍与演示文稿 |

Oh My Rime 的文档站通过 Go Cloud Function 接入独立部署的 Agent。本项目借鉴它的多轮会话和流式交互，站点可以在同一个 Makers 项目里直接请求 `/chat`。 [Oh My Rime 文档站](https://cnb.cool/Mintimate/rime/DocVitePressOMR) · [架构全景图](https://vector-mcp-edge.mintimate.cn/features/architecture)

## 本地运行

使用 Node.js 24（至少 24.11.0）和 npm。

```bash
git clone https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git
cd vector-mcp-edge
npm ci
npm run dev
```

`npm run dev` 预览静态文档。联调 MCP 和 Agent 时，先关联 Makers 项目，将 `.env.example` 复制为 `.env`，填写可用的 CNB 知识库与 AI Gateway 配置，再启动 Makers 代理。

```bash
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

打开 CLI 输出的代理地址，默认是 `http://127.0.0.1:8088`。在网页点击 **问 AI**，或用下列命令检查流式响应。

```bash
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $(uuidgen)" \
  -d '{"message":"如何给 VitePress 文档配置 CNB 知识库？"}'
```

`npm run build` 构建文档和演示文稿，输出到 `.vitepress/dist`。`npm run build:makers` 还会打包 Cloud Function 和 Agent。 [Makers 与托管 Agent 指南](https://vector-mcp-edge.mintimate.cn/guide/cloud-function)

## 部署

1. 将文档仓库托管到 CNB，运行向量化流水线并确认能查询文档。
2. 为 Makers 项目配置 `CNB_KNOWLEDGE_BASE_URL` 与具有仓库读取权限的 `CNB_KNOWLEDGE_BASE_TOKEN`。如使用 CNB 自动部署，将流水线的密钥引用替换为自己的密钥仓库并提供 `EO_SECRET`。
3. 部署同一个 Makers 项目，依次验证 `/api/v1/health`、`/mcp` 和 `/chat`。 [部署与验证](https://vector-mcp-edge.mintimate.cn/guide/deploy-verify)

项目使用 [MIT 协议](./LICENSE)。
