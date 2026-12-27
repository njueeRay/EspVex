# 更新记录

[发行包与校验资料](https://github.com/njueeRay/EspVex/releases) · [文档](docs/README.md)

## 0.16.0

- 连续会话支持刷新附着、显式保存卡、原始 PNG、按来源时间回放和示例动作。迁移时注意，`--save-card` 需要点击「导出当前卡」，读取目录不再写盘。增加派生板的录音机交叉验证、BSP 草稿保护和统一发行清单。

- 实战派连续会话可选挂接虚拟卡与 I²S，支持自备镜像、PCM、快照和换卡。新增[触屏录音机](docs/boards/szp.md#触屏录音机)与双重断电回归。

- 新增[LVGL 交互测试](docs/boards/szp.md#运行-lvgl-界面)、单指拖动、可选 EV3 采集与会话内 NVS 重启。切回逻辑横屏及默认 EV2 采集即可使用旧坐标路径。

- 实战派 S3 新增[无板连续会话](docs/boards/szp.md#运行自己的固件)。通过 `--session` 运行自己的工程或构建目录，无需固定业务日志。原板包示例命令保持不变。串口输入增加状态显示、同端口重连和最近 256 条事件的滚动导出。

- [输入诊断](docs/boards/szp.md) 增加带序号和时间戳的 EV2、板包与应用摘要核对、排队与延迟统计、离线 FAT16 文件差分。

- [外部输入](docs/boards/szp.md) 支持文件回放、浏览器串口、实战派传感器采集固件、逻辑按键与虚拟换卡事件。

- [从板包生成 BSP](docs/boards/packs.md)。设计台派生实战派接线，自动更新测试输入。ESP-IDF 示例增量构建时生成引脚头文件，启动前比对固件中的接线标记。
- S3 SPI 同时观察两组 GPIO。录音测试覆盖片选失效、无触摸、功放静音和缺卡，输出可分享的观测摘要。

## 0.15.0

- [实战派 S3](docs/boards/szp.md) 新增 --media。单镜像读取 IMU、FT6336 与音频芯片身份，写入显示，触摸后录音到虚拟 TF 卡，重启回放并核对功放门控。保留原 --firmware 姿态入口。
- [通用控制线](docs/boards/packs.md) 支持 GPIO、PCA9557 位映射和极性。board report 输出可分享的事务诊断。旧版导出仍可运行原有用例，新媒体板包要求当前版本。
- CI 增加十轮录制回放、掉卡、断电续办与损坏文件拒绝。模拟使用数字信号和虚拟介质。

## 0.14.0

- [声明式板包](docs/boards/packs.md) 支持创建、校验、离线测试、安装、导出和移除。CLI 和设计台共享接线、设备与用例。
- [立创实战派 S3](docs/boards/szp.md) 增加外设身份回读。修正背光为低电平开启，升级后请重新编译 tilt 和 media。
- 将调试、扩展及发行说明按任务归档。原阶段记录留在 [0.13.0](https://github.com/njueeRay/EspVex/tree/v0.13.0)。

## 0.13.0

- 新增 doctor debug、--json 和 --verbose。JSON schema 1 支持自动化检查，输出不包含个人路径。指定端口被占用会返回非零。
- 示例目录包含芯片、板型或测试驱动、工程身份和预期结果。接入已编译示例时同时核对目标与项目名。
- 修复中途再次中断后，示例固件核对已同步的 REPAIR.NEW，再完成发布。遇到不匹配的文件会停止。
- Linux 增加只读安装目录、禁网编译、增量启动和版本回退验证。两平台补充损坏缓存保护。
- 增加中英文上手、架构图、板型模板和可复现的浏览器截图。历史手册保持原链接。

升级请使用新目录。既有命令保留，解析诊断文本的脚本应迁移到 JSON。详见[版本差异](https://github.com/njueeRay/EspVex/compare/v0.12.0...v0.13.0)。

## [0.12.0](https://github.com/njueeRay/EspVex/releases/tag/v0.12.0)

统一 Windows 和 Linux CLI，随包分发示例源码。新增 SPI3 扩展器片选、S3 DMA、多媒体回放与合成卡中断录音恢复。

## [0.11.0](https://github.com/njueeRay/EspVex/releases/tag/v0.11.0)

新增 Linux 便携包、初始 OTA 布局检查、C6 PARLIO TX 实验支持及 SPDX 软件物料清单。
