# 故障排查

遇到“问 AI 报错”“回答胡编乱造”“MCP 连不上”时，**不要一上来就盲改前端或提示词**。按数据流动方向从底向上做 **4 层分段隔离**，通常 2 分钟就能定位真正出问题的环节。

## 4 层排查定位图

```mermaid
flowchart TD
    Start["出现问答或 MCP 异常"] --> L1{"第一层：直连 CNB API<br/>curl GET 能否查到预期文档？"}
    L1 -->|空数组 / 401 / 403| F1["👉 排查 CNB 索引与令牌<br/>流水线状态 · include 规则 · repo-code:r"]
    L1 -->|正常召回 chunk 和 url| L2{"第二层：直连服务端<br/>curl /chat 或 /api/chat 正常吗？"}

    L2 -->|400 / 503 / 无 tool_call| F2["👉 排查 Agent / 后端与环境变量<br/>请求头 · 作用域 · 网关兼容性"]
    L2 -->|服务端返回正常| L3{"异常出在外部客户端<br/>还是网页端？"}

    L3 -->|Cursor / Claude 等连不上| F3["👉 排查 MCP 端点层<br/>/api/v1/health · /mcp · 客户端 JSON 格式"]
    L3 -->|网页端无响应 / 没来源| F4["👉 排查网页前端层<br/>代理端口 8088 · SSE/JSON 解析 · CORS"]

    style Start fill:#f3e5f5,stroke:#7b1fa2
    style F1 fill:#e8f5e9,stroke:#388e3c
    style F2 fill:#fff3e0,stroke:#f57c00
    style F3 fill:#e3f2fd,stroke:#1976d2
    style F4 fill:#ffebee,stroke:#c62828
```

---

## 一、CNB 索引与召回层

### 1.1 直连 CNB 检索返回空数组 `[]`
**可能原因**：
- 刚推送文档，“向量化数据”流水线尚未跑完或失败；
- `.cnb.yml`（或 `.cnb/pipeline/knowledge-base.yml`）的 `include` / `exclude` 没覆盖到目标文件；
- 查询词过短（如单个词）或语义过于宽泛。

