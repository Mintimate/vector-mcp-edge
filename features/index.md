# Vector MCP Edge

本项目演示如何用 CNB 建立文档向量索引，再用 EdgeOne Makers 托管检索接口和网页问答。Makers 同时部署 VitePress、`/mcp` 和 `/chat`。两条接口共享同一个 CNB 知识库。

## 在线体验

- 网页问答可以从导航栏的 **问 AI** 打开。试着问“如何部署 Makers Agent？”，展开处理过程即可查看检索状态。
- 外部客户端可以连接本站的 `/mcp` 来查询文档。 [MCP 端点与客户端配置](./mcp-endpoint)

## 搭建与架构

- [EdgeOne Makers 托管方案](./solution-go-function)
- [架构全景图](./architecture)
- [方案演进与对比](./solutions)
- [搭建教程](../guide/)
