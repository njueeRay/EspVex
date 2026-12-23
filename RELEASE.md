## EspVex 0.11.0 · Board Runtime

Windows x64 运行 EspVex.cmd，Linux x64 解包后执行 ./espvex，访问 http://127.0.0.1:42892/studio 。无需全局 Node 或 IDF 即可在设计台上修改 GPIO、改接设备并运行事务。固件模拟另需获取上游运行时，源码编译需要 ESP-IDF。

- 新增初始 OTA 布局检查、模拟 ADC 输入、并行显示样本解码、运动传感器与非接触读卡器基础事务模型。暂不支持活动 OTA 记录推断。
- [C6 PARLIO TX 实验扩展](https://github.com/njueeRay/EspVex/blob/v0.11.0/G11.md) 可执行固件原生发送、读取 GDMA 描述符并经中断矩阵返回。仅适配指定 1.6.0 WASM，默认关闭，未校准总线时间。两平台程序目录新增 SPDX 2.3 清单。
- 在设计台拖动节点，选择两个兼容端口接线。导出 JSON 供命令行桥接使用。
- 真实 C3、C6、S3 固件验证 I²C EEPROM。S3 支持两核同步停止、选核断点命中和指令步进。CPU1 仅公开 PC，调用栈来自本次调试跟踪到的任务调用路径。
- thermometer.json 是可选的声明式 I²C 虚拟温度计。安装方法见 [G10 手册](https://github.com/njueeRay/EspVex/blob/v0.11.0/G10.md)。
- 不包含用户数据、示例固件或上游 ROM。仅限投板前逻辑验证。历史 G9 设计可导入，新版本请安装在空目录，回退时启动原目录。

### 验证下载

所有发布制品都由 GitHub Actions 使用 Sigstore 签署来源证明。Windows 可执行文件未使用 Authenticode，可能出现未知发布者提示。请在执行前使用 GitHub CLI 验证，安装器只会写入所选新目录。

~~~sh
gh attestation verify EspVex-0.11.0-win-x64-Setup.exe -R njueeRay/EspVex --signer-workflow njueeRay/EspVex/.github/workflows/release.yml --bundle provenance.jsonl
~~~

Linux 文件名为 EspVex-0.11.0-linux-x64.tar.gz。将文件名替换为 Linux tar.gz、ZIP、thermometer.json 或 SHA256SUMS 可分别核验其他文件。反馈请附芯片、版本和可公开的最小复现步骤，勿上传固件与个人日志。
