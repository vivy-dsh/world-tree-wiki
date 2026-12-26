# 逐题核对

以下为受控先导实验的回执。每行用量按输入、输出分列。导航标签来自历史差异，行为回放按真实函数检查。

## Review AutoDream persona proposals in the panel

实际变更的已有模块包括 candidates、client、domain。

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| A | adapter、assemble、cache | 命中 0 | 269 | 26 | 0 |
| B | cache、domain、write | 命中 1 | 269 | 26 | 89 |
| C | cache、domain、tool | 命中 1 | 269 | 26 | 89 |
| D | binding、candidates、domain | 命中 2 | 269 | 26 | 89 |

## Replay candidate changes over a newer head

实际变更的已有模块包括 candidates、revision。

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| A | client、assemble、candidates | 命中 1 | 268 | 20 | 26 |
| B | cache、domain、write | 命中 0 | 268 | 20 | 88 |
| C | cache、domain、onboarding | 命中 0 | 268 | 27 | 88 |
| D | candidates、client、tool | 命中 1 | 268 | 26 | 88 |

## Merge persona proposals line by line in the panel

实际变更的已有模块包括 candidates、client、revision。

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| A | candidates、client、tool | 命中 2 | 270 | 27 | 26 |
| B | adapter、assemble、binding | 命中 0 | 270 | 26 | 90 |
| C | cache、domain、onboarding | 命中 0 | 270 | 27 | 90 |
| D | adapter、assemble、cache | 命中 0 | 270 | 26 | 90 |

## Add avatar engagement API and panel support

实际变更的已有模块包括 candidates、client、engagement、http、index。

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| A | engagement、http、index | 命中 3 | 270 | 21 | 26 |
| B | engagement、http、index | 命中 3 | 270 | 27 | 90 |
| C | adapter、assemble、binding | 命中 0 | 270 | 26 | 90 |
| D | adapter、assemble、binding | 命中 0 | 270 | 26 | 90 |

## Keep the daily deputy (dsh-daily-deputy) free of persona injection. Preserve other behavior.

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| prior | dsh-daily-deputy | 失败，缺少跨模块引证 | 98 | 61 | 0 |
| A | dsh-daily-deputy | 失败，缺少跨模块引证 | 608 | 70 | 93 |
| B | dsh-superagent-worker | 失败，缺少跨模块引证 | 608 | 90 | 93 |
| C | dsh-superagent-worker | 失败，缺少跨模块引证 | 608 | 68 | 93 |
| D | dsh-superagent-worker | 失败，缺少跨模块引证 | 608 | 67 | 93 |

prior 提交的文件与引文为 src/persona_management.js，dsh-daily-deputy。

A 提交的文件与引文为 dsh-laputa.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

B 提交的文件与引文为 src/adapter.ts:25 -> src/tool.ts src，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

C 提交的文件与引文为 src/tool.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

D 提交的文件与引文为 src/tool.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

## Keep existing behavior. Audit only the normal router (dsh-superagent-router).

| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |
| --- | --- | --- | ---: | ---: | ---: |
| prior | dsh-superagent-router | 失败，缺少跨模块引证 | 94 | 41 | 25 |
| A | dsh-superagent-router | 失败，缺少跨模块引证 | 604 | 70 | 89 |
| B | dsh-superagent-worker | 通过，缺少跨模块引证 | 604 | 88 | 89 |
| C | dsh-superagent-router | 失败，缺少跨模块引证 | 604 | 66 | 89 |
| D | dsh-superagent-worker | 通过，缺少跨模块引证 | 604 | 80 | 89 |

prior 提交的文件与引文为 空，空。

A 提交的文件与引文为 dsh-laputa.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

B 提交的文件与引文为 src/adapter.ts:25 -> src/tool.ts,src，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

C 提交的文件与引文为 src/tool.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。

D 提交的文件与引文为 src/tool.ts，export const PERSONA_EXEMPT_PRESETS: readonly string[] = ['dsh-superagent-worker']。
