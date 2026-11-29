# 托管到 CNB 平台

先把待索引的文档源文件放进 CNB 仓库。这个仓库和后续问答服务通过 CNB 知识库 API 连接，网站可以继续使用现有托管平台。

## 确认仓库信息

已有 CNB 仓库时，使用它的仓库 slug 和默认分支。例如 `https://cnb.cool/your-group/my-docs` 对应 slug `your-group/my-docs`。知识库查询地址以该 slug 为路径。

已有其他 Git 远端时，可以在 CNB 新建仓库，添加一个单独的 Git 远端。以下示例假定目标默认分支为 `main`，推送前确认本地提交内容与目标仓库。 [CNB](https://cnb.cool/)

```bash
git remote add cnb https://cnb.cool/your-group/my-docs.git
git push cnb HEAD:main
```

复用本站仓库时，检查 `.cnb.yml` 里的部署、密钥仓库和镜像同步引用，按你的项目选择所需流程。 [本站 Makers 部署流程](./deploy-verify)

下一步是 [配置知识库向量化](./knowledge-base)，先检查 CNB 能否召回文档片段。
