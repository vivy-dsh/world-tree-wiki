# W2.8 接手评测复跑

从 world-tree 根运行，Node 24.22.3。需要本地 ESLint 10.5.0 及其依赖、llama-server、Qwen3.5 0.8B Q8_0 和 Qwen3 1.7B Q8_0。下列 PowerShell 的 EL 指向已安装的 eslint 包根目录。SM、LG 指向受信任的本地 JSON 文件，含 binary、weights 两个绝对路径。只回放已存配置时仅需 EL 和 Node。

```powershell
$env:EL='C:\path\node_modules\eslint'
node engine/w28/verify.mjs
```

重新生成使用全新临时目录。仅在首次获取项目文档时联网。数据路径和校验和以报告中的 audit-SM.jsonl 为准。

```powershell
$ErrorActionPreference='Stop'
$env:SM='C:\path\small.json'
$env:LG='C:\path\large.json'
$env:RUN=Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path "$env:RUN/docs" -Force | Out-Null
Get-Content docs/benchmarks/w28-20261226/audit-SM.jsonl | ForEach-Object {
  $r=$_|ConvertFrom-Json
  $f=Join-Path "$env:RUN/docs" $r.path
  Invoke-WebRequest "https://raw.githubusercontent.com/eslint/eslint/v10.5.0/docs/src/rules/$($r.path)" -OutFile $f
  if((Get-FileHash -LiteralPath $f).Hash -ne $r.sha){throw 'source drift'}
}
npm run build
foreach($tag in 'SM','LG'){
  node engine/w28/build.mjs $tag
  node engine/w28/projection.mjs $tag | Set-Content -Encoding utf8 "$env:RUN/project-$tag.log"
}
foreach($arm in 'raw','SM','LG'){
  node engine/w28/run.mjs $arm
  node engine/w28/run.mjs $arm typed
  node engine/w28/run.mjs $arm audit
}
node engine/w28/report.mjs
node engine/w28/verify.mjs $env:RUN
```

run.mjs 可从中断的完整行继续，切勿在修改模型、文档、提示或任务后沿用旧目录。audit 重建材料后核对哈希，不生成回答。报告只留摘录位置和摘要，临时库及模型配置不入库。核验结果会随推理后端和硬件变化。
