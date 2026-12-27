# EspVex · 离线设计台

发行包内的 SBOM.spdx.json 列出应用文件、Node.js 及其报告的组件版本。范围为打包前的程序内容，不含清单自身、外层安装器、操作系统和另行取得的模拟引擎。第三方许可见 NODE-LICENSE.txt。

Windows 双击 EspVex.cmd。Linux x86_64 在解包目录执行 ./espvex。打开 http://127.0.0.1:42892/studio ，点「运行」，依次检查 ACK、ACK 12、ACK ff。

Windows 安装目录只读时，启动前将 ESPVEX_DATA_HOME 设为安装目录外仅自己可写的绝对目录。程序按发行清单在其中创建 espvex-摘要 子目录并使用其 .local，首次运行需重新准备依赖。建议数据目录短且不含空格，安装路径可以包含空格。取消变量即可切回原数据。

Linux 需要 glibc 环境和常用 shell 工具。程序使用自带的 Node，用户数据写入 XDG_DATA_HOME 下的 espvex，默认 ~/.local/share/espvex。用 ./espvex plugin list 查看插件。升级到新目录后可重新启动旧目录回退。

触屏录音机需要 ESP-IDF 5.4.2 环境、curl 和 tar。首次运行 `./espvex prepare-lvgl`，再运行 `./espvex run voice`。点击 Record、Stop 和第一行。`--save-card 新文件名` 仅在点击「导出当前卡」时写入。停止服务前请导出需要保留的数据。

下文以 Linux 的 `./espvex` 为例。Windows PowerShell 改用 `.\EspVex.cmd`。源码检出使用 Node 22，把启动器换成 `node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs`。新 CLI 端口默认 42892，原 serve.mjs 仍为 42881。

~~~sh
./espvex --version
./espvex doctor
./espvex test
./espvex studio
~~~

看到 FABRIC PASS、PARALLEL PASS 后打开 [设计台](http://127.0.0.1:42892/studio)，点击运行，依次得到 ACK、ACK 12 和 ACK ff。Ctrl+C 结束。无参数默认离线设计台，已有工程使用 import。端口冲突可设置 ESPVEX_PORT。

默认情况下，Windows 和源码的数据在程序目录 .local，Linux 在 `$XDG_DATA_HOME/espvex/.local`，默认 ~/.local/share/espvex/.local。新版本建议并排安装，Linux 可设置独立绝对 XDG_DATA_HOME。回退时关闭服务，切回原程序及原数据目录。卸载只需移走程序目录，先另存其中的 .local、设计 JSON 与自定义资料。不要合并不同版本的构建缓存。

## 运行固件

只在可信工程中执行。在无空格可写路径激活 ESP-IDF 5.4.2，备好对应交叉编译器、CMake、Ninja。Linux 的程序目录可只读，数据目录须可写。接受上游使用条款后运行以下命令。首次 run 也会自动安装引擎。

~~~sh
./espvex install
./espvex doctor firmware
./espvex examples
./espvex run media
~~~

install 用 curl 和 tar 获取 esp-emulator 1.6.0，下载失败时尝试一次已配置的 GitHub CLI。两条路径均验证归档 SHA-256 和六个运行文件。离线可用 `install /path/esp-emu-1.6.0-wasm.tar.gz`。摘要冲突会停止，保留原目录并在新目录重试。doctor 默认报告可选依赖，firmware 模式要求引擎、IDF 路径和编译工具存在，按 IDF_TARGET 检查编译器，默认 S3。路径探测不能替代编译。已编译示例可用 ESPVEX_BUILD 指定对应构建目录，切换前清除此变量。

| run 参数 | 平台 | 成功标志 |
|---|---|---|
| edge | C3 | 打开 [工作台](http://127.0.0.1:42892/)，选择 direct，输入 A 得 1 |
| tilt | S3 | [姿态](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/boards/szp.md) 改变高亮位置，使用 [PCA9557](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/boards/szp.md) 扩展器片选 |
| media | S3 | [色阶、录音、回放](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/examples.md)，press 保存，next 重启回放 |
| storage | S3 | 控制台 SDMMC PASS |
| loop、loop-c6 | S3、C6 | 控制台 LOOP PASS，分别检查静音与 160 帧回环 |

用 `test media` 等命令可直接断言，无需浏览器。S3 SPI3 观察器限定 1.6.0、片内单次链，无 PSRAM 环形 DMA 保证。旧引擎只能运行历史兼容测试。多媒体测试使用合成卡与标记音频，首块同步后断电，旧卡保留 TAKE.TMP，仅对固定头部、完整的 640 字节块和标记声道检查通过的短文件生成 REPAIR.WAV。完整临时文件、未知格式和冲突保持原状。换新卡重录是另一条路径。此例不修复通用音频，也不保证修复写入期间再次断电的原子性。

## 自有 ESP-IDF 工程

设置 ESPVEX_READY 为启动时实际 UART 文本，设置 IDF_TARGET 为 esp32c3、esp32c6 或 esp32s3，运行 `./espvex run ../my-project`。重复运行增量编译。用 `./espvex import ../my-project/build` 导入已有构建。首次启动核验镜像与 ELF，通过后更新活动版本。关闭服务后用 `./espvex rollback` 恢复上一个通过的工程。示例不写入这份历史。工程脚本按当前用户权限执行，勿加载未知项目。[自定义设备](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/boards/extending.md) 需要单独适配。

## 诊断与版本

运行 `doctor --verbose` 查看工具链，`doctor debug --json` 输出结构化调试条件。请在服务启动前检查端口。媒体恢复仅在临时文件完成同步且内容匹配时继续。详见[版本手册](https://github.com/njueeRay/EspVex/tree/v0.17.0/docs)。

## 板包

运行 `./espvex test --board szp-s3` 检查传感器断开与恢复。运行 `./espvex studio --board szp-s3` 查看接线。[接入自己的板型](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/boards/packs.md)

运行 `./espvex run --board szp-s3 --media`，点屏录音，再次点屏重启回放。使用 `./espvex board report szp-s3` 导出回放诊断。
