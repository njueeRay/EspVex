# 源码调试

[文档](README.md) · [环境诊断](onboarding.md)

先按 [安装手册](onboarding.md) 准备已激活的 ESP-IDF 5.4.2 和 Node 22，运行 `node tools/install.mjs`。以下为 Bash 例子，芯片可替换为 esp32c6、esp32c3。每个目标有独立目录。调试版使用倍率 1。

~~~sh
chip=esp32s3
out="$PWD/.local/build-$chip"
cmake -G Ninja -S example -B "$out" -DPYTHON="$(command -v python)" \
  -DIDF_TARGET="$chip" -DSDKCONFIG="$out/sdkconfig" -DEDGE_FACTOR=1 -DPROJECT_VER=1.0.1
ninja -C "$out" -j2
node --no-liftoff --no-wasm-lazy-compilation tools/gdb.mjs "$out"
~~~

另一终端运行 `node tests/source.mjs .local/build-esp32s3 esp32s3`。也可以打开服务打印的 ELF，用 GDB 手动连接，先设 `set remotetimeout 110`。C3 和 C6 用 riscv32-esp-elf-gdb，S3 必须用 xtensa-esp32s3-elf-gdb。S3 寄存器布局对应 GDB 14.2 的 maint print remote-registers。仅显示 CPU0 当前 16 个窗口寄存器及引擎暴露的特殊寄存器，窗口之外返回不可用。

双核 S3 从复位逐条执行有可能阻塞另一核。默认先批量执行到串口出现 `Pro cpu start user code`，随后按指令执行，适用于应用层断点。自定义固件可用 ESPVEX_S3_BOOT_MARKER 选择更早且可靠的应用前标记。无相应日志时会明确报错。引擎不支持跨核一致性断点。GDB 和编辑器各用独立来宾实例。

## VS Code 原生调试

1. 在 IDF 终端中打开本仓库，选择扩展开发宿主配置并按 F5。只打开可信工作区。
2. 在开发宿主中选择 EspVex CPU。默认使用已激活版本。也可在本地启动配置的 build 字段填写完整构建目录。个人路径不要提交。
3. 在 example/main/edge.c 第 16 行设断点，启动后查看 CPU 变量和 PC。调试控制台执行 `input 4 1`，继续执行，再切换到指令单步。结束后断开。

原生适配器从 ELF 的 objdump -dl 结果映射行号。远端编译可设置 sourcePrefix 将构建时仓库前缀映射到本地。CI 用与 ELF SHA-256 同名的 .lines 索引。当前提供 CPU0 顶帧、寄存器、暂停、继续、按行与按指令推进。按行推进不做完整调用栈展开。局部变量求值请使用 GDB。发行物不包含编辑器或市场插件。

## 双核与调用栈

在独立 S3 构建目录中为上面的 CMake 命令追加 `-DESPVEX_CIRCUIT=ON` 并重新编译。在 VS Code 中把 build 设为该目录。在 circuit.c 的 EEPROM 输出与 CPU1_BREAK 两处设断点，使用「继续」先后到达 CPU0 和 CPU1。可选择线程、查看任务调用链、分页和指令步进。两个核共同推进和停止。CPU1 只有 PC 可读。原有 GDB 远程端口仍面向 CPU0。

原生适配器对实际运行中的 call、jal、jalr 和返回位置进行跟踪，借助匹配 ELF 的符号表中 pxCurrentTCBs 区分任务。CPU0 参考链为 app_main → main_task → vPortTaskWrapper。CPU1 为 sample → acquire → worker → vPortTaskWrapper。完整性标记仅适用于已跟踪到入口的任务路径，最多保留 256 个调用点。中途接入、跳转优化、内联、异常栈切换、未提供符号的 ROM、栈损坏和引擎未公开的寄存器均可能限制还原。使用旧版 .lines 缓存时请重新生成 objdump -dlt 索引。不会猜测未观测到的调用帧。
