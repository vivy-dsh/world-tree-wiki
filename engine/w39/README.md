# 时间切分的接手回放

用 Node 24、Git、Playwright 和本机 Chrome 运行。Chrome 工作进程在独立离线浏览器上下文中执行补丁，阻止网络和服务工作线程。模型是本机 llama-server 托管的 Qwen2.5-Coder-14B-Instruct Q4_K_M，GGUF 的 SHA-256 为 2946d28c9e1bb2bcae6d42e8678863a31775df6f740315c7d7e6d6b6411f5937。配置文件仅在本机保存 binary 和 weights 两个绝对路径。PW_PATH 可指向现有 Playwright 模块。

先构建世界树。用新的工作目录作为 LAB，不要混入其他实验文件。将 github.com/sindresorhus 下面的 camelcase、pretty-bytes、indent-string 和 decamelize 完整 Git 历史分别克隆到 LAB 下的同名目录。可以用 --no-checkout，不需运行上游安装脚本。准备阶段只读目标的父版本。检查器独立加载目标版本。

```sh
npm run build
node engine/w39/prepare.mjs "$LAB"
node engine/w39/run.mjs "$LAB" "$CONFIG"
node engine/w39/score.mjs "$LAB"
node engine/w39/report.mjs "$LAB" "$OUT/first"
node engine/w39/run.mjs "$LAB" "$CONFIG" --review
node engine/w39/score.mjs "$LAB" --review
node engine/w39/report.mjs "$LAB" "$OUT/review" --review
node engine/w39/combine.mjs "$OUT"
node engine/w39/text.mjs "$LAB" "$CONFIG"
node engine/w39/score.mjs "$LAB" --text
node engine/w39/report.mjs "$LAB" "$OUT/blocks" --text
node engine/w39/score.mjs "$LAB" --text --fences
node engine/w39/report.mjs "$LAB" "$OUT/fences" --text --fences
node engine/w39/totals.mjs "$LAB" "$OUT"
```

LAB 保存模型响应、补丁与上游原文。发布目录 OUT 仅包含去掉全文的回执、选定风险文字和分析，不提交上游检出、模型或连接配置。首轮输入生成、控制条件及复核差异见 [protocol.md](protocol.md)。时间线按首父提交回放，过滤掉截止时不再出现的内容。D 与 E 的页面只包含摘要和最多六条仍然存在的片段，不会自动重建整份设计史。图谱链接按时间前后连接，不能推断真实因果。A 到 E 完整实现完全相同，所有补丁都在独立工作线程里运行一次。通过条件是全部预置功能和回归断言通过。

复核组的 receipts.json 只包含新增请求，summary.json 合计首轮和复核。blocks 子目录复用复核组的事前预测，合计时只加 A 到 E。controls.json 为最终总账。相同的材料实际输入按模型的 prompt_tokens 校验，各组输出不同。缓存只单列，不从输入中扣除。模型推理以外的磁盘、CPU、GPU、人员时间等成本不折算为 Token。
