## EspVex 0.17.0 · 交互诊断与故障回放

选择 Windows x64 Setup、Windows ZIP 或 Linux x64 glibc tar.gz，另存 provenance.jsonl。验签后安装到新目录。离线自测运行 `.\EspVex.cmd test` 或 `./espvex test`。看到 FABRIC PASS 和 PARALLEL PASS 后将 test 换成 studio，访问 http://127.0.0.1:42892/studio 。

- [交互诊断与故障回放](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/scenarios.md) 支持触控读取观测、可选应用点击和逐步比对，内置短按、拔卡和双重断电。Windows 可用 ESPVEX_DATA_HOME 指定安装目录外的私有数据目录。
- [中文文档](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/README.md) · [English quick start](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/english.md) · [示例目录](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/examples.md)
- [实战派 S3](https://github.com/njueeRay/EspVex/blob/v0.17.0/docs/boards/szp.md) 支持 `./espvex run --board szp-s3 --media`。点屏录音，再次点屏重启并回放。媒体示例只操作虚拟卡和合成 PCM。原 --firmware 姿态示例继续可用。
- 新增板型派生编辑、board generate、ESP-IDF 自动生成头文件及固件接线校验。新派生板要求重新编译。
- C3、C6、S3 共用 board.json。在设计台选择板包，导出后用 board validate 验证。板包仅包含数据，不安装固件或脚本。
- 真实 LVGL 录音机支持虚拟卡和 PCM 输入。激活 ESP-IDF 5.4.2，准备 curl 和 tar，首次执行 `./espvex prepare-lvgl`，随后 `./espvex run voice`。Windows 请使用 `.\EspVex.cmd`。`--save-card` 需要点击「导出当前卡」。刷新可附着仍在运行的连续会话，关闭服务前请另存介质。
- 自带 Node 22。编译示例需激活 ESP-IDF 5.4.2，首次运行另行下载校验 esp-emulator 1.6.0。包内不含固件、上游引擎或 ROM。
- 请保留旧目录与 .local 数据。Linux 并排使用不同版本时设置独立的绝对 XDG_DATA_HOME。需要回退时关闭服务，启动原程序并切回对应数据。

### 验证下载

所有发布制品都由 GitHub Actions 使用 Sigstore 签署来源证明。Windows 可执行文件未使用 Authenticode，可能出现未知发布者提示。请在执行前使用 GitHub CLI 验证，安装器只会写入所选新目录。

~~~sh
gh attestation verify EspVex-0.17.0-win-x64-Setup.exe -R njueeRay/EspVex --signer-workflow njueeRay/EspVex/.github/workflows/release.yml --bundle provenance.jsonl
~~~

Linux 文件名为 EspVex-0.17.0-linux-x64.tar.gz。将文件名替换为 Linux tar.gz、ZIP、thermometer.json 或 SHA256SUMS 可分别核验其他文件。反馈请附芯片、版本和可公开的最小复现步骤，勿上传固件与个人日志。
