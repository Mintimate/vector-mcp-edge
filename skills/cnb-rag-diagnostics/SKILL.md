---
name: cnb-rag-diagnostics
description: 验证和排查已有 CNB 文档 RAG 或 MCP 检索，从知识库索引、CNB API、模型检索到接口和前端逐段定位。用于无结果、来源错误、流式中断、Makers Preview 环境异常等场景。
---

# 验证和排查 CNB 文档问答

先确认目标环境、部署版本、站点和 CNB 仓库。选择一个有唯一预期来源的已知文档问题。只访问用户授权的环境，保持配置、索引和非目标环境的现状。记录请求 ID、失败的阶段和精简的验证结果，输出时省略令牌、会话 Cookie 和签名参数。

## 逐段核对

| 阶段 | 证据与排查方向 |
| --- | --- |
| CNB 索引 | 找到最近一次成功的 `knowledge:update` 或现有知识库流水线，核对提交、触发分支和 `include` / `exclude`。确认已知文档存在于该版本。修改范围可能触发重建，保留现有索引直到确认需要重建。 [CNB 内置任务](https://docs.cnb.cool/zh/build/internal-steps/knowledge/update.html) |
| 直接检索 | 使用现有服务端身份，向可信的 CNB 地址发送 `GET /<仓库 slug>/-/knowledge/base/query`，通过 Bearer 令牌鉴权并传 `query` 和 `top_k`。检查返回是否为预期片段和来源。收到 401 或 403 时，核对令牌、`repo-code:r`、仓库权限和目标环境。返回空数组时核对仓库、构建版本、范围和查询词。 [CNB 知识库 Open API](https://docs.cnb.cool/zh/ai/knowledge-base.html) |
| 问答服务 | 用相同问题调用实际问答端点，确认已知片段确实进入模型上下文。工具调用路线检查完整的查询和工具结果，先检索再生成的路线检查服务端检索记录。能返回文本但缺少检索时，核对提示词、工具注册和模型的工具调用能力。 |
| 接口与前端 | 从站点实际入口检查路由、认证、Content-Type 和有效响应。JSON 示例检查 `answer` 与 `sources`，流式接口检查事件顺序、传输缓冲和终止协议。确认 UI 会显示回答和来源，点击引用能到正确文档。只验证该接口实际支持的会话、流式输出和取消功能。 |
| MCP（适用时） | 用兼容客户端检查 `tools/list` 与 `tools/call`。核对已注册工具、传输和修订版。握手式修订版先初始化，按请求携带元数据的修订版使用 SDK 对应的直接调用。确认工具返回真实的 CNB 片段和来源。 [MCP 版本兼容](https://modelcontextprotocol.io/specification/latest/basic/versioning) |

## Makers 预览检查

- 确认当前访问的是 Preview 的地址和部署版本。访问凭据只用于对应预览地址，检查网页是否因重定向而实际加载了鉴权页或静态回退页。
- 只检查目标环境下配置的 CNB 地址、令牌，以及 Agent 使用的模型网关和模型。Preview 首页正常时仍需单独测试 Agent。使用平台提供的上下文和追踪排查调用，避免改动生产网关绑定或把生产凭据复制到其他环境。 [Makers Models 接入](https://pages.edgeone.ai/document/makers-models-integration)
- Makers Agent 路由需要合法的 `makers-conversation-id` 请求头。验证时创建新会话，只有连续提问或取消同一次运行时才复用同一个 ID。当前仓库的成功流会返回 `ai_response` 并以 `data: [DONE]` 结束。检查 `tool_call`、`tool_result` 或服务端追踪，按项目实际协议判断检索是否成功。 [Makers Agent 快速开始](https://pages.edgeone.ai/document/agents-quick-start)

## 复测和交付

先修复第一个有证据的故障阶段，再用同一个问题复测该阶段和完整链路。验证召回命中且答案引用有效的来源。检索失败、空结果或证据不足时，核对界面是否如实呈现。最后报告测试的环境和版本、已通过的检查、未验证的项目以及仍需的权限或配置。
