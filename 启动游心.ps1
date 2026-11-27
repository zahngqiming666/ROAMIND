param([switch]$Lan,[switch]$Demo,[int]$Port=4317)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$runtimeRoot=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$node=if(Test-Path $runtimeRoot){$runtimeRoot}else{(Get-Command node).Source}
$version=& $node -p 'process.versions.node'
if([version]$version -lt [version]'24.22.0'){throw '需要 Node.js 24.22.0 或更高版本'}
$runtime=Join-Path $root 'work'
New-Item -Type Directory -Path $runtime -Force | Out-Null
$env:PORT=$Port
[string[]]$arguments=if($Demo){@('scripts/demo.mjs')}else{@('scripts/start-local.mjs')}
if($Demo -and $Lan){throw '演示身份仅绑定本机，局域网请使用普通账号服务。'}
if($Lan){$arguments+='--lan'}
$pidfile=Join-Path $runtime ('local-'+$Port+'.json')
if(Test-Path -LiteralPath $pidfile){$saved=Get-Content -Raw $pidfile|ConvertFrom-Json;$old=Get-Process -Id $saved.id -ErrorAction SilentlyContinue;if($old -and $old.StartTime.ToUniversalTime().Ticks.ToString() -eq $saved.start){throw '此端口的项目实例已在运行'}}
$instance=Start-Process -FilePath $node -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtime ('local-'+$Port+'.log')) -RedirectStandardError (Join-Path $runtime ('local-'+$Port+'-error.log'))
@{id=$instance.Id;start=$instance.StartTime.ToUniversalTime().Ticks.ToString()}|ConvertTo-Json|Set-Content $pidfile
for($i=0;$i -lt 30;$i++){Start-Sleep -Milliseconds 250;$instance.Refresh();if($instance.HasExited){throw '启动失败，请检查 work 中的 error.log'};try{$check=Invoke-RestMethod "http://127.0.0.1:$Port/api/v1/health" -TimeoutSec 2;if($check.status -eq 'ok'){Write-Output "游心 http://127.0.0.1:$Port/";Write-Output "伙伴与账号 http://127.0.0.1:$Port/companion.html";Write-Output "运营 http://127.0.0.1:$Port/ops/";return}}catch{}}
throw '服务未在等待时间内就绪，请检查日志'
