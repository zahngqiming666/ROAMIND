# 原生模型链路定向检查

`model-transport.mjs` 编译应用实际使用的 `ModelJobs`、`ModelStreams` 和 `CompanionContext`，在 JVM 上用合成连接、输入流、上下文及固定时钟运行检查。它覆盖排队/连接前/连接中取消、新请求替换、独立连接测试通道、总时限、SSE 边界、未完成回复、上下文授权与完整性。所有测试均不连接模型服务、不读取个人密钥，也不能代替 Android 真机的系统键盘、网络栈和权限验收。

需要 JDK 17 或更新版本，以及仅用于主机测试的 `org.json:json:20240303`。应用仍使用 Android 自带的 `org.json`，没有新增 APK 依赖。测试脚本核验该 JAR 的 SHA-256：`3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed`。

```sh
JAVA_HOME=/path/to/jdk \
ROAMIND_JSON_JAR=/path/to/json-20240303.jar \
node android/qa/model-transport.mjs --report /tmp/roamind-model-report.json
```

失败时进程返回非零状态；成功报告附上被编译源码的 SHA-256，防止把旧结果用于新源码。该检查与 `npm test` 分开，避免在没有 JDK 的前端测试环境中假装跳过原生验证。
