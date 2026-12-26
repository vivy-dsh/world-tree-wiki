# 上游代码与改动

本次仅引入下列文件，未整体分发第三方项目。运行依赖与完整版本记录在 package-lock.json。以下路径均相对项目根目录。

| 来源 | 本地落点与调整 | 许可 |
|---|---|---|
| [Tencent/WeKnora 服务端](https://github.com/Tencent/WeKnora/tree/4818e29f8a7dd6d33402181e4eb7441a6691270f) | src/kernel.ts 和 src/split.ts 转译分块、相似度、片段截取和改写质量检查。engine/weknora 原始快照，[构建裁剪说明](engine/README.md) | [许可](engine/weknora/LICENSE) 与 [附属声明](engine/weknora/THIRD_PARTY_NOTICES.md) |
| [Tencent/WeKnora 官方客户端](https://github.com/Tencent/WeKnora/tree/4818e29f8a7dd6d33402181e4eb7441a6691270f/packages/dsh-weknora/src) | vendor/weknora/client.ts 内联必要配置类型，调整构造函数以直接使用 Node TS 类型擦除，开放 fetchJson，禁止凭证请求跟随重定向。render.ts 调整截断以保留完整码点 | [上游许可的 MIT 主体](vendor/weknora/LICENSE)，仅取项目自身这两个文件 |
| [yangdongzhen590/dsh-knj-obsidian](https://github.com/yangdongzhen590/dsh-knj-obsidian/tree/15609883e2d1cbe5b1d8f0e1cdc86e3913bb4a4f/src) | vendor/knj/graph-layout.ts 保留标签布局。fusion.ts 移植 src/drill.ts 的 fuseSeedRanks，使用独立类型，第二路改为正文排名。related-check.ts 用最小只读类型替换 VaultStore 和 WikiCategory 的外部类型依赖 | [MIT](vendor/knj/LICENSE) |
| [KnowifyLab/Understand-Anything](https://github.com/KnowifyLab/Understand-Anything/blob/964fd1f5ff5f825c3200d4c3826258c5fe23df89/understand-anything-plugin/packages/core/src/search-tokenizer.ts) | vendor/understand/search-tokenizer.ts 原始分词器 | [MIT](vendor/understand/LICENSE) |
| 自有 dsh-wiki 提交 13e7423c1cc2f421026c7a67f784d8c839f1228a 的 src/wiki/parse.mjs | vendor/wiki/parse.ts，补充类型并把 Wiki 目标保存在 token.meta.target。与 skillre 的同名包无关 | 源包声明 MIT，原仓没有独立版权文件。[来源记录](vendor/wiki/NOTICE.md) |

dsh-knowledge、Basic Memory、skillre/dsh-wiki 仅作为设计参考。未复制其实现、模板和技能文本。原型不加载任何宿主插件。

## Local Markdown vault

The integrated vault under src/vault and its regression tests adapt vivy-dsh/dsh-wiki at 13e7423 (MIT as declared by its package manifest). Original DSH subject and audience helpers come from diva-dsh/plugins/_shared. Changes include native node:sqlite storage, shared host lifecycle and World Tree tab navigation. fswin 3.25.1108 is bundled for Windows file attribute checks under its MIT license.

W3.1 从 [Tencent/WeKnora wikiGraphLayout.ts](https://github.com/Tencent/WeKnora/blob/b2d3bbe7e2da631fdeea2af72ec5ee961e894cea/frontend/src/views/knowledge/wiki/wikiGraphLayout.ts#L29-L89) 抽取 graphCommunities 至 vendor/weknora/communities.ts，移除模块导出供两套工作台共享。Copyright (C) 2026 Tencent. [MIT 主体声明](vendor/weknora/LICENSE)。
