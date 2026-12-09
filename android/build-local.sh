#!/usr/bin/env bash
# Build the installable demo locally with the Android SDK, without Gradle or CI.
set -euo pipefail
export ROAMIND_SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec python3 - "$@" <<'PY'
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

android = Path(os.environ['ROAMIND_SCRIPT_DIR'])
project = android.parent
parser = argparse.ArgumentParser(prog='android/build-local.sh', description='Build a locally signed ROAMIND demo APK.')
parser.add_argument('--sdk', default=os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT'))
parser.add_argument('--jdk', default=os.environ.get('JAVA_HOME'))
parser.add_argument('--build-root', default=os.environ.get('ROAMIND_ANDROID_BUILD', str(Path(tempfile.gettempdir()) / 'roamind-android')))
parser.add_argument('--show-demo-content', choices=('true', 'false'), default=os.environ.get('SHOW_DEMO_CONTENT', 'true'))
parser.add_argument('--output', help='Output APK path; defaults to deliverables/ROAMIND-<version>.apk.')
parser.add_argument('--application-id', default='cn.roamind.journal', help='Use a distinct package for a side-by-side installation.')
parser.add_argument('--label', default='游心', help='Launcher name for this installation.')
parser.add_argument('--keep-build', action='store_true', help='Keep the staging directory for inspection.')
args = parser.parse_args()
if not re.fullmatch(r'[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){2,}', args.application_id):
    parser.error('--application-id must be a valid lower-case Android package name.')
if not args.label.strip() or len(args.label) > 32:
    parser.error('--label must contain 1–32 characters.')
if not args.sdk:
    parser.error('Set ANDROID_HOME/ANDROID_SDK_ROOT or pass --sdk.')
if not args.jdk:
    javac = shutil.which('javac')
    if javac:
        args.jdk = str(Path(javac).resolve().parent.parent)
    else:
        parser.error('Set JAVA_HOME or pass --jdk pointing to a complete JDK 17 or later.')
sdk, jdk = Path(args.sdk).expanduser().resolve(), Path(args.jdk).expanduser().resolve()
config = (android / 'app/build.gradle').read_text(encoding='utf-8')

def setting(pattern, name):
    match = re.search(pattern, config)
    if not match:
        parser.error('Cannot read ' + name + ' from android/app/build.gradle.')
    return match.group(1)

compile_sdk = setting(r'\bcompileSdk\s+(\d+)', 'compileSdk')
build_tools = setting(r"\bbuildToolsVersion\s+['\"]([^'\"]+)['\"]", 'buildToolsVersion')
minimum_sdk = setting(r'\bminSdk\s+(\d+)', 'minSdk')
target_sdk = setting(r'\btargetSdk\s+(\d+)', 'targetSdk')
version_code = setting(r'\bversionCode\s+(\d+)', 'versionCode')
version_name = setting(r"\bversionName\s+['\"]([^'\"]+)['\"]", 'versionName')
output = Path(args.output).expanduser().resolve() if args.output else project / 'deliverables' / ('ROAMIND-' + version_name + '.apk')
tools = sdk / 'build-tools' / build_tools
platform = sdk / 'platforms' / ('android-' + compile_sdk) / 'android.jar'
required = [platform, tools / 'aapt2', tools / 'zipalign', tools / 'lib/d8.jar', tools / 'lib/apksigner.jar']
required += [jdk / 'bin' / name for name in ('java', 'javac', 'jar', 'keytool')]
for item in required:
    if not item.is_file():
        parser.error('Required build tool is missing: ' + str(item))
node = shutil.which('node')
if not node:
    parser.error('Node.js is required to stage the shared client assets.')
build_root = Path(args.build_root).expanduser().resolve()
build_root.mkdir(parents=True, exist_ok=True)
build = Path(tempfile.mkdtemp(prefix='build-', dir=build_root))
output.parent.mkdir(parents=True, exist_ok=True)
env = os.environ.copy()
env['JAVA_HOME'] = str(jdk)

def run(program, *arguments):
    subprocess.run([str(program), *(str(arg) for arg in arguments)], env=env, cwd=project, check=True)

try:
    source = build / 'src'
    shutil.copytree(android / 'app/src/main', source)
    generated, classes, dex = (build / name for name in ('gen', 'classes', 'dex'))
    for directory in (generated, classes, dex):
        directory.mkdir()
    namespace = 'http://schemas.android.com/apk/res/android'
    ET.register_namespace('android', namespace)
    manifest = ET.parse(source / 'AndroidManifest.xml')
    for element in manifest.iter():
        for attribute, value in list(element.attrib.items()):
            element.set(attribute, value.replace('${applicationId}', args.application_id))
    manifest.getroot().set('package', args.application_id)
    app = manifest.getroot().find('application')
    app.set('{' + namespace + '}label', args.label)
    # Java/R stay in the source namespace; only installation identity changes.
    for component in app:
        name = component.get('{' + namespace + '}name', '')
        if name.startswith('.'):
            component.set('{' + namespace + '}name', 'cn.roamind.journal' + name)
        if component.tag == 'provider':
            component.set('{' + namespace + '}authorities', args.application_id + '.media')
    # Matches the existing local debug build; production signing is separate.
    manifest.getroot().find('application').set('{' + namespace + '}usesCleartextTraffic', 'true')
    manifest.getroot().find('application').set('{' + namespace + '}debuggable', 'true')
    manifest_path = build / 'AndroidManifest.xml'
    manifest.write(manifest_path, encoding='utf-8', xml_declaration=True)
    values = source / 'res/values'
    values.mkdir(parents=True, exist_ok=True)
    (values / 'demo_flag.xml').write_text('<resources><bool name="show_demo_content">' + args.show_demo_content + '</bool></resources>', encoding='utf-8')
    assets = build / 'visual-assets'
    run(node, android / 'sync-visual-assets.mjs', '--output', assets, '--include-example', args.show_demo_content)
    resource_zip, resource_apk = build / 'resources.zip', build / 'resources.apk'
    run(tools / 'aapt2', 'compile', '--dir', source / 'res', '-o', resource_zip)
    run(tools / 'aapt2', 'link', '-o', resource_apk, '--manifest', manifest_path, '-I', platform,
        '--java', generated, '--custom-package', 'cn.roamind.journal', '--min-sdk-version', minimum_sdk, '--target-sdk-version', target_sdk,
        '--version-code', version_code, '--version-name', version_name, resource_zip)
    sources = sorted((source / 'java').rglob('*.java')) + sorted(generated.rglob('*.java'))
    if not sources:
        raise RuntimeError('No Java sources found.')
    classpath = str(platform) + os.pathsep + str(tools / 'core-lambda-stubs.jar')
    # Match the Gradle Java 17 language/bytecode level; D8 targets the Android min SDK.
    run(jdk / 'bin/javac', '-encoding', 'UTF-8', '--release', '17',
        '-classpath', classpath, '-d', classes, *sources)
    classes_jar = build / 'classes.jar'
    run(jdk / 'bin/jar', 'cf', classes_jar, '-C', classes, '.')
    run(jdk / 'bin/java', '-cp', tools / 'lib/d8.jar', 'com.android.tools.r8.D8', '--min-api', minimum_sdk,
        '--lib', platform, '--output', dex, classes_jar)
    with zipfile.ZipFile(resource_apk, 'a', compression=zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(dex.glob('*.dex')):
            archive.write(file, file.name)
        for file in sorted(assets.rglob('*')):
            if file.is_file():
                archive.write(file, 'assets/' + file.relative_to(assets).as_posix())
    aligned = build / 'aligned.apk'
    run(tools / 'zipalign', '-f', '4', resource_apk, aligned)
    # Keep test signing material outside the repository and all deliverables.
    signing_names = ('ROAMIND_STORE_FILE', 'ROAMIND_STORE_PASSWORD', 'ROAMIND_KEY_ALIAS', 'ROAMIND_KEY_PASSWORD')
    custom_signing = any(env.get(key) for key in signing_names)
    if custom_signing and not all(env.get(key) for key in signing_names):
        raise RuntimeError('Existing signing requires all four ROAMIND_STORE/KEY environment variables.')
    keystore = Path(env['ROAMIND_STORE_FILE']).expanduser().resolve() if custom_signing else build_root / 'roamind-test.p12'
    if custom_signing and not keystore.is_file():
        raise RuntimeError('Configured signing file was not found.')
    if not custom_signing and not keystore.is_file():
        run(jdk / 'bin/keytool', '-genkeypair', '-keystore', keystore, '-storepass', 'android', '-keypass', 'android',
            '-alias', 'roamind-test', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '3650', '-dname', 'CN=ROAMIND Local Test')
        keystore.chmod(0o600)
    sign_options = ['--ks-key-alias', env['ROAMIND_KEY_ALIAS'], '--ks-pass', 'env:ROAMIND_STORE_PASSWORD', '--key-pass', 'env:ROAMIND_KEY_PASSWORD'] if custom_signing else ['--ks-key-alias', 'roamind-test', '--ks-pass', 'pass:android', '--key-pass', 'pass:android']
    run(jdk / 'bin/java', '-jar', tools / 'lib/apksigner.jar', 'sign', '--v4-signing-enabled', 'false',
        '--ks', keystore, *sign_options, '--out', output, aligned)
    run(jdk / 'bin/java', '-jar', tools / 'lib/apksigner.jar', 'verify', '--verbose', '--print-certs', output)
    run(tools / 'zipalign', '-c', '4', output)
    print('APK: ' + str(output))
    print('Version: ' + version_name + ' (' + version_code + ')')
    print('Application ID: ' + args.application_id)
    print('SHA256: ' + hashlib.sha256(output.read_bytes()).hexdigest())
finally:
    if args.keep_build:
        print('Staging: ' + str(build))
    else:
        shutil.rmtree(build)
PY
