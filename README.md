<div align="center">

<img src="./public/favicon.svg" alt="VitePress MCP 智能检索" width="128" height="128" />

<h1>VitePress MCP 智能检索</h1>

<p>基于 CNB 向量知识库与 EdgeOne Makers，为文档站点提供 MCP 语义检索与网页问答 Agent。</p>

<p>
  <strong><a href="https://vector-mcp-edge.mintimate.cn/">在线文档</a></strong> ·
  <strong><a href="https://vector-mcp-edge.mintimate.cn/guide/">搭建教程</a></strong> ·
  <strong><a href="https://vector-mcp-edge.mintimate.cn/features/mcp-endpoint">MCP 体验</a></strong> ·
  <strong><a href="https://vector-mcp-edge.mintimate.cn/features/slides">演示文稿</a></strong>
</p>

<p>
  <a href="#文档内容">文档内容</a> ·
  <a href="#安装-skills">安装 Skills</a> ·
  <a href="#选择接入方式">选择接入方式</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#联调验证">联调验证</a> ·
  <a href="#构建部署">构建部署</a> ·
  <a href="#仓库结构">仓库结构</a>
</p>

</div>

本项目是一个可运行的实战教程仓库，演示如何在 **CNB** 自动构建文档向量知识库，并在同一个 **EdgeOne Makers** 项目里一体化部署 VitePress 文档站、`/mcp` 检索端点与 `/chat` 托管问答 Agent。访客点开导航栏的 **问 AI** 即可流式提问并获得来源链接，外部 AI 客户端也可通过标准 MCP 协议接入同一份知识库。VitePress、Docusaurus 等其他文档项目也可以接入，问答服务既可托管在 Makers，也可接入自有后端。

## 文档内容

| 阅读入口 | 可以读到 |
| --- | --- |
| [上手体验](https://vector-mcp-edge.mintimate.cn/features/) | 项目能力概览、方案演进对比与在线体验说明 |
| [搭建教程](https://vector-mcp-edge.mintimate.cn/guide/) | 从托管到 CNB、知识库向量化、Makers 托管 Agent 到部署验证的完整主线 |
| [架构全景图](https://vector-mcp-edge.mintimate.cn/features/architecture) | CNB 向量化流水线、Cloud Function `/mcp` 与 Makers Agent `/chat` 协同架构 |
| [MCP 端点体验](https://vector-mcp-edge.mintimate.cn/features/mcp-endpoint) | Cherry Studio、Claude 等外部客户端接入本站 `/mcp` 的配置方式 |
| [演示文稿](https://vector-mcp-edge.mintimate.cn/features/slides) | 基于 Slidev 构建的在线分享幻灯片 |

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

已有问答接口的项目也可以单独安装前端 Skill。`npx skills` 默认安装到当前项目，可以用 `--agent` 选择目标 Agent。 [skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)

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

## 快速开始

环境要求：Node.js 24（至少 `24.11.0`）与 npm。

```bash
git clone https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git
cd vector-mcp-edge
npm ci
npm run dev
```

`npm run dev` 仅用于预览静态文档。如需本地联调 MCP 与网页问答 Agent：

1. 关联你的 EdgeOne Makers 项目；
2. 将 `.env.example` 复制为 `.env`，填入可用的 `CNB_KNOWLEDGE_BASE_URL`、`CNB_KNOWLEDGE_BASE_TOKEN` 与 AI Gateway 配置；
3. 启动 Makers 本地开发代理：

```bash
npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync
```

启动后访问 CLI 输出的代理地址（默认 `http://127.0.0.1:8088`），点击页面导航栏的 **问 AI** 即可体验完整流式问答。

## 联调验证

在本地或线上环境，可通过以下接口逐项验证服务链路：

```bash
# 1. 检查云函数健康状态
curl http://127.0.0.1:8088/api/v1/health

# 2. 检查 Agent 流式问答输出（SSE）
curl -N http://127.0.0.1:8088/chat \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $(uuidgen)" \
  -d '{"message":"如何给 VitePress 文档配置 CNB 知识库？"}'
```

外部 AI 客户端接入 `/mcp` 端点的配置方式，请参考 [MCP 端点与客户端配置](https://vector-mcp-edge.mintimate.cn/features/mcp-endpoint)。

## 构建部署

### 构建命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 构建 Slidev 演示文稿与 VitePress 静态站点，输出到 `.vitepress/dist` |
| `npm run build:docs` | 仅构建 VitePress 文档站 |
| `npm run build:makers` | 完整构建静态站点、Node.js Cloud Function 与托管 Agent |

### 上线步骤

1. **构建 CNB 知识库**：将仓库托管至 CNB，推送主分支触发 `.cnb/pipeline/knowledge-base.yml` 向量化流水线，并确认知识库可正常检索。
2. **配置 Makers 环境变量**：在 EdgeOne Makers 项目中配置 `CNB_KNOWLEDGE_BASE_URL` 与具有仓库读取权限的 `CNB_KNOWLEDGE_BASE_TOKEN`。若使用 CNB 自动部署，请将 `.cnb/pipeline/deploy-edgeone.yml` 中的密钥引用替换为自己的密钥仓库并提供 `EO_SECRET`。
3. **发布并验证**：部署 Makers 项目后，依次验证 `/api/v1/health`、`/mcp` 与 `/chat`。完整排查流程见 [Makers 与托管 Agent 指南](https://vector-mcp-edge.mintimate.cn/guide/cloud-function) 与 [部署与验证](https://vector-mcp-edge.mintimate.cn/guide/deploy-verify)。

## 仓库结构

| 目录或配置 | 职责 |
| --- | --- |
| `.cnb/pipeline/knowledge-base.yml` | 主分支推送后，通过 `knowledge:update` 对站点 Markdown 切片并建立向量索引 |
| `.cnb/pipeline/deploy-edgeone.yml` | CNB 自动构建并部署项目到 EdgeOne Makers |
| `agents/chat/`、`agents/stop/` | 基于 OpenAI Agents SDK 与 Makers AI Gateway 的多轮会话及流式问答 Agent |
| `cloud-functions/` | Node.js Cloud Function，提供 `/mcp` 与 `/api/v1/health` 接口 |
| `lib/cnb-knowledge.mjs` | Agent 与 MCP 共用的 CNB 知识库检索客户端 |
| `.vitepress/theme/components/aiChat/` | 同域调用 `/chat` 与 `/stop` 的网页问答抽屉，支持检索轨迹、Markdown 排版与 Token 统计 |
| `skills/` | 可独立安装的 Skill 与可移植示例 |
| `guide/`、`features/`、`slides/` | 搭建教程、架构方案说明与 Slidev 演示文稿 |
| `edgeone.json` | EdgeOne Makers 构建配置与 OpenAI Agents SDK 运行时声明 |

## 致谢与协议

本项目的网页多轮会话与流式交互设计借鉴了 [Oh My Rime 文档站](https://cnb.cool/Mintimate/rime/DocVitePressOMR)，并进一步将静态文档、MCP 与 Agent 统一托管在同一个 EdgeOne Makers 项目中。

项目遵循 [MIT 协议](./LICENSE) 开源。
