# 接入 EspVex

## 自有固件

在可信 ESP-IDF 工程完成编译后执行 `node tools/import.mjs <构建目录> demo`。输入也可为仅有一个 build 或 build-* 目录的工程。读取 flasher_args.json 和 project_description.json，检查镜像目标、工程、地址、分区与追加摘要。支持 0 地址启动、0x8000 分区表、未加密、最大 16 MiB。导入不会执行外部项目脚本。芯片匹配无法证明接线兼容。

启动应用优先取单一 factory。没有 factory 时支持从 ota_0 起连续编号的初始 OTA 布局，要求两扇区 otadata 全部为 0xff。inspect 返回 bootSlot 与 appOffset。OTA_SELECTION_UNSUPPORTED 表示存在选择记录或元数据截断，请重新导出初次安装包，保留现场镜像原件。当前不推断设备升级后的活动槽位。

在 .local/targets.json 添加串口目标，使用实际工程名、启动标记和引脚。示例取自自带 C3 工程，前提是已将该工程以 demo 名称导入。

~~~json
[{"id":"serial-demo","image":"demo","label":"C3 Serial","title":"UART","chip":"esp32c3","project":"edge_probe","pins":{"button":4},"ready":"EDGE ready"}]
~~~

可选 esp32s3、esp32c6、esp32c3。串口驱动以启动标记为就绪条件，提供 200 ms 推进和低有效按键。需要特殊外设才能启动的固件应接入专用驱动。自行实现的扩展是受信任的本地 Node 代码，不接受网页上传。页面导入合并 BIN 只改变当前会话，校验同芯片和工程。附加清单仅由支持该协议的适配器处理。

## 板型及设备

1. [SDK](../../sdk/index.mjs) 实现平台注册、实例化、操作互斥和资源释放。[描述约束](../../sdk/board.schema.json) 定义 ABI、引脚和能力。用 `node sdk/scaffold.mjs boards/direct.json edge.alt '{"a":5,"b":4,"led":6}' boards/alt.json` 生成反接描述。C3 示例启动时枚举 boards 下的 JSON，专用驱动还会验证实际支持的接线。
2. [设备库](../../models/library.mjs) 实现按 driver 名称选取模型。PCA9557 提供端口寄存器，DCS 模型重建 RGB565 窗口，ES7210 和 ES8311 仅模拟基础寄存器。SDSPI 由执行引擎负责，卡检测和 FAT16 夹具在宿主侧。[总线桥](../../drivers/cosim.mjs) 支持向 Image 传入自定义 library 和 trace。模型需要自行限制缓冲区并实现协议时序。
3. 在 .local/product/extension.mjs 导出同步 register(work)，使用 work.add(meta, bin, factory) 及 work.test(title, callback)。参考 [内置目标](../../workbench.mjs)。factory 接收 mode、upload、trace，返回实现 validate 和 create 的 ABI 1 驱动。create 返回具有 boot、step、close 和可选 snapshot 的会话。close 须同步幂等，启动失败释放资源。应用层对 UART 语义、故障模式和画面金线负责。
4. 使用 [矩阵](../../sdk/matrix.mjs) 在各自的兼容集合内展开组合，每格调用独立预期。运行错误会记入结果并让整轮失败。调试时可调用 trace.read(bus, trigger)，触发为保留区内的首个子串匹配。虚拟复位前先调用 resetClock 保持时间递增。

~~~js
import {standard, Devices, Registers} from './models/library.mjs'
const library = standard().register('my-sensor', () => new Registers())
const devices = new Devices({parts:[{driver:'my-sensor', id:'sensor', addr:88}]}, library)
devices.i2c(88, [4,42], 0)
console.log(devices.i2c(88, [4], 1).data[0])
~~~

## 回归层次

公共测试使用人工构造的解析夹具，验证注册、失败释放、工厂冲突、寄存器、介质、像素和采样。真实固件、UART、用户操作和板级配置可能包含敏感信息，请在本地独立运行并审阅需要分享的结果。不要向公共 CI 提供私有运行时、制品或凭据。

## 轨迹重放

在工作台从冷启动开始交互，点击「导出轨迹」。运行 `node tools/replay.mjs <轨迹.json>`，重建同一镜像、板型与启动模式，逐步核对虚拟时间、计数、帧摘要、录音状态及最终文件列表。自定义会话需追加原始 BIN 路径，手工指定清单时再追加原始 JSON 清单路径。单次支持至多 256 条状态。自动回归导出含测试结果，请通过原场景复跑。

## MMIO 设备接口

每个来宾创建一个 MmioBus。设备由可信代码创建，设计文件不能注入回调。寄存器地址和长度均按 4 字节对齐。下例可在仓根以 Node ESM 方式执行。

~~~js
import {MmioBus,DmaWindow,replay} from './sdk/index.mjs'
let data=0
const bus=new MmioBus().map({
  abi:1,id:'mailbox',base:0x1000,size:8,irq:5,
  device:{
    read(){return data},
    write(offset,addr,dma){data=offset?0:dma.u32(addr);return !offset}
  }
})
const ram=new DmaWindow(0x2000,Buffer.from([42,0,0,0]))
console.log(replay(bus,[[0x1000,0x2000],[0x1000],[0x1004,0]],ram))
bus.close()
~~~

预期为 IRQ 5 拉高、读到 42、IRQ 5 清除。设备读返回无符号 32 位整数。有中断的写返回当前电平，无中断的写无返回值。observe 模式仅接收写通知，原引擎仍负责该区间。DMA 使用来宾绝对地址，copy 返回副本。窗口只在当前同步事务有效。宿主在关闭会话时销毁对应 IRQ 状态。出错后放弃当前事务，重建会话再重试。

drivers/c6-devices.mjs 绑定芯片地址、TX 与 GDMA 写观察器。drivers/c6-bus.mjs 隔离 WASM 内部布局和回调边界。真实引擎只转发该适配器已声明的区间，新增设备还需在目标引擎开通路由。回放用于独立测试，不替代芯片执行。

运行 `node tests/mmio.mjs` 和 `node --expose-gc tests/mmio-load.mjs --gate`。
