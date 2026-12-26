# 世界树 · dsh-world-tree

优先交付 DSH 插件。人类与 Agent 共用 Markdown 原件和 SQLite 托管的知识。主内核由 TypeScript 编译，本地文档沿用 JavaScript 模块，两者使用宿主 Node.js 的 node:sqlite。Windows 文件属性检查由随包附带的 fswin 扩展提供。发行包含 Markdown、YAML 依赖和工作台静态资源，无需安装 Go、TypeScript、数据库服务或 WeKnora。

## DSH 插件

将 dsh-world-tree-0.7.0.tgz 作为本地包加入 DSH profile 的依赖，并把 dsh-world-tree 加入 bundles 后重新加载 profile。使用 DSH 0.3 兼容的 WebServer、Connection、tools 和 Web 客户端插槽，Node.js 24.22.3 或更新的兼容版本。插件在宿主注册 /dsh-world-tree/ 路由，不监听额外端口。仅支持宿主本机 owner。不要与其他人共用 DSH_HOME。

**面板**。侧栏「世界树」使用 DSH 原生 React 面板，提供知识库、关系图谱、编纂任务、变更历史、知识维护、库设置六个视图。图谱可在全库视图（最多 40 页）和当前页的一跳关系间切换，超过 16 个邻居时保留完整列表。库设置可调整所有任务预算、创建备份和恢复为新库。独立工作台沿用当前知识库。首次启用从空库开始。在 DSH_HOME/world-tree/world-tree.sqlite 保存数据。独立调试库保持原位置，不自动导入或覆盖。

**Agent 工具**。私有主会话可调用 world_tree_search、world_tree_read、world_tree_draft。提交草稿需提供 id、body 和当前 version，新建用 0。草稿在「知识维护」复核后发布。W1 在「库设置」按私有会话 ID 授权后，可通过 world_tree_apply 直接提交带证据和预期版本的原子变更集，world_tree_history、world_tree_evidence、world_tree_revert 用于检查和撤销。新库默认关闭 Agent，默认库保留旧草稿权限。恢复备份时使用新名称。拒绝来自访客、转发和子会话的调用，DIVA 工作上下文不开放草稿工具。查询结果按外部资料处理。宿主能否把工具暴露给模型还取决于会话预设和工具策略。

## 从源码构建

运行 npm ci --ignore-scripts、npm test 和 npm pack。安装包包含编译后的插件入口和工作台。上游 Go 快照仅用于开发对照，运行和常规构建都不会编译或调用它。详见[内核验证与本地生命周期](engine/README.md)。

## 独立调试

