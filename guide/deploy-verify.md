# A4. 部署上线与全链路验收

**本节目标**：将 EdgeOne Makers 项目（静态站点 + `/chat` 托管 Agent + 可选 `/mcp` 云函数）部署到 Preview 或 Production 环境，并按清单完成全链路验收。

> 本页为 **路线 A（EdgeOne Makers）** 的最后一步。如果你走的是 **路线 B（自有后端）**，部署与验证请看 [B1. 服务端接入 CNB RAG](./self-hosted-agent) 与 [B2. 前端对接自有问答接口](./self-hosted-frontend)。

## 两种发布工作流

推荐首次上线先走 **方式一（CLI 手动 Preview 部署）** 快速验证环境变量与链路；稳定后切换为 **方式二（CNB Git Tag 自动部署）** 实现日常规范发布。

```mermaid
flowchart TD
    Prep["前置：在 Makers 控制台配好<br/>CNB_KNOWLEDGE_BASE_URL · TOKEN<br/>确认 Preview / Production 作用域"] --> Choice{"选择发布方式"}

    Choice -->|首次验证推荐| CLI["方式一：CLI 手动预览部署<br/>npm run deploy:makers -- -e preview"]
    Choice -->|日常规范发布| Tag["方式二：CNB 自动发布<br/>1. push main 刷新知识库<br/>2. 推 Git Tag 触发 deploy-edgeone.yml"]

    CLI --> Verify["线上全链路验收 Checklist<br/>health → mcp → chat 多轮 → stop → 网页问 AI"]
    Tag --> Verify

    style Prep fill:#fff3e0,stroke:#f57c00
    style CLI fill:#e3f2fd,stroke:#1976d2
    style Tag fill:#f3e5f5,stroke:#7b1fa2
    style Verify fill:#e8f5e9,stroke:#2e7d32
```

## 前置：核对 EdgeOne Makers 线上环境变量

在触发任何部署前，先打开 EdgeOne Makers 控制台进入你的项目设置，确认以下 3 件事：

1. **项目根目录配置生效**：使用仓库根目录的 `edgeone.json`（Node 版本 `24.11.0`，`agents.framework` 为 `openai-agents-sdk`）。
2. **CNB 变量已配置到目标环境**：分别核对 **Preview** 和 **Production** 作用域中都已填入 `CNB_KNOWLEDGE_BASE_URL` 与 `CNB_KNOWLEDGE_BASE_TOKEN`。
3. **模型网关可用**：若使用 Makers Models 托管网关，确认对应环境已开通并注入 `AI_GATEWAY_*`；若使用第三方 OpenAI 兼容网关，手动配置 `AI_GATEWAY_BASE_URL`、`AI_GATEWAY_API_KEY` 与 `AI_GATEWAY_MODEL`。
4. **站点区域一致**：国内站与国际站的项目、账号与部署令牌互不通用，请确保 CLI / 密钥仓库使用同一工作空间。

---

## 方式一：CLI 手动预览部署（推荐先跑通）

在已通过 `edgeone makers link` 关联好的项目根目录执行：

```bash
npm ci
npm run deploy:makers -- -e preview --platform skill-unknown
```

