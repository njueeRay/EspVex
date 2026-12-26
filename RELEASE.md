## EspVex 0.12.0 · Developer Workbench

Windows x64 下载 Setup 或 ZIP，Linux x64 glibc 下载 tar.gz。先按下文核验，再安装到新目录。Windows 运行 `.\EspVex.cmd test`，Linux 运行 `./espvex test`。预期 FABRIC PASS、PARALLEL PASS。把 test 换成 studio 打开 http://127.0.0.1:42892/studio 。

- [统一命令行和兼容表](https://github.com/njueeRay/EspVex/blob/v0.12.0/G20.md) 覆盖诊断、安装引擎、示例、增量构建、自定义工程导入和回退。包内含 Node、示例源码和 SPDX 清单。离线设计台无需 ESP-IDF。
- 自 0.11.0 起增加设备 SDK、故障与跨版本回归、S3 扩展器片选和 SPI3 DMA、SDMMC、C6/S3 I²S 回环。激活 ESP-IDF 5.4.2 后执行 run media 验证多媒体工作台，test media 验证模拟旧卡中断恢复。仅限合成介质和指定标记数据，未校准物理时序。
- 固件执行需独立获取 esp-emulator 1.6.0，首次运行示例会联网下载并校验。包内无示例二进制、ROM 和用户工程。
- 无参数改为离线设计台。已有构建用 import 导入。并排安装，保留旧程序及数据目录用于回退。Linux 如需隔离数据，请使用独立 XDG_DATA_HOME。

### 验证下载

所有发布制品都由 GitHub Actions 使用 Sigstore 签署来源证明。Windows 可执行文件未使用 Authenticode，可能出现未知发布者提示。请在执行前使用 GitHub CLI 验证，安装器只会写入所选新目录。

~~~sh
gh attestation verify EspVex-0.12.0-win-x64-Setup.exe -R njueeRay/EspVex --signer-workflow njueeRay/EspVex/.github/workflows/release.yml --bundle provenance.jsonl
~~~

Linux 文件名为 EspVex-0.12.0-linux-x64.tar.gz。将文件名替换为 Linux tar.gz、ZIP、thermometer.json 或 SHA256SUMS 可分别核验其他文件。反馈请附芯片、版本和可公开的最小复现步骤，勿上传固件与个人日志。
