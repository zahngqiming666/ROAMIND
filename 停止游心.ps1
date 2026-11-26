param([int]$Port=4317)
$pidfile=Join-Path $PSScriptRoot ('work/local-'+$Port+'.json')
if(!(Test-Path -LiteralPath $pidfile)){Write-Output '没有记录的项目实例';return}
$saved=Get-Content -Raw $pidfile|ConvertFrom-Json
$p=Get-Process -Id $saved.id -ErrorAction SilentlyContinue
if($p -and $p.ProcessName -eq 'node' -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $saved.start){Stop-Process -Id $p.Id;Write-Output '本项目实例已停止'}
Remove-Item -LiteralPath $pidfile