::: details 关于命令参数的说明
- `-e preview`：明确发布到预览环境，避免未经验证直接覆盖生产站点。确认预览无误后，再按项目流程发布生产环境。
- `--platform skill-unknown`：对应 `package.json` 中 `PAGES_SOURCE=skills edgeone makers deploy` 所需的来源标识参数（[Makers CLI 文档](https://pages.edgeone.ai/document/edgeone-cli)）。
- **想保留云端已配置的网关作用域**：可先运行 `npm run build:makers`，再用 `npm run deploy:makers -- .edgeone -e preview --platform skill-unknown --skip-ai-gateway-sync` 直接上传已构建产物。
:::

部署完成后，打开 CLI 输出的完整 Preview 链接（注意：Preview 环境可能启用了临时签名访问，测试时请直接打开完整链接或在具备权限的域名下用 `curl` 验证）。

---

## 方式二：通过 CNB Git Tag 自动部署（推荐日常发布）

本仓库通过 `.cnb/pipeline/deploy-edgeone.yml` 实现“**推 `main` 建知识库，打 Tag 发线上**”的解耦发布流程，避免每次改错别字都重复触发全量构建部署。

### 1. 改造流水线配置（复用本仓库必改 3 处）

打开 `.cnb/pipeline/deploy-edgeone.yml`，把下面标注的三处替换为你自己的配置：

```yaml
# .cnb/pipeline/deploy-edgeone.yml
$:
  tag_push:
    - name: "构建产物"
      imports:
        # ① 替换为你自己的 CNB 密钥仓库文件，并在其中定义 EO_SECRET（Makers 部署令牌）
        - https://cnb.cool/<你的组织>/<密钥仓库>/-/blob/main/edgeone-secret.yaml
      docker:
        image: node:24
        volumes:
          - /root/.npm:copy-on-write
      stages:
        - name: "安装依赖"
          script: npm ci
        - name: "部署流程"
          script:
            # ② 把 -n 后面的项目名替换成你自己的 EdgeOne Makers 项目名
            - PAGES_SOURCE=skills npx --no-install edgeone makers deploy --platform skill-unknown -n <你的项目名> -t "$EO_SECRET"
```

同时检查根目录 `.cnb.yml`：**③ 移除原作者的 `- .cnb/pipeline/sync-github.yml`**（或换成你自己的镜像配置）。

::: warning CNB 密钥仓库权限避坑
如果你的密钥 YAML 文件配置了 `allow_events` 或 `allow_branches` 白名单，必须放行 `tag_push` 事件以及对应的标签模式（例如 `v*`），否则流水线会在读取 `EO_SECRET` 时失败。详见 [CNB 文件引用权限](https://docs.cnb.cool/zh/build/file-reference.html)。
:::

### 2. 推送版本标签触发部署

先推送 `main` 分支并确认 CNB 知识库向量化成功，再从远端 `main` 最新提交打一个未使用过的版本标签并推送（[CNB Tag 触发规则](https://docs.cnb.cool/zh/build/trigger-rule.html#tag-shi-jian)）：

```bash
git fetch origin main
git tag v1.0.0 origin/main
git push origin refs/tags/v1.0.0
```

在 CNB 仓库的 **云原生构建** 中等待 `tag_push` 流水线变为绿色成功。

---

## 线上全链路验收清单

将 `SITE` 替换为你部署成功的真实域名，按顺序逐项验收：

### 1. 验收 Cloud Function 健康检查与 MCP（如已启用 [A2](./makers-mcp)）

```bash
SITE='https://<你的域名>'

# ① 健康检查 → 预期返回 {"status":"ok","message":"MCP service is running"}
curl -fsS "$SITE/api/v1/health"

# ② MCP 服务发现 → 预期返回 server 名称与工具清单
curl -fsS "$SITE/mcp"

# ③ MCP 工具调用 → 预期返回匹配文档片段与 Source 链接
curl -fsS "$SITE/mcp" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"query_knowledge_base","arguments":{"query":"你的文档问题","top_k":3}}}'
```

### 2. 验收 `/chat` 多轮会话与 `/stop` 中止

```bash
CONVERSATION_ID=$(uuidgen)

# ① 首轮问答 → 检查 SSE 中包含 tool_call、tool_result(status=ok)、ai_response 来源链接及 [DONE]
curl -N "$SITE/chat" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d '{"message":"你的文档里一个具体问题？"}'

# ② 追问验证多轮记忆 → 沿用同一个 CONVERSATION_ID
curl -N "$SITE/chat" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d '{"message":"请用一句话总结你刚才回答的重点"}'
```

如需验证停止接口，在某次长回答仍在输出时，在另一终端运行：

```bash
curl -fsS "$SITE/stop" \
  -H 'Content-Type: application/json' \
  -H "makers-conversation-id: $CONVERSATION_ID" \
  -d "{\"conversation_id\":\"$CONVERSATION_ID\"}"
```

预期返回 `{"status":"aborting","conversation_id":"..."}` 且前一个流式请求立即终止。

### 3. 浏览器最终检查 Checklist

- [ ] 打开站点首页和任意文档页，静态资源与深浅色主题正常。
- [ ] 点击右上角 **问 AI**，问一条已知文档问题，状态栏正确显示检索成功条数。
- [ ] 回答中的来源链接可以正常点击打开对应文档，没有幻觉链接。
- [ ] 点击 **新对话** 后上下文重置，不会串扰上一轮对话。
- [ ] 如已启用 `/mcp`，在 Cursor / VS Code / Cherry Studio 中添加 `$SITE/mcp` 能列出并成功调用 `query_knowledge_base`。

---

**恭喜完成路线 A 全部搭建！** 接下来你可以：
- 给 MCP 和 Agent 增加更多自定义工具 → [扩展 MCP 与 Agent 工具](./extend-tools)
- 调优分块质量、检索参数与安全配置 → [最佳实践](./best-practices)
- 遇到异常按层排查 → [故障排查](./troubleshooting)
