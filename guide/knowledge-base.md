# 知识库向量化

CNB 流水线会把文档切片并写入向量索引。Makers 托管 Agent、自有后端和 MCP 检索工具都可以通过同一个 API 查询这些片段。 [CNB 知识库文档](https://docs.cnb.cool/zh/ai/knowledge-base.html)

## 配置流水线

按仓库的实际默认分支选择触发条件。已有 `.cnb.yml` 时，沿用它的结构和引用文件，检查是否已经有知识库任务，再添加或更新需要的一项。下面是一个示例，目标默认分支叫 `main`，文档源文件在 `docs/` 下。

```yaml
main:
  push:
    - name: 向量化数据
      stages:
        - name: build knowledge base
          type: knowledge:update
          options:
            include: ["docs/**/*.md", "docs/**/*.mdx"]
            issueSyncEnabled: false
```

用 `include` 选取你的文档目录，用 `exclude` 跳过内部、历史或生成文件。公开问答的索引范围应与可公开访问的文档一致，Issue 同步按需开启。修改已有索引的包含范围、排除范围或部分参数可能触发重建，先确认影响再运行。 [knowledge:update 参数](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html)

本站通过根目录的 `.cnb.yml` 引用了 `.cnb/pipeline/knowledge-base.yml`，索引首页、教程和功能页。

## 获取访问令牌

在 CNB 创建具备目标仓库读取权限（`repo-code:r`）的令牌。查询时在可信终端或服务端秘密存储中注入令牌。如果在 CNB 流水线内验证，也可以使用流水线注入的 `CNB_TOKEN`，权限以当前事件为准。 [CNB 访问令牌](https://cnb.cool/profile/token)

## 验证检索

替换仓库 slug 和查询词。选一个刚刚索引的独特标题或术语，便于确认召回的是预期文档。示例从终端环境读取 `CNB_TOKEN`。

```bash
REPO_SLUG='your-group/my-docs'
curl -fsS --get "https://api.cnb.cool/${REPO_SLUG}/-/knowledge/base/query" \
  -H "Authorization: Bearer $CNB_TOKEN" \
  -H 'Accept: application/json' \
  --data-urlencode 'query=你的文档中特有的术语' \
  --data-urlencode 'top_k=5'
```

响应是 JSON 数组。检查至少有一个结果的 `chunk` 包含相关内容，`metadata.url` 能指向对应文档。可用 `score` 辅助判断相关性。返回空数组时，先检查流水线是否跑成功，再查看索引范围、查询词和相关度阈值。响应为 401 或 403 时检查 Bearer 令牌及仓库权限。 [查询 API](https://api.cnb.cool/#/operations/QueryKnowledgeBase)

把已验证的请求地址和令牌配置到问答服务的 `CNB_KNOWLEDGE_BASE_URL` 和 `CNB_KNOWLEDGE_BASE_TOKEN`，继续 [Makers 托管](./cloud-function) 或 [自有后端接入](./self-hosted-agent)。
