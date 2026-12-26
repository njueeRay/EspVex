# 接入一块板

[文档](../README.md) · [架构](../architecture.md) · [自定义设备](extending.md)

要在 CLI 和设计台复用同一套接线，先[创建板包](packs.md)或[运行实战派 S3](szp.md)。下文介绍较底层的 SDK 描述文件，两种格式不能混用。

从 [button.json](button.json) 开始。这是一块合成 C6 串口板，唯一输入为 GPIO9。先从仓库根目录运行以下命令，确认描述文件通过 SDK 结构和编辑器约束。

~~~sh
node tests/catalog.mjs
~~~

1. 将模板复制到个人工作目录。保留 ABI 1，把 id 改成唯一的 user.* 名称，按固件设置 chip 和 button。
2. 配置 UART 启动标记并按[接入步骤](../onboarding.md#自己的工程)导入构建。服务关闭时，将验证过的私有 JSON 放到数据目录下的 .local/boards。重启对应工程，选择板型。必须使用匹配的芯片和驱动。
3. 用按钮对应的 UART 事件验收。改用非法引脚应被拒绝。移走新增声明再启动即可回退。

编辑器只识别既有 serial 和限定的 C3 GPIO 接线。JSON 不会自动生成显示、音频或其他协议。新设备先实现模型与失败用例，再注册驱动，参考[多媒体适配器](../../plugins/media.mjs)。同一个设备创建两个实例时状态必须隔离。

公开示例需在 [examples.json](../../sdk/examples.json) 登记目标、工程名、相对目录、入口、驱动和通过标志。运行 `node tools/catalog.mjs --write` 后检查生成差异。新增驱动须同步扩展校验和执行测试。不要提交个人板图、固件制品、设备标识或完整日志。
