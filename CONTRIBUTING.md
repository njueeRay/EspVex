# 参与开发

先看[执行路径](docs/architecture.md)，确认改动属于板型、模型、引擎适配还是界面。只需 Node 22 就能在干净检出中执行以下检查。

~~~sh
node tests/public.mjs
node tests/catalog.mjs
node tests/packs.mjs
node tools/cli.mjs test
~~~

首次贡献可从[板包演练](docs/boards/packs.md)或[板型模板](docs/boards/README.md)开始。新增示例时更新 sdk/examples.json，运行 `node tools/catalog.mjs --write` 并提交生成的目录。新增公开素材按[截图规范](docs/assets/README.md)复核。新增接口需在[更新记录](CHANGELOG.md)注明兼容性和回退办法。

发行前核对 VERSION、安装器、发行说明和包内指南。只允许已通过主线测试的同一提交进入签名任务。发布前逐项核对安装包来源、SHA256SUMS、包内清单、安装与旧版回退。发布后再次检查标签提交和下载摘要。

硬件设计台的变更需通过桌面与窄屏浏览器回归。发行包只能从已通过主分支回归的提交生成。公开内容限通用安装器、Windows ZIP、Linux tar.gz、审核过的声明式插件、校验文件与来源证明。用户工程、示例 BIN、上游运行时、私有日志以及本地签名材料不得上传。GitHub Release 由维护者核验草稿后发布。

使用 [Issues](https://github.com/njueeRay/EspVex/issues) 提交普通问题，附最小可公开示例、芯片、版本、复现步骤和期待结果。安全问题请先阅读[安全反馈指南](SECURITY.md)，不要在公开问题中粘贴敏感资料。

G9 还要求 Source (esp32c6)、Source (esp32s3) 两项真实固件调试检查。Windows 便携包、模拟介质、DWARF 索引、编辑器数据和日志均留在 .local/。新增设备应提供注册方式、错误行为和可独立复跑的测试。使用真实硬件的结果须另行标记。

从 main 新建主题分支，在干净工作区运行测试并提交 PR。说明影响的接口、回退路径、已测平台与未验证项。合并前检查 Windows、Linux 和真实 C3 固件结果。禁止直接写 main 或强推。公共测试仅使用合成数据或从公开示例源码现场编译的固件，不能读取私人设备、使用生产密钥或上传固件。
