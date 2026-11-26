param([switch]$Stop,[switch]$NoOpen)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$runtimeDirectory=Join-Path $projectRoot 'work/remote-access'
$configurationPath=Join-Path $runtimeDirectory 'runtime.json'
New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
$configuration=if(Test-Path -LiteralPath $configurationPath){Get-Content -LiteralPath $configurationPath -Raw -Encoding UTF8 | ConvertFrom-Json}else{$null}
$nodeCandidates=@($configuration.nodePath,(Join-Path $projectRoot 'work/tools/node.exe'),(Get-Command node -ErrorAction SilentlyContinue).Source)
$nodePath=$null
foreach($candidate in $nodeCandidates){if($candidate -and (Test-Path -LiteralPath $candidate)){try{$version=[version]((& $candidate --version).TrimStart('v'));if($version -ge [version]'24.22.0'){$nodePath=$candidate;break}}catch{}}}
if(!$nodePath){throw '需要 Node.js 24.22 或更新版本。安装后再次双击一键远程连接。'}
if($Stop){& $nodePath (Join-Path $PSScriptRoot 'remote-access.mjs') --stop;exit $LASTEXITCODE}
$cloudflaredPath=$configuration.cloudflaredPath
if(!$cloudflaredPath -or !(Test-Path -LiteralPath $cloudflaredPath)){
 $cloudflaredPath=Join-Path $runtimeDirectory 'cloudflared.exe'
 if(!(Test-Path -LiteralPath $cloudflaredPath)){
  Write-Host '正在下载 Cloudflare 官方连接工具…'
  Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $cloudflaredPath -UseBasicParsing
 }
}
@{nodePath=$nodePath;cloudflaredPath=$cloudflaredPath;upstreamPort=4360}|ConvertTo-Json|Set-Content -LiteralPath $configurationPath -Encoding UTF8
$statePath=Join-Path $runtimeDirectory 'state.json'
if(Test-Path -LiteralPath $statePath){
 $previous=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
 if($previous.status -in @('running','starting')){
  try{$status=Invoke-RestMethod -Uri "http://127.0.0.1:$($previous.controlPort)/status" -Headers @{Authorization="Bearer $($previous.controlKey)"} -TimeoutSec 2;if($status.status -eq 'running'){if(!$NoOpen){Start-Process -FilePath (Join-Path $projectRoot '远程连接/打开远程连接.html')};Write-Host '远程连接正在运行。';exit 0}}catch{}
 }
}
$daemonScript=Join-Path $PSScriptRoot 'remote-access.mjs'
$started=Start-Process -FilePath $nodePath -ArgumentList @('"'+$daemonScript+'"') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeDirectory 'launcher.out.log') -RedirectStandardError (Join-Path $runtimeDirectory 'launcher.err.log') -PassThru
Write-Host '正在连接游心，请稍候…'
for($attempt=0;$attempt -lt 90;$attempt++){
 Start-Sleep -Milliseconds 1000
 if(Test-Path -LiteralPath $statePath){
  try{$current=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json}catch{continue}
  if($current.pid -eq $started.Id){
   if($current.status -eq 'running'){if(!$NoOpen){Start-Process -FilePath (Join-Path $projectRoot '远程连接/打开远程连接.html')};Write-Host '连接已就绪，二维码和 URL 已写入源码目录的“远程连接”。';exit 0}
   if($current.status -eq 'failed'){throw $current.message}
  }
 }
 $started.Refresh();if($started.HasExited){throw '连接程序已退出，请查看 work/remote-access/launcher.err.log。'}
}
throw '连接仍未就绪，请查看 work/remote-access/tunnel.log。'