**排查步骤**：
1. 打开 CNB 仓库的 **云原生构建**，确认最近一次 `knowledge:update` 阶段为绿色成功，且仓库代码页已出现绿色 **知识库** 按钮。
2. 检查 `include` 路径是否与真实目录一致（例如文档在 `docs/` 下却写了 `guide/**.md`）。
3. 按 [验证检索](./knowledge-base#验证检索) 用文档中**原封不动的长标题或特有术语**重试。

### 1.2 CNB API 返回 `HTTP 401` 或 `HTTP 403`
**可能原因**：
- 请求头缺少 `Bearer ` 前缀（现行接口需 `Authorization: Bearer $CNB_TOKEN`）；
- 令牌已过期、未勾选 `repo-code` 只读权限，或“资源范围”未涵盖当前仓库。

**排查步骤**：前往 [CNB 访问令牌](https://cnb.cool/profile/token) 核对或重新创建具备目标仓库 `repo-code:r` 权限的令牌，先用 `curl` 单独跑通后再写入服务端环境变量。

---

## 二、Makers Agent / 自有后端与环境变量层

### 2.1 回答看似流畅，但没有文档依据或出现幻觉链接
**排查顺序**：
1. 先按第一层确认 CNB 本身能召回该问题。
2. 再用 `curl` 直接调用问答接口：
   - **路线 A（Makers）**：查看 SSE 流中是否出现 `tool_call` 和 `tool_result (status: "ok")`。如果完全没触发工具调用，检查所选模型是否支持 Tool Calling，以及 `agents/chat/index.ts` 的 `INSTRUCTIONS` 和工具注册是否正常。
   - **路线 B（自有后端）**：检查服务端是否在调用模型前先查了 CNB，确认返回的 JSON 中 `sources` 是否非空。
3. 如果服务端返回的来源正确、但网页没展示，跳至第四层排查前端渲染。

### 2.2 `/chat` 返回 `HTTP 503` 或提示环境变量缺失
**可能原因**：
- Makers 控制台中缺少 `CNB_KNOWLEDGE_BASE_URL`、`CNB_KNOWLEDGE_BASE_TOKEN`、`AI_GATEWAY_API_KEY` 或 `AI_GATEWAY_BASE_URL` 中的某一项；
- 变量只填在了 **Production**，而你正在访问 **Preview** 预览环境（或反之）；
- 本地联调执行 `npm run dev:makers` 时没加 `--skip-env-sync --skip-ai-gateway-sync`，导致云端空配置覆盖了本地 `.env`。

**排查步骤**：对照 [Makers 服务端环境变量](./cloud-function#配置服务端环境变量) 或 [自有后端环境变量](./self-hosted-agent#准备-cnb-和模型) 逐项核对变量名、非空值和环境作用域，修改后重新部署使其生效。

### 2.3 `/chat` 返回 `HTTP 400`
**可能原因**：请求缺少 `makers-conversation-id` 请求头或请求体 `message` 为空。

**排查步骤**：
1. 在浏览器 Network 面板确认请求头带有 `makers-conversation-id`（36 位 UUID）。
2. 确认访问的是 Makers 代理端口（默认 `http://127.0.0.1:8088`）而非 VitePress 裸静态端口（`5173`）。

### 2.4 本地预览正常，线上构建或部署失败
**可能原因**：
- 本地 Node 版本与 `edgeone.json` 里的 `nodeVersion`（`24.11.0`）不一致；
- CNB 自动部署流水线的密钥仓库未放行 `tag_push` 事件，或仍残留原作者的 `sync-github.yml` 引用；
- `buildCommand` 尝试构建 `slides/` 但未安装对应工作区依赖。

**排查步骤**：
1. 在本地先跑一次 `npm ci && npm run build:makers` 复现构建错误。
2. 如使用 CNB 自动部署，检查 `.cnb.yml` 和 `.cnb/pipeline/deploy-edgeone.yml` 的 `imports` 密钥仓库权限（`allow_events` 需含 `tag_push`）与 `-n <项目名>`。

---

## 三、MCP 端点层

### 3.1 部署成功但 `/mcp` 返回 404 或无响应
**可能原因**：
- 文件不在根目录 `cloud-functions/mcp.js`（Makers 按文件路径注册路由）；
- 修改完文件后尚未重新发布到目标环境。

**排查步骤**：
1. 先用 `curl -i https://<你的域名>/api/v1/health` 验证 Node Cloud Function 整体是否生效。
2. 再用 `curl -i https://<你的域名>/mcp` 检查状态码与返回 JSON，核对部署日志中是否识别了 `cloud-functions/mcp.js`。

### 3.2 `tools/list` 正常，但 `tools/call` 报错
**可能原因**：
- JSON-RPC 请求体缺少 `jsonrpc: "2.0"`、`method: "tools/call"` 或 `params.name` 拼写不一致；
- 缺少必填参数 `arguments.query`；
- 云函数访问 CNB 上游失败（此时返回体中 `result.isError` 为 `true`，并附带具体错误信息）。

### 3.3 外部 AI 客户端（Cursor / Cherry Studio 等）连不上 MCP
**可能原因**：
- URL 填错（漏了 `/mcp` 或用了未开放签名的 Preview 临时链接）；
- 传输类型配置错误（应为 `streamable-http`，注意 Cherry Studio 需用 `baseUrl` + `type` 字段而非 `url` + `transport`）；
- 客户端缓存了旧配置未重启。

**排查步骤**：先在终端用 [A2 的本地验证命令](./makers-mcp#本地验证-mcp-与健康检查) 验证服务端正常，再核对客户端 JSON 字段并重启客户端。

---

## 四、网页前端与交互层

### 4.1 本地点“问 AI”一直报错或返回 404
**最常见原因**：访问了 `npm run dev` 启动的 VitePress 静态端口（`http://localhost:5173`），该端口没有 `/chat` 和 `/stop` 路由。请改用 `npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync` 并访问输出的 `http://127.0.0.1:8088`。

### 4.2 点击“停止生成”无效
**排查步骤**：确认 `/stop` 请求体传入 `{ "conversation_id": "<UUID>" }`，**且** `makers-conversation-id` 请求头携带完全一致的 UUID（`agents/stop/index.ts` 会校验两者一致后才调用 `abortActiveRun`）。

### 4.3 自有后端（路线 B）浏览器报 CORS 跨域错误
**排查步骤**：优先通过 Nginx / Vercel `rewrites` 做同域反向代理 `/api/chat`；如果必须跨域名请求，确认服务端返回了精确的 `Access-Control-Allow-Origin: https://<你的文档域名>` 并放行了 `OPTIONS` 预检与 `Content-Type` 头。
