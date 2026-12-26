# W2.9 项目接手评测

使用相邻 WorldMemEval 74a6e46 的 e2 快照、题目和 QuickJS 判分器。按该仓 e2/README.md 准备 .runs/e2，含 quickjs-emscripten。Node 24.22.3，Windows，llama.cpp。直接回放只需 Node、WorldMemEval 与对应快照。

```powershell
$env:E2=(Resolve-Path ../worldmemeval).Path
$env:RUN29=(Resolve-Path docs/benchmarks/w29-20261226).Path
node engine/w29/score.mjs --verify
node engine/w29/audit.mjs
```

重跑请新建临时目录。SM 是托管 0.8B、CODER 是接手模型的受信任本地配置，各自包含 binary 和 weights 绝对路径。生成调用走本机回环地址，接手阶段使用 GPU。配置、临时数据库与模型文件不进仓库。

```powershell
npm run build
$env:SM='C:\path\small.json'
$env:CODER='C:\path\coder.json'
$root=New-Item -ItemType Directory (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
$env:RUN29=(New-Item -ItemType Directory "$root/study").FullName
node engine/w29/build.mjs
node engine/w29/prepare.mjs
node engine/w29/run.mjs
node engine/w29/run.mjs navigation
node engine/w29/run.mjs audit
node engine/w29/receipts.mjs
node engine/w29/score.mjs
node engine/w29/audit.mjs
```

build 只读快照。prepare 导出工单、入口和项目文件，作答脚本不读取隐藏判分条件。run 的三个模式分别保存补丁与事前预测、单独导航、纯分词回放。中断可续跑，修改参数或模型后换新目录。score 只在受限 QuickJS 中执行补丁。audit 核对作答材料哈希并统计消融覆盖率。

可选开发集回归使用 engine/w28/README.md 获取 16 份文件，放在 $root/recheck/docs 中。设置 RUN 指向 $root/recheck 后运行 node engine/w28/build.mjs SM，再执行 receipts 生成额外对照。W2.8 历史结果使用提交 69e6dce 的旧编纂器。
