# EspVex · 离线设计台

发行包内的 SBOM.spdx.json 列出应用文件、Node.js 及其报告的组件版本。范围为打包前的程序内容，不含清单自身、外层安装器、操作系统和另行取得的模拟引擎。第三方许可见 NODE-LICENSE.txt。

Windows 双击 EspVex.cmd。Linux x86_64 在解包目录执行 ./espvex。打开 http://127.0.0.1:42892/studio ，点「运行」，依次检查 ACK、ACK 12、ACK ff。

Linux 需要 glibc 环境和常用 shell 工具。程序使用自带的 Node，用户数据写入 XDG_DATA_HOME 下的 espvex，默认 ~/.local/share/espvex。用 ./espvex plugin list 查看插件。升级到新目录后可重新启动旧目录回退。

本包支持离线设计与事务回放。固件执行另需安装上游运行时，构建需激活 ESP-IDF。示例源码、编辑器和贡献说明请查看[项目仓库](https://github.com/njueeRay/EspVex)。不要上传固件、密钥或原始串口记录。
