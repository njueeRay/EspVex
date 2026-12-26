# EspVex 文档

[中文首页](../README.md) · [English](english.md) · [最新稳定版](https://github.com/njueeRay/EspVex/releases/latest) · [更新记录](../CHANGELOG.md)

这里的文档和当前代码一起更新。使用已安装的包时，先运行 `./espvex --version`，查对应版本标签下的手册。Windows 下将 `./espvex` 换成 `.\EspVex.cmd`。

## 从目标开始

从 [立创实战派 S3](boards/szp.md) 开始，或[创建板包](boards/packs.md)。

| 我想做什么 | 阅读顺序 | 可验证的结果 |
|---|---|---|
| 不接板体验模拟器 | [安装与第一次运行](onboarding.md) | 两条独立 I²C 总线返回不同数据 |
| 运行真实指令 | [示例目录](examples.md) → [多媒体板](examples.md) | LCD 全帧、录音、虚拟卡重启回放 |
| 加载我的固件 | [接入和回退](onboarding.md#自己的工程) → [适配接口](boards/extending.md) | UART 启动标记与制品身份一致 |
| 加入自己的板型 | [板型模板](boards/README.md) → [设备 SDK](boards/extending.md) | 接受合法声明、拒绝越界引脚 |
| 定位故障 | [诊断](onboarding.md#环境诊断) → [兼容范围](guide.md) → [调试](debugging.md) | 区分依赖缺失、启动失败和设备行为 |
| 理解实现 | [执行路径](architecture.md) → [引擎对照](../tools/compare-bus.mjs) | 确定修改和测试应落在哪一层 |
| 贡献改动 | [贡献流程](../CONTRIBUTING.md) → [视觉素材](assets/README.md) | 在无私人数据的环境中复现 |

## 版本和维护

[发行与签名](../packaging/release.md) · [历次发行](https://github.com/njueeRay/EspVex/releases) · [旧版技术记录](https://github.com/njueeRay/EspVex/tree/v0.13.0)
