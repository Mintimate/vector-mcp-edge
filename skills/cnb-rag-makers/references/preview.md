# Makers Preview 验证

1. 本地先使用项目已有 Makers 命令，通过 CLI 报出的代理地址验证 Agent 路由。纯静态站点的开发服务仅用于验证页面。CLI 需要关联时，确认目标并关联已有项目。手动配置本地环境变量时，查看 `makers dev --help`，使用目标版本支持的参数保留配置。例如 `edgeone makers dev --skip-env-sync --skip-ai-gateway-sync` 会跳过自动同步和网关绑定。 [CLI 文档](https://pages.edgeone.ai/document/edgeone-cli)
2. 用户授权创建预览后，核对账号、工作区、项目和部署环境。检查目标 CLI 的 `makers deploy --help`，使用明确的 `-e preview`。有关联记录时优先沿用该记录，传别的项目名可能改变部署目标。若平台要求指定 `--platform`，使用工具宿主对应的来源值。先核对 Preview 能读取 CNB 与模型变量，预览专用变量限定作用于 Preview。 [部署环境](https://pages.edgeone.ai/document/build-guide) · [CLI 参数](https://pages.edgeone.ai/document/edgeone-cli)
3. 需要保留已配置的网关作用域时，确认预览变量已存在，构建产物后使用 CLI 支持的 `--skip-ai-gateway-sync`。指定明确的产物目录进行上传可以避免本地自动构建时拉取云端环境变量。只有在已确认产物用该 CLI 构建且包含 Agent 时，才使用下列示例。

   ```bash
   export PAGES_SOURCE=skills
   npx --no-install edgeone makers build
   npx --no-install edgeone makers deploy .edgeone -e preview --platform skill-unknown --skip-ai-gateway-sync --json
   ```

   按目标 CLI 和宿主调整来源值。对没有安装本地 CLI 的项目按官方文档核对版本和安装方式。若已连接 Git 仓库并由分支触发预览，使用其现有的预览流程与触发条件。

4. 确认平台返回 Preview 成功，再打开平台输出的完整预览链接。使用平台提供的访问方式处理签名和认证。用已经索引且答案明确的问题做真实请求。查看 SSE 中的检索成功状态、答案与正常结束，从答案中核对来源。模型只返回文字时，查看是否确实调用了检索工具。
5. 预览入口报告配置不可用时分别核对 CNB URL、CNB 凭据、模型地址、模型密钥和所选模型是否在 Preview 生效。验证模型能调用工具且模型结果实际包含知识库证据。停止和多轮会话分别用有运行中的请求与相同 ID 的后续请求测试。

记录实际验证的项目和环境、索引可检索的证据、问答结果、已验证的停止和会话行为。预览 URL 可能包含临时访问参数，仅向有权查看预览的用户交付完整链接。
