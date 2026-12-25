# 世界树 W0 · 源码取舍与复用矩阵

2026-12-25 · DV-TREE-002 · 源码审阅和隔离试验。本文给出选型建议，尚未引入上游源码或确定世界树的开发语言和许可证。

**建议先让 WeKnora 管理知识库，世界树管理跨来源的证据和操作。** 先让一个新客户端能从任务找到决策、读到当前证据、在版本过期时停止写入。备选是直接改造 WeKnora 前后端，能更快获得整套界面，但每次升级都要重新核对权限与数据迁移。只有 W0 证明服务接口存在关键缺口时再考虑维护分支。

## 1. 谁负责哪些数据

| 对象 | 建议的权威版本 | 世界树保留什么 |
|---|---|---|
| 原始 Markdown | 用户明确选择的文件库 | 库标识、稳定页标识、内容摘要和导入版本。首阶段单向导入，外部编辑触发差异检查 |
| 整理出的 Wiki 页面 | WeKnora 页面服务 | 页面 ID、当前版本、引用和人工编辑状态。slug 用于寻址，不能单独充当永久 ID |
| 代码结构 | 仓库指定提交的分析结果 | 提交号、符号、位置、边类型。代码改动只使相关结论待复核，不自动改业务决策 |
| 私人记忆 | MEMTLE | 按需、经授权使用的引用。工作台不要求 MEMTLE 在线 |
| 操作记录 | 世界树 | 调用者、操作 ID、目标版本、结果与恢复依据。受限材料不进通用日志 |

原文和整理页要能区分。例：订单页提及封账规则，图谱找到 ADR17 只说明它值得查。只有确认适用范围、版本、授权并回读条款后，才能据此改代码。若来源冲突，展示分歧和日期，禁止把相邻页面自动升级成已证实结论。

## 2. 最值得直接取用的文件

表中“直接”指在相同语言环境中可独立复用。仍需保留适用的版权和许可声明、引入对应测试。无需为复用一个函数引入整套运行时。

