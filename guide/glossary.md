# 术语表

## CNB

Cloud Native Build，集代码托管、流水线、知识库、部署能力于一体的平台。

## EdgeOne Makers

腾讯云的 Web 和 Agent 开发部署平台，支持静态站点、Cloud Functions 和托管 Agent。

## Edge Function

运行在边缘节点的函数计算能力。项目早期的 MCP 实现使用过这一运行时。

## Node Cloud Function

EdgeOne Makers 的路径级 Node.js 服务端函数。本项目用 `cloud-functions/mcp.js` 精确映射 `/mcp`，避免接管 VitePress 静态路由。

## MCP

Model Context Protocol，AI 与外部工具/资源交互的标准协议。

## Tool Calling

模型在对话中发起工具调用，再将工具结果返回给模型进行二次生成的流程。

## RAG

Retrieval-Augmented Generation，先检索再生成的问答模式。

## 向量化

将文本转为向量表示，以支持语义检索。

## Embedding

把文本映射为向量的模型过程，常用于语义相似度计算。

## `top_k`

检索返回条数上限，值越大召回越多，但噪声可能增多。

## `keyword`

本项目 MCP 工具的可选补充术语，会和原问题合成一次语义查询。

## Streamable HTTP

MCP 常用的传输方式之一，支持增量/流式数据返回。
