# 1. 托管文档到 CNB

**本节目标**：把你的 Markdown / MDX 文档源码放进一个 CNB 仓库，并拿到后续知识库 API 所需的 **`仓库 slug`** 与默认分支名。

> 无论你的文档站后续部署在 EdgeOne Makers、Vercel、GitHub Pages 还是内网服务器，都可以把 CNB 当作专用的文档镜像/索引仓库——**网站本身不需要迁移托管平台**。

## 托管方式与映射关系

```mermaid
flowchart LR
    subgraph Local ["你的文档源码"]
        A["方式 A：克隆 / 导入本模板仓库"]
        B["方式 B：已有 GitHub / GitLab 仓库"]
    end

    A -->|直接推送主分支| Repo["CNB 仓库<br/>https://cnb.cool/{组织}/{仓库}"]
    B -->|新增 cnb 远端同步推送| Repo
    Repo -->|提取路径作为 slug| Slug["仓库 slug<br/>例如 your-group/my-docs"]
    Slug --> API["知识库查询地址<br/>https://api.cnb.cool/{slug}/-/knowledge/base/query"]

    style Local fill:#e3f2fd,stroke:#1976d2
    style Repo fill:#fff3e0,stroke:#f57c00
    style Slug fill:#e8f5e9,stroke:#388e3c
    style API fill:#e8f5e9,stroke:#2e7d32
```

## 第一步：创建 CNB 仓库并确认 `仓库 slug`

1. 登录 [CNB 平台](https://cnb.cool/)，进入你已有的组织（或新建一个组织）。
2. 新建一个代码仓库（例如 `my-docs`），记下浏览器地址栏里的完整路径：
   - 仓库地址：`https://cnb.cool/your-group/my-docs` → **`仓库 slug`** 为 `your-group/my-docs`
   - 若在子组织下：`https://cnb.cool/shenzhen/lecturer/vector-mcp-edge` → **`仓库 slug`** 为 `shenzhen/lecturer/vector-mcp-edge`

以下是本仓库推送到 CNB 后的界面示例，左上角斜杠分隔的路径即 `仓库 slug`：

![CNB 仓库界面与 slug 位置](./assets/cnb-repo-detail.webp)

## 第二步：将文档推送到 CNB

根据你的起点二选一：

::: code-group

```bash [方式 A：基于本模板仓库新建]
# 1. 克隆本模板仓库
git clone https://cnb.cool/shenzhen/lecturer/vector-mcp-edge.git my-docs
cd my-docs

# 2. 将 origin 改指向你自己的 CNB 仓库（替换为你的 slug）
git remote set-url origin https://cnb.cool/your-group/my-docs.git

# 3. 推送默认分支
git push -u origin main
```

```bash [方式 B：已有项目追加 CNB 远端（保留 GitHub 等原远端）]
# 在你现有的文档项目根目录执行（不覆盖原有 origin）
git remote add cnb https://cnb.cool/your-group/my-docs.git

# 将当前分支推送到 CNB 的 main 分支
git push cnb HEAD:main
```

:::

::: warning 复用本模板仓库时，记得先检查 `.cnb.yml`
本仓库根目录的 `.cnb.yml` 默认 `include` 了 3 个流水线文件：
- `.cnb/pipeline/knowledge-base.yml`：**保留**，用于构建知识库向量索引；
- `.cnb/pipeline/deploy-edgeone.yml`：**按需保留**，若使用路线 A 自动部署，后续需将密钥仓库和项目名改成你自己的（见 [A4. 部署上线与全链路验收](./deploy-verify)）；
- `.cnb/pipeline/sync-github.yml`：**建议删除该行引用**，这是原作者同步 GitHub 镜像用的配置，保留会在推送时因缺少作者私有密钥而报错。
:::

## 本节验收

推送完成后，在 CNB 仓库页面确认以下 3 项：

- [ ] 仓库代码页已能看到你的 Markdown / MDX 文档目录（例如 `docs/`、`guide/`）。
- [ ] 已确认默认分支名（通常是 `main`，后续 `.cnb.yml` 触发分支必须与之一致）。
- [ ] 已记下你的 `仓库 slug`（不含域名与 `.git` 后缀）。

---

**下一步**：配置 `.cnb.yml` 触发自动分块与向量化，并用 `curl` 拿到第一条检索结果 → [2. 向量化配置与检索验证](./knowledge-base)。
