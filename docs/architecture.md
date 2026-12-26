# 两条执行路径

[文档](README.md) · [板型接口](boards/README.md) · [兼容范围](guide.md)

```mermaid
flowchart LR
  P[board.json] --> V[校验与回放断言]
  V --> A[Studio]
  V --> G[板型驱动]
  A -->|JSON| B[Fabric]
  B --> C[设备模型]
  D[ESP-IDF 工程] --> E[构建与镜像核验]
  E --> F[Workbench]
  F --> G[板型驱动]
  G --> H[esp-emulator]
  H -->|指令执行与总线事件| I[适配器]
  I --> C
  C -->|读回与设备状态| I
  I -->|响应| H
  I --> J[事件与回归断言]
  G --> J
```

**设计台**按明确的事务序列执行。它适合验证地址、接线、读写和故障状态。例如两个 EEPROM 在不同 I²C 总线上可以使用相同地址。事务成功并不能证明某个固件驱动能正确初始化。

**固件工作台**先检查构建目录、芯片、镜像和符号，再选择板型驱动。引擎运行真实固件，设备模型接收已支持的总线事件。在 S3 多媒体示例中，测试同时检查完整像素摘要、有效音频内容、文件系统和重启后的卡状态。

| 维护对象 | 代码入口 | 回归 |
|---|---|---|
| 板包 | [格式](boards/packs.md)、[校验](../sdk/packs.mjs)、[命令](../tools/boards.mjs) | [隔离与负例](../tests/packs.mjs) |
| 示例与工程发现 | [目录](../sdk/examples.json)、[工程](../sdk/projects.mjs) | [目录检查](../tests/catalog.mjs) |
| 板型和会话 | [Platform](../sdk/index.mjs)、[Workbench](../workbench.mjs) | [SDK](../tests/public.mjs) |
| 协议与设备 | [Fabric](../models/fabric.mjs)、[模型库](../models/library.mjs) | [总线](../tests/fabric.mjs) |
| 芯片观察器 | [S3 SPI](../drivers/s3-spi.mjs)、[C6](../drivers/c6-bus.mjs) | [描述符](../tests/spi-dma.mjs) |
| 应用协议 | [多媒体板](../plugins/media.mjs) | [固件](../tests/media.mjs)、[HTTP](../tests/media-http.mjs) |

引擎内部观察器依赖指定 WASM 版本，变更引擎时单独重验。当前逻辑事件不能用于证明电气时序、真实光学响应或射频性能。
