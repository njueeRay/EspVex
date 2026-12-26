## EspVex 0.13.0 · Developer tools

选择 Windows x64 Setup、Windows ZIP 或 Linux x64 glibc tar.gz，另存 provenance.jsonl。验签后安装到新目录。离线自测运行 `.\EspVex.cmd test` 或 `./espvex test`。看到 FABRIC PASS 和 PARALLEL PASS 后将 test 换成 studio，访问 http://127.0.0.1:42892/studio 。

- [中文文档](https://github.com/njueeRay/EspVex/blob/v0.13.0/docs/README.md) · [English quick start](https://github.com/njueeRay/EspVex/blob/v0.13.0/docs/english.md) · [示例目录](https://github.com/njueeRay/EspVex/blob/v0.13.0/docs/examples.md)
- 新增 doctor debug、--json 和 --verbose。诊断命令会检测启动端口，请在服务启动前使用。自动化脚本建议读取 schema 1 JSON。
- 增加板型模板、示例工程身份校验和 Linux 只读安装包编译回归。S3 合成卡恢复可在临时 WAV 同步后再次断电并重启续办。仅限指定标记音频。
- 自带 Node 22。编译示例需激活 ESP-IDF 5.4.2，首次运行另行下载校验 esp-emulator 1.6.0。包内不含固件、上游引擎或 ROM。
- 请保留旧目录与 .local 数据。Linux 并排使用不同版本时设置独立的绝对 XDG_DATA_HOME。需要回退时关闭服务，启动原程序并切回对应数据。

### 验证下载

所有发布制品都由 GitHub Actions 使用 Sigstore 签署来源证明。Windows 可执行文件未使用 Authenticode，可能出现未知发布者提示。请在执行前使用 GitHub CLI 验证，安装器只会写入所选新目录。

~~~sh
gh attestation verify EspVex-0.13.0-win-x64-Setup.exe -R njueeRay/EspVex --signer-workflow njueeRay/EspVex/.github/workflows/release.yml --bundle provenance.jsonl
~~~

Linux 文件名为 EspVex-0.13.0-linux-x64.tar.gz。将文件名替换为 Linux tar.gz、ZIP、thermometer.json 或 SHA256SUMS 可分别核验其他文件。反馈请附芯片、版本和可公开的最小复现步骤，勿上传固件与个人日志。
