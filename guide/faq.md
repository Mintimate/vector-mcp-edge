# 常见问题 FAQ

## 1. 我的项目不是 VitePress（比如 Docusaurus / MkDocs），能用这套教程吗？
可以。CNB 知识库直接索引仓库里的 Markdown / MDX 源文件，与文档框架无关。
- 如果站点部署在 EdgeOne Makers：按 [A1](./cloud-function) 保留你原有的 `buildCommand` 与 `outputDirectory`，只追加 `agents/` 和 `cloud-functions/`，前端按 [A3 的接口约定](./ai-assistant#接口约定) 对接即可。
- 如果站点托管在其他平台：直接走 **路线 B**（[B1 自有后端](./self-hosted-agent) → [B2 前端对接](./self-hosted-frontend)）。

## 2. 想省事，可以直接让 AI 编码助手帮我接入吗？
可以。仓库内置了 7 个专项 Skill，只需一条命令全局安装后把现成 Prompt 交给 Claude Code / Cursor / Codex / Antigravity 即可。详见 [用 AI Skills 自动接入](./skills-setup)。

## 3. MCP 和托管 Agent 在同一个 Makers 项目里如何分工？
- **Node Cloud Function（`/mcp`）**：面向 Cursor、VS Code、Claude Desktop 等外部 AI 工具，只负责标准 MCP 检索协议，不消耗你的模型网关额度。
- **托管 Agent（`/chat`、`/stop`）**：面向文档站网页访客，通过 Makers AI Gateway 调用模型、通过 Makers Store 持久化多轮会话，并流式返回带来源的答案。
- 两者共享同一份 CNB 知识库与 `lib/cnb-knowledge.mjs` 查询逻辑。

## 4. `CNB_KNOWLEDGE_BASE_TOKEN` 需要手动配置吗？
需要。在 CNB 云原生开发或流水线内部会自动注入临时 `CNB_TOKEN`，但部署到 EdgeOne Makers 或自有后端的线上运行时无法自动获取，必须先在 [CNB 访问令牌](https://cnb.cool/profile/token) 创建具备 `repo-code:r` 只读权限的令牌，再填入服务端环境变量。

## 5. `AI_GATEWAY_*` 变量必须手动上传吗？
- **线上 Makers 环境**：在 `edgeone.json` 声明 `agents.framework` 后，Makers 平台可为托管 Agent 注入 AI Gateway 凭据；`AI_GATEWAY_MODEL` 留空时默认使用 `@makers/deepseek-v4-flash`（详见 [Makers Models 接入](https://pages.edgeone.ai/document/makers-models-integration)）。
- **本地联调或第三方模型网关**：在本地 `.env` 或 Makers 控制台手动填入 `AI_GATEWAY_BASE_URL`、`AI_GATEWAY_API_KEY` 与 `AI_GATEWAY_MODEL`。

## 6. 为什么本地执行 `npm run dev` 后点“问 AI”没反应？
`npm run dev` 只启动了 VitePress 静态开发服务器（5173 端口），不包含 `agents/` 和 `cloud-functions/` 路由。本地完整联调请先执行 `edgeone makers link`，再运行 `npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync` 并访问代理端口（默认 `http://127.0.0.1:8088`）。

## 7. 多轮对话历史保存在哪里？
路线 A 中，Makers Store 通过 `context.store.openaiSession(conversationId)` 自动持久化每段对话。网页前端为每次新对话生成 UUID 并通过 `makers-conversation-id` 请求头传递，刷新页面或点击 **新对话** 时生成新 ID，开启全新上下文。

## 8. `top_k` 设置多少合适？如何判断检索质量变差？
建议从 `3`~`5` 起步。如果发现同类问题命中率下降、返回片段偏题或用户频繁追问同一基础问题，优先检查：
1. 文档标题是否语义清晰、是否把过时归档页纳入了 `exclude`；
2. 用 [验证检索](./knowledge-base#验证检索) 直接观察 `score` 和 `chunk` 内容；
3. 按需微调 `agents/chat/_knowledge.ts` 的工具描述和检索词策略。
