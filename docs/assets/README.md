# 公开素材维护

- [espvex.svg](espvex.svg) 为原创矢量标识。图中的信号是概念图，不能用作波形证据。保留深色背景、薄荷绿 EV 和可读的替代文本。禁止外部字体、脚本和内嵌跟踪。
- [studio.png](../studio.png) 来自 Playwright 的 1440 × 900 实际运行截图。画面包含可选的 virtual.temp 插件。与 [S3 接线](szp-studio.png) 一同取自[公开测试](https://github.com/njueeRay/EspVex/actions/runs/51960907629)。截图仅包含公开样例，不展示桌面或工作目录。
- [左](tilt-prev.png)、[中](tilt-press.png)、[右](tilt-next.png) 来自公开 tilt_panel 固件。用 Workbench.boot 启动 szp.tilt 后依次 step 传入 prev、press、next，将每次 snapshot 的 Base64 解码为 PNG。只保留 320 × 240 原始画面。
- [录音示例](recorder.gif) 来自三次真实镜像启动。在干净的 .local 目录设置 ESPVEX_FRAMES=1，执行 tests/recorder.mjs 和构建目录参数，将三份 320 × 240 RGB565 大端显存按 −6000、0、6000 排列，每秒一帧生成循环 GIF。GIF 颜色经过调色板量化，验收使用原始帧摘要。
- 更新设计台时运行 [studio.sh](../../tests/studio.sh)。检查 390、720、768 和 1440 四种视口。浏览器回归在断言总线返回值后生成 studio-result.png。核对版本、实际读数、遮挡及隐私后，才可替换文档图片。不要把整个测试产物目录加入 Git。

[文档首页](../README.md) · [贡献规范](../../CONTRIBUTING.md)
