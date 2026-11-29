# 2. 向量化配置与检索验证

**本节目标**：配置 CNB `knowledge:update` 流水线把文档切片并向量化，申请只读访问令牌，并用 `curl` 验证能准确召回你文档里的内容。

**完成本节后，你会拿到后续所有路线必备的两个凭据**：
- `CNB_KNOWLEDGE_BASE_URL`
- `CNB_KNOWLEDGE_BASE_TOKEN`

## 向量化与查询链路

```mermaid
flowchart LR
    Push["git push 到默认分支"] --> Pipe["CNB 流水线<br/>knowledge:update"]
    Pipe --> Chunk["按 include / exclude 规则<br/>切片 + Embedding"]
    Chunk --> Index[("CNB 向量知识库")]
    Token["个人访问令牌<br/>repo-code:r 只读"] --> Query["GET /-/knowledge/base/query"]
    Query --> Index
    Index --> Result["JSON 数组<br/>chunk · score · metadata.url"]

    style Push fill:#e3f2fd,stroke:#1976d2
    style Pipe fill:#fff3e0,stroke:#f57c00
    style Index fill:#e8f5e9,stroke:#388e3c
    style Result fill:#e8f5e9,stroke:#2e7d32
```

## 第一步：配置 `.cnb.yml` 知识库流水线

按仓库的实际默认分支（示例为 `main`）和文档目录配置 `knowledge:update`。

- **如果你是全新配置**：在仓库根目录新建 `.cnb.yml`；
- **如果仓库已有 `.cnb.yml`**：沿用原有结构，检查是否已存在 `knowledge:update`，将下面的 `stages` 合并进去即可；
- **如果你复用本模板仓库**：根目录 `.cnb.yml` 已通过 `include` 引用了 `.cnb/pipeline/knowledge-base.yml`，直接修改该文件中的 `include` / `exclude` 即可。

```yaml
# .cnb.yml（示例：默认分支 main，文档源文件位于 docs/ 目录）
main:
  push:
    - name: 向量化数据
      stages:
        - name: build knowledge base
          type: knowledge:update
          options:
            include: ["docs/**/*.md", "docs/**/*.mdx"]
            exclude: ["docs/internal/**", "docs/archive/**"]
            issueSyncEnabled: false
```

### 常用参数说明

| 参数 | 作用 | 注意事项 |
| --- | --- | --- |
| `include` | 指定要纳入索引的文件 glob 规则 | 与公开可访问的文档目录保持一致；支持的格式见 [CNB knowledge:update 文档](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html) |
| `exclude` | 排除历史归档、草稿、内部文档或生成文件 | 本站排除了 `features/solution-rag.md`、`features/solution-mcp.md`、`guide/mcp-server.md`，避免旧方案污染问答结果 |
| `issueSyncEnabled` | 是否把仓库 Issue 一并同步进知识库 | 纯文档站建议设为 `false`，避免未解决的讨论干扰标准答案 |

> 修改已有知识库的 `include` / `exclude` 规则可能触发全量重建索引，推送后请在“云原生构建”中观察该次构建是否成功结束。

提交并推送到默认分支后，前往 CNB 仓库的 **云原生构建** 查看“向量化数据”流水线变为绿色成功。成功后，仓库代码页右上角会出现绿色的 **知识库** 按钮：

![CNB 仓库出现知识库按钮](./assets/cnb-knowledge-base-button.webp)

## 第二步：创建只读访问令牌（`CNB_TOKEN`）

外部服务端（EdgeOne Makers 或自有后端）调用知识库 API 时需要携带访问令牌。

1. 打开 [CNB 个人设置 → 访问令牌](https://cnb.cool/profile/token)，点击 **添加访问令牌**。
2. 填写令牌名称、到期时间，并建议在“资源范围”中限定为**指定仓库**或**指定组织**（最小权限原则）。
3. 在下方“授权范围”中，展开 `repo`，为 **`repo-code` 勾选「只读」**（`repo-code:r`）。
4. 生成后立即复制保存，页面关闭后将无法再次查看完整明文。

![在 CNB 创建具备 repo-code 只读权限的访问令牌](./assets/cnb-token-generate.webp)

::: tip 流水线内临时测试
如果你在 CNB 云原生开发或流水线内部做验证，环境里会自动注入 `CNB_TOKEN`，无需手动生成；但线上托管服务（Makers / 自有后端）必须使用上面创建的个人访问令牌。
:::

## 验证检索

在本地终端导入刚刚生成的令牌，选一个**你的文档里独有的标题或专业术语**发起一次真实查询：

```bash
export CNB_TOKEN='<粘贴你刚创建的只读令牌>'
REPO_SLUG='your-group/my-docs'

curl -fsS --get "https://api.cnb.cool/${REPO_SLUG}/-/knowledge/base/query" \
  -H "Authorization: Bearer $CNB_TOKEN" \
  -H 'Accept: application/json' \
  --data-urlencode 'query=你的文档中特有的术语' \
  --data-urlencode 'top_k=5'
```

### 预期响应示例

正常情况下，API 会返回一个 JSON 数组，按相关性分数 `score` 降序排列：

```json
[
  {
    "score": 0.8924,
    "chunk": "# 知识库向量化\n\nCNB 流水线会把文档切片并写入向量索引...",
    "metadata": {
      "name": "knowledge-base",
      "path": "guide/knowledge-base.md",
      "url": "https://cnb.cool/your-group/my-docs/-/blob/main/guide/knowledge-base.md",
      "position": 0
    }
  }
]
```

### 验收检查与常见报错

| 现象 | 判断与处理 |
| --- | --- |
| 返回非空 JSON 数组，`chunk` 与提问相关且 `metadata.url` 指向预期文档 | ✅ **验证通过！** 可以进入下一阶段 |
| 返回 `[]`（空数组） | 先看“云原生构建”里 `knowledge:update` 是否成功；再检查 `.cnb.yml` 的 `include` 路径是否匹配了你的真实目录；换一个文档里的完整标题重试 |
| 返回 `HTTP 401` 或 `HTTP 403` | 检查请求头是否带有 `Bearer ` 前缀、令牌是否过期、是否勾选了 `repo-code:r` 只读权限以及资源范围是否包含目标仓库 |

更多查询参数说明可查阅 [CNB 知识库查询 API](https://api.cnb.cool/#/operations/QueryKnowledgeBase) 与 [CNB 知识库文档](https://docs.cnb.cool/zh/ai/knowledge-base.html)。

---

## 下一步：记录凭据并选择接入路线

记下你刚验证通过的两个服务端环境变量值（**切勿提交到 Git 仓库，也不要暴露到前端浏览器**）：

```dotenv
CNB_KNOWLEDGE_BASE_URL=https://api.cnb.cool/<你的仓库slug>/-/knowledge/base/query
CNB_KNOWLEDGE_BASE_TOKEN=<你刚验证通过的只读令牌>
```

现在根据你文档站的部署方式，**二选一**进入后续主线：

| 你的选择 | 下一步文档 |
| --- | --- |
| **路线 A（推荐）**：部署在 EdgeOne Makers，一站式托管站点 + 网页 Agent + MCP | 👉 [A1. 配置托管 Agent 与本地联调](./cloud-function) |
| **路线 B**：保留 Vercel / GitHub Pages / 自有服务器托管，接自有后端 | 👉 [B1. 服务端接入 CNB RAG](./self-hosted-agent) |
