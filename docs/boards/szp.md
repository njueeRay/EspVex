# 立创实战派 ESP32-S3

[文档](../README.md) · [板包](../../packs/szp-s3/board.json) · [示例源码](../../examples/tilt/main/tilt.c) · [断言](../../tests/tilt.mjs)

选用带 QMI8658A 的 N16R8 版本。先按[立创原理图](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/introduction.html)核对器件和网络。同系列板若缺少 IMU，不能直接复现实验。运行模拟器不需要插板，也不会写入串口。

## 三步复现

在[发行包](../../packaging/release.md)目录执行。Windows 用 `.\EspVex.cmd` 替换 `./espvex`。

1. 运行 `./espvex test --board szp-s3`。总线读出 ACK 05，断开 IMU 后 NACK，恢复后再次读到 05。最后两个读数 72、83 来自音频芯片的身份寄存器。运行 `./espvex studio --board szp-s3` 可查看完整事务。
2. 关闭服务，[激活 ESP-IDF 5.4.2](../onboarding.md)。运行 `./espvex test --board szp-s3 --firmware`。模拟器执行编译出的指令，预期 TILT PASS 5。中、左、断开、右、回中五次均比较整块显存摘要。每次成功写入三个 32 × 32 色块，失败保持上一帧。旧版镜像请重新编译。
3. 运行 `./espvex run --board szp-s3`，在[工作台](http://127.0.0.1:42892/)改变输入。传感器 X 轴读数低于 −2048 时左侧变红，高于 2048 时右侧变蓝，其余为中间绿色。断开时检查 UART 的 RETRY，恢复后检查 FRAME。

| X = −6000 | X = 0 | X = 6000 |
|---|---|---|
| ![左侧红色](../assets/tilt-prev.png) | ![中间绿色](../assets/tilt-press.png) | ![右侧蓝色](../assets/tilt-next.png) |

### 实板的转轴与屏幕方向

对照[立创外壳图](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/)，横放这款实战派，屏幕朝上，摄像头在左，Type-C 在右。靠近 Type-C 的自定义键是 [BOOT](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/key.html)。采集固件的红带在远侧，蓝带在近侧。屏幕原点在左上，X 沿长边向右，Y 沿短边向下。

绕长边转动，依次抬高两条长边。每个姿势保持一秒以上。示例用 QMI8658A 的加速度 X 分量切换三个固定位置，未计算滚动角度。

| 动作 | 传感器原始值 | 亮起的方块 |
| --- | --- | --- |
| 抬高红带一侧 | 大于 2048 | 右蓝 |
| 放平 | −2048 至 2048，含端点 | 中绿 |
| 抬高蓝带一侧 | 小于 −2048 | 左红 |

触摸和 BOOT 由采集固件发往串口，点屏不会移动实板方块。用下方媒体示例检查触点。换用不同安装朝向的板子时，请先验证传感器轴向。

上图是模拟器执行 tilt_panel 后的显存快照。下图是设计台回放，右侧显示断连与恢复。

![实战派的 I²C 设备、SPI3 屏幕和控制线](../assets/szp-studio.png)

## 运行 LVGL 界面

从仓库根目录激活 ESP-IDF 5.4.2，使用 Node 22、curl 和 tar。第一次执行准备命令，已有相同依赖时跳过。工作台默认使用横屏坐标，下列两个工程请点击「触摸 · 逻辑横屏」切换到「触摸 · 原生竖屏」，也可在启动前设置环境变量 `ESPVEX_TOUCH_NATIVE=1`。

~~~sh
node tests/fetch-lvgl.mjs
node tools/cli.mjs run --board szp-s3 --session tests/boards/dashboard
~~~

1. 点 Settings，将滑块从左侧拖至约八成，松开再点 Save。选择「断电重启 · 保留 NVS」，检查数值是否保留。仅复制当前模拟会话内、位于镜像范围内的默认 nvs 数据分区。普通重启、重开服务会还原初始镜像。示例只保存亮度偏好，没有驱动背光 PWM。
2. 停止服务，将最后一个参数换成 `tests/boards/widget`，运行 [LVGL 原版滑块](https://github.com/lvgl/lvgl/blob/v9.5.0/examples/widgets/slider/lv_example_slider_1.c)。拖到横坐标 222 附近，标签应显示约 74%。[自动测试](../../tests/gui.mjs)比较稳定后的完整 RGB565 画面。
3. 两个独立工程共用[板级端口](../../examples/gui/panel.c)。它调用 ESP-IDF 自带 ST7789 和 SPI3 DMA，等待传输完成，再释放 LVGL 缓冲。串口 refresh 给出本次刷新的像素字节 CRC32。首次整屏可对比，局部刷新还需核对窗口和顺序。CRC 不代表屏幕光学读数。

[依赖锁](../../tests/fetch-lvgl.mjs)按 SHA-256 校验 LVGL 9.5.0 归档。源码缓存在 .local/deps，CI 在无网络的 IDF 容器内编译。LVGL 及原版滑块遵循[上游 MIT 许可](https://github.com/lvgl/lvgl/blob/v9.5.0/LICENCE.txt)，保留归档内 LICENCE.txt。ESP-IDF 5.4.2 的 esp_lcd 使用上游 Apache-2.0 许可。测试工程不随稳定安装包分发。

### 连续触控与三轴采集

用原采集构建命令额外传入 `-D ESPVEX_EV3=ON`。仅连续会话消费 EV3，旧 EV1、EV2 继续有效。单指按下和移动使用原生 240×320 坐标，松开或取消清除触点。采集循环目标间隔 20 ms，实际还包括总线和渲染。每十轮读取一次加速度，ACCEL 三个有符号 16 位数是芯片坐标系原始计数，量程 ±4 g，8192 计数/g。示例文件如下。

~~~text
EV3 1 0 ACCEL 0 0 8192
EV3 2 20000 KEY down
EV3 3 120000 KEY up
EV3 4 140000 TOUCH down 119 110
EV3 5 160000 TOUCH move 119 222
EV3 6 180000 TOUCH up
~~~

时间戳用于诊断。回放按事件步进，连续姿态可合并，无法据此判断采样间隔内是否漏按。浏览器拖动期间保留最新位置，松开、取消、失焦时释放。断开串口后释放输入，只有原端口对象可重连。系统分配新对象时需重新选择。

## 触屏录音机

[判断触摸是否被读取，保存并回放故障](../scenarios.md)

0.16.0 发行包可在激活 IDF 后用 `./espvex prepare-lvgl` 首次获取并校验 LVGL，再用 `./espvex run voice` 运行。Windows 将 `./espvex` 换成 `.\EspVex.cmd`。请准备 curl 和 tar。首次准备需要联网，已有缓存直接运行。刷新或另开标签页会附着到同一连续会话；同时操作以服务器版本号为准。手动冷启动会清除未导出的会话状态。

「文件时基」默认每次输入推进 50 ms。来源时间戳模式以相邻 EV2 / EV3 时间差决定按住时长，间隔需在 0 到 250 ms 内，更长停顿请插入保持事件。最后一条推进 50 ms。实时串口仍按固定步进。可用「导出屏幕 PNG」保存固件原始帧。

在源码目录激活 ESP-IDF 5.4.2，先获取固定版本的 LVGL，再启动会话。只在模拟器内运行下列默认构建。直接烧到板上会访问真实卡和音频接口。

```sh
node tests/fetch-lvgl.mjs
node tools/cli.mjs run --board szp-s3 --session examples/voice --media
```

1. 点底部 Record，再点 Stop。第一行显示 CLIP1.WAV 和时长。「读取目录」列出原始文件大小和摘要。每段最多两秒虚拟时间，三个槽位，已完成文件不会被覆盖。回放外部触摸轨迹时，按下和松开各保留至少两个 50 ms 步长。繁忙期间短脉冲可能落在两次 LVGL 轮询之间。
2. 用会话内断电操作重启。点第一行，再推进时间直到 Played。查看 I²S 计数。输入是注入字节，输出是功放使能时观测到的数字流，含 DMA 填充。界面不会播放声音。
3. 再录一段，中途断电。出现 Recovering 时再次断电，然后推进约两秒。固件只修复格式匹配、完整块已同步的临时文件。检查第一条摘要不变、第二条出现。此测试不覆盖任意扇区撕裂。
4. 原卡只读重启后尝试录音，预期 Card error，旧文件保持不变。切满卡后点录音，预期 Card full。换回原卡后录音中拔卡，推进到 Card error。换卡会重启固件，两张卡各自保留内容。重新加载整个工程或关闭进程会丢弃内存介质。

### 接入自己的媒体

```sh
node tools/cli.mjs run --board szp-s3 --session ../my-app/build --media --card card.img --pcm input.raw --save-card result.img
```

三项路径各自可选。只读入本机普通文件，镜像按 512 字节扇区对齐，最大 32 MiB。默认提供 8 MiB FAT16，目录预览仅识别这一布局的根目录短文件名。PCM 为 16 kHz 双声道有符号 16 位小端交错裸流，每 640 字节一块，最长 8 MiB，循环供给，默认使用可追踪的合成序列。使用 --save-card 启动后，点击「导出当前卡」将介质独占写入指定新文件。「读取目录」不会写盘。如果文件名已占用，先保留该文件并将其移到其他位置，再重试导出。请先确认已停止写入且选中正确介质。不要提交个人文件。

脚本可调用 [register](../../plugins/session.mjs) 的第四个参数 `{media:true, card, pcm, observe}`。两个 Buffer 均可省略。同步回调接收 rx、tx、card 或 files 和对应数据，保留音频时请复制缓冲区。应用自行实现触摸、文件系统和状态机，没有规定日志协议。参见[十轮回归](../../tests/voice.mjs)。

### 实板数字对照

在独立构建目录配置 `-DVOICE_BENCH=ON`。仅此构建用 RAM FAT、16 块合成输入和 LVGL 指针序列，不挂载实体卡，不打开麦克风和功放。对同一二进制核对 Ready、Saved、Played 的 RGB565 整帧 CRC 和录放数据 CRC。它覆盖实际显示提交和 I²S 写调用，不能证明手指触发率、真实介质耐久或声光表现。

## 运行自己的固件

在源码目录激活 ESP-IDF 5.4.2，先确认未设置 `ESPVEX_BUILD`，再任选一行运行。切换工程前停止当前服务。

~~~sh
node tools/cli.mjs run --board szp-s3 --session tests/boards/key
node tools/cli.mjs run --board szp-s3 --session tests/boards/motion
node tools/cli.mjs run --board szp-s3 --session ../my-app
node tools/cli.mjs run --board szp-s3 --session ../my-app/build
~~~

- [按键工程](../../tests/boards/key/main/app.c)启动时中央为绿，按住 BOOT 变红，松开回绿。短按把 GPIO0 拉低 50 ms 后再释放，轮询较慢的程序可能错过它。
- [姿态工程](../../tests/boards/motion/main/app.c)在 X 负向和正向分别显示红色、蓝色。两个项目都使用[同一套板级显示代码](../../tests/boards/display.h)，不输出业务日志，也不要求特定工程名。
- 自有工程需符合支持的 S3 启动布局。已构建目录要包含匹配的 ELF、应用、引导、分区与 IDF 构建元数据。优先用已有构建验证原镜像。源码构建使用本地缓存并提供可选 BSP 头。带标记的镜像校验接线，无标记时显示「接线待核」。要求 BSP 标记的派生板仍会拒绝无标记镜像。
- 初次启动推进约 800 ms 虚拟时间，随后按输入或「推进 50 ms」运行。「连续运行」在前台定期推进时间片，可随时暂停。回放和串口接入时改为按事件推进。不会等待业务日志，也不会在第 30 帧自动重启。虚拟时间与墙钟无需同步。
- 支持 GPIO0、I²C 设备与 SPI3 显示子集。点屏支持单指拖动和自动释放，旧轨迹可手动「松开触点」。连续会话默认关闭媒体，追加 `--media` 可挂接 SDMMC 和 I²S。不加 `--session` 可回到原有板包示例。

### 输入状态与故障定位

默认状态为「无板模拟」。在「输入设置」选择本地回放文件，或在支持 Web Serial 的浏览器中主动选择正在发送采集协议的串口。串口和文件不会同时接管会话。只有收到可执行事件后才显示在线，1.8 秒无新样本后标记过期。启用重连时，断开后最多等 15 秒，只接受同一浏览器端口对象的连接事件。系统按新端口枚举时需重新选择。点击「停止」解除等待。序号在重新连接后重新计数，断开期间的输入不会补造。

串口导出窗口滚动时，`total`、`truncated`、`reconnects` 分别记录已执行、已移出和重连次数。延迟统计只取窗口内事件。丢失初始状态的窗口可能无法单独重现原场景，重要回归请从冷启动开始录制。连续会话另接受 `EV1 KEY down` 和 `EV1 KEY up`。旧采集固件只报告按下时，`KEY press` 会合成一次短按，不能推断实物按住时长。

| 观察结果 | 建议检查 |
| --- | --- |
| PACK_IMAGE | 镜像芯片与板包是否匹配 |
| LAST_I2C_NACK | 最后一次未应答的地址及逻辑分析仪记录。驱动主动扫描也可能遇到 NACK |
| LCD_DESELECTED | 扩展器输出方向、片选极性和未选中时的 SPI 计数 |
| LCD_HIDDEN | 显存有写入，检查背光、唤醒、方向和像素格式 |
| NO_PIXELS | 继续推进时间，检查 SPI 控制器、引脚和初始化。无法仅凭空白屏幕判定驱动卡死 |
| TIMEOUT 或 GUEST_FAULT | 保存串口与总线记录，核对驱动错误处理，修正后冷启动 |

## 在同一块板上录音、重启和回放

这一流程使用 [szp_recorder](../../examples/recorder/CMakeLists.txt)，与上面的 tilt_panel 共用一个板包。旧版 0.14.0 导出的板包仍可运行原有姿态示例。使用新功能时从当前内置模板重新创建副本。

~~~sh
./espvex test --board szp-s3 --media
./espvex run --board szp-s3 --media
~~~

第一条命令编译真实 ESP-IDF 固件并执行故障测试。第二条命令打开交互会话。源码检出时把 `./espvex` 换成 `node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs`。已有构建可设置 ESPVEX_BUILD，工程名必须是 szp_recorder。

1. 观察姿态色块和背景。固件读取 IMU 和两颗音频器件的 ID，等待触点。点击屏幕会传入实际坐标，按录制按钮则发送中心点。
2. 在 UART 中检查 SZP TOUCH、MEDIA RECORDING 和 MEDIA SAVED。录制 16 kHz 双声道 16 位合成 PCM，5120 字节加 WAV 头共 5164 字节。
3. 再点屏幕或选择重启回放。工作台将保存的同一张虚拟 TF 卡挂到新实例。固件检查文件并打开功放，宿主逐字节比对输出。MEDIA PLAYED 后功放关闭。
4. 新卡按钮会丢弃本会话的虚拟卡。录制中换卡验证重新挂载和重录。自动化测试另行覆盖原卡断电、修复中断和只读保护。

从仓库运行 `node --no-liftoff --no-wasm-lazy-compilation tests/recorder.mjs <构建目录>` 进行十轮测试，轮换三个姿态并改变触点。每轮都在触摸前等待并检查静默，比较完整显示帧、WAV 数据和重启回放结果。

## 从原理图到模型

| 硬件网络 | 板上接线 | 当前验证深度 |
|---|---|---|
| 模组 | Flash 16 MB，PSRAM 8 MB，35–37 留给存储 | 固件按示例配置执行，不验证完整容量或带宽 |
| I²C | SDA 1、SCL 2，QMI8658A 0x6A | 真实驱动读取合成样本，支持断开重试 |
| PCA9557 | 0x19，IO0 LCD_CS、IO1 PA_EN、IO2 DVP_PWDN | IO0 低选中，跨多笔 SPI 保持，未选中时丢弃。其余两路无下游物理模型 |
| [ST7789](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/lcd-display.html) | MOSI 40、CLK 41、DC 39、BL 42，复位随系统 | SPI3、DCS 窗口和 RGB565 320 × 240。Q2 高侧开关低电平点亮，按输出使能和电平判断。无光学校准 |
| 触摸 | FT6336，0x38，INT 未接 | 单点轮询 0x02–0x06，320 × 240 逻辑坐标，不含多点、手势与旋转校准 |
| [音频](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/audio-output-es8311.html) | ES7210 0x41、ES8311 0x18，MCLK 38、BCK 14、WS 13、DI 12、DO 45，双麦与 NS4150B | 真实 I²S 驱动和合成 PCM，身份寄存器及 IO1 功放门控。无模拟前端、编解码器完整初始化或声学验证 |
| [TF](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/sd-card.html) | SDMMC 1-bit，CLK 47、CMD 48、D0 21 | 真实 SDMMC 驱动和虚拟 FAT 卡。引擎按卡槽挂载，不核验逐线时序。独立 [media 示例](../examples.md) 保留原映射 |
| 摄像头 | GC0308，XCLK 5、PCLK 7、VSYNC 3、HREF 46，D0–7 为 16、18、8、17、15、6、4、9 | 暂无 DVP 数据流 |
| 其他接口 | BOOT 0、EN、UART 43/44、USB 19/20、CH334F，10/11 扩展 | 不模拟板载集线器、电源、下载电路和射频 |

设计台的 SPI cs 0 是逻辑端口。物理片选由 spec.lines 和 [S3 适配器](../../plugins/szp.mjs)处理。请勿将其接到 GPIO0。本地板型的额外器件和专用映射可在独立目录维护，公开复现不依赖它们。

## 从实板输入，或无板回放

源码 0.16.0 的工作台提供「外部输入」。先运行 `./espvex run --board szp-s3`，将以下内容保存为 events.txt 并选择回放文件。无需板子。固件自行读取 IMU 寄存器并绘图。

~~~text
EV1 IMU -2049
EV1 IMU -2048
EV1 IMU_LOST
EV1 IMU 2049
EV1 KEY press
~~~

依次预期左、水平、保持上一帧并打印 RETRY、右、水平。KEY prev、press、next 表示逻辑操作。使用 `--media` 时，改用另一份文件，两行分别写 `EV1 TOUCH 319 239` 和 `EV1 KEY press`，检查保存和重启回放。冷启动后单独回放 `EV1 CARD_REPLACE`，验证录制中模拟换卡。只使用合成 PCM 和虚拟介质。事件不直接读取物理 TF 卡，不复制卡内容。

### 连接传感器

在参考板的 ESP-IDF 5.4.2 环境中，用 `idf.py -C examples/tilt -D IDF_TARGET=esp32s3 -D ESPVEX_EVENT_SOURCE=ON build` 编译采集固件。只向已确认的实验板刷写，事先备份。与模拟器运行的标准 tilt 工程分开构建。关闭串口监视器，用支持 Web Serial 的浏览器访问本地工作台，展开外部输入并点「连接串口」，选择该板的 UART。浏览器只转发白名单事件。停止后可导出已执行的事件，文件不包含其他串口日志。

- 采集端约每 250 ms 读取一次姿态、[BOOT 键](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/key.html) 与触控。短按可能漏采。电平边沿映射成逻辑按键，EV2 TOUCH 使用实战派 FT6336 的 240×320 原始坐标。红色带朝上时，工作台按 (y, 239−x) 转为横屏坐标。EV1 TOUCH 继续直接使用 320×240 横屏坐标。旋转实物屏幕后坐标可能需要另行变换。
- 姿态入口接受 `TILT FRAME 序号 X 判定`。只使用有符号 16 位 X，忽略源端判定。媒体入口只接收按键与触摸等业务输入。仿真按动作推进，不承诺实时延迟。连续 IMU 只保留积压样本中最新一条。离散队列上限 32，超出则停止。姿态示例每 30 帧重启一次，启动帧为水平。串口接收可持续运行。每次导出保留最近 256 条，导入文件最多 256 条、256 KiB，每行不超过 96 字符。
- [事件解析](../../web/events.mjs) 只允许明确定义的动作。事件不执行脚本。此实验验证输入和固件决策，不衡量屏幕亮度、机械手感、射频、音质或存储介质寿命。

## 输入诊断与可重复测试

在 [姿态工作台](http://127.0.0.1:42892/) 选择回放文件。先冷启动，分别导入 [跨阈值](tilt.txt)、[按键边沿](keys.txt)、[断线恢复](reconnect.txt)。预期依次为左中中右、左中右中、左侧保持至右侧恢复。三份文件只含合成输入。

- EV1 与旧 TILT FRAME 继续可用。新版采集固件输出 `EV2 序号 板端微秒 事件 参数`，例如 `EV2 7 350000 IMU -2049`。序号用于检测传输缺口，不能发现采样间隔内的短按。重新连接开始新序列。倒序和重复样本会被拒绝。
- 「导出事件」保存执行过的事件。「导出诊断」还包含板包与应用 SHA-256、队列统计、帧摘要和重启标志。回放诊断文件会先核对两个摘要，身份不一致时报 EVENT_IDENTITY。回放只重放动作，不复原真实时间间隔。未绑定的纯文本只用于手工输入。
- sourceUs 来自板端，receivedMs、dispatchedMs、responseMs、displayMs 来自浏览器。displayMs 记录图像解码后下一次动画帧回调，不能代替物理亮屏时间。serverMs 是主机服务耗时。injectedUs 与 guestUs 对应来宾设备输入和响应的虚拟时钟。不同域的时间不可直接相减。
- P50、P95 和最大值统计从浏览器接收完整事件到显示回调的时长。连续姿态允许合并，离散队列满时报 EVENT_OVERFLOW 并显示取消数量。媒体回放与姿态自动重启均标记 reboot。诊断含触点和动作，请自行保管。

## 离线介质差分

用 `./espvex card-diff ./virtual.img TAKE.WAV ./copy.wav` 对照已导出的测试文件。只接受 EspVex 示例 8 MiB FAT16 镜像和根目录短文件名。相同返回零，不同返回非零，输出长度与摘要。使用明确授权的离线副本，不要传入设备路径。此命令不挂载卡、不枚举目录、不模拟物理插拔。参考 [官方 TF 接线](https://wiki.lckfb.com/zh-hans/szpi-esp32s3/beginner/introduction.html)，现阶段只用虚拟换卡事件，不假设有独立卡检测信号。
