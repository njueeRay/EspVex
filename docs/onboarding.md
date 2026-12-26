# 从离线测试到自己的固件

[文档](README.md) · [示例](examples.md) · [能力范围](guide.md)

## 第一次运行

从 [发行页](https://github.com/njueeRay/EspVex/releases/latest) 获取平台包和 provenance.jsonl，按[发行说明](../packaging/release.md)核验。Windows x64 双击 Setup 选择父目录，或将 ZIP 解压到新目录。Linux x64 需要 glibc，在空目录解包后进入 EspVex。两者自带 Node 22。只运行可信工程。

| 操作 | Windows PowerShell | Linux |
|---|---|---|
| 自测 | `.\EspVex.cmd test` | `./espvex test` |
| 设计台 | `.\EspVex.cmd studio` | `./espvex studio` |
| 诊断 | `.\EspVex.cmd doctor --verbose` | `./espvex doctor --verbose` |

自测输出 FABRIC PASS、PARALLEL PASS。打开 [Studio](http://127.0.0.1:42892/studio)，点击「运行」。第一笔写入成功，第二笔在原总线读出 12，第三笔在另一条总线的相同地址读出 ff。这个实验不需要编译固件。按 Ctrl+C 结束。

从源码运行时，使用 Node 22，把下文的 `./espvex` 换成 `node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs`。直接运行旧入口 `node serve.mjs` 的默认端口是 42881。

## 真实固件示例

激活 ESP-IDF 5.4.2，选择无空格的工程和构建路径。准备 CMake、Ninja、S3 编译器、curl 和 tar。接受[上游许可](https://github.com/espressif/esp-emulator)后运行：

~~~sh
./espvex install
./espvex doctor firmware
./espvex examples
./espvex run media
~~~

第一次运行会编译。打开[工作台](http://127.0.0.1:42892/)，在 media.demo 查看色阶画面，执行 press 保存，再执行 next 重启播放。关闭服务后执行 `./espvex test media` 检查 REPAIR RESTART PASS。示例使用虚拟卡和标记音频，不能直接烧入实际板卡。只想使用已构建示例时，将 ESPVEX_BUILD 指向对应工程构建目录，使用后清除此变量。

## 环境诊断

`doctor [firmware|debug] [--json] [--verbose]`。无模式只要求设计台端口可用。firmware 检查固定版本引擎、工程锁和编译环境。debug 额外要求 GDB 和目标 ROM ELF。按 IDF_TARGET 选择芯片，默认 S3。基础检测核对文件与路径，不能代替编译和断点测试。IDF 版本差异属于提示。

| JSON 字段或错误 | 建议操作 |
|---|---|
| schema、ok、errors、tips | schema 为 1。选定模式失败时进程返回非零。自动化先解析 JSON，再判断 ok |
| runtime 为 missing | 执行 install。离线时用 `install /path/esp-emu-1.6.0-wasm.tar.gz` |
| runtime 为 modified | 保留现有数据，在新目录重新验证。不要覆盖未知内容 |
| tools、idf、gdb、rom | 从已激活的 IDF 终端执行，检查工具链目标和 ESP_ROM_ELF_DIR |
| PORT_BUSY | 先关闭已有服务或设置 ESPVEX_PORT。在启动服务前执行诊断 |
| PROJECT_LOCK | 核对是否仍在编译，不要删除活跃构建的锁 |

## 自己的工程

在 IDF 终端中设置 IDF_TARGET 和启动时能实际观察到的 UART 字符串 ESPVEX_READY。以下为 Bash 示例，将 READY 替换为你的标记。

~~~sh
export IDF_TARGET=esp32c6 ESPVEX_READY=READY
./espvex run ../my-project
~~~

停止后可重复执行，复用增量构建。已有制品使用 `./espvex import ../my-project/build`。激活两版后关闭服务，执行 `./espvex rollback` 回到上一版。示例不会替换活动工程。自有外设和协议需[单独适配](boards/README.md)。

## 升级与卸载

先关闭服务。程序并排安装，保留原目录。Windows 数据位于程序目录 .local。Linux 数据位于 XDG_DATA_HOME 下的 espvex/.local，默认 ~/.local/share/espvex/.local。需要隔离时为每版设置独立的绝对 XDG_DATA_HOME。回退时启动旧程序并使用对应数据目录。卸载前另存 .local、工程和设计 JSON，再移除程序目录。
