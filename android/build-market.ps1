param(
    [string]$Sdk = $env:ANDROID_HOME,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$Gradle = 'gradle',
    [string]$ProductionOrigin = $env:ROAMIND_PRODUCTION_ORIGIN,
    [string]$OutputDir = (Join-Path $PSScriptRoot '..\deliverables')
)
$ErrorActionPreference = 'Stop'
if (!$Sdk -or !(Test-Path -LiteralPath (Join-Path $Sdk 'platforms\android-36\android.jar'))) { throw 'Android SDK Platform 36 is required' }
if ($Jdk) { $env:JAVA_HOME = $Jdk }
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$gradleArgs = @('--console=plain','--no-daemon','--max-workers=3',':app:bundleRelease',':app:assembleRelease')
if ($ProductionOrigin) { $gradleArgs += "-ProamindProductionOrigin=$ProductionOrigin" }
Push-Location $PSScriptRoot
try {
    & $Gradle @gradleArgs
    if ($LASTEXITCODE -ne 0) { throw "Gradle build failed ($LASTEXITCODE)" }
    New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
    $suffix = if ($env:ROAMIND_STORE_FILE) {'signed'} else {'unsigned'}
    $apk = if ($suffix -eq 'signed') {'app-release.apk'} else {'app-release-unsigned.apk'}
    Copy-Item -LiteralPath 'app\build\outputs\bundle\release\app-release.aab' -Destination (Join-Path $OutputDir "ROAMIND-2.0.6-market-$suffix.aab")
    Copy-Item -LiteralPath "app\build\outputs\apk\release\$apk" -Destination (Join-Path $OutputDir "ROAMIND-2.0.6-market-$suffix.apk")
} finally { Pop-Location }

