# 托管到 CNB 平台

CNB 托管项目代码，并在文档变化后构建向量索引。Makers 部署静态网站、Node Cloud Function 和 Agent。

## 创建仓库

在 CNB 创建仓库，将 `origin` 指向仓库地址，再推送本地的默认分支。下列命令适用于已初始化 Git 的项目。 [CNB](https://cnb.cool/)

```bash
git remote add origin https://cnb.cool/<组织或仓库组>/<仓库名>.git
git push -u origin main
```

如果项目已有 `origin`，先用 `git remote -v` 确认地址。复用本仓库时，按你的项目修改 `.cnb.yml` 引用的部署和镜像同步配置。 [部署与验证](./deploy-verify)

## 确认项目入口

下列配置让 Makers 用 npm 锁文件构建，部署 VitePress 的静态产物，并启用 OpenAI Agents SDK 运行时。完整配置见仓库根目录的 `edgeone.json`。 [Makers 项目配置](https://pages.edgeone.ai/document/edgeone-json)

```json
{
  "name": "my-docs",
  "devCommand": "npm run dev --",
  "buildCommand": "npm run build",
  "installCommand": "npm ci",
  "outputDirectory": ".vitepress/dist",
  "nodeVersion": "24.11.0",
  "agents": {
    "framework": "openai-agents-sdk",
    "externalNodeModules": ["openai", "@openai/agents"]
  }
}
```

保留提交到仓库的 `package-lock.json`，让 CNB 和 Makers 安装同一套依赖。

接下来配置 [知识库向量化](./knowledge-base)，先确认 CNB 能召回文档片段。
