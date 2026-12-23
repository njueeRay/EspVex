# EspVex

EspVex 是基于 [Espressif esp-emulator](https://github.com/espressif/esp-emulator) 的 ESP32 本地模拟工作台。执行引擎运行芯片指令和固件，EspVex 提供板型 SDK、设备模型、事件调试、逻辑分析仪和回归测试。项目独立维护。

## 用 C3 验证一次输入

需要 Node.js 22、现代浏览器和已激活的 ESP-IDF 开发环境。示例使用 ESP-IDF 5.4.2。以下命令从仓库根目录执行，无需安装 npm 包。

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

打开 [本机工作台](http://127.0.0.1:42871/)。选择 edge.direct、1.0.1，按「输入 A」，查看 GPIO6 为 HIGH，点击「读取采样」。以 GPIO4 为触发文本可查看首次匹配及后续事件。归零电平后再输入 B，累计计数为 3。换成 1.0.2，累计为 6。调试脚本会推进到固件事件并检查复位，记录在 .local/debug.json。这里的单步单位是输入事件，未接入源码断点。

## 扩展与边界

- [适配指南](EXTENDING.md) 说明 S3、C6、C3 串口接入、设备工厂与自定义工程。示例包含两种虚拟 C3 接线。LCD、录音、卡故障等功能需要相应设备和产品协议，不为任意固件自动生成。
- 仅使用可信本地输入。服务绑定回环地址，单个活动会话，空闲一小时退出。镜像切换和刷新会冷启动。编译新版本后重启服务重新发现制品。
- GPIO 波形和 JSON 事务使用虚拟微秒，最多保留 2048 个事件。I²C、SPI、I²S 展示总线事务或块事件，SD 展示介质事件。GPIO VCD 仅含模型观测到的电平，无法推算电气时序。以实板校准结果作为硬件决策依据。
- `node tests/public.mjs` 在无运行时、无固件的干净目录执行合成测试。GitHub Actions 同时覆盖 Windows 与 Linux。提交遵循 [贡献规则](CONTRIBUTING.md)。

## 许可

本仓库原创代码采用 [MIT](LICENSE)。上游模拟器、ROM、协议生成代码、ESP-IDF、工具链及用户镜像独立获取，分别适用各自条款，不随本仓库分发。
