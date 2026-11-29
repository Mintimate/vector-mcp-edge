# CNB 知识库 RAG Skills

这套 Skills 帮助编码 Agent 为 VitePress、Docusaurus 等文档站接入 CNB 知识库。可以从 `cnb-docs-rag` 开始完整接入，也可以按需配置索引、问答服务、网页入口或 MCP。

## 安装

一键全局安装本目录中的所有 Skills。

```bash
npx --yes skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills --skill '*' -g -y
```

安装到当前项目时，去掉 `-g`。已有问答接口时，可在文档项目中单独安装前端 Skill。用 `--agent` 可指定目标 Agent。 [Skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)

```bash
npx skills add https://cnb.cool/shenzhen/lecturer/vector-mcp-edge/-/tree/main/skills --skill cnb-docs-chat
```

## 技能清单

| Skill | 用途 |
| --- | --- |
| [`cnb-docs-rag`](./cnb-docs-rag/SKILL.md) | 检查项目现状并串起索引、服务端接入、前端和验证 |
| [`cnb-docs-index`](./cnb-docs-index/SKILL.md) | 合并 CNB 知识库流水线并验证文档召回 |
| [`cnb-rag-makers`](./cnb-rag-makers/SKILL.md) | 接入 EdgeOne Makers 托管 Agent |
| [`cnb-rag-backend`](./cnb-rag-backend/SKILL.md) | 把 CNB 检索接入自有后端或独立问答服务 |
| [`cnb-docs-chat`](./cnb-docs-chat/SKILL.md) | 把已有问答 API 接到文档站，显示回答和来源 |
| [`cnb-docs-mcp`](./cnb-docs-mcp/SKILL.md) | 为编辑器等 MCP 客户端提供文档检索工具 |
| [`cnb-rag-diagnostics`](./cnb-rag-diagnostics/SKILL.md) | 分段排查索引、检索、模型调用和前端渲染 |

## 使用示例

完整接入时，可以把下面的任务交给编码 Agent。

> 用 `cnb-docs-rag` 给这个文档站接入 CNB 知识库问答。沿用现有部署和流水线，先验证能召回一篇已知文档，再接问答和来源链接。

## CNB 官方辅助技能

配置 CNB 流水线时，也可以一键全局安装 CNB 官方 Skills。 [CNB Skills README](https://cnb.cool/cnb/skills/cnb-skill)

```bash
npx skills add https://cnb.cool/cnb/skills/cnb-skill.git -g -y
```

也可以只在当前项目中安装流水线和文档查询 Skill。

```bash
npx skills add https://cnb.cool/cnb/skills/cnb-skill.git --skill cnb-pipeline --skill cnb-docs
```
