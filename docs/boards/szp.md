# 立创实战派 ESP32-S3

[文档](../README.md) · [板包](../../packs/szp-s3/board.json) · [示例源码](../../examples/tilt/main/tilt.c) · [断言](../../tests/tilt.mjs)

选用带 QMI8658A 的 N16R8 版本。先按[立创原理图](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/introduction.html)核对器件和网络。同系列板若缺少 IMU，不能直接复现实验。运行模拟器不需要插板，也不会写入串口。

## 三步复现

在[发行包](../../packaging/release.md)目录执行。Windows 用 `.\EspVex.cmd` 替换 `./espvex`。

1. 运行 `./espvex test --board szp-s3`。总线读出 ACK 05，断开 IMU 后 NACK，恢复后再次读到 05。最后两个读数 72、83 来自音频芯片的身份寄存器。运行 `./espvex studio --board szp-s3` 可查看完整事务。
2. 关闭服务，[激活 ESP-IDF 5.4.2](../onboarding.md)。运行 `./espvex test --board szp-s3 --firmware`。模拟器执行编译出的指令，预期 TILT PASS 5。中、左、断开、右、回中五次均比较整块显存摘要。每次成功写入三个 32 × 32 色块，失败保持上一帧。旧版镜像请重新编译。
3. 运行 `./espvex run --board szp-s3`，在[工作台](http://127.0.0.1:42892/)改变输入。X 轴低于 −2048 时左侧变红，高于 2048 时右侧变蓝，其余为中间绿色。断开时检查 UART 的 RETRY，恢复后检查 FRAME。

| X = −6000 | X = 0 | X = 6000 |
|---|---|---|
| ![左侧红色](../assets/tilt-prev.png) | ![中间绿色](../assets/tilt-press.png) | ![右侧蓝色](../assets/tilt-next.png) |

上图是模拟器执行 tilt_panel 后的显存快照。下图是设计台回放，右侧显示断连与恢复。

![实战派的 I²C 设备、SPI3 屏幕和控制线](../assets/szp-studio.png)

## 从原理图到模型

| 硬件网络 | 板上接线 | 当前验证深度 |
|---|---|---|
| 模组 | Flash 16 MB，PSRAM 8 MB，35–37 留给存储 | 固件按示例配置执行，不验证完整容量或带宽 |
| I²C | SDA 1、SCL 2，QMI8658A 0x6A | 真实驱动读取合成样本，支持断开重试 |
| PCA9557 | 0x19，IO0 LCD_CS、IO1 PA_EN、IO2 DVP_PWDN | IO0 低选中，跨多笔 SPI 保持，未选中时丢弃。其余两路无下游物理模型 |
| [ST7789](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/lcd-display.html) | MOSI 40、CLK 41、DC 39、BL 42，复位随系统 | SPI3、DCS 窗口和 RGB565 320 × 240。Q2 高侧开关低电平点亮，按输出使能和电平判断。无光学校准 |
| 触摸 | FT6336，0x38，INT 未接 | 尚未建模 |
| [音频](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/audio-output-es8311.html) | ES7210 0x41、ES8311 0x18，MCLK 38、BCK 14、WS 13、DI 12、DO 45，双麦与 NS4150B | 仅基础寄存器，未验证模拟前端、功放及板级 I²S |
| [TF](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/sd-card.html) | SDMMC 1-bit，CLK 47、CMD 48、D0 21 | 不接入此板包。独立 [media 示例](../examples.md) 使用合成介质与专用映射 |
| 摄像头 | GC0308，XCLK 5、PCLK 7、VSYNC 3、HREF 46，D0–7 为 16、18、8、17、15、6、4、9 | 暂无 DVP 数据流 |
| 其他接口 | BOOT 0、EN、UART 43/44、USB 19/20、CH334F，10/11 扩展 | 不模拟板载集线器、电源、下载电路和射频 |

设计台的 SPI cs 0 是逻辑端口。物理片选由 board.control 和 [S3 适配器](../../plugins/szp.mjs)处理。请勿将其接到 GPIO0。本地板型的额外器件和专用映射可在独立目录维护，公开复现不依赖它们。
