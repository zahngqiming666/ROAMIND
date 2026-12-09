param(
 [string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME,
 [string]$BuildRoot = $env:ROAMIND_ANDROID_BUILD, [ValidateSet('true','false')][string]$ShowDemoContent = $(if ($env:SHOW_DEMO_CONTENT) { $env:SHOW_DEMO_CONTENT } else { 'true' }),
 [string]$Output = '',
 [ValidatePattern('^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$')][string]$ApplicationId = 'cn.roamind.journal',
 [string]$Label = '游心'
)
$ErrorActionPreference='Stop'
if (!$Sdk -and (Test-Path 'C:\devtools\android-sdk')) { $Sdk='C:\devtools\android-sdk' }
if (!$Jdk -and (Test-Path 'C:\devtools\jdk-17')) { $Jdk='C:\devtools\jdk-17' }
if (!$BuildRoot) { $BuildRoot=Join-Path ([System.IO.Path]::GetTempPath()) 'roamind-android' }
$env:JAVA_HOME=$Jdk
$config=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'app\build.gradle')
function setting([string]$Pattern,[string]$Name){$found=[regex]::Match($config,$Pattern);if(!$found.Success){throw "Missing $Name in app/build.gradle"};return $found.Groups[1].Value}
$compileSdk=setting '\bcompileSdk\s+(\d+)' 'compileSdk'
$buildTools=setting '\bbuildToolsVersion\s+[''"]([^''"]+)[''"]' 'buildToolsVersion'
$minSdk=setting '\bminSdk\s+(\d+)' 'minSdk'
$targetSdk=setting '\btargetSdk\s+(\d+)' 'targetSdk'
$versionCode=setting '\bversionCode\s+(\d+)' 'versionCode'
$versionName=setting '\bversionName\s+[''"]([^''"]+)[''"]' 'versionName'
$tool=Join-Path $Sdk "build-tools\$buildTools"
$platform=Join-Path $Sdk "platforms\android-$compileSdk\android.jar"
if (!(Test-Path -LiteralPath $platform) -or !(Test-Path -LiteralPath $tool)) { throw 'Install the Android SDK platform and build tools declared in app/build.gradle.' }
if (!$Output) { $Output=Join-Path $PSScriptRoot "..\deliverables\ROAMIND-$versionName.apk" }
$build=Join-Path $BuildRoot ('build-'+[Guid]::NewGuid().ToString('N'))
$src=Join-Path $PSScriptRoot 'app\src\main'
$gen=Join-Path $build 'gen'
$classes=Join-Path $build 'classes'
$dex=Join-Path $build 'dex'
New-Item -ItemType Directory -Force -Path $gen,$classes,$dex,(Split-Path $Output) | Out-Null
# Older Windows SDK binaries require an ASCII staging path for resources.
Copy-Item -LiteralPath $src -Destination (Join-Path $build 'src') -Recurse
$src=Join-Path $build 'src'
function run($Program, [string[]]$Arguments) { & $Program @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" } }
# Standalone SDK build of the debug variant, identical package, version, resources and Java sources.
[xml]$xml=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $src 'AndroidManifest.xml')
foreach ($element in $xml.SelectNodes('//*')) {
  foreach ($attribute in @($element.Attributes)) {
    $attribute.Value=$attribute.Value.Replace('${applicationId}',$ApplicationId)
  }
}
$xml.manifest.SetAttribute('package',$ApplicationId)
$namespace='http://schemas.android.com/apk/res/android'
$xml.manifest.application.SetAttribute('label',$namespace,$Label) | Out-Null
$xml.manifest.application.SetAttribute('debuggable',$namespace,'true') | Out-Null
foreach ($component in $xml.manifest.application.ChildNodes) {
  if ($component -isnot [System.Xml.XmlElement]) { continue }
  $componentName=$component.GetAttribute('name',$namespace)
  if ($componentName.StartsWith('.')) { $component.SetAttribute('name',$namespace,('cn.roamind.journal'+$componentName)) | Out-Null }
  if ($component.Name -eq 'provider') { $component.SetAttribute('authorities',$namespace,($ApplicationId+'.media')) | Out-Null }
}
$xml.manifest.application.SetAttribute('usesCleartextTraffic','http://schemas.android.com/apk/res/android','true') | Out-Null
$manifest=Join-Path $build 'AndroidManifest.xml'; $xml.Save($manifest)
[IO.File]::WriteAllText((Join-Path $src 'res\values\demo_flag.xml'),('<resources><bool name="show_demo_content">'+$ShowDemoContent.ToLowerInvariant()+'</bool></resources>'))
$resources=Join-Path $build 'resources.zip'
$apk=Join-Path $build 'resources.apk'
$assetDir=Join-Path $build 'visual-assets'
$node=(Get-Command node -ErrorAction Stop).Source
run $node @((Join-Path $PSScriptRoot 'sync-visual-assets.mjs'),'--output',$assetDir,'--include-example',$ShowDemoContent.ToLowerInvariant())
run "$tool\aapt2.exe" @('compile','--dir',"$src\res",'-o',$resources)
run "$tool\aapt2.exe" @('link','-o',$apk,'--manifest',$manifest,'-I',$platform,'--java',$gen,'--custom-package','cn.roamind.journal','--min-sdk-version',$minSdk,'--target-sdk-version',$targetSdk,'--version-code',$versionCode,'--version-name',$versionName,$resources)
[string[]]$sources=Get-ChildItem "$src\java",$gen -Recurse -Filter '*.java' | ForEach-Object FullName
run "$Jdk\bin\javac.exe" (@('-encoding','UTF-8','--release','17','-classpath',($platform+[IO.Path]::PathSeparator+"$tool\core-lambda-stubs.jar"),'-d',$classes)+$sources)
$jar=Join-Path $build 'classes.jar'
run "$Jdk\bin\jar.exe" @('cf',$jar,'-C',$classes,'.')
run "$Jdk\bin\java.exe" @('-cp',"$tool\lib\d8.jar",'com.android.tools.r8.D8','--min-api',$minSdk,'--lib',$platform,'--output',$dex,$jar)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::Open($apk,[IO.Compression.ZipArchiveMode]::Update)
try {
  foreach($file in Get-ChildItem -LiteralPath $dex -Filter '*.dex') { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$file.Name,[IO.Compression.CompressionLevel]::Optimal) | Out-Null }
  # Android AssetManager expects POSIX paths, including archives built on Windows.
  foreach($file in Get-ChildItem -LiteralPath $assetDir -File -Recurse){
    $relative=$file.FullName.Substring($assetDir.TrimEnd('\').Length+1).Replace('\','/')
    $level = if ($file.Extension -in @('.woff2','.webp','.jpg','.mp4','.m4a')) { [IO.Compression.CompressionLevel]::NoCompression } else { [IO.Compression.CompressionLevel]::Optimal }
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,('assets/'+$relative),$level) | Out-Null
  }
} finally { $archive.Dispose() }
$aligned=Join-Path $build 'aligned.apk'
run "$tool\zipalign.exe" @('-f','4',$apk,$aligned)
# Test signing material is outside the source tree and never included in the APK handover.
$signingValues=@($env:ROAMIND_STORE_FILE,$env:ROAMIND_STORE_PASSWORD,$env:ROAMIND_KEY_ALIAS,$env:ROAMIND_KEY_PASSWORD)
$customSigning=($signingValues | Where-Object { $_ }).Count -gt 0
if ($customSigning -and ($signingValues | Where-Object { $_ }).Count -ne 4) { throw 'Existing signing requires all four ROAMIND_STORE/KEY environment variables.' }
$store=if($customSigning){$env:ROAMIND_STORE_FILE}else{Join-Path $BuildRoot 'roamind-test.p12'}
if ($customSigning -and !(Test-Path -LiteralPath $store)) { throw 'Configured signing file was not found.' }
if (!$customSigning -and !(Test-Path -LiteralPath $store)){
  run "$Jdk\bin\keytool.exe" @('-genkeypair','-keystore',$store,'-storepass','android','-keypass','android','-alias','roamind-test','-keyalg','RSA','-keysize','3072','-validity','3650','-dname','CN=ROAMIND Local Test')
}
$signOptions=if($customSigning){@('--ks-key-alias',$env:ROAMIND_KEY_ALIAS,'--ks-pass','env:ROAMIND_STORE_PASSWORD','--key-pass','env:ROAMIND_KEY_PASSWORD')}else{@('--ks-key-alias','roamind-test','--ks-pass','pass:android','--key-pass','pass:android')}
run "$Jdk\bin\java.exe" (@('-jar',"$tool\lib\apksigner.jar",'sign','--v4-signing-enabled','false','--ks',$store)+$signOptions+@('--out',$Output,$aligned))
run "$Jdk\bin\java.exe" @('-jar',"$tool\lib\apksigner.jar",'verify','--min-sdk-version',$minSdk,'--verbose','--print-certs',$Output)
run "$tool\zipalign.exe" @('-c','4',$Output)
Get-FileHash -Algorithm SHA256 -LiteralPath $Output

