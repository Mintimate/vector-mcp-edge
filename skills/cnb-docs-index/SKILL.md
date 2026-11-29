---
name: cnb-docs-index
description: 为 CNB 仓库配置或补齐文档知识库索引。用于把 Markdown、MDX 等文档接入 knowledge:update 流水线，调整索引范围，并验证 CNB Knowledge Base API 能召回文档。
---

# 配置 CNB 文档知识库

先识别 CNB 仓库、默认分支、站点实际文档目录，以及需要索引的文档范围。不同站点部署平台共用此流程。文档还未托管到 CNB 时，先确认目标仓库或给出待填信息，获得授权后再迁移或推送。

## 合并流水线

1. 查看根目录的 `.cnb.yml` 及其引用的文件，锁定对应分支和事件。优先复用已有的 `type: knowledge:update` 或使用 `cnbcool/knowledge-base` 的索引任务。保留既有触发条件、部署任务、密钥引用和其他规则，避免为同一索引重复加任务。
2. 按文档读者的访问权限选取 `include` 和 `exclude`。首次配置纯文档索引时将 `issueSyncEnabled` 设为 `false`。已有索引先保留原有范围和 Issue 策略，确认有变更需求再调整。CNB 会在索引范围、切片参数或 Issue 配置变化后重建知识库，提交这类改动前说明影响，避免随手设置 `forceRebuild`。 [CNB 内置任务](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html)
3. 复用已安装的 `cnb-pipeline` 与 `cnb-docs`，或查阅上游文档完成配置。如果用户需要安装这两个 CNB Skills，可在目标项目运行下面的命令。只需修改 YAML 时，直接使用官方文档即可。 [CNB Skills 安装说明](https://cnb.cool/cnb/skills/cnb-skill)

```bash
npx skills add https://cnb.cool/cnb/skills/cnb-skill.git --skill cnb-pipeline --skill cnb-docs
```

以下示例假设默认分支为 `main`，公开文档在 `docs/`。使用目标项目的实际分支和文件范围。已有配置时，将这段任务合并进原有分支下的 `push` 流水线。

```yaml
main:
  push:
    - name: 更新文档知识库
      stages:
        - name: knowledge:update
          type: knowledge:update
          options:
            include: ["docs/**/*.md", "docs/**/*.mdx"]
            issueSyncEnabled: false
```

## 验证召回

核对流水线语法和索引任务的唯一性。推送前确认目标分支及会触发哪些流水线，获得授权后再触发索引。等构建成功后，用一个预计命中的文档标题或短句发起查询。CNB 公共服务的查询地址为 `https://api.cnb.cool/<仓库 slug>/-/knowledge/base/query`，仓库 slug 对应 CNB 仓库 URL 中的完整路径。查询时使用有目标仓库 `repo-code:r` 权限的令牌，并将其保存在服务端环境或密钥仓库。 [CNB 知识库 Open API](https://docs.cnb.cool/zh/ai/knowledge-base.html)

在本地 shell 配置可信的 CNB 查询地址 `CNB_KNOWLEDGE_BASE_URL`、原始令牌 `CNB_KNOWLEDGE_BASE_TOKEN` 和已知文档查询 `CNB_TEST_QUERY` 后运行：

```bash
curl --silent --show-error --fail --get --max-time 15 \
  --header 'Accept: application/json' \
  --header "Authorization: Bearer ${CNB_KNOWLEDGE_BASE_TOKEN:?}" \
  --data-urlencode "query=${CNB_TEST_QUERY:?}" \
  --data-urlencode 'top_k=3' \
  "${CNB_KNOWLEDGE_BASE_URL:?}"
```

检查 JSON 结果是否有相关的 `chunk`，以及 `metadata.url` 或可映射至公开文档的 `metadata.path`。空数组只说明本次未召回，继续核对索引范围、最后一次成功构建和查询词。交付时说明配置位置、触发方式及验证结果。缺少凭据或尚未触发构建时，将验证标为待执行。