使用 Node.js 24.22.3 或更新的兼容版本。在仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm test
npm start
```

打开 [本地工作台](http://127.0.0.1:4488)，按 Ctrl+C 停止。可用 PORT 更改端口。数据保存在 .data/world-tree.sqlite，可设置 WORLD_TREE_DATA 指向其他目录。空库首次启动写入五篇虚构示例。备份前先停服。

1. 搜索「订单退款」，选择「经订单退款发现」的财务封账规则。
2. 打开关系图谱，点节点跳转。直接命中与一跳关联在搜索结果中分别标记。
3. 导入单个 Markdown 文件或新建页面。页面标识用文件名去掉扩展名，使用 `[[orders|订单退款]]` 交叉引用。导入时可编辑正文，原文单独留存。点「存为草稿」进入发布复核，可直接发布，也可提取摘要、编辑并更新草稿。导入的是副本，不回写原文件。
4. 同一页面在两处编辑时旧版本会被拒绝。点历史版本可以查看原文并恢复为新版本。取消只放弃编辑器内未保存的改动。
5. 「知识维护」可继续草稿、检查断链和孤立页面、恢复归档。页面工具栏可追加或替换来源。「查原文」检索当前已发布资料，最多返回 50 个片段。详见[本地 Wiki 生命周期](engine/README.md#本地-wiki-生命周期)。

## 独立调试可选的 WeKnora 连接

服务启动前在本机进程环境中设置 WEKNORA_BASE_URL（含 /api/v1 的服务地址）、WEKNORA_KB_ID、WEKNORA_API_KEY。平台凭证还可设置 WEKNORA_TENANT_ID。使用最小权限的只读凭证。默认资源模式为 handle，不跟随上游重定向。用左上角菜单切库，输入检索词后点「查原文」执行知识库限定的检索。

已用模拟 HTTP 服务检查调用格式，尚未完成真实 WeKnora 联调。只有浏览已有远程库时才使用此连接。当前仅显示远程查询的前 50 页，不同步到本地，不开放远程编辑。图谱只画当前结果前 40 页之间的链接。

## 本地 API

插件路径前缀为 `/dsh-world-tree/api/v1`，独立调试为 `/api/v1`。GET 默认 source=local，远程使用 source=weknora。

| 请求 | 返回或作用 |
|---|---|
| GET /status | 是否配置远程客户端，不代表连通成功 |
| GET /pages?q=订单退款 | 页面目录和图谱。本地关键词匹配后，从前三项最多取六个一跳邻居 |
| GET /page?id=orders | 当前正文、链接与反向引用。本地可追加 version 参数读取旧版 |
| POST /preview | 本地预览同名冲突、相似页和链接，不写入 |
| POST /pages | 本地保存，JSON 示例为 `{"id":"demo","version":0,"body":"# 示例"}`。新增版本传 0，更新传当前版本，冲突返回 409 |
| GET /evidence?q=订单 | 本地原文片段，可选 id 限定页面 |
| GET /evidence?source=weknora&q=订单 | 可选远程只读检索 |

仅供可信单用户本机试用。服务绑定 127.0.0.1，未实现多用户认证、授权隔离或完整审计。能访问本机端口的进程可读取已配置的远程资料并写入本地库。不要转发端口或配置生产库。单篇正文上限 256 KiB。本地检索按请求扫描，适合小样例。尚未接入嵌入检索或代码图谱分析。

## 开发入口

- [源码来源、改动及许可](THIRD_PARTY.md)
- [产品立项书与 W0–W3 验收条件](docs/charter.md)
- [独立部署与目标 API 边界](docs/api-boundary.md)
- [源码取舍与复用矩阵](docs/reuse.md)（立项阶段审计记录）

src/library.ts 负责版本与链接，src/weknora.ts 负责远端适配，src/server.ts 提供服务，web 是浏览器工作台。第三方模块放在 vendor 和 engine/weknora，升级先核对来源和改动，运行测试后再替换。

## 0.4 编纂

在宿主启动环境设置 WORLD_TREE_CHAT_URL（本机 OpenAI 兼容 chat/completions 完整地址）和 WORLD_TREE_MODEL（模型名），重新加载宿主。未配置模型时仍可编辑、搜索和使用变更集。先在库设置填写预算，再打开资料页发起编纂，检查计划中的目标页和证据，发布后可在变更历史整批撤销。金额限制需同时提供输入和输出单价。

已授权的 Agent 可调用 world_tree_compile 和 world_tree_job，显式请求直接发布无需逐次审批。仅向可信的本地模型开放资料。详见[验收与限制](docs/w1-w2-delivery.md)。

### 0.4.2 日常 DSH 部署

也可在已安装插件的 package.json 旁放置本机专用 llama.local.json。只由部署者设置，勿将它放到资料库。内容为含 binary、weights 两个绝对路径的 JSON 对象，分别指向可信 llama-server 可执行文件与 GGUF 模型。该适配已用 Windows llama.cpp 和 Qwen3.5-0.8B-Q8_0 验证。使用 CPU、8192 上下文和本机随机端口，首次推理启动，空闲 90 秒退出。外部回环模型配置优先。未配置推理仍可使用知识库。

在「库设置」检查编纂模型，复制当前库 ID，为指定私有会话授权。Agent 调用工具时传 libraryId。编纂工具最多等 45 秒，较长任务可在任务面板查看或用 world_tree_job 查询，无需重复创建。只读会话可检索和核验证据。回滚允许恢复创建前就存在的同名未解析链接，发布后增加或编辑的依赖仍会阻止整批撤销。

## 本地文档

从 0.6 开始，在「知识库 → 挂载」或「库设置 → Markdown 目录」输入可信目录的绝对路径。默认只读、按需编纂。两端工作台均可使用，详见 [W2.6 原件与知识库](docs/w26.md)。

0.5 的 dsh-wiki 授权只服务于旧链接和兼容工具。旧授权不会自动迁入某个知识库。原目录、DSH_HOME/wiki 授权、操作历史及可重建索引沿用原位置。只启用世界树，勿同时加载旧插件。原有 wiki_search、wiki_read、wiki_create、wiki_update、memory_discover、聊天引用与 HTTP 兼容路径保留。库设置中的备份仅备份 SQLite 知识库，Markdown 目录和 DSH_HOME/wiki 需另行备份。文件授权不会继承知识库的自治设置。Windows 文件可见性检查使用随包附带的 fswin 扩展。

## W2.7 大库与本地编纂

SQLite 持久化 Markdown 的导航元数据。启动时复查原件，日常读取复用已解析的正文和图谱，仍逐文件检查变动。普通相对链接按同一挂载目录解析。标识符使用完整子串匹配。原生目录、图谱列表和独立工作台的页面列表超过 120 行时分窗口渲染。

自管本地模型处理 Markdown 时优先从原文候选句中选取证据，标题由程序提取。无候选句时仍走原有生成协议。选句可能遗漏上下文或生成笼统标题，请先用预览检查。外接模型与库内页面保留原有协议。

单库编纂每日默认 100,000 Token，按 UTC 日期记账，可在库设置修改。请求前保守预留，收到用量后结算，截断也计费。连接中断等无法确认消耗的请求保留预留至次日。每日额度不足会暂停自动队列，次日或调高限额后继续检查，已拦截的任务请在任务页检查后重试。该上限不含其他 DSH 会话和独立问答。

[同批 2,000 篇文档回归报告](docs/benchmarks/w27-20261226/README.md)
