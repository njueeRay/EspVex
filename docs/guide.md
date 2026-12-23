# 按任务使用 EspVex

|目标|从这里开始|成功标志|
|---|---|---|
|在浏览器接一条线|Node 22，运行 `node serve.mjs`，打开 [Studio](http://127.0.0.1:42881/studio)|点击运行，第二条读回 12，第三条 ff。小屏可展开「按名称连接端口」|
|使用 Linux x64 便携包|解包后 `./espvex`，Windows 使用 EspVex.cmd，转到 [Studio](http://127.0.0.1:42892/studio)|没有安装全局 Node 也能回放。Linux 需要 glibc、sh 和常用系统工具|
|导入构建目录|[板型与固件](../EXTENDING.md) 和 [IDF 操作](../G8.md)|检查芯片、工程名、镜像摘要、启动槽及首次串口标记|
|调试与跟踪|[调试适配器](../G9.md) 和 [指令跟踪边界](../G10.md)|明确当前核、PC、停点和已采集调用路径。中途接入不能保证还原历史栈|
|新增外设|[模型工厂](../models/library.mjs)、[协议测试](../tests/parallel.mjs)|注册设备，测试复位、非法事务及两实例隔离。运行 node tests/parallel.mjs|
|找旧版说明|[G8](../G8.md) · [G9](../G9.md) · [G10](../G10.md) · [G11](../G11.md)|历史手册的制品名只对应当时版本|

## 如何读验证结果

|对象|事务模拟|固件侧边界|
|---|---|---|
|I²C|多段互相隔离，支持断开重连|通用桥一次选择一段。C3、C6、S3 用 EEPROM 公开示例验证|
|LCD|DCS 窗口、像素及控制线，支持指定 MADCTL|SPI 使用引擎事务。parallel.mjs 解码 MSB 单数据线或双线时钟样本。C6 可选用 [TX 扩展](../G11.md) 对接 DMA 载荷|
|音频与卡|pcm-loop、ram-card 供事务测试|固件录音要另接 I²S 数据源和 SD 介质。不能根据画布接线推断文件已写入|
|ADC|板包通过 analog 声明引脚，Image.driveAnalog 以 mV 驱动|输入 0–3300，实际读数取决于目标配置|
|传感器|qmi8658a 提供身份、复位和原始六轴样本。pn532 提供普通帧、固件版本、配置应答与合成卡发现|无真实射频、认证、完整标签读写或时序保证。ES7210/ES8311 仅模拟寄存器和身份|

## 故障排查

1. 端口占用时设置 ESPVEX_PORT 后重启，使用新端口访问本机。
2. 无镜像时先进入 /studio。若报 OTA_SELECTION_UNSUPPORTED，重新导出初始安装镜像，保留原始现场文件。
3. 同名设备冲突时先核对总线与地址。断开后预期 NACK，重连后同一次事务序列仍可读回数据。
4. 版本升级使用新目录，备份用户数据。Windows 的 .local 位于安装目录。Linux 使用用户数据目录下的 espvex/.local。保留上个版本可回退。

## English quick start

With Node 22 run `node serve.mjs` and open http://127.0.0.1:42881/studio. Select **运行** to test two isolated I²C buses. Expect ACK, ACK 12 and ACK ff. No firmware or IDF is needed for this demo. Use trusted local builds only. See [contributing](../CONTRIBUTING.md).
