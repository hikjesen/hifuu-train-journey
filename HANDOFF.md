# 秘封的列车旅行

一段依电脑本地时间切换朝霞、粉天与星野的北海道秋日观景铁路旅程。运行入口是 `dist/index.html`，可以在桌面浏览器直接打开。场景采用米为单位，沿 X 轴行驶，旭岳位于默认座位的右侧车窗外（−Z）。运行时没有网络依赖。

## 本地天空与隧道倒影

06:00–10:00 使用金色朝霞，10:00–19:00 使用粉天，19:00–次日 06:00 使用星空。离线入口为 `dist/index.html`，在浏览器中加 `?wallpaper=1` 可查看桌面构图。三种天空共享完整的 216 秒路线。[实际画面与复验结果](docs/playback-review/README.md)

## 开发接续

- `src/page.html`、`src/ui.js` 负责放映界面、旅程时间轴、鼠标与触摸输入。
- `src/geometry.js`、`src/shaders.js`、`src/renderer.js` 负责网格、材质、玻璃、曝光与快门。
- `src/carriage.js` 生成车厢和秘封俱乐部的随身物。`src/countryside.js` 生成田野、岸线、树林与树木图集。`src/tunnel.js` 生成隧道与路堑。
- `tools/generate_panorama.cpp` 从数学地形与云体积生成远景。`src/horizon.jpg` 为离线生成的球面光照缓存。制作过程使用的图像与模型全部来自本项目的代码。
- `python3 tools/assemble.py` 将源码及光照缓存打包进 `dist/index.html`。调试时应修改 `src/` 后再打包。
- 一圈 216 秒，列车以 14 m/s 穿行。首访落在开阔景段，之后每次循环都在隧道全黑段接合。

## 当前交付与复验

成片同时包含 WebGL 与 Canvas 2D 软件渲染路径。第一次从 13.6 秒的稻原进入，最终隧道的全黑区跨过 216 秒接缝。交互停下 5.5 秒后，视角和焦距平滑归位。浏览器中已检查拖动、滚轮、暂停、行程跳转和黑场重启。手机双指手势尚未在真机实测。

粉天全景为 7168 × 3584，朝霞与星空全景为 5120 × 2560。朝霞与夜景由 `tools/bake_local_skies.py` 重烘，星图由 `tools/bake_starfield.py` 生成，三套地表光照由 `tools/bake_landlight.cjs` 生成。重做远景请按 generate_panorama.cpp 文件开头的命令。车厢光照可用 python3 tools/bake_carriage.py --width 6144 --samples 24 重烘焙；需要 Node、Blender、NumPy、Pillow。日常前端修改只需重新运行打包脚本。src/software.js 负责软件投影、纹理与深度遮挡，src/landlight.js 负责树影。

## Wallpaper Engine 窗边座位版

将 `dist/index.html` 作为网页壁纸入口。宿主回调会启用铺满桌面的构图。普通浏览器直接打开文件可使用放映控件，也可在本地文件地址末尾加上 `?wallpaper=1` 查看桌面构图。

左侧座位的眼点为 `(-0.650, 1.275, -0.660) m`，默认偏航角 +21.5°、俯仰角 −1.1°、垂直视场角 53°。归位、两种渲染器和重烘焙共用 `src/carriage.js` 中的 `WINDOW_SEAT`，Cycles 相机位置为 `(-0.650, 0.660, 1.275) m`。列车行进中的轻微摇晃只改变观察方向，保证视点与球面烘焙一致。

莲子的帽子压着搭在旅行箱上的紫披肩，桌面另一侧摆着翻开的《天体観測手帖》、两张车票和黄铜怀表。暗窗中的两位乘客只在主窗的反射合成中出现。其强度随 `smoothstep(0.35, 0.92, uCover)` 渐变，并受玻璃反射强度调制。

### 窗边座位分支的离线验收帧

以下为座位与玻璃的基准截图，取自合并前的倒影分支。使用本地文件、1920 × 1080 无头 Chromium 视口和默认座位。两条路径分别实拍。WebGL 采用玻璃开口几何遮罩，Canvas 2D 采用投影后的车厢 Alpha 遮罩，入场时可见窗景面积均为 76.02%。静物下方约有 8% 的桌面余量。默认及转头视角下，烘焙开口与实时几何开口的差异均局限于两个屏幕像素的边缘带内。

| 旅程时间 | 画面 | WebGL | Canvas 2D |
| --- | --- | --- | --- |
| 13.6 秒 | 入场，旭岳、稻原与桌角静物 | [截图](verification/webgl-13.6.jpg) | [截图](verification/software-13.6.jpg) |
| 110.8 秒 | 短隧道内部，暖色二人倒影 | [截图](verification/webgl-110.8.jpg) | [截图](verification/software-110.8.jpg) |
| 113.0 秒 | 洞口强光，倒影权重已归零 | [截图](verification/webgl-113.0.jpg) | [截图](verification/software-113.0.jpg) |
| 113.85 秒 | 越过洞口，窗外重新展开 | [截图](verification/webgl-113.85.jpg) | [截图](verification/software-113.85.jpg) |
