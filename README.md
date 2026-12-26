# EspVex

[下载发行版](https://github.com/njueeRay/EspVex/releases/latest) · [0.12.0 安装与 CLI](G20.md) · [兼容性与边界](docs/guide.md) · [贡献指南](CONTRIBUTING.md)

EspVex 是基于 [Espressif esp-emulator](https://github.com/espressif/esp-emulator) 的 ESP32 本地模拟工作台。执行引擎运行芯片指令和固件，EspVex 提供板型 SDK、设备模型、事件调试、逻辑分析仪和回归测试。项目独立维护。

**[按任务使用](docs/guide.md) · [English quick start](docs/guide.md#english-quick-start) · [发行下载](https://github.com/njueeRay/EspVex/releases) · [接入自己的固件](EXTENDING.md) · [参与开发](CONTRIBUTING.md)**

![硬件设计台，双 I²C 总线、显示器、存储和音频示例](docs/studio.png)

## 第一次使用

0.12.0 提供离线设计台和固件两条路径。按[发行说明](RELEASE.md)验签。Windows x64 双击 Setup 安装或解压 ZIP，Linux x64 解压 tar.gz。在程序目录运行以下命令，Windows 将 `./espvex` 换成 `.\EspVex.cmd`。

~~~sh
./espvex test
./espvex studio
~~~

看到 FABRIC PASS 和 PARALLEL PASS 后访问 [设计台](http://127.0.0.1:42892/studio)，点运行，依次检查 ACK、ACK 12、ACK ff。无需全局 Node、工具链或实板。

要运行真实固件，先关闭设计台，激活 ESP-IDF 5.4.2，在无空格路径执行 `./espvex run media`。命令校验并安装上游引擎、编译示例、启动[工作台](http://127.0.0.1:42892/)。[查看诊断、自定义工程和回退](G20.md)。

[多媒体](G19.md) · [SDMMC 与回环](G18.md) · [姿态显示](G17.md) · [跨版本](G16.md) · [实板对照](G15.md) · [性能](G14.md) · [断电恢复](G13.md) · [设备 SDK](G12.md)

在 ESP32-C6 上验证固件发送和中断回调，参见 [PARLIO TX 实验扩展](G11.md)。该扩展需要单独安装指定版本的执行引擎。

从源码体验需要 Node.js 22。仓库根目录执行 `node serve.mjs`，打开 [硬件设计台](http://127.0.0.1:42881/studio)。点击「运行」，预期依次看到 ACK、ACK 12、ACK ff。选择 GPIO 4，再点 ctrl 的 SDA，观察接线变化。点击「导出设计」即可保存 JSON。

当前版本支持虚拟总线设计、设备插件、三芯片固件验证、双核同步调试和按任务记录的调用栈。参见 [G10 实现范围与验收](G10.md)。

## G9 基线

[多芯片调试与安装指南](G9.md) 包含 C6、S3 实机指令模拟、VS Code 原生调试、Windows 便携包和负载测试。没有固件时也可运行 `node serve.mjs` 并访问 [外设实验室](http://127.0.0.1:42881/lab)。在这里编辑总线与设备，点选设备模拟断线，再导出组合。

## 一条命令启动 C3 示例

需要 Node.js 22、现代浏览器和已激活的 ESP-IDF 开发环境。示例使用 ESP-IDF 5.4.2。以下命令从仓库根目录执行，无需安装 npm 包。

还需要 curl、tar、CMake 和 Ninja。在已激活的 ESP-IDF 终端运行以下命令，可自动校验并安装执行依赖、构建、试启动并启动本地服务。

~~~sh
node --no-liftoff --no-wasm-lazy-compilation tools/start.mjs
~~~

打开 [工作台](http://127.0.0.1:42881/)，点击「输入 A」，直连示例计数应为 1。参阅 [G8 开发计划和操作手册](G8.md) 接入自己的工程、监听增量编译、回退、编辑板型、使用 VS Code 和 GDB。公共 CI 从示例源码编译两个版本并运行 C3。

## 手工安装与独立命名的多版本制品

1. 在 [ESP Emulator v1.6.0](https://github.com/espressif/esp-emulator/releases/tag/v1.6.0) 下载 `esp-emu-1.6.0-wasm.tar.gz`。本项目验证过的文件 SHA-256 为 `781d255ed43d25341c14ee420b4c8ee2d0d80e7c4a7a2287e4abdbd0567e568b`。按上游条款使用，将包解压在仓库外或 .local 下。
2. 用 `node tools/runtime.mjs <解压后的www目录>` 校验并安装本地执行依赖。校验不同会停止，避免混用不同版本。
3. 在 Windows 的 ESP-IDF PowerShell 中依次执行以下命令。编译器只处理本仓库示例，脚本不访问串口。

~~~powershell
./tools/build.ps1 1 edge1
./tools/build.ps1 2 edge2
node --no-liftoff --no-wasm-lazy-compilation serve.mjs
~~~

Linux 可在激活 ESP-IDF 后运行以下命令。每次构建导入使用不同名称，工具拒绝以不同内容覆盖已登记制品。

~~~sh
cmake -G Ninja -S example -B .local/build -DIDF_TARGET=esp32c3 \
  -DSDKCONFIG="$PWD/.local/build/sdkconfig" -DPYTHON="$(command -v python)" \
  -DEDGE_FACTOR=1 -DPROJECT_VER=1.0.1
ninja -C .local/build -j2
node tools/import.mjs .local/build edge1
node tools/debug.mjs edge.direct-edge1
node --no-liftoff --no-wasm-lazy-compilation serve.mjs
~~~

打开 [本机工作台](http://127.0.0.1:42881/)。选择 edge.direct、1.0.1，按「输入 A」，查看 GPIO6 为 HIGH，点击「读取采样」。以 GPIO4 为触发文本可查看首次匹配及后续事件。归零电平后再输入 B，累计计数为 3。换成 1.0.2，累计为 6。调试脚本会推进到固件事件并检查复位，记录在 .local/debug.json。debug.mjs 按事件调试。源码断点请使用 tools/gdb.mjs，参见 [G8 手册](G8.md)。

## 扩展与边界

- [适配指南](EXTENDING.md) 说明 S3、C6、C3 串口接入、设备工厂与自定义工程。示例包含两种虚拟 C3 接线。LCD、录音、卡故障等功能需要相应设备和产品协议，不为任意固件自动生成。
- 仅使用可信本地输入。服务绑定回环地址，单个活动会话，空闲一小时退出。镜像切换和刷新会冷启动。通过 project.mjs 发布新版后，页面自动切换并冷启动。
- GPIO 波形和 JSON 事务使用虚拟微秒，最多保留 2048 个事件。I²C、SPI、I²S 展示总线事务或块事件，SD 展示介质事件。GPIO VCD 仅含模型观测到的电平，无法推算电气时序。以实板校准结果作为硬件决策依据。
- `node tests/public.mjs` 在无运行时、无固件的干净目录执行合成测试。GitHub Actions 同时覆盖 Windows 与 Linux。提交遵循 [贡献规则](CONTRIBUTING.md)。

## 许可

本仓库原创代码采用 [MIT](LICENSE)。上游模拟器、ROM、协议生成代码、ESP-IDF、工具链及用户镜像独立获取，分别适用各自条款，不随本仓库分发。
