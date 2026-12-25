# 世界树本地内核

[WeKnora 0.9.3](https://github.com/Tencent/WeKnora/tree/4818e29f8a7dd6d33402181e4eb7441a6691270f) 的服务端源码按原始目录直接纳入 Git。固定快照放在 [weknora](weknora)，项目自己的接线放在 [bridge](bridge)。仓库没有指向上游的子模块或本机目录链接。

## 阅读顺序

1. [Wiki 摄入](weknora/internal/application/service/wiki_ingest.go)、[去重](weknora/internal/application/service/wiki_ingest_dedup.go)、[发布](weknora/internal/application/service/wiki_ingest_publication.go) 和 [预算](weknora/internal/application/service/wiki_ingest_budget.go)。
2. [页面版本](weknora/internal/application/service/wiki_page.go)、[链接解析](weknora/internal/application/service/wiki_links_markdown.go)、[巡检](weknora/internal/application/service/wiki_lint.go) 与 [数据库迁移](weknora/migrations)。
3. [文本分块](weknora/internal/infrastructure/chunker)、[检索工具](weknora/internal/searchutil)、[改写质量检查](weknora/internal/application/service/wiki_rewrite_quality.go)。
4. [服务入口](weknora/cmd/server)、[路由](weknora/internal/router/routes_knowledge.go)、[Go 客户端](weknora/client) 与 [世界树调用端](../src/kernel.ts)。

## 运行时与对照

[src/split.ts](../src/split.ts) 实现自动策略选择、章节路径、启发式分块和回退、保护区、表头延续、语义重叠。位置按 Unicode 码点计数。[src/kernel.ts](../src/kernel.ts) 实现搜索片段、标题及别名相似度、改写质量检查。移植范围限定为 bridge/main.go 默认配置下真正调用的功能，未开放的上游参数和父子分块不在本次范围。

常规 npm test 不需要 Go。tests/oracle.json 保存 73 个原版 Go 输出的规范化 SHA-256，覆盖分块全文、偏移、策略、标题、命中片段、查重得分和质量结果。手工对照先用 Go 1.26 执行 npm run oracle:build，再运行 npm run oracle:compare。默认仅在完整对象全相等时更新基线。npm run oracle:compare -- 250 会加入更多固定种子组合和 45 份上游文档，不改基线。对照覆盖有限，不能证明所有输入等价。

## 开发快照

固定选择包含 internal、cmd/server、client、config、migrations、third_party、licenses、go.mod、go.sum、VERSION、.env.lite.example、LICENSE 和 THIRD_PARTY_NOTICES.md。另含 docreader/client 与 proto 的 Go 和协议文件、docs 的 Go 和 Swagger 文件、website-docs/embed.go 及其嵌入的 Markdown。后两处是后端编译或测试依赖。未引入上游前端、桌面壳、独立 Python 解析服务、模型权重、完整 Go 模块缓存或部署集群。

首次移植对 4,440 个文件逐个校验上游 Git blob ID。`node engine/verify.mjs` 检查 Git 索引中路径与 blob ID 的汇总摘要，并检查工作区改动。升级时固定新提交、核验选取范围和许可、重新计算基准并执行分块与应用测试。不要手工修补快照再更新摘要。

世界树自行编排本地 Wiki 生命周期。上游的多租户权限、远程存储、分布式队列和完整 Go 服务不参与这条路径。直接运行上游服务仍需其 Go 模块、相关原生依赖及运行配置。详见 [许可](weknora/LICENSE)、[第三方说明](weknora/THIRD_PARTY_NOTICES.md) 和 [附属许可](weknora/licenses)。

## 本地 Wiki 生命周期

世界树复用现有 revisions 表，在同一 SQLite 库中增加原文、来源清单、草稿与发布记录。与嵌入整套 Go 服务相比，这样可以沿用单用户版本检查，避免维护第二个数据库和队列。首次打开旧库时自动增加表和视图，旧页面仍可编辑。备份时先停服，复制整个数据目录。

- **摄入**。导入 Markdown、追加资料或替换来源。每页原文合计和正文各限 256 KiB。原文按内容摘要存储。追加保留旧片段编号，替换建立新的编号。手工编辑沿用原来源，未附原文的旧页面用当前正文检索。
- **查重与生成**。TypeScript 移植上游名称双字组和标识词集合的 Jaccard 相似度，分数达到 0.6 提示相似页面。摘要从每段提取首句，最多 30 条，每条最多 200 字，附原文编号。始终保留原文。
- **模型可选**。显式设置 WORLD_TREE_CHAT_URL 为本机 HTTP 的聊天补全完整地址（仅 127.0.0.1 或 [::1]），WORLD_TREE_MODEL 为模型名，且配置有效时，复核面板提供「本地模型改写」。点击后把当前已发布正文和编号原文发给该地址。模型需兼容 Chat Completions 非流式格式。拒绝重定向、缺失或越界引用、截断和异常重复。引用编号校验不能证明内容属实，需人工复核。输入超过 96000 字节时可改用本地摘录。
- **发布与撤回**。草稿独立存储，更新后原令牌失效。发布时在同一写事务中核对基础版本、写入正文与来源、记录回执、移除草稿。重复发布同一令牌返回已有回执。发生冲突时对照现版并手动合并。归档保留历史，从搜索、原文检索和反链中移除。恢复和历史回滚均产生新版本。巡检按当前版本计算，点击问题跳转人工修正。
- **边界**。这是单机实现。没有复刻上游异步多页实体抽取、自动消歧合并、定时巡检和无人值守修复。检索在本地扫描，未做大规模吞吐验收。

### 本地 API

以下路径统一加前缀 /api/v1。写入使用 POST application/json，读取使用 GET。

| 路径 | 输入与效果 |
| --- | --- |
| POST /drafts | id、version、body，可传 raw 和 append。编辑已有草稿传 token，返回新 token |
| GET /draft?token=… | 当前正文、草稿、来源与分块 |
| POST /generate | token 和 mode，extract 或 model。只返回预览，更新草稿要另行提交 |
| POST /transition | publish、discard 使用 action 和 token。archive、unarchive 使用 action、id 和 version |
| GET /maintenance | 待发布、归档、待补或歧义链接、孤立页 |
| GET /original?id=…&version=… | 该版本原文、资料列表和引用编号对应的片段 |
| POST /pages | 直接保存。恢复时另传 restore 指定历史版本，服务端回读该版本正文和来源 |
