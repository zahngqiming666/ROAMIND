param(
 [string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME,
 [string]$BuildRoot = $env:ROAMIND_ANDROID_BUILD, [ValidateSet('true','false')][string]$ShowDemoContent = $(if ($env:SHOW_DEMO_CONTENT) { $env:SHOW_DEMO_CONTENT } else { 'true' }),
 [string]$Output = (Join-Path $PSScriptRoot '..\deliverables\ROAMIND-2.1.9-demo.apk')
)
$ErrorActionPreference='Stop'
if (!$Sdk -and (Test-Path 'C:\devtools\android-sdk')) { $Sdk='C:\devtools\android-sdk' }
if (!$Jdk -and (Test-Path 'C:\devtools\jdk-17')) { $Jdk='C:\devtools\jdk-17' }
if (!$BuildRoot) { $BuildRoot=Join-Path ([System.IO.Path]::GetTempPath()) 'roamind-android' }
$env:JAVA_HOME=$Jdk
$tool=@('36.0.0','35.0.0','34.0.0') | ForEach-Object { Join-Path $Sdk "build-tools\$_" } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (!$tool) { $tool = (Get-ChildItem (Join-Path $Sdk 'build-tools') -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName }
$platform=@('android-36','android-35','android-34') | ForEach-Object { Join-Path $Sdk "platforms\$_\android.jar" } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (!$platform) { $platform = (Get-ChildItem (Join-Path $Sdk 'platforms') -Directory | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'android.jar' } | Where-Object { Test-Path $_ } | Select-Object -First 1) }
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
$xml.manifest.SetAttribute('package','cn.roamind.journal')
$xml.manifest.application.SetAttribute('usesCleartextTraffic','http://schemas.android.com/apk/res/android','true') | Out-Null
$manifest=Join-Path $build 'AndroidManifest.xml'; $xml.Save($manifest)
[IO.File]::WriteAllText((Join-Path $src 'res\values\demo_flag.xml'),('<resources><bool name="show_demo_content">'+$ShowDemoContent.ToLowerInvariant()+'</bool></resources>'))
$resources=Join-Path $build 'resources.zip'
$apk=Join-Path $build 'resources.apk'
$assetDir=Join-Path $build 'visual-assets'
$node=(Get-Command node -ErrorAction Stop).Source
run $node @((Join-Path $PSScriptRoot 'sync-visual-assets.mjs'),'--output',$assetDir,'--include-example',$ShowDemoContent.ToLowerInvariant())
run "$tool\aapt2.exe" @('compile','--dir',"$src\res",'-o',$resources)
run "$tool\aapt2.exe" @('link','-o',$apk,'--manifest',$manifest,'-I',$platform,'--java',$gen,'--min-sdk-version','29','--target-sdk-version','36','--version-code','20109','--version-name',$(if($ShowDemoContent -eq 'true'){'2.1.9-demo'}else{'2.1.9'}),$resources)
[string[]]$sources=Get-ChildItem "$src\java",$gen -Recurse -Filter '*.java' | ForEach-Object FullName
run "$Jdk\bin\javac.exe" (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',($platform+[IO.Path]::PathSeparator+"$tool\core-lambda-stubs.jar"),'-d',$classes)+$sources)
$jar=Join-Path $build 'classes.jar'
run "$Jdk\bin\jar.exe" @('cf',$jar,'-C',$classes,'.')
run "$Jdk\bin\java.exe" @('-cp',"$tool\lib\d8.jar",'com.android.tools.r8.D8','--min-api','29','--lib',$platform,'--output',$dex,$jar)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::Open($apk,[IO.Compression.ZipArchiveMode]::Update)
try {
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $dex 'classes.dex'),'classes.dex',[IO.Compression.CompressionLevel]::Optimal) | Out-Null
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
$store=Join-Path $BuildRoot 'roamind-test.p12'
if (!(Test-Path -LiteralPath $store)){
  run "$Jdk\bin\keytool.exe" @('-genkeypair','-keystore',$store,'-storepass','android','-keypass','android','-alias','roamind-test','-keyalg','RSA','-keysize','3072','-validity','3650','-dname','CN=ROAMIND Local Test')
}
run "$Jdk\bin\java.exe" @('-jar',"$tool\lib\apksigner.jar",'sign','--v4-signing-enabled','false','--ks',$store,'--ks-pass','pass:android','--key-pass','pass:android','--out',$Output,$aligned)
run "$Jdk\bin\java.exe" @('-jar',"$tool\lib\apksigner.jar",'verify','--min-sdk-version','24','--verbose','--print-certs',$Output)
Get-FileHash -Algorithm SHA256 -LiteralPath $Output

