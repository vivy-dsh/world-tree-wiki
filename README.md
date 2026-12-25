# 世界树 · World Tree

独立的本地知识工作台。Wiki 摄入、草稿、发布、巡检、检索、归档和恢复全部使用本地 SQLite。无需部署 WeKnora、Redis、向量库或模型服务。无需 DIVA、DSH 或 MEMTLE。

![世界树工作台](docs/workbench.png)

## 本地源码内核

[WeKnora 服务端源码](engine/weknora) 随仓库提供。开发者首次从源码启用分块和改写质量检查时，用 Go 1.26 执行 `npm run build:kernel`，随后正常启动。工作台可点击「查看分块」，API 示例为 `GET /api/v1/passages?id=orders&version=1&q=支付`。标题与正文排名融合直接在 Node 中运行。详见[移植范围和验证](engine/README.md)。

## 启动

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

## 可选的 WeKnora 连接

服务启动前在本机进程环境中设置 WEKNORA_BASE_URL（含 /api/v1 的服务地址）、WEKNORA_KB_ID、WEKNORA_API_KEY。平台凭证还可设置 WEKNORA_TENANT_ID。使用最小权限的只读凭证。默认资源模式为 handle，不跟随上游重定向。用左上角菜单切库，输入检索词后点「查原文」执行知识库限定的检索。

已用模拟 HTTP 服务检查调用格式，尚未完成真实 WeKnora 联调。只有浏览已有远程库时才使用此连接。当前仅显示远程查询的前 50 页，不同步到本地，不开放远程编辑。图谱只画当前结果前 40 页之间的链接。

## 本地 API

所有路径前缀为 `/api/v1`。GET 默认 source=local，远程使用 source=weknora。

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

src/library.mjs 负责版本与链接，src/weknora.mjs 负责远端适配，src/server.mjs 提供服务，web 是浏览器工作台。第三方模块放在 vendor 和 engine/weknora，升级先核对来源和改动，运行测试后再替换。
