# 在工作台和 CLI 之间交换板型

[文档](../README.md) · [实战派 S3](szp.md) · [底层扩展](extending.md) · [校验实现](../../sdk/packs.mjs)

板包是一个 UTF-8 的 board.json，最大 256 KiB。无脚本、无固件、无下载地址。Windows 以 `.\EspVex.cmd` 替代 `./espvex`。源码检出可用 `node tools/cli.mjs`。

## 从空目录走完一次贡献流程

在发行包目录中运行，下列 lab-c3 子目录必须尚不存在。

~~~sh
./espvex board list
./espvex board create lab-c3 c3-mini
./espvex board validate lab-c3
./espvex board install lab-c3
./espvex test --board lab-c3
./espvex studio --board lab-c3
~~~

点击运行，确认 5a 在断开和恢复后仍可读取。移动设备后保存 JSON，关闭服务。对下载文件运行 `board validate <文件>`。如需并排安装，先修改 board.id。用 `board export lab-c3 copy.json` 导出已安装版本，`board remove lab-c3` 清理用户副本。不会覆盖旧文件或内置板包。用户数据位于 Windows 安装目录的 .local/packs 或 Linux 数据目录 espvex/.local/packs。

## 选择执行路径

| 模板 | 无工具链的事务测试 | 加上 --firmware |
|---|---|---|
| [c3-mini](../../packs/c3-mini/board.json) | EEPROM 写读、断连、恢复 | ESP-IDF edge_probe 通过 I²C 写入地址 3，宿主回读 5a |
| [c6-display](../../packs/c6-display/board.json) | 同上，另带扩展器及显示命令 | 同一 EEPROM 固件。独立 [PARLIO 回归](../../tests/tx-guest.mjs) 检查 DMA 和中断，未验证全帧输出 |
| [szp-s3](../../packs/szp-s3/board.json) | IMU 故障、音频器件身份、单点触控、控制线 | tilt_panel 指令执行和像素断言 |

`test --board <id>` 每次新建外设并断言每步的返回文本。激活 ESP-IDF 后使用 `test --board <id> --firmware` 另起实例执行固件。用 `run --board <id> ./project` 编译可信工程，或设置 ESPVEX_BUILD 指向已构建目录并省略工程路径。bridge 打印启动结果并退出，szp 打开交互工作台。更换引脚必须同步修改驱动。只有工程名和目标芯片匹配才会进入执行。

## 复用控制线与导出诊断

`spec.lines` 可选。select 表示屏幕片选，backlight 表示背光，amp 控制媒体适配器的音频输出。每条线指定一个 GPIO 或一颗 PCA9557 的一个输出位，以及布尔值 activeLow。低有效只在确有输出且为低时成立。未驱动、断开和输入方向均不激活扩展器控制线。不能重复使用总线 GPIO 或其他控制线。控制屏幕时只能有一个 dcs565，使用映射背光时将其原 backlight 设为 true。

~~~json
{
  "select": {"expander":"io","bit":0,"activeLow":true},
  "backlight": {"gpio":42,"activeLow":true},
  "amp": {"expander":"io","bit":1,"activeLow":false}
}
~~~

在 steps 中用 `["gpio",42,0]` 驱动低电平，null 释放。用 `["line","backlight"]` 检查 ACTIVE 或 INACTIVE。用 `["touch","touch",300,120]` 按下，用 `["touch","touch",null]` 松开。设计台显示控制来源，修改映射时编辑板包 JSON 后重新导入。[两个外部变体](../../tests/packs.mjs) 演示了反相和换脚。

执行 `./espvex board report szp-s3` 或 `./espvex board report ./lab-c3/board.json` 输出 JSON。lastStep 为已成功的事务数。失败时返回非零并给出错误类别。设置 ESPVEX_BUILD 后还会核对镜像和工程身份。报告不包含用户路径、串口内容或固件。它描述事务回放与构建身份，执行固件仍需单独测试。

szp 适配器保留公开硬件接线约束。board.media 选择 [录音固件](szp.md) 的 I²S 与 SDMMC 接线，`--media` 和 `--firmware` 分别运行媒体与姿态工程。宿主检查板包配置，固件驱动的引脚常量仍需同步维护。

## 字段和边界

- board 包含 abi 1、engine 1.6.0、id、title、adapter 和 expect。id 为 2–40 位小写字母、数字或短横线，字母开头，不得用 Windows 设备名。expect 是与 steps 等长的字符串数组，比较时去除实际结果两端空白。
- spec 指定 chip、buses、parts、wiring，可带 layout。参考模板修改引脚。总线与设备标识全局唯一，同一引脚不得重复占用。steps 按 [事务解释器](../../models/transactions.mjs) 的参数排列。改变行为时同步更新预期，校验不会自动接受新的输出。
- bridge 要求 project 和 UART 启动标记 ready，完整连接一个同类控制器。szp 固定 tilt_panel 和板上控制线。纯事务设计使用 replay，去掉 project、ready 与 control。只有工作台自由设计支持另装的声明式设备插件。
- 遇到 PACK_ASSERT 先定位步骤和期望，PACK_UNBOUND 检查接线，PACK_IMAGE 核对工程和目标。贡献公开板包时附接线出处、故障样例、复现命令与未验证边界。请勿附本地构建文件。
