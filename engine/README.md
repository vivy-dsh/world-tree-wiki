# 世界树本地内核

[WeKnora 0.9.3](https://github.com/Tencent/WeKnora/tree/4818e29f8a7dd6d33402181e4eb7441a6691270f) 的服务端源码按原始目录直接纳入 Git。固定快照放在 [weknora](weknora)，项目自己的接线放在 [bridge](bridge)。仓库没有指向上游的子模块或本机目录链接。

## 阅读顺序

1. [Wiki 摄入](weknora/internal/application/service/wiki_ingest.go)、[去重](weknora/internal/application/service/wiki_ingest_dedup.go)、[发布](weknora/internal/application/service/wiki_ingest_publication.go) 和 [预算](weknora/internal/application/service/wiki_ingest_budget.go)。
2. [页面版本](weknora/internal/application/service/wiki_page.go)、[链接解析](weknora/internal/application/service/wiki_links_markdown.go)、[巡检](weknora/internal/application/service/wiki_lint.go) 与 [数据库迁移](weknora/migrations)。
3. [文本分块](weknora/internal/infrastructure/chunker)、[检索工具](weknora/internal/searchutil)、[改写质量检查](weknora/internal/application/service/wiki_rewrite_quality.go)。
4. [服务入口](weknora/cmd/server)、[路由](weknora/internal/router/routes_knowledge.go)、[Go 客户端](weknora/client) 与 [世界树调用端](../src/kernel.mjs)。

## 哪些已在运行

世界树本地库仍使用 SQLite。通过标准输入输出调用本地 Go 文本内核，无需连接远程知识库、传入密钥或启动完整服务。检查关联时提供重复段落提示，保留用户决定。查看分块时返回章节、片段和 Unicode 原文位置。标题和正文的排名融合另见 [fusion.ts](../vendor/knj/fusion.ts)。

开发构建使用 Go 1.26 和 Node 24，在世界树根目录执行 `npm run build:kernel`。已配置 GO_BIN 时优先使用它，否则搜索 Windows 默认安装路径和 PATH。构建只读取本仓的源码，关闭 Go 代理和 CGO。生成物在 engine/.build，删除生成物不影响用户数据库。无生成物时原有浏览和编辑仍可用，分块 API 返回 503。

构建脚本在临时工作区生成标准库子集，避免更改上游原件。移除调试日志调用和依赖文档解析服务的 ExtractImageRefs 导出，跳过其测试和依赖数据库类型的 parent_child_offsets_test.go。完整文件仍随仓保留。片段提取对搜索词做正则转义。重复检测只给提示，不以模型改写的扩写比例限制人工编辑。

## 快照边界与升级

固定选择包含 internal、cmd/server、client、config、migrations、third_party、licenses、go.mod、go.sum、VERSION、.env.lite.example、LICENSE 和 THIRD_PARTY_NOTICES.md。另含 docreader/client 与 proto 的 Go 和协议文件、docs 的 Go 和 Swagger 文件、website-docs/embed.go 及其嵌入的 Markdown。后两处是后端编译或测试依赖。未引入上游前端、桌面壳、独立 Python 解析服务、模型权重、完整 Go 模块缓存或部署集群。

首次移植对 4,440 个文件逐个校验上游 Git blob ID。`node engine/verify.mjs` 检查 Git 索引中路径与 blob ID 的汇总摘要，并检查工作区改动。升级时固定新提交、核验选取范围和许可、重新计算基准并执行分块与应用测试。不要手工修补快照再更新摘要。

完整服务尚未启动联调。自动生成、远端存储、完整权限与模型调用尚未切换到本地服务。直接运行上游服务仍需其 Go 模块、相关原生依赖及运行配置。详见 [许可](weknora/LICENSE)、[第三方说明](weknora/THIRD_PARTY_NOTICES.md) 和 [附属许可](weknora/licenses)。
