# 知识库向量化

CNB 流水线会把文档切片并写入向量索引。部署后，Makers Agent 和 MCP Cloud Function 都可按自然语言问题查询这些片段。 [CNB 知识库文档](https://docs.cnb.cool/zh/ai/knowledge-base.html)

## 配置流水线

根目录的 `.cnb.yml` 引用了 `.cnb/pipeline/knowledge-base.yml`。将仓库默认分支设为 `main`，或把配置里的分支名换成实际名称。

```yaml
main:
  push:
    - name: 向量化数据
      stages:
        - name: build knowledge base
          type: knowledge:update
          options:
            include: ["index.md", "guide/**.md", "features/**.md"]
            exclude: ["features/solution-rag.md", "features/solution-mcp.md", "guide/mcp-server.md"]
            issueSyncEnabled: false
```

`include` 选取站点文档，`exclude` 跳过已归档的实现，`issueSyncEnabled` 在此关闭 Issue 同步。如果修改了已有知识库的索引范围，下一次构建会按新配置重建索引。 [knowledge:update 参数](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html)

## 获取访问令牌

在 CNB 的访问令牌页面创建具备目标仓库读取权限（`repo-code:r`）的令牌。如果仅在 CNB 流水线中验证查询，也可以使用流水线注入的 `CNB_TOKEN`，具体权限取决于当前事件。 [CNB 访问令牌](https://cnb.cool/profile/token)

## 验证检索

将 `<仓库 slug>` 替换为 CNB 仓库 URL 的路径部分，例如 `shenzhen/lecturer/vector-mcp-edge`。

```bash
curl --get 'https://api.cnb.cool/<仓库 slug>/-/knowledge/base/query' \
  -H "Authorization: Bearer $CNB_TOKEN" \
  -H 'Accept: application/json' \
  --data-urlencode 'query=如何部署 Makers Agent' \
  --data-urlencode 'top_k=5'
```

`query` 必填。 `top_k` 控制最多返回多少条，默认 5。 `score_threshold` 可限制最低相关分数，默认 0。响应为 JSON 数组，其中 `chunk` 是文档片段，`score` 是相关分数，`metadata.url` 指向来源。 [CNB OpenAPI](https://api.cnb.cool/#/operations/QueryKnowledgeBase)

如果返回空数组，先回 CNB 检查向量化任务是否运行成功，再确认 `include` 与 `exclude` 覆盖了你正在查询的文档。

将验证过的接口地址和令牌配置到 Makers 项目的 `CNB_KNOWLEDGE_BASE_URL` 和 `CNB_KNOWLEDGE_BASE_TOKEN`，继续搭建 [Makers 与托管 Agent](./cloud-function)。