| 优先级与文件 | 已验证的边界 | 接入建议 |
|---|---|---|
| 直接 · 本地 dsh-wiki @ 13e7423 的 `src/wiki/parse.mjs` | `parsePage` 依赖 Node path、markdown-it 15.0.3、yaml 2.9.1。解析标题、分段、别名、块与链接，忽略行内代码中的伪链接 | 用于 Markdown 导入预览和引用提取。目标消歧、访问控制、路径校验仍需另做。浏览器端不能直接假定有 Node |
| 直接 · [Understand-Anything 分词器](https://github.com/KnowifyLab/Understand-Anything/blob/964fd1f5ff5f825c3200d4c3826258c5fe23df89/understand-anything-plugin/packages/core/src/search-tokenizer.ts) | `tokenizeQuery`、`normalizeIdentifier` 无导入，独立严格类型检查通过 | 给导航栏和本地符号候选补充中英混合匹配。保留原始标识符，不修改引擎全局分词 |
| 直接 · [knj 图标签布局](https://github.com/yangdongzhen590/dsh-knj-obsidian/blob/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/src/graph-layout.ts) | `placeLabels`、`spreadToFill`、`truncateTo` 等无导入，严格类型检查通过 | 仅在自建图视图时引入。实际字体测量交给前端，不能当作图谱引擎 |
| 小改 · [官方客户端](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/packages/dsh-weknora/src/client.ts) | `WeknoraClient` 的运行时不依赖 Cordis，类型依赖 `ResolvedConfig`。已有超时、错误映射、受限资源模式处理 | 若服务端选 TS，抽取配置类型，按调用者及授权域隔离实例，默认 handle。保留凭据在服务端，补 Wiki CRUD。其他语言复用协议测试 |
| 小改 · [knj 写后查重](https://github.com/yangdongzhen590/dsh-knj-obsidian/blob/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/src/related-check.ts) | `relatedHits` 可用模拟仓库运行。需要 VaultStore 和 WikiCategory 类型，遍历候选逐页读取，最多返回五项，异常被吞掉 | 改为仅查询已授权候选，区分查无结果与检查失败。只提示合并，不自动合页 |
| 挑函数 · [官方输出格式化](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/packages/dsh-weknora/src/render.ts) | `formatScore` 和 `describeScope` 可独立使用。实测 `clip` 能切断 Unicode 代理对，省略号还会占额外长度 | 不整文件照搬。若需要精确上下文预算，在完整字符边界裁剪后对最终序列重新计数 |

本地插件的 `src/wiki/edit.mjs` 会经 files.mjs 引入 fswin，history.mjs 依赖 better-sqlite3。移植前抽离纯章节编辑逻辑。host.mjs 中的 DSH 会话检查不适合作为独立服务的身份系统。保留旧库作为导入兼容测试对象，不让新服务启动时加载旧插件。

## 3. WeKnora 最值得省掉的开发量

从[路由](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/router/routes_knowledge.go#L350)、[处理器](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/handler/wiki_page.go#L492)、[页面服务](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_page.go#L183)与[前端请求](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/frontend/src/api/wiki/index.ts#L190)交叉核对。以下是固定版本的上游接口，不能直接作为世界树的兼容承诺。

| 上游能力 | 调用或复用方式 | 必测边界 |
|---|---|---|
| 页面、目录、移动 | 在 `/api/v1/knowledgebase/:kb_id/wiki` 下调用 pages、folders、move-page | 斜杠 slug、重命名、同名跨库、受限密钥。按用户与库核验读写，避免后端管理员身份替所有人执行 |
| 编辑与历史 | PUT pages/*slug，GET revisions/*slug，POST revert | 更新处理器只在 version 为正时执行请求版本比较。世界树应强制传入预期版本。回滚参数是目标历史版本，需另测并发覆盖 |
| 关系与质量 | GET graph、GET lint、POST rebuild-links。复用[巡检](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_lint.go)和[链接解析](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_links_markdown.go) | 导入器和服务端对代码块、别名、失效链接的解析是否一致。图中的标题和边也要受权限控制 |
| 生成和维护 | 从[预算与重试实现](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_ingest_budget.go)读取上游语义 | 区分模型调用、锁等待和重试。记录建库、重建、日常查询各自成本，避免外层对已重试的任务再盲重放 |

**两个容易误判的地方。** [修订测试](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_page_revision_test.go)覆盖删除页面后历史随之清除，[保留策略](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/internal/application/service/wiki_page.go#L435)还会裁剪旧版本。因此页面撤回、误删恢复、备份与审计需分别验收。另一个是[官方 DSH 工具](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/packages/dsh-weknora/src/tools.ts)只有部分能力，不能据此推断服务端不支持 Wiki 写入。

部署先对比 [Lite](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/docs/LITE.md) 与 [标准 Compose](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/docker-compose.yml)。Lite 单空间、内置简单文档解析，适合验证个人本机最短路径。标准版用于多身份与隔离测试，区分必需服务和可选组件。尚未测量冷启动、峰值内存、磁盘、模型费用和恢复时间，不能据此确定发行形态。

## 4. 借机制，避免引入整套系统

| 来源 | 最有价值的机制 | 世界树的处理 |
|---|---|---|
| [dsh-knj-obsidian](https://github.com/yangdongzhen590/dsh-knj-obsidian/blob/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/src/drill.ts) | `fuseSeedRanks` 汇总候选次序，`graph-neighbor` 标明顺链发现；[检索器](https://github.com/yangdongzhen590/dsh-knj-obsidian/blob/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/src/retriever.ts)区分直接候选和链接 | 保留命中理由和跳数。先展开一跳、限量、去重、逐条核验。drill.ts 引入 vault-store、图、语义模块，不可当纯函数库搬运 |
| [dsh-knowledge](https://github.com/Soren-ABT/dsh-knowledge/blob/6be691616f3287b7e64df0db505e92ad43d5c84c/src/tool-knowledge/auto-retrieve.ts) | 收到请求后再选证据，真正交付后才提交去重状态；[选择器](https://github.com/Soren-ABT/dsh-knowledge/blob/6be691616f3287b7e64df0db505e92ad43d5c84c/src/tool-knowledge/auto-retrieve-selection.ts)限制弱命中、重复证据和每库占位 | 让客户端掌握会话预算。中止、拒绝、换权限时不能沿用旧证据。上游阈值针对自己的排序分数，不能直接套到 WeKnora |
| [Basic Memory](https://github.com/basicmachines-co/basic-memory/blob/b8d4b54288150e5e25bf37fca38872ebbb981655/src/basic_memory/indexing/wiki_projector.py) | 生成前区分来源、保留路径、计划写入、计划删除和冲突；[Markdown 处理器](https://github.com/basicmachines-co/basic-memory/blob/b8d4b54288150e5e25bf37fca38872ebbb981655/src/basic_memory/markdown/markdown_processor.py)区分观察与关系 | 导入前出变更清单，原件摘要不一致时保护人改内容。对同一路径反复导入应幂等 |
| [skillre/dsh-wiki](https://github.com/skillre/dsh-wiki/blob/10235b40cfea71981220316be2d22e360b4bbe4e/skills/wiki-write/SKILL.md) | 写之前先找已有页，扩写后补双向关联与主题入口；[巡检](https://github.com/skillre/dsh-wiki/blob/10235b40cfea71981220316be2d22e360b4bbe4e/scripts/maintain.py)覆盖孤页、重复候选和陈旧页 | 将“已有页面能否承载变化”写入编辑验收。优先展示建议，保留实时自主维护策略 |
| [Understand-Anything](https://github.com/KnowifyLab/Understand-Anything/blob/964fd1f5ff5f825c3200d4c3826258c5fe23df89/understand-anything-plugin/src/diff-analyzer.ts) | 将变更文件映射到受影响节点、层和未映射文件 | 消费带提交号的分析结果。[GraphIndex](https://github.com/KnowifyLab/Understand-Anything/blob/964fd1f5ff5f825c3200d4c3826258c5fe23df89/understand-anything-plugin/packages/core/src/graph-index.ts)与搜索引擎、MiniSearch 相连，不把整套分析器放到每次请求中 |
| DeepWiki、Obsidian | 符号就地解释、双链、反向链接与编辑体验 | 仅作体验和格式参考，本轮未纳入可搬源码名单 |
| MEMTLE、WorldMemEval | 私人历史与项目交接评测 | 前者作为可选客户端，后者在产品外验证成本和任务收益。产品运行不读评测答案 |

## 5. 试验范围与复现

在 Windows 临时目录，以 Node 24.22.3 和 tsx 运行抽出的文件，未加载 DSH 服务。仅临时解析依赖指向已安装的 markdown-it 与 yaml。独立类型检查使用 `tsc --noEmit --strict --target es2022 --module nodenext --skipLibCheck`。以下是短样例，不能代替完整构建与集成测试。

| 调用 | 观察 |
|---|---|
| parsePage 解析订单页，正文含带别名的 ADR17 链接和一条行内代码伪链接 | 只提取 ADR17，标签为封账 |
| tokenizeQuery 输入“订单退款 RefundService” | 得到订单、退款、refundservice、refund、service |
| relatedHits 输入一条同标题、已链接的模拟页 | strong 与 linked 均为 true。脱离原仓编译时缺两个类型模块 |
| truncateTo 输入“订单退款及其关联凭证”，宽度 54 | 输出“订单退款…” |
| clip 输入 a😀b，长度 2 | text.isWellFormed() 为 false。类型检查无法发现这一边界 |
| WeknoraClient.listKnowledgeBases 配置示例域名、模拟 fetch | 请求路径为 /api/v1/knowledge-bases，解析出 kb。脱离原仓编译缺 config.ts。未向真实服务器发请求 |

严格检查通过的是 search-tokenizer.ts、graph-layout.ts 和 render.ts。另两份 TS 文件在单独抽取后报 TS2307。未运行上游 Go 后端、Python 服务、完整图谱和 LLM。源文件均未进入世界树运行目录。

## 6. 许可证与引入流程

链接均固定到本轮读取的提交。版本更新需重新核查。以下是工程选型筛查，不构成最终发行许可意见。

- [WeKnora](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/LICENSE) 主体 MIT，第三方清单另计。[官方客户端包](https://github.com/Tencent/WeKnora/blob/4818e29f8a7dd6d33402181e4eb7441a6691270f/packages/dsh-weknora/package.json)、[knj](https://github.com/yangdongzhen590/dsh-knj-obsidian/blob/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/LICENSE)、[Understand-Anything](https://github.com/KnowifyLab/Understand-Anything/blob/964fd1f5ff5f825c3200d4c3826258c5fe23df89/LICENSE) 的候选文件按 MIT 初筛。移植前连同来源、提交、版权、许可文本和本地修改记录一并保留，逐包复查第三方依赖。参见 [MIT 条款](https://opensource.org/license/mit)。
- [dsh-knowledge](https://github.com/Soren-ABT/dsh-knowledge/blob/6be691616f3287b7e64df0db505e92ad43d5c84c/LICENSE) 和 [Basic Memory](https://github.com/basicmachines-co/basic-memory/blob/b8d4b54288150e5e25bf37fca38872ebbb981655/LICENSE) 均附 AGPLv3。世界树发行模式未定，暂不复制实现。若采用，需审查组合方式、分发和修改版网络交互下的对应源码提供义务，参见 [AGPL 第 13 条](https://opensource.org/license/agpl-v3)。
- [skillre 包清单](https://github.com/skillre/dsh-wiki/blob/10235b40cfea71981220316be2d22e360b4bbe4e/package.json)和该提交文件树未见明确许可，不拷贝代码、模板或技能原文。见 [GitHub 许可说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)。
- 本地 dsh-wiki 包声明 MIT，但该提交没有独立 LICENSE。内部试验与对外再分发分开处理，先补齐来源与版权记录。

## 7. 下一项验证

DV-TREE-003 在独立环境先跑两个客户端身份、两个权限不同的知识库。用模拟退款任务验证“找到入口页 → 读取一跳决策 → 引用原文 → 版本冲突 → 撤销权限 → 恢复误删”。同时验证受限凭据可否访问所需路由。若只能依赖全权密钥才可工作，暂停开放写入并记录缺口。DV-TREE-004 再决定部署形态、接口与迁移方式。
