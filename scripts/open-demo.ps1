param([int]$Port=4318,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
$origin="http://127.0.0.1:$Port"
$root=Split-Path $PSScriptRoot
$version=(Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'package.json')|ConvertFrom-Json).version
function Test-Demo {
    try {
        $health=Invoke-RestMethod "$origin/api/v1/health" -TimeoutSec 2
        $config=Invoke-RestMethod "$origin/api/v1/config" -TimeoutSec 2
        $tours=Invoke-RestMethod "$origin/api/v1/tours" -TimeoutSec 2
        return $health.status -eq 'ok' -and $health.version -eq $version -and $config.demo_content_enabled -and $tours.items.Count -ge 3 -and ($tours.items.title -match '沙溪')
    } catch { return $false }
}
if (!(Test-Demo)) {
    $requestedPort=$Port
    while (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue) {
        if ($PSBoundParameters.ContainsKey('Port')) { throw "端口 $Port 正在运行其他实例；指定空闲端口可打开当前版本。" }
        $Port++
        if ($Port -gt $requestedPort+9) { throw '演示端口正在使用。请指定一个空闲端口。' }
        $origin="http://127.0.0.1:$Port"
        if (Test-Demo) { break }
    }
    if (!(Test-Demo)) { & (Join-Path $root '启动游心.ps1') -Demo -Port $Port }
}
if (!(Test-Demo)) { throw '本机演示服务尚未就绪。请核对启动日志和端口。' }
if (!$NoBrowser) { Start-Process "$origin/#journeys" }
Write-Host "我的手账　$origin/#journeys"
Write-Host "跟团与栏目　$origin/#tours"
Write-Host "游心服务　$origin/#services"
Write-Host "摄影手账　$origin/example/index.html"
Write-Host "运营工作台　$origin/ops/"

