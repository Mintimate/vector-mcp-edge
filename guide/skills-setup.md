# 用 AI Skills 自动接入

如果你平时使用 **Claude Code、Cursor、Codex、Antigravity** 等支持 Agent Skills 的编码工具，无需手动逐个复制文件。本仓库自带 7 个专项 Skill，可以让编码 Agent 自动识别你的文档站结构（VitePress、Docusaurus 等）与现有部署方式，按顺序完成索引、服务端、前端与诊断验证。

## Skill 协作流程

安装后只需调用总入口 `cnb-docs-rag`，它会先检查当前项目现状，再按需串联对应子 Skill：

```mermaid
flowchart TD
    Entry["cnb-docs-rag<br/>总入口：检查项目现状与路由规划"] --> Index["cnb-docs-index<br/>合并 .cnb.yml 流水线并验证召回"]
    Index --> Choice{"目标站点部署方式"}
    Choice -->|EdgeOne Makers| Makers["cnb-rag-makers<br/>配置 agents/ · AI Gateway · Preview 验证"]
    Choice -->|其他平台 / 自有后端| Backend["cnb-rag-backend<br/>接入已有后端或独立 Node 问答服务"]
    Makers --> Chat["cnb-docs-chat<br/>前端挂载问答与来源链接"]
    Backend --> Chat
    Chat --> Optional["cnb-docs-mcp（可选）<br/>暴露 /mcp 供外部 AI 客户端检索"]
    Chat -.->|召回异常 / 报错时| Diag["cnb-rag-diagnostics<br/>按 4 层分段定位故障"]

    style Entry fill:#f3e5f5,stroke:#7b1fa2
    style Index fill:#e8f5e9,stroke:#388e3c
    style Makers fill:#e8f5e9,stroke:#2e7d32
    style Backend fill:#e1f5fe,stroke:#0277bd
    style Chat fill:#fff3e0,stroke:#f57c00
    style Optional fill:#fff8e1,stroke:#f9a825
    style Diag fill:#ffebee,stroke:#c62828
```

## 第一步：安装 Skills

### 一键全局安装全部 7 个 Skill（推荐）

在任意终端执行：

```bash
npx --yes skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills -g -y
```

### 按需安装单个 Skill 到当前项目

如果你只需要某一个环节（例如后端已经就绪，只想给文档站接前端问答组件），去掉 `-g` 并通过 `--skill` 指定：

```bash
npx skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills --skill cnb-docs-chat
```

> 可配合 `--agent` 指定目标工具，详见 [Skills CLI 命令文档](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)。

### 可选：顺手安装 CNB 官方辅助 Skills

编写复杂 `.cnb.yml` 流水线或查阅 CNB 平台文档时，建议一并安装 CNB 官方 Skills（[CNB Skills 仓库](https://cnb.cool/cnb/skills/cnb-skill)）：

```bash
npx skills add https://cnb.cool/cnb/skills/cnb-skill.git -g -y
```

## 7 个 Skill 职责一览

| Skill | 作用 | 什么时候单独调用 |
| --- | --- | --- |
| `cnb-docs-rag` | 完整编排：检查目录、规划路线、串联索引/服务端/前端并端到端验收 | 从零给一个文档站接入全套问答能力 |
| `cnb-docs-index` | 合并 CNB `knowledge:update` 流水线，用真实术语验证召回结果 | 只需要先跑通 CNB 知识库索引 |
| `cnb-rag-makers` | 配置 EdgeOne Makers 托管 Agent、环境变量与 Preview 预览验证 | 文档站部署在 EdgeOne Makers |
| `cnb-rag-backend` | 在已有服务端或独立 Node 服务中接入 CNB 检索与模型生成 | 文档站部署在 Vercel / GitHub Pages / 自有服务器 |
| `cnb-docs-chat` | 在网页端对接 `/chat`（SSE）或 `/api/chat`（JSON）并安全渲染来源链接 | 问答接口已上线，只需接前端 UI |
| `cnb-docs-mcp` | 搭建并验证标准 Streamable HTTP `/mcp` 端点 | 需要给 Cursor / Claude / VS Code 暴露检索工具 |
| `cnb-rag-diagnostics` | 按“CNB 召回 → 服务端 → MCP → 前端”分段定位故障 | 问答没依据、空结果、503 或前端不显示来源 |

## 第二步：直接复制 Prompt 交给编码 Agent

在你的文档项目根目录打开编码 Agent，按当前场景复制下面对应的提示词即可：

::: code-group

```text [完整接入（自动选路线）]
用 cnb-docs-rag 给这个文档站接入 CNB 知识库问答。
要求：
1. 沿用我现有的文档目录、部署方式和流水线配置，不破坏原有站点构建；
2. 先帮我配置并验证 CNB 知识库能召回一篇已知文档；
3. 再接入问答服务端和带来源链接的网页端入口，并在本地跑通验证。
```

```text [仅接入 EdgeOne Makers 托管 Agent]
用 cnb-rag-makers 给当前 EdgeOne Makers 文档项目接入 CNB 托管 Agent。
CNB 知识库已完成向量化，请保留原有 edgeone.json 构建配置，配置 /chat、/stop 与本地联调步骤。
```

```text [仅接入自有后端 + 前端]
用 cnb-rag-backend 和 cnb-docs-chat 给当前文档站接入 CNB RAG 问答。
不要切换我的静态托管平台，请在服务端提供 POST /api/chat（返回 answer 和 sources），并在前端挂载问答入口。
```

```text [线上/本地出问题时排查]
用 cnb-rag-diagnostics 排查当前项目的 CNB RAG 问答异常：
现象是「<描述你的现象，例如回答没有引用文档来源 / /chat 返回 503>」。
请按 CNB 召回 → 服务端日志与环境变量 → 前端渲染的顺序逐段验证。
```

:::

## 交给 Agent 后你需要做的事

即使使用 Skills，出于安全边界，以下三项仍需要你亲自完成或确认：

1. **创建并保管密钥**：在 CNB 创建具备 `repo-code:r` 权限的访问令牌，以及准备模型 API Key（绝不要将真实密钥写入 Git 仓库）。
2. **确认部署授权**：执行 `edgeone makers link` 或预览/生产部署前，核对关联的账号、项目名和环境作用域（Preview / Production）。
3. **用业务真题验收**：用你文档里特有的术语测试提问，确认回答既基于文档片段，又能点击打开正确的来源链接。

---

**想了解每一步背后的具体原理和手动操作？**
- 想直接体验本仓库完整模板：[快速开始：跑通本模板](./getting-started)
- 想从零手动搭建：[1. 托管文档到 CNB](./deploy-cnb)
