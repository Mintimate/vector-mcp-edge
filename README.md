# 文档站 CNB RAG 接入

将 VitePress、Docusaurus 或其他文档项目的内容交给 CNB 建立向量索引。问答服务按问题检索文档，再调用模型生成带来源的回答。可以在 EdgeOne Makers 上托管 Agent，也可以接入自己的后端。

本站演示了 Makers 上的 VitePress、网页问答和 MCP。点导航栏的 **问 AI** 试用网页助手，或用 MCP 客户端连接本站。 [在线文档](https://vector-mcp-edge.mintimate.cn/) · [MCP 体验](https://vector-mcp-edge.mintimate.cn/features/mcp-endpoint)

## 安装 Skills

在要接入的文档项目中运行下面的命令，安装总入口和六个专项 Skill。

```bash
npx skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git \
  --skill cnb-docs-rag \
  --skill cnb-docs-index \
  --skill cnb-rag-makers \
  --skill cnb-rag-backend \
  --skill cnb-docs-chat \
  --skill cnb-docs-mcp \
  --skill cnb-rag-diagnostics
```

已有问答接口的项目也可以单独安装前端 Skill。 `npx skills` 默认安装到当前项目，可以用 `--agent` 选择目标 Agent。 [skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)

```bash
npx skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git --skill cnb-docs-chat
```

| Skill | 用途 |
| --- | --- |
| `cnb-docs-rag` | 检查项目现状并串起索引、服务端接入、前端和验证 |
| `cnb-docs-index` | 合并 CNB 知识库流水线并验证文档召回 |
| `cnb-rag-makers` | 接入 EdgeOne Makers 托管 Agent |
| `cnb-rag-backend` | 把 CNB 检索接入自有后端或独立问答服务 |
| `cnb-docs-chat` | 把已有问答 API 接到文档站，显示回答和来源 |
| `cnb-docs-mcp` | 为编辑器等 MCP 客户端提供文档检索工具 |
| `cnb-rag-diagnostics` | 分段排查索引、检索、模型调用和前端渲染 |

完整接入时，可以把这句话交给编码 Agent：

> 用 `cnb-docs-rag` 给这个文档站接入 CNB 知识库问答。沿用现有部署和流水线，先验证能召回一篇已知文档，再接问答和来源链接。

配置流水线时可按需安装 CNB 官方辅助技能。 [CNB Skills README](https://cnb.cool/cnb/skills/cnb-skill)

```bash
npx skills add https://cnb.cool/cnb/skills/cnb-skill.git --skill cnb-pipeline --skill cnb-docs
```

## 选择接入方式

先把待索引的文档放到 CNB 仓库，配置 `knowledge:update` 并确认能查到文档片段。文档站的托管位置决定接下来用哪种问答服务。 [索引配置与验收](https://vector-mcp-edge.mintimate.cn/guide/knowledge-base)

| 部署方式 | 接入方法 |
| --- | --- |
| EdgeOne Makers | 在同一项目启用 `agents/`，使用 Makers AI Gateway、会话存储和 SSE。 [托管 Agent 教程](https://vector-mcp-edge.mintimate.cn/guide/cloud-function) |
| 其他平台 | 在现有服务端接入 CNB 检索和模型。纯静态站点可接独立问答服务。 [自有后端教程](https://vector-mcp-edge.mintimate.cn/guide/self-hosted-agent) |

## 本仓库示例结构

| 目录或配置 | 职责 |
| --- | --- |
| `.cnb/pipeline/knowledge-base.yml` | 主分支推送后，通过 `knowledge:update` 建立索引 |
| `agents/chat/`、`agents/stop/` | 本站的 Makers 托管 Agent，提供会话和流式问答 |
| `cloud-functions/` | Node.js Cloud Function 提供 `/mcp` 和 `/api/v1/health` |
| `lib/cnb-knowledge.mjs` | Agent 和 MCP 共用的 CNB 检索客户端 |
| `.vitepress/theme/components/aiChat/` | 站点问答组件，显示检索进度、回答和来源 |
| `skills/` | 可独立安装的 Skill 和可移植示例 |
| `guide/`、`features/`、`slides/` | 搭建指南、架构介绍与演示文稿 |

Oh My Rime 的文档站通过 Go Cloud Function 接入独立部署的 Agent。本项目借鉴它的多轮会话和流式交互，站点在同一个 Makers 项目里直接请求 `/chat`。 [Oh My Rime 文档站](https://cnb.cool/Mintimate/rime/DocVitePressOMR) · [架构全景图](https://vector-mcp-edge.mintimate.cn/features/architecture)

## 本地运行本站

使用 Node.js 24（至少 24.11.0）和 npm。

```bash
git clone https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git
cd vector-mcp-edge
npm ci
npm run dev
```

`npm run dev` 预览静态文档。联调 MCP 和 Agent 时，先关联自己的 Makers 项目，将 `.env.example` 复制为 `.env`，填写可用的 CNB 知识库与 AI Gateway 配置，再启动本地代理。

```bash
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

在代理地址（默认 `http://127.0.0.1:8088`）点 **问 AI**。`npm run build` 把文档及演示产物输出到 `.vitepress/dist`，`npm run build:makers` 还会打包 Cloud Function 和 Agent。 [部署与验证](https://vector-mcp-edge.mintimate.cn/guide/deploy-verify)

项目使用 [MIT 协议](./LICENSE)。
