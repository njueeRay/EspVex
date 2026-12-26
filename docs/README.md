# EspVex 文档

[中文首页](../README.md) · [English](english.md) · [最新稳定版](https://github.com/njueeRay/EspVex/releases/latest) · [更新记录](../CHANGELOG.md)

这里的文档和当前代码一起更新。使用已安装的包时，先运行 `./espvex --version`，再查对应的 [0.13.0](https://github.com/njueeRay/EspVex/tree/v0.13.0/docs) 或 [0.12.0](https://github.com/njueeRay/EspVex/blob/v0.12.0/G20.md) 手册。Windows 下将 `./espvex` 换成 `.\EspVex.cmd`。

## 从目标开始

| 我想做什么 | 阅读顺序 | 可验证的结果 |
|---|---|---|
| 不接板体验模拟器 | [安装与第一次运行](onboarding.md) | 两条独立 I²C 总线返回不同数据 |
| 运行真实指令 | [示例目录](examples.md) → [多媒体板](../G19.md) | LCD 全帧、录音、虚拟卡重启回放 |
| 加载我的固件 | [接入和回退](onboarding.md#自己的工程) → [适配接口](../EXTENDING.md) | UART 启动标记与制品身份一致 |
| 加入自己的板型 | [板型模板](boards/README.md) → [设备 SDK](../G12.md) | 接受合法声明、拒绝越界引脚 |
| 定位故障 | [诊断](onboarding.md#环境诊断) → [兼容范围](guide.md) → [调试](../G9.md) | 区分依赖缺失、启动失败和设备行为 |
| 理解实现 | [执行路径](architecture.md) → [引擎对照](../G15.md) | 确定修改和测试应落在哪一层 |
| 贡献改动 | [贡献流程](../CONTRIBUTING.md) → [视觉素材](assets/README.md) | 在无私人数据的环境中复现 |

## 设计和历史记录

- 固件与调试 · [首次接入](../G8.md) · [多芯片](../G9.md) · [设计台与调试边界](../G10.md) · [OTA 与 PARLIO](../G11.md)
- SDK 与回归 · [设备接口](../G12.md) · [故障](../G13.md) · [性能](../G14.md) · [版本探针](../G15.md) · [总线](../G16.md)
- 应用与交付 · [姿态](../G17.md) · [存储与音频](../G18.md) · [全帧显示](../G19.md) · [统一 CLI](../G20.md) · [发行质量](../G21.md)

历史记录保存当时的命令和边界。安装、兼容性和发行文件名以对应标签为准。
