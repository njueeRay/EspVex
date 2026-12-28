![EspVex · ESP32 firmware workbench · C3, C6, S3](docs/assets/espvex.svg)

# EspVex

[![Build and firmware tests](https://github.com/njueeRay/EspVex/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/njueeRay/EspVex/actions/workflows/test.yml) · [MIT](LICENSE) · [English](docs/english.md) · [下载稳定版](https://github.com/njueeRay/EspVex/releases/latest) · [文档](docs/README.md) · [更新记录](CHANGELOG.md)

在电脑上运行 ESP32-C3、C6、S3 固件，观察按键、显示、音频与存储行为。你可以先在浏览器里接线，再用真实 ESP-IDF 工程验证驱动，或把一次拔卡故障变成可重复的回归测试。

EspVex 基于 [Espressif esp-emulator](https://github.com/espressif/esp-emulator) 独立开发。引擎负责芯片指令执行，工作台负责板型、外设、可视化和测试。

## 先跑一次，无需开发板

下载 [Windows x64 或 Linux x64 发行包](https://github.com/njueeRay/EspVex/releases/latest)，按对应发行说明验签后安装或解压。自带 Node，无需全局工具链。

| 平台 | 离线自测 | 启动设计台 |
|---|---|---|
| Windows PowerShell | `.\EspVex.cmd test` | `.\EspVex.cmd studio` |
| Linux glibc | `./espvex test` | `./espvex studio` |

看到 `FABRIC PASS` 和 `PARALLEL PASS` 后启动设计台，在 [浏览器](http://127.0.0.1:42892/studio) 点击「回放事务」（0.17.0 为「运行」）。两个 EEPROM 的地址都是 0x50，向第一条总线写入 12 后，第二条总线仍读出 ff。

![真实设计台截图。ctrl 和 aux 上的相同地址分别返回 ACK 12 和 ACK ff。](docs/studio.png)

*公开样例的事务回放截图，含可选温度计插件。右侧列出了仍需接入固件控制器的设备。*

## 试用触屏录音机

源码版可在同一屏幕查看设备、触点、总线和串口。点击 Record 后选择「定位波形」，再点 Stop 和「读取目录」核对虚拟卡中的 WAV。[工作台操作指南](docs/guide.md#工作台操作)

在 0.16.0 或更高版本的发行包目录激活 ESP-IDF 5.4.2。准备 curl 和 tar，首次联网执行 `./espvex prepare-lvgl`，然后运行 `./espvex run voice`。Windows 使用 `.\EspVex.cmd`。在空卡界面点 Record、Stop、第一行，或在输入设置中运行示例动作。[导入虚拟卡、注入 PCM 和测试断电](docs/boards/szp.md#触屏录音机)

## 从一块公开开发板开始

[立创实战派 S3](docs/boards/szp.md) 把传感器、扩展器和显示连成一条可观测的链路。在发行包目录运行以下命令，Windows 请把 `./espvex` 换成 `.\EspVex.cmd`。

~~~sh
./espvex test --board szp-s3
./espvex studio --board szp-s3
~~~

先观察 IMU 读数从 ACK 05 到 NACK 再恢复。要运行真实固件，请关闭设计台，激活 ESP-IDF 5.4.2 并运行 `./espvex run --board szp-s3`。改变姿态，观察亮块移到左、中、右。[用同一格式创建自己的板包](docs/boards/packs.md)

源码 0.16.0 支持[无板回放与串口输入](docs/boards/szp.md)和从设计台派生接线。用 `./espvex board generate szp-s3 ./generated` 导出 ESP-IDF 引脚头文件，或让示例构建时自动生成。[修改接线并验证固件](docs/boards/packs.md#派生板型与-bsp)

## 在实战派上运行自己的 S3 固件

从源码检出目录激活 ESP-IDF 5.4.2 后，运行 `node tools/cli.mjs run --board szp-s3 --session tests/boards/key`。先点「按住 BOOT」再点「松开 BOOT」，观察中央方块在红、绿之间切换。把路径换成你的 ESP-IDF 工程或已有构建目录即可，无需开发板或启动串口标记。当前覆盖 GPIO0、I²C 设备和 SPI3 屏幕子集。[连续会话、限制与诊断](docs/boards/szp.md#运行自己的固件)

[运行真实 LVGL 滑块和设置菜单](docs/boards/szp.md#运行-lvgl-界面)，通过触屏拖动、更改设置并验证模拟断电后的 NVS 恢复。也可以[运行触屏录音机](docs/boards/szp.md#触屏录音机)，挂接自己的虚拟卡和 PCM 数据，在同一个固件会话中录制、回放和测试断电。

## 点屏录制，重启回放

在 0.15.0 及以上版本的同一份实战派板包上执行 `./espvex run --board szp-s3 --media`。第一次点击屏幕会将坐标送入触摸控制器，固件开始录音并保存 WAV。再次点击会用同一张虚拟卡重启，校验功放开启期间输出的数字音频。用 `./espvex test --board szp-s3 --media` 单独复测拔卡和断电恢复。[运行步骤与边界](docs/boards/szp.md)

![实战派录音固件在三种姿态输入下的实际显存输出](docs/assets/recorder.gif)

*三个独立启动的模拟画面依次播放。色块位置由固件读取的 IMU 输入决定，动画速度与硬件刷新率无关。*

## 让真实固件处理中断录音

关闭设计台，在已激活 ESP-IDF 5.4.2 的终端运行。需 S3 编译器、CMake、Ninja、curl 和 tar。首次运行会单独获取并校验上游引擎。Windows 将 `./espvex` 换成 `.\EspVex.cmd`。

~~~sh
./espvex test media
./espvex run media
~~~

第一条命令编译并执行 S3 固件，检查录音中断、原卡重启和恢复期间再次中断。看到 `REPAIR RESTART PASS` 后，用第二条命令打开[交互工作台](http://127.0.0.1:42892/)。[安装、诊断和离线导入](docs/onboarding.md)

## 复现一次故障

在 0.17.0 及以上，工作台会显示触点是否被固件读取、应用是否报告点击，以及屏幕是否变化。运行录音机后，用终端打印的构建目录替换 BUILD，即可独立复测恢复期间再次断电。

~~~sh
./espvex scenario record double-power "BUILD" recovery.json
./espvex scenario replay recovery.json "BUILD"
~~~

[自定义动作、触摸诊断与回放边界](docs/scenarios.md)

## 按任务继续

| 目标 | 入口 |
|---|---|
| 运行 GPIO、姿态显示、音频回环和 SDMMC 示例 | [六个可运行示例](docs/examples.md) |
| 接入自己的 ESP-IDF 工程 | [编译与回退](docs/onboarding.md#自己的工程) · [板型模板](docs/boards/README.md) |
| 观察事件、使用 VS Code 或 GDB | [源码调试与多核限制](docs/debugging.md) |
| 开发外设或替换适配层 | [执行路径图](docs/architecture.md) · [设备 SDK](docs/boards/extending.md) |
| 从源码运行或提交贡献 | [贡献指南](CONTRIBUTING.md) · [安全反馈](SECURITY.md) |

固件需要匹配的板型与设备模型。支持范围见[兼容表](docs/guide.md)。示例使用合成介质和信号，无法验证物理时序、射频或声学表现。

原创建模、工具与文档采用 [MIT](LICENSE)。上游模拟引擎、ROM、ESP-IDF 和用户固件独立获取，适用各自许可。
