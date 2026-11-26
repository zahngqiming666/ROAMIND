# Android 分发

演示 APK 使用本机独立测试证书签名。包名为 `cn.roamind.journal`，版本号 20002。与 20001 测试版证书相同，可在原测试版上覆盖安装。安装时若系统提示签名冲突，请先核对原应用的证书及记录备份。请保管用于正式分发的签名身份，Android 对同一包名的更新会核对签名。

## 本地演示

运行 `android/build-local.ps1`。脚本需要 JDK 17、Android SDK Platform 34 和 Build Tools 34，在本机产生签名 APK，同时包含原片、字体、微缩栏目图标和扫描纸材。此版本提供局域网服务器设置。手机未连接后端也能保存、重开、检索本地记录并播放自己拍摄的视频。前往「我的游心」可查看隐私与数据。

## 市场构建

安装 JDK 17、Gradle 8.11.1、Android SDK Platform 36 和 Build Tools 36.0.0。在工程根目录执行以下命令，Gradle 会同时构建 Bundle 和 APK。

```powershell
$env:ANDROID_HOME = 'D:\Android\sdk'
$env:JAVA_HOME = 'D:\Android\jdk-17'
.\android\build-market.ps1 -Gradle 'D:\Android\gradle-8.11.1\bin\gradle.bat'
```

默认生成的两个 `market-unsigned` 文件用于发行准备。Gradle 正式变体禁用明文 HTTP，移除自行填写服务器地址的入口。尚未配置服务域名时会显示本机记录状态。正式配置通过 `ROAMIND_PRODUCTION_ORIGIN` 提供运营方的 HTTPS 源站。发布机构从自己的签名管理器注入 `ROAMIND_STORE_FILE`、`ROAMIND_STORE_PASSWORD`、`ROAMIND_KEY_ALIAS` 和 `ROAMIND_KEY_PASSWORD`。提供完整签名信息和源站后，相同脚本生成带 `market-signed` 后缀的包。不要将环境值写入仓库。

提交商店前需要运营方证书、线上域名、可联系的支持渠道、对外隐私政策页面及渠道资料，并以实际生产配置完成真机登录、删除、权限和服务端联调。现有接入路径见 [部署文档](DEPLOYMENT.md)。
